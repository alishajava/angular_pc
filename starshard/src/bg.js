// 중세 판타지 배경: 하늘·달·구름 / 먼 산과 성 / 숲과 마을 / 가까운 숲과 성벽 / 돌길 / 앞쪽 소품
// 먼 풍경은 한 번만 오프스크린 캔버스에 그려 두고 시차(parallax)로 이어 붙인다.
const TW = 1800 // 풍경 한 장의 가로 폭 (월드 단위)
const RES = 1.2

function rng(seed) {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function mk(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * RES)
  c.height = Math.round(h * RES)
  const g = c.getContext('2d')
  g.scale(RES, RES)
  return { c, g, w, h }
}
const wave = (x, parts) => parts.reduce((a, [k, amp, ph]) => a + amp * Math.sin((6.2832 * k * x) / TW + ph), 0)
const wrap = (x, fn) => { fn(x); fn(x - TW); fn(x + TW) }

function pine(g, x, y, h, col, col2) {
  const w = h * 0.38
  g.fillStyle = col
  g.fillRect(x - h * 0.03, y - h * 0.12, h * 0.06, h * 0.12)
  for (let i = 0; i < 4; i++) {
    const ty = y - h * 0.1 - i * h * 0.22
    const ww = w * (1 - i * 0.2)
    g.fillStyle = i % 2 ? col2 || col : col
    g.beginPath(); g.moveTo(x, ty - h * 0.34); g.lineTo(x + ww, ty); g.lineTo(x - ww, ty); g.closePath(); g.fill()
  }
}
function castle(g, x, y, s, col, lit = '#ffd27a') {
  const R = (dx, dy, w, h) => g.fillRect(x + dx * s, y + dy * s, w * s, h * s)
  g.fillStyle = col
  R(-70, -72, 140, 72)
  for (let i = 0; i < 6; i++) R(-70 + i * 25, -84, 14, 12)
  for (const [tx, th, tw] of [[-100, 118, 34], [66, 140, 34], [-17, 168, 34]]) {
    R(tx, -th, tw, th)
    for (let i = 0; i < 3; i++) R(tx + i * (tw / 3) + 1, -th - 9, tw / 3 - 3, 10)
    g.beginPath(); g.moveTo(x + (tx - 4) * s, y - (th + 9) * s); g.lineTo(x + (tx + tw / 2) * s, y - (th + 58) * s); g.lineTo(x + (tx + tw + 4) * s, y - (th + 9) * s); g.closePath(); g.fill()
    g.strokeStyle = col; g.lineWidth = 2 * s
    g.beginPath(); g.moveTo(x + (tx + tw / 2) * s, y - (th + 58) * s); g.lineTo(x + (tx + tw / 2) * s, y - (th + 80) * s); g.stroke()
    g.beginPath(); g.moveTo(x + (tx + tw / 2) * s, y - (th + 80) * s); g.lineTo(x + (tx + tw / 2 + 16) * s, y - (th + 73) * s); g.lineTo(x + (tx + tw / 2) * s, y - (th + 66) * s); g.fill()
  }
  g.fillStyle = lit
  for (const [wx, wy] of [[-90, 90], [-90, 60], [76, 110], [76, 70], [-7, 140], [-7, 100], [-40, 40], [20, 40], [50, 40]]) R(wx, -wy, 6, 10)
  g.beginPath(); g.moveTo(x - 12 * s, y); g.lineTo(x - 12 * s, y - 24 * s); g.quadraticCurveTo(x, y - 40 * s, x + 12 * s, y - 24 * s); g.lineTo(x + 12 * s, y); g.fill() // 성문 불빛
}
function house(g, x, y, w, h, wall, roof) {
  g.fillStyle = wall; g.fillRect(x, y - h, w, h)
  g.fillStyle = roof
  g.beginPath(); g.moveTo(x - w * 0.12, y - h); g.lineTo(x + w / 2, y - h - w * 0.55); g.lineTo(x + w * 1.12, y - h); g.closePath(); g.fill()
  g.fillStyle = '#ffd27a'; g.fillRect(x + w * 0.18, y - h * 0.65, w * 0.2, h * 0.25); g.fillRect(x + w * 0.62, y - h * 0.65, w * 0.2, h * 0.25)
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5
  g.beginPath(); g.moveTo(x, y - h * 0.5); g.lineTo(x + w, y - h * 0.5); g.moveTo(x + w / 2, y - h); g.lineTo(x + w / 2, y); g.stroke()
  g.fillStyle = 'rgba(30,24,40,0.9)'; g.fillRect(x + w * 0.42, y - h * 0.4, w * 0.16, h * 0.4)
}
function windmill(g, x, y, s, col) {
  g.fillStyle = col
  g.beginPath(); g.moveTo(x - 22 * s, y); g.lineTo(x - 12 * s, y - 90 * s); g.lineTo(x + 12 * s, y - 90 * s); g.lineTo(x + 22 * s, y); g.closePath(); g.fill()
  g.beginPath(); g.moveTo(x - 16 * s, y - 90 * s); g.lineTo(x, y - 112 * s); g.lineTo(x + 16 * s, y - 90 * s); g.closePath(); g.fill()
  g.save(); g.translate(x, y - 84 * s); g.rotate(0.4)
  for (let i = 0; i < 4; i++) { g.rotate(1.5708); g.fillRect(-2 * s, -4 * s, 4 * s, -66 * s); g.fillRect(2 * s, -66 * s, 16 * s, 40 * s) }
  g.restore()
}
function tower(g, x, y, w, h, col, lit) {
  g.fillStyle = col
  g.fillRect(x, y - h, w, h)
  g.fillRect(x - 6, y - h - 4, w + 12, 8)
  for (let i = 0; i < 4; i++) g.fillRect(x - 6 + i * ((w + 12) / 4) + 1, y - h - 14, (w + 12) / 4 - 4, 12)
  g.fillStyle = lit; g.fillRect(x + w * 0.4, y - h * 0.7, w * 0.2, h * 0.14); g.fillRect(x + w * 0.4, y - h * 0.4, w * 0.2, h * 0.14)
}

