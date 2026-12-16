import { sfx, unlockSfx, toggleMute } from './sfx.js'
import { initCombatState, updateCombat, fireCannon, fireHarpoon, updateBoost, combatStats, WEAPON_UPGRADES, HARPOON, josa } from './combat.js'
import { PEOPLE, PORTRAIT_FILES, ROLE_LABEL, BOUNTY_KIND, bountyFor } from './people.js'
import { drawMonsters, drawShots, drawCombatFx, drawBoostTrail, drawCombatHud } from './combatDraw.js'

const canvas = document.getElementById('game')
canvas.width = 900
canvas.height = 600
const ctx = canvas.getContext('2d')

const TAU = Math.PI * 2
function angleDelta(from, to) {
  let d = (to - from) % TAU
  if (d > Math.PI) d -= TAU
  if (d < -Math.PI) d += TAU
  return d
}
function deg(r) { return (r * 180) / Math.PI }
function rad(d) { return (d * Math.PI) / 180 }

// Piecewise-linear speed-vs-sail-angle curve: 0deg is pointed straight into
// the wind ("in irons", barely any drive), ~90deg (beam reach) is fastest,
// and dead downwind (180deg) is slower again - a simplified but real shape
// for how a sailboat's speed depends on its angle to the wind.
function lerpTable(x, table) {
  if (x <= table[0][0]) return table[0][1]
  for (let i = 0; i < table.length - 1; i++) {
    const [x0, y0] = table[i]
    const [x1, y1] = table[i + 1]
    if (x <= x1) {
      const t = (x - x0) / (x1 - x0)
      return y0 + (y1 - y0) * t
    }
  }
  return table[table.length - 1][1]
}
const SAIL_CURVE = [
  [0, 0.05],
  [30, 0.1],
  [45, 0.55],
  [70, 0.95],
  [90, 1.0],
  [120, 0.9],
  [150, 0.75],
  [180, 0.55],
]

const ISLANDS = [
  { x: 380, y: 120, r: 55 },
  { x: -150, y: -80, r: 50 },
  // 먼바다: 동쪽 무역항·남쪽 섬마을의 섬, 해골섬
  { x: 800, y: 80, r: 55 },
  { x: 240, y: 680, r: 55 },
  { x: 960, y: 820, r: 42 },
]
// 탐험 지점: 처음 가 보면 보상. 난파선은 반짝이고, 해골섬엔 보물 표시
const EXPLORE = [
  { id: 'wreck1', x: 640, y: -280, name: '유령선 잔해', kind: 'wreck', gold: 120, goods: { 향신료: 2 } },
  { id: 'wreck2', x: -470, y: 600, name: '가라앉은 상선', kind: 'wreck', gold: 150, goods: { 도자기: 2 } },
  { id: 'reef', x: 560, y: 470, name: '산호초의 보물 상자', kind: 'wreck', gold: 90, goods: { 모피: 1 } },
  { id: 'skull', x: 905, y: 860, name: '해골섬의 보물', kind: 'treasure', gold: 400, goods: {} },
]

// Ports sit just outside the islands' coastline (plus one in open water near
// the start) so a pier can be drawn jutting out from solid ground without
// overlapping the island collision circle.
const PORTS = [
  {
    id: 'home', x: 60, y: 300, name: '기항지',
    mult: { 목재: 1.0, 향신료: 1.35, 곡물: 0.7, 도자기: 1.3, 모피: 1.15 },
    npc: { name: '마르코', title: '부두장', skin: '#e0b48c', hat: '#3b5b8c', hair: '#7a7a7a' },
  },
  {
    id: 'north', x: 380, y: 200, name: '북쪽 항구',
    mult: { 목재: 0.65, 향신료: 1.2, 곡물: 1.2, 도자기: 0.8, 모피: 1.1 },
    npc: { name: '이사벨라', title: '상인 길드장', skin: '#f0cfae', hat: '#a03a5a', hair: '#3a2418' },
  },
  {
    id: 'west', x: -150, y: -5, name: '서쪽 항구',
    mult: { 목재: 1.3, 향신료: 0.7, 곡물: 1.25, 도자기: 1.05, 모피: 0.75 },
    npc: { name: '하루', title: '선술집 주인', skin: '#d9a878', hat: '#6a5a2a', hair: '#1c1c24' },
  },
  {
    id: 'east', x: 800, y: 160, name: '동쪽 무역항',
    mult: { 목재: 1.25, 향신료: 0.55, 곡물: 1.35, 도자기: 1.45, 모피: 0.9 },
    npc: { name: '라일라', title: '무역항 총독', skin: '#c8905a', hat: '#d8a030', hair: '#2a1a10' },
  },
  {
    id: 'south', x: 240, y: 760, name: '남쪽 섬마을',
    mult: { 목재: 0.6, 향신료: 1.45, 곡물: 0.8, 도자기: 0.7, 모피: 1.5 },
    npc: { name: '모아나', title: '섬마을 촌장', skin: '#a8703a', hat: null, hair: '#1a1410' },
  },
]

// 배 종류: 조선소(선단 탭)에서 사고, 가진 배끼리는 공짜로 바꿔 탄다
const SHIPS = [
  { id: 'sloop', name: '슬루프', icon: '⛵', price: 0, speed: 1, hold: 0, hull: 0, guns: 1, scale: 1, sail: '#f4efe2', body: '#8a5a32', desc: '처음 배. 가볍고 다루기 쉽다.' },
  { id: 'caravel', name: '상선 카라벨', icon: '🚢', price: 700, speed: 0.94, hold: 10, hull: 40, guns: 1, scale: 1.22, sail: '#e8d4a8', body: '#6a4a2a', desc: '화물칸 +10, 선체 +40. 조금 느리다.' },
  { id: 'frigate', name: '군함 프리깃', icon: '⚓', price: 1500, speed: 1.08, hold: 6, hull: 90, guns: 2, scale: 1.38, sail: '#f8f8f8', body: '#3a3a4a', desc: '대포 2문(한 번에 2발), 선체 +90, 빠르다.' },
]
// 선원: 고용비 + 항해 1일(60초)마다 월급. 돈이 모자라면 떠난다
const CREW = [
  { id: 'navi', name: '항해사', icon: '🧭', hire: 120, wage: 6, desc: '배 속도 +8%, 역풍에서도 덜 느려진다' },
  { id: 'gunner', name: '포수', icon: '💣', hire: 150, wage: 8, desc: '대포 피해 +20%, 장전 시간 -15%' },
  { id: 'cook', name: '요리사', icon: '🍲', hire: 90, wage: 4, desc: '항해 중 선체가 천천히 회복된다' },
  { id: 'carpenter', name: '목수', icon: '🪚', hire: 110, wage: 5, desc: '태풍·암초 피해 -40%, 수리비 -20%' },
]
const DAY_LEN = 60 // 항해 하루(월급 주기) 초
const CYCLE = 200 // 낮·밤 한 바퀴 초
function shipDef() { return SHIPS.find((x) => x.id === state.ship) || SHIPS[0] }
function nightAmount() {
  // 0 = 한낮, 1 = 한밤. 한 바퀴의 55~90%가 밤 (앞뒤로 노을·새벽)
  const k = (state.elapsed % CYCLE) / CYCLE
  if (k < 0.5) return 0
  if (k < 0.58) return (k - 0.5) / 0.08
  if (k < 0.88) return 1
  if (k < 0.96) return 1 - (k - 0.88) / 0.08
  return 0
}
const DOCK_RADIUS = 42
// 상품: base는 기준 시세. 항구마다 mult가 달라 싼 곳에서 사서 비싼 곳에 팔면 차익이 남는다.
const GOODS = [
  { id: '목재', icon: '🪵', base: 30 },
  { id: '향신료', icon: '🌶️', base: 80 },
  { id: '곡물', icon: '🌾', base: 20 },
  { id: '도자기', icon: '🏺', base: 60 },
  { id: '모피', icon: '🦊', base: 100 },
]
const PRICE_IMPACT = 0.03 // 한 개 사고팔 때마다 시세가 움직이는 비율
const MAX_REP = 9
const REP_PER_LEVEL = 3
const UPGRADES = [
  { id: 'sail', name: '돛 강화', icon: '⛵', max: 3, costs: [180, 360, 640], desc: (lv) => `속도 +${lv * 8}% → +${(lv + 1) * 8}%` },
  { id: 'hull', name: '선체 보강', icon: '🛡️', max: 3, costs: [150, 300, 500], desc: (lv) => `최대 선체 ${100 + lv * 25} → ${125 + lv * 25}` },
  { id: 'hold', name: '화물칸 확장', icon: '📦', max: 3, costs: [120, 240, 420], desc: (lv) => `적재량 ${6 + lv * 4} → ${10 + lv * 4}` },
]
const REPAIR_COST_PER_HP = 2
const STORM_HULL_DAMAGE = 2.2 // 태풍 안에서 초당 선체 피해
const ISLAND_HIT_DAMAGE = 5 // 목수가 있으면 40% 덜 다친다

const START = { x: 0, y: 300 }
// A loop course: checkpoint 2 sits almost directly upwind of checkpoint 1
// (wind blows from the north), forcing the player to tack rather than
// just point-and-go the whole way. FINISH closes the loop back at START.
const CHECKPOINTS = [
  { x: 280, y: 300, label: '1' },
  { x: 280, y: -50, label: '2' },
  { x: -80, y: -220, label: '3' },
  { x: -320, y: 150, label: '4' },
  { x: 0, y: 300, label: 'FINISH' },
]

const BASE_WIND_FROM = 0 // degrees; wind blows from the north, toward the south
const WIND_OSC_AMOUNT = 20
const WIND_OSC_RATE = 0.06

// Typhoons: periodic moving storms. Inside one, the wind swings wildly
// (so sail trim keeps getting blown off), overall speed is dragged down
// regardless of trim, and the boat gets buffeted off its heading. Carrying
// cargo through one risks losing it overboard. A wider warn ring lets the
// player see one coming and route around it.
const TYPHOON_RADIUS = 130
const TYPHOON_WARN_RADIUS = 260
const TYPHOON_LIFETIME = 40
const TYPHOON_FIRST_AT = 16
const TYPHOON_INTERVAL = 42
const TYPHOON_WIND_CHAOS = rad(130) // extra wind-direction swing while inside
const TYPHOON_SPEED_DRAG = 0.6 // overall speed multiplier while inside, on top of sail trim
const TYPHOON_GUST_STRENGTH = 55 // px/s of chaotic buffeting drift while inside
const TYPHOON_PULL_STRENGTH = 25 // px/s drawing the boat toward the eye, so it can't just drift out
const TYPHOON_SPAWN_BOUNDS = { minX: -380, maxX: 900, minY: -260, maxY: 820 }
const CARGO_LOSS_CHECK_INTERVAL = 4
const CARGO_LOSS_CHANCE = 0.25

const BASE_SPEED = 150
const TURN_RATE = 1.6
const BOAT_RADIUS = 14
const CHECKPOINT_RADIUS = 45

const BEST_TIME_KEY = 'sailing-sim-best-time'

function readBestTime() {
  try {
    const v = localStorage.getItem(BEST_TIME_KEY)
    return v ? Number(v) : null
  } catch {
    return null
  }
}
function writeBestTime(v) {
  try {
    localStorage.setItem(BEST_TIME_KEY, String(v))
  } catch {
    // private mode / blocked storage - best time just won't persist
  }
}

function makeInitialState() {
  return {
    phase: 'racing', // 'racing' | 'finished'
    boat: { x: START.x, y: START.y, heading: Math.PI / 2, speed: 0 },
    wake: [],
    checkpointIndex: 0,
    elapsed: 0,
    windTime: 0,
    finishTime: null,
    isNewBest: false,
    gold: 150,
    hull: 100,
    upgrades: { sail: 0, hull: 0, hold: 0, cannon: 0, reload: 0, range: 0, armor: 0, booster: 0 },
    hold: {}, // 상품 id -> 수량
    market: makeMarket(),
    known: {}, // 방문/소문으로 알게 된 항구별 시세 { portId: { good: price } }
    rep: { home: 0, north: 0, west: 0, east: 0, south: 0 },
    ship: 'sloop', // 지금 타는 배
    ships: ['sloop'], // 가진 배
    guns: 1, // 대포 수 (combat.js 가 읽는다)
    crew: {}, // 고용한 선원 { navi: true, ... }
    payT: 0, // 월급까지 남은 시간
    found: {}, // 찾은 탐험 지점
    fog: 0, // 안개 짙기 0..1
    fogT: 70, // 다음 안개까지
    wasNight: false,
    offers: {}, // 항구별 의뢰 제안
    contract: null, // { good, qty, toId, reward, fromId }
    hitCooldown: 0,
    ui: null, // 항구 메뉴 { portId, tab, sel, say, sayAt, talked, rumorIdx }
    dockedPortId: null,
    toast: null, // { text, until(실제 시간 초) }
    typhoons: [],
    nextTyphoonAt: TYPHOON_FIRST_AT,
    activeTyphoon: null,
    wasInStorm: false,
    stormCargoTimer: 0,
    ...initCombatState(), // 바다 괴물·대포·작살·부스터
    bounty: null, // 괴물 퇴치 의뢰 { kind, need, got, reward, giverId, portId }
    bountyDone: {}, // 의뢰인별 완료 횟수
    met: {}, // 만나서 대화한 사람 (인물 도감)
  }
}
let state = makeInitialState()
state.phase = 'title' // 첫 화면에서는 시작 입력을 기다린다 (R 재시작은 바로 레이스)

function startFromTitle() {
  if (state.phase !== 'title') return false
  state.phase = 'racing'
  sfx.start()
  showToast('항구(⚓)에 정박하고 E를 누르면 시장·대화·정비 메뉴가 열려요')
  return true
}

// ---------- 저장 / 불러오기 ----------
const SAVE_KEY = 'sailing-sim-save-v1'
// 저장하는 값: 배 위치, 진행 중인 레이스, 골드·선체·업그레이드·화물·시세·친밀도·의뢰, 태풍
function snapshot() {
  const s = state
  return {
    v: 1,
    savedAt: Date.now(),
    boat: { ...s.boat },
    checkpointIndex: s.checkpointIndex,
    elapsed: s.elapsed,
    windTime: s.windTime,
    gold: s.gold,
    hull: s.hull,
    upgrades: { ...s.upgrades },
    hold: { ...s.hold },
    market: JSON.parse(JSON.stringify(s.market)),
    known: JSON.parse(JSON.stringify(s.known)),
    rep: { ...s.rep },
    offers: JSON.parse(JSON.stringify(s.offers)),
    contract: s.contract ? { ...s.contract } : null,
    typhoons: s.typhoons.map((t) => ({ ...t })),
    nextTyphoonAt: s.nextTyphoonAt,
    kills: s.kills,
    harpoons: s.harpoons,
    bounty: s.bounty ? { ...s.bounty } : null,
    bountyDone: { ...s.bountyDone },
    met: { ...s.met },
    ship: s.ship,
    ships: [...s.ships],
    crew: { ...s.crew },
    found: { ...s.found },
  }
}
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const d = raw ? JSON.parse(raw) : null
    return d && d.v === 1 && d.boat && Number.isFinite(d.boat.x) ? d : null
  } catch {
    return null
  }
}
function hasSave() {
  return !!readSave()
}
let lastSavedAt = 0
function saveGame(manual = false) {
  if (state.phase !== 'racing') return false
  try {
    const data = snapshot()
    localStorage.setItem(SAVE_KEY, JSON.stringify(data))
    lastSavedAt = data.savedAt
    if (manual) {
      showToast('💾 저장했어요')
      sfx.pickup()
    }
    return true
  } catch {
    if (manual) showToast('저장하지 못했어요 (브라우저 저장 공간을 쓸 수 없어요)')
    return false
  }
}
function loadGame() {
  const d = readSave()
  if (!d) return false
  const fresh = makeInitialState()
  state = {
    ...fresh,
    phase: 'racing',
    boat: { ...fresh.boat, ...d.boat },
    wake: [],
    checkpointIndex: Math.min(d.checkpointIndex || 0, CHECKPOINTS.length - 1),
    elapsed: d.elapsed || 0,
    windTime: d.windTime || 0,
    gold: Number.isFinite(d.gold) ? d.gold : fresh.gold,
    hull: Number.isFinite(d.hull) ? d.hull : fresh.hull,
    upgrades: { ...fresh.upgrades, ...(d.upgrades || {}) },
    hold: d.hold || {},
    market: d.market || fresh.market,
    known: d.known || {},
    rep: { ...fresh.rep, ...(d.rep || {}) },
    offers: d.offers || {},
    contract: d.contract || null,
    typhoons: d.typhoons || [],
    nextTyphoonAt: d.nextTyphoonAt ?? fresh.nextTyphoonAt,
    kills: d.kills || 0,
    harpoons: Number.isFinite(d.harpoons) ? d.harpoons : fresh.harpoons,
    bounty: d.bounty || null,
    bountyDone: d.bountyDone || {},
    met: d.met || {},
    market: { ...fresh.market, ...(d.market || {}) },
    ship: d.ship || 'sloop',
    ships: d.ships || ['sloop'],
    crew: d.crew || {},
    found: d.found || {},
    guns: (SHIPS.find((x) => x.id === d.ship) || SHIPS[0]).guns,
    monsterSpawnAt: (d.elapsed || 0) + 6,
    dockedPortId: null,
    ui: null,
  }
  heldKeys.clear()
  lastSavedAt = d.savedAt
  showToast('📂 불러왔어요')
  sfx.good()
  return true
}
function saveSummary(d) {
  const t = new Date(d.savedAt)
  return `${String(t.getMonth() + 1)}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} 저장 · 골드 ${d.gold} · 체크포인트 ${Math.min(d.checkpointIndex + 1, CHECKPOINTS.length)}/${CHECKPOINTS.length}`
}
// 15초마다, 항구 메뉴를 닫을 때, 탭을 닫을 때 자동 저장한다 (레이스가 끝나면 저장은 지운다)
setInterval(() => {
  if (state.phase === 'racing' && !state.ui) saveGame(false)
}, 15000)
window.addEventListener('beforeunload', () => saveGame(false))
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveGame(false)
})

