// 적: 상자 인간형 모델 · 종류별 능력치 · AI(추격 / 사격 / 근접) · 광선 충돌
import * as THREE from 'three'
import { resolveXZ, rayWorld } from './world.js'

export const ETYPES = {
  grunt: { name: '병사', hp: 70, speed: 3.5, scale: 1.0, body: '#3d6b48', head: '#d9b48f', range: 30, keep: 15, fireRate: 1.1, burst: 1, dmg: 5, acc: 0.6, score: 100, melee: false },
  runner: { name: '돌격병', hp: 42, speed: 6.4, scale: 0.95, body: '#a83a3a', head: '#e0b890', range: 2, keep: 0, fireRate: 0.9, burst: 0, dmg: 10, acc: 1, score: 120, melee: true },
  ally: { name: '알파', hp: 160, speed: 4.6, scale: 1.0, body: '#2f6fd0', head: '#e0b890', range: 38, keep: 13, fireRate: 0.6, burst: 2, dmg: 13, acc: 0.72, score: 0, melee: false },
  ally2: { name: '브라보', hp: 160, speed: 4.6, scale: 1.0, body: '#1f9a96', head: '#d9b48f', range: 38, keep: 13, fireRate: 0.6, burst: 2, dmg: 13, acc: 0.72, score: 0, melee: false },
  heavy: { name: '중무장', hp: 340, speed: 2.1, scale: 1.4, body: '#4a4f66', head: '#8d93a6', range: 34, keep: 18, fireRate: 1.8, burst: 3, dmg: 6, acc: 0.55, score: 400, melee: false },
}

const lam = (c) => new THREE.MeshLambertMaterial({ color: c })
export function makeEnemy(type) {
  const def = ETYPES[type]
  const s = def.scale
  const g = new THREE.Group()
  const mats = []
  const mk = (w, h, d, color, x, y, z, parent = g) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color))
    m.position.set(x, y, z)
    parent.add(m)
    mats.push(m.material)
    return m
  }
  // 다리 (엉덩이 축에서 흔들린다)
  const legs = []
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group()
    piv.position.set(sx * 0.13, 0.78, 0)
    g.add(piv)
    mk(0.19, 0.78, 0.22, '#2a2e36', 0, -0.39, 0, piv)
    legs.push(piv)
  }
  mk(0.52, 0.68, 0.3, def.body, 0, 1.12, 0) // 몸통
  mk(0.54, 0.12, 0.32, '#23262d', 0, 0.84, 0) // 벨트
  const head = mk(0.27, 0.27, 0.27, def.head, 0, 1.64, 0)
  mk(0.29, 0.09, 0.05, '#15171b', 0, 1.67, 0.14) // 바이저
  mk(0.3, 0.1, 0.3, def.body, 0, 1.78, 0) // 헬멧
  // 팔 + 총
  const armL = new THREE.Group()
  armL.position.set(-0.34, 1.38, 0)
  g.add(armL)
  mk(0.14, 0.55, 0.16, def.body, 0, -0.27, 0, armL)
  const armR = new THREE.Group()
  armR.position.set(0.34, 1.38, 0)
  g.add(armR)
  mk(0.14, 0.5, 0.16, def.body, 0, -0.25, 0, armR)
  if (!def.melee) {
    mk(0.07, 0.1, 0.34, '#1b1d22', 0.34, 1.12, 0.3) // 총몸
    mk(0.035, 0.035, 0.28, '#4d535f', 0.34, 1.14, 0.58) // 총열
    mk(0.045, 0.14, 0.06, '#15171b', 0.34, 1.02, 0.28) // 탄창
    mk(0.06, 0.09, 0.2, '#3a2a18', 0.34, 1.1, 0.1) // 개머리판
    const gun = null
    armR.rotation.x = -1.25
    armL.rotation.x = -1.1
    armL.position.x = -0.3
    void gun
  } else {
    armR.rotation.x = -0.4
    armL.rotation.x = -0.4
  }
  g.scale.setScalar(s)
  const hp = def.hp
  return {
    type, def, group: g, legs, armL, armR, head, mats,
    hp, maxHp: hp, x: 0, z: 0, y: 0, yaw: 0, phase: Math.random() * 6, flash: 0,
    dead: false, deadT: 0, los: false, losT: Math.random() * 0.3, shootCd: 1.4 + Math.random() * 1.2, burstLeft: 0, burstT: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: 1 + Math.random() * 2, sideT: 0, sideDir: 1, meleeCd: 0, lastX: 0, lastZ: 0, hitR: 0.4 * s,
  }
}

export function setEnemyPos(e, x, z) {
  e.x = x; e.z = z
  e.lastX = x; e.lastZ = z
  e.group.position.set(x, 0, z)
}

// 광선 vs 적: 머리(구) 먼저, 그다음 몸통(세로 원기둥). {t, head} 또는 null
export function rayEnemy(e, ox, oy, oz, dx, dy, dz, maxT) {
  if (e.dead) return null
  const s = e.def.scale
  let best = null
  // 머리
  const hc = { x: e.x, y: 1.66 * s, z: e.z }
  const hr = 0.22 * s
  {
    const lx = ox - hc.x, ly = oy - hc.y, lz = oz - hc.z
    const b = lx * dx + ly * dy + lz * dz
    const c = lx * lx + ly * ly + lz * lz - hr * hr
    const disc = b * b - c
    if (disc >= 0) {
      const t = -b - Math.sqrt(disc)
      if (t > 0 && t < maxT) best = { t, head: true }
    }
  }
  // 몸통
  const r = e.hitR
  const a = dx * dx + dz * dz
  if (a > 1e-9) {
    const lx = ox - e.x, lz = oz - e.z
    const b = 2 * (lx * dx + lz * dz)
    const c = lx * lx + lz * lz - r * r
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const sq = Math.sqrt(disc)
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t <= 0 || t >= maxT) continue
        const y = oy + dy * t
        if (y >= 0.02 && y <= 1.5 * s) { if (!best || t < best.t) best = { t, head: false }; break }
      }
    }
  }
  return best
}

