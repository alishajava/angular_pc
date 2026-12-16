// 적: 관절이 있는 인간형 모델(군복·장비·얼굴·총) · 종류별 능력치 · AI(추격 / 사격 / 근접) · 광선 충돌
import * as THREE from 'three'
import { resolveXZ, rayWorld } from './world.js'
import { mergeLocal } from './merge.js'

export const ETYPES = {
  grunt: { name: '병사', hp: 70, speed: 3.5, scale: 1.0, body: '#3d6b48', head: '#d9b48f', range: 30, keep: 15, fireRate: 1.1, burst: 1, dmg: 5, acc: 0.6, score: 100, melee: false },
  runner: { name: '돌격병', hp: 42, speed: 6.4, scale: 0.95, body: '#a83a3a', head: '#e0b890', range: 2, keep: 0, fireRate: 0.9, burst: 0, dmg: 10, acc: 1, score: 120, melee: true },
  ally: { name: '알파', hp: 160, speed: 4.6, scale: 1.0, body: '#2f6fd0', head: '#e0b890', range: 38, keep: 13, fireRate: 0.6, burst: 2, dmg: 13, acc: 0.72, score: 0, melee: false },
  ally2: { name: '브라보', hp: 160, speed: 4.6, scale: 1.0, body: '#1f9a96', head: '#d9b48f', range: 38, keep: 13, fireRate: 0.6, burst: 2, dmg: 13, acc: 0.72, score: 0, melee: false },
  boss: { name: '흑철 대장', hp: 1500, speed: 2.5, scale: 1.65, body: '#3a1418', head: '#8d93a6', range: 38, keep: 14, fireRate: 1.5, burst: 5, dmg: 6, acc: 0.5, score: 3000, melee: false },
  heavy: { name: '중무장', hp: 340, speed: 2.1, scale: 1.4, body: '#4a4f66', head: '#8d93a6', range: 34, keep: 18, fireRate: 1.8, burst: 3, dmg: 6, acc: 0.55, score: 400, melee: false },
}

