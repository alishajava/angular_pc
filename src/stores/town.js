import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { parseGrid, canMoveTo, tileCenter } from '../mapUtils'
import { writeSave, readSave, hasSave } from '../save'
import { GEAR, QUESTS, gearStats as calcGear, levelOf, LEARN } from '../rpgData'

// Fixed town layout. '#' = wall, everything else is walkable floor.
// Letters mark where an interactable stands (the tile itself is still floor).
// Built from a helper instead of hand-counted strings so a wider/taller
// town is easy to get right.
const TOWN_COLS = 16
const TOWN_ROWS = 12

function floorRow(markers = {}) {
  const chars = Array(TOWN_COLS).fill('.')
  chars[0] = '#'
  chars[TOWN_COLS - 1] = '#'
  for (const [col, ch] of Object.entries(markers)) chars[Number(col)] = ch
  return chars.join('')
}

// Solid scenery (all in tile coordinates). Each of these is stamped into the
// collision map as '#', and the same data tells the renderer (scenery.js)
// what to paint there - so what looks solid is solid. `paths` and `lamps`
// are purely visual.
export const SCENERY = {
  smithy: { col: 2, row: 1, w: 3 }, // behind the blacksmith (W)
  herbShop: { col: 11, row: 1, w: 3 }, // behind the herbalist (H)
  // The tavern building; its door is the 'T' tile, which stays walkable so
  // stepping into the doorway enters the tavern.
  tavern: { col: 6, row: 3, w: 3, h: 2, doorCol: 7, doorRow: 4 },
  pond: { col: 3, row: 8, w: 2, h: 2 },
  trees: [
    [14, 4],
    [10, 7],
    [2, 10],
    [13, 10],
  ],
  paths: [
    // shop street
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((c) => [c, 2]),
    [1, 1],
    // around the tavern down to its door
    ...[3, 4, 5].flatMap((r) => [
      [5, r],
      [9, r],
    ]),
    ...[5, 6, 7, 8, 9].map((c) => [c, 5]),
    // main street to the dungeon gate
    ...[6, 7, 8, 9, 10].map((r) => [7, r]),
    // cross street (heroine <-> villager)
    ...[1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15].map((c) => [c, 6]),
    // lanes to the villager and the elder
    ...[7, 8, 9].map((r) => [1, r]),
    ...[8, 9, 10, 11, 12].map((c) => [c, 9]),
  ],
  lamps: [
    [4.5, 3],
    [10.5, 3],
    [6.5, 7.5],
    [8.5, 7.5],
  ],
}

function solidTiles() {
  const s = SCENERY
  const list = []
  for (const b of [s.smithy, s.herbShop]) for (let c = b.col; c < b.col + b.w; c++) list.push([c, b.row])
  for (let r = s.tavern.row; r < s.tavern.row + s.tavern.h; r++) {
    for (let c = s.tavern.col; c < s.tavern.col + s.tavern.w; c++) {
      if (c === s.tavern.doorCol && r === s.tavern.doorRow) continue
      list.push([c, r])
    }
  }
  for (let r = s.pond.row; r < s.pond.row + s.pond.h; r++) for (let c = s.pond.col; c < s.pond.col + s.pond.w; c++) list.push([c, r])
  list.push(...s.trees)
  return list
}

const BASE_MAP = [
  '#'.repeat(TOWN_COLS),
  floorRow(),
  floorRow({ 3: 'W', 12: 'H' }),
  floorRow(),
  floorRow({ 7: 'T' }),
  floorRow(),
  floorRow({ 3: 'R', 12: 'n', 15: 'F' }), // F: 동쪽 숲길로 나가는 길
  floorRow(),
  floorRow({ 11: 'B' }),
  floorRow({ 1: 'n', 12: 'e' }),
  floorRow({ 7: 'D' }),
  '#'.repeat(TOWN_COLS),
]
if (BASE_MAP.length !== TOWN_ROWS) throw new Error('town MAP row count mismatch')

const MAP = (() => {
  const rows = BASE_MAP.map((r) => [...r])
  for (const [c, r] of solidTiles()) {
    if (rows[r][c] !== '.') throw new Error(`scenery overlaps a marker at ${c},${r}`)
    rows[r][c] = '#'
  }
  return rows.map((r) => r.join(''))
})()

export const TILE = 52
export const COLS = MAP[0].length
export const ROWS = MAP.length
export const STAGE_WIDTH = COLS * TILE
export const STAGE_HEIGHT = ROWS * TILE