// 매 프레임 AI. env: { px, pz, py(눈높이), colliders, shoot(e), melee(e), others }
export function updateEnemy(e, dt, env) {
  const g = e.group
  if (e.dead) {
    e.deadT += dt
    const k = Math.min(1, e.deadT / 0.45)
    g.rotation.x = -k * 1.5
    g.position.y = -Math.max(0, e.deadT - 4) * 0.4
    for (const m of e.mats) { m.transparent = true; m.opacity = e.deadT > 3 ? Math.max(0, 1 - (e.deadT - 3)) : 1 }
    return
  }
  const def = e.def
  const dx = env.px - e.x
  const dz = env.pz - e.z
  const dist = Math.hypot(dx, dz)
  // 플레이어 쪽으로 몸을 돌린다
  const want = Math.atan2(dx, dz)
  let dy = want - e.yaw
  while (dy > Math.PI) dy -= Math.PI * 2
  while (dy < -Math.PI) dy += Math.PI * 2
  e.yaw += dy * Math.min(1, dt * 8)
  g.rotation.y = e.yaw
  // 피격 번쩍임
  e.flash = Math.max(0, e.flash - dt * 6)
  for (const m of e.mats) m.emissive.setRGB(e.flash, e.flash * 0.15, e.flash * 0.1)
  // 시야 검사
  e.losT -= dt
  if (e.losT <= 0) {
    e.losT = 0.2 + Math.random() * 0.1
    const ex = e.x, ey = 1.55 * def.scale, ez = e.z
    const tx = env.px - ex, ty = env.py - 0.35 - ey, tz = env.pz - ez
    const L = Math.hypot(tx, ty, tz)
    e.los = L < def.range + 4 && rayWorld(env.colliders, ex, ey, ez, tx / L, ty / L, tz / L, L) >= L - 0.2
  }
  // 이동 방향 결정
  let mx = dx / (dist || 1)
  let mz = dz / (dist || 1)
  let speed = def.speed
  e.strafeT -= dt
  if (!def.melee && e.los && dist < def.keep + 6) {
    // 사격 거리 안: 좌우로 움직이며 거리를 유지한다
    if (e.strafeT <= 0) { e.strafeDir = -e.strafeDir; e.strafeT = 1 + Math.random() * 2.2 }
    const px = -mz * e.strafeDir
    const pz = mx * e.strafeDir
    const approach = dist > def.keep ? 0.5 : dist < def.keep - 5 ? -0.7 : 0
    mx = px * 0.9 + mx * approach
    mz = pz * 0.9 + mz * approach
    speed *= 0.75
  }
  if (e.sideT > 0) {
    e.sideT -= dt
    const sx = -mz * e.sideDir
    const sz = mx * e.sideDir
    mx = sx; mz = sz
  }
  const ml = Math.hypot(mx, mz) || 1
  const step = speed * dt
  e.x += (mx / ml) * step
  e.z += (mz / ml) * step
  const p = { x: e.x, z: e.z }
  resolveXZ(env.colliders, p, e.hitR, 0, 1.8 * def.scale, 0.3)
  // 다른 적과 겹치지 않게
  for (const o of env.others) {
    if (o === e || o.dead) continue
    const ox = p.x - o.x
    const oz = p.z - o.z
    const d = Math.hypot(ox, oz)
    const min = e.hitR + o.hitR
    if (d > 0.001 && d < min) { p.x += (ox / d) * (min - d) * 0.5; p.z += (oz / d) * (min - d) * 0.5 }
  }
  const moved = Math.hypot(p.x - e.x, p.z - e.z)
  e.x = p.x
  e.z = p.z
  // 막혔으면 잠깐 옆으로 돌아간다
  if (step > 0 && Math.hypot(e.x - e.lastX, e.z - e.lastZ) < step * 0.25 && dist > 2) {
    if (e.sideT <= 0) { e.sideT = 0.5 + Math.random() * 0.5; e.sideDir = Math.random() < 0.5 ? -1 : 1 }
  }
  e.lastX = e.x
  e.lastZ = e.z
  void moved
  g.position.set(e.x, 0, e.z)
  // 걷는 모션
  e.phase += (speed / def.scale) * dt * 2.6
  const sw = Math.sin(e.phase) * 0.7
  e.legs[0].rotation.x = sw
  e.legs[1].rotation.x = -sw
  if (def.melee) { e.armL.rotation.x = -0.5 + Math.sin(e.phase + 1) * 0.9; e.armR.rotation.x = -0.5 - Math.sin(e.phase + 1) * 0.9 }
  // 공격
  if (def.melee) {
    e.meleeCd -= dt
    if (dist < 1.5 * def.scale + 0.5 && e.meleeCd <= 0) { e.meleeCd = def.fireRate; env.melee(e) }
  } else if (e.los && dist < def.range) {
    if (e.burstLeft > 0) {
      e.burstT -= dt
      if (e.burstT <= 0) { env.shoot(e); e.burstLeft--; e.burstT = 0.13 }
    } else {
      e.shootCd -= dt
      if (e.shootCd <= 0) {
        e.shootCd = def.fireRate * (0.8 + Math.random() * 0.6)
        e.burstLeft = Math.max(1, def.burst) - 1
        e.burstT = 0.13
        env.shoot(e)
      }
    }
  }
}
