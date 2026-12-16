// 천하제패: turn-based 4X set in the late Han / Three Kingdoms period of China.
// Full game systems restored on top of the new presentation: territories are
// drawn as irregular map regions (not circles) on a parchment map, and every
// turn opens with an advisor scene asking what to do, rendered graphically.

const CANVAS_W = 980
const CANVAS_H = 640
const MAP_X0 = 16
const MAP_Y0 = 64
const MAP_W = 700
const MAP_H = 370
const PANEL_X0 = 726
const PANEL_W = 238
const BOTTOM_Y0 = 444
const BOTTOM_H = 180

const MAX_SEASONS = 40 // 10 in-game years, soft end if nobody unifies before then
const SEASON_NAMES = ['봄', '여름', '가을', '겨울']

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}
function rand(lo, hi) {
  return lo + Math.random() * (hi - lo)
}
function randInt(lo, hi) {
  return Math.floor(rand(lo, hi + 1))
}
function choice(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

import { initSound, setTrack, sfx, toggleMusic } from './sound.js'

// ---------- Audio ----------
let audioCtx = null
let masterGain = null
let soundMuted = false // M 키로 소리 끄기/켜기
function ensureAudio() {
  if (audioCtx) return audioCtx
  audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  masterGain = audioCtx.createGain()
  masterGain.gain.value = soundMuted ? 0 : 0.4
  masterGain.connect(audioCtx.destination)
  initSound(audioCtx, masterGain)
  return audioCtx
}
function noiseBuffer(ac, duration) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}
function playTone({ freqFrom, freqTo, duration, type = 'sawtooth', gain = 0.3, delay = 0 }) {
  if (!audioCtx) return
  const ac = audioCtx
  const t0 = ac.currentTime + delay
  const osc = ac.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(Math.max(20, freqFrom), t0)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + duration)
  const g = ac.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration)
  osc.connect(g)
  g.connect(masterGain)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}
function playNoiseBurst({ duration, filterFreqFrom, filterFreqTo, gain = 0.3, type = 'lowpass', delay = 0 }) {
  if (!audioCtx) return
  const ac = audioCtx
  const t0 = ac.currentTime + delay
  const src = ac.createBufferSource()
  src.buffer = noiseBuffer(ac, duration)
  const filter = ac.createBiquadFilter()
  filter.type = type
  filter.frequency.setValueAtTime(filterFreqFrom, t0)
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqTo), t0 + duration)
  const g = ac.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration)
  src.connect(filter)
  filter.connect(g)
  g.connect(masterGain)
  src.start(t0)
  src.stop(t0 + duration + 0.02)
}
function playClashSound(ranged) {
  playNoiseBurst({ duration: 0.22, filterFreqFrom: 2600, filterFreqTo: 300, gain: 0.22 })
  playTone({ freqFrom: ranged ? 520 : 220, freqTo: 70, duration: 0.18, type: 'square', gain: 0.16 })
}
function playMoveSound() {
  playTone({ freqFrom: 300, freqTo: 420, duration: 0.08, type: 'sine', gain: 0.08 })
}
function playVictorySound() {
  playTone({ freqFrom: 523, freqTo: 523, duration: 0.14, type: 'sine', gain: 0.2 })
  playTone({ freqFrom: 659, freqTo: 659, duration: 0.14, type: 'sine', gain: 0.2, delay: 0.14 })
  playTone({ freqFrom: 784, freqTo: 784, duration: 0.14, type: 'sine', gain: 0.2, delay: 0.28 })
  playTone({ freqFrom: 1047, freqTo: 1047, duration: 0.3, type: 'sine', gain: 0.22, delay: 0.42 })
}
function playDefeatSound() {
  playTone({ freqFrom: 300, freqTo: 70, duration: 0.6, type: 'sawtooth', gain: 0.2 })
}

// ---------- Battle FX ----------
let floatingTexts = []
function spawnFloatingText(text, x, y, color) {
  floatingTexts.push({ text, x, y, life: 1.0, maxLife: 1.0, color })
}
function updateFloatingTexts() {
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const f = floatingTexts[i]
    f.life -= 1 / 60
    f.y -= 0.55
    if (f.life <= 0) floatingTexts.splice(i, 1)
  }
}

// ---------- Map data ----------
const REGION_DEFS = [
  { id: 'heochang', name: '허창', x: 380, y: 190, terrain: 'plain' },
  { id: 'gijoo', name: '기주', x: 380, y: 80, terrain: 'mountain' },
  { id: 'byeongjoo', name: '병주', x: 250, y: 30, terrain: 'mountain' },
  { id: 'hyeongjoo', name: '형주', x: 190, y: 190, terrain: 'coast' },
  { id: 'ikjoo', name: '익주', x: 250, y: 310, terrain: 'plain' },
  { id: 'yejoo', name: '예주', x: 560, y: 130, terrain: 'plain' },
  { id: 'yangjoo', name: '양주', x: 560, y: 280, terrain: 'coast' },
]
const ADJACENCY_PAIRS = [
  ['heochang', 'gijoo'],
  ['heochang', 'hyeongjoo'],
  ['heochang', 'yejoo'],
  ['heochang', 'yangjoo'],
  ['gijoo', 'byeongjoo'],
  ['gijoo', 'hyeongjoo'],
  ['hyeongjoo', 'ikjoo'],
  ['ikjoo', 'yangjoo'],
  ['yejoo', 'yangjoo'],
]
const TERRAIN_DEFENSE_MULT = { plain: 1.0, coast: 1.1, mountain: 1.3 }
const TERRAIN_LABEL = { plain: '평야', coast: '해안', mountain: '산악' }

function buildNeighborMap() {
  const map = {}
  for (const r of REGION_DEFS) map[r.id] = []
  for (const [a, b] of ADJACENCY_PAIRS) {
    map[a].push(b)
    map[b].push(a)
  }
  return map
}
const NEIGHBORS = buildNeighborMap()

// irregular polygon offsets so each territory reads as a map region, not a
// generic colored circle
function makeTerritoryShape(points = 9, baseRadius = 28, jitter = 0.3) {
  const pts = []
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2
    const r = baseRadius * (1 - jitter + Math.random() * jitter * 2)
    pts.push([Math.cos(angle) * r, Math.sin(angle) * r])
  }
  return pts
}

// ---------- Factions ----------
const FACTIONS = {
  player: { id: 'player', name: '유비군', color: '#2e9a5a', isPlayer: true, personality: 'balanced' },
  yuan: { id: 'yuan', name: '원소군', color: '#c9983f', isPlayer: false, personality: 'cavalry' },
  sun: { id: 'sun', name: '손권군', color: '#d1483f', isPlayer: false, personality: 'commerce' },
  cao: { id: 'cao', name: '조조군', color: '#3f6fd1', isPlayer: false, personality: 'agriculture' },
}
const FACTION_ORDER = ['player', 'yuan', 'sun', 'cao']
const NEUTRAL_COLOR = '#948a73'

const START_OWNERS = {
  ikjoo: 'player',
  gijoo: 'yuan',
  byeongjoo: 'yuan',
  yangjoo: 'sun',
  yejoo: 'cao',
  heochang: null,
  hyeongjoo: null,
}

// Historical Three Kingdoms officers, grouped by faction for flavor.
const GENERAL_NAME_POOLS = {
  player: ['관우', '장비', '조운', '제갈량', '마초', '황충', '위연', '방통', '강유', '법정'],
  yuan: ['안량', '문추', '저수', '전풍', '고람', '순우경', '심배', '봉기'],
  sun: ['주유', '노숙', '여몽', '감녕', '태사자', '정보', '황개', '육손'],
  cao: ['하후돈', '하후연', '장료', '허저', '전위', '순욱', '곽가', '사마의'],
}

function makeGeneral(factionId) {
  const pool = GENERAL_NAME_POOLS[factionId] || GENERAL_NAME_POOLS.player
  return {
    name: choice(pool),
    lead: randInt(35, 90),
    pol: randInt(35, 90),
    int: randInt(35, 90),
  }
}
function makeWeakGarrisonGeneral() {
  return { name: '무명 장수', lead: randInt(20, 35), pol: randInt(20, 35), int: randInt(20, 35) }
}

// ---------- Units ----------
// spear beats cavalry, cavalry beats bow, bow beats spear - but the bonus is
// a multiplier on top of real base power and troop counts, not a coin flip:
// bringing a mixed force blunts being hard-countered, and a general's
// leadership and the defender's terrain matter just as much as the pick.
const UNIT_BASE_POWER = { spear: 1.0, bow: 1.0, cavalry: 1.2 }
const UNIT_COUNTER = { spear: 'cavalry', cavalry: 'bow', bow: 'spear' }
const UNIT_LABEL = { spear: '창병', bow: '궁병', cavalry: '기병' }
const UNIT_COST = {
  spear: { gold: 3, rice: 2 },
  bow: { gold: 5, rice: 2 },
  cavalry: { gold: 9, rice: 3 },
}
const RECRUIT_BATCH = 10

function troopCap(region) {
  return 40 + region.agriculture * 22
}
function totalTroops(region) {
  return region.spear + region.bow + region.cavalry
}

// ---------- Development ----------
function devCost(level, base) {
  return base + level * 24
}
function goldIncome(region) {
  const base = region.id === 'heochang' ? 24 : 14
  return base + region.commerce * 11
}
function riceIncome(region) {
  return 14 + region.agriculture * 11
}

// ---------- State ----------
function makeInitialState() {
  const regions = REGION_DEFS.map((def) => {
    const owner = START_OWNERS[def.id]
    const neutral = owner === null
    return {
      ...def,
      owner,
      shape: makeTerritoryShape(),
      agriculture: neutral ? 0 : 1,
      commerce: neutral ? 0 : 1,
      defense: neutral ? 0 : 0,
      security: neutral ? 60 : 80,
      spear: neutral ? 22 : 16,
      bow: neutral ? 0 : 6,
      cavalry: neutral ? 0 : 0,
      general: neutral ? makeWeakGarrisonGeneral() : makeGeneral(owner),
    }
  })

  const factions = {}
  for (const id of FACTION_ORDER) {
    factions[id] = {
      ...FACTIONS[id],
      alive: true,
      gold: 120,
      rice: 80,
      relations: {},
    }
  }
  for (const a of FACTION_ORDER) {
    for (const b of FACTION_ORDER) {
      if (a === b) continue
      factions[a].relations[b] = { score: 0, pact: null, pactTurns: 0 } // pact: null | 'nonaggression' | 'alliance' | 'marriage'
    }
  }

  return {
    phase: 'title', // title | intro | turnStart | map | forceSelect | battle | diplomacy | ending
    season: 0, // index into SEASON_NAMES, advances each end-turn
    year: 1,
    turnCount: 1,
    regions,
    factions,
    selectedRegionId: null,
    attackFromId: null, // set while picking an attack target
    pendingAttack: null, // { fromId, toId }
    diplomacyFactionId: null,
    battle: null,
    toast: null, // { text, until }
    report: null, // 지난 계절 결과(수입·소식) — 부관이 보고한다
    gameOverText: null,
  }
}
let state = makeInitialState()

// ---------- Save / continue ----------
// 매 턴이 시작될 때(그리고 창을 닫을 때) 상태를 localStorage에 저장하고, 타이틀에서 '이어하기'로 불러온다.
const SAVE_KEY = 'sengoku-strategy-save-v1'
function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY) } catch { return false }
}
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const d = raw ? JSON.parse(raw) : null
    return d && d.regions && d.factions ? d : null
  } catch { return null }
}
function saveGame() {
  if (state.phase === 'title' || state.phase === 'intro' || state.phase === 'ending') return
  try {
    // 전투 화면 같은 임시 상태는 저장하지 않는다 (전투 중이면 그 전 턴 저장이 그대로 남는다)
    if (state.phase === 'battle' || state.phase === 'targeting' || state.phase === 'forceSelect') return
    const snap = { ...state, battle: null, toast: null, pendingAttack: null, attackFromId: null, selectedRegionId: null, diplomacyFactionId: null }
    localStorage.setItem(SAVE_KEY, JSON.stringify(snap))
  } catch { /* 저장 공간 없음 */ }
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY) } catch { /* noop */ }
}
function continueGame() {
  const d = readSave()
  if (!d) return false
  state = { ...makeInitialState(), ...d, phase: 'turnStart', battle: null, toast: null }
  return true
}
window.addEventListener('beforeunload', saveGame)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveGame() })

function region(id) {
  return state.regions.find((r) => r.id === id)
}
function faction(id) {
  return id ? state.factions[id] : null
}

let toastTimer = 0
function say(text) {
  state.toast = text
  toastTimer = 3.2
}
function fail(text) {
  say(text)
  sfx.error()
}

// ---------- Diplomacy helpers ----------
function relationOf(a, b) {
  return state.factions[a].relations[b]
}
function adjustRelation(a, b, delta) {
  if (a === b) return
  const ra = relationOf(a, b)
  const rb = relationOf(b, a)
  ra.score = clamp(ra.score + delta, -100, 100)
  rb.score = clamp(rb.score + delta, -100, 100)
}
function pactOf(a, b) {
  return relationOf(a, b).pact
}
function setPact(a, b, pact, turns) {
  relationOf(a, b).pact = pact
  relationOf(a, b).pactTurns = turns
  relationOf(b, a).pact = pact
  relationOf(b, a).pactTurns = turns
}
function isProtected(a, b) {
  const p = pactOf(a, b)
  return p === 'nonaggression' || p === 'alliance' || p === 'marriage'
}

function proposalInfo(kind) {
  if (kind === 'nonaggression') return { label: '불가침 제안', cost: 20, minRel: -30, baseChance: 55, turns: 8 }
  if (kind === 'alliance') return { label: '동맹 제안', cost: 55, minRel: 15, baseChance: 40, turns: 999 }
  return { label: '혼인동맹 제안', cost: 160, minRel: 45, baseChance: 50, turns: 999 }
}

function proposePact(fromId, toId, kind) {
  const info = proposalInfo(kind)
  const f = faction(fromId)
  const rel = relationOf(fromId, toId)
  if (rel.score < info.minRel) {
    fail(`관계가 부족해 제안할 수 없습니다 (필요 관계도 ${info.minRel})`)
    return
  }
  if (f.gold < info.cost) {
    fail('금이 부족합니다.')
    return
  }
  f.gold -= info.cost
  const chance = clamp(info.baseChance + rel.score / 2, 5, 95)
  if (Math.random() * 100 < chance) {
    setPact(fromId, toId, kind, info.turns)
    adjustRelation(fromId, toId, kind === 'marriage' ? 40 : 15)
    say(`${faction(toId).name}과(와) ${info.label}이 성사되었습니다!`)
    sfx.good()
  } else {
    adjustRelation(fromId, toId, -5)
    say(`${faction(toId).name}이(가) ${info.label}을 거절했습니다.`)
    sfx.bad()
  }
}

function breakPactPenalty(attackerId, defenderId) {
  const p = pactOf(attackerId, defenderId)
  if (!p) return
  setPact(attackerId, defenderId, null, 0)
  adjustRelation(attackerId, defenderId, -50)
  say(`배신! ${faction(attackerId).name}이(가) ${faction(defenderId).name}과(와)의 약조를 깼습니다.`)
}

// ---------- Combat ----------
// ---------- Tactical battle (규칙은 battle.js, 여기는 입력 · 연출 · 화면) ----------
const TILE_W = 80
const TILE_H = 62
const GRID_X0 = MAP_X0 + (MAP_W - GRID_COLS * TILE_W) / 2
const GRID_Y0 = MAP_Y0 + 50
const REGION_BATTLE_MULT = { plain: 1.12, coast: 1.2, mountain: 1.4 } // 수비측 지형 이점
let battleFx = [] // 화살 · 불꽃 · 충격파
let battleHover = null

