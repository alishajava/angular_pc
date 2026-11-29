// 3D 월드: 서킷 지오메트리 · 차량 모델 · 하늘 · 나무 · 관중석 (모두 코드로 생성, 외부 파일 없음)
// 좌표 대응: 시뮬레이션 (x, y)  →  three.js (x, 0, y).  차의 진행 방향 각도 a 는 rotation.y = -a (모델 앞쪽이 +X).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2
const mulberry = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

function canvasTex(w, h, draw, { repeat = null, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (repeat) t.repeat.set(repeat[0], repeat[1])
  t.anisotropy = aniso
  return t
}

// ---------- 텍스처 ----------
function roadTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3b3f47'
    g.fillRect(0, 0, w, h)
    const r = mulberry(5)
    for (let i = 0; i < 2600; i++) {
      const v = 50 + Math.floor(r() * 26)
      g.fillStyle = `rgb(${v},${v + 2},${v + 8})`
      g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3)
    }
    // 레이싱 라인(타이어 자국)
    g.fillStyle = 'rgba(20,22,26,0.28)'
    g.fillRect(w * 0.28, 0, w * 0.16, h)
    g.fillRect(w * 0.56, 0, w * 0.16, h)
    // 가장자리 흰 선 · 가운데 점선
    g.fillStyle = '#f2f2f2'
    g.fillRect(w * 0.012, 0, w * 0.02, h)
    g.fillRect(w * 0.968, 0, w * 0.02, h)
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.fillRect(w * 0.494, 0, w * 0.012, h * 0.34)
  }, { srgb: true })
}
function kerbTexture() {
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#d43b3b'
    g.fillRect(0, 0, w, h / 2)
    g.fillStyle = '#f4f4f4'
    g.fillRect(0, h / 2, w, h / 2)
  })
}
function grassTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    const r = mulberry(11)
    g.fillStyle = '#2f7a3b'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#2a6e35'
    g.fillRect(0, 0, w / 2, h / 2)
    g.fillRect(w / 2, h / 2, w / 2, h / 2)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(20,70,30,0.35)' : 'rgba(90,160,80,0.3)'
      g.fillRect(r() * w, r() * h, 2, 3 + r() * 4)
    }
  })
}
function gravelTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    const r = mulberry(21)
    g.fillStyle = '#c9b88a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(150,130,90,0.5)' : 'rgba(240,225,185,0.5)'
      g.fillRect(r() * w, r() * h, 2, 2)
    }
  })
}
function barrierTexture() {
  return canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#2a2d34'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#e8ebf0' : '#d43b3b'
      g.fillRect(i * (w / 4) + 3, 4, w / 4 - 6, h - 8)
    }
  })
}
function crowdTexture() {
  return canvasTex(256, 64, (g, w, h) => {
    const r = mulberry(3)
    g.fillStyle = '#5f6571'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['#e8e8ee', '#ff6b6b', '#ffd23f', '#6bc0ff', '#8fe38f', '#ff9ad2', '#3a3d46'][Math.floor(r() * 7)]
      g.fillRect(r() * w, r() * h, 3, 3)
    }
  })
}
function checkerTexture() {
  return canvasTex(128, 64, (g, w, h) => {
    const s = 16
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) { g.fillStyle = (x + y) & 1 ? '#111' : '#f4f4f4'; g.fillRect(x * s, y * s, s, s) }
  })
}
function padTexture() {
  return canvasTex(128, 192, (g, w, h) => {
    g.fillStyle = 'rgba(40,160,255,0.25)'
    g.fillRect(0, 0, w, h)
    g.lineWidth = 14
    g.lineCap = 'round'
    g.lineJoin = 'round'
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = k === 1 ? 'rgba(255,230,90,1)' : 'rgba(120,220,255,1)'
      const y = 30 + k * 56
      g.beginPath()
      g.moveTo(22, y + 36)
      g.lineTo(w / 2, y)
      g.lineTo(w - 22, y + 36)
      g.stroke()
    }
  })
}
function blobTexture() {
  return canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2)
    gr.addColorStop(0, 'rgba(0,0,0,0.55)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  }, { srgb: false })
}

let TEX = null
function textures() {
  if (!TEX) TEX = { road: roadTexture(), kerb: kerbTexture(), grass: grassTexture(), gravel: gravelTexture(), barrier: barrierTexture(), crowd: crowdTexture(), checker: checkerTexture(), pad: padTexture(), blob: blobTexture() }
  return TEX
}

