// F1 그랑프리 레이싱 — 탑다운 캔버스 레이싱 (차량 물리 · AI 7대 · 3개 서킷 · 출발 신호 · 랩 타임 · 슬립스트림)
import { TRACKS, buildTrack, pointAt, customFromStroke } from './tracks.js'
import { TEAMS, DRIVERS, KMH, VMAX, clamp, wrapA, makeCar, placeCar, stepCar, trackInfo, aiDrive, collide, drawCar, speedOf, settleDamage } from './car.js'
import { unlockAudio, updateEngine, sfx, toggleMute, isMuted } from './sfx.js'

const canvas = document.getElementById('game')
const ctx = canvas.getContext('2d')
const W = canvas.width
const H = canvas.height
const params = new URLSearchParams(location.search)
const AUTO = params.has('auto') // 테스트용: 플레이어 차도 AI 가 운전
const TS = Math.max(1, +params.get('ts') || 1) // 테스트용: 시간 배속

// ---------- 설정 / 저장 ----------
const SETTINGS_KEY = 'f1-racing-settings-v2' // v2: 기본 난이도를 '쉬움' 으로
const BEST_KEY = 'f1-racing-best-v1'
const LAP_CHOICES = [2, 3, 5, 8]
const DIFF_NAMES = ['쉬움', '보통', '어려움']
const DMG_SCALE = [0.55, 0.85, 1.15] // 내 차가 받는 파손 배율
const DIFF_SKILL = [0.5, 0.7, 0.88] // AI 실력 (1.0 = 사람이 낼 수 있는 한계에 가까움)
const settings = { track: 0, laps: 1, diff: 0, team: 0 }
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')) } catch { /* noop */ }
if (params.has('laps')) settings.laps = clamp(LAP_CHOICES.indexOf(+params.get('laps')), 0, 3)
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch { /* noop */ } }
let bests = {}
try { bests = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') } catch { /* noop */ }
function saveBest(id, ms) {
  if (!bests[id] || ms < bests[id]) {
    bests[id] = ms
    try { localStorage.setItem(BEST_KEY, JSON.stringify(bests)) } catch { /* noop */ }
    return true
  }
  return false
}
const fmt = (s) => {
  if (!isFinite(s)) return '--:--.---'
  const ms = Math.round(s * 1000)
  const m = Math.floor(ms / 60000)
  const sec = Math.floor((ms % 60000) / 1000)
  return `${m}:${String(sec).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}

// ---------- 서킷 캐시 ----------
const CUSTOM_KEY = 'f1-racing-custom-v1'
const CUSTOM_ID = TRACKS.length // 마우스로 그린 코스는 마지막 번호
let customDef = null
try {
  const c = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null')
  if (c && c.ctrl) customDef = { id: 'custom', name: '내가 그린 코스', desc: '직접 그린 나만의 서킷.', width: 200, ctrl: c.ctrl, scale: 1, color: '#f2c14e' }
} catch { /* noop */ }
if (settings.track === CUSTOM_ID && !customDef) settings.track = 0
if (settings.track > CUSTOM_ID || settings.track < 0) settings.track = 0
const trackDef = (i) => (i === CUSTOM_ID ? customDef : TRACKS[i])
const trackCache = {}
function getTrack(i) {
  if (trackCache[i]) return trackCache[i]
  const tr = buildTrack(trackDef(i))
  const path = new Path2D()
  const wallL = new Path2D()
  const wallR = new Path2D()
  const off = tr.width / 2 + 190
  tr.pts.forEach((p, k) => {
    const h = tr.heading[k]
    const lx = p.x + Math.sin(h) * off
    const ly = p.y - Math.cos(h) * off
    const rx = p.x - Math.sin(h) * off
    const ry = p.y + Math.cos(h) * off
    if (k === 0) { path.moveTo(p.x, p.y); wallL.moveTo(lx, ly); wallR.moveTo(rx, ry) } else { path.lineTo(p.x, p.y); wallL.lineTo(lx, ly); wallR.lineTo(rx, ry) }
  })
  path.closePath(); wallL.closePath(); wallR.closePath()
  tr.path = path
  tr.wallL = wallL
  tr.wallR = wallR
  // 관중석 점
  let seed = 7
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  tr.crowd = []
  for (let k = 0; k < 260; k++) tr.crowd.push({ x: -430 + rnd() * 860, y: rnd() * 120, c: ['#e8e8ee', '#ff6b6b', '#ffd23f', '#6bc0ff', '#8fe38f', '#ff9ad2'][Math.floor(rnd() * 6)] })
  // 미니맵
  const b = tr.bounds
  const mw = 190
  const sc = mw / (b.maxX - b.minX)
  const mh = Math.ceil((b.maxY - b.minY) * sc)
  const mm = document.createElement('canvas')
  mm.width = mw + 12
  mm.height = mh + 12
  const mc = mm.getContext('2d')
  mc.lineJoin = 'round'
  mc.strokeStyle = 'rgba(255,255,255,0.9)'
  mc.lineWidth = 5
  mc.beginPath()
  tr.pts.forEach((p, k) => { const x = 6 + (p.x - b.minX) * sc; const y = 6 + (p.y - b.minY) * sc; k ? mc.lineTo(x, y) : mc.moveTo(x, y) })
  mc.closePath()
  mc.stroke()
  tr.mini = { canvas: mm, sc, minX: b.minX, minY: b.minY }
  trackCache[i] = tr
  return tr
}

// ---------- 상태 ----------
let mode = 'title' // 'title' | 'race' | 'results' | 'draw'
let drawing = { pts: [], active: false, error: '' }
let paused = false
let race = null
let cam = { x: 0, y: 0, a: 0, z: 0.7 }
let particles = []
let toasts = []
let menuRow = 0
let touchMode = false
const keys = {}
const touch = { left: false, right: false, gas: false, brake: false, boost: false }
const touchIds = new Map()
// 마우스/터치로 도로를 눌러 그 방향으로 달리기: 누르고 있는 동안 커서를, 놓으면 마지막 지점을 향해 간다
const mouse = { held: false, sx: 0, sy: 0, world: null, expire: 0, cur: null }

const GRID_BACK = 64
const GRID_ROW = 92
function gridSlot(k) {
  const row = Math.floor(k / 2)
  return { back: GRID_BACK + row * GRID_ROW, lat: k % 2 ? 36 : -36 }
}

function newRace(opts) {
  const tr = getTrack(opts.track)
  const attract = !!opts.attract
  const cars = []
  const playerSlot = attract ? -1 : 4
  const teamOrder = []
  for (let i = 0; i < TEAMS.length; i++) if (attract || i !== settings.team) teamOrder.push(i)
  let aiCount = 0
  for (let k = 0; k < 8; k++) {
    const isPlayer = k === playerSlot
    const ti = isPlayer ? settings.team : teamOrder[aiCount % teamOrder.length]
    if (!isPlayer) aiCount++
    const c = makeCar(k, TEAMS[ti], isPlayer ? 'YOU' : DRIVERS[(aiCount - 1) % 8], isPlayer ? 7 : (aiCount * 11 + 3) % 98 + 1, isPlayer)
    const g = gridSlot(k)
    placeCar(c, tr, -g.back / tr.spacing, g.lat)
    c.prog = -g.back / tr.spacing
    c.lastF = c.fidx
    c.lapIdx = -1
    c.maxLap = -1
    c.skill = DIFF_SKILL[settings.diff] + (7 - k) * 0.007 + (Math.random() - 0.5) * 0.03
    c.baseLane = (Math.random() - 0.5) * 70
    c.laneOff = c.baseLane
    c.react = 0.1 + Math.random() * 0.45
    cars.push(c)
  }
  race = {
    tr, cars, laps: attract ? 999 : LAP_CHOICES[settings.laps], t: 0, goT: attract ? 0 : 6.4,
    lights: 0, go: attract, finishCount: 0, attract, player: cars.find((c) => c.isPlayer) || null,
    fastest: { t: Infinity, who: '' }, resultsAt: 0, wrongT: 0, shake: 0, lightsPlayed: 0,
  }
  const f = race.player || cars[0]
  cam = { x: f.x, y: f.y, a: f.a, z: 0.7 }
  particles = []
  toasts = []
  paused = false
  return race
}

function toast(text, color = '#fff', dur = 2.4) {
  toasts.push({ text, color, t: dur, max: dur })
  if (toasts.length > 3) toasts.shift()
}

// ---------- 입력 ----------
window.addEventListener('keydown', (e) => {
  unlockAudio()
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
  if (e.repeat) { keys[e.code] = true; return }
  keys[e.code] = true
  if (e.code === 'KeyM') { toggleMute(); toast(isMuted() ? '소리 끔' : '소리 켬', '#bbb', 1.2) }
  if (mode === 'draw') { if (e.code === 'Escape') mode = 'title'; if (e.code === 'KeyC') drawing = { pts: [], active: false, error: '' } }
  else if (mode === 'title') titleKey(e.code)
  else if (mode === 'results') {
    if (e.code === 'Enter' || e.code === 'Space') startFromSettings()
    if (e.code === 'Escape' || e.code === 'KeyQ') toTitle()
  } else if (mode === 'race') {
    if (e.code === 'KeyP' || e.code === 'Escape') paused = !paused
    else if (paused) {
      if (e.code === 'Enter') paused = false
      if (e.code === 'KeyT') startFromSettings()
      if (e.code === 'KeyQ') toTitle()
    } else if (e.code === 'KeyR' && race.player && race.go) recover(race.player)
  }
})
window.addEventListener('keyup', (e) => { keys[e.code] = false })
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (mode === 'race' && !race.attract) paused = true })
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'race' && !race.attract) paused = true })

function toTitle() {
  mode = 'title'
  newRace({ track: settings.track, attract: true })
  paused = false
}
function startFromSettings() {
  saveSettings()
  newRace({ track: settings.track })
  mode = 'race'
}
function titleKey(code) {
  if (code === 'ArrowUp') menuRow = (menuRow + 4) % 5
  else if (code === 'ArrowDown') menuRow = (menuRow + 1) % 5
  else if (code === 'ArrowLeft') changeRow(menuRow, -1)
  else if (code === 'ArrowRight') changeRow(menuRow, 1)
  else if (code === 'KeyD') openEditor()
  else if (code === 'Enter' || code === 'Space') { if (menuRow === 4) startFromSettings(); else if (menuRow === 0) startFromSettings(); else changeRow(menuRow, 1) }
}
function selectTrack(i) {
  if (i === CUSTOM_ID && !customDef) { openEditor(); return }
  settings.track = i
  newRace({ track: i, attract: true })
  saveSettings()
  sfx.tick()
}
function openEditor() {
  drawing = { pts: [], active: false, error: '' }
  mode = 'draw'
}
function changeRow(row, d) {
  sfx.tick()
  if (row === 0) {
    let i = (settings.track + d + CUSTOM_ID + 1) % (CUSTOM_ID + 1)
    selectTrack(i)
    return
  }
  if (row === 1) settings.laps = (settings.laps + d + LAP_CHOICES.length) % LAP_CHOICES.length
  if (row === 2) settings.diff = (settings.diff + d + 3) % 3
  if (row === 3) settings.team = (settings.team + d + TEAMS.length) % TEAMS.length
  saveSettings()
}

// 마우스/터치
const CARD = { x0: 39, y: 204, w: 210, h: 104, gap: 14 }
const MENU_ROWS = [{ y: CARD.y, h: CARD.h }, ...[1, 2, 3, 4].map((i) => ({ y: 322 + (i - 1) * 50, h: 58 }))]
function toCanvas(e) {
  const r = canvas.getBoundingClientRect()
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
}
const TOUCH_BTN = {
  left: { x: 18, y: 478, w: 110, h: 100 }, right: { x: 138, y: 478, w: 110, h: 100 }, boost: { x: 470, y: 478, w: 130, h: 100 },
  brake: { x: 612, y: 478, w: 150, h: 100 }, gas: { x: 772, y: 478, w: 170, h: 100 },
}
function hitBtn(p) {
  for (const [k, b] of Object.entries(TOUCH_BTN)) if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return k
  return null
}
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio()
  if (e.pointerType === 'touch') touchMode = true
  const p = toCanvas(e)
  if (mode === 'draw') { editorDown(e, p); return }
  if (mode === 'title') {
    if (p.y >= CARD.y && p.y <= CARD.y + CARD.h) {
      const ci = Math.floor((p.x - CARD.x0) / (CARD.w + CARD.gap))
      if (ci >= 0 && ci <= CUSTOM_ID && p.x - CARD.x0 - ci * (CARD.w + CARD.gap) <= CARD.w) {
        menuRow = 0
        // 이미 고른 코스를 다시 누르면 바로 시작, 직접 그린 코스 카드의 아래쪽을 누르면 다시 그리기
        if (ci === CUSTOM_ID && customDef && p.y > CARD.y + CARD.h - 28) openEditor()
        else if (ci === settings.track) startFromSettings()
        else selectTrack(ci)
      }
    }
    MENU_ROWS.forEach((r, i) => {
      if (i === 0) return
      if (p.y >= r.y && p.y <= r.y + r.h && p.x > 250 && p.x < 710) {
        menuRow = i
        if (i === 4) startFromSettings()
        else changeRow(i, p.x < 480 ? -1 : 1)
      }
    })
  } else if (mode === 'results') {
    if (p.y > 520) startFromSettings()
  } else if (mode === 'race') {
    if (paused) { paused = false; return }
    if (p.x > W - 62 && p.y > H - 56) { paused = true; return }
    const b = hitBtn(p)
    if (b && touchMode) { touchIds.set(e.pointerId, b); touch[b] = true; canvas.setPointerCapture(e.pointerId) } else if (race.player && race.go) {
      mouse.held = true
      mouse.sx = p.x
      mouse.sy = p.y
      mouse.pid = e.pointerId
      canvas.setPointerCapture(e.pointerId)
    }
  }
})
function releasePointer(e) {
  const b = touchIds.get(e.pointerId)
  if (b) { touch[b] = false; touchIds.delete(e.pointerId) }
}
canvas.addEventListener('pointermove', (e) => {
  if (mode === 'draw') editorMove(toCanvas(e))
  else if (mouse.held && e.pointerId === mouse.pid) { const p = toCanvas(e); mouse.sx = p.x; mouse.sy = p.y }
})
canvas.addEventListener('pointerup', (e) => {
  if (mode === 'draw') editorUp(toCanvas(e))
  if (mouse.held && e.pointerId === mouse.pid) {
    mouse.held = false
    mouse.world = mouse.cur // 놓은 자리를 잠깐 더 향해 달린다
    mouse.expire = race ? race.t + 4 : 0
  }
  releasePointer(e)
})
canvas.addEventListener('pointercancel', releasePointer)

// ---------- 코스 그리기 ----------
const EDITOR_BTN = { back: { x: 20, y: 540, w: 130, h: 42 }, clear: { x: 160, y: 540, w: 130, h: 42 } }
function inBtn(p, b) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h }
function editorDown(e, p) {
  if (inBtn(p, EDITOR_BTN.back)) { mode = 'title'; return }
  if (inBtn(p, EDITOR_BTN.clear)) { drawing = { pts: [], active: false, error: '' }; return }
  drawing = { pts: [p], active: true, error: '' }
  canvas.setPointerCapture(e.pointerId)
}
function editorMove(p) {
  if (!drawing.active) return
  const l = drawing.pts[drawing.pts.length - 1]
  if (Math.hypot(p.x - l.x, p.y - l.y) > 7) drawing.pts.push(p)
}
function editorUp(p) {
  if (!drawing.active) return
  drawing.active = false
  const pts = drawing.pts
  if (pts.length < 12) { drawing.error = '조금 더 길게 그려 주세요'; return }
  const f = pts[0]
  const l = pts[pts.length - 1]
  if (Math.hypot(f.x - l.x, f.y - l.y) > 110) { drawing.error = '시작한 점 근처에서 끝내 주세요 (닫힌 코스)'; return }
  const r = customFromStroke(pts)
  if (r.error) { drawing.error = r.error; return }
  customDef = r.def
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify({ ctrl: r.def.ctrl })) } catch { /* noop */ }
  delete trackCache[CUSTOM_ID]
  settings.track = CUSTOM_ID
  saveSettings()
  mode = 'title'
  newRace({ track: CUSTOM_ID, attract: true })
  sfx.best()
  void p
}
function drawEditor() {
  ctx.fillStyle = '#10131b'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 1
  for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke() }
  for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
  text('나만의 서킷 그리기', W / 2, 54, 34, '#fff', 'center')
  text('마우스(또는 손가락)로 누른 채 닫힌 고리를 그리고, 시작한 점 근처에서 떼세요', W / 2, 88, 16, '#cfd6e4', 'center', 'normal')
  text('겹치지 않게 · 너무 뾰족하지 않게 그리면 좋아요. 그린 코스는 자동으로 부드럽게 다듬어져요.', W / 2, 112, 14, '#8a93a6', 'center', 'normal')
  const pts = drawing.pts
  if (pts.length > 1) {
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#3b3f47'
    ctx.lineWidth = 26
    ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke()
    ctx.strokeStyle = '#f2f2f2'
    ctx.lineWidth = 2
    ctx.setLineDash([12, 14])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = '#4be38d'
    ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, 11, 0, 6.3); ctx.fill()
    text('START', pts[0].x, pts[0].y - 18, 13, '#4be38d', 'center')
  }
  if (drawing.error) text(drawing.error, W / 2, 512, 20, '#ff8a5c', 'center')
  for (const [k, b] of Object.entries(EDITOR_BTN)) {
    panel(b.x, b.y, b.w, b.h, 0.7)
    text(k === 'back' ? '← 돌아가기 (Esc)' : '지우기 (C)', b.x + b.w / 2, b.y + 27, 14, '#fff', 'center')
  }
}

function recover(c) {
  const tr = race.tr
  const prog = c.prog
  const f = c.fidx
  placeCar(c, tr, f, 0)
  c.prog = prog
  c.lastF = f
  toast('코스로 복귀', '#9fd', 1.2)
}

// ---------- 시뮬레이션 ----------
// 화면 좌표 → 월드 좌표 (그릴 때의 변환의 역)
function screenToWorld(sx, sy) {
  const x = (sx - W / 2) / cam.z
  const y = (sy - H * 0.62) / cam.z
  const a = Math.PI / 2 + cam.a
  return { x: cam.x + x * Math.cos(a) - y * Math.sin(a), y: cam.y + x * Math.sin(a) + y * Math.cos(a) }
}

function playerControl(c) {
  const L = keys.ArrowLeft || keys.KeyA || touch.left
  const R = keys.ArrowRight || keys.KeyD || touch.right
  let thr = keys.ArrowUp || keys.KeyW || touch.gas ? 1 : 0
  let brk = keys.ArrowDown || keys.KeyS || touch.brake ? 1 : 0
  let steer = (R ? 1 : 0) - (L ? 1 : 0)
  c.boosting = !!(keys.Space || keys.ShiftLeft || keys.ShiftRight || touch.boost)
  // 마우스/터치로 도로를 누르면 그 방향으로: 방향키로 조향하면 마우스는 잠시 쉰다
  let target = null
  if (steer !== 0) mouse.world = null
  else if (mouse.held) target = screenToWorld(mouse.sx, mouse.sy)
  else if (mouse.world && race.t < mouse.expire && Math.hypot(mouse.world.x - c.x, mouse.world.y - c.y) > 170) target = mouse.world
  else mouse.world = null
  mouse.cur = target
  if (target) {
    const diff = wrapA(Math.atan2(target.y - c.y, target.x - c.x) - c.a)
    steer = clamp(diff * 2.4, -1, 1)
    if (!brk) {
      thr = 1 // 마우스를 누르고 있는 동안은 계속 가속
      // 거의 반대쪽(뒤)을 눌렀을 때만 알아서 속도를 줄여 방향을 돌린다
      const sp = Math.hypot(c.vx, c.vy)
      if (Math.abs(diff) > 2.0 && sp > 350) { thr = 0; brk = 0.5 }
    }
  }
  c.thr = thr
  c.brk = brk
  c.steerTarget = steer
}

function simulate(dt) {
  const { tr, cars } = race
  race.t += dt
  // 출발 신호
  if (!race.go) {
    const n = clamp(Math.floor((race.t - 1.0) / 0.9) + 1, 0, 5)
    if (n > race.lights) { race.lights = n; sfx.light() }
    if (race.t >= race.goT) { race.go = true; race.lights = 0; sfx.go(); toast('GO!', '#7CFC7C', 1.4) }
  }
  const t0 = race.goT
  for (const c of cars) {
    c.hitFlash = Math.max(0, c.hitFlash - dt * 3)
    c.bump = 0
    const ai = !c.isPlayer || AUTO || c.finished
    if (ai) {
      if (race.go && race.t >= t0 + c.react) {
        // 초보자 배려: 쉬움/보통에서는 멀리 앞서가는 AI 가 조금 느려져 따라잡을 수 있다
        const pl = race.player
        c.skillEff = c.skill
        if (pl && !AUTO && settings.diff < 2) {
          const gap = (c.prog - pl.prog) * tr.spacing
          if (gap > 0) c.skillEff = c.skill * (1 - clamp(gap / (settings.diff === 0 ? 5000 : 9000), 0, settings.diff === 0 ? 0.28 : 0.15))
        }
        aiDrive(c, tr, cars, dt, race)
      }
      else { c.thr = 0; c.brk = 0; c.steerTarget = 0 }
    } else if (race.go) playerControl(c)
    else { c.thr = 0; c.brk = 0; c.steerTarget = 0 }
    // 조향은 부드럽게 따라가게
    c.steer += (c.steerTarget - c.steer) * Math.min(1, dt * (ai ? 14 : 9))
    // 슬립스트림: 앞차 바로 뒤
    c.slip = false
    for (const o of cars) {
      if (o === c) continue
      const dx = o.x - c.x
      const dy = o.y - c.y
      const d = Math.hypot(dx, dy)
      if (d < 300 && d > 30) {
        const ang = Math.abs(wrapA(Math.atan2(dy, dx) - c.a))
        if (ang < 0.22 && Math.abs(wrapA(o.a - c.a)) < 0.5) { c.slip = true; break }
      }
    }
    stepCar(c, tr, dt, race.go)
  }
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    collide(cars[i], cars[j])
  }
  const N = tr.N
  for (const c of cars) {
    trackInfo(c, tr)
    // 부스터 패드: 위를 지나면 게이지 +40% 와 순간 가속
    for (let pi = 0; pi < tr.pads.length; pi++) {
      let d = c.fidx - tr.pads[pi]
      if (d > N / 2) d -= N
      if (d < -N / 2) d += N
      if (Math.abs(d) < 1.4 && Math.abs(c.lat) < 62 && (c.padCool[pi] || 0) <= race.t) {
        c.padCool[pi] = race.t + 6
        c.boost = Math.min(1, c.boost + 0.4)
        c.vx += Math.cos(c.a) * 120
        c.vy += Math.sin(c.a) * 120
        if (c.isPlayer && !race.attract) { sfx.pad(); toast('부스터 패드!  게이지 +40%', '#7ee8ff', 1.4) }
      }
    }
    if (c.isPlayer && c.boostOn && !c.wasBoost && !race.attract) sfx.boost()
    c.wasBoost = c.boostOn
    // 충돌 · 벽에 부딪힌 충격으로 파손 (난이도가 낮을수록 덜 부서진다)
    settleDamage(c, c.isPlayer ? DMG_SCALE[settings.diff] : 1)
    handleCarEvents(c)
    // 랩 처리
    const li = Math.floor(c.prog / N)
    if (li > c.maxLap) {
      c.maxLap = li
      if (li === 0) c.lapStart = race.t
      else if (li >= 1) {
        const lt = race.t - c.lapStart
        c.lapStart = race.t
        c.lapTimes.push(lt)
        c.lap = li
        if (lt < c.best) c.best = lt
        if (lt < race.fastest.t) {
          race.fastest = { t: lt, who: c.name }
          if (!race.attract && c.isPlayer) { toast(`최고 랩! ${fmt(lt)}`, '#d28bff', 2.8); sfx.best() }
          else if (!race.attract) toast(`최고 랩 ${c.name}  ${fmt(lt)}`, '#d28bff', 2)
        } else if (c.isPlayer && !race.attract) { toast(`랩 ${li}  ${fmt(lt)}`, '#fff', 2); sfx.lap() }
        if (li >= race.laps && !c.finished) {
          c.finished = true
          c.finishT = race.t
          c.finishRank = ++race.finishCount
          if (c.isPlayer) { sfx.finish(); toast(c.finishRank === 1 ? '우승!! 🏆' : `${c.finishRank}위로 완주!`, '#ffd23f', 3); race.resultsAt = race.t + 3.2 }
        }
      }
    }
  }
  // 순위
  const order = [...cars].sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog))
  order.forEach((c, i) => { c.pos = i + 1 })
  race.order = order
  // 역주행 경고
  const p = race.player
  if (p && race.go && !p.finished) {
    const h = tr.heading[p.idx]
    if (speedOf(p) > 120 && Math.abs(wrapA(Math.atan2(p.vy, p.vx) - h)) > 2.1) race.wrongT += dt
    else race.wrongT = Math.max(0, race.wrongT - dt * 2)
  }
  // 입자
  for (const c of cars) {
    if (Math.abs(c.x - cam.x) > 1400 || Math.abs(c.y - cam.y) > 1400) continue
    const sp = speedOf(c)
    if (c.damage > 0.3 && Math.random() < (c.damage - 0.25) * 0.9) addParticle(c, '#3d3d42', 1.0, 11)
    if (c.damage > 0.72 && Math.random() < 0.7) addParticle(c, '#ff8a2a', 0.35, 8)
    if (c.boostOn && Math.random() < 0.9) addParticle(c, Math.random() < 0.5 ? '#ffb347' : '#8fd8ff', 0.28, 7)
    if (c.surf !== 'track' && sp > 140 && Math.random() < 0.7) addParticle(c, c.surf === 'gravel' ? '#cdbb8e' : '#5d8f4a', 0.7, 14)
    else if ((c.slide > 0.75 || (c.brk > 0.9 && sp > 500)) && Math.random() < 0.6) addParticle(c, '#e8e8ee', 0.5, 10)
  }
  particles = particles.filter((q) => (q.t -= dt) > 0)
  for (const q of particles) {
    q.x += q.vx * dt
    q.y += q.vy * dt
    if (q.kind) { q.rot += q.vr * dt; q.vx *= 1 - 1.4 * dt; q.vy *= 1 - 1.4 * dt } else q.r += dt * 26
  }
  for (const t of toasts) t.t -= dt
  toasts = toasts.filter((t) => t.t > 0)
  race.shake = Math.max(0, race.shake - dt * 2.5)
  // 결과 화면
  if (race.player && race.player.finished && race.t > race.resultsAt && mode === 'race') {
    const best = race.player.best
    if (isFinite(best)) race.newBest = saveBest(race.tr.def.id, best)
    mode = 'results'
  }
}
// 충돌 이벤트 → 불꽃 · 파편 · 부품 이탈 · 소리 · 알림
function chip(x, y, vx, vy, color, w, h, life) {
  if (particles.length > 320) return
  particles.push({ kind: 'chip', x, y, vx, vy, r: 0, t: life, max: life, color, w, h, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 16 })
}
function handleCarEvents(c) {
  for (const ev of c.events) {
    const near = Math.abs(c.x - cam.x) < 1400 && Math.abs(c.y - cam.y) < 1400
    if (ev.type === 'hit' && near) {
      const n = clamp(Math.floor(ev.power / 26), 3, 24)
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.3
        const sp = 120 + Math.random() * 420
        if (i % 3 === 0) particles.push({ kind: 'spark', x: ev.x, y: ev.y, vx: Math.cos(a) * sp * 1.4, vy: Math.sin(a) * sp * 1.4, r: 0, t: 0.35, max: 0.35, color: '#ffd23f' })
        else chip(ev.x, ev.y, Math.cos(a) * sp + c.vx * 0.3, Math.sin(a) * sp + c.vy * 0.3, i % 2 ? c.team.body : '#1b1d22', 5 + Math.random() * 7, 3 + Math.random() * 4, 1.6 + Math.random())
      }
      if (c.isPlayer && !race.attract) { sfx.crash(ev.power / 260); race.shake = Math.max(race.shake, Math.min(1, ev.power / 420)) } else if (!race.attract && near && ev.power > 200) sfx.hit(0.6)
    } else if (ev.type === 'wing' && near) {
      const fx = Math.cos(c.a)
      const fy = Math.sin(c.a)
      for (let i = 0; i < 3; i++) chip(c.x + fx * 30, c.y + fy * 30, c.vx * 0.9 + (Math.random() - 0.5) * 260, c.vy * 0.9 + (Math.random() - 0.5) * 260, i === 1 ? c.team.accent : c.team.body, 16, 8, 6)
      if (c.isPlayer && !race.attract) toast('프런트 윙이 부러졌어요!', '#ff8a5c', 2.6)
    } else if (ev.type === 'wheel' && near) {
      const fx = Math.cos(c.a)
      const fy = Math.sin(c.a)
      chip(c.x + fx * 17 - fy * 15 * ev.side, c.y + fy * 17 + fx * 15 * ev.side, c.vx * 1.1 - fy * 300 * ev.side, c.vy * 1.1 + fx * 300 * ev.side, '#15171b', 13, 8, 8)
      if (c.isPlayer && !race.attract) toast('바퀴가 떨어졌어요! 한쪽으로 쏠려요', '#ff5c5c', 3)
    }
  }
  c.events.length = 0
  if (c.isPlayer && !race.attract && c.damage > 0.5 && !race.warned) { race.warned = true; toast('차가 많이 상했어요. 속도가 떨어져요', '#ff8a5c', 2.6) }
}
function addParticle(c, color, life, r) {
  if (particles.length > 170) return
  const a = c.a + Math.PI + (Math.random() - 0.5) * 0.8
  particles.push({ x: c.x - Math.cos(c.a) * 26, y: c.y - Math.sin(c.a) * 26, vx: Math.cos(a) * 40 + c.vx * 0.2, vy: Math.sin(a) * 40 + c.vy * 0.2, r, t: life, max: life, color })
}

// ---------- 카메라 ----------
function updateCamera(dt) {
  const target = race.player && !(race.attract) ? race.player : race.order ? race.order[0] : race.cars[0]
  const sp = speedOf(target)
  const lead = 0.28
  const tx = target.x + target.vx * lead
  const ty = target.y + target.vy * lead
  cam.x += (tx - cam.x) * Math.min(1, dt * 7)
  cam.y += (ty - cam.y) * Math.min(1, dt * 7)
  cam.a += wrapA(target.a - cam.a) * Math.min(1, dt * 3.6)
  const tz = (race.attract ? 0.42 : 0.82 - (sp / VMAX) * 0.38) - (target.boostOn ? 0.07 : 0)
  cam.z += (tz - cam.z) * Math.min(1, dt * 1.6)
}

// ---------- 그리기: 월드 ----------
function drawWorld() {
  const tr = race.tr
  ctx.fillStyle = '#2b6a35'
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  const sh = race.shake * 7
  ctx.translate(W / 2 + (Math.random() - 0.5) * sh, H * 0.62 + (Math.random() - 0.5) * sh)
  ctx.rotate(-Math.PI / 2 - cam.a)
  ctx.scale(cam.z, cam.z)
  ctx.translate(-cam.x, -cam.y)
  const R = Math.hypot(W, H) * 0.62 / cam.z + 200
  // 잔디 체크
  const T = 340
  const i0 = Math.floor((cam.x - R) / T)
  const i1 = Math.floor((cam.x + R) / T)
  const j0 = Math.floor((cam.y - R) / T)
  const j1 = Math.floor((cam.y + R) / T)
  ctx.fillStyle = '#276231'
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if ((i + j) & 1) ctx.fillRect(i * T, j * T, T, T)
  // 나무
  for (const t of tr.trees) {
    if (Math.abs(t.x - cam.x) > R || Math.abs(t.y - cam.y) > R) continue
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.beginPath(); ctx.arc(t.x + 14, t.y + 14, t.r, 0, 6.3); ctx.fill()
    ctx.fillStyle = t.c > 0.5 ? '#1f5a2b' : '#24652f'
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 6.3); ctx.fill()
    ctx.fillStyle = t.c > 0.5 ? '#2b7a3a' : '#2f8a42'
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.2, t.y - t.r * 0.2, t.r * 0.62, 0, 6.3); ctx.fill()
  }
  // 도로
  ctx.lineJoin = 'round'
  ctx.lineCap = 'butt'
  const W0 = tr.width
  ctx.strokeStyle = '#c4b385'
  ctx.lineWidth = W0 + 130
  ctx.stroke(tr.path)
  ctx.setLineDash([54, 54])
  ctx.strokeStyle = '#d43b3b'
  ctx.lineWidth = W0 + 32
  ctx.stroke(tr.path)
  ctx.lineDashOffset = 54
  ctx.strokeStyle = '#f4f4f4'
  ctx.stroke(tr.path)
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
  ctx.strokeStyle = '#f2f2f2'
  ctx.lineWidth = W0 + 2
  ctx.stroke(tr.path)
  ctx.strokeStyle = '#3b3f47'
  ctx.lineWidth = W0 - 10
  ctx.stroke(tr.path)
  ctx.strokeStyle = '#34383f'
  ctx.lineWidth = W0 * 0.42
  ctx.stroke(tr.path)
  ctx.setLineDash([36, 52])
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 4
  ctx.stroke(tr.path)
  ctx.setLineDash([])
  // 타이어 월 (붉은/흰 방벽)
  for (const w of [tr.wallL, tr.wallR]) {
    ctx.lineWidth = 18
    ctx.strokeStyle = '#26282e'
    ctx.stroke(w)
    ctx.setLineDash([60, 60])
    ctx.strokeStyle = '#c8cdd6'
    ctx.stroke(w)
    ctx.setLineDash([])
  }
  drawPads(tr)
  if (mouse.cur && race.player) {
    const q = mouse.cur
    const pulse = 0.5 + 0.5 * Math.sin(race.t * 9)
    ctx.strokeStyle = `rgba(255,225,74,${0.55 + 0.4 * pulse})`
    ctx.lineWidth = 7
    ctx.beginPath(); ctx.arc(q.x, q.y, 34 + pulse * 10, 0, 6.3); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(q.x - 52, q.y); ctx.lineTo(q.x + 52, q.y); ctx.moveTo(q.x, q.y - 52); ctx.lineTo(q.x, q.y + 52); ctx.stroke()
    ctx.setLineDash([22, 22])
    ctx.strokeStyle = 'rgba(255,225,74,0.35)'
    ctx.lineWidth = 5
    ctx.beginPath(); ctx.moveTo(race.player.x, race.player.y); ctx.lineTo(q.x, q.y); ctx.stroke()
    ctx.setLineDash([])
  }
  drawStartArea(tr)
  // 입자
  for (const q of particles) {
    if (q.kind === 'chip') {
      ctx.globalAlpha = clamp(q.t / 0.6, 0, 1)
      ctx.save()
      ctx.translate(q.x, q.y)
      ctx.rotate(q.rot)
      ctx.fillStyle = q.color
      ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h)
      ctx.restore()
      continue
    }
    if (q.kind === 'spark') {
      ctx.globalAlpha = clamp(q.t / q.max, 0, 1)
      ctx.strokeStyle = q.color
      ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.04, q.y - q.vy * 0.04); ctx.stroke()
      continue
    }
    ctx.globalAlpha = clamp(q.t / q.max, 0, 1) * 0.55
    ctx.fillStyle = q.color
    ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.3); ctx.fill()
  }
  ctx.globalAlpha = 1
  // 차 (뒤쪽 순위부터 그려 앞차가 위로)
  const list = [...race.cars].sort((a, b) => b.pos - a.pos)
  for (const c of list) {
    if (Math.abs(c.x - cam.x) > R || Math.abs(c.y - cam.y) > R) continue
    drawCar(ctx, c, race.t)
  }
  // 이름표 (화면 기준으로 똑바로)
  ctx.font = 'bold 26px sans-serif'
  ctx.textAlign = 'center'
  for (const c of list) {
    if (Math.hypot(c.x - cam.x, c.y - cam.y) > 520) continue
    ctx.save()
    ctx.translate(c.x, c.y)
    ctx.rotate(Math.PI / 2 + cam.a)
    ctx.fillStyle = c.isPlayer ? '#ffe14a' : 'rgba(255,255,255,0.85)'
    ctx.strokeStyle = 'rgba(0,0,0,0.65)'
    ctx.lineWidth = 5
    ctx.strokeText(c.name, 0, -52)
    ctx.fillText(c.name, 0, -52)
    ctx.restore()
  }
  ctx.restore()
}

function drawPads(tr) {
  for (const f of tr.pads) {
    const p = pointAt(tr, f, 0)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.h)
    const pulse = 0.65 + 0.35 * Math.sin(race.t * 6 + f)
    ctx.fillStyle = `rgba(40,160,255,${0.18 * pulse})`
    ctx.fillRect(-46, -68, 92, 136)
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(${k === 1 ? '255,230,90' : '120,220,255'},${0.55 + 0.4 * pulse})`
      ctx.beginPath()
      ctx.moveTo(-30 + k * 28, -44)
      ctx.lineTo(-10 + k * 28, 0)
      ctx.lineTo(-30 + k * 28, 44)
      ctx.stroke()
    }
    ctx.restore()
  }
}