function tileCenter(gx, gy) {
  return { x: GRID_X0 + gx * TILE_W + TILE_W / 2, y: GRID_Y0 + gy * TILE_H + TILE_H / 2 }
}
function squadPos(sq) {
  const l = sq.lunge ? Math.sin((sq.lunge.t / sq.lunge.dur) * Math.PI) : 0
  return { x: sq.rx + (sq.lunge ? sq.lunge.dx * l : 0), y: sq.ry + (sq.lunge ? sq.lunge.dy * l : 0) }
}
function initBattleVisuals(b) {
  for (const sq of b.squads) {
    const c = tileCenter(sq.gx, sq.gy)
    sq.rx = c.x
    sq.ry = c.y
    sq.lunge = null
    sq.flash = 0
  }
  b.steps = []
  b.stepTimer = 0
  b.shake = 0
  b.banner = { text: '전투 개시!', t: 1.3 }
  battleFx = []
  battleHover = null
}
const selectedSquad = (b) => b.squads.find((sq) => sq.id === b.selectedSquadId)
function deselectBattle(b) {
  b.selectedSquadId = null
  b.mode = 'select'
  b.reachTiles = []
  b.attackableIds = []
  b.tactic = null
}
function selectSquad(b, sq) {
  b.selectedSquadId = sq.id
  b.attackableIds = targetsFrom(b, sq, sq.gx, sq.gy).map((t) => t.id)
  if (sq.moved) {
    // 이미 이동했으면 공격만 가능
    b.mode = 'targeting'
    b.reachTiles = []
    if (!b.attackableIds.length) { sq.acted = true; deselectBattle(b) }
    return
  }
  b.mode = 'moving'
  b.reachTiles = reach(b, sq)
}
function moveSquad(b, sq, tile) {
  if (tile.x !== sq.gx || tile.y !== sq.gy) playMoveSound()
  sq.gx = tile.x
  sq.gy = tile.y
  sq.movedDist = tile.steps
  sq.moved = true
}
function floatAt(sq, text, color, dy = 0) {
  const p = squadPos(sq)
  spawnFloatingText(text, p.x, p.y + dy, color)
}
function showBattleEvents(b, events) {
  events.forEach((ev, i) => {
    const sq = ev.squad
    const p = squadPos(sq)
    if (ev.type === 'burn') { spawnFloatingText(`🔥 -${ev.loss}`, p.x, p.y - 10, '#ff9a4a'); battleFx.push({ k: 'fire', x: p.x, y: p.y, t: 0, dur: 0.9 }) }
    else if (ev.type === 'fire') { spawnFloatingText(`🔥 -${ev.loss}`, p.x, p.y - 10, '#ff9a4a'); battleFx.push({ k: 'fire', x: p.x, y: p.y, t: 0, dur: 1.1 }); sq.flash = 0.4 }
    else if (ev.type === 'wiped') { spawnFloatingText('전멸!', p.x, p.y - 28 - i * 4, '#ffffff'); battleFx.push({ k: 'ring', x: p.x, y: p.y, t: 0, dur: 0.6, color: '#ffffff' }); b.shake = Math.max(b.shake, 0.3) }
    else if (ev.type === 'routed') { spawnFloatingText('패주!', p.x, p.y - 28, '#ffd36b'); battleFx.push({ k: 'ring', x: p.x, y: p.y, t: 0, dur: 0.6, color: '#ffd36b' }) }
    else if (ev.type === 'inspire') { spawnFloatingText('사기 고양!', p.x, p.y - 28, '#9fe08a'); battleFx.push({ k: 'ring', x: p.x, y: p.y, t: 0, dur: 0.7, color: '#9fe08a' }) }
    else if (ev.type === 'phalanx') { spawnFloatingText('방진!', p.x, p.y - 28, '#8ac8ff'); battleFx.push({ k: 'ring', x: p.x, y: p.y, t: 0, dur: 0.7, color: '#8ac8ff' }) }
  })
}
function doAttack(b, A, D, moved) {
  const r = applyAttack(b, A, D, { moved })
  const ap = tileCenter(A.gx, A.gy)
  const dp = tileCenter(D.gx, D.gy)
  if (r.ranged) battleFx.push({ k: 'arrow', x: ap.x, y: ap.y, tx: dp.x, ty: dp.y, t: 0, dur: 0.3 })
  else A.lunge = { t: 0, dur: 0.3, dx: (dp.x - ap.x) * 0.5, dy: (dp.y - ap.y) * 0.5 }
  D.flash = 0.35
  spawnFloatingText(`-${r.loss}`, dp.x, dp.y, '#ff6b6b')
  r.mods.filter((m) => /돌격|후방|측면|상성 우위|창벽/.test(m)).slice(0, 2).forEach((m, i) => spawnFloatingText(m, dp.x, dp.y - 24 - i * 14, '#ffe36a'))
  if (r.ret > 0) spawnFloatingText(`반격 -${r.ret}`, ap.x, ap.y, '#ffcf6b')
  playClashSound(r.ranged)
  if (r.charge || r.loss >= D.dBefore * 0.35) b.shake = Math.max(b.shake, 0.22)
  showBattleEvents(b, r.events)
  checkOutcome(b)
  return r
}
function useTactic(b, side, id, target) {
  const events = applyTactic(b, side, id, target)
  playNoiseBurst({ duration: 0.4, filterFreqFrom: 1800, filterFreqTo: 200, gain: 0.2 })
  b.banner = { text: `${TACTICS[id].icon} ${TACTICS[id].name}!`, t: 0.9 }
  showBattleEvents(b, events)
  checkOutcome(b)
}
function startTactic(b, id) {
  if (!b || b.side !== 'player' || b.resolved) return
  if (b.tacticUsed.attacker) return fail('전술은 한 턴에 한 번만 쓸 수 있습니다.')
  if (b.tp.attacker < TACTICS[id].cost) return fail(`전술 포인트가 부족합니다 (필요 ${TACTICS[id].cost}, 보유 ${b.tp.attacker}).`)
  if (!tacticTargets(b, 'attacker', id).length) return fail('쓸 수 있는 대상이 없습니다.')
  deselectBattle(b)
  b.mode = 'tactic'
  b.tactic = id
}

function handleBattleGridClick(b, gx, gy) {
  const here = squadAt(b, gx, gy)
  if (b.mode === 'tactic') {
    if (here && tacticTargets(b, 'attacker', b.tactic).includes(here)) { useTactic(b, 'attacker', b.tactic, here); deselectBattle(b) } else deselectBattle(b)
    return
  }
  if (b.mode === 'select') {
    if (here && here.side === 'attacker' && !here.acted) selectSquad(b, here)
    return
  }
  const sel = selectedSquad(b)
  if (!sel) return deselectBattle(b)
  if (b.mode === 'moving') {
    if (here && here.side === 'defender' && b.attackableIds.includes(here.id)) { doAttack(b, sel, here, 0); deselectBattle(b); return }
    const tile = b.reachTiles.find((t) => t.x === gx && t.y === gy)
    if (tile) {
      moveSquad(b, sel, tile)
      const targets = targetsFrom(b, sel, sel.gx, sel.gy)
      if (targets.length) { b.mode = 'targeting'; b.reachTiles = []; b.attackableIds = targets.map((t) => t.id) } else { sel.acted = true; deselectBattle(b) }
      return
    }
    if (here && here.side === 'attacker' && !here.acted) selectSquad(b, here)
    else deselectBattle(b)
    return
  }
  if (b.mode === 'targeting') {
    if (here && b.attackableIds.includes(here.id)) { doAttack(b, sel, here, sel.movedDist); deselectBattle(b) }
    else if (here && here.side === 'attacker' && !here.acted && here !== sel) selectSquad(b, here)
    else deselectBattle(b)
  }
}

function endPlayerBattleTurn(b) {
  if (b.resolved || b.side !== 'player') return
  deselectBattle(b)
  b.side = 'enemy'
  beginEnemyTurn(b)
}
// 적 턴: 한 부대씩 움직이고 때리는 것을 보여 준다
function beginEnemyTurn(b) {
  b.banner = { text: '적군의 턴', t: 1.0 }
  sfx.enemyTurn()
  showBattleEvents(b, startSideTurn(b, 'defender'))
  checkOutcome(b)
  b.steps = []
  b.steps.push({ wait: 0.9, fn: () => {} })
  b.steps.push({
    wait: 0.8,
    fn: () => {
      const t = aiTactic(b, 'defender')
      if (t) useTactic(b, 'defender', t.id, t.target)
    },
  })
  const ids = sideSquads(b, 'defender').sort((a, c) => c.count - a.count).map((sq) => sq.id)
  for (const id of ids) {
    b.steps.push({
      wait: 0.5,
      fn: () => {
        const sq = b.squads.find((x) => x.id === id)
        if (!sq || !isActive(sq)) return
        sq.plan = aiPlanSquad(b, sq)
        moveSquad(b, sq, sq.plan.tile)
      },
    })
    b.steps.push({
      wait: 0.75,
      fn: () => {
        const sq = b.squads.find((x) => x.id === id)
        if (!sq || !isActive(sq)) return
        const options = targetsFrom(b, sq, sq.gx, sq.gy)
        const plan = sq.plan && sq.plan.target
        const tg = plan && isActive(plan) && options.includes(plan) ? plan : options.sort((a, c) => a.count - c.count)[0]
        if (tg) doAttack(b, sq, tg, sq.movedDist)
        sq.acted = true
      },
    })
  }
  b.steps.push({ wait: 0.1, fn: () => endEnemyTurn(b) })
}
function endEnemyTurn(b) {
  if (b.resolved) return
  b.turn += 1
  if (b.turn > b.maxTurns) { b.resolved = true; b.outcome = 'defender'; return }
  b.side = 'player'
  b.banner = { text: `아군의 턴 ${b.turn}/${b.maxTurns}`, t: 1.1 }
  showBattleEvents(b, startSideTurn(b, 'attacker'))
  checkOutcome(b)
}
function updateBattle(dt) {
  const b = state.battle
  if (!b) return
  for (const sq of b.squads) {
    const c = tileCenter(sq.gx, sq.gy)
    const k = Math.min(1, dt * 9)
    sq.rx += (c.x - sq.rx) * k
    sq.ry += (c.y - sq.ry) * k
    if (sq.lunge) { sq.lunge.t += dt; if (sq.lunge.t >= sq.lunge.dur) sq.lunge = null }
    if (sq.flash > 0) sq.flash = Math.max(0, sq.flash - dt)
  }
  battleFx = battleFx.filter((f) => (f.t += dt) < f.dur)
  if (b.banner) { b.banner.t -= dt; if (b.banner.t <= 0) b.banner = null }
  b.shake = Math.max(0, b.shake - dt)
  if (b.steps && b.steps.length && !b.resolved) {
    b.stepTimer -= dt
    if (b.stepTimer <= 0) { const st = b.steps.shift(); st.fn(); b.stepTimer = st.wait }
  } else if (b.resolved) b.steps = []
}

function sidePower(troops, general, terrainMult, tacticId, isAmbushSuccess) {
  let power = 0
  for (const type of ['spear', 'bow', 'cavalry']) {
    const count = troops[type]
    if (count <= 0) continue
    let unitPower = UNIT_BASE_POWER[type]
    if (tacticId === 'volley' && type === 'bow') unitPower *= 1.5
    power += count * unitPower
  }
  power *= 1 + general.lead / 220
  power *= terrainMult
  if (tacticId === 'charge') power *= 1.3
  if (isAmbushSuccess) power *= 1.8
  return power
}

function counterMultiplier(attackTroops, defendTroops) {
  const defTotal = totalTroops(defendTroops) || 1
  let bonus = 0
  for (const type of ['spear', 'bow', 'cavalry']) {
    const countered = UNIT_COUNTER[type]
    const share = defendTroops[countered] / defTotal
    bonus += share * 0.4 * (attackTroops[type] / (totalTroops(attackTroops) || 1))
  }
  return 1 + bonus
}

function startBattle(fromId, toId, sentTroops) {
  const from = region(fromId)
  const to = region(toId)
  const b = createBattle({
    fromId, toId, attackerOwner: from.owner, defenderOwner: to.owner,
    attackerTroops: sentTroops, defenderTroops: { spear: to.spear, bow: to.bow, cavalry: to.cavalry },
    terrain: to.terrain, leadAtt: from.general.lead, leadDef: to.general.lead, regionMult: REGION_BATTLE_MULT[to.terrain] || 1.1,
  })
  initBattleVisuals(b)
  state.battle = b
  state.phase = 'battle'
}

function applyProportionalLoss(troops, loss) {
  const total = totalTroops(troops)
  if (total <= 0 || loss <= 0) return
  for (const type of ['spear', 'bow', 'cavalry']) {
    const share = troops[type] / total
    troops[type] = Math.max(0, Math.round(troops[type] - loss * share))
  }
}

function finishBattle() {
  const b = state.battle
  const from = region(b.fromId)
  const to = region(b.toId)
  const defenderWasOwner = to.owner
  const defenderFactionAlive = defenderWasOwner ? faction(defenderWasOwner) : null

  const attackerTroops = { spear: 0, bow: 0, cavalry: 0 }
  const defenderTroops = { spear: 0, bow: 0, cavalry: 0 }
  for (const s of b.squads) {
    if (s.count <= 0) continue
    const n = s.fled ? Math.round(s.count * 0.6) : s.count // 패주한 부대는 병력 일부만 수습한다
    if (s.side === 'attacker') attackerTroops[s.type] += n
    else defenderTroops[s.type] += n
  }
  const battleSummary = `아군 손실 ${b.stats.lost.attacker} · 적 손실 ${b.stats.lost.defender}${b.stats.routed.defender ? ` · 패주 ${b.stats.routed.defender}부대` : ''}`

  if (b.outcome === 'attacker') {
    to.owner = from.owner
    to.spear = attackerTroops.spear
    to.bow = attackerTroops.bow
    to.cavalry = attackerTroops.cavalry
    to.security = 20
    const joinRoll = Math.random() < 0.3
    if (!(joinRoll && defenderWasOwner)) {
      to.general = makeWeakGarrisonGeneral()
    }
    say(`${region(b.toId).name}을(를) 점령했습니다!`)
    if (defenderFactionAlive) adjustRelation(b.attackerOwner, defenderWasOwner, -25)
    checkFactionSurvival(defenderWasOwner)
    playVictorySound()
  } else {
    to.spear = defenderTroops.spear
    to.bow = defenderTroops.bow
    to.cavalry = defenderTroops.cavalry
    from.spear += attackerTroops.spear
    from.bow += attackerTroops.bow
    from.cavalry += attackerTroops.cavalry
    say(`${region(b.toId).name} 공략에 실패했습니다. 살아남은 병력을 물렸습니다.`)
    playDefeatSound()
  }
  state.toast = `${state.toast || ''} (${battleSummary})`
  state.battle = null
  state.phase = 'map'
  state.selectedRegionId = null
  checkVictoryConditions()
}

function checkFactionSurvival(factionId) {
  if (!factionId) return
  const owns = state.regions.some((r) => r.owner === factionId)
  if (!owns && faction(factionId).alive) {
    faction(factionId).alive = false
    say(`${faction(factionId).name}이(가) 멸망했습니다.`)
  }
}

// ---------- Turn resolution ----------
function regionCountFor(factionId) {
  return state.regions.filter((r) => r.owner === factionId).length
}

function checkVictoryConditions() {
  for (const id of FACTION_ORDER) {
    if (regionCountFor(id) === state.regions.length) {
      state.phase = 'ending'; clearSave()
      state.gameOverText =
        id === 'player'
          ? '천하통일! 당신의 세력이 천하를 평정했습니다.\n\n— 승리 —'
          : `${faction(id).name}이(가) 천하를 통일했습니다.\n\n— 패배 —`
      return
    }
  }
  if (regionCountFor('player') === 0) {
    state.phase = 'ending'; clearSave()
    state.gameOverText = '모든 영지를 잃었습니다.\n\n— 패배 —'
    return
  }
  if (state.turnCount >= MAX_SEASONS) {
    const ranking = FACTION_ORDER.map((id) => ({ id, count: regionCountFor(id) })).sort((a, b) => b.count - a.count)
    const top = ranking[0]
    state.phase = 'ending'; clearSave()
    state.gameOverText =
      top.id === 'player'
        ? `${MAX_SEASONS}계절이 지났습니다. 당신의 세력이 가장 많은 영지를 지배하며 당대 최강으로 남았습니다.\n\n— 승리 —`
        : `${MAX_SEASONS}계절이 지났습니다. ${faction(top.id).name}이(가) 당대 최강으로 남았습니다.\n\n— 패배 —`
  }
}

function runAiFaction(factionId) {
  const f = faction(factionId)
  if (!f.alive) return
  const myRegions = state.regions.filter((r) => r.owner === factionId)
  if (myRegions.length === 0) return

  for (const r of myRegions) {
    const focus = f.personality
    const want =
      focus === 'cavalry' ? 'defense' : focus === 'commerce' ? 'commerce' : focus === 'agriculture' ? 'agriculture' : 'commerce'
    const cost = devCost(r[want], 45)
    if (f.gold >= cost && r[want] < 5 && Math.random() < 0.7) {
      f.gold -= cost
      r[want] += 1
    } else if (f.gold >= 30 && totalTroops(r) < troopCap(r)) {
      const type = focus === 'cavalry' ? 'cavalry' : focus === 'agriculture' ? 'spear' : 'bow'
      const c = UNIT_COST[type]
      if (f.gold >= c.gold * RECRUIT_BATCH && f.rice >= c.rice * RECRUIT_BATCH) {
        f.gold -= c.gold * RECRUIT_BATCH
        f.rice -= c.rice * RECRUIT_BATCH
        r[type] += RECRUIT_BATCH
      }
    }
  }

  if (Math.random() < 0.25) {
    for (const otherId of FACTION_ORDER) {
      if (otherId === factionId || !faction(otherId).alive) continue
      const rel = relationOf(factionId, otherId)
      if (rel.pact) continue
      if (rel.score >= 20 && Math.random() < 0.5) {
        proposePact(factionId, otherId, 'nonaggression')
        break
      }
    }
  }

  for (const r of myRegions) {
    if (totalTroops(r) < 30) continue
    const targets = NEIGHBORS[r.id]
      .map((id) => region(id))
      .filter((t) => t.owner !== factionId && !(t.owner && isProtected(factionId, t.owner)))
    if (targets.length === 0) continue
    targets.sort((a, b) => totalTroops(a) - totalTroops(b))
    const target = targets[0]
    if (totalTroops(target) * 1.3 < totalTroops(r)) {
      if (target.owner) breakPactPenalty(factionId, target.owner)
      const sendRatio = 0.75
      const sent = {
        spear: Math.round(r.spear * sendRatio),
        bow: Math.round(r.bow * sendRatio),
        cavalry: Math.round(r.cavalry * sendRatio),
      }
      r.spear -= sent.spear
      r.bow -= sent.bow
      r.cavalry -= sent.cavalry
      aiResolveBattleInstant(r.id, target.id, sent)
      break
    }
  }
}

function aiResolveBattleInstant(fromId, toId, sentTroops) {
  const from = region(fromId)
  const to = region(toId)
  const attackerOwner = from.owner
  const attGeneral = from.general
  const defGeneral = to.general
  const terrainMult = TERRAIN_DEFENSE_MULT[to.terrain]
  const attacker = { ...sentTroops }
  const defender = { spear: to.spear, bow: to.bow, cavalry: to.cavalry }
  let rounds = 0
  while (totalTroops(attacker) > 0 && totalTroops(defender) > 0 && rounds < 5) {
    rounds += 1
    const counterMult = counterMultiplier(attacker, defender)
    const attPower = sidePower(attacker, attGeneral, 1, 'charge', false) * counterMult
    const defPower = sidePower(defender, defGeneral, terrainMult, 'defend', false) * counterMultiplier(defender, attacker)
    const K = 0.045
    applyProportionalLoss(defender, Math.min(attPower * K, totalTroops(defender)))
    applyProportionalLoss(attacker, Math.min(defPower * K * 0.6, totalTroops(attacker)))
  }
  if (totalTroops(defender) <= 0 && totalTroops(attacker) > 0) {
    const defenderWasOwner = to.owner
    to.owner = attackerOwner
    to.spear = attacker.spear
    to.bow = attacker.bow
    to.cavalry = attacker.cavalry
    to.security = 20
    to.general = Math.random() < 0.3 ? to.general : makeWeakGarrisonGeneral()
    if (defenderWasOwner) adjustRelation(attackerOwner, defenderWasOwner, -25)
    pushTurnEvent(`${faction(attackerOwner).name}이(가) ${to.name}을(를) 점령했습니다.`)
    checkFactionSurvival(defenderWasOwner)
  } else {
    to.spear = defender.spear
    to.bow = defender.bow
    to.cavalry = defender.cavalry
    from.spear += attacker.spear
    from.bow += attacker.bow
    from.cavalry += attacker.cavalry
    pushTurnEvent(`${faction(attackerOwner).name}의 ${to.name} 공격이 격퇴되었습니다.`)
  }
}

let turnEvents = []
function pushTurnEvent(text) {
  turnEvents.push(text)
}

