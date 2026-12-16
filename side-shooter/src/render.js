// 횡스크롤 슈팅 — 그리기 (배경 · 기체 · 탄 · 폭발 · HUD)
import { W, H, STAGES, WEAPONS, terrainTop, terrainBot, DIFFS } from './sim.js'

const TAU = Math.PI * 2
const rnd = (a, b) => a + Math.random() * (b - a)
let seed = 7
const srnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

// ---------- 미리 그려 둔 그림 ----------
function makeCanvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c }
function glowSprite(r, core, glow) {
  const s = Math.ceil(r * 3.2)
  return makeCanvas(s * 2, s * 2, (g) => {
    const gr = g.createRadialGradient(s, s, 0, s, s, s)
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.28, core); gr.addColorStop(0.5, glow); gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr; g.beginPath(); g.arc(s, s, s, 0, TAU); g.fill()
  })
}
const SPR = {
  orb: glowSprite(6, '#ff5ab4', 'rgba(255,60,150,0.45)'),
  orbB: glowSprite(6, '#ffb347', 'rgba(255,140,40,0.45)'),
  shell: glowSprite(7, '#ff7a3a', 'rgba(255,90,30,0.5)'),
  opt: glowSprite(9, '#9fe8ff', 'rgba(80,200,255,0.5)'),
  spark: glowSprite(4, '#fff6c0', 'rgba(255,220,120,0.5)'),
}

// 별 (3겹 시차)
const STARS = [0, 1, 2].map((layer) => Array.from({ length: 70 + layer * 30 }, () => ({ x: srnd() * W, y: srnd() * H, s: [0.12, 0.3, 0.7][layer], r: [0.8, 1.2, 1.8][layer] * (0.6 + srnd() * 0.6), c: srnd() })))
// 성운 텍스처 (가로로 이어지는 큰 그림)
const NEB = {
  nebula: makeCanvas(1920, H, (g, w, h) => {
    g.fillStyle = '#060818'; g.fillRect(0, 0, w, h)
    const blobs = [['#6a2aa8', 0.35], ['#1a5ab8', 0.3], ['#b8327a', 0.22], ['#2a8ab8', 0.2]]
    for (let i = 0; i < 26; i++) {
      const [c, a] = blobs[i % blobs.length]
      const x = srnd() * w, y = srnd() * h, r = 120 + srnd() * 260
      for (const dx of [-w, 0, w]) {
        const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r)
        gr.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); gr.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = gr; g.beginPath(); g.arc(x + dx, y, r, 0, TAU); g.fill()
      }
    }
  }),
  asteroid: makeCanvas(1920, H, (g, w, h) => {
    g.fillStyle = '#0a0a12'; g.fillRect(0, 0, w, h)
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(120,80,40,0.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,60,120,0.2)')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
    // 먼 바위 실루엣
    for (let i = 0; i < 60; i++) {
      const x = srnd() * w, y = srnd() * h, r = 6 + srnd() * 22
      g.fillStyle = `rgba(${90 + srnd() * 40},${70 + srnd() * 30},${60 + srnd() * 30},0.35)`
      g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; const rr = r * (0.7 + srnd() * 0.4); k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) } g.fill()
    }
    // 큰 행성
    const pg = g.createRadialGradient(1500, 120, 20, 1500, 160, 260); pg.addColorStop(0, '#d8a060'); pg.addColorStop(0.7, '#7a4a28'); pg.addColorStop(1, 'rgba(40,20,10,0)')
    g.fillStyle = pg; g.beginPath(); g.arc(1500, 160, 240, 0, TAU); g.fill()
  }),
  fortress: makeCanvas(1920, H, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0e1420'); gr.addColorStop(0.5, '#182234'); gr.addColorStop(1, '#0e1420')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 40; i++) { const x = srnd() * w, y = 60 + srnd() * (h - 120), bw = 40 + srnd() * 120, bh = 20 + srnd() * 80; g.fillStyle = `rgba(60,80,110,${0.15 + srnd() * 0.2})`; g.fillRect(x, y, bw, bh); g.fillStyle = 'rgba(120,200,255,0.25)'; for (let k = 0; k < 4; k++) g.fillRect(x + 6 + k * 12, y + 6, 6, 3) }
    g.strokeStyle = 'rgba(100,140,190,0.12)'; g.lineWidth = 2
    for (let x = 0; x < w; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() }
  }),
  mother: makeCanvas(1920, H, (g, w, h) => {
    g.fillStyle = '#140608'; g.fillRect(0, 0, w, h)
    const gr = g.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, 900); gr.addColorStop(0, 'rgba(160,30,40,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(255,70,80,0.13)'; g.lineWidth = 2
    for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() }
    for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
    for (let i = 0; i < 14; i++) { const y = srnd() * h; g.fillStyle = 'rgba(90,20,30,0.6)'; g.fillRect(0, y, w, 6 + srnd() * 10); g.fillStyle = 'rgba(255,80,90,0.35)'; for (let x = srnd() * 200; x < w; x += 180 + srnd() * 200) g.fillRect(x, y + 2, 20, 3) }
  }),
}

