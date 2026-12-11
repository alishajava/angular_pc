// 소환사의 협곡 라이트 — 데이터: 지도 · 챔피언 · 스킬 · 아이템
export const MAP = 3000
export const BASE = [{ x: 330, y: 2670 }, { x: 2670, y: 330 }] // 0 = 블루(플레이어 팀), 1 = 레드
// 파란 팀 기지에서 빨간 팀 기지로 가는 길(라인)
export const LANES = {
  top: [[330, 2670], [330, 330], [2670, 330]],
  mid: [[330, 2670], [2670, 330]],
  bot: [[330, 2670], [2670, 2670], [2670, 330]],
}
export const LANE_NAMES = { top: '탑', mid: '미드', bot: '바텀' }
export const teamPath = (team, lane) => (team === 0 ? LANES[lane] : [...LANES[lane]].reverse())
export function pathLength(path) {
  let L = 0
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
  return L
}
// 경로를 따라 distance 만큼 간 지점
export function pointAlong(path, d) {
  let rest = d
  for (let i = 1; i < path.length; i++) {
    const L = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
    if (rest <= L) { const k = rest / L; return { x: path[i - 1][0] + (path[i][0] - path[i - 1][0]) * k, y: path[i - 1][1] + (path[i][1] - path[i - 1][1]) * k, seg: i } }
    rest -= L
  }
  const last = path[path.length - 1]
  return { x: last[0], y: last[1], seg: path.length - 1 }
}
// 포탑 위치 (자기 기지에서 경로를 따라 간 거리)
export const TURRET_DIST = { inner: 820, outer: 1520 }
export const NEXUS_TURRET_OFF = [[[360, -110], [110, -360]], [[-360, 110], [-110, 360]]]

const R5 = (a, b) => Array.from({ length: 5 }, (_, i) => Math.round((a + ((b - a) * i) / 4) * 10) / 10)
const R3 = (a, b) => Array.from({ length: 3 }, (_, i) => Math.round((a + ((b - a) * i) / 2) * 10) / 10)