function endTurn() {
  if (state.phase !== 'map') return
  turnEvents = []
  const pf0 = faction('player')
  const before = { gold: pf0.gold, rice: pf0.rice, regions: regionCountFor('player') }

  for (const r of state.regions) {
    if (!r.owner) continue
    const f = faction(r.owner)
    f.gold += goldIncome(r)
    f.rice += riceIncome(r)
    r.security = clamp(r.security + (r.security < 70 ? 6 : 1), 0, 100)
    if (r.security < 30 && Math.random() < 0.12) {
      r.owner = null
      r.general = makeWeakGarrisonGeneral()
      r.security = 55
      pushTurnEvent(`치안 붕괴로 ${r.name}에서 반란이 일어나 독립했습니다!`)
    }
  }

  for (const a of FACTION_ORDER) {
    for (const b of FACTION_ORDER) {
      if (a >= b) continue
      const rel = relationOf(a, b)
      if (rel.pact && rel.pact !== 'alliance' && rel.pact !== 'marriage') {
        rel.pactTurns -= 1
        if (rel.pactTurns <= 0) {
          setPact(a, b, null, 0)
          pushTurnEvent(`${faction(a).name}와(과) ${faction(b).name}의 불가침이 만료되었습니다.`)
        }
      }
    }
  }

  for (const id of FACTION_ORDER) {
    if (id === 'player') continue
    runAiFaction(id)
  }

  const pf1 = faction('player')
  state.report = { gold: Math.round(pf1.gold - before.gold), rice: Math.round(pf1.rice - before.rice), events: turnEvents.slice(0, 5), more: Math.max(0, turnEvents.length - 5), regionDelta: regionCountFor('player') - before.regions }

  state.turnCount += 1
  state.season = (state.season + 1) % 4
  if (state.season === 0) state.year += 1

  checkVictoryConditions()
  if (state.phase === 'map') {
    state.selectedRegionId = null
    state.phase = 'turnStart'
    saveGame()
    sfx.gong()
    if (state.report.regionDelta < 0) sfx.alarm()
  }
}

// ---------- Player actions ----------
function investDevelopment(regionId, kind) {
  const r = region(regionId)
  if (!r || r.owner !== 'player') return
  if (r[kind] >= 5) {
    fail('이미 최대 단계입니다.')
    return
  }
  const cost = devCost(r[kind], kind === 'defense' ? 55 : 45)
  const f = faction('player')
  if (f.gold < cost) {
    fail('금이 부족합니다.')
    return
  }
  f.gold -= cost
  r[kind] += 1
  sfx.build()
  say(`${r.name}: ${kind === 'agriculture' ? '농업' : kind === 'commerce' ? '상업' : '축성'} 투자 완료`)
}

function recruit(regionId, type) {
  const r = region(regionId)
  if (!r || r.owner !== 'player') return
  if (totalTroops(r) + RECRUIT_BATCH > troopCap(r)) {
    fail('이 영지의 병력 상한에 도달했습니다. (농업을 올리면 상한이 늘어납니다)')
    return
  }
  const c = UNIT_COST[type]
  const f = faction('player')
  const goldCost = c.gold * RECRUIT_BATCH
  const riceCost = c.rice * RECRUIT_BATCH
  if (f.gold < goldCost || f.rice < riceCost) {
    fail('금 또는 쌀이 부족합니다.')
    return
  }
  f.gold -= goldCost
  f.rice -= riceCost
  r[type] += RECRUIT_BATCH
  say(`${UNIT_LABEL[type]} ${RECRUIT_BATCH}명을 모병했습니다.`)
  sfx.recruit()
}

function beginAttackTargeting(regionId) {
  const r = region(regionId)
  if (!r || r.owner !== 'player') return
  if (totalTroops(r) < 10) {
    fail('출진할 병력이 부족합니다.')
    return
  }
  state.attackFromId = regionId
  state.phase = 'targeting'
  sfx.click()
}

function cancelTargeting() {
  state.attackFromId = null
  state.phase = 'map'
}

// Reverse flow for the "이 영지로 출진" button: the player selected an
// enemy/neutral region first, so pick the strongest adjacent owned region
// to attack from instead of making them re-select it on the map.
function attackFromNeighbor(targetId) {
  const target = region(targetId)
  if (!target || target.owner === 'player') return
  if (target.owner && isProtected('player', target.owner)) {
    fail('불가침/동맹 관계라 공격할 수 없습니다. (파기하려면 먼저 외교에서 확인하세요)')
    return
  }
  const ownedNeighborIds = NEIGHBORS[targetId].filter((id) => region(id).owner === 'player')
  if (ownedNeighborIds.length === 0) return
  const fromId = ownedNeighborIds.reduce((best, id) => (totalTroops(region(id)) > totalTroops(region(best)) ? id : best), ownedNeighborIds[0])
  if (totalTroops(region(fromId)) < 10) {
    fail('출진할 병력이 부족합니다.')
    return
  }
  state.pendingAttack = { fromId, toId: targetId }
  state.phase = 'forceSelect'
}

function chooseAttackTarget(targetId) {
  const fromId = state.attackFromId
  if (!fromId) return
  if (!NEIGHBORS[fromId].includes(targetId)) return
  const target = region(targetId)
  if (target.owner === 'player') return
  if (target.owner && isProtected('player', target.owner)) {
    fail('불가침/동맹 관계라 공격할 수 없습니다. (파기하려면 먼저 외교에서 확인하세요)')
    return
  }
  state.pendingAttack = { fromId, toId: targetId }
  state.phase = 'forceSelect'
}

function launchAttack(sendRatio) {
  const { fromId, toId } = state.pendingAttack
  const from = region(fromId)
  const sent = {
    spear: Math.round(from.spear * sendRatio),
    bow: Math.round(from.bow * sendRatio),
    cavalry: Math.round(from.cavalry * sendRatio),
  }
  if (totalTroops(sent) < 5) {
    fail('보낼 병력이 너무 적습니다.')
    return
  }
  from.spear -= sent.spear
  from.bow -= sent.bow
  from.cavalry -= sent.cavalry
  if (region(toId).owner) breakPactIfNeeded('player', region(toId).owner)
  sfx.horn()
  startBattle(fromId, toId, sent)
  state.attackFromId = null
  state.pendingAttack = null
}
function breakPactIfNeeded(a, b) {
  if (pactOf(a, b)) breakPactPenalty(a, b)
}

// ---------- Input ----------
import {
  GRID_COLS, GRID_ROWS, TILE, TACTICS, UNIT_NAME, cheb, createBattle, isActive, squadAt, sideSquads, reach, targetsFrom, calcAttack, applyAttack,
  tacticTargets, canUseTactic, applyTactic, startSideTurn, checkOutcome, aiTactic, aiPlanSquad, attackRange,
} from './battle.js'

const canvas = document.getElementById('game')
const ctx = canvas.getContext('2d')
// 창 크기에 맞춰 화면을 키운다 (논리 좌표는 그대로 980x640, 확대해도 흐려지지 않게 해상도도 함께 올린다)
let SCALE = 1
function fitCanvas() {
  const hint = document.getElementById('hint')
  const availW = window.innerWidth - 16
  const availH = window.innerHeight - (hint ? hint.offsetHeight : 40) - 24
  const css = Math.max(0.5, Math.min(availW / CANVAS_W, availH / CANVAS_H, 2.6))
  canvas.style.width = Math.floor(CANVAS_W * css) + 'px'
  canvas.style.height = Math.floor(CANVAS_H * css) + 'px'
  SCALE = Math.max(1, Math.min(2.5, css * (window.devicePixelRatio || 1)))
  canvas.width = Math.round(CANVAS_W * SCALE)
  canvas.height = Math.round(CANVAS_H * SCALE)
}
window.addEventListener('resize', fitCanvas)
fitCanvas()

function regionAt(mx, my) {
  for (const r of state.regions) {
    const d = Math.hypot(mx - r.x - MAP_X0, my - r.y - MAP_Y0)
    if (d < 30) return r
  }
  return null
}

function bottomButtons() {
  const list = []
  const y0 = BOTTOM_Y0 + 8
  const yp = BOTTOM_Y0 + 42 // 안내 문구 아래에서 시작하는 단계(출진·외교 등)의 버튼 줄
  if (state.phase === 'map' && state.selectedRegionId) {
    const r = region(state.selectedRegionId)
    const isMine = r.owner === 'player'
    const isNeighborMine = NEIGHBORS[r.id].some((id) => region(id).owner === 'player')
    const f = faction('player')
    const X = 348
    if (isMine) {
      const dev = (id, name, kind, base, x) => {
        const cost = devCost(r[kind], base)
        const maxed = r[kind] >= 5
        list.push({ id, label: maxed ? `${name} (최대)` : `${name} · ${cost}금`, x, y: BOTTOM_Y0 + 30, w: 136, h: 32, off: maxed || f.gold < cost })
      }
      dev('dev_agri', '농업 투자', 'agriculture', 45, X)
      dev('dev_comm', '상업 투자', 'commerce', 45, X + 142)
      dev('dev_def', '축성', 'defense', 55, X + 284)
      const rec = (id, type, x) => {
        const c = UNIT_COST[type]
        const gold = c.gold * RECRUIT_BATCH
        const rice = c.rice * RECRUIT_BATCH
        list.push({ id, label: `${UNIT_LABEL[type]} +${RECRUIT_BATCH}`, sub: `${gold}금 · ${rice}쌀`, x, y: BOTTOM_Y0 + 84, w: 136, h: 38, off: f.gold < gold || f.rice < rice || totalTroops(r) + RECRUIT_BATCH > troopCap(r) })
      }
      rec('recruit_spear', 'spear', X)
      rec('recruit_bow', 'bow', X + 142)
      rec('recruit_cav', 'cavalry', X + 284)
      list.push({ id: 'attack', label: '⚔ 출진 (인접 영지 공격)', x: X, y: BOTTOM_Y0 + 138, w: 420, h: 34, kind: 'danger' })
    } else if (isNeighborMine) {
      list.push({ id: 'attack_from_neighbor', label: '⚔ 이 영지로 출진', x: X, y: BOTTOM_Y0 + 30, w: 420, h: 44, kind: 'danger' })
    }
  }
  if (state.phase === 'targeting') {
    list.push({ id: 'cancel_target', label: '출진 취소', x: 16, y: yp, w: 140, h: 34 })
  }
  if (state.phase === 'forceSelect') {
    list.push({ id: 'send_30', label: '소수 정예 (30%)', x: 16, y: yp, w: 170, h: 38 })
    list.push({ id: 'send_60', label: '절반 출진 (60%)', x: 196, y: yp, w: 170, h: 38 })
    list.push({ id: 'send_100', label: '전군 출진 (100%)', x: 376, y: yp, w: 170, h: 38, kind: 'danger' })
    list.push({ id: 'cancel_force', label: '취소', x: 556, y: yp, w: 100, h: 38 })
  }
  if (state.phase === 'battle' && state.battle && !state.battle.resolved && state.battle.side === 'player') {
    const bb = state.battle
    ;['fire', 'inspire', 'phalanx'].forEach((id, i) => {
      list.push({ id: `tactic_${id}`, label: `${TACTICS[id].icon} ${TACTICS[id].name} (${TACTICS[id].cost})`, x: 16 + i * 150, y: BOTTOM_Y0 + 90, w: 140, h: 38, tactic: id, off: !canUseTactic(bb, 'attacker', id) })
    })
    list.push({ id: 'end_battle_turn', label: '턴 종료', x: CANVAS_W - 170, y: BOTTOM_Y0 + 90, w: 150, h: 38, kind: 'primary' })
  }
  if (state.phase === 'battle' && state.battle && state.battle.resolved) {
    list.push({ id: 'close_battle', label: '계속 ▶', x: 16, y: BOTTOM_Y0 + 90, w: 130, h: 38, kind: 'primary' })
  }
  if (state.phase === 'map') {
    list.push({ id: 'end_turn', label: `턴 종료  ▶`, sub: `${SEASON_NAMES[state.season]} ${state.year}년 → 다음 계절`, x: CANVAS_W - 204, y: BOTTOM_Y0 + 118, w: 188, h: 50, kind: 'primary' })
  }
  if (state.phase === 'diplomacy') {
    const fid = state.diplomacyFactionId
    let x = 16
    for (const kind of ['nonaggression', 'alliance', 'marriage']) {
      const info = proposalInfo(kind)
      list.push({ id: `propose_${kind}`, label: `${info.label} · ${info.cost}금`, x, y: yp, w: 170, h: 38, off: faction('player').gold < info.cost })
      x += 180
    }
    list.push({ id: 'close_diplomacy', label: '닫기', x, y: yp, w: 100, h: 38 })
  }
  return list
}

function handleBottomClick(id) {
  if (id === 'dev_agri') investDevelopment(state.selectedRegionId, 'agriculture')
  else if (id === 'dev_comm') investDevelopment(state.selectedRegionId, 'commerce')
  else if (id === 'dev_def') investDevelopment(state.selectedRegionId, 'defense')
  else if (id === 'recruit_spear') recruit(state.selectedRegionId, 'spear')
  else if (id === 'recruit_bow') recruit(state.selectedRegionId, 'bow')
  else if (id === 'recruit_cav') recruit(state.selectedRegionId, 'cavalry')
  else if (id === 'attack') beginAttackTargeting(state.selectedRegionId)
  else if (id === 'attack_from_neighbor') attackFromNeighbor(state.selectedRegionId)
  else if (id === 'cancel_target') cancelTargeting()
  else if (id === 'send_30') launchAttack(0.3)
  else if (id === 'send_60') launchAttack(0.6)
  else if (id === 'send_100') launchAttack(1.0)
  else if (id === 'cancel_force') {
    state.pendingAttack = null
    state.phase = 'map'
  } else if (id.startsWith('tactic_')) {
    startTactic(state.battle, id.slice(7))
  } else if (id === 'end_battle_turn') {
    endPlayerBattleTurn(state.battle)
  } else if (id === 'close_battle') {
    finishBattle()
  } else if (id === 'end_turn') endTurn()
  else if (id === 'propose_nonaggression') proposePact('player', state.diplomacyFactionId, 'nonaggression')
  else if (id === 'propose_alliance') proposePact('player', state.diplomacyFactionId, 'alliance')
  else if (id === 'propose_marriage') proposePact('player', state.diplomacyFactionId, 'marriage')
  else if (id === 'close_diplomacy') {
    state.diplomacyFactionId = null
    state.phase = 'map'
  }
}

function rankingRowAt(mx, my) {
  const x0 = PANEL_X0 + 10
  let y = MAP_Y0 + 150
  for (const id of FACTION_ORDER) {
    if (id === 'player') {
      y += 24
      continue
    }
    if (mx >= x0 && mx <= x0 + PANEL_W - 20 && my >= y - 14 && my <= y + 6) return id
    y += 24
  }
  return null
}

let mapHoverId = null
let mouseLogical = { x: 0, y: 0 }
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect()
  const mx = ((e.clientX - rect.left) * CANVAS_W) / rect.width
  const my = ((e.clientY - rect.top) * CANVAS_H) / rect.height
  mouseLogical = { x: mx, y: my }
  if (state.phase === 'map' || state.phase === 'targeting') {
    const r = regionAt(mx, my)
    mapHoverId = r ? r.id : null
  } else mapHoverId = null
  const overBtn = bottomButtons().some((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h)
  const overFaction = state.phase === 'map' && rankingRowAt(mx, my)
  canvas.style.cursor = mapHoverId || overBtn || overFaction || state.phase === 'title' || state.phase === 'turnStart' ? 'pointer' : 'default'
  if (state.phase !== 'battle' || !state.battle) { battleHover = null; return }
  const gx = Math.floor((mx - GRID_X0) / TILE_W)
  const gy = Math.floor((my - GRID_Y0) / TILE_H)
  battleHover = gx >= 0 && gx < GRID_COLS && gy >= 0 && gy < GRID_ROWS ? { gx, gy } : null
})
canvas.addEventListener('mouseleave', () => { battleHover = null; mapHoverId = null })
canvas.addEventListener('contextmenu', (e) => {
  if (state.phase === 'battle' && state.battle) { e.preventDefault(); deselectBattle(state.battle) }
})
canvas.addEventListener('click', (e) => {
  ensureAudio()
  const rect = canvas.getBoundingClientRect()
  const scaleX = CANVAS_W / rect.width
  const scaleY = CANVAS_H / rect.height
  const mx = (e.clientX - rect.left) * scaleX
  const my = (e.clientY - rect.top) * scaleY

  if (state.phase === 'title') {
    const cb = continueButtonRect()
    if (cb && mx >= cb.x && mx <= cb.x + cb.w && my >= cb.y && my <= cb.y + cb.h) {
      if (continueGame()) return
    }
    state = { ...makeInitialState(), phase: 'intro' }
    return
  }
  if (state.phase === 'intro') {
    state.phase = 'turnStart'
    return
  }
  if (state.phase === 'turnStart') {
    state.phase = 'map'
    return
  }
  if (state.phase === 'ending') {
    return
  }

  const btn = bottomButtons().find((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h)
  if (btn) {
    handleBottomClick(btn.id)
    return
  }

  if (state.phase === 'map') {
    const rid = rankingRowAt(mx, my)
    if (rid) {
      state.diplomacyFactionId = rid
      state.phase = 'diplomacy'
      sfx.click()
      return
    }
    const r = regionAt(mx, my)
    state.selectedRegionId = r ? r.id : null
    if (r) sfx.click()
    return
  }
  if (state.phase === 'battle' && state.battle && !state.battle.resolved && state.battle.side === 'player') {
    const gx = Math.floor((mx - GRID_X0) / TILE_W)
    const gy = Math.floor((my - GRID_Y0) / TILE_H)
    if (gx >= 0 && gx < GRID_COLS && gy >= 0 && gy < GRID_ROWS) {
      handleBattleGridClick(state.battle, gx, gy)
    }
    return
  }
  if (state.phase === 'targeting') {
    const r = regionAt(mx, my)
    if (r) chooseAttackTarget(r.id)
    return
  }
})

let resetArmedAt = 0
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  ensureAudio()
  const k = e.key.toLowerCase()
  if (e.key === 'Escape') {
    if (state.phase === 'battle' && state.battle) deselectBattle(state.battle)
    else if (state.phase === 'targeting') cancelTargeting()
    else if (state.phase === 'forceSelect') { state.pendingAttack = null; state.phase = 'map' }
    else if (state.phase === 'diplomacy') { state.diplomacyFactionId = null; state.phase = 'map' }
    else if (state.phase === 'map') state.selectedRegionId = null
  }
  if (e.key === ' ' || e.key === 'Enter') {
    if (state.phase === 'turnStart') { state.phase = 'map'; e.preventDefault() }
    else if (state.phase === 'intro') { state.phase = 'turnStart'; e.preventDefault() }
    else if (state.phase === 'title') { state = { ...makeInitialState(), phase: 'intro' }; e.preventDefault() }
  }
  if (k === 't' && state.phase === 'map') endTurn()
  if (k === 'r') {
    // 실수로 눌러 진행이 날아가지 않도록 3초 안에 한 번 더 눌러야 재시작
    const now = performance.now()
    if (state.phase === 'title' || now - resetArmedAt < 3000) { state = makeInitialState(); resetArmedAt = 0 }
    else { resetArmedAt = now; say('R 을 한 번 더 누르면 처음부터 다시 시작합니다.') }
  }
  if (state.phase === 'title' && (e.key.toLowerCase() === 'c' || e.code === 'KeyC')) continueGame()
  if (e.code === 'KeyB') say(toggleMusic() ? '배경음악 켜짐 (B)' : '배경음악 꺼짐 (B)')
  if (e.code === 'KeyM') {
    soundMuted = !soundMuted
    if (masterGain) masterGain.gain.value = soundMuted ? 0 : 0.4
    say(soundMuted ? '소리 꺼짐 (M)' : '소리 켜짐 (M)')
  }
})