const grid = parseGrid(MAP)
const PLAYER_START = [1, 1]
const PLAYER_HALF = 12
const PLAYER_SPEED = 130
const DIALOGUE_DURATION = 3.2
const PURCHASE_DIALOGUE_DURATION = 4.5

export const STARTING_COINS = 20
export const QUEST_REWARD = 50

const SHOP_PRICES = { weapon: 15, herb: 15 }

const DIALOGUE = {
  weapon: { speaker: '대장장이', offer: '이 검을 받아가게! 공격력이 +5 올라간다네.' },
  herb: { speaker: '약초상', offer: '특제 비약일세! 최대 체력이 +10 늘어난다네.' },
  villager1: { speaker: '마을 사람', text: '요즘 몬스터들이 자꾸 마을 근처를 어슬렁거려요...' },
  villager2: { speaker: '마을 사람', text: '조심하세요, 던전은 위험하다고 들었어요.' },
  elder: { speaker: '촌장', text: '던전의 몬스터를 모두 물리치고 평화를 되찾아주게. 이것이 자네의 임무일세.' },
  heroine: {
    speaker: '루미에',
    join: '혼자 가기엔 위험해요. 제 노래로 힘이 되어 드릴게요! 같이 가요.',
    idle: '노래할 준비는 됐어요. 다치면 치유의 노래를 불러 드릴게요!',
  },
}

const SPAWN_TYPES = {
  W: 'weapon',
  H: 'herb',
  T: 'tavern',
  n: null, // resolved to villager1/villager2 in order below
  e: 'elder',
  D: 'gate',
  R: 'heroine',
  F: 'forestGate',
  B: 'board', // 의뢰 게시판
}

// Landmarks the player navigates to (the dungeon gate, the tavern's
// building/entrance) stay put; everyone else wanders a little around
// their home spot so the town doesn't feel frozen.
const STATIC_TYPES = new Set(['gate', 'tavern', 'forestGate', 'board'])
const WANDER_RADIUS = 22
const WANDER_SPEED = 0.5

function buildInteractables() {
  const list = []
  let villagerIndex = 0
  let seed = 0
  for (let row = 0; row < MAP.length; row++) {
    for (let col = 0; col < MAP[row].length; col++) {
      const ch = MAP[row][col]
      if (!(ch in SPAWN_TYPES)) continue
      let type = SPAWN_TYPES[ch]
      if (ch === 'n') {
        villagerIndex++
        type = `villager${villagerIndex}`
      }
      const home = tileCenter(col, row, TILE)
      list.push({
        type,
        x: home.x,
        y: home.y,
        homeX: home.x,
        homeY: home.y,
        wanderAngle: STATIC_TYPES.has(type) ? 0 : seed * 2.4,
        wanderPhase: seed * 1.7,
        facing: 'right',
        touching: false,
        visited: false,
      })
      seed++
    }
  }
  return list
}

