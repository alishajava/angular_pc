// 그리기: 뼈대(관절 각도)로 포즈를 잡는 캐릭터, 무대 배경, 효과, HUD.
import { altChar } from './chars.js'
import { W, H, GROUND } from './sim.js'

const TAU = Math.PI * 2
const L = { thigh: 44, shin: 44, torso: 58, ua: 32, fa: 30 }

// 포즈: 각도는 '바로 아래'에서 앞쪽(바라보는 방향)으로 돌린 라디안. fa/ba = 앞팔/뒷팔 [위팔, 아래팔], fl/bl = 앞다리/뒷다리 [허벅지, 정강이]
const P = {
  idle: { lean: 0.1, fa: [0.75, 2.35], ba: [0.45, 2.15], fl: [0.38, -0.02], bl: [-0.32, -0.12] },
  crouch: { lean: 0.28, fa: [0.9, 2.4], ba: [0.6, 2.2], fl: [1.15, -0.35], bl: [0.55, -0.95] },
  jump: { lean: 0.05, fa: [0.9, 2.5], ba: [0.4, 2.0], fl: [1.5, -0.3], bl: [0.9, -0.9], hy: 68 },
  jab: { lean: 0.22, fa: [1.6, 1.58], ba: [0.5, 2.2], fl: [0.5, 0], bl: [-0.42, -0.15] },
  kick: { lean: -0.28, fa: [0.6, 2.0], ba: [0.2, 1.4], fl: [1.85, 1.62], bl: [-0.05, -0.05] },
  cjab: { lean: 0.3, fa: [1.55, 1.6], ba: [0.6, 2.2], fl: [1.15, -0.35], bl: [0.55, -0.95] },
  sweep: { lean: 0.55, fa: [0.3, 0.5], ba: [-0.2, 0.6], fl: [1.52, 1.54], bl: [0.75, -1.2], hy: 40 },
  jpunch: { lean: 0.25, fa: [1.15, 1.2], ba: [0.4, 2.0], fl: [1.4, -0.4], bl: [0.8, -1.0], hy: 68 },
  jkick: { lean: -0.12, fa: [0.8, 2.2], ba: [0.2, 1.6], fl: [1.0, 1.0], bl: [1.5, -0.7], hy: 68 },
  throw: { lean: 0.3, fa: [1.4, 1.7], ba: [1.2, 1.6], fl: [0.5, 0], bl: [-0.4, -0.1] },
  push: { lean: 0.25, fa: [1.55, 1.55], ba: [1.45, 1.5], fl: [0.62, 0.05], bl: [-0.58, -0.2] },
  spin: { lean: -0.2, fa: [1.3, 1.5], ba: [1.0, 1.9], fl: [1.72, 1.62], bl: [0.1, -0.2], dy: -14 },
  uppercut: { lean: 0.05, fa: [3.0, 3.1], ba: [0.5, 1.0], fl: [0.9, -0.4], bl: [0.3, -0.8] },
  rushB: { lean: 0.22, fa: [0.6, 2.2], ba: [1.62, 1.6], fl: [0.55, 0], bl: [-0.45, -0.15] },
  throwstar: { lean: 0.15, fa: [2.1, 1.6], ba: [0.5, 1.9], fl: [0.5, 0], bl: [-0.4, -0.1] },
  dashslash: { lean: 0.65, fa: [1.7, 1.65], ba: [-0.4, 0.2], fl: [0.9, 0.3], bl: [-0.9, -0.4], hy: 70 },
  flipkick: { lean: -0.3, fa: [0.5, 1.4], ba: [0.2, 1.0], fl: [2.4, 2.3], bl: [0.6, -0.6] },
  grab: { lean: 0.35, fa: [1.45, 1.3], ba: [1.35, 1.25], fl: [0.6, 0], bl: [-0.5, -0.2] },
  tackle: { lean: 0.75, fa: [0.5, 1.0], ba: [0.2, 0.6], fl: [0.9, 0.2], bl: [-0.8, -0.4], hy: 74 },
  headbutt: { lean: -0.2, fa: [0.2, 0.3], ba: [-0.1, 0.2], fl: [0.7, -0.5], bl: [0.3, -0.9] },
  slamUp: { lean: -0.12, fa: [3.0, 3.0], ba: [2.9, 2.95], fl: [0.4, 0], bl: [-0.4, -0.1] },
  slam: { lean: 0.65, fa: [1.0, 0.9], ba: [0.9, 0.8], fl: [1.2, -0.3], bl: [0.5, -1.0] },
  staffswing: { lean: 0.25, fa: [1.5, 1.5], ba: [1.2, 1.4], fl: [0.55, 0], bl: [-0.45, -0.15] },
  staffB: { lean: 0.1, fa: [1.95, 1.85], ba: [1.4, 1.7], fl: [0.55, 0], bl: [-0.45, -0.15] },
  hit: { lean: -0.45, fa: [0.2, 0.7], ba: [-0.4, 0.3], fl: [0.25, -0.1], bl: [-0.45, -0.2], head: -0.3 },
  chit: { lean: -0.15, fa: [0.3, 0.8], ba: [-0.2, 0.4], fl: [1.15, -0.35], bl: [0.55, -0.95], head: -0.3 },
  block: { lean: -0.05, fa: [1.1, 2.7], ba: [0.9, 2.6], fl: [0.35, 0], bl: [-0.4, -0.15] },
  cblock: { lean: 0.15, fa: [1.1, 2.7], ba: [0.9, 2.6], fl: [1.15, -0.35], bl: [0.55, -0.95] },
  win: { lean: 0, fa: [3.05, 3.1], ba: [0.3, 0.5], fl: [0.15, 0], bl: [-0.15, 0] },
  fall: { lean: -0.6, fa: [2.0, 2.4], ba: [1.6, 2.0], fl: [1.0, 0.6], bl: [0.6, 0.2], hy: 80 },
  run: { lean: 0.55, fa: [0.4, 1.6], ba: [-0.6, 0.9], fl: [1.0, 0.2], bl: [-0.7, -0.9], hy: 78 },
  backstep: { lean: -0.35, fa: [1.0, 2.6], ba: [0.7, 2.4], fl: [0.6, 0.1], bl: [-0.2, -0.6], dy: -10 },
  lie: { lean: 0, fa: [0.5, 0.8], ba: [0.25, 0.5], fl: [0.08, 0.06], bl: [-0.04, 0], hy: 88 },
  stance: { lean: -0.1, fa: [1.3, 2.9], ba: [1.0, 2.5], fl: [0.55, 0.05], bl: [-0.5, -0.25], dy: 6 }, // 반격 자세: 두 손을 앞에 세운다
  axe: { lean: -0.35, fa: [0.9, 1.6], ba: [0.3, 1.2], fl: [2.7, 2.6], bl: [-0.1, -0.1], dy: -18 }, // 내려찍기: 발을 머리 위로
  slide: { lean: 0.9, fa: [0.6, 0.9], ba: [-0.3, 0.3], fl: [1.55, 1.55], bl: [1.2, 0.6], hy: 30 }, // 미끄럼 차기
}

