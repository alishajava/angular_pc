import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// --- DOM refs ---------------------------------------------------------------
const titleScreen = document.getElementById('title-screen')
const startBtn = document.getElementById('start-btn')
const hud = document.getElementById('hud')
const endScreen = document.getElementById('end-screen')
const endTitleEl = document.getElementById('end-title')
const endStatsEl = document.getElementById('end-stats')
const retryBtn = document.getElementById('retry-btn')
const pauseOverlay = document.getElementById('pause-overlay')
const hpFill = document.getElementById('hp-fill')
const heatFill = document.getElementById('heat-fill')
const energyFill = document.getElementById('energy-fill')
const overheatTag = document.getElementById('overheat-tag')
const shieldFill = document.getElementById('shield-fill')
const shieldTag = document.getElementById('shield-tag')
const waveNumEl = document.getElementById('wave-num')
const waveTotalEl = document.getElementById('wave-total')
const killCountEl = document.getElementById('kill-count')
const missileCountEl = document.getElementById('missile-count')
const hitFlashEl = document.getElementById('hit-flash')
const waveBannerEl = document.getElementById('wave-banner')
const radarCanvas = document.getElementById('radar')
const radarCtx = radarCanvas.getContext('2d')

// --- Constants ----------------------------------------------------------------
const WAVE_TOTAL = 5
const ARENA_RADIUS = 55

const MOVE_SPEED = 9
const BOOST_MULT = 1.9
const BOOST_DRAIN = 35
const ENERGY_REGEN = 18
const ENERGY_MAX = 100

const YAW_SENS = 0.0022
const PITCH_SENS = 0.0018
const PITCH_MIN = -0.45
const PITCH_MAX = 0.55

const CAM_DIST = 7
const CAM_HEIGHT = 3.2

const BLASTER_RANGE = 90
const BLASTER_DAMAGE = 8
const BLASTER_INTERVAL = 0.11
const BLASTER_HEAT_PER_SHOT = 8
const HEAT_MAX = 100
const HEAT_DECAY_IDLE = 32
const HEAT_DECAY_FIRING = 9
const OVERHEAT_LOCK = 2.4

const MISSILE_MAX = 6
const MISSILE_DAMAGE = 34
const MISSILE_SPLASH = 4
const MISSILE_COOLDOWN = 1.0
const MISSILE_REGEN_TIME = 7
const MISSILE_SPEED = 30
const MISSILE_TURN_RATE = 2.4
const MISSILE_LIFETIME = 4

const PLAYER_HP_MAX = 100
const PLAYER_RADIUS = 1.6

const SHIELD_DURATION = 2.5
const SHIELD_COOLDOWN = 10

const THRUST_ACCEL = 18
const MAX_ASCEND_SPEED = 9
const DESCENT_ACCEL = 7
const MAX_DESCEND_SPEED = 3.2
const MAX_ALTITUDE = 24
const FLIGHT_OBSTACLE_CLEAR_HEIGHT = 1.6

const ENEMY_HP_BASE = 36
const ENEMY_SPEED = 4.2
const ENEMY_ENGAGE_RANGE = 24
const ENEMY_STOP_RANGE = 16
const ENEMY_FIRE_MIN = 1.6
const ENEMY_FIRE_MAX = 2.8
const ENEMY_PROJ_SPEED = 20
const ENEMY_RADIUS = 1.8

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const rand = (min, max) => Math.random() * (max - min) + min

waveTotalEl.textContent = String(WAVE_TOTAL)

// --- Scene setup ----------------------------------------------------------------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1b1a36)
scene.fog = new THREE.Fog(0x1b1a36, 70, 250)

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 500)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
renderer.setSize(window.innerWidth, window.innerHeight)
document.body.appendChild(renderer.domElement)
const canvas = renderer.domElement

// 금속 장갑이 반사할 환경이 있어야 로봇이 어둡게 죽지 않고 입체감 있게 보인다
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.9

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x1a2638, 1.5)
scene.add(hemi)
const sun = new THREE.DirectionalLight(0xdfeaff, 1.8)
sun.position.set(30, 45, 20)
scene.add(sun)
const fill = new THREE.DirectionalLight(0x4d8bff, 0.5)
fill.position.set(-25, 20, -30)
scene.add(fill)

// --- 도시 배경 ----------------------------------------------------------------
// 하늘: 황혼 그라데이션 돔 + 별 + 달
{
  const geo = new THREE.SphereGeometry(400, 32, 20)
  const pos = geo.attributes.position
  const cols = []
  const top = new THREE.Color(0x070b20)
  const mid = new THREE.Color(0x2a2150)
  const low = new THREE.Color(0xc2607a)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const t = clamp(pos.getY(i) / 400, -0.1, 1)
    if (t < 0.18) c.copy(low).lerp(mid, clamp(t / 0.18, 0, 1))
    else c.copy(mid).lerp(top, clamp((t - 0.18) / 0.6, 0, 1))
    cols.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })))
  const starPos = []
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2
    const e = 0.25 + Math.random() * 1.1
    starPos.push(Math.cos(a) * Math.cos(e) * 380, Math.sin(e) * 380, Math.sin(a) * Math.cos(e) * 380)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })))
  const moon = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: 0xfff1c8, fog: false }))
  moon.position.set(-170, 150, -300)
  moon.lookAt(0, 0, 0)
  scene.add(moon)
}

// 바닥: 아스팔트 + 차선 + 가로등
const groundMat = new THREE.MeshStandardMaterial({ color: 0x1a2233, metalness: 0.1, roughness: 0.95, envMapIntensity: 0.25 })
const ground = new THREE.Mesh(new THREE.CircleGeometry(260, 64), groundMat)
ground.rotation.x = -Math.PI / 2
scene.add(ground)

const grid = new THREE.GridHelper(ARENA_RADIUS * 2, 44, 0x2a5a8a, 0x1b2a40)
grid.position.y = 0.02
scene.add(grid)

const boundaryRing = new THREE.Mesh(
  new THREE.RingGeometry(ARENA_RADIUS - 0.4, ARENA_RADIUS, 64),
  new THREE.MeshBasicMaterial({ color: 0x3fa6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
)
boundaryRing.rotation.x = -Math.PI / 2
boundaryRing.position.y = 0.03
scene.add(boundaryRing)

// 창문 텍스처: 어두운 외벽 + 불 켜진 창 (emissive 맵을 따로 만들어 밤에 빛나게)
const WIN_TEX_SPAN = 17.6 // 텍스처 한 장이 덮는 월드 길이 (창 8칸)
function makeFacadeTextures(seed, tint) {
  const N = 8
  const S = 256
  const cell = S / N
  const base = document.createElement('canvas')
  const glow = document.createElement('canvas')
  base.width = base.height = glow.width = glow.height = S
  const b = base.getContext('2d')
  const g = glow.getContext('2d')
  b.fillStyle = tint
  b.fillRect(0, 0, S, S)
  g.fillStyle = '#000'
  g.fillRect(0, 0, S, S)
  let sd = seed
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
  const lit = ['#ffd98a', '#ffe9b8', '#9fe0ff', '#ffc27a']
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px = x * cell + cell * 0.2
      const py = y * cell + cell * 0.18
      const w = cell * 0.6
      const h = cell * 0.62
      b.fillStyle = 'rgba(8,12,22,0.9)'
      b.fillRect(px, py, w, h)
      if (rnd() < 0.42) {
        const col = lit[Math.floor(rnd() * lit.length)]
        b.fillStyle = col
        b.fillRect(px, py, w, h)
        g.fillStyle = col
        g.fillRect(px, py, w, h)
      }
    }
  }
  const mk = (cv) => {
    const t = new THREE.CanvasTexture(cv)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  return { map: mk(base), emissiveMap: mk(glow) }
}
const FACADES = [
  ['#1d2740', 11], ['#2a2236', 23], ['#1a2b33', 37], ['#2b2a2f', 51],
].map(([tint, seed]) => {
  const t = makeFacadeTextures(seed, tint)
  return new THREE.MeshStandardMaterial({
    map: t.map, emissive: 0xffffff, emissiveMap: t.emissiveMap, emissiveIntensity: 0.9,
    metalness: 0.15, roughness: 0.85, envMapIntensity: 0.3,
  })
})
const ROOF_MAT = new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.9, envMapIntensity: 0.2 })
const beacons = [] // 옥상 경고등

