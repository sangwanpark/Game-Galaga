// 도트 그림. 외부 이미지 없이 글자로 그린다. 한 그림에 투명색을 빼고 3색까지만 쓴다.
(() => {
  'use strict';
  const C = GB.COLORS = {
    r: '#ff2020', y: '#ffe020', c: '#20e0ff', b: '#2040ff', w: '#ffffff'
  };

  const mirror = rows => rows.map(r => r + [...r].reverse().join(''));

  function make(rows, swap) {
    const c = document.createElement('canvas');
    c.width = rows[0].length; c.height = rows.length;
    const x = c.getContext('2d');
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        let ch = row[i];
        if (ch === '.') continue;
        if (swap && swap[ch]) ch = swap[ch];
        x.fillStyle = C[ch];
        x.fillRect(i, j, 1, 1);
      }
    });
    return c;
  }

  // 아래 그림은 왼쪽 절반(8칸)만 적고 좌우로 뒤집어 16×16을 만든다
  const PLAYER = [
    '.......w', '.......w', '......ww', '......wc', '......wc', '.....wwc', '.....www', '..r..www',
    '..w.wwww', '.ww.wwrw', '.wwwwwrw', 'wwwwwwrw', 'wwwwwwww', 'ww.www.w', 'w...rr..', '....r...'
  ];
  const GRUNT = [[
    '........', '........', '..y.....', '..yy..yy', '..yy.yyy', '...yyyyy', '....yrry', '.b..yrry',
    '.bb.yyyy', '.bbbyyyy', '..bb.yyy', '......yb', '.....y.b', '.....y..', '........', '........'
  ], [
    '........', '........', '........', '......yy', '.y...yyy', '.yyyyyyy', '..yyyrry', '....yrry',
    '..bbyyyy', '.bbbyyyy', '.bb..yyy', '.b....yb', '....y..b', '....y...', '........', '........'
  ]];
  const ELITE = [[
    '........', '.r......', '.rr.....', '.rrr..rr', '.rrrrrrr', '.rwrrbbr', '..wwrbbr', '..wwrrrr',
    '...wwrrr', '....wrrr', '.....rrw', '.....r.w', '....rr..', '....r...', '........', '........'
  ], [
    '........', '........', '........', '......rr', '...rrrrr', '..rrrbbr', '.rrrrbbr', '.rwwrrrr',
    '.rwwwrrr', '.rw..rrr', '.r...rrw', '.....r.w', '.....rr.', '......r.', '........', '........'
  ]];
  const BOSS = [[
    '.y.....y', '.yy...yy', '..yy.yyy', '...ccccc', '..cccccc', '.ccrrccc', '.ccrrrcc', 'cccccccc',
    'cc.ccccy', 'c..cccyy', 'c..cc.yy', 'cc..cc.y', '.c...c..', '.....cc.', '........', '........'
  ], [
    '.y.....y', '.yy...yy', '..yy.yyy', '...ccccc', '..cccccc', '.ccrrccc', '.ccrrrcc', '.ccccccc',
    '..cccccy', '.cccccyy', 'cc.cc.yy', 'c..cc..y', 'c.cc....', '..c.....', '........', '........'
  ]];
  // 폭발은 왼쪽 위 4분의 1만 적는다
  const BOOM = [[
    '........', '........', '........', '........', '.....y..', '......y.', '....y.ww', '......ww'
  ], [
    '........', '........', '...r...y', '....y...', '..r..yy.', '...y.yww', '.....ww.', '..yy.w..'
  ], [
    '.......r', '..y....y', '.yr..y..', '...y..r.', '....y...', '..y.....', '.....r..', 'ry......'
  ], [
    'r......y', '........', '..r.....', '.....r..', '........', '...r....', '........', 'y.......'
  ]].map(q => { const top = mirror(q); return top.concat(top.slice().reverse()); });

  const frames = list => list.map(f => make(mirror(f)));
  GB.SPRITES = {
    player: make(mirror(PLAYER)),
    captive: make(mirror(PLAYER), { w: 'r', r: 'w' }), // 끌려간 전투기
    grunt: frames(GRUNT),
    elite: frames(ELITE),
    boss: frames(BOSS),
    bossHurt: BOSS.map(f => make(mirror(f), { c: 'b', y: 'w' })), // 한 발 맞은 대장
    boom: BOOM.map(f => make(f)),
    // 단계 배지: 1, 5, 10단계짜리
    badge1: make(['rrrr..', 'rwrrr.', 'rwrrrr', 'rwrrr.', 'rrrr..', 'w.....', 'w.....', 'w.....', 'w.....', 'w.....']),
    badge5: make(['bbbbbbb', 'bwwwwwb', 'bwbbbbb', 'bwwwwbb', 'bbbbbwb', 'bwwwwbb', '.bbbbb.', '..bbb..', '...b...', '.......']),
    badge10: make(['.yyyyyyy.', 'yyyyyyyyy', 'yrryrrrry', 'yyryryyry', 'yyryryyry', 'yyryryyry', 'yrrrrrrry', '.yyyyyyy.', '..yyyyy..', '...yyy...'])
  };
})();
