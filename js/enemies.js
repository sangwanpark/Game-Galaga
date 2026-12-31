// 적: 편대 배치, 곡선 입장, 급강하, 납치 광선, 보너스 단계
(() => {
  'use strict';
  const T = GB.TUNING, W = GB.W, H = GB.H;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- 입장 경로 ----------
  // 점을 부드럽게 잇는 곡선(Catmull-Rom)을 잘게 나눠, 이동한 거리로 위치를 찾는다
  function makePath(points, flip) {
    const p = points.map(([x, y]) => [flip ? W - x : x, y]);
    const out = [{ x: p[0][0], y: p[0][1], d: 0 }];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      for (let k = 1; k <= 16; k++) {
        const t = k / 16, t2 = t * t, t3 = t2 * t;
        const f = n => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - e[n]) * t2 +
          (3 * b[n] - a[n] - 3 * c[n] + e[n]) * t3);
        const x = f(0), y = f(1), last = out[out.length - 1];
        out.push({ x, y, d: last.d + Math.hypot(x - last.x, y - last.y) });
      }
    }
    return out;
  }

  // 4종. 단계마다 번갈아 쓴다. 한 종은 두 곡선을 묶고, 조마다 좌우를 뒤집는다.
  // twin이면 한 조가 양쪽으로 갈라져 동시에 들어온다.
  const ROUTES = GB.ROUTES = [
    { a: [[92, -12], [88, 40], [60, 100], [28, 150], [40, 200], [76, 196], [88, 156], [80, 120]],
      b: [[-12, 214], [40, 208], [84, 184], [96, 140], [64, 116], [36, 144], [60, 180], [100, 150]] },
    { a: [[-12, 60], [60, 90], [150, 120], [196, 170], [160, 210], [110, 190], [110, 140]],
      b: [[60, -12], [40, 60], [60, 120], [120, 150], [170, 120], [150, 84]] },
    { a: [[200, -12], [190, 50], [60, 80], [40, 130], [160, 160], [180, 200], [120, 210], [90, 170]],
      b: [[-12, 180], [50, 150], [112, 190], [170, 150], [130, 110], [96, 140]] },
    { twin: true,
      a: [[100, -12], [96, 60], [50, 110], [24, 170], [64, 204], [100, 170]],
      b: [[-12, 120], [40, 160], [90, 180], [96, 130], [60, 110]] }
  ].map(r => ({
    twin: !!r.twin,
    a: [makePath(r.a, false), makePath(r.a, true)],
    b: [makePath(r.b, false), makePath(r.b, true)]
  }));

  // 보너스 단계: 화면을 가로질러 나가는 경로 4종. 보너스 단계마다 번갈아 쓴다.
  const BONUS_ROUTES = [
    { a: [[92, -12], [88, 60], [50, 130], [70, 190], [120, 170], [170, 110], [236, 80]],
      b: [[-12, 200], [60, 190], [130, 150], [120, 90], [70, 100], [60, 160], [120, 205], [236, 190]] },
    { a: [[-12, 50], [70, 70], [160, 110], [180, 170], [130, 200], [80, 160], [100, 90], [150, -12]],
      b: [[60, -12], [50, 90], [90, 180], [150, 180], [170, 90], [160, -12]] },
    { a: [[112, -12], [112, 70], [40, 120], [50, 190], [112, 150], [174, 190], [184, 120], [120, 60], [236, 30]],
      b: [[-12, 120], [60, 170], [112, 110], [164, 170], [236, 120]] },
    { a: [[200, -12], [160, 60], [60, 90], [40, 160], [110, 200], [190, 170], [190, 100], [120, 60], [-12, 60]],
      b: [[-12, 190], [80, 200], [150, 160], [110, 100], [60, 150], [110, 200], [236, 170]] }
  ].map(r => ({
    a: [makePath(r.a, false), makePath(r.a, true)],
    b: [makePath(r.b, false), makePath(r.b, true)]
  }));

  function pointAt(path, d) {
    let lo = 0, hi = path.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m].d <= d) lo = m; else hi = m; }
    const p = path[lo], q = path[hi], t = (d - p.d) / (q.d - p.d || 1);
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  }

  // ---------- 편대 ----------
  // 대장 4, 정예병 8+8, 졸병 10+10 = 40마리. 8마리씩 다섯 조로 들어온다.
  const slot = (type, row, ...cols) => cols.map(col => ({ type, row, col }));
  const GROUPS = [
    [...slot('grunt', 3, 3, 4, 5, 6), ...slot('elite', 1, 3, 4, 5, 6)],
    [...slot('boss', 0, 3, 4, 5, 6), ...slot('elite', 2, 3, 4, 5, 6)],
    [...slot('elite', 1, 1, 2, 7, 8), ...slot('elite', 2, 1, 2, 7, 8)],
    [...slot('grunt', 3, 1, 2, 7, 8), ...slot('grunt', 4, 3, 4, 5, 6)],
    [...slot('grunt', 3, 0, 9), ...slot('grunt', 4, 0, 1, 2, 7, 8, 9)]
  ];

  function newEnemy(s, path, delay) {
    return {
      type: s.type, row: s.row, col: s.col, hp: T.enemy[s.type].hp,
      // wait(차례 기다림) → enter(곡선) → join(자리로) → form(대기) → dive(급강하) → join …
      // 대장의 납치: aim(광선 쏠 곳으로) → beam(광선) → 못 잡으면 dive, 잡으면 pull(끌어올림) → join
      // 12단계부터: dive → back(아래에서 되돌아옴) → join
      state: 'wait', x: -99, y: -99, t: 0, d: 0, path, delay,
      x0: 0, curve0: 0, side: 1, shots: 0, nextShotY: 0, dead: false,
      squad: null,      // 함께 급강하하는 조. 동시 급강하 제한은 조 단위로 센다
      leader: null, ox: 0, oy: 0, // 대장을 따라가는 부하의 출발 간격
      captive: false,   // 끌고 있는 전투기
      enterShotAt: -1   // 입장 경로에서 총을 쏘는 지점
    };
  }

  function sweep(enemies) {
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
  }

  GB.createFormation = function (stage) {
    const cfg = GB.stageConfig(stage), attacks = cfg.attacks, B = T.beam;
    const route = ROUTES[(stage - 1) % ROUTES.length];
    const enemies = [];
    let sway = 0, swayDir = 1, diveTimer = cfg.diveInterval;
    let launches = 0, bossTurns = 0;

    GROUPS.forEach((group, g) => {
      const curve = g % 2 ? route.b : route.a;
      group.forEach((s, i) => {
        const flip = route.twin ? i % 2 : (g >> 1) % 2;
        const e = newEnemy(s, curve[flip], g * T.enter.groupGap + (route.twin ? i >> 1 : i) * T.enter.spacing);
        if (attacks.enterShot && Math.random() < T.enterShot) {
          e.enterShotAt = e.path[e.path.length - 1].d * (0.15 + Math.random() * 0.6);
        }
        enemies.push(e);
      });
    });

    const slotX = e => W / 2 + (e.col - 4.5) * 18 + sway;
    const slotY = e => 42 + e.row * 16;
    const squads = () => new Set(enemies.filter(e => e.squad).map(e => e.squad)).size;
    const pick = list => list[Math.floor(Math.random() * list.length)];

    function startDive(e, squad) {
      e.state = 'dive';
      e.squad = squad;
      e.t = e.curve0 = 0;
      e.x0 = e.x;
      e.side = e.x < W / 2 ? 1 : -1;
      e.shots = T.enemy[e.type].shots;
      e.nextShotY = 110 + Math.random() * 40;
    }

    function join(e) { e.state = 'join'; e.squad = e.leader = null; }

    function launch(ready, beamOk, onDive) {
      const bosses = ready.filter(e => e.type === 'boss');
      const bossTurn = attacks.beam && bosses.length > 0 && launches++ % T.bossEvery === 0;
      let e = pick(ready), beamTurn = false;
      if (bossTurn) {
        // 부하와 함께 하강이 나오는 단계부터는 그것을 먼저, 그 전에는 광선을 먼저 한다
        beamTurn = bossTurns++ % 2 === (attacks.escort ? 1 : 0);
        // 전투기를 끌고 있는 대장이 있으면 먼저 내려보내 구출할 기회를 준다
        e = bosses.find(b => b.captive) || pick(bosses);
      }
      const squad = {};
      startDive(e, squad);
      onDive();
      if (e.type !== 'boss' || e.captive) return;
      const busy = enemies.some(o => o.captive || o.state === 'aim' || o.state === 'beam');
      if (beamTurn && beamOk && !busy) {
        e.state = 'aim';
      } else if (attacks.escort) {
        // 가까운 정예병부터, 없으면 졸병이 따라간다
        ready.filter(o => o !== e && o.type !== 'boss')
          .sort((a, b) => (a.type === 'grunt') - (b.type === 'grunt') || Math.abs(a.x - e.x) - Math.abs(b.x - e.x))
          .slice(0, 2).sort((a, b) => a.x - b.x)
          .forEach((o, i) => {
            startDive(o, squad);
            o.leader = e; o.side = i ? 1 : -1;
            o.ox = o.x - e.x; o.oy = o.y - e.y;
          });
      }
    }

    // 떠오르듯 출발해 아래로 내려간다. 종류마다 휘는 모양이 다르다.
    function dive(e, dt, targetX) {
      e.t += dt;
      const lead = e.leader;
      if (lead) {
        if (!lead.dead && lead.state === 'dive') {
          const k = Math.min(1, e.t / 0.8);
          e.x = clamp(lead.x + e.ox + (e.side * 17 - e.ox) * k, 9, W - 9);
          e.y = lead.y + e.oy + (-10 - e.oy) * k;
          return;
        }
        // 대장이 격추되면 그 자리에서 혼자 내려간다
        e.leader = null; e.x0 = e.x; e.t = e.curve0 = 0.6;
      }
      const v = T.diveSpeed, t = e.t - e.curve0; // 휘는 모양은 curve0부터 새로 시작한다
      e.y += (-45 + (v + 45) * Math.min(1, e.t / 0.6)) * dt;
      if (e.type === 'grunt') {
        e.x = e.x0 + e.side * 26 * Math.sin(t * 3.4);
      } else if (e.type === 'elite') {
        const k = Math.min(1, t / 3);
        e.x = e.x0 + (targetX - e.x0) * k * 0.6 + e.side * 64 * Math.sin(t * 1.7);
        e.x0 += clamp(targetX - e.x0, -14, 14) * dt;
      } else {
        e.x0 += clamp(targetX - e.x0, -45, 45) * dt;
        e.x = e.x0 + e.side * 18 * Math.sin(t * 2.6);
      }
      e.x = clamp(e.x, 9, W - 9);
    }

    // 광선을 쏠 높이까지 전투기 쪽으로 내려간다
    function aim(e, dt, targetX) {
      e.t += dt;
      e.y = Math.min(B.y, e.y + (-45 + (T.diveSpeed + 45) * Math.min(1, e.t / 0.6)) * dt);
      const goal = clamp(targetX, 30, W - 30);
      e.x += clamp(goal - e.x, -80 * dt, 80 * dt);
      if (e.y >= B.y) { e.state = 'beam'; e.t = 0; }
    }

    // 광선을 그만두고 이어서 급강하한다
    function dropFromBeam(e) {
      e.state = 'dive'; e.t = e.curve0 = 0.6;
      e.x0 = e.x;
      e.nextShotY = e.y + 26;
    }

    function atBottom(e, targetX) {
      if (attacks.comeBack && !e.captive && Math.random() < T.comeBack) {
        // 갑자기 부딪히지 않도록 전투기에서 먼 쪽에서 올라온다
        e.state = 'back'; e.leader = null; e.t = 0; e.y = H + 10;
        e.x0 = clamp(targetX + (targetX < W / 2 ? 1 : -1) * (60 + Math.random() * 40), 16, W - 16);
        e.x = e.x0;
      } else {
        e.y = -12; e.x = slotX(e); join(e);
      }
    }

    return {
      enemies,
      count(state) { return enemies.reduce((n, e) => n + (e.state === state ? 1 : 0), 0); },
      squads,
      // 광선이 뻗은 정도 0~1. 1일 때만 전투기에 닿는다.
      beamLevel(e) {
        if (e.state === 'pull') return 1;
        return e.state === 'beam' ? clamp(Math.min(e.t, B.time - e.t) / B.grow, 0, 1) : 0;
      },
      join,
      // target: { x, canDive(전투기가 살아 있는지), beamOk(납치해도 되는 상황인지), shoot(e), onDive(한 조가 급강하를 시작할 때) }
      update(dt, target) {
        sway += swayDir * T.sway.speed * dt;
        if (Math.abs(sway) >= T.sway.range) { sway = T.sway.range * swayDir; swayDir = -swayDir; }

        for (const e of enemies) {
          if (e.state === 'wait') {
            e.delay -= dt;
            if (e.delay <= 0) e.state = 'enter';
          }
          if (e.state === 'enter') {
            e.d += T.enter.speed * dt;
            const p = pointAt(e.path, e.d);
            e.x = p.x; e.y = p.y;
            if (e.enterShotAt >= 0 && e.d >= e.enterShotAt && e.y > 20 && e.y < 180) {
              e.enterShotAt = -1;
              target.shoot(e);
            }
            if (e.d >= e.path[e.path.length - 1].d) e.state = 'join';
          } else if (e.state === 'join') {
            const dx = slotX(e) - e.x, dy = slotY(e) - e.y, dist = Math.hypot(dx, dy);
            const step = T.enter.speed * dt;
            if (dist <= step + 0.5) e.state = 'form';
            else { e.x += dx / dist * step; e.y += dy / dist * step; }
          } else if (e.state === 'aim') {
            aim(e, dt, target.x);
            if (!target.beamOk) dropFromBeam(e);
          } else if (e.state === 'beam') {
            e.t += dt;
            // 도중에 마지막 1대가 되거나 합체하면 광선을 거둔다
            if (e.t >= B.time || !target.beamOk) dropFromBeam(e);
          } else if (e.state === 'dive') {
            dive(e, dt, target.x);
            if (e.shots > 0 && e.y > e.nextShotY && e.y < 215) {
              e.shots--;
              e.nextShotY = e.y + 26;
              target.shoot(e);
            }
            if (e.y > H + 10) atBottom(e, target.x);
          } else if (e.state === 'back') {
            e.t += dt;
            e.y -= T.diveSpeed * dt;
            e.x = clamp(e.x0 + e.side * 14 * Math.sin(e.t * 3), 9, W - 9);
            if (e.y < 170) join(e);
          }
          if (e.state === 'form') { e.x = slotX(e); e.y = slotY(e); }
        }

        // 모두 자리를 잡은 뒤부터 급강하한다. 마지막 1마리까지 계속한다.
        const entering = enemies.some(e => e.state === 'wait' || e.state === 'enter');
        if (!target.canDive || entering) return;
        diveTimer -= dt;
        if (diveTimer <= 0 && squads() < cfg.maxDivers) {
          const ready = enemies.filter(e => e.state === 'form');
          if (ready.length) {
            launch(ready, target.beamOk, target.onDive);
            diveTimer = enemies.length <= T.rush.count ? Math.min(T.rush.diveInterval, cfg.diveInterval) : cfg.diveInterval;
          }
        }
      },
      sweep() { sweep(enemies); }
    };
  };

  // 보너스 단계: 8마리씩 다섯 번 지나가기만 한다. 대장도 1발이면 격추된다.
  GB.createBonus = function (stage) {
    const route = BONUS_ROUTES[((stage - 3) / 4) % BONUS_ROUTES.length];
    const enemies = [];
    GROUPS.forEach((group, g) => group.forEach((s, i) => {
      const e = newEnemy(s, (g % 2 ? route.b : route.a)[(g >> 1) % 2], g * T.bonus.groupGap + i * T.enter.spacing);
      e.hp = 1;
      enemies.push(e);
    }));
    return {
      enemies, bonus: true,
      beamLevel: () => 0,
      update(dt) {
        for (const e of enemies) {
          if (e.state === 'wait') { e.delay -= dt; if (e.delay <= 0) e.state = 'enter'; }
          if (e.state !== 'enter') continue;
          e.d += T.enter.speed * dt;
          const p = pointAt(e.path, e.d);
          e.x = p.x; e.y = p.y;
          if (e.d >= e.path[e.path.length - 1].d) e.dead = true; // 놓친 적은 점수 없이 사라진다
        }
      },
      sweep() { sweep(enemies); }
    };
  };
})();
