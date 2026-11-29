import { defineStore } from 'pinia'
import { reactive, ref, shallowRef } from 'vue'
import { parseGrid, canMoveTo as canMoveToTile, tileCenter as tileCenterOf } from '../mapUtils'
import { useTownStore } from './town'

// One continuous dungeon made of 3 connected maze sections, stacked
// vertically and joined by a single-tile gap in the shared border row.
// '#' = wall, '.' = floor.
const SECTION = [
  '#..........#',
  '#.##.####..#',
  '#.#......#.#',
  '#.#.####.#.#',
  '#...#..#...#',
  '#.###..###.#',
  '#..........#',
  '#.####.##..#',
]

const MAP = [
  '############', // section 1 top (outer wall)
  ...SECTION,
  '#.##########', // section 1 bottom, gap at col 1 leads down
  '#.##########', // section 2 top, gap at col 1
  ...SECTION,
  '#.##########', // section 2 bottom, gap at col 1 leads down
  '#.##########', // section 3 top, gap at col 1
  ...SECTION,
  '############', // section 3 bottom (dungeon end)
]

export const TILE = 52
const VIEWPORT_ROWS = 10
// 화면(뷰포트) 크기는 던전·숲 모두 같다. 숲은 가로로 길어서 카메라가 가로로 따라간다.
export const STAGE_WIDTH = MAP[0].length * TILE
export const STAGE_HEIGHT = VIEWPORT_ROWS * TILE

function tileCenter(col, row) {
  return tileCenterOf(col, row, TILE)
}

// ---- 숲길: 마을과 마을 사이를 잇는 가로로 긴 길. 지그재그로 휘어지고, 몬스터가 돌아다닌다. ----
const FOREST_SPAWNS = [
  [7, 3, 'slime'],
  [8, 7, 'mushroom'],
  [13, 7, 'slime'],
  [14, 2, 'bat'],
  [19, 2, 'wolf'],
  [20, 7, 'mushroom'],
  [25, 8, 'wolf'],
  [26, 2, 'bat'],
  [31, 3, 'wolf'],
  [32, 7, 'slime'],
]
const FOREST_POTIONS = [
  [6, 8],
  [13, 2],
  [19, 8],
  [25, 2],
  [31, 8],
]
function buildForestMap() {
  const C = 36
  const R = 10
  const rows = Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => (r === 0 || r === R - 1 || c === 0 || c === C - 1 ? '#' : '.')))
  const h = (a, b) => {
    const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return x - Math.floor(x)
  }
  // 숲을 가로지르는 나무 담장: 번갈아 아래/위에 틈을 남겨 길이 구불구불하게 이어진다
  const barriers = [[10, 'low'], [16, 'high'], [22, 'low'], [28, 'high']]
  for (const [c, gap] of barriers) {
    for (let r = 1; r < R - 1; r++) rows[r][c] = (gap === 'low' ? r >= 7 : r <= 2) ? '.' : '#'
  }
  rows[5][0] = 'W' // 서쪽 출구 (처음 마을)
  rows[5][C - 1] = 'E' // 동쪽 출구 (단풍마을)
  // 지나가야 하는 지점들: 입구, 출구, 몬스터·약초 자리
  const must = [[1, 5], [C - 2, 5], ...FOREST_SPAWNS.map(([c, r]) => [c, r]), ...FOREST_POTIONS]
  for (const [c, r] of must) rows[r][c] = '.'
  const connected = () => {
    const seen = new Set(['1,5'])
    const q = [[1, 5]]
    while (q.length) {
      const [c, r] = q.pop()
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc
        const nr = r + dr
        if (nc < 0 || nr < 0 || nc >= C || nr >= R || rows[nr][nc] === '#' || seen.has(`${nc},${nr}`)) continue
        seen.add(`${nc},${nr}`)
        q.push([nc, nr])
      }
    }
    return must.every(([c, r]) => seen.has(`${c},${r}`)) && seen.has(`${C - 1},5`)
  }
  // 군데군데 나무 덤불 — 길이 막히지 않을 때만 심는다
  for (let r = 1; r < R - 1; r++) {
    for (let c = 3; c < C - 3; c++) {
      if (rows[r][c] !== '.' || h(c, r) < 0.78) continue
      rows[r][c] = '#'
      if (!connected()) rows[r][c] = '.'
    }
  }
  return rows.map((row) => row.join(''))
}
const FOREST_MAP = buildForestMap()
const FOREST_KINDS = {
  slime: { bodyColor: '#4a8ac0', bellyColor: '#7fb4e0', hp: 12, damage: 5, coin: 4 },
  wolf: { bodyColor: '#8a6a4a', bellyColor: '#c0a07a', hp: 16, damage: 6, coin: 6 },
  bat: { bodyColor: '#4a3a6a', bellyColor: '#6a5a8a', hp: 10, damage: 4, coin: 4 },
  mushroom: { bodyColor: '#d6322a', bellyColor: '#f6ecd2', hp: 15, damage: 5, coin: 5 },
}
export const KIND_NAMES = { slime: '슬라임', wolf: '늑대', bat: '박쥐', mushroom: '독버섯' }