let lastResetPress = -9999
const heldKeys = new Set()
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase()
  unlockSfx()
  if (state.phase === 'title') {
    if (e.repeat) return
    if (key === 'l' && hasSave()) {
      if (loadGame()) sfx.start()
      return
    }
    if (key.length === 1 || key === 'enter' || key.startsWith('arrow')) startFromTitle()
    return
  }
  if (state.ui) { handleMenuKey(e, key); return }
  if (key === 'e' && !e.repeat && state.phase === 'racing' && state.dockedPortId) { openPort(state.dockedPortId); return }
  heldKeys.add(key)
  if (key === ' ' || key === 'shift') e.preventDefault()
  if (state.phase === 'racing') {
    if (key === ' ' && !e.repeat) doFire()
    if (key === 'f' && !e.repeat) doHarpoon()
  }
  if (key === 'm' && !e.repeat) showToast(toggleMute() ? '소리 끔 (M으로 다시 켜기)' : '소리 켬')
  if (key === 'p' && !e.repeat) saveGame(true)
  if (key === 'l' && !e.repeat) {
    if (!loadGame()) showToast('저장된 항해가 없어요')
  }
  if (key === 'r' && !e.repeat) {
    // 진행 중에 실수로 눌러 기록이 날아가지 않도록 한 번 더 확인한다
    const now = performance.now()
    if (state.phase === 'finished' || state.elapsed < 3 || now - lastResetPress < 2000) {
      state = makeInitialState()
      lastResetPress = -9999
    } else {
      lastResetPress = now
      showToast('R을 한 번 더 누르면 처음부터 다시 시작합니다')
    }
  }
})
window.addEventListener('keyup', (e) => heldKeys.delete(e.key.toLowerCase()))
let titleContinueRect = null
window.addEventListener('pointerdown', (e) => {
  unlockSfx()
  if (state.phase === 'title' && hasSave() && titleContinueRect) {
    const p = canvasPos(e)
    const r = titleContinueRect
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
      if (loadGame()) sfx.start()
      return
    }
  }
  if (startFromTitle()) return
  Object.assign(mouse, canvasPos(e))
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i]
    if (mouse.x >= h.x && mouse.x <= h.x + h.w && mouse.y >= h.y && mouse.y <= h.y + h.h) { h.fn(); break }
  }
})
function held(names) { return names.some((k) => heldKeys.has(k)) }

function currentWindFrom() {
  let wind = rad(BASE_WIND_FROM + Math.sin(state.windTime * WIND_OSC_RATE) * WIND_OSC_AMOUNT)
  const t = state.activeTyphoon
  if (t) wind += Math.sin(state.elapsed * 2.3 + t.phase) * TYPHOON_WIND_CHAOS
  return wind
}

function findActiveTyphoon(x, y) {
  let nearest = null
  let nearestDist = Infinity
  for (const t of state.typhoons) {
    const dist = Math.hypot(x - t.x, y - t.y)
    if (dist <= TYPHOON_RADIUS && dist < nearestDist) {
      nearest = t
      nearestDist = dist
    }
  }
  return nearest
}

function nearestTyphoonInfo(x, y) {
  let best = null
  let bestDist = Infinity
  for (const t of state.typhoons) {
    const dist = Math.hypot(x - t.x, y - t.y)
    if (dist < bestDist) {
      best = t
      bestDist = dist
    }
  }
  return best ? { typhoon: best, dist: bestDist } : null
}

function spawnTyphoonsIfDue() {
  if (state.elapsed < state.nextTyphoonAt) return
  const b = TYPHOON_SPAWN_BOUNDS
  const dir = Math.random() * TAU
  const speed = 14 + Math.random() * 10
  // 배 바로 옆에서 생기면 피할 틈이 없으므로, 배와 충분히 떨어진 곳에서만 생성한다
  let sx = 0
  let sy = 0
  for (let tries = 0; tries < 30; tries++) {
    sx = b.minX + Math.random() * (b.maxX - b.minX)
    sy = b.minY + Math.random() * (b.maxY - b.minY)
    if (Math.hypot(sx - state.boat.x, sy - state.boat.y) >= TYPHOON_RADIUS + 220) break
  }
  state.typhoons.push({
    x: sx,
    y: sy,
    vx: Math.cos(dir) * speed,
    vy: Math.sin(dir) * speed,
    bornAt: state.elapsed,
    phase: Math.random() * TAU,
  })
  state.nextTyphoonAt = state.elapsed + TYPHOON_INTERVAL
  showToast('태풍 발생! 소용돌이 구름을 피해 항해하세요')
  sfx.alarm()
}

function updateTyphoons(dt) {
  for (const t of state.typhoons) {
    t.x += t.vx * dt
    t.y += t.vy * dt
  }
  state.typhoons = state.typhoons.filter((t) => state.elapsed - t.bornAt < TYPHOON_LIFETIME)
}

function pointOfSailInfo() {
  const windFrom = currentWindFrom()
  const sailAngleDeg = deg(Math.abs(angleDelta(state.boat.heading, windFrom)))
  const mult = lerpTable(sailAngleDeg, SAIL_CURVE)
  let label, color
  if (sailAngleDeg < 35) { label = '역풍 (in irons)'; color = '#ff5c5c' }
  else if (sailAngleDeg < 50) { label = '클로즈홀드'; color = '#ffb84d' }
  else if (sailAngleDeg < 110) { label = '빔 리치'; color = '#5cff8f' }
  else if (sailAngleDeg < 155) { label = '브로드 리치'; color = '#5cc9ff' }
  else { label = '러닝'; color = '#9f8cff' }
  return { windFrom, sailAngleDeg, mult, label, color }
}

// Circle-vs-circle push-out, same pattern as the 3D prototype's NPC
// collision: resolved every frame after free movement so it can neither
// trap the boat nor be tunnelled through.
function resolveIslandCollisions() {
  let hit = false
  for (const isl of ISLANDS) {
    const dx = state.boat.x - isl.x
    const dy = state.boat.y - isl.y
    const dist = Math.hypot(dx, dy)
    const minDist = isl.r + BOAT_RADIUS
    if (dist >= minDist) continue
    const push = minDist - dist
    const [nx, ny] = dist > 0.0001 ? [dx / dist, dy / dist] : [1, 0]
    state.boat.x += nx * push
    state.boat.y += ny * push
    hit = true
  }
  if (hit && state.hitCooldown <= 0 && state.boat.speed > 40) {
    state.hitCooldown = 0.9
    state.hull -= ISLAND_HIT_DAMAGE * (state.crew.carpenter ? 0.6 : 1)
    sfx.hit()
    showToast('섬에 부딪혔다! 선체가 손상됐다')
  }
}

// 항해 하루: 월급, 요리사 회복, 탐험 지점, 안개, 밤
function updateVoyage(dt) {
  if (state.crew.cook && state.hull < maxHull()) state.hull = Math.min(maxHull(), state.hull + 0.35 * dt)
  const wages = CREW.filter((c) => state.crew[c.id]).reduce((a, c) => a + c.wage, 0)
  if (wages) {
    state.payT += dt
    if (state.payT >= DAY_LEN) {
      state.payT = 0
      if (state.gold >= wages) {
        state.gold -= wages
        showToast(`💰 선원 월급 ${wages}G 지급 (항해 하루 지남)`)
      } else {
        const leaver = CREW.filter((c) => state.crew[c.id]).sort((a, b) => b.wage - a.wage)[0]
        delete state.crew[leaver.id]
        showToast(`😢 월급을 못 줘서 ${leaver.name}가 배를 떠났다…`)
        sfx.bad()
      }
    }
  }
  for (const ex of EXPLORE) {
    if (state.found[ex.id] || Math.hypot(state.boat.x - ex.x, state.boat.y - ex.y) > 44) continue
    state.found[ex.id] = true
    state.gold += ex.gold
    const got = []
    for (const [g, n] of Object.entries(ex.goods)) {
      const room = holdCap() - holdCount()
      const k = Math.min(n, room)
      if (k > 0) {
        state.hold[g] = (state.hold[g] || 0) + k
        got.push(`${g} ${k}`)
      }
    }
    sfx.fanfare()
    showToast(`🗺️ ${ex.name} 발견! +${ex.gold}G${got.length ? ' · ' + got.join(', ') : ''} (탐험 ${Object.keys(state.found).length}/${EXPLORE.length})`)
  }
  // 안개: 가끔 끼었다가 걷힌다 (시야가 좁아진다)
  state.fogT -= dt
  if (state.fogT <= 0) {
    if (state.fogTarget) {
      state.fogTarget = 0
      state.fogT = 90 + Math.random() * 60
      showToast('🌤️ 안개가 걷혔다')
    } else {
      state.fogTarget = 1
      state.fogT = 30
      showToast('🌫️ 짙은 안개가 끼었다… 시야가 좁아진다. 등대 불빛과 나침반을 믿자')
    }
  }
  state.fog += ((state.fogTarget || 0) - state.fog) * Math.min(1, dt * 0.5)
  const night = nightAmount() > 0.5
  if (night !== state.wasNight) {
    state.wasNight = night
    showToast(night ? '🌙 밤이 되었다. 항구 불빛과 등대를 따라가자' : '🌅 날이 밝았다')
  }
}

function updateRacing(dt) {
  state.elapsed += dt
  state.windTime += dt
  state.hitCooldown = Math.max(0, state.hitCooldown - dt)
  updateMarket(dt)

  spawnTyphoonsIfDue()
  updateTyphoons(dt)
  state.activeTyphoon = findActiveTyphoon(state.boat.x, state.boat.y)
  const inStorm = !!state.activeTyphoon
  if (inStorm !== state.wasInStorm) {
    showToast(inStorm ? '태풍 속으로 진입! 조타가 불안정해집니다' : '태풍을 빠져나왔다')
    if (inStorm) sfx.bad()
    else sfx.good()
    state.wasInStorm = inStorm
  }

  if (held(['a', 'arrowleft'])) state.boat.heading -= TURN_RATE * dt
  if (held(['d', 'arrowright'])) state.boat.heading += TURN_RATE * dt

  const { mult } = pointOfSailInfo()
  const dragMult = inStorm ? TYPHOON_SPEED_DRAG : 1
  const sailMult = 1 + 0.08 * state.upgrades.sail
  const leakMult = state.hull < maxHull() * 0.3 ? 0.78 : 1
  const boost = updateBoost(state, dt, held(['shift']))
  if (boost.mult > 1 && !state.wasBoosting) sfx.boost()
  state.wasBoosting = boost.mult > 1
  const inkMult = state.inkSlow > 0 ? 0.6 : 1
  // 배 종류 · 항해사(속도 +8%, 역풍에서 덜 느려짐)
  const shipMult = shipDef().speed * (state.crew.navi ? 1.08 : 1)
  const sailEff = state.crew.navi ? Math.max(mult, 0.2) : mult
  state.boat.speed = (BASE_SPEED * sailMult * leakMult * sailEff * dragMult * boost.mult * shipMult + boost.add) * inkMult
  state.guns = shipDef().guns
  updateVoyage(dt)
  state.boat.x += Math.sin(state.boat.heading) * state.boat.speed * dt
  state.boat.y += -Math.cos(state.boat.heading) * state.boat.speed * dt

  if (inStorm) {
    const t = state.activeTyphoon
    const toCenterX = t.x - state.boat.x
    const toCenterY = t.y - state.boat.y
    const centerDist = Math.hypot(toCenterX, toCenterY) || 1
    state.boat.x += (toCenterX / centerDist) * TYPHOON_PULL_STRENGTH * dt
    state.boat.y += (toCenterY / centerDist) * TYPHOON_PULL_STRENGTH * dt

    const gustAngle = state.elapsed * 1.7 + t.phase
    state.boat.x += Math.cos(gustAngle) * TYPHOON_GUST_STRENGTH * dt
    state.boat.y += Math.sin(gustAngle) * TYPHOON_GUST_STRENGTH * dt

    state.hull -= STORM_HULL_DAMAGE * dt * (state.crew.carpenter ? 0.6 : 1)
    if (holdCount() > 0) {
      state.stormCargoTimer += dt
      if (state.stormCargoTimer >= CARGO_LOSS_CHECK_INTERVAL) {
        state.stormCargoTimer = 0
        if (Math.random() < CARGO_LOSS_CHANCE) {
          const owned = GOODS.filter((g) => (state.hold[g.id] || 0) > 0)
          const g = owned[Math.floor(Math.random() * owned.length)]
          const lost = Math.min(state.hold[g.id], 1 + Math.floor(Math.random() * 2))
          state.hold[g.id] -= lost
          showToast(`태풍에 ${g.id} ${lost}개를 잃어버렸다!`)
          sfx.bad()
        }
      }
    }
  } else {
    state.stormCargoTimer = 0
  }

  resolveIslandCollisions()
  handleCombatEvents(updateCombat(state, dt, { ports: PORTS, islands: ISLANDS }))
  if (state.hull <= 0) sinkAndTow()

  state.wake.push({ x: state.boat.x, y: state.boat.y, t: state.elapsed })
  if (state.wake.length > 60) state.wake.shift()

  const target = CHECKPOINTS[state.checkpointIndex]
  const dist = Math.hypot(state.boat.x - target.x, state.boat.y - target.y)
  if (dist < CHECKPOINT_RADIUS) {
    state.checkpointIndex += 1
    sfx.pickup()
    if (state.checkpointIndex >= CHECKPOINTS.length) {
      state.phase = 'finished'
      try { localStorage.removeItem(SAVE_KEY) } catch { /* noop */ }
      sfx.fanfare()
      state.finishTime = state.elapsed
      const best = readBestTime()
      if (!best || state.finishTime < best) {
        writeBestTime(state.finishTime)
        state.isNewBest = true
      }
    }
  }
}

// ---------- 해전 ----------
let lastAggroToast = -99
function handleCombatEvents(events) {
  for (const ev of events) {
    if (ev.type === 'aggro') {
      sfx.alarm()
      if (state.elapsed - lastAggroToast > 6) {
        lastAggroToast = state.elapsed
        showToast(`⚠ ${ev.name} 출현! Space로 포격 · 위험하면 Shift 부스터로 도망`)
      }
    } else if (ev.type === 'lost') showToast(`${josa(ev.name, '을', '를')} 따돌렸다`)
    else if (ev.type === 'surrender') {
      sfx.good()
      showToast('🏳️ 해적선이 항복했다! 가까이 배를 대면 나포해 전리품을 얻는다')
    } else if (ev.type === 'fleet') {
      sfx.alarm()
      showToast('☠️ 해적 함대 출현! 두 척이 함께 온다')
    } else if (ev.type === 'capture') {
      state.gold += ev.gold
      const loot = lootGoods(3 + Math.floor(Math.random() * 3))
      const b = state.bounty
      if (b && b.got < b.need && (b.kind === 'any' || b.kind === 'pirate')) {
        b.got++
        if (b.got >= b.need) setTimeout(() => showToast(`📜 의뢰 달성! ${portById(b.portId).name}의 ${personById(b.giverId).name}에게 보고하자`), 1400)
      }
      sfx.fanfare()
      showToast(`⚓ 해적선 나포! +${ev.gold}G${loot ? ' · 전리품 ' + loot : ''}`)
    } else if (ev.type === 'kill') {
      state.gold += ev.gold
      if (ev.pirate) {
        const loot = lootGoods(1 + Math.floor(Math.random() * 2))
        if (loot) setTimeout(() => showToast(`떠내려온 전리품: ${loot}`), 1300)
      }
      const b = state.bounty
      if (b && b.got < b.need && (b.kind === 'any' || b.kind === ev.monster.kind)) {
        b.got++
        if (b.got >= b.need) setTimeout(() => showToast(`📜 의뢰 달성! ${portById(b.portId).name}의 ${personById(b.giverId).name}에게 보고하자`), 1400)
      }
      if (ev.boss) sfx.fanfare()
      else sfx.coin()
      showToast(ev.boss ? `🏆 ${josa(ev.name, '을', '를')} 쓰러뜨렸다! +${ev.gold} 골드` : `${ev.name} 퇴치! +${ev.gold} 골드`)
    } else if (ev.type === 'boss') {
      sfx.alarm()
      showToast('🌊 바다가 울린다… 심해왕 레비아가 나타났다! (퇴치하면 400 골드)')
    } else if (ev.type === 'hurt') sfx.hurt()
    else if (ev.type === 'impact') sfx.heavy()
    else if (ev.type === 'ranged') sfx.whoosh()
    else if (ev.type === 'eshotHit') sfx.splash()
  }
}
// 전리품: 아무 상품이나 n개 (화물칸이 차면 들어가는 만큼만)
function lootGoods(n) {
  const g = GOODS[Math.floor(Math.random() * GOODS.length)]
  const k = Math.min(n, holdCap() - holdCount())
  if (k <= 0) return ''
  state.hold[g.id] = (state.hold[g.id] || 0) + k
  return `${g.icon}${g.id} ${k}`
}
function doFire() {
  const r = fireCannon(state, state.elapsed)
  if (r.ok) sfx.cannon()
  else if (r.reason === 'noTarget') showToast(`사거리(${combatStats(state).range}) 안에 괴물이 없다`)
}
function doHarpoon() {
  const r = fireHarpoon(state)
  if (r.ok) sfx.whoosh()
  else if (r.reason === 'empty') showToast('작살이 없다 — 항구 무기고에서 살 수 있어요')
  else if (r.reason === 'noTarget') showToast('작살이 닿을 거리에 괴물이 없다')
}

