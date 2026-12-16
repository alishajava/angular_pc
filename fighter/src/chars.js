// 캐릭터와 기술 데이터. 모든 수치는 60프레임 기준.
// box: [앞쪽 시작, 앞쪽 끝, 위(음수), 아래] — 발 위치 기준, 바라보는 방향이 +.
// height: 'mid'(서서·앉아 막기 모두 가능) | 'low'(앉아 막기) | 'high'(점프 공격: 서서 막기) | 'grab'(못 막음)

const BASE = {
  slp: { name: '약 펀치', pose: 'jab', startup: 4, active: 3, recovery: 7, dmg: 38, hitstun: 14, blockstun: 9, push: 5, box: [18, 84, -140, -108], height: 'mid', cancel: true },
  shp: { name: '강 킥', pose: 'kick', startup: 8, active: 4, recovery: 17, dmg: 86, hitstun: 20, blockstun: 14, push: 9, box: [22, 108, -122, -78], height: 'mid', heavy: true, cancel: true },
  clp: { name: '앉아 약 펀치', pose: 'cjab', startup: 5, active: 3, recovery: 8, dmg: 32, hitstun: 13, blockstun: 8, push: 5, box: [18, 84, -74, -44], height: 'low', cancel: true, crouch: true },
  chp: { name: '다리 후리기', pose: 'sweep', startup: 9, active: 4, recovery: 22, dmg: 76, hitstun: 20, blockstun: 12, push: 6, box: [20, 118, -28, 0], height: 'low', kd: true, heavy: true, crouch: true },
  jlp: { name: '점프 약 공격', pose: 'jpunch', startup: 4, active: 10, recovery: 4, dmg: 48, hitstun: 15, blockstun: 10, push: 4, box: [6, 72, -96, -40], height: 'high', air: true },
  jhp: { name: '점프 강 킥', pose: 'jkick', startup: 6, active: 7, recovery: 6, dmg: 80, hitstun: 19, blockstun: 13, push: 6, box: [8, 94, -62, -6], height: 'high', air: true, heavy: true },
  throw: { name: '잡아 던지기', pose: 'throw', startup: 3, active: 2, recovery: 24, dmg: 120, type: 'grab', range: 80, height: 'grab' },
}

function moves(over) {
  const m = {}
  for (const [k, v] of Object.entries(BASE)) m[k] = { ...v, ...(over[k] || {}) }
  for (const k of ['spN', 'spF', 'spD', 'spH', 'spQ', 'ctr', 'super']) if (over[k]) m[k] = { special: true, ...over[k] }
  for (const [k, v] of Object.entries(m)) v.id = k
  return m
}