// 군복 위장 무늬 텍스처 (종류마다 한 번 만들어 재사용)
const camoCache = {}
function camoTex(base) {
  if (camoCache[base]) return camoCache[base]
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const col = new THREE.Color(base)
  const shade = (k) => `rgb(${Math.round(col.r * 255 * k)},${Math.round(col.g * 255 * k)},${Math.round(col.b * 255 * k)})`
  g.fillStyle = shade(1.2)
  g.fillRect(0, 0, 64, 64)
  let seed = base.length * 97 + parseInt(base.slice(1), 16) % 1000
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (const k of [0.85, 1.5, 0.6]) {
    g.fillStyle = shade(k)
    for (let i = 0; i < 9; i++) {
      const x = rnd() * 64
      const y = rnd() * 64
      g.beginPath()
      g.ellipse(x, y, 4 + rnd() * 7, 2 + rnd() * 4, rnd() * 3, 0, Math.PI * 2)
      g.fill()
      // 이어지는 무늬가 되도록 가장자리 반대편에도
      g.beginPath()
      g.ellipse(x - 64, y, 4 + rnd() * 7, 2 + rnd() * 4, rnd() * 3, 0, Math.PI * 2)
      g.fill()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  camoCache[base] = t
  return t
}

// 종류별 겉모습
const LOOKS = {
  grunt: { uni: '#4a6b3e', vest: '#3a4a30', camo: true, skin: '#d9b48f', helmet: 'helmet', face: 'goggles', gun: 'rifle' },
  ally: { female: true, hair: 'ponytail', hairCol: '#2a1a12', uni: '#3a5e9a', vest: '#2a3a5a', camo: true, skin: '#e0b890', helmet: 'helmet', face: 'plain', gun: 'rifle', light: 0x66b8ff },
  ally2: { uni: '#2f7f7a', vest: '#24504c', camo: true, skin: '#c99a72', helmet: 'cap', face: 'plain', gun: 'rifle', light: 0x5fe6d8 },
  runner: { uni: '#8a3030', vest: null, camo: false, skin: '#e0b890', helmet: 'beanie', face: 'bandana', gun: 'machete', bareArms: true },
  boss: { uni: '#2a1c20', vest: '#1e1416', camo: false, skin: '#8d93a6', helmet: 'heavyHelm', face: 'gasmask', gun: 'minigun', armor: true, plate: '#7a1e24', plate2: '#a82a2a', plate3: '#3a1418', trim: '#d8a838' },
  heavy: { uni: '#4a4f66', vest: '#30343f', camo: false, skin: '#8d93a6', helmet: 'heavyHelm', face: 'gasmask', gun: 'minigun', armor: true },
}

// look: 겉모습 덮어쓰기 (플레이어 캐릭터 미리보기 등). hair: 'ponytail'|'bob'|'short', female, beard, helmet: 'beret'|'headset'|'none'
export function makeEnemy(type, look = null) {
  const def = ETYPES[type]
  const lk = { ...(LOOKS[type] || LOOKS.grunt), ...(look || {}) }
  const s = def.scale
  const g = new THREE.Group()
  const mats = []
  const glows = [] // 스스로 빛나는 재질(렌즈·라이트) — 맞아도 번쩍이지 않고 죽으면 같이 사라진다
  const glow = (c) => { const m = new THREE.MeshBasicMaterial({ color: c }); glows.push(m); return m }
  const matCache = {}
  // 적마다 따로 재질을 만든다 (맞았을 때 이 적만 번쩍이게)
  const M = (color, opt = {}) => {
    const key = color + JSON.stringify(opt)
    if (matCache[key]) return matCache[key]
    const m = opt.shiny
      ? new THREE.MeshPhongMaterial({ color, specular: 0x8890a0, shininess: opt.shiny })
      : new THREE.MeshLambertMaterial({ color: opt.camo ? '#ffffff' : color, map: opt.camo ? camoTex(color) : null })
    matCache[key] = m
    mats.push(m)
    return m
  }
  const box = (parent, w, h, d, m, x, y, z) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  const sph = (parent, r, m, x, y, z, sx = 1, sy = 1, sz = 1, part) => {
    const o = new THREE.Mesh(part ? new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, part) : new THREE.SphereGeometry(r, 12, 9), m)
    o.position.set(x, y, z)
    o.scale.set(sx, sy, sz)
    parent.add(o)
    return o
  }
  const cyl = (parent, r1, r2, h, m, x, y, z, seg = 10) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m)
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  const piv = (parent, x, y, z) => {
    const p = new THREE.Group()
    p.position.set(x, y, z)
    parent.add(p)
    return p
  }
  const UNI = M(lk.uni, { camo: lk.camo })
  const UNI_D = M(lk.uni === '#4a4f66' ? '#3a3e52' : lk.uni, { camo: lk.camo })
  const TRIM = lk.trim ? M(lk.trim, { shiny: 90 }) : null
  const VEST = lk.vest ? M(lk.vest) : null
  const SKIN = M(lk.skin)
  const BOOT = M('#1e1a16')
  const DARK = M('#1a1c20')
  const STRAP = M('#2a2620')
  const GUNM = M('#24272d', { shiny: 60 })
  const STEEL = M('#8a919e', { shiny: 100 })

  // ---- 다리: 엉덩이 축(허벅지) → 무릎 축(정강이) → 군화
  const legs = []
  const knees = []
  for (const sx of [-1, 1]) {
    const hip = piv(g, sx * 0.12, 0.88, 0)
    box(hip, 0.18, 0.42, 0.2, UNI, 0, -0.2, 0) // 허벅지
    box(hip, 0.05, 0.12, 0.1, UNI_D, sx * 0.1, -0.22, 0.02) // 허벅지 주머니
    const knee = piv(hip, 0, -0.42, 0)
    box(knee, 0.16, 0.4, 0.18, UNI, 0, -0.2, 0) // 정강이
    box(knee, 0.14, 0.1, 0.05, lk.armor ? M(lk.plate || '#5a6078', { shiny: 40 }) : DARK, 0, -0.02, 0.1) // 무릎 보호대
    box(knee, 0.17, 0.14, 0.2, BOOT, 0, -0.38, 0.01) // 군화 목
    box(knee, 0.17, 0.07, 0.3, BOOT, 0, -0.43, 0.05) // 군화 바닥
    legs.push(hip)
    knees.push(knee)
  }
  // ---- 골반·벨트
  box(g, 0.42, 0.16, 0.24, UNI, 0, 0.92, 0)
  box(g, 0.44, 0.06, 0.26, STRAP, 0, 1.0, 0)
  box(g, 0.06, 0.05, 0.02, STEEL, 0, 1.0, 0.135) // 버클
  // ---- 몸통 (아래가 좁고 가슴이 넓다)
  const torso = piv(g, 0, 1.0, 0)
  if (lk.female) torso.scale.set(0.88, 1, 0.95) // 어깨·가슴 폭을 조금 좁게
  box(torso, 0.4, 0.2, 0.23, UNI, 0, 0.1, 0)
  box(torso, 0.5, 0.32, 0.27, UNI, 0, 0.34, 0)
  if (VEST) {
    // 방탄조끼: 앞판·뒤판 + 탄창 주머니 + 무전기
    box(torso, 0.44, 0.36, 0.06, VEST, 0, 0.3, 0.15)
    box(torso, 0.44, 0.36, 0.05, VEST, 0, 0.3, -0.15)
    for (let i = 0; i < 3; i++) {
      box(torso, 0.1, 0.12, 0.06, M('#2e3a26'), -0.12 + i * 0.12, 0.2, 0.2)
      box(torso, 0.1, 0.03, 0.07, DARK, -0.12 + i * 0.12, 0.27, 0.2)
    }
    box(torso, 0.06, 0.12, 0.05, DARK, 0.18, 0.44, 0.16) // 무전기
    box(torso, 0.012, 0.12, 0.012, DARK, 0.2, 0.56, 0.16) // 안테나
    for (const sx of [-1, 1]) box(torso, 0.07, 0.04, 0.3, VEST, sx * 0.17, 0.5, 0) // 어깨 끈
  } else if (lk.bareArms) {
    // 돌격병: 민소매 셔츠 + X자 탄띠
    const belt = box(torso, 0.06, 0.6, 0.3, STRAP, 0, 0.26, 0.0)
    belt.rotation.z = 0.7
    const belt2 = box(torso, 0.06, 0.6, 0.3, STRAP, 0, 0.26, 0.0)
    belt2.rotation.z = -0.7
  }
  if (lk.armor) {
    // 중무장: 가슴 장갑판 + 큰 어깨 보호대 + 등의 탄약통
    box(torso, 0.52, 0.34, 0.08, M(lk.plate || '#5a6078', { shiny: 40 }), 0, 0.32, 0.16)
    box(torso, 0.4, 0.1, 0.09, M(lk.plate2 || '#6a7088', { shiny: 40 }), 0, 0.12, 0.15)
    box(torso, 0.3, 0.36, 0.2, M('#3a3f2a'), 0, 0.3, -0.24) // 탄약통
    if (TRIM) {
      // 대장: 금빛 테두리 · 해골 휘장 · 망토
      box(torso, 0.54, 0.03, 0.09, TRIM, 0, 0.49, 0.17)
      box(torso, 0.54, 0.03, 0.09, TRIM, 0, 0.15, 0.17)
      box(torso, 0.1, 0.1, 0.02, M('#e8e0d0'), 0, 0.33, 0.21)
      const cape = box(torso, 0.56, 0.9, 0.03, M('#4a0e12'), 0, 0.05, -0.36)
      cape.rotation.x = 0.12
    }
    for (const sx of [-1, 1]) {
      const pad = box(torso, 0.2, 0.12, 0.3, M(lk.plate || '#5a6078', { shiny: 40 }), sx * 0.33, 0.5, 0)
      pad.rotation.z = sx * -0.35
    }
  }
  // ---- 목·머리
  cyl(g, 0.06, 0.07, 0.1, SKIN, 0, 1.53, 0)
  const head = sph(g, 0.13, SKIN, 0, 1.65, 0.0, 1, 1.1, 1.05)
  for (const sx of [-1, 1]) sph(g, 0.03, SKIN, sx * 0.13, 1.65, -0.01, 0.6, 1, 1) // 귀
  if (lk.face !== 'gasmask') {
    for (const sx of [-1, 1]) {
      box(g, 0.035, lk.female ? 0.024 : 0.018, 0.01, M('#1a1410'), sx * 0.05, 1.67, 0.128) // 눈
      if (lk.female) box(g, 0.045, 0.008, 0.012, M('#0a0806'), sx * 0.052, 1.684, 0.129) // 속눈썹
      box(g, 0.05, lk.female ? 0.008 : 0.012, 0.01, M(lk.hairCol || '#3a2a1a'), sx * 0.05, 1.7, 0.125) // 눈썹
    }
    box(g, 0.03, 0.05, 0.03, SKIN, 0, 1.635, 0.135) // 코
    box(g, lk.female ? 0.05 : 0.06, lk.female ? 0.016 : 0.01, 0.01, M(lk.female ? '#c04a5a' : '#7a3a30'), 0, 1.595, 0.125) // 입
    if (lk.beard) { box(g, 0.2, 0.08, 0.08, M(lk.hairCol || '#2a1a10'), 0, 1.565, 0.09); box(g, 0.1, 0.02, 0.02, M(lk.hairCol || '#2a1a10'), 0, 1.612, 0.132) } // 수염
  }
  if (lk.face === 'goggles') {
    // 헬멧 위로 올려 둔 고글
    box(g, 0.26, 0.03, 0.2, DARK, 0, 1.77, 0.04)
    for (const sx of [-1, 1]) cyl(g, 0.035, 0.035, 0.03, M('#ff9a3a', { shiny: 120 }), sx * 0.06, 1.775, 0.14).rotation.x = Math.PI / 2
  } else if (lk.face === 'bandana') {
    const band = box(g, 0.25, 0.1, 0.26, M('#c83a3a'), 0, 1.6, 0.02) // 입을 가린 두건
    band.scale.set(1, 1, 1)
    box(g, 0.06, 0.12, 0.02, M('#c83a3a'), 0, 1.53, -0.13) // 뒤 매듭 끝
  } else if (lk.face === 'gasmask') {
    box(g, 0.24, 0.2, 0.08, M('#2a2d36', { shiny: 30 }), 0, 1.63, 0.1)
    for (const sx of [-1, 1]) {
      const lens = cyl(g, 0.045, 0.045, 0.03, glow(0xff5a3a), sx * 0.055, 1.67, 0.15)
      lens.rotation.x = Math.PI / 2
    }
    const filt = cyl(g, 0.05, 0.05, 0.08, M('#4a4f5a', { shiny: 50 }), 0, 1.57, 0.17)
    filt.rotation.x = Math.PI / 2
    for (let i = 0; i < 3; i++) box(g, 0.1, 0.006, 0.006, DARK, 0, 1.55 + i * 0.02, 0.21)
  }
  // 머리카락
  if (lk.hair) {
    const HAIR = M(lk.hairCol || '#2a1a12')
    sph(g, 0.142, HAIR, 0, 1.68, -0.012, 1, 1.02, 1.08, Math.PI / 2.5) // 머리 윗부분 (눈썹 위까지만)
    box(g, 0.26, 0.16, 0.12, HAIR, 0, 1.66, -0.075) // 뒷머리
    box(g, 0.22, 0.04, 0.04, HAIR, 0, 1.735, 0.115) // 앞머리
    if (lk.hair === 'bob') {
      box(g, 0.29, 0.2, 0.2, HAIR, 0, 1.6, -0.05) // 단발: 뒤·옆으로 턱선까지
      for (const sx of [-1, 1]) box(g, 0.05, 0.2, 0.14, HAIR, sx * 0.135, 1.6, 0.04)
    } else if (lk.hair === 'ponytail') {
      box(g, 0.25, 0.12, 0.12, HAIR, 0, 1.64, -0.09)
      sph(g, 0.045, M('#c83a3a'), 0, 1.68, -0.16) // 머리끈
      const tail = piv(g, 0, 1.68, -0.17)
      tail.rotation.x = 0.35
      box(tail, 0.08, 0.3, 0.07, HAIR, 0, -0.15, -0.02)
      sph(tail, 0.05, HAIR, 0, -0.3, -0.02, 1, 1.4, 1)
    } else {
      box(g, 0.27, 0.1, 0.14, HAIR, 0, 1.64, -0.07)
    }
  }
  // 모자·헬멧
  if (lk.helmet === 'beret') {
    const b = sph(g, 0.15, M(lk.beretCol || '#7a1e2a'), 0.02, 1.76, -0.01, 1.05, 0.38, 1.05)
    b.rotation.z = -0.25
    box(g, 0.29, 0.025, 0.29, M(lk.beretCol || '#7a1e2a'), 0, 1.735, 0)
    box(g, 0.035, 0.04, 0.01, M('#d8b040', { shiny: 90 }), -0.07, 1.765, 0.14) // 휘장
  } else if (lk.helmet === 'headset') {
    sph(g, 0.15, DARK, 0, 1.68, 0, 0.98, 1.02, 0.3, Math.PI / 2) // 머리띠
    for (const sx of [-1, 1]) cyl(g, 0.045, 0.045, 0.04, DARK, sx * 0.145, 1.65, 0).rotation.z = Math.PI / 2
    const mic = box(g, 0.012, 0.012, 0.14, DARK, 0.14, 1.6, 0.07)
    mic.rotation.y = -0.4
    box(g, 0.025, 0.025, 0.025, M('#3a3a3a'), 0.11, 1.6, 0.14)
  } else if (lk.helmet === 'helmet') {
    sph(g, 0.162, M(lk.uni, { camo: true }), 0, 1.675, -0.01, 1, 0.9, 1.08, Math.PI / 2)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.03, 16), M(lk.uni, { camo: true }))
    rim.position.set(0, 1.68, -0.01)
    rim.scale.set(1, 1, 1.08)
    g.add(rim) // 헬멧 테두리
    box(g, 0.06, 0.04, 0.03, DARK, 0, 1.76, 0.14) // 야간투시경 마운트
    for (const sx of [-1, 1]) box(g, 0.012, 0.1, 0.012, STRAP, sx * 0.118, 1.6, 0.03) // 턱끈
    if (lk.light) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), glow(lk.light))
      lamp.position.set(0.12, 1.75, 0.08)
      g.add(lamp)
    }
  } else if (lk.helmet === 'cap') {
    sph(g, 0.14, M(lk.uni), 0, 1.7, 0, 1, 0.7, 1.05, Math.PI / 2)
    box(g, 0.2, 0.015, 0.12, M(lk.uni), 0, 1.7, 0.16) // 모자 챙
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), glow(lk.light))
    lamp.position.set(0, 1.79, 0.06)
    g.add(lamp)
  } else if (lk.helmet === 'beanie') {
    sph(g, 0.142, M('#2a2a2a'), 0, 1.7, -0.01, 1, 0.85, 1.05, Math.PI / 2)
    box(g, 0.29, 0.04, 0.29, M('#3a3a3a'), 0, 1.7, -0.005)
  } else if (lk.helmet === 'heavyHelm') {
    sph(g, 0.17, M(lk.plate || '#5a6078', { shiny: 40 }), 0, 1.68, -0.01, 1, 0.9, 1.1, Math.PI / 2)
    box(g, 0.36, 0.05, 0.36, M(lk.plate3 || '#4a5068', { shiny: 40 }), 0, 1.68, 0)
    for (const sx of [-1, 1]) box(g, 0.04, 0.16, 0.18, M(lk.plate3 || '#4a5068', { shiny: 40 }), sx * 0.17, 1.61, 0.0) // 옆 귀 보호대
    if (TRIM) { box(g, 0.04, 0.12, 0.3, TRIM, 0, 1.84, -0.02); for (const sx of [-1, 1]) { const h = box(g, 0.03, 0.16, 0.03, TRIM, sx * 0.14, 1.86, 0.02); h.rotation.z = sx * -0.5 } } // 볏·뿔
  }

  // ---- 팔: 어깨 축 → 팔꿈치 축 → 장갑
  const makeArm = (sx) => {
    const sh = piv(g, sx * (lk.female ? 0.275 : 0.31), 1.44, 0)
    sph(sh, 0.085, UNI, 0, 0, 0) // 어깨
    box(sh, 0.12, 0.28, 0.13, lk.bareArms ? SKIN : UNI, 0, -0.15, 0) // 위팔
    if (!lk.bareArms) box(sh, 0.13, 0.05, 0.14, UNI_D, 0, -0.05, 0) // 소매 접힘
    const el = piv(sh, 0, -0.29, 0)
    box(el, 0.11, 0.26, 0.12, lk.bareArms ? SKIN : UNI, 0, -0.13, 0) // 아래팔
    box(el, 0.1, 0.09, 0.11, DARK, 0, -0.29, 0.01) // 장갑
    return { sh, el }
  }
  const L = makeArm(-1)
  const R = makeArm(1)

  // ---- 무기
  const gun = piv(g, 0.1, 1.27, 0.22)
  let muzzle = null
  let spin = null
  if (lk.gun === 'rifle') {
    box(gun, 0.06, 0.09, 0.4, GUNM, 0, 0, 0) // 몸통
    box(gun, 0.05, 0.03, 0.38, DARK, 0, 0.055, 0) // 위 레일
    box(gun, 0.04, 0.05, 0.08, DARK, 0, 0.09, -0.02) // 조준경
    box(gun, 0.035, 0.035, 0.02, M('#ff5a3a'), 0, 0.09, 0.025) // 조준경 렌즈
    box(gun, 0.062, 0.07, 0.18, DARK, 0, -0.005, 0.27) // 핸드가드
    cyl(gun, 0.014, 0.014, 0.2, STEEL, 0, 0.0, 0.46).rotation.x = Math.PI / 2 // 총열
    cyl(gun, 0.022, 0.022, 0.06, DARK, 0, 0.0, 0.58).rotation.x = Math.PI / 2 // 소염기
    const mag = box(gun, 0.045, 0.17, 0.07, DARK, 0, -0.12, 0.06) // 탄창
    mag.rotation.x = -0.25
    const grip = box(gun, 0.04, 0.11, 0.05, DARK, 0, -0.09, -0.1)
    grip.rotation.x = 0.3
    box(gun, 0.055, 0.09, 0.2, M('#2a2d33'), 0, -0.02, -0.28) // 개머리판
    box(gun, 0.012, 0.15, 0.012, STRAP, 0.035, -0.06, -0.18) // 멜빵
    muzzle = piv(gun, 0, 0, 0.62)
    // 자세: 오른팔은 손잡이, 왼팔은 핸드가드
    R.sh.rotation.set(-0.75, 0, -0.12)
    R.el.rotation.set(-0.9, 0, 0)
    L.sh.rotation.set(-1.15, 0, 0.5)
    L.el.rotation.set(-0.45, 0, 0)
  } else if (lk.gun === 'minigun') {
    gun.position.set(0.12, 1.15, 0.28)
    box(gun, 0.16, 0.16, 0.34, GUNM, 0, 0, 0) // 몸통
    box(gun, 0.05, 0.1, 0.12, DARK, 0, 0.12, -0.05) // 손잡이
    box(gun, 0.18, 0.2, 0.18, M('#3a3f2a'), -0.14, -0.06, -0.02) // 탄통
    spin = piv(gun, 0, 0, 0.2)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      cyl(spin, 0.016, 0.016, 0.5, STEEL, Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.24).rotation.x = Math.PI / 2
    }
    cyl(spin, 0.07, 0.07, 0.03, GUNM, 0, 0, 0.1).rotation.x = Math.PI / 2
    cyl(spin, 0.07, 0.07, 0.03, GUNM, 0, 0, 0.44).rotation.x = Math.PI / 2
    // 탄띠
    for (let i = 0; i < 5; i++) box(gun, 0.03, 0.02, 0.05, M('#c9a14a', { shiny: 90 }), -0.06 + i * 0.012, -0.1 - i * 0.02, 0.02)
    muzzle = piv(gun, 0, 0, 0.72)
    R.sh.rotation.set(-0.5, 0, -0.1)
    R.el.rotation.set(-0.9, 0, 0)
    L.sh.rotation.set(-0.45, 0, 0.3)
    L.el.rotation.set(-1.1, 0, 0)
  } else {
    // 마체테 (오른손)
    gun.position.set(0, 0, 0)
    const blade = piv(R.el, 0, -0.32, 0.03)
    box(blade, 0.03, 0.04, 0.12, M('#3a2a18'), 0, 0, 0.02) // 손잡이
    box(blade, 0.012, 0.06, 0.36, STEEL, 0, 0.01, 0.26) // 칼날
    box(blade, 0.014, 0.02, 0.34, M('#6a7280', { shiny: 60 }), 0, -0.02, 0.25)
    R.sh.rotation.x = -0.4
    L.sh.rotation.x = -0.4
  }
  let flash = null
  if (muzzle) {
    flash = new THREE.Group()
    const fm = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.95, depthWrite: false })
    for (let i = 0; i < 2; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), fm)
      c.rotation.x = Math.PI / 2
      c.rotation.y = i * Math.PI / 2
      c.position.z = 0.1
      flash.add(c)
    }
    flash.add(new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })))
    flash.visible = false
    muzzle.add(flash)
  }

  g.scale.setScalar(s)
  // 축마다 부품을 합친다: 단색 부품은 꼭짓점 색 재질 하나로 (사람 한 명당 그리기 횟수 크게 감소)
  const vc = new THREE.MeshLambertMaterial({ vertexColors: true })
  mats.push(vc)
  mergeLocal(g, new Set(), vc)
  const hp = def.hp
  return {
    type, def, group: g, legs, knees, armL: L.sh, armR: R.sh, elL: L.el, elR: R.el, head, mats, glows, gun, muzzle, mflash: flash, spin, shotT: 9, gunZ: gun.position.z,
    baseArm: { l: L.sh.rotation.x, r: R.sh.rotation.x },
    hp, maxHp: hp, x: 0, z: 0, y: 0, yaw: 0, phase: Math.random() * 6, flash: 0,
    dead: false, deadT: 0, los: false, losT: Math.random() * 0.3, shootCd: 1.4 + Math.random() * 1.2, burstLeft: 0, burstT: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: 1 + Math.random() * 2, sideT: 0, sideDir: 1, meleeCd: 0, lastX: 0, lastZ: 0, hitR: 0.4 * s,
  }
}

