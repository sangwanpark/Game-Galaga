// 입력: 키보드와 터치를 따로 담고 합쳐서 돌려준다
(() => {
  'use strict';
  const keys = { left: false, right: false, fire: false };
  const touch = { left: false, right: false, fire: false };
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'fire' };
  const handlers = { start() {}, pause() {}, leave() {}, ranks() {} };

  const $ = id => document.getElementById(id);
  const dpad = $('dpad'), padLeft = $('padLeft'), padRight = $('padRight'), padFire = $('padFire');

  GB.input = {
    on(name, fn) { handlers[name] = fn; },
    dir() { return (keys.right || touch.right ? 1 : 0) - (keys.left || touch.left ? 1 : 0); },
    fire() { return keys.fire || touch.fire; },
    isTouch() { return document.body.classList.contains('touch'); }
  };

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || GB.panel.isOpen()) return;
    const name = KEYMAP[e.code];
    if (name) { keys[name] = true; e.preventDefault(); }
    if (e.repeat) return;
    GB.sound.unlock();
    if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); handlers.start(); }
    if (e.code === 'KeyM') changeVolume();
    if (e.code === 'KeyP' || e.code === 'Escape') handlers.pause();
  });
  window.addEventListener('keyup', e => {
    const name = KEYMAP[e.code];
    if (name) { keys[name] = false; e.preventDefault(); }
  });

  // 이동 버튼은 두 개를 한 영역으로 다뤄, 손가락을 떼지 않고 밀어도 방향이 바뀐다
  const movers = new Map(); // 손가락 번호 → 방향
  const firers = new Set();
  function sync() {
    const dirs = [...movers.values()];
    touch.left = dirs.includes('left');
    touch.right = dirs.includes('right');
    touch.fire = firers.size > 0;
    padLeft.classList.toggle('active', touch.left);
    padRight.classList.toggle('active', touch.right);
    padFire.classList.toggle('active', touch.fire);
  }
  function steer(e) {
    e.preventDefault();
    const r = dpad.getBoundingClientRect();
    movers.set(e.pointerId, e.clientX < r.left + r.width / 2 ? 'left' : 'right');
    sync();
  }
  function capture(el, e) { try { el.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ } }

  dpad.addEventListener('pointerdown', e => { capture(dpad, e); steer(e); });
  dpad.addEventListener('pointermove', e => { if (movers.has(e.pointerId)) steer(e); });
  padFire.addEventListener('pointerdown', e => {
    e.preventDefault();
    capture(padFire, e);
    firers.add(e.pointerId);
    sync();
    handlers.start();
  });
  const release = e => {
    if (movers.delete(e.pointerId) | firers.delete(e.pointerId)) sync();
    GB.sound.unlock(); // 아이폰은 손을 뗄 때 소리를 허용한다
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  $('controls').addEventListener('contextmenu', e => e.preventDefault());
  $('game').addEventListener('click', () => { GB.sound.unlock(); handlers.start(true); }); // true: 화면을 누름

  $('pauseBtn').addEventListener('click', () => { $('pauseBtn').blur(); handlers.pause(); });
  $('rankBtn').addEventListener('click', () => { leave(); handlers.ranks(); });

  const showVolume = () => { $('soundBtn').textContent = ['소리 끔', '소리 작게', '소리 크게'][GB.sound.volume()]; };
  function changeVolume() { GB.sound.nextVolume(); showVolume(); }
  showVolume();
  $('soundBtn').addEventListener('click', () => { GB.sound.unlock(); changeVolume(); $('soundBtn').blur(); });

  // 다른 탭이나 앱으로 넘어가면 눌린 상태를 풀고 멈춘다
  function leave() {
    keys.left = keys.right = keys.fire = false;
    movers.clear(); firers.clear(); sync();
    handlers.leave();
  }
  window.addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

  // 손가락으로 쓰는 기기에서만 터치 버튼을 보인다
  function useTouch() {
    if (GB.input.isTouch()) return;
    document.body.classList.add('touch');
    GB.resize();
  }
  if (window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches) useTouch();
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') useTouch(); });
})();