function lerpPose(a, b, k) {
  const o = {}
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key] ?? (Array.isArray(b[key]) ? b[key] : 0)
    const y = b[key] ?? (Array.isArray(a[key]) ? a[key] : 0)
    if (Array.isArray(x)) o[key] = [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k]
    else if (key === 'hy' && (a.hy == null || b.hy == null)) o.hy = undefined
    else o[key] = x + (y - x) * k
  }
  return o
}

// 지금 그릴 포즈와 몸 회전
function poseOf(f, time) {
  const mv = f.move
  if (f.state === 'attack' && mv) {
    const t = f.mt
    const base = mv.air ? P.jump : mv.crouch ? P.crouch : P.idle
    let target = P[mv.pose] || P.jab
    let rot = 0
    const act = t > mv.startup && t <= mv.startup + mv.active
    if (mv.pose === 'rush') target = act && Math.floor(t / 3) % 2 ? P.rushB : P.jab
    if (mv.pose === 'staffrush') target = act && Math.floor(t / 3) % 2 ? P.staffB : P.staffswing
    if (mv.pose === 'slam') target = t <= mv.startup ? P.slamUp : P.slam
    if (mv.pose === 'flipkick' && act) rot = -((t - mv.startup) / mv.active) * TAU
    if (mv.pose === 'spin' && act) rot = 0
    let k
    if (t <= mv.startup) k = Math.min(1, t / Math.max(2, mv.startup * 0.8))
    else if (act) k = 1
    else k = Math.max(0, 1 - (t - mv.startup - mv.active) / Math.max(3, mv.recovery * 0.8))
    const flip = mv.pose === 'spin' && act && Math.floor(t / 4) % 2 === 1
    return { pose: lerpPose(base, target, k), rot, flip }
  }
  switch (f.state) {
    case 'walk': {
      const ph = f.x * 0.075
      const sw = (o) => Math.sin(ph + o)
      return {
        pose: {
          ...P.idle,
          fl: [0.18 + 0.42 * sw(0), -0.12 - 0.35 * Math.max(0, -Math.cos(ph))],
          bl: [-0.18 + 0.42 * sw(Math.PI), -0.12 - 0.35 * Math.max(0, Math.cos(ph))],
          dy: -Math.abs(Math.sin(ph)) * 2,
        },
        rot: 0,
      }
    }
    case 'crouch':
      return { pose: P.crouch, rot: 0 }
    case 'dash':
      return { pose: lerpPose(P.run, P.idle, Math.max(0, (f.t - 10) / 6)), rot: 0 }
    case 'backstep':
      return { pose: lerpPose(P.backstep, P.idle, Math.max(0, (f.t - 12) / 6)), rot: 0 }
    case 'land':
      return { pose: lerpPose(P.idle, P.crouch, 0.6), rot: 0 }
    case 'jump':
      return { pose: f.vy < -4 ? lerpPose(P.idle, P.jump, 0.6) : P.jump, rot: 0 }
    case 'dizzy':
      return { pose: lerpPose(P.idle, P.hit, 0.55 + Math.sin(time * 5) * 0.2), rot: 0 }
    case 'hit':
      return { pose: f.crouching ? P.chit : P.hit, rot: 0 }
    case 'block':
      return { pose: f.crouching ? P.cblock : P.block, rot: 0 }
    case 'kd':
    case 'ko':
      if (f.airborne) return { pose: P.fall, rot: Math.max(-1.55, Math.min(0, -0.3 + f.vy * 0.08)) }
      return { pose: P.lie, rot: -Math.PI / 2, lying: true }
    case 'getup':
      return { pose: lerpPose(P.crouch, P.idle, Math.min(1, f.t / 16)), rot: 0 }
    case 'win':
      return { pose: lerpPose(P.idle, P.win, Math.min(1, f.t / 20)), rot: 0 }
    default: {
      const b = Math.sin(time * 4 + f.side) * 1.6
      return { pose: { ...P.idle, dy: b }, rot: 0 }
    }
  }
}

function legH(leg, s) {
  return (Math.cos(leg[0]) * L.thigh + Math.cos(leg[1]) * L.shin) * s
}

