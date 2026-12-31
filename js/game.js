// 게임 진행: 상태, 충돌, 점수, 화면 표시, 반복 실행
(() => {
  'use strict';
  const T = GB.TUNING, S = GB.SPRITES, C = GB.COLORS, W = GB.W, H = GB.H, ctx = GB.ctx;
  const PLAYER_Y = 256;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const g = GB.game = {
    state: 'title',   // title | play | over
    paused: false,
    phase: 'intro',   // play 안에서: intro(단계 안내) | fight | clear
    timer: 0, clock: 0,
    score: 0, hi: GB.record.load(), lives: 0, stage: 1,
    shots: 0, hits: 0, extraIndex: 0,
    player: null, formation: null, bullets: [], enemyBullets: [], booms: []
  };

  function start() {
    Object.assign(g, {
      state: 'play', paused: false, score: 0, lives: T.player.lives, stage: 1,
      shots: 0, hits: 0, extraIndex: 0, bullets: [], enemyBullets: [], booms: [],
      player: { x: W / 2, y: PLAYER_Y, alive: true, safe: 0, cooldown: 0, timer: 0 }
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
  }

  function gameOver() {
    g.state = 'over';
    g.timer = 0;
    GB.record.save(g.hi);
    GB.sound.play('gameOver');
  }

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
    if (g.score > g.hi) g.hi = g.score;
    const next = T.player.extraLives[g.extraIndex];
    if (next && g.score >= next) { g.extraIndex++; g.lives++; }
  }

  function hitPlayer() {
    const p = g.player;
    boom(p.x, p.y); boom(p.x - 7, p.y + 4, .1); boom(p.x + 7, p.y - 3, .2);
    GB.sound.play('playerHit');
    g.lives--;
    p.alive = false;
    p.timer = g.lives > 0 ? 1.5 : 2;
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
      p.timer -= dt;
      if (p.timer > 0) return;
      if (g.lives <= 0) { gameOver(); return; }
      p.alive = true; p.x = W / 2; p.safe = T.player.invulnerable; p.cooldown = 0;
      return;
    }
    p.x = clamp(p.x + GB.input.dir() * T.player.speed * dt, 9, W - 9);
    p.cooldown -= dt;
    if (p.safe > 0) p.safe -= dt;
    if (g.phase === 'fight' && GB.input.fire() && p.cooldown <= 0 && g.bullets.length < T.player.maxBullets) {
      g.bullets.push({ x: p.x, y: p.y - 10, dead: false });
      p.cooldown = T.player.fireInterval;
      g.shots++;
      GB.sound.play('shoot');
    }
  }

  function collide() {
    const p = g.player, enemies = g.formation ? g.formation.enemies : [];
    for (const b of g.bullets) {
      for (const e of enemies) {
        if (e.dead || e.state === 'wait' || Math.abs(b.x - e.x) >= 8 || Math.abs(b.y - e.y) >= 7) continue;
        b.dead = true;
        g.hits++;
        GB.sound.play('enemyHit');
        if (--e.hp <= 0) {
          e.dead = true;
          addScore(e.state === 'form' ? T.enemy[e.type].form : T.enemy[e.type].fly);
          boom(e.x, e.y);
        }
        break;
      }
    }
    if (p.alive && p.safe <= 0) {
      const b = g.enemyBullets.find(b => Math.abs(b.x - p.x) < 6 && Math.abs(b.y - p.y) < 7);
      const e = b ? null : enemies.find(e => !e.dead && e.state !== 'wait' && Math.abs(e.x - p.x) < 11 && Math.abs(e.y - p.y) < 10);
      if (b) b.dead = true;
      if (e) { e.dead = true; boom(e.x, e.y); }
      if (b || e) hitPlayer();
    }
  }

  function step(dt) {
    g.clock += dt;
    GB.stars.update(dt);
    for (const b of g.booms) b.t += dt;
    g.booms = g.booms.filter(b => b.t < .32);
    if (g.state === 'over') { g.timer += dt; return; }
    if (g.state !== 'play') return;

    updatePlayer(dt);
    if (g.state !== 'play') return;
    const p = g.player;

    if (g.formation) g.formation.update(dt, p.x, p.alive, enemyShoot);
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
      if (g.timer <= 0) { g.phase = 'fight'; g.formation = GB.createFormation(g.stage); }
    } else if (g.phase === 'fight') {
      if (!g.formation.enemies.length && p.alive) { g.phase = 'clear'; g.timer = 1; g.enemyBullets = []; GB.sound.play('clear'); }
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
    // 남은 전투기: 지금 조종 중인 1대는 빼고 센다
    const spare = Math.max(0, g.lives - (g.player.alive ? 1 : 0));
    for (let i = 0; i < Math.min(spare, 6); i++) ctx.drawImage(S.player, 2 + i * 17, 271);
    drawBadges();
  }

  function drawPlay() {
    const wing = Math.floor(g.clock / .5) % 2;
    if (g.formation) for (const e of g.formation.enemies) {
      if (e.state === 'wait') continue;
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
    if (p.alive && (p.safe <= 0 || Math.floor(p.safe / .08) % 2)) GB.sprite(S.player, p.x, p.y);
    if (g.phase === 'intro') {
      text('STAGE ' + g.stage, W / 2, 136, C.c, 'center');
      text('READY', W / 2, 152, C.y, 'center');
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
    if (blink(.5)) text(GB.input.isTouch() ? 'TAP TO START' : 'PRESS ENTER', W / 2, 220, C.w, 'center');
  }

  function drawOver() {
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
    GB.sound.music(g.state === 'play' && !g.paused && g.phase !== 'clear' &&
      !(g.phase === 'intro' && g.timer > 1.6));
    draw();
    requestAnimationFrame(frame);
  }
  GB.resize();
  requestAnimationFrame(frame);
})();