export const useTownStore = defineStore('town', () => {
  const phase = ref('intro') // intro | town
  const player = reactive({ x: 0, y: 0, facing: 'down', moving: false })
  const interactables = reactive(buildInteractables())

  const coins = ref(STARTING_COINS)
  const quest = ref('')
  const questDone = ref(false)
  const questRewarded = ref(false)
  const bonusAttack = ref(0)
  const bonusMaxHp = ref(0)
  const companionJoined = ref(false)
  const fighterJoined = ref(false) // 선술집의 창술사 세라
  // 숲길·단풍마을 진행
  const forestKills = ref(0)
  const bought2 = ref({ sword: false, elixir: false })
  const village2Quest = ref('none') // none | active | rewarded
  const village2QuestBase = ref(0) // 임무를 받을 때까지의 숲 처치 수

  // ---- 장비 · 파티 레벨 · 의뢰 게시판 · 던전 진행
  const gearOwned = ref(['wood_sword', 'cloth'])
  const equip = reactive({ weapon: 'wood_sword', armor: 'cloth', acc: null })
  const exp = ref(0) // 지금까지 이긴 적 수 = 파티 경험치
  const killsByKind = reactive({})
  const quests = reactive({}) // id -> { st: 'active'|'done'|'rewarded', base }
  const chestsOpened = ref([]) // '층:col:row'
  const floorReached = ref(1) // 내려가 본 가장 깊은 층 (던전 입구에서 고를 수 있다)
  const menu = ref(null) // 화면 위 창: { kind: 'shop' | 'board' | 'party' }
  const partyLevel = () => levelOf(exp.value)
  const gearStats = () => calcGear(equip)

  function giveGear(id) {
    if (!GEAR[id] || gearOwned.value.includes(id)) return false
    gearOwned.value = [...gearOwned.value, id]
    return true
  }
  function equipItem(id) {
    const g = GEAR[id]
    if (!g || !gearOwned.value.includes(id)) return false
    equip[g.slot] = equip[g.slot] === id && g.slot === 'acc' ? null : id
    return true
  }
  function buyGear(id) {
    const g = GEAR[id]
    if (!g || !g.price) return '살 수 없는 물건이다.'
    if (gearOwned.value.includes(id)) return '이미 가지고 있다.'
    if (coins.value < g.price) return `코인이 부족하다 (${g.price}코인 필요)`
    coins.value -= g.price
    giveGear(id)
    equip[g.slot] = id // 사면 바로 낀다
    return ''
  }
  // 이긴 적 기록: 경험치 + 종류별 처치 수. 새로 배운 기술 목록을 돌려준다
  function addKills(kinds) {
    const before = partyLevel()
    exp.value += kinds.length
    for (const k of kinds) killsByKind[k] = (killsByKind[k] || 0) + 1
    const after = partyLevel()
    return { levelUp: after > before ? after : 0, learned: LEARN.filter((l) => l.lv > before && l.lv <= after) }
  }
  function questProgress(q) {
    const st = quests[q.id]
    if (!st) return 0
    if (st.st !== 'active') return q.need
    if (q.kind === 'kill') return Math.min(q.need, (killsByKind[q.target] || 0) - (st.base || 0))
    if (q.kind === 'floor') return floorReached.value >= q.need ? q.need : 0
    return st.got ? q.need : 0
  }
  function acceptQuest(id) {
    const q = QUESTS.find((x) => x.id === id)
    if (!q || quests[id]) return
    quests[id] = { st: 'active', base: q.kind === 'kill' ? killsByKind[q.target] || 0 : 0 }
  }
  function markQuest(id) {
    if (quests[id]?.st === 'active') quests[id].got = true
  }
  // 보상 받기: 결과 문장을 돌려준다
  function claimQuest(id) {
    const q = QUESTS.find((x) => x.id === id)
    const st = quests[id]
    if (!q || !st || st.st !== 'active' || questProgress(q) < q.need) return ''
    st.st = 'rewarded'
    const r = q.reward
    const got = []
    if (r.coins) {
      coins.value += r.coins
      got.push(`${r.coins}코인`)
    }
    if (r.gear && giveGear(r.gear)) got.push(GEAR[r.gear].name)
    if (r.item === 'herb3') {
      bonusHerbs.value += 3
      got.push('약초 3개(다음 모험에 지급)')
    }
    return got.join(' · ')
  }
  const bonusHerbs = ref(0) // 의뢰 보상 약초: 다음에 던전·숲에 들어갈 때 가방에 넣어 준다

  const dialogueSpeaker = ref('')
  const dialogueText = ref('')
  const dialogueTimer = ref(0)
  const pendingPurchase = ref(null) // 'weapon' | 'herb' | null

  let wanderTime = 0

  function enterTown() {
    const start = tileCenter(...PLAYER_START, TILE)
    player.x = start.x
    player.y = start.y
    player.facing = 'down'
    dialogueTimer.value = 0
    pendingPurchase.value = null
    for (const it of interactables) it.touching = false
  }

  // 숲길에서 돌아올 때: 동쪽 길목 앞에 선다
  function enterTownFromForest() {
    phase.value = 'town'
    const start = tileCenter(14, 6, TILE)
    player.x = start.x
    player.y = start.y
    player.facing = 'left'
    dialogueTimer.value = 0
    pendingPurchase.value = null
    for (const it of interactables) it.touching = true
  }

  function addForestKill() {
    forestKills.value += 1
  }

  function beginAdventure() {
    phase.value = 'town'
    enterTown()
  }

  function addCoins(amount) {
    coins.value += amount
  }

  // 자동 저장은 '이번 접속에서 직접 저장/불러오기를 했거나, 기존 저장이 없을 때'만 허용한다
  // (새로 시작한 상태가 예전 저장을 덮어쓰지 않도록)
  const autosaveLinked = ref(!hasSave())

  // slot: 'auto' | 1 | 2 | 3, place: 저장한 장소(목록 요약용)
  function saveProgress({ silent = false, slot = 'auto', place = 'town' } = {}) {
    const visitedTypes = interactables.filter((it) => it.visited).map((it) => it.type)
    const ok = writeSave({
      place,
      coins: coins.value,
      bonusAttack: bonusAttack.value,
      bonusMaxHp: bonusMaxHp.value,
      quest: quest.value,
      questDone: questDone.value,
      questRewarded: questRewarded.value,
      companionJoined: companionJoined.value,
      fighterJoined: fighterJoined.value,
      forestKills: forestKills.value,
      bought2: bought2.value,
      village2Quest: village2Quest.value,
      village2QuestBase: village2QuestBase.value,
      visitedTypes,
      gearOwned: gearOwned.value,
      equip: { ...equip },
      exp: exp.value,
      killsByKind: { ...killsByKind },
      quests: JSON.parse(JSON.stringify(quests)),
      chestsOpened: chestsOpened.value,
      floorReached: floorReached.value,
      bonusHerbs: bonusHerbs.value,
    }, slot)
    if (ok && (!silent || slot !== 'auto')) autosaveLinked.value = true
    if (!silent) {
      dialogueSpeaker.value = '시스템'
      dialogueText.value = ok ? '진행 상태를 저장했습니다.' : '저장에 실패했습니다.'
      dialogueTimer.value = DIALOGUE_DURATION
    }
    return ok
  }

  function autosave(place = 'town') {
    if (!autosaveLinked.value) return false
    return saveProgress({ silent: true, place })
  }

  function loadProgress(slot = 'auto') {
    const data = readSave(slot)
    if (!data) {
      dialogueSpeaker.value = '시스템'
      dialogueText.value = '저장된 데이터가 없습니다.'
      dialogueTimer.value = DIALOGUE_DURATION
      return false
    }
    coins.value = data.coins ?? STARTING_COINS
    bonusAttack.value = data.bonusAttack ?? 0
    bonusMaxHp.value = data.bonusMaxHp ?? 0
    quest.value = data.quest ?? ''
    questDone.value = !!data.questDone
    questRewarded.value = !!data.questRewarded
    companionJoined.value = !!data.companionJoined
    fighterJoined.value = !!data.fighterJoined
    forestKills.value = data.forestKills ?? 0
    bought2.value = data.bought2 ?? { sword: false, elixir: false }
    village2Quest.value = data.village2Quest ?? 'none'
    village2QuestBase.value = data.village2QuestBase ?? 0
    for (const it of interactables) {
      it.visited = (data.visitedTypes || []).includes(it.type)
    }
    gearOwned.value = data.gearOwned || ['wood_sword', 'cloth']
    Object.assign(equip, { weapon: 'wood_sword', armor: 'cloth', acc: null }, data.equip || {})
    exp.value = data.exp ?? 0
    for (const k of Object.keys(killsByKind)) delete killsByKind[k]
    Object.assign(killsByKind, data.killsByKind || {})
    for (const k of Object.keys(quests)) delete quests[k]
    Object.assign(quests, data.quests || {})
    chestsOpened.value = data.chestsOpened || []
    floorReached.value = data.floorReached ?? 1
    bonusHerbs.value = data.bonusHerbs ?? 0
    if (phase.value === 'intro') beginAdventure()
    autosaveLinked.value = true
    dialogueSpeaker.value = '시스템'
    dialogueText.value = '진행 상태를 불러왔습니다.'
    dialogueTimer.value = DIALOGUE_DURATION
    return true
  }

  function completeQuest() {
    if (!quest.value) return
    questDone.value = true
    quest.value = '완료: 던전의 몬스터를 모두 처치했다 (촌장에게 알리러 가자)'
  }

  function confirmPurchase() {
    const type = pendingPurchase.value
    if (!type) return
    pendingPurchase.value = null
    const price = SHOP_PRICES[type]
    const item = interactables.find((it) => it.type === type)
    if (coins.value < price) {
      dialogueText.value = `코인이 부족하다네... (${price}코인 필요, 보유 ${coins.value}코인)`
      dialogueTimer.value = DIALOGUE_DURATION
      return
    }
    coins.value -= price
    item.visited = true
    if (type === 'weapon') bonusAttack.value += 5
    if (type === 'herb') bonusMaxHp.value += 10
    dialogueSpeaker.value = DIALOGUE[type].speaker
    dialogueText.value = '구매 완료! 고맙네.'
    dialogueTimer.value = DIALOGUE_DURATION
  }

  function triggerInteraction(item) {
    if (item.type === 'gate') return 'enterDungeon'
    if (item.type === 'tavern') return 'enterTavern'
    if (item.type === 'forestGate') return 'enterForest'

    if (item.type === 'elder') {
      if (questDone.value && !questRewarded.value) {
        questRewarded.value = true
        coins.value += QUEST_REWARD
        dialogueSpeaker.value = '촌장'
        dialogueText.value = `정말 고맙네! 포상으로 ${QUEST_REWARD}코인을 주겠네. 자네는 진정한 영웅일세.`
        dialogueTimer.value = DIALOGUE_DURATION
        quest.value = ''
        return null
      }
      if (questRewarded.value) {
        dialogueSpeaker.value = '촌장'
        dialogueText.value = '수고했네, 모험가 양반. 마을에 평화가 찾아왔어.'
        dialogueTimer.value = DIALOGUE_DURATION
        return null
      }
      // 첫 대화: 임무를 받는다 (기본 대사가 이어서 표시된다)
      if (!quest.value && !questDone.value) quest.value = '던전의 몬스터를 모두 물리치자'
    }

    if (item.type === 'heroine') {
      dialogueSpeaker.value = DIALOGUE.heroine.speaker
      if (!companionJoined.value) {
        companionJoined.value = true
        dialogueText.value = DIALOGUE.heroine.join
      } else {
        dialogueText.value = DIALOGUE.heroine.idle
      }
      dialogueTimer.value = DIALOGUE_DURATION
      return null
    }

    if (item.type === 'board') {
      menu.value = { kind: 'board' }
      return null
    }
    if (item.type === 'weapon') {
      menu.value = { kind: 'shop' }
      return null
    }
    if (item.type === 'herb') {
      if (item.visited) {
        dialogueSpeaker.value = DIALOGUE[item.type].speaker
        dialogueText.value = '이미 구매했다네. 또 올 텐가?'
        dialogueTimer.value = DIALOGUE_DURATION
        return null
      }
      const price = SHOP_PRICES[item.type]
      dialogueSpeaker.value = DIALOGUE[item.type].speaker
      dialogueText.value = `${DIALOGUE[item.type].offer} 가격은 ${price}코인일세. (보유 ${coins.value}코인) [Enter] 구매`
      dialogueTimer.value = PURCHASE_DIALOGUE_DURATION
      pendingPurchase.value = item.type
      return null
    }

    const line = DIALOGUE[item.type]
    dialogueSpeaker.value = line.speaker
    dialogueText.value = line.text
    dialogueTimer.value = DIALOGUE_DURATION
    return null
  }

  function update(dt, input) {
    if (phase.value !== 'town') return
    if (dialogueTimer.value > 0) {
      dialogueTimer.value -= dt
      if (dialogueTimer.value <= 0) pendingPurchase.value = null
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
    if (canMoveTo(grid, COLS, ROWS, TILE, tryX, player.y, PLAYER_HALF)) player.x = tryX
    const tryY = player.y + dy * PLAYER_SPEED * dt
    if (canMoveTo(grid, COLS, ROWS, TILE, player.x, tryY, PLAYER_HALF)) player.y = tryY

    wanderTime += dt
    for (const item of interactables) {
      if (!STATIC_TYPES.has(item.type)) {
        const t = wanderTime * WANDER_SPEED + item.wanderPhase
        const nextX = item.homeX + Math.cos(item.wanderAngle) * WANDER_RADIUS * Math.sin(t)
        const nextY = item.homeY + Math.sin(item.wanderAngle) * WANDER_RADIUS * Math.sin(t)
        if (nextX > item.x + 0.05) item.facing = 'right'
        else if (nextX < item.x - 0.05) item.facing = 'left'
        item.x = nextX
        item.y = nextY
      }

      const overlapping = Math.abs(player.x - item.x) < PLAYER_HALF + 14 && Math.abs(player.y - item.y) < PLAYER_HALF + 14
      if (overlapping && !item.touching) {
        item.touching = true
        const result = triggerInteraction(item)
        if (result === 'enterDungeon' || result === 'enterTavern' || result === 'enterForest') return result
      } else if (!overlapping) {
        item.touching = false
      }
    }
    return null
  }

  return {
    grid,
    phase,
    player,
    interactables,
    coins,
    quest,
    questDone,
    bonusAttack,
    bonusMaxHp,
    companionJoined,
    fighterJoined,
    dialogueSpeaker,
    dialogueText,
    dialogueTimer,
    pendingPurchase,
    forestKills,
    bought2,
    village2Quest,
    village2QuestBase,
    addForestKill,
    gearOwned,
    equip,
    exp,
    killsByKind,
    quests,
    chestsOpened,
    floorReached,
    menu,
    bonusHerbs,
    partyLevel,
    gearStats,
    giveGear,
    equipItem,
    buyGear,
    addKills,
    questProgress,
    acceptQuest,
    markQuest,
    claimQuest,
    enterTownFromForest,
    beginAdventure,
    enterTown,
    addCoins,
    completeQuest,
    confirmPurchase,
    saveProgress,
    loadProgress,
    autosave,
    update,
  }
})