function pickFacade() {
  return FACADES[Math.floor(Math.random() * FACADES.length)]
}
// 창 간격이 건물 크기와 상관없이 일정하도록 UV를 월드 크기에 맞춰 늘린다
function blockMesh(w, h, d, side, slantTop = 0) {
  const geo = new THREE.BoxGeometry(w, h, d)
  const uv = geo.attributes.uv
  const ox = Math.random()
  const oy = Math.random()
  for (let f = 0; f < 6; f++) {
    if (f === 2 || f === 3) continue
    const fw = f < 2 ? d : w
    for (let i = f * 4; i < f * 4 + 4; i++) {
      uv.setXY(i, uv.getX(i) * (fw / WIN_TEX_SPAN) + ox, uv.getY(i) * (h / WIN_TEX_SPAN) + oy)
    }
  }
  if (slantTop) {
    // 지붕 한쪽을 비스듬히 깎는다
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0 && pos.getX(i) > 0) pos.setY(i, pos.getY(i) - slantTop)
    geo.computeVertexNormals()
  }
  return new THREE.Mesh(geo, [side, side, ROOF_MAT, ROOF_MAT, side, side])
}
function cylinderMesh(r, h, side) {
  const geo = new THREE.CylinderGeometry(r, r, h, 20)
  const uv = geo.attributes.uv
  const ox = Math.random()
  const oy = Math.random()
  const circ = Math.PI * 2 * r
  const nSide = (20 + 1) * 2 // 옆면 정점 수 (그룹 0)
  for (let i = 0; i < nSide; i++) uv.setXY(i, uv.getX(i) * (circ / WIN_TEX_SPAN) + ox, uv.getY(i) * (h / WIN_TEX_SPAN) + oy)
  return new THREE.Mesh(geo, [side, ROOF_MAT, ROOF_MAT])
}

// 여러 모양의 건물: 단순 상자 / 계단식 / 원통 / 쌍둥이 / ㄱ자 / 기울어진 지붕 / 저층부+타워
// 반환값의 top은 가장 높은 지점 (옥상 장식 위치)
function makeBuilding(x, z, w, d, h, rotY = 0, kind = null) {
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  group.rotation.y = rotY
  const side = pickFacade()
  const add = (mesh, px, py, pz) => { mesh.position.set(px, py, pz); group.add(mesh); return mesh }
  const kinds = ['box', 'stepped', 'cylinder', 'twin', 'lshape', 'slant', 'podium']
  kind = kind || kinds[Math.floor(Math.random() * kinds.length)]
  let top = { x: 0, y: h, z: 0 }

  if (kind === 'stepped') {
    const tiers = [[1, 1, 0.55], [0.72, 0.72, 0.8], [0.45, 0.45, 1]]
    let y = 0
    for (const [fw, fd, fh] of tiers) {
      const th = h * fh - y
      add(blockMesh(w * fw, th, d * fd, side), 0, y + th / 2, 0)
      y += th
    }
  } else if (kind === 'cylinder') {
    const r = Math.min(w, d) * 0.55
    add(cylinderMesh(r, h, side), 0, h / 2, 0)
    add(cylinderMesh(r * 0.55, h * 0.18, side), 0, h + h * 0.09, 0)
    top = { x: 0, y: h * 1.18, z: 0 }
  } else if (kind === 'twin') {
    const hw = w * 0.38
    add(blockMesh(hw, h, d * 0.8, side), -w * 0.28, h / 2, 0)
    add(blockMesh(hw, h * 0.78, d * 0.8, side), w * 0.28, h * 0.39, 0)
    add(blockMesh(w, h * 0.22, d * 0.9, side), 0, h * 0.11, 0)
    top = { x: -w * 0.28, y: h, z: 0 }
  } else if (kind === 'lshape') {
    add(blockMesh(w, h, d * 0.45, side), 0, h / 2, -d * 0.27)
    add(blockMesh(w * 0.42, h * 0.72, d, side), -w * 0.29, h * 0.36, 0)
    top = { x: 0, y: h, z: -d * 0.27 }
  } else if (kind === 'slant') {
    const slope = h * 0.22
    add(blockMesh(w, h, d, side, slope), 0, h / 2, 0)
    top = { x: -w * 0.25, y: h, z: 0 }
  } else if (kind === 'podium') {
    add(blockMesh(w * 1.25, h * 0.28, d * 1.25, side), 0, h * 0.14, 0)
    add(blockMesh(w * 0.55, h * 0.72, d * 0.55, side), 0, h * 0.28 + h * 0.36, 0)
    top = { x: 0, y: h, z: 0 }
  } else {
    add(blockMesh(w, h, d, side), 0, h / 2, 0)
  }
  scene.add(group)

  // 옥상: 기계실·물탱크 + (높은 건물은) 안테나와 깜빡이는 경고등
  const roofBox = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 1.1, d * 0.3), ROOF_MAT)
  roofBox.position.set(top.x, top.y + 0.55, top.z)
  group.add(roofBox)
  if (h > 14) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4, 5), ROOF_MAT)
    ant.position.set(top.x, top.y + 3, top.z)
    group.add(ant)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 }))
    bulb.position.set(top.x, top.y + 5.2, top.z)
    group.add(bulb)
    beacons.push({ mat: bulb.material, phase: Math.random() * 6 })
  }
  return group
}

// 아레나 안 장애물: 중층 빌딩 (충돌 반경은 기존과 같음)
const obstacles = []
for (let i = 0; i < 7; i++) {
  const angle = (i / 7) * Math.PI * 2 + rand(-0.2, 0.2)
  const r = 16 + Math.random() * 30
  const x = Math.sin(angle) * r
  const z = Math.cos(angle) * r
  const h = 4 + Math.random() * 4
  const w = 2.6 + Math.random() * 1.6
  makeBuilding(x, z, w, w, h, rand(0, Math.PI))
  obstacles.push({ x, z, radius: w * 0.75 })
}

// 아레나 바깥: 도시 스카이라인 (방사형 도로 8개를 비워 두고 3겹으로 배치)
for (const [r0, r1, hMin, hMax, count] of [
  [64, 78, 7, 20, 20],
  [88, 118, 14, 36, 20],
  [128, 190, 22, 56, 22],
]) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand(-0.04, 0.04)
    const m = ((a / (Math.PI / 4)) % 1 + 1) % 1
    if (m < 0.07 || m > 0.93) continue // 도로가 지나는 자리
    const r = rand(r0, r1)
    const w = rand(7, 15)
    const d = rand(7, 15)
    makeBuilding(Math.sin(a) * r, Math.cos(a) * r, w, d, rand(hMin, hMax), -a)
  }
}

// 도로: 아레나를 감싸는 원형 도로 + 바깥으로 뻗는 8개 방사 도로 (점선 차선)
{
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe8d890, transparent: true, opacity: 0.55 })
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x232c3d, roughness: 0.95, envMapIntensity: 0.15 })
  const ring = new THREE.Mesh(new THREE.RingGeometry(ARENA_RADIUS + 2, ARENA_RADIUS + 11, 96), roadMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.015
  scene.add(ring)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 200), roadMat)
    road.rotation.x = -Math.PI / 2
    road.rotation.z = -a
    road.position.set(Math.sin(a) * 160, 0.016, Math.cos(a) * 160)
    scene.add(road)
    for (let d = ARENA_RADIUS + 14; d < 250; d += 16) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 4), lineMat)
      dash.rotation.x = -Math.PI / 2
      dash.rotation.z = -a
      dash.position.set(Math.sin(a) * d, 0.03, Math.cos(a) * d)
      scene.add(dash)
    }
  }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 2.4), lineMat)
    dash.rotation.x = -Math.PI / 2
    dash.rotation.z = -a - Math.PI / 2
    dash.position.set(Math.sin(a) * (ARENA_RADIUS + 6.5), 0.03, Math.cos(a) * (ARENA_RADIUS + 6.5))
    scene.add(dash)
  }
  // 가로등
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x20283a, roughness: 0.7 })
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0 })
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.05
    const px = Math.sin(a) * (ARENA_RADIUS + 12.5)
    const pz = Math.cos(a) * (ARENA_RADIUS + 12.5)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 7, 6), poleMat)
    pole.position.set(px, 3.5, pz)
    scene.add(pole)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), bulbMat)
    bulb.position.set(px, 7.2, pz)
    scene.add(bulb)
  }
}

