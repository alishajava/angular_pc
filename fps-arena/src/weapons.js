// 무기 정의 + 1인칭 총 모델(상자로 조립)
import * as THREE from 'three'

export const WEAPONS = [
  { id: 'pistol', name: '권총', dmg: 30, rate: 0.2, mag: 12, reserveMax: 96, reserve0: 48, reload: 1.15, auto: false, spread: 0.004, bloom: 0.01, pellets: 1, kick: 0.9 },
  { id: 'rifle', name: '돌격소총', dmg: 18, rate: 0.085, mag: 30, reserveMax: 180, reserve0: 90, reload: 1.8, auto: true, spread: 0.007, bloom: 0.022, pellets: 1, kick: 0.6 },
  { id: 'shotgun', name: '샷건', dmg: 12, rate: 0.8, mag: 6, reserveMax: 36, reserve0: 18, reload: 2.3, auto: false, spread: 0.05, bloom: 0, pellets: 9, kick: 2.2 },
]

const mat = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra })
const SKIN = 0xd9b48f
const GLOVE = 0x2b2f38
const SLEEVE = 0x3d6b48

// 1인칭 총 모델: 움직이는 부품(슬라이드/노리쇠/탄창/펌프/총열)과 양손을 따로 만들어 둔다.
// 모양은 makeViewModel, 움직임은 animateViewModel 이 매 프레임 계산한다.
export function makeViewModel(id) {
  const g = new THREE.Group()
  const box = (parent, w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); parent.add(m); return m }
  const pivot = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p }
  const dark = 0x23262d
  const metal = 0x4d535f
  const parts = {}
  let muzzleZ = -0.4
  // 오른손(방아쇠 쪽) · 왼손(받치는 쪽)
  const handR = pivot(g, 0, 0, 0)
  box(handR, 0.075, 0.075, 0.1, GLOVE, 0, 0, 0)
  box(handR, 0.07, 0.07, 0.32, SLEEVE, 0.03, -0.045, 0.2).rotation.x = -0.18
  const handL = pivot(g, 0, 0, 0)
  box(handL, 0.075, 0.07, 0.1, GLOVE, 0, 0, 0)
  box(handL, 0.065, 0.065, 0.34, SLEEVE, -0.05, -0.06, 0.26).rotation.set(-0.3, 0.2, 0)
  parts.handR = handR
  parts.handL = handL
  if (id === 'pistol') {
    box(g, 0.055, 0.05, 0.26, 0x30343c, 0, -0.025, -0.1) // 프레임
    parts.slide = pivot(g, 0, 0.03, -0.1)
    box(parts.slide, 0.06, 0.05, 0.27, metal, 0, 0, 0)
    box(parts.slide, 0.012, 0.014, 0.012, 0xffffff, 0, 0.032, -0.12) // 가늠쇠
    box(g, 0.055, 0.12, 0.07, dark, 0, -0.095, 0.02).rotation.x = 0.15 // 손잡이
    parts.mag = pivot(g, 0, -0.17, 0.03)
    box(parts.mag, 0.045, 0.07, 0.055, 0x15171b, 0, 0, 0)
    muzzleZ = -0.26
    parts.baseR = [0.0, -0.1, 0.03]
    parts.baseL = [-0.04, -0.125, 0.03]
    parts.eject = [0.04, 0.04, -0.1]
  } else if (id === 'rifle') {
    box(g, 0.07, 0.09, 0.42, dark, 0, 0, -0.12) // 리시버
    box(g, 0.06, 0.06, 0.24, 0x30343c, 0, -0.005, -0.42) // 핸드가드
    box(g, 0.025, 0.025, 0.2, metal, 0, 0.01, -0.63) // 총열
    box(g, 0.055, 0.1, 0.2, 0x6a4a2a, 0, -0.01, 0.2) // 개머리판
    box(g, 0.03, 0.045, 0.12, metal, 0, 0.07, -0.18) // 조준경
    box(g, 0.045, 0.1, 0.05, dark, 0, -0.1, 0.04).rotation.x = 0.25 // 권총 손잡이
    parts.mag = pivot(g, 0, -0.1, -0.15)
    box(parts.mag, 0.05, 0.17, 0.07, 0x15171b, 0, -0.06, 0).rotation.x = -0.12
    parts.bolt = box(g, 0.03, 0.03, 0.06, 0xb0b6c2, 0.05, 0.03, -0.05) // 장전 손잡이
    muzzleZ = -0.74
    parts.baseR = [0.0, -0.09, 0.06]
    parts.baseL = [0.0, -0.07, -0.42]
    parts.eject = [0.05, 0.03, -0.08]
  } else {
    box(g, 0.075, 0.09, 0.26, 0x3a2a18, 0, -0.005, -0.04) // 리시버
    box(g, 0.06, 0.1, 0.26, 0x5a3d20, 0, -0.02, 0.22).rotation.x = 0.08 // 개머리판
    parts.barrel = pivot(g, 0, 0.02, -0.17) // 꺾이는(접히는) 총열
    box(parts.barrel, 0.045, 0.045, 0.52, metal, 0, 0.012, -0.26)
    box(parts.barrel, 0.04, 0.04, 0.42, 0x3c4048, 0, -0.04, -0.22)
    parts.pump = pivot(parts.barrel, 0, -0.045, -0.24) // 펌프 손잡이 (앞뒤로 슬라이드)
    box(parts.pump, 0.07, 0.06, 0.17, 0x6a4a2a, 0, 0, 0)
    // 장전용 탄환 (재장전 때 한 발씩 들어간다)
    parts.shell = pivot(g, 0, 0, 0)
    const sh = box(parts.shell, 0.03, 0.03, 0.07, 0xd33a2a, 0, 0, 0)
    box(parts.shell, 0.031, 0.031, 0.02, 0xd9a441, 0, 0, 0.03)
    void sh
    parts.shell.visible = false
    muzzleZ = -0.8
    parts.baseR = [0.0, -0.075, 0.04]
    parts.baseL = [0.0, -0.075, -0.4]
    parts.eject = [0.04, 0.03, -0.1]
  }
  const flash = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 }))
  flash.rotation.x = -Math.PI / 2
  flash.position.set(0, 0.02, muzzleZ - 0.08)
  flash.visible = false
  g.add(flash)
  g.userData = { flash, muzzleZ, parts }
  return g
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) } // 부드러운 0→1
const pulse = (a, b, x) => sm(a, (a + b) / 2, x) * (1 - sm((a + b) / 2, b, x)) // 올랐다 내려오는 곡선

