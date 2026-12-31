// 화면: 224×288 캔버스, 별, 기기 화소의 정수배로 키우기
(() => {
  'use strict';
  const W = GB.W = 224, H = GB.H = 288;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  GB.ctx = ctx;

  const stageEl = document.getElementById('stage');
  const appEl = document.getElementById('app');

  const topbarEl = document.getElementById('topbar');
  const helpEl = document.getElementById('help');
  const noticeEl = document.getElementById('saveNotice');

  // 어중간한 배율은 도트를 뭉개므로 실제 화소 기준 정수배만 쓴다
  function fitScale(dpr) {
    const css = getComputedStyle(appEl);
    let availH = appEl.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    const availW = appEl.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    for (const el of appEl.children) {
      if (el === stageEl || getComputedStyle(el).position === 'fixed') continue;
      if (el.offsetHeight) availH -= el.offsetHeight + parseFloat(css.rowGap || 0);
    }
    return Math.max(1, Math.floor(Math.min(availW * dpr / W, availH * dpr / H) + 1e-6));
  }

  GB.resize = function () {
    const dpr = window.devicePixelRatio || 1, body = document.body;
    // PC: 버튼과 안내를 양옆에 두면 화면을 더 키울 수 있다. 게임 화면과 겹치지 않을 때만 그렇게 한다.
    body.classList.toggle('side', !body.classList.contains('touch'));
    let scale = fitScale(dpr);
    if (body.classList.contains('side')) {
      const gutter = (appEl.clientWidth - W * scale / dpr) / 2;
      if (gutter < Math.max(topbarEl.offsetWidth, helpEl.offsetWidth, noticeEl.offsetWidth) + 24) { // 24: 창 끝과 게임 화면 사이 여백
        body.classList.remove('side');
        scale = fitScale(dpr);
      }
    }
    stageEl.style.width = (W * scale / dpr) + 'px';
    stageEl.style.height = (H * scale / dpr) + 'px';
    // 시작 위치도 화소 경계에 맞춘다
    stageEl.style.left = stageEl.style.top = '0px';
    const r = stageEl.getBoundingClientRect();
    stageEl.style.left = (Math.round(r.left * dpr) / dpr - r.left) + 'px';
    stageEl.style.top = (Math.round(r.top * dpr) / dpr - r.top) + 'px';
    GB.scale = scale;
  };
  window.addEventListener('resize', GB.resize);
  window.addEventListener('orientationchange', GB.resize);

  const colors = Object.values(GB.COLORS);
  const stars = [];
  for (let i = 0; i < 54; i++) {
    stars.push({
      x: Math.floor(Math.random() * W), y: Math.random() * H,
      v: [18, 34, 58][i % 3], c: colors[i % colors.length],
      blink: 0.5 + Math.random() * 0.8, t: Math.random() * 2
    });
  }
  GB.stars = {
    update(dt) {
      for (const s of stars) {
        s.t += dt;
        s.y += s.v * dt;
        if (s.y >= H) { s.y -= H; s.x = Math.floor(Math.random() * W); }
      }
    },
    draw() {
      for (const s of stars) {
        if (s.t % (s.blink * 2) < s.blink) continue;
        ctx.fillStyle = s.c;
        ctx.fillRect(s.x, Math.floor(s.y), 1, 1);
      }
    }
  };

  // x, y는 그림의 가운데
  GB.sprite = function (img, x, y) {
    ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
  };
})();