function drawStartArea(tr) {
  const p = pointAt(tr, 0, 0)
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(p.h)
  const half = tr.width / 2
  // 체커 라인
  const s = 18
  for (let r = 0; r < 2; r++) for (let k = 0; k < Math.floor((tr.width - 10) / s); k++) {
    ctx.fillStyle = (r + k) & 1 ? '#111' : '#f4f4f4'
    ctx.fillRect(r * s - s, -half + 5 + k * s, s, s)
  }
  // 그리드 칸
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  for (let k = 0; k < 8; k++) {
    const g = gridSlot(k)
    ctx.fillRect(-g.back - 18, g.lat - 20, 38, 3)
    ctx.fillRect(-g.back - 18, g.lat - 20, 3, 40)
  }
  // 신호등 구조물 + 관중석
  ctx.fillStyle = '#1d1f25'
  ctx.fillRect(14, -half - 40, 12, tr.width + 80)
  for (const side of [-1, 1]) {
    const y0 = side * (half + 262)
    ctx.fillStyle = '#7b808b'
    ctx.fillRect(-470, side > 0 ? y0 : y0 - 140, 940, 140)
    ctx.fillStyle = '#5c616b'
    for (let r = 0; r < 5; r++) ctx.fillRect(-470, (side > 0 ? y0 : y0 - 140) + r * 28, 940, 4)
    for (const d of tr.crowd) { ctx.fillStyle = d.c; ctx.fillRect(d.x, (side > 0 ? y0 : y0 - 140) + d.y * 1.1 + 6, 9, 9) }
  }
  // 출발 신호 (구조물 위 불빛)
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = race.lights > k ? '#ff2a1a' : '#3a1210'
    ctx.beginPath(); ctx.arc(20, -half - 20 + (k + 0) * ((tr.width + 40) / 4), 6, 0, 6.3); ctx.fill()
  }
  ctx.restore()
}

