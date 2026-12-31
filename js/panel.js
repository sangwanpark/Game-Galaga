// 순위표 창: 게임 화면 밖의 한글 창. 기록 지우기도 여기에서 한다.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('panel');
  const isOpen = () => !panel.hidden;

  function fill() {
    const rows = GB.record.list().map((e, i) => {
      const tr = document.createElement('tr');
      for (const v of [i + 1, e.name, e.score.toLocaleString('ko-KR'), e.stage || '', e.date.replace(/-/g, '.')]) {
        tr.appendChild(document.createElement('td')).textContent = v;
      }
      return tr;
    });
    $('rankRows').replaceChildren(...rows);
    $('panelNote').textContent = GB.record.blocked()
      ? '이 브라우저는 저장이 막혀 있어, 창을 닫으면 새 기록이 사라집니다.'
      : '기록은 이 기기의 이 브라우저에만 남습니다.';
  }

  // 지우기 전에 한 번 더 묻는다
  function ask(on) {
    $('resetAsk').hidden = !on;
    $('panelButtons').hidden = on;
  }

  function open() {
    fill();
    ask(false);
    panel.hidden = false;
    $('panelClose').focus();
  }
  function close() { panel.hidden = true; }

  $('panelClose').addEventListener('click', close);
  $('resetBtn').addEventListener('click', () => { ask(true); $('resetNo').focus(); });
  $('resetNo').addEventListener('click', () => { ask(false); $('resetBtn').focus(); });
  $('resetYes').addEventListener('click', () => {
    GB.record.reset();
    GB.panel.onReset();
    fill();
    ask(false);
    $('panelClose').focus();
  });
  panel.addEventListener('click', e => { if (e.target === panel) close(); });
  panel.addEventListener('keydown', e => { if (e.code === 'Escape') { close(); e.stopPropagation(); } });

  GB.panel = { open, isOpen, onReset() {} };
})();
