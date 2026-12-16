// 스테이지(맵): 훈련장 · 무너진 도시 · 붉은 협곡 · 설산 레이더 기지 · 흑철 요새
// 각 스테이지는 그룹 하나에 모든 물체를 붙이고, 충돌 상자는 colliders 배열에 넣는다.
// 적은 길찾기 없이 곧장 다가오므로, 장애물은 볼록한 상자 위주로 두고 길은 넓게 남긴다.
import * as THREE from 'three'
import { buildArenaInto, canvasTex, rng, HALF } from './world.js'
import { mergeStatic } from './merge.js'

export const STAGE_LIST = [
  { id: 'arena', name: '훈련장', icon: '🎯', desc: '상자와 기둥이 있는 실내 훈련장' },
  { id: 'city', name: '무너진 도시', icon: '🏙️', desc: '부서진 차와 건물 사이의 시가전' },
  { id: 'canyon', name: '붉은 협곡', icon: '🏜️', desc: '바위 절벽 사이 좁은 골짜기' },
  { id: 'mountain', name: '설산 레이더 기지', icon: '🏔️', desc: '눈 내리는 침엽수림과 레이더 기지' },
  { id: 'fortress', name: '흑철 요새', icon: '🏴', desc: '해 질 녘 컨테이너와 벙커의 요새' },
]

// 조명·하늘 설정 (k: 전체 밝기 배율)
const LOOK = {
  arena: { bg: 0x8fa8c4, fog: [0x9db6d2, 55, 180], hemi: [0xeaf2ff, 0x8a8478], sun: 0xfff4e0, sunPos: [30, 60, 20], k: 1 },
  city: { bg: 0x9a948c, fog: [0xa8a096, 40, 150], hemi: [0xf2e6d8, 0x6a625a], sun: 0xffd9a8, sunPos: [-40, 45, 30], k: 0.95 },
  canyon: { bg: 0xe8b884, fog: [0xe2b88a, 60, 200], hemi: [0xffe8cc, 0x9a5a38], sun: 0xffe2b0, sunPos: [50, 70, -20], k: 1.08 },
  mountain: { bg: 0xc8d6e6, fog: [0xd4e0ec, 28, 120], hemi: [0xeef4ff, 0x9aa6b8], sun: 0xf4f8ff, sunPos: [20, 50, 40], k: 1.05 },
  fortress: { bg: 0x5a4058, fog: [0x6a4a5e, 45, 160], hemi: [0xffc8b0, 0x4a4050], sun: 0xff9a6a, sunPos: [-60, 22, -40], k: 0.88 },
}

// 하늘 반구(그라데이션) + 멀리 보이는 배경 띠(원기둥 안쪽 면에 그림)
function addSky(root, stops, backdrop) {
  const skyTex = canvasTex(16, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    stops.forEach(([p, c]) => gr.addColorStop(p, c))
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })
  skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping
  const dome = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }))
  dome.renderOrder = -2
  root.add(dome)
  if (backdrop) {
    const t = canvasTex(2048, 256, backdrop.draw)
    t.wrapT = THREE.ClampToEdgeWrapping
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(200, 200, backdrop.h, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false }))
    cyl.position.y = backdrop.y
    cyl.renderOrder = -1
    root.add(cyl)
  }
}

// 상자/장식 도우미
function kit(root, colliders) {
  const box = (cx, cz, sx, sy, sz, mat, y0 = 0, solid = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat)
    m.position.set(cx, y0 + sy / 2, cz)
    root.add(m)
    if (solid) colliders.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, minY: y0, maxY: y0 + sy })
    return m
  }
  const solid = (cx, cz, sx, sy, sz, y0 = 0) => colliders.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, minY: y0, maxY: y0 + sy })
  const mesh = (geo, mat, x, y, z, parent = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m }
  const ground = (tex, color = 0xffffff) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 40, HALF * 2 + 40), new THREE.MeshLambertMaterial({ map: tex, color }))
    f.rotation.x = -Math.PI / 2
    root.add(f)
  }
  const decal = (w, h, draw, x, z, rot = 0) => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = Math.max(64, Math.round(512 * h / w))
    draw(c.getContext('2d'), c.width, c.height)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    m.rotation.x = -Math.PI / 2
    m.rotation.z = rot
    m.position.set(x, 0.012, z)
    root.add(m)
  }
  return { box, solid, mesh, ground, decal }
}
const lam = (o) => new THREE.MeshLambertMaterial(o)
const glow = (c) => new THREE.MeshBasicMaterial({ color: c })