export const LEVELS = {
  dungeon: { key: 'dungeon', title: 'DUNGEON', map: MAP, theme: 'dungeon' },
  forest: { key: 'forest', title: '숲길', map: FOREST_MAP, theme: 'forest' },
}
for (const lv of Object.values(LEVELS)) {
  lv.cols = lv.map[0].length
  lv.rows = lv.map.length
  lv.grid = parseGrid(lv.map)
  lv.worldW = lv.cols * TILE
  lv.worldH = lv.rows * TILE
}

const PLAYER_HALF = 12
const PLAYER_SPEED = 130
export const PLAYER_MAX_HP = 30
export const PLAYER_BASE_ATTACK = 8

const FIREBALL_DAMAGE = 12
export const PLAYER_MAX_MP = 20
const GUARD_RATE = 0.4 // 방어 자세일 때 받는 피해 비율
const POISON_DAMAGE = 3
const HERB_HEAL = 15
const MANA_HEAL = 8

// 전투 스킬 (MP를 쓴다). key: 숫자 키 단축 안내
export const SKILLS = [
  { id: 'power', name: '강타', mp: 4, desc: '공격력의 1.8배 피해를 준다.' },
  { id: 'multi', name: '연속 베기', mp: 5, desc: '3번 연달아 벤다. (각 0.6배)' },
  { id: 'fire', name: '파이어볼', mp: 6, desc: '12 피해 + 화상(2턴간 매 턴 3 피해).' },
  { id: 'bolt', name: '낙뢰', mp: 8, desc: '20 피해 + 50% 확률로 기절시킨다.' },
  { id: 'heal', name: '치유', mp: 6, desc: 'HP 18 회복, 독을 치료한다.' },
]

// 몬스터 행동. mult: 기본 피해 배율 / status: 맞으면 걸리는 상태 / drain: 준 피해의 절반 회복 /
// charge: 이번 턴은 힘을 모으고 다음 턴 해당 기술을 쓴다 (예고가 보인다 → 방어로 대비!)
const MOVES = {
  slam: { name: '몸통박치기', mult: 1.0 },
  splash: { name: '끈적이 튀기기', mult: 0.6, status: 'weak', text: '끈적한 점액이 묻어 몸이 둔해졌다! (공격력 감소)' },
  bite: { name: '물어뜯기', mult: 1.0 },
  fang: { name: '필살 물어뜯기', mult: 2.2 },
  howl: { name: '송곳니를 드러냈다', charge: 'fang', tele: '송곳니를 드러내고 으르렁거린다…! 다음 턴에 큰 공격이 온다!' },
  sip: { name: '흡혈', mult: 0.8, drain: true },
  screech: { name: '초음파', mult: 0.4, status: 'weak', text: '초음파에 머리가 울린다! (공격력 감소)' },
  spore: { name: '독 포자', mult: 0.5, status: 'poison', text: '독 포자를 들이마셨다! (독)' },
  slash: { name: '베기', mult: 1.0 },
  smash: { name: '내려찍기', mult: 2.0 },
  wind: { name: '힘을 모은다', charge: 'smash', tele: '무기를 높이 치켜들었다…! 다음 턴에 강력한 일격이 온다!' },
  wave: { name: '암흑 파동', mult: 1.2, status: 'poison', text: '암흑 파동에 중독되었다! (독)' },
  doom: { name: '파멸의 기운을 모은다', charge: 'doomstrike', tele: '보스가 파멸의 기운을 모으고 있다…! 방어하지 않으면 위험하다!' },
  doomstrike: { name: '파멸의 일격', mult: 2.3 },
}
const MOVE_TABLE = {
  slime: [['slam', 3], ['splash', 2]],
  wolf: [['bite', 3], ['howl', 2]],
  bat: [['sip', 3], ['screech', 2]],
  mushroom: [['slam', 2], ['spore', 3]],
  normal: [['slash', 3], ['wind', 2]],
  boss: [['slash', 3], ['wave', 2], ['doom', 2]],
}
function monsterTableKey(m) {
  if (m.isBoss) return 'boss'
  return MOVE_TABLE[m.kind] ? m.kind : 'normal'
}
function pickMove(m) {
  const table = MOVE_TABLE[monsterTableKey(m)]
  const total = table.reduce((a, [, w]) => a + w, 0)
  let r = Math.random() * total
  for (const [id, w] of table) {
    r -= w
    if (r <= 0) return id
  }
  return table[0][0]
}