// ---------- 파티클 (화면 효과) ----------
export const fx = { parts: [], rings: [], texts: [], shake: 0, flash: 0, bombT: 0 }
export function explode(x, y, size = 1, color = '#ffb347') {
  const n = Math.round(14 * size + 6)
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(40, 260) * size; fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: rnd(0.35, 0.8), r: rnd(2, 5) * size, c: Math.random() < 0.4 ? '#fff3c0' : color, drag: 2.2 }) }
  for (let i = 0; i < Math.round(5 * size); i++) { const a = rnd(0, TAU), s = rnd(60, 200) * size; fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: rnd(0.6, 1.2), r: rnd(2, 4), c: '#5a5a66', drag: 1.2, debris: true, rot: rnd(0, TAU) }) }
  fx.rings.push({ x, y, t: 0, max: 0.4 + size * 0.15, r: 20 * size, c: color })
}
export function spark(x, y, c = '#fff6c0', n = 4) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(80, 220); fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: rnd(0.12, 0.25), r: 1.8, c, drag: 3 }) } }
export function floatText(x, y, text, c = '#ffd23f', size = 16) { fx.texts.push({ x, y, text, c, t: 0, max: 1.1, size }) }
function updateFx(dt) {
  for (const p of fx.parts) { p.t += dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.rot !== undefined) p.rot += dt * 6 }
  fx.parts = fx.parts.filter((p) => p.t < p.max)
  if (fx.parts.length > 700) fx.parts.splice(0, fx.parts.length - 700)
  for (const r of fx.rings) r.t += dt
  fx.rings = fx.rings.filter((r) => r.t < r.max)
  for (const t of fx.texts) { t.t += dt; t.y -= 30 * dt }
  fx.texts = fx.texts.filter((t) => t.t < t.max)
  fx.shake = Math.max(0, fx.shake - dt * 2.2)
  fx.flash = Math.max(0, fx.flash - dt * 2.5)
  fx.bombT = Math.max(0, fx.bombT - dt)
}

// ---------- 배경 ----------
function drawBackground(ctx, g, t) {
  const st = g.stage
  const tex = NEB[st.bg]
  const off = (g.scroll * 0.35) % tex.width
  ctx.drawImage(tex, -off, 0)
  ctx.drawImage(tex, tex.width - off, 0)
  // 별
  for (let L = 0; L < 3; L++) {
    for (const s of STARS[L]) {
      const x = ((s.x - g.scroll * s.s) % W + W) % W
      const tw = 0.6 + 0.4 * Math.sin(t * 3 + s.c * 20)
      ctx.globalAlpha = (L === 2 ? 0.9 : 0.6) * tw
      ctx.fillStyle = s.c > 0.85 ? '#ffd8a8' : s.c > 0.7 ? '#a8d0ff' : '#fff'
      if (L === 2 && g.phase !== 'intro') ctx.fillRect(x, s.y, s.r * 3.5, s.r * 0.8)
      else ctx.fillRect(x, s.y, s.r, s.r)
    }
  }
  ctx.globalAlpha = 1
  if (st.terrain) drawTerrain(ctx, g)
}
function drawTerrain(ctx, g) {
  const k = g.terrainK
  if (k <= 0.01) return
  for (const top of [true, false]) {
    ctx.beginPath()
    ctx.moveTo(-10, top ? -10 : H + 10)
    for (let x = -10; x <= W + 10; x += 12) {
      const h = (top ? terrainTop(g.scroll + x) : terrainBot(g.scroll + x)) * k
      ctx.lineTo(x, top ? h : H - h)
    }
    ctx.lineTo(W + 10, top ? -10 : H + 10)
    ctx.closePath()
    const gr = ctx.createLinearGradient(0, top ? 0 : H - 140, 0, top ? 140 : H)
    gr.addColorStop(top ? 0 : 1, '#1c2636'); gr.addColorStop(top ? 1 : 0, '#4a5a74')
    ctx.fillStyle = gr; ctx.fill()
    ctx.strokeStyle = '#8fb0d8'; ctx.lineWidth = 3; ctx.stroke()
    // 경고등
    for (let x = -(g.scroll % 90); x < W; x += 90) {
      const h = (top ? terrainTop(g.scroll + x) : terrainBot(g.scroll + x)) * k
      ctx.fillStyle = Math.floor((g.scroll + x) / 90) % 2 ? '#ffb347' : '#5ee7ff'
      ctx.fillRect(x - 3, top ? h - 12 : H - h + 6, 6, 6)
    }
  }
}