let layers = null
function build() {
  const L = {}
  // 먼 산 + 성
  {
    const FH = 460
    const o = mk(TW, FH); const g = o.g
    const far = [[2, 52, 0.4], [5, 26, 1.9], [9, 12, 0.7], [14, 6, 2.4]]
    const near = [[3, 58, 1.2], [6, 30, 0.2], [11, 12, 2.8], [17, 5, 1.1]]
    const fy = (x) => FH - 190 - wave(x, far)
    const ny = (x) => FH - 120 - wave(x, near)
    for (const [fn, col1, col2, snow] of [[fy, '#4a3f86', '#6e4f94', 0.35], [ny, '#2e2c66', '#46386f', 0.18]]) {
      const gr = g.createLinearGradient(0, FH - 330, 0, FH)
      gr.addColorStop(0, col1); gr.addColorStop(1, col2)
      g.fillStyle = gr
      g.beginPath(); g.moveTo(0, FH)
      for (let x = 0; x <= TW; x += 6) g.lineTo(x, fn(x))
      g.lineTo(TW, FH); g.closePath(); g.fill()
      g.save(); g.beginPath(); g.rect(0, 0, TW, FH - 250); g.clip()
      g.fillStyle = `rgba(235,230,255,${snow})`
      g.beginPath(); g.moveTo(0, FH)
      for (let x = 0; x <= TW; x += 6) g.lineTo(x, fn(x))
      g.lineTo(TW, FH); g.closePath(); g.fill()
      g.restore()
    }
    castle(g, 430, ny(430) + 6, 0.85, '#1e1a46')
    castle(g, 1290, fy(1290) + 8, 0.6, '#2c2560')
    L.far = o
  }
  // 숲 + 마을
  {
    const MH = 330
    const o = mk(TW, MH); const g = o.g
    const hy = (x) => MH - 78 - wave(x, [[3, 22, 0.8], [7, 11, 2.1], [12, 5, 0.3]])
    g.fillStyle = '#1a2650'
    g.beginPath(); g.moveTo(0, MH)
    for (let x = 0; x <= TW; x += 6) g.lineTo(x, hy(x))
    g.lineTo(TW, MH); g.closePath(); g.fill()
    const r = rng(11)
    for (let i = 0; i < 46; i++) { const x = r() * TW, h = 55 + r() * 60; wrap(x, (xx) => pine(g, xx, hy(((xx % TW) + TW) % TW) + 8, h, '#142048', '#18264f')) }
    wrap(1180, (x) => windmill(g, x, hy(((x % TW) + TW) % TW) + 4, 0.9, '#1a2447'))
    for (const [x, w, h] of [[640, 46, 34], [706, 38, 28], [766, 52, 40], [1500, 44, 32], [1560, 40, 36], [250, 42, 30]]) house(g, x, hy(x + w / 2) + 6, w, h, '#222a52', '#33284e')
    L.mid = o
  }
  // 가까운 숲과 성벽
  {
    const NH = 270
    const o = mk(TW, NH); const g = o.g
    const r = rng(23)
    // 성벽
    for (const [x0, len] of [[300, 360], [1250, 300]]) {
      g.fillStyle = '#181e3e'; g.fillRect(x0, NH - 78, len, 78)
      for (let i = 0; i < len / 26; i++) g.fillRect(x0 + i * 26 + 2, NH - 92, 14, 16)
      g.fillStyle = 'rgba(255,255,255,0.05)'
      for (let i = 0; i < len / 52; i++) for (let j = 0; j < 3; j++) g.fillRect(x0 + i * 52 + (j % 2) * 26, NH - 70 + j * 22, 24, 2)
      tower(g, x0 - 10, NH, 38, 150, '#161b38', '#ffcf6a')
      tower(g, x0 + len - 28, NH, 38, 150, '#161b38', '#ffcf6a')
    }
    // 현수 깃발
    for (const x of [380, 560, 1320]) {
      g.fillStyle = '#6a1f3a'; g.beginPath(); g.moveTo(x, NH - 76); g.lineTo(x + 26, NH - 76); g.lineTo(x + 26, NH - 36); g.lineTo(x + 13, NH - 46); g.lineTo(x, NH - 36); g.closePath(); g.fill()
      g.fillStyle = '#d8b04a'; g.fillRect(x + 9, NH - 68, 8, 8)
    }
    for (let i = 0; i < 26; i++) { const x = r() * TW, h = 90 + r() * 90; wrap(x, (xx) => pine(g, xx, NH + 6, h, '#0d1430', '#101838')) }
    const fog = g.createLinearGradient(0, NH - 120, 0, NH)
    fog.addColorStop(0, 'rgba(170,110,150,0)'); fog.addColorStop(1, 'rgba(190,120,140,0.28)')
    g.fillStyle = fog; g.fillRect(0, NH - 120, TW, 120)
    L.near = o
  }
  // 땅(돌길)
  {
    const GW = 960, GH = 150
    const o = mk(GW, GH); const g = o.g
    const r = rng(5)
    const Y0 = 12 // 땅 표면(월드 y=0)이 타일 안에서 놓이는 위치
    // 흙
    const dirt = g.createLinearGradient(0, Y0, 0, GH)
    dirt.addColorStop(0, '#5a4630'); dirt.addColorStop(1, '#2a1f18')
    g.fillStyle = dirt; g.fillRect(0, Y0, GW, GH - Y0)
    // 돌길(걸어 다니는 면)
    const cw = 64, ch = 20
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < GW / cw; i++) {
        const x = i * cw + (row % 2 ? cw / 2 : 0) - (row % 2 ? 0 : 0)
        const sh = 90 + Math.floor(r() * 36)
        g.fillStyle = `rgb(${sh + 8},${sh + 4},${sh + 16})`
        const rx = ((x % GW) + GW) % GW
        const draw = (xx) => { g.beginPath(); g.roundRect(xx + 1, Y0 + row * ch + 1, cw - 2, ch - 2, 4); g.fill(); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(xx + 4, Y0 + row * ch + 2, cw - 10, 2) }
        draw(rx); if (rx + cw > GW) draw(rx - GW)
        g.fillStyle = `rgb(${sh + 8},${sh + 4},${sh + 16})`
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, Y0 + 3 * ch, GW, 6)
    // 풀 가장자리
    g.fillStyle = '#2d5a2c'; g.fillRect(0, 0, GW, Y0)
    for (let i = 0; i < 150; i++) {
      const x = r() * GW, h = 5 + r() * 9
      g.fillStyle = r() > 0.5 ? '#3d7a34' : '#4c9040'
      const d = (xx) => { g.beginPath(); g.moveTo(xx - 2, Y0 + 2); g.lineTo(xx + (r() - 0.5) * 5, Y0 - h); g.lineTo(xx + 2, Y0 + 2); g.fill() }
      d(x); if (x < 6) d(x + GW)
    }
    L.ground = o
  }
  return L
}