// 총구 위치(월드 좌표). 총을 쏠 때 예광탄이 여기서 나간다
const _v = new THREE.Vector3()
export function muzzleOf(e, out) {
  if (!e.muzzle) return out.set(e.x + Math.sin(e.yaw) * 0.5, 1.45 * e.def.scale, e.z + Math.cos(e.yaw) * 0.5)
  e.group.updateMatrixWorld(true)
  return out.copy(e.muzzle.getWorldPosition(_v))
}
// 총을 쐈다: 반동·총구 화염
export function markShot(e) {
  e.shotT = 0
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
    for (const m of e.mats.concat(e.glows)) { m.transparent = true; m.opacity = e.deadT > 3 ? Math.max(0, 1 - (e.deadT - 3)) : 1 }
    if (e.mflash) e.mflash.visible = false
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
  // 무릎: 다리가 뒤로 갈 때 굽힌다
  if (e.knees) {
    e.knees[0].rotation.x = Math.max(0, -Math.sin(e.phase - 0.6)) * 1.0
    e.knees[1].rotation.x = Math.max(0, Math.sin(e.phase - 0.6)) * 1.0
  }
  if (def.melee) {
    e.armL.rotation.x = -0.5 + Math.sin(e.phase + 1) * 0.9
    e.armR.rotation.x = -0.5 - Math.sin(e.phase + 1) * 0.9
    if (e.elR) e.elR.rotation.x = -0.6 - Math.max(0, Math.sin(e.phase + 1)) * 0.6
  }
  // 반동·총구 화염·개틀링 회전
  e.shotT += dt
  if (e.gun && e.muzzle) {
    const kick = e.shotT < 0.09 ? (1 - e.shotT / 0.09) : 0
    e.gun.position.z = e.gunZ - kick * 0.06
    e.gun.rotation.x = -kick * 0.12
    if (e.mflash) {
      e.mflash.visible = e.shotT < 0.05
      e.mflash.rotation.z = e.shotT * 40
    }
    if (e.spin) e.spin.rotation.z += dt * (e.shotT < 0.6 ? 30 : 2)
  }
  // 공격
  if (def.melee) {
    e.meleeCd -= dt
    if (dist < 1.5 * def.scale + 0.5 && e.meleeCd <= 0) { e.meleeCd = def.fireRate; e.shotT = 0; env.melee(e) }
    // 휘두르기 모션
    if (e.shotT < 0.3) { const k = Math.sin((e.shotT / 0.3) * Math.PI); e.armR.rotation.x = -0.5 - 2.0 * k; if (e.elR) e.elR.rotation.x = -0.3 * k }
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