// ---------- 기체 ----------
function drawPlayer(ctx, g, t) {
  const p = g.player
  if (p.dead) return
  if (Math.random() < 0.8) fx.parts.push({ x: p.x - 22, y: p.y + rnd(-2, 2), vx: -rnd(120, 220), vy: rnd(-12, 12), t: 0, max: rnd(0.15, 0.3), r: rnd(1.5, 3), c: Math.random() < 0.5 ? '#5ee7ff' : '#c0f4ff', drag: 1.5 })
  if (p.inv > 0 && Math.floor(t * 18) % 2 === 0) ctx.globalAlpha = 0.35
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(p.tilt * 0.18)
  // 엔진 불꽃
  const fl = 16 + Math.random() * 10
  ctx.fillStyle = 'rgba(90,200,255,0.8)'
  ctx.beginPath(); ctx.moveTo(-18, -5); ctx.lineTo(-18 - fl, 0); ctx.lineTo(-18, 5); ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath(); ctx.moveTo(-18, -2.5); ctx.lineTo(-18 - fl * 0.55, 0); ctx.lineTo(-18, 2.5); ctx.fill()
  // 날개
  ctx.fillStyle = '#2f5fd0'
  ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(-4, -20); ctx.lineTo(6, -20); ctx.lineTo(2, -4); ctx.fill()
  ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(-4, 20); ctx.lineTo(6, 20); ctx.lineTo(2, 4); ctx.fill()
  ctx.fillStyle = '#ff5a4a'; ctx.fillRect(-2, -21, 8, 3); ctx.fillRect(-2, 18, 8, 3)
  // 동체
  const bg = ctx.createLinearGradient(0, -8, 0, 8); bg.addColorStop(0, '#f4f7ff'); bg.addColorStop(1, '#9aa8c8')
  ctx.fillStyle = bg
  ctx.beginPath(); ctx.moveTo(-20, -6); ctx.lineTo(10, -7); ctx.lineTo(28, 0); ctx.lineTo(10, 7); ctx.lineTo(-20, 6); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#2a3a5a'; ctx.fillRect(-20, -2, 30, 4)
  // 조종석
  ctx.fillStyle = '#5ee7ff'; ctx.beginPath(); ctx.ellipse(6, -2, 8, 3.5, 0, 0, TAU); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(3, -4, 5, 1.5)
  ctx.restore()
  ctx.globalAlpha = 1
  // 판정 점 (집중 이동 중이면 크게)
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ff3b6a'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.stroke()
  // 옵션
  for (const o of g.options()) {
    ctx.drawImage(SPR.opt, o.x - SPR.opt.width / 2, o.y - SPR.opt.height / 2)
    ctx.strokeStyle = 'rgba(160,230,255,0.8)'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(o.x, o.y, 8, t * 6, t * 6 + 4); ctx.stroke()
  }
}

