import { sfx, unlockSfx, toggleMute, setMood, _bgmDebug } from './sfx.js'
import { initExtras, GIFTS, giftReaction, openGiftPicker, SPOT_GAMES, runMinigame, pickPhone, renderPhone, extraEnding, recordEnding, endingCount, rememberScene, openRecall, captureLog, openBacklog } from './extras.js'
import { EXTRA_STAGES, COMMON_EVENTS, CLUB_EPILOGUE } from './story2.js'
import { initCG, playCG, openGallery, cgCount } from './cg.js'

const MAX_DAYS = 16
const GOOD_ENDING_THRESHOLD = 12
const CLUB_MAX = 15

// --- Portrait art -----------------------------------------------------
// 기본(soft) + 표정 6종 + 캐릭터별 상황 4종 (AI 생성 캐릭터 시트에서 잘라냄)
const EXPRESSIONS = ['happy', 'shy', 'surprised', 'sad', 'pout', 'touched']
const SITUATIONS = {
  daeun: ['rain', 'darkroom', 'polaroid', 'outing'],
  seojun: ['parttime', 'tired', 'rooftop', 'book'],
  ria: ['singing', 'busking', 'nervous', 'notebook'],
  eunseo: ['reading', 'dark', 'studying', 'book'],
  haram: ['runway', 'filming', 'phone', 'sleeve'],
}
const PORTRAIT_IMAGES = {}
for (const [id, sits] of Object.entries(SITUATIONS)) {
  PORTRAIT_IMAGES[id] = { soft: `portraits/${id}_soft.webp` }
  for (const k of [...EXPRESSIONS, ...sits]) PORTRAIT_IMAGES[id][k] = `portraits/${id}_${k}.webp`
}
// 에피소드(최종 순서: 본편1, 본편2, 추가1~3, 축제)마다 그 장면에 맞는 그림
const STAGE_POSE = {
  daeun: ['polaroid', 'rain', 'outing', 'darkroom', 'sad', 'shy'],
  seojun: ['book', 'tired', 'shy', 'parttime', 'sad', 'rooftop'],
  ria: ['singing', 'nervous', 'pout', 'busking', 'notebook', 'happy'],
  eunseo: ['happy', 'studying', 'reading', 'dark', 'sad', 'book'],
  haram: ['happy', 'sad', 'filming', 'phone', 'sleeve', 'runway'],
}
function stagePose(ch, idx) {
  return (STAGE_POSE[ch.id] || [])[idx] || 'soft'
}
// 선택지 반응 표정: 좋은 답 → 기쁨/수줍음/감동, 애매한 답 → 삐짐, 나쁜 답 → 슬픔
function reactionMood(ch, idx, delta) {
  if (delta >= 3) return idx >= 5 ? 'touched' : idx % 2 === 1 ? 'shy' : 'happy'
  if (delta >= 1) return 'pout'
  return 'sad'
}


// 대사 텍스트를 읽기 좋게: "이름: 대사"는 화자 칩, 【공지】는 박스, 나머지는 지문으로
const SPEAKER_COLORS = { 다은: '#ffb3c6', 서준: '#7fb2ff', 리아: '#ff8a7a', 은서: '#8fd8c8', 하람: '#ffc27a' }
function escapeHtml(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
function formatDialogue(text, defaultSpeaker = '') {
  const out = []
  for (const raw of String(text).split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const notice = line.match(/^【(.+?)】\s*(.*)$/)
    if (notice) {
      out.push(`<div class="dl notice"><b>${escapeHtml(notice[1])}</b> ${escapeHtml(notice[2])}</div>`)
      continue
    }
    const say = line.match(/^([가-힣A-Za-z]{1,6}):\s*(.+)$/)
    if (say) {
      const c = SPEAKER_COLORS[say[1]] || '#ffd0e0'
      out.push(`<div class="dl say"><span class="who" style="--c:${c}">${escapeHtml(say[1])}</span><span class="tx">${escapeHtml(say[2])}</span></div>`)
      continue
    }
    const quoted = line.match(/^["“](.+?)["”]$/)
    if (quoted && defaultSpeaker) {
      const c = SPEAKER_COLORS[defaultSpeaker] || '#ffd0e0'
      out.push(`<div class="dl say"><span class="who" style="--c:${c}">${escapeHtml(defaultSpeaker)}</span><span class="tx">${escapeHtml(quoted[1])}</span></div>`)
      continue
    }
    out.push(`<div class="dl nar">${escapeHtml(line)}</div>`)
  }
  return out.join('')
}

function renderPortrait(ch, mood) {
  const images = PORTRAIT_IMAGES[ch.id]
  const src = images[mood] || images.soft
  return `<img src="${src}" alt="${ch.name}" />`
}

// --- Field map (동급생-style free movement hub) ------------------------
// A town of fixed locations, not fixed *people* - who's where reshuffles
// every day (see assignDailyPlacement), so finding someone today means
// actually walking the town rather than beelining a memorized spot. Also
// unlike the old version, getting close enough is the whole interaction:
// no button press, since "우연히 만나다" (running into someone by chance)
// is the point - see updateField.

const FIELD_W = 1000
const FIELD_H = 750
const LOCATION_SPOTS = [
  { id: 'gallery', x: 150, y: 150, label: '전시 공간' },
  { id: 'square', x: 500, y: 140, label: '정문 광장' },
  { id: 'library', x: 850, y: 150, label: '서가' },
  { id: 'cafe', x: 150, y: 400, label: '카페' },
  { id: 'park', x: 850, y: 400, label: '공원' },
  { id: 'reading', x: 150, y: 615, label: '독서 코너' },
  { id: 'styling', x: 500, y: 630, label: '스타일링 부스' },
  { id: 'stage', x: 850, y: 615, label: '소형 무대' },
]
const PLAYER_START = { x: 500, y: 400 }
const PLAYER_SPEED = 200
const INTERACT_RANGE = 70
const SPRITE_R = 50 // 탑뷰 캐릭터 얼굴 원 크기

const charImages = {}
for (const id of Object.keys(PORTRAIT_IMAGES)) {
  const img = new Image()
  img.src = PORTRAIT_IMAGES[id].soft
  charImages[id] = img
}

const field = { playerX: PLAYER_START.x, playerY: PLAYER_START.y, lastTime: 0, placement: {} }
const heldKeys = new Set()
window.addEventListener('keydown', (e) => heldKeys.add(e.key.toLowerCase()))
window.addEventListener('keyup', (e) => heldKeys.delete(e.key.toLowerCase()))
function held(names) {
  return names.some((k) => heldKeys.has(k))
}

// More location slots than characters (8 vs however many are left to
// pursue), so some are simply empty on a given day - that miss is part of
// the point, not a bug to fix.
function assignDailyPlacement() {
  const spots = [...LOCATION_SPOTS].sort(() => Math.random() - 0.5)
  const charIds = state.chars.map((c) => c.id).sort(() => Math.random() - 0.5)
  const placement = {}
  charIds.forEach((id, i) => {
    if (spots[i]) placement[spots[i].id] = id
  })
  field.placement = placement
}

function nearbyOccupiedSpot() {
  for (const spot of LOCATION_SPOTS) {
    const charId = field.placement[spot.id]
    if (!charId) continue
    if (Math.hypot(field.playerX - spot.x, field.playerY - spot.y) < INTERACT_RANGE) return { spot, charId }
  }
  return null
}

// 빈 장소 가까이에서 Space/E: 그 장소 미니게임 (하루에 장소마다 한 번)
function nearbyGameSpot() {
  for (const spot of LOCATION_SPOTS) {
    if (field.placement[spot.id] || !SPOT_GAMES[spot.id]) continue
    if (Math.hypot(field.playerX - spot.x, field.playerY - spot.y) < INTERACT_RANGE + 30) return spot
  }
  return null
}
function updateField(dt) {
  if (field.paused) {
    field.action = false
    return
  }
  const gs = nearbyGameSpot()
  if (field.action && gs && !state.playedToday[gs.id]) {
    field.action = false
    field.paused = true
    heldKeys.clear()
    const gm = SPOT_GAMES[gs.id]
    runMinigame(gm.kind, `${gs.label} · ${gm.name}`, (r) => {
      state.playedToday[gs.id] = true
      state.money += r.money
      field.paused = false
      const b = document.getElementById('shop-btn')
      if (b) b.textContent = `🎁 선물 가게 (G) · ${state.money}원`
    })
    return
  }
  field.action = false
  let dx = 0
  let dy = 0
  if (held(['a', 'arrowleft'])) dx -= 1
  if (held(['d', 'arrowright'])) dx += 1
  if (held(['w', 'arrowup'])) dy -= 1
  if (held(['s', 'arrowdown'])) dy += 1
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy)
    dx /= len
    dy /= len
    field.playerX = Math.max(30, Math.min(FIELD_W - 30, field.playerX + dx * PLAYER_SPEED * dt))
    field.playerY = Math.max(90, Math.min(FIELD_H - 36, field.playerY + dy * PLAYER_SPEED * dt))
  }

  const hit = nearbyOccupiedSpot()
  if (hit) {
    state.activeCharId = hit.charId
    state.beat = 1
    state.screen = 'scene'
    sfx.pickup()
    render()
  }
}