const STAR = Array.from({ length: 110 }, (_, i) => { const r = rng(i * 7 + 3); return { x: r(), y: r() * 0.6, s: r() * 1.6 + 0.4, p: r() * 6 } })
const CLOUD = Array.from({ length: 7 }, (_, i) => { const r = rng(i * 13 + 1); return { x: r(), y: 0.12 + r() * 0.32, w: 160 + r() * 220, sp: 4 + r() * 6 } })

function tile(ctx, o, camX, f, W, scale, baseY, yOff = 0) {
  const tw = o.w * scale
  const start = -(((camX * f * scale) % tw) + tw) % tw - tw * 0
  let x = -(((camX * f * scale) % tw) + tw) % tw
  const y = baseY - (o.h - yOff) * scale
  for (; x < W; x += tw) ctx.drawImage(o.c, x, y, tw + 1, o.h * scale)
  return start
}

export function drawBackground(ctx, W, H, scale, camX, groundY, t) {
  if (!layers) layers = build()
  // 하늘
  const sky = ctx.createLinearGradient(0, 0, 0, groundY)
  sky.addColorStop(0, '#0a0e2c'); sky.addColorStop(0.4, '#262466'); sky.addColorStop(0.72, '#7a4a80'); sky.addColorStop(1, '#e89a70')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, groundY + 2)
  // 별
  for (const s of STAR) {
    const x = (((s.x * W - camX * 0.02 * scale) % W) + W) % W
    ctx.globalAlpha = (0.35 + 0.4 * Math.sin(t * 1.5 + s.p)) * (1 - s.y * 0.9)
    ctx.fillStyle = '#e8eeff'
    ctx.fillRect(x, s.y * groundY, s.s, s.s)
  }
  ctx.globalAlpha = 1
  // 달
  const mx = W * 0.78 - camX * 0.01 * scale, my = groundY * 0.24, mr = 40 * scale
  const mg = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.2)
  mg.addColorStop(0, 'rgba(255,240,200,0.45)'); mg.addColorStop(1, 'rgba(255,240,200,0)')
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr * 3.2, 0, 6.283); ctx.fill()
  ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.283); ctx.fill()
  ctx.fillStyle = 'rgba(200,180,140,0.35)'
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.4, 0.12]]) { ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, 6.283); ctx.fill() }
  // 구름
  ctx.fillStyle = 'rgba(70,50,110,0.55)'
  for (const c of CLOUD) {
    const span = W + c.w * scale * 2
    const x = ((((c.x * span + t * c.sp * scale - camX * 0.05 * scale) % span) + span) % span) - c.w * scale
    const y = c.y * groundY
    ctx.beginPath(); ctx.ellipse(x, y, c.w * scale * 0.5, 14 * scale, 0, 0, 6.283); ctx.ellipse(x - c.w * scale * 0.2, y - 8 * scale, c.w * scale * 0.28, 12 * scale, 0, 0, 6.283); ctx.ellipse(x + c.w * scale * 0.18, y - 6 * scale, c.w * scale * 0.24, 10 * scale, 0, 0, 6.283); ctx.fill()
  }
  // 하늘을 나는 용 실루엣
  {
    const span = W + 400
    const dx = ((t * 26) % span) - 200
    const dy = groundY * 0.3 + Math.sin(t * 0.7) * 14
    ctx.save(); ctx.translate(dx, dy); ctx.scale(scale * 0.9, scale * 0.9); ctx.fillStyle = 'rgba(20,14,40,0.75)'
    const fl = Math.sin(t * 5) * 8
    ctx.beginPath(); ctx.ellipse(0, 0, 18, 6, 0, 0, 6.283); ctx.fill()
    ctx.beginPath(); ctx.moveTo(-4, -2); ctx.quadraticCurveTo(-8, -24 - fl, -26, -26 - fl); ctx.quadraticCurveTo(-14, -12, -14, 0); ctx.fill()
    ctx.beginPath(); ctx.moveTo(14, -2); ctx.lineTo(28, -6); ctx.lineTo(18, 3); ctx.fill()
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-30, 8, -38, 2); ctx.lineTo(-18, 3); ctx.fill()
    ctx.restore()
  }
  // 풍경 레이어
  tile(ctx, layers.far, camX, 0.1, W, scale, groundY + 4)
  tile(ctx, layers.mid, camX, 0.28, W, scale, groundY + 4)
  tile(ctx, layers.near, camX, 0.55, W, scale, groundY + 8)
  // 땅
  const gt = layers.ground
  const dirt = ctx.createLinearGradient(0, groundY, 0, H)
  dirt.addColorStop(0, '#5a4630'); dirt.addColorStop(1, '#1e1610')
  ctx.fillStyle = dirt
  ctx.fillRect(0, groundY, W, H - groundY)
  const gtw = gt.w * scale
  let gx = -(((camX * scale) % gtw) + gtw) % gtw
  for (; gx < W; gx += gtw) ctx.drawImage(gt.c, gx, groundY - 12 * scale, gtw + 1, gt.h * scale)
}