// --- Mech model builder -----------------------------------------------------
// 80년대 일본 로봇 애니메이션 풍: 흰색·파랑·빨강·노랑 3원색 도장, 각진 장갑, 가슴 환기구,
// 얼굴 마스크와 V자 안테나, 두꺼운 외곽선(셀 셰이딩 느낌). 적은 "기계수/자쿠"풍의 모노아이 악역 로봇.
function createMechMesh({ bodyColor, trimColor = 0x1c2433, accentColor, visorColor, scale = 1, style = 'hero' }) {
  void bodyColor
  void trimColor
  const foe = style === 'foe'
  const group = new THREE.Group()
  const toy = (c, m = 0.18, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r })
  const PAL = foe
    ? { white: 0xcfc6b4, blue: 0x4a3068, red: 0x9c2c3c, yellow: 0xe0902a, gray: 0x3a3a48 }
    : { white: 0xf2f3f6, blue: 0x2a56b0, red: 0xd8352a, yellow: 0xf6c62c, gray: 0x5c626e }
  const whiteMat = toy(PAL.white)
  const blueMat = toy(PAL.blue)
  const redMat = toy(PAL.red)
  const yellowMat = toy(PAL.yellow, 0.3, 0.4)
  const grayMat = toy(PAL.gray, 0.4, 0.5)
  const darkMat = toy(0x14171d, 0.3, 0.6)
  const glowMat = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 2.2, roughness: 0.3 })
  const visorMat = new THREE.MeshStandardMaterial({ color: visorColor, emissive: visorColor, emissiveIntensity: 2.4, roughness: 0.25 })
  const lineMat = new THREE.LineBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.8 })

  // 외곽선이 있는 부품: 패널 라인이 또렷한 셀화 느낌
  function part(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, outline = true) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    parent.add(m)
    if (outline) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat))
    return m
  }
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d)
  const C = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg)

  // ---- 다리 (엉덩이 축에서 걷기 흔들림) ----
  function buildLeg(sign) {
    const pivot = new THREE.Group()
    pivot.position.set(sign * 0.52, 1.5, 0)
    part(pivot, B(0.52, 0.72, 0.58), whiteMat, 0, -0.36, 0) // 허벅지
    part(pivot, B(0.54, 0.1, 0.6), blueMat, 0, -0.18, 0) // 허벅지 띠
    part(pivot, B(0.48, 0.3, 0.3), redMat, 0, -0.78, 0.3, -0.2, 0, 0) // 무릎 보호대
    part(pivot, C(0.17, 0.17, 0.54), darkMat, 0, -0.78, 0, 0, 0, Math.PI / 2) // 무릎 관절
    part(pivot, B(0.5, 0.74, 0.58), whiteMat, 0, -1.12, 0, 0.05, 0, 0) // 정강이
    for (const s of [-1, 1]) part(pivot, B(0.08, 0.66, 0.5), blueMat, s * 0.28, -1.12, 0) // 정강이 측면
    part(pivot, B(0.3, 0.08, 0.06), yellowMat, 0, -1.0, 0.31, 0, 0, 0, false) // 정강이 노란 환기구
    part(pivot, B(0.3, 0.5, 0.2), grayMat, 0, -1.05, -0.36) // 종아리 부스터
    part(pivot, B(0.62, 0.28, 1.0), redMat, 0, -1.4, 0.14) // 발
    part(pivot, B(0.5, 0.14, 0.3), grayMat, 0, -1.34, 0.62, 0.3, 0, 0) // 발끝
    part(pivot, B(0.4, 0.2, 0.22), grayMat, 0, -1.34, -0.38) // 뒤꿈치
    return pivot
  }
  const legPivotL = buildLeg(-1)
  const legPivotR = buildLeg(1)
  group.add(legPivotL, legPivotR)

  // ---- 허리 / 스커트 ----
  part(group, B(1.1, 0.4, 0.76), darkMat, 0, 1.5, 0)
  part(group, B(0.74, 0.5, 0.14), redMat, 0, 1.3, 0.45, -0.25, 0, 0) // 앞 스커트
  part(group, B(0.26, 0.22, 0.08), yellowMat, 0, 1.52, 0.42) // 벨트 버클
  part(group, B(0.7, 0.5, 0.14), grayMat, 0, 1.32, -0.45, 0.22, 0, 0) // 뒤 스커트
  for (const s of [-1, 1]) {
    part(group, B(0.16, 0.5, 0.64), whiteMat, s * 0.7, 1.4, 0, 0, 0, s * 0.16) // 옆 스커트
    part(group, B(0.06, 0.28, 0.06), yellowMat, s * 0.79, 1.4, 0.26, 0, 0, 0, false)
  }

  // ---- 상체 ----
  const upperBody = new THREE.Group()
  upperBody.position.set(0, 1.75, 0)
  group.add(upperBody)

  part(upperBody, B(0.72, 0.32, 0.6), darkMat, 0, 0.1, 0) // 허리
  part(upperBody, B(1.0, 0.24, 0.7), whiteMat, 0, 0.32, 0) // 복부
  part(upperBody, B(1.5, 0.92, 1.0), blueMat, 0, 0.88, 0) // 가슴(메인)
  part(upperBody, B(1.3, 0.28, 0.12), redMat, 0, 0.55, 0.53, 0.18, 0, 0) // 가슴 하단 판
  for (const s of [-1, 1]) {
    part(upperBody, B(0.52, 0.28, 0.1), yellowMat, s * 0.4, 1.06, 0.53) // 가슴 환기구
    for (let i = 0; i < 3; i++) part(upperBody, B(0.46, 0.025, 0.02), darkMat, s * 0.4, 0.98 + i * 0.08, 0.585, 0, 0, 0, false)
  }
  if (foe) {
    part(upperBody, C(0.2, 0.2, 0.1, 14), glowMat, 0, 0.76, 0.54, Math.PI / 2, 0, 0, false) // 악역 코어 눈
    part(upperBody, C(0.28, 0.28, 0.06, 14), grayMat, 0, 0.76, 0.5, Math.PI / 2, 0, 0)
  } else {
    for (const s of [-1, 1]) part(upperBody, B(0.07, 0.34, 0.05), yellowMat, s * 0.11, 0.74, 0.56, 0, 0, s * -0.45, false) // 가슴 V 마크
  }
  part(upperBody, B(1.0, 0.14, 0.82), redMat, 0, 1.38, 0) // 칼라
  part(upperBody, B(1.3, 0.78, 0.16), grayMat, 0, 0.86, -0.58) // 등판
  part(upperBody, C(0.2, 0.24, 0.22, 8), darkMat, 0, 1.46, 0) // 목
  if (foe) for (const s of [-1, 1]) part(upperBody, C(0.035, 0.035, 0.5, 6), grayMat, s * 0.3, 1.56, 0.12, 0, 0, s * 0.55, false) // 호스

  // ---- 머리 ----
  part(upperBody, B(0.64, 0.5, 0.62), whiteMat, 0, 1.76, 0) // 헬멧
  part(upperBody, B(0.44, 0.2, 0.1), whiteMat, 0, 1.78, 0.33) // 얼굴 패널
  part(upperBody, B(0.4, 0.2, 0.12), grayMat, 0, 1.58, 0.33) // 입 마스크
  for (let i = -1; i <= 1; i++) part(upperBody, B(0.025, 0.14, 0.02), darkMat, i * 0.1, 1.58, 0.395, 0, 0, 0, false) // 마스크 그릴
  for (const s of [-1, 1]) {
    part(upperBody, B(0.1, 0.4, 0.5), blueMat, s * 0.37, 1.72, 0.02) // 귀/볼 가드
    part(upperBody, B(0.12, 0.1, 0.2), yellowMat, s * 0.37, 1.82, 0.12, 0, 0, 0, false)
  }
  let visor
  if (foe) {
    part(upperBody, B(0.52, 0.12, 0.06), darkMat, 0, 1.79, 0.35, 0, 0, 0, false) // 모노아이 레일
    visor = part(upperBody, C(0.1, 0.1, 0.06, 14), visorMat, 0, 1.79, 0.37, Math.PI / 2, 0, 0, false)
    part(upperBody, C(0.0, 0.1, 0.6, 4), yellowMat, 0, 2.2, 0.06, -0.12, 0, 0) // 외뿔
    for (const s of [-1, 1]) part(upperBody, C(0.0, 0.07, 0.34, 4), yellowMat, s * 0.3, 2.04, 0, 0, 0, s * -0.7) // 옆뿔
  } else {
    visor = part(upperBody, B(0.15, 0.07, 0.04), visorMat, -0.11, 1.78, 0.385, 0, 0, 0.15, false) // 눈
    part(upperBody, B(0.15, 0.07, 0.04), visorMat, 0.11, 1.78, 0.385, 0, 0, -0.15, false)
    for (const s of [-1, 1]) {
      part(upperBody, B(0.24, 0.05, 0.05), redMat, s * 0.11, 1.87, 0.37, 0, 0, s * 0.3, false) // 눈썹 능선
      part(upperBody, B(0.05, 0.62, 0.07), yellowMat, s * 0.17, 2.16, 0.12, -0.28, 0, s * -0.42) // V자 안테나(크레스트)
    }
    part(upperBody, B(0.11, 0.11, 0.06), redMat, 0, 1.98, 0.32, 0, 0, Math.PI / 4) // 이마 보석
  }

  // ---- 팔 + 총 ----
  function buildArm(sign) {
    const sx = sign * 1.08
    const shoulder = part(upperBody, B(0.74, 0.56, 0.82), foe ? blueMat : redMat, sx, 1.1, 0, 0, 0, sign * -0.1) // 큼직한 어깨 장갑
    part(upperBody, B(0.76, 0.08, 0.62), whiteMat, sx, 1.4, 0, 0, 0, sign * -0.1, false) // 어깨 흰 줄
    part(upperBody, B(0.3, 0.12, 0.84), yellowMat, sx + sign * 0.04, 1.15, 0, 0, 0, sign * -0.1, false) // 어깨 노란 띠
    if (foe) part(upperBody, C(0.0, 0.16, 0.56, 5), yellowMat, sx + sign * 0.14, 1.64, 0, 0, 0, sign * -0.5) // 어깨 가시
    const upperArm = part(upperBody, C(0.18, 0.2, 0.5), whiteMat, sign * 1.02, 0.6, 0)
    part(upperBody, new THREE.SphereGeometry(0.18, 10, 8), darkMat, sign * 1.02, 0.33, 0, 0, 0, 0, false) // 팔꿈치
    part(upperBody, B(0.4, 0.4, 0.62), blueMat, sign * 1.02, 0.24, 0.33) // 팔뚝(총 수납부)
    part(upperBody, B(0.42, 0.07, 0.1), yellowMat, sign * 1.02, 0.24, 0.52, 0, 0, 0, false)
    const gun = part(upperBody, C(0.1, 0.12, 0.9), grayMat, sign * 1.02, 0.24, 0.56, Math.PI / 2, 0, 0)
    part(upperBody, C(0.15, 0.15, 0.08), yellowMat, sign * 1.02, 0.24, 0.78, Math.PI / 2, 0, 0, false) // 총열 링
    part(upperBody, C(0.07, 0.07, 0.06), glowMat, sign * 1.02, 0.24, 1.0, Math.PI / 2, 0, 0, false) // 총구 빛
    const muzzle = new THREE.Object3D()
    muzzle.position.set(sign * 1.02, 0.24, 1.0)
    upperBody.add(muzzle)
    return { shoulder, upperArm, gun, muzzle }
  }
  const armL = buildArm(-1)
  const armR = buildArm(1)

  // ---- 어깨 미사일 포드 (오른쪽) ----
  part(upperBody, B(0.54, 0.42, 0.74), grayMat, 1.0, 1.66, -0.15)
  part(upperBody, B(0.56, 0.06, 0.52), yellowMat, 1.0, 1.88, -0.15, 0, 0, 0, false)
  for (const dx of [-0.1, 0.1]) for (const dy of [-0.07, 0.07]) {
    part(upperBody, C(0.0, 0.07, 0.2, 8), redMat, 1.0 + dx, 1.66 + dy, 0.28, Math.PI / 2, 0, 0, false) // 미사일 탄두
  }
  const missileMuzzle = new THREE.Object3D()
  missileMuzzle.position.set(1.0, 1.66, 0.25)
  upperBody.add(missileMuzzle)

  // ---- 백팩: 쌍 부스터 + 빔 사벨 손잡이 ----
  function buildThruster(xOffset) {
    const tg = new THREE.Group()
    tg.position.set(xOffset, 0, 0)
    part(tg, C(0.15, 0.18, 0.85), grayMat, 0, 0, 0)
    part(tg, C(0.185, 0.185, 0.1), yellowMat, 0, 0.15, 0, 0, 0, 0, false)
    part(tg, C(0.2, 0.13, 0.16), darkMat, 0, -0.5, 0)
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.6, 8),
      new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0 }),
    )
    flame.position.y = -0.9
    flame.rotation.x = Math.PI
    tg.add(flame)
    return { group: tg, flame }
  }
  const backpack = new THREE.Group()
  backpack.position.set(0, 0.85, -0.66)
  const thrusterL = buildThruster(-0.3)
  const thrusterR = buildThruster(0.3)
  backpack.add(thrusterL.group, thrusterR.group)
  part(backpack, B(0.96, 0.5, 0.16), whiteMat, 0, 0.25, -0.05) // 백팩 본체
  upperBody.add(backpack)
  for (const s of [-1, 1]) {
    if (foe) {
      part(upperBody, B(0.1, 0.7, 0.3), grayMat, s * 0.62, 1.25, -0.66, -0.25, 0, s * 0.45) // 등 지느러미
    } else {
      part(upperBody, C(0.055, 0.055, 0.95, 8), grayMat, s * 0.52, 1.3, -0.66, -0.3, 0, s * 0.32) // 빔 사벨 손잡이
      part(upperBody, C(0.07, 0.07, 0.12, 8), yellowMat, s * 0.52, 1.3, -0.66, -0.3, 0, s * 0.32, false)
      part(upperBody, C(0.04, 0.04, 0.12, 8), glowMat, s * 0.66, 1.78, -0.78, -0.3, 0, s * 0.32, false) // 사벨 끝 빛
    }
  }

  group.scale.setScalar(scale)

  return { group, legPivotL, legPivotR, upperBody, armL, armR, missileMuzzle, visor, thrusterL, thrusterR }
}

