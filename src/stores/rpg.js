import { defineStore } from 'pinia'
import { reactive, ref, shallowRef } from 'vue'
import { parseGrid, canMoveTo as canMoveToTile, tileCenter as tileCenterOf } from '../mapUtils'
import { useTownStore } from './town'
import * as B from '../battle'
import { FLOORS, CHESTS, GEAR, TREASURE_SPOT, LEVEL_BONUS } from '../rpgData'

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

// 지하 2층(얼음 동굴)·3층(용암 굴)은 미로 모양이 다르다
const SECTION_B = [
  '#..........#',
  '#.#.####.#.#',
  '#.#.#..#.#.#',
  '#...#..#...#',
  '#.###..###.#',
  '#.#......#.#',
  '#.#.####.#.#',
  '#..........#',
]
const SECTION_C = [
  '#....#.....#',
  '#.##.#.###.#',
  '#.#..#...#.#',
  '#.#.###.#..#',
  '#.......#.##',
  '#.#####.#..#',
  '#.#.....##.#',
  '#...##.....#',
]
function stackMap(sec) {
  return [
    '############', // section 1 top (outer wall)
    ...sec,
    '#.##########', // section 1 bottom, gap at col 1 leads down
    '#.##########', // section 2 top, gap at col 1
    ...sec,
    '#.##########',
    '#.##########',
    ...sec,
    '############', // section 3 bottom (dungeon end)
  ]
}
const MAP = stackMap(SECTION)
const MAP2 = stackMap(SECTION_B)
const MAP3 = stackMap(SECTION_C)
export const STAIRS = [10, 28] // 층 보스를 쓰러뜨리면 열리는 아래층 계단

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
  dungeon: { key: 'dungeon', title: FLOORS[1].title, map: MAP, theme: 'dungeon', floor: 1 },
  dungeon2: { key: 'dungeon2', title: FLOORS[2].title, map: MAP2, theme: 'ice', floor: 2 },
  dungeon3: { key: 'dungeon3', title: FLOORS[3].title, map: MAP3, theme: 'lava', floor: 3 },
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

export const PLAYER_MAX_MP = 20
const HERB_HEAL = 15

const MONSTER_HALF = 10
const MONSTER_SPEED = 65
const MONSTER_DETECT_RADIUS = 160
const MONSTER_MAX_HP = 14
const MONSTER_DAMAGE = 6
const BOSS_MAX_HP = 55
const BOSS_DAMAGE = 11
const POTION_HEAL = 15
const MONSTER_COIN_REWARD = 5
const BOSS_COIN_REWARD = 50
export const HEROINE_MAX_HP = 22
export const HEROINE_MAX_MP = 24
export const FIGHTER_MAX_HP = 34
export const FIGHTER_MAX_MP = 14
const FIGHTER_ATTACK = 7
const HEROINE_ATTACK = 4

const FLEE_COOLDOWN = 1.5 // grace period before a fled-from monster can re-engage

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