function nowSec() { return performance.now() / 1000 }
function showToast(text) {
  state.toast = { text, until: nowSec() + 2.5 }
}

// ───────────────────────── 항구: 시장 / 대화 / 정비 ─────────────────────────
// 항구에 들어서면 메뉴가 열리고(시간은 멈춘다), E로 다시 열 수 있다.
function portById(id) { return PORTS.find((p) => p.id === id) }
function goodById(id) { return GOODS.find((g) => g.id === id) }
function holdCount() { return GOODS.reduce((n, g) => n + (state.hold[g.id] || 0), 0) }
function holdCap() { return 6 + 4 * state.upgrades.hold + shipDef().hold }
function maxHull() { return 100 + 25 * state.upgrades.hull + shipDef().hull }
function repLevel(portId) { return Math.min(3, Math.floor(state.rep[portId] / REP_PER_LEVEL)) }

function eqPrice(port, good, t) {
  const pi = PORTS.indexOf(port)
  const gi = GOODS.indexOf(good)
  return good.base * port.mult[good.id] * (1 + 0.1 * Math.sin(t * 0.045 + pi * 2.1 + gi * 1.3))
}
function makeMarket() {
  const m = {}
  for (const port of PORTS) {
    m[port.id] = {}
    for (const g of GOODS) m[port.id][g.id] = eqPrice(port, g, 0)
  }
  return m
}
// 시세는 천천히 균형가로 돌아오고, 균형가 자체도 시간에 따라 출렁인다.
function updateMarket(dt) {
  for (const port of PORTS) {
    for (const g of GOODS) {
      const eq = eqPrice(port, g, state.elapsed)
      const cur = state.market[port.id][g.id]
      state.market[port.id][g.id] = cur + (eq - cur) * Math.min(1, dt * 0.04)
    }
  }
}
function buyPrice(portId, goodId) {
  return Math.max(1, Math.round(state.market[portId][goodId] * (1.08 - 0.02 * repLevel(portId))))
}
function sellPrice(portId, goodId) {
  return Math.max(1, Math.round(state.market[portId][goodId] * (0.92 + 0.02 * repLevel(portId))))
}
function recordKnown(portId) {
  state.known[portId] = state.known[portId] || {}
  for (const g of GOODS) state.known[portId][g.id] = Math.round(state.market[portId][g.id])
}

function openPort(portId) {
  const port = portById(portId)
  recordKnown(portId)
  const lv = Math.min(2, repLevel(portId))
  state.ui = { portId, tab: 'market', sel: 0, say: GREETINGS[portId][lv], sayAt: nowSec(), talked: false, rumorIdx: 0, person: 0, chatIdx: 0 }
  sfx.click()
  showToast(`${port.name}에 정박했다`)
}
function closePort() {
  state.ui = null
  sfx.click()
  saveGame(false)
}
function setTab(tab) {
  const ui = state.ui
  if (ui.tab === tab) return
  ui.tab = tab
  ui.sel = 0
  if (tab === 'talk') meet(PEOPLE[ui.portId][ui.person || 0])
  sfx.click()
}
function say(text) {
  state.ui.say = text
  state.ui.sayAt = nowSec()
}
function fail(msg) {
  showToast(msg)
  sfx.bad()
}
function addRep(portId, n) {
  const before = repLevel(portId)
  state.rep[portId] = Math.min(MAX_REP, state.rep[portId] + n)
  if (repLevel(portId) > before) {
    showToast(`${portById(portId).npc.name}와(과) 더 친해졌다 ♥ (거래 조건이 좋아져요)`)
    sfx.good()
  }
}

function buyGood(goodId) {
  const portId = state.ui.portId
  const price = buyPrice(portId, goodId)
  if (holdCount() >= holdCap()) return fail('화물칸이 가득 찼다')
  if (state.gold < price) return fail('골드가 부족하다')
  state.gold -= price
  state.hold[goodId] = (state.hold[goodId] || 0) + 1
  state.market[portId][goodId] *= 1 + PRICE_IMPACT
  recordKnown(portId)
  sfx.click()
}
function sellGood(goodId, all = false) {
  const portId = state.ui.portId
  let n = all ? state.hold[goodId] || 0 : Math.min(1, state.hold[goodId] || 0)
  if (n <= 0) return fail(`${goodId}이(가) 없다`)
  let total = 0
  for (let i = 0; i < n; i++) {
    total += sellPrice(portId, goodId)
    state.market[portId][goodId] *= 1 - PRICE_IMPACT
  }
  state.hold[goodId] -= n
  state.gold += total
  recordKnown(portId)
  sfx.coin()
  showToast(`${goodId} ${n}개 판매 +${total} 골드`)
}

function repairCost(portId, hp) {
  if (state.crew.carpenter) return Math.round(repairCostBase(portId, hp) * 0.8)
  return repairCostBase(portId, hp)
}
function repairCostBase(portId, hp) {
  return Math.ceil(hp * REPAIR_COST_PER_HP * (1 - 0.03 * repLevel(portId)))
}
function yardAction(i) {
  const portId = state.ui.portId
  if (i === 0 || i === 1) {
    const missing = Math.ceil(maxHull() - state.hull)
    if (missing <= 0) return fail('선체는 이미 멀쩡하다')
    let hp = i === 0 ? Math.min(10, missing) : missing
    let cost = repairCost(portId, hp)
    if (state.gold < cost) {
      // 가진 돈만큼만이라도 수리
      hp = Math.floor(state.gold / (REPAIR_COST_PER_HP * (1 - 0.03 * repLevel(portId))))
      if (hp <= 0) return fail('골드가 부족하다')
      cost = repairCost(portId, hp)
    }
    state.gold -= cost
    state.hull = Math.min(maxHull(), state.hull + hp)
    sfx.build()
    showToast(`선체 +${hp} 수리 (-${cost} 골드)`)
    return
  }
  const up = UPGRADES[i - 2]
  const lv = state.upgrades[up.id]
  if (lv >= up.max) return fail('이미 최대 강화다')
  const cost = up.costs[lv]
  if (state.gold < cost) return fail('골드가 부족하다')
  state.gold -= cost
  state.upgrades[up.id] = lv + 1
  if (up.id === 'hull') state.hull += 25
  sfx.fanfare()
  showToast(`${up.name} Lv.${lv + 1} 완료!`)
}

// 의뢰: 한 번에 하나. 상품은 시장에서 직접 사 와서 목적지 항구 NPC에게 납품한다.
function ensureOffer(port) {
  if (state.offers[port.id]) return state.offers[port.id]
  const g = GOODS[Math.floor(Math.random() * GOODS.length)]
  const dests = PORTS.filter((p) => p.id !== port.id)
  const dest = dests[Math.floor(Math.random() * dests.length)]
  const qty = 2 + Math.floor(Math.random() * 4)
  const ref = g.base * Math.max(port.mult[g.id], dest.mult[g.id])
  const reward = Math.round((qty * ref * 1.35) / 5) * 5 + 20
  state.offers[port.id] = { good: g.id, qty, toId: dest.id, reward, fromId: port.id }
  return state.offers[port.id]
}
function contractLabel(c) {
  return `${c.good} ${c.qty}개 → ${portById(c.toId).name} (+${c.reward}G)`
}

const DIRS = ['동', '남동', '남', '남서', '서', '북서', '북', '북동']
function dirText(dx, dy) {
  const a = Math.atan2(dy, dx) // 화면 좌표: y+가 남쪽
  return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]
}

function bestRoute() {
  let best = null
  for (const from of PORTS) {
    for (const to of PORTS) {
      if (from === to) continue
      for (const g of GOODS) {
        const profit = sellPrice(to.id, g.id) - buyPrice(from.id, g.id)
        if (!best || profit > best.profit) best = { from, to, good: g.id, profit }
      }
    }
  }
  return best
}

const GREETINGS = {
  home: [
    '어서 와, 선장. 이 부두는 언제나 자네 배를 기다린다네.',
    '또 왔군! 오늘은 돛이 팽팽해 보이는걸.',
    '우리 부두의 자랑이 돌아왔구먼! 오늘은 특별히 잘 쳐주지.',
  ],
  north: [
    '어서 오세요. 북쪽 항구 상인 길드입니다. 좋은 거래 하시길.',
    '다시 뵙네요, 선장님. 저번 거래 덕분에 길드에서 평판이 좋아요.',
    '선장님이라면 언제든 환영이죠. 우대 시세로 모시겠습니다!',
  ],
  east: [
    '동쪽 무역항에 온 걸 환영해요. 향신료는 여기가 제일 싸죠.',
    '또 오셨군요, 선장. 해적 소식은 들었나요?',
    '우리 항구의 은인이시군요! 최고의 시세로 모시죠.',
  ],
  south: [
    '알로하! 남쪽 섬마을에 온 걸 환영해. 모피는 여기서 비싸게 사 줄게.',
    '형제여, 다시 왔구나! 바다가 너를 좋아하나 봐.',
    '섬마을의 친구! 오늘 밤 축제에 같이 가자!',
  ],
  west: [
    '어이, 처음 보는 얼굴이군. 한잔 걸치고 가게나.',
    '왔나, 단골 선장! 자네 얘기라면 이 술집에서도 자자하다네.',
    '내 술집의 VIP가 왔구먼! 소문이든 뭐든 다 풀어놓지.',
  ],
}
const FLAVOR = {
  home: [
    '북풍이 계속 부는 철이야. 북쪽으로 가려면 지그재그로 올라가야 하지.',
    '돛을 바람에 너무 붙이면 배가 서 버려. 45도쯤이 한계라네.',
    '태풍은 한가운데로 빨아들이니, 점선 밖으로 크게 돌아가게나.',
  ],
  north: [
    '거래를 많이 할수록 시세가 움직입니다. 한 곳에 몰아 팔면 손해예요.',
    '시세는 시간이 지나면 제자리로 돌아와요. 너무 서두르지 마세요.',
    '의뢰는 한 번에 하나만 받을 수 있어요. 납품은 목적지 항구에서!',
  ],
  east: [
    '선단 탭에서 배를 바꾸거나 선원을 고용할 수 있어요. 항해사는 정말 든든하죠.',
    '먼바다엔 해적이 많아요. 백기를 들면 배를 대서 나포하세요!',
    '밤에는 등대와 항구 불빛만 보이니 방향을 잘 기억해 두세요.',
  ],
  south: [
    '남서쪽 먼바다에 가라앉은 상선이 있대. 반짝이는 게 보이면 가 봐!',
    '동남쪽 끝 해골섬엔 옛 해적의 보물이 묻혀 있다는 전설이 있어.',
    '안개가 끼면 바로 앞도 안 보여. 그럴 땐 나침반을 믿어.',
  ],
  west: [
    '배가 삐걱거리면 정비소에 들르게. 선체가 약해지면 속도도 떨어지니까.',
    '섬 해안에 바짝 붙지 말게나. 암초에 긁히면 수리비가 만만치 않아.',
    '화물칸을 늘리면 한 번에 더 많이 나를 수 있지. 돈 될 때 투자하게!',
  ],
}
function nextRumor(port) {
  const ui = state.ui
  const kind = ui.rumorIdx++ % 3
  if (kind === 0) {
    // 다른 항구의 시세 소문 (실제 시세를 알려 준다)
    const others = PORTS.filter((p) => p.id !== port.id)
    let pick = null
    for (const o of others) {
      for (const g of GOODS) {
        const ratio = state.market[o.id][g.id] / (g.base * 1.0)
        if (!pick || ratio > pick.ratio) pick = { o, g, ratio }
      }
    }
    state.known[pick.o.id] = state.known[pick.o.id] || {}
    state.known[pick.o.id][pick.g.id] = Math.round(state.market[pick.o.id][pick.g.id])
    return `${pick.o.name}에서는 ${pick.g.id} 값이 ${Math.round(state.market[pick.o.id][pick.g.id])}골드까지 올랐다더군. 장부에 적어 두게.`
  }
  if (kind === 1) {
    if (state.typhoons.length) {
      const t = state.typhoons.reduce((a, b) =>
        Math.hypot(a.x - port.x, a.y - port.y) < Math.hypot(b.x - port.x, b.y - port.y) ? a : b)
      const d = Math.round(Math.hypot(t.x - port.x, t.y - port.y))
      return `이 항구 ${dirText(t.x - port.x, t.y - port.y)}쪽 ${d}m 바다에 태풍이 도사리고 있어. 조심하게!`
    }
    return '요즘 바다는 잠잠하네. 하지만 태풍은 예고 없이 생기는 법이지.'
  }
  return FLAVOR[port.id][Math.floor(ui.rumorIdx / 3) % 3]
}

function ownerOptions(port) {
  const c = state.contract
  let contractOpt
  if (c && c.toId === port.id) {
    const have = state.hold[c.good] || 0
    contractOpt = { label: `의뢰 납품: ${c.good} ${c.qty}개 (보유 ${have})`, enabled: true }
  } else if (c) {
    contractOpt = { label: `진행 중인 의뢰: ${contractLabel(c)}`, enabled: true }
  } else {
    const o = ensureOffer(port)
    contractOpt = { label: `의뢰 받기: ${contractLabel(o)}`, enabled: true }
  }
  return [
    { label: '소문 듣기', enabled: true },
    contractOpt,
    { label: '술 한 잔 대접하기 (-15G, 친밀도 +2)', enabled: state.gold >= 15 },
  ]
}
function ownerAction(i) {
  const port = portById(state.ui.portId)
  const ui = state.ui
  if (i === 0) {
    say(nextRumor(port))
    if (!ui.talked) { ui.talked = true; addRep(port.id, 1) }
    sfx.click()
  } else if (i === 1) {
    const c = state.contract
    if (c && c.toId === port.id) {
      if ((state.hold[c.good] || 0) < c.qty) {
        say(`${c.good}이(가) ${c.qty}개 필요하다고 했잖나. 아직 ${c.qty - (state.hold[c.good] || 0)}개 모자라네.`)
        sfx.bad()
      } else {
        state.hold[c.good] -= c.qty
        state.gold += c.reward
        addRep(port.id, 3)
        say(`오오, 틀림없군! 약속한 ${c.reward}골드일세. 다음에도 부탁하지.`)
        showToast(`의뢰 완료! +${c.reward} 골드`)
        sfx.fanfare()
        state.contract = null
      }
    } else if (c) {
      say(`${portById(c.toId).name}으로 ${c.good} ${c.qty}개를 가져가는 일을 먼저 끝내게. 한 번에 하나씩이야.`)
      sfx.click()
    } else {
      const o = ensureOffer(port)
      state.contract = { ...o }
      state.offers[port.id] = null
      say(`${o.good} ${o.qty}개를 ${portById(o.toId).name}까지 가져다 주게. 보수는 ${o.reward}골드! 상품은 시장에서 직접 구해 오게나.`)
      sfx.pickup()
    }
  } else {
    if (state.gold < 15) return fail('골드가 부족하다')
    state.gold -= 15
    addRep(port.id, 2)
    const r = bestRoute()
    say(`고맙네! 답례로 하나 알려주지. ${r.from.name}에서 ${r.good}을(를) 사다 ${r.to.name}에 팔면 개당 ${r.profit}골드쯤 남을 걸세.`)
    recordKnown(r.to.id)
    sfx.coin()
  }
}


