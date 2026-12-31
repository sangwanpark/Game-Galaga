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
  sway: { speed: 16, range: 18 }
};

// 난이도 표. 직접 플레이한 의견에 따라 1~2단계를 PRD 첫 시안(80, 3발, 3.5초, 1조)보다 어렵게 올렸다.
// 1차 범위에서는 모든 단계가 1~2단계 수치를 쓴다. 나머지 구간은 2차에서 더한다.
GB.STAGES = [
  { from: 1, bulletSpeed: 100, maxBullets: 5, diveInterval: 1.8, maxDivers: 2 }
];

GB.stageConfig = function (stage) {
  let found = GB.STAGES[0];
  for (const s of GB.STAGES) if (stage >= s.from) found = s;
  return found;
};