function worldPos(obj3d) {
  const v = new THREE.Vector3()
  obj3d.getWorldPosition(v)
  return v
}

function getAimDirection(yaw, pitch) {
  const dir = new THREE.Vector3(0, 0, 1)
  const euler = new THREE.Euler(-pitch, yaw, 0, 'YXZ')
  dir.applyEuler(euler)
  return dir
}

// --- Audio (Web Audio synthesis, no asset files) -----------------------------
let audioCtx = null
let masterGain = null
let soundMuted = false // M 키로 소리 끄기/켜기
function ensureAudio() {
  if (audioCtx) return audioCtx
  audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  masterGain = audioCtx.createGain()
  masterGain.gain.value = soundMuted ? 0 : 0.4
  masterGain.connect(audioCtx.destination)
  return audioCtx
}

function noiseBuffer(ctx, duration) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

function playTone({ freqFrom, freqTo, duration, type = 'sawtooth', gain = 0.3, delay = 0 }) {
  if (!audioCtx) return
  const ctx = audioCtx
  const t0 = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(Math.max(20, freqFrom), t0)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + duration)
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration)
  osc.connect(g)
  g.connect(masterGain)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

function playNoiseBurst({ duration, filterFreqFrom, filterFreqTo, gain = 0.3, type = 'lowpass', delay = 0 }) {
  if (!audioCtx) return
  const ctx = audioCtx
  const t0 = ctx.currentTime + delay
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx, duration)
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.setValueAtTime(filterFreqFrom, t0)
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqTo), t0 + duration)
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration)
  src.connect(filter)
  filter.connect(g)
  g.connect(masterGain)
  src.start(t0)
  src.stop(t0 + duration + 0.02)
}