// 지정한 칸이 벽이면 가장 가까운 바닥 칸을 찾는다 (층마다 미로 모양이 달라도 자리가 맞게)
function floorNear(grid, cols, rows, c, r) {
  for (let d = 0; d < 8; d++) {
    for (let dr = -d; dr <= d; dr++) {
      for (let dc = -d; dc <= d; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== d) continue
        const cc = c + dc
        const rr = r + dr
        if (cc > 0 && rr > 0 && cc < cols - 1 && rr < rows - 1 && grid[rr][cc] !== 1) return [cc, rr]
      }
    }
  }
  return [c, r]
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
    def: 0, // 장비로 줄이는 피해
    crit: 8, // 치명타 확률 %
    elem: null, // 무기 속성
  })
  let runAtk = 0 // 이번 모험에서 몬스터를 잡으며 오른 공격력
  const floor = ref(1)
  const chests = reactive([]) // { x, y, key, content, opened }
  const stairs = reactive({ x: 0, y: 0, open: false, show: false })
  const lastResult = ref(null) // 전투 승리 결과 (화면에 잠깐 보여 준다)
  const bag = reactive({ herb: 1, mana: 0 }) // 약초·마나 약 (전투 중 사용)
  let mpRegenT = 0
  const levelKey = ref('dungeon')
  const level = shallowRef(LEVELS.dungeon)
  const grid = shallowRef(LEVELS.dungeon.grid)
  const exitTo = ref('') // 'west' | 'east' : 숲길 끝에 닿으면 마을로 나간다
  const entrySide = ref('west')
  const monsters = reactive([])
  const potions = reactive([])
  const fighter = reactive({ active: false, hp: FIGHTER_MAX_HP, maxHp: FIGHTER_MAX_HP, mp: FIGHTER_MAX_MP, maxMp: FIGHTER_MAX_MP })
  const companion = reactive({ active: false, hp: HEROINE_MAX_HP, maxHp: HEROINE_MAX_HP, mp: HEROINE_MAX_MP, maxMp: HEROINE_MAX_MP })
  const kills = ref(0)
  const phase = ref('ready') // ready | playing | cleared | gameOver
  const message = ref('DUNGEON')
  const phaseTimer = ref(1.0)
  const toast = ref('')
  const toastTimer = ref(0)
  const ending = ref('')

  // 횡전투(사이드뷰) 라운드제 전투. 상태와 규칙은 ../battle.js 에 있고, 여기선 시작·보상만 다룬다.
  const battle = reactive({ active: false })

  // 장비·파티 레벨을 반영해 능력치를 다시 계산한다 (HP는 비율 유지)
  function recalcStats() {
    const town = useTownStore()
    const g = town.gearStats()
    const lv = town.partyLevel() - 1
    const oldMax = player.maxHp
    player.maxHp = PLAYER_MAX_HP + town.bonusMaxHp + g.hp + lv * LEVEL_BONUS.hp
    player.hp = oldMax > 0 ? Math.min(player.maxHp, Math.round(player.hp + (player.maxHp - oldMax))) : player.maxHp
    player.attack = PLAYER_BASE_ATTACK + town.bonusAttack + g.atk + lv * LEVEL_BONUS.atk + runAtk
    const oldMp = player.maxMp
    player.maxMp = PLAYER_MAX_MP + g.mp
    player.mp = Math.min(player.maxMp, player.mp + Math.max(0, player.maxMp - oldMp))
    player.def = g.def
    player.crit = 8 + g.crit
    player.elem = g.elem
    companion.maxHp = HEROINE_MAX_HP + lv * LEVEL_BONUS.allyHp
    fighter.maxHp = FIGHTER_MAX_HP + lv * LEVEL_BONUS.allyHp
    companion.hp = Math.min(companion.hp, companion.maxHp)
    fighter.hp = Math.min(fighter.hp, fighter.maxHp)
  }

  // key: 'dungeon'(들어갈 때 → 가 본 가장 깊은 층) | 'dungeon2' | 'dungeon3' | 'forest'
  // carry: 아래층으로 내려갈 때처럼 HP·MP·가방을 그대로 이어 간다
  function startGame(key = 'dungeon', entry = 'west', carry = false) {
    const town = useTownStore()
    if (key === 'dungeon' && !carry) key = ['dungeon', 'dungeon', 'dungeon2', 'dungeon3'][Math.max(1, Math.min(3, town.floorReached))]
    levelKey.value = key
    level.value = LEVELS[key]
    grid.value = LEVELS[key].grid
    floor.value = LEVELS[key].floor || 0
    exitTo.value = ''
    entrySide.value = entry
    const start = key === 'forest' ? tileCenter(entry === 'east' ? level.value.cols - 2 : 1, 5) : tileCenter(...PLAYER_START)
    player.x = start.x
    player.y = start.y
    player.facing = 'down'
    if (!carry) {
      runAtk = 0
      player.maxHp = 0
      player.mp = PLAYER_MAX_MP
      player.maxMp = PLAYER_MAX_MP
      player.poison = 0
      player.weak = 0
      bag.herb = 1 + town.bonusHerbs
      bag.mana = 0
      town.bonusHerbs = 0
      companion.hp = 999
      companion.mp = companion.maxMp
      fighter.hp = 999
      fighter.mp = fighter.maxMp
    }
    player.guard = false
    recalcStats()
    if (!carry) {
      player.hp = player.maxHp
      companion.hp = companion.maxHp
      fighter.hp = fighter.maxHp
    }
    mpRegenT = 0
    companion.active = town.companionJoined
    fighter.active = town.fighterJoined
    const lv = level.value
    const near = (c, r) => floorNear(lv.grid, lv.cols, lv.rows, c, r)

    monsters.length = 0
    if (key === 'forest') {
      for (const [col, row, kind] of FOREST_SPAWNS) {
        const pos = tileCenter(col, row)
        const k = FOREST_KINDS[kind]
        monsters.push({ ...pos, hp: k.hp, maxHp: k.hp, damage: k.damage, coinReward: k.coin, isBoss: false, contactCooldown: 0, bodyColor: k.bodyColor, bellyColor: k.bellyColor, kind })
      }
    } else {
      const F = FLOORS[floor.value]
      MONSTER_SPAWNS.forEach(([col, row, kind], i) => {
        const pos = tileCenter(...near(col, row))
        if (kind === 'boss') {
          monsters.push({ ...pos, hp: F.bossHp, maxHp: F.bossHp, damage: F.bossDmg, coinReward: F.bossCoin, isBoss: true, bossKind: F.boss, contactCooldown: 0 })
          return
        }
        const mob = F.mobs[i % F.mobs.length]
        if (mob === 'normal') {
          monsters.push({ ...pos, hp: MONSTER_MAX_HP, maxHp: MONSTER_MAX_HP, damage: MONSTER_DAMAGE, coinReward: MONSTER_COIN_REWARD, isBoss: false, contactCooldown: 0 })
        } else {
          const k = B.ENEMY_KINDS[mob]
          monsters.push({ ...pos, hp: k.hp, maxHp: k.hp, damage: k.dmg, coinReward: k.coin, isBoss: false, contactCooldown: 0, kind: mob })
        }
      })
    }
    potions.length = 0
    for (const [col, row] of key === 'forest' ? FOREST_POTIONS : POTION_SPAWNS) {
      potions.push(tileCenter(...near(col, row)))
    }
    // 보물상자: 한 번 연 상자는 다시 나오지 않는다. 숲에는 의뢰를 받았을 때만 숨은 보물이 생긴다
    chests.length = 0
    const list = key === 'forest' ? (town.quests.treasure?.st === 'active' && !town.quests.treasure.got ? [[...TREASURE_SPOT, 'treasure']] : []) : CHESTS[floor.value] || []
    for (const [c0, r0, content] of list) {
      const [c, r] = near(c0, r0)
      const ck = `${key === 'forest' ? 'forest' : floor.value}:${c0}:${r0}`
      if (town.chestsOpened.includes(ck)) continue
      chests.push({ ...tileCenter(c, r), key: ck, content, opened: false, hidden: content === 'treasure' })
    }
    stairs.show = key !== 'forest' && floor.value < 3
    stairs.open = false
    Object.assign(stairs, tileCenter(...near(...STAIRS)))
    if (floor.value > town.floorReached) town.floorReached = floor.value

    kills.value = 0
    message.value = LEVELS[key].title
    ending.value = ''
    phase.value = 'ready'
    phaseTimer.value = 1.2
    lastResult.value = null
    resetBattle({ active: false })
  }

  function canMoveTo(x, y, half) {
    return canMoveToTile(grid.value, level.value.cols, level.value.rows, TILE, x, y, half)
  }

  function blockedByMonster(x, y, half) {
    return monsters.some((m) => Math.hypot(x - m.x, y - m.y) < half + MONSTER_HALF)
  }

  function resetBattle(st) {
    for (const k of Object.keys(battle)) delete battle[k]
    Object.assign(battle, st)
  }

  const FOREST_KIND_LIST = Object.keys(FOREST_KINDS)
  // 부딪힌 몬스터를 앞세운 적 무리를 만든다. 동료가 없으면 무리를 작게.
  function enemyGroup(m) {
    const extraMax = companion.active || fighter.active ? 2 : 1
    const mobs = levelKey.value === 'forest' ? null : FLOORS[floor.value].mobs
    if (m.isBoss) {
      const n = (companion.active ? 1 : 0) + (fighter.active ? 1 : 0)
      return [{ kind: m.bossKind || 'boss', hp: m.hp, maxHp: m.maxHp, dmg: m.damage, coin: m.coinReward }, ...Array.from({ length: n }, (_, i) => ({ kind: mobs[i % mobs.length], scale: 0.7 }))]
    }
    const kind = m.kind || 'normal'
    const group = [{ kind, hp: m.hp, maxHp: m.maxHp, dmg: m.damage, coin: m.coinReward }]
    const r = Math.random()
    const extras = Math.min(extraMax, r < 0.42 ? 0 : r < 0.86 ? 1 : 2)
    for (let i = 0; i < extras; i++) {
      const k = levelKey.value === 'forest' ? (Math.random() < 0.55 ? kind : FOREST_KIND_LIST[Math.floor(Math.random() * FOREST_KIND_LIST.length)]) : mobs[Math.floor(Math.random() * mobs.length)]
      group.push({ kind: k, scale: 0.7 })
    }
    return group
  }

  function startBattle(index) {
    const m = monsters[index]
    const st = B.createBattle({
      hero: { hp: player.hp, maxHp: player.maxHp, mp: player.mp, maxMp: player.maxMp, atk: player.attack, poison: player.poison, weak: player.weak, def: player.def, crit: player.crit, elem: player.elem },
      level: useTownStore().partyLevel(),
      theme: level.value.theme,
      heroine: companion.active ? { hp: Math.max(1, companion.hp), maxHp: companion.maxHp, mp: companion.mp, maxMp: companion.maxMp, atk: HEROINE_ATTACK + Math.floor(player.attack / 6) } : null,
      fighter: fighter.active ? { hp: Math.max(1, fighter.hp), maxHp: fighter.maxHp, mp: fighter.mp, maxMp: fighter.maxMp, atk: FIGHTER_ATTACK + Math.floor(player.attack / 4) } : null,
      enemies: enemyGroup(m),
      bag,
      canFlee: !m.isBoss,
      auto: battleAuto,
    })
    st.monsterIndex = index
    resetBattle(st)
  }
  let battleAuto = false

  // ---- 전투 명령 (컴포넌트가 부른다) ----
  const battleEntries = () => (battle.active ? B.entries(battle) : [])
  const battleChoose = (i) => battle.active && B.choose(battle, i)
  const battleBack = () => battle.active && B.back(battle)
  const battleMove = (d) => battle.active && B.moveSel(battle, d)
  const battleShortcut = (name) => battle.active && B.shortcut(battle, name)
  const battleClickUnit = (id) => battle.active && B.clickUnit(battle, id)
  function battleStopAuto() {
    if (!battle.active || !battle.auto) return false
    battle.auto = false
    battleAuto = false
    battle.log = '오토 해제! 다음 라운드부터 직접 고른다.'
    return true
  }

  function syncFromBattle() {
    const h = B.heroOf(battle)
    player.hp = h.hp
    player.mp = h.mp
    player.poison = h.poison
    player.weak = h.weak
    const l = battle.units.find((u) => u.id === 'lumie')
    if (l) {
      companion.hp = l.hp
      companion.mp = l.mp
    }
    const f = battle.units.find((u) => u.id === 'sera')
    if (f) {
      fighter.hp = f.hp
      fighter.mp = f.mp
    }
  }

  function finishVictory() {
    const m = monsters[battle.monsterIndex]
    const rw = B.rewards(battle)
    const before = kills.value
    kills.value += rw.count
    const town = useTownStore()
    town.addCoins(rw.coins)
    if (levelKey.value === 'forest') for (let i = 0; i < rw.count; i++) town.addForestKill()
    const lvRes = town.addKills(rw.kinds)
    if (lvRes.levelUp) recalcStats()
    // 승리 보상: MP 약간 회복, 약초·마나 약을 떨어뜨릴 수 있다
    player.mp = Math.min(player.maxMp, player.mp + 4)
    companion.mp = Math.min(companion.maxMp, companion.mp + 4)
    fighter.mp = Math.min(fighter.maxMp, fighter.mp + 3)
    if (companion.hp <= 0) companion.hp = 1 // 쓰러진 동료는 전투가 끝나면 일어난다
    if (fighter.hp <= 0) fighter.hp = 1
    const drops = []
    const extra = rw.count - 1
    if (Math.random() < (rw.boss ? 1 : 0.3 + extra * 0.1) && bag.herb < 9) {
      bag.herb++
      drops.push('약초')
    }
    if (Math.random() < (rw.boss ? 1 : 0.18 + extra * 0.08) && bag.mana < 9) {
      bag.mana++
      drops.push('마나 약')
    }
    player.poison = 0
    player.weak = 0
    player.guard = false
    const ups = Math.floor(kills.value / 3) - Math.floor(before / 3)
    if (ups > 0) {
      runAtk += ups
      recalcStats()
    }
    // 승리 결과 창 (코인·경험치·전리품·레벨 업·새 기술)
    lastResult.value = { coins: rw.coins, exp: rw.count, drops, atkUp: ups, levelUp: lvRes.levelUp, learned: lvRes.learned.map((l) => `${{ hero: '용사', lumie: '루미에', sera: '세라' }[l.who]}: ${l.name}`), t: 2.8 }
    const wasBoss = m && m.isBoss
    monsters.splice(battle.monsterIndex, 1)
    resetBattle({ active: false })
    if (wasBoss && levelKey.value !== 'forest') {
      if (floor.value >= 3) {
        phase.value = 'cleared'
        message.value = 'DUNGEON CLEARED!'
        ending.value = '지하 3층의 마물의 왕을 쓰러뜨렸다! 던전에 다시 평화가 찾아왔다.'
        town.completeQuest()
      } else {
        stairs.open = true
        toast.value = '쿠궁… 아래층으로 가는 계단이 열렸다!'
        toastTimer.value = 2.4
      }
    }
  }

  function finishDefeat() {
    resetBattle({ active: false })
    phase.value = 'gameOver'
    message.value = 'GAME OVER'
    ending.value = levelKey.value === 'forest' ? '용사는 숲길에서 쓰러졌다... 다시 마을에서 정비하자.' : '용사는 쓰러졌다... 던전의 어둠은 계속된다.'
  }

  function finishFlee() {
    const m = monsters[battle.monsterIndex]
    const leader = battle.units.find((u) => u.id === 'e0')
    if (m && leader) m.hp = Math.max(1, leader.hp) // 입힌 피해는 남는다
    if (m) m.contactCooldown = FLEE_COOLDOWN
    if (companion.hp <= 0) companion.hp = 1
    if (fighter.hp <= 0) fighter.hp = 1
    player.poison = 0
    player.weak = 0
    player.guard = false
    resetBattle({ active: false })
  }

  function updateBattle(dt) {
    B.update(battle, dt)
    battleAuto = battle.auto
    syncFromBattle()
    if (battle.done === 'victory') finishVictory()
    else if (battle.done === 'defeat') finishDefeat()
    else if (battle.done === 'fled') finishFlee()
  }

  function openChest(ch) {
    const town = useTownStore()
    town.chestsOpened = [...town.chestsOpened, ch.key]
    let msg
    if (ch.content === 'treasure') {
      town.markQuest('treasure')
      town.addCoins(30)
      msg = '옛 용사의 보물을 찾았다! (30코인 · 게시판에서 보상을 받자)'
    } else if (ch.content === 'herb2') {
      bag.herb = Math.min(9, bag.herb + 2)
      msg = '보물상자: 약초 2개!'
    } else if (ch.content === 'mana2') {
      bag.mana = Math.min(9, bag.mana + 2)
      msg = '보물상자: 마나 약 2개!'
    } else if (GEAR[ch.content]) {
      const g = GEAR[ch.content]
      if (town.giveGear(ch.content)) msg = `보물상자: ${g.icon} ${g.name}을(를) 얻었다! (I 메뉴에서 장착)`
      else {
        town.addCoins(25)
        msg = '보물상자: 25코인!'
      }
    }
    toast.value = msg
    toastTimer.value = 2.6
    playChest = true
  }
  let playChest = false
  const takeChestSound = () => {
    const v = playChest
    playChest = false
    return v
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
      if (companion.mp < companion.maxMp) companion.mp++
      if (fighter.mp < fighter.maxMp) fighter.mp++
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

    if (lastResult.value) {
      lastResult.value.t -= dt
      if (lastResult.value.t <= 0) lastResult.value = null
    }
    // 보물상자 열기
    for (const ch of chests) {
      if (ch.opened || Math.abs(player.x - ch.x) > PLAYER_HALF + 14 || Math.abs(player.y - ch.y) > PLAYER_HALF + 14) continue
      ch.opened = true
      openChest(ch)
    }
    // 열린 계단을 밟으면 아래층으로 (HP·MP·가방은 그대로)
    if (stairs.show && stairs.open && Math.hypot(player.x - stairs.x, player.y - stairs.y) < 20) {
      const next = floor.value + 1
      startGame(next === 2 ? 'dungeon2' : 'dungeon3', 'west', true)
      return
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
    fighter,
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
    battleEntries,
    battleShortcut,
    battleClickUnit,
    battleStopAuto,
    battleChoose,
    battleBack,
    battleMove,
    useHerbOutside,
    floor,
    chests,
    stairs,
    lastResult,
    recalcStats,
    takeChestSound,
  }
})