const MONSTER_HALF = 10
const MONSTER_SPEED = 65
const MONSTER_DETECT_RADIUS = 160
const MONSTER_MAX_HP = 14
const MONSTER_DAMAGE = 6
const BOSS_MAX_HP = 50
const BOSS_DAMAGE = 11
const POTION_HEAL = 15
const MONSTER_COIN_REWARD = 5
const BOSS_COIN_REWARD = 50
const HEROINE_ATTACK = 6

const FLEE_COOLDOWN = 1.0 // grace period before a fled-from monster can re-engage
const PLAYER_TURN_DELAY = 0.8 // pause after the player's action before the monster replies
const END_TURN_DELAY = 1.0 // pause after victory/defeat/flee before returning control

// Hand-placed spawn points (col, row) on floor tiles of MAP above.
// The boss waits in the farthest corner from the entrance (deepest,
// 3rd section), per the tavern keeper's rumor.
const MONSTER_SPAWNS = [
  // section 1
  [4, 1],
  [9, 2],
  // section 2
  [2, 15],
  [6, 15],
  [9, 12],
  // section 3
  [9, 22],
  [6, 25],
  [10, 27, 'boss'],
]
const POTION_SPAWNS = [
  [6, 3],
  [8, 14],
  [3, 17],
  [5, 21],
  [8, 24],
]
const PLAYER_START = [1, 1]

// 받침이 있으면 '이', 없으면 '가'
function hasFinalConsonant(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code % 28 !== 0
}

function rollDamage(base) {
  return Math.max(1, base + Math.floor(Math.random() * 5) - 2)
}

