// 차량 물리 · AI 주행 · 차체 그리기
import { nearest, pointAt } from './tracks.js'

export const VMAX = 1100 // 최고속도 (px/s)  ※ 화면 표시는 ×0.28 → km/h
export const KMH = 0.28
const ACC = 470
const BRAKE = 1350
const ALAT = 1500 // 사람이 낼 수 있는 횡가속도 한계 (AI 보다 조금 높다)
const DRAG = 0.00006

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const wrapA = (a) => {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

export const TEAMS = [
  { name: '팔콘 레이싱', body: '#e03a3a', accent: '#ffffff' },
  { name: '실버 애로우', body: '#c9d1d9', accent: '#2a3138' },
  { name: '블루 타이드', body: '#2f6fe0', accent: '#ffd23f' },
  { name: '오렌지 폭스', body: '#f2832a', accent: '#1d1d1d' },
  { name: '그린 맘바', body: '#1fa56a', accent: '#f4f4f4' },
  { name: '바이올렛 스톰', body: '#8a55d6', accent: '#f4f4f4' },
  { name: '옐로 재킷', body: '#f4d23a', accent: '#1d1d1d' },
  { name: '틸 코멧', body: '#22b5b0', accent: '#ffffff' },
]
export const DRIVERS = ['ARC', 'BOL', 'KOV', 'LUN', 'NAS', 'ORI', 'PEK', 'VEX']

export function makeCar(index, team, name, number, isPlayer) {
  return {
    index, team, name, number, isPlayer,
    x: 0, y: 0, a: 0, vx: 0, vy: 0, vf: 0, vl: 0,
    steer: 0, thr: 0, brk: 0, steerTarget: 0,
    fidx: 0, lastF: 0, prog: 0, idx: 0, lat: 0, dist: 0,
    surf: 'track', lap: 0, lapStart: 0, lapTimes: [], best: Infinity, finished: false, finishT: 0,
    skill: 1, laneOff: 0, laneTarget: 0, baseLane: 0, react: 0, slip: false, slide: 0,
    pos: 0, bump: 0, hitFlash: 0, boost: 1, boosting: false, boostOn: false, padCool: {},
    damage: 0, wingLost: false, wheelLost: 0, dmgSide: 0, events: [], hitX: 0, hitY: 0,
  }
}

export function placeCar(c, tr, fidx, lateral) {
  const p = pointAt(tr, fidx, lateral)
  c.x = p.x; c.y = p.y; c.a = p.h
  c.vx = c.vy = c.vf = c.vl = 0
  c.steer = c.steerTarget = c.thr = c.brk = 0
  const n = nearest(tr, c.x, c.y)
  c.fidx = c.lastF = n.fidx
  c.idx = n.idx
  c.lat = n.lat
  c.dist = n.dist
}

export function speedOf(c) { return Math.hypot(c.vx, c.vy) }

// 한 프레임 물리 진행. surf 는 트랙 위치에서 정해진다.
export function stepCar(c, tr, dt, canDrive) {
  const half = tr.width / 2
  c.surf = c.dist < half + 14 ? 'track' : c.dist < half + 60 ? 'gravel' : 'grass'
  const off = c.surf !== 'track'
  // 조향: 횡가속도 한계 안에서 회전 속도를 정한다 (고속일수록 덜 꺾임)
  let fx = Math.cos(c.a)
  let fy = Math.sin(c.a)
  let vf = c.vx * fx + c.vy * fy
  const gripF = (off ? 0.55 : 1) * (1 - 0.3 * c.brk) * (c.gr ?? 1)
  const spd = Math.max(Math.abs(vf), 40)
  const omega = c.steer * Math.min(3.2, (ALAT * gripF) / spd) * clamp(Math.abs(vf) / 45, 0, 1) * (vf >= 0 ? 1 : -1)
  // 휠/윙이 망가지면 한쪽으로 쏠린다
  const pull = (c.wheelLost ? c.wheelLost * 0.55 : c.dmgSide * c.damage * 0.28) * clamp(Math.abs(vf) / 380, 0, 1)
  c.a += (omega + pull) * dt
  fx = Math.cos(c.a)
  fy = Math.sin(c.a)
  vf = c.vx * fx + c.vy * fy
  let vl = -c.vx * fy + c.vy * fx
  // 가감속
  // 부스터: 게이지가 남아 있는 동안 가속과 최고속도가 크게 올라간다
  const bst = !!(c.boosting && c.boost > 0.002 && canDrive)
  c.boostOn = bst
  if (bst) c.boost = Math.max(0, c.boost - dt * 0.26)
  else if (canDrive) c.boost = Math.min(1, c.boost + dt * 0.05 * (c.boostK ?? 1))
  const dmgK = 1 - 0.42 * c.damage // 파손되면 최고속도 · 가속이 떨어진다
  const pw = c.pw ?? 1
  const vcap = (VMAX * (off ? (c.surf === 'gravel' ? 0.55 : 0.42) : 1) + (c.slip && !off ? 95 * (c.slipK ?? 1) : 0) + (bst ? 330 : 0)) * dmgK * pw
  let acc = 0
  const thr = canDrive ? c.thr : 0
  const brk = canDrive ? c.brk : 0
  if (thr > 0) acc += ACC * pw * (c.slip ? 1.2 : 1) * (1 - 0.3 * c.damage) * Math.max(0, 1 - Math.max(0, vf) / vcap) * thr
  if (bst) acc += 760 * Math.max(0, 1 - Math.max(0, vf) / vcap)
  if (brk > 0) acc += vf > 8 ? -BRAKE * brk : -330 * brk
  acc -= vf * Math.abs(vf) * DRAG + vf * 0.12
  if (off) acc -= vf * (c.surf === 'gravel' ? 1.3 : 0.9)
  vf += acc * dt
  if (!canDrive && Math.abs(vf) < 400) vf *= Math.max(0, 1 - 8 * dt) // 출발 전/완주 후 정지 상태 유지
  vf = Math.max(vf, -170)
  const k = off ? 4.5 : 14 - c.brk * 3
  vl *= Math.exp(-k * dt)
  c.slide = Math.abs(vl) / 120
  c.vf = vf
  c.vl = vl
  c.vx = fx * vf - fy * vl
  c.vy = fy * vf + fx * vl
  c.x += c.vx * dt
  c.y += c.vy * dt
}

// 코스 정보(위치·진행도·옆으로 얼마나 벗어났는지) 갱신. 필요하면 벽(타이어 월)도 처리한다.
export function trackInfo(c, tr, full = false) {
  const n = nearest(tr, c.x, c.y, full ? -1 : c.idx, 28)
  c.idx = n.idx
  c.lat = n.lat
  c.dist = n.dist
  const wall = tr.width / 2 + 190
  if (n.dist > wall) {
    const nx = (c.x - n.cx) / n.dist
    const ny = (c.y - n.cy) / n.dist
    c.x = n.cx + nx * wall
    c.y = n.cy + ny * wall
    const vn = c.vx * nx + c.vy * ny
    if (vn > 0) {
      c.vx -= nx * vn * 1.35
      c.vy -= ny * vn * 1.35
      c.hitFlash = Math.min(1, vn / 400)
      c.bump = Math.max(c.bump, vn)
      c.hitX = c.x
      c.hitY = c.y
    }
    c.dist = wall
  }
  let d = n.fidx - c.lastF
  const N = tr.N
  if (d > N / 2) d -= N
  if (d < -N / 2) d += N
  c.prog += d
  c.lastF = n.fidx
  c.fidx = n.fidx
}

// ---- AI ----
export function aiDrive(c, tr, cars, dt, race) {
  const N = tr.N
  const speed = speedOf(c)
  const idx = c.idx
  // 앞차 피하기: 앞쪽 가까이에 같은 선(라인)을 달리는 차가 있으면 옆으로 비킨다
  let blockSpeed = Infinity
  let dodge = null
  for (const o of cars) {
    if (o === c) continue
    let dp = o.prog - c.prog
    if (dp <= 0 || dp * tr.spacing > 300) continue
    const gap = dp * tr.spacing
    const dl = o.lat - c.lat
    if (Math.abs(dl) < 52) {
      if (!dodge || gap < dodge.gap) dodge = { gap, o, dl }
      if (gap < 110) blockSpeed = Math.min(blockSpeed, speedOf(o) * 0.985)
    }
  }
  const lim = tr.width / 2 - 42
  if (dodge) {
    const side = dodge.dl > 0 ? -1 : dodge.dl < 0 ? 1 : (c.index % 2 ? 1 : -1)
    c.laneTarget = clamp(dodge.o.lat + side * 78, -lim, lim)
  } else {
    c.laneTarget = c.baseLane
  }
  c.laneOff += clamp(c.laneTarget - c.laneOff, -150 * dt, 150 * dt)
  // 목표 지점 (조금 앞의 중심선 + 옆 오프셋)
  const look = 170 + speed * 0.26
  const lf = c.fidx + look / tr.spacing
  const tp = pointAt(tr, lf, c.laneOff)
  const want = Math.atan2(tp.y - c.y, tp.x - c.x)
  const diff = wrapA(want - c.a)
  c.steerTarget = clamp(diff * 2.6, -1, 1)
  // 속도표 (브레이킹 구간이 미리 반영돼 있다)
  const sk = (c.skillEff ?? c.skill) * (1 - 0.35 * c.damage)
  const vi = Math.floor(c.fidx + 3 + speed / 260) % N
  let vt = Math.min(tr.vprof[vi] * sk, 1100 * sk)
  vt = Math.min(vt, blockSpeed)
  if (c.surf !== 'track') vt = Math.min(vt, 520)
  if (c.finished) vt = Math.min(vt, 420)
  c.thr = clamp((vt - speed) / 70 + 0.25, 0, 1)
  c.brk = clamp((speed - vt - 15) / 110, 0, 1)
  if (c.thr > 0.01) c.brk = 0
  // 코너를 빠져나오며 가속할 때만 부스터를 쓴다 (게이지가 충분할 때)
  c.boosting = c.boost > 0.12 && c.thr > 0.95 && speed < vt - 90 && Math.abs(c.steerTarget) < 0.3 && c.surf === 'track'
  // 너무 틀어져 있으면(스핀) 감속
  if (Math.abs(diff) > 1.2) { c.thr = 0.2; c.brk = Math.abs(diff) > 2 ? 0.5 : 0 }
}

// ---- 차량 충돌 (원 3개로 근사) ----
const OFFS = [-20, 0, 20]
export function collide(a, b) {
  let hit = false
  const af = [Math.cos(a.a), Math.sin(a.a)]
  const bf = [Math.cos(b.a), Math.sin(b.a)]
  for (const oa of OFFS) {
    for (const ob of OFFS) {
      const ax = a.x + af[0] * oa
      const ay = a.y + af[1] * oa
      const bx = b.x + bf[0] * ob
      const by = b.y + bf[1] * ob
      const dx = bx - ax
      const dy = by - ay
      const d = Math.hypot(dx, dy)
      const R = 27
      if (d < R && d > 0.001) {
        const nx = dx / d
        const ny = dy / d
        const push = (R - d) * 0.5
        a.x -= nx * push; a.y -= ny * push
        b.x += nx * push; b.y += ny * push
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (rv < 0) {
          const j = -rv * 0.55
          a.vx -= nx * j; a.vy -= ny * j
          b.vx += nx * j; b.vy += ny * j
          if (-rv > a.bump) { a.hitX = (ax + bx) / 2; a.hitY = (ay + by) / 2 }
          if (-rv > b.bump) { b.hitX = (ax + bx) / 2; b.hitY = (ay + by) / 2 }
          a.bump = Math.max(a.bump, -rv)
          b.bump = Math.max(b.bump, -rv)
          // 부딪힌 위치에 따라 차가 돌아간다 (앞쪽을 맞으면 코가 밀려난다)
          const cross = (af[0] * ny - af[1] * nx)
          const crossB = (bf[0] * ny - bf[1] * nx)
          a.a += clamp(-oa * cross * -rv * 0.00005, -0.2, 0.2)
          b.a += clamp(ob * crossB * -rv * 0.00005, -0.2, 0.2)
        }
        hit = true
      }
    }
  }
  return hit
}

// ---- 그리기 ----
export function drawCar(ctx, c, t, shadow = true) {
  const team = c.team
  ctx.save()
  ctx.translate(c.x, c.y)
  ctx.rotate(c.a)
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)'
    ctx.beginPath()
    ctx.ellipse(-2, 5, 36, 17, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  if (c.boostOn) {
    const L = 34 + Math.random() * 26
    ctx.fillStyle = 'rgba(255,140,30,0.85)'
    ctx.beginPath(); ctx.moveTo(-30, -5); ctx.lineTo(-30 - L, 0); ctx.lineTo(-30, 5); ctx.closePath(); ctx.fill()
    ctx.fillStyle = 'rgba(120,200,255,0.95)'
    ctx.beginPath(); ctx.moveTo(-30, -3); ctx.lineTo(-30 - L * 0.62, 0); ctx.lineTo(-30, 3); ctx.closePath(); ctx.fill()
  }
  // 바퀴 (앞바퀴는 조향 방향으로 살짝 꺾인다)
  const st = c.steer * 0.45
  ctx.fillStyle = '#15171b'
  for (const [wx, wy, ww, wh, rot] of [[17, -15, 13, 8, st], [17, 15, 13, 8, st], [-17, -15, 15, 9, 0], [-17, 15, 15, 9, 0]]) {
    if (wx > 0 && c.wheelLost && Math.sign(wy) === c.wheelLost) continue // 떨어져 나간 바퀴
    ctx.save()
    ctx.translate(wx, wy)
    ctx.rotate(rot)
    ctx.fillRect(-ww / 2, -wh / 2, ww, wh)
    ctx.restore()
  }
  // 리어윙
  ctx.fillStyle = team.accent
  ctx.fillRect(-32, -13, 6, 26)
  ctx.fillStyle = '#15171b'
  ctx.fillRect(-33, -13, 2, 26)
  // 차체
  ctx.fillStyle = team.body
  ctx.beginPath()
  ctx.moveTo(-26, -7)
  ctx.lineTo(-6, -9)
  ctx.lineTo(10, -5)
  ctx.lineTo(30, -2.4)
  ctx.lineTo(30, 2.4)
  ctx.lineTo(10, 5)
  ctx.lineTo(-6, 9)
  ctx.lineTo(-26, 7)
  ctx.closePath()
  ctx.fill()
  // 사이드 포드
  ctx.fillRect(-12, -12, 16, 4)
  ctx.fillRect(-12, 8, 16, 4)
  // 줄무늬
  ctx.fillStyle = team.accent
  ctx.fillRect(-24, -1.6, 44, 3.2)
  // 프런트윙 (부러지면 그려지지 않는다)
  if (!c.wingLost) {
    ctx.fillStyle = team.accent
    ctx.fillRect(27, -14, 5, 28)
    ctx.fillStyle = team.body
    ctx.fillRect(28, -14, 2, 28)
  } else {
    ctx.fillStyle = team.accent
    ctx.fillRect(27, c.dmgSide > 0 ? 2 : -14, 3, 12)
  }
  // 찌그러진 자국
  if (c.damage > 0.2) {
    ctx.fillStyle = `rgba(10,10,12,${Math.min(0.55, c.damage * 0.7)})`
    ctx.fillRect(2, c.dmgSide > 0 ? 2 : -9, 18, 7)
    ctx.fillRect(-18, c.dmgSide > 0 ? -8 : 3, 10, 5)
  }
  // 콕핏 + 헬멧
  ctx.fillStyle = '#101216'
  ctx.beginPath()
  ctx.ellipse(1, 0, 7, 4.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = c.isPlayer ? '#ffe14a' : '#f3f3f3'
  ctx.beginPath()
  ctx.arc(1, 0, 3.2, 0, Math.PI * 2)
  ctx.fill()
  // 충돌 번쩍임 / 브레이크 등
  if (c.brk > 0.3) {
    ctx.fillStyle = '#ff2a2a'
    ctx.fillRect(-27, -3, 3, 6)
  }
  if (c.hitFlash > 0.05) {
    ctx.fillStyle = `rgba(255,255,255,${c.hitFlash * 0.6})`
    ctx.fillRect(-30, -16, 64, 32)
  }
  ctx.restore()
}

// 프레임 끝에서 한 번: 이번 프레임의 최대 충격(c.bump)으로 파손을 계산한다.
// 가벼운 접촉(충격 75 미만)은 피해가 없다. scale 은 난이도별 배율.
export function settleDamage(c, scale = 1) {
  const imp = c.bump
  if (imp < 75) return
  c.damage = Math.min(0.92, c.damage + ((imp - 60) / 2600) * scale)
  c.hitFlash = Math.max(c.hitFlash, Math.min(1, imp / 380))
  if (!c.dmgSide) c.dmgSide = Math.random() < 0.5 ? -1 : 1
  c.events.push({ type: 'hit', power: imp, x: c.hitX || c.x, y: c.hitY || c.y })
  const eff = imp * scale
  if (!c.wingLost && (eff > 240 || c.damage > 0.16)) { c.wingLost = true; c.events.push({ type: 'wing' }) }
  if (!c.wheelLost && (c.damage > 0.6 || eff > 800)) { c.wheelLost = c.dmgSide; c.events.push({ type: 'wheel', side: c.dmgSide }) }
}

// 카트: 작고 낮은 차체, 노출된 바퀴, 핸들
export function drawKart(ctx, c, t, shadow = true) {
  const team = c.team
  ctx.save()
  ctx.translate(c.x, c.y)
  ctx.rotate(c.a)
  ctx.scale(0.78, 0.78)
  if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(-1, 5, 30, 17, 0, 0, Math.PI * 2); ctx.fill() }
  const st = c.steer * 0.5
  ctx.fillStyle = '#15171b'
  for (const [wx, wy, ww, wh, rot] of [[15, -17, 13, 9, st], [15, 17, 13, 9, st], [-15, -17, 15, 10, 0], [-15, 17, 15, 10, 0]]) {
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(rot); ctx.fillRect(-ww / 2, -wh / 2, ww, wh); ctx.restore()
  }
  // 프레임 + 카울
  ctx.fillStyle = '#2a2d34'; ctx.fillRect(-20, -12, 34, 24)
  ctx.fillStyle = team.body
  ctx.beginPath(); ctx.moveTo(-18, -10); ctx.lineTo(14, -9); ctx.quadraticCurveTo(26, 0, 14, 9); ctx.lineTo(-18, 10); ctx.closePath(); ctx.fill()
  ctx.fillStyle = team.accent; ctx.fillRect(-18, -2, 32, 4)
  // 범퍼
  ctx.fillStyle = '#d8dbe2'; ctx.fillRect(22, -13, 4, 26); ctx.fillRect(-24, -9, 4, 18)
  // 핸들 + 번호판
  ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(10, 0); ctx.lineTo(6, 6); ctx.stroke()
  ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.arc(-4, 0, 7, 0, 7); ctx.fill()
  ctx.fillStyle = c.isPlayer ? '#ffe14a' : team.body; ctx.beginPath(); ctx.arc(-4, 0, 5.2, 0, 7); ctx.fill()
  ctx.fillStyle = '#111'; ctx.fillRect(-7, -1.2, 6, 2.4)
  if (c.brk > 0.3) { ctx.fillStyle = '#ff2a2a'; ctx.fillRect(-26, -3, 3, 6) }
  if (c.boostOn) { ctx.fillStyle = 'rgba(255,170,60,0.9)'; ctx.beginPath(); ctx.moveTo(-24, -4); ctx.lineTo(-24 - 18 - Math.random() * 14, 0); ctx.lineTo(-24, 4); ctx.fill() }
  if (c.hitFlash > 0.05) { ctx.fillStyle = `rgba(255,255,255,${c.hitFlash * 0.6})`; ctx.fillRect(-28, -16, 56, 32) }
  ctx.restore()
}