function playBlasterSound() {
  playTone({ freqFrom: 1100, freqTo: 280, duration: 0.09, type: 'sawtooth', gain: 0.16 })
}
function playEnemyBlasterSound() {
  playTone({ freqFrom: 700, freqTo: 160, duration: 0.1, type: 'sawtooth', gain: 0.12 })
}
function playMissileLaunchSound() {
  playTone({ freqFrom: 140, freqTo: 480, duration: 0.3, type: 'sawtooth', gain: 0.2 })
  playNoiseBurst({ duration: 0.25, filterFreqFrom: 1800, filterFreqTo: 300, gain: 0.1 })
}
function playExplosionSound() {
  playNoiseBurst({ duration: 0.45, filterFreqFrom: 2200, filterFreqTo: 80, gain: 0.32 })
  playTone({ freqFrom: 90, freqTo: 40, duration: 0.35, type: 'sine', gain: 0.28 })
}
function playHitSound() {
  playTone({ freqFrom: 220, freqTo: 90, duration: 0.14, type: 'square', gain: 0.2 })
}
function playShieldActivateSound() {
  playTone({ freqFrom: 280, freqTo: 950, duration: 0.25, type: 'sine', gain: 0.18 })
  playNoiseBurst({ duration: 0.2, filterFreqFrom: 500, filterFreqTo: 2200, gain: 0.07 })
}
function playShieldBlockSound() {
  playTone({ freqFrom: 1300, freqTo: 1300, duration: 0.07, type: 'sine', gain: 0.16 })
  playNoiseBurst({ duration: 0.09, filterFreqFrom: 3200, filterFreqTo: 1400, gain: 0.08 })
}
function playOverheatSound() {
  playTone({ freqFrom: 500, freqTo: 500, duration: 0.09, type: 'square', gain: 0.14 })
  playTone({ freqFrom: 750, freqTo: 750, duration: 0.09, type: 'square', gain: 0.14, delay: 0.11 })
}
function playWaveClearSound() {
  playTone({ freqFrom: 520, freqTo: 520, duration: 0.12, type: 'sine', gain: 0.18 })
  playTone({ freqFrom: 660, freqTo: 660, duration: 0.12, type: 'sine', gain: 0.18, delay: 0.12 })
  playTone({ freqFrom: 880, freqTo: 880, duration: 0.18, type: 'sine', gain: 0.2, delay: 0.24 })
}
function playVictorySound() {
  playTone({ freqFrom: 523, freqTo: 523, duration: 0.14, type: 'sine', gain: 0.2 })
  playTone({ freqFrom: 659, freqTo: 659, duration: 0.14, type: 'sine', gain: 0.2, delay: 0.14 })
  playTone({ freqFrom: 784, freqTo: 784, duration: 0.14, type: 'sine', gain: 0.2, delay: 0.28 })
  playTone({ freqFrom: 1047, freqTo: 1047, duration: 0.32, type: 'sine', gain: 0.22, delay: 0.42 })
}
function playDefeatSound() {
  playTone({ freqFrom: 300, freqTo: 70, duration: 0.6, type: 'sawtooth', gain: 0.2 })
}

// continuous thruster hum - started/stopped rather than one-shot
let thrusterAudio = null
function startThrusterSound() {
  if (!audioCtx || thrusterAudio) return
  const osc = audioCtx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(85, audioCtx.currentTime)
  const g = audioCtx.createGain()
  g.gain.value = 0
  osc.connect(g)
  g.connect(masterGain)
  osc.start()
  g.gain.linearRampToValueAtTime(0.11, audioCtx.currentTime + 0.12)
  thrusterAudio = { osc, g }
}
function stopThrusterSound() {
  if (!thrusterAudio) return
  const { osc, g } = thrusterAudio
  const t = audioCtx.currentTime
  g.gain.cancelScheduledValues(t)
  g.gain.setValueAtTime(g.gain.value, t)
  g.gain.linearRampToValueAtTime(0, t + 0.18)
  osc.stop(t + 0.2)
  thrusterAudio = null
}

// --- Effects (beams / flashes / explosions) ---------------------------------
const effects = []
function spawnEffect(mesh, { duration, fromOpacity, toOpacity, fromScale = 1, toScale = 1 }) {
  mesh.material.transparent = true
  mesh.material.opacity = fromOpacity
  mesh.scale.setScalar(fromScale)
  scene.add(mesh)
  effects.push({ mesh, start: clock.elapsedTime, duration, fromOpacity, toOpacity, fromScale, toScale })
}
function spawnBeam(from, to) {
  const dir = to.clone().sub(from)
  const len = Math.max(0.05, dir.length())
  const geo = new THREE.CylinderGeometry(0.035, 0.035, len, 6, 1, true)
  const mat = new THREE.MeshBasicMaterial({ color: 0x7fe0ff })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.copy(from).addScaledVector(dir, 0.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
  spawnEffect(mesh, { duration: 0.08, fromOpacity: 0.9, toOpacity: 0 })
  spawnFlash(from)
}
function spawnFlash(pos) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xaee9ff }))
  mesh.position.copy(pos)
  spawnEffect(mesh, { duration: 0.15, fromOpacity: 1, toOpacity: 0, fromScale: 0.5, toScale: 1.3 })
}
function spawnExplosion(pos) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffa94d }))
  mesh.position.copy(pos)
  spawnEffect(mesh, { duration: 0.5, fromOpacity: 0.9, toOpacity: 0, fromScale: 0.3, toScale: 2.4 })
  playExplosionSound()
}
function updateEffects() {
  const t = clock.elapsedTime
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]
    const f = Math.min(1, (t - e.start) / e.duration)
    e.mesh.material.opacity = THREE.MathUtils.lerp(e.fromOpacity, e.toOpacity, f)
    e.mesh.scale.setScalar(THREE.MathUtils.lerp(e.fromScale, e.toScale, f))
    if (f >= 1) {
      scene.remove(e.mesh)
      e.mesh.geometry.dispose()
      e.mesh.material.dispose()
      effects.splice(i, 1)
    }
  }
}

// --- Player -------------------------------------------------------------------
const playerBuild = createMechMesh({ bodyColor: 0xdfe7f0, trimColor: 0x26344d, accentColor: 0x2fb8ff, visorColor: 0x7fe9ff, scale: 1, style: 'hero' })
scene.add(playerBuild.group)

const player = {
  pos: new THREE.Vector3(0, 0, 0),
  yaw: 0,
  pitch: 0,
  hp: PLAYER_HP_MAX,
  heat: 0,
  overheatUntil: 0,
  energy: ENERGY_MAX,
  missiles: MISSILE_MAX,
  missileCooldown: 0,
  missileRegenTimer: MISSILE_REGEN_TIME,
  blasterCooldown: 0,
  walkCycle: 0,
  moving: false,
  shieldActiveUntil: 0,
  shieldCooldownStartedAt: -SHIELD_COOLDOWN,
  vy: 0,
  thrusting: false,
  parts: playerBuild,
}

const shieldMesh = new THREE.Mesh(
  new THREE.SphereGeometry(2.1, 20, 14),
  new THREE.MeshBasicMaterial({ color: 0x5fd0ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
)
shieldMesh.visible = false
scene.add(shieldMesh)

const raycaster = new THREE.Raycaster()
let lastGun = 'R'

// --- Enemies --------------------------------------------------------------------
const enemies = []
const enemyHitboxes = []
const enemyProjectiles = []
const missiles = []

function spawnEnemy(waveN) {
  const angle = Math.random() * Math.PI * 2
  const r = ARENA_RADIUS * 0.78
  const pos = new THREE.Vector3(Math.sin(angle) * r, 0, Math.cos(angle) * r)
  const hpMax = ENEMY_HP_BASE + (waveN - 1) * 6
  const built = createMechMesh({ bodyColor: 0x4a2c30, trimColor: 0x17100f, accentColor: 0xff4a2a, visorColor: 0xff5a3a, scale: 0.92, style: 'foe' })
  scene.add(built.group)
  const hitbox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.4, 1.8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  hitbox.position.y = 1.5
  built.group.add(hitbox)
  const enemy = {
    group: built.group,
    parts: built,
    pos: pos.clone(),
    yaw: 0,
    hp: hpMax,
    hpMax,
    fireTimer: rand(0.6, 1.8),
    moving: false,
    walkCycle: Math.random() * 10,
    hitbox,
    dead: false,
  }
  hitbox.userData.enemyRef = enemy
  enemies.push(enemy)
  enemyHitboxes.push(hitbox)
  return enemy
}

function enemyFire(en) {
  const dir = player.pos.clone().sub(en.pos)
  dir.y = 0
  dir.normalize()
  const muzzlePos = worldPos(en.parts.armR.muzzle)
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff6b4d }))
  mesh.position.copy(muzzlePos)
  scene.add(mesh)
  enemyProjectiles.push({
    mesh,
    pos: muzzlePos.clone(),
    vel: dir.multiplyScalar(ENEMY_PROJ_SPEED),
    life: 4,
    damage: rand(8, 14),
  })
  playEnemyBlasterSound()
}

function damageEnemy(enemy, dmg) {
  if (enemy.dead) return
  enemy.hp -= dmg
  if (enemy.hp <= 0) killEnemy(enemy)
}

function killEnemy(enemy) {
  if (enemy.dead) return
  enemy.dead = true
  spawnExplosion(enemy.pos.clone().add(new THREE.Vector3(0, 1.3, 0)))
  scene.remove(enemy.group)
  const idx = enemies.indexOf(enemy)
  if (idx >= 0) enemies.splice(idx, 1)
  const hidx = enemyHitboxes.indexOf(enemy.hitbox)
  if (hidx >= 0) enemyHitboxes.splice(hidx, 1)
  state.kills += 1
  checkWaveClear()
}