function shade(hex, f) {
  if (!hex) return hex
  const n = parseInt(hex.slice(1), 16)
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)))
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`
}

function limb(ctx, x0, y0, x1, y1, w, col) {
  ctx.strokeStyle = '#140c18'
  ctx.lineWidth = w + 3.5
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.stroke()
  ctx.strokeStyle = col
  ctx.lineWidth = w
  ctx.stroke()
}
function ball(ctx, x, y, r, col) {
  ctx.fillStyle = '#140c18'
  ctx.beginPath()
  ctx.arc(x, y, r + 1.8, 0, TAU)
  ctx.fill()
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

// 한 사람 그리기. ch: 캐릭터, pose: 포즈, dir: 1/-1, time: 초
export function drawBody(ctx, ch, x, y, pose, dir, time, opts = {}) {
  const s = ch.size
  const lk = ch.look
  const bulk = ch.id === 'gordo' ? 1.32 : ch.id === 'mira' ? 0.9 : 1
  const pt = (bx, by, ang, len) => [bx + Math.sin(ang) * len * dir, by + Math.cos(ang) * len]
  const hy = pose.hy != null ? pose.hy * s : Math.max(legH(pose.fl, s), legH(pose.bl, s))
  const hip = [x, y - hy + (pose.dy || 0)]
  const lean = pose.lean || 0
  const neck = [hip[0] + Math.sin(lean) * L.torso * s * dir, hip[1] - Math.cos(lean) * L.torso * s]
  const sh = [neck[0] - Math.sin(lean) * 6 * s * dir, neck[1] + Math.cos(lean) * 6 * s]
  const skin = lk.skin
  const sleeve = lk.top && ch.id !== 'kaito' && ch.id !== 'lin' ? lk.top : skin
  const arm = (a, back) => {
    const sx = sh[0] + (back ? -4 : 4) * s * dir
    const e = pt(sx, sh[1], a[0], L.ua * s)
    const h = pt(e[0], e[1], a[1], L.fa * s)
    const c = back ? 0.78 : 1
    limb(ctx, sx, sh[1], e[0], e[1], 12.5 * s * bulk, shade(ch.id === 'kaito' || ch.id === 'lin' ? lk.top : sleeve, c))
    limb(ctx, e[0], e[1], h[0], h[1], 11 * s * bulk, shade(skin, c))
    if (lk.band && ch.id === 'kaito') {
      ctx.strokeStyle = shade('#d8d0c0', c)
      ctx.lineWidth = 11 * s
      ctx.beginPath()
      ctx.moveTo(e[0] + (h[0] - e[0]) * 0.55, e[1] + (h[1] - e[1]) * 0.55)
      ctx.lineTo(h[0], h[1])
      ctx.stroke()
    }
    ball(ctx, h[0], h[1], 7.5 * s * bulk, shade(ch.id === 'gordo' ? '#c03030' : skin, c))
    return h
  }
  const leg = (a, back) => {
    const hx = hip[0] + (back ? -5 : 5) * s * dir
    const k = pt(hx, hip[1], a[0], L.thigh * s)
    const ft = pt(k[0], k[1], a[1], L.shin * s)
    const c = back ? 0.78 : 1
    limb(ctx, hx, hip[1], k[0], k[1], 17 * s * bulk, shade(lk.pants, c))
    limb(ctx, k[0], k[1], ft[0], ft[1], 14 * s * bulk, shade(ch.id === 'gordo' ? lk.pants : lk.pants, c))
    // 발
    const shoe = ch.id === 'kaito' ? skin : ch.id === 'gordo' ? '#2a1a14' : ch.id === 'mira' ? '#1a1a26' : ch.id === 'lin' ? '#2a2a2a' : '#120a1a'
    const fa = a[1] + Math.PI / 2
    const toe = [ft[0] + Math.sin(fa) * 13 * s * dir, ft[1] + Math.cos(fa) * 13 * s]
    limb(ctx, ft[0], ft[1], toe[0], toe[1], 9 * s * bulk, shade(shoe, c))
  }

  // 망토(섀도)
  if (lk.cape) {
    ctx.fillStyle = lk.cape
    ctx.beginPath()
    ctx.moveTo(sh[0] - 6 * dir * s, sh[1])
    const sway = Math.sin(time * 3) * 8
    ctx.quadraticCurveTo(sh[0] - 46 * dir * s, sh[1] + 50 * s, sh[0] - (54 + sway) * dir * s, y - 6)
    ctx.lineTo(hip[0] - 10 * dir * s, y - 10)
    ctx.closePath()
    ctx.fill()
  }
  // 목도리 / 머리띠 꼬리 (뒤로 날린다)
  const tails = (col, w) => {
    ctx.strokeStyle = col
    ctx.lineWidth = w
    ctx.lineCap = 'round'
    for (let i = 0; i < 2; i++) {
      ctx.beginPath()
      const bx = neck[0] - 4 * dir
      const by = neck[1] - (lk.scarf ? 0 : 22 * s)
      ctx.moveTo(bx, by)
      ctx.quadraticCurveTo(bx - 22 * dir, by + 4 + Math.sin(time * 9 + i) * 6, bx - (40 + i * 8) * dir, by + 8 + i * 8 + Math.sin(time * 7 + i * 2) * 7)
      ctx.stroke()
    }
  }
  if (lk.scarf) tails(lk.scarf, 7 * s)

  ctx.lineCap = 'round'
  const bh = arm(pose.ba, true)
  leg(pose.bl, true)
  // 몸통
  const hw = 15 * s * bulk
  const sw = 19 * s * bulk
  const px = Math.cos(lean) * dir
  const py = Math.sin(lean)
  const torso = [
    [hip[0] - hw * px, hip[1] - hw * py],
    [hip[0] + hw * px, hip[1] + hw * py],
    [sh[0] + sw * px, sh[1] + sw * py],
    [sh[0] - sw * px, sh[1] - sw * py],
  ]
  ctx.fillStyle = '#140c18'
  ctx.beginPath()
  torso.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)))
  ctx.closePath()
  ctx.lineWidth = 7
  ctx.strokeStyle = '#140c18'
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.fillStyle = lk.top || skin
  ctx.fill()
  if (!lk.top) {
    // 고르도: 근육 + 레슬링복 어깨끈
    ctx.strokeStyle = 'rgba(90,40,20,0.35)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo((torso[2][0] + torso[3][0]) / 2, (torso[2][1] + torso[3][1]) / 2 + 14 * s)
    ctx.lineTo((torso[0][0] + torso[1][0]) / 2, (torso[0][1] + torso[1][1]) / 2 - 18 * s)
    ctx.stroke()
    ctx.strokeStyle = lk.pants
    ctx.lineWidth = 6 * s
    ctx.beginPath()
    ctx.moveTo(torso[3][0] + 6 * px, torso[3][1] + 6 * py)
    ctx.lineTo(torso[0][0] + 4 * px, torso[0][1])
    ctx.moveTo(torso[2][0] - 6 * px, torso[2][1] - 6 * py)
    ctx.lineTo(torso[1][0] - 4 * px, torso[1][1])
    ctx.stroke()
  } else if (ch.id === 'kaito' || ch.id === 'lin') {
    // 도복 깃
    ctx.strokeStyle = shade(lk.top, 0.75)
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(neck[0] - 6 * px, neck[1] + 4)
    ctx.lineTo((torso[0][0] + torso[1][0]) / 2 + 4 * dir, (torso[0][1] + torso[1][1]) / 2 - 16 * s)
    ctx.stroke()
  }
  // 띠
  ctx.strokeStyle = lk.belt
  ctx.lineWidth = 7 * s
  ctx.beginPath()
  const bx = hip[0] + Math.sin(lean) * 10 * s * dir
  const by = hip[1] - Math.cos(lean) * 10 * s
  ctx.moveTo(bx - hw * 1.05 * px, by - hw * 1.05 * py)
  ctx.lineTo(bx + hw * 1.05 * px, by + hw * 1.05 * py)
  ctx.stroke()
  if (ch.id === 'kaito') {
    ctx.beginPath()
    ctx.moveTo(bx - 4 * dir, by)
    ctx.lineTo(bx - 10 * dir, by + 16)
    ctx.stroke()
  }
  leg(pose.fl, false)

  // 머리
  const ha = lean + (pose.head || 0)
  const hc = [neck[0] + Math.sin(ha) * 18 * s * dir, neck[1] - Math.cos(ha) * 18 * s]
  const r = 16 * s
  drawHead(ctx, ch, hc[0], hc[1], r, dir, time, ha, opts)
  if (lk.band && ch.id === 'kaito') tails(lk.band, 4 * s)
  const fh = arm(pose.fa, false)
  // 무기
  if (ch.weapon === 'staff') {
    const dx = fh[0] - bh[0]
    const dy = fh[1] - bh[1]
    const d = Math.hypot(dx, dy) || 1
    const ux = d > 8 ? dx / d : dir
    const uy = d > 8 ? dy / d : 0
    limb(ctx, bh[0] - ux * 34 * s, bh[1] - uy * 34 * s, fh[0] + ux * 70 * s, fh[1] + uy * 70 * s, 6 * s, '#8a5a2a')
    ctx.fillStyle = '#e8c040'
    ctx.beginPath()
    ctx.arc(fh[0] + ux * 70 * s, fh[1] + uy * 70 * s, 4 * s, 0, TAU)
    ctx.fill()
  }
  if (opts.blade) {
    const e = pt(sh[0], sh[1], pose.fa[0], L.ua * s)
    const ux = (fh[0] - e[0]) / (L.fa * s)
    const uy = (fh[1] - e[1]) / (L.fa * s)
    limb(ctx, fh[0], fh[1], fh[0] + ux * 34, fh[1] + uy * 34, 4, '#dfe8f4')
  }
}

function drawHead(ctx, ch, x, y, r, dir, time, ang, opts) {
  const lk = ch.look
  // 뒤로 늘어진 머리 (포니테일·긴 머리)
  if (lk.hairStyle === 'ponytail') {
    ctx.strokeStyle = '#140c18'
    ctx.lineWidth = 11
    ctx.lineCap = 'round'
    const tx = x - r * 0.9 * dir
    const ty = y - r * 0.6
    const sw = Math.sin(time * 6) * 6
    ctx.beginPath()
    ctx.moveTo(tx, ty)
    ctx.quadraticCurveTo(tx - 22 * dir, ty + 4 + sw, tx - 30 * dir, ty + 30 + sw)
    ctx.stroke()
    ctx.strokeStyle = lk.hair
    ctx.lineWidth = 8
    ctx.stroke()
  } else if (lk.hairStyle === 'long') {
    ctx.fillStyle = lk.hair
    ctx.beginPath()
    ctx.moveTo(x - r * 0.2 * dir, y - r)
    ctx.quadraticCurveTo(x - r * 1.8 * dir, y + r * 0.5, x - (r * 1.5 + Math.sin(time * 3) * 4) * dir, y + r * 3)
    ctx.lineTo(x - r * 0.4 * dir, y + r * 0.6)
    ctx.closePath()
    ctx.fill()
  }
  ball(ctx, x, y, r, lk.skin)
  // 머리카락
  ctx.fillStyle = lk.hair
  if (lk.hairStyle === 'spiky') {
    ctx.beginPath()
    ctx.arc(x, y - 2, r * 1.02, Math.PI * 1.05, Math.PI * 1.95)
    ctx.fill()
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (1.1 + i * 0.18)
      const bx = x + Math.cos(a) * r * 0.9 - 4 * dir
      const by = y + Math.sin(a) * r * 0.9
      ctx.beginPath()
      ctx.moveTo(bx - 5, by + 2)
      ctx.lineTo(bx - (12 + i * 2) * dir, by - 10 + i * 2)
      ctx.lineTo(bx + 5, by + 2)
      ctx.closePath()
      ctx.fill()
    }
  } else if (lk.hairStyle === 'bald') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.ellipse(x - 3 * dir, y - r * 0.55, r * 0.35, r * 0.18, 0, 0, TAU)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.arc(x - 1 * dir, y - 2, r * 1.04, Math.PI * 1.0, Math.PI * 2.02)
    ctx.lineTo(x + r * 0.2 * dir, y - r * 0.4)
    ctx.closePath()
    ctx.fill()
    if (lk.hairStyle === 'bun') {
      ball(ctx, x - r * 0.7 * dir, y - r * 0.95, r * 0.42, lk.hair)
      ctx.fillStyle = '#e8c040'
      ctx.fillRect(x - r * 0.7 * dir - 8, y - r * 0.98, 16, 2.5)
    }
  }
  // 머리띠
  if (lk.band) {
    ctx.strokeStyle = lk.band
    ctx.lineWidth = 4.5
    ctx.beginPath()
    ctx.arc(x, y - 1, r * 0.98, Math.PI * 1.08, Math.PI * 1.92)
    ctx.stroke()
  }
  // 얼굴: 바라보는 쪽으로 눈
  const ex = x + r * 0.45 * dir
  if (lk.eye) {
    ctx.fillStyle = lk.eye
    ctx.shadowColor = lk.eye
    ctx.shadowBlur = 8
    ctx.fillRect(ex - 3, y - 3, 7, 3)
    ctx.shadowBlur = 0
  } else {
    ctx.fillStyle = '#140c18'
    const hurt = opts.hurt
    if (hurt) {
      ctx.lineWidth = 2
      ctx.strokeStyle = '#140c18'
      ctx.beginPath()
      ctx.moveTo(ex - 3, y - 5)
      ctx.lineTo(ex + 3, y + 1)
      ctx.moveTo(ex + 3, y - 5)
      ctx.lineTo(ex - 3, y + 1)
      ctx.stroke()
    } else {
      ctx.fillRect(ex - 1.5, y - 5, 3.5, 6)
      ctx.fillRect(ex - 9 * dir - 1, y - 5, 3, 5)
    }
    // 눈썹
    ctx.fillRect(Math.min(ex - 4, ex + 4 * dir), y - 9, 7, 2)
  }
  if (lk.beard) {
    ctx.fillStyle = lk.hair
    ctx.beginPath()
    ctx.ellipse(x + r * 0.35 * dir, y + r * 0.55, r * 0.6, r * 0.42, 0, 0, Math.PI)
    ctx.fill()
  }
  ctx.fillStyle = '#7a2a2a'
  ctx.fillRect(x + r * 0.55 * dir - 3, y + r * 0.45, 6, 2)
}

export function drawFighter(ctx, f, time, s) {
  const ch = f.alt ? altChar(f.ch) : f.ch // 같은 캐릭터끼리면 2P는 다른 색
  const { pose, rot, flip, lying } = poseOf(f, time)
  const dir = flip ? -f.facing : f.facing
  // 그림자
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  const shrink = Math.max(0.4, 1 - (GROUND - f.y) / 260)
  ctx.beginPath()
  ctx.ellipse(f.x, GROUND + 4, 44 * f.ch.size * shrink, 9 * shrink, 0, 0, TAU)
  ctx.fill()
  ctx.save()
  if (f.invul > 0 && f.state === 'getup' && Math.floor(time * 30) % 2) ctx.globalAlpha = 0.6
  // 초필살기 중인 사람·아머는 빛난다
  if (f.flash > 0) {
    ctx.shadowColor = f.state === 'attack' ? '#ffcf5a' : '#ffffff'
    ctx.shadowBlur = 18
  }
  if (s.freeze > 0 && s.freezeBy === f.side) {
    ctx.shadowColor = ch.look.accent
    ctx.shadowBlur = 26
  }
  let x = f.x
  let y = f.y
  if (f.state === 'hit' || f.state === 'block') x += Math.sin(time * 90) * 2
  if (rot) {
    // 쓰러질 때는 허리 쪽을 축으로 돈다
    const pivotY = lying ? y - 14 : y - 70
    ctx.translate(x, pivotY)
    ctx.rotate(rot * f.facing)
    ctx.translate(-x, -pivotY + (lying ? -2 : 0))
    if (lying) y = y + 74
  }
  if (f.state === 'dizzy') x += Math.sin(time * 5) * 6 // 비틀비틀
  drawBody(ctx, ch, x, y, pose, dir, time, { hurt: f.state === 'hit' || f.state === 'kd' || f.state === 'ko' || f.state === 'dizzy', blade: f.move && f.move.pose === 'dashslash' })
  ctx.restore()
  // 기절: 머리 위를 도는 별
  if (f.state === 'dizzy') {
    const hy = f.y - 192 * f.ch.size
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * TAU) / 3
      const sx = x + Math.cos(a) * 30
      const sy = hy + Math.sin(a) * 8
      ctx.fillStyle = Math.sin(a) > 0 ? '#ffe46a' : '#c8a83a'
      ctx.beginPath()
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 4 : 9
        const t = (k * Math.PI) / 5 - Math.PI / 2
        ctx.lineTo(sx + Math.cos(t) * r, sy + Math.sin(t) * r)
      }
      ctx.closePath()
      ctx.fill()
    }
  }
  // 아머 번쩍
  if (f.state === 'attack' && f.armor > 0 && f.move && f.mt <= f.move.startup + f.move.active) {
    ctx.strokeStyle = `rgba(255,210,90,${0.5 + Math.sin(time * 30) * 0.3})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.ellipse(f.x, f.y - 90, 50, 100, 0, 0, TAU)
    ctx.stroke()
  }
}