// ---- 앞쪽 소품(월드 좌표, 땅 위에 서 있음) ----
const CELL = 280
function propKind(i) {
  const r = rng(i * 977 + 13)
  const v = r()
  if (v < 0.3) return { k: 'none' }
  if (v < 0.45) return { k: 'torch', x: r() * 100 }
  if (v < 0.58) return { k: 'barrel', x: r() * 150 }
  if (v < 0.7) return { k: 'fence', x: r() * 100 }
  if (v < 0.78) return { k: 'sign', x: r() * 150 }
  if (v < 0.86) return { k: 'grave', x: r() * 150 }
  if (v < 0.93) return { k: 'hay', x: r() * 150 }
  return { k: 'banner', x: r() * 120 }
}
function drawProp(ctx, p, x0, t, glows) {
  const x = x0 + p.x
  ctx.save(); ctx.translate(x, 0)
  switch (p.k) {
    case 'torch': {
      ctx.fillStyle = '#3a2a1e'; ctx.fillRect(-3, -64, 6, 66)
      ctx.fillStyle = '#6a4a2a'; ctx.fillRect(-7, -70, 14, 8)
      const fl = Math.sin(t * 11 + x) * 2
      ctx.fillStyle = '#ff9a2a'; ctx.beginPath(); ctx.moveTo(-6, -70); ctx.quadraticCurveTo(-8, -82, 0, -92 + fl); ctx.quadraticCurveTo(8, -82, 6, -70); ctx.fill()
      ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.moveTo(-3, -70); ctx.quadraticCurveTo(-4, -78, 0, -84 + fl); ctx.quadraticCurveTo(4, -78, 3, -70); ctx.fill()
      glows.push([x, -78])
      break
    }
    case 'barrel': {
      for (const [dx, s] of [[0, 1], [24, 0.8]]) {
        ctx.fillStyle = '#6a4424'; ctx.beginPath(); ctx.roundRect(dx - 12 * s, -30 * s, 24 * s, 32 * s, 6); ctx.fill()
        ctx.fillStyle = '#2a2a32'; ctx.fillRect(dx - 12 * s, -22 * s, 24 * s, 3); ctx.fillRect(dx - 12 * s, -8 * s, 24 * s, 3)
      }
      break
    }
    case 'fence': {
      ctx.fillStyle = '#5a4026'
      for (let i = 0; i < 5; i++) { ctx.fillRect(i * 20 - 3, -34, 6, 36); ctx.beginPath(); ctx.moveTo(i * 20 - 3, -34); ctx.lineTo(i * 20, -40); ctx.lineTo(i * 20 + 3, -34); ctx.fill() }
      ctx.fillRect(-3, -26, 84, 4); ctx.fillRect(-3, -14, 84, 4)
      break
    }
    case 'sign': {
      ctx.fillStyle = '#4a3220'; ctx.fillRect(-3, -52, 6, 54)
      ctx.fillStyle = '#7a5a34'; ctx.beginPath(); ctx.moveTo(-26, -50); ctx.lineTo(18, -50); ctx.lineTo(28, -42); ctx.lineTo(18, -34); ctx.lineTo(-26, -34); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-18, -45, 28, 3); ctx.fillRect(-18, -39, 20, 3)
      break
    }
    case 'grave': {
      ctx.fillStyle = '#6a6a78'
      ctx.beginPath(); ctx.moveTo(-14, 2); ctx.lineTo(-14, -26); ctx.quadraticCurveTo(0, -42, 14, -26); ctx.lineTo(14, 2); ctx.fill()
      ctx.fillStyle = '#4a4a58'; ctx.fillRect(-2, -30, 4, 16); ctx.fillRect(-7, -25, 14, 4)
      ctx.fillStyle = '#2f5a2c'; ctx.beginPath(); ctx.ellipse(0, 2, 22, 5, 0, 0, 6.283); ctx.fill()
      break
    }
    case 'hay': {
      ctx.fillStyle = '#b89a3a'; ctx.beginPath(); ctx.ellipse(0, -16, 26, 18, 0, 0, 6.283); ctx.fill()
      ctx.strokeStyle = '#8a7020'; ctx.lineWidth = 2
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 9, -30); ctx.lineTo(i * 9 + 3, 0); ctx.stroke() }
      break
    }
    case 'banner': {
      ctx.fillStyle = '#4a3220'; ctx.fillRect(-2, -110, 4, 112); ctx.fillRect(-20, -110, 40, 4)
      const sw = Math.sin(t * 2 + x) * 3
      ctx.fillStyle = '#8a1f3a'; ctx.beginPath(); ctx.moveTo(-16, -106); ctx.lineTo(16, -106); ctx.lineTo(16 + sw, -56); ctx.lineTo(0, -66); ctx.lineTo(-16 + sw, -56); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#e0b84a'; ctx.beginPath(); ctx.arc(0, -90, 6, 0, 6.283); ctx.fill()
      break
    }
    default:
  }
  ctx.restore()
}
export function drawProps(ctx, W, scale, camX, groundY, t) {
  const half = W / 2 / scale + 80
  const i0 = Math.floor((camX - half) / CELL), i1 = Math.floor((camX + half) / CELL)
  const glows = []
  ctx.save()
  ctx.translate(W / 2 - camX * scale, groundY)
  ctx.scale(scale, scale)
  for (let i = i0; i <= i1; i++) { const p = propKind(i); if (p.k !== 'none') drawProp(ctx, p, i * CELL, t, glows) }
  // 횃불 불빛
  ctx.globalCompositeOperation = 'lighter'
  for (const [x, y] of glows) {
    const r = 120 + Math.sin(t * 9 + x) * 8
    const g = ctx.createRadialGradient(x, y, 4, x, y, r)
    g.addColorStop(0, 'rgba(255,170,60,0.38)'); g.addColorStop(1, 'rgba(255,120,30,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill()
  }
  ctx.restore()
}