// st: { shotT: 마지막 발사 후 경과 초, rk: 재장전 진행률 0~1 (아니면 -1), empty: 탄창이 비었나 }
export function animateViewModel(vm, id, st) {
  const p = vm.userData.parts
  const { shotT, rk, empty } = st
  const reloading = rk >= 0
  // 기본 자세로 되돌린 뒤 이번 프레임의 움직임을 얹는다
  p.handR.position.set(...p.baseR)
  p.handL.position.set(...p.baseL)
  p.handL.rotation.set(0, 0, 0)
  p.handR.rotation.set(0, 0, 0)
  if (id === 'pistol') {
    // 발사: 슬라이드가 뒤로 갔다 돌아온다 (마지막 발이면 뒤에 걸린 채로)
    let back = shotT < 0.14 ? Math.min(1, shotT / 0.035) * (1 - sm(0.05, 0.14, shotT)) : 0
    if (empty && !reloading) back = 1
    // 재장전: 탄창 빼기 → 새 탄창 끼우기 → 슬라이드 놓기
    let magY = 0
    let magVis = true
    let hand = 0
    if (reloading) {
      hand = sm(0.02, 0.2, rk) * (1 - sm(0.8, 0.95, rk))
      if (rk < 0.3) magY = -0.14 * sm(0.18, 0.3, rk)
      else if (rk < 0.4) magVis = false
      else magY = -0.16 * (1 - sm(0.4, 0.66, rk))
      back = pulse(0.82, 0.95, rk) * 0.9 + (rk < 0.82 ? (empty ? 1 : 0) : 0) * (1 - sm(0.82, 0.9, rk))
      vm.rotation.z = -0.35 * hand
      vm.rotation.x = 0.1 * hand
    } else { vm.rotation.z = 0; vm.rotation.x = 0 }
    p.slide.position.z = -0.1 + back * 0.05
    p.mag.position.y = -0.17 + magY
    p.mag.visible = magVis
    p.handL.position.set(-0.04 + (reloading ? -0.01 : 0), -0.125 + (reloading ? -0.07 * hand + magY * 0.4 : 0), 0.03 + (reloading ? 0.0 : 0))
  } else if (id === 'rifle') {
    // 발사: 장전 손잡이가 앞뒤로 움직인다
    let bolt = shotT < 0.07 ? Math.sin((shotT / 0.07) * Math.PI) : 0
    let magY = 0
    let magVis = true
    let hand = 0
    if (reloading) {
      hand = sm(0.03, 0.2, rk) * (1 - sm(0.62, 0.78, rk))
      if (rk < 0.3) magY = -0.18 * sm(0.15, 0.3, rk)
      else if (rk < 0.42) magVis = false
      else magY = -0.2 * (1 - sm(0.42, 0.62, rk))
      bolt = pulse(0.8, 0.95, rk)
      vm.rotation.z = -0.3 * hand
      vm.rotation.x = 0.12 * hand
    } else { vm.rotation.z = 0; vm.rotation.x = 0 }
    p.bolt.position.z = -0.05 + bolt * 0.07
    p.mag.position.y = -0.1 + magY
    p.mag.visible = magVis
    // 왼손: 평소엔 핸드가드, 재장전 땐 탄창으로 내려갔다 올라온다
    const toMag = hand
    const hx = 0
    p.handL.position.set(hx, -0.07 - 0.13 * toMag, -0.42 + 0.27 * toMag)
    p.handL.rotation.x = toMag * 0.4
    // 오른손은 그대로, 장전 손잡이 당길 땐 오른쪽으로 살짝
  } else {
    // 샷건: 발사 직후 펌프(앞손이 뒤로 당겼다 밀기)
    let pump = pulse(0.16, 0.5, shotT)
    let barrel = 0 // 총열이 아래로 꺾이는 각도
    let hand = 0
    p.shell.visible = false
    if (reloading) {
      // 0~0.16 총열 꺾기 · 0.16~0.8 탄환 한 발씩 · 0.8~0.95 총열 닫기
      barrel = sm(0, 0.14, rk) * (1 - sm(0.82, 0.93, rk))
      pump = 0
      const phase = (rk - 0.16) / 0.64
      if (rk > 0.16 && rk < 0.8) {
        const n = 4
        const c = (phase * n) % 1
        // 왼손이 주머니(아래-왼쪽)에서 탄환을 집어 약실로 가져간다
        hand = c < 0.5 ? sm(0, 0.5, c) : 1 - sm(0.5, 1, c)
        p.shell.visible = true
        const sx = -0.16 + 0.16 * Math.min(1, c / 0.55)
        const sy = -0.26 + 0.24 * Math.min(1, c / 0.55)
        const sz = -0.05 - 0.12 * Math.min(1, c / 0.55)
        p.shell.position.set(sx, sy, sz)
        p.shell.rotation.set(0, 0, 0)
        if (c > 0.6) p.shell.visible = false
      }
      vm.rotation.x = 0.1 * barrel
    } else vm.rotation.x = 0
    p.barrel.rotation.x = -0.62 * barrel
    p.pump.position.z = -0.24 + pump * 0.12
    // 왼손: 펌프를 잡고 따라간다 (재장전 때는 위 동작)
    if (reloading && rk > 0.16 && rk < 0.8) {
      p.handL.position.set(-0.16 + 0.16 * hand, -0.26 + 0.2 * hand, -0.05 - 0.1 * hand)
    } else if (reloading) {
      p.handL.position.set(-0.1, -0.2, -0.1 - 0.2 * (1 - barrel))
    } else {
      p.handL.position.set(0, -0.075, -0.4 + pump * 0.12)
    }
  }
}
