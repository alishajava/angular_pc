// 아레나(맵) + 충돌: 상자 모양(AABB) 장애물, 원형 몸통 이동 충돌, 광선(총알/시야) 검사
import * as THREE from 'three'

export const HALF = 42 // 아레나 반변 길이
const WALL_H = 7

export function canvasTex(w, h, draw, rep = null) {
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
export const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

// 훈련장(원래 아레나): root 그룹에 붙이고, 충돌 상자는 colliders 배열에 넣는다
export function buildArenaInto(root, colliders) {
  const r = rng(7)
  // 바닥: 콘크리트 패널 (2×2 칸마다 색이 조금씩 다르고, 이음매·볼트·얼룩이 있다)
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f96a6'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const v = Math.floor(r() * 18) - 9
      g.fillStyle = `rgb(${147 + v},${153 + v},${167 + v})`
      g.fillRect(i * 256 + 4, j * 256 + 4, 248, 248)
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(i * 256 + 4, j * 256 + 4, 248, 3); g.fillRect(i * 256 + 4, j * 256 + 4, 3, 248)
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(i * 256 + 4, j * 256 + 249, 248, 3); g.fillRect(i * 256 + 249, j * 256 + 4, 3, 248)
      g.fillStyle = '#5b6070'
      for (const [bx, by] of [[14, 14], [242, 14], [14, 242], [242, 242]]) { g.beginPath(); g.arc(i * 256 + bx, j * 256 + by, 4, 0, 6.3); g.fill() }
    }
    for (let i = 0; i < 4200; i++) { const v = 120 + Math.floor(r() * 60); g.fillStyle = `rgba(${v},${v + 2},${v + 8},0.55)`; g.fillRect(r() * w, r() * h, 2, 2) }
    for (let i = 0; i < 7; i++) { const x = r() * w, y = r() * h, rad = 20 + r() * 50; const gr = g.createRadialGradient(x, y, 2, x, y, rad); gr.addColorStop(0, 'rgba(40,36,34,0.28)'); gr.addColorStop(1, 'rgba(40,36,34,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2) }
    g.strokeStyle = 'rgba(30,34,42,0.75)'; g.lineWidth = 6; g.strokeRect(2, 2, w - 4, h - 4)
    g.strokeStyle = 'rgba(30,34,42,0.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke()
  }, [HALF * 2 / 8, HALF * 2 / 8])
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ map: floorTex }))
  floor.rotation.x = -Math.PI / 2
  root.add(floor)
  // 벽 텍스처: 패널 4장마다 이음매·환기구·볼트, 아래엔 노랑/검정 경고띠와 때
  const wallTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#4c566c'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++) {
      const x0 = i * 128
      const gr = g.createLinearGradient(0, 0, 0, h)
      gr.addColorStop(0, '#6e7a96'); gr.addColorStop(1, '#58637c')
      g.fillStyle = gr; g.fillRect(x0 + 4, 4, 120, h - 30)
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x0 + 4, 4, 120, 3)
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x0 + 4, h - 29, 120, 3)
      g.fillStyle = '#39404f'
      for (const [bx, by] of [[12, 12], [116, 12], [12, h - 40], [116, h - 40]]) { g.beginPath(); g.arc(x0 + bx, by, 3, 0, 6.3); g.fill() }
      if (i % 2 === 0) { // 환기구
        g.fillStyle = '#2b303b'; g.fillRect(x0 + 30, 70, 68, 44)
        g.fillStyle = '#4a5266'; for (let k = 0; k < 6; k++) g.fillRect(x0 + 32, 74 + k * 7, 64, 3)
      } else { // 표지판 줄
        g.fillStyle = '#2b303b'; g.fillRect(x0 + 24, 62, 80, 22)
        g.fillStyle = '#e8b030'; g.fillRect(x0 + 30, 69, 40, 8); g.fillStyle = '#c93c3c'; g.fillRect(x0 + 76, 69, 22, 8)
      }
    }
    const dirt = g.createLinearGradient(0, h - 70, 0, h); dirt.addColorStop(0, 'rgba(30,26,22,0)'); dirt.addColorStop(1, 'rgba(30,26,22,0.45)')
    g.fillStyle = dirt; g.fillRect(0, h - 70, w, 70)
    g.fillStyle = '#e8b030'; g.fillRect(0, h - 22, w, 14)
    g.fillStyle = '#20242c'; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(i * 16, h - 8); g.lineTo(i * 16 + 8, h - 8); g.lineTo(i * 16 + 16, h - 22); g.lineTo(i * 16 + 8, h - 22); g.closePath(); g.fill() }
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
    root.add(m)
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
  // ---- 장식 (충돌 없음) ----
  // 바닥 표식: 중앙 링, 사방의 경고 구역
  const decal = (w, h, draw, x, z, rot = 0) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(64, Math.round(512 * h / w))
    draw(c.getContext('2d'), c.width, c.height)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, 0.012, z)
    root.add(m)
  }
  decal(17, 17, (g, w, h) => {
    g.translate(w / 2, h / 2)
    g.strokeStyle = 'rgba(255,214,80,0.9)'; g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 238, 0, 6.3); g.stroke()
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 8; g.setLineDash([26, 18]); g.beginPath(); g.arc(0, 0, 196, 0, 6.3); g.stroke(); g.setLineDash([])
    g.fillStyle = 'rgba(255,214,80,0.9)'
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(-18, -240); g.lineTo(18, -240); g.lineTo(0, -205); g.closePath(); g.fill() }
  }, 0, 0)
  const hazard = (g, w, h) => {
    g.fillStyle = 'rgba(20,22,28,0.85)'; g.fillRect(0, 0, w, h)
    g.save(); g.beginPath(); g.rect(10, 10, w - 20, h - 20); g.clip()
    g.fillStyle = 'rgba(240,184,40,0.95)'
    for (let x = -h; x < w + h; x += 44) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 22, h); g.lineTo(x + 22 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill() }
    g.restore()
    g.strokeStyle = 'rgba(240,184,40,0.95)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10)
  }
  decal(12, 3, hazard, 0, -HALF + 2.2); decal(12, 3, hazard, 0, HALF - 2.2)
  decal(12, 3, hazard, -HALF + 2.2, 0, Math.PI / 2); decal(12, 3, hazard, HALF - 2.2, 0, Math.PI / 2)
  // 벽 윗부분 조명띠 + 윗단 + 모서리 기둥
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff1c9 })
  const capMat = new THREE.MeshLambertMaterial({ color: 0x2d3340 })
  const L = HALF * 2
  for (const [x, z, sx, sz] of [[0, -HALF + 0.08, L, 0.12], [0, HALF - 0.08, L, 0.12], [-HALF + 0.08, 0, 0.12, L], [HALF - 0.08, 0, 0.12, L]]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.16, sz), lightMat); strip.position.set(x, WALL_H - 1.1, z); root.add(strip)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(sx === 0.12 ? 0.5 : L, 0.45, sz === 0.12 ? 0.5 : L), capMat); cap.position.set(x * 1.0, WALL_H - 0.22, z * 1.0); root.add(cap)
  }
  for (const [x, z] of [[-HALF + 0.6, -HALF + 0.6], [HALF - 0.6, -HALF + 0.6], [-HALF + 0.6, HALF - 0.6], [HALF - 0.6, HALF - 0.6]]) addBox(x, z, 1.2, WALL_H, 1.2, pil)
  // 하늘: 그라데이션 돔 + 멀리 보이는 도시 스카이라인 (벽 위로 건물 윗부분이 보인다)
  const skyTex = canvasTex(16, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#2f5d9e'); gr.addColorStop(0.45, '#6f9bd0'); gr.addColorStop(0.8, '#bcd0e6'); gr.addColorStop(1, '#e8e4dc')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
  })
  skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping
  const dome = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }))
  dome.renderOrder = -2
  root.add(dome)
  const cityTex = canvasTex(2048, 256, (g, w, h) => {
    const rr = rng(99)
    let x = 0
    while (x < w) {
      const bw = 40 + Math.floor(rr() * 90), bh = 70 + Math.floor(rr() * 160)
      const shade = 88 + Math.floor(rr() * 26)
      g.fillStyle = `rgb(${shade},${shade + 14},${shade + 34})`
      g.fillRect(x, h - bh, bw, bh)
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x, h - bh, 4, bh)
      for (let wy = h - bh + 10; wy < h - 8; wy += 14) for (let wx = x + 8; wx < x + bw - 8; wx += 12) if (rr() < 0.28) { g.fillStyle = 'rgba(255,236,168,0.85)'; g.fillRect(wx, wy, 5, 7) }
      if (rr() < 0.3) { g.fillStyle = `rgb(${shade},${shade + 14},${shade + 34})`; g.fillRect(x + bw / 2 - 2, h - bh - 26, 4, 26) }
      x += bw + Math.floor(rr() * 14)
    }
  })
  cityTex.wrapS = THREE.RepeatWrapping; cityTex.wrapT = THREE.ClampToEdgeWrapping; cityTex.repeat.set(1, 1)
  const city = new THREE.Mesh(new THREE.CylinderGeometry(200, 200, 80, 64, 1, true), new THREE.MeshBasicMaterial({ map: cityTex, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false }))
  city.position.y = 38
  city.renderOrder = -1
  root.add(city)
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