function updateEnemies(dt) {
  for (const en of enemies) {
    const toPlayer = player.pos.clone().sub(en.pos)
    toPlayer.y = 0
    const dist = toPlayer.length()
    if (dist > ENEMY_STOP_RANGE) {
      const dir = toPlayer.clone().normalize()
      en.pos.addScaledVector(dir, ENEMY_SPEED * dt)
      en.yaw = Math.atan2(dir.x, dir.z)
      en.moving = true
      en.walkCycle += dt * 8
    } else {
      en.moving = false
      if (dist > 0.01) en.yaw = Math.atan2(toPlayer.x, toPlayer.z)
    }
    en.fireTimer -= dt
    if (dist <= ENEMY_ENGAGE_RANGE && en.fireTimer <= 0) {
      enemyFire(en)
      en.fireTimer = rand(ENEMY_FIRE_MIN, ENEMY_FIRE_MAX)
    }
    resolveCircleObstacles(en.pos, ENEMY_RADIUS)
    if (en.pos.length() > ARENA_RADIUS - 1) en.pos.setLength(ARENA_RADIUS - 1)

    en.group.position.copy(en.pos)
    en.group.rotation.y = en.yaw
    if (en.moving) {
      en.parts.legPivotL.rotation.x = Math.sin(en.walkCycle) * 0.5
      en.parts.legPivotR.rotation.x = Math.sin(en.walkCycle + Math.PI) * 0.5
    } else {
      en.parts.legPivotL.rotation.x = THREE.MathUtils.lerp(en.parts.legPivotL.rotation.x, 0, 0.2)
      en.parts.legPivotR.rotation.x = THREE.MathUtils.lerp(en.parts.legPivotR.rotation.x, 0, 0.2)
    }
  }

  // player <-> enemy separation
  for (const en of enemies) {
    const d = player.pos.distanceTo(en.pos)
    const minDist = PLAYER_RADIUS + ENEMY_RADIUS
    if (d < minDist && d > 0.0001) {
      const push = minDist - d
      const dir = player.pos.clone().sub(en.pos).normalize()
      player.pos.addScaledVector(dir, push * 0.5)
      en.pos.addScaledVector(dir, -push * 0.5)
    }
  }
  // enemy <-> enemy separation
  for (let i = 0; i < enemies.length; i++) {
    for (let j = i + 1; j < enemies.length; j++) {
      const a = enemies[i]
      const b = enemies[j]
      const d = a.pos.distanceTo(b.pos)
      const minDist = ENEMY_RADIUS * 2
      if (d < minDist && d > 0.0001) {
        const push = (minDist - d) * 0.5
        const dir = a.pos.clone().sub(b.pos).normalize()
        a.pos.addScaledVector(dir, push)
        b.pos.addScaledVector(dir, -push)
      }
    }
  }
}

function updateEnemyProjectiles(dt) {
  for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
    const p = enemyProjectiles[i]
    p.life -= dt
    p.pos.addScaledVector(p.vel, dt)
    p.mesh.position.copy(p.pos)
    const target = player.pos.clone().add(new THREE.Vector3(0, 1.3, 0))
    const d = p.pos.distanceTo(target)
    if (d < 1.6) {
      damagePlayer(p.damage)
      scene.remove(p.mesh)
      enemyProjectiles.splice(i, 1)
      continue
    }
    if (p.life <= 0) {
      scene.remove(p.mesh)
      enemyProjectiles.splice(i, 1)
    }
  }
}

// --- Obstacle collision -------------------------------------------------------
function resolveCircleObstacles(pos, radius) {
  for (const ob of obstacles) {
    const dx = pos.x - ob.x
    const dz = pos.z - ob.z
    const d = Math.hypot(dx, dz)
    const minDist = radius + ob.radius
    if (d < minDist && d > 0.0001) {
      const push = minDist - d
      pos.x += (dx / d) * push
      pos.z += (dz / d) * push
    }
  }
}

// --- Weapons: player ----------------------------------------------------------
function fireBlaster() {
  player.blasterCooldown = BLASTER_INTERVAL
  player.heat = Math.min(HEAT_MAX, player.heat + BLASTER_HEAT_PER_SHOT)
  if (player.heat >= HEAT_MAX) {
    player.overheatUntil = clock.elapsedTime + OVERHEAT_LOCK
    playOverheatSound()
  }
  playBlasterSound()

  const aimDir = getAimDirection(player.yaw, player.pitch)
  const headPos = new THREE.Vector3(player.pos.x, player.pos.y + 1.9, player.pos.z)
  raycaster.set(headPos, aimDir)
  raycaster.far = BLASTER_RANGE
  const hits = raycaster.intersectObjects(enemyHitboxes, false)
  let hitPoint
  if (hits.length) {
    hitPoint = hits[0].point
    const enemy = hits[0].object.userData.enemyRef
    damageEnemy(enemy, BLASTER_DAMAGE)
  } else {
    hitPoint = headPos.clone().addScaledVector(aimDir, BLASTER_RANGE)
  }

  const gunPart = lastGun === 'L' ? player.parts.armL.muzzle : player.parts.armR.muzzle
  lastGun = lastGun === 'L' ? 'R' : 'L'
  spawnBeam(worldPos(gunPart), hitPoint)
}

function createMissileMesh() {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.6, 6),
    new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.6, roughness: 0.3 }),
  )
  body.rotation.x = Math.PI / 2
  g.add(body)
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.22, 6),
    new THREE.MeshStandardMaterial({ color: 0xff6b4d, emissive: 0xff6b4d, emissiveIntensity: 1.2 }),
  )
  tip.rotation.x = Math.PI / 2
  tip.position.z = 0.4
  g.add(tip)
  return g
}

function fireMissile() {
  if (state.phase !== 'playing') return
  if (player.missiles <= 0 || player.missileCooldown > 0) return
  player.missiles -= 1
  player.missileCooldown = MISSILE_COOLDOWN
  const aimDir = getAimDirection(player.yaw, player.pitch)
  const startPos = worldPos(player.parts.missileMuzzle)
  const mesh = createMissileMesh()
  mesh.position.copy(startPos)
  scene.add(mesh)
  missiles.push({ mesh, pos: startPos.clone(), vel: aimDir.clone().multiplyScalar(MISSILE_SPEED), life: MISSILE_LIFETIME, target: null })
  playMissileLaunchSound()
}

function findMissileTarget(pos, vel) {
  const dir = vel.clone().normalize()
  let best = null
  let bestDot = 0.5
  for (const en of enemies) {
    const toE = en.pos.clone().sub(pos)
    const dist = toE.length()
    if (dist > 55) continue
    const dot = toE.normalize().dot(dir)
    if (dot > bestDot) {
      bestDot = dot
      best = en
    }
  }
  return best
}

function explodeMissile(pos) {
  for (const en of [...enemies]) {
    if (en.pos.distanceTo(pos) <= MISSILE_SPLASH) damageEnemy(en, MISSILE_DAMAGE)
  }
  spawnExplosion(pos)
}

function updateMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i]
    m.life -= dt
    if (!m.target || m.target.dead) m.target = findMissileTarget(m.pos, m.vel)
    if (m.target && !m.target.dead) {
      const toTarget = m.target.pos.clone().sub(m.pos).normalize()
      const curDir = m.vel.clone().normalize()
      const newDir = curDir.lerp(toTarget, Math.min(1, MISSILE_TURN_RATE * dt)).normalize()
      m.vel.copy(newDir.multiplyScalar(MISSILE_SPEED))
    }
    m.pos.addScaledVector(m.vel, dt)
    m.mesh.position.copy(m.pos)
    m.mesh.lookAt(m.pos.clone().add(m.vel))

    let exploded = false
    for (const en of enemies) {
      if (en.pos.distanceTo(m.pos) < 2.2) {
        explodeMissile(m.pos)
        exploded = true
        break
      }
    }
    if (!exploded && m.life <= 0) {
      scene.remove(m.mesh)
      missiles.splice(i, 1)
      continue
    }
    if (exploded) {
      scene.remove(m.mesh)
      missiles.splice(i, 1)
    }
  }
}

// --- Player damage / state ---------------------------------------------------
function damagePlayer(dmg) {
  if (state.phase !== 'playing') return
  if (clock.elapsedTime < player.shieldActiveUntil) {
    spawnShieldHitEffect()
    playShieldBlockSound()
    return
  }
  player.hp = Math.max(0, player.hp - dmg)
  flashHit()
  playHitSound()
  if (player.hp <= 0) triggerEnd(false)
}
function flashHit() {
  hitFlashEl.style.transition = 'none'
  hitFlashEl.style.opacity = '0.6'
  requestAnimationFrame(() => {
    hitFlashEl.style.transition = 'opacity 0.4s'
    hitFlashEl.style.opacity = '0'
  })
}