// 캐릭터 고르기 화면 등에 쓰는 큰 그림
export function drawPortrait(ctx, ch, x, y, scale, time, dir = 1, pose = 'idle') {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  const b = Math.sin(time * 4) * 1.6
  drawBody(ctx, ch, 0, 0, { ...(P[pose] || P.idle), dy: pose === 'idle' ? b : 0 }, dir, time)
  ctx.restore()
}

// ---------------------------------------------------------------- 무대
export const STAGES = [
  { id: 'dojo', name: '노을 지는 도장 지붕', sky: ['#ff9a5a', '#f05a6a', '#5a2a5a'] },
  { id: 'neon', name: '네온 골목', sky: ['#0a0820', '#1a1040', '#2a1a4a'] },
  { id: 'harbor', name: '항구 창고', sky: ['#7ac0ea', '#a8d8f0', '#e8f0e8'] },
  { id: 'bamboo', name: '대나무 숲 사원', sky: ['#c8e8b0', '#8ac08a', '#3a6a4a'] },
  { id: 'shrine', name: '그림자 신전', sky: ['#05030c', '#1a0a2a', '#3a1040'] },
]
export const STAGE_OF = { kaito: 0, mira: 1, gordo: 2, lin: 3, shade: 4 }

const bgCache = {}
function rnd(i) {
  const x = Math.sin(i * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function makeStage(st) {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  const sky = g.createLinearGradient(0, 0, 0, GROUND)
  sky.addColorStop(0, st.sky[0])
  sky.addColorStop(0.6, st.sky[1])
  sky.addColorStop(1, st.sky[2])
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  if (st.id === 'dojo') {
    g.fillStyle = 'rgba(255,240,200,0.85)'
    g.beginPath()
    g.arc(700, 230, 60, 0, TAU)
    g.fill()
    for (const [col, base, amp] of [['#8a3a5a', 330, 60], ['#5a2440', 380, 40]]) {
      g.fillStyle = col
      g.beginPath()
      g.moveTo(0, H)
      for (let x = 0; x <= W; x += 30) g.lineTo(x, base - Math.abs(Math.sin(x * 0.006 + base)) * amp - rnd(x + base) * 18)
      g.lineTo(W, H)
      g.fill()
    }
    // 지붕 기와 바닥
    g.fillStyle = '#3a2a3a'
    g.fillRect(0, GROUND - 6, W, H - GROUND + 6)
    for (let x = 0; x < W; x += 24) {
      g.fillStyle = x % 48 ? '#4a3646' : '#54404e'
      g.beginPath()
      g.arc(x + 12, GROUND + 4, 12, Math.PI, 0)
      g.fill()
    }
    for (let y = GROUND + 18; y < H; y += 16) {
      g.fillStyle = 'rgba(0,0,0,0.18)'
      g.fillRect(0, y, W, 2)
    }
    // 처마 끝
    g.fillStyle = '#2a1a24'
    for (const ex of [0, W]) {
      g.beginPath()
      g.moveTo(ex, GROUND - 30)
      g.quadraticCurveTo(ex === 0 ? 60 : W - 60, GROUND - 10, ex === 0 ? 120 : W - 120, GROUND - 6)
      g.lineTo(ex, GROUND - 6)
      g.fill()
    }
  } else if (st.id === 'neon') {
    for (let i = 0; i < 14; i++) {
      const bx = i * 72 - 20
      const bh = 160 + rnd(i) * 220
      g.fillStyle = i % 2 ? '#141030' : '#1c1440'
      g.fillRect(bx, GROUND - bh, 70, bh)
      for (let wy = GROUND - bh + 14; wy < GROUND - 30; wy += 22) {
        for (let wx = bx + 8; wx < bx + 62; wx += 16) {
          if (rnd(wx * 3 + wy) > 0.55) {
            g.fillStyle = rnd(wx + wy) > 0.5 ? 'rgba(255,220,140,0.6)' : 'rgba(140,200,255,0.5)'
            g.fillRect(wx, wy, 8, 10)
          }
        }
      }
    }
    g.fillStyle = '#1a1424'
    g.fillRect(0, GROUND - 4, W, H - GROUND + 4)
    g.fillStyle = 'rgba(255,60,180,0.25)'
    g.fillRect(0, GROUND - 4, W, 3)
    for (let x = 0; x < W; x += 80) {
      g.fillStyle = 'rgba(255,255,255,0.05)'
      g.fillRect(x, GROUND + 30, 40, 4)
    }
  } else if (st.id === 'harbor') {
    g.fillStyle = '#3a7ab0'
    g.fillRect(0, 300, W, 120)
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(255,255,255,0.35)'
      g.fillRect(rnd(i) * W, 310 + rnd(i + 9) * 100, 18, 2)
    }
    // 배
    g.fillStyle = '#5a3a2a'
    g.beginPath()
    g.moveTo(560, 330)
    g.lineTo(820, 330)
    g.lineTo(790, 360)
    g.lineTo(590, 360)
    g.fill()
    g.fillStyle = '#e8e0d0'
    g.fillRect(680, 200, 4, 130)
    g.beginPath()
    g.moveTo(686, 210)
    g.lineTo(760, 320)
    g.lineTo(686, 320)
    g.fill()
    // 창고 벽과 상자
    g.fillStyle = '#8a5a3a'
    g.fillRect(0, 330, 220, GROUND - 330)
    g.fillStyle = '#6a4228'
    for (let y = 340; y < GROUND; y += 18) g.fillRect(0, y, 220, 3)
    for (const [cx, cy, cs] of [[40, GROUND - 60, 60], [100, GROUND - 50, 50], [60, GROUND - 110, 50], [860, GROUND - 56, 56], [820, GROUND - 40, 40]]) {
      g.fillStyle = '#b07a3a'
      g.fillRect(cx, cy, cs, cs)
      g.strokeStyle = '#6a4220'
      g.lineWidth = 3
      g.strokeRect(cx + 2, cy + 2, cs - 4, cs - 4)
      g.beginPath()
      g.moveTo(cx, cy)
      g.lineTo(cx + cs, cy + cs)
      g.stroke()
    }
    g.fillStyle = '#7a6a5a'
    g.fillRect(0, GROUND - 4, W, H - GROUND + 4)
    for (let x = 0; x < W; x += 60) {
      g.fillStyle = 'rgba(0,0,0,0.2)'
      g.fillRect(x, GROUND - 4, 2, H - GROUND + 4)
    }
  } else if (st.id === 'bamboo') {
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 22; i++) {
        const bx = rnd(i * 7 + layer * 31) * W
        const w = 10 + layer * 5
        g.fillStyle = ['#7aa86a', '#5a8a4a', '#3a6a32'][layer]
        g.fillRect(bx, 0, w, GROUND)
        g.fillStyle = 'rgba(0,0,0,0.2)'
        for (let y = 40 + rnd(i) * 60; y < GROUND; y += 70) g.fillRect(bx, y, w, 3)
      }
    }
    // 사원 기와
    g.fillStyle = '#5a2a2a'
    g.fillRect(320, 250, 320, 26)
    g.fillStyle = '#3a1a1a'
    g.beginPath()
    g.moveTo(290, 250)
    g.lineTo(670, 250)
    g.lineTo(620, 210)
    g.lineTo(340, 210)
    g.fill()
    g.fillStyle = '#8a3a2a'
    g.fillRect(350, 276, 14, GROUND - 276)
    g.fillRect(596, 276, 14, GROUND - 276)
    g.fillStyle = '#9a9080'
    g.fillRect(0, GROUND - 4, W, H - GROUND + 4)
    for (let x = 0; x < W; x += 48) {
      g.fillStyle = x % 96 ? '#a8a090' : '#8a8274'
      g.fillRect(x, GROUND - 4, 46, 24)
    }
  } else {
    g.fillStyle = 'rgba(200,120,255,0.18)'
    g.beginPath()
    g.arc(480, 170, 120, 0, TAU)
    g.fill()
    g.fillStyle = '#e8d8ff'
    g.beginPath()
    g.arc(480, 170, 70, 0, TAU)
    g.fill()
    g.fillStyle = '#1a0a2a'
    g.beginPath()
    g.arc(500, 160, 66, 0, TAU)
    g.fill()
    for (const px of [120, 300, 660, 840]) {
      g.fillStyle = '#2a1a3a'
      g.fillRect(px - 22, 200 + (px % 3) * 20, 44, GROUND - 200)
      g.fillStyle = '#3a2a4a'
      g.fillRect(px - 30, 200 + (px % 3) * 20, 60, 14)
    }
    g.fillStyle = '#140a1e'
    g.fillRect(0, GROUND - 4, W, H - GROUND + 4)
    g.strokeStyle = 'rgba(160,64,224,0.35)'
    g.lineWidth = 2
    for (let x = 0; x < W; x += 64) {
      g.beginPath()
      g.moveTo(x, GROUND)
      g.lineTo(x + 32, H)
      g.stroke()
    }
  }
  return c
}