// ---------- 항구 사람들 ----------
function meet(p) {
  if (state.met[p.id]) return
  state.met[p.id] = true
  const n = Object.keys(state.met).length
  showToast(`📖 인물 도감에 ${p.name} 등록! (${n}/${PORTS.reduce((a, p) => a + PEOPLE[p.id].length, 0)})`)
}
function personById(id) {
  for (const list of Object.values(PEOPLE)) for (const p of list) if (p.id === id) return p
  return null
}
function currentPerson() {
  const ui = state.ui
  return PEOPLE[ui.portId][ui.person || 0]
}
function selectPerson(i) {
  const ui = state.ui
  const list = PEOPLE[ui.portId]
  ui.person = (i + list.length) % list.length
  ui.sel = 0
  const p = list[ui.person]
  meet(p)
  say(p.role === 'owner' ? GREETINGS[ui.portId][Math.min(2, repLevel(ui.portId))] : p.greet)
  sfx.click()
}
function personChat(p) {
  const ui = state.ui
  const line = p.chat[ui.chatIdx++ % p.chat.length]
  say(line)
  if (!ui.talked) { ui.talked = true; addRep(ui.portId, 1) }
  sfx.click()
}
function nearestMonsterInfo() {
  let best = null
  for (const m of state.monsters) {
    if (m.dead) continue
    const d = Math.hypot(m.x - state.boat.x, m.y - state.boat.y)
    if (!best || d < best.d) best = { m, d }
  }
  return best
}
function talkOptions(port) {
  const p = currentPerson()
  if (p.role === 'owner') return ownerOptions(port)
  if (p.role === 'clerk') return [
    { label: '오늘의 추천 상품 묻기', enabled: true },
    { label: '다른 항구 시세 묻기', enabled: true },
    { label: '잡담하기', enabled: true },
  ]
  if (p.role === 'sailor') return [
    { label: '근처 바다 괴물 소식 듣기', enabled: true },
    { label: '싸움 요령 배우기', enabled: true },
    { label: '잡담하기', enabled: true },
  ]
  const b = state.bounty
  let opt
  if (b && b.giverId === p.id) opt = { label: b.got >= b.need ? `의뢰 보고하기 (+${b.reward}G)` : `진행 중: ${BOUNTY_KIND[b.kind]} ${b.got}/${b.need}`, enabled: true }
  else if (b) opt = { label: `다른 퇴치 의뢰 진행 중 (${personById(b.giverId).name})`, enabled: true }
  else {
    const o = bountyFor(p, state.bountyDone[p.id] || 0)
    opt = { label: `퇴치 의뢰 받기: ${BOUNTY_KIND[o.kind]} ${o.need}마리 (+${o.reward}G)`, enabled: true }
  }
  return [opt, { label: '사연 듣기', enabled: true }, { label: '잡담하기', enabled: true }]
}
function talkAction(i) {
  const port = portById(state.ui.portId)
  const p = currentPerson()
  if (p.role === 'owner') return ownerAction(i)
  if (i === 2) return personChat(p)
  if (p.role === 'clerk') {
    if (i === 0) {
      // 여기서 가장 싼 상품과, 그걸 가장 비싸게 사 주는 항구
      let best = null
      for (const g of GOODS) {
        const here = buyPrice(port.id, g.id)
        for (const o of PORTS) {
          if (o.id === port.id) continue
          const gain = sellPrice(o.id, g.id) - here
          if (!best || gain > best.gain) best = { g, here, o, gain }
        }
      }
      recordKnown(best.o.id)
      if (best.gain > 0) say(`오늘은 ${best.g.id}이(가) 좋아요! 여기서 ${best.here}골드인데, ${best.o.name}에서는 개당 ${best.gain}골드쯤 더 받을 수 있어요.`)
      else say('오늘은 딱히 남는 물건이 없네요… 시세가 돌아올 때까지 조금 기다려 보세요.')
      sfx.coin()
    } else {
      const others = PORTS.filter((o) => o.id !== port.id)
      const o = others[Math.floor(Math.random() * others.length)]
      recordKnown(o.id)
      const top = [...GOODS].sort((a, b) => state.market[o.id][b.id] / b.base - state.market[o.id][a.id] / a.base)[0]
      say(`${o.name} 장부를 보니… ${top.id}이(가) ${Math.round(state.market[o.id][top.id])}골드로 제일 비싸게 팔리고 있어요. (시세를 장부에 적어 뒀어요)`)
      sfx.click()
    }
    return
  }
  if (p.role === 'sailor') {
    if (i === 0) {
      const n = nearestMonsterInfo()
      if (!n) say('지금은 바다가 조용해. 그래도 방심은 금물이야.')
      else {
        const name = { serpent: '바다뱀', kraken: '대왕문어', leviathan: '심해왕 레비아' }[n.m.kind]
        say(`${dirText(n.m.x - state.boat.x, n.m.y - state.boat.y)}쪽 ${Math.round(n.d)}m 바다에서 ${name}을(를) 봤다는 얘기가 있어. ${n.m.kind === 'kraken' ? '먹물을 조심해!' : n.m.kind === 'serpent' ? '빠르니까 사거리에 들어오면 바로 쏴!' : '단단히 준비하고 가!'}`)
      }
    } else {
      const tips = [
        'Space를 누르면 가장 가까운 괴물을 자동으로 노려서 쏴. 사거리 안에만 있으면 돼.',
        '작살(F)로 맞히면 괴물이 느려져. 그다음 대포로 마무리하는 게 정석이지.',
        '불리하면 Shift 부스터! 항구 근처까지 도망치면 괴물은 못 따라와.',
        '무기고에서 장전 속도를 올리면 포격이 훨씬 편해져.',
      ]
      say(tips[state.ui.chatIdx++ % tips.length])
    }
    sfx.click()
    return
  }
  // client
  if (i === 1) {
    say(p.bounty.story)
    sfx.click()
    return
  }
  const b = state.bounty
  if (b && b.giverId === p.id) {
    if (b.got >= b.need) {
      state.gold += b.reward
      state.bountyDone[p.id] = (state.bountyDone[p.id] || 0) + 1
      state.bounty = null
      addRep(port.id, 3)
      say(`정말 고마워요! 약속한 ${b.reward}골드예요. 덕분에 바다가 조금 더 평화로워졌어요.`)
      showToast(`퇴치 의뢰 완료! +${b.reward} 골드`)
      sfx.fanfare()
    } else {
      say(`아직 ${BOUNTY_KIND[b.kind]} ${b.need - b.got}마리가 남았어요. 조심하세요!`)
      sfx.click()
    }
  } else if (b) {
    say(`먼저 ${personById(b.giverId).name}의 의뢰부터 끝내 주세요. 한 번에 하나씩이요.`)
    sfx.bad()
  } else {
    const o = bountyFor(p, state.bountyDone[p.id] || 0)
    state.bounty = { ...o, got: 0, portId: port.id }
    say(`고마워요! ${BOUNTY_KIND[o.kind]} ${o.need}마리를 퇴치하고 저에게 돌아와 주세요. 보수는 ${o.reward}골드예요.`)
    showToast(`📜 퇴치 의뢰: ${BOUNTY_KIND[o.kind]} ${o.need}마리`)
    sfx.pickup()
  }
}

// 선체가 0이 되면 가까운 항구로 예인된다: 화물과 골드 일부를 잃는다.
function sinkAndTow() {
  let near = PORTS[0]
  for (const p of PORTS) {
    if (Math.hypot(p.x - state.boat.x, p.y - state.boat.y) < Math.hypot(near.x - state.boat.x, near.y - state.boat.y)) near = p
  }
  state.boat.x = near.x
  state.boat.y = near.y + 30
  state.hull = maxHull() * 0.3
  state.hold = {}
  const fee = Math.floor(state.gold * 0.2)
  state.gold -= fee
  state.dockedPortId = null
  state.wake.length = 0
  state.eshots = []
  state.shots = []
  for (const m of state.monsters) if (m.mode === 'chase') m.mode = 'return'
  sfx.lose()
  showToast(`배가 침몰 직전! ${near.name}로 예인됐다 (화물 손실, 예인료 -${fee}G)`)
}

// 정박 감지: 항구 반경에 들어서면 안내가 뜨고, E(또는 클릭)로 메뉴를 연다.
// (홈 항구가 코스 위에 있어서, 지나갈 때마다 메뉴가 레이스를 끊지 않도록 자동으로 열지는 않는다.)
function updateDock() {
  let here = null
  for (const port of PORTS) {
    if (Math.hypot(state.boat.x - port.x, state.boat.y - port.y) < DOCK_RADIUS) {
      here = port
      break
    }
  }
  const hereId = here ? here.id : null
  if (hereId === state.dockedPortId) return
  state.dockedPortId = hereId
  if (here) {
    sfx.click()
    showToast(`${here.name} 정박 — E 키로 항구 메뉴 (시장·대화·정비)`)
  }
}

function worldToScreen(x, y) {
  return { x: canvas.width / 2 + (x - state.boat.x), y: canvas.height / 2 + (y - state.boat.y) }
}

// 월드 좌표 칸마다 같은 난수를 돌려주는 해시 (배가 움직여도 물결 무늬가 바다에 고정돼 보이게)
function hash2(ix, iy, k = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(k, 2147483647)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function drawSea() {
  const W = canvas.width
  const H = canvas.height
  const t = state.elapsed
  const bx = state.boat.x
  const by = state.boat.y
  // 바탕: 대각선으로 깊이가 달라지는 그라데이션
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#2b7fb4')
  g.addColorStop(0.5, '#1e6694')
  g.addColorStop(1, '#154e79')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // 큰 빛무늬: 천천히 일렁이는 밝은 얼룩 (월드에 고정)
  const C = 240
  for (let ix = Math.floor((bx - W / 2) / C) - 1; ix <= Math.floor((bx + W / 2) / C) + 1; ix++) {
    for (let iy = Math.floor((by - H / 2) / C) - 1; iy <= Math.floor((by + H / 2) / C) + 1; iy++) {
      const r1 = hash2(ix, iy, 1)
      const r2 = hash2(ix, iy, 2)
      const p = worldToScreen(ix * C + r1 * C + Math.sin(t * 0.25 + r2 * 6) * 24, iy * C + r2 * C + Math.cos(t * 0.21 + r1 * 6) * 24)
      const rad = 90 + r1 * 80
      const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad)
      gr.addColorStop(0, `rgba(150,225,255,${0.09 + 0.04 * Math.sin(t * 0.6 + r2 * 9)})`)
      gr.addColorStop(1, 'rgba(150,225,255,0)')
      ctx.fillStyle = gr
      ctx.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2)
    }
  }
  // 물결 줄무늬: 짧은 곡선들이 위아래로 출렁인다
  const cell = 78
  ctx.lineCap = 'round'
  ctx.lineWidth = 2
  for (let ix = Math.floor((bx - W / 2) / cell) - 1; ix <= Math.floor((bx + W / 2) / cell) + 1; ix++) {
    for (let iy = Math.floor((by - H / 2) / cell) - 1; iy <= Math.floor((by + H / 2) / cell) + 1; iy++) {
      const h = hash2(ix, iy, 3)
      if (h < 0.4) continue
      const p = worldToScreen(ix * cell + hash2(ix, iy, 4) * cell, iy * cell + hash2(ix, iy, 5) * cell)
      const ph = t * 0.9 + h * 12
      const len = 10 + h * 14
      ctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.09 * Math.sin(ph)})`
      ctx.beginPath()
      ctx.moveTo(p.x - len, p.y + Math.sin(ph) * 1.5)
      ctx.quadraticCurveTo(p.x, p.y - 5 - 3 * Math.sin(ph), p.x + len, p.y + Math.sin(ph + 1) * 1.5)
      ctx.stroke()
    }
  }
  // 햇빛 반짝임: 가끔 번쩍이는 작은 십자
  const sc = 150
  for (let ix = Math.floor((bx - W / 2) / sc) - 1; ix <= Math.floor((bx + W / 2) / sc) + 1; ix++) {
    for (let iy = Math.floor((by - H / 2) / sc) - 1; iy <= Math.floor((by + H / 2) / sc) + 1; iy++) {
      const h = hash2(ix, iy, 6)
      if (h < 0.55) continue
      const tw = Math.sin(t * 2.4 + h * 40)
      if (tw < 0.55) continue
      const p = worldToScreen(ix * sc + hash2(ix, iy, 7) * sc, iy * sc + hash2(ix, iy, 8) * sc)
      const a = (tw - 0.55) / 0.45
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * a})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(p.x - 4 * a, p.y); ctx.lineTo(p.x + 4 * a, p.y)
      ctx.moveTo(p.x, p.y - 4 * a); ctx.lineTo(p.x, p.y + 4 * a)
      ctx.stroke()
    }
  }
  ctx.lineWidth = 2
}

function drawIslands() {
  const t = state.elapsed
  const vis = []
  for (const isl of ISLANDS) {
    const p = worldToScreen(isl.x, isl.y)
    const R = isl.r * 1.5
    if (p.x < -R || p.x > canvas.width + R || p.y < -R || p.y > canvas.height + R) continue
    vis.push([isl, p])
  }
  // 1) 얕은 바다 (모든 섬 아래에 먼저)
  for (const [isl, p] of vis) {
    const R = isl.r * 1.5
    const gr = ctx.createRadialGradient(p.x, p.y, isl.r * 0.9, p.x, p.y, R)
    gr.addColorStop(0, 'rgba(120,235,215,0.62)')
    gr.addColorStop(0.6, 'rgba(110,215,230,0.28)')
    gr.addColorStop(1, 'rgba(110,215,230,0)')
    ctx.fillStyle = gr
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill()
  }
  // 2) 섬 본체
  for (const [isl, p] of vis) {
    const seed = Math.round(isl.x * 7 + isl.y * 13)
    // 파도 거품 (밀려왔다 빠진다)
    const foam = 0.5 + 0.5 * Math.sin(t * 1.4 + seed)
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.3 * foam})`
    ctx.lineWidth = 3 + 2 * foam
    ctx.beginPath(); ctx.arc(p.x, p.y, isl.r * (1.03 + 0.05 * foam), 0, TAU); ctx.stroke()
    // 모래 해변
    ctx.fillStyle = '#ecdca4'
    ctx.beginPath(); ctx.arc(p.x, p.y, isl.r, 0, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(160,130,70,0.5)'
    ctx.lineWidth = 2
    ctx.stroke()
    // 풀밭
    const gg = ctx.createRadialGradient(p.x - isl.r * 0.25, p.y - isl.r * 0.3, isl.r * 0.1, p.x, p.y, isl.r * 0.9)
    gg.addColorStop(0, '#6dbb5e')
    gg.addColorStop(1, '#3f8f4f')
    ctx.fillStyle = gg
    ctx.beginPath(); ctx.arc(p.x, p.y, isl.r * 0.88, 0, TAU); ctx.fill()
    // 숲: 섬마다 고정된 위치에 나무 덩어리
    const n = Math.max(4, Math.round(isl.r / 9))
    for (let i = 0; i < n; i++) {
      const a = hash2(seed, i, 11) * TAU
      const d = Math.sqrt(hash2(seed, i, 12)) * isl.r * 0.68
      const x = p.x + Math.cos(a) * d
      const y = p.y + Math.sin(a) * d
      const rr = 5 + hash2(seed, i, 13) * 6
      ctx.fillStyle = 'rgba(0,0,0,0.18)'
      ctx.beginPath(); ctx.arc(x + 2, y + 3, rr, 0, TAU); ctx.fill()
      ctx.fillStyle = hash2(seed, i, 14) > 0.5 ? '#2c7a3a' : '#38904a'
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill()
      ctx.fillStyle = 'rgba(190,240,150,0.35)'
      ctx.beginPath(); ctx.arc(x - rr * 0.3, y - rr * 0.35, rr * 0.45, 0, TAU); ctx.fill()
    }
    // 중앙의 바위산
    ctx.fillStyle = '#8b8577'
    ctx.beginPath()
    ctx.moveTo(p.x, p.y - isl.r * 0.42)
    ctx.lineTo(p.x - isl.r * 0.2, p.y - isl.r * 0.05)
    ctx.lineTo(p.x + isl.r * 0.22, p.y - isl.r * 0.02)
    ctx.closePath(); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.moveTo(p.x, p.y - isl.r * 0.42)
    ctx.lineTo(p.x - isl.r * 0.07, p.y - isl.r * 0.26)
    ctx.lineTo(p.x + isl.r * 0.08, p.y - isl.r * 0.25)
    ctx.closePath(); ctx.fill()
  }
}

// ───────────────────────── 항구 메뉴 UI ─────────────────────────
const mouse = { x: -1, y: -1 }
let hits = [] // 이번 프레임에 그려진 클릭 영역 { x, y, w, h, fn }

function canvasPos(e) {
  const r = canvas.getBoundingClientRect()
  return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height }
}
window.addEventListener('pointermove', (e) => Object.assign(mouse, canvasPos(e)))

const TABS = [
  { id: 'market', label: '시장', icon: '⚖️', rows: GOODS.length },
  { id: 'talk', label: '대화', icon: '💬', rows: 3 },
  { id: 'yard', label: '정비', icon: '🔧', rows: 1 + 1 + UPGRADES.length },
  { id: 'arms', label: '무기고', icon: '⚔️', rows: WEAPON_UPGRADES.length + 1 },
  { id: 'book', label: '도감', icon: '📖', rows: 1 },
  { id: 'fleet', label: '선단', icon: '🚢', rows: SHIPS.length + CREW.length },
]
function rowCount(tab) {
  return tab === 'market' ? GOODS.length : tab === 'talk' ? 3 : tab === 'arms' ? WEAPON_UPGRADES.length + 1 : tab === 'book' ? 1 : tab === 'fleet' ? SHIPS.length + CREW.length : 2 + UPGRADES.length
}
// 선단: 배 사기·갈아타기, 선원 고용·해고
function fleetAction(i) {
  if (i < SHIPS.length) {
    const sh = SHIPS[i]
    if (state.ship === sh.id) return fail('이미 타고 있는 배다')
    if (!state.ships.includes(sh.id)) {
      if (state.gold < sh.price) return fail(`골드가 부족하다 (${sh.price}G)`)
      state.gold -= sh.price
      state.ships.push(sh.id)
      sfx.fanfare()
    } else sfx.build()
    const ratio = state.hull / maxHull()
    state.ship = sh.id
    state.guns = sh.guns
    state.hull = Math.max(1, Math.round(maxHull() * ratio))
    if (holdCount() > holdCap()) showToast('⚠ 화물이 화물칸보다 많다! 팔거나 큰 배로 바꾸자')
    showToast(`${sh.icon} ${sh.name}에 올라탔다!`)
    return
  }
  const c = CREW[i - SHIPS.length]
  if (state.crew[c.id]) {
    delete state.crew[c.id]
    showToast(`${c.name}를 내보냈다`)
    return
  }
  if (state.gold < c.hire) return fail(`골드가 부족하다 (고용비 ${c.hire}G)`)
  state.gold -= c.hire
  state.crew[c.id] = true
  sfx.fanfare()
  showToast(`${c.icon} ${c.name} 고용! (하루마다 월급 ${c.wage}G)`)
}
function activate(ui) {
  if (ui.tab === 'fleet') return fleetAction(ui.sel)
  if (ui.tab === 'market') buyGood(GOODS[ui.sel].id)
  else if (ui.tab === 'talk') talkAction(ui.sel)
  else if (ui.tab === 'arms') armsAction(ui.sel)
  else if (ui.tab === 'book') return
  else yardAction(ui.sel)
}
function armsAction(i) {
  if (i === WEAPON_UPGRADES.length) {
    if (state.harpoons >= HARPOON.max) return fail(`작살은 ${HARPOON.max}개까지 실을 수 있다`)
    if (state.gold < HARPOON.price) return fail('골드가 부족하다')
    state.gold -= HARPOON.price
    state.harpoons++
    sfx.build()
    showToast(`작살 구매! (${state.harpoons}/${HARPOON.max})`)
    return
  }
  const up = WEAPON_UPGRADES[i]
  const lv = state.upgrades[up.id] || 0
  if (lv >= up.max) return fail('이미 최대 강화다')
  const cost = up.costs[lv]
  if (state.gold < cost) return fail('골드가 부족하다')
  state.gold -= cost
  state.upgrades[up.id] = lv + 1
  sfx.fanfare()
  showToast(`${up.name} Lv.${lv + 1} 완료!`)
}
function handleMenuKey(e, key) {
  const ui = state.ui
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab', ' ', 'enter'].includes(key)) e.preventDefault()
  if (e.repeat && key !== 'arrowup' && key !== 'arrowdown') return
  if (key === 'escape' || key === 'e') return closePort()
  if (key === '1') return setTab('market')
  if (key === '2') return setTab('talk')
  if (key === '3') return setTab('yard')
  if (key === '4') return setTab('arms')
  if (key === '5') return setTab('book')
  if (key === '6') return setTab('fleet')
  if (key === 'tab' || key === 'arrowright' || key === 'arrowleft') {
    const i = TABS.findIndex((t) => t.id === ui.tab)
    const d = key === 'arrowleft' ? -1 : 1
    return setTab(TABS[(i + d + TABS.length) % TABS.length].id)
  }
  if (ui.tab === 'talk' && (key === 'a' || key === 'd' || key === 'q')) return selectPerson((ui.person || 0) + (key === 'a' ? -1 : 1))
  const n = rowCount(ui.tab)
  if (key === 'arrowup') ui.sel = (ui.sel + n - 1) % n
  else if (key === 'arrowdown') ui.sel = (ui.sel + 1) % n
  else if (key === 'enter' || key === ' ') activate(ui)
  else if (ui.tab === 'market') {
    if (key === 'b') buyGood(GOODS[ui.sel].id)
    else if (key === 's') sellGood(GOODS[ui.sel].id)
    else if (key === 'x') sellGood(GOODS[ui.sel].id, true)
  }
}