function drawCharSprite(ctx, id, spot) {
  const img = charImages[id]
  ctx.save()
  ctx.beginPath()
  ctx.arc(spot.x, spot.y, SPRITE_R, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  if (img.complete && img.naturalWidth > 0) {
    const size = SPRITE_R * 2
    const scale = size / img.width
    const drawH = img.height * scale
    const offsetY = (drawH - size) * 0.15
    ctx.drawImage(img, spot.x - SPRITE_R, spot.y - SPRITE_R - offsetY, size, drawH)
  } else {
    const ch = state.chars.find((c) => c.id === id)
    ctx.fillStyle = ch.color
    ctx.fillRect(spot.x - SPRITE_R, spot.y - SPRITE_R, SPRITE_R * 2, SPRITE_R * 2)
  }
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(spot.x, spot.y, SPRITE_R, 0, Math.PI * 2)
  ctx.stroke()
}

const SPOT_ICONS = { gallery: '🖼', square: '⛲', library: '📚', cafe: '☕', park: '🌳', reading: '📖', styling: '💄', stage: '🎤' }

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function drawChip(ctx, text, x, y, opts = {}) {
  const { font = 'bold 12px sans-serif', fg = '#fff', bg = 'rgba(20,14,34,0.72)', border = 'rgba(255,255,255,0.18)', padX = 10, h = 20 } = opts
  ctx.font = font
  const w = ctx.measureText(text).width + padX * 2
  roundRectPath(ctx, x - w / 2, y - h / 2, w, h, h / 2)
  ctx.fillStyle = bg
  ctx.fill()
  ctx.strokeStyle = border
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y + 0.5)
  ctx.textBaseline = 'alphabetic'
}

let fieldBg = null
function getFieldBackdrop() {
  if (fieldBg) return fieldBg
  const c = document.createElement('canvas')
  c.width = FIELD_W
  c.height = FIELD_H
  const g = c.getContext('2d')
  const sky = g.createLinearGradient(0, 0, 0, FIELD_H)
  sky.addColorStop(0, '#3a2b5c')
  sky.addColorStop(0.5, '#2e2250')
  sky.addColorStop(1, '#241a3e')
  g.fillStyle = sky
  g.fillRect(0, 0, FIELD_W, FIELD_H)
  // 바닥 타일
  for (let y = 0; y < FIELD_H; y += 50) {
    for (let x = 0; x < FIELD_W; x += 50) {
      const odd = ((x + y) / 50) % 2 === 0
      g.fillStyle = odd ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'
      g.fillRect(x, y, 50, 50)
    }
  }
  // 광장 중앙 길: 중앙에서 각 장소로 이어지는 길
  g.lineCap = 'round'
  for (const sp of LOCATION_SPOTS) {
    g.strokeStyle = 'rgba(255,224,170,0.09)'
    g.lineWidth = 34
    g.beginPath()
    g.moveTo(PLAYER_START.x, PLAYER_START.y)
    g.lineTo(sp.x, sp.y)
    g.stroke()
    g.strokeStyle = 'rgba(255,224,170,0.14)'
    g.lineWidth = 2
    g.setLineDash([2, 12])
    g.stroke()
    g.setLineDash([])
  }
  const hub = g.createRadialGradient(PLAYER_START.x, PLAYER_START.y, 10, PLAYER_START.x, PLAYER_START.y, 110)
  hub.addColorStop(0, 'rgba(255,214,140,0.22)')
  hub.addColorStop(1, 'rgba(255,214,140,0)')
  g.fillStyle = hub
  g.fillRect(0, 0, FIELD_W, FIELD_H)
  // 비네트
  const vg = g.createRadialGradient(FIELD_W / 2, FIELD_H / 2, FIELD_H * 0.45, FIELD_W / 2, FIELD_H / 2, FIELD_H * 0.95)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(8,4,18,0.55)')
  g.fillStyle = vg
  g.fillRect(0, 0, FIELD_W, FIELD_H)
  fieldBg = c
  return c
}