// 바위 텍스처 (지층 줄무늬)
function rockTex(base, line, seed, rep = [2, 2]) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed)
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 6 + Math.floor(r() * 14)) {
      g.fillStyle = line
      g.globalAlpha = 0.25 + r() * 0.35
      g.fillRect(0, y, w, 2 + r() * 4)
    }
    g.globalAlpha = 1
    for (let i = 0; i < 900; i++) { const v = Math.floor(r() * 50) - 25; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 260})`; g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3) }
    g.strokeStyle = 'rgba(0,0,0,0.28)'
    g.lineWidth = 1.5
    for (let i = 0; i < 14; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += r() * 26; g.lineTo(x, y) } g.stroke() }
  }, rep)
}

// 자동차 (차체 + 지붕 + 바퀴). rot: 0 이면 x 방향으로 길다, 1 이면 z 방향
function car(K, x, z, rot, color, burnt) {
  const body = lam({ color: burnt ? 0x2e2a28 : color })
  const glass = lam({ color: burnt ? 0x151515 : 0x2a3a4a })
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rot ? Math.PI / 2 : 0
  K.mesh(new THREE.BoxGeometry(4.2, 0.75, 1.9), body, 0, 0.72, 0, g)
  K.mesh(new THREE.BoxGeometry(2.2, 0.62, 1.72), body, -0.2, 1.4, 0, g)
  K.mesh(new THREE.BoxGeometry(2.24, 0.42, 1.74), glass, -0.2, 1.42, 0, g)
  K.mesh(new THREE.BoxGeometry(0.06, 0.18, 1.5), glow(burnt ? 0x3a2a20 : 0xfff2c0), 2.11, 0.8, 0, g) // 전조등
  K.mesh(new THREE.BoxGeometry(0.06, 0.16, 1.5), glow(burnt ? 0x2a1a18 : 0xc02020), -2.11, 0.8, 0, g)
  const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14)
  const wm = lam({ color: 0x151515 })
  for (const [wx, wz] of [[1.35, 0.85], [-1.35, 0.85], [1.35, -0.85], [-1.35, -0.85]]) { const w = K.mesh(wheel, wm, wx, 0.38, wz, g); w.rotation.x = Math.PI / 2 }
  if (burnt) K.mesh(new THREE.BoxGeometry(0.6, 0.35, 0.6), glow(0xff7a2a), 1.2, 1.2, 0, g) // 아직 타는 불씨
  K.mesh(new THREE.BoxGeometry(4.2, 0.01, 1.9), lam({ color: 0x000000, transparent: true, opacity: 0.25 }), 0, 0.02, 0, g)
  return g
}

// ---------------- 무너진 도시 ----------------
function buildCity(root, colliders) {
  const K = kit(root, colliders)
  const r = rng(31)
  // 아스팔트 + 도로 무늬
  K.ground(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#55585e'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 3000; i++) { const v = 70 + Math.floor(r() * 40); g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(r() * w, r() * h, 2, 2) }
    g.strokeStyle = 'rgba(20,20,22,0.6)'
    g.lineWidth = 1.2
    for (let i = 0; i < 6; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y) } g.stroke() }
  }, [12, 12]))
  // 중앙 차선 + 횡단보도 + 보도
  const lane = (g, w, h) => { g.fillStyle = 'rgba(240,200,60,0.85)'; for (let x = 0; x < w; x += 64) g.fillRect(x, h / 2 - 5, 36, 10) }
  K.decal(36, 1, lane, 0, -27); K.decal(36, 1, lane, 0, 27)
  K.decal(32, 1, lane, -30, 0, Math.PI / 2); K.decal(32, 1, lane, 30, 0, Math.PI / 2)
  const zebra = (g, w, h) => { g.fillStyle = 'rgba(235,235,230,0.85)'; for (let x = 8; x < w; x += 46) g.fillRect(x, 0, 26, h) }
  K.decal(10, 3, zebra, 0, -19); K.decal(10, 3, zebra, 0, 19); K.decal(10, 3, zebra, -21, 0, Math.PI / 2); K.decal(10, 3, zebra, 21, 0, Math.PI / 2)
  // 건물 외벽 텍스처
  const facade = (seed, lit) => canvasTex(256, 256, (g, w, h) => {
    const rr = rng(seed)
    g.fillStyle = '#d8d2c8'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = 'rgba(0,0,0,0.12)'
      g.fillRect(0, y + 28, w, 4)
      for (let x = 0; x < w; x += 32) {
        const broken = rr() < 0.12
        g.fillStyle = broken ? '#141414' : rr() < lit ? '#e8c878' : '#3a4656'
        g.fillRect(x + 6, y + 6, 20, 18)
        g.fillStyle = 'rgba(255,255,255,0.2)'
        g.fillRect(x + 6, y + 6, 20, 3)
      }
    }
    for (let i = 0; i < 6; i++) { const x = rr() * w, y = rr() * h, rad = 20 + rr() * 40; const gr = g.createRadialGradient(x, y, 2, x, y, rad); gr.addColorStop(0, 'rgba(20,16,14,0.55)'); gr.addColorStop(1, 'rgba(20,16,14,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2) }
  })
  const facades = [facade(1, 0.1), facade(2, 0.25), facade(3, 0.05)]
  const tints = [0xd8c8b0, 0xb8c0cc, 0xc8a890, 0xa8b0a0, 0xe0d8c8]
  // 재질은 외벽 3종 × 색 5종만 만들어 나눠 쓰고, 창문 반복 횟수는 상자 UV 를 늘려서 맞춘다 (나중에 한 덩어리로 합칠 수 있게)
  const bmats = {}
  const bmat = (i) => {
    const k = `${i % 3}-${i % tints.length}`
    if (!bmats[k]) bmats[k] = lam({ map: facades[i % 3], color: tints[i % tints.length] })
    return bmats[k]
  }
  const roofMat = lam({ color: 0x3a3a3e })
  const machineMat = lam({ color: 0x6a6e74 })
  const building = (cx, cz, sx, sy, sz, i) => {
    const m = K.box(cx, cz, sx, sy, sz, bmat(i))
    const uv = m.geometry.attributes.uv
    const rv = Math.max(1, Math.round(sy / 8))
    for (let v = 0; v < 24; v++) {
      if (v >= 8 && v < 16) continue // 윗면·아랫면은 그대로
      const ru = Math.max(1, Math.round((v < 8 ? sz : sx) / 8))
      uv.setXY(v, uv.getX(v) * ru, uv.getY(v) * rv)
    }
    K.box(cx, cz, sx + 0.4, 0.5, sz + 0.4, roofMat, sy, false) // 옥상 테두리
    if (r() < 0.5) K.box(cx + (r() - 0.5) * sx * 0.4, cz + (r() - 0.5) * sz * 0.4, 2, 1.4, 2, machineMat, sy + 0.5, false) // 옥상 기계실
  }
  // 바깥 테두리 건물들 (빈틈 없이)
  let i = 0
  for (let a = -48; a < 48; ) {
    const len = 8 + Math.floor(r() * 7)
    for (const [side, alongX] of [[-1, true], [1, true], [-1, false], [1, false]]) {
      const inner = 38 + r() * 3
      const D = 12
      const c = side * (inner + D / 2)
      const hgt = 9 + Math.floor(r() * 16)
      if (alongX) building(a + len / 2, c, len, hgt, D, i++)
      else building(c, a + len / 2, D, hgt, len, i++)
    }
    a += len
  }
  // 안쪽 네 블록
  building(-27, -27, 8, 12, 7, 5)
  building(27, -27, 8, 16, 7, 6)
  building(-27, 27, 8, 10, 7, 7)
  building(27, 27, 8, 14, 7, 8)
  // 중앙 분수 광장
  const stone = lam({ color: 0xb8b2a6 })
  const fount = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 0.7, 8), stone)
  fount.position.set(0, 0.35, 0)
  root.add(fount)
  K.solid(0, 0, 4.8, 0.7, 4.8)
  K.mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.08, 8), lam({ color: 0x4a7a9a }), 0, 0.62, 0)
  K.box(0, 0, 1.1, 3.2, 1.1, stone, 0.7)
  K.mesh(new THREE.SphereGeometry(0.6, 12, 8), lam({ color: 0x7a8a6a }), 0, 4.4, 0)
  // 부서진 차들 · 버스
  const cars = [[-10, -24, 0, 0xb83a3a, false], [12, -25, 0, 0x3a5ab8, true], [-24, -10, 1, 0xd8d8d8, false], [25, 9, 1, 0x2a2a2a, true],
    [8, 24, 0, 0xe0b030, false], [-14, 26, 0, 0x3a8a5a, true], [24, -14, 1, 0x8a3ab8, false], [-25, 14, 1, 0xb87a3a, true], [14, 9, 0, 0x6a7a8a, true], [-12, -8, 1, 0xd8d8d8, false]]
  for (const [x, z, ro, c, b] of cars) { root.add(car(K, x, z, ro, c, b)); K.solid(x, z, ro ? 1.9 : 4.2, 1.7, ro ? 4.2 : 1.9) }
  const bus = new THREE.Group()
  bus.position.set(-30, 0, -14)
  K.mesh(new THREE.BoxGeometry(2.6, 2.6, 10), lam({ color: 0x2a6ab8 }), 0, 1.6, 0, bus)
  K.mesh(new THREE.BoxGeometry(2.64, 0.8, 9.4), lam({ color: 0x1a2430 }), 0, 2.2, 0, bus)
  K.mesh(new THREE.BoxGeometry(2.62, 0.3, 10), lam({ color: 0xf0f0f0 }), 0, 1.2, 0, bus)
  root.add(bus)
  K.solid(-30, -14, 2.6, 2.9, 10)
  // 방호벽 · 모래주머니
  const jersey = lam({ color: 0xc8c4b8 })
  const stripe = lam({ color: 0xd83a2a })
  for (const [x, z, ro] of [[-6, -14, 0], [6, 14, 0], [-16, 4, 1], [16, -4, 1], [0, -33, 0], [-6, 32, 0], [-35, 0, 1], [35, 0, 1]]) {
    K.box(x, z, ro ? 0.7 : 3.2, 1.0, ro ? 3.2 : 0.7, jersey)
    K.box(x, z, ro ? 0.72 : 3.22, 0.16, ro ? 3.22 : 0.72, stripe, 0.7, false)
  }
  const bag = lam({ color: 0x9a8a62 })
  for (const [x, z, ro] of [[-8, 16, 0], [9, -16, 0], [18, 20, 1], [-19, -20, 1]]) {
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
      const bx = ro ? x : x - 1.5 + j * 1.0 + (k % 2) * 0.5
      const bz = ro ? z - 1.5 + j * 1.0 + (k % 2) * 0.5 : z
      const b = K.mesh(new THREE.BoxGeometry(ro ? 0.6 : 0.95, 0.36, ro ? 0.95 : 0.6), bag, bx, 0.18 + k * 0.36, bz)
      b.rotation.y = (r() - 0.5) * 0.15
    }
    K.solid(x, z, ro ? 0.7 : 4, 1.1, ro ? 4 : 0.7)
  }
  // 가로등
  const pole = lam({ color: 0x3a3e44 })
  for (const [x, z] of [[-19, -18], [19, -18], [-19, 18], [19, 18], [-19, 0], [19, 0]]) {
    K.box(x, z, 0.25, 6, 0.25, pole)
    K.box(x + (x < 0 ? 0.7 : -0.7), z, 1.6, 0.15, 0.3, pole, 6, false)
    K.box(x + (x < 0 ? 1.3 : -1.3), z, 0.5, 0.12, 0.3, glow(0xfff0c0), 5.9, false)
  }
  // 잔해 더미
  const rub = lam({ color: 0x8a8278 })
  for (const [x, z] of [[-34, -34], [34, 22], [-6, 33], [33, -33], [-33, 24]]) {
    for (let k = 0; k < 7; k++) { const b = K.mesh(new THREE.BoxGeometry(0.6 + r() * 1.4, 0.3 + r() * 0.8, 0.6 + r() * 1.4), rub, x + (r() - 0.5) * 3, 0.3, z + (r() - 0.5) * 3); b.rotation.set(r(), r() * 3, r()) }
    K.solid(x, z, 2.6, 0.9, 2.6)
  }
  // 멀리 피어오르는 연기 기둥
  const smoke = new THREE.MeshBasicMaterial({ color: 0x3a3532, transparent: true, opacity: 0.22, depthWrite: false, fog: false })
  const puff = new THREE.IcosahedronGeometry(1, 1)
  for (const [x, z] of [[-80, -60], [70, -90], [95, 40], [-60, 85]]) {
    for (let k = 0; k < 9; k++) {
      const s = 4 + k * 1.6
      const m = K.mesh(puff, smoke, x + Math.sin(k * 0.8) * k * 1.5, 6 + k * 8, z + k * 1.2)
      m.scale.set(s, s * 0.8, s)
    }
  }
  addSky(root, [[0, '#5a5e6a'], [0.5, '#a89a8c'], [0.85, '#d8b898'], [1, '#c8a888']], {
    y: 30, h: 70,
    draw: (g, w, h) => {
      const rr = rng(77)
      let x = 0
      while (x < w) {
        const bw = 36 + rr() * 90, bh = 60 + rr() * 170
        const s = 64 + Math.floor(rr() * 20)
        g.fillStyle = `rgb(${s},${s - 2},${s - 4})`
        g.fillRect(x, h - bh, bw, bh)
        if (rr() < 0.35) { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(x + bw * 0.5, h - bh, bw * 0.5, 20 + rr() * 40) } // 무너진 꼭대기
        for (let wy = h - bh + 10; wy < h - 8; wy += 14) for (let wx = x + 6; wx < x + bw - 8; wx += 12) if (rr() < 0.08) { g.fillStyle = 'rgba(255,180,90,0.8)'; g.fillRect(wx, wy, 5, 7) }
        x += bw + rr() * 10
      }
    },
  })
  return {
    start: { x: 3, z: 32, yaw: 0 },
    spawns: [[-12, -35], [12, -35], [0, -36], [-34, -18], [34, -18], [-34, 8], [34, -8], [-18, -35], [18, -35], [-34, 18], [34, 18]],
  }
}

// ---------------- 붉은 협곡 ----------------
function buildCanyon(root, colliders) {
  const K = kit(root, colliders)
  const r = rng(53)
  K.ground(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c98a5a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 3500; i++) { const v = Math.floor(r() * 50); g.fillStyle = `rgba(${150 + v},${90 + v * 0.7},${60 + v * 0.4},0.6)`; g.fillRect(r() * w, r() * h, 2, 2) }
    g.strokeStyle = 'rgba(90,50,30,0.35)'
    g.lineWidth = 1.4
    for (let i = 0; i < 10; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y) } g.stroke() }
  }, [14, 14]))
  const rockTs = [rockTex('#a85a38', '#6a3420', 1), rockTex('#b8704a', '#7a4028', 2), rockTex('#9a4a30', '#5a2818', 3)]
  const rockM = rockTs.map((t) => lam({ map: t }))
  // 양쪽 절벽: 가운데 골짜기(|x|<17)와 중간의 넓은 분지(|z|<12, |x|<30)만 비운다
  for (let z = -48; z < 48; z += 6) {
    for (const side of [-1, 1]) {
      const basin = Math.abs(z + 3) < 12
      const inner = (basin ? 30 : 17) + r() * 3
      const outer = 50
      const w = outer - inner
      const hgt = 12 + r() * 12
      const cx = side * (inner + w / 2)
      K.box(cx, z + 3, w, hgt, 6.2, rockM[Math.floor(r() * 3)])
      // 울퉁불퉁한 윗부분
      const top = K.mesh(new THREE.DodecahedronGeometry(2 + r() * 2.5, 0), rockM[Math.floor(r() * 3)], side * (inner + 2 + r() * 4), hgt + 0.6, z + 3)
      top.rotation.set(r() * 3, r() * 3, r() * 3)
    }
  }
  // 남북 끝도 막는다 (북쪽은 멀리 협곡이 이어지는 것처럼 높게)
  K.box(0, -HALF - 4, 40, 26, 8, rockM[0])
  K.box(0, HALF + 4, 40, 14, 8, rockM[1])
  // 바위 엄폐물 (보이는 모양은 둥근 바위, 충돌은 그보다 조금 작은 상자)
  for (const [x, z, s] of [[-8, -24, 2.2], [9, -18, 1.6], [-4, -8, 1.4], [6, 4, 2.0], [-10, 12, 1.8], [10, 22, 1.5], [-22, -6, 2.4], [23, 2, 2.0], [-25, 6, 1.4], [0, -32, 1.8], [4, 30, 1.2]]) {
    const b = K.mesh(new THREE.DodecahedronGeometry(s, 0), rockM[Math.floor(r() * 3)], x, s * 0.55, z)
    b.rotation.set(r() * 3, r() * 3, r() * 3)
    b.scale.y = 0.75
    K.solid(x, z, s * 1.4, s * 1.2, s * 1.4)
  }
  // 멈춰 선 수송 트럭 3대
  const truck = (x, z, rot, cargo) => {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.rotation.y = rot ? Math.PI / 2 : 0
    const olive = lam({ color: 0x5a5e3a })
    K.mesh(new THREE.BoxGeometry(7, 0.5, 2.4), lam({ color: 0x2a2a2a }), 0, 0.85, 0, g)
    K.mesh(new THREE.BoxGeometry(1.9, 1.7, 2.3), olive, 2.5, 1.95, 0, g)
    K.mesh(new THREE.BoxGeometry(0.06, 0.7, 2.0), lam({ color: 0x2a3a44 }), 3.46, 2.25, 0, g)
    K.mesh(new THREE.BoxGeometry(4.6, 1.8, 2.4), cargo ? lam({ color: 0x8a7a52 }) : olive, -1.1, 2.0, 0, g)
    if (cargo) for (let k = 0; k < 4; k++) K.mesh(new THREE.BoxGeometry(0.08, 1.82, 2.42), lam({ color: 0x6a5a38 }), -3 + k * 1.25, 2.0, 0, g)
    const wheel = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14)
    for (const [wx, wz] of [[2.4, 1.1], [2.4, -1.1], [-1.2, 1.1], [-1.2, -1.1], [-2.6, 1.1], [-2.6, -1.1]]) K.mesh(wheel, lam({ color: 0x151515 }), wx, 0.55, wz, g).rotation.x = Math.PI / 2
    root.add(g)
    K.solid(x, z, rot ? 2.4 : 7.2, 2.9, rot ? 7.2 : 2.4)
  }
  truck(-6, -14, 1, true)
  truck(7, -4, 1, false)
  truck(-12, 26, 0, true)
  // 나무 상자
  const crate = lam({ color: 0x9a6b3d })
  for (const [x, z] of [[-9, -2], [-7.6, -2.2], [12, 14], [-3, 18], [18, -8], [-18, 2]]) K.box(x, z, 1.3, 1.3, 1.3, crate)
  // 머리 위 나무 다리
  const wood = lam({ color: 0x7a5232 })
  for (let k = 0; k < 18; k++) K.box(-17 + k * 2, -26, 1.8, 0.18, 2.6, wood, 10, false)
  for (const sx of [-1, 1]) { K.box(0, -26 + sx * 1.3, 36, 0.1, 0.1, lam({ color: 0xc8b088 }), 11.2, false) }
  // 선인장 · 마른 덤불
  const cac = lam({ color: 0x4a7a3a })
  for (const [x, z] of [[-13, 6], [14, -28], [-26, -9], [26, 8], [12, 34]]) {
    K.mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.6, 8), cac, x, 1.3, z)
    K.mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.0, 8), cac, x + 0.5, 1.6, z).rotation.z = 0.0
    K.mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 8), cac, x + 0.32, 1.2, z).rotation.z = Math.PI / 2
    K.solid(x, z, 0.6, 2.6, 0.6)
  }
  const bush = lam({ color: 0x8a7a4a })
  for (let k = 0; k < 16; k++) { const b = K.mesh(new THREE.IcosahedronGeometry(0.4 + r() * 0.3, 0), bush, (r() - 0.5) * 30, 0.3, (r() - 0.5) * 80); b.scale.y = 0.6 }
  addSky(root, [[0, '#4a7ac0'], [0.5, '#8ab0d8'], [0.82, '#f0c890'], [1, '#e8a870']], {
    y: 26, h: 60,
    draw: (g, w, h) => {
      const rr = rng(12)
      for (const [col, base] of [['rgba(176,110,80,0.7)', 0.35], ['rgba(150,80,56,0.95)', 0.55]]) {
        g.fillStyle = col
        g.beginPath()
        g.moveTo(0, h)
        let x = 0
        while (x < w) {
          const top = h * (base + rr() * 0.3)
          const mw = 60 + rr() * 160
          g.lineTo(x, top + 20)
          g.lineTo(x + 10, top)
          g.lineTo(x + mw - 10, top)
          g.lineTo(x + mw, top + 30)
          g.lineTo(x + mw + 20, h * 0.95)
          x += mw + 30 + rr() * 60
        }
        g.lineTo(w, h)
        g.closePath()
        g.fill()
      }
    },
  })
  return {
    start: { x: 0, z: 34, yaw: 0 },
    spawns: [[-10, -38], [0, -38], [10, -38], [-27, -6], [27, -6], [-26, 4], [26, 4], [-12, -30], [12, -30]],
  }
}

// ---------------- 설산 레이더 기지 ----------------
const MSPAWNS = [[-14, -35], [14, -35], [-33, -20], [33, -20], [-33, -2], [33, 2], [-22, -34], [22, -34], [30, -33]]
function buildMountain(root, colliders) {
  const K = kit(root, colliders)
  const r = rng(71)
  K.ground(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#eef3f8'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2500; i++) { const v = Math.floor(r() * 30); g.fillStyle = `rgba(${200 + v},${212 + v},${228 + v * 0.5},0.7)`; g.fillRect(r() * w, r() * h, 3, 3) }
    for (let i = 0; i < 8; i++) { const x = r() * w, y = r() * h, rad = 20 + r() * 40; const gr = g.createRadialGradient(x, y, 2, x, y, rad); gr.addColorStop(0, 'rgba(160,176,200,0.35)'); gr.addColorStop(1, 'rgba(160,176,200,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2) }
  }, [12, 12]))
  const rockM = lam({ map: rockTex('#6a6e78', '#3a3e48', 9) })
  const rockM2 = lam({ map: rockTex('#7a7a80', '#4a4a52', 10) })
  const snow = lam({ color: 0xf4f8ff })
  // 테두리 절벽 + 눈 덮인 윗면
  const cliff = (cx, cz, sx, sy, sz) => { K.box(cx, cz, sx, sy, sz, r() < 0.5 ? rockM : rockM2); K.box(cx, cz, sx + 0.3, 0.5, sz + 0.3, snow, sy, false) }
  for (let a = -48; a < 48; a += 8) {
    for (const [side, alongX] of [[-1, true], [1, true], [-1, false], [1, false]]) {
      const inner = 37 + r() * 3
      const D = 12
      const c = side * (inner + D / 2)
      const hgt = 10 + r() * 14
      if (alongX) cliff(a + 4, c, 8.2, hgt, D)
      else cliff(c, a + 4, D, hgt, 8.2)
    }
  }
  // 침엽수 (줄기만 충돌)
  const trunkM = lam({ color: 0x5a3e2a })
  const pineM = [lam({ color: 0x2a5a3e }), lam({ color: 0x24503a }), lam({ color: 0x306646 })]
  const tree = (x, z, s) => {
    K.mesh(new THREE.CylinderGeometry(0.22 * s, 0.3 * s, 2 * s, 7), trunkM, x, s, z)
    for (let k = 0; k < 3; k++) {
      const y = (1.6 + k * 1.3) * s
      const rad = (1.9 - k * 0.5) * s
      K.mesh(new THREE.ConeGeometry(rad, 2.0 * s, 9), pineM[k], x, y + 0.6 * s, z)
      K.mesh(new THREE.ConeGeometry(rad * 0.75, 0.7 * s, 9), snow, x, y + 1.15 * s, z) // 가지 위 눈
    }
    K.solid(x, z, 0.6 * s, 6 * s, 0.6 * s)
  }
  const spots = []
  for (let k = 0; k < 60 && spots.length < 30; k++) {
    const x = (r() - 0.5) * 72, z = (r() - 0.5) * 72
    if (Math.abs(x) < 9 && z > 18) continue // 출발 지점
    if (Math.abs(x) < 12 && z < -18 && z > -36) continue // 레이더 기지
    if (Math.abs(x) < 7 && Math.abs(z) < 7) continue
    if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 5)) continue
    if (Math.hypot(x + 28, z - 8) < 7) continue // 바위 계단
    if (MSPAWNS.some(([a, b]) => Math.hypot(a - x, b - z) < 4)) continue
    spots.push([x, z])
  }
  for (const [x, z] of spots) tree(x, z, 0.9 + r() * 0.5)
  // 바위 (위에 눈)
  for (const [x, z, sx, sy, sz] of [[-6, 2, 3, 1.3, 2], [8, -6, 2.4, 1.2, 3], [16, 14, 3.4, 2.2, 3], [-16, -12, 3, 1.4, 2.4], [4, 14, 2.2, 1.2, 2.2], [22, -20, 3, 2.4, 3]]) {
    K.box(x, z, sx, sy, sz, rockM2)
    K.box(x, z, sx + 0.1, 0.25, sz + 0.1, snow, sy, false)
  }
  // 올라갈 수 있는 바위 계단 + 저격 자리
  for (let k = 0; k < 6; k++) K.box(-28 + 0, 14 - k * 1.2, 4, 0.4 * (k + 1), 1.2, rockM)
  K.box(-28, 4.6, 6, 2.4, 5, rockM)
  K.box(-28, 4.6, 6.1, 0.2, 5.1, snow, 2.4, false)
  K.box(-25.2, 4.6, 0.5, 0.8, 5, rockM, 2.4) // 엄폐 턱
  // 레이더 기지 건물 + 접시
  const conc = lam({ color: 0xa8acb0 })
  K.box(0, -28, 14, 5, 8, conc)
  K.box(0, -28, 14.4, 0.4, 8.4, snow, 5, false)
  K.box(-3, -23.98, 1.6, 2.6, 0.1, lam({ color: 0x3a4048 }), 0, false) // 문
  for (const x of [-5.5, 2, 5]) K.box(x, -23.98, 1.6, 0.9, 0.1, glow(0x9ad8ff), 2.6, false) // 창문(불빛)
  K.mesh(new THREE.CylinderGeometry(0.3, 0.4, 3, 8), conc, 2, 6.5, -28)
  const dish = K.mesh(new THREE.SphereGeometry(3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), lam({ color: 0xe8ecf0, side: THREE.DoubleSide }), 2, 9.5, -28)
  dish.rotation.x = -2.2
  K.mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), lam({ color: 0x444444 }), 2, 9.6, -26.8).rotation.x = 0.9
  K.box(-5, -28, 0.3, 9, 0.3, lam({ color: 0xc83a3a }), 5, false) // 안테나
  K.box(-5, -28, 0.4, 0.4, 0.4, glow(0xff3a2a), 14, false)
  // 연료 탱크
  const tankM = lam({ color: 0xd8d0b0 })
  for (const x of [10, 13.5]) { K.mesh(new THREE.CylinderGeometry(1.5, 1.5, 3.2, 14), tankM, x, 1.6, -30); K.mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.2, 14), snow, x, 3.25, -30); K.solid(x, -30, 3, 3.2, 3) }
  // 통나무 오두막 두 채
  const logM = lam({ color: 0x7a5232 })
  const roofS = lam({ color: 0xeef3f8 })
  for (const [x, z] of [[24, 6], [-20, -24]]) {
    K.box(x, z, 6, 3, 5, logM)
    for (let k = 0; k < 6; k++) K.box(x, z + 2.52, 6.05, 0.06, 0.02, lam({ color: 0x4a3220 }), 0.3 + k * 0.5, false)
    const roof = K.mesh(new THREE.CylinderGeometry(0.01, 3.9, 2, 4, 1), roofS, x, 4.0, z)
    roof.rotation.y = Math.PI / 4
    roof.scale.set(1.12, 1, 0.92)
    K.box(x + 1.5, z + 2.51, 1.0, 1.0, 0.05, glow(0xffd88a), 1.2, false)
  }
  // 눈 내리는 효과 (카메라를 따라다니는 입자)
  const N = 1400
  const pos = new Float32Array(N * 3)
  for (let k = 0; k < N; k++) { pos[k * 3] = (Math.random() - 0.5) * 60; pos[k * 3 + 1] = Math.random() * 24; pos[k * 3 + 2] = (Math.random() - 0.5) * 60 }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const flakes = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.9, depthWrite: false }))
  flakes.frustumCulled = false
  root.add(flakes)
  let tt = 0
  addSky(root, [[0, '#7a9ac0'], [0.5, '#b8cce0'], [0.85, '#e6eef6'], [1, '#f2f6fa']], {
    y: 34, h: 76,
    draw: (g, w, h) => {
      const rr = rng(5)
      for (const [col, snowCol, base] of [['#8a98b0', '#f0f4fa', 0.15], ['#6a7890', '#e8eef6', 0.4]]) {
        let x = -40
        while (x < w) {
          const pw = 120 + rr() * 220
          const top = h * (base + rr() * 0.25)
          g.fillStyle = col
          g.beginPath(); g.moveTo(x, h); g.lineTo(x + pw / 2, top); g.lineTo(x + pw, h); g.closePath(); g.fill()
          g.fillStyle = snowCol
          g.beginPath(); g.moveTo(x + pw / 2, top); g.lineTo(x + pw / 2 - pw * 0.14, top + (h - top) * 0.28); g.lineTo(x + pw / 2 - pw * 0.04, top + (h - top) * 0.22); g.lineTo(x + pw / 2 + pw * 0.05, top + (h - top) * 0.32); g.lineTo(x + pw / 2 + pw * 0.14, top + (h - top) * 0.28); g.closePath(); g.fill()
          x += pw * 0.6
        }
      }
    },
  })
  return {
    start: { x: 0, z: 34, yaw: 0 },
    spawns: MSPAWNS,
    update(dt, cam) {
      tt += dt
      const p = geo.attributes.position.array
      for (let k = 0; k < N; k++) {
        p[k * 3 + 1] -= dt * (1.6 + (k % 7) * 0.15)
        p[k * 3] += Math.sin(tt * 0.7 + k) * dt * 0.4
        if (p[k * 3 + 1] < 0) p[k * 3 + 1] += 24
      }
      geo.attributes.position.needsUpdate = true
      flakes.position.set(Math.round(cam.position.x / 4) * 4, 0, Math.round(cam.position.z / 4) * 4)
    },
  }
}

// ---------------- 흑철 요새 ----------------
function buildFortress(root, colliders) {
  const K = kit(root, colliders)
  const r = rng(91)
  K.ground(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5e5a5c'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const v = Math.floor(r() * 16) - 8
      g.fillStyle = `rgb(${96 + v},${92 + v},${94 + v})`
      g.fillRect(i * 128 + 3, j * 128 + 3, 122, 122)
    }
    for (let i = 0; i < 2600; i++) { const v = 70 + Math.floor(r() * 40); g.fillStyle = `rgba(${v},${v - 4},${v - 2},0.5)`; g.fillRect(r() * w, r() * h, 2, 2) }
    for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h, rad = 15 + r() * 30; const gr = g.createRadialGradient(x, y, 2, x, y, rad); gr.addColorStop(0, 'rgba(20,16,16,0.45)'); gr.addColorStop(1, 'rgba(20,16,16,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2) }
  }, [16, 16]))
  // 높은 성벽 + 톱니 + 망루
  const wallT = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#5a5658'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) { const v = Math.floor(r() * 20); g.fillStyle = `rgb(${80 + v},${76 + v},${78 + v})`; g.fillRect(x + 1, y + 1, 30, 14) }
    g.fillStyle = 'rgba(160,30,30,0.85)'
    g.fillRect(0, 70, w, 10)
  }, [10, 1])
  const wallM = lam({ map: wallT })
  const capM = lam({ color: 0x3e3a3c })
  const W = 9
  K.box(0, -HALF - 1, HALF * 2 + 4, W, 2, wallM)
  K.box(0, HALF + 1, HALF * 2 + 4, W, 2, wallM)
  K.box(-HALF - 1, 0, 2, W, HALF * 2, wallM)
  K.box(HALF + 1, 0, 2, W, HALF * 2, wallM)
  for (let a = -HALF; a <= HALF; a += 3) {
    K.box(a, -HALF - 1, 1.4, 1, 2.2, capM, W, false)
    K.box(a, HALF + 1, 1.4, 1, 2.2, capM, W, false)
    K.box(-HALF - 1, a, 2.2, 1, 1.4, capM, W, false)
    K.box(HALF + 1, a, 2.2, 1, 1.4, capM, W, false)
  }
  const beamM = new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
  for (const [x, z] of [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]]) {
    K.box(x, z, 5, 14, 5, wallM)
    K.box(x, z, 6, 0.6, 6, capM, 14, false)
    K.box(x, z, 0.6, 0.6, 0.6, glow(0xff3020), 14.8, false)
    const beam = K.mesh(new THREE.ConeGeometry(4, 26, 16, 1, true), beamM, x * 0.72, 9, z * 0.72) // 탐조등 빛줄기
    beam.rotation.z = Math.atan2(-x, 14) * 0.6
    beam.rotation.x = Math.atan2(z, 14) * 0.6
  }
  // 컨테이너 (줄무늬 골판)
  const contT = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 3, h) }
    g.fillStyle = 'rgba(0,0,0,0.3)'
    g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3)
  }, [3, 1])
  const contCols = [0xb83a2a, 0x2a5a9a, 0x3a7a4a, 0xc88a2a, 0x6a6a72]
  const container = (x, z, rot, stack) => {
    for (let k = 0; k < stack; k++) {
      const m = lam({ map: contT, color: contCols[Math.floor(r() * contCols.length)] })
      K.box(x, z, rot ? 2.4 : 6, 2.6, rot ? 6 : 2.4, m, k * 2.6, false)
    }
    K.solid(x, z, rot ? 2.4 : 6, 2.6 * stack, rot ? 6 : 2.4, 0)
  }
  container(-18, -16, 0, 2); container(-18, -13.4, 0, 1); container(18, -16, 0, 1); container(18, 12, 1, 2)
  container(-22, 14, 1, 1); container(6, 22, 0, 1); container(-6, -26, 0, 2); container(26, -2, 1, 1); container(-28, -2, 1, 2)
  // 벙커 (어두운 사격 구멍)
  const concM = lam({ color: 0x8a8684 })
  for (const [x, z] of [[-10, 2], [12, -8]]) {
    K.box(x, z, 7, 2.4, 4, concM)
    K.box(x, z + 2.01, 5, 0.4, 0.05, lam({ color: 0x0a0a0a }), 1.5, false)
    K.box(x, z, 7.4, 0.3, 4.4, capM, 2.4, false)
  }
  // 전차
  const tankG = new THREE.Group()
  tankG.position.set(6, 0, 6)
  const tm = lam({ color: 0x4a4e3a })
  K.mesh(new THREE.BoxGeometry(3.2, 1.2, 6.4), tm, 0, 1.0, 0, tankG)
  for (const sx of [-1, 1]) K.mesh(new THREE.BoxGeometry(0.8, 1.0, 6.8), lam({ color: 0x222222 }), sx * 1.7, 0.6, 0, tankG)
  K.mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.8, 10), tm, 0, 2.0, -0.3, tankG)
  const barrel = K.mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 10), tm, 0, 2.1, -2.7, tankG)
  barrel.rotation.x = Math.PI / 2 - 0.05
  root.add(tankG)
  K.solid(6, 6, 4.2, 2.0, 6.8)
  // 헬기 착륙장
  K.decal(10, 10, (g, w, h) => {
    g.strokeStyle = 'rgba(240,220,120,0.9)'; g.lineWidth = 16; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 14, 0, 6.3); g.stroke()
    g.fillStyle = 'rgba(240,220,120,0.9)'; g.fillRect(w * 0.32, h * 0.25, 40, h * 0.5); g.fillRect(w * 0.68 - 40, h * 0.25, 40, h * 0.5); g.fillRect(w * 0.32, h * 0.47, w * 0.36, 30)
  }, -20, 30)
  // 드럼통 · 모래주머니
  const barrelM = [lam({ color: 0x8a2a1a }), lam({ color: 0x2a4a6a })]
  for (const [x, z] of [[-4, 12], [14, 26], [-30, 20], [30, -24], [-14, -32]]) {
    for (let k = 0; k < 3; k++) K.mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 12), barrelM[k % 2], x + (k % 2) * 0.9, 0.6, z + (k > 1 ? 0.9 : 0))
    K.solid(x + 0.45, z + 0.45, 1.9, 1.2, 1.9)
  }
  const bag = lam({ color: 0x7a7058 })
  for (const [x, z] of [[0, -14], [-26, -18], [26, 16]]) { K.box(x, z, 4.4, 1.1, 0.8, bag) }
  // 사령부 건물 + 깃발
  K.box(0, -36, 14, 7, 6, concM)
  K.box(0, -36, 14.4, 0.4, 6.4, capM, 7, false)
  for (const x of [-4, 0, 4]) K.box(x, -32.98, 1.8, 1, 0.05, glow(0xffb060), 3.5, false)
  K.box(0, -32.98, 2.2, 2.8, 0.06, lam({ color: 0x1a1a1a }), 0, false)
  K.box(5, -36, 0.15, 6, 0.15, lam({ color: 0x2a2a2a }), 7, false)
  K.box(6.1, -36, 2.2, 1.3, 0.05, lam({ color: 0x1a1414 }), 11.4, false)
  K.box(6.1, -35.97, 0.8, 0.8, 0.02, lam({ color: 0xb02020 }), 11.65, false)
  // 붉은 경고등 몇 개
  for (const [x, z] of [[-18, -18], [18, -17.3], [-10, 4.1], [12, -5.9]]) K.box(x, z, 0.3, 0.3, 0.3, glow(0xff4020), 2.9, false)
  addSky(root, [[0, '#2a2240'], [0.45, '#6a3a5a'], [0.78, '#d0604a'], [1, '#f0a060']], {
    y: 22, h: 50,
    draw: (g, w, h) => {
      const rr = rng(3)
      g.fillStyle = 'rgba(40,24,36,0.95)'
      g.beginPath(); g.moveTo(0, h)
      for (let x = 0; x <= w; x += 40) g.lineTo(x, h * (0.55 + Math.sin(x * 0.01) * 0.12 + rr() * 0.08))
      g.lineTo(w, h); g.closePath(); g.fill()
      for (let k = 0; k < 9; k++) { const x = rr() * w; g.fillStyle = 'rgba(30,18,28,1)'; g.fillRect(x, h * 0.25, 10, h * 0.5); g.fillStyle = 'rgba(255,60,40,0.9)'; g.fillRect(x + 2, h * 0.25 - 4, 6, 6) }
    },
  })
  return {
    start: { x: 0, z: 34, yaw: 0 },
    spawns: [[-12, -30], [12, -30], [-34, -30], [34, -30], [-34, -8], [34, 6], [-30, 30], [32, 30], [0, -28]],
  }
}

// 스테이지 만들기: { group, start, spawns, look, update? }
export function buildStage(id, scene, colliders) {
  colliders.length = 0
  const group = new THREE.Group()
  let info
  if (id === 'city') info = buildCity(group, colliders)
  else if (id === 'canyon') info = buildCanyon(group, colliders)
  else if (id === 'mountain') info = buildMountain(group, colliders)
  else if (id === 'fortress') info = buildFortress(group, colliders)
  else {
    buildArenaInto(group, colliders)
    info = { start: { x: 4, z: 24, yaw: 0 }, spawns: null }
    id = 'arena'
  }
  // 움직이지 않는 맵 부품을 재질별로 합쳐 그리기 횟수를 줄인다 (눈 입자 등은 그대로)
  mergeStatic(group)
  scene.add(group)
  return { id, group, look: LOOK[id], ...info }
}

// 스테이지 지우기 (메모리 정리)
export function disposeStage(scene, st) {
  if (!st) return
  scene.remove(st.group)
  const seen = new Set()
  st.group.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose() }
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
    for (const m of ms) {
      if (seen.has(m)) continue
      seen.add(m)
      if (m.map && !seen.has(m.map)) { seen.add(m.map); m.map.dispose() }
      m.dispose()
    }
  })
}