export function drawStage(ctx, idx, time) {
  const st = STAGES[idx] || STAGES[0]
  if (!bgCache[st.id]) bgCache[st.id] = makeStage(st)
  ctx.drawImage(bgCache[st.id], 0, 0)
  // 움직이는 것들
  if (st.id === 'dojo') {
    ctx.fillStyle = 'rgba(255,200,220,0.8)'
    for (let i = 0; i < 18; i++) {
      const x = (rnd(i) * W + time * (30 + rnd(i + 3) * 30)) % W
      const y = (rnd(i + 7) * 300 + time * 40 + Math.sin(time + i) * 20) % 420
      ctx.beginPath()
      ctx.ellipse(x, y, 4, 2, time + i, 0, TAU)
      ctx.fill()
    }
  } else if (st.id === 'neon') {
    for (const [x, y, txt, col] of [[110, 200, '格斗', '#ff4fb0'], [520, 160, 'BAR', '#4fe8ff'], [800, 230, 'FIGHT', '#ffe04f']]) {
      const on = Math.sin(time * 3 + x) > -0.8
      ctx.font = 'bold 30px sans-serif'
      ctx.fillStyle = on ? col : 'rgba(80,80,80,0.6)'
      ctx.shadowColor = col
      ctx.shadowBlur = on ? 18 : 0
      ctx.fillText(txt, x, y)
      ctx.shadowBlur = 0
    }
    drawCrowd(ctx, time, '#0a0818')
  } else if (st.id === 'harbor') {
    for (let i = 0; i < 3; i++) {
      const x = (time * 30 + i * 320) % (W + 60) - 30
      const y = 120 + i * 30 + Math.sin(time * 3 + i) * 6
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x - 8, y)
      ctx.quadraticCurveTo(x - 4, y - 5 - Math.sin(time * 10 + i) * 3, x, y)
      ctx.quadraticCurveTo(x + 4, y - 5 - Math.sin(time * 10 + i) * 3, x + 8, y)
      ctx.stroke()
    }
    drawCrowd(ctx, time, '#3a3040')
  } else if (st.id === 'bamboo') {
    ctx.fillStyle = 'rgba(120,180,90,0.8)'
    for (let i = 0; i < 14; i++) {
      const x = (rnd(i) * W + time * 20) % W
      const y = (rnd(i + 2) * 400 + time * 30) % 440
      ctx.beginPath()
      ctx.ellipse(x, y, 6, 2, 0.6 + Math.sin(time + i), 0, TAU)
      ctx.fill()
    }
  } else if (st.id === 'shrine') {
    for (let i = 0; i < 20; i++) {
      const x = rnd(i) * W
      const y = GROUND - ((time * 30 + rnd(i + 4) * 300) % 300)
      ctx.fillStyle = `rgba(180,90,255,${0.5 * (1 - (GROUND - y) / 300)})`
      ctx.beginPath()
      ctx.arc(x + Math.sin(time * 2 + i) * 10, y, 2.5, 0, TAU)
      ctx.fill()
    }
  }
}

