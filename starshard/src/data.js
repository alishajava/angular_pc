// 별조각 서바이버 — 데이터 (무기 · 패시브 · 진화 · 적 · 보스 · 캐릭터 · 영구 강화 · 업적)
export const WEAPONS = {
  star: {
    name: '별빛탄', icon: '✨', color: '#ffe58a', kind: 'proj', desc: '가장 가까운 적에게 별빛 탄을 쏩니다.',
    base: { dmg: 13, cd: 0.9, count: 1, speed: 430, pierce: 0, area: 1, dur: 1.5 },
    ups: [{ count: 1 }, { dmg: 6 }, { cdm: 0.85 }, { count: 1 }, { dmg: 8, pierce: 1 }, { count: 1 }, { dmg: 14, pierce: 1 }],
    upText: ['탄 +1', '공격력 +6', '쿨다운 -15%', '탄 +1', '공격력 +8 · 관통 +1', '탄 +1', '공격력 +14 · 관통 +1'],
  },
  orbit: {
    name: '수호 구슬', icon: '🔮', color: '#9ad0ff', kind: 'orbit', desc: '몸 주위를 도는 구슬이 닿는 적을 벱니다.',
    base: { dmg: 13, cd: 0, count: 2, speed: 2.8, area: 1, dur: 0 },
    ups: [{ count: 1 }, { dmg: 5, speed: 0.3 }, { area: 0.15 }, { count: 1 }, { dmg: 8 }, { count: 1, speed: 0.3 }, { dmg: 11, area: 0.2 }],
    upText: ['구슬 +1', '공격력 +5 · 속도 증가', '범위 +15%', '구슬 +1', '공격력 +8', '구슬 +1 · 속도 증가', '공격력 +11 · 범위 +20%'],
  },
  chain: {
    name: '연쇄 번개', icon: '⚡', color: '#d8f0ff', kind: 'chain', desc: '무작위 적에게 번개가 내리치고 주변으로 튑니다.',
    base: { dmg: 11, cd: 1.95, count: 1, chain: 2, area: 1, dur: 0 },
    ups: [{ chain: 1 }, { dmg: 5 }, { cdm: 0.88 }, { count: 1 }, { chain: 2, dmg: 4 }, { cdm: 0.88 }, { count: 1, dmg: 7 }],
    upText: ['튕김 +1', '공격력 +5', '쿨다운 -12%', '번개 +1', '튕김 +2 · 공격력 +4', '쿨다운 -12%', '번개 +1 · 공격력 +7'],
  },
  nova: {
    name: '불꽃 파동', icon: '🔥', color: '#ff9a4a', kind: 'nova', desc: '주기적으로 사방에 불꽃 파동을 퍼뜨려 적을 밀어냅니다.',
    base: { dmg: 26, cd: 3.0, count: 1, area: 1, knock: 240, dur: 0 },
    ups: [{ area: 0.2 }, { dmg: 10 }, { cdm: 0.85 }, { area: 0.2, knock: 60 }, { dmg: 14 }, { cdm: 0.85 }, { area: 0.25, dmg: 20 }],
    upText: ['범위 +20%', '공격력 +10', '쿨다운 -15%', '범위 +20%', '공격력 +14', '쿨다운 -15%', '범위 +25% · 공격력 +20'],
  },
  boomerang: {
    name: '바람 칼날', icon: '🌀', color: '#8affc0', kind: 'boomerang', desc: '바라보는 방향으로 던지면 되돌아오며 적을 베어냅니다.',
    base: { dmg: 17, cd: 1.7, count: 1, speed: 380, pierce: 99, area: 1, dur: 1.5 },
    ups: [{ count: 1 }, { dmg: 8 }, { area: 0.25 }, { count: 1 }, { cdm: 0.85 }, { dmg: 12 }, { count: 1, area: 0.2 }],
    upText: ['칼날 +1', '공격력 +8', '크기 +25%', '칼날 +1', '쿨다운 -15%', '공격력 +12', '칼날 +1 · 크기 +20%'],
  },
  pool: {
    name: '독 늪', icon: '☠️', color: '#9aff6a', kind: 'pool', desc: '적이 있는 곳에 독 늪을 만들어 지속 피해를 줍니다.',
    base: { dmg: 7, cd: 3.4, count: 1, area: 1, dur: 3.2, tick: 0.5 },
    ups: [{ area: 0.2 }, { dmg: 4 }, { count: 1 }, { dur: 1 }, { dmg: 6 }, { count: 1 }, { area: 0.3, dmg: 8 }],
    upText: ['범위 +20%', '공격력 +4', '늪 +1', '지속 +1초', '공격력 +6', '늪 +1', '범위 +30% · 공격력 +8'],
  },
  aura: {
    name: '성스러운 기운', icon: '☀️', color: '#ffe0a0', kind: 'aura', desc: '몸 주위의 적에게 끊임없이 피해를 줍니다.',
    base: { dmg: 7, cd: 0, count: 1, area: 1, dur: 0, tick: 0.5 },
    ups: [{ area: 0.15 }, { dmg: 3 }, { area: 0.15 }, { dmg: 4 }, { area: 0.2 }, { dmg: 5 }, { area: 0.2, dmg: 6 }],
    upText: ['범위 +15%', '공격력 +3', '범위 +15%', '공격력 +4', '범위 +20%', '공격력 +5', '범위 +20% · 공격력 +6'],
  },
  ice: {
    name: '얼음 창', icon: '❄️', color: '#aef0ff', kind: 'proj', desc: '적을 꿰뚫으며 느리게 만드는 얼음 창을 쏩니다.',
    base: { dmg: 12, cd: 1.3, count: 1, speed: 520, pierce: 2, area: 1, dur: 1.2, slow: 0.35 },
    ups: [{ pierce: 1 }, { dmg: 5 }, { count: 1 }, { cdm: 0.85 }, { dmg: 7, pierce: 1 }, { count: 1 }, { dmg: 10, slow: 0.15 }],
    upText: ['관통 +1', '공격력 +5', '창 +1', '쿨다운 -15%', '공격력 +7 · 관통 +1', '창 +1', '공격력 +10 · 둔화 증가'],
  },
}
export const MAX_WEAPON_LV = 8
export const MAX_PASSIVE_LV = 5

