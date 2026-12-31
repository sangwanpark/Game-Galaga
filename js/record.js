// 기록: 1차에서는 v1과 같은 최고 점수 하나만 다룬다(순위표는 3차).
(() => {
  'use strict';
  const KEY = 'galaxyBlasterHi';
  let saved = 0;
  try { saved = parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { /* 저장이 막힌 브라우저 */ }

  GB.record = {
    load() { return saved; },
    save(hi) {
      if (hi <= saved) return;
      saved = hi;
      try { localStorage.setItem(KEY, String(hi)); } catch (e) { /* 저장이 막혀도 게임은 계속 */ }
    }
  };
})();
