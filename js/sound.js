// 소리: 음원 파일 없이 실시간으로 만든다. 1차에서는 v1 효과음을 그대로 쓴다(새 소리와 음악은 3차).
(() => {
  'use strict';
  let ac = null, muted = false;

  function tone(freq, dur, type, vol, slide, delay) {
    if (muted || !ac) return;
    try {
      const t = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + dur);
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  const sounds = {
    start() { tone(523, .12, 'square', .06); tone(784, .2, 'square', .06, 0, .12); },
    clear() { tone(659, .12, 'square', .06); tone(988, .25, 'square', .06, 0, .13); },
    shoot() { tone(880, .08, 'square', .045, -500); },
    enemyShoot() { tone(300, .1, 'triangle', .04, -150); },
    enemyHit() { tone(180, .22, 'sawtooth', .06, -110); },
    playerHit() { tone(120, .5, 'sawtooth', .09, -90); },
    gameOver() { tone(220, .6, 'sawtooth', .07, -180); }
  };

  GB.sound = {
    // 브라우저가 막지 않도록 사용자가 누른 순간에 부른다
    unlock() {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state !== 'running') { const p = ac.resume(); if (p) p.catch(() => {}); }
      } catch (e) { ac = null; }
    },
    play(name) { sounds[name](); },
    toggle() { muted = !muted; return !muted; }
  };
})();