function drawField(ctx) {
  const t = performance.now() / 1000
  ctx.clearRect(0, 0, FIELD_W, FIELD_H)
  ctx.drawImage(getFieldBackdrop(), 0, 0)

  for (const spot of LOCATION_SPOTS) {
    const charId = field.placement[spot.id]
    const near = Math.hypot(field.playerX - spot.x, field.playerY - spot.y) < INTERACT_RANGE + 40
    // 장소 바닥 원판
    const plate = ctx.createRadialGradient(spot.x, spot.y, 8, spot.x, spot.y, 96)
    plate.addColorStop(0, charId ? 'rgba(255,214,150,0.30)' : 'rgba(255,255,255,0.10)')
    plate.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = plate
    ctx.beginPath()
    ctx.arc(spot.x, spot.y, 96, 0, Math.PI * 2)
    ctx.fill()

    if (charId) {
      const ch = state.chars.find((c) => c.id === charId)
      const pulse = near ? 1 + Math.sin(t * 6) * 0.04 : 1
      ctx.save()
      ctx.translate(spot.x, spot.y)
      ctx.scale(pulse, pulse)
      ctx.translate(-spot.x, -spot.y)
      // 발광 링
      ctx.shadowColor = near ? '#ffd76a' : ch.color
      ctx.shadowBlur = near ? 22 : 12
      ctx.strokeStyle = near ? '#ffd76a' : ch.color
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(spot.x, spot.y, SPRITE_R + 4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.shadowBlur = 0
      drawCharSprite(ctx, charId, spot)
      ctx.restore()
      drawChip(ctx, ch.name, spot.x, spot.y - SPRITE_R - 20, { font: 'bold 15px sans-serif', h: 26, padX: 12, fg: '#fff', bg: 'rgba(40,24,60,0.88)', border: ch.color })
      ctx.font = '15px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#ff9db8'
      ctx.fillText(heartsFor(ch.affection), spot.x, spot.y + SPRITE_R + 40)
      if (near) drawChip(ctx, '말 걸기 (클릭)', spot.x, spot.y + SPRITE_R + 62, { font: 'bold 13px sans-serif', h: 24, fg: '#2a1a08', bg: '#ffd76a', border: '#fff2b0' })
    } else {
      const gm = SPOT_GAMES[spot.id]
      if (gm && near) drawChip(ctx, state.playedToday[spot.id] ? `${gm.name}: 오늘은 끝!` : `Space · ${gm.name} (용돈 벌기)`, spot.x, spot.y - SPRITE_R - 14, { font: 'bold 13px sans-serif', h: 24, fg: '#2a1a08', bg: state.playedToday[spot.id] ? '#ccc' : '#9fe8b0', border: '#fff' })
      ctx.strokeStyle = 'rgba(255,255,255,0.20)'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.arc(spot.x, spot.y, SPRITE_R + 2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.font = '38px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.globalAlpha = 0.5
      ctx.fillText(SPOT_ICONS[spot.id] || '·', spot.x, spot.y + 1)
      ctx.globalAlpha = 1
      ctx.textBaseline = 'alphabetic'
    }
    drawChip(ctx, spot.label, spot.x, spot.y + SPRITE_R + 16, { font: '13px sans-serif', fg: 'rgba(255,255,255,0.85)', bg: 'rgba(20,14,34,0.6)', border: 'rgba(255,255,255,0.14)', h: 22 })
  }

  // player
  const walking = heldKeys.size > 0
  const bob = walking ? Math.abs(Math.sin(t * 12)) * 2 : 0
  const step = walking ? Math.sin(t * 12) * 3 : 0
  ctx.save()
  ctx.translate(field.playerX, field.playerY)
  ctx.scale(1.9, 1.9) // 탑뷰 주인공을 크게
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(0, 17, 12, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.translate(0, -bob)
  ctx.fillStyle = '#2b2440'
  roundRectPath(ctx, -7, 6 + step * 0.4, 5, 10, 2)
  ctx.fill()
  roundRectPath(ctx, 2, 6 - step * 0.4, 5, 10, 2)
  ctx.fill()
  ctx.fillStyle = '#4a8ad0'
  roundRectPath(ctx, -12.5, -8 - step * 0.5, 4.5, 12, 2)
  ctx.fill()
  roundRectPath(ctx, 8, -8 + step * 0.5, 4.5, 12, 2)
  ctx.fill()
  ctx.fillStyle = '#5aa0e0'
  roundRectPath(ctx, -9, -11, 18, 20, 4)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(-3, -11)
  ctx.lineTo(0, -6)
  ctx.lineTo(3, -11)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f2c79b'
  ctx.beginPath()
  ctx.arc(0, -14, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2b2430'
  ctx.beginPath()
  ctx.ellipse(-3, -13, 1.2, 1.7, 0, 0, Math.PI * 2)
  ctx.ellipse(3, -13, 1.2, 1.7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,120,120,0.35)'
  ctx.beginPath()
  ctx.ellipse(-5, -10.5, 1.6, 1, 0, 0, Math.PI * 2)
  ctx.ellipse(5, -10.5, 1.6, 1, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#4a2f1c'
  ctx.beginPath()
  ctx.arc(0, -16, 8.4, Math.PI, 0)
  ctx.lineTo(8.4, -14)
  ctx.lineTo(4, -16.5)
  ctx.lineTo(0, -14.5)
  ctx.lineTo(-4, -16.5)
  ctx.lineTo(-8.4, -14)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  drawChip(ctx, '나', field.playerX, field.playerY - 60, { font: 'bold 13px sans-serif', h: 22, padX: 9, bg: 'rgba(90,160,224,0.9)', border: 'rgba(255,255,255,0.55)' })

  // HUD
  const bar = ctx.createLinearGradient(0, 0, 0, 50)
  bar.addColorStop(0, 'rgba(10,6,22,0.85)')
  bar.addColorStop(1, 'rgba(10,6,22,0)')
  ctx.fillStyle = bar
  ctx.fillRect(0, 0, FIELD_W, 50)
  drawChip(ctx, `Day ${state.day} / ${MAX_DAYS}`, 62, 22, { font: 'bold 14px sans-serif', h: 26, padX: 14, bg: 'rgba(255,143,171,0.9)', fg: '#2a1020', border: 'rgba(255,255,255,0.4)' })
  // 날짜 진행 막대
  roundRectPath(ctx, 130, 18, 140, 8, 4)
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  ctx.fill()
  roundRectPath(ctx, 130, 18, Math.max(8, 140 * (state.day / MAX_DAYS)), 8, 4)
  ctx.fillStyle = '#ff8fab'
  ctx.fill()
  const stars = Math.round((state.club / CLUB_MAX) * 5)
  ctx.textAlign = 'left'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.fillText('동아리 존속', 290, 27)
  ctx.font = 'bold 16px sans-serif'
  ctx.fillStyle = '#ffd76a'
  ctx.fillText('★'.repeat(stars) + '☆'.repeat(5 - stars), 372, 27)
  ctx.textAlign = 'right'
  ctx.font = '12px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillText(`WASD 이동 · 캐릭터에게 다가가면 대화 · 빈 장소에서 Space 미니게임 · 용돈 ${state.money}원`, FIELD_W - 14, 27)
}

function fieldLoop(time) {
  if (state.screen !== 'day') return
  const dt = Math.min(0.05, (time - (field.lastTime || time)) / 1000)
  field.lastTime = time
  updateField(dt)
  const canvas = document.getElementById('field-canvas')
  if (!canvas) return
  drawField(canvas.getContext('2d'))
  requestAnimationFrame(fieldLoop)
}

function setupFieldCanvas() {
  const canvas = document.getElementById('field-canvas')
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const mx = (e.clientX - rect.left) * scaleX
    const my = (e.clientY - rect.top) * scaleY
    for (const spot of LOCATION_SPOTS) {
      const charId = field.placement[spot.id]
      if (!charId) continue
      if (Math.hypot(mx - spot.x, my - spot.y) < SPRITE_R + 8) {
        state.activeCharId = charId
        state.beat = 1
        state.screen = 'scene'
        sfx.pickup()
        render()
        return
      }
    }
  })
}

// --- Scene backgrounds --------------------------------------------------
// Each is a CSS gradient plus a small bit of inline-SVG decoration, so
// every stage reads as a distinct "scene" the way a VN's background CG
// would, even though the character sprite itself doesn't change pose.

function starsDecor(n, area) {
  let out = ''
  for (let i = 0; i < n; i++) {
    const x = (i * 97) % 300
    const y = ((i * 53) % area) + 10
    const r = 1 + (i % 3) * 0.6
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.4 + (i % 4) * 0.15}"/>`
  }
  return out
}

const BACKGROUNDS = {
  title: {
    gradient: 'linear-gradient(160deg, #5a3a7c 0%, #3a2656 45%, #1f1733 85%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">${starsDecor(26, 160)}</svg>`,
  },
  clubroom: {
    gradient: 'linear-gradient(180deg, #6a5640 0%, #4a3b2a 60%, #33281c 100%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <rect x="0" y="0" width="300" height="118" fill="#8a7458" opacity="0.55"/>
      <rect x="0" y="118" width="300" height="62" fill="#4a3320"/>
      ${Array.from({ length: 12 }, (_, i) => `<rect x="${i * 26 - 6}" y="118" width="1.2" height="62" fill="#2a1c10" opacity="0.5"/>`).join('')}
      <rect x="0" y="116" width="300" height="4" fill="#2e2012"/>
      <g><rect x="104" y="18" width="92" height="66" rx="3" fill="#bfe0f5"/><rect x="104" y="18" width="92" height="66" rx="3" fill="none" stroke="#e8dcc8" stroke-width="4"/>
      <rect x="148" y="18" width="4" height="66" fill="#e8dcc8"/><rect x="104" y="49" width="92" height="4" fill="#e8dcc8"/>
      <path d="M104 18 L196 84 L180 84 L104 30Z" fill="#fff" opacity="0.18"/></g>
      <polygon points="104,84 196,84 250,180 60,180" fill="#fff0c8" opacity="0.10"/>
      <g><rect x="10" y="30" width="62" height="86" fill="#5a3f26"/><rect x="14" y="36" width="54" height="22" fill="#3a2716"/><rect x="14" y="64" width="54" height="22" fill="#3a2716"/><rect x="14" y="92" width="54" height="20" fill="#3a2716"/>
      ${Array.from({ length: 9 }, (_, i) => `<rect x="${16 + i * 6}" y="${38 + (i % 2) * 2}" width="4.5" height="${18 - (i % 2) * 2}" fill="${['#d86a6a', '#6a9ad8', '#e8c86a', '#7ac87a', '#b87ad8'][i % 5]}"/>`).join('')}
      ${Array.from({ length: 8 }, (_, i) => `<rect x="${16 + i * 6.5}" y="${66 + (i % 3)}" width="5" height="${19 - (i % 3)}" fill="${['#e8c86a', '#d86a6a', '#6a9ad8', '#7ac87a'][i % 4]}"/>`).join('')}</g>
      <g><rect x="214" y="26" width="30" height="40" fill="#f6ecd8" stroke="#8a7a5a" stroke-width="1.5"/><rect x="219" y="32" width="20" height="14" fill="#ff8fab"/><rect x="219" y="50" width="20" height="2" fill="#8a7a5a"/><rect x="219" y="55" width="14" height="2" fill="#8a7a5a"/>
      <rect x="252" y="34" width="26" height="34" fill="#cfe6ff" stroke="#8a7a5a" stroke-width="1.5"/><circle cx="265" cy="48" r="7" fill="#ffd76a"/></g>
      <g><rect x="60" y="126" width="180" height="10" rx="2" fill="#7a5632"/><rect x="70" y="136" width="6" height="40" fill="#5a3f26"/><rect x="224" y="136" width="6" height="40" fill="#5a3f26"/>
      <rect x="90" y="118" width="26" height="8" fill="#f6ecd8"/><circle cx="196" cy="122" r="5" fill="#f2f0e8"/><rect x="190" y="124" width="12" height="4" fill="#d86a6a"/></g>
    </svg>`,
  },
  gallery: {
    gradient: 'linear-gradient(160deg, #e8dcc8 0%, #c9b896 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <rect x="20" y="20" width="50" height="38" fill="#fff" stroke="#8a7a5a" stroke-width="2"/>
      <rect x="100" y="14" width="46" height="46" fill="#fff" stroke="#8a7a5a" stroke-width="2"/>
      <rect x="220" y="22" width="56" height="34" fill="#fff" stroke="#8a7a5a" stroke-width="2"/>
    </svg>`,
  },
  rain: {
    gradient: 'linear-gradient(180deg, #4a5a6e 0%, #2a3440 85%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      ${Array.from({ length: 24 }, (_, i) => {
        const x = (i * 37) % 300
        return `<line x1="${x}" y1="0" x2="${x - 12}" y2="40" stroke="#cfe0ea" stroke-width="1.5" opacity="0.45"/>`
      }).join('')}
    </svg>`,
  },
  festival: {
    gradient: 'linear-gradient(180deg, #1a1430 0%, #3a2550 100%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      ${starsDecor(14, 60)}
      ${Array.from({ length: 10 }, (_, i) => {
        const x = 20 + i * 28
        const y = 30 + Math.sin(i * 0.8) * 10
        return `<circle cx="${x}" cy="${y}" r="3.2" fill="#ffd76a" opacity="0.9"/>`
      }).join('')}
    </svg>`,
  },
  library: {
    gradient: 'linear-gradient(160deg, #5a4530 0%, #3a2e20 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      ${Array.from({ length: 14 }, (_, i) => {
        const x = 10 + i * 20
        const h = 30 + (i % 3) * 10
        const c = ['#7a5a3a', '#8a6a4a', '#6a4a2e'][i % 3]
        return `<rect x="${x}" y="${50 - h}" width="16" height="${h}" fill="${c}"/>`
      }).join('')}
    </svg>`,
  },
  study: {
    gradient: 'linear-gradient(160deg, #2e3540 0%, #1a1f28 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <circle cx="230" cy="40" r="40" fill="#ffdf8a" opacity="0.18"/>
      <circle cx="230" cy="40" r="18" fill="#ffdf8a" opacity="0.3"/>
    </svg>`,
  },
  rooftop: {
    gradient: 'linear-gradient(180deg, #0d1b33 0%, #1f3358 100%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      ${starsDecor(24, 90)}
      ${Array.from({ length: 8 }, (_, i) => {
        const x = i * 38
        const h = 20 + (i % 4) * 14
        return `<rect x="${x}" y="${120 - h}" width="34" height="${h}" fill="#0a1626" opacity="0.8"/>`
      }).join('')}
    </svg>`,
  },
  bandroom: {
    gradient: 'linear-gradient(160deg, #3a1f2e 0%, #231018 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <rect x="10" y="90" width="50" height="60" rx="4" fill="#1a1012" opacity="0.8"/>
      <circle cx="35" cy="112" r="14" fill="#2a1a1c"/>
      <rect x="240" y="90" width="50" height="60" rx="4" fill="#1a1012" opacity="0.8"/>
      <circle cx="265" cy="112" r="14" fill="#2a1a1c"/>
    </svg>`,
  },
  backstage: {
    gradient: 'linear-gradient(160deg, #2a2035 0%, #171022 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      ${Array.from({ length: 10 }, (_, i) => `<circle cx="${15 + i * 30}" cy="18" r="3" fill="#ffe29a" opacity="0.85"/>`).join('')}
    </svg>`,
  },
  stage: {
    gradient: 'linear-gradient(180deg, #120a1f 0%, #2e1a3a 100%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <polygon points="90,0 210,0 260,180 40,180" fill="#fff" opacity="0.06"/>
      <polygon points="120,0 180,0 210,180 90,180" fill="#fff" opacity="0.08"/>
      ${starsDecor(10, 30)}
    </svg>`,
  },
  bookcafe: {
    gradient: 'linear-gradient(160deg, #5a3f2e 0%, #2e2015 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      ${Array.from({ length: 10 }, (_, i) => {
        const x = 10 + i * 20
        const h = 26 + (i % 3) * 8
        const c = ['#8a6a4a', '#9a7a56', '#755638'][i % 3]
        return `<rect x="${x}" y="${44 - h}" width="16" height="${h}" fill="${c}"/>`
      }).join('')}
      <circle cx="250" cy="34" r="30" fill="#ffdf8a" opacity="0.2"/>
      <circle cx="250" cy="34" r="12" fill="#ffdf8a" opacity="0.32"/>
    </svg>`,
  },
  studio: {
    gradient: 'linear-gradient(160deg, #f3ddd0 0%, #d9b8a8 75%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <ellipse cx="60" cy="90" rx="28" ry="50" fill="#fff" opacity="0.35"/>
      <ellipse cx="60" cy="90" rx="28" ry="50" fill="none" stroke="#8a6a5a" stroke-width="3" opacity="0.5"/>
      <rect x="160" y="20" width="4" height="90" fill="#8a6a5a" opacity="0.5"/>
      ${Array.from({ length: 4 }, (_, i) => {
        const x = 170 + i * 28
        const c = ['#e89a9a', '#9ab8e8', '#e8d39a', '#b89ae8'][i % 4]
        return `<path d="M${x} 24 q10 -10 20 0 l0 50 l-20 0 Z" fill="${c}" opacity="0.6"/>`
      }).join('')}
    </svg>`,
  },
  runway: {
    gradient: 'linear-gradient(180deg, #140f1f 0%, #2a1f3a 100%)',
    decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">
      <polygon points="110,0 190,0 230,180 70,180" fill="#fff" opacity="0.08"/>
      <polygon points="130,0 170,0 190,180 110,180" fill="#fff" opacity="0.1"/>
      ${starsDecor(10, 30)}
    </svg>`,
  },
}

Object.assign(BACKGROUNDS, {
  square: { gradient: 'linear-gradient(180deg, #9ad0f0 0%, #e8f0d0 100%)', decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none"><circle cx="240" cy="36" r="22" fill="#fff6c0" opacity="0.9"/>${Array.from({ length: 8 }, (_, i) => `<circle cx="${20 + i * 38}" cy="${110 + (i % 3) * 8}" r="${16 + (i % 2) * 6}" fill="#f6c0d0" opacity="0.8"/>`).join('')}</svg>` },
  darkroom: { gradient: 'linear-gradient(160deg, #3a0f10 0%, #1a0708 80%)', decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none"><circle cx="150" cy="30" r="60" fill="#ff3030" opacity="0.12"/><rect x="20" y="40" width="40" height="2" fill="#ff8080" opacity="0.5"/><rect x="230" y="60" width="40" height="2" fill="#ff8080" opacity="0.5"/></svg>` },
  convenience: { gradient: 'linear-gradient(180deg, #14213a 0%, #2a3d5a 100%)', decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none"><rect x="30" y="50" width="240" height="90" fill="#eaf4f0" opacity="0.9"/><rect x="30" y="50" width="240" height="14" fill="#2a8a5a"/><rect x="50" y="80" width="60" height="40" fill="#b8d8e8"/><rect x="190" y="80" width="60" height="40" fill="#b8d8e8"/></svg>` },
  busking: { gradient: 'linear-gradient(180deg, #0a0f1f 0%, #26304a 100%)', decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">${starsDecor(14, 60)}<rect x="0" y="130" width="300" height="50" fill="#1a1f2e"/><circle cx="60" cy="40" r="3" fill="#ffd76a"/><rect x="40" y="60" width="4" height="70" fill="#444"/><circle cx="42" cy="56" r="8" fill="#ffd76a" opacity="0.5"/></svg>` },
  library_night: { gradient: 'linear-gradient(160deg, #10141f 0%, #05070d 80%)', decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">${Array.from({ length: 12 }, (_, i) => `<rect x="${10 + i * 24}" y="${30 + (i % 3) * 4}" width="18" height="${50 - (i % 3) * 4}" fill="#1c2233" opacity="0.9"/>`).join('')}<circle cx="260" cy="30" r="22" fill="#cfe0ff" opacity="0.1"/></svg>` },
  camp: { gradient: 'linear-gradient(180deg, #060a14 0%, #1a1426 100%)', decor: `<svg viewBox="0 0 300 180" preserveAspectRatio="none">${starsDecor(28, 100)}<circle cx="150" cy="140" r="46" fill="#ff8a30" opacity="0.18"/><path d="M135 160 Q150 110 165 160 Z" fill="#ff9a30"/><path d="M142 160 Q150 128 158 160 Z" fill="#ffd060"/></svg>` },
})

function applyBackground(el, id) {
  const bg = BACKGROUNDS[id] || BACKGROUNDS.clubroom
  el.style.background = bg.gradient
  el.innerHTML = bg.decor
}

// --- 이벤트 CG 연결 ---
const STAGE_CG = {
  daeun: { 1: 'daeun1', 2: 'daeun2' },
  seojun: { 1: 'seojun1', 2: 'seojun2' },
  ria: { 1: 'ria1', 2: 'ria2' },
  eunseo: { 1: 'eunseo1', 2: 'eunseo2' },
  haram: { 1: 'haram1', 2: 'haram2' },
}
const COMMON_CG = { c3: 'camp', c4: 'rainday', c5: 'fest' }

// --- Story data -----------------------------------------------------

const CHARACTERS = [
  {
    id: 'daeun',
    name: '다은',
    color: '#ffb3c6',
    desc: '사진 동아리 신입생, 밝고 솔직함',
    stages: [
      {
        bg: 'gallery',
        text: '다은이 전시회 벽 앞에서 선배를 기다리고 있었다.',
        speaker: '다은',
        line: '선배! 이번 동아리 전시회에 제 사진 걸었어요. 어때요, 솔직하게 말해주세요. 저 입시 때보다 늘었죠?',
        choices: [
          { label: '사진 속 빛 쓰는 방식이 진짜 늘었어', delta: 3, response: '와... 선배가 그런 말 해주니까 진짜 뿌듯하다. 역시 보는 눈이 있으시네요!' },
          { label: '어... 잘 찍은 것 같아 (대충)', delta: 1, response: '음... 선배 지금 자세히 안 본 거죠? 그래도 봐준 건 고마워요.' },
        ],
      },
      {
        bg: 'rain',
        text: '다은이 동아리방 앞에서 비를 맞으며 서 있었다. 우산을 깜빡한 모양이다.',
        speaker: '다은',
        line: '아 맞다, 우산... 오늘 날씨 좋다고 안 가져왔는데. 선배는 우산 있어요?',
        choices: [
          { label: '우산 같이 쓰고 가자, 집 방향 비슷하잖아', delta: 3, response: '진짜요? 좋아요! ...근데 왜 귀까지 빨개요, 선배?' },
          { label: '우산 빌려줄게, 난 비 맞고 뛰어갈게', delta: 1, response: '어... 고마워요. 근데 선배가 감기 걸릴까봐 좀 걸려요.' },
        ],
      },
      {
        bg: 'festival',
        text: '축제 마지막 날 밤, 다은이 자기 작품 앞에서 괜히 사진들을 다시 정리하고 있었다.',
        speaker: '다은',
        line: '선배, 사실... 이 사진들 중에 선배 몰래 찍은 거 하나 있어요. 보여드릴까, 말까 고민 중인데.',
        choices: [
          { label: '보여줘, 궁금해. 그리고... 나도 할 말 있어', delta: 3, response: '(사진을 내민다) 이거예요. 선배가 웃는 거 처음 제대로 찍혔더라고요. ...선배 할 말이 뭔데요? 설마.' },
          { label: '나중에 천천히 보여줘도 돼', delta: 1, response: '...선배는 가끔 너무 신사적이에요. 그게 장점이자 단점.' },
        ],
      },
    ],
    endingBg: 'festival',
    goodEnding:
      '다은: (사진을 내밀며) 저... 사실 이 사진, 선배한테 주고 싶어서 인화해놨어요.\n그리고 하나만 물어볼게요. 저랑, 계속 이렇게 옆에 있어 줄 수 있어요?\n\n축제의 마지막 불빛 아래, 두 사람은 한참을 그렇게 마주 보고 있었다.\n\n— ENDING: 다은과의 봄날 —',
  },
  {
    id: 'seojun',
    name: '서준',
    color: '#9ec5ff',
    desc: '책 좋아하는 무뚝뚝 선배, 알고 보면 다정함',
    stages: [
      {
        bg: 'library',
        text: '서준이 책 한 권을 책상 위로 슥 밀어주었다.',
        speaker: '서준',
        line: '이거 읽어봐. 너 요즘 하는 고민이랑 비슷한 얘기 나와. ...뭐, 읽든 말든 상관없고.',
        choices: [
          { label: '지금 바로 몇 장 같이 읽어볼래?', delta: 3, response: '...생각보다 끈질기네. 좋아, 여기 이 구절부터 보자.' },
          { label: '고마워, 나중에 꼭 읽을게 (가방에 넣는다)', delta: 1, response: '말은 저래 놓고 안 읽는 애들 많더라. ...너는 아니었으면 좋겠다.' },
        ],
      },
      {
        bg: 'study',
        text: '서준이 노트북 앞에서 머리를 감싸 쥐고 있었다. 화면엔 빨간 글씨가 가득했다.',
        speaker: '서준',
        line: '마감이 내일인데 하나도 안 풀려. ...너 이런 거 잘하지 않았나?',
        choices: [
          { label: '같이 풀어보자, 오늘 밤 새워도 상관없어', delta: 3, response: '(살짝 웃으며) 진짜 옆에 있어주네. ...고맙다는 말, 잘 안 하는데 지금은 해야겠다.' },
          { label: '에너지 드링크 사다 줄게, 힘내', delta: 1, response: '...고맙다. 근데 이걸로 해결될 문제는 아닌데.' },
        ],
      },
      {
        bg: 'rooftop',
        text: '축제 준비로 지친 서준이 옥상에서 바람을 쐬고 있었다.',
        speaker: '서준',
        line: '가끔 이렇게 혼자 올라와서 생각해. 나중에 뭐가 되고 싶은지, 사실 아직도 잘 모르겠어. ...너한테 이런 말 하는 거 처음이다.',
        choices: [
          { label: '나도 사실 두려운 거 많아. 같이 얘기해보자', delta: 3, response: '(한참을 보다가) ...너랑 있으면 이상하게 센치해지네. 싫지 않은데, 그게 더 당황스럽다.' },
          { label: '그런 고민은 다 하는 거야, 너무 걱정 마', delta: 1, response: '...그래, 네 말이 맞을지도. 근데 가끔은 그냥 들어주기만 해도 되는데.' },
        ],
      },
    ],
    endingBg: 'rooftop',
    goodEnding:
      '서준: ...나 원래 이런 말 잘 못 하는데. 그냥, 네가 있어서 이번 학기가 안 외로웠어. 그게 다야.\n...근데 혹시, 다음 학기도 이 옥상에 같이 올라올 생각 있어?\n\n서준은 평소답지 않게 귀까지 빨개진 채로 밤하늘만 보고 있었다.\n\n— ENDING: 서준과의 조용한 밤 —',
  },
  {
    id: 'ria',
    name: '리아',
    color: '#ffd76a',
    desc: '밴드 보컬, 자신감 넘치고 에너지 폭발',
    stages: [
      {
        bg: 'bandroom',
        text: '리아가 방금 만든 곡을 자신 있게 불러주었다. 끝나자마자 눈을 반짝이며 쳐다본다.',
        speaker: '리아',
        line: '어때?! 이번 곡, 내가 진짜 밤새서 만든 거야. 솔직한 피드백 원해. 진짜 솔직하게!',
        choices: [
          { label: '2절 전개가 좀 급해, 거기만 다듬으면 완벽해', delta: 3, response: '오... 그거 나도 걸렸던 부분인데! 역시 믿고 물어보길 잘했다. 땡큐!' },
          { label: '완전 좋아, 역시 리아밖에 없다!', delta: 1, response: '음... 그거 칭찬 맞아? 왠지 대충 들은 느낌인데.' },
        ],
      },
      {
        bg: 'backstage',
        text: '공연 10분 전, 평소와 달리 리아가 계속 핸드폰 화면만 만지작거리고 있었다.',
        speaker: '리아',
        line: '나 사실 좀 떨려... 이런 티 안 내려고 했는데. 티 많이 나?',
        choices: [
          { label: '지난달보다 훨씬 안정됐어, 그때의 리아는 이제 없어', delta: 3, response: '...그걸 기억하고 있었어? 와, 진짜 든든하다. 좋아, 무대 올라가서 다 보여줄게.' },
          { label: '괜찮아, 넌 항상 잘하잖아', delta: 1, response: '그렇긴 한데... 오늘은 왠지 좀 더 구체적인 말이 듣고 싶었어.' },
        ],
      },
      {
        bg: 'stage',
        text: '공연을 성공적으로 마친 리아가 땀범벅이 된 채로 환하게 웃으며 다가왔다.',
        speaker: '리아',
        line: '봤어?! 마지막 소절에서 관객들 완전 떼창했잖아! ...근데 사실 그 순간에 너 보고 불렀던 거 알아?',
        choices: [
          { label: '알아, 그 순간 완전 시선 고정이었어. 나도 할 말 있어', delta: 3, response: '(잠깐 말을 잃더니 씩 웃는다) 역시 눈치는 있네. 좋아, 말해봐. 나 지금 심장 엄청 뛰는 중이니까 빨리.' },
          { label: '멀리서 봤는데 진짜 멋있더라, 축하해', delta: 1, response: '고마워... 근데 선배는 가끔 좀 멀리서만 보는 느낌이야.' },
        ],
      },
    ],
    endingBg: 'stage',
    goodEnding:
      '리아: 나 사실 이 노래, 처음부터 끝까지 너 생각하면서 썼어. 가사 다시 읽어봐.\n...이제 알겠지? 그러니까 대답은, 지금 당장 듣고 싶은데.\n\n관객이 떠난 텅 빈 무대 위, 리아는 여전히 기타를 멘 채로 손을 내밀었다.\n\n— ENDING: 리아와의 앙코르 —',
  },
  {
    id: 'eunseo',
    name: '은서',
    color: '#b9c7ff',
    desc: '문학 동아리 소속, 차분하지만 할 말은 다 하는 타입',
    stages: [
      {
        bg: 'library',
        text: '은서가 책상에 앉아 책 한 구절에 밑줄을 긋고 있다가 선배를 발견하고 손을 흔들었다.',
        speaker: '은서',
        line: '선배, 이 구절 좀 읽어봐요. 어떤 느낌이에요? ...대충 좋다고만 하면 바로 알아채니까 각오하세요.',
        choices: [
          { label: '구절을 짚어가며 꼼꼼히 감상 말해주기', delta: 3, response: '...오, 제대로 읽었네요. 생각보다 진지하게 들어주는 사람 처음이에요.' },
          { label: '좋은 것 같다고 짧게 답하기', delta: 1, response: '역시 그럴 줄 알았어요. ...그래도 안 도망간 건 점수 줄게요.' },
        ],
      },
      {
        bg: 'study',
        text: '시험 기간, 은서가 스터디룸 구석에서 혼자 문제집과 씨름하고 있었다. 평소와 다르게 지쳐 보인다.',
        speaker: '은서',
        line: '요즘 좀 벅차네요. ...이런 얘기 아무한테나 안 하는데, 선배한테는 그냥 해도 될 것 같아서.',
        choices: [
          { label: '지금 뭐가 제일 힘든지 구체적으로 물어봐 주기', delta: 3, response: '...진짜 궁금해서 묻는 거죠? 그럼 말할게요. 사실 완벽하지 않은 모습 보여주는 게 제일 무서워요.' },
          { label: '너무 애쓰지 말라고 가볍게 다독이기', delta: 1, response: '...고마운데, 가끔은 그냥 옆에 있어주는 게 더 도움될 때도 있어요.' },
        ],
      },
      {
        bg: 'bookcafe',
        text: '동아리 중고책 장터가 끝난 뒤, 은서가 유일하게 안 팔린 책 한 권을 만지작거리고 있었다.',
        speaker: '은서',
        line: '이 책, 사실 제일 아끼는 건데 장터에 내놨어요. ...근데 선배가 사 가면 안 팔린 척 해줄게요.',
        choices: [
          { label: '그 책 살게, 대신 너한테 직접 설명 들으면서', delta: 3, response: '(살짝 웃으며) ...그럼 돈은 됐고, 대신 끝까지 제 얘기 들어주기예요. 약속.' },
          { label: '다음에 천천히 읽어볼게 하고 그냥 받기', delta: 1, response: '음... 선배는 가끔 너무 쉽게 넘어가네요. 그래도 나쁘진 않아요.' },
        ],
      },
    ],
    endingBg: 'bookcafe',
    goodEnding:
      '은서: (책을 내밀며) 사실 이 책 맨 뒷장에 뭐 하나 적어뒀어요. 나중에 읽지 말고, 지금 봐요.\n...거기 적힌 거, 진심이에요. 저랑 다음 챕터도 같이 읽을래요?\n\n텅 빈 장터 자리에 둘만 남아, 은서는 대답을 기다리며 조용히 웃고 있었다.\n\n— ENDING: 은서와의 다음 챕터 —',
  },
  {
    id: 'haram',
    name: '하람',
    color: '#ffb37a',
    desc: '패션 유튜브 하는 신비주의 후배, 알고 보면 반전 매력',
    stages: [
      {
        bg: 'studio',
        text: '하람이 거울 앞에서 한 바퀴 빙글 돌더니 선배를 보고 눈을 반짝였다.',
        speaker: '하람',
        line: '선배! 저 오늘 입은 코디, 어때요? 어제 밤새 고민해서 맞춘 건데. 솔직하게 봐주세요, 저 눈치 되게 빨라요.',
        choices: [
          { label: '색 배합이랑 핏 밸런스가 진짜 좋아, 특히 이 포인트가', delta: 3, response: '오... 그 포인트를 캐치하다니, 선배 보는 눈 있으시네요! 저 지금 완전 기분 좋아요.' },
          { label: '어, 예쁘네 (대충)', delta: 1, response: '음... 그거 좀 성의 없이 들리는데요? 그래도 봐준 건 고마워요, 선배.' },
        ],
      },
      {
        bg: 'study',
        text: '시험 기간인데도 하람이 영상 편집에 매달려 있었다. 평소와 달리 표정이 조금 어두워 보였다.',
        speaker: '하람',
        line: '요즘 애들이 저 보고 자꾸 수군대요. "쟤 여자야 남자야" 이러면서. ...선배는, 그런 거 신경 안 쓰여요?',
        choices: [
          { label: '네가 좋아하는 스타일이잖아, 남이 뭐라든 무슨 상관이야', delta: 3, response: '...그 말, 생각보다 되게 크게 와닿네요. 고마워요, 선배. 사실 그 말이 듣고 싶었어요.' },
          { label: '신경 쓰지 마, 다 지나가는 말이야', delta: 1, response: '말은 쉽죠... 그래도 신경 써준 건 알겠어요.' },
        ],
      },
      {
        bg: 'runway',
        text: '축제 패션쇼 백스테이지, 하람이 평소보다 긴장한 얼굴로 선배를 불러 세웠다.',
        speaker: '하람',
        line: '선배, 저 사실 수군거리는 거 알면서도 못 들은 척했어요. 근데 선배한테는 그냥... 솔직히 말하고 싶어서요. 저 남자예요. 근데 이 스타일이 진짜 제 모습이에요. 그래도 저, 괜찮아요?',
        choices: [
          { label: '당연하지, 애초에 네가 남자든 아니든 내가 보는 건 너 자체야', delta: 3, response: '(눈이 살짝 붉어지며) ...선배, 그 말 진짜 반칙이에요. 저 지금 울 것 같은데 무대는 올라가야 하고.' },
          { label: '어... 그렇구나, 좀 놀랐다', delta: 1, response: '...그렇겠죠. 그래도 솔직하게 들어준 건 고마워요.' },
        ],
      },
    ],
    endingBg: 'runway',
    goodEnding:
      '하람: (무대 조명 아래, 직접 코디한 옷을 입고 활짝 웃으며) 선배, 저 오늘 완전 제 모습으로 여기 섰어요.\n이 무대 끝나면... 저랑 데이트 할래요? 저 남자인 거 알면서도 좋다고 해준 거, 진심이죠?\n\n관객의 박수 속에서, 하람은 그 어느 때보다 자신 있는 미소로 선배에게 손을 내밀었다.\n\n— ENDING: 하람과의 진짜 나 —',
  },
]

for (const c of CHARACTERS) {
  const ex = EXTRA_STAGES[c.id]
  if (ex) c.stages = [c.stages[0], c.stages[1], ...ex, c.stages[2]] // 처음 두 에피소드 → 새 에피소드 3개 → 축제의 마지막 에피소드
}

const FRIEND_ENDING =
  '여섯 번째 날, 다섯 사람이 동시에 동아리방으로 몰려와 선배를 둘러쌌다.\n\n다은: "선배는 저한테도 잘해주고."\n서준: "나한테도 그랬지."\n리아: "나한테도!"\n은서: "...저한테도요. 책까지 사 갔잖아요."\n하람: "저한테도 그랬잖아요! 코디 칭찬도 해주고."\n\n다섯이 동시에 선배를 쳐다보며 한숨을 쉰다.\n\n다은: "그러니까 결론은..."\n다섯이 입을 모아: "너무 다정해서 아무도 못 고르는 타입이라는 거지."\n\n선배는 그저 웃을 수밖에 없었다. 동아리의 평화는 지켜졌다.\n\n— ENDING: 모두의 좋은 선배(?) —'

function nearMissEnding(ch) {
  return `여섯 번째 날, 동아리방에는 ${ch.name}와(과) 선배 둘만 남았다.\n\n${ch.name}: "선배랑 있으면 편하고 좋아요. 그런데... 아직은 서로 잘 모르는 것 같아요."\n\n마음을 전하기엔 조금 부족했던 시간. 하지만 둘 사이엔 분명 무언가 싹트고 있었다.\n\n선배는 내일도 동아리방 문을 열기로 했다.\n\n— ENDING: 아직은 선후배 사이 —`
}

// Floating hearts for a choice that landed, a quiet "..." for one that didn't.
function reactionFx(good) {
  if (good) {
    const spots = [8, 26, 44, 62, 80, 34, 70]
    return `<div class="vn-fx hearts">${spots.map((l, i) => `<span style="left:${l}%;animation-delay:${(i * 0.27).toFixed(2)}s">♥</span>`).join('')}</div>`
  }
  return `<div class="vn-fx dots"><span style="left:66%;animation-duration:2.4s">. . .</span></div>`
}

function makeInitialState() {
  return {
    screen: 'title',
    day: 1,
    club: 0,
    done: [],
    beat: 1,
    chars: CHARACTERS.map((c) => ({ ...c, affection: 0, stage: 0 })),
    activeCharId: null,
    pendingResponse: null,
    lastChoiceGood: false,
    money: 20, // 용돈: 선물 가게에서 쓴다 (매일 +10, 미니게임으로 더 번다)
    bag: {}, // 가진 선물 { giftId: 개수 }
    giftedToday: {},
    playedToday: {}, // 오늘 한 장소 미니게임
    phoneSeen: [], // 이미 받은 밤 메시지
    phone: null,
  }
}

let state = makeInitialState()

// ---- 저장 / 이어하기: 하루가 시작될 때마다 자동 저장 ----
const SAVE_KEY = 'dating-sim-save-v2'
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const d = raw ? JSON.parse(raw) : null
    return d && Array.isArray(d.chars) && d.day >= 1 ? d : null
  } catch {
    return null
  }
}
function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ day: state.day, club: state.club, done: state.done, money: state.money, bag: state.bag, phoneSeen: state.phoneSeen, chars: state.chars.map((c) => ({ id: c.id, affection: c.affection, stage: c.stage })) }))
  } catch { /* 저장 공간 없음 */ }
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY) } catch { /* noop */ }
}
function loadSave(d) {
  state = makeInitialState()
  state.day = d.day
  state.club = d.club || 0
  state.done = d.done || []
  state.money = d.money ?? 20
  state.bag = d.bag || {}
  state.phoneSeen = d.phoneSeen || []
  for (const sc of d.chars) {
    const c = state.chars.find((x) => x.id === sc.id)
    if (c) { c.affection = sc.affection; c.stage = sc.stage }
  }
  state.screen = pendingCommon() ? 'common' : 'day'
}