export const CHAMPS = {
  blade: {
    id: 'blade', name: '칼날', title: '불꽃의 검투사', color: '#e0623b', emoji: '⚔️', melee: true, role: '전사',
    blurb: '돌진해서 베고, 방패로 버티는 근접 전사. 위기에 몰린 적을 처형 도약으로 끝냅니다.',
    hp: 640, hpLv: 98, mp: 280, mpLv: 38, ad: 64, adLv: 3.6, armor: 34, armorLv: 3.8, mr: 32, mrLv: 1.5, ms: 345, as: 0.66, asLv: 0.025, range: 150, hpRegen: 8, mpRegen: 5.5, radius: 26,
    skills: [
      { key: 'Q', name: '돌진베기', desc: '바라보는 방향으로 돌진하며 베어 피해를 줍니다.', kind: 'dash', dist: 380, speed: 1700, cd: R5(9, 6), cost: R5(40, 60), dmg: R5(70, 230), ad: 0.75, ap: 0, dtype: 'phys', aoe: { radius: 150 }, icon: '🗡️' },
      { key: 'W', name: '철벽', desc: '잠시 동안 피해를 흡수하는 방패를 두릅니다.', kind: 'buff', cd: R5(16, 12), cost: R5(50, 70), dur: 3.2, shield: R5(80, 240), shieldAd: 0.6, icon: '🛡️' },
      { key: 'E', name: '회전참', desc: '검을 휘둘러 주변 적에게 피해를 주고 둔화시킵니다.', kind: 'selfaoe', radius: 230, delay: 0.18, cd: R5(8, 6), cost: R5(45, 65), dmg: R5(60, 180), ad: 0.65, ap: 0, dtype: 'phys', effect: { type: 'slow', amt: 0.3, dur: 1.5 }, icon: '🌀' },
      { key: 'R', name: '처형 도약', desc: '마우스 근처의 적 챔피언에게 도약해 큰 피해를 줍니다. 대상의 체력이 낮을수록 더 아픕니다.', kind: 'leap', range: 700, speed: 1900, cd: R3(80, 55), cost: R3(100, 100), dmg: R3(150, 350), ad: 1.0, ap: 0, dtype: 'phys', execute: 1.0, icon: '💥' },
    ],
  },
  mage: {
    id: 'mage', name: '아르카', title: '별빛 마법사', color: '#8a62e0', emoji: '🔮', melee: false, role: '마법사',
    blurb: '긴 사거리의 마법탄과 광역 마법으로 적을 압도하는 원거리 딜러.',
    hp: 560, hpLv: 82, mp: 420, mpLv: 55, ad: 52, adLv: 2.8, armor: 22, armorLv: 3.2, mr: 30, mrLv: 1.3, ms: 335, as: 0.62, asLv: 0.02, range: 520, hpRegen: 6, mpRegen: 8, radius: 24,
    skills: [
      { key: 'Q', name: '마력탄', desc: '직선으로 날아가는 마력탄. 맞은 적을 느리게 만듭니다.', kind: 'skillshot', range: 950, speed: 1500, width: 38, cd: R5(7, 5), cost: R5(50, 70), dmg: R5(70, 230), ad: 0, ap: 0.7, dtype: 'magic', effect: { type: 'slow', amt: 0.25, dur: 1.2 }, color: '#c8a8ff', icon: '✨' },
      { key: 'W', name: '빙결장', desc: '지정한 곳에 지대를 만들어 안의 적을 크게 둔화시키고 피해를 줍니다.', kind: 'ground', range: 800, radius: 190, delay: 0.25, zone: { dur: 3.2, tick: 0.5 }, cd: R5(14, 11), cost: R5(70, 90), dmg: R5(15, 55), ad: 0, ap: 0.18, dtype: 'magic', effect: { type: 'slow', amt: 0.4, dur: 0.7 }, color: '#8ad8ff', icon: '❄️' },
      { key: 'E', name: '점멸 이동', desc: '마우스 방향으로 순간이동합니다.', kind: 'blink', dist: 430, cd: R5(15, 10), cost: R5(60, 60), icon: '🌌' },
      { key: 'R', name: '유성 낙하', desc: '잠시 뒤 지정한 곳에 거대한 유성이 떨어져 큰 피해를 줍니다.', kind: 'ground', range: 1000, radius: 290, delay: 0.9, cd: R3(90, 65), cost: R3(120, 120), dmg: R3(260, 560), ad: 0, ap: 0.9, dtype: 'magic', color: '#ff9a5a', icon: '☄️' },
    ],
  },
  archer: {
    id: 'archer', name: '실비아', title: '바람의 궁수', color: '#4ec27a', emoji: '🏹', melee: false, role: '원거리 딜러',
    blurb: '빠른 공격 속도로 꾸준히 피해를 쌓는 궁수. 한 방 장거리 화살이 일품입니다.',
    hp: 580, hpLv: 86, mp: 300, mpLv: 40, ad: 62, adLv: 3.2, armor: 26, armorLv: 3.4, mr: 30, mrLv: 1.3, ms: 340, as: 0.72, asLv: 0.032, range: 560, hpRegen: 6, mpRegen: 6, radius: 24,
    skills: [
      { key: 'Q', name: '일제사격', desc: '부채꼴로 화살 세 발을 쏩니다.', kind: 'skillshot', range: 760, speed: 1900, width: 26, count: 3, spread: 11, cd: R5(8, 6), cost: R5(40, 56), dmg: R5(40, 120), ad: 0.55, ap: 0, dtype: 'phys', color: '#b8ffcc', icon: '🎯' },
      { key: 'W', name: '집중', desc: '잠시 동안 공격 속도가 크게 늘어납니다.', kind: 'buff', cd: R5(18, 14), cost: R5(40, 40), dur: 4, asBuff: R5(0.4, 0.8), icon: '⚡' },
      { key: 'E', name: '구르기', desc: '뒤로 크게 구르고 잠시 빨라집니다.', kind: 'dash', dist: 330, speed: 1600, cd: R5(14, 9), cost: R5(30, 30), msBuff: { amt: 0.25, dur: 1.5 }, icon: '💨' },
      { key: 'R', name: '관통 화살', desc: '매우 멀리 날아가며 맞은 모든 적을 꿰뚫고 큰 피해를 줍니다.', kind: 'skillshot', range: 2300, speed: 2400, width: 56, pierce: true, cd: R3(95, 65), cost: R3(100, 100), dmg: R3(200, 520), ad: 1.1, ap: 0, dtype: 'phys', color: '#ffe36a', icon: '🌠' },
    ],
  },
  tank: {
    id: 'tank', name: '바위', title: '철벽의 수호자', color: '#4a90d9', emoji: '🛡️', melee: true, role: '탱커',
    blurb: '갈고리로 적을 끌어오고 기절시키는 단단한 앞라인. 팀의 문을 엽니다.',
    hp: 720, hpLv: 112, mp: 300, mpLv: 40, ad: 56, adLv: 3.0, armor: 42, armorLv: 4.4, mr: 36, mrLv: 2.0, ms: 335, as: 0.6, asLv: 0.022, range: 150, hpRegen: 9, mpRegen: 6, radius: 30,
    skills: [
      { key: 'Q', name: '갈고리', desc: '쇠사슬 갈고리를 던져 맞은 적을 자신 앞으로 끌어옵니다.', kind: 'skillshot', range: 880, speed: 1400, width: 44, cd: R5(14, 10), cost: R5(60, 80), dmg: R5(60, 200), ad: 0, ap: 0, dtype: 'magic', hp: 0.04, effect: { type: 'pull', stun: 0.5 }, color: '#d8d8e8', icon: '⛓️' },
      { key: 'W', name: '철옹성', desc: '방어력·마법 저항력이 크게 오르고 주변 적을 느리게 합니다.', kind: 'buff', cd: R5(18, 14), cost: R5(50, 50), dur: 4, armorBuff: R5(40, 90), mrBuff: R5(40, 90), auraSlow: { radius: 300, amt: 0.3 }, icon: '🏰' },
      { key: 'E', name: '대지강타', desc: '땅을 내리쳐 주변 적을 기절시킵니다.', kind: 'selfaoe', radius: 250, delay: 0.35, cd: R5(13, 9), cost: R5(60, 70), dmg: R5(60, 180), ad: 0, ap: 0, hp: 0.05, dtype: 'magic', effect: { type: 'stun', dur: 1.0 }, icon: '🪨' },
      { key: 'R', name: '하늘 높이', desc: '넓은 범위의 적을 공중에 띄워 기절시킵니다.', kind: 'ground', range: 600, radius: 320, delay: 0.5, cd: R3(100, 75), cost: R3(100, 100), dmg: R3(150, 330), ad: 0, ap: 0, hp: 0.06, dtype: 'magic', effect: { type: 'stun', dur: 1.5 }, color: '#ffd36a', icon: '🌋' },
    ],
  },
}
export const CHAMP_IDS = Object.keys(CHAMPS)