const ECOL = { elite: '#c0485a', drone: '#ff6a6a', swarm: '#ffb347', darter: '#c07aff', gunship: '#7a8aa8', carrier: '#ff9a3a', turret: '#9aa8b8', mine: '#ff4a6a', kamikaze: '#ff3a3a' }
function drawEnemy(ctx, e, t) {
  ctx.save()
  ctx.translate(e.x, e.y)
  const fl = e.flash > 0 && e.maxHp <= 5 // 작은 적만 하얗게 번쩍, 큰 적은 살짝만
  const c = fl ? '#fff' : ECOL[e.type] || '#aaa'
  switch (e.type) {
    case 'drone': {
      ctx.rotate(Math.sin(e.t * 3) * 0.2)
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(8, -12); ctx.lineTo(16, 0); ctx.lineTo(8, 12); ctx.closePath(); ctx.fill()
      ctx.fillStyle = fl ? '#fff' : '#4a1a2a'; ctx.beginPath(); ctx.arc(2, 0, 5, 0, TAU); ctx.fill()
      ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(2, 0, 2.2, 0, TAU); ctx.fill()
      break
    }
    case 'swarm': {
      ctx.rotate(e.t * 4)
      ctx.fillStyle = c
      for (let k = 0; k < 4; k++) { ctx.rotate(TAU / 4); ctx.beginPath(); ctx.ellipse(8, 0, 7, 3.5, 0, 0, TAU); ctx.fill() }
      ctx.fillStyle = fl ? '#fff' : '#5a2a10'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill()
      break
    }
    case 'darter': {
      ctx.fillStyle = c
      ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(4, -16); ctx.lineTo(18, -10); ctx.lineTo(10, 0); ctx.lineTo(18, 10); ctx.lineTo(4, 16); ctx.closePath(); ctx.fill()
      ctx.fillStyle = fl ? '#fff' : '#2a1040'; ctx.fillRect(-6, -3, 18, 6)
      if (e.mode === 'aim') { ctx.fillStyle = 'rgba(255,80,120,0.8)'; ctx.beginPath(); ctx.arc(-20, 0, 4 + Math.sin(t * 30) * 2, 0, TAU); ctx.fill() }
      break
    }
    case 'gunship': {
      const gr = ctx.createLinearGradient(0, -30, 0, 30); gr.addColorStop(0, fl ? '#fff' : '#a8b8d0'); gr.addColorStop(1, fl ? '#fff' : '#4a5a74')
      ctx.fillStyle = gr
      ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(-20, -26); ctx.lineTo(30, -30); ctx.lineTo(40, -12); ctx.lineTo(40, 12); ctx.lineTo(30, 30); ctx.lineTo(-20, 26); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = '#2a3448'; ctx.lineWidth = 2; ctx.stroke()
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(-6, 0, 9, 0, TAU); ctx.fill()
      ctx.fillStyle = '#ffd8c0'; ctx.beginPath(); ctx.arc(-6, 0, 4, 0, TAU); ctx.fill()
      ctx.fillStyle = '#2a3448'; ctx.fillRect(-46, -16, 16, 6); ctx.fillRect(-46, 10, 16, 6)
      ctx.fillStyle = 'rgba(90,200,255,0.8)'; ctx.fillRect(40, -8, 6 + Math.random() * 6, 16)
      // 체력 막대
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-30, -42, 60, 5); ctx.fillStyle = '#ff6a6a'; ctx.fillRect(-30, -42, 60 * Math.max(0, e.hp / e.maxHp), 5)
      break
    }
    case 'elite': {
      const gr = ctx.createLinearGradient(0, -46, 0, 46); gr.addColorStop(0, '#d8a0b0'); gr.addColorStop(1, '#5a1a2a')
      ctx.fillStyle = gr
      ctx.beginPath(); ctx.moveTo(-56, 0); ctx.lineTo(-24, -40); ctx.lineTo(40, -46); ctx.lineTo(58, -18); ctx.lineTo(58, 18); ctx.lineTo(40, 46); ctx.lineTo(-24, 40); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = '#2a0a14'; ctx.lineWidth = 3; ctx.stroke()
      for (const s of [-1, 1]) { ctx.fillStyle = '#3a1420'; ctx.fillRect(-62, s * 26 - 6, 26, 12); ctx.fillStyle = '#ffb347'; ctx.fillRect(-66, s * 26 - 3, 6, 6) }
      const cg = ctx.createRadialGradient(-4, 0, 2, -4, 0, 20); cg.addColorStop(0, '#fff'); cg.addColorStop(0.5, '#ff4a6a'); cg.addColorStop(1, '#5a0a1a')
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(-4, 0, 16 + Math.sin(t * 7) * 2, 0, TAU); ctx.fill()
      ctx.fillStyle = 'rgba(90,200,255,0.85)'; ctx.fillRect(58, -12, 8 + Math.random() * 8, 24)
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(-44, -60, 88, 7); ctx.fillStyle = '#ff5a7a'; ctx.fillRect(-44, -60, 88 * Math.max(0, e.hp / e.maxHp), 7)
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ELITE', 0, -66)
      break
    }
    case 'carrier': {
      ctx.fillStyle = c
      ctx.beginPath(); ctx.ellipse(0, 0, 24, 15, 0, 0, TAU); ctx.fill()
      ctx.fillStyle = fl ? '#fff' : '#fff2c0'; ctx.beginPath(); ctx.arc(-4, 0, 8, 0, TAU); ctx.fill()
      ctx.fillStyle = '#ff5a2a'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', -4, 4)
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 26 + Math.sin(t * 8) * 2, 0, TAU); ctx.stroke()
      break
    }
    case 'turret': {
      const up = e.side === 'top'
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 16, up ? 0 : Math.PI, up ? Math.PI : TAU); ctx.fill()
      ctx.fillRect(-18, up ? -4 : -2, 36, 6)
      ctx.save(); ctx.rotate(e.aim || Math.PI); ctx.fillStyle = fl ? '#fff' : '#3a4458'; ctx.fillRect(0, -4, 24, 8); ctx.restore()
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill()
      break
    }
    case 'mine': {
      ctx.rotate(e.rot || 0)
      ctx.fillStyle = c
      for (let k = 0; k < 8; k++) { ctx.rotate(TAU / 8); ctx.fillRect(10, -2, 9, 4) }
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill()
      ctx.fillStyle = Math.floor(t * 6) % 2 ? '#fff' : '#ffe27a'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill()
      break
    }
    case 'kamikaze': {
      ctx.rotate(e.rot ?? Math.PI)
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-12, -10); ctx.lineTo(-6, 0); ctx.lineTo(-12, 10); ctx.closePath(); ctx.fill()
      ctx.fillStyle = 'rgba(255,170,60,0.85)'; ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-20 - Math.random() * 8, 0); ctx.lineTo(-8, 4); ctx.fill()
      break
    }
    case 'rock': case 'rockS': {
      ctx.rotate(e.rot)
      const r = e.r
      ctx.fillStyle = fl ? '#fff' : '#8a7058'
      ctx.beginPath(); e.shape.forEach((k, i) => { const a = (i / e.shape.length) * TAU; i ? ctx.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k) : ctx.moveTo(Math.cos(a) * r * k, Math.sin(a) * r * k) }); ctx.closePath(); ctx.fill()
      ctx.fillStyle = 'rgba(40,28,18,0.45)'; ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.15, r * 0.25, 0, TAU); ctx.arc(r * 0.3, r * 0.25, r * 0.16, 0, TAU); ctx.fill()
      ctx.fillStyle = 'rgba(255,230,200,0.18)'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.4, r * 0.35, 0, TAU); ctx.fill()
      break
    }
  }
  if (e.flash > 0 && !fl) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(0, 0, e.r * 1.1, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over' }
  ctx.restore()
}