function drawCrowd(ctx, time, col) {
  ctx.fillStyle = col
  for (let i = 0; i < 26; i++) {
    const x = i * 38 + (i % 2) * 12
    const jump = Math.max(0, Math.sin(time * 6 + i * 1.7)) * 6
    const y = GROUND - 20 - jump
    ctx.beginPath()
    ctx.arc(x, y - 30, 10, 0, TAU)
    ctx.fill()
    ctx.fillRect(x - 12, y - 22, 24, 30)
  }
}

// ---------------------------------------------------------------- 장풍·효과
export function drawProjectile(ctx, p, time) {
  ctx.save()
  ctx.translate(p.x, p.y)
  if (p.kind === 'ki' || p.kind === 'dark') {
    const dark = p.kind === 'dark'
    for (let i = 1; i <= 4; i++) {
      ctx.globalAlpha = 0.25 / i
      ctx.fillStyle = dark ? '#a040e0' : '#5ac8ff'
      ctx.beginPath()
      ctx.arc(-Math.sign(p.vx) * i * 14, 0, p.h / 2 - i * 2, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, p.h / 2 + 6)
    g.addColorStop(0, dark ? '#1a0020' : '#ffffff')
    g.addColorStop(0.45, dark ? '#a040e0' : '#7ad8ff')
    g.addColorStop(1, dark ? 'rgba(160,64,224,0)' : 'rgba(60,160,255,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, p.h / 2 + 6 + Math.sin(time * 30) * 2, 0, TAU)
    ctx.fill()
  } else if (p.kind === 'star') {
    ctx.rotate(time * 30)
    ctx.fillStyle = '#d8e0ec'
    ctx.strokeStyle = '#2a2a3a'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 4 : 13
      const a = (i / 8) * TAU
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else if (p.kind === 'wind') {
    ctx.strokeStyle = 'rgba(220,255,230,0.85)'
    ctx.lineWidth = 4
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.ellipse(0, (i - 1) * 18, 22 - i * 3, 9, 0, time * 12 + i, time * 12 + i + 4.4)
      ctx.stroke()
    }
  }
  ctx.restore()
}

export function drawFx(ctx, e) {
  const k = e.t / e.dur
  ctx.save()
  ctx.globalAlpha = Math.max(0, 1 - k)
  if (e.type === 'hit' || e.type === 'clash' || e.type === 'armor') {
    const col = e.type === 'clash' ? '#ffffff' : e.type === 'armor' ? '#ffcf5a' : e.big ? '#ffe46a' : '#fff6c8'
    ctx.strokeStyle = col
    ctx.lineWidth = e.big ? 4 : 3
    const n = e.big ? 10 : 7
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + e.x
      const r0 = 6 + k * 10
      const r1 = (e.big ? 46 : 30) * (0.6 + k * 0.6)
      ctx.beginPath()
      ctx.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0)
      ctx.lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1)
      ctx.stroke()
    }
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(e.x, e.y, (e.big ? 16 : 10) * (1 - k), 0, TAU)
    ctx.fill()
  } else if (e.type === 'block') {
    ctx.strokeStyle = '#7ac8ff'
    ctx.lineWidth = 4
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      const r = 18 + k * 16
      ctx.lineTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.stroke()
  } else if (e.type === 'dust') {
    ctx.fillStyle = 'rgba(220,210,190,0.7)'
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(e.x + s * (10 + k * 30), e.y - 6 - k * 6, 8 + k * 8, 0, TAU)
      ctx.fill()
    }
  } else if (e.type === 'smoke') {
    ctx.fillStyle = 'rgba(120,60,180,0.6)'
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      ctx.beginPath()
      ctx.arc(e.x + Math.cos(a) * k * 40, e.y + Math.sin(a) * k * 50, 14 - k * 8, 0, TAU)
      ctx.fill()
    }
  } else if (e.type === 'text') {
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.6) / 0.4)
    ctx.font = e.small ? 'bold 18px sans-serif' : 'italic 900 26px sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = e.small ? 5 : 6
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'
    const y = e.y - k * 20
    ctx.strokeText(e.text, e.x, y)
    ctx.fillStyle = e.col
    ctx.fillText(e.text, e.x, y)
  } else if (e.type === 'quake') {
    ctx.strokeStyle = '#ffcf5a'
    ctx.lineWidth = 6
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(e.x, e.y, 40 + k * 500, 10 + k * 20, 0, s > 0 ? -0.3 : Math.PI - 0.3, s > 0 ? 0.3 : Math.PI + 0.3)
      ctx.stroke()
    }
  }
  ctx.restore()
}