// ---------- 그리기: HUD ----------
function panel(x, y, w, h, a = 0.55) {
  ctx.fillStyle = `rgba(8,10,16,${a})`
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill()
}
function text(s, x, y, size, color = '#fff', align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px 'Malgun Gothic', sans-serif`
  ctx.textAlign = align
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}

function drawHUD() {
  const p = race.player
  const tr = race.tr
  const order = race.order || race.cars
  // 순위 타워
  panel(10, 10, 206, 36 + order.length * 22)
  const lapNow = p ? clamp(p.maxLap + 1, 1, race.laps) : 1
  text(race.attract ? 'DEMO' : `LAP ${lapNow} / ${race.laps}`, 22, 34, 17, '#ffd23f')
  order.forEach((c, i) => {
    const y = 58 + i * 22
    if (c.isPlayer) { ctx.fillStyle = 'rgba(255,225,74,0.22)'; ctx.fillRect(12, y - 15, 202, 21) }
    ctx.fillStyle = c.team.body
    ctx.fillRect(40, y - 13, 5, 17)
    text(String(i + 1), 24, y + 2, 14, '#fff', 'center')
    text(c.name, 52, y + 2, 14, c.isPlayer ? '#ffe14a' : '#fff')
    let g = ''
    if (c.finished) g = '🏁'
    else if (i > 0) {
      const lead = order[0]
      const dp = (lead.prog - c.prog) * tr.spacing
      g = dp > tr.length * 0.95 ? `+${Math.floor(dp / tr.length)}랩` : `+${(dp / Math.max(380, speedOf(c))).toFixed(1)}`
    }
    text(g, 208, y + 2, 13, '#cfd6e4', 'right', 'normal')
  })
  if (!p) return
  if (p.boostOn) {
    ctx.strokeStyle = 'rgba(160,220,255,0.28)'
    ctx.lineWidth = 3
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * 6.283 + race.t * 0.3
      const r0 = 250 + ((race.t * 900 + k * 97) % 160)
      ctx.beginPath()
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H * 0.62 + Math.sin(a) * r0 * 0.8)
      ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 110), H * 0.62 + Math.sin(a) * (r0 + 110) * 0.8)
      ctx.stroke()
    }
  }
  // 타이밍
  panel(W / 2 - 150, 10, 300, 52)
  const cur = p.maxLap >= 0 && !p.finished ? race.t - p.lapStart : 0
  text(fmt(cur), W / 2, 36, 24, '#fff', 'center')
  text(`BEST ${fmt(p.best)}`, W / 2 - 140, 55, 12, '#d28bff', 'left')
  text(`LAST ${fmt(p.lapTimes[p.lapTimes.length - 1] ?? Infinity)}`, W / 2 + 140, 55, 12, '#9fd', 'right')
  // 출발 신호 (화면 중앙 위)
  if (!race.go) {
    panel(W / 2 - 118, 76, 236, 62)
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = race.lights > k ? '#ff2a1a' : '#2a1412'
      ctx.beginPath(); ctx.arc(W / 2 - 80 + k * 40, 107, 15, 0, 6.3); ctx.fill()
      if (race.lights > k) { ctx.fillStyle = 'rgba(255,60,40,0.3)'; ctx.beginPath(); ctx.arc(W / 2 - 80 + k * 40, 107, 22, 0, 6.3); ctx.fill() }
    }
  }
  // 미니맵
  const m = tr.mini
  panel(W - 226, 10, m.canvas.width + 20, m.canvas.height + 20)
  ctx.drawImage(m.canvas, W - 216, 20)
  for (const c of race.cars) {
    ctx.fillStyle = c.isPlayer ? '#ffe14a' : c.team.body
    ctx.beginPath()
    ctx.arc(W - 216 + 6 + (c.x - m.minX) * m.sc, 20 + 6 + (c.y - m.minY) * m.sc, c.isPlayer ? 5.5 : 3.6, 0, 6.3)
    ctx.fill()
    if (c.isPlayer) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke() }
  }
  // 속도 · 기어 · RPM
  const sp = speedOf(p)
  const step = VMAX / 7
  const gear = sp < 6 ? 0 : Math.min(7, Math.floor(sp / step) + 1)
  const rpm = sp < 6 ? 0.15 : 0.3 + 0.7 * clamp((sp - (gear - 1) * step) / step, 0, 1)
  panel(10, H - 100, 250, 90)
  text(String(Math.round(sp * KMH)), 120, H - 38, 50, '#fff', 'right')
  text('km/h', 126, H - 42, 14, '#aab', 'left', 'normal')
  text(gear === 0 ? 'N' : String(gear), 232, H - 38, 46, '#ffd23f', 'right')
  for (let k = 0; k < 15; k++) {
    ctx.fillStyle = k / 15 < rpm ? (k > 11 ? '#ff3b3b' : k > 8 ? '#ffd23f' : '#4be38d') : 'rgba(255,255,255,0.12)'
    ctx.fillRect(20 + k * 15.4, H - 92, 12, 11)
  }
  // 파손 게이지
  panel(10, H - 164, 250, 28)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(76, H - 156, 176, 12)
  ctx.fillStyle = p.damage > 0.65 ? '#ff4b3b' : p.damage > 0.3 ? '#ffb347' : '#4be38d'
  ctx.fillRect(76, H - 156, 176 * clamp(p.damage / 0.92, 0, 1), 12)
  text('DAMAGE', 18, H - 145, 13, '#ffb0a0')
  // 부스터 게이지
  panel(10, H - 134, 250, 28)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(66, H - 126, 186, 12)
  ctx.fillStyle = p.boostOn ? (Math.floor(race.t * 12) & 1 ? '#fff6a0' : '#ffb347') : p.boost > 0.999 ? '#6fe0ff' : '#3aa8ff'
  ctx.fillRect(66, H - 126, 186 * p.boost, 12)
  text('BOOST', 18, H - 115, 13, '#9fd')
  if (!race.go || race.t < race.goT + 6) text('Space / Shift', 266, H - 115, 12, '#8a93a6', 'left', 'normal')
  if (p.slip && race.go) { panel(270, H - 62, 150, 34, 0.6); text('SLIPSTREAM ▶▶', 345, H - 39, 14, '#7ee8ff', 'center') }
  if (p.surf !== 'track' && race.go) text('코스 이탈!', W / 2, H - 150, 20, '#ff8a5c', 'center')
  if (race.wrongT > 0.8) text('역주행! ↻ R 키로 복귀', W / 2, 170, 26, '#ff5c5c', 'center')
  // 토스트
  toasts.forEach((t, i) => {
    ctx.globalAlpha = clamp(t.t / 0.5, 0, 1)
    text(t.text, W / 2, 190 + i * 34, 28, t.color, 'center')
  })
  ctx.globalAlpha = 1
  // 일시정지 버튼 (우상단 아래)
  if (touchMode) drawTouch()
  panel(W - 62, H - 56, 52, 46, 0.4)
  text('Ⅱ', W - 36, H - 24, 24, '#ddd', 'center')
}
function drawTouch() {
  for (const [k, b] of Object.entries(TOUCH_BTN)) {
    ctx.fillStyle = touch[k] ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.16)'
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.fill()
    text({ left: '◀', right: '▶', gas: '가속', brake: '브레이크', boost: '부스터' }[k], b.x + b.w / 2, b.y + b.h / 2 + 9, k === 'gas' || k === 'brake' || k === 'boost' ? 22 : 30, '#fff', 'center')
  }
}

function drawPause() {
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(0, 0, W, H)
  text('일시정지', W / 2, 230, 44, '#fff', 'center')
  text('Enter / 클릭  계속하기', W / 2, 290, 20, '#cfd6e4', 'center', 'normal')
  text('T  다시 시작', W / 2, 326, 20, '#cfd6e4', 'center', 'normal')
  text('Q  타이틀로', W / 2, 362, 20, '#cfd6e4', 'center', 'normal')
}

function drawResults() {
  ctx.fillStyle = 'rgba(0,0,0,0.72)'
  ctx.fillRect(0, 0, W, H)
  const p = race.player
  text(p.finishRank === 1 ? '🏆 우승!' : `${p.finishRank}위 완주`, W / 2, 82, 44, p.finishRank === 1 ? '#ffd23f' : '#fff', 'center')
  text(`${race.tr.def.name} · ${race.laps}랩 · ${DIFF_NAMES[settings.diff]}`, W / 2, 112, 16, '#aab', 'center', 'normal')
  panel(W / 2 - 330, 130, 660, 330, 0.5)
  text('순위', W / 2 - 305, 158, 14, '#8a93a6')
  text('드라이버', W / 2 - 245, 158, 14, '#8a93a6')
  text('기록', W / 2 + 40, 158, 14, '#8a93a6', 'right')
  text('최고 랩', W / 2 + 190, 158, 14, '#8a93a6', 'right')
  const order = race.order
  const leader = order[0]
  order.forEach((c, i) => {
    const y = 186 + i * 33
    if (c.isPlayer) { ctx.fillStyle = 'rgba(255,225,74,0.2)'; ctx.fillRect(W / 2 - 322, y - 22, 644, 30) }
    text(String(i + 1), W / 2 - 290, y, 18, '#fff', 'center')
    ctx.fillStyle = c.team.body
    ctx.fillRect(W / 2 - 262, y - 18, 6, 22)
    text(`${c.name}  ${c.team.name}`, W / 2 - 245, y, 17, c.isPlayer ? '#ffe14a' : '#fff')
    let rec = ''
    if (c.finished) rec = i === 0 ? fmt(c.finishT - 0) : `+${(c.finishT - leader.finishT).toFixed(1)}s`
    else rec = '주행 중…'
    text(rec, W / 2 + 40, y, 16, '#cfd6e4', 'right', 'normal')
    text(isFinite(c.best) ? fmt(c.best) : '-', W / 2 + 190, y, 15, c === pickFastest() ? '#d28bff' : '#cfd6e4', 'right', 'normal')
  })
  if (race.newBest) text('★ 새 개인 최고 랩 기록!', W / 2, 490, 20, '#d28bff', 'center')
  else if (bests[race.tr.def.id]) text(`내 최고 랩 ${fmt(bests[race.tr.def.id] )}`, W / 2, 490, 16, '#9fd', 'center', 'normal')
  text('Enter / 클릭  다시 달리기   ·   Q  타이틀', W / 2, 560, 18, '#cfd6e4', 'center', 'normal')
}
function pickFastest() {
  let b = null
  for (const c of race.cars) if (isFinite(c.best) && (!b || c.best < b.best)) b = c
  return b
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6,8,14,0.78)'
  ctx.fillRect(0, 0, W, H)
  // 로고
  ctx.save()
  ctx.translate(W / 2, 84)
  ctx.transform(1, 0, -0.2, 1, 0, 0)
  text('F1', -150, 36, 96, '#e10600', 'center')
  text('GRAND PRIX', 66, 12, 44, '#fff', 'center')
  text('RACING', 66, 50, 28, '#ffd23f', 'center')
  ctx.restore()
  for (let k = 0; k < 6; k++) { ctx.fillStyle = k & 1 ? '#fff' : '#111'; ctx.fillRect(W / 2 - 240 + k * 80, 150, 80, 5) }
  text('코스를 클릭해서 고르세요 · 직접 그린 코스도 달릴 수 있어요', W / 2, 184, 15, '#cfd6e4', 'center', 'normal')
  // 서킷 카드 (마우스로 직접 선택)
  for (let i = 0; i <= CUSTOM_ID; i++) {
    const x = CARD.x0 + i * (CARD.w + CARD.gap)
    const sel = settings.track === i
    ctx.fillStyle = sel ? 'rgba(225,6,0,0.5)' : 'rgba(255,255,255,0.09)'
    ctx.beginPath(); ctx.roundRect(x, CARD.y, CARD.w, CARD.h, 12); ctx.fill()
    if (sel) { ctx.strokeStyle = menuRow === 0 ? '#fff' : '#ffd23f'; ctx.lineWidth = 3; ctx.stroke() }
    const def = trackDef(i)
    if (def) {
      const tr = getTrack(i)
      const mc = tr.mini.canvas
      const k = Math.min(190 / mc.width, 58 / mc.height)
      ctx.drawImage(mc, x + (CARD.w - mc.width * k) / 2, CARD.y + 8, mc.width * k, mc.height * k)
      text(def.name, x + CARD.w / 2, CARD.y + 84, 16, '#fff', 'center')
      const b = bests[def.id]
      text(i === CUSTOM_ID ? '아래를 눌러 다시 그리기' : b ? `최고 ${fmt(b)}` : '기록 없음', x + CARD.w / 2, CARD.y + 99, 11, '#aab', 'center', 'normal')
    } else {
      text('✎', x + CARD.w / 2, CARD.y + 52, 44, '#ffd23f', 'center')
      text('직접 그리기', x + CARD.w / 2, CARD.y + 84, 16, '#fff', 'center')
      text('마우스로 코스 만들기', x + CARD.w / 2, CARD.y + 99, 11, '#aab', 'center', 'normal')
    }
  }
  const cur = trackDef(settings.track)
  text(cur ? cur.desc : '', W / 2, 323, 13, '#ffd23f', 'center', 'normal')
  const rows = [
    null,
    ['레이스 길이', `${LAP_CHOICES[settings.laps]} 랩`],
    ['난이도', DIFF_NAMES[settings.diff]],
    ['내 팀', TEAMS[settings.team].name],
    ['', '▶ 레이스 시작'],
  ]
  rows.forEach((r, i) => {
    if (!r) return
    const y = MENU_ROWS[i].y + 14
    const sel = menuRow === i
    ctx.fillStyle = sel ? 'rgba(225,6,0,0.55)' : 'rgba(255,255,255,0.1)'
    ctx.beginPath(); ctx.roundRect(250, y, 460, 44, 10); ctx.fill()
    if (i < 4) {
      text('◀', 268, y + 29, 18, sel ? '#fff' : '#889', 'left')
      text('▶', 692, y + 29, 18, sel ? '#fff' : '#889', 'right')
      text(r[0], 304, y + 28, 15, '#cfd6e4')
      text(r[1], 600, y + 29, 20, '#fff', 'center')
      if (i === 3) { ctx.fillStyle = TEAMS[settings.team].body; ctx.fillRect(520, y + 12, 8, 20) }
    } else text(r[1], W / 2, y + 30, 22, '#fff', 'center')
  })
  const tr = trackDef(settings.track)
  const b = tr && bests[tr.id]
  text(b ? `내 최고 랩  ${fmt(b)}` : '아직 기록 없음', W / 2, 560, 15, '#9fd', 'center', 'normal')
  text('↑↓ 선택 · ←→ 변경 · Enter 시작 · D 코스 그리기 · M 소리', W / 2, 584, 13, '#8a93a6', 'center', 'normal')
}

// ---------- 메인 루프 ----------
let last = performance.now()
function frame(now) {
  const raw = (now - last) / 1000
  last = now
  const dt = Math.min(0.05, raw) * TS
  if (mode === 'draw') { drawEditor(); requestAnimationFrame(frame); return }
  if (!paused) {
    // 고정 간격으로 쪼개서 진행 (고속에서 충돌/코스 판정이 안정적)
    const steps = Math.max(1, Math.ceil(dt / (1 / 90)))
    for (let i = 0; i < steps; i++) simulate(dt / steps)
    updateCamera(dt)
  }
  drawWorld()
  if (mode === 'title') drawTitle()
  else {
    drawHUD()
    if (mode === 'results') drawResults()
    if (paused) drawPause()
  }
  // 소리
  const pl = mode === 'race' && race.player
  if (pl && !paused) {
    const sp = speedOf(pl)
    const step = VMAX / 7
    const gear = Math.min(7, Math.floor(sp / step) + 1)
    updateEngine(0.3 + 0.7 * clamp((sp - (gear - 1) * step) / step, 0, 1) * (sp > 5 ? 1 : 0.2), pl.thr, clamp(pl.slide - 0.3, 0, 1), true)
  } else updateEngine(0.2, 0, 0, false)
  requestAnimationFrame(frame)
}

toTitle()
requestAnimationFrame(frame)
window.__f1 = { get race() { return race }, get mode() { return mode }, settings, start: startFromSettings, keys }