// ---------- Rendering ----------
function worldToCanvas(r) {
  return { x: r.x + MAP_X0, y: r.y + MAP_Y0 }
}

function territoryPath(cx, cy, shape) {
  ctx.beginPath()
  shape.forEach(([dx, dy], i) => {
    const x = cx + dx
    const y = cy + dy
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
}

// ───────────────────────── 지도 그래픽 ─────────────────────────
function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// 바다 + 대륙(해안선) + 숲/산/강/나침반을 한 번만 그려 두고 매 프레임 복사한다
let mapBackdrop = null
function buildMapBackdrop() {
  const c = document.createElement('canvas')
  c.width = CANVAS_W
  c.height = CANVAS_H
  const g = c.getContext('2d')
  const rnd = seeded(7)
  // 바다
  const sea = g.createLinearGradient(0, 0, 0, CANVAS_H)
  sea.addColorStop(0, '#7fb6bb')
  sea.addColorStop(1, '#5a97a4')
  g.fillStyle = sea
  g.fillRect(0, 0, CANVAS_W, CANVAS_H)
  g.strokeStyle = 'rgba(255,255,255,0.18)'
  g.lineWidth = 1.5
  for (let i = 0; i < 90; i++) {
    const x = rnd() * CANVAS_W
    const y = rnd() * CANVAS_H
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + 7, y - 4, x + 14, y)
    g.quadraticCurveTo(x + 21, y + 4, x + 28, y)
    g.stroke()
  }
  // 대륙: 둥근 외곽선(해안) — 지도 영역보다 약간 크게
  const cx = MAP_X0 + MAP_W / 2
  const cy = MAP_Y0 + MAP_H / 2
  const pts = []
  const N = 46
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const wob = 1 + Math.sin(a * 3 + 1) * 0.045 + Math.sin(a * 7) * 0.03 + (rnd() - 0.5) * 0.04
    pts.push([cx + Math.cos(a) * (MAP_W / 2 + 120) * wob, cy + Math.sin(a) * (MAP_H / 2 + 70) * wob])
  }
  const land = () => {
    g.beginPath()
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % N]
      const mx = (x + nx) / 2
      const my = (y + ny) / 2
      if (i === 0) g.moveTo((pts[N - 1][0] + x) / 2, (pts[N - 1][1] + y) / 2)
      g.quadraticCurveTo(x, y, mx, my)
    })
    g.closePath()
  }
  // 얕은 물 + 해안 그림자
  g.save()
  g.shadowColor = 'rgba(30,70,80,0.55)'
  g.shadowBlur = 22
  land()
  g.fillStyle = '#c8bb8a'
  g.fill()
  g.restore()
  land()
  g.lineWidth = 12
  g.strokeStyle = 'rgba(190,230,230,0.35)'
  g.stroke()
  const grd = g.createRadialGradient(cx, cy, 40, cx, cy, 460)
  grd.addColorStop(0, '#efe3bd')
  grd.addColorStop(0.7, '#e2d3a2')
  grd.addColorStop(1, '#cdbb86')
  land()
  g.fillStyle = grd
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = '#7a6638'
  g.stroke()
  // 종이 질감(점 + 섬유)
  g.save()
  land()
  g.clip()
  for (let i = 0; i < 1700; i++) {
    g.fillStyle = `rgba(${90 + rnd() * 40},${70 + rnd() * 30},40,${0.03 + rnd() * 0.05})`
    g.fillRect(rnd() * CANVAS_W, rnd() * CANVAS_H, 1 + rnd() * 2, 1 + rnd() * 2)
  }
  g.strokeStyle = 'rgba(120,95,50,0.07)'
  g.lineWidth = 1
  for (let i = 0; i < 90; i++) {
    const x = rnd() * CANVAS_W
    const y = rnd() * CANVAS_H
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 30)
    g.stroke()
  }
  // 강: 지도를 가로지르는 푸른 곡선
  g.lineCap = 'round'
  for (const [pathPts, w] of [[[[MAP_X0 + 120, MAP_Y0 + 40], [MAP_X0 + 260, MAP_Y0 + 120], [MAP_X0 + 330, MAP_Y0 + 210], [MAP_X0 + 520, MAP_Y0 + 250], [MAP_X0 + 690, MAP_Y0 + 330]], 7], [[[MAP_X0 + 420, MAP_Y0 + 10], [MAP_X0 + 470, MAP_Y0 + 90], [MAP_X0 + 520, MAP_Y0 + 200]], 4]]) {
    g.beginPath()
    g.moveTo(pathPts[0][0], pathPts[0][1])
    for (let i = 1; i < pathPts.length; i++) {
      const [px, py] = pathPts[i - 1]
      const [qx, qy] = pathPts[i]
      g.quadraticCurveTo(px + (qx - px) * 0.5, py - 18, qx, qy)
    }
    g.strokeStyle = 'rgba(96,150,170,0.85)'
    g.lineWidth = w
    g.stroke()
    g.strokeStyle = 'rgba(170,215,225,0.6)'
    g.lineWidth = w * 0.4
    g.stroke()
  }
  // 숲과 산 (영지 근처는 피한다)
  const centers = REGION_DEFS.map((r) => [r.x + MAP_X0, r.y + MAP_Y0])
  const free = (x, y, d) => centers.every(([rx, ry]) => Math.hypot(x - rx, y - ry) > d)
  for (let i = 0; i < 70; i++) {
    const x = MAP_X0 + 10 + rnd() * (MAP_W - 20)
    const y = MAP_Y0 + 4 + rnd() * (MAP_H - 8)
    if (!free(x, y, 70)) continue
    g.fillStyle = 'rgba(0,0,0,0.12)'
    g.beginPath()
    g.ellipse(x + 1, y + 7, 6, 2.2, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = i % 3 ? '#5d8a4a' : '#4d7a40'
    g.beginPath()
    g.moveTo(x, y - 9)
    g.lineTo(x - 6, y + 5)
    g.lineTo(x + 6, y + 5)
    g.closePath()
    g.fill()
    g.fillStyle = '#6b4a2a'
    g.fillRect(x - 1, y + 5, 2, 3)
  }
  for (let i = 0; i < 16; i++) {
    const x = MAP_X0 + 20 + rnd() * (MAP_W - 40)
    const y = MAP_Y0 + 14 + rnd() * (MAP_H - 28)
    if (!free(x, y, 84)) continue
    const s = 0.8 + rnd() * 0.7
    g.fillStyle = '#9a8a6a'
    g.beginPath()
    g.moveTo(x - 14 * s, y + 8 * s)
    g.lineTo(x - 2 * s, y - 14 * s)
    g.lineTo(x + 6 * s, y - 2 * s)
    g.lineTo(x + 10 * s, y - 8 * s)
    g.lineTo(x + 20 * s, y + 8 * s)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.8)'
    g.beginPath()
    g.moveTo(x - 2 * s, y - 14 * s)
    g.lineTo(x - 7 * s, y - 5 * s)
    g.lineTo(x + 1 * s, y - 6 * s)
    g.lineTo(x + 3 * s, y - 2 * s)
    g.closePath()
    g.fill()
    g.strokeStyle = 'rgba(60,45,25,0.6)'
    g.lineWidth = 1
    g.stroke()
  }
  g.restore()
  // 나침반
  const nx = MAP_X0 + 56
  const ny = MAP_Y0 + MAP_H - 50
  g.save()
  g.translate(nx, ny)
  g.fillStyle = 'rgba(255,248,225,0.8)'
  g.beginPath()
  g.arc(0, 0, 30, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#6a5428'
  g.lineWidth = 2
  g.stroke()
  g.beginPath()
  g.arc(0, 0, 24, 0, Math.PI * 2)
  g.lineWidth = 1
  g.stroke()
  for (const [rot, col] of [[0, '#b0302a'], [Math.PI / 2, '#6a5428'], [Math.PI, '#6a5428'], [-Math.PI / 2, '#6a5428']]) {
    g.save()
    g.rotate(rot)
    g.fillStyle = col
    g.beginPath()
    g.moveTo(0, -27)
    g.lineTo(5, 0)
    g.lineTo(-5, 0)
    g.closePath()
    g.fill()
    g.restore()
  }
  g.fillStyle = '#3a2e18'
  g.font = 'bold 11px sans-serif'
  g.textAlign = 'center'
  g.fillText('北', 0, -33)
  g.restore()
  // 가장자리 비네트
  const vg = g.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.4, CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.95)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(30,20,8,0.45)')
  g.fillStyle = vg
  g.fillRect(0, 0, CANVAS_W, CANVAS_H)
  return c
}

function drawBackground() {
  if (!mapBackdrop) mapBackdrop = buildMapBackdrop()
  ctx.drawImage(mapBackdrop, 0, 0)
}

function factionColor(ownerId) {
  return ownerId ? FACTIONS[ownerId].color : NEUTRAL_COLOR
}

function shade(hex, f) {
  const v = parseInt(hex.slice(1), 16)
  const ch = (n) => Math.max(0, Math.min(255, Math.round(n * f)))
  return `rgb(${ch((v >> 16) & 255)},${ch((v >> 8) & 255)},${ch(v & 255)})`
}

// 부드러운 영지 윤곽 (꼭짓점을 곡선으로 잇는다)
function blobPath(cx, cy, shape, k = 1.3) {
  const n = shape.length
  const P = shape.map(([dx, dy]) => [cx + dx * k, cy + dy * k])
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const [x, y] = P[i]
    const [nx, ny] = P[(i + 1) % n]
    const mx = (x + nx) / 2
    const my = (y + ny) / 2
    if (i === 0) ctx.moveTo((P[n - 1][0] + x) / 2, (P[n - 1][1] + y) / 2)
    ctx.quadraticCurveTo(x, y, mx, my)
  }
  ctx.closePath()
}