function uiBtn(x, y, w, h, label, onClick, { enabled = true, color = '#2f6f9f', font = 'bold 14px sans-serif', align = 'center' } = {}) {
  const hover = enabled && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h
  ctx.fillStyle = !enabled ? 'rgba(255,255,255,0.08)' : hover ? '#4d9fd6' : color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 8)
  ctx.fill()
  ctx.fillStyle = enabled ? '#fff' : 'rgba(255,255,255,0.4)'
  ctx.font = font
  ctx.textBaseline = 'middle'
  ctx.textAlign = align
  ctx.fillText(label, align === 'center' ? x + w / 2 : x + 14, y + h / 2 + 1)
  if (enabled) hits.push({ x, y, w, h, fn: onClick })
}
function wrapText(text, maxW, font) {
  ctx.font = font
  const lines = []
  let line = ''
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch.trimStart() } else line += ch
  }
  if (line) lines.push(line)
  return lines
}
// 초상화 그림 (public/portraits/<id>.webp). 목록에 있는 것만 불러온다.
const portraitImgs = {}
for (const id of PORTRAIT_FILES) {
  const img = new Image()
  img.src = `portraits/${id}.webp`
  portraitImgs[id] = img
}
function portraitReady(id) {
  const img = portraitImgs[id]
  return img && img.complete && img.naturalWidth > 0 ? img : null
}
// 그림을 상자에 꽉 채워(위쪽 기준으로 잘라) 그린다
function drawPortrait(person, x, y, w, h, t, radius = 12) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.clip()
  const bg = ctx.createLinearGradient(0, y, 0, y + h)
  bg.addColorStop(0, '#2a5478')
  bg.addColorStop(1, '#14304a')
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  const img = portraitReady(person.id)
  if (img) {
    const sc = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * sc
    const dh = img.naturalHeight * sc
    ctx.drawImage(img, x + (w - dw) / 2, y + Math.min(0, (h - dh) * 0.15), dw, dh)
  } else {
    const k = Math.min(w, h) / 220
    ctx.translate(x + w / 2, y + h * 0.45)
    ctx.scale(k * 1.15, k * 1.15)
    drawNpc(0, 0, person.look, t)
  }
  ctx.restore()
}

function drawNpc(cx, cy, look, t) {
  const bob = Math.sin(t * 2) * 1.5
  const coat = look.coat || look.hat || '#4a5a7a'
  ctx.save()
  ctx.translate(cx, cy + bob)
  if (look.long) {
    ctx.fillStyle = look.hair // 등 뒤로 내려오는 긴 머리
    ctx.beginPath()
    ctx.roundRect(-40, -20, 80, 90, [30, 30, 16, 16])
    ctx.fill()
  }
  ctx.fillStyle = coat // 몸(외투)
  ctx.beginPath()
  ctx.roundRect(-42, 38, 84, 70, [26, 26, 6, 6])
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillRect(-6, 42, 12, 40)
  ctx.fillStyle = look.skin // 얼굴
  ctx.beginPath()
  ctx.arc(0, 0, 36, 0, TAU)
  ctx.fill()
  ctx.fillStyle = look.hair // 머리
  ctx.beginPath()
  ctx.arc(0, -4, 37, Math.PI * 1.02, Math.PI * 1.98)
  ctx.fill()
  if (look.beard) {
    ctx.beginPath()
    ctx.ellipse(0, 24, 20, 11, 0, 0, Math.PI)
    ctx.fill()
  }
  if (look.hat) {
    ctx.fillStyle = look.hat // 모자
    ctx.beginPath()
    ctx.ellipse(0, -22, 46, 9, 0, 0, TAU)
    ctx.fill()
    ctx.beginPath()
    ctx.roundRect(-28, -48, 56, 28, [14, 14, 2, 2])
    ctx.fill()
  }
  ctx.fillStyle = '#2b1a10' // 눈
  const blink = Math.sin(t * 0.9) > 0.97 ? 1 : 5
  ctx.fillRect(-16, -4, 8, blink)
  ctx.fillRect(8, -4, 8, blink)
  if (look.glasses) {
    ctx.strokeStyle = '#3a3a3a'
    ctx.lineWidth = 2
    ctx.strokeRect(-19, -8, 14, 12)
    ctx.strokeRect(5, -8, 14, 12)
    ctx.beginPath()
    ctx.moveTo(-5, -2)
    ctx.lineTo(5, -2)
    ctx.stroke()
  }
  ctx.fillStyle = '#b04a3a'
  ctx.fillRect(-7, 12, 14, 3)
  ctx.restore()
}
function hullBar(x, y, w, h) {
  const frac = Math.max(0, Math.min(1, state.hull / maxHull()))
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = frac > 0.5 ? '#5cff8f' : frac > 0.3 ? '#ffb84d' : '#ff5c5c'
  ctx.fillRect(x, y, w * frac, h)
}

function drawPortMenu() {
  const ui = state.ui
  const port = portById(ui.portId)
  const t = nowSec()
  const W = canvas.width
  ctx.fillStyle = 'rgba(4,12,24,0.6)'
  ctx.fillRect(0, 0, W, canvas.height)

  const PX = 50, PY = 56, PW = 800, PH = 500
  ctx.fillStyle = '#10243a'
  ctx.beginPath()
  ctx.roundRect(PX, PY, PW, PH, 14)
  ctx.fill()
  ctx.strokeStyle = '#2f5f8a'
  ctx.lineWidth = 2
  ctx.stroke()

  // 헤더
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffd23f'
  ctx.font = 'bold 22px sans-serif'
  ctx.fillText(`⚓ ${port.name}`, PX + 20, PY + 28)
  ctx.font = '14px sans-serif'
  ctx.fillStyle = '#ffd23f'
  ctx.fillText(`💰 ${state.gold} 골드`, PX + 200, PY + 28)
  ctx.fillStyle = holdCount() >= holdCap() ? '#ff9a5c' : '#cfe8ff'
  ctx.fillText(`📦 화물 ${holdCount()}/${holdCap()}`, PX + 330, PY + 28)
  ctx.fillStyle = '#cfe8ff'
  ctx.fillText('🛠 선체', PX + 450, PY + 28)
  hullBar(PX + 506, PY + 21, 90, 14)
  ctx.fillStyle = '#cfe8ff'
  ctx.fillText(`${Math.ceil(state.hull)}/${maxHull()}`, PX + 604, PY + 28)
  uiBtn(PX + PW - 110, PY + 10, 96, 36, '출항 (E)', closePort, { color: '#b5532f' })

  // 탭
  const ty = PY + 62
  TABS.forEach((tab, i) => {
    const active = ui.tab === tab.id
    const x = PX + 20 + i * 90
    ctx.fillStyle = active ? (tab.id === 'arms' ? '#9a3f3f' : tab.id === 'book' ? '#7a5a2a' : tab.id === 'fleet' ? '#2f7a6a' : '#2f6f9f') : 'rgba(255,255,255,0.07)'
    ctx.beginPath()
    ctx.roundRect(x, ty, 86, 38, [10, 10, 0, 0])
    ctx.fill()
    ctx.fillStyle = active ? '#fff' : 'rgba(255,255,255,0.65)'
    ctx.font = 'bold 13px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`${tab.icon} ${tab.label} ${i + 1}`, x + 43, ty + 20)
    hits.push({ x, y: ty, w: 86, h: 38, fn: () => setTab(tab.id) })
  })
  ctx.fillStyle = '#2f6f9f'
  ctx.fillRect(PX + 20, ty + 38, PW - 40, 3)
  // 저장/불러오기 (탭 줄 오른쪽)
  uiBtn(PX + PW - 232, ty + 3, 104, 32, '💾 저장하기', () => { state.phase === 'racing' && saveGame(true) }, { color: '#2f6f9f', font: 'bold 13px sans-serif' })
  uiBtn(PX + PW - 120, ty + 3, 100, 32, '📂 불러오기', () => { if (!hasSave()) return fail('저장된 항해가 없어요'); loadGame() }, { enabled: hasSave(), color: '#5a4fb5', font: 'bold 13px sans-serif' })

  const cy = ty + 56
  if (ui.tab === 'market') drawMarketTab(port, ui, PX, cy, PW)
  else if (ui.tab === 'talk') drawTalkTab(port, ui, PX, cy, PW, t)
  else if (ui.tab === 'arms') drawArmsTab(port, ui, PX, cy, PW)
  else if (ui.tab === 'book') drawBookTab(PX, cy, PW, t)
  else if (ui.tab === 'fleet') drawFleetTab(ui, PX, cy, PW)
  else drawYardTab(port, ui, PX, cy, PW)

  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '12px sans-serif'
  const hint = ui.tab === 'market' ? '↑↓ 선택 · B/Enter 사기 · S 팔기 · X 모두 팔기 · 1~6 탭 · E/Esc 출항'
    : ui.tab === 'talk' ? 'A/D 또는 클릭으로 대화 상대 바꾸기 · ↑↓ 선택 · Enter 고르기 · 1~6 탭 · E/Esc 출항'
    : ui.tab === 'arms' ? '↑↓ 선택 · Enter 강화/구매 · 1~6 탭 · E/Esc 출항'
    : ui.tab === 'fleet' ? '↑↓ 선택 · Enter 배 사기/갈아타기 · 선원 고용/내보내기 · 1~6 탭 · E/Esc 출항'
    : ui.tab === 'book' ? `만난 사람 ${Object.keys(state.met).length}/${PORTS.reduce((a, p) => a + PEOPLE[p.id].length, 0)} · 각 항구 대화 탭에서 이야기하면 등록돼요 · 1~6 탭 · E/Esc 출항`
    : '↑↓ 선택 · Enter 수리/강화 · 1~6 탭 · E/Esc 출항'
  ctx.fillText(hint, PX + PW / 2, PY + PH - 14)
}

function drawMarketTab(port, ui, PX, y0, PW) {
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '12px sans-serif'
  ctx.fillText('상품', PX + 80, y0 - 8)
  ctx.fillText('매입가 / 매도가', PX + 190, y0 - 8)
  ctx.fillText('시세', PX + 340, y0 - 8)
  ctx.fillText('보유', PX + 420, y0 - 8)
  ctx.fillText('다른 항구 최고 매도가(아는 범위)', PX + 470, y0 - 8)
  const rowH = 54
  GOODS.forEach((g, i) => {
    const y = y0 + 6 + i * rowH
    const sel = ui.sel === i
    ctx.fillStyle = sel ? 'rgba(77,159,214,0.28)' : i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'
    ctx.beginPath()
    ctx.roundRect(PX + 20, y, PW - 40, rowH - 6, 8)
    ctx.fill()
    hits.push({ x: PX + 20, y, w: 480, h: rowH - 6, fn: () => { ui.sel = i } })
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = '26px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(g.icon, PX + 34, y + 24)
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText(g.id, PX + 80, y + 24)
    const buy = buyPrice(port.id, g.id)
    const sell = sellPrice(port.id, g.id)
    ctx.font = '15px sans-serif'
    ctx.fillStyle = '#ffd23f'
    ctx.fillText(`${buy} / ${sell}`, PX + 190, y + 24)
    const ratio = state.market[port.id][g.id] / (g.base * port.mult[g.id])
    const base = g.base
    const cheap = state.market[port.id][g.id] < base * 0.9
    const dear = state.market[port.id][g.id] > base * 1.1
    ctx.font = 'bold 13px sans-serif'
    ctx.fillStyle = cheap ? '#5cff8f' : dear ? '#ff8a6a' : '#cfe8ff'
    ctx.fillText(cheap ? '▼ 저렴' : dear ? '▲ 비쌈' : '● 보통', PX + 340, y + 24)
    void ratio
    ctx.font = '15px sans-serif'
    ctx.fillStyle = (state.hold[g.id] || 0) > 0 ? '#fff' : 'rgba(255,255,255,0.4)'
    ctx.fillText(`${state.hold[g.id] || 0}개`, PX + 420, y + 24)
    // 다른 항구 최고가
    let best = null
    for (const o of PORTS) {
      if (o.id === port.id) continue
      const kp = state.known[o.id] && state.known[o.id][g.id]
      if (kp && (!best || kp > best.price)) best = { o, price: kp }
    }
    ctx.font = '13px sans-serif'
    if (best) {
      ctx.fillStyle = best.price > sell ? '#5cff8f' : 'rgba(255,255,255,0.6)'
      ctx.fillText(`${best.o.name} ${best.price}`, PX + 470, y + 24)
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fillText('? (아직 모름)', PX + 470, y + 24)
    }
    const canBuy = holdCount() < holdCap() && state.gold >= buy
    uiBtn(PX + 626, y + 6, 72, 34, '사기', () => { ui.sel = i; buyGood(g.id) }, { enabled: canBuy, color: '#2f8f5f' })
    uiBtn(PX + 706, y + 6, 72, 34, '팔기', () => { ui.sel = i; sellGood(g.id) }, { enabled: (state.hold[g.id] || 0) > 0, color: '#9f5f2f' })
  })
  ctx.textAlign = 'left'
  ctx.font = '13px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.textBaseline = 'middle'
  const lv = repLevel(port.id)
  ctx.fillText(`친밀도 ${'♥'.repeat(lv)}${'♡'.repeat(3 - lv)} — 친해질수록 싸게 사고 비싸게 팔아요. 거래하면 시세가 움직입니다.`, PX + 24, y0 + 6 + GOODS.length * rowH + 12)
  if (state.contract) {
    ctx.fillStyle = '#5cc9ff'
    ctx.fillText(`📜 의뢰: ${contractLabel(state.contract)}`, PX + 24, y0 + 6 + GOODS.length * rowH + 34)
  }
}