export const CHARS = [
  {
    id: 'kaito', name: '카이토', title: '바람의 격투가', style: '균형형',
    desc: '장풍·돌려차기·승천권을 고루 갖춘 기본형. 처음이라면 카이토부터!',
    hp: 1000, walk: 3.3, back: 2.6, jumpV: 15.5, jumpX: 4, dmgMul: 1, size: 1,
    look: { skin: '#f1c49a', hair: '#2a1e1a', hairStyle: 'spiky', top: '#f4f4f0', pants: '#f4f4f0', belt: '#1a1a1a', band: '#d83a3a', accent: '#d83a3a' },
    alt: { top: '#2a3a6a', pants: '#2a3a6a', band: '#f4f4f0', accent: '#4a9aff', hair: '#5a3a1a' },
    moves: moves({
      spN: { name: '기공파', pose: 'push', startup: 12, active: 1, recovery: 28, proj: { kind: 'ki', vx: 7, y: -112, w: 42, h: 34, dmg: 72, hitstun: 18, blockstun: 14, life: 150 } },
      spF: { name: '돌풍각', pose: 'spin', startup: 8, active: 21, recovery: 16, moveVx: 5.5, hits: 3, interval: 7, dmg: 34, hitstun: 16, blockstun: 10, push: 3, box: [0, 94, -134, -80], height: 'mid', kdLast: true },
      spD: { name: '승천권', pose: 'uppercut', startup: 3, active: 12, recovery: 28, invul: 9, rise: { vy: -13, vx: 2.2 }, dmg: 104, hitstun: 20, blockstun: 14, push: 4, box: [6, 66, -196, -80], height: 'mid', kd: true },
      spH: { name: '질풍 미끄럼차기', pose: 'slide', startup: 7, active: 16, recovery: 20, moveVx: 7.5, dmg: 82, hitstun: 18, blockstun: 12, push: 5, box: [10, 110, -40, 0], height: 'low', kd: true },
      spQ: { name: '반격 자세', pose: 'stance', startup: 3, active: 26, recovery: 18, counter: true },
      ctr: { name: '반격 정권', pose: 'jab', startup: 2, active: 5, recovery: 18, dmg: 120, hitstun: 22, blockstun: 12, push: 9, box: [10, 104, -160, -60], height: 'mid', kd: true },
      super: { name: '열풍난무', pose: 'rush', startup: 6, active: 30, recovery: 24, invul: 12, moveVx: 8.5, hits: 8, interval: 3, dmg: 36, hitstun: 18, blockstun: 8, push: 1, box: [8, 98, -150, -60], height: 'mid', kdLast: true },
    }),
  },
  {
    id: 'mira', name: '미라', title: '그림자 닌자', style: '스피드형',
    desc: '빠르고 높이 뛴다. 표창과 순식간에 지나가는 베기로 흔든다. 체력은 조금 낮다.',
    hp: 900, walk: 4.2, back: 3.4, jumpV: 16.5, jumpX: 4.8, dmgMul: 0.95, size: 0.95,
    look: { skin: '#f6d2b4', hair: '#3a2a6a', hairStyle: 'ponytail', top: '#2a2f4a', pants: '#2a2f4a', belt: '#c8324a', band: '#c8324a', accent: '#c8324a', scarf: '#c8324a' },
    alt: { hair: '#c84a2a', top: '#e4e2ec', pants: '#e4e2ec', belt: '#2a7ad8', band: '#2a7ad8', accent: '#2a7ad8', scarf: '#2a7ad8' },
    moves: moves({
      slp: { startup: 3, recovery: 6 },
      spN: { name: '표창', pose: 'throwstar', startup: 9, active: 1, recovery: 22, proj: { kind: 'star', vx: 11, y: -118, w: 26, h: 20, dmg: 52, hitstun: 15, blockstun: 11, life: 100 } },
      spF: { name: '그림자 베기', pose: 'dashslash', startup: 6, active: 14, recovery: 18, moveVx: 12, ghost: true, dmg: 88, hitstun: 20, blockstun: 12, push: 3, box: [-20, 80, -150, -40], height: 'mid' },
      spD: { name: '제비차기', pose: 'flipkick', startup: 4, active: 12, recovery: 24, invul: 8, rise: { vy: -12, vx: 1.5 }, dmg: 94, hitstun: 20, blockstun: 12, push: 4, box: [0, 74, -186, -60], height: 'mid', kd: true },
      spH: { name: '낙화각', pose: 'axe', startup: 14, active: 6, recovery: 18, moveVx: 3, dmg: 86, hitstun: 20, blockstun: 12, push: 4, box: [10, 88, -170, -60], height: 'high', overhead: true },
      spQ: { name: '연막 이동', pose: 'push', startup: 6, active: 2, recovery: 14, teleport: true, invul: 16 },
      super: { name: '천본앵', pose: 'rush', startup: 8, active: 30, recovery: 22, invul: 14, teleport: true, hits: 10, interval: 3, dmg: 31, hitstun: 18, blockstun: 8, push: 0.5, box: [-10, 90, -160, -40], height: 'mid', kdLast: true },
    }),
  },
  {
    id: 'gordo', name: '고르도', title: '강철 곰 레슬러', style: '파워형',
    desc: '느리지만 한 방이 크다. 가까이 붙으면 대지 메치기로 잡아서 큰 피해! 돌진은 한 번 맞아도 버틴다.',
    hp: 1200, walk: 2.4, back: 2.0, jumpV: 14, jumpX: 3.4, dmgMul: 1.18, size: 1.14,
    look: { skin: '#d8a070', hair: '#5a3418', hairStyle: 'bald', beard: true, top: null, pants: '#2a5aa8', belt: '#e8c040', band: null, accent: '#e8c040' },
    alt: { hair: '#2a2a2a', pants: '#c83a3a', belt: '#f0f0f0', accent: '#ff7a5a' },
    moves: moves({
      shp: { startup: 10, recovery: 20, dmg: 96 },
      spN: { name: '대지 메치기', pose: 'grab', startup: 6, active: 3, recovery: 38, type: 'grab', range: 112, dmg: 210, height: 'grab' },
      spF: { name: '어깨 돌진', pose: 'tackle', startup: 10, active: 14, recovery: 22, armor: 1, moveVx: 7, dmg: 112, hitstun: 22, blockstun: 14, push: 8, box: [10, 82, -150, -50], height: 'mid', kd: true },
      spD: { name: '곰 박치기', pose: 'headbutt', startup: 4, active: 10, recovery: 30, invul: 8, rise: { vy: -10, vx: 1 }, dmg: 118, hitstun: 20, blockstun: 14, push: 6, box: [0, 70, -200, -90], height: 'mid', kd: true },
      spH: { name: '곰 포옹 메치기', pose: 'grab', startup: 8, active: 3, recovery: 44, type: 'grab', range: 96, dmg: 250, height: 'grab' },
      spQ: { name: '땅 울리기', pose: 'slam', startup: 18, active: 4, recovery: 26, quake: true, dmg: 70, height: 'quake' },
      super: { name: '대지진', pose: 'slam', startup: 16, active: 6, recovery: 30, invul: 16, quake: true, dmg: 290, height: 'quake' },
    }),
  },
  {
    id: 'lin', name: '린', title: '청룡 봉술가', style: '리치형',
    desc: '긴 봉으로 멀리서 찌른다. 느린 회오리로 길을 막고, 연환곤으로 몰아붙인다.',
    hp: 980, walk: 3.1, back: 2.6, jumpV: 15.2, jumpX: 3.9, dmgMul: 1, size: 1.02, weapon: 'staff',
    look: { skin: '#f2cfa8', hair: '#1a1a22', hairStyle: 'bun', top: '#2f8a6a', pants: '#e8e4d8', belt: '#e8c040', band: null, accent: '#e8c040' },
    alt: { hair: '#6a3a2a', top: '#a83a5a', pants: '#2a2a3a', belt: '#f0f0f0', accent: '#ff9ad0' },
    moves: moves({
      slp: { box: [18, 104, -140, -108] },
      shp: { pose: 'staffswing', box: [20, 130, -130, -70], startup: 9 },
      chp: { box: [20, 136, -28, 0] },
      spN: { name: '회오리', pose: 'push', startup: 13, active: 1, recovery: 30, proj: { kind: 'wind', vx: 4.6, y: -100, w: 56, h: 70, dmg: 68, hitstun: 18, blockstun: 14, life: 200 } },
      spF: { name: '연환곤', pose: 'staffrush', startup: 7, active: 20, recovery: 18, moveVx: 3, hits: 4, interval: 5, dmg: 27, hitstun: 16, blockstun: 9, push: 3, box: [10, 128, -140, -70], height: 'mid', kdLast: true },
      spD: { name: '용승곤', pose: 'uppercut', startup: 4, active: 12, recovery: 28, invul: 8, rise: { vy: -12.5, vx: 1.8 }, dmg: 100, hitstun: 20, blockstun: 14, push: 4, box: [0, 84, -206, -70], height: 'mid', kd: true },
      spH: { name: '천룡 내려치기', pose: 'axe', startup: 15, active: 6, recovery: 20, moveVx: 2, dmg: 96, hitstun: 20, blockstun: 14, push: 5, box: [10, 130, -190, -60], height: 'high', overhead: true },
      spQ: { name: '반격 자세', pose: 'stance', startup: 3, active: 24, recovery: 20, counter: true },
      ctr: { name: '반격 찌르기', pose: 'staffswing', startup: 2, active: 6, recovery: 18, dmg: 118, hitstun: 22, blockstun: 12, push: 9, box: [10, 134, -150, -70], height: 'mid', kd: true },
      super: { name: '백룡난무', pose: 'staffrush', startup: 6, active: 34, recovery: 24, invul: 12, moveVx: 5, hits: 11, interval: 3, dmg: 27, hitstun: 18, blockstun: 8, push: 0.6, box: [10, 136, -160, -50], height: 'mid', kdLast: true },
    }),
  },
  {
    id: 'shade', name: '섀도', title: '그림자 왕', style: '보스', boss: true,
    desc: '아케이드 마지막 상대. 어둠 구슬과 순간이동 일격을 쓴다. 아케이드를 한 번 클리어하면 고를 수 있다.',
    hp: 1250, walk: 3.4, back: 2.8, jumpV: 15.5, jumpX: 4.2, dmgMul: 1.12, size: 1.08,
    look: { skin: '#9a8cb0', hair: '#e8e8f4', hairStyle: 'long', top: '#1a0f2a', pants: '#1a0f2a', belt: '#a040e0', band: null, accent: '#a040e0', cape: '#2a0a3a', eye: '#ff3a5a' },
    alt: { hair: '#2a2a3a', top: '#e8e0f4', pants: '#e8e0f4', belt: '#30c0a0', accent: '#30c0a0', cape: '#3a4a6a', eye: '#3affd0' },
    moves: moves({
      spN: { name: '어둠 구슬', pose: 'push', startup: 11, active: 1, recovery: 26, proj: { kind: 'dark', vx: 6.5, y: -110, w: 46, h: 46, dmg: 78, hitstun: 18, blockstun: 14, life: 160 } },
      spF: { name: '그림자 일격', pose: 'rush', startup: 14, active: 6, recovery: 22, teleport: true, dmg: 110, hitstun: 22, blockstun: 14, push: 8, box: [0, 96, -160, -50], height: 'mid', kd: true },
      spD: { name: '흑룡승', pose: 'uppercut', startup: 3, active: 12, recovery: 26, invul: 9, rise: { vy: -13, vx: 2 }, dmg: 108, hitstun: 20, blockstun: 14, push: 4, box: [0, 74, -200, -70], height: 'mid', kd: true },
      spH: { name: '그림자 미끄럼', pose: 'slide', startup: 8, active: 14, recovery: 20, moveVx: 8, dmg: 88, hitstun: 18, blockstun: 12, push: 5, box: [10, 112, -40, 0], height: 'low', kd: true },
      spQ: { name: '어둠 반격', pose: 'stance', startup: 3, active: 26, recovery: 18, counter: true },
      ctr: { name: '어둠 반격타', pose: 'rush', startup: 2, active: 6, recovery: 18, dmg: 126, hitstun: 22, blockstun: 12, push: 9, box: [0, 104, -160, -50], height: 'mid', kd: true },
      super: { name: '일식', pose: 'rush', startup: 8, active: 30, recovery: 24, invul: 14, teleport: true, hits: 9, interval: 3, dmg: 38, hitstun: 18, blockstun: 8, push: 0.5, box: [-10, 96, -160, -40], height: 'mid', kdLast: true },
    }),
  },
]
export const charById = (id) => CHARS.find((c) => c.id === id)
// 같은 캐릭터끼리 싸울 때 2P 쪽 색 (캐릭터마다 한 번 만들어 둔다)
const altCache = {}
export function altChar(ch) {
  if (!ch.alt) return ch
  if (!altCache[ch.id]) altCache[ch.id] = { ...ch, look: { ...ch.look, ...ch.alt } }
  return altCache[ch.id]
}