function drawCastle(x, y, color, level) {
  const s = 1 + Math.min(level, 3) * 0.12
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  ctx.beginPath()
  ctx.ellipse(2, 9, 15, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e8e2d2'
  ctx.fillRect(-12, -2, 24, 11) // 성벽
  ctx.strokeStyle = '#4a3f2c'
  ctx.lineWidth = 1.2
  ctx.strokeRect(-12, -2, 24, 11)
  for (let i = -12; i < 12; i += 6) ctx.fillRect(i, -5, 3.5, 3.5) // 성가퀴
  ctx.fillStyle = '#d8d0bc'
  ctx.fillRect(-6, -13, 12, 11) // 천수각
  ctx.strokeRect(-6, -13, 12, 11)
  ctx.fillStyle = shade(color, 0.85) // 지붕
  ctx.beginPath()
  ctx.moveTo(-9, -13)
  ctx.lineTo(0, -21)
  ctx.lineTo(9, -13)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#3a2e18'
  ctx.fillRect(-2, 2, 4, 7) // 성문
  ctx.fillRect(-1.2, -9, 2.4, 3.4)
  // 깃발
  ctx.strokeStyle = '#3a2e18'
  ctx.beginPath()
  ctx.moveTo(0, -21)
  ctx.lineTo(0, -29)
  ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -29)
  ctx.lineTo(9 + Math.sin(performance.now() / 260) * 1.2, -26.5)
  ctx.lineTo(0, -24)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawTerrainMark(r, p) {
  ctx.save()
  ctx.globalAlpha = 0.55
  if (r.terrain === 'mountain') {
    ctx.fillStyle = '#4a3f2c'
    for (const [dx, s] of [[-24, 0.9], [22, 1.1]]) {
      ctx.beginPath()
      ctx.moveTo(p.x + dx - 9 * s, p.y + 22)
      ctx.lineTo(p.x + dx, p.y + 22 - 15 * s)
      ctx.lineTo(p.x + dx + 9 * s, p.y + 22)
      ctx.closePath()
      ctx.fill()
    }
  } else if (r.terrain === 'coast') {
    ctx.strokeStyle = '#e8f6f8'
    ctx.lineWidth = 1.6
    for (const [dx, dy] of [[-26, 18], [16, 22]]) {
      ctx.beginPath()
      ctx.moveTo(p.x + dx, p.y + dy)
      ctx.quadraticCurveTo(p.x + dx + 4, p.y + dy - 4, p.x + dx + 8, p.y + dy)
      ctx.quadraticCurveTo(p.x + dx + 12, p.y + dy + 4, p.x + dx + 16, p.y + dy)
      ctx.stroke()
    }
  } else {
    ctx.strokeStyle = '#e6d070'
    ctx.lineWidth = 1.4
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(p.x - 28 + i * 3, p.y + 14 + i * 3)
      ctx.lineTo(p.x - 14 + i * 3, p.y + 14 + i * 3)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawMap() {
  const t = performance.now() / 1000
  const validTargets = state.phase === 'targeting' ? NEIGHBORS[state.attackFromId] : null
  const focusId = state.attackFromId || state.selectedRegionId

  // 길: 가장자리가 있는 흙길 + 가운데 점선. 선택한 영지에서 뻗은 길은 금색으로 강조
  for (const [a, b] of ADJACENCY_PAIRS) {
    const pa = worldToCanvas(region(a))
    const pb = worldToCanvas(region(b))
    const mx = (pa.x + pb.x) / 2 + (pb.y - pa.y) * 0.06
    const my = (pa.y + pb.y) / 2 - (pb.x - pa.x) * 0.06
    const hot = focusId && (a === focusId || b === focusId)
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(70,50,25,0.55)'
    ctx.lineWidth = hot ? 8 : 6
    ctx.beginPath()
    ctx.moveTo(pa.x, pa.y)
    ctx.quadraticCurveTo(mx, my, pb.x, pb.y)
    ctx.stroke()
    ctx.strokeStyle = hot ? '#f2d070' : '#c8a868'
    ctx.lineWidth = hot ? 5 : 3.6
    ctx.stroke()
    ctx.setLineDash([2, 7])
    ctx.strokeStyle = 'rgba(255,248,220,0.75)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.setLineDash([])
  }

  for (const r of state.regions) {
    const p = worldToCanvas(r)
    const isSelected = state.selectedRegionId === r.id || state.attackFromId === r.id
    const isValidTarget = validTargets && validTargets.includes(r.id) && r.owner !== 'player'
    const base = factionColor(r.owner)
    const pulse = 0.5 + 0.5 * Math.sin(t * 4)

    // 그림자 + 본체(방사형 그라데이션)
    ctx.save()
    ctx.translate(3, 5)
    blobPath(p.x, p.y, r.shape)
    ctx.fillStyle = 'rgba(40,28,10,0.32)'
    ctx.fill()
    ctx.restore()
    blobPath(p.x, p.y, r.shape)
    const grad = ctx.createRadialGradient(p.x - 12, p.y - 14, 6, p.x, p.y, 52)
    grad.addColorStop(0, shade(base, 1.28))
    grad.addColorStop(1, shade(base, 0.82))
    ctx.fillStyle = grad
    ctx.fill()
    // 안쪽 줄무늬(영지 느낌) + 지형 표시
    ctx.save()
    blobPath(p.x, p.y, r.shape)
    ctx.clip()
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'
    ctx.lineWidth = 3
    for (let i = -60; i < 60; i += 9) {
      ctx.beginPath()
      ctx.moveTo(p.x + i - 40, p.y + 50)
      ctx.lineTo(p.x + i + 40, p.y - 50)
      ctx.stroke()
    }
    drawTerrainMark(r, p)
    ctx.restore()
    blobPath(p.x, p.y, r.shape)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = shade(base, 0.45)
    ctx.stroke()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.stroke()

    // 선택/공격 대상 강조
    if (isSelected || isValidTarget) {
      blobPath(p.x, p.y, r.shape, 1.3 + 0.07 + pulse * 0.05)
      ctx.lineWidth = 3.5
      ctx.setLineDash(isValidTarget ? [8, 5] : [])
      ctx.lineDashOffset = -t * 24
      ctx.strokeStyle = isValidTarget ? `rgba(255,${120 + pulse * 100},70,0.95)` : `rgba(255,240,170,${0.7 + pulse * 0.3})`
      ctx.stroke()
      ctx.setLineDash([])
    }

    // 성
    drawCastle(p.x, p.y - 2, base, r.defense)

    // 이름표(위) + 병력 칩(아래)
    ctx.font = 'bold 13px sans-serif'
    const nameW = ctx.measureText(r.name).width + 20
    ctx.fillStyle = 'rgba(52,38,20,0.9)'
    ctx.beginPath()
    ctx.roundRect(p.x - nameW / 2, p.y - 62, nameW, 20, 6)
    ctx.fill()
    ctx.strokeStyle = shade(base, 1.15)
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fbf0cf'
    ctx.fillText(r.name, p.x, p.y - 47.5)
    const troops = `${totalTroops(r)}`
    ctx.font = 'bold 12px sans-serif'
    const tw = ctx.measureText(troops).width + 30
    ctx.fillStyle = 'rgba(30,22,10,0.88)'
    ctx.beginPath()
    ctx.roundRect(p.x - tw / 2, p.y + 24, tw, 18, 9)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#f2d070'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText('⚔', p.x - tw / 2 + 11, p.y + 37)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(troops, p.x + 6, p.y + 37.5)
    // 축성 레벨: 별
    if (r.defense > 0) {
      ctx.fillStyle = '#f2d070'
      ctx.font = '9px sans-serif'
      ctx.fillText('★'.repeat(Math.min(r.defense, 5)), p.x, p.y + 54)
    }
    ctx.font = '9px sans-serif'
    ctx.fillStyle = 'rgba(48,36,18,0.75)'
    ctx.fillText(TERRAIN_LABEL[r.terrain], p.x, p.y + (r.defense > 0 ? 64 : 54))
  }
}

function drawHud() {
  const w = 232
  ctx.fillStyle = 'rgba(40,29,14,0.92)'
  ctx.beginPath()
  ctx.roundRect(8, 8, w, 68, [0, 0, 12, 12])
  ctx.fill()
  ctx.strokeStyle = '#c9a85c'
  ctx.lineWidth = 1.5
  ctx.stroke()
  // 계절 아이콘
  const sx = 30
  const sy = 31
  const season = state.season
  ctx.save()
  ctx.translate(sx, sy)
  if (season === 0) {
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5)
      ctx.fillStyle = '#ffb3c6'
      ctx.beginPath()
      ctx.ellipse(0, -6, 4, 6, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#ffe066'
    ctx.beginPath()
    ctx.arc(0, 0, 3, 0, Math.PI * 2)
    ctx.fill()
  } else if (season === 1) {
    ctx.fillStyle = '#ffd23f'
    ctx.beginPath()
    ctx.arc(0, 0, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#ffd23f'
    ctx.lineWidth = 2
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4)
      ctx.beginPath()
      ctx.moveTo(0, -11)
      ctx.lineTo(0, -15)
      ctx.stroke()
    }
  } else if (season === 2) {
    ctx.fillStyle = '#e0742a'
    ctx.beginPath()
    ctx.moveTo(0, -11)
    ctx.quadraticCurveTo(12, -4, 0, 11)
    ctx.quadraticCurveTo(-12, -4, 0, -11)
    ctx.fill()
    ctx.strokeStyle = '#8a3a10'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, -9)
    ctx.lineTo(0, 12)
    ctx.stroke()
  } else {
    ctx.strokeStyle = '#d8eefa'
    ctx.lineWidth = 2
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3)
      ctx.beginPath()
      ctx.moveTo(0, -11)
      ctx.lineTo(0, 11)
      ctx.stroke()
    }
  }
  ctx.restore()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff4d0'
  ctx.font = 'bold 15px sans-serif'
  ctx.fillText(`${state.year}년 ${SEASON_NAMES[state.season]}`, 50, 28)
  ctx.font = '12px sans-serif'
  ctx.fillStyle = '#c9b98c'
  ctx.fillText(`${state.turnCount} / ${MAX_SEASONS} 계절`, 50, 46)
  // 진행 막대
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(116, 41, 60, 5)
  ctx.fillStyle = '#e0b040'
  ctx.fillRect(116, 41, 60 * (state.turnCount / MAX_SEASONS), 5)
  const f = faction('player')
  // 금화 / 쌀
  ctx.fillStyle = '#f2c83a'
  ctx.beginPath()
  ctx.arc(194, 24, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#8a6a10'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = '#8a6a10'
  ctx.fillRect(192, 21, 4, 6)
  ctx.fillStyle = '#ffe9a0'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText(`${Math.floor(f.gold)}`, 206, 29)
  ctx.fillStyle = '#e8d890'
  ctx.beginPath()
  ctx.ellipse(194, 45, 4, 7, 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(199, 45, 4, 7, -0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#c8f0a8'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText(`${Math.floor(f.rice)}`, 206, 50)
  const mineR = state.regions.filter((r) => r.owner === 'player')
  ctx.font = '11px sans-serif'
  ctx.fillStyle = '#9fd88a'
  ctx.textAlign = 'left'
  ctx.fillText(`매 계절 수입  금 +${mineR.reduce((a, r) => a + goldIncome(r), 0)}  쌀 +${mineR.reduce((a, r) => a + riceIncome(r), 0)}`, 20, 70)
}

function drawRankingPanel() {
  const x0 = PANEL_X0
  const g = ctx.createLinearGradient(0, MAP_Y0, 0, MAP_Y0 + MAP_H)
  g.addColorStop(0, '#3a2c16')
  g.addColorStop(1, '#241a0c')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.roundRect(x0, MAP_Y0, PANEL_W, MAP_H, 12)
  ctx.fill()
  ctx.strokeStyle = '#c9a85c'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.strokeStyle = 'rgba(201,168,92,0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(x0 + 4, MAP_Y0 + 4, PANEL_W - 8, MAP_H - 8, 9)
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f6e2a8'
  ctx.font = 'bold 14px sans-serif'
  ctx.fillText('천하 정세', x0 + 14, MAP_Y0 + 24)
  ctx.fillStyle = 'rgba(201,168,92,0.5)'
  ctx.fillRect(x0 + 14, MAP_Y0 + 30, PANEL_W - 28, 1)

  const ranking = FACTION_ORDER.map((id) => ({ id, count: regionCountFor(id) })).sort((a, b) => b.count - a.count)
  let y = MAP_Y0 + 54
  for (const row of ranking) {
    const f = faction(row.id)
    // 깃발
    ctx.fillStyle = '#5a4630'
    ctx.fillRect(x0 + 16, y - 15, 2, 20)
    ctx.fillStyle = f.alive ? f.color : '#555'
    ctx.beginPath()
    ctx.moveTo(x0 + 18, y - 15)
    ctx.lineTo(x0 + 32, y - 11)
    ctx.lineTo(x0 + 18, y - 6)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = f.alive ? '#fbf0cf' : '#888'
    ctx.font = 'bold 14px sans-serif'
    ctx.fillText(`${f.name}${f.alive ? '' : ' (멸망)'}`, x0 + 40, y - 2)
    // 영지 수 막대(7칸)
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i < row.count ? (f.alive ? f.color : '#555') : 'rgba(255,255,255,0.1)'
      ctx.fillRect(x0 + 40 + i * 20, y + 3, 17, 5)
    }
    ctx.fillStyle = '#e8d8a8'
    ctx.font = 'bold 13px sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(`${row.count}`, x0 + PANEL_W - 14, y - 2)
    ctx.textAlign = 'left'
    y += 30
  }

  y += 6
  ctx.fillStyle = '#f6e2a8'
  ctx.font = 'bold 14px sans-serif'
  ctx.fillText('외교 (이름을 클릭)', x0 + 14, y)
  y += 4
  for (const id of FACTION_ORDER) {
    if (id === 'player') continue
    y += 28
    const f = faction(id)
    const rel = relationOf('player', id)
    ctx.fillStyle = f.alive ? 'rgba(255,240,200,0.12)' : 'rgba(255,255,255,0.04)'
    ctx.beginPath()
    ctx.roundRect(x0 + 10, y - 18, PANEL_W - 20, 24, 7)
    ctx.fill()
    ctx.strokeStyle = f.alive ? shade(f.color, 1.1) : '#444'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = f.alive ? f.color : '#555'
    ctx.beginPath()
    ctx.arc(x0 + 22, y - 6, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = f.alive ? '#fbf0cf' : '#777'
    ctx.font = 'bold 13px sans-serif'
    const pactLabel = rel.pact ? ` ${rel.pact === 'nonaggression' ? '불가침' : rel.pact === 'alliance' ? '동맹' : '혼인'}` : ''
    ctx.fillText(`${f.name}${pactLabel}`, x0 + 32, y - 2)
    // 관계 수치 막대 (-100 ~ 100)
    const k = Math.max(-1, Math.min(1, rel.score / 100))
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    ctx.fillRect(x0 + 130, y - 9, 80, 5)
    ctx.fillStyle = k >= 0 ? '#7fd08a' : '#e07060'
    ctx.fillRect(x0 + 170, y - 9, 40 * k, 5)
    ctx.fillRect(x0 + 170 - 0, y - 9, 0.01, 5)
    ctx.fillStyle = '#e8d8a8'
    ctx.font = '12px sans-serif'
    ctx.fillText(`${rel.score}`, x0 + 216, y - 2)
  }


  // 내 세력 요약 (남는 공간 활용)
  const mine = state.regions.filter((r) => r.owner === 'player')
  const troops = mine.reduce((a, r) => a + totalTroops(r), 0)
  const sy = MAP_Y0 + MAP_H - 78
  ctx.fillStyle = 'rgba(255,240,200,0.07)'
  ctx.beginPath()
  ctx.roundRect(x0 + 10, sy, PANEL_W - 20, 66, 8)
  ctx.fill()
  ctx.fillStyle = '#f6e2a8'
  ctx.font = 'bold 13px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('내 세력', x0 + 20, sy + 20)
  ctx.fillStyle = '#e8dcc0'
  ctx.font = '13px sans-serif'
  ctx.fillText(`영지 ${mine.length}곳 · 총 병력 ${troops}명`, x0 + 20, sy + 40)
  ctx.fillStyle = '#bba'
  ctx.font = '12px sans-serif'
  ctx.fillText(`목표: 7곳 모두 통일 (남은 ${state.regions.length - mine.length}곳)`, x0 + 20, sy + 58)
}


function drawBtn(btn) {
  const kind = btn.kind
  const base = kind === 'primary' ? [220, 170, 60] : kind === 'danger' ? [200, 70, 60] : [255, 255, 255]
  ctx.fillStyle = btn.off ? 'rgba(255,255,255,0.05)' : kind ? `rgba(${base[0]},${base[1]},${base[2]},0.38)` : 'rgba(255,255,255,0.13)'
  ctx.beginPath()
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 7)
  ctx.fill()
  ctx.strokeStyle = btn.off ? 'rgba(255,255,255,0.12)' : kind ? `rgb(${base[0]},${base[1]},${base[2]})` : 'rgba(255,255,255,0.4)'
  ctx.lineWidth = kind ? 1.8 : 1.2
  ctx.stroke()
  ctx.fillStyle = btn.off ? 'rgba(255,255,255,0.38)' : '#fff'
  ctx.textAlign = 'center'
  if (btn.sub) {
    const big = btn.h >= 46
    ctx.font = `bold ${big ? 17 : 13}px sans-serif`
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + (big ? 23 : 16))
    ctx.font = `${big ? 12 : 11}px sans-serif`
    ctx.fillStyle = btn.off ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.78)'
    ctx.fillText(btn.sub, btn.x + btn.w / 2, btn.y + (big ? 41 : 31))
  } else {
    ctx.font = 'bold 13px sans-serif'
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 5)
  }
}
function pips(x, y, n, max, col) {
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < n ? col : 'rgba(255,255,255,0.14)'
    ctx.beginPath()
    ctx.roundRect(x + i * 17, y, 14, 9, 3)
    ctx.fill()
  }
}
// 선택한 영지의 정보 카드 (아래 패널 왼쪽)
function drawRegionCard(r) {
  const x = 16
  const y = BOTTOM_Y0 + 10
  const w = 318
  const h = BOTTOM_H - 20
  ctx.fillStyle = 'rgba(255,240,200,0.07)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.fill()
  ctx.strokeStyle = 'rgba(201,168,92,0.4)'
  ctx.lineWidth = 1
  ctx.stroke()
  const own = r.owner ? faction(r.owner) : null
  ctx.fillStyle = own ? own.color : '#8a8a8a'
  ctx.beginPath()
  ctx.arc(x + 20, y + 24, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff4d0'
  ctx.font = 'bold 19px sans-serif'
  ctx.fillText(r.name, x + 36, y + 31)
  const nameW = ctx.measureText(r.name).width
  ctx.font = '13px sans-serif'
  ctx.fillStyle = '#d8c89c'
  ctx.fillText(`${own ? own.name : '독립 세력'} · ${TERRAIN_LABEL[r.terrain]}`, x + 36 + nameW + 10, y + 31)
  const rows = [['농업', r.agriculture, '#9fd86a'], ['상업', r.commerce, '#f2c83a'], ['축성', r.defense, '#8ab4e8']]
  rows.forEach(([name, lv, col], i) => {
    const ry = y + 52 + i * 21
    ctx.fillStyle = '#e8dcc0'
    ctx.font = '13px sans-serif'
    ctx.fillText(name, x + 14, ry + 9)
    pips(x + 56, ry, lv, 5, col)
    ctx.fillStyle = '#bba'
    ctx.fillText(`Lv${lv}`, x + 144, ry + 9)
  })
  // 오른쪽 칸: 치안 · 병력
  const cx = x + 176
  ctx.fillStyle = '#e8dcc0'
  ctx.font = '13px sans-serif'
  ctx.fillText('치안', cx, y + 61)
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  ctx.fillRect(cx + 34, y + 53, 56, 8)
  ctx.fillStyle = r.security > 60 ? '#7fd08a' : r.security > 35 ? '#e0b040' : '#e07060'
  ctx.fillRect(cx + 34, y + 53, 56 * clamp(r.security / 100, 0, 1), 8)
  ctx.fillStyle = '#bba'
  ctx.fillText(`${Math.round(r.security)}`, cx + 96, y + 61)
  ctx.fillStyle = '#e8dcc0'
  ctx.fillText('병력', cx, y + 82)
  const tt = totalTroops(r)
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  ctx.fillRect(cx + 34, y + 74, 56, 8)
  ctx.fillStyle = '#d8a060'
  ctx.fillRect(cx + 34, y + 74, 56 * clamp(tt / troopCap(r), 0, 1), 8)
  ctx.fillStyle = '#bba'
  ctx.fillText(`${tt}/${troopCap(r)}`, cx + 96, y + 82)
  // 병종
  ctx.fillStyle = '#fbf0cf'
  ctx.font = 'bold 14px sans-serif'
  ctx.fillText(`창 ${r.spear}   궁 ${r.bow}   기 ${r.cavalry}`, x + 14, y + 128)
  // 장수
  ctx.font = '13px sans-serif'
  ctx.fillStyle = '#e8dcc0'
  ctx.fillText(`장수 ${r.general.name}`, x + 14, y + 148)
  ctx.fillStyle = '#bba'
  ctx.fillText(`통솔 ${r.general.lead} · 정치 ${r.general.pol} · 지략 ${r.general.int}`, x + 96, y + 148)
}
// 지도에서 영지에 마우스를 올리면 간단한 정보 말풍선
function drawMapTooltip() {
  if (!mapHoverId || (state.phase !== 'map' && state.phase !== 'targeting')) return
  const r = region(mapHoverId)
  if (!r) return
  const own = r.owner ? faction(r.owner) : null
  const lines = [
    [`${r.name}`, '#fff4d0', 'bold 15px sans-serif'],
    [`${own ? own.name : '독립 세력'} · ${TERRAIN_LABEL[r.terrain]}`, own ? own.color : '#cfcfcf', 'bold 12px sans-serif'],
    [`병력 ${totalTroops(r)}  (창${r.spear} 궁${r.bow} 기${r.cavalry})`, '#e8dcc0', '12px sans-serif'],
    [`장수 ${r.general.name}  통솔 ${r.general.lead}`, '#e8dcc0', '12px sans-serif'],
  ]
  const w = 210
  const h = 14 + lines.length * 20
  const c = worldToCanvas(r)
  let x = c.x + 40
  let y = c.y - h / 2
  if (x + w > PANEL_X0 - 4) x = c.x - 40 - w
  y = clamp(y, MAP_Y0 - 50, BOTTOM_Y0 - h - 6)
  ctx.fillStyle = 'rgba(30,22,10,0.94)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 8)
  ctx.fill()
  ctx.strokeStyle = '#c9a85c'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.textAlign = 'left'
  lines.forEach(([t, col, font], i) => {
    ctx.fillStyle = col
    ctx.font = font
    ctx.fillText(t, x + 12, y + 22 + i * 20)
  })
}
function drawBottomPanel() {
  const g = ctx.createLinearGradient(0, BOTTOM_Y0, 0, BOTTOM_Y0 + BOTTOM_H)
  g.addColorStop(0, '#34291a')
  g.addColorStop(1, '#241b10')
  ctx.fillStyle = g
  ctx.fillRect(0, BOTTOM_Y0, CANVAS_W, BOTTOM_H)
  ctx.strokeStyle = '#c9a85c'
  ctx.lineWidth = 2
  ctx.strokeRect(0, BOTTOM_Y0, CANVAS_W, BOTTOM_H)

  if (state.phase === 'battle' && state.battle) {
    drawBattlePanel()
    return
  }
  ctx.textAlign = 'left'
  const title = (t) => {
    ctx.fillStyle = '#ffe9b0'
    ctx.font = 'bold 17px sans-serif'
    ctx.fillText(t, 16, BOTTOM_Y0 + 30)
  }
  if (state.phase === 'diplomacy') title(`${faction(state.diplomacyFactionId).name}과(와)의 외교`)
  if (state.phase === 'forceSelect') {
    const { fromId, toId } = state.pendingAttack
    title(`${region(fromId).name} → ${region(toId).name}  출진 규모를 고르세요`)
  }
  if (state.phase === 'targeting') title('공격할 인접 영지를 지도에서 클릭하세요 (노란 테두리)')

  if (state.phase === 'map' && state.selectedRegionId) {
    const r = region(state.selectedRegionId)
    drawRegionCard(r)
    ctx.font = 'bold 12px sans-serif'
    ctx.fillStyle = '#c9a85c'
    if (r.owner === 'player') {
      ctx.fillText('내정', 348, BOTTOM_Y0 + 24)
      ctx.fillText('모병 (10명 단위)', 348, BOTTOM_Y0 + 79)
      ctx.fillText('전투', 348, BOTTOM_Y0 + 134)
    } else if (!bottomButtons().length) {
      ctx.fillStyle = '#e8dcc0'
      ctx.font = '14px sans-serif'
      ctx.fillText('내 영지와 맞닿아 있지 않아 출진할 수 없어요.', 348, BOTTOM_Y0 + 60)
      ctx.fillStyle = '#bba'
      ctx.font = '12px sans-serif'
      ctx.fillText('내 영지에서 출발해 인접한 영지부터 차례로 정복하세요.', 348, BOTTOM_Y0 + 84)
    }
  }

  for (const btn of bottomButtons()) drawBtn(btn)

  if (state.phase === 'map' && !state.selectedRegionId) {
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffe9b0'
    ctx.font = 'bold 17px sans-serif'
    ctx.fillText('지도에서 영지를 선택하세요', 420, BOTTOM_Y0 + 70)
    ctx.fillStyle = '#d8c89c'
    ctx.font = '14px sans-serif'
    ctx.fillText('내 영지(초록 깃발)를 누르면 내정·모병·출진을, 다른 영지를 누르면 정보를 볼 수 있어요.', 420, BOTTOM_Y0 + 100)
    ctx.fillText('오른쪽 세력 이름을 누르면 외교 창이 열립니다.', 420, BOTTOM_Y0 + 124)
    ctx.textAlign = 'left'
  }
}

// ---------- 전투 부대 그림: 병종마다 다른 모양의 군대 대형 ----------
const SKIN = '#e8c9a0'
const tint = (hex, k) => {
  const n = parseInt(hex.slice(1), 16)
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)))
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`
}
// 대형 슬롯 (타일 중심 기준, 앞줄이 먼저 채워진다). x는 바라보는 방향 쪽이 +
const FORM_SLOTS = {
  spear: [[12, 0], [12, -14], [12, 14], [-5, 0], [-5, -14], [-5, 14], [-22, 0], [-22, -14], [-22, 14]],
  bow: [[10, -14], [10, 0], [10, 14], [-9, -14], [-9, 0], [-9, 14]],
  cavalry: [[12, 0], [-8, -11], [-8, 11]],
}
function formationCount(type, count) {
  if (type === 'spear') return Math.max(2, Math.min(9, Math.ceil(count / 4)))
  if (type === 'bow') return Math.max(2, Math.min(6, Math.ceil(count / 3)))
  return Math.max(1, Math.min(3, Math.ceil(count / 3)))
}

// 발끝이 (0,0), 바라보는 방향이 f(+1/-1)
function drawSpearman(f, col, t, i, moving) {
  const step = moving ? Math.sin(t * 9 + i) * 1.6 : 0
  ctx.fillStyle = '#2a2118'
  ctx.fillRect(-3, -5, 2.2, 5 + step * 0.3)
  ctx.fillRect(1, -5, 2.2, 5 - step * 0.3)
  // 몸통(갑옷 + 진영 색 하오리)
  ctx.fillStyle = tint(col, 0.85)
  ctx.fillRect(-4, -12, 8, 8)
  ctx.fillStyle = '#3a2e22'
  ctx.fillRect(-4, -6, 8, 2)
  ctx.fillStyle = col
  ctx.fillRect(-4, -12, 3, 6)
  // 머리 + 진갓사(원뿔 모자)
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.arc(0, -15, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3a2e22'
  ctx.beginPath()
  ctx.moveTo(-7, -14)
  ctx.lineTo(0, -23)
  ctx.lineTo(7, -14)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#c9a85c'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(-7, -14)
  ctx.lineTo(7, -14)
  ctx.stroke()
  // 긴 창 (나가에야리)
  const bob = Math.sin(t * 2 + i) * 1.2
  ctx.strokeStyle = '#6a4a2a'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-f * 5, -2)
  ctx.lineTo(f * 13, -30 + bob)
  ctx.stroke()
  ctx.fillStyle = '#e6edf2'
  ctx.beginPath()
  ctx.moveTo(f * 13, -30 + bob)
  ctx.lineTo(f * 11.2, -24 + bob)
  ctx.lineTo(f * 15.4, -25 + bob)
  ctx.closePath()
  ctx.fill()
}

function drawArcher(f, col, t, i, moving) {
  const step = moving ? Math.sin(t * 9 + i) * 1.6 : 0
  ctx.fillStyle = '#2a2118'
  ctx.fillRect(-3, -5, 2.2, 5 + step * 0.3)
  ctx.fillRect(1, -5, 2.2, 5 - step * 0.3)
  ctx.fillStyle = tint(col, 1.15)
  ctx.fillRect(-4, -12, 8, 8)
  ctx.fillStyle = '#3a2e22'
  ctx.fillRect(-4, -6, 8, 2)
  // 등의 화살통
  ctx.save()
  ctx.translate(-f * 5, -11)
  ctx.rotate(-f * 0.4)
  ctx.fillStyle = '#5a3a22'
  ctx.fillRect(-1.5, -7, 3, 11)
  ctx.strokeStyle = '#e8e0c8'
  ctx.lineWidth = 0.8
  for (const dx of [-1, 0, 1]) {
    ctx.beginPath()
    ctx.moveTo(dx, -7)
    ctx.lineTo(dx * 1.3, -10)
    ctx.stroke()
  }
  ctx.restore()
  // 머리 + 에보시
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.arc(0, -15, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#17141a'
  ctx.beginPath()
  ctx.moveTo(-3.4, -16)
  ctx.quadraticCurveTo(0, -23, 3.4, -16)
  ctx.closePath()
  ctx.fill()
  // 활: 시위를 당기는 동작 (주기적으로 쏜다)
  const draw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.3)
  const bx = f * 8
  ctx.strokeStyle = '#6a4a2a'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(bx, -25)
  ctx.quadraticCurveTo(bx + f * 7, -13, bx, -1)
  ctx.stroke()
  const nockX = bx - f * (2 + draw * 4)
  ctx.strokeStyle = 'rgba(240,236,220,0.9)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(bx, -25)
  ctx.lineTo(nockX, -13)
  ctx.lineTo(bx, -1)
  ctx.stroke()
  // 화살
  ctx.strokeStyle = '#d8d0b0'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(nockX, -13)
  ctx.lineTo(bx + f * 9, -13)
  ctx.stroke()
  ctx.fillStyle = '#e6edf2'
  ctx.beginPath()
  ctx.moveTo(bx + f * 11, -13)
  ctx.lineTo(bx + f * 8, -14.6)
  ctx.lineTo(bx + f * 8, -11.4)
  ctx.closePath()
  ctx.fill()
}

function drawHorseman(f, col, t, i, moving) {
  const coats = ['#7a4a2a', '#d8d2c4', '#2e2622', '#9a6a3a']
  const coat = coats[i % coats.length]
  const gallop = t * (moving ? 10 : 4) + i
  // 다리 (달리는 동작)
  ctx.strokeStyle = tint(coat, 0.7)
  ctx.lineWidth = 2
  for (const [lx, ph] of [[-9, 0], [-5, 1.6], [6, 3.2], [10, 4.8]]) {
    const sw = Math.sin(gallop + ph) * 3
    ctx.beginPath()
    ctx.moveTo(f * lx, -8)
    ctx.lineTo(f * (lx + sw), 0)
    ctx.stroke()
  }
  // 꼬리 + 몸통 + 목/머리
  ctx.strokeStyle = tint(coat, 0.55)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-f * 11, -13)
  ctx.quadraticCurveTo(-f * 17, -11 + Math.sin(gallop) * 2, -f * 15, -4)
  ctx.stroke()
  ctx.fillStyle = coat
  ctx.beginPath()
  ctx.ellipse(0, -12, 11, 6, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(f * 7, -15)
  ctx.lineTo(f * 15, -24)
  ctx.lineTo(f * 18, -21)
  ctx.lineTo(f * 10, -8)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(f * 18, -21, 4, 2.6, f * 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = tint(col, 0.9)
  ctx.fillRect(-5, -18, 10, 4) // 안장 덮개(진영 색)
  // 무사: 갑옷 + 투구(뿔 장식)
  ctx.fillStyle = tint(col, 1.05)
  ctx.fillRect(-3.5, -29, 7, 11)
  ctx.fillStyle = '#2a2118'
  ctx.fillRect(-3.5, -22, 7, 2)
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.arc(0, -32, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2a2118'
  ctx.beginPath()
  ctx.arc(0, -33, 3.6, Math.PI, 0)
  ctx.fill()
  ctx.strokeStyle = '#e8c860'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(-1.5, -36)
  ctx.lineTo(-4.5, -41)
  ctx.moveTo(1.5, -36)
  ctx.lineTo(4.5, -41)
  ctx.stroke()
  // 등의 사시모노(작은 깃발)
  const wave = Math.sin(gallop * 0.8) * 2
  ctx.strokeStyle = '#2a2118'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-f * 4, -18)
  ctx.lineTo(-f * 4, -44)
  ctx.stroke()
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(-f * 4, -44)
  ctx.lineTo(-f * (4 + 9) + wave * f, -42)
  ctx.lineTo(-f * (4 + 9) + wave * f, -34)
  ctx.lineTo(-f * 4, -35)
  ctx.closePath()
  ctx.fill()
  // 랜스
  ctx.strokeStyle = '#6a4a2a'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-f * 3, -22)
  ctx.lineTo(f * 24, -33)
  ctx.stroke()
  ctx.fillStyle = '#e6edf2'
  ctx.beginPath()
  ctx.moveTo(f * 27, -34)
  ctx.lineTo(f * 22, -35.5)
  ctx.lineTo(f * 22.5, -31)
  ctx.closePath()
  ctx.fill()
}

// 부대 깃발(노보리): 진영 색 바탕 + 병종 문양
function drawNobori(type, col, t, f) {
  const px = -f * 30
  ctx.strokeStyle = '#2a2118'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(px, 12)
  ctx.lineTo(px, -38)
  ctx.stroke()
  const w = Math.sin(t * 3.2) * 1.8
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(px, -38)
  ctx.lineTo(px + f * 12 + w, -36)
  ctx.lineTo(px + f * 12 + w * 1.3, -14)
  ctx.lineTo(px, -15)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = 1
  ctx.stroke()
  // 문양
  ctx.save()
  ctx.translate(px + f * 6 + w * 0.6, -26)
  ctx.scale(f, 1)
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = '#fff'
  ctx.lineWidth = 1.4
  if (type === 'spear') {
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.lineTo(0, -5)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, -9)
    ctx.lineTo(-2.5, -4)
    ctx.lineTo(2.5, -4)
    ctx.closePath()
    ctx.fill()
  } else if (type === 'bow') {
    ctx.beginPath()
    ctx.arc(-2, 0, 7, -1.1, 1.1)
    ctx.stroke()
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(-2 + Math.cos(-1.1) * 7, Math.sin(-1.1) * 7)
    ctx.lineTo(-2 + Math.cos(1.1) * 7, Math.sin(1.1) * 7)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(-4, 5)
    ctx.lineTo(0, -4)
    ctx.lineTo(4, 5)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-4, 0)
    ctx.lineTo(0, -9)
    ctx.lineTo(4, 0)
    ctx.stroke()
  }
  ctx.restore()
}

function drawSquadToken(b, squad) {
  const p = squadPos(squad)
  const owner = squad.side === 'attacker' ? b.attackerOwner : b.defenderOwner
  const color = factionColor(owner)
  const isSelected = squad.id === b.selectedSquadId
  const isAttackable = b.attackableIds.includes(squad.id)
  const f = squad.side === 'attacker' ? 1 : -1
  const t = performance.now() / 1000
  const moving = isSelected && b.mode === 'moving'
  const n = formationCount(squad.type, squad.count)
  const slots = FORM_SLOTS[squad.type].slice(0, n)

  ctx.save()
  ctx.translate(p.x, p.y + 12)
  if (squad.acted) ctx.globalAlpha = 0.5

  // 바닥 그림자 + 선택/공격 표시 고리
  ctx.fillStyle = 'rgba(0,0,0,0.32)'
  ctx.beginPath()
  ctx.ellipse(-2 * f, 3, 34, 10, 0, 0, Math.PI * 2)
  ctx.fill()
  if (isSelected || isAttackable) {
    ctx.strokeStyle = isAttackable ? `rgba(255,90,90,${0.6 + 0.3 * Math.sin(t * 6)})` : '#ffffff'
    ctx.lineWidth = isAttackable ? 3 : 2.4
    ctx.beginPath()
    ctx.ellipse(-2 * f, 3, 36, 12, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  drawNobori(squad.type, color, t, f)

  // 뒤쪽(위쪽) 병사부터 그려서 겹침이 자연스럽게
  const order = slots.map((s, i) => ({ s, i })).sort((a, c) => a.s[1] - c.s[1])
  for (const { s, i } of order) {
    ctx.save()
    ctx.translate(s[0] * f, s[1] * 0.8 + (squad.type === 'cavalry' ? 4 : 0))
    const bob = Math.abs(Math.sin(t * (moving ? 8 : 2.2) + i * 1.9)) * (moving ? 2 : 0.7)
    ctx.translate(0, -bob)
    if (squad.type === 'spear') {
      ctx.scale(1.2, 1.2)
      drawSpearman(f, color, t, i, moving)
    } else if (squad.type === 'bow') {
      ctx.scale(1.2, 1.2)
      drawArcher(f, color, t, i, moving)
    } else {
      ctx.scale(0.8, 0.8)
      drawHorseman(f, color, t, i, moving)
    }
    ctx.restore()
  }
  ctx.restore()
}

// 병종 이름 + 병력 표지 (모든 부대 그림 위에 마지막으로 그린다)
function drawSquadLabel(b, squad) {
  const p = squadPos(squad)
  const color = factionColor(squad.side === 'attacker' ? b.attackerOwner : b.defenderOwner)
  const label = `${UNIT_NAME[squad.type]} ${squad.count}`
  ctx.font = 'bold 10px sans-serif'
  const lw = ctx.measureText(label).width + 12
  ctx.fillStyle = 'rgba(20,14,8,0.88)'
  ctx.beginPath()
  ctx.roundRect(p.x - lw / 2, p.y + 17, lw, 13, 6)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.fillText(label, p.x, p.y + 27)
  // 병력(초록) · 사기(주황) 막대
  const bw = 54
  const x0 = p.x - bw / 2
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(x0 - 1, p.y + 31, bw + 2, 7)
  ctx.fillStyle = squad.count / squad.max < 0.35 ? '#ff6a5a' : '#6ad27a'
  ctx.fillRect(x0, p.y + 32, bw * Math.max(0, squad.count / squad.max), 2.5)
  ctx.fillStyle = squad.morale < 35 ? '#ff6a5a' : '#ffb24a'
  ctx.fillRect(x0, p.y + 35, bw * Math.max(0, Math.min(1, squad.morale / 100)), 2.5)
  // 상태 아이콘
  let ix = p.x + lw / 2 + 4
  ctx.font = '11px sans-serif'
  ctx.textAlign = 'left'
  for (const [on, icon] of [[squad.burn, '🔥'], [squad.buff, '📣'], [squad.brace, '🛡️']]) {
    if (!on) continue
    ctx.fillText(icon, ix, p.y + 28)
    ix += 14
  }
  ctx.textAlign = 'center'
}

function drawFloatingTexts() {
  ctx.textAlign = 'center'
  for (const f of floatingTexts) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1)
    ctx.fillStyle = f.color
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText(f.text, f.x, f.y)
  }
  ctx.globalAlpha = 1
}

function drawTileArt(kind, x, y, w, h, t) {
  if (kind === 'plain') return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x + 1, y + 1, w - 2, h - 2)
  ctx.clip()
  if (kind === 'forest') {
    ctx.fillStyle = 'rgba(40,110,50,0.55)'
    ctx.fillRect(x, y, w, h)
    for (const [fx, fy, s] of [[0.22, 0.55, 1], [0.5, 0.35, 1.2], [0.76, 0.6, 1], [0.38, 0.78, 0.8], [0.66, 0.82, 0.8]]) {
      const cx = x + w * fx, cy = y + h * fy
      ctx.fillStyle = '#5a3a1c'
      ctx.fillRect(cx - 2, cy + 4 * s, 4, 8 * s)
      ctx.fillStyle = '#2f8a44'
      ctx.beginPath()
      ctx.moveTo(cx, cy - 14 * s)
      ctx.lineTo(cx + 10 * s, cy + 6 * s)
      ctx.lineTo(cx - 10 * s, cy + 6 * s)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#3aa655'
      ctx.beginPath()
      ctx.moveTo(cx, cy - 20 * s)
      ctx.lineTo(cx + 7 * s, cy - 4 * s)
      ctx.lineTo(cx - 7 * s, cy - 4 * s)
      ctx.closePath()
      ctx.fill()
    }
  } else if (kind === 'hill') {
    ctx.fillStyle = 'rgba(150,110,60,0.5)'
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = '#9a7a46'
    ctx.beginPath()
    ctx.ellipse(x + w * 0.5, y + h * 0.78, w * 0.46, h * 0.5, 0, Math.PI, 0)
    ctx.fill()
    ctx.fillStyle = '#b8955a'
    ctx.beginPath()
    ctx.ellipse(x + w * 0.4, y + h * 0.8, w * 0.28, h * 0.32, 0, Math.PI, 0)
    ctx.fill()
    ctx.strokeStyle = 'rgba(60,40,20,0.5)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(x + w * 0.5, y + h * 0.78, w * 0.46, h * 0.5, 0, Math.PI, 0)
    ctx.stroke()
  } else if (kind === 'rock') {
    ctx.fillStyle = 'rgba(70,70,76,0.75)'
    ctx.fillRect(x, y, w, h)
    for (const [fx, fy, s, c] of [[0.34, 0.6, 1, '#8a8a94'], [0.64, 0.5, 1.2, '#9a9aa4'], [0.5, 0.78, 0.8, '#76767e']]) {
      const cx = x + w * fx, cy = y + h * fy
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.moveTo(cx - 14 * s, cy + 10 * s)
      ctx.lineTo(cx - 8 * s, cy - 8 * s)
      ctx.lineTo(cx + 6 * s, cy - 12 * s)
      ctx.lineTo(cx + 15 * s, cy + 4 * s)
      ctx.lineTo(cx + 8 * s, cy + 12 * s)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = 'rgba(20,20,24,0.6)'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
  } else if (kind === 'water') {
    ctx.fillStyle = 'rgba(40,100,170,0.7)'
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = 'rgba(200,230,255,0.55)'
    ctx.lineWidth = 2
    for (let r = 0; r < 3; r++) {
      ctx.beginPath()
      for (let i = 0; i <= w; i += 6) {
        const yy = y + h * (0.25 + r * 0.25) + Math.sin(i * 0.15 + t * 2 + r) * 3
        i ? ctx.lineTo(x + i, yy) : ctx.moveTo(x + i, yy)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

// 마우스를 올린 곳에 보여 줄 미리보기(예상 피해)와 정보
function battleTooltip(b) {
  if (!battleHover || b.resolved) return null
  const { gx, gy } = battleHover
  if (gx < 0 || gy < 0 || gx >= GRID_COLS || gy >= GRID_ROWS) return null
  const here = squadAt(b, gx, gy)
  const sel = selectedSquad(b)
  if ((b.mode === 'moving' || b.mode === 'targeting') && sel) {
    if (here && here.side === 'defender' && b.attackableIds.includes(here.id)) {
      const r = calcAttack(b, sel, here, { from: { x: sel.gx, y: sel.gy }, moved: sel.movedDist })
      return { title: `⚔ ${UNIT_NAME[here.type]} 공격`, lines: [`예상 피해 -${r.loss}${r.loss >= here.count ? ' (전멸!)' : ''}`, r.ranged ? '원거리 공격: 반격 없음' : `반격 -${r.ret}`, ...(r.mods.length ? [r.mods.join(' · ')] : [])] }
    }
    if (b.mode === 'moving') {
      const tile = b.reachTiles.find((t) => t.x === gx && t.y === gy)
      if (tile) {
        const tg = targetsFrom(b, sel, tile.x, tile.y)
        const lines = [`${TILE[b.tiles[gy][gx]].name} · 이동 ${tile.steps}칸`]
        for (const t of tg.slice(0, 2)) {
          const r = calcAttack(b, sel, t, { from: tile, moved: tile.steps })
          lines.push(`→ ${UNIT_NAME[t.type]}: -${r.loss} / 반격 -${r.ret}${r.mods.length ? ` (${r.mods.slice(0, 2).join(', ')})` : ''}`)
        }
        if (!tg.length) lines.push('이 칸에서는 공격할 수 없음')
        return { title: '이동', lines }
      }
    }
  }
  if (b.mode === 'tactic' && here && tacticTargets(b, 'attacker', b.tactic).includes(here)) {
    const t = TACTICS[b.tactic]
    const lines = [t.desc]
    if (b.tactic === 'fire') lines.push(`예상 피해 약 -${Math.round((here.count * 0.12 + 3) * (b.tiles[gy][gx] === 'forest' ? 1.7 : 1))}${b.tiles[gy][gx] === 'forest' ? ' (숲이라 불길이 번집니다!)' : ''}`)
    return { title: `${t.icon} ${t.name}`, lines }
  }
  if (here) {
    return { title: `${here.side === 'attacker' ? '아군' : '적'} ${UNIT_NAME[here.type]}`, lines: [`병력 ${here.count}/${here.max} · 사기 ${Math.round(here.morale)}`, `지형: ${TILE[b.tiles[gy][gx]].name}${here.burn ? ' · 화염' : ''}${here.brace ? ' · 방진' : ''}${here.buff ? ' · 고무' : ''}`] }
  }
  const tk = TILE[b.tiles[gy][gx]]
  const info = { plain: '평지: 특별한 효과 없음', forest: '숲: 받는 피해 -20% · 이동 2칸 소모 · 화공에 약함', hill: '언덕: 받는 피해 -13% · 궁병 사거리 +1', rock: '바위: 통과할 수 없음', water: '강: 통과할 수 없음' }[b.tiles[gy][gx]]
  return { title: tk.name, lines: [info] }
}
function drawBattleTooltip(b) {
  const tip = battleTooltip(b)
  if (!tip || !battleHover) return
  ctx.font = '12px sans-serif'
  const w = Math.max(190, ...tip.lines.map((l) => Math.min(380, ctx.measureText(l).width + 24)), ctx.measureText(tip.title).width + 24)
  const lines = []
  for (const l of tip.lines) {
    // 긴 줄은 나눈다
    let cur = ''
    for (const ch of l) {
      if (ctx.measureText(cur + ch).width > w - 22) { lines.push(cur); cur = ch } else cur += ch
    }
    lines.push(cur)
  }
  const h = 30 + lines.length * 17
  const c = tileCenter(battleHover.gx, battleHover.gy)
  let x = c.x + 44
  let y = c.y - h / 2
  if (x + w > MAP_X0 + MAP_W - 6) x = c.x - 44 - w
  y = Math.max(MAP_Y0 + 4, Math.min(MAP_Y0 + MAP_H - h - 4, y))
  ctx.fillStyle = 'rgba(12,8,4,0.94)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 8)
  ctx.fill()
  ctx.strokeStyle = '#d9b26a'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffe9b8'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText(tip.title, x + 10, y + 19)
  ctx.font = '12px sans-serif'
  ctx.fillStyle = '#e8dcc4'
  lines.forEach((l, i) => ctx.fillText(l, x + 10, y + 38 + i * 17))
  ctx.textAlign = 'center'
}

function drawBattleScene() {
  const b = state.battle
  const from = region(b.fromId)
  const to = region(b.toId)
  const t = performance.now() / 1000

  ctx.save()
  if (b.shake > 0) ctx.translate((Math.random() - 0.5) * 7 * b.shake * 3, (Math.random() - 0.5) * 7 * b.shake * 3)
  const grad = ctx.createLinearGradient(MAP_X0, MAP_Y0, MAP_X0, MAP_Y0 + MAP_H)
  grad.addColorStop(0, '#3a2a1c')
  grad.addColorStop(1, '#1c140d')
  ctx.fillStyle = grad
  ctx.fillRect(MAP_X0, MAP_Y0, MAP_W, MAP_H)
  ctx.strokeStyle = 'rgba(200,160,90,0.25)'
  ctx.lineWidth = 2
  ctx.strokeRect(MAP_X0, MAP_Y0, MAP_W, MAP_H)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffe9b8'
  ctx.font = 'bold 15px sans-serif'
  ctx.fillText(`${from.name} vs ${to.name} (${TERRAIN_LABEL[to.terrain]})`, MAP_X0 + MAP_W / 2, MAP_Y0 + 22)
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = '12px sans-serif'
  ctx.fillText(`${b.turn} / ${b.maxTurns}턴 · ${b.side === 'player' ? '아군 턴' : '적군 턴'}`, MAP_X0 + MAP_W / 2, MAP_Y0 + 42)

  // 지형 타일
  for (let y = 0; y < GRID_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      const px = GRID_X0 + x * TILE_W
      const py = GRID_Y0 + y * TILE_H
      ctx.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)'
      ctx.fillRect(px, py, TILE_W, TILE_H)
      drawTileArt(b.tiles[y][x], px, py, TILE_W, TILE_H, t)
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 1
  for (let x = 0; x <= GRID_COLS; x++) {
    ctx.beginPath()
    ctx.moveTo(GRID_X0 + x * TILE_W, GRID_Y0)
    ctx.lineTo(GRID_X0 + x * TILE_W, GRID_Y0 + GRID_ROWS * TILE_H)
    ctx.stroke()
  }
  for (let y = 0; y <= GRID_ROWS; y++) {
    ctx.beginPath()
    ctx.moveTo(GRID_X0, GRID_Y0 + y * TILE_H)
    ctx.lineTo(GRID_X0 + GRID_COLS * TILE_W, GRID_Y0 + y * TILE_H)
    ctx.stroke()
  }

  const sel = selectedSquad(b)
  if (b.mode === 'moving' && sel) {
    for (const tl of b.reachTiles) {
      ctx.fillStyle = 'rgba(95, 170, 255, 0.28)'
      ctx.fillRect(GRID_X0 + tl.x * TILE_W + 2, GRID_Y0 + tl.y * TILE_H + 2, TILE_W - 4, TILE_H - 4)
      // 이 칸에서 공격할 수 있는 적이 있으면 표시
      if (targetsFrom(b, sel, tl.x, tl.y).length) {
        ctx.fillStyle = '#ff7a5a'
        ctx.font = '13px sans-serif'
        ctx.textAlign = 'right'
        ctx.fillText('⚔', GRID_X0 + tl.x * TILE_W + TILE_W - 5, GRID_Y0 + tl.y * TILE_H + 15)
        ctx.textAlign = 'center'
      }
    }
  }
  if (b.mode === 'targeting' || b.mode === 'moving') {
    ctx.fillStyle = 'rgba(255, 70, 70, 0.3)'
    for (const sq of b.squads) {
      if (!b.attackableIds.includes(sq.id)) continue
      ctx.fillRect(GRID_X0 + sq.gx * TILE_W + 2, GRID_Y0 + sq.gy * TILE_H + 2, TILE_W - 4, TILE_H - 4)
    }
  }
  if (b.mode === 'tactic') {
    ctx.fillStyle = b.tactic === 'fire' ? 'rgba(255, 120, 40, 0.34)' : 'rgba(120, 255, 160, 0.28)'
    for (const sq of tacticTargets(b, 'attacker', b.tactic)) ctx.fillRect(GRID_X0 + sq.gx * TILE_W + 2, GRID_Y0 + sq.gy * TILE_H + 2, TILE_W - 4, TILE_H - 4)
  }
  if (sel) {
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.strokeRect(GRID_X0 + sel.gx * TILE_W + 2, GRID_Y0 + sel.gy * TILE_H + 2, TILE_W - 4, TILE_H - 4)
  }
  // 호버 칸 윤곽
  if (battleHover && !b.resolved && b.side === 'player') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(GRID_X0 + battleHover.gx * TILE_W + 1, GRID_Y0 + battleHover.gy * TILE_H + 1, TILE_W - 2, TILE_H - 2)
  }

  const alive = b.squads.filter(isActive).sort((a, c) => a.ry - c.ry)
  for (const sq of alive) drawSquadToken(b, sq)
  // 피격 섬광
  for (const sq of alive) {
    if (sq.flash > 0) {
      const p = squadPos(sq)
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.6, sq.flash * 1.6)})`
      ctx.beginPath()
      ctx.ellipse(p.x - 2, p.y - 4, 34, 30, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  for (const sq of alive) drawSquadLabel(b, sq)

  // 화살 · 불꽃 · 충격파
  for (const f of battleFx) {
    const k = f.t / f.dur
    if (f.k === 'arrow') {
      for (let i = 0; i < 4; i++) {
        const kk = Math.min(1, Math.max(0, k * 1.2 - i * 0.08))
        const x = f.x + (f.tx - f.x) * kk
        const y = f.y + (f.ty - f.y) * kk - Math.sin(kk * Math.PI) * 26
        const ang = Math.atan2(f.ty - f.y - Math.cos(kk * Math.PI) * 26 * Math.PI * 0, f.tx - f.x)
        ctx.save()
        ctx.translate(x, y - i * 3)
        ctx.rotate(ang)
        ctx.strokeStyle = '#f1e2b0'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(-10, 0)
        ctx.lineTo(4, 0)
        ctx.stroke()
        ctx.fillStyle = '#e6edf2'
        ctx.beginPath()
        ctx.moveTo(8, 0)
        ctx.lineTo(3, -3)
        ctx.lineTo(3, 3)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    } else if (f.k === 'fire') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + f.t * 3
        const r = 8 + (i % 3) * 7
        const x = f.x + Math.cos(a) * r
        const y = f.y + 8 - k * 38 - (i % 4) * 5 + Math.sin(a) * 6
        ctx.globalAlpha = Math.max(0, 1 - k)
        ctx.fillStyle = i % 2 ? '#ff8a2a' : '#ffd36a'
        ctx.beginPath()
        ctx.arc(x, y, 6 - k * 3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    } else if (f.k === 'ring') {
      ctx.globalAlpha = 1 - k
      ctx.strokeStyle = f.color
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(f.x, f.y, 14 + k * 34, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
  }

  drawFloatingTexts()
  ctx.restore()
  drawBattleTooltip(b)

  // 턴 배너
  if (b.banner) {
    const a = Math.min(1, b.banner.t * 2.5, (1.4 - Math.max(0, 1.4 - b.banner.t)) * 3)
    ctx.globalAlpha = Math.max(0, Math.min(1, b.banner.t * 3))
    ctx.fillStyle = 'rgba(10,6,2,0.7)'
    ctx.fillRect(MAP_X0, MAP_Y0 + MAP_H / 2 - 28, MAP_W, 56)
    ctx.fillStyle = b.side === 'enemy' ? '#ff9a8a' : '#ffe9b8'
    ctx.font = 'bold 28px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(b.banner.text, MAP_X0 + MAP_W / 2, MAP_Y0 + MAP_H / 2 + 10)
    ctx.globalAlpha = 1
    void a
  }
  if (b.resolved) {
    ctx.fillStyle = 'rgba(10,6,2,0.55)'
    ctx.fillRect(MAP_X0, MAP_Y0 + MAP_H / 2 - 34, MAP_W, 68)
    ctx.fillStyle = b.outcome === 'attacker' ? '#9fe08a' : '#ff9f9f'
    ctx.font = 'bold 32px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(b.outcome === 'attacker' ? '승  리' : '패  배', MAP_X0 + MAP_W / 2, MAP_Y0 + MAP_H / 2 + 11)
  }
}

function drawBattlePanel() {
  const b = state.battle
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillStyle = '#ffe9b0'
  ctx.fillText(`${region(b.fromId).name} 공격군 vs ${region(b.toId).name} 수비군 · ${b.turn}/${b.maxTurns}턴`, 16, BOTTOM_Y0 + 28)

  // 안내 / 선택한 부대 정보
  ctx.font = '13px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  let hint = ''
  const sel = selectedSquad(b)
  if (b.resolved) hint = ''
  else if (b.side !== 'player') hint = '적군이 행동 중입니다...'
  else if (b.mode === 'select') hint = '부대를 클릭해 이동·공격하세요. 마우스를 올리면 예상 피해가 보입니다.'
  else if (b.mode === 'moving') hint = '파란 칸으로 이동(⚔ 표시 칸에서는 공격 가능)하거나, 사거리 안의 적(빨간 칸)을 눌러 제자리 공격!'
  else if (b.mode === 'targeting') hint = '공격할 적(빨간 칸)을 클릭하세요. 다른 곳을 누르면 취소됩니다.'
  else if (b.mode === 'tactic') hint = `${TACTICS[b.tactic].icon} ${TACTICS[b.tactic].name}: ${TACTICS[b.tactic].desc} — 대상을 클릭하세요.`
  ctx.fillText(hint, 16, BOTTOM_Y0 + 50)
  if (sel && !b.resolved) {
    ctx.fillStyle = '#ffe9b8'
    ctx.fillText(`선택: ${UNIT_NAME[sel.type]} ${sel.count}/${sel.max}명 · 사기 ${Math.round(sel.morale)} · ${TILE[b.tiles[sel.gy][sel.gx]].name}${sel.burn ? ' · 화염' : ''}${sel.buff ? ' · 고무' : ''}${sel.brace ? ' · 방진' : ''}`, 16, BOTTOM_Y0 + 72)
  } else if (!b.resolved && b.side === 'player') {
    ctx.fillStyle = 'rgba(255,233,184,0.8)'
    ctx.fillText(`전술 포인트 ${'●'.repeat(b.tp.attacker)}${'○'.repeat(Math.max(0, 5 - b.tp.attacker))} (턴마다 +1) · 전술은 한 턴에 한 번`, 16, BOTTOM_Y0 + 72)
  }
  if (b.resolved) {
    ctx.fillStyle = b.outcome === 'attacker' ? '#9fe08a' : '#ff9f9f'
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText(b.outcome === 'attacker' ? '승리! 영지를 점령했습니다.' : '패배... 병력을 물렸습니다.', 16, BOTTOM_Y0 + 72)
  }

  for (const btn of bottomButtons()) {
    const active = btn.tactic && b.mode === 'tactic' && b.tactic === btn.tactic
    drawBtn(active ? { ...btn, kind: 'primary' } : btn)
  }
  // 도움말 (지형 · 보너스)
  ctx.textAlign = 'left'
  ctx.font = '12px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.fillText('지형: 🌲숲(받는 피해 -20% · 이동 2칸) ⛰언덕(피해 -13% · 궁병 사거리+1) · 바위/강은 통과 불가', 16, BOTTOM_Y0 + 146)
  ctx.fillText('보너스: 측면 +15% · 후방 +30% · 기병 2칸 이상 돌격 +35%(창벽에는 막힘) · 인접 아군 지원 +8% · 사기가 0이면 패주', 16, BOTTOM_Y0 + 166)
}

function drawToast() {
  if (!state.toast || toastTimer <= 0) return
  const w = Math.min(760, ctx.measureText(state.toast).width + 40)
  ctx.fillStyle = 'rgba(0,0,0,0.8)'
  ctx.fillRect(CANVAS_W / 2 - w / 2, 8, w, 28)
  ctx.fillStyle = '#ffe066'
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(state.toast, CANVAS_W / 2, 27)
}

function continueButtonRect() {
  if (!hasSave() || !readSave()) return null
  return { x: CANVAS_W / 2 - 170, y: 276, w: 340, h: 42 }
}

function drawTitle() {
  const W = CANVAS_W
  const H = CANVAS_H
  const t = performance.now() / 1000

  // dusk sky + low sun
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#2a1a2e')
  sky.addColorStop(0.5, '#8a3a2e')
  sky.addColorStop(0.78, '#e8963a')
  sky.addColorStop(1, '#f2c96a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(255,220,140,0.25)'
  ctx.beginPath()
  ctx.arc(W * 0.72, H * 0.66, 110, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffe2a0'
  ctx.beginPath()
  ctx.arc(W * 0.72, H * 0.66, 66, 0, Math.PI * 2)
  ctx.fill()

  // far and near mountain ridges
  const ridge = (baseY, amp, color, seed) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let x = 0; x <= W; x += 20) {
      const y = baseY - Math.abs(Math.sin(x * 0.006 + seed)) * amp - Math.sin(x * 0.021 + seed * 3) * amp * 0.18
      ctx.lineTo(x, y)
    }
    ctx.lineTo(W, H)
    ctx.closePath()
    ctx.fill()
  }
  ridge(H * 0.74, 150, '#5a2a34', 1.3)
  ridge(H * 0.84, 100, '#33182a', 4.1)

  // castle keep silhouette on the hill (stacked curved roofs)
  const cx = W * 0.3
  const cb = H * 0.8
  ctx.fillStyle = '#170b18'
  ctx.beginPath()
  ctx.moveTo(cx - 150, cb + 40)
  ctx.lineTo(cx - 100, cb - 30)
  ctx.lineTo(cx + 100, cb - 30)
  ctx.lineTo(cx + 150, cb + 40)
  ctx.closePath()
  ctx.fill()
  const tier = (y, w, h) => {
    ctx.fillRect(cx - w * 0.36, y - h, w * 0.72, h)
    ctx.beginPath()
    ctx.moveTo(cx - w / 2 - 12, y - h + 4)
    ctx.quadraticCurveTo(cx - w / 2 + 6, y - h - 6, cx - w * 0.3, y - h - 16)
    ctx.lineTo(cx + w * 0.3, y - h - 16)
    ctx.quadraticCurveTo(cx + w / 2 - 6, y - h - 6, cx + w / 2 + 12, y - h + 4)
    ctx.closePath()
    ctx.fill()
  }
  tier(cb - 30, 190, 46)
  tier(cb - 92, 140, 40)
  tier(cb - 148, 96, 34)
  ctx.beginPath()
  ctx.moveTo(cx - 34, cb - 198)
  ctx.lineTo(cx, cb - 228)
  ctx.lineTo(cx + 34, cb - 198)
  ctx.closePath()
  ctx.fill()
  // lit windows
  ctx.fillStyle = 'rgba(255,200,110,0.9)'
  for (const [wx, wy] of [[-40, -52], [0, -52], [40, -52], [-22, -112], [22, -112], [0, -166]]) ctx.fillRect(cx + wx - 5, cb + wy, 10, 12)

  // foreground ground + army banners waving
  ctx.fillStyle = '#120812'
  ctx.fillRect(0, H - 56, W, 56)
  const colors = ['#c0392b', '#2e6fb5', '#3f9a4d', '#d9a52a', '#8a4fb0', '#c0392b', '#2e6fb5']
  colors.forEach((c, i) => {
    const bx = W * 0.5 + i * 62 + (i % 2) * 14
    const by = H - 56
    const ph = t * 2.4 + i * 0.9
    ctx.strokeStyle = '#0b050b'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(bx, by + 10)
    ctx.lineTo(bx, by - 96)
    ctx.stroke()
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.moveTo(bx + 1, by - 96)
    ctx.quadraticCurveTo(bx + 16, by - 94 + Math.sin(ph) * 4, bx + 30, by - 96 + Math.sin(ph + 1) * 5)
    ctx.lineTo(bx + 30, by - 40 + Math.sin(ph + 1.6) * 5)
    ctx.quadraticCurveTo(bx + 16, by - 38 + Math.sin(ph + 0.6) * 4, bx + 1, by - 40)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.beginPath()
    ctx.arc(bx + 15, by - 68 + Math.sin(ph + 0.8) * 3, 6, 0, Math.PI * 2)
    ctx.fill()
    // spearman heads under the banner
    ctx.fillStyle = '#0b050b'
    ctx.beginPath()
    ctx.arc(bx - 10, by - 6, 8, 0, Math.PI * 2)
    ctx.arc(bx + 22, by - 4, 8, 0, Math.PI * 2)
    ctx.fill()
  })

  // title + red seal
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 76px serif'
  ctx.strokeStyle = 'rgba(20,8,12,0.85)'
  ctx.lineWidth = 10
  ctx.strokeText('천하제패', W / 2, 170)
  ctx.fillStyle = '#ffe9b8'
  ctx.fillText('천하제패', W / 2, 170)
  ctx.save()
  ctx.translate(W / 2 + 205, 120)
  ctx.rotate(0.12)
  ctx.fillStyle = '#b8261f'
  ctx.fillRect(-22, -22, 44, 44)
  ctx.fillStyle = '#ffe9b8'
  ctx.font = 'bold 20px serif'
  ctx.fillText('天', -9, -3)
  ctx.fillText('下', 10, -3)
  ctx.fillText('制', -9, 17)
  ctx.fillText('覇', 10, 17)
  ctx.restore()
  ctx.font = '16px sans-serif'
  ctx.fillStyle = '#ffd9a0'
  ctx.fillText('영지를 다스리고 군을 일으켜 천하를 통일하라', W / 2, 206)
  ctx.globalAlpha = 0.55 + Math.sin(t * 3) * 0.45
  ctx.font = 'bold 17px sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText('클릭하여 새로 시작', W / 2, 252)
  const cbtn = continueButtonRect()
  if (cbtn) {
    const sv = readSave()
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(20,8,12,0.65)'
    ctx.beginPath(); ctx.roundRect(cbtn.x, cbtn.y, cbtn.w, cbtn.h, 12); ctx.fill()
    ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2; ctx.stroke()
    ctx.fillStyle = '#ffe9b8'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText(`이어하기 (C) · ${sv.year}년차 ${SEASON_NAMES[sv.season]}`, cbtn.x + cbtn.w / 2, cbtn.y + 27)
  }
  ctx.globalAlpha = 1
}

function introCard(x, y, w, h, title, color, lines) {
  ctx.fillStyle = 'rgba(255,240,210,0.06)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 12)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, 34, [12, 12, 0, 0])
  ctx.fill()
  ctx.fillStyle = '#231b12'
  ctx.textAlign = 'center'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillText(title, x + w / 2, y + 23)
  ctx.fillStyle = '#f2e8d4'
  ctx.font = '13px sans-serif'
  ctx.textAlign = 'left'
  lines.forEach((l, i) => ctx.fillText(l, x + 16, y + 58 + i * 22))
}

function drawIntro() {
  const W = CANVAS_W
  const H = CANVAS_H
  const t = performance.now() / 1000
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#2a1f14')
  bg.addColorStop(1, '#1a130c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // faint banner stripes
  ctx.fillStyle = 'rgba(255,224,140,0.035)'
  for (let x = 0; x < W; x += 60) ctx.fillRect(x, 0, 24, H)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffe066'
  ctx.font = 'bold 28px sans-serif'
  ctx.fillText('후한 말, 군웅할거의 시대', W / 2, 62)
  ctx.fillStyle = 'rgba(255,224,140,0.5)'
  ctx.fillRect(W / 2 - 150, 74, 300, 2)

  // goal banner
  ctx.fillStyle = 'rgba(200,60,50,0.18)'
  ctx.beginPath()
  ctx.roundRect(W / 2 - 330, 92, 660, 46, 10)
  ctx.fill()
  ctx.strokeStyle = '#d96a52'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#ffd9cc'
  ctx.font = 'bold 15px sans-serif'
  ctx.fillText('목표: 7개 영지를 모두 통일하거나, 40계절(10년) 뒤 가장 강한 세력이 되면 승리!', W / 2, 121)

  // three kinds of action
  const cw = Math.min(290, (W - 80 - 40) / 3)
  const gap = 20
  const x0 = (W - (cw * 3 + gap * 2)) / 2
  introCard(x0, 160, cw, 150, '내정', '#8fcf6a', ['농업 · 상업 · 축성으로 영지를 키워요.', '치안이 낮으면 반란이 일어나요.', '점령한 직후엔 내정을 챙기세요.'])
  introCard(x0 + cw + gap, 160, cw, 150, '외교', '#6ab0e8', ['불가침 · 동맹 · 혼인동맹을 맺어요.', '오른쪽 "천하 정세" 패널에서', '각 세력의 영지 수와 관계를 확인!'])
  introCard(x0 + (cw + gap) * 2, 160, cw, 150, '군사', '#e8a04a', ['모병하고 출진해 영지를 빼앗아요.', '전투는 격자 위에서 병력을 움직여요.', '장수의 통솔과 지형이 승패를 가릅니다.'])

  // unit triangle
  const ty = 345
  ctx.fillStyle = 'rgba(255,240,210,0.06)'
  ctx.beginPath()
  ctx.roundRect(x0, ty, cw * 3 + gap * 2, 150, 12)
  ctx.fill()
  ctx.fillStyle = '#ffe066'
  ctx.font = 'bold 15px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('병종 상성', x0 + 18, ty + 28)
  const nodes = [
    { x: W / 2 - 150, label: '창병', color: '#8fcf6a' },
    { x: W / 2, label: '기병', color: '#e8a04a' },
    { x: W / 2 + 150, label: '궁병', color: '#6ab0e8' },
  ]
  nodes.forEach((n, i) => {
    ctx.fillStyle = n.color
    ctx.beginPath()
    ctx.arc(n.x, ty + 72, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#231b12'
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(n.label, n.x, ty + 78)
    if (i < 2) {
      // arrow: the left unit beats the right one
      const ax = n.x + 34
      const bx = nodes[i + 1].x - 40
      ctx.strokeStyle = '#ffe9b0'
      ctx.fillStyle = '#ffe9b0'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(ax, ty + 72)
      ctx.lineTo(bx, ty + 72)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(bx + 8, ty + 72)
      ctx.lineTo(bx - 4, ty + 64)
      ctx.lineTo(bx - 4, ty + 80)
      ctx.closePath()
      ctx.fill()
    }
  })
  ctx.fillStyle = '#f2e8d4'
  ctx.font = '13px sans-serif'
  ctx.fillText('창병 > 기병 > 궁병 > 창병   ·   궁병은 사거리 2에서 반격 없이 공격   ·   산악 지형은 수비에 유리', W / 2, ty + 130)

  ctx.fillStyle = '#c8b894'
  ctx.font = '13px sans-serif'
  ctx.fillText('조작: 영지 클릭으로 선택·행동 · 세력 이름 클릭으로 외교 · 하단 버튼으로 턴 종료 · 매 턴 시작에 부관이 다음 행동을 물어봅니다', W / 2, ty + 178)

  ctx.globalAlpha = 0.55 + Math.sin(t * 3) * 0.45
  ctx.fillStyle = '#ffe066'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillText('클릭하여 시작', W / 2, H - 40)
  ctx.globalAlpha = 1
}

function drawEnding() {
  ctx.fillStyle = 'rgba(10,8,4,0.85)'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 20px sans-serif'
  const lines = (state.gameOverText || '').split('\n')
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, CANVAS_H / 2 - 40 + i * 30))
  ctx.font = '14px sans-serif'
  ctx.fillStyle = '#ccc'
  ctx.fillText('R 키를 눌러 다시 시작', CANVAS_W / 2, CANVAS_H / 2 + 90)
}

// ---------- Advisor scene (turn start) ----------
function drawAdvisor(cx, baseY) {
  const OUTLINE = '#2a2017'
  const t = performance.now() / 1000

  // kimono body + layered collar
  ctx.beginPath()
  ctx.moveTo(cx - 34, baseY + 10)
  ctx.lineTo(cx - 20, baseY - 40)
  ctx.lineTo(cx + 20, baseY - 40)
  ctx.lineTo(cx + 34, baseY + 10)
  ctx.closePath()
  ctx.fillStyle = '#7a2e2e'
  ctx.fill()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = OUTLINE
  ctx.stroke()
  // winged shoulders (kataginu)
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(cx + s * 12, baseY - 40)
    ctx.lineTo(cx + s * 40, baseY - 36)
    ctx.lineTo(cx + s * 30, baseY - 14)
    ctx.lineTo(cx + s * 16, baseY - 22)
    ctx.closePath()
    ctx.fillStyle = '#a63a3a'
    ctx.fill()
    ctx.lineWidth = 1.8
    ctx.stroke()
  }
  // inner collar (white, then gold edge) forming a deep V
  ctx.beginPath()
  ctx.moveTo(cx - 12, baseY - 40)
  ctx.lineTo(cx, baseY - 18)
  ctx.lineTo(cx + 12, baseY - 40)
  ctx.lineTo(cx + 7, baseY - 40)
  ctx.lineTo(cx, baseY - 28)
  ctx.lineTo(cx - 7, baseY - 40)
  ctx.closePath()
  ctx.fillStyle = '#f2ead8'
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#c9a85c'
  ctx.stroke()
  // family crest
  ctx.beginPath()
  ctx.arc(cx, baseY - 4, 5, 0, Math.PI * 2)
  ctx.fillStyle = '#f2ead8'
  ctx.fill()
  ctx.strokeStyle = '#7a2e2e'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(cx, baseY - 4, 3, 0, Math.PI * 2)
  ctx.stroke()
  // sash
  ctx.fillStyle = '#2a2a44'
  ctx.fillRect(cx - 24, baseY - 14, 48, 6)

  // neck + head
  const hy = baseY - 56
  ctx.fillStyle = '#d9a97c'
  ctx.fillRect(cx - 5, baseY - 44, 10, 8)
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(cx + s * 15.5, hy + 1, 2.8, 4, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#e8b98a'
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = OUTLINE
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(cx, hy, 16, 0, Math.PI * 2)
  ctx.fillStyle = '#e8b98a'
  ctx.fill()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = OUTLINE
  ctx.stroke()

  // hair: shaved front with topknot (chonmage) and side locks
  ctx.fillStyle = '#1c1c1c'
  ctx.beginPath()
  ctx.arc(cx, hy - 3, 16, Math.PI * 1.05, Math.PI * 1.95)
  ctx.lineTo(cx + 9, hy - 12)
  ctx.quadraticCurveTo(cx, hy - 16, cx - 9, hy - 12)
  ctx.closePath()
  ctx.fill()
  for (const s of [-1, 1]) ctx.fillRect(cx + s * 15 - 1.5, hy - 8, 3, 10)
  ctx.beginPath()
  ctx.ellipse(cx + 2, hy - 22, 6, 3.2, -0.25, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(cx - 1, hy - 19, 4, 5)
  ctx.fillStyle = '#c9a85c' // hair tie
  ctx.fillRect(cx - 1.5, hy - 15.5, 5, 1.8)

  // eyes
  const blink = (t % 4.6) > 4.45
  for (const s of [-1, 1]) {
    const ex = cx + s * 6
    if (blink) {
      ctx.strokeStyle = OUTLINE
      ctx.lineWidth = 1.6
      ctx.beginPath(); ctx.moveTo(ex - 3.2, hy + 1); ctx.lineTo(ex + 3.2, hy + 1); ctx.stroke()
      continue
    }
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.ellipse(ex, hy + 1, 3.4, 2.6, 0, 0, Math.PI * 2); ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = OUTLINE
    ctx.stroke()
    ctx.fillStyle = '#3a2a1c'
    ctx.beginPath(); ctx.arc(ex - s * 0.4, hy + 1, 1.9, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(ex - s * 0.4 + 0.8, hy + 0.2, 0.6, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 1.6
    ctx.beginPath(); ctx.moveTo(ex - 3.6, hy - 1.4); ctx.lineTo(ex + 3.6, hy - 1.4 - s * -0.0); ctx.stroke()
  }
  // thin, composed brows (inner ends slightly lowered = stern)
  ctx.strokeStyle = '#1c1c1c'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(cx + s * 2.5, hy - 5)
    ctx.lineTo(cx + s * 9.5, hy - 6.8)
    ctx.stroke()
  }
  ctx.lineCap = 'butt'
  // nose, moustache, mouth, light beard
  ctx.strokeStyle = 'rgba(120,70,50,0.8)'
  ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.moveTo(cx - 1, hy + 3); ctx.quadraticCurveTo(cx - 3, hy + 8, cx + 1, hy + 8); ctx.stroke()
  ctx.fillStyle = '#1c1c1c'
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(cx, hy + 9.5)
    ctx.quadraticCurveTo(cx + s * 6, hy + 8, cx + s * 11, hy + 12)
    ctx.quadraticCurveTo(cx + s * 6, hy + 11.5, cx, hy + 11)
    ctx.fill()
  }
  ctx.strokeStyle = '#7a3a3a'
  ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.moveTo(cx - 3.5, hy + 13); ctx.quadraticCurveTo(cx, hy + 14.5, cx + 3.5, hy + 13); ctx.stroke()
  ctx.fillStyle = '#1c1c1c'
  ctx.beginPath(); ctx.moveTo(cx - 3, hy + 15.2); ctx.lineTo(cx + 3, hy + 15.2); ctx.lineTo(cx, hy + 21); ctx.closePath(); ctx.fill()
}

function wrapLines(text, maxW, font) {
  ctx.font = font
  const out = []
  let line = ''
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch } else line += ch
  }
  if (line) out.push(line)
  return out
}
const ADVISOR_TIPS = [
  '내정(농업·상업)을 먼저 키우면 매 계절 금과 쌀이 늘어납니다.',
  '병력이 상한에 닿으면 농업을 올려야 더 모병할 수 있습니다.',
  '이웃 세력과 불가침을 맺어 두고 한 방향으로 집중하세요.',
  '지형을 활용하세요. 숲은 받는 피해가 줄고, 언덕은 궁병 사거리가 늘어납니다.',
  '치안이 낮아지면 반란이 일어납니다. 방치하지 마세요.',
]
function drawAdvisorScene() {
  ctx.fillStyle = 'rgba(20, 15, 8, 0.6)'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

  const rep = state.report
  const events = rep ? rep.events : []
  const lines = []
  events.forEach((t) => lines.push(...wrapLines('· ' + t, 470, '14px sans-serif')))
  const extra = rep && rep.more ? 1 : 0
  const panelW = 700
  const tipLines = rep ? 0 : wrapLines('조언: ' + ADVISOR_TIPS[(state.turnCount || 0) % ADVISOR_TIPS.length], 470, '14px sans-serif').length
  const panelH = rep ? 176 + Math.max(1, Math.min(lines.length, 8)) * 20 + extra * 20 : 150 + tipLines * 20
  const panelX = CANVAS_W / 2 - panelW / 2
  const panelY = Math.min(CANVAS_H - panelH - 30, 300)

  ctx.fillStyle = '#2b2317'
  ctx.beginPath()
  ctx.roundRect(panelX, panelY, panelW, panelH, 12)
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#c9a85c'
  ctx.stroke()

  drawAdvisor(panelX + 80, panelY - 6)

  const tx = panelX + 170
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffe9b8'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillText('부관', tx, panelY + 32)

  ctx.fillStyle = '#fff'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillText(`주공, ${state.year}년 ${SEASON_NAMES[state.season]}이 시작되었습니다.`, tx, panelY + 62)
  let y = panelY + 90
  if (rep) {
    ctx.font = '14px sans-serif'
    ctx.fillStyle = '#ffe9a0'
    ctx.fillText(`지난 계절 수입  금 ${rep.gold >= 0 ? '+' : ''}${rep.gold}`, tx, y)
    ctx.fillStyle = '#c8f0a8'
    ctx.fillText(`쌀 ${rep.rice >= 0 ? '+' : ''}${rep.rice}`, tx + 190, y)
    y += 26
    if (lines.length) {
      ctx.fillStyle = '#ffcf9a'
      ctx.font = 'bold 13px sans-serif'
      ctx.fillText('천하의 소식', tx, y)
      y += 20
      ctx.fillStyle = '#f0e6d0'
      ctx.font = '14px sans-serif'
      lines.slice(0, 8).forEach((l) => { ctx.fillText(l, tx, y); y += 20 })
      if (rep.more) { ctx.fillStyle = '#bba'; ctx.fillText(`…외 ${rep.more}건`, tx, y); y += 20 }
    } else {
      ctx.fillStyle = '#bba'
      ctx.font = '14px sans-serif'
      ctx.fillText('지난 계절은 조용히 지나갔습니다.', tx, y)
      y += 20
    }
  } else {
    ctx.fillStyle = '#e8dcc0'
    ctx.font = '14px sans-serif'
    const tip = ADVISOR_TIPS[(state.turnCount || 0) % ADVISOR_TIPS.length]
    wrapLines('조언: ' + tip, 470, '14px sans-serif').forEach((l) => { ctx.fillText(l, tx, y); y += 20 })
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = '12px sans-serif'
  ctx.fillText('무엇을 하시겠습니까?  (클릭 또는 Space / Enter 로 계속)', tx, panelY + panelH - 16)
}

function render() {
  if (toastTimer > 0) toastTimer -= 1 / 60
  updateFloatingTexts()
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  if (state.phase === 'title') return drawTitle()
  if (state.phase === 'intro') return drawIntro()
  if (state.phase === 'ending') return drawEnding()

  drawBackground()
  if (state.phase === 'battle' && state.battle) drawBattleScene()
  else drawMap()
  drawHud()
  drawRankingPanel()
  drawBottomPanel()
  drawMapTooltip()
  drawToast()

  if (state.phase === 'turnStart') drawAdvisorScene()
}

let lastLoopT = performance.now()
let lastPhase = null
function loop() {
  const now = performance.now()
  const dt = Math.min(0.05, (now - lastLoopT) / 1000)
  lastLoopT = now
  if (state.phase === 'battle') updateBattle(dt)
  if (state.phase !== lastPhase) {
    if (state.phase === 'ending' && audioCtx) sfx.ending(/승리/.test(state.gameOverText || ''))
    lastPhase = state.phase
  }
  setTrack(state.phase === 'battle' ? 'battle' : state.phase === 'ending' ? null : 'map')
  render()
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

window.__sg = { get state() { return state }, startBattle, region, handleBattleGridClick, endPlayerBattleTurn, startTactic, updateBattle, ai: { aiPlanSquad, aiTactic, sideSquads, reach, targetsFrom, canUseTactic, tacticTargets } }