function drawTalkTab(port, ui, PX, y0, PW, t) {
  const people = PEOPLE[port.id]
  const me = currentPerson()
  // 위: 대화 상대 고르기 카드
  const cw = (PW - 40 - 3 * 10) / 4
  people.forEach((p, i) => {
    const x = PX + 20 + i * (cw + 10)
    const y = y0 - 8
    const on = i === (ui.person || 0)
    ctx.fillStyle = on ? 'rgba(255,210,63,0.22)' : 'rgba(255,255,255,0.06)'
    ctx.beginPath()
    ctx.roundRect(x, y, cw, 58, 10)
    ctx.fill()
    if (on) {
      ctx.strokeStyle = '#ffd23f'
      ctx.lineWidth = 2
      ctx.stroke()
    }
    drawPortrait(p, x + 6, y + 5, 48, 48, t, 8)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 15px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(p.name, x + 62, y + 20)
    ctx.font = '12px sans-serif'
    ctx.fillStyle = on ? '#ffe9a8' : '#a8c4e0'
    ctx.fillText(`${ROLE_LABEL[p.role]} · ${p.title}`, x + 62, y + 40)
    const b = state.bounty
    if (p.role === 'client' && ((b && b.giverId === p.id && b.got >= b.need) || !b)) {
      ctx.fillStyle = '#ffd23f'
      ctx.font = 'bold 16px sans-serif'
      ctx.fillText('!', x + cw - 16, y + 14 + Math.sin(t * 5) * 2)
    }
    hits.push({ x, y, w: cw, h: 58, fn: () => selectPerson(i) })
  })

  const y1 = y0 + 62
  // 왼쪽: 지금 대화하는 사람의 큰 그림
  drawPortrait(me, PX + 20, y1, 200, 230, t)
  ctx.fillStyle = 'rgba(6,16,32,0.72)'
  ctx.beginPath()
  ctx.roundRect(PX + 20, y1 + 230 - 50, 200, 50, [0, 0, 12, 12])
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillText(me.name, PX + 120, y1 + 196)
  ctx.font = '12px sans-serif'
  ctx.fillStyle = '#cfe8ff'
  const lv = repLevel(port.id)
  ctx.fillText(`${me.title}  ${'♥'.repeat(lv)}${'♡'.repeat(3 - lv)}`, PX + 120, y1 + 218)

  // 말풍선
  const bx = PX + 238, bw = PW - 258
  ctx.fillStyle = 'rgba(255,255,255,0.94)'
  ctx.beginPath()
  ctx.roundRect(bx, y1, bw, 92, 12)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(bx, y1 + 30)
  ctx.lineTo(bx - 12, y1 + 40)
  ctx.lineTo(bx, y1 + 50)
  ctx.fill()
  const shown = Math.floor((nowSec() - ui.sayAt) * 45)
  const lines = wrapText(ui.say, bw - 32, '15px sans-serif')
  ctx.fillStyle = '#1b2433'
  ctx.font = '15px sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  let left = shown
  lines.slice(0, 3).forEach((ln, i) => {
    if (left <= 0) return
    ctx.fillText(ln.slice(0, left), bx + 16, y1 + 12 + i * 24)
    left -= ln.length
  })

  // 선택지
  const opts = talkOptions(port)
  opts.forEach((o, i) => {
    const y = y1 + 104 + i * 44
    const sel = ui.sel === i
    uiBtn(bx, y, bw, 38, `${i + 1}. ${o.label}`, () => { ui.sel = i; talkAction(i) }, {
      enabled: o.enabled, color: sel ? '#3d82b8' : '#25496b', font: '14px sans-serif', align: 'left',
    })
    if (sel) {
      ctx.strokeStyle = '#ffd23f'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(bx, y, bw, 38, 8)
      ctx.stroke()
    }
  })
}

function drawYardTab(port, ui, PX, y0, PW) {
  const rowH = 66
  const rows = [
    { icon: '🔧', name: '응급 수리', sub: '선체 +10', cost: repairCost(port.id, Math.min(10, Math.max(0, Math.ceil(maxHull() - state.hull)))), btn: '수리' },
    { icon: '🛠️', name: '전체 수리', sub: `선체 +${Math.max(0, Math.ceil(maxHull() - state.hull))}`, cost: repairCost(port.id, Math.max(0, Math.ceil(maxHull() - state.hull))), btn: '전부 수리' },
    ...UPGRADES.map((u) => {
      const lv = state.upgrades[u.id]
      return { icon: u.icon, name: `${u.name}  Lv.${lv}/${u.max}`, sub: lv >= u.max ? '최대 강화 완료' : u.desc(lv), cost: lv >= u.max ? null : u.costs[lv], btn: lv >= u.max ? 'MAX' : '강화', upgrade: u }
    }),
  ]
  rows.forEach((r, i) => {
    const y = y0 - 6 + i * rowH
    const sel = ui.sel === i
    ctx.fillStyle = sel ? 'rgba(77,159,214,0.28)' : i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'
    ctx.beginPath()
    ctx.roundRect(PX + 20, y, PW - 40, rowH - 8, 8)
    ctx.fill()
    hits.push({ x: PX + 20, y, w: 560, h: rowH - 8, fn: () => { ui.sel = i } })
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = '26px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(r.icon, PX + 34, y + 28)
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText(r.name, PX + 80, y + 20)
    ctx.font = '13px sans-serif'
    ctx.fillStyle = '#cfe8ff'
    ctx.fillText(r.sub, PX + 80, y + 42)
    if (r.upgrade) {
      const lv = state.upgrades[r.upgrade.id]
      for (let k = 0; k < r.upgrade.max; k++) {
        ctx.fillStyle = k < lv ? '#ffd23f' : 'rgba(255,255,255,0.18)'
        ctx.fillRect(PX + 330 + k * 22, y + 16, 18, 10)
      }
    }
    if (i < 2) {
      hullBar(PX + 330, y + 18, 120, 10)
      ctx.fillStyle = '#cfe8ff'
      ctx.font = '12px sans-serif'
      ctx.fillText(`${Math.ceil(state.hull)}/${maxHull()}`, PX + 460, y + 23)
    }
    const costTxt = r.cost == null ? '' : r.cost === 0 ? '-' : `${r.cost}G`
    ctx.font = 'bold 15px sans-serif'
    ctx.fillStyle = r.cost != null && state.gold >= r.cost ? '#ffd23f' : '#ff8a6a'
    ctx.textAlign = 'right'
    ctx.fillText(costTxt, PX + 640, y + 28)
    const enabled = i < 2 ? state.hull < maxHull() - 0.01 && state.gold > 0 : r.cost != null && state.gold >= r.cost
    uiBtn(PX + 660, y + 8, 110, 38, r.btn, () => { ui.sel = i; yardAction(i) }, { enabled, color: i < 2 ? '#2f8f5f' : '#7a4fb5' })
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '13px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  const lv = repLevel(port.id)
  ctx.fillText(`수리비 개당 ${Math.round(REPAIR_COST_PER_HP * (1 - 0.03 * lv) * 10) / 10}G (친밀도 할인 ${lv * 3}%) · 선체 30% 미만이면 배가 새서 느려지고, 0이 되면 침몰합니다.`, PX + 24, y0 - 6 + rows.length * rowH + 12)
}

function drawFleetTab(ui, PX, y0, PW) {
  const rowH = 46
  const rows = [
    ...SHIPS.map((sh) => {
      const own = state.ships.includes(sh.id)
      const on = state.ship === sh.id
      return { icon: sh.icon, name: `${sh.name}${on ? '  (지금 타는 배)' : ''}`, sub: `${sh.desc} · 대포 ${sh.guns}문`, cost: own ? null : sh.price, btn: on ? '탑승 중' : own ? '갈아타기' : '사기', enabled: !on && (own || state.gold >= sh.price), color: '#2f7a6a' }
    }),
    ...CREW.map((c) => {
      const hired = !!state.crew[c.id]
      return { icon: c.icon, name: `${c.name}${hired ? '  ✔ 고용 중' : ''}`, sub: `${c.desc} · 월급 하루 ${c.wage}G`, cost: hired ? null : c.hire, btn: hired ? '내보내기' : '고용', enabled: hired || state.gold >= c.hire, color: hired ? '#7a4a3a' : '#5a6fb5' }
    }),
  ]
  rows.forEach((r, i) => {
    const y = y0 - 8 + i * rowH + (i >= SHIPS.length ? 10 : 0)
    const sel = ui.sel === i
    ctx.fillStyle = sel ? 'rgba(77,159,214,0.28)' : i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'
    ctx.beginPath()
    ctx.roundRect(PX + 20, y, PW - 40, rowH - 6, 8)
    ctx.fill()
    hits.push({ x: PX + 20, y, w: 600, h: rowH - 6, fn: () => { ui.sel = i } })
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = '22px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(r.icon, PX + 32, y + 20)
    ctx.font = 'bold 15px sans-serif'
    ctx.fillText(r.name, PX + 70, y + 12)
    ctx.font = '12px sans-serif'
    ctx.fillStyle = '#cfe8ff'
    ctx.fillText(r.sub, PX + 70, y + 30)
    ctx.textAlign = 'right'
    ctx.font = 'bold 14px sans-serif'
    ctx.fillStyle = r.cost == null ? 'rgba(255,255,255,0.4)' : state.gold >= r.cost ? '#ffd23f' : '#ff8a6a'
    ctx.fillText(r.cost == null ? '' : `${r.cost}G`, PX + 650, y + 20)
    uiBtn(PX + 664, y + 4, 106, 32, r.btn, () => { ui.sel = i; fleetAction(i) }, { enabled: r.enabled, color: r.color, font: 'bold 13px sans-serif' })
  })
  ctx.textAlign = 'left'
  ctx.font = '12px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  const wages = CREW.filter((c) => state.crew[c.id]).reduce((a, c) => a + c.wage, 0)
  ctx.fillText(`선원 월급 합계: 하루(${DAY_LEN}초) ${wages}G · 돈이 모자라면 월급이 비싼 선원부터 떠나요`, PX + 24, y0 - 8 + rows.length * rowH + 18)
}

// 인물 도감: 만난 사람은 그림과 소개, 아직 못 만난 사람은 실루엣과 어느 항구에 있는지
function drawBookTab(PX, y0, PW, t) {
  const all = PORTS.flatMap((p) => PEOPLE[p.id].map((person) => ({ person, port: p })))
  const cw = (PW - 40 - 3 * 10) / 4
  const ch = all.length > 12 ? 82 : 116 // 사람이 많으면 카드를 낮게
  all.forEach(({ person, port }, i) => {
    const x = PX + 20 + (i % 4) * (cw + 10)
    const y = y0 - 8 + Math.floor(i / 4) * (ch + 6)
    const known = state.met[person.id]
    ctx.fillStyle = known ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.25)'
    ctx.beginPath()
    ctx.roundRect(x, y, cw, ch, 10)
    ctx.fill()
    if (known) drawPortrait(person, x + 6, y + 6, 84, ch - 12, t, 8)
    else {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x + 6, y + 6, 84, ch - 12, 8)
      ctx.clip()
      ctx.fillStyle = '#1a2a3e'
      ctx.fillRect(x + 6, y + 6, 84, ch - 12)
      ctx.filter = 'blur(7px) brightness(0.3) grayscale(1)'
      drawPortrait(person, x + 6, y + 6, 84, ch - 12, t, 8)
      ctx.restore()
      ctx.font = 'bold 26px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(255,255,255,0.6)'
      ctx.fillText('?', x + 48, y + ch / 2)
    }
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.font = 'bold 15px sans-serif'
    ctx.fillStyle = known ? '#fff' : 'rgba(255,255,255,0.5)'
    ctx.fillText(known ? person.name : '???', x + 98, y + 10)
    ctx.font = '12px sans-serif'
    ctx.fillStyle = known ? '#ffe9a8' : 'rgba(255,255,255,0.4)'
    ctx.fillText(ROLE_LABEL[person.role], x + 98, y + 32)
    ctx.fillStyle = known ? '#a8c4e0' : 'rgba(255,255,255,0.4)'
    for (const [k, ln] of wrapText(known ? person.title : `${port.name}에 있다`, cw - 104, '12px sans-serif').slice(0, 2).entries()) ctx.fillText(ln, x + 98, y + 50 + k * 16)
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.font = '11px sans-serif'
    if (known) ctx.fillText(`⚓ ${port.name}`, x + 98, y + ch - 22)
  })
}

function drawArmsTab(port, ui, PX, y0, PW) {
  const rowH = 54
  const rows = [
    ...WEAPON_UPGRADES.map((u) => {
      const lv = state.upgrades[u.id] || 0
      return { icon: u.icon, name: `${u.name}  Lv.${lv}/${u.max}`, sub: lv >= u.max ? '최대 강화 완료' : u.desc(lv), cost: lv >= u.max ? null : u.costs[lv], btn: lv >= u.max ? 'MAX' : '강화', up: u, lv }
    }),
    { icon: '🔱', name: `작살 ${state.harpoons}/${HARPOON.max}`, sub: `F 키로 발사 · ${HARPOON.dmg} 피해 + 괴물을 ${HARPOON.slow}초간 느리게`, cost: state.harpoons >= HARPOON.max ? null : HARPOON.price, btn: state.harpoons >= HARPOON.max ? '가득' : '1개 구매' },
  ]
  rows.forEach((r, i) => {
    const y = y0 - 6 + i * rowH
    const sel = ui.sel === i
    ctx.fillStyle = sel ? 'rgba(214,107,77,0.28)' : i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'
    ctx.beginPath()
    ctx.roundRect(PX + 20, y, PW - 40, rowH - 6, 8)
    ctx.fill()
    hits.push({ x: PX + 20, y, w: 560, h: rowH - 6, fn: () => { ui.sel = i } })
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = '24px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(r.icon, PX + 34, y + 24)
    ctx.font = 'bold 15px sans-serif'
    ctx.fillText(r.name, PX + 76, y + 15)
    ctx.font = '12.5px sans-serif'
    ctx.fillStyle = '#ffd8c8'
    ctx.fillText(r.sub, PX + 76, y + 34)
    if (r.up) {
      for (let k = 0; k < r.up.max; k++) {
        ctx.fillStyle = k < r.lv ? '#ff9a5c' : 'rgba(255,255,255,0.18)'
        ctx.fillRect(PX + 400 + k * 22, y + 10, 18, 10)
      }
    }
    ctx.font = 'bold 15px sans-serif'
    ctx.fillStyle = r.cost != null && state.gold >= r.cost ? '#ffd23f' : '#ff8a6a'
    ctx.textAlign = 'right'
    ctx.fillText(r.cost == null ? '' : `${r.cost}G`, PX + 640, y + 24)
    uiBtn(PX + 660, y + 5, 110, 36, r.btn, () => { ui.sel = i; armsAction(i) }, { enabled: r.cost != null && state.gold >= r.cost, color: '#9a3f3f' })
  })
  ctx.textAlign = 'left'
  ctx.font = '12.5px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.fillText(`괴물 처치 ${state.kills}마리 · 바다뱀 45G · 대왕문어 80G · 심해왕 레비아 400G (5마리 퇴치 후 등장). 항구 근처는 안전해요.`, PX + 24, y0 - 6 + rows.length * rowH + 8)
}

function drawToast() {
  const now = nowSec()
  if (!state.toast || now >= state.toast.until) return
  const alpha = Math.min(1, (state.toast.until - now) / 0.5)
  ctx.globalAlpha = alpha
  ctx.fillStyle = 'rgba(10,20,30,0.85)'
  ctx.font = 'bold 15px sans-serif'
  const w = ctx.measureText(state.toast.text).width + 32
  ctx.textAlign = 'center'
  ctx.fillRect(canvas.width / 2 - w / 2, 12, w, 32)
  ctx.fillStyle = '#ffd23f'
  ctx.textBaseline = 'middle'
  ctx.fillText(state.toast.text, canvas.width / 2, 28)
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.globalAlpha = 1
}

// ---- 항구: 모래 둑·창고·부두·배·등대까지 위에서 내려다본 모습 ----
const PORT_STYLE = {
  home: { roof: '#c4553f', wall: '#f2dcb0', lighthouse: false },
  north: { roof: '#4a6fa8', wall: '#dfe8f0', lighthouse: true },
  west: { roof: '#7a8a3a', wall: '#ecdcb8', lighthouse: false },
  east: { roof: '#d8a030', wall: '#f4e8d0', lighthouse: true },
  south: { roof: '#3a8a6a', wall: '#f0dcb0', lighthouse: true },
}

function shadeRect(x, y, w, h, color, r = 3) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

function drawHouse(x, y, w, h, wall, roof) {
  // 지붕을 위에서 본 모습: 능선 + 양쪽 면 명암 + 벽 그림자
  shadeRect(x + 3, y + 4, w, h, 'rgba(0,0,0,0.25)', 3)
  shadeRect(x, y, w, h, wall, 3)
  shadeRect(x + 2, y + 2, w - 4, h - 4, roof, 2)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(x + 2, y + 2, w - 4, (h - 4) / 2)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.fillRect(x + 2, y + h / 2, w - 4, (h - 4) / 2)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(x + 2, y + h / 2 - 0.8, w - 4, 1.6)
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'
  ctx.lineWidth = 1
  for (let i = 1; i < 5; i++) {
    const yy = y + 2 + ((h - 4) / 5) * i
    ctx.beginPath()
    ctx.moveTo(x + 2, yy)
    ctx.lineTo(x + w - 2, yy)
    ctx.stroke()
  }
}

function drawLighthouse(x, y, t) {
  const r = 9
  // 회전하는 불빛
  const ang = t * 1.2
  const beam = ctx.createRadialGradient(x, y, 2, x, y, 120)
  beam.addColorStop(0, 'rgba(255,240,170,0.55)')
  beam.addColorStop(1, 'rgba(255,240,170,0)')
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.fillStyle = beam
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.arc(0, 0, 120, -0.16, 0.16)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(x + 3, y + 5, r + 2, r, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#f4f0e8'
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#c4453a'
  ctx.lineWidth = 3
  for (const rr of [r - 1.5, r * 0.55]) {
    ctx.beginPath()
    ctx.arc(x, y, rr, 0, TAU)
    ctx.stroke()
  }
  ctx.fillStyle = '#ffd23f'
  ctx.beginPath()
  ctx.arc(x, y, 3.2, 0, TAU)
  ctx.fill()
}

function drawBarrel(x, y) {
  ctx.fillStyle = '#7a4a22'
  ctx.beginPath()
  ctx.arc(x, y, 4.6, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#3a2410'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, 2.4, 0, TAU)
  ctx.stroke()
}

function drawCrate(x, y, c = '#b98a4a') {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(x + 1.5, y + 1.5, 9, 9)
  ctx.fillStyle = c
  ctx.fillRect(x, y, 9, 9)
  ctx.strokeStyle = '#6a4818'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, 8, 8)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + 9, y + 9)
  ctx.moveTo(x + 9, y)
  ctx.lineTo(x, y + 9)
  ctx.stroke()
}

function drawDinghy(x, y, rot, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.beginPath()
  ctx.ellipse(1.5, 2, 5.5, 10, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -10)
  ctx.quadraticCurveTo(6, -2, 4.5, 8)
  ctx.lineTo(-4.5, 8)
  ctx.quadraticCurveTo(-6, -2, 0, -10)
  ctx.fill()
  ctx.fillStyle = '#e8d2a0'
  ctx.beginPath()
  ctx.ellipse(0, 1, 2.8, 6, 0, 0, TAU)
  ctx.fill()
  ctx.restore()
}