// ---------------------------------------------------------------- HUD
function bar(ctx, x, y, w, h, ratio, col, right) {
  ctx.fillStyle = '#1a0a0a'
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4)
  ctx.fillStyle = '#5a1010'
  ctx.fillRect(x, y, w, h)
  const fw = w * Math.max(0, Math.min(1, ratio))
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, col[0])
  g.addColorStop(1, col[1])
  ctx.fillStyle = g
  ctx.fillRect(right ? x + w - fw : x, y, fw, h)
}

export function drawHud(ctx, s, names, time, superKeys = ['U', 'U']) {
  const [a, b] = s.f
  // 받은 피해가 천천히 줄어드는 빨간 막대용
  for (const f of s.f) {
    if (f.lag2 == null || f.lag2 < f.hp) f.lag2 = f.hp
    if (f.state !== 'hit' && f.state !== 'kd') f.lag2 = Math.max(f.hp, f.lag2 - f.maxHp * 0.006)
  }
  const bw = 380
  for (const [f, x, right] of [[a, 40, false], [b, W - 40 - bw, true]]) {
    ctx.fillStyle = '#1a0a0a'
    ctx.fillRect(x - 2, 22, bw + 4, 26)
    ctx.fillStyle = '#ff9a4a'
    const lw = bw * (f.lag2 / f.maxHp)
    ctx.fillRect(right ? x + bw - lw : x, 24, lw, 22)
    const r = f.hp / f.maxHp
    bar(ctx, x, 24, bw, 22, r, r > 0.3 ? ['#fff06a', '#f0b020'] : ['#ff7a5a', '#d83020'], right)
    // 기절 게이지 (쌓였을 때만 가늘게)
    if (f.stun > 1 && !s.training) {
      const sw = bw * 0.5 * (f.stun / 100)
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.fillRect(right ? x + bw - bw * 0.5 : x, 49, bw * 0.5, 5)
      ctx.fillStyle = f.stun > 70 ? (Math.floor(time * 8) % 2 ? '#ff5a3a' : '#ffd23f') : '#ffb43a'
      ctx.fillRect(right ? x + bw - sw : x, 49, sw, 5)
    }
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = right ? 'right' : 'left'
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'
    ctx.lineWidth = 4
    const nm = names[f.side]
    ctx.strokeText(nm, right ? x + bw : x, 68)
    ctx.fillText(nm, right ? x + bw : x, 68)
    // 이긴 라운드 표시
    for (let i = 0; i < s.winsNeeded; i++) {
      const cx = right ? x + 12 + i * 22 : x + bw - 12 - i * 22
      ctx.fillStyle = i < s.wins[f.side] ? '#ffd23f' : 'rgba(255,255,255,0.2)'
      ctx.beginPath()
      ctx.arc(cx, 62, 7, 0, TAU)
      ctx.fill()
    }
    // 초필살기 게이지
    const mx = right ? W - 40 - 200 : 40
    const full = f.meter >= 100
    bar(ctx, mx, H - 34, 200, 12, f.meter / 100, full ? ['#7af0ff', '#2a8aff'] : ['#5ac8ff', '#2a5aaa'], right)
    ctx.font = 'bold 13px sans-serif'
    ctx.textAlign = right ? 'right' : 'left'
    ctx.fillStyle = full ? (Math.floor(time * 6) % 2 ? '#fff' : '#7af0ff') : '#cfe8ff'
    const lbl = full ? `초필살기 MAX!${superKeys[f.side] ? ` (${superKeys[f.side]})` : ''}` : '초필살기'
    ctx.strokeText(lbl, right ? mx + 200 : mx, H - 40)
    ctx.fillText(lbl, right ? mx + 200 : mx, H - 40)
    // 콤보
    if (f.combo >= 2 && f.comboShow > 0) {
      ctx.font = 'bold 34px sans-serif'
      ctx.textAlign = right ? 'right' : 'left'
      const cx = right ? W - 30 : 30
      ctx.fillStyle = '#ffd23f'
      ctx.strokeText(`${f.combo} HIT!`, cx, 150)
      ctx.fillText(`${f.combo} HIT!`, cx, 150)
      ctx.font = 'bold 16px sans-serif'
      ctx.fillStyle = '#fff'
      ctx.strokeText(`${f.comboDmg} 피해`, cx, 172)
      ctx.fillText(`${f.comboDmg} 피해`, cx, 172)
    }
  }
  // 시간
  ctx.fillStyle = 'rgba(10,6,20,0.85)'
  ctx.fillRect(W / 2 - 34, 14, 68, 46)
  ctx.font = 'bold 34px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = s.timer < 600 && !s.training ? '#ff6a5a' : '#fff'
  ctx.fillText(s.training ? '∞' : String(Math.ceil(s.timer / 60)), W / 2, 50)
}

