// 소리: 음원 파일 없이 실시간으로 만든다. 효과음 10종은 여기에, 악보는 music.js에 있다.
//
// 당시 오락기처럼 동시에 나는 음은 3개까지다. 음악은 효과음에 자리를 양보한다.
//   효과음 1개: 화음이 쉼 / 2개: 반주도 쉼 / 3개: 멜로디도 쉼
(() => {
  'use strict';
  const MAX_VOICES = 3;
  const AHEAD = 0.15; // 화면이 잠깐 끊겨도 음악이 이어지도록 이만큼 앞서 예약한다(초)
  const VOLUME_KEY = 'galaxyBlasterVolume';
  const VOLUMES = [0, 0.4, 1]; // 끔, 작게, 크게

  let volume = 2;
  try {
    const v = localStorage.getItem(VOLUME_KEY);
    if (/^[012]$/.test(v)) volume = Number(v);
  } catch (e) { /* 저장이 막힌 브라우저 */ }

  let ac = null, master = null, noise = null;
  let voices = []; // 지금 나는 효과음 { name, rank, end, src, gain }

  // ---------- 효과음 ----------
  // rank가 클수록 우선한다(PRD의 우선순위). notes: [주파수, 길이, 끝 주파수]
  // wave가 noise면 주파수는 잡음의 거칠기다(낮을수록 묵직하다).
  // solo: 한 번에 하나만 난다. wobble: [흔들리는 폭, 초당 횟수]
  const SOUNDS = {
    playerBoom:  { rank: 7, wave: 'noise',    vol: .16,  notes: [[2400, .25, 900], [1100, .75, 160]] },
    beam:        { rank: 6, wave: 'square',   vol: .04,  notes: [[430, Infinity]], wobble: [170, 5] },
    merge:       { rank: 5, wave: 'square',   vol: .055, notes: [[392, .08], [523, .08], [659, .08], [784, .08], [1047, .28]] },
    extraLife:   { rank: 5, wave: 'triangle', vol: .13,  notes: [[880, .09], [1109, .09], [1319, .09], [1109, .09], [1319, .09], [1760, .25]] },
    bossHit:     { rank: 4, wave: 'square',   vol: .055, notes: [[1500, .04, 1300], [950, .1, 700]] },
    bossKill:    { rank: 3, wave: 'sawtooth', vol: .07,  notes: [[620, .09, 260], [470, .09, 190], [350, .24, 60]] },
    eliteKill:   { rank: 3, wave: 'square',   vol: .055, notes: [[700, .06, 240], [420, .12, 90]] },
    gruntKill:   { rank: 3, wave: 'noise',    vol: .1,   notes: [[7000, .15, 1500]] },
    dive:        { rank: 2, wave: 'triangle', vol: .055, notes: [[1500, 1.1, 330]], solo: true },
    shoot:       { rank: 1, wave: 'square',   vol: .04,  notes: [[1250, .09, 300]], solo: true }
  };

  // 잡음: 1초에 NOISE_RATE번 값이 바뀌는 계단 모양. 재생 속도로 거칠기를 조절한다.
  const NOISE_RATE = 4000;
  function makeNoise() {
    const len = ac.sampleRate, buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
    const hold = Math.round(ac.sampleRate / NOISE_RATE);
    for (let i = 0, v = 0; i < len; i++) {
      if (i % hold === 0) v = Math.random() < .5 ? -1 : 1;
      data[i] = v;
    }
    return buf;
  }

  const ready = () => ac && ac.state === 'running';
  const live = () => (voices = voices.filter(v => v.end > ac.currentTime));

  function drop(v) {
    voices.splice(voices.indexOf(v), 1);
    v.gain.disconnect();
    v.src.stop();
  }

  function play(name) {
    if (!volume || !ready()) return;
    try {
      const s = SOUNDS[name], now = ac.currentTime;
      const same = s.solo && live().find(v => v.name === name);
      if (same) drop(same);
      if (live().length >= MAX_VOICES) {
        const low = voices.reduce((a, b) => (b.rank < a.rank ? b : a));
        if (low.rank > s.rank) return;
        drop(low);
      }
      const gain = ac.createGain(), isNoise = s.wave === 'noise';
      const src = isNoise ? ac.createBufferSource() : ac.createOscillator();
      if (isNoise) { src.buffer = noise; src.loop = true; } else src.type = s.wave;
      const pitch = isNoise ? src.playbackRate : src.frequency, unit = isNoise ? NOISE_RATE : 1;
      let t = now;
      for (const [freq, dur, to] of s.notes) {
        pitch.setValueAtTime(freq / unit, t);
        gain.gain.setValueAtTime(s.vol, t);
        if (dur === Infinity) { t = Infinity; break; }
        if (to) pitch.exponentialRampToValueAtTime(to / unit, t + dur);
        gain.gain.exponentialRampToValueAtTime(s.vol * .05, t + dur);
        t += dur;
      }
      if (s.wobble) {
        const lfo = ac.createOscillator(), depth = ac.createGain();
        lfo.type = 'triangle';
        lfo.frequency.value = s.wobble[1];
        depth.gain.value = s.wobble[0];
        lfo.connect(depth); depth.connect(pitch);
        lfo.start(now);
        src.onended = () => lfo.stop();
      }
      src.connect(gain); gain.connect(master);
      src.start(now);
      if (t < Infinity) src.stop(t);
      voices.push({ name, rank: s.rank, end: t, src, gain });
      yieldMusic();
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  // 이어지는 소리(납치 광선). 화면을 그릴 때마다 켤지 말지 알려 준다.
  function hold(name, on) {
    if (!ready()) return;
    const v = live().find(v => v.name === name);
    if (on && !v) play(name);
    if (!on && v) { drop(v); yieldMusic(); }
  }

  // ---------- 음악 ----------
  // rest: 효과음이 이만큼 나면 쉰다
  const LINES = {
    melody:  { rest: 3, wave: 'square',   vol: .022 },
    bass:    { rest: 2, wave: 'triangle', vol: .05 },
    harmony: { rest: 1, wave: 'square',   vol: .014 }
  };
  const buses = {};

  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const hz = n => 440 * Math.pow(2, (NAMES.indexOf(n.slice(0, -1)) + 12 * (+n.slice(-1) + 1) - 69) / 12);

  // 악보를 칸마다 { 주파수, 이어지는 칸 수 }로 풀어 둔다
  function parse(line) {
    const cells = line.split(/[\s|]+/).filter(Boolean);
    return cells.map((c, i) => {
      if (c === '-' || c === '.') return null;
      let len = 1;
      while (cells[i + len] === '-') len++;
      return { freq: hz(c), len };
    });
  }

  const songs = {};
  for (const name in GB.SONGS) {
    const s = GB.SONGS[name], lines = {};
    for (const key in LINES) if (s[key]) lines[key] = parse(s[key]);
    if (s.bassRoots) lines.bass = lines.melody.map((c, i) => ({ freq: hz(s.bassRoots[i >> 3]) * (s.bassShape[i % 8] ? 2 : 1), len: 1 }));
    songs[name] = { step: s.step, loop: !!s.loop, lines, length: lines.melody.length, pos: 0 };
  }

  let current = null, nextTime = 0;
  let notes = []; // 예약했거나 나고 있는 음악 음 { osc, end }

  function note(n, key, step, t) {
    const line = LINES[key], dur = n.len * step * 0.92; // 음 사이를 살짝 띄운다
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = line.wave;
    osc.frequency.setValueAtTime(n.freq, t);
    gain.gain.setValueAtTime(line.vol, t);
    gain.gain.exponentialRampToValueAtTime(line.vol * 0.35, t + dur);
    osc.connect(gain); gain.connect(buses[key]);
    osc.start(t); osc.stop(t + dur);
    notes.push({ osc, end: t + dur });
  }

  // 효과음이 자리를 쓰는 동안 음악 줄을 끄고, 끝나는 때에 다시 켜도록 예약한다
  function yieldMusic() {
    const now = ac.currentTime, ends = live().map(v => v.end).sort((a, b) => b - a);
    for (const key in LINES) {
      const g = buses[key].gain, limit = LINES[key].rest;
      g.cancelScheduledValues(now);
      g.setValueAtTime(ends.length >= limit ? 0 : 1, now);
      if (ends.length >= limit && ends[limit - 1] < Infinity) g.setValueAtTime(1, ends[limit - 1]);
    }
  }

  // 화면을 그릴 때마다 지금 나야 할 곡을 알려 준다. null이면 그 자리에서 멈춘다.
  function music(name) {
    if (!ready()) return;
    try {
      const now = ac.currentTime;
      if (name !== current) {
        for (const n of notes) if (n.end > now) n.osc.stop();
        notes = [];
        current = name;
        nextTime = now + 0.03;
      }
      if (!name) return;
      const s = songs[name];
      if (nextTime < now) nextTime = now + 0.02;
      notes = notes.filter(n => n.end > now);
      while (nextTime < now + AHEAD && s.pos < s.length) {
        for (const key in s.lines) { const n = s.lines[key][s.pos]; if (n) note(n, key, s.step, nextTime); }
        nextTime += s.step;
        s.pos++;
        if (s.loop) s.pos %= s.length;
      }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  GB.sound = {
    // 브라우저가 막지 않도록 사용자가 누른 순간에 부른다
    unlock() {
      try {
        if (!ac) {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          noise = makeNoise();
          master = ac.createGain();
          master.gain.value = VOLUMES[volume];
          master.connect(ac.destination);
          for (const key in LINES) { buses[key] = ac.createGain(); buses[key].connect(master); }
        }
        if (ac.state !== 'running') { const p = ac.resume(); if (p) p.catch(() => {}); }
      } catch (e) { ac = null; }
    },
    play,
    hold,
    music,
    // 곡을 처음으로 되감는다
    cue(name) { songs[name].pos = 0; if (current === name) current = null; },
    volume() { return volume; },
    // 크게 → 끔 → 작게 → 크게
    nextVolume() {
      volume = (volume + 1) % VOLUMES.length;
      if (master) master.gain.value = VOLUMES[volume];
      try { localStorage.setItem(VOLUME_KEY, String(volume)); } catch (e) { /* 저장이 막혀도 게임은 계속 */ }
      return volume;
    }
  };
})();