function drawExplore() {
  const t = nowSec()
  for (const ex of EXPLORE) {
    const p = worldToScreen(ex.x, ex.y)
    if (p.x < -80 || p.x > canvas.width + 80 || p.y < -80 || p.y > canvas.height + 80) continue
    const found = state.found[ex.id]
    ctx.save()
    ctx.translate(p.x, p.y)
    if (ex.kind === 'treasure') {
      ctx.strokeStyle = found ? 'rgba(120,60,30,0.4)' : '#a02020'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(-10, -10)
      ctx.lineTo(10, 10)
      ctx.moveTo(10, -10)
      ctx.lineTo(-10, 10)
      ctx.stroke()
    } else {
      // 부러진 돛대가 물 위로 비스듬히
      ctx.fillStyle = found ? 'rgba(80,60,40,0.4)' : '#5a3e24'
      ctx.save()
      ctx.rotate(-0.5)
      ctx.fillRect(-3, -28, 6, 34)
      ctx.fillRect(-12, -20, 24, 4)
      ctx.restore()
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.beginPath()
      ctx.ellipse(0, 6, 18, 5, 0, 0, TAU)
      ctx.fill()
    }
    if (!found) {
      const a = 0.5 + Math.sin(t * 4) * 0.4
      ctx.fillStyle = `rgba(255,236,140,${a})`
      for (let i = 0; i < 4; i++) {
        const ang = t * 1.5 + (i * Math.PI) / 2
        ctx.beginPath()
        ctx.arc(Math.cos(ang) * 22, Math.sin(ang) * 12 - 6, 2.6, 0, TAU)
        ctx.fill()
      }
    }
    ctx.restore()
    ctx.font = 'bold 12px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = found ? 'rgba(255,255,255,0.45)' : '#ffe9a8'
    ctx.fillText(found ? `${ex.name} (탐험 완료)` : `✨ ${ex.name}`, p.x, p.y + 28)
  }
}

// 밤·안개: 어두운(또는 하얀) 막을 씌우고 배·항구·등대 주변만 뚫어 보이게 한다
let fxLayer = null
function drawNightFog() {
  const n = nightAmount()
  const f = state.fog
  if (n < 0.02 && f < 0.02) return
  const W = canvas.width
  const H = canvas.height
  if (!fxLayer) {
    fxLayer = document.createElement('canvas')
    fxLayer.width = W
    fxLayer.height = H
  }
  const g = fxLayer.getContext('2d')
  const b = worldToScreen(state.boat.x, state.boat.y)
  const t = nowSec()
  const hole = (x, y, r, k = 1) => {
    const gr = g.createRadialGradient(x, y, r * 0.25, x, y, r)
    gr.addColorStop(0, `rgba(0,0,0,${k})`)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  if (n >= 0.02) {
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, W, H)
    g.fillStyle = `rgba(6,10,32,${0.72 * n})`
    g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = 'destination-out'
    hole(b.x, b.y, 170)
    for (const port of PORTS) {
      const p = worldToScreen(port.x, port.y)
      hole(p.x, p.y - 20, PORT_STYLE[port.id]?.lighthouse ? 190 : 140, 0.9)
    }
    for (const m of state.monsters) {
      if (m.dead || m.kind !== 'pirate') continue
      const p = worldToScreen(m.x, m.y)
      hole(p.x, p.y, 70, 0.7) // 해적선 등불
    }
    g.globalCompositeOperation = 'source-over'
    ctx.drawImage(fxLayer, 0, 0)
    // 등대 빛줄기 (회전)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const port of PORTS) {
      if (!PORT_STYLE[port.id]?.lighthouse) continue
      const p = worldToScreen(port.x + 50, port.y - 60)
      const a = t * 0.8 + port.x * 0.01
      const gr = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 420)
      gr.addColorStop(0, `rgba(255,240,170,${0.35 * n})`)
      gr.addColorStop(1, 'rgba(255,240,170,0)')
      ctx.fillStyle = gr
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.arc(p.x, p.y, 420, a - 0.12, a + 0.12)
      ctx.closePath()
      ctx.fill()
    }
    // 배의 등불
    const lg = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, 60)
    lg.addColorStop(0, `rgba(255,200,120,${0.35 * n})`)
    lg.addColorStop(1, 'rgba(255,200,120,0)')
    ctx.fillStyle = lg
    ctx.fillRect(b.x - 60, b.y - 60, 120, 120)
    ctx.restore()
  }
  if (f >= 0.02) {
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, W, H)
    g.fillStyle = `rgba(214,222,230,${0.86 * f})`
    g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = 'destination-out'
    hole(b.x, b.y, 150)
    g.globalCompositeOperation = 'source-over'
    ctx.drawImage(fxLayer, 0, 0)
  }
}