export const PASSIVES = {
  might: { name: '마력 결정', icon: '💎', desc: '공격력 +10%', per: 0.1 },
  haste: { name: '시간의 모래시계', icon: '⏳', desc: '쿨다운 -8%', per: 0.08 },
  area: { name: '확대경', icon: '🔍', desc: '공격 범위 +10%', per: 0.1 },
  speed: { name: '바람 신발', icon: '👟', desc: '이동 속도 +8%', per: 0.08 },
  maxhp: { name: '생명의 열매', icon: '🍎', desc: '최대 체력 +15%', per: 0.15 },
  magnet: { name: '자석 돌', icon: '🧲', desc: '획득 범위 +30%', per: 0.3 },
  armor: { name: '철갑', icon: '🛡️', desc: '받는 피해 -1', per: 1 },
  growth: { name: '성장의 씨앗', icon: '🌱', desc: '경험치 +8%', per: 0.08 },
  luck: { name: '네잎클로버', icon: '🍀', desc: '치명타 확률 +6% · 행운', per: 0.06 },
  regen: { name: '재생의 이끼', icon: '🌿', desc: '체력 재생 +0.5/초', per: 0.5 },
}

// 무기가 최대 레벨이고 필요한 패시브를 가지고 있으면 진화
export const EVOLUTIONS = {
  star: { needs: 'haste', name: '별똥별 폭풍', icon: '🌠', desc: '수많은 별똥별이 쏟아지며 폭발합니다.', mods: { count: 5, dmgm: 2, pierce: 3, cdm: 0.8, explode: 60 } },
  orbit: { needs: 'area', name: '은하 고리', icon: '🪐', desc: '거대한 고리가 은하처럼 돕니다.', mods: { count: 4, dmgm: 1.8, area: 0.6, speed: 0.8 } },
  chain: { needs: 'might', name: '천둥신의 심판', icon: '🌩️', desc: '하늘의 번개가 연달아 내리칩니다.', mods: { count: 2, chain: 5, dmgm: 1.7, cdm: 0.6 } },
  aura: { needs: 'maxhp', name: '성역', icon: '🌞', desc: '거대한 빛의 영역이 적을 태우고 몸을 치유합니다.', mods: { area: 0.9, dmgm: 2.2, heal: 1 } },
}

// from: 등장 시각(초), w: 가중치
export const ENEMIES = {
  bat: { name: '그림자 박쥐', r: 10, speed: 118, hp: 6, dmg: 5, xp: 1, color: '#7a6ad8', shape: 'bat', from: 0, w: 5 },
  slime: { name: '밤 슬라임', r: 13, speed: 62, hp: 14, dmg: 7, xp: 1, color: '#58c88a', shape: 'blob', from: 0, w: 6 },
  ghoul: { name: '해골 병사', r: 17, speed: 52, hp: 48, dmg: 11, xp: 3, color: '#c9a86a', shape: 'skeleton', from: 100, w: 4 },
  charger: { name: '돌진 늑대', r: 14, speed: 72, hp: 32, dmg: 10, xp: 3, color: '#d86a6a', shape: 'wolf', from: 200, w: 3, behavior: 'charge', stomp: false },
  splitter: { name: '분열체', r: 17, speed: 56, hp: 40, dmg: 9, xp: 3, color: '#d8a0e8', shape: 'blob', from: 300, w: 3, behavior: 'split' },
  spitter: { name: '도깨비불', r: 12, speed: 58, hp: 26, dmg: 7, xp: 4, color: '#9ae85a', shape: 'wisp', from: 400, w: 3, behavior: 'ranged', stomp: false },
  brute: { name: '오우거', r: 26, speed: 44, hp: 190, dmg: 17, xp: 9, color: '#9a8a7a', shape: 'brute', from: 460, w: 2 },
}
export const BOSSES = [
  { id: 'lord', name: '타락한 기사왕', at: 240, r: 44, speed: 52, hp: 2200, dmg: 20, color: '#6a4ad8', shape: 'boss1', gold: 60 },
  { id: 'dragon', name: '별을 삼킨 용', at: 480, r: 54, speed: 60, hp: 6200, dmg: 26, color: '#d84a6a', shape: 'boss2', gold: 100 },
  { id: 'eclipse', name: '일식의 왕', at: 720, r: 62, speed: 66, hp: 14000, dmg: 32, color: '#222233', shape: 'boss3', gold: 200, final: true },
]
export const SWARMS = [150, 330, 540, 640] // 박쥐 떼가 포위하는 시각

