// 아레나(맵) + 충돌: 상자 모양(AABB) 장애물, 원형 몸통 이동 충돌, 광선(총알/시야) 검사
import * as THREE from 'three'

export const HALF = 42 // 아레나 반변 길이
const WALL_H = 7

function canvasTex(w, h, draw, rep = null) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (rep) t.repeat.set(rep[0], rep[1])
  return t
}
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

export function buildArena(scene) {
  const colliders = []
  const r = rng(7)
  // 바닥: 콘크리트 타일
  const floorTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#979dab'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 1400; i++) { const v = 130 + Math.floor(r() * 40); g.fillStyle = `rgb(${v},${v + 2},${v + 8})`; g.fillRect(r() * w, r() * h, 2, 2) }
    g.strokeStyle = 'rgba(30,34,42,0.7)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3)
    g.strokeStyle = 'rgba(255,210,70,0.55)'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(26, h / 2); g.moveTo(w - 26, h / 2); g.lineTo(w, h / 2); g.stroke()
  }, [HALF * 2 / 4, HALF * 2 / 4])
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ map: floorTex }))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  // 벽 텍스처
  const wallTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#566178'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#6a7690'; for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 3, 3, 58, h - 6)
    g.fillStyle = '#e8b030'; g.fillRect(0, h - 14, w, 8)
    g.fillStyle = '#20242c'; for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 8, h - 14, 8, 8)
  }, [HALF * 2 / 8, 1])
  const crateTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#9a6b3d'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#8a5c33' : '#a87848'; g.fillRect(0, i * 11, w, 10) }
    g.strokeStyle = '#4a2f18'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8)
    g.beginPath(); g.moveTo(4, 4); g.lineTo(w - 4, h - 4); g.moveTo(w - 4, 4); g.lineTo(4, h - 4); g.stroke()
  })
  const pillarTex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#7d8799'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#c93c3c'; g.fillRect(0, 24, w, 10)
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 34, w, 4)
  })

  const addBox = (cx, cz, sx, sy, sz, mat, y0 = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat)
    m.position.set(cx, y0 + sy / 2, cz)
    scene.add(m)
    colliders.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, minY: y0, maxY: y0 + sy })
    return m
  }
  const wallMat = (len) => { const t = wallTex.clone(); t.needsUpdate = true; t.repeat.set(len / 8, 1); return new THREE.MeshLambertMaterial({ map: t }) }
  // 사방 벽
  addBox(0, -HALF - 1, HALF * 2 + 4, WALL_H, 2, wallMat(HALF * 2))
  addBox(0, HALF + 1, HALF * 2 + 4, WALL_H, 2, wallMat(HALF * 2))
  addBox(-HALF - 1, 0, 2, WALL_H, HALF * 2, wallMat(HALF * 2))
  addBox(HALF + 1, 0, 2, WALL_H, HALF * 2, wallMat(HALF * 2))
  // 엄폐물: 상자
  const crate = new THREE.MeshLambertMaterial({ map: crateTex })
  const crates = [
    [-12, -6, 2.4, 1.2, 2.4], [-14.5, -6, 2.4, 2.4, 2.4], [12, 7, 2.4, 1.2, 2.4], [14.5, 7, 2.4, 2.4, 2.4],
    [0, -16, 3.2, 1.2, 3.2], [0, 17, 3.2, 1.2, 3.2], [-24, 14, 2.6, 2.4, 2.6], [24, -14, 2.6, 2.4, 2.6],
    [-26, -20, 2.4, 1.2, 2.4], [27, 21, 2.4, 1.2, 2.4], [-8, 26, 2.4, 2.4, 2.4], [9, -27, 2.4, 2.4, 2.4],
    [-33, 2, 2.4, 1.2, 4.8], [33, -3, 2.4, 1.2, 4.8], [17, 28, 2.4, 1.2, 2.4], [-18, -28, 2.4, 1.2, 2.4],
  ]
  for (const [x, z, sx, sy, sz] of crates) addBox(x, z, sx, sy, sz, crate)
  // 기둥 · 낮은 벽
  const pil = new THREE.MeshLambertMaterial({ map: pillarTex })
  for (const [x, z] of [[-6, 0], [6, 0], [0, 6], [0, -6]]) addBox(x, z, 1.6, 5, 1.6, pil)
  const low = new THREE.MeshLambertMaterial({ color: 0x8590a4 })
  addBox(-20, 4, 8, 1.3, 0.8, low)
  addBox(20, -4, 8, 1.3, 0.8, low)
  addBox(6, 20, 0.8, 1.3, 8, low)
  addBox(-6, -20, 0.8, 1.3, 8, low)
  // 중앙 단상 (점프해서 올라갈 수 있다)
  addBox(0, 0, 5, 0.6, 5, new THREE.MeshLambertMaterial({ color: 0x7b6a3a }))
  // 천장 조명 기둥(장식)
  return { colliders }
}

// ---- 충돌 도우미 ----
// 원(x,z,반지름 r) 이 상자들과 겹치면 밀어낸다. 발 높이(feetY)보다 낮은 상자(계단/상자 위)는 무시.
export function resolveXZ(colliders, p, r, feetY, height = 1.8, step = 0.45) {
  for (let it = 0; it < 3; it++) {
    for (const b of colliders) {
      if (b.maxY <= feetY + step || b.minY >= feetY + height) continue
      const cx = Math.max(b.minX, Math.min(p.x, b.maxX))
      const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ))
      let dx = p.x - cx
      let dz = p.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= r * r) continue
      if (d2 < 1e-8) {
        // 중심이 상자 안: 가장 가까운 면으로
        const l = p.x - b.minX, rr = b.maxX - p.x, t = p.z - b.minZ, bt = b.maxZ - p.z
        const m = Math.min(l, rr, t, bt)
        if (m === l) p.x = b.minX - r; else if (m === rr) p.x = b.maxX + r; else if (m === t) p.z = b.minZ - r; else p.z = b.maxZ + r
        continue
      }
      const d = Math.sqrt(d2)
      p.x = cx + (dx / d) * r
      p.z = cz + (dz / d) * r
    }
  }
}
// 서 있을 수 있는 바닥 높이 (바닥 0 또는 올라설 수 있는 상자 윗면)
export function groundAt(colliders, x, z, r, feetY, step = 0.45) {
  let g = 0
  for (const b of colliders) {
    if (b.maxY > feetY + step) continue
    if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ && b.maxY > g) g = b.maxY
  }
  return g
}
// 광선 vs 상자들: 가장 가까운 충돌 거리 (없으면 Infinity)
export function rayWorld(colliders, ox, oy, oz, dx, dy, dz, maxD = 200) {
  let best = maxD
  for (const b of colliders) {
    let t0 = 0
    let t1 = best
    const o = [ox, oy, oz], d = [dx, dy, dz], mn = [b.minX, b.minY, b.minZ], mx = [b.maxX, b.maxY, b.maxZ]
    let ok = true
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) { ok = false; break } continue }
      let a = (mn[i] - o[i]) / d[i]
      let c = (mx[i] - o[i]) / d[i]
      if (a > c) { const t = a; a = c; c = t }
      t0 = Math.max(t0, a)
      t1 = Math.min(t1, c)
      if (t0 > t1) { ok = false; break }
    }
    if (ok && t0 < best) best = t0
  }
  return best
}
