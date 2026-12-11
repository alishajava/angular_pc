// 레이스 화면 (f1-racing 의 주행 화면을 재사용: 카메라 · 입력 · HUD). 물리는 racesim.js.
import { buildTrack, pointAt, TRACKS } from './tracks.js'
import { drawCar, drawKart, speedOf, clamp, wrapA, KMH, VMAX, placeCar } from './car.js'
import { createRaceSim, stepRace, finalOrder, gridSlot } from './racesim.js'
import { unlockAudio, updateEngine, sfx, toggleMute, isMuted } from './sfx.js'

const fmt = (s) => {
  if (!isFinite(s)) return '--:--.---'
  const ms = Math.round(s * 1000)
  const m = Math.floor(ms / 60000)
  const sec = Math.floor((ms % 60000) / 1000)
  return `${m}:${String(sec).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}

export function createRaceView(canvas) {
  const ctx = canvas.getContext('2d')
  const W = canvas.width
  const H = canvas.height
  let race = null
  let cam = { x: 0, y: 0, a: 0, z: 0.7 }
  let particles = []
  let toasts = []
  let paused = false
  let running = false
  let onFinish = null
  let touchMode = false
  const keys = {}
  const touch = { left: false, right: false, gas: false, brake: false, boost: false }
  const touchIds = new Map()
  const mouse = { held: false, sx: 0, sy: 0, world: null, expire: 0, cur: null }
  const trackCache = {}

  function getTrack(i) {
    if (trackCache[i]) return trackCache[i]
    const tr = buildTrack(TRACKS[i])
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

  function updateCamera(dt) {
    const target = race.player && !(race.attract) ? race.player : race.order ? race.order[0] : race.cars[0]
    const sp = speedOf(target)
    const lead = 0.28 * race.cls
    const tx = target.x + target.vx * lead
    const ty = target.y + target.vy * lead
    cam.x += (tx - cam.x) * Math.min(1, dt * 7)
    cam.y += (ty - cam.y) * Math.min(1, dt * 7)
    cam.a += wrapA(target.a - cam.a) * Math.min(1, dt * 3.6)
    const tz = (0.82 - (sp / VMAX) * 0.38) * (race.setup.car === 'kart' ? 1.22 : 1) - (target.boostOn ? 0.07 : 0)
    cam.z += (tz - cam.z) * Math.min(1, dt * 1.6)
  }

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
      (race.setup.car === 'kart' ? drawKart : drawCar)(ctx, c, race.t)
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
    text(`LAP ${lapNow} / ${race.laps}`, 22, 34, 17, '#ffd23f')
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
    text(String(Math.round(sp * KMH * race.setup.disp)), 120, H - 38, 50, '#fff', 'right')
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

  function recover(c) {
    const tr = race.tr
    const prog = c.prog
    const f = c.fidx
    placeCar(c, tr, f, 0)
    c.prog = prog
    c.lastF = f
    toast('코스로 복귀', '#9fd', 1.2)
  }

  function toast(text, color = '#fff', dur = 2.4) {
    toasts.push({ text, color, t: dur, max: dur })
    if (toasts.length > 3) toasts.shift()
  }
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

  // ---------- 이벤트 → 소리 · 알림 ----------
  function onSimEvent(type, d) {
    if (type === 'light') sfx.light()
    else if (type === 'go') { sfx.go(); toast('GO!', '#7CFC7C', 1.4) }
    else if (type === 'pad') { sfx.pad(); toast('부스터 패드!  게이지 +40%', '#7ee8ff', 1.4) }
    else if (type === 'boost') sfx.boost()
    else if (type === 'best') {
      if (d.c.isPlayer) { toast(`최고 랩! ${fmt(d.lt)}`, '#d28bff', 2.8); sfx.best() } else toast(`최고 랩 ${d.c.name}  ${fmt(d.lt)}`, '#d28bff', 2)
    } else if (type === 'lap') { toast(`랩 ${d.li}  ${fmt(d.lt)}`, '#fff', 2); sfx.lap() }
    else if (type === 'finish') { sfx.finish(); toast(d.finishRank === 1 ? '우승!! 🏆' : `${d.finishRank}위로 완주!`, '#ffd23f', 3) }
    else if (type === 'car') { race.events = race.events || []; race.events.push(d) }
  }
  function processCarEvents() {
    if (!race.events) return
    for (const { c, ev } of race.events) {
      c.events = [ev]
      handleCarEvents(c)
    }
    race.events.length = 0
  }

  // ---------- 진행 ----------
  function start(setup, cb, opts = {}) {
    const tr = getTrack(setup.track)
    race = createRaceSim(setup, tr, opts)
    race.shake = 0
    race.attract = false
    race.onEvent = onSimEvent
    race.events = []
    const f = race.player
    cam = { x: f.x, y: f.y, a: f.a, z: 0.7 }
    particles = []
    toasts = []
    paused = false
    running = true
    onFinish = cb
    mouse.held = false; mouse.world = null
    for (const k in keys) keys[k] = false
  }
  function stop() { running = false; paused = false; updateEngine(0.2, 0, 0, false) }
  function finish(forfeit) {
    let order = finalOrder(race)
    const p = race.player
    if (forfeit) order = [...order.filter((c) => c !== p), p] // 기권하면 맨 뒤
    const rank = forfeit ? 8 : order.indexOf(p) + 1
    running = false
    updateEngine(0.2, 0, 0, false)
    if (onFinish) onFinish({ rank, forfeit: !!forfeit, best: p.best, fastest: race.fastest, order: order.map((c, i) => ({ name: c.name, you: c.isPlayer, t: c.finished ? c.finishT : null, best: c.best, rank: i + 1, main: !!c.main })) })
  }

  function step(dt) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 90)))
    for (let i = 0; i < steps; i++) {
      stepRace(race, dt / steps, playerControl)
      processCarEvents()
    }
    // 입자 · 토스트
    for (const c of race.cars) {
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
    if (race.done) finish(false)
  }

  let last = performance.now()
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!running || !race) { requestAnimationFrame(frame); return }
    if (!paused) { step(dt); updateCamera(dt) }
    if (!running) { requestAnimationFrame(frame); return }
    drawWorld()
    drawHUD()
    if (paused) drawPause()
    const pl = race.player
    if (pl && !paused) {
      const sp = speedOf(pl)
      const stp = VMAX / 7
      const gear = Math.min(7, Math.floor(sp / stp) + 1)
      updateEngine(0.3 + 0.7 * clamp((sp - (gear - 1) * stp) / stp, 0, 1) * (sp > 5 ? 1 : 0.2), pl.thr, clamp(pl.slide - 0.3, 0, 1), true)
    } else updateEngine(0.2, 0, 0, false)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  function drawPause() {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillRect(0, 0, W, H)
    text('일시정지', W / 2, 230, 44, '#fff', 'center')
    text('Enter / 클릭  계속하기', W / 2, 290, 20, '#cfd6e4', 'center', 'normal')
    text('Q  기권 (이 레이스를 포기해요 → 실패 처리)', W / 2, 330, 18, '#ff9a8a', 'center', 'normal')
  }

  // ---------- 입력 ----------
  window.addEventListener('keydown', (e) => {
    if (!running) return
    unlockAudio()
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
    keys[e.code] = true
    if (e.repeat) return
    if (e.code === 'KeyM') { toggleMute(); toast(isMuted() ? '소리 끔' : '소리 켬', '#bbb', 1.2) }
    if (e.code === 'KeyP' || e.code === 'Escape') paused = !paused
    else if (paused) {
      if (e.code === 'Enter') paused = false
      if (e.code === 'KeyQ') finish(true)
    } else if (e.code === 'KeyR' && race.player && race.go) recover(race.player)
  })
  window.addEventListener('keyup', (e) => { keys[e.code] = false })
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (running) paused = true })
  canvas.addEventListener('pointerdown', (e) => {
    if (!running) return
    unlockAudio()
    if (e.pointerType === 'touch') touchMode = true
    const p = toCanvas(e)
    if (paused) { paused = false; return }
    if (p.x > W - 62 && p.y > H - 56) { paused = true; return }
    const b = hitBtn(p)
    if (b && touchMode) { touchIds.set(e.pointerId, b); touch[b] = true; canvas.setPointerCapture(e.pointerId) } else if (race.player && race.go) {
      mouse.held = true; mouse.sx = p.x; mouse.sy = p.y; mouse.pid = e.pointerId
      canvas.setPointerCapture(e.pointerId)
    }
  })
  function releasePointer(e) {
    const b = touchIds.get(e.pointerId)
    if (b) { touch[b] = false; touchIds.delete(e.pointerId) }
  }
  canvas.addEventListener('pointermove', (e) => { if (mouse.held && e.pointerId === mouse.pid) { const p = toCanvas(e); mouse.sx = p.x; mouse.sy = p.y } })
  canvas.addEventListener('pointerup', (e) => {
    if (mouse.held && e.pointerId === mouse.pid) { mouse.held = false; mouse.world = mouse.cur; mouse.expire = race ? race.t + 4 : 0 }
    releasePointer(e)
  })
  canvas.addEventListener('pointercancel', releasePointer)

  return { start, stop, get running() { return running }, get paused() { return paused }, get race() { return race }, setPaused(v) { paused = v }, fmt }
}
