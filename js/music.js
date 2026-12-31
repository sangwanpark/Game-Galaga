// 악보. 모두 이 게임을 위해 새로 지은 곡이다.
// 한 칸의 길이는 step초. '-'는 앞 음을 이어 가고 '.'은 쉰다. '#'은 반음 올림. 세로줄(|)은 읽기 쉬우라고 넣은 마디 구분이다.
// 줄은 melody(멜로디), harmony(화음), bass(반주) 셋까지다. 효과음이 나면 화음, 반주, 멜로디 순으로 쉰다.
window.GB = window.GB || {};

GB.SONGS = {
  // 동전 투입: 짧은 두 음
  coin: {
    step: 0.07,
    melody: 'F5 - C6 - - - -'
  },

  // 게임 시작: 행진곡풍, 4초
  start: {
    step: 0.125,
    melody:  'G4 -  -  G4 C5 -  -  -  E5 -  -  C5 G5 -  -  - | F5 -  D5 -  B4 -  D5 -  C5 -  -  G4 C5 -  -  .',
    harmony: 'E4 -  -  E4 G4 -  -  -  C5 -  -  G4 E5 -  -  - | A4 -  A4 -  G4 -  G4 -  E4 -  -  E4 E4 -  -  .',
    bass:    'C3 .  G2 .  C3 .  G2 .  C3 .  G2 .  E3 .  G2 . | F2 .  A2 .  G2 .  B2 .  C3 .  G2 .  C3 -  -  .'
  },

  // 보너스 단계 시작: 2초
  bonusStart: {
    step: 0.1,
    melody:  'A4 .  C5 .  E5 .  C5 . | A5 -  G5 -  E5 -  F5 - | G5 -  -  .',
    harmony: 'E4 .  A4 .  C5 .  A4 . | F5 -  E5 -  C5 -  D5 - | E5 -  -  .',
    bass:    'A2 .  .  .  A2 .  .  . | F2 .  .  .  C3 .  G2 . | C3 -  -  .'
  },

  // 보너스 단계 결과: 2초
  bonusResult: {
    step: 0.1,
    melody:  'C5 E5 G5 C6 -  G5 C6 - | A5 -  F5 -  G5 -  B5 - | C6 -  -  -',
    harmony: 'E4 G4 E5 E5 -  E5 E5 - | C5 -  C5 -  D5 -  D5 - | E5 -  -  -',
    bass:    'C3 -  -  -  C3 -  -  - | F2 -  -  -  G2 -  -  - | C3 -  -  -'
  },

  // 순위 등록: 이니셜을 넣는 동안 반복(바장조, 약 11초)
  ranking: {
    step: 0.17, loop: true,
    melody:
      'A4 -  C5 -  F5 -  E5 C5 | D5 -  -  -  A4 -  -  . | A#4 - D5 -  G5 -  F5 D5 | C5 -  -  -  -  -  .  . |' +
      'A4 -  C5 -  F5 -  G5 A5 | G5 -  F5 -  D5 -  -  . | A#4 - D5 -  C5 -  E5 -  | F5 -  -  -  -  -  .  .',
    bass:
      'F3 .  C4 .  A3 .  C4 .  | D3 .  A3 .  F3 .  A3 . | G3 .  D4 .  A#3 . D4 .  | C3 .  G3 .  E3 .  G3 . |' +
      'F3 .  C4 .  A3 .  C4 .  | A#2 . F3 .  D3 .  F3 . | G2 .  D3 .  C3 .  G3 .  | F3 .  C3 .  F2 -  .  .'
  },

  // 플레이 중 배경음악(라단조, 16마디 약 26초 반복)
  play: {
    step: 0.2, loop: true,
    melody:
      'D5 -  A4 D5 F5 -  E5 D5 | D5 -  A#4 - F4 -  A#4 -  |' +
      'E5 -  C5 E5 G5 -  F5 E5 | C5 -  A4 -  E4 .  .  .   |' +
      'D5 -  A4 D5 F5 -  A5 -  | G5 F5 C5 -  F5 -  .  F5  |' +
      'A#5 - A5 G5 F5 -  D5 -  | E5 -  C#5 - A4 -  .  .   |' +
      'F5 .  F5 D5 A#4 - D5 F5 | G5 .  G5 E5 C5 -  E5 G5  |' +
      'A5 -  F5 -  D5 -  F5 A5 | A5 -  -  -  .  .  .  .   |' +
      'A#4 D5 G5 - F5 -  D5 -  | F5 -  D5 -  A#4 - D5 -   |' +
      'C#5 E5 A5 - G5 -  E5 -  | C#5 - E5 -  A4 -  .  .',
    // 반주는 마디마다 으뜸음 하나를 적고, bassShape대로 낮은음(0)과 한 옥타브 위(1)를 오간다
    bassRoots: ['D3', 'A#2', 'C3', 'A2', 'D3', 'F3', 'G3', 'A2', 'A#2', 'C3', 'D3', 'D3', 'G3', 'A#2', 'A2', 'A2'],
    bassShape: [0, 0, 1, 0, 0, 1, 0, 1]
  }
};