// ---------- 서킷을 따라가는 띠(ribbon) ----------
// latA..latB : 중심선 기준 옆 오프셋 (오른쪽이 +).  uvDist: v 좌표를 몇 단위마다 1씩 반복할지
function ribbon(tr, latA, latB, y, mat, uvDist = 160, height = 0) {
  const { pts, heading, N } = tr
  const pos = []
  const uv = []
  const idx = []
  let dist = 0
  for (let i = 0; i <= N; i++) {
    const k = i % N
    const p = pts[k]
    const h = heading[k]
    const nx = -Math.sin(h)
    const nz = Math.cos(h)
    pos.push(p.x + nx * latA, y, p.y + nz * latA, p.x + nx * latB, y + height, p.y + nz * latB)
    uv.push(0, dist / uvDist, 1, dist / uvDist)
    dist += tr.spacing
    if (i < N) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  mat.side = THREE.DoubleSide
  const m = new THREE.Mesh(g, mat)
  m.frustumCulled = false
  return m
}

export function buildTrackGroup(tr) {
  const T = textures()
  const group = new THREE.Group()
  const half = tr.width / 2
  const mat = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra })
  // 도로 (지면보다 아주 조금 위에 겹쳐 z-fighting 을 피한다)
  const road = new THREE.MeshLambertMaterial({ map: T.road })
  group.add(ribbon(tr, -half, half, 0.30, road, tr.width * 0.9))
  // 연석(빨강·흰) 양쪽
  const kerb = mat(T.kerb)
  group.add(ribbon(tr, half, half + 16, 0.34, kerb, 64))
  group.add(ribbon(tr, -half - 16, -half, 0.34, kerb, 64))
  // 자갈 런오프
  const gravel = mat(T.gravel)
  group.add(ribbon(tr, half + 16, half + 70, 0.18, gravel, 120))
  group.add(ribbon(tr, -half - 70, -half - 16, 0.18, gravel, 120))
  // 타이어 월
  const wall = new THREE.MeshLambertMaterial({ map: T.barrier, side: THREE.DoubleSide })
  const off = half + 190
  group.add(ribbon(tr, off, off + 0.01, 0, wall, 130, 18))
  group.add(ribbon(tr, -off, -off + 0.01, 0, wall, 130, 18))
  // 지면
  const grass = T.grass.clone()
  grass.needsUpdate = true
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping
  const size = 90000
  grass.repeat.set(size / 700, size / 700)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: grass, depthWrite: false }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = 0
  ground.renderOrder = -5 // 먼저 그리고 깊이는 쓰지 않는다 → 도로가 먼 거리에서도 지면에 묻히지 않는다
  group.add(ground)
  // 나무 (인스턴싱)
  const trees = tr.trees
  if (trees.length) {
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2f }), trees.length)
    const low = new THREE.InstancedMesh(new THREE.ConeGeometry(0.5, 1, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), trees.length)
    const up = new THREE.InstancedMesh(new THREE.ConeGeometry(0.36, 0.8, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), trees.length)
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    trees.forEach((t, i) => {
      const hgt = t.r * 4.2
      d.rotation.set(0, 0, 0)
      d.position.set(t.x, hgt * 0.17, t.y)
      d.scale.set(hgt * 0.5, hgt * 0.34, hgt * 0.5)
      d.updateMatrix(); trunk.setMatrixAt(i, d.matrix)
      d.position.set(t.x, hgt * 0.5, t.y)
      d.scale.set(hgt * 0.9, hgt * 0.62, hgt * 0.9)
      d.updateMatrix(); low.setMatrixAt(i, d.matrix)
      d.position.set(t.x, hgt * 0.82, t.y)
      d.scale.set(hgt * 0.9, hgt * 0.62, hgt * 0.9)
      d.updateMatrix(); up.setMatrixAt(i, d.matrix)
      col.setHSL(0.31 + (t.c - 0.5) * 0.06, 0.5, 0.2 + t.c * 0.1)
      low.setColorAt(i, col); up.setColorAt(i, col)
    })
    for (const m of [trunk, low, up]) { m.frustumCulled = false; group.add(m) }
  }
  // 출발선 · 그리드 · 신호등 · 관중석
  const start = new THREE.Group()
  const p0 = tr.pts[0]
  start.position.set(p0.x, 0, p0.y)
  start.rotation.y = -tr.heading[0]
  // 체커 출발선 (도로 폭에 맞게 반복)
  const lt = T.checker.clone()
  lt.needsUpdate = true
  lt.wrapS = lt.wrapT = THREE.RepeatWrapping
  lt.repeat.set(Math.round(tr.width / 18) / 8, 1)
  const line = new THREE.Mesh(new THREE.PlaneGeometry(36, tr.width), new THREE.MeshBasicMaterial({ map: lt }))
  line.rotation.x = -Math.PI / 2
  line.rotation.z = -Math.PI / 2
  line.position.y = 0.45
  start.add(line)
  // 신호등 구조물: 도로 위를 가로지르는 빔과 불빛 5개
  const beam = new THREE.Mesh(new THREE.BoxGeometry(10, 8, tr.width + 80), new THREE.MeshLambertMaterial({ color: 0x20232a }))
  beam.position.set(14, 150, 0)
  start.add(beam)
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(10, 150, 10), new THREE.MeshLambertMaterial({ color: 0x20232a }))
    pole.position.set(14, 75, s * (half + 36))
    start.add(pole)
  }
  const lights = []
  for (let k = 0; k < 5; k++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 8), new THREE.MeshBasicMaterial({ color: 0x3a1210 }))
    l.position.set(8, 150, -half * 0.8 + k * (half * 1.6 / 4))
    start.add(l)
    lights.push(l)
  }
  // 관중석 (계단식 박스 + 관중 텍스처)
  const crowd = T.crowd.clone()
  crowd.needsUpdate = true
  crowd.wrapS = crowd.wrapT = THREE.RepeatWrapping
  crowd.repeat.set(5, 1)
  const stand = new THREE.MeshLambertMaterial({ map: crowd })
  for (const s of [-1, 1]) {
    for (let r = 0; r < 5; r++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(940, 26, 28), stand)
      b.position.set(0, 13 + r * 26, s * (half + 250 + r * 28))
      start.add(b)
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(960, 4, 160), new THREE.MeshLambertMaterial({ color: 0xcfd3da }))
    roof.position.set(0, 190, s * (half + 320))
    start.add(roof)
  }
  group.add(start)
  // 부스터 패드
  const pads = []
  const padMat = new THREE.MeshBasicMaterial({ map: T.pad, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  for (const f of tr.pads) {
    const i = f % tr.N
    const p = tr.pts[i]
    const m = new THREE.Mesh(new THREE.PlaneGeometry(136, 92), padMat)
    m.rotation.x = -Math.PI / 2
    m.rotation.z = -Math.PI / 2
    const holder = new THREE.Group()
    holder.position.set(p.x, 0.5, p.y)
    holder.rotation.y = -tr.heading[i]
    holder.add(m)
    group.add(holder)
    pads.push(m)
  }
  group.userData = { lights, padMat }
  return group
}

// ---------- 하늘 ----------
export function makeSky() {
  const geo = new THREE.SphereGeometry(25000, 24, 16)
  const cols = []
  const pos = geo.attributes.position
  const top = new THREE.Color('#3c78c8')
  const mid = new THREE.Color('#9cc8ee')
  const hor = new THREE.Color('#dbe9f2')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 25000
    if (y > 0.25) c.copy(mid).lerp(top, Math.min(1, (y - 0.25) / 0.6))
    else c.copy(hor).lerp(mid, Math.max(0, y / 0.25))
    cols.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))
  m.renderOrder = -10
  // 구름 몇 개
  const g = new THREE.Group()
  const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.9, depthWrite: false })
  const r = mulberry(9)
  for (let i = 0; i < 26; i++) {
    const cl = new THREE.Group()
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), cm)
      p.scale.set(500 + r() * 400, 110 + r() * 60, 300 + r() * 200)
      p.position.set((r() - 0.5) * 800, r() * 80, (r() - 0.5) * 400)
      cl.add(p)
    }
    const a = r() * TAU
    const d = 6000 + r() * 12000
    cl.position.set(Math.cos(a) * d, 2600 + r() * 2600, Math.sin(a) * d)
    g.add(cl)
  }
  m.add(g)
  return m
}

