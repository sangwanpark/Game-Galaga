(() => {
  'use strict';

  // ---------- 기본 설정 ----------
  const W = 480, H = 640;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const stageEl = document.getElementById('stage');
  const controlsEl = document.getElementById('controls');
  const utilEl = document.getElementById('util');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ovTitle');
  const ovText = document.getElementById('ovText');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  const muteBtn = document.getElementById('muteBtn');

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- 픽셀 아트 스프라이트 (코드로 직접 그림, 외부 이미지 없음) ----------
  const PAL = { w: '#f2f2f2', r: '#ff3b3b', b: '#2f6bff', y: '#ffe14a', g: '#38e07b', o: '#ff9a2e', c: '#4ee8ff' };

  function makeSprite(rows, s) {
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w * s; c.height = h * s;
    const x = c.getContext('2d');
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const ch = rows[j][i];
        if (ch !== '.') { x.fillStyle = PAL[ch]; x.fillRect(i * s, j * s, s, s); }
      }
    }
    return c;
  }

  const SPR = {
    player: makeSprite([
      '......w......',
      '.....www.....',
      '.....www.....',
      'r....wbw....r',
      'r...wwbww...r',
      'rr.wwwwwww.rr',
      'rwwwwwwwwwwwr',
      'wwwwwwwwwwwww',
      'wwr.wwwww.rww',
      'ww...r.r...ww'
    ], 3),
    boss: makeSprite([
      '..g.....g..',
      '..gg...gg..',
      '...ggggg...',
      '..ggoggog..',
      '.ggggggggg.',
      'gg.ggggg.gg',
      'g..g...g..g',
      '.g.......g.'
    ], 3),
    butterfly: makeSprite([
      'rr.......rr',
      'rrr.....rrr',
      'rrrr.b.rrrr',
      'rrrrrbrrrrr',
      '.rrrrbrrrr.',
      '..rrrrrrr..',
      '.rr.rrr.rr.',
      'rr.......rr'
    ], 3),
    bee: makeSprite([
      '..y.....y..',
      '...y...y...',
      '..yyyyyyy..',
      '.yybyyybyy.',
      'yyyyyyyyyyy',
      'y.yyyyyyy.y',
      'y.y.....y.y',
      '...yy.yy...'
    ], 3)
  };
  const ENEMY_SPR = [SPR.boss, SPR.butterfly, SPR.bee];
  const ENEMY_COLOR = ['#38e07b', '#ff3b3b', '#ffe14a'];

  // ---------- 사운드 (WebAudio, 파일 불필요) ----------
  let ac = null, muted = false;
  function initAudio() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function sfx(freq, dur, type, vol, slide) {
    if (muted || !ac) return;
    try {
      const t = ac.currentTime;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol || 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + dur);
    } catch (e) { /* 사운드 오류는 무시 */ }
  }

  // ---------- 입력 ----------
  const keys = { left: false, right: false, fire: false };
  const touch = { left: false, right: false, fire: false };

  window.addEventListener('keydown', (e) => {
    switch (e.code) {
      case 'ArrowLeft': keys.left = true; e.preventDefault(); break;
      case 'ArrowRight': keys.right = true; e.preventDefault(); break;
      case 'Space': keys.fire = true; e.preventDefault(); break;
      case 'Enter':
        if (state !== 'playing' && !e.repeat) startGame();
        break;
    }
  });
  window.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'ArrowLeft': keys.left = false; e.preventDefault(); break;
      case 'ArrowRight': keys.right = false; e.preventDefault(); break;
      case 'Space': keys.fire = false; e.preventDefault(); break;
    }
  });
  window.addEventListener('blur', () => {
    keys.left = keys.right = keys.fire = false;
    touch.left = touch.right = touch.fire = false;
  });

  function bindPad(id, name) {
    const el = document.getElementById(id);
    const on = (e) => { e.preventDefault(); touch[name] = true; el.classList.add('active'); };
    const off = (e) => { e.preventDefault(); touch[name] = false; el.classList.remove('active'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindPad('btnLeft', 'left');
  bindPad('btnRight', 'right');
  bindPad('btnFire', 'fire');

  startBtn.addEventListener('click', () => { startGame(); startBtn.blur(); });
  restartBtn.addEventListener('click', () => { startGame(); restartBtn.blur(); });
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
    muteBtn.blur();
  });

  // ---------- 게임 상태 ----------
  let state = 'title'; // title | playing | gameover
  let score = 0, hi = 0, lives = 3, level = 1;
  let player, bullets, ebullets, enemies, particles;
  let formOff = 0, formDir = 1;
  let shootTimer = 0, diveTimer = 0;
  let clearing = false, bannerT = 0;

  try { hi = parseInt(localStorage.getItem('galaxyBlasterHi') || '0', 10) || 0; } catch (e) { hi = 0; }

  // hi는 플레이 중에 score와 함께 올라가므로, 저장된 값(savedHi)과 비교해야 저장을 건너뛰지 않는다
  let savedHi = hi;
  function saveHi() {
    if (hi <= savedHi) return;
    try { localStorage.setItem('galaxyBlasterHi', String(hi)); savedHi = hi; } catch (e) { /* 저장이 막혀도 게임은 계속 */ }
  }

  const stars = [];
  for (let i = 0; i < 70; i++) {
    stars.push({
      x: Math.random() * W, y: Math.random() * H,
      v: rand(0.3, 2.2), s: Math.random() < 0.25 ? 2 : 1,
      c: ['#ffffff', '#4ee8ff', '#ffe14a', '#ff7a7a'][i % 4]
    });
  }

  function newPlayer() {
    return { x: W / 2, y: H - 80, alive: true, invuln: 0, cd: 0, timer: 0 };
  }

  function startGame() {
    initAudio();
    saveHi(); // 도중에 RESTART를 눌러도 직전 판의 최고 점수를 남긴다
    score = 0; lives = 3; level = 1;
    player = newPlayer();
    bullets = []; ebullets = []; enemies = []; particles = [];
    formOff = 0; formDir = 1;
    shootTimer = 90; diveTimer = 240;
    clearing = true; bannerT = 100;
    state = 'playing';
    overlay.classList.add('hidden');
    sfx(523, .12, 'square', .06); setTimeout(() => sfx(784, .2, 'square', .06), 120);
  }

  function endGame() {
    state = 'gameover';
    saveHi();
    ovTitle.innerHTML = 'GAME<br>OVER';
    ovText.innerHTML = 'SCORE ' + String(score).padStart(6, '0') + '<br>HIGH &nbsp;' + String(hi).padStart(6, '0');
    startBtn.textContent = 'RESTART';
    overlay.classList.remove('hidden');
    sfx(220, .6, 'sawtooth', .07, -180);
  }

  function slotPos(e) {
    return { x: W / 2 + (e.col - 3.5) * 48 + formOff, y: 100 + e.row * 38 };
  }

  function initWave() {
    enemies = [];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 8; col++) {
        enemies.push({
          col, row, type: row === 0 ? 0 : (row < 3 ? 1 : 2),
          state: 'enter', x: W / 2, y: -40,
          delay: (col + row * 2) * 8, side: (col % 2 ? 1 : -1),
          t: 0, sx0: 0, shots: 0, shootY: 0, dead: false
        });
      }
    }
    formOff = 0;
    ebullets = [];
  }

  function explode(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(0.8, 3.6);
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(20, 40), max: 40, c: color });
    }
  }

  function enemyFire(x, y) {
    const spd = Math.min(2.6 + level * 0.35, 5.5);
    let vx = 0;
    if (level >= 2 && player.alive) {
      const dy = Math.max(60, player.y - y);
      vx = clamp(((player.x - x) / dy) * spd * 0.5, -1.4, 1.4);
    }
    ebullets.push({ x, y: y + 12, vx, vy: spd, dead: false });
    sfx(300, .1, 'triangle', .04, -150);
  }

  // ---------- 업데이트 ----------
  function updateParticles(dt) {
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);
  }

  function hitPlayer() {
    const p = player;
    explode(p.x, p.y, '#ffffff', 22);
    explode(p.x, p.y, '#ff3b3b', 18);
    sfx(120, .5, 'sawtooth', .09, -90);
    lives = Math.max(0, lives - 1);
    p.alive = false;
    p.timer = lives > 0 ? 90 : 100;
  }

  function update(dt) {
    for (const s of stars) {
      s.y += s.v * dt;
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
    }
    if (state !== 'playing') { updateParticles(dt); return; }

    const p = player;

    // 플레이어
    if (p.alive) {
      const dir = ((keys.left || touch.left) ? -1 : 0) + ((keys.right || touch.right) ? 1 : 0);
      p.x = clamp(p.x + dir * 4.2 * dt, 24, W - 24);
      p.cd -= dt;
      if ((keys.fire || touch.fire) && p.cd <= 0 && bullets.length < 3) {
        bullets.push({ x: p.x, y: p.y - 20, dead: false });
        p.cd = 12;
        sfx(880, .08, 'square', .045, -500);
      }
      if (p.invuln > 0) p.invuln -= dt;
    } else {
      p.timer -= dt;
      if (p.timer <= 0) {
        if (lives > 0) { p.alive = true; p.x = W / 2; p.invuln = 120; p.cd = 0; }
        else { endGame(); return; }
      }
    }

    // 편대 좌우 이동
    const fs = 0.5 + level * 0.08;
    formOff += formDir * fs * dt;
    if (Math.abs(formOff) > 40) { formOff = 40 * Math.sign(formOff); formDir = -Math.sign(formOff); }

    // 적 이동
    const diveSpeed = Math.min(2.2 + level * 0.25, 4.5);
    for (const e of enemies) {
      const s = slotPos(e);
      if (e.state === 'enter') {
        if (e.delay > 0) { e.delay -= dt; continue; }
        e.y += 3.2 * dt;
        const prog = clamp((e.y + 40) / (s.y + 40), 0, 1);
        e.x = s.x + (1 - prog) * e.side * 160;
        if (e.y >= s.y) { e.y = s.y; e.x = s.x; e.state = 'form'; }
      } else if (e.state === 'form') {
        e.x = s.x; e.y = s.y;
      } else if (e.state === 'dive') {
        e.t += dt;
        e.y += diveSpeed * dt;
        e.x = clamp(e.sx0 + Math.sin(e.t * 0.05) * 70 * e.side, 20, W - 20);
        if (e.shots > 0 && e.y > e.shootY) { enemyFire(e.x, e.y); e.shots--; }
        if (e.y > H + 30) { e.y = -40; e.state = 'enter'; e.delay = 0; e.side = Math.random() < 0.5 ? -1 : 1; }
      }
    }

    const ready = enemies.filter(e => e.state === 'form');
    const entered = enemies.filter(e => e.state === 'form' || e.state === 'dive');

    // 급강하 공격
    if (!clearing) {
      diveTimer -= dt;
      if (diveTimer <= 0 && ready.length > 3) {
        const e = ready[Math.floor(Math.random() * ready.length)];
        e.state = 'dive'; e.t = 0; e.sx0 = e.x; e.side = Math.random() < 0.5 ? -1 : 1;
        e.shots = level > 2 ? 2 : 1; e.shootY = rand(140, 340);
        diveTimer = Math.max(50, 200 - level * 15) + rand(0, 80);
      }
      // 적 총알 발사
      shootTimer -= dt;
      if (shootTimer <= 0 && entered.length && ebullets.length < Math.min(3 + level, 8)) {
        const e = entered[Math.floor(Math.random() * entered.length)];
        enemyFire(e.x, e.y);
        shootTimer = Math.max(25, 90 - level * 8) * rand(0.5, 1.3);
      } else if (shootTimer <= 0) {
        shootTimer = 20;
      }
    }

    // 총알 이동
    for (const b of bullets) { b.y -= 9 * dt; if (b.y < -20) b.dead = true; }
    for (const b of ebullets) { b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > H + 20 || b.x < -20 || b.x > W + 20) b.dead = true; }

    // 플레이어 총알 vs 적
    for (const b of bullets) {
      if (b.dead) continue;
      for (const e of enemies) {
        if (e.dead || (e.state === 'enter' && e.delay > 0)) continue;
        if (Math.abs(b.x - e.x) < 17 && Math.abs(b.y - e.y) < 14) {
          e.dead = true; b.dead = true;
          score += 100;
          if (score > hi) hi = score;
          explode(e.x, e.y, ENEMY_COLOR[e.type], 14);
          sfx(180, .22, 'sawtooth', .06, -110);
          break;
        }
      }
    }

    // 적 총알 / 급강하 적 vs 플레이어
    if (p.alive && p.invuln <= 0) {
      for (const b of ebullets) {
        if (!b.dead && Math.abs(b.x - p.x) < 14 && Math.abs(b.y - p.y) < 14) { b.dead = true; hitPlayer(); break; }
      }
      if (p.alive) {
        for (const e of enemies) {
          if (e.dead || e.state !== 'dive') continue;
          if (Math.abs(e.x - p.x) < 24 && Math.abs(e.y - p.y) < 22) {
            e.dead = true; explode(e.x, e.y, ENEMY_COLOR[e.type], 14); hitPlayer(); break;
          }
        }
      }
    }

    bullets = bullets.filter(b => !b.dead);
    ebullets = ebullets.filter(b => !b.dead);
    enemies = enemies.filter(e => !e.dead);
    updateParticles(dt);

    // 스테이지 클리어 / 시작 배너
    if (clearing) {
      bannerT -= dt;
      if (bannerT <= 0) { clearing = false; initWave(); }
    } else if (enemies.length === 0) {
      clearing = true; bannerT = 130; level++;
      ebullets = [];
      sfx(659, .12, 'square', .06); setTimeout(() => sfx(988, .25, 'square', .06), 130);
    }
  }

  // ---------- 그리기 ----------
  function drawSprite(img, x, y) {
    ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
  }

  function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) { ctx.fillStyle = s.c; ctx.fillRect(Math.round(s.x), Math.round(s.y), s.s, s.s); }

    if (state === 'title') return;

    for (const e of enemies) {
      if (e.state === 'enter' && e.delay > 0) continue;
      drawSprite(ENEMY_SPR[e.type], e.x, e.y);
    }

    for (const b of bullets) {
      ctx.fillStyle = '#4ee8ff'; ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 8, 4, 14);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 8, 2, 6);
    }
    for (const b of ebullets) {
      ctx.fillStyle = '#ff9a2e'; ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 6, 4, 12);
      ctx.fillStyle = '#ffe14a'; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 4, 2, 6);
    }

    if (player.alive && (player.invuln <= 0 || Math.floor(player.invuln / 5) % 2 === 0)) {
      drawSprite(SPR.player, player.x, player.y);
    }

    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    }
    ctx.globalAlpha = 1;

    drawHUD();

    if (clearing && state === 'playing') {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 30px "Courier New", monospace';
      ctx.fillStyle = '#4ee8ff';
      ctx.fillText('STAGE ' + level, W / 2, H / 2 - 20);
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillStyle = '#ffe14a';
      ctx.fillText('GET READY!', W / 2, H / 2 + 16);
    }
  }

  function drawHUD() {
    ctx.textBaseline = 'top';
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff3b3b'; ctx.fillText('SCORE', 14, 8);
    ctx.fillStyle = '#fff'; ctx.fillText(String(score).padStart(6, '0'), 14, 28);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff3b3b'; ctx.fillText('HIGH', W / 2, 8);
    ctx.fillStyle = '#fff'; ctx.fillText(String(hi).padStart(6, '0'), W / 2, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff3b3b'; ctx.fillText('LIVES', W - 14, 8);
    ctx.fillStyle = '#fff'; ctx.fillText('x ' + lives, W - 14, 28);

    // 하단: 남은 목숨 아이콘 + 스테이지
    for (let i = 0; i < lives; i++) {
      ctx.drawImage(SPR.player, 12 + i * 30, H - 26, 24, 20);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#4ee8ff';
    ctx.fillText('STAGE ' + level, W - 14, H - 26);
  }

  // ---------- 화면 크기 맞춤 ----------
  function resize() {
    const availW = window.innerWidth - 24;
    const availH = window.innerHeight - controlsEl.offsetHeight - utilEl.offsetHeight - 40;
    const size = Math.max(200, Math.min(availW, availH * (W / H)));
    stageEl.style.width = size + 'px';
    stageEl.style.height = (size * H / W) + 'px';
    stageEl.style.setProperty('--u', String(size / W));
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  resize();

  // ---------- 메인 루프 ----------
  player = newPlayer(); bullets = []; ebullets = []; enemies = []; particles = [];
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(2.5, (now - last) / 16.667);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
