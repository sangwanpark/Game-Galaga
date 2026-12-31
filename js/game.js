// 게임 진행: 상태, 충돌, 점수, 화면 표시, 반복 실행
(() => {
  'use strict';
  const T = GB.TUNING, S = GB.SPRITES, C = GB.COLORS, W = GB.W, H = GB.H, ctx = GB.ctx;
  const PLAYER_Y = 256, BONUS_COUNT = 40;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const g = GB.game = {
    state: 'title',   // title | play | over
    paused: false,
    phase: 'intro',   // play 안에서: intro(단계 안내) | fight | clear | result(보너스 결과)
    timer: 0, clock: 0,
    score: 0, hi: GB.record.load(), 
    lives: 0,         // 조종 중인 전투기까지 센 수. 합체 중이면 2대가 들어 있다
    stage: 1, startStage: GB.stageFromUrl(), test: false, // test: 단계를 골라 시작한 판. 기록을 남기지 않는다
    shots: 0, hits: 0, extraIndex: 0,
    player: null, formation: null, bullets: [], enemyBullets: [], booms: [],
    capture: null,    // 끌려가는 전투기 { boss, x, y }. boss가 null이면 풀려나 내려오는 중
    rescue: null,     // 구출되어 내려오는 전투기 { x, y }
    bonusHits: 0, notice: null
  };

  function start() {
    Object.assign(g, {
      state: 'play', paused: false, score: 0, lives: T.player.lives,
      stage: g.startStage || 1, test: g.startStage > 0, hi: GB.record.load(),
      capture: null, rescue: null, notice: null,
      shots: 0, hits: 0, extraIndex: 0, bullets: [], enemyBullets: [], booms: [],
      player: { x: W / 2, y: PLAYER_Y, alive: true, dual: false, safe: 0, cooldown: 0, timer: 0 }
    });
    beginStage();
    GB.sound.restartMusic();
    GB.sound.play('start');
  }

  function beginStage() {
    g.phase = 'intro';
    g.timer = 2;
    g.formation = null;
    g.enemyBullets = [];
    g.bonusHits = 0;
  }

  function gameOver() {
    g.state = 'over';
    g.timer = 0;
    if (!g.test) GB.record.save(g.hi);
    GB.sound.play('gameOver');
  }

  // 시험용: 시작할 단계를 고르고 시작 화면으로 돌아간다. 0이면 평소처럼 1단계부터.
  GB.selectStage = function (n) {
    if (g.state === 'play' && !g.test) GB.record.save(g.hi);
    setPaused(false);
    g.startStage = n;
    g.hi = GB.record.load();
    g.booms = [];
    g.state = 'title';
  };

  function setPaused(on) {
    if (g.state !== 'play' || g.paused === on) return;
    g.paused = on;
    document.getElementById('pauseBtn').textContent = on ? '계속하기' : '일시정지';
  }

  GB.input.on('start', () => {
    if (g.state === 'title') start();
    else if (g.state === 'over') { if (g.timer > 1) g.state = 'title'; } // 연사하던 손에 결과가 넘어가지 않게 1초 기다린다
    else if (g.paused) setPaused(false);
  });
  GB.input.on('pause', () => setPaused(!g.paused));
  GB.input.on('leave', () => setPaused(true));

  // ---------- 규칙 ----------
  function boom(x, y, delay) { g.booms.push({ x, y, t: -(delay || 0) }); }

  function addScore(n) {
    g.score += n;
    if (!g.test && g.score > g.hi) g.hi = g.score;
    const next = T.player.extraLives[g.extraIndex];
    if (next && g.score >= next) { g.extraIndex++; g.lives++; }
  }

  function notice(s) { g.notice = { s, t: 2 }; }

  // 합체 중이면 가운데(p.x)에서 양쪽으로 8도트 떨어진 곳에 1대씩 있다
  const SHIPS = { one: [0], two: [-8, 8] };
  const ships = () => (g.player.dual ? SHIPS.two : SHIPS.one);

  // off: 맞은 전투기의 위치. 합체 중에는 그 1대만 잃고 나머지로 계속한다.
  function hitPlayer(off) {
    const p = g.player, x = p.x + off;
    boom(x, p.y); boom(x - 7, p.y + 4, .1); boom(x + 7, p.y - 3, .2);
    GB.sound.play('playerHit');
    g.lives--;
    if (p.dual) { p.dual = false; p.x -= off; return; }
    p.alive = false;
    p.timer = g.lives > 0 ? 1.5 : 2;
  }

  // 납치: 광선에 닿은 전투기가 대장에게 끌려간다. 다 끌려갔을 때 1대를 잃는다.
  function updateCapture(dt) {
    const c = g.capture, p = g.player;
    if (c.boss && c.boss.dead) c.boss = null; // 끌려가는 도중 대장이 격추되면 풀려난다
    if (!c.boss) {
      c.y += T.beam.pull * 2 * dt;
      if (c.y < PLAYER_Y) return;
      g.capture = null;
      p.alive = true; p.x = c.x; p.safe = T.player.invulnerable;
      return;
    }
    c.y -= T.beam.pull * dt;
    c.x += clamp(c.boss.x - c.x, -30 * dt, 30 * dt);
    if (c.y > c.boss.y + 16) return;
    c.boss.captive = true;
    g.formation.join(c.boss);
    g.capture = null;
    g.lives--;
    p.timer = 1.5;
    notice('FIGHTER LOST');
  }

  // 구출: 내려와 전투기 옆에 붙는다. 전투기가 없으면 나올 때까지 기다린다.
  function updateRescue(dt) {
    const r = g.rescue, p = g.player;
    r.y = Math.min(PLAYER_Y, r.y + 90 * dt);
    if (!p.alive) return;
    const side = p.x + 16 <= W - 9 ? 1 : -1, dx = p.x + side * 16 - r.x;
    r.x += clamp(dx, -200 * dt, 200 * dt);
    if (r.y < PLAYER_Y || Math.abs(dx) > 1.5) return;
    g.rescue = null;
    p.dual = true; p.x += side * 8;
    g.lives++;
    GB.sound.play('clear');
    notice('DOUBLE FIGHTER');
  }

  const captiveY = e => e.y - 15; // 끌고 있는 전투기는 대장 바로 위에 있다

  function killEnemy(e) {
    e.dead = true;
    boom(e.x, e.y);
    if (g.formation.bonus) { g.bonusHits++; addScore(T.bonus.score); return; }
    addScore(e.state === 'form' ? T.enemy[e.type].form : T.enemy[e.type].fly);
    if (!e.captive) return;
    // 날고 있는 대장을 격추하면 구출, 대기 중인 대장을 격추하면 전투기도 사라진다
    if (e.state === 'form') boom(e.x, captiveY(e), .1);
    else g.rescue = { x: e.x, y: captiveY(e) };
  }

  function enemyShoot(e) {
    const cfg = GB.stageConfig(g.stage);
    if (g.enemyBullets.length >= cfg.maxBullets) return;
    // 전투기 쪽으로 조금만 기울여 쏜다. 전체 속도는 난이도 표의 값 그대로다.
    const lean = clamp((g.player.x - e.x) / Math.max(40, PLAYER_Y - e.y), -.35, .35);
    const n = Math.hypot(lean, 1);
    g.enemyBullets.push({ x: e.x, y: e.y + 7, vx: cfg.bulletSpeed * lean / n, vy: cfg.bulletSpeed / n, dead: false });
    GB.sound.play('enemyShoot');
  }

  function updatePlayer(dt) {
    const p = g.player;
    if (!p.alive) {
      if (g.capture) { updateCapture(dt); return; }
      p.timer -= dt;
      if (p.timer > 0) return;
      p.x = W / 2;
      if (g.lives <= 0) {
        if (!g.rescue) { gameOver(); return; }
        // 마지막 전투기를 잃는 순간 구출한 전투기가 있으면 그 전투기로 계속한다
        g.lives = 1; p.x = clamp(g.rescue.x, 9, W - 9); g.rescue = null;
      }
      p.alive = true; p.safe = T.player.invulnerable; p.cooldown = 0;
      return;
    }
    p.x = clamp(p.x + GB.input.dir() * T.player.speed * dt, p.dual ? 17 : 9, W - (p.dual ? 17 : 9));
    p.cooldown -= dt;
    if (p.safe > 0) p.safe -= dt;
    if (g.phase === 'fight' && GB.input.fire() && p.cooldown <= 0 && new Set(g.bullets.map(b => b.volley)).size < T.player.maxBullets) {
      // 합체 중에는 2발이 한 묶음이다. 제한은 묶음으로 세어 2발씩 두 번까지 나간다.
      const volley = {};
      for (const off of ships()) g.bullets.push({ x: p.x + off, y: p.y - 10, volley, dead: false });
      p.cooldown = T.player.fireInterval;
      g.shots += ships().length;
      GB.sound.play('shoot');
    }
  }

  function collide() {
    const p = g.player, enemies = g.formation ? g.formation.enemies : [];
    for (const b of g.bullets) {
      for (const e of enemies) {
        if (e.captive && !e.dead && Math.abs(b.x - e.x) < 7 && Math.abs(b.y - captiveY(e)) < 6) {
          // 끌려간 전투기를 직접 쏘면 구출할 수 없다
          b.dead = true;
          e.captive = false;
          boom(e.x, captiveY(e));
          GB.sound.play('playerHit');
          break;
        }
        if (e.dead || e.state === 'wait' || Math.abs(b.x - e.x) >= 8 || Math.abs(b.y - e.y) >= 7) continue;
        b.dead = true;
        g.hits++;
        GB.sound.play('enemyHit');
        if (--e.hp <= 0) killEnemy(e);
        break;
      }
    }
    if (!p.alive || p.safe > 0 || (g.formation && g.formation.bonus)) return; // 보너스 단계에서는 부딪혀도 피해가 없다
    for (const off of ships()) {
      const x = p.x + off;
      const b = g.enemyBullets.find(b => Math.abs(b.x - x) < 6 && Math.abs(b.y - p.y) < 7);
      const e = b ? null : enemies.find(e => !e.dead && e.state !== 'wait' && Math.abs(e.x - x) < 11 && Math.abs(e.y - p.y) < 10);
      if (!b && !e) continue;
      if (b) b.dead = true;
      if (e) { e.dead = true; boom(e.x, e.y); if (e.captive) boom(e.x, captiveY(e), .1); }
      hitPlayer(off);
      return;
    }
    const boss = beamOk() && enemies.find(e => !e.dead && e.state === 'beam' &&
      g.formation.beamLevel(e) === 1 && Math.abs(e.x - p.x) < T.beam.reach);
    if (boss) {
      boss.state = 'pull';
      p.alive = false;
      g.capture = { boss, x: p.x, y: p.y };
      GB.sound.play('playerHit');
    }
  }

  // 마지막 1대이거나 합체 중(또는 합체하러 내려오는 중)이면 납치 광선을 쏘지 않는다
  const beamOk = () => g.lives > 1 && !g.player.dual && !g.rescue;

  function step(dt) {
    g.clock += dt;
    GB.stars.update(dt);
    for (const b of g.booms) b.t += dt;
    g.booms = g.booms.filter(b => b.t < .32);
    if (g.state === 'over') { g.timer += dt; return; }
    if (g.state !== 'play') return;

    updatePlayer(dt);
    if (g.state !== 'play') return;
    if (g.rescue) updateRescue(dt);
    if (g.notice && (g.notice.t -= dt) <= 0) g.notice = null;
    const p = g.player;

    if (g.formation) g.formation.update(dt, { x: p.x, canDive: p.alive, beamOk: beamOk(), shoot: enemyShoot });
    for (const b of g.bullets) { b.y -= T.player.bulletSpeed * dt; if (b.y < 14) b.dead = true; }
    for (const b of g.enemyBullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > H || b.x < -4 || b.x > W + 4) b.dead = true;
    }
    collide();
    g.bullets = g.bullets.filter(b => !b.dead);
    g.enemyBullets = g.enemyBullets.filter(b => !b.dead);
    if (g.formation) g.formation.sweep();

    if (g.phase === 'intro') {
      g.timer -= dt;
      if (g.timer <= 0) { g.phase = 'fight'; g.formation = GB.isBonus(g.stage) ? GB.createBonus(g.stage) : GB.createFormation(g.stage); }
    } else if (g.phase === 'fight') {
      // 구출한 전투기가 붙을 때까지 기다린 뒤 넘어간다
      if (g.formation.enemies.length || !p.alive || g.rescue) return;
      g.phase = g.formation.bonus ? 'result' : 'clear';
      g.timer = g.formation.bonus ? T.bonus.resultTime : 1;
      if (g.bonusHits === BONUS_COUNT) addScore(T.bonus.perfect);
      g.enemyBullets = [];
      GB.sound.play('clear');
    } else {
      g.timer -= dt;
      if (g.timer <= 0) { g.stage++; beginStage(); }
    }
  }

  // ---------- 그리기 ----------
  const text = (s, x, y, c, a) => GB.text(ctx, s, x, y, c, a);
  const blink = sec => g.clock % (sec * 2) < sec;

  function drawBadges() {
    let n = g.stage, x = W - 4;
    const list = [];
    for (const [v, img] of [[10, S.badge10], [5, S.badge5], [1, S.badge1]]) while (n >= v) { list.push(img); n -= v; }
    for (const img of list.slice(0, 12).reverse()) { x -= img.width; ctx.drawImage(img, x, 276); x -= 1; }
  }

  function drawHud() {
    if (g.state !== 'play' || blink(.4)) text('1UP', 24, 1, C.r);
    text(g.score || '00', 56, 10, C.w, 'right');
    text('HIGH SCORE', W / 2, 1, C.r, 'center');
    text(g.hi || '00', W / 2 + 24, 10, C.w, 'right');
    if (g.state !== 'play') return;
    // 남은 전투기: 지금 조종 중이거나 끌려가는 중인 전투기는 빼고 센다
    const spare = Math.max(0, g.lives - (g.player.alive ? ships().length : g.capture ? 1 : 0));
    for (let i = 0; i < Math.min(spare, 6); i++) ctx.drawImage(S.player, 2 + i * 17, 271);
    drawBadges();
  }

  // 납치 광선: 반투명 없이 색 띠가 아래로 흐른다
  function drawBeam(e, level) {
    const top = Math.round(e.y) + 9, bottom = PLAYER_Y + 8, end = top + (bottom - top) * level;
    const bands = [C.c, C.b, C.w, C.b], flow = Math.floor(g.clock * 24);
    for (let y = top; y < end; y += 2) {
      const half = Math.round(5 + 19 * (y - top) / (bottom - top));
      ctx.fillStyle = bands[(((y >> 2) - flow) % 4 + 4) % 4];
      ctx.fillRect(Math.round(e.x) - half, y, half * 2, 1);
    }
  }

  function drawPlay() {
    const wing = Math.floor(g.clock / .5) % 2;
    if (g.formation) for (const e of g.formation.enemies) {
      if (e.state === 'wait') continue;
      const level = g.formation.beamLevel(e);
      if (level) drawBeam(e, level);
      if (e.captive) GB.sprite(S.captive, e.x, captiveY(e));
      GB.sprite((e.type === 'boss' && e.hp < 2 ? S.bossHurt : S[e.type])[wing], e.x, e.y);
    }
    for (const b of g.bullets) {
      ctx.fillStyle = C.c; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 4, 2, 8);
      ctx.fillStyle = C.w; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 4, 2, 3);
    }
    for (const b of g.enemyBullets) {
      ctx.fillStyle = C.r; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 3, 2, 6);
      ctx.fillStyle = C.y; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y), 2, 3);
    }
    const p = g.player;
    if (p.alive && (p.safe <= 0 || Math.floor(p.safe / .08) % 2)) for (const off of ships()) GB.sprite(S.player, p.x + off, p.y);
    if (g.capture) GB.sprite(S.player, g.capture.x, g.capture.y);
    if (g.rescue) GB.sprite(S.player, g.rescue.x, g.rescue.y);
    if (g.notice) text(g.notice.s, W / 2, 152, C.r, 'center');
    if (g.phase === 'intro') {
      text(GB.isBonus(g.stage) ? 'BONUS STAGE' : 'STAGE ' + g.stage, W / 2, 136, C.c, 'center');
      text('READY', W / 2, 152, C.y, 'center');
    }
    if (g.phase === 'result') {
      const perfect = g.bonusHits === BONUS_COUNT;
      text('HITS ' + g.bonusHits, W / 2, 128, C.c, 'center');
      if (perfect && blink(.2)) text('PERFECT!', W / 2, 108, C.r, 'center');
      text('BONUS ' + (g.bonusHits * T.bonus.score + (perfect ? T.bonus.perfect : 0)), W / 2, 144, C.y, 'center');
    }
  }

  function drawTitle() {
    text('GALAXY', W / 2, 72, C.y, 'center');
    text('BLASTER', W / 2, 84, C.r, 'center');
    const wing = Math.floor(g.clock / .5) % 2;
    [['boss', '150', '400'], ['elite', '80', '160'], ['grunt', '50', '100']].forEach(([type, a, b], i) => {
      const y = 140 + i * 20;
      GB.sprite(S[type][wing], 64, y);
      text(a, 120, y - 4, C.w, 'right');
      text(b, 176, y - 4, C.w, 'right');
    });
    text('WAIT', 120, 120, C.c, 'right');
    text('FLY', 176, 120, C.c, 'right');
    if (g.startStage) text('TEST STAGE ' + g.startStage, W / 2, 204, C.y, 'center');
    if (blink(.5)) text(GB.input.isTouch() ? 'TAP TO START' : 'PRESS ENTER', W / 2, 220, C.w, 'center');
  }

  function drawOver() {
    if (g.test) text('TEST PLAY', W / 2, 72, C.y, 'center'); // 기록이 남지 않는 판
    text('GAME OVER', W / 2, 88, C.r, 'center');
    const ratio = g.shots ? (g.hits / g.shots * 100).toFixed(1) + '%' : '0.0%';
    [['SCORE', g.score], ['STAGE', g.stage], ['SHOTS', g.shots], ['HITS', g.hits], ['HIT RATE', ratio]].forEach(([k, v], i) => {
      text(k, 40, 120 + i * 16, C.c);
      text(v, 184, 120 + i * 16, C.w, 'right');
    });
    if (g.timer > 1 && blink(.5)) text(GB.input.isTouch() ? 'TAP' : 'PRESS ENTER', W / 2, 224, C.y, 'center');
  }

  function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    GB.stars.draw();
    if (g.state === 'title') drawTitle();
    else if (g.state === 'over') drawOver();
    else drawPlay();
    for (const b of g.booms) if (b.t >= 0) GB.sprite(S.boom[Math.min(3, Math.floor(b.t / .08))], b.x, b.y);
    drawHud();
    if (g.paused) {
      ctx.fillStyle = '#000'; ctx.fillRect(72, 128, 80, 24);
      text('PAUSED', W / 2, 136, C.y, 'center');
    }
  }

  // ---------- 반복 실행 ----------
  // 화면 주사율과 상관없이 1/120초씩 나눠 계산하므로 60Hz와 120Hz에서 속도가 같다
  const STEP = 1 / 120;
  let last = performance.now(), rest = 0;
  function frame(now) {
    rest += clamp((now - last) / 1000, 0, .1);
    last = now;
    while (rest >= STEP - 1e-9) { rest -= STEP; if (!g.paused) step(STEP); }
    // 시작 소리와 단계를 깬 소리가 나는 동안에는 배경음악을 쉰다
    GB.sound.music(g.state === 'play' && !g.paused && g.phase !== 'clear' && g.phase !== 'result' &&
      !(g.phase === 'intro' && g.timer > 1.6));
    draw();
    requestAnimationFrame(frame);
  }
  GB.resize();
  requestAnimationFrame(frame);
})();