// ---------- 차량 모델 ----------
const std = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra })
export function makeCarModel(team, isPlayer) {
  const g = new THREE.Group()
  g.rotation.order = 'YXZ'
  const body = std(team.body)
  const acc = std(team.accent)
  const black = std('#15171b')
  const hubMat = std('#a3a9b4')
  // 움직이지 않는 부품은 재질별로 하나의 메시로 합쳐 그리기 호출을 줄인다
  const parts = { body: [], acc: [], black: [] }
  const addS = (geo, key, x, y, z, rz = 0) => {
    if (rz) geo.rotateZ(rz)
    geo.translate(x, y, z)
    parts[key].push(geo)
  }
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m }
  addS(new THREE.BoxGeometry(48, 5, 13), 'body', 0, 5.5, 0) // 차체 바닥
  addS(new THREE.BoxGeometry(18, 3, 11), 'body', 20, 9.5, 0) // 앞쪽 덮개 (운전석에서 보이는 부분)
  for (const s of [-1, 1]) addS(new THREE.BoxGeometry(20, 2.4, 1.4), 'body', -6, 9.2, s * 6.6) // 콕핏 테두리
  addS(new THREE.BoxGeometry(2, 4, 13), 'body', -19, 9.6, 0) // 콕핏 뒷벽
  addS(new THREE.BoxGeometry(24, 6, 6), 'body', -12, 12.5, 0) // 엔진 커버
  addS(new THREE.BoxGeometry(16, 0.4, 3.4), 'acc', 20, 11.1, 0) // 줄무늬
  addS(new THREE.CylinderGeometry(1.6, 4.6, 30, 10), 'body', 34, 5.5, 0, Math.PI / 2) // 노즈
  for (const s of [-1, 1]) addS(new THREE.BoxGeometry(20, 6, 8), 'body', -2, 6, s * 10) // 사이드 포드
  // 서스펜션 암 · 헤일로
  for (const s of [-1, 1]) addS(new THREE.BoxGeometry(2, 1.2, 8), 'black', 21, 5.6, s * 9)
  const halo = new THREE.TorusGeometry(4.6, 0.38, 6, 14, Math.PI)
  halo.rotateY(Math.PI / 2)
  addS(halo, 'black', 8, 11.2, 0)
  addS(new THREE.BoxGeometry(0.5, 4.5, 0.5), 'black', 13, 13.2, 0)
  for (const k of Object.keys(parts)) {
    const merged = mergeGeometries(parts[k])
    g.add(new THREE.Mesh(merged, { body, acc, black }[k]))
  }
  // 앞 날개 (충돌로 부러지면 숨긴다)
  const frontWing = []
  frontWing.push(add(new THREE.BoxGeometry(7, 1.4, 34), acc, 46, 2.2, 0))
  for (const s of [-1, 1]) frontWing.push(add(new THREE.BoxGeometry(8, 6, 1), body, 46, 4.4, s * 17))
  // 뒷 날개 (운전석 시점에서는 숨긴다)
  const rear = []
  rear.push(add(new THREE.BoxGeometry(7, 1.6, 28), acc, -31, 18, 0))
  for (const s of [-1, 1]) rear.push(add(new THREE.BoxGeometry(8, 11, 1), body, -31, 14, s * 14))
  rear.push(add(new THREE.BoxGeometry(2, 8, 2), black, -29, 13.5, 0))
  // 바퀴: 앞바퀴는 조향 피벗에 달린다
  const wheelGeoF = new THREE.CylinderGeometry(5.4, 5.4, 8, 16)
  const wheelGeoR = new THREE.CylinderGeometry(6, 6, 10, 16)
  const hubF = new THREE.BoxGeometry(7.4, 8.4, 1.3)
  const hubR = new THREE.BoxGeometry(8.4, 10.4, 1.3)
  const wheels = []
  const pivots = []
  for (const s of [-1, 1]) {
    const piv = new THREE.Group()
    piv.position.set(21, 5.4, s * 15)
    g.add(piv)
    const w = add(wheelGeoF, black, 0, 0, 0, piv)
    w.rotation.x = Math.PI / 2
    add(hubF, hubMat, 0, 0, 0, w) // 허브(돌아가는 게 보이도록)
    wheels.push(w)
    pivots.push(piv)
    const wr = add(wheelGeoR, black, -19, 6, s * 15)
    wr.rotation.x = Math.PI / 2
    add(hubR, hubMat, 0, 0, 0, wr)
    wheels.push(wr)
  }
  const helmet = add(new THREE.SphereGeometry(3.3, 12, 10), std(isPlayer ? '#ffe14a' : '#f3f3f3'), -3, 14, 0)
  // 그림자(가짜)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(86, 46), new THREE.MeshBasicMaterial({ map: textures().blob, transparent: true, depthWrite: false }))
  blob.rotation.x = -Math.PI / 2
  blob.position.set(0, 0.55, 0)
  g.add(blob)
  g.userData = { wheels, pivots, helmet, rear, blob, frontWing }
  return g
}

// 계기판 + 핸들 (카메라에 붙는다)
export function makeSteeringWheel() {
  const g = new THREE.Group()
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.42, 8, 28), std('#1b1d22'))
  g.add(rim)
  const grip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.9), std('#e03a3a'))
  grip.position.set(0, 3.4, 0)
  g.add(grip)
  const cv = document.createElement('canvas')
  cv.width = 192
  cv.height = 96
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), new THREE.MeshBasicMaterial({ map: tex }))
  screen.position.set(0, 0.2, 0.2)
  g.add(screen)
  g.userData = { cv, tex }
  return g
}