export const useRpgStore = defineStore('rpg', () => {
  const player = reactive({
    x: 0,
    y: 0,
    facing: 'down',
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    attack: PLAYER_BASE_ATTACK,
    mp: PLAYER_MAX_MP,
    maxMp: PLAYER_MAX_MP,
    poison: 0, // 독 남은 턴
    weak: 0, // 공격력 감소 남은 턴
    guard: false,
    moving: false,
  })
  const bag = reactive({ herb: 1, mana: 0 }) // 약초·마나 약 (전투 중 사용)
  let mpRegenT = 0
  const levelKey = ref('dungeon')
  const level = shallowRef(LEVELS.dungeon)
  const grid = shallowRef(LEVELS.dungeon.grid)
  const exitTo = ref('') // 'west' | 'east' : 숲길 끝에 닿으면 마을로 나간다
  const entrySide = ref('west')
  const monsters = reactive([])
  const potions = reactive([])
  const companion = reactive({ active: false })
  const kills = ref(0)
  const phase = ref('ready') // ready | playing | cleared | gameOver
  const message = ref('DUNGEON')
  const phaseTimer = ref(1.0)
  const toast = ref('')
  const toastTimer = ref(0)
  const ending = ref('')

  // Dragon-Quest-style turn-based battle, entered when a roaming monster
  // catches the player on the dungeon map.
  const battle = reactive({
    active: false,
    monsterIndex: -1,
    turn: 'player', // player | monsterPending | victory | defeat | fled
    log: '',
    timer: 0,
    menu: 'main', // main | skill | item
    sel: 0,
    pops: [], // 떠오르는 피해 숫자
    effect: null, // 'attack' | 'power' | 'multi' | 'fire' | 'bolt' | 'heal' | 'guard' | 'item' | null
    effectTimer: 0,
    actionId: 0,
  })

  function startGame(key = 'dungeon', entry = 'west') {
    const town = useTownStore()
    levelKey.value = key
    level.value = LEVELS[key]
    grid.value = LEVELS[key].grid
    exitTo.value = ''
    entrySide.value = entry
    const start = key === 'forest' ? tileCenter(entry === 'east' ? level.value.cols - 2 : 1, 5) : tileCenter(...PLAYER_START)
    player.x = start.x
    player.y = start.y
    player.facing = 'down'
    player.maxHp = PLAYER_MAX_HP + town.bonusMaxHp
    player.hp = player.maxHp
    player.attack = PLAYER_BASE_ATTACK + town.bonusAttack
    player.mp = PLAYER_MAX_MP
    player.maxMp = PLAYER_MAX_MP
    player.poison = 0
    player.weak = 0
    player.guard = false
    bag.herb = 1
    bag.mana = 0
    mpRegenT = 0
    companion.active = town.companionJoined

    monsters.length = 0
    const spawns = key === 'forest' ? FOREST_SPAWNS : MONSTER_SPAWNS
    for (const [col, row, kind] of spawns) {
      const pos = tileCenter(col, row)
      if (key === 'forest') {
        const k = FOREST_KINDS[kind]
        monsters.push({ ...pos, hp: k.hp, maxHp: k.hp, damage: k.damage, coinReward: k.coin, isBoss: false, contactCooldown: 0, bodyColor: k.bodyColor, bellyColor: k.bellyColor, kind })
        continue
      }
      const isBoss = kind === 'boss'
      const hp = isBoss ? BOSS_MAX_HP : MONSTER_MAX_HP
      monsters.push({
        ...pos,
        hp,
        maxHp: hp,
        damage: isBoss ? BOSS_DAMAGE : MONSTER_DAMAGE,
        coinReward: isBoss ? BOSS_COIN_REWARD : MONSTER_COIN_REWARD,
        isBoss,
        contactCooldown: 0,
      })
    }
    potions.length = 0
    for (const [col, row] of key === 'forest' ? FOREST_POTIONS : POTION_SPAWNS) {
      potions.push(tileCenter(col, row))
    }

    kills.value = 0
    message.value = LEVELS[key].title
    ending.value = ''
    phase.value = 'ready'
    phaseTimer.value = 1.0
    battle.active = false
  }

  function canMoveTo(x, y, half) {
    return canMoveToTile(grid.value, level.value.cols, level.value.rows, TILE, x, y, half)
  }

  function blockedByMonster(x, y, half) {
    return monsters.some((m) => Math.hypot(x - m.x, y - m.y) < half + MONSTER_HALF)
  }

  const monsterName = (m) => (m.isBoss ? '보스' : KIND_NAMES[m.kind] || '몬스터')

  function startBattle(index) {
    const m = monsters[index]
    battle.active = true
    battle.monsterIndex = index
    battle.turn = 'player'
    const name = monsterName(m)
    battle.log = `${name}${hasFinalConsonant(name) ? '이' : '가'} 나타났다!`
    battle.timer = 0
    battle.menu = 'main'
    battle.sel = 0
    battle.pops = []
    battle.effect = null
    battle.effectTimer = 0
    m.burn = 0
    m.stun = false
    m.charged = null
    player.guard = false
  }

  function pop(side, text, color = '#fff') {
    battle.pops.push({ side, text, color, t: 0 })
  }

  const playerAtk = () => Math.max(1, Math.round(player.attack * (player.weak > 0 ? 0.7 : 1)))
  const canAct = () => battle.active && battle.turn === 'player'

  function hitMonster(m, dmg) {
    m.hp -= dmg
    pop('m', String(dmg), '#ffd166')
  }

  function setEffect(name, t = 0.35) {
    battle.effect = name
    battle.effectTimer = t
    battle.actionId++
  }

  function battleAttack() {
    if (!canAct()) return
    const m = monsters[battle.monsterIndex]
    const dmg = rollDamage(playerAtk())
    hitMonster(m, dmg)
    battle.log = `용사의 공격! ${dmg}의 피해를 입혔다!${player.weak > 0 ? ' (둔해진 몸이라 약하다)' : ''}`
    setEffect('attack', 0.3)
    advanceAfterPlayerAction(m)
  }

  function battleSkill(id) {
    if (!canAct()) return
    const sk = SKILLS.find((k) => k.id === id)
    if (!sk) return
    if (player.mp < sk.mp) {
      battle.log = 'MP가 부족하다!'
      return
    }
    const m = monsters[battle.monsterIndex]
    player.mp -= sk.mp
    battle.menu = 'main'
    battle.sel = 0
    if (id === 'power') {
      const dmg = rollDamage(Math.round(playerAtk() * 1.8))
      hitMonster(m, dmg)
      battle.log = `강타! 온 힘을 실어 내리쳤다! ${dmg}의 피해!`
      setEffect('power', 0.35)
    } else if (id === 'multi') {
      const hits = [0, 1, 2].map(() => rollDamage(Math.round(playerAtk() * 0.6)))
      hits.forEach((d, i) => setTimeout(() => pop('m', String(d), '#ffd166'), i * 90))
      m.hp -= hits.reduce((a, d) => a + d, 0)
      battle.log = `연속 베기! ${hits.join(' + ')} = ${hits.reduce((a, d) => a + d, 0)}의 피해!`
      setEffect('multi', 0.45)
    } else if (id === 'fire') {
      const dmg = rollDamage(FIREBALL_DAMAGE)
      hitMonster(m, dmg)
      m.burn = 2
      battle.log = `파이어볼! ${dmg}의 피해! 적이 불타오른다! (화상)`
      setEffect('fire', 0.35)
    } else if (id === 'bolt') {
      const dmg = rollDamage(20)
      hitMonster(m, dmg)
      const stunned = Math.random() < 0.5 && m.hp > 0
      if (stunned) m.stun = true
      battle.log = `낙뢰! 번개가 내리꽂혔다! ${dmg}의 피해!${stunned ? ' 적이 감전되어 움직이지 못한다!' : ''}`
      setEffect('bolt', 0.4)
    } else if (id === 'heal') {
      const before = player.hp
      player.hp = Math.min(player.maxHp, player.hp + 18)
      const cured = player.poison > 0
      player.poison = 0
      pop('p', `+${player.hp - before}`, '#7ee787')
      battle.log = `치유! HP를 ${player.hp - before} 회복했다.${cured ? ' 독도 치료했다!' : ''}`
      setEffect('heal', 0.5)
    }
    advanceAfterPlayerAction(m)
  }
  const battleFireball = () => battleSkill('fire')

  function battleGuard() {
    if (!canAct()) return
    const m = monsters[battle.monsterIndex]
    player.guard = true
    player.mp = Math.min(player.maxMp, player.mp + 3)
    battle.menu = 'main'
    battle.sel = 0
    battle.log = '용사는 방어 자세를 취했다! (받는 피해 감소, MP +3, 반격 기회)'
    setEffect('guard', 0.4)
    advanceAfterPlayerAction(m, true)
  }

  function battleItem(id) {
    if (!canAct()) return
    const m = monsters[battle.monsterIndex]
    if (id === 'herb') {
      if (bag.herb <= 0) return void (battle.log = '약초가 없다!')
      if (player.hp >= player.maxHp) return void (battle.log = 'HP가 이미 가득 차 있다!')
      bag.herb--
      const before = player.hp
      player.hp = Math.min(player.maxHp, player.hp + HERB_HEAL)
      pop('p', `+${player.hp - before}`, '#7ee787')
      battle.log = `약초를 먹었다! HP를 ${player.hp - before} 회복했다. (남은 약초 ${bag.herb})`
    } else if (id === 'mana') {
      if (bag.mana <= 0) return void (battle.log = '마나 약이 없다!')
      if (player.mp >= player.maxMp) return void (battle.log = 'MP가 이미 가득 차 있다!')
      bag.mana--
      const before = player.mp
      player.mp = Math.min(player.maxMp, player.mp + MANA_HEAL)
      pop('p', `MP+${player.mp - before}`, '#7fc8ff')
      battle.log = `마나 약을 마셨다! MP를 ${player.mp - before} 회복했다. (남은 마나 약 ${bag.mana})`
    } else return
    battle.menu = 'main'
    battle.sel = 0
    setEffect('item', 0.3)
    advanceAfterPlayerAction(m)
  }

  function battleFlee() {
    if (!canAct()) return
    const m = monsters[battle.monsterIndex]
    battle.menu = 'main'
    battle.sel = 0
    if (m.isBoss) {
      battle.log = '보스에게서는 도망칠 수 없다!'
      battle.turn = 'monsterPending'
      battle.timer = PLAYER_TURN_DELAY
      return
    }
    if (Math.random() < 0.75) {
      battle.turn = 'fled'
      battle.log = '도망쳤다!'
      battle.timer = END_TURN_DELAY
    } else {
      battle.log = '도망칠 수 없었다!'
      battle.turn = 'monsterPending'
      battle.timer = PLAYER_TURN_DELAY
    }
  }

  // ---- 메뉴: 커맨드 목록과 선택 ----
  function battleEntries() {
    if (battle.menu === 'skill') {
      return [
        ...SKILLS.map((k) => ({ id: 'skill:' + k.id, label: k.name, cost: `MP ${k.mp}`, desc: k.desc, enabled: player.mp >= k.mp })),
        { id: 'back', label: '뒤로', cost: '', desc: '메인 메뉴로 돌아간다.', enabled: true },
      ]
    }
    if (battle.menu === 'item') {
      return [
        { id: 'item:herb', label: '약초', cost: `x${bag.herb}`, desc: `HP ${HERB_HEAL} 회복.`, enabled: bag.herb > 0 && player.hp < player.maxHp },
        { id: 'item:mana', label: '마나 약', cost: `x${bag.mana}`, desc: `MP ${MANA_HEAL} 회복.`, enabled: bag.mana > 0 && player.mp < player.maxMp },
        { id: 'back', label: '뒤로', cost: '', desc: '메인 메뉴로 돌아간다.', enabled: true },
      ]
    }
    const boss = monsters[battle.monsterIndex]?.isBoss
    return [
      { id: 'attack', label: '공격', cost: '', desc: `기본 공격. 약 ${playerAtk()} 피해.`, enabled: true },
      { id: 'menu:skill', label: '스킬', cost: `MP ${player.mp}/${player.maxMp}`, desc: '강타·연속 베기·파이어볼·낙뢰·치유. MP를 쓴다.', enabled: true },
      { id: 'guard', label: '방어', cost: '', desc: '받는 피해 60% 감소, MP +3, 30% 확률로 반격. 적이 힘을 모을 때 효과적!', enabled: true },
      { id: 'menu:item', label: '아이템', cost: `약초 ${bag.herb} · 마나 ${bag.mana}`, desc: '약초로 HP, 마나 약으로 MP를 회복한다.', enabled: true },
      { id: 'flee', label: '도망', cost: boss ? '불가' : '75%', desc: boss ? '보스에게서는 도망칠 수 없다.' : '75% 확률로 도망친다.', enabled: !boss },
    ]
  }

  function battleChoose(index) {
    if (!canAct()) return
    const e = battleEntries()[index]
    if (!e) return
    if (!e.enabled) {
      battle.log = e.cost.startsWith('MP') ? 'MP가 부족하다!' : e.label === '도망' ? '보스에게서는 도망칠 수 없다!' : `${e.label}을(를) 쓸 수 없다!`
      return
    }
    if (e.id === 'attack') battleAttack()
    else if (e.id === 'guard') battleGuard()
    else if (e.id === 'flee') battleFlee()
    else if (e.id === 'back') battleBack()
    else if (e.id.startsWith('menu:')) {
      battle.menu = e.id.slice(5)
      battle.sel = 0
    } else if (e.id.startsWith('skill:')) battleSkill(e.id.slice(6))
    else if (e.id.startsWith('item:')) battleItem(e.id.slice(5))
  }
  function battleBack() {
    if (battle.menu === 'main') return
    battle.menu = 'main'
    battle.sel = 0
  }
  function battleMove(delta) {
    const n = battleEntries().length
    battle.sel = (battle.sel + delta + n) % n
  }

  function advanceAfterPlayerAction(m, skipDamage = false) {
    void skipDamage
    if (m.hp <= 0) {
      battle.turn = 'victory'
      battle.timer = END_TURN_DELAY
    } else if (companion.active) {
      battle.turn = 'companionPending'
      battle.timer = PLAYER_TURN_DELAY
    } else {
      battle.turn = 'monsterPending'
      battle.timer = PLAYER_TURN_DELAY
    }
  }

  function resolveCompanionTurn() {
    const m = monsters[battle.monsterIndex]
    const r = Math.random()
    if (player.hp / player.maxHp < 0.4) {
      const before = player.hp
      player.hp = Math.min(player.maxHp, player.hp + 12)
      pop('p', `+${player.hp - before}`, '#7ee787')
      battle.log = `히로인의 치유 마법! HP를 ${player.hp - before} 회복했다.`
      battle.effect = 'heal'
      battle.effectTimer = 0.4
      battle.actionId++
    } else if (r < 0.25) {
      player.mp = Math.min(player.maxMp, player.mp + 3)
      pop('p', 'MP+3', '#7fc8ff')
      battle.log = '히로인의 응원! 힘이 솟는다. (MP +3)'
    } else {
      const dmg = rollDamage(HEROINE_ATTACK)
      hitMonster(m, dmg)
      battle.log = `히로인의 공격! ${dmg}의 피해를 입혔다!`
    }
    if (m.hp <= 0) {
      battle.turn = 'victory'
      battle.timer = END_TURN_DELAY
    } else {
      battle.turn = 'monsterPending'
      battle.timer = PLAYER_TURN_DELAY
    }
  }

  function resolveMonsterTurn() {
    const m = monsters[battle.monsterIndex]
    const name = monsterName(m)
    const lines = []

    // 화상
    if (m.burn > 0) {
      m.burn--
      m.hp -= 3
      pop('m', '3', '#ff8a4c')
      lines.push('화상으로 3의 피해!')
      if (m.hp <= 0) {
        battle.log = lines.join(' ') + ` ${name}${hasFinalConsonant(name) ? '이' : '가'} 쓰러졌다!`
        battle.turn = 'victory'
        battle.timer = END_TURN_DELAY
        return
      }
    }

    if (m.stun) {
      m.stun = false
      lines.push(`${name}${hasFinalConsonant(name) ? '은' : '는'} 감전되어 움직이지 못한다!`)
      m.charged = null
    } else {
      const moveId = m.charged || pickMove(m)
      m.charged = null
      const mv = MOVES[moveId]
      if (mv.charge) {
        m.charged = mv.charge
        lines.push(mv.tele)
      } else {
        const enraged = m.isBoss && m.hp / m.maxHp < 0.5
        let dmg = rollDamage(Math.round(m.damage * mv.mult * (enraged ? 1.25 : 1)))
        let guarded = false
        if (player.guard) {
          dmg = Math.max(1, Math.round(dmg * GUARD_RATE))
          guarded = true
        }
        player.hp = Math.max(0, player.hp - dmg)
        pop('p', String(dmg), guarded ? '#9ecbff' : '#ff6b6b')
        lines.push(`${name}의 ${mv.name}! ${dmg}의 피해를 받았다!${guarded ? ' (방어!)' : ''}${enraged ? ' (분노 상태)' : ''}`)
        if (mv.drain) {
          const heal = Math.max(1, Math.floor(dmg / 2))
          m.hp = Math.min(m.maxHp, m.hp + heal)
          lines.push(`피를 빨아 HP를 ${heal} 회복했다!`)
        }
        if (player.hp > 0 && mv.status === 'poison' && !guarded) {
          player.poison = 3
          lines.push(mv.text)
        } else if (player.hp > 0 && mv.status === 'weak' && !guarded) {
          player.weak = 2
          lines.push(mv.text)
        }
        if (player.guard && player.hp > 0 && Math.random() < 0.3) {
          const c = rollDamage(Math.round(playerAtk() * 0.7))
          hitMonster(m, c)
          lines.push(`반격! ${c}의 피해를 입혔다!`)
        }
      }
    }
    player.guard = false

    // 독
    if (player.hp > 0 && player.poison > 0) {
      player.poison--
      const d = Math.min(POISON_DAMAGE, player.hp - 1)
      if (d > 0) {
        player.hp -= d
        pop('p', String(d), '#b07cff')
        lines.push(`독 ${d}의 피해!`)
      }
    }
    if (player.weak > 0 && !lines.some((l) => l.includes('공격력 감소'))) player.weak--

    battle.log = lines.slice(0, 3).join('\n')
    if (player.hp <= 0) {
      battle.turn = 'defeat'
      battle.timer = END_TURN_DELAY
    } else if (m.hp <= 0) {
      battle.turn = 'victory'
      battle.timer = END_TURN_DELAY
    } else {
      battle.turn = 'player'
      battle.timer = 0
      battle.menu = 'main'
      battle.sel = 0
      player.mp = Math.min(player.maxMp, player.mp + 2)
    }
  }

  function finishVictory() {
    const m = monsters[battle.monsterIndex]
    kills.value++
    useTownStore().addCoins(m.coinReward)
    if (levelKey.value === 'forest') useTownStore().addForestKill()
    // 승리 보상: MP 약간 회복, 약초·마나 약을 떨어뜨릴 수 있다
    player.mp = Math.min(player.maxMp, player.mp + 4)
    const drops = []
    if (Math.random() < (m.isBoss ? 1 : 0.3) && bag.herb < 9) {
      bag.herb++
      drops.push('약초')
    }
    if (Math.random() < (m.isBoss ? 1 : 0.18) && bag.mana < 9) {
      bag.mana++
      drops.push('마나 약')
    }
    player.poison = 0
    player.weak = 0
    player.guard = false
    if (kills.value % 3 === 0) {
      player.attack += 1
      toast.value = 'ATTACK UP!'
      toastTimer.value = 1.4
    } else if (drops.length) {
      toast.value = `${drops.join('·')} 획득!`
      toastTimer.value = 1.4
    }
    monsters.splice(battle.monsterIndex, 1)
    battle.active = false
    if (levelKey.value === 'dungeon' && monsters.length === 0) {
      phase.value = 'cleared'
      message.value = 'DUNGEON CLEARED!'
      ending.value = '던전의 몬스터를 모두 물리쳤다. 마을에 다시 평화가 찾아왔다.'
      useTownStore().completeQuest()
    }
  }

  function finishDefeat() {
    battle.active = false
    phase.value = 'gameOver'
    message.value = 'GAME OVER'
    ending.value = levelKey.value === 'forest' ? '용사는 숲길에서 쓰러졌다... 다시 마을에서 정비하자.' : '용사는 쓰러졌다... 던전의 어둠은 계속된다.'
  }

  function finishFlee() {
    const m = monsters[battle.monsterIndex]
    m.contactCooldown = FLEE_COOLDOWN
    player.poison = 0
    player.weak = 0
    player.guard = false
    battle.active = false
  }

  function updateBattle(dt) {
    for (const p of battle.pops) p.t += dt
    if (battle.pops.length && battle.pops[0].t > 1.1) battle.pops = battle.pops.filter((p) => p.t <= 1.1)
    if (battle.effectTimer > 0) battle.effectTimer -= dt
    if (battle.timer <= 0) return
    battle.timer -= dt
    if (battle.timer > 0) return
    if (battle.turn === 'companionPending') resolveCompanionTurn()
    else if (battle.turn === 'monsterPending') resolveMonsterTurn()
    else if (battle.turn === 'victory') finishVictory()
    else if (battle.turn === 'defeat') finishDefeat()
    else if (battle.turn === 'fled') finishFlee()
  }

  // 전투 밖에서 약초 먹기 (Q 키)
  function useHerbOutside() {
    if (battle.active || phase.value !== 'playing') return
    if (bag.herb <= 0 || player.hp >= player.maxHp) return
    bag.herb--
    player.hp = Math.min(player.maxHp, player.hp + HERB_HEAL)
    toast.value = `약초 사용! HP ${player.hp}`
    toastTimer.value = 1.2
  }

  function update(dt, input) {
    if (phase.value === 'ready') {
      phaseTimer.value -= dt
      if (phaseTimer.value <= 0) phase.value = 'playing'
      return
    }
    if (phase.value !== 'playing') return

    if (toastTimer.value > 0) toastTimer.value -= dt

    if (battle.active) {
      updateBattle(dt)
      return
    }

    let dx = 0
    let dy = 0
    if (input.left) dx -= 1
    if (input.right) dx += 1
    if (input.up) dy -= 1
    if (input.down) dy += 1
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2
      dy *= Math.SQRT1_2
    }
    player.moving = dx !== 0 || dy !== 0
    if (player.moving) {
      player.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
    }
    const tryX = player.x + dx * PLAYER_SPEED * dt
    if (canMoveTo(tryX, player.y, PLAYER_HALF) && !blockedByMonster(tryX, player.y, PLAYER_HALF)) player.x = tryX
    const tryY = player.y + dy * PLAYER_SPEED * dt
    if (canMoveTo(player.x, tryY, PLAYER_HALF) && !blockedByMonster(player.x, tryY, PLAYER_HALF)) player.y = tryY

    mpRegenT += dt
    if (mpRegenT >= 3) {
      mpRegenT = 0
      if (player.mp < player.maxMp) player.mp++
    }

    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i]
      if (m.contactCooldown > 0) m.contactCooldown -= dt
      const mdx = player.x - m.x
      const mdy = player.y - m.y
      const dist = Math.hypot(mdx, mdy)
      if (dist < MONSTER_DETECT_RADIUS && dist > PLAYER_HALF + MONSTER_HALF) {
        const mx = (mdx / dist) * MONSTER_SPEED * dt
        const my = (mdy / dist) * MONSTER_SPEED * dt
        if (canMoveTo(m.x + mx, m.y, MONSTER_HALF)) m.x += mx
        if (canMoveTo(m.x, m.y + my, MONSTER_HALF)) m.y += my
      }
      if (
        m.contactCooldown <= 0 &&
        Math.abs(player.x - m.x) < PLAYER_HALF + MONSTER_HALF &&
        Math.abs(player.y - m.y) < PLAYER_HALF + MONSTER_HALF
      ) {
        startBattle(i)
        return
      }
    }

    // 숲길 양끝 출구: 길 끝에 닿으면 그쪽 마을로 나간다
    if (levelKey.value === 'forest') {
      const c = Math.floor(player.x / TILE)
      const ch = level.value.map[Math.floor(player.y / TILE)][c]
      if (ch === 'W') exitTo.value = 'west'
      else if (ch === 'E') exitTo.value = 'east'
    }

    for (let i = potions.length - 1; i >= 0; i--) {
      const p = potions[i]
      if (Math.abs(player.x - p.x) < PLAYER_HALF + 8 && Math.abs(player.y - p.y) < PLAYER_HALF + 8) {
        if (bag.herb < 9) bag.herb++
        else player.hp = Math.min(player.maxHp, player.hp + POTION_HEAL)
        toast.value = '약초를 주웠다!'
        toastTimer.value = 1.2
        potions.splice(i, 1)
      }
    }
  }

  return {
    grid,
    level,
    levelKey,
    exitTo,
    entrySide,
    player,
    monsters,
    potions,
    companion,
    kills,
    phase,
    message,
    ending,
    toast,
    toastTimer,
    battle,
    startGame,
    update,
    bag,
    battleAttack,
    battleFireball,
    battleSkill,
    battleGuard,
    battleItem,
    battleFlee,
    battleEntries,
    battleChoose,
    battleBack,
    battleMove,
    useHerbOutside,
  }
})