export const ITEMS = {
  sword: { id: 'sword', name: '롱소드', cost: 350, ad: 10, icon: '🗡️', tier: 1 },
  tome: { id: 'tome', name: '증폭의 서', cost: 435, ap: 20, icon: '📘', tier: 1 },
  cloth: { id: 'cloth', name: '천 갑옷', cost: 300, armor: 15, icon: '🧥', tier: 1 },
  mantle: { id: 'mantle', name: '마법 무효 망토', cost: 450, mr: 25, icon: '🧣', tier: 1 },
  ruby: { id: 'ruby', name: '루비 수정', cost: 400, hp: 150, icon: '♦️', tier: 1 },
  dagger: { id: 'dagger', name: '단검', cost: 300, as: 0.12, icon: '🔪', tier: 1 },
  boots: { id: 'boots', name: '신속의 장화', cost: 300, ms: 25, icon: '👢', tier: 1 },
  vamp: { id: 'vamp', name: '흡혈의 낫', cost: 900, ad: 15, ls: 0.1, icon: '🩸', tier: 2 },
  blade: { id: 'blade', name: '광선검', cost: 1300, ad: 40, icon: '⚔️', tier: 2 },
  hat: { id: 'hat', name: '마법사의 모자', cost: 1250, ap: 70, icon: '🎩', tier: 2 },
  chain: { id: 'chain', name: '사슬 갑옷', cost: 1000, armor: 45, hp: 100, icon: '⛓️', tier: 2 },
  reaper: { id: 'reaper', name: '저승사자의 가면', cost: 1050, mr: 50, hp: 100, icon: '🎭', tier: 2 },
  belt: { id: 'belt', name: '거인의 허리띠', cost: 1000, hp: 420, icon: '🥋', tier: 2 },
  storm: { id: 'storm', name: '폭풍 단검', cost: 1100, as: 0.35, ms: 10, icon: '🌪️', tier: 2 },
  swift: { id: 'swift', name: '질풍 장화', cost: 800, ms: 50, as: 0.1, icon: '🥾', tier: 2 },
  doom: { id: 'doom', name: '파멸의 대검', cost: 3000, ad: 85, as: 0.1, icon: '🔱', tier: 3 },
  void: { id: 'void', name: '공허의 지팡이', cost: 2900, ap: 120, mp: 250, icon: '🪄', tier: 3 },
  thorn: { id: 'thorn', name: '가시 갑옷', cost: 2600, armor: 90, hp: 250, icon: '🌵', tier: 3 },
  angel: { id: 'angel', name: '수호천사', cost: 2800, armor: 55, mr: 55, hp: 250, icon: '😇', tier: 3 },
}
// AI 구매 순서 (챔피언 종류별)
export const BUILDS = {
  blade: ['sword', 'boots', 'vamp', 'blade', 'chain', 'doom', 'angel'],
  mage: ['tome', 'boots', 'hat', 'void', 'reaper', 'chain', 'void'],
  archer: ['dagger', 'boots', 'storm', 'blade', 'vamp', 'doom', 'angel'],
  tank: ['ruby', 'cloth', 'boots', 'chain', 'belt', 'thorn', 'angel'],
}
export const MINION = {
  melee: { name: '근접 미니언', hp: 470, ad: 15, armor: 0, mr: 0, ms: 330, range: 110, as: 1.0, radius: 20, gold: 21, xp: 60 },
  ranged: { name: '원거리 미니언', hp: 310, ad: 23, armor: 0, mr: 0, ms: 330, range: 440, as: 0.9, radius: 17, gold: 14, xp: 32 },
  cannon: { name: '대포 미니언', hp: 900, ad: 42, armor: 10, mr: 0, ms: 330, range: 330, as: 0.8, radius: 26, gold: 50, xp: 95 },
}
export const TURRET = { range: 790, dmg: 150, interval: 0.95, armor: 60, mr: 60, radius: 52, speed: 1900 }
export const XP_TABLE = (lvl) => 150 + lvl * 70 // lvl -> lvl+1 에 필요한 경험치
export const MAX_LEVEL = 18
export const SUMMONERS = {
  D: { name: '점멸', icon: '💫', cd: 150, desc: '마우스 방향으로 짧게 순간이동' },
  F: { name: '회복', icon: '💚', cd: 110, desc: '체력 회복 + 이동 속도 증가' },
}
