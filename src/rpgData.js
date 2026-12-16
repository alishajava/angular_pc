// 던전 RPG 데이터: 장비, 의뢰(게시판), 파티 레벨과 새로 배우는 기술, 던전 층, 보물상자.

// ---------------------------------------------------------------- 장비 (용사가 낀다)
// slot: weapon | armor | acc. atk·hp·mp·def(받는 피해 감소)·crit(치명타 확률 %)·elem(일반 공격 속성)
export const GEAR = {
  wood_sword: { slot: 'weapon', name: '나무 검', icon: '🗡️', atk: 0, desc: '처음부터 가진 연습용 검.' },
  iron_sword: { slot: 'weapon', name: '철검', icon: '🗡️', atk: 3, price: 30, desc: '튼튼한 기본 검. 공격력 +3' },
  steel_sword: { slot: 'weapon', name: '강철검', icon: '⚔️', atk: 6, price: 70, desc: '잘 벼린 강철 검. 공격력 +6' },
  flame_sword: { slot: 'weapon', name: '불꽃검', icon: '🔥', atk: 8, elem: 'fire', desc: '일반 공격이 불 속성이 된다. 공격력 +8 (지하 2층 보물)' },
  holy_sword: { slot: 'weapon', name: '성검', icon: '✨', atk: 12, crit: 5, elem: 'holy', desc: '빛의 검. 공격력 +12, 치명타 +5%, 빛 속성 (지하 3층 보물)' },
  cloth: { slot: 'armor', name: '천 옷', icon: '👕', desc: '평범한 여행 옷.' },
  leather: { slot: 'armor', name: '가죽 갑옷', icon: '🦺', hp: 8, def: 1, price: 25, desc: '최대 HP +8, 받는 피해 -1' },
  chain: { slot: 'armor', name: '사슬 갑옷', icon: '🛡️', hp: 15, def: 2, price: 60, desc: '최대 HP +15, 받는 피해 -2' },
  frost_mail: { slot: 'armor', name: '서리 갑옷', icon: '❄️', hp: 20, def: 3, desc: '최대 HP +20, 받는 피해 -3 (지하 2층 보물)' },
  dragon_mail: { slot: 'armor', name: '용린 갑옷', icon: '🐉', hp: 30, def: 4, desc: '최대 HP +30, 받는 피해 -4 (지하 3층 보물)' },
  lucky: { slot: 'acc', name: '행운의 부적', icon: '🍀', crit: 12, price: 40, desc: '치명타 확률 +12%' },
  mana_ring: { slot: 'acc', name: '마나 반지', icon: '💍', mp: 8, price: 35, desc: '최대 MP +8' },
  guard_neck: { slot: 'acc', name: '수호 목걸이', icon: '📿', def: 2, hp: 5, desc: '받는 피해 -2, 최대 HP +5 (지하 1층 보물)' },
  hero_badge: { slot: 'acc', name: '용사의 증표', icon: '🏅', atk: 3, crit: 6, desc: '공격력 +3, 치명타 +6% (의뢰 보상)' },
}
export const SHOP_GEAR = ['iron_sword', 'steel_sword', 'leather', 'chain', 'lucky', 'mana_ring']
export const SLOT_NAMES = { weapon: '무기', armor: '갑옷', acc: '장신구' }

export function gearStats(equip) {
  const t = { atk: 0, hp: 0, mp: 0, def: 0, crit: 0, elem: null }
  for (const id of Object.values(equip || {})) {
    const g = GEAR[id]
    if (!g) continue
    t.atk += g.atk || 0
    t.hp += g.hp || 0
    t.mp += g.mp || 0
    t.def += g.def || 0
    t.crit += g.crit || 0
    if (g.elem) t.elem = g.elem
  }
  return t
}

// ---------------------------------------------------------------- 파티 레벨 (이긴 적 수로 오른다)
export const LEVEL_EXP = [0, 5, 12, 22, 35, 50, 70] // 레벨 1부터: 이만큼 처치하면 다음 레벨
export function levelOf(exp) {
  let lv = 1
  while (lv < LEVEL_EXP.length && exp >= LEVEL_EXP[lv]) lv++
  return lv
}
// 레벨마다 용사 공격력 +1, 최대 HP +3 / 동료 최대 HP +2
export const LEVEL_BONUS = { atk: 1, hp: 3, allyHp: 2 }