function drawPorts() {
  const t = nowSec()
  for (const port of PORTS) {
    const p = worldToScreen(port.x, port.y)
    if (p.x < -140 || p.x > canvas.width + 140 || p.y < -140 || p.y > canvas.height + 140) continue
    const isDocked = state.dockedPortId === port.id
    const isCargoDest = state.contract && state.contract.toId === port.id
    const st = PORT_STYLE[port.id] || PORT_STYLE.home
    const x = p.x
    const y = p.y

    // 물결 고리
    ctx.strokeStyle = `rgba(255,255,255,${0.10 + Math.sin(t * 2) * 0.03})`
    ctx.lineWidth = 2
    for (const rr of [58, 70]) {
      ctx.beginPath()
      ctx.ellipse(x, y - 12, rr * 1.3, rr * 0.85, 0, 0, TAU)
      ctx.stroke()
    }

    // 모래 둑(육지): 부두 북쪽에 놓인 작은 땅
    const lx = x - 66
    const ly = y - 74
    const lw = 132
    const lh = 62
    ctx.fillStyle = 'rgba(255,255,255,0.28)' // 얕은 물 거품 테두리
    ctx.beginPath()
    ctx.roundRect(lx - 6, ly - 6, lw + 12, lh + 12, 22)
    ctx.fill()
    ctx.fillStyle = '#e6cf94' // 모래
    ctx.beginPath()
    ctx.roundRect(lx, ly, lw, lh, 18)
    ctx.fill()
    ctx.fillStyle = '#6aa65a' // 풀밭
    ctx.beginPath()
    ctx.roundRect(lx + 8, ly + 6, lw - 16, lh - 20, 12)
    ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.08)'
    for (let i = 0; i < 9; i++) ctx.fillRect(lx + 14 + ((i * 37) % (lw - 34)), ly + 10 + ((i * 17) % (lh - 28)), 3, 2)
    // 돌 부두 길
    ctx.fillStyle = '#b9ad98'
    ctx.fillRect(x - 12, ly + lh - 18, 24, 18)
    ctx.strokeStyle = 'rgba(0,0,0,0.15)'
    ctx.lineWidth = 1
    for (let i = 0; i < 3; i++) ctx.strokeRect(x - 12, ly + lh - 18 + i * 6, 24, 6)

    // 건물들
    drawHouse(lx + 14, ly + 10, 38, 24, st.wall, st.roof)
    drawHouse(lx + lw - 54, ly + 14, 30, 22, st.wall, st.roof)
    if (st.lighthouse) drawLighthouse(lx + lw - 16, ly + 12, t)
    else {
      // 작은 깃발 기둥
      ctx.strokeStyle = '#5a3a18'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(lx + 62, ly + 30)
      ctx.lineTo(lx + 62, ly + 12)
      ctx.stroke()
      ctx.fillStyle = st.roof
      ctx.beginPath()
      ctx.moveTo(lx + 62, ly + 12)
      ctx.lineTo(lx + 74 + Math.sin(t * 5) * 1.5, ly + 15)
      ctx.lineTo(lx + 62, ly + 19)
      ctx.fill()
    }
    drawBarrel(lx + 20, ly + 42)
    drawBarrel(lx + 28, ly + 45)
    drawCrate(lx + 38, ly + 38, '#c79a58')
    drawCrate(lx + lw - 46, ly + 40, '#b98a4a')
    drawCrate(lx + lw - 36, ly + 44, '#d3a868')

    // 나무 부두: 널빤지 + 가장자리 말뚝 + 끝 등불
    const px = x - 8
    const py0 = y - 14
    const pl = 52
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(px + 3, py0 + 3, 16, pl)
    ctx.fillStyle = '#a9733f'
    ctx.fillRect(px, py0, 16, pl)
    ctx.strokeStyle = '#6a4220'
    ctx.lineWidth = 1.2
    for (let yy = py0 + 5; yy < py0 + pl; yy += 5) {
      ctx.beginPath()
      ctx.moveTo(px, yy)
      ctx.lineTo(px + 16, yy)
      ctx.stroke()
    }
    ctx.strokeStyle = '#5a3818'
    ctx.lineWidth = 2
    ctx.strokeRect(px, py0, 16, pl)
    for (let yy = py0 + 4; yy < py0 + pl; yy += 14) {
      for (const sx of [px - 2, px + 18]) {
        ctx.fillStyle = '#4a2f14'
        ctx.beginPath()
        ctx.arc(sx, yy, 3, 0, TAU)
        ctx.fill()
        ctx.fillStyle = '#8a6a3a'
        ctx.beginPath()
        ctx.arc(sx, yy - 0.5, 1.6, 0, TAU)
        ctx.fill()
      }
    }
    // 부두 끝 등불 (밤바다 느낌의 빛 번짐)
    const glow = ctx.createRadialGradient(x, py0 + pl, 1, x, py0 + pl, 26)
    glow.addColorStop(0, 'rgba(255,220,130,0.55)')
    glow.addColorStop(1, 'rgba(255,220,130,0)')
    ctx.fillStyle = glow
    ctx.fillRect(x - 26, py0 + pl - 26, 52, 52)
    ctx.fillStyle = '#ffd96a'
    ctx.beginPath()
    ctx.arc(x, py0 + pl, 3, 0, TAU)
    ctx.fill()

    // 묶여 있는 작은 배 (물결에 흔들림)
    drawDinghy(x - 32, y + 4 + Math.sin(t * 1.6 + port.x) * 1.5, 0.1 + Math.sin(t * 1.3) * 0.05, '#c4553f')
    drawDinghy(x + 34, y + 12 + Math.sin(t * 1.4 + 2) * 1.5, -0.08, '#3a78b8')

    // 도착지/정박 표시
    if (isDocked || isCargoDest) {
      ctx.strokeStyle = isDocked ? '#ffd23f' : '#5cc9ff'
      ctx.lineWidth = 3
      ctx.setLineDash([8, 6])
      ctx.lineDashOffset = -t * 20
      ctx.beginPath()
      ctx.arc(x, y, DOCK_RADIUS, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (isCargoDest && !isDocked) {
      ctx.fillStyle = '#5cc9ff'
      const bob = Math.sin(t * 4) * 3
      ctx.beginPath()
      ctx.moveTo(x, ly - 14 + bob)
      ctx.lineTo(x - 7, ly - 26 + bob)
      ctx.lineTo(x + 7, ly - 26 + bob)
      ctx.closePath()
      ctx.fill()
    }

    // 이름표
    ctx.font = 'bold 12px sans-serif'
    const nw = ctx.measureText(`⚓ ${port.name}`).width + 18
    ctx.fillStyle = 'rgba(12,28,44,0.78)'
    ctx.beginPath()
    ctx.roundRect(x - nw / 2, ly - 12 - (isCargoDest && !isDocked ? 0 : 0), nw, 20, 10)
    ctx.fill()
    ctx.strokeStyle = isDocked ? '#ffd23f' : 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.fillText(`⚓ ${port.name}`, x, ly + 2)

    if (isDocked && !state.ui) {
      const pulse = 0.8 + Math.sin(nowSec() * 5) * 0.2
      ctx.globalAlpha = pulse
      ctx.fillStyle = '#ffd23f'
      ctx.beginPath()
      ctx.roundRect(x - 58, y + 40, 116, 26, 13)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = '#3a2410'
      ctx.font = 'bold 13px sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText('E · 항구 메뉴', x, y + 54)
      ctx.textBaseline = 'alphabetic'
      hits.push({ x: x - 58, y: y + 40, w: 116, h: 26, fn: () => openPort(port.id) })
    }
  }
}

function drawCheckpoints() {
  for (let i = state.checkpointIndex; i < CHECKPOINTS.length; i++) {
    const cp = CHECKPOINTS[i]
    const p = worldToScreen(cp.x, cp.y)
    const isCurrent = i === state.checkpointIndex
    const pulse = isCurrent ? 1 + Math.sin(state.elapsed * 4) * 0.08 : 1
    const radius = (isCurrent ? 16 : 10) * pulse
    ctx.fillStyle = isCurrent ? '#ffd23f' : 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.arc(p.x, p.y, radius, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#8a5a00'
    ctx.lineWidth = 2
    ctx.stroke()
    if (isCurrent) {
      ctx.fillStyle = '#231a05'
      ctx.font = 'bold 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(cp.label === 'FINISH' ? '\u{1F3C1}' : cp.label, p.x, p.y)
    }
  }
}

function drawTyphoons() {
  for (const t of state.typhoons) {
    const p = worldToScreen(t.x, t.y)
    if (p.x < -TYPHOON_WARN_RADIUS || p.x > canvas.width + TYPHOON_WARN_RADIUS) continue
    if (p.y < -TYPHOON_WARN_RADIUS || p.y > canvas.height + TYPHOON_WARN_RADIUS) continue

    ctx.strokeStyle = 'rgba(255,90,90,0.35)'
    ctx.setLineDash([6, 8])
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(p.x, p.y, TYPHOON_WARN_RADIUS, 0, TAU)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = 'rgba(30,30,40,0.55)'
    ctx.beginPath()
    ctx.arc(p.x, p.y, TYPHOON_RADIUS, 0, TAU)
    ctx.fill()

    ctx.strokeStyle = 'rgba(220,220,230,0.6)'
    ctx.lineWidth = 3
    for (let arm = 0; arm < 3; arm++) {
      const baseAngle = t.phase + (arm / 3) * TAU
      ctx.beginPath()
      for (let i = 0; i <= 20; i++) {
        const frac = i / 20
        const ang = baseAngle + state.elapsed * 1.2 + frac * 3.2
        const r = frac * TYPHOON_RADIUS * 0.85
        const x = p.x + Math.cos(ang) * r
        const y = p.y + Math.sin(ang) * r
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
}

function drawWake() {
  for (const w of state.wake) {
    const age = state.elapsed - w.t
    const alpha = Math.max(0, 1 - age / 1.2)
    if (alpha <= 0) continue
    const p = worldToScreen(w.x, w.y)
    ctx.globalAlpha = alpha * 0.5
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

// 위에서 본 범선: 선체(널빤지·난간)·갑판·돛대·돛(바람 방향에 따라 흔들림)·선수 파도·항적
function drawBoat() {
  const p = worldToScreen(state.boat.x, state.boat.y)
  const t = state.elapsed
  const h = state.boat.heading
  const spd = Math.min(1, Math.abs(state.boat.speed) / 90)
  const windFrom = currentWindFrom()
  // 바람이 우현(+x)에서 오면 돛은 좌현으로 펴진다
  const side = Math.sin(windFrom - h)
  const rel = Math.abs(angleDelta(h, windFrom))
  const luffing = rel < 0.6 // 바람 쪽으로 너무 붙으면 돛이 펄럭인다
  const boomAng = Math.min(1.25, Math.max(0.14, rel * 0.55)) * (side > 0 ? -1 : 1)
  const flutter = luffing ? Math.sin(t * 22) * 0.12 : Math.sin(t * 3) * 0.02
  const heel = Math.max(-1, Math.min(1, side)) * spd * 1.4 // 기울어짐 정도(px)

  ctx.save()
  ctx.translate(p.x, p.y)

  // 선수 파도 + 물보라 (회전 전, 월드 방향 고정이 아니라 배 기준)
  ctx.rotate(h)
  // 배 종류: 크기와 색감
  const sd = shipDef()
  ctx.scale(sd.scale, sd.scale)
  if (sd.id === 'caravel') ctx.filter = 'sepia(0.35) saturate(1.1)'
  else if (sd.id === 'frigate') ctx.filter = 'saturate(0.45) brightness(0.92) contrast(1.1)'
  const foam = 0.25 + spd * 0.5
  ctx.strokeStyle = `rgba(255,255,255,${foam})`
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-3, -28)
  ctx.quadraticCurveTo(-12 - spd * 6, -14, -16 - spd * 8, 4)
  ctx.moveTo(3, -28)
  ctx.quadraticCurveTo(12 + spd * 6, -14, 16 + spd * 8, 4)
  ctx.stroke()
  // 배 그림자
  ctx.fillStyle = 'rgba(0,20,40,0.28)'
  ctx.beginPath()
  ctx.ellipse(3 + heel, 5, 12, 29, 0, 0, TAU)
  ctx.fill()

  // 선체 (위에서 본 모양: 뾰족한 선수, 둥근 선미)
  const hull = new Path2D()
  hull.moveTo(0, -31)
  hull.bezierCurveTo(10, -22, 13, -4, 11, 12)
  hull.bezierCurveTo(10, 24, 5, 28, 0, 28)
  hull.bezierCurveTo(-5, 28, -10, 24, -11, 12)
  hull.bezierCurveTo(-13, -4, -10, -22, 0, -31)
  ctx.fillStyle = '#6b3f1c' // 난간 + 외판
  ctx.fill(hull)
  ctx.strokeStyle = '#3a210d'
  ctx.lineWidth = 1.5
  ctx.stroke(hull)
  if (state.upgrades.hull > 0) {
    ctx.strokeStyle = '#c9ced6' // 선체 보강: 금속 띠
    ctx.lineWidth = 1.2
    ctx.stroke(hull)
  }
  // 갑판
  const deck = new Path2D()
  deck.moveTo(0, -26)
  deck.bezierCurveTo(7, -18, 9, -4, 8, 12)
  deck.bezierCurveTo(7, 21, 4, 24, 0, 24)
  deck.bezierCurveTo(-4, 24, -7, 21, -8, 12)
  deck.bezierCurveTo(-9, -4, -7, -18, 0, -26)
  ctx.fillStyle = '#c99a5a'
  ctx.fill(deck)
  ctx.save()
  ctx.clip(deck)
  ctx.strokeStyle = 'rgba(90,55,20,0.45)'
  ctx.lineWidth = 0.9
  for (let x = -8; x <= 8; x += 3.2) {
    ctx.beginPath()
    ctx.moveTo(x, -30)
    ctx.lineTo(x, 30)
    ctx.stroke()
  }
  ctx.restore()
  // 선미 조타실 + 키
  ctx.fillStyle = '#8a5a2b'
  ctx.fillRect(-5, 14, 10, 8)
  ctx.fillStyle = '#d9b27a'
  ctx.fillRect(-4, 15, 8, 3)
  ctx.strokeStyle = '#3a210d'
  ctx.lineWidth = 1
  ctx.strokeRect(-5, 14, 10, 8)
  // 화물 상자 (보유한 칸 수만큼)
  const goodsCount = Object.values(state.hold || {}).reduce((x, y) => x + y, 0)
  const cargo = Math.min(4, Math.ceil(goodsCount / 4) + (state.contract ? 1 : 0))
  for (let i = 0; i < cargo; i++) {
    ctx.fillStyle = ['#b98a4a', '#9a6a3a', '#c79a58', '#a87a42'][i]
    ctx.fillRect(-6 + (i % 2) * 7, 4 - Math.floor(i / 2) * 7, 5.5, 5.5)
    ctx.strokeStyle = '#4a2f14'
    ctx.lineWidth = 0.8
    ctx.strokeRect(-6 + (i % 2) * 7, 4 - Math.floor(i / 2) * 7, 5.5, 5.5)
  }

  // 앞돛(보조 돛): 돛 강화 업그레이드가 있으면 달린다
  const mastY = -8
  if (state.upgrades.sail > 0) {
    ctx.save()
    ctx.translate(0, -22)
    ctx.rotate(boomAng * 0.8 + flutter)
    ctx.fillStyle = 'rgba(255,248,230,0.96)'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(-3 * Math.sign(boomAng || 1), 8, 0, 15)
    ctx.lineTo(0, 15)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#8a7a5a'
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.restore()
  }
  // 주돛 + 붐: 돛대에서 선미 쪽으로 뻗는다
  ctx.save()
  ctx.translate(0, mastY)
  ctx.rotate(boomAng + flutter)
  const belly = (luffing ? 6 : 19) * (boomAng >= 0 ? 1 : -1) * -1
  ctx.fillStyle = 'rgba(255,250,236,0.97)'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(belly, 14, 0, 30)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#a89a78'
  ctx.lineWidth = 0.9
  ctx.stroke()
  // 돛 줄무늬(꿰맨 선)
  ctx.strokeStyle = 'rgba(160,140,100,0.5)'
  ctx.lineWidth = 0.6
  for (const f of [0.35, 0.65]) {
    ctx.beginPath()
    ctx.moveTo(0, 30 * f)
    ctx.quadraticCurveTo(belly * (1 - Math.abs(f - 0.5) * 1.4) * 0.7, 30 * f, 0, 30 * f)
    ctx.stroke()
  }
  // 붐(돛 아래 막대)
  ctx.strokeStyle = '#5a3a18'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 31)
  ctx.stroke()
  // 돛 끝 리본
  ctx.strokeStyle = '#d4483a'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(0, 31)
  ctx.lineTo(Math.sin(t * 9) * 3, 35)
  ctx.stroke()
  ctx.restore()
  // 돛대 + 꼭대기 깃발
  ctx.fillStyle = '#3a210d'
  ctx.beginPath()
  ctx.arc(0, mastY, 2.6, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#e8c27a'
  ctx.beginPath()
  ctx.arc(0, mastY, 1.1, 0, TAU)
  ctx.fill()
  // 뱃머리 장식
  ctx.fillStyle = '#d4483a'
  ctx.beginPath()
  ctx.arc(0, -27, 1.6, 0, TAU)
  ctx.fill()

  // 선체 손상: 어두운 얼룩과 물이 샌다
  if (state.hull < maxHull() * 0.5) {
    ctx.fillStyle = 'rgba(20,10,5,0.35)'
    ctx.beginPath()
    ctx.ellipse(-4, 2, 4, 6, 0.3, 0, TAU)
    ctx.fill()
    if (state.hull < maxHull() * 0.3) {
      ctx.strokeStyle = 'rgba(40,40,40,0.8)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(-6, 0)
      ctx.lineTo(-3, 4)
      ctx.lineTo(-5, 8)
      ctx.stroke()
    }
  }
  ctx.restore()
}

// Rain streaks + a dark vignette, drawn over everything (outside the
// shaken world transform) so the warning stays legible while the world
// itself is being buffeted.
function drawStormOverlay() {
  ctx.fillStyle = 'rgba(10,10,20,0.3)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = 'rgba(200,210,230,0.35)'
  ctx.lineWidth = 1.5
  const spacing = 26
  const slant = 14
  const scroll = (state.elapsed * 420) % spacing
  ctx.beginPath()
  for (let x = -spacing * 2; x < canvas.width + spacing * 2; x += spacing) {
    const sx = x + scroll
    ctx.moveTo(sx, 0)
    ctx.lineTo(sx - slant, canvas.height)
  }
  ctx.stroke()
}

function drawStormRadar() {
  const info = nearestTyphoonInfo(state.boat.x, state.boat.y)
  if (!info) return
  if (state.activeTyphoon) {
    ctx.fillStyle = '#ff5c5c'
    ctx.font = 'bold 14px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('⚠ 태풍 속! 조타 불안정 · 선체 손상', 16, 164)
    return
  }
  if (info.dist > TYPHOON_WARN_RADIUS * 2.2) return
  const angle = Math.atan2(info.typhoon.y - state.boat.y, info.typhoon.x - state.boat.x)
  const cx = canvas.width - 70
  const cy = 170
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, 26, 0, TAU)
  ctx.stroke()
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle + Math.PI / 2)
  ctx.fillStyle = info.dist < TYPHOON_WARN_RADIUS ? '#ff5c5c' : '#ffb84d'
  ctx.beginPath()
  ctx.moveTo(0, -22)
  ctx.lineTo(6, -8)
  ctx.lineTo(-6, -8)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#fff'
  ctx.font = '11px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`태풍 ${Math.round(info.dist)}m`, cx, cy + 42)
  ctx.textAlign = 'left'
}

function formatTime(t) {
  const m = Math.floor(t / 60)
  const s = (t % 60).toFixed(1).padStart(4, '0')
  return `${m}:${s}`
}

function drawWindCompass(info) {
  const cx = canvas.width - 70
  const cy = 70
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, 40, 0, TAU)
  ctx.stroke()
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(info.windFrom)
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.moveTo(0, -34)
  ctx.lineTo(7, -14)
  ctx.lineTo(-7, -14)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#fff'
  ctx.font = '11px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('바람', cx, cy + 54)
}

function drawHud() {
  const info = pointOfSailInfo()
  // a soft panel behind the readout so it stays legible over ports and islands
  ctx.fillStyle = 'rgba(6,16,32,0.62)'
  ctx.beginPath()
  ctx.roundRect(8, 8, 392, 172, 10)
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = 'bold 18px sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText(`시간 ${formatTime(state.elapsed)}`, 16, 16)

  ctx.font = '14px sans-serif'
  const cpIdx = Math.min(state.checkpointIndex, CHECKPOINTS.length - 1)
  const cpLabel = CHECKPOINTS[cpIdx].label
  ctx.fillText(
    `체크포인트 ${Math.min(state.checkpointIndex + 1, CHECKPOINTS.length)} / ${CHECKPOINTS.length} (목표: ${cpLabel === 'FINISH' ? '결승선' : cpLabel + '번'})`,
    16,
    42,
  )
  const best = readBestTime()
  ctx.fillText(`최고 기록: ${best ? formatTime(best) : '-'}`, 16, 64)

  ctx.fillStyle = info.color
  ctx.fillText(`풍각: ${info.label} (${Math.round(info.sailAngleDeg)}°) 속도 ${(info.mult * 100).toFixed(0)}%`, 16, 90)

  ctx.fillStyle = '#ffd23f'
  ctx.fillText(`골드: ${state.gold}`, 16, 112)
  ctx.fillStyle = '#cfe8ff'
  ctx.fillText('선체', 120, 112)
  hullBar(158, 115, 110, 12)
  ctx.fillStyle = state.hull < maxHull() * 0.3 ? '#ff5c5c' : '#cfe8ff'
  ctx.fillText(`${Math.max(0, Math.ceil(state.hull))}/${maxHull()}`, 276, 112)
  const c = state.contract
  ctx.fillStyle = c ? '#5cc9ff' : 'rgba(255,255,255,0.6)'
  ctx.fillText(
    c ? `화물 ${holdCount()}/${holdCap()} · 의뢰: ${contractLabel(c)}` : `화물 ${holdCount()}/${holdCap()} · 항구에서 사고팔고 의뢰를 받아 보세요`,
    16,
    134,
  )

  // 배 · 선원 · 다음 탐험 목표 (가 보지 않은 항구 / 탐험 지점 중 가까운 곳)
  const sd = shipDef()
  const crewIcons = CREW.filter((c) => state.crew[c.id]).map((c) => c.icon).join('')
  const targets = [
    ...PORTS.filter((p) => !state.known[p.id]).map((p) => ({ name: p.name, x: p.x, y: p.y })),
    ...EXPLORE.filter((e) => !state.found[e.id]).map((e) => ({ name: e.name, x: e.x, y: e.y })),
  ]
  let near = null
  for (const tg of targets) {
    const d = Math.hypot(tg.x - state.boat.x, tg.y - state.boat.y)
    if (!near || d < near.d) near = { ...tg, d }
  }
  ctx.fillStyle = '#bfe8d8'
  ctx.font = '13px sans-serif'
  ctx.fillText(`${sd.icon} ${sd.name}${crewIcons ? ' · 선원 ' + crewIcons : ''}${nightAmount() > 0.5 ? ' · 🌙밤' : ''}${state.fog > 0.5 ? ' · 🌫️안개' : ''}${near ? ` · 🧭 ${near.name} (${dirText(near.x - state.boat.x, near.y - state.boat.y)} ${Math.round(near.d)}m)` : ' · 🗺️ 모두 탐험!'}`, 16, 156)

  drawWindCompass(info)
  drawStormRadar()
}

function drawFinishOverlay() {
  ctx.fillStyle = 'rgba(10,20,30,0.75)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 32px sans-serif'
  ctx.fillText('\u{1F3C1} 완주!', canvas.width / 2, canvas.height / 2 - 60)
  ctx.font = '22px sans-serif'
  ctx.fillText(`기록: ${formatTime(state.finishTime)}`, canvas.width / 2, canvas.height / 2 - 10)
  if (state.isNewBest) {
    ctx.fillStyle = '#ffd23f'
    ctx.fillText('신기록!', canvas.width / 2, canvas.height / 2 + 25)
  }
  ctx.fillStyle = '#ffd23f'
  ctx.font = '18px sans-serif'
  ctx.fillText(`보유 골드 ${state.gold} · 선체 ${Math.ceil(state.hull)}/${maxHull()}`, canvas.width / 2, canvas.height / 2 + 48)
  ctx.fillStyle = '#ccc'
  ctx.font = '16px sans-serif'
  ctx.fillText('R 키를 눌러 다시 시작', canvas.width / 2, canvas.height / 2 + 84)
}

function drawTitleOverlay() {
  const W = canvas.width
  const H = canvas.height
  const t = performance.now() / 1000
  const shade = ctx.createLinearGradient(0, 0, 0, H)
  shade.addColorStop(0, 'rgba(6,24,44,0.86)')
  shade.addColorStop(1, 'rgba(6,24,44,0.55)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, W, H)

  // big sailboat riding a swell
  const bx = W / 2
  const by = H * 0.56 + Math.sin(t * 1.6) * 6
  ctx.save()
  ctx.translate(bx, by)
  ctx.rotate(Math.sin(t * 1.6 + 0.6) * 0.05)
  ctx.fillStyle = '#8a5a2e'
  ctx.beginPath()
  ctx.moveTo(-90, 0)
  ctx.quadraticCurveTo(-70, 36, 0, 38)
  ctx.quadraticCurveTo(70, 36, 100, 0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#6b4322'
  ctx.fillRect(-84, 0, 178, 6)
  ctx.fillStyle = '#4a3320'
  ctx.fillRect(-3, -150, 6, 152)
  const billow = 18 + Math.sin(t * 2.2) * 5
  ctx.fillStyle = '#fdfaf0'
  ctx.beginPath()
  ctx.moveTo(4, -146)
  ctx.quadraticCurveTo(70 + billow, -90, 84, -12)
  ctx.lineTo(4, -12)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffd23f'
  ctx.beginPath()
  ctx.moveTo(-4, -130)
  ctx.quadraticCurveTo(-46 - billow * 0.5, -80, -62, -14)
  ctx.lineTo(-4, -14)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#e04a4a'
  ctx.beginPath()
  ctx.moveTo(3, -150)
  ctx.lineTo(30 + Math.sin(t * 6) * 4, -158)
  ctx.lineTo(3, -166)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 3
  for (let i = 0; i < 3; i++) {
    const wy = H * 0.56 + 44 + i * 16
    ctx.beginPath()
    for (let x = bx - 190; x <= bx + 190; x += 10) {
      const y = wy + Math.sin(x * 0.045 + t * 2.4 + i) * 5
      if (x === bx - 190) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 52px sans-serif'
  ctx.strokeStyle = 'rgba(4,16,30,0.9)'
  ctx.lineWidth = 8
  ctx.strokeText('항해 시뮬레이션', W / 2, H * 0.2)
  ctx.fillStyle = '#ffd23f'
  ctx.fillText('항해 시뮬레이션', W / 2, H * 0.2)
  ctx.font = '16px sans-serif'
  ctx.fillStyle = '#cfe8ff'
  ctx.fillText('바람을 읽어 체크포인트를 돌고, 항구에서 사고팔고 · 정비하고 · 바다 괴물과 싸우세요', W / 2, H * 0.2 + 32)
  ctx.font = '14px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText('A/D 또는 ←/→ 조타 · Space 포격 · F 작살 · Shift 부스터 · 항구에서 E 메뉴 · P 저장 · L 불러오기 · R 재시작 · M 소리', W / 2, H * 0.86)
  ctx.globalAlpha = 0.55 + Math.sin(t * 3) * 0.45
  ctx.font = 'bold 18px sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText(hasSave() ? '아무 키나 누르거나 클릭해서 새 항해' : '아무 키나 누르거나 클릭해서 출항', W / 2, H * 0.93)
  titleContinueRect = null
  if (hasSave()) {
    const sv = readSave()
    const bw = 460
    const bx = W / 2 - bw / 2
    const by = H * 0.69
    titleContinueRect = { x: bx, y: by, w: bw, h: 56 }
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(255,210,63,0.95)'
    ctx.beginPath()
    ctx.roundRect(bx, by, bw, 56, 14)
    ctx.fill()
    ctx.fillStyle = '#3a2a08'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText('📂 이어하기 (L)', W / 2, by + 24)
    ctx.font = '12px sans-serif'
    ctx.fillText(saveSummary(sv), W / 2, by + 44)
  }
  ctx.globalAlpha = 1
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
}

let lastTime = performance.now()
function loop(time) {
  const dt = Math.min(0.05, (time - lastTime) / 1000)
  lastTime = time

  hits = []
  if (state.phase === 'racing' && !state.ui) updateRacing(dt)
  if (state.phase === 'racing' && !state.ui) updateDock()

  const inStorm = !!state.activeTyphoon && !state.ui
  ctx.save()
  if (inStorm) {
    ctx.translate(Math.sin(state.elapsed * 37) * 2.5, Math.cos(state.elapsed * 29) * 2.5)
  }
  drawSea()
  drawIslands()
  drawExplore()
  drawPorts()
  drawCheckpoints()
  drawTyphoons()
  const tNow = nowSec()
  drawMonsters(ctx, state, worldToScreen, tNow, canvas.width, canvas.height)
  drawWake()
  drawBoostTrail(ctx, state, worldToScreen, tNow)
  drawBoat()
  drawShots(ctx, state, worldToScreen, tNow)
  drawCombatFx(ctx, state, worldToScreen)
  drawNightFog()
  ctx.restore()
  if (inStorm) drawStormOverlay()
  drawHud()
  if (state.phase === 'racing' && !state.ui) {
    for (const r of drawCombatHud(ctx, state, canvas.width, canvas.height, tNow)) {
      const fn = r.id === 'fire' ? doFire : r.id === 'harpoon' ? doHarpoon : () => { state.boostLatch = 1.2 }
      hits.push({ x: r.x, y: r.y, w: r.w, h: r.h, fn })
    }
  }
  if (state.phase === 'finished') drawFinishOverlay()
  if (state.ui) drawPortMenu()
  if (state.phase === 'title') drawTitleOverlay()
  drawToast()

  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

// 점검·스크린샷용 디버그 훅
window.__sail = { get state() { return state } }
