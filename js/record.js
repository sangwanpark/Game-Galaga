// 기록: 상위 10위 순위표. 이 브라우저에만 저장한다.
(() => {
  'use strict';
  const KEY = 'galaxyBlasterScores';
  const V1_KEY = 'galaxyBlasterHi'; // v1의 최고 점수. 읽기만 하고 고치거나 지우지 않는다.
  const SIZE = 10;
  const NAME = /^[A-Z0-9.\-]{3}$/;

  // 첫 실행 때 순위표가 비어 보이지 않게 넣는 예시 기록 [이니셜, 점수, 단계]
  const EXAMPLES = [
    ['ACE', 20000, 8], ['NOV', 17000, 7], ['SKY', 14500, 6], ['ORB', 12000, 5], ['RAY', 10000, 5],
    ['LUX', 8000, 4], ['ZAP', 6500, 4], ['JET', 5000, 3], ['DOT', 3500, 2], ['BIT', 2000, 1]
  ];
  const examples = () => EXAMPLES.map(([name, score, stage]) => ({ name, score, stage, date: '' }));

  let blocked = false;
  // list: 점수가 높은 순. last: 마지막에 쓴 이니셜. v1Hi: 이미 옮긴 v1 최고 점수
  let data = { list: examples(), last: 'AAA', v1Hi: 0 };

  function read() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (!d || !Array.isArray(d.list)) return;
      const list = d.list.filter(e => e && NAME.test(e.name) && Number.isFinite(e.score) && e.score >= 0).map(e => ({
        name: e.name, score: e.score,
        stage: Number.isFinite(e.stage) ? e.stage : null, // v1에서 옮긴 기록은 단계와 날짜가 없다
        date: /^\d{4}-\d\d-\d\d$/.test(e.date) ? e.date : '',
        v1: e.v1 === true
      }));
      list.sort((a, b) => b.score - a.score); // 같은 점수의 순서는 그대로 남는다
      data = { list: list.slice(0, SIZE), last: NAME.test(d.last) ? d.last : 'AAA', v1Hi: Number(d.v1Hi) || 0 };
    } catch (e) { /* 저장이 막혔거나 내용이 깨졌으면 지금 가진 기록을 쓴다 */ }
  }

  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); blocked = false; } catch (e) { blocked = true; }
  }

  // 순위에 들면 넣고 true. 같은 점수는 먼저 세운 기록이 위에 놓인다.
  function insert(entry) {
    let i = data.list.findIndex(e => e.score < entry.score);
    if (i < 0) i = data.list.length;
    if (i >= SIZE) return false;
    data.list.splice(i, 0, entry);
    data.list.length = Math.min(data.list.length, SIZE);
    return true;
  }

  // v1 기록 옮기기. 옮긴 뒤 v1에서 더 높은 점수를 냈으면 그 점수로 바꾼다.
  function importV1() {
    let hi = 0;
    try { hi = parseInt(localStorage.getItem(V1_KEY) || '0', 10) || 0; } catch (e) { /* 저장이 막힌 브라우저 */ }
    if (hi <= data.v1Hi) return;
    data.v1Hi = hi;
    data.list = data.list.filter(e => !e.v1);
    insert({ name: 'AAA', score: hi, stage: null, date: '', v1: true });
  }

  function today() {
    const d = new Date(), two = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  read();
  importV1();
  write(); // 저장이 되는 브라우저인지도 여기서 알 수 있다

  GB.record = {
    CHARS: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-',
    list() { return data.list; },
    best() { return data.list.length ? data.list[0].score : 0; },
    last() { return data.last; },
    blocked() { return blocked; },
    // 순위에 들면 마지막에 쓴 이니셜로 바로 저장하고 그 기록을 돌려준다. 이니셜을 넣다가 창을 닫아도 점수는 남는다.
    add(score, stage) {
      if (!blocked) read(); // 다른 탭에서 세운 기록을 덮어쓰지 않게 다시 읽는다
      const entry = { name: data.last, score, stage, date: today() };
      if (!insert(entry)) return null;
      write();
      return entry;
    },
    rename(entry, name) {
      entry.name = data.last = name;
      write();
    },
    // 예시 기록만 남긴다. v1 기록도 다시 옮겨 오지 않는다.
    reset() {
      data.list = examples();
      data.last = 'AAA';
      write();
    }
  };
})();