// 커맨드 (오른쪽을 보고 있을 때 기준. 왼쪽을 보면 좌우가 반대)
export const CMD = {
  spN: '↓↘→ + L', spF: '↓↙← + L', spD: '→↓↘ + L', spH: '→↘↓↙← + L', spQ: '↓↓ + L', super: '↓↘→↓↘→ + L',
}
// 간편 입력(방향 + L 하나로)
export const SIMPLE = { spN: 'L', spF: '앞 + L', spD: '아래 + L', spH: '뒤 + L', spQ: '뒤아래 + L', super: 'U' }

// 조작 안내 (기술표). simple: 간편 입력 모드면 방향+L 로 보여 준다
export function moveList(ch, simple = false) {
  const m = ch.moves
  const K = simple ? SIMPLE : CMD
  const out = [
    ['약 공격', 'J'],
    ['강 공격', 'K'],
    ['앉아서 강 공격 (다리 후리기)', 'S + K'],
    ['잡기 (가까이서)', 'I  또는  J + K'],
    ['대시 / 백스텝', '앞앞 / 뒤뒤'],
  ]
  for (const k of ['spN', 'spF', 'spD', 'spH', 'spQ']) if (m[k]) out.push([m[k].name + (k === 'spD' ? ' (대공)' : m[k].overhead ? ' (서서 막기)' : m[k].height === 'low' ? ' (앉아 막기)' : m[k].counter ? ' (맞으면 받아침)' : ''), K[k]])
  out.push([`초필살기 · ${m.super.name} (게이지 MAX${simple ? '' : ' · U도 됨'})`, K.super])
  return out
}