export function bigText(ctx, text, y, col, size = 72, sub) {
  ctx.textAlign = 'center'
  ctx.font = `italic 900 ${size}px sans-serif`
  ctx.lineJoin = 'round'
  ctx.lineWidth = 10
  ctx.strokeStyle = 'rgba(0,0,0,0.85)'
  ctx.strokeText(text, W / 2, y)
  const g = ctx.createLinearGradient(0, y - size, 0, y)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, col)
  ctx.fillStyle = g
  ctx.fillText(text, W / 2, y)
  if (sub) {
    ctx.font = 'bold 22px sans-serif'
    ctx.lineWidth = 5
    ctx.strokeText(sub, W / 2, y + 40)
    ctx.fillStyle = '#fff'
    ctx.fillText(sub, W / 2, y + 40)
  }
}

// 초필살기 연출: 화면이 어두워지고 기술 이름
export function drawSuperFlash(ctx, s, name, col, time) {
  const k = s.freeze / 40
  ctx.fillStyle = `rgba(0,0,0,${0.55 * Math.min(1, k * 3)})`
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = col
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 3
  for (let i = 0; i < 24; i++) {
    const y = rnd(i + Math.floor(time * 20)) * H
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y + (rnd(i) - 0.5) * 40)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(0,0,0,0.7)'
  ctx.fillRect(0, 200, W, 80)
  bigText(ctx, name, 258, col, 52)
}