// 레벨이 오르면 배우는 기술 (battle.js 의 기술 id)
export const LEARN = [
  { lv: 2, who: 'hero', id: 'frost', name: '얼음 칼날' },
  { lv: 3, who: 'lumie', id: 'ward', name: '수호의 노래' },
  { lv: 3, who: 'sera', id: 'triple', name: '연속 찌르기' },
  { lv: 4, who: 'hero', id: 'holy', name: '성광참' },
  { lv: 5, who: 'lumie', id: 'hymn', name: '빛의 찬가' },
  { lv: 5, who: 'sera', id: 'skyspear', name: '천공창' },
]

// ---------------------------------------------------------------- 속성과 약점
export const ELEM_NAMES = { fire: '불', ice: '얼음', thunder: '번개', holy: '빛', pierce: '찌르기' }

// ---------------------------------------------------------------- 의뢰 게시판
// kind: kill(종류별 처치) | floor(층 도달) | find(숨은 보물) | deliver(단풍마을 이장에게 편지)
export const QUESTS = [
  { id: 'slime5', title: '슬라임 소탕', kind: 'kill', target: 'slime', need: 5, reward: { coins: 40, item: 'herb3' }, desc: '숲길의 슬라임 5마리를 처치해 주세요. — 약초상' },
  { id: 'bat4', title: '박쥐 쫓아내기', kind: 'kill', target: 'bat', need: 4, reward: { coins: 45, gear: 'mana_ring' }, desc: '밤마다 박쥐가 우리 집 지붕에… 4마리만 부탁해요. — 마을 사람' },
  { id: 'letter', title: '단풍마을에 편지 전하기', kind: 'deliver', need: 1, reward: { coins: 50 }, desc: '단풍마을 이장님께 이 편지를 전해 주게. — 촌장' },
  { id: 'treasure', title: '숲길의 숨은 보물', kind: 'find', need: 1, reward: { coins: 30, gear: 'hero_badge' }, desc: '숲길 어딘가에 옛 용사의 보물이 묻혀 있다는 소문이… 반짝이는 곳을 찾아보세요. — 떠돌이 시인' },
  { id: 'floor2', title: '지하 2층 탐사', kind: 'floor', need: 2, reward: { coins: 60, gear: 'lucky' }, desc: '던전 아래층으로 내려가는 길을 찾아 주게. 지하 1층 해골 기사를 쓰러뜨려야 계단이 열린다네. — 촌장' },
  { id: 'golem', title: '얼음 골렘 토벌', kind: 'floor', need: 3, reward: { coins: 90 }, desc: '지하 2층의 얼음 골렘을 쓰러뜨리고 3층으로! — 대장장이' },
]
// 숨은 보물 자리 (숲길 타일 좌표)
export const TREASURE_SPOT = [21, 1]

// ---------------------------------------------------------------- 던전 층
// boss: 층 보스 종류(battle.js ENEMY_KINDS), mobs: 그 층에 나오는 몬스터 종류, theme: 그림 색조
export const FLOORS = {
  1: { title: '지하 1층 · 어둠의 회랑', theme: 'dungeon', mobs: ['normal'], boss: 'knight', bossHp: 64, bossDmg: 10, bossCoin: 35 },
  2: { title: '지하 2층 · 얼음 동굴', theme: 'ice', mobs: ['frost', 'yeti'], boss: 'golem', bossHp: 100, bossDmg: 12, bossCoin: 50 },
  3: { title: '지하 3층 · 용암 굴', theme: 'lava', mobs: ['magma', 'firebat'], boss: 'boss', bossHp: 140, bossDmg: 15, bossCoin: 80 },
}
// 보물상자: 층(또는 'forest')마다 [col, row, 내용]. 장비는 한 번만 얻는다
export const CHESTS = {
  1: [[10, 6, 'guard_neck'], [3, 13, 'herb2']],
  2: [[10, 6, 'flame_sword'], [7, 17, 'frost_mail'], [2, 24, 'herb2']],
  3: [[10, 6, 'holy_sword'], [9, 14, 'dragon_mail'], [3, 24, 'mana2']],
}