function drawBoss(ctx, g, t) {
  const b = g.boss
  if (!b) return
  const fl = false // 보스는 통째로 하얗게 칠하지 않고, 아래에서 살짝 번쩍이게만 한다
  const hitGlow = b.flash > 0
  ctx.save()
  ctx.translate(b.x, b.y)
  const shake = g.phase === 'bossdown' ? rnd(-4, 4) : 0
  ctx.translate(shake, shake)
  const metal = (y0, y1, c0, c1) => { const gr = ctx.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, fl ? '#fff' : c0); gr.addColorStop(1, fl ? '#fff' : c1); return gr }
  if (b.kind === 'guardian') {
    ctx.fillStyle = metal(-80, 80, '#9aa8c8', '#3a4458')
    ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(-30, -70); ctx.lineTo(60, -80); ctx.lineTo(90, -30); ctx.lineTo(90, 30); ctx.lineTo(60, 80); ctx.lineTo(-30, 70); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = '#1c2436'; ctx.lineWidth = 3; ctx.stroke()
    for (let k = 0; k < 6; k++) { ctx.save(); ctx.rotate(b.spin + k * TAU / 6); ctx.fillStyle = '#5ee7ff'; ctx.fillRect(34, -4, 14, 8); ctx.restore() }
    const cg = ctx.createRadialGradient(-6, 0, 2, -6, 0, 34); cg.addColorStop(0, '#fff'); cg.addColorStop(0.4, '#ff5ab4'); cg.addColorStop(1, '#5a0a3a')
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(-6, 0, 30 + Math.sin(t * 6) * 3, 0, TAU); ctx.fill()
  } else if (b.kind === 'crusher') {
    ctx.fillStyle = fl ? '#fff' : '#7a6048'
    ctx.beginPath(); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const r = 84 * (0.82 + 0.18 * Math.sin(i * 2.3)); i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r) } ctx.closePath(); ctx.fill()
    ctx.fillStyle = metal(-50, 50, '#b8c0d0', '#4a5060'); ctx.fillRect(-20, -54, 90, 108)
    ctx.fillStyle = '#2a2a34'; for (let k = 0; k < 4; k++) ctx.fillRect(-60, -46 + k * 28, 46, 12)
    const cg = ctx.createRadialGradient(-34, 0, 2, -34, 0, 26); cg.addColorStop(0, '#fff'); cg.addColorStop(0.5, '#ffb347'); cg.addColorStop(1, '#5a2a0a')
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(-34, 0, 22 + Math.sin(t * 5) * 3, 0, TAU); ctx.fill()
  } else if (b.kind === 'fortress') {
    ctx.fillStyle = metal(-100, 100, '#8a9ab8', '#2a3448')
    ctx.fillRect(-60, -100, 150, 200)
    ctx.fillStyle = '#1c2436'; for (let k = 0; k < 5; k++) ctx.fillRect(-60, -90 + k * 40, 150, 4)
    ctx.fillStyle = metal(-30, 30, '#c8d0e0', '#5a6478'); ctx.fillRect(-110, -24, 70, 48)
    ctx.fillStyle = '#ff3a3a'; ctx.fillRect(-118, -10, 12, 20)
    for (const s of [-1, 1]) { ctx.fillStyle = '#3a4458'; ctx.fillRect(-90, s * 70 - 10, 40, 20); ctx.fillStyle = '#ffb347'; ctx.fillRect(-96, s * 70 - 4, 8, 8) }
    ctx.fillStyle = '#5ee7ff'; for (let k = 0; k < 6; k++) ctx.fillRect(10 + (k % 3) * 22, -60 + Math.floor(k / 3) * 100, 12, 20)
  } else {
    // 마더 브레인
    ctx.fillStyle = metal(-150, 150, '#6a3a48', '#2a1018')
    ctx.beginPath(); ctx.moveTo(-60, 0); ctx.quadraticCurveTo(-40, -150, 100, -170); ctx.lineTo(140, 0); ctx.lineTo(100, 170); ctx.quadraticCurveTo(-40, 150, -60, 0); ctx.fill()
    for (const w of b.parts) {
      ctx.save(); ctx.translate(-10, w.dy)
      if (w.hp > 0) { ctx.fillStyle = metal(-30, 30, '#b8a0a8', '#4a2a34'); ctx.fillRect(-46, -34, 92, 68); ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(-30, 0, 12, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-40, -44, 80, 5); ctx.fillStyle = '#ffb347'; ctx.fillRect(-40, -44, 80 * w.hp / w.max, 5) }
      else { ctx.fillStyle = '#2a1a1e'; ctx.fillRect(-40, -26, 70, 52); ctx.fillStyle = 'rgba(255,120,40,0.6)'; ctx.beginPath(); ctx.arc(-10 + rnd(-3, 3), rnd(-3, 3), 10, 0, TAU); ctx.fill() }
      ctx.restore()
    }
    const pulse = 1 + Math.sin(t * 4) * 0.08
    const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, 56 * pulse); cg.addColorStop(0, '#fff'); cg.addColorStop(0.3, '#ff7aa8'); cg.addColorStop(0.7, '#a01848'); cg.addColorStop(1, 'rgba(60,0,20,0)')
    ctx.fillStyle = fl ? '#fff' : cg; ctx.beginPath(); ctx.arc(0, 0, 56 * pulse, 0, TAU); ctx.fill()
    if (b.parts.some((w) => w.hp > 0)) { ctx.strokeStyle = `rgba(120,220,255,${0.4 + Math.sin(t * 8) * 0.2})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 70, 0, TAU); ctx.stroke() }
  }
  if (hitGlow) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(-10, 0, b.r * 1.05, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over' }
  ctx.restore()
}

function drawBullets(ctx, g) {
  // 내 탄
  for (const b of g.pb) {
    if (b.kind === 'laser') {
      const L = b.len || 60
      const gr = ctx.createLinearGradient(b.x - L, 0, b.x, 0); gr.addColorStop(0, 'rgba(94,231,255,0)'); gr.addColorStop(1, '#5ee7ff')
      ctx.fillStyle = gr; ctx.fillRect(b.x - L, b.y - b.r * 0.6, L, b.r * 1.2)
      ctx.fillStyle = '#fff'; ctx.fillRect(b.x - L * 0.6, b.y - b.r * 0.2, L * 0.6, b.r * 0.4)
    } else if (b.kind === 'homing') {
      const a = Math.atan2(b.vy, b.vx)
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a)
      ctx.fillStyle = 'rgba(125,255,122,0.35)'; ctx.fillRect(-16, -2, 12, 4)
      ctx.fillStyle = '#d8ffd0'; ctx.fillRect(-6, -2.5, 12, 5); ctx.fillStyle = '#7dff7a'; ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(10, 0); ctx.lineTo(6, 3); ctx.fill()
      ctx.restore()
    } else {
      ctx.fillStyle = b.kind === 'opt' ? '#9fe8ff' : '#ffd23f'
      const a = Math.atan2(b.vy, b.vx)
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a)
      ctx.fillRect(-14, -2, 18, 4); ctx.fillStyle = '#fff'; ctx.fillRect(-6, -1, 10, 2)
      ctx.restore()
    }
  }
  // 적 탄
  for (const b of g.eb) {
    const s = b.kind === 'shell' ? SPR.shell : b.r > 6.5 ? SPR.orbB : SPR.orb
    ctx.drawImage(s, b.x - s.width / 2, b.y - s.height / 2)
  }
}
function drawBeams(ctx, g, t) {
  const bx = g.boss ? g.boss.x - 60 : W
  for (const bm of g.beams) {
    if (bm.t < bm.warn) {
      const k = bm.t / bm.warn
      ctx.fillStyle = `rgba(255,60,80,${0.12 + 0.18 * Math.abs(Math.sin(t * 16))})`
      ctx.fillRect(0, bm.y - bm.h / 2, bx, bm.h)
      ctx.strokeStyle = 'rgba(255,90,110,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([12, 8])
      ctx.strokeRect(0, bm.y - bm.h / 2, bx, bm.h); ctx.setLineDash([])
      ctx.fillStyle = '#ff7a8a'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚠ 레이저 주의', bx * 0.5, bm.y + 6 - (1 - k) * 0)
    } else {
      const k = (bm.t - bm.warn) / bm.dur
      const hh = bm.h * (k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1)
      const gr = ctx.createLinearGradient(0, bm.y - hh / 2, 0, bm.y + hh / 2)
      gr.addColorStop(0, 'rgba(255,60,120,0)'); gr.addColorStop(0.3, '#ff5ab4'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(0.7, '#ff5ab4'); gr.addColorStop(1, 'rgba(255,60,120,0)')
      ctx.fillStyle = gr; ctx.fillRect(0, bm.y - hh / 2, bx, hh)
    }
  }
}
const ITEM_LOOK = { P: ['#ff5a4a', 'P'], B: ['#ffb347', 'B'], H: ['#ff6ab0', '♥'], M: ['#ffd23f', '★'] }
function drawItems(ctx, g, t) {
  for (const it of g.items) {
    let col, label
    if (it.type === 'W') { const w = ['vulcan', 'laser', 'missile'][it.w]; col = WEAPONS[w].color; label = ['V', 'L', 'H'][it.w] }
    else [col, label] = ITEM_LOOK[it.type]
    const blink = it.t > 11 && Math.floor(t * 10) % 2
    if (blink) continue
    ctx.save(); ctx.translate(it.x, it.y)
    if (it.type === 'M') { ctx.rotate(t * 3); ctx.fillStyle = col; ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - Math.PI / 2, r = k % 2 ? 5 : 11; k ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r) } ctx.fill() }
    else {
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-13, -11, 26, 22, 7); ctx.fill()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke()
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, 0, 6)
    }
    ctx.restore()
  }
}
function drawFxLayer(ctx) {
  for (const r of fx.rings) { const k = r.t / r.max; ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + k * 60, 0, TAU); ctx.stroke() }
  for (const p of fx.parts) {
    ctx.globalAlpha = 1 - p.t / p.max
    if (p.debris) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); ctx.restore() }
    else { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - p.t / p.max * 0.5), 0, TAU); ctx.fill() }
  }
  ctx.globalAlpha = 1
  for (const t of fx.texts) { ctx.globalAlpha = 1 - t.t / t.max; ctx.fillStyle = t.c; ctx.font = `bold ${t.size}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(t.text, t.x, t.y) }
  ctx.globalAlpha = 1
}