function activateShield() {
  if (state.phase !== 'playing') return
  const now = clock.elapsedTime
  if (now - player.shieldCooldownStartedAt < SHIELD_COOLDOWN) return
  player.shieldCooldownStartedAt = now
  player.shieldActiveUntil = now + SHIELD_DURATION
  playShieldActivateSound()
}

function spawnShieldHitEffect() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 10), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }))
  mesh.position.set(player.pos.x, player.pos.y + 1.6, player.pos.z)
  spawnEffect(mesh, { duration: 0.25, fromOpacity: 0.85, toOpacity: 0, fromScale: 0.8, toScale: 2.4 })
}

function updateShield() {
  const active = clock.elapsedTime < player.shieldActiveUntil
  shieldMesh.visible = active
  if (active) {
    shieldMesh.position.set(player.pos.x, player.pos.y + 1.6, player.pos.z)
    shieldMesh.material.opacity = 0.16 + Math.sin(clock.elapsedTime * 10) * 0.05
  }
}

// --- Movement / camera ---------------------------------------------------------
const keys = new Set()
let boosting = false
let blasterHeld = false
let pausedForPointer = false
let thrustHeld = false

window.addEventListener('keydown', (e) => {
  keys.add(e.code)
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') boosting = true
  if (e.code === 'KeyE') activateShield()
  if (e.code === 'KeyM') {
    soundMuted = !soundMuted
    if (masterGain) masterGain.gain.value = soundMuted ? 0 : 0.4
  }
  if (e.code === 'Space') {
    e.preventDefault()
    thrustHeld = true
  }
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') boosting = false
  if (e.code === 'Space') thrustHeld = false
})

canvas.addEventListener('mousedown', (e) => {
  if (state.phase !== 'playing') return
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock()
    return
  }
  if (e.button === 0) blasterHeld = true
  if (e.button === 2) fireMissile()
})
canvas.addEventListener('mouseup', (e) => {
  if (e.button === 0) blasterHeld = false
})
canvas.addEventListener('contextmenu', (e) => e.preventDefault())

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return
  player.yaw -= e.movementX * YAW_SENS
  player.pitch = clamp(player.pitch - e.movementY * PITCH_SENS, PITCH_MIN, PITCH_MAX)
})

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) {
    blasterHeld = false
    thrustHeld = false
    stopThrusterSound()
    if (state.phase === 'playing') {
      pausedForPointer = true
      pauseOverlay.style.display = 'flex'
    }
  } else {
    pausedForPointer = false
    pauseOverlay.style.display = 'none'
  }
})
pauseOverlay.addEventListener('click', () => {
  if (state.phase === 'playing') canvas.requestPointerLock()
})

function updateMovement(dt) {
  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw))
  const right = new THREE.Vector3(Math.sin(player.yaw + Math.PI / 2), 0, Math.cos(player.yaw + Math.PI / 2))
  let moveX = 0
  let moveZ = 0
  if (keys.has('KeyW')) { moveX += forward.x; moveZ += forward.z }
  if (keys.has('KeyS')) { moveX -= forward.x; moveZ -= forward.z }
  if (keys.has('KeyD')) { moveX += right.x; moveZ += right.z }
  if (keys.has('KeyA')) { moveX -= right.x; moveZ -= right.z }
  const moving = moveX !== 0 || moveZ !== 0
  let speed = MOVE_SPEED
  const wantBoost = boosting && moving && player.energy > 0
  if (wantBoost) {
    speed *= BOOST_MULT
    player.energy = Math.max(0, player.energy - BOOST_DRAIN * dt)
  } else {
    player.energy = Math.min(ENERGY_MAX, player.energy + ENERGY_REGEN * dt)
  }
  if (moving) {
    const len = Math.hypot(moveX, moveZ)
    player.pos.x += (moveX / len) * speed * dt
    player.pos.z += (moveZ / len) * speed * dt
    player.walkCycle += dt * (wantBoost ? 14 : 9)
  }
  player.moving = moving

  if (player.pos.y < FLIGHT_OBSTACLE_CLEAR_HEIGHT) resolveCircleObstacles(player.pos, PLAYER_RADIUS)
  const flatPos = new THREE.Vector2(player.pos.x, player.pos.z)
  if (flatPos.length() > ARENA_RADIUS - 1) {
    flatPos.setLength(ARENA_RADIUS - 1)
    player.pos.x = flatPos.x
    player.pos.z = flatPos.y
  }

  playerBuild.group.position.copy(player.pos)
  playerBuild.group.rotation.y = player.yaw
  playerBuild.upperBody.rotation.x = -player.pitch * 0.6

  if (moving) {
    playerBuild.legPivotL.rotation.x = Math.sin(player.walkCycle) * 0.5
    playerBuild.legPivotR.rotation.x = Math.sin(player.walkCycle + Math.PI) * 0.5
  } else {
    playerBuild.legPivotL.rotation.x = THREE.MathUtils.lerp(playerBuild.legPivotL.rotation.x, 0, 0.2)
    playerBuild.legPivotR.rotation.x = THREE.MathUtils.lerp(playerBuild.legPivotR.rotation.x, 0, 0.2)
  }
}

// --- Flight (back-mounted thruster) -------------------------------------------
function updateThrusterVisuals(thrusting) {
  const flicker = thrusting ? 0.65 + Math.sin(clock.elapsedTime * 42) * 0.35 : 0
  const scaleY = thrusting ? 1 + Math.sin(clock.elapsedTime * 55) * 0.25 : 1
  for (const t of [playerBuild.thrusterL, playerBuild.thrusterR]) {
    t.flame.material.opacity = Math.max(0, flicker)
    t.flame.scale.y = scaleY
  }
}

function updateFlight(dt) {
  const thrusting = thrustHeld && state.phase === 'playing'
  if (thrusting && !player.thrusting) startThrusterSound()
  if (!thrusting && player.thrusting) stopThrusterSound()
  player.thrusting = thrusting

  if (thrusting) {
    player.vy = Math.min(player.vy + THRUST_ACCEL * dt, MAX_ASCEND_SPEED)
  } else {
    player.vy = Math.max(player.vy - DESCENT_ACCEL * dt, -MAX_DESCEND_SPEED)
  }
  player.pos.y = clamp(player.pos.y + player.vy * dt, 0, MAX_ALTITUDE)
  if (player.pos.y <= 0) {
    player.pos.y = 0
    if (player.vy < 0) player.vy = 0
  }
  updateThrusterVisuals(thrusting)
}

function updateCamera() {
  const yawDir = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw))
  const aimDir = getAimDirection(player.yaw, player.pitch)
  const headPos = new THREE.Vector3(player.pos.x, player.pos.y + 2.6, player.pos.z)
  const camPos = headPos.clone().addScaledVector(yawDir, -CAM_DIST).add(new THREE.Vector3(0, CAM_HEIGHT, 0))
  camera.position.copy(camPos)
  const lookTarget = headPos.clone().addScaledVector(aimDir, 25)
  camera.lookAt(lookTarget)
}

// --- Weapon timers --------------------------------------------------------------
function updateWeapons(dt) {
  player.blasterCooldown = Math.max(0, player.blasterCooldown - dt)
  const overheated = clock.elapsedTime < player.overheatUntil
  if (blasterHeld && !overheated && player.blasterCooldown <= 0) fireBlaster()
  const firingNow = blasterHeld && !overheated
  player.heat = Math.max(0, player.heat - (firingNow ? HEAT_DECAY_FIRING : HEAT_DECAY_IDLE) * dt)

  player.missileCooldown = Math.max(0, player.missileCooldown - dt)
  player.missileRegenTimer -= dt
  if (player.missileRegenTimer <= 0 && player.missiles < MISSILE_MAX) {
    player.missiles += 1
    player.missileRegenTimer = MISSILE_REGEN_TIME
  }
}

// --- Waves ----------------------------------------------------------------------
const state = {
  phase: 'title',
  wave: 0,
  kills: 0,
  waveTransition: false,
  victoryPending: false,
  nextWaveTime: 0,
}