// 하루를 넘긴다: 용돈 +10, 오늘 기록 초기화, 가끔 밤에 메시지가 온다
function nextDay() {
  state.pendingResponse = null
  state.lastMood = null
  state.activeCharId = null
  state.day += 1
  if (state.day > MAX_DAYS) {
    state.screen = 'ending'
    return
  }
  state.money += 10
  state.giftedToday = {}
  state.playedToday = {}
  const p = pickPhone(state)
  if (p) {
    state.phone = p
    state.screen = 'phone'
    return
  }
  enterDay()
}

function pendingCommon() {
  const ev = COMMON_EVENTS[state.day]
  return ev && !state.done.includes(ev.id) ? ev : null
}
function enterDay() {
  state.beat = 1
  state.screen = pendingCommon() ? 'common' : 'day'
}

function heartsFor(affection) {
  const filled = Math.max(0, Math.min(5, Math.round((affection / 18) * 5)))
  return '♥'.repeat(filled) + '♡'.repeat(5 - filled)
}

function fillerScene() {
  return {
    bg: 'clubroom',
    text: '오늘은 별다른 이벤트 없이 매점에서 같이 떡볶이를 먹으며 시간을 보냈다. 소소하지만 편안한 시간.',
    line: '그냥 이렇게 같이 있는 시간도 괜찮다.',
    choices: [
      { label: '이야기에 적극적으로 맞장구치기', delta: 2, response: '...덕분에 오늘도 즐거웠어.' },
      { label: '가볍게 안부만 묻기', delta: 1, response: '그래, 또 보자.' },
    ],
  }
}