// ---------- HUD ----------
function drawHud(ctx, g, t, hi) {
  const p = g.player
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, 34)
  ctx.font = 'bold 16px monospace'; ctx.fillStyle = '#fff'
  ctx.fillText(`SCORE ${String(g.score).padStart(8, '0')}`, 12, 23)
  ctx.fillStyle = '#ffd23f'; ctx.fillText(`HI ${String(Math.max(hi, g.score)).padStart(8, '0')}`, 220, 23)
  // 하트
  for (let i = 0; i < p.maxHp; i++) { ctx.fillStyle = i < p.hp ? '#ff5a7a' : 'rgba(255,255,255,0.18)'; ctx.font = '18px sans-serif'; ctx.fillText('♥', 410 + i * 20, 24) }
  ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = '#9fe8ff'
  ctx.fillText(`✈×${Math.max(0, p.lives)}`, 520, 23)
  ctx.fillStyle = '#ffb347'; ctx.fillText(`💣×${p.bombs}`, 580, 23)
  // 무기 · 파워
  const w = WEAPONS[p.weapon]
  ctx.fillStyle = w.color; ctx.fillText(`${w.name}`, 650, 23)
  for (let i = 0; i < 4; i++) { ctx.fillStyle = i < p.power ? w.color : 'rgba(255,255,255,0.18)'; ctx.fillRect(705 + i * 16, 12, 12, 12) }
  ctx.fillStyle = '#ccd'; ctx.font = '12px sans-serif'; ctx.fillText(`STAGE ${g.stageIdx + 1}`, 784, 22)
  if (g.chain >= 3) { ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`${g.chain} CHAIN ×${g.mult().toFixed(1)}`, W - 12, 56) }
  // 보스 체력
  const b = g.boss
  if (b && (g.phase === 'boss' || g.phase === 'bossdown')) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(200, H - 26, W - 400, 14)
    const k = b.hp / b.maxHp
    ctx.fillStyle = k > 0.66 ? '#ff5ab4' : k > 0.33 ? '#ffb347' : '#ff3a3a'; ctx.fillRect(202, H - 24, (W - 404) * k, 10)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(g.stage.bossName, W / 2, H - 31)
  }
  // 단계별 큰 글씨
  ctx.textAlign = 'center'
  if (g.phase === 'intro') {
    const a = Math.min(1, g.phaseT * 2) * Math.min(1, (2.4 - g.phaseT) * 2)
    ctx.globalAlpha = Math.max(0, a)
    ctx.fillStyle = '#9fe8ff'; ctx.font = 'bold 22px sans-serif'; ctx.fillText(`STAGE ${g.stageIdx + 1}`, W / 2, H / 2 - 30)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 44px sans-serif'; ctx.fillText(g.stage.name, W / 2, H / 2 + 20)
    ctx.fillStyle = '#8fa0c0'; ctx.font = '16px sans-serif'; ctx.fillText(g.stage.en, W / 2, H / 2 + 48)
    ctx.globalAlpha = 1
  } else if (g.phase === 'warning') {
    const a = 0.5 + 0.5 * Math.sin(t * 10)
    ctx.fillStyle = `rgba(255,30,60,${0.12 * a})`; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = `rgba(255,60,80,${0.6 + 0.4 * a})`; ctx.fillRect(0, H / 2 - 42, W, 4); ctx.fillRect(0, H / 2 + 34, W, 4)
    ctx.fillStyle = '#ff4a5a'; ctx.font = 'bold 54px sans-serif'; ctx.fillText('WARNING', W / 2, H / 2 + 12)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(`거대 반응 접근 — ${g.stage.bossName}`, W / 2, H / 2 + 62)
  } else if (g.phase === 'clear') {
    ctx.fillStyle = 'rgba(0,10,30,0.6)'; ctx.fillRect(0, H / 2 - 100, W, 210)
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 44px sans-serif'; ctx.fillText('STAGE CLEAR!', W / 2, H / 2 - 30)
    ctx.fillStyle = '#fff'; ctx.font = '18px sans-serif'
    if (g.bonus) {
      ctx.fillText(`남은 하트 보너스  +${g.bonus.hp}     남은 폭탄 보너스  +${g.bonus.bomb}`, W / 2, H / 2 + 14)
      if (g.bonus.nomiss) { ctx.fillStyle = '#7dff7a'; ctx.font = 'bold 20px sans-serif'; ctx.fillText(`노 미스 보너스!  +${g.bonus.nomiss}`, W / 2, H / 2 + 46) }
      ctx.fillStyle = '#cfe0ff'; ctx.font = '16px sans-serif'
      const st = g.st
      ctx.fillText(`격파 ${st.kills} / ${st.spawned} (${Math.round((st.kills / Math.max(1, st.spawned)) * 100)}%)   ·   최대 체인 ${st.maxChain}   ·   스침 ${st.graze}   ·   피격 ${st.hits}`, W / 2, H / 2 + 76)
    }
  }
  if (!p.dead && p.hp === 1 && g.phase !== 'clear') { const a = 0.18 + 0.12 * Math.sin(t * 6); const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.65); vg.addColorStop(0, 'rgba(255,0,40,0)'); vg.addColorStop(1, `rgba(255,0,40,${a})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#ff8a9a'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('⚠ 하트 1칸! 조심하세요', W / 2, 60) }
  if (p.dead) { ctx.fillStyle = '#ff8a9a'; ctx.font = 'bold 22px sans-serif'; ctx.fillText(p.lives >= 0 ? '재출격 준비…' : '', W / 2, H / 2) }
}

// ---------- 전체 ----------
export function render(ctx, g, t, dt, hi) {
  updateFx(dt)
  ctx.save()
  if (fx.shake > 0) ctx.translate(rnd(-1, 1) * fx.shake * 10, rnd(-1, 1) * fx.shake * 10)
  drawBackground(ctx, g, t)
  drawItems(ctx, g, t)
  for (const e of g.enemies) drawEnemy(ctx, e, t)
  drawBoss(ctx, g, t)
  drawBeams(ctx, g, t)
  drawPlayer(ctx, g, t)
  drawBullets(ctx, g)
  drawFxLayer(ctx)
  ctx.restore()
  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${fx.flash * 0.6})`; ctx.fillRect(0, 0, W, H) }
  if (fx.bombT > 0) { const k = 1 - fx.bombT / 1.0; ctx.strokeStyle = `rgba(255,220,120,${1 - k})`; ctx.lineWidth = 30 * (1 - k) + 2; ctx.beginPath(); ctx.arc(g.player.x, g.player.y, k * 900, 0, TAU); ctx.stroke() }
  drawHud(ctx, g, t, hi)
}
// 메뉴 배경: 별만 흐른다
export function renderMenuBg(ctx, t) {
  const fake = { stage: STAGES[0], scroll: t * 120, phase: 'play', terrainK: 0 }
  drawBackground(ctx, fake, t)
  updateFx(1 / 60)
}
export { DIFFS }