// ---- 저장 / 이어하기: 웨이브가 시작될 때마다 진행 상황을 저장 ----
const SAVE_KEY = 'robot-sim-save-v1'
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const d = raw ? JSON.parse(raw) : null
    return d && d.wave >= 1 && d.wave <= WAVE_TOTAL ? d : null
  } catch {
    return null
  }
}
function saveProgress(n) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ wave: n, kills: state.kills, hp: Math.max(30, Math.round(player.hp)) }))
  } catch { /* 저장 공간 없음 */ }
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY) } catch { /* noop */ }
}

function startWave(n) {
  saveProgress(n)
  state.wave = n
  const count = Math.min(2 + n, 9)
  for (let i = 0; i < count; i++) spawnEnemy(n)
  showWaveBanner(`WAVE ${n}`)
}

function showWaveBanner(text) {
  waveBannerEl.textContent = text
  waveBannerEl.style.transition = 'opacity 0.3s'
  waveBannerEl.style.opacity = '1'
  setTimeout(() => {
    waveBannerEl.style.opacity = '0'
  }, 1600)
}

function checkWaveClear() {
  if (enemies.length === 0 && state.phase === 'playing' && !state.waveTransition) {
    state.waveTransition = true
    if (state.wave >= WAVE_TOTAL) {
      showWaveBanner('ALL WAVES CLEARED')
      state.nextWaveTime = clock.elapsedTime + 1.8
      state.victoryPending = true
    } else {
      showWaveBanner('WAVE CLEAR')
      state.nextWaveTime = clock.elapsedTime + 2.4
      state.victoryPending = false
      playWaveClearSound()
    }
  }
}

function triggerEnd(victory) {
  state.phase = 'ended'
  if (victory) clearSave()
  if (victory) playVictorySound()
  else playDefeatSound()
  blasterHeld = false
  document.exitPointerLock()
  hud.style.display = 'none'
  pauseOverlay.style.display = 'none'
  endScreen.style.display = 'flex'
  endTitleEl.textContent = victory ? 'MISSION COMPLETE' : 'MECH DESTROYED'
  endTitleEl.style.color = victory ? '#5fd0ff' : '#ff5a5a'
  endStatsEl.innerHTML = `WAVE ${state.wave} / ${WAVE_TOTAL} 도달<br/>격파 수: ${state.kills}<br/>생존 HP: ${Math.max(0, Math.round(player.hp))}`
}

// --- HUD / radar ------------------------------------------------------------
function updateHud() {
  hpFill.style.width = `${clamp(player.hp, 0, PLAYER_HP_MAX)}%`
  heatFill.style.width = `${clamp(player.heat, 0, HEAT_MAX)}%`
  energyFill.style.width = `${clamp(player.energy, 0, ENERGY_MAX)}%`
  overheatTag.style.opacity = clock.elapsedTime < player.overheatUntil ? '1' : '0'
  const shieldCharge = clamp(((clock.elapsedTime - player.shieldCooldownStartedAt) / SHIELD_COOLDOWN) * 100, 0, 100)
  shieldFill.style.width = `${shieldCharge}%`
  shieldTag.style.opacity = clock.elapsedTime < player.shieldActiveUntil ? '1' : '0'
  waveNumEl.textContent = String(state.wave)
  killCountEl.textContent = String(state.kills)
  missileCountEl.textContent = String(player.missiles)
}

function drawRadar() {
  const RANGE = 70
  const R = 55
  radarCtx.clearRect(0, 0, 120, 120)
  radarCtx.fillStyle = 'rgba(10,20,30,0.4)'
  radarCtx.beginPath()
  radarCtx.arc(60, 60, 58, 0, Math.PI * 2)
  radarCtx.fill()
  radarCtx.strokeStyle = 'rgba(120,180,230,0.3)'
  radarCtx.beginPath()
  radarCtx.arc(60, 60, 58, 0, Math.PI * 2)
  radarCtx.stroke()

  for (const en of enemies) {
    const dx = en.pos.x - player.pos.x
    const dz = en.pos.z - player.pos.z
    const dist = Math.hypot(dx, dz)
    if (dist > RANGE) continue
    const relForward = dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw)
    const relRight = dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)
    const rx = 60 + (relRight / RANGE) * R
    const ry = 60 - (relForward / RANGE) * R
    radarCtx.fillStyle = '#ff5a5a'
    radarCtx.beginPath()
    radarCtx.arc(rx, ry, 3.2, 0, Math.PI * 2)
    radarCtx.fill()
  }

  radarCtx.fillStyle = '#5fd0ff'
  radarCtx.beginPath()
  radarCtx.moveTo(60, 54)
  radarCtx.lineTo(55, 66)
  radarCtx.lineTo(65, 66)
  radarCtx.closePath()
  radarCtx.fill()
}

// --- Game loop --------------------------------------------------------------
const clock = new THREE.Clock()

function updateGame(dt) {
  updateMovement(dt)
  updateFlight(dt)
  updateWeapons(dt)
  updateEnemies(dt)
  updateEnemyProjectiles(dt)
  updateMissiles(dt)
  updateEffects()
  updateShield()
  updateCamera()
  updateHud()
  drawRadar()

  if (state.waveTransition && clock.elapsedTime >= state.nextWaveTime) {
    state.waveTransition = false
    if (state.victoryPending) triggerEnd(true)
    else startWave(state.wave + 1)
  }
}

function animate() {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  if (state.phase === 'playing' && !pausedForPointer) updateGame(dt)
  for (const b of beacons) {
    const k = 0.25 + 0.75 * (Math.sin(performance.now() / 420 + b.phase) > 0.2 ? 1 : 0)
    b.mat.color.setRGB(k, k * 0.12, k * 0.12)
  }
  watchPerf()
  renderer.render(scene, camera)
}
// 자동 화질 조절: 프레임이 느리면 해상도를 한 단계씩 낮춘다 (다시 올리지는 않는다)
let qTier = 0
let pFrames = 0
let pSum = 0
let pLast = performance.now()
function watchPerf() {
  const t = performance.now()
  const ms = t - pLast
  pLast = t
  if (ms > 250) return
  pFrames++
  pSum += ms
  if (pFrames < 90) return
  const avg = pSum / pFrames
  pFrames = 0
  pSum = 0
  if (avg > 26 && qTier < 2) {
    qTier++
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, qTier === 1 ? 1 : 0.75))
    renderer.setSize(window.innerWidth, window.innerHeight)
  }
}
animate()

// --- Reset / screen flow -----------------------------------------------------
function resetGame(from = null) {
  for (const en of [...enemies]) scene.remove(en.group)
  enemies.length = 0
  enemyHitboxes.length = 0
  for (const p of enemyProjectiles) scene.remove(p.mesh)
  enemyProjectiles.length = 0
  for (const m of missiles) scene.remove(m.mesh)
  missiles.length = 0
  for (const e of effects) scene.remove(e.mesh)
  effects.length = 0

  player.pos.set(0, 0, 0)
  player.yaw = 0
  player.pitch = 0
  player.hp = PLAYER_HP_MAX
  player.heat = 0
  player.overheatUntil = 0
  player.energy = ENERGY_MAX
  player.missiles = MISSILE_MAX
  player.missileCooldown = 0
  player.missileRegenTimer = MISSILE_REGEN_TIME
  player.blasterCooldown = 0
  player.walkCycle = 0
  player.shieldActiveUntil = 0
  player.shieldCooldownStartedAt = clock.elapsedTime - SHIELD_COOLDOWN
  player.vy = 0
  player.thrusting = false
  thrustHeld = false
  stopThrusterSound()

  state.wave = 0
  state.kills = from ? from.kills : 0
  state.waveTransition = false
  state.victoryPending = false
  state.phase = 'playing'
  if (from) player.hp = from.hp

  startWave(from ? from.wave : 1)
}

startBtn.addEventListener('click', () => {
  ensureAudio()
  titleScreen.style.display = 'none'
  hud.style.display = 'block'
  endScreen.style.display = 'none'
  resetGame()
  canvas.requestPointerLock()
})

// 이어서 출격: 저장된 웨이브부터 시작
const continueBtn = document.getElementById('continue-btn')
const savedRun = readSave()
if (continueBtn && savedRun) {
  continueBtn.style.display = ''
  continueBtn.textContent = `이어서 출격 (WAVE ${savedRun.wave})`
  continueBtn.addEventListener('click', () => {
    ensureAudio()
    titleScreen.style.display = 'none'
    hud.style.display = 'block'
    endScreen.style.display = 'none'
    resetGame(readSave())
    canvas.requestPointerLock()
  })
}

retryBtn.addEventListener('click', () => {
  ensureAudio()
  endScreen.style.display = 'none'
  hud.style.display = 'block'
  resetGame()
  canvas.requestPointerLock()
})