function render() {
  const app = document.getElementById('app')

  if (state.screen === 'title') {
    app.innerHTML = `
      <div class="vn-bg" id="bg"></div>
      <div class="title-cast">
        ${CHARACTERS.map((c, i) => `<img src="${PORTRAIT_IMAGES[c.id].soft}" alt="${c.name}" />`).join('')}
      </div>
      <div class="vn-panel title-wrap">
        <h1>동아리 연애 시뮬레이션</h1>
        <div class="subtitle">16일간의 선택이 엔딩을 결정합니다 — 폐부 위기에 놓인 동아리를 지켜라</div>
        <button class="primary-btn" id="start-btn">시작하기</button>
        ${readSave() ? `<button class="primary-btn" id="continue-btn" style="margin-top:.6rem;background:#fff;color:#c1507a;border:2px solid #e8a0bd">이어하기 · ${readSave().day}일차</button>` : ''}
        <button class="primary-btn" id="gallery-btn" style="margin-top:.6rem;background:#fff;color:#7a4ad0;border:2px solid #c9b0f0">🖼 CG 갤러리 · ${cgCount()}</button>
        <button class="primary-btn" id="recall-btn" style="margin-top:.6rem;background:#fff;color:#c1507a;border:2px solid #f0b0c8">📖 회상 · 엔딩 ${endingCount()}</button>
        <div class="hint">여러 장소를 돌아다니다 보면 우연히 누군가와 마주치게 됩니다. 매일 누가 어디 있을지는 달라져요. 선택에 따라 호감도가 달라집니다.</div>
      </div>
    `
    applyBackground(document.getElementById('bg'), 'title')
    document.getElementById('start-btn').onclick = () => {
      clearSave()
      state = makeInitialState()
      enterDay()
      render()
    }
    document.getElementById('gallery-btn').onclick = () => openGallery()
    document.getElementById('recall-btn').onclick = () => openRecall()
    const cont = document.getElementById('continue-btn')
    if (cont) cont.onclick = () => {
      const d = readSave()
      if (d) loadSave(d)
      render()
    }
    return
  }

  if (state.screen === 'day') {
    saveGame()
    app.innerHTML = `<canvas id="field-canvas" width="${FIELD_W}" height="${FIELD_H}" style="width:100%;height:100%;display:block;"></canvas>
      <div class="ds-toolbar"><button id="shop-btn">🎁 선물 가게 (G) · ${state.money}원</button><button id="log-btn">📜 기록 (L)</button></div>`
    document.getElementById('shop-btn').onclick = () => {
      field.paused = true
      openGiftPicker(state, { mode: 'shop', onClose: () => { field.paused = false; const b = document.getElementById('shop-btn'); if (b) b.textContent = `🎁 선물 가게 (G) · ${state.money}원` } })
    }
    document.getElementById('log-btn').onclick = () => openBacklog()
    field.playerX = PLAYER_START.x
    field.playerY = PLAYER_START.y
    field.lastTime = 0
    assignDailyPlacement()
    setupFieldCanvas()
    requestAnimationFrame(fieldLoop)
    return
  }

  if (state.screen === 'phone') {
    renderPhone(app, state, state.phone, () => {
      state.phone = null
      enterDay()
      render()
    })
    return
  }

  if (state.screen === 'scene') {
    const ch = state.chars.find((c) => c.id === state.activeCharId)
    const scene = ch.stage < ch.stages.length ? ch.stages[ch.stage] : fillerScene()
    const defaultMood = ch.stage < ch.stages.length ? stagePose(ch, ch.stage) : 'soft'

    if (state.pendingResponse) {
      const mood = state.lastMood || (state.lastChoiceGood ? 'happy' : 'soft')
      app.innerHTML = `
        <div class="vn-bg" id="bg"></div>
        <div class="vn-portrait ${state.lastChoiceGood ? 'happy' : 'meh'}">${renderPortrait(ch, mood)}</div>
        ${reactionFx(state.lastChoiceGood)}
        <div class="vn-panel">
          <div class="speaker-tag">${ch.name} <span class="hearts">${heartsFor(ch.affection)}</span></div>
          <div class="dialogue-panel">${formatDialogue(`${ch.name}: ${state.pendingResponse}`)}</div>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
            ${!state.giftedToday[ch.id] && Object.values(state.bag).some((n) => n > 0) ? '<button class="choice-btn" id="gift-btn" style="width:auto">🎁 선물 주기 (G)</button>' : ''}
            <button class="continue-btn" id="continue-btn">다음 날로 ▶</button>
          </div>
        </div>
      `
      applyBackground(document.getElementById('bg'), scene.bg || 'clubroom')
      document.getElementById('continue-btn').onclick = () => {
        nextDay()
        render()
      }
      // 선물 주기: 오늘 이 사람에게 아직 안 줬고 가방에 선물이 있으면
      const gb = document.getElementById('gift-btn')
      if (gb) gb.onclick = () => openGiftPicker(state, {
        onPick: (gid) => {
          state.bag[gid]--
          state.giftedToday[ch.id] = true
          const r = giftReaction(ch.id, gid)
          const g = GIFTS.find((x) => x.id === gid)
          ch.affection += r.delta
          state.lastChoiceGood = r.good
          state.lastMood = r.good ? 'shy' : r.delta < 0 ? 'pout' : 'surprised'
          state.pendingResponse = `${r.line}\n\n(${g.icon} ${g.name}을(를) 건넸다 · 호감 ${r.delta >= 0 ? '+' : ''}${r.delta})`
          if (r.good) sfx.good()
          render()
        },
      })
      return
    }

    // 대사가 여러 줄(beats)인 장면은 한 줄씩 넘기며 본다
    const beats = scene.beats || []
    const shown = Math.min(state.beat || 1, beats.length)
    const allShown = shown >= beats.length
    const beatText = beats.slice(0, shown).join('\n')
    if (!allShown) {
      app.innerHTML = `
        <div class="vn-bg" id="bg"></div>
        <div class="vn-portrait enter">${renderPortrait(ch, defaultMood)}</div>
        <div class="vn-panel">
          <div class="speaker-tag">${ch.name}</div>
          <div class="dialogue-panel">${formatDialogue(`${scene.text}\n${beatText}`, ch.name)}</div>
          <button class="continue-btn" id="beat-btn">다음 ▶</button>
        </div>
      `
      applyBackground(document.getElementById('bg'), scene.bg || 'clubroom')
      document.getElementById('beat-btn').onclick = () => { state.beat = (state.beat || 1) + 1; render() }
      return
    }
    // 정답 선택지가 항상 첫 번째가 되지 않도록 매번 순서를 섞는다
    const shuffled = [...scene.choices]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    if (ch.stage < ch.stages.length) rememberScene(ch.id, ch.stage) // 회상 모드에서 다시 볼 수 있게
    const choiceButtons = shuffled
      .map((c, i) => `<button class="choice-btn" data-i="${i}"><i>${i + 1}</i>${c.label}</button>`)
      .join('')
    app.innerHTML = `
      <div class="vn-bg" id="bg"></div>
      <div class="vn-portrait enter">${renderPortrait(ch, defaultMood)}</div>
      <div class="vn-panel">
        <div class="speaker-tag">${ch.name}</div>
        <div class="dialogue-panel">${formatDialogue(`${scene.text}\n${beatText}`, ch.name)}${formatDialogue(`${ch.name}: ${scene.line}`)}</div>
        <div class="choice-list">${choiceButtons}</div>
      </div>
    `
    applyBackground(document.getElementById('bg'), scene.bg || 'clubroom')
    app.querySelectorAll('.choice-btn').forEach((btn) => {
      btn.onclick = () => {
        const choice = shuffled[Number(btn.dataset.i)]
        ch.affection += choice.delta
        state.lastChoiceGood = choice.delta >= 3
        state.lastMood = reactionMood(ch, ch.stage, choice.delta)
        if (state.lastChoiceGood) sfx.good()
        // 핵심 장면에서 좋은 선택을 하면 이벤트 CG가 열린다
        const cgId = state.lastChoiceGood ? STAGE_CG[ch.id] && STAGE_CG[ch.id][ch.stage] : null
        if (ch.stage < ch.stages.length) ch.stage += 1
        state.pendingResponse = choice.response
        if (cgId) playCG(cgId, { onDone: () => render() })
        else render()
      }
    })
    return
  }

  if (state.screen === 'common') {
    const ev = pendingCommon() || COMMON_EVENTS[state.day]
    state.club = state.club || 0
    saveGame()
    const beats = ev.beats || []
    const shown = Math.min(state.beat || 1, beats.length)
    const beatText = beats.slice(0, shown).join('\n')
    const clubStars = `동아리 존속 ${'★'.repeat(Math.round((state.club / CLUB_MAX) * 5))}${'☆'.repeat(5 - Math.round((state.club / CLUB_MAX) * 5))}`
    if (state.pendingResponse) {
      app.innerHTML = `
        <div class="vn-bg" id="bg"></div>
        ${reactionFx(true)}
        <div class="vn-panel">
          <div class="speaker-tag">${ev.title} <span class="hearts">${clubStars}</span></div>
          <div class="dialogue-panel">${formatDialogue(state.pendingResponse)}</div>
          <button class="continue-btn" id="continue-btn">다음 날로 ▶</button>
        </div>`
      applyBackground(document.getElementById('bg'), ev.bg)
      document.getElementById('continue-btn').onclick = () => {
        state.done.push(ev.id)
        nextDay()
        render()
      }
      return
    }
    if (shown < beats.length) {
      app.innerHTML = `
        <div class="vn-bg" id="bg"></div>
        <div class="vn-panel">
          <div class="speaker-tag">${ev.title} <span class="hearts">${clubStars}</span></div>
          <div class="dialogue-panel">${formatDialogue(`${ev.text}\n${beatText}`)}</div>
          <button class="continue-btn" id="beat-btn">다음 ▶</button>
        </div>`
      applyBackground(document.getElementById('bg'), ev.bg)
      document.getElementById('beat-btn').onclick = () => { state.beat = (state.beat || 1) + 1; render() }
      return
    }
    const choiceButtons = ev.choices.map((c, i) => `<button class="choice-btn" data-i="${i}"><i>${i + 1}</i>${c.label}</button>`).join('')
    app.innerHTML = `
      <div class="vn-bg" id="bg"></div>
      <div class="vn-panel">
        <div class="speaker-tag">${ev.title} <span class="hearts">${clubStars}</span></div>
        <div class="dialogue-panel">${formatDialogue(`${ev.text}\n${beatText}\n${ev.line}`)}</div>
        <div class="choice-list">${choiceButtons}</div>
      </div>`
    applyBackground(document.getElementById('bg'), ev.bg)
    app.querySelectorAll('.choice-btn').forEach((btn) => {
      btn.onclick = () => {
        const c = ev.choices[Number(btn.dataset.i)]
        state.club += c.club || 0
        for (const [id, n] of Object.entries(c.aff || {})) {
          const ch = state.chars.find((x) => x.id === id)
          if (ch) ch.affection += n
        }
        if (c.pickBest) {
          const best = state.chars.reduce((a, b) => (b.affection > a.affection ? b : a))
          best.affection += c.pickBest
          c.response = `${best.name}와(과) 한참을 나란히 앉아 있었다. 다른 이야기는 없었다. 그저 서로의 숨소리와 불꽃 소리만. (${best.name} 호감 +${c.pickBest})\n\n${c.response}`
        }
        sfx.good()
        state.lastMood = null
        state.pendingResponse = c.response
        if (COMMON_CG[ev.id]) playCG(COMMON_CG[ev.id], { onDone: () => render() })
        else render()
      }
    })
    return
  }

  if (state.screen === 'ending') {
    const best = state.chars.reduce((a, b) => (b.affection > a.affection ? b : a))
    const isGood = best.affection >= GOOD_ENDING_THRESHOLD
    // 한두 명에게만 집중했는데 아쉽게 못 닿은 경우엔 "모두에게 다정해서" 엔딩이 어울리지 않는다
    const spread = state.chars.filter((c) => c.affection > 0).length
    const clubKey = state.club >= 11 ? 'saved' : state.club >= 7 ? 'barely' : 'closed'
    // 우정 엔딩(호감 8 이상) · 솔로 엔딩(모두 5 미만)
    const extra = isGood ? null : extraEnding(best, state.chars)
    const endId = isGood ? `love_${best.id}` : extra ? extra.id : spread >= 3 ? 'everyone' : 'near'
    recordEnding(endId)
    const ending = (isGood ? best.goodEnding : extra ? extra.text : spread >= 3 ? FRIEND_ENDING : nearMissEnding(best)) + CLUB_EPILOGUE[clubKey]
    const bg = isGood ? best.endingBg : 'clubroom'
    // 엔딩 CG를 먼저 보여 준 뒤 엔딩 텍스트로 넘어간다
    if (!state.endingCgDone) {
      state.endingCgDone = true
      const cgId = isGood ? `end_${best.id}` : clubKey === 'saved' ? 'end_club' : null
      if (cgId) { playCG(cgId, { onDone: () => render() }); return }
    }
    app.innerHTML = `
      <div class="vn-bg" id="bg"></div>
      ${isGood ? `<div class="vn-portrait happy">${renderPortrait(best, 'touched')}</div>${reactionFx(true)}` : ''}
      <div class="vn-panel">
        <div class="dialogue-panel">${formatDialogue(ending)}</div>
        <button class="restart-btn" id="restart-btn">다시 시작하기</button>
      </div>
    `
    applyBackground(document.getElementById('bg'), bg)
    clearSave()
    if (!state.endingSoundPlayed) {
      state.endingSoundPlayed = true
      if (isGood) sfx.fanfare()
      else sfx.good()
    }
    document.getElementById('restart-btn').onclick = () => {
      state = makeInitialState()
      render()
    }
    return
  }
}