export const CHARACTERS = {
  luna: { name: '루나', icon: '🌙', color: '#ffe58a', start: 'star', cost: 0, trait: '경험치 +10%', mods: { xp: 0.1 }, desc: '별빛 마법사. 균형 잡힌 시작.' },
  kai: { name: '카이', icon: '🌪️', color: '#8ad8ff', start: 'orbit', cost: 300, trait: '이동 속도 +12%', mods: { speed: 0.12 }, desc: '바람의 수호자. 빠르고 가볍다.' },
  mira: { name: '미라', icon: '🔥', color: '#ff9a6a', start: 'nova', cost: 500, trait: '체력 +25% · 재생', mods: { hp: 0.25, regen: 0.5 }, desc: '불꽃의 수녀. 맷집이 좋다.' },
  silver: { name: '실버', icon: '❄️', color: '#cfe8ff', start: 'ice', cost: 800, trait: '치명타 +12%', mods: { crit: 0.12 }, desc: '서리 궁수. 치명타의 달인.' },
  eli: { name: '엘리', icon: '⚡', color: '#f0f0ff', start: 'chain', cost: 1200, trait: '쿨다운 -10%', mods: { cd: 0.1 }, desc: '번개의 소녀. 빠른 연사.' },
}

export const META = {
  hp: { name: '튼튼한 몸', icon: '❤️', desc: '최대 체력 +10%', max: 5, cost: [60, 120, 200, 320, 500], per: 0.1 },
  might: { name: '날카로운 마력', icon: '⚔️', desc: '공격력 +5%', max: 5, cost: [80, 150, 260, 400, 600], per: 0.05 },
  xp: { name: '배움의 별', icon: '📚', desc: '경험치 +6%', max: 5, cost: [60, 120, 200, 320, 500], per: 0.06 },
  speed: { name: '가벼운 발', icon: '👟', desc: '이동 속도 +4%', max: 4, cost: [70, 140, 240, 380], per: 0.04 },
  magnet: { name: '넓은 손길', icon: '🧲', desc: '획득 범위 +15%', max: 4, cost: [50, 100, 180, 300], per: 0.15 },
  greed: { name: '황금 손', icon: '💰', desc: '골드 +10%', max: 5, cost: [100, 200, 350, 550, 800], per: 0.1 },
  armor: { name: '단단한 껍질', icon: '🛡️', desc: '받는 피해 -1', max: 3, cost: [200, 450, 800], per: 1 },
  revive: { name: '불사조의 깃털', icon: '🪶', desc: '죽어도 한 번 부활', max: 1, cost: [900], per: 1 },
  reroll: { name: '운명의 주사위', icon: '🎲', desc: '레벨업 선택지 다시 뽑기 +1', max: 3, cost: [150, 300, 500], per: 1 },
  skip: { name: '지우개', icon: '🧽', desc: '선택지 제외하기 +1', max: 3, cost: [120, 250, 420], per: 1 },
}

export const ACHIEVEMENTS = [
  { id: 'first_blood', name: '첫 사냥', desc: '적을 100마리 처치', test: (s) => s.kills >= 100 },
  { id: 'slayer', name: '학살자', desc: '한 판에 적 1,000마리 처치', test: (s) => s.kills >= 1000 },
  { id: 'survive5', name: '밤의 생존자', desc: '5분 생존', test: (s) => s.time >= 300 },
  { id: 'survive10', name: '새벽을 기다리며', desc: '10분 생존', test: (s) => s.time >= 600 },
  { id: 'lvl20', name: '별의 제자', desc: '레벨 20 달성', test: (s) => s.level >= 20 },
  { id: 'evolve', name: '진화의 순간', desc: '무기를 진화시키기', test: (s) => s.evolved },
  { id: 'boss', name: '군주 사냥꾼', desc: '보스 처치', test: (s) => s.bossKills >= 1 },
  { id: 'win', name: '일식을 넘어', desc: '최종 보스 처치로 승리', test: (s) => s.won },
]

// 레벨업에 필요한 경험치
export const xpNeed = (lvl) => 4 + (lvl - 1) * 5 + Math.floor((lvl - 1) * (lvl - 1) * 0.25)
