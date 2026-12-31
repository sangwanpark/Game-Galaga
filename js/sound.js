// 소리: 음원 파일 없이 실시간으로 만든다. 효과음은 아직 v1 것이다(새 효과음과 나머지 음악은 3차).
//
// 당시 오락기처럼 동시에 나는 음은 3개까지다. 배경음악은 2개(멜로디, 반주)를 쓰고 가장 먼저 양보한다.
//   효과음 1개: 음악 그대로 / 2개: 반주가 쉼 / 3개: 멜로디도 쉼
(() => {
  'use strict';
  const MAX_VOICES = 3;
  const AHEAD = 0.15; // 화면이 잠깐 끊겨도 음악이 이어지도록 이만큼 앞서 예약한다(초)

  let ac = null, muted = false, master = null;
  let melodyBus = null, bassBus = null;
  let voices = []; // 지금 나는 효과음 { end, rank, osc, gain }

  // ---------- 효과음 ----------
  // rank가 클수록 우선한다(PRD의 우선순위). notes: [주파수, 길이, 미끄러짐]
  const SOUNDS = {
    start:      { rank: 9, type: 'square',   vol: .06,  notes: [[523, .12], [784, .2]] },
    clear:      { rank: 9, type: 'square',   vol: .06,  notes: [[659, .13], [988, .25]] },
    gameOver:   { rank: 9, type: 'sawtooth', vol: .07,  notes: [[220, .6, -180]] },
    playerHit:  { rank: 7, type: 'sawtooth', vol: .09,  notes: [[120, .5, -90]] },
    enemyHit:   { rank: 3, type: 'sawtooth', vol: .06,  notes: [[180, .22, -110]] },
    shoot:      { rank: 1, type: 'square',   vol: .045, notes: [[880, .08, -500]] },
    enemyShoot: { rank: 0, type: 'triangle', vol: .04,  notes: [[300, .1, -150]] }
  };

  function play(name) {
    if (muted || !ac || ac.state !== 'running') return;
    try {
      const s = SOUNDS[name], now = ac.currentTime;
      voices = voices.filter(v => v.end > now);
      if (voices.length >= MAX_VOICES) {
        const low = voices.reduce((a, b) => (b.rank < a.rank ? b : a));
        if (low.rank > s.rank) return;
        low.gain.disconnect();
        low.osc.stop(now);
        voices.splice(voices.indexOf(low), 1);
      }
      const osc = ac.createOscillator(), gain = ac.createGain();
      osc.type = s.type;
      let t = now;
      for (const [freq, dur, slide] of s.notes) {
        osc.frequency.setValueAtTime(freq, t);
        if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
        gain.gain.setValueAtTime(s.vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        t += dur;
      }
      osc.connect(gain); gain.connect(master);
      osc.start(now); osc.stop(t);
      voices.push({ end: t, rank: s.rank, osc, gain });
      yieldMusic();
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  // 효과음이 자리를 다 쓰는 동안 음악 줄을 끄고, 끝나는 때에 다시 켜도록 예약한다
  function yieldMusic() {
    const now = ac.currentTime;
    const ends = voices.map(v => v.end).filter(e => e > now).sort((a, b) => b - a);
    for (const [bus, limit] of [[bassBus, 2], [melodyBus, 3]]) {
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(!musicOn || ends.length >= limit ? 0 : 1, now);
      if (musicOn && ends.length >= limit) bus.gain.setValueAtTime(1, ends[limit - 1]);
    }
  }

  // ---------- 배경음악 ----------
  const M = GB.MUSIC, STEP = 60 / M.bpm / 2;
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const hz = n => 440 * Math.pow(2, (NAMES.indexOf(n.slice(0, -1)) + 12 * (+n.slice(-1) + 1) - 69) / 12);

  // 악보를 칸마다 { 주파수, 이어지는 칸 수 }로 풀어 둔다
  const cells = M.melody.join(' ').split(/\s+/);
  const melody = cells.map((c, i) => {
    if (c === '-' || c === '.') return null;
    let len = 1;
    while (cells[i + len] === '-') len++;
    return { freq: hz(c), len };
  });
  const bass = cells.map((c, i) => ({ freq: hz(M.bass[i >> 3]) * (M.bassShape[i % 8] ? 2 : 1), len: 1 }));

  let musicOn = false, pos = 0, nextTime = 0;

  function note(n, type, vol, bus, t) {
    if (!n) return;
    const dur = n.len * STEP * 0.92; // 음 사이를 살짝 띄운다
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(n.freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(vol * 0.35, t + dur);
    osc.connect(gain); gain.connect(bus);
    osc.start(t); osc.stop(t + dur);
  }

  // 화면을 그릴 때마다 부른다. on이면 이어서 연주하고, 아니면 그 자리에서 멈춘다.
  function music(on) {
    if (!ac || ac.state !== 'running') return;
    try {
      const now = ac.currentTime;
      if (on !== musicOn) {
        musicOn = on;
        yieldMusic();
        if (on) nextTime = Math.max(now + 0.05, nextTime); // 멈추기 전에 예약한 음과 겹치지 않게 한다
      }
      if (!on) return;
      if (nextTime < now) nextTime = now + 0.02;
      while (nextTime < now + AHEAD) {
        note(melody[pos], 'square', .022, melodyBus, nextTime);
        note(bass[pos], 'triangle', .05, bassBus, nextTime);
        nextTime += STEP;
        pos = (pos + 1) % cells.length;
      }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  GB.sound = {
    // 브라우저가 막지 않도록 사용자가 누른 순간에 부른다
    unlock() {
      try {
        if (!ac) {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          master = ac.createGain(); melodyBus = ac.createGain(); bassBus = ac.createGain();
          master.gain.value = muted ? 0 : 1;
          melodyBus.connect(master); bassBus.connect(master); master.connect(ac.destination);
        }
        if (ac.state !== 'running') { const p = ac.resume(); if (p) p.catch(() => {}); }
      } catch (e) { ac = null; }
    },
    play,
    music,
    restartMusic() { pos = 0; },
    toggle() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 1;
      return !muted;
    }
  };
})();