// 화면에 맞는 배경음악 분위기 (타이틀 / 필드 산책 / 대화 / 엔딩)
const SCREEN_MOOD = { title: 'title', day: 'day', scene: 'scene', common: 'scene', ending: 'ending' }
const _renderBase = render
render = function () {
  _renderBase()
  setMood(SCREEN_MOOD[state.screen] || 'day')
  captureLog()
  // 대화 화면에는 대사 기록 버튼
  if (['scene', 'common', 'ending', 'phone'].includes(state.screen)) {
    const app = document.getElementById('app')
    const b = document.createElement('button')
    b.className = 'bl-btn'
    b.textContent = '📜 기록 (L)'
    b.style.cssText = 'position:absolute;top:10px;right:10px;z-index:30;font:inherit;font-size:.8rem;padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.6);background:rgba(40,24,60,.75);color:#fff;cursor:pointer'
    b.onclick = () => openBacklog()
    app.appendChild(b)
  }
}
initExtras({ chars: CHARACTERS, applyBackground, renderPortrait, stagePose, sfx, formatDialogue })
window.__datingAudio = _bgmDebug

initCG({ portraits: PORTRAIT_IMAGES, backgrounds: BACKGROUNDS, sfx })
window.__cg = { playCG, openGallery }
window.__dating = { get state() { return state }, get field() { return field }, render: () => render() }

