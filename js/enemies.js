// 적: 편대 배치, 곡선 입장, 급강하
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

  GB.createFormation = function (stage) {
    const cfg = GB.stageConfig(stage);
    const route = ROUTES[(stage - 1) % ROUTES.length];
    const enemies = [];
    let sway = 0, swayDir = 1, diveTimer = cfg.diveInterval;

    GROUPS.forEach((group, g) => {
      const curve = g % 2 ? route.b : route.a;
      group.forEach((s, i) => {
        const flip = route.twin ? i % 2 : (g >> 1) % 2;
        enemies.push({
          type: s.type, row: s.row, col: s.col, hp: T.enemy[s.type].hp,
          // wait(차례 기다림) → enter(곡선) → join(자리로) → form(대기) → dive(급강하) → join …
          state: 'wait', x: -99, y: -99, t: 0, d: 0, path: curve[flip],
          delay: g * T.enter.groupGap + (route.twin ? i >> 1 : i) * T.enter.spacing,
          x0: 0, side: 1, shots: 0, nextShotY: 0, dead: false
        });
      });
    });

    const slotX = e => W / 2 + (e.col - 4.5) * 18 + sway;
    const slotY = e => 42 + e.row * 16;

    function startDive(e) {
      e.state = 'dive';
      e.t = 0;
      e.x0 = e.x;
      e.side = e.x < W / 2 ? 1 : -1;
      e.shots = T.enemy[e.type].shots;
      e.nextShotY = 110 + Math.random() * 40;
    }

    // 떠오르듯 출발해 아래로 내려간다. 종류마다 휘는 모양이 다르다.
    function dive(e, dt, targetX) {
      e.t += dt;
      const v = T.diveSpeed;
      e.y += (-45 + (v + 45) * Math.min(1, e.t / 0.6)) * dt;
      if (e.type === 'grunt') {
        e.x = e.x0 + e.side * 26 * Math.sin(e.t * 3.4);
      } else if (e.type === 'elite') {
        const k = Math.min(1, e.t / 3);
        e.x = e.x0 + (targetX - e.x0) * k * 0.6 + e.side * 64 * Math.sin(e.t * 1.7);
        e.x0 += clamp(targetX - e.x0, -14, 14) * dt;
      } else {
        e.x0 += clamp(targetX - e.x0, -45, 45) * dt;
        e.x = e.x0 + e.side * 18 * Math.sin(e.t * 2.6);
      }
      e.x = clamp(e.x, 9, W - 9);
    }

    return {
      enemies,
      count(state) { return enemies.reduce((n, e) => n + (e.state === state ? 1 : 0), 0); },
      update(dt, targetX, canDive, shoot) {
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
            if (e.d >= e.path[e.path.length - 1].d) e.state = 'join';
          } else if (e.state === 'join') {
            const dx = slotX(e) - e.x, dy = slotY(e) - e.y, dist = Math.hypot(dx, dy);
            const step = T.enter.speed * dt;
            if (dist <= step + 0.5) e.state = 'form';
            else { e.x += dx / dist * step; e.y += dy / dist * step; }
          } else if (e.state === 'dive') {
            dive(e, dt, targetX);
            if (e.shots > 0 && e.y > e.nextShotY && e.y < 215) {
              e.shots--;
              e.nextShotY = e.y + 26;
              shoot(e);
            }
            if (e.y > H + 10) { e.y = -12; e.x = slotX(e); e.state = 'join'; }
          }
          if (e.state === 'form') { e.x = slotX(e); e.y = slotY(e); }
        }

        // 모두 자리를 잡은 뒤부터 급강하한다. 마지막 1마리까지 계속한다.
        const entering = enemies.some(e => e.state === 'wait' || e.state === 'enter');
        if (!canDive || entering) return;
        diveTimer -= dt;
        if (diveTimer <= 0 && this.count('dive') < cfg.maxDivers) {
          const ready = enemies.filter(e => e.state === 'form');
          if (ready.length) {
            startDive(ready[Math.floor(Math.random() * ready.length)]);
            diveTimer = enemies.length <= T.rush.count ? T.rush.diveInterval : cfg.diveInterval;
          }
        }
      },
      sweep() { for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1); }
    };
  };
})();
