// 단계 수치: 게임 코드를 건드리지 않고 이 파일만 고쳐 난이도를 조정한다.
// 단위는 도트, 초, 도트/초. 화면은 224×288 도트다.
window.GB = window.GB || {};

GB.TUNING = {
  player: {
    speed: 118,          // v1 속도를 새 화면 비율로 환산한 값
    bulletSpeed: 243,
    maxBullets: 2,
    fireInterval: 0.2,   // 누르고 있을 때 연사 간격
    lives: 3,
    invulnerable: 2,
    extraLives: [20000, 60000]
  },
  // form: 대기 중 점수, fly: 입장·급강하 중 점수, shots: 급강하 한 번에 쏘는 총알
  enemy: {
    grunt: { hp: 1, form: 50, fly: 100, shots: 2 },
    elite: { hp: 1, form: 80, fly: 160, shots: 3 },
    boss: { hp: 2, form: 150, fly: 400, shots: 2 }
  },
  enter: { speed: 135, spacing: 0.15, groupGap: 2.3 },
  diveSpeed: 95,
  // 적이 얼마 남지 않으면 쉬지 않고 내려온다
  rush: { count: 6, diveInterval: 0.8 },
  sway: { speed: 16, range: 18 },
  // 납치 광선이 나오는 단계부터 급강하 3번마다 대장 차례가 온다(첫 급강하 포함).
  // 대장 차례는 광선과 일반 하강을 번갈아 한다.
  bossEvery: 3,
  // y: 광선을 쏘는 높이, time: 쏘는 시간, grow: 뻗고 거두는 시간, reach: 닿는 폭(가운데에서), pull: 끌려가는 속도
  beam: { y: 144, time: 3, grow: 0.5, reach: 20, pull: 50 },
  enterShot: 0.35,       // 입장하면서 쏘는 적의 비율
  comeBack: 0.5,         // 급강하 후 아래에서 되돌아오는 비율
  bonus: { score: 100, perfect: 10000, groupGap: 4.2, resultTime: 3.5 }
};

// 난이도 표(PRD). maxDivers는 마릿수가 아니라 조의 수다(대장과 부하 2마리가 한 조).
// 16단계부터는 수치를 고정한다. 3, 7, 11, 15…단계는 보너스라 이 표를 쓰지 않는다.
GB.STAGES = [
  { from: 1,  bulletSpeed: 100, maxBullets: 5, diveInterval: 1.8, maxDivers: 2 },
  { from: 4,  bulletSpeed: 110, maxBullets: 6, diveInterval: 1.5, maxDivers: 3 },
  { from: 8,  bulletSpeed: 120, maxBullets: 6, diveInterval: 1.3, maxDivers: 3 },
  { from: 12, bulletSpeed: 130, maxBullets: 7, diveInterval: 1.1, maxDivers: 4 },
  { from: 16, bulletSpeed: 140, maxBullets: 8, diveInterval: 0.9, maxDivers: 5 }
];

// 새 공격이 처음 나오는 단계. 한 번 나온 공격은 뒤 단계에도 계속 나온다.
GB.ATTACKS = {
  beam: 2,       // 납치 광선
  enterShot: 4,  // 입장하면서 사격
  escort: 8,     // 대장이 부하 2마리와 함께 하강
  comeBack: 12   // 급강하 후 아래에서 되돌아옴
};

GB.stageConfig = function (stage) {
  let found = GB.STAGES[0];
  for (const s of GB.STAGES) if (stage >= s.from) found = s;
  const attacks = {};
  for (const name in GB.ATTACKS) attacks[name] = stage >= GB.ATTACKS[name];
  return Object.assign({ attacks }, found);
};

GB.isBonus = stage => stage % 4 === 3;

// 시험용: 주소 뒤에 ?stage=8을 붙이면 8단계부터 시작한다. 0이면 평소처럼 1단계부터.
GB.stageFromUrl = function () {
  const m = /[?&]stage=(\d{1,2})(?:&|$)/.exec(location.search);
  return m ? Number(m[1]) : 0;
};