render()

// 버튼 클릭음 + 소리 켜기/끄기 버튼 (화면이 통째로 다시 그려지므로 문서 단위로 한 번만 등록)
document.addEventListener('pointerdown', unlockSfx)
document.addEventListener('keydown', unlockSfx)
document.addEventListener('click', (e) => {
  const muteBtn = e.target.closest('#mute-btn')
  if (muteBtn) {
    muteBtn.textContent = toggleMute() ? '소리 끔' : '소리 켬'
    return
  }
  if (e.target.closest('button')) sfx.click()
})

// 키보드: Enter / Space 로 "다음 ▶" 넘기기, 숫자 1~9 로 선택지 고르기 (타이틀 화면에서는 동작하지 않음)
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (document.getElementById('start-btn')) return
  const t = e.target
  const onOtherControl = t && t.closest && t.closest('button:not(#mute-btn), input, select, textarea, a')
  if (onOtherControl) return // 포커스된 버튼은 브라우저가 Enter/Space 로 직접 눌러 준다
  if (document.querySelector('.ds-modal')) return // 창이 열려 있으면 그 창이 키를 받는다
  const k = e.key.toLowerCase()
  if (k === 'l' && state.screen !== 'title') return openBacklog()
  if (k === 'g') {
    const gb = document.getElementById('gift-btn') || document.getElementById('shop-btn')
    if (gb) return gb.click()
  }
  if (state.screen === 'day' && (e.key === ' ' || k === 'e')) {
    e.preventDefault()
    field.action = true
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    const btn = document.querySelector('.continue-btn')
    if (!btn) return
    e.preventDefault()
    btn.click()
  } else if (/^[1-9]$/.test(e.key)) {
    const btn = document.querySelectorAll('.choice-btn')[Number(e.key) - 1]
    if (btn) {
      e.preventDefault()
      btn.click()
    }
  }
})
