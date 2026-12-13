// 무기 정의 + 1인칭 총 모델(상자로 조립)
import * as THREE from 'three'
import { mergeLocal } from './merge.js'

export const WEAPONS = [
  { id: 'pistol', name: '권총', dmg: 30, rate: 0.2, mag: 12, reserveMax: 96, reserve0: 48, reload: 1.15, auto: false, spread: 0.004, bloom: 0.01, pellets: 1, kick: 0.9 },
  { id: 'rifle', name: '돌격소총', dmg: 18, rate: 0.085, mag: 30, reserveMax: 180, reserve0: 90, reload: 1.8, auto: true, spread: 0.007, bloom: 0.022, pellets: 1, kick: 0.6 },
  { id: 'shotgun', name: '샷건', dmg: 12, rate: 0.8, mag: 6, reserveMax: 36, reserve0: 18, reload: 2.3, auto: false, spread: 0.05, bloom: 0, pellets: 9, kick: 2.2 },
  { id: 'sniper', name: '드라구노프 SVD', dmg: 120, rate: 0.62, mag: 10, reserveMax: 50, reserve0: 30, reload: 3.1, auto: false, spread: 0.03, bloom: 0.03, pellets: 1, kick: 3.2, scope: true },
]

const mat = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra })
const metalMat = (c, shine = 70) => new THREE.MeshPhongMaterial({ color: c, specular: 0x9aa2b0, shininess: shine })
// 금속·폴리머 표면의 미세한 얼룩과 긁힘 (흰색에 가까운 회색 → 재질 색에 곱해진다)
let wearTex = null
function wear() {
  if (wearTex) return wearTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#e6e6e6'
  g.fillRect(0, 0, 128, 128)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 900; i++) { const v = 200 + Math.floor(rnd() * 55); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 2, 1 + rnd() * 2) }
  g.strokeStyle = 'rgba(255,255,255,0.9)'
  g.lineWidth = 0.6
  for (let i = 0; i < 26; i++) { const x = rnd() * 128, y = rnd() * 128, a = rnd() * 6.3, l = 4 + rnd() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
  wearTex = new THREE.CanvasTexture(c)
  wearTex.wrapS = wearTex.wrapT = THREE.RepeatWrapping
  wearTex.colorSpace = THREE.SRGBColorSpace
  return wearTex
}
// 나뭇결 텍스처
let woodTex = null
function woodGrain() {
  if (woodTex) return woodTex
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#f2f2f2'
  g.fillRect(0, 0, 64, 256)
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 64
    const v = 170 + Math.floor(rnd() * 60)
    g.strokeStyle = `rgba(${v},${v - 20},${v - 40},0.7)`
    g.lineWidth = 0.6 + rnd() * 1.6
    g.beginPath()
    g.moveTo(x, 0)
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 3, y)
    g.stroke()
  }
  woodTex = new THREE.CanvasTexture(c)
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping
  woodTex.colorSpace = THREE.SRGBColorSpace
  return woodTex
}
const SKIN = 0xd9b48f
// 1인칭 소매·장갑 색 (캐릭터마다 다르다). setViewStyle 뒤에 makeViewModel/makeKnife 를 다시 만들면 적용
const VM_STYLE = { sleeve: 0x3d6b48, glove: 0x2b2f38 }
export function setViewStyle(o) { Object.assign(VM_STYLE, o) }
const darker = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex()

// 1인칭 총 모델: 움직이는 부품(슬라이드/노리쇠/탄창/펌프/총열)과 양손을 따로 만들어 둔다.
// 모양은 makeViewModel, 움직임은 animateViewModel 이 매 프레임 계산한다. (좌표: 총구 방향이 -Z)
export function makeViewModel(id) {
  const g = new THREE.Group()
  const box = (parent, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m) : m); o.position.set(x, y, z); parent.add(o); return o }
  // 총열 방향(Z 축)으로 놓는 원기둥
  const cyl = (parent, r, len, m, x, y, z, seg = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), typeof m === 'number' ? mat(m) : m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); parent.add(o); return o }
  const pivot = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p }
  const GM = new THREE.MeshPhongMaterial({ color: 0x343842, specular: 0x9aa2b0, shininess: 80, map: wear(), bumpMap: wear(), bumpScale: 0.4 }) // 건메탈(긁힘)
  const STEEL = metalMat(0x8a919e, 110) // 밝은 금속
  const POLY = mat(0x1c1e23, { map: wear() }) // 폴리머
  const GRIPT = mat(0x2a2d34, { map: wear() })
  const BRASS = metalMat(0xc9a14a, 120)
  const WOOD = mat(0x7a5230, { map: woodGrain() })
  const WOOD2 = mat(0x644222, { map: woodGrain() })
  const DARKM = mat(0x0d0e10)
  const RED = new THREE.MeshBasicMaterial({ color: 0xff3a2a })
  const parts = {}
  let muzzleZ = -0.4
  // 손: 손바닥 + 손가락 4개 + 엄지, 소매 + 소맷부리
  const makeHand = (mirror) => {
    const h = pivot(g, 0, 0, 0)
    box(h, 0.075, 0.05, 0.085, VM_STYLE.glove, 0, 0, 0)
    for (let i = 0; i < 4; i++) box(h, 0.016, 0.02, 0.06, 0x23262d, -0.027 + i * 0.018, -0.02, -0.065).rotation.x = 0.5 // 손가락
    box(h, 0.022, 0.024, 0.06, 0x23262d, mirror * 0.05, 0.005, -0.03).rotation.set(0, mirror * 0.5, 0) // 엄지
    box(h, 0.082, 0.07, 0.04, 0x1a1c22, 0, -0.01, 0.07) // 장갑 소맷부리
    box(h, 0.07, 0.018, 0.03, 0x3a3f4a, 0, 0.028, -0.03) // 손등 보호 패드
    for (let i = 0; i < 4; i++) box(h, 0.014, 0.008, 0.014, 0x3a3f4a, -0.027 + i * 0.018, 0.0, -0.05) // 손가락 마디 패드
    box(h, 0.03, 0.006, 0.02, 0x15171b, 0, 0.027, 0.07) // 벨크로 탭
    const sl = pivot(h, 0, -0.045, 0.24)
    sl.rotation.x = -0.2
    box(sl, 0.07, 0.07, 0.32, mat(VM_STYLE.sleeve, { map: wear() }), 0, 0, 0)
    for (let i = 0; i < 3; i++) box(sl, 0.074, 0.006, 0.012, darker(VM_STYLE.sleeve, 0.78), 0, 0.034, -0.08 + i * 0.07) // 소매 주름
    box(sl, 0.076, 0.03, 0.03, darker(VM_STYLE.sleeve, 0.78), 0, 0, -0.15) // 소맷단
    box(sl, 0.012, 0.04, 0.06, 0x8a7a4a, mirror * 0.038, 0.01, 0.06) // 팔 패치
    if (mirror < 0) {
      // 왼손 손목시계
      box(h, 0.086, 0.016, 0.026, 0x1a1a1a, 0, 0.0, 0.105)
      box(h, 0.03, 0.02, 0.03, GM, 0, 0.028, 0.105)
      box(h, 0.022, 0.004, 0.022, new THREE.MeshBasicMaterial({ color: 0x9fe8a8 }), 0, 0.039, 0.105)
    }
    return h
  }
  const handR = makeHand(1)
  const handL = makeHand(-1)
  parts.handR = handR
  parts.handL = handL
  if (id === 'pistol') {
    // 프레임 + 방아쇠울 + 손잡이
    box(g, 0.05, 0.034, 0.25, POLY, 0, -0.03, -0.1)
    box(g, 0.05, 0.02, 0.06, GM, 0, -0.055, -0.2) // 레일
    box(g, 0.012, 0.03, 0.07, POLY, 0, -0.075, -0.02) // 방아쇠울 앞
    box(g, 0.012, 0.012, 0.06, POLY, 0, -0.09, -0.05)
    box(g, 0.01, 0.014, 0.008, STEEL, 0, -0.06, -0.035) // 방아쇠
    const grip = box(g, 0.052, 0.12, 0.07, GRIPT, 0, -0.095, 0.025)
    grip.rotation.x = 0.15
    for (let i = 0; i < 5; i++) box(g, 0.056, 0.006, 0.062, 0x101216, 0, -0.06 - i * 0.018, 0.022 + i * 0.0025).rotation.x = 0.15 // 그립 홈
    box(g, 0.056, 0.018, 0.074, GM, 0, -0.158, 0.04).rotation.x = 0.15 // 탄창 입구
    // 슬라이드 (뒤로 움직인다)
    parts.slide = pivot(g, 0, 0.03, -0.1)
    box(parts.slide, 0.056, 0.044, 0.27, GM, 0, 0, 0)
    box(parts.slide, 0.058, 0.01, 0.27, STEEL, 0, 0.02, 0) // 윗면 광택
    for (let i = 0; i < 4; i++) box(parts.slide, 0.06, 0.036, 0.005, 0x15171b, 0, 0, 0.09 + i * 0.014) // 뒤쪽 세레이션
    for (let i = 0; i < 3; i++) box(parts.slide, 0.06, 0.036, 0.005, 0x15171b, 0, 0, -0.06 - i * 0.014) // 앞쪽 세레이션
    box(parts.slide, 0.009, 0.014, 0.012, 0xffffff, 0, 0.032, -0.125) // 앞 가늠쇠(흰 점)
    box(parts.slide, 0.034, 0.012, 0.012, 0x15171b, 0, 0.03, 0.12) // 뒤 가늠자
    box(parts.slide, 0.006, 0.01, 0.014, 0xffffff, -0.008, 0.032, 0.12)
    box(parts.slide, 0.006, 0.01, 0.014, 0xffffff, 0.008, 0.032, 0.12)
    box(parts.slide, 0.004, 0.03, 0.06, 0x070809, 0.029, 0.004, -0.01) // 탄피 배출구
    cyl(parts.slide, 0.012, 0.03, STEEL, 0, 0.0, -0.145, 14) // 총구 쪽 총열 끝
    // 탄창
    parts.mag = pivot(g, 0, -0.17, 0.03)
    box(parts.mag, 0.044, 0.07, 0.056, 0x1a1c20, 0, 0.005, 0)
    box(parts.mag, 0.05, 0.012, 0.064, GM, 0, -0.035, 0.002) // 바닥판
    box(parts.mag, 0.01, 0.07, 0.004, 0x888b92, 0.023, 0.005, 0) // 잔탄 창
    // 세부: 해머, 비버테일, 슬라이드 멈치, 분해 레버, 탄창 멈치, 레일 위 전술 라이트
    box(g, 0.02, 0.022, 0.014, STEEL, 0, 0.045, 0.04).rotation.x = -0.4 // 해머
    box(g, 0.05, 0.012, 0.04, POLY, 0, 0.0, 0.055) // 비버테일
    box(g, 0.006, 0.01, 0.05, GM, -0.028, -0.008, -0.04) // 슬라이드 멈치
    box(g, 0.006, 0.008, 0.016, GM, -0.028, -0.02, -0.1) // 분해 레버
    box(g, 0.006, 0.014, 0.012, GM, -0.028, -0.06, 0.0) // 탄창 멈치
    box(g, 0.04, 0.032, 0.07, POLY, 0, -0.076, -0.195) // 전술 라이트
    cyl(g, 0.014, 0.006, new THREE.MeshBasicMaterial({ color: 0xfff4cc }), 0, -0.076, -0.232, 12)
    box(g, 0.012, 0.01, 0.02, GM, 0.022, -0.07, -0.18) // 라이트 스위치
    box(parts.slide, 0.002, 0.012, 0.06, mat(0xb0b4bc), -0.029, 0.0, 0.03) // 슬라이드 각인
    muzzleZ = -0.27
    parts.baseR = [0.0, -0.1, 0.03]
    parts.baseL = [-0.04, -0.125, 0.03]
    parts.eject = [0.04, 0.04, -0.1]
  } else if (id === 'rifle') {
    // 하부 리시버 + 권총 손잡이 + 방아쇠울
    box(g, 0.062, 0.07, 0.3, GM, 0, -0.03, -0.06)
    const pg = box(g, 0.046, 0.11, 0.05, GRIPT, 0, -0.105, 0.035)
    pg.rotation.x = 0.3
    for (let i = 0; i < 4; i++) box(g, 0.05, 0.006, 0.044, 0x101216, 0, -0.08 - i * 0.02, 0.028 + i * 0.006).rotation.x = 0.3
    box(g, 0.01, 0.032, 0.07, GM, 0, -0.078, -0.07) // 방아쇠울
    box(g, 0.01, 0.012, 0.07, GM, 0, -0.092, -0.03)
    box(g, 0.01, 0.022, 0.012, STEEL, 0, -0.065, -0.045) // 방아쇠
    // 상부 리시버 + 피카티니 레일 + 가늠자
    box(g, 0.066, 0.058, 0.42, GM, 0, 0.022, -0.12)
    box(g, 0.004, 0.032, 0.09, 0x070809, 0.034, 0.018, -0.08) // 탄피 배출구
    box(g, 0.056, 0.008, 0.4, GM, 0, 0.057, -0.12)
    for (let i = 0; i < 14; i++) box(g, 0.058, 0.006, 0.011, STEEL, 0, 0.064, -0.31 + i * 0.027) // 레일 홈
    // 레드닷 사이트
    box(g, 0.04, 0.01, 0.07, GM, 0, 0.07, -0.17)
    box(g, 0.006, 0.026, 0.07, GM, -0.016, 0.086, -0.17) // 홀로 사이트 틀(투명 창)
    box(g, 0.006, 0.026, 0.07, GM, 0.016, 0.086, -0.17)
    box(g, 0.038, 0.006, 0.07, GM, 0, 0.101, -0.17)
    box(g, 0.026, 0.022, 0.004, new THREE.MeshBasicMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.3, depthWrite: false }), 0, 0.087, -0.2)
    box(g, 0.004, 0.004, 0.004, new THREE.MeshBasicMaterial({ color: 0xff2a2a }), 0, 0.087, -0.198)
    // 핸드가드(환기구) + 가스블록 + 총열 + 소염기
    box(g, 0.056, 0.056, 0.26, GM, 0, 0.012, -0.44)
    for (let i = 0; i < 5; i++) { box(g, 0.058, 0.012, 0.03, 0x0d0e10, 0, 0.012, -0.34 - i * 0.045); box(g, 0.012, 0.03, 0.03, 0x0d0e10, 0.029, 0.012, -0.34 - i * 0.045) }
    box(g, 0.056, 0.008, 0.25, GM, 0, 0.044, -0.44)
    cyl(g, 0.013, 0.14, STEEL, 0, 0.014, -0.62, 12) // 총열
    box(g, 0.03, 0.034, 0.03, GM, 0, 0.03, -0.575) // 가스블록
    box(g, 0.006, 0.03, 0.006, STEEL, 0, 0.055, -0.57) // 앞 가늠쇠
    cyl(g, 0.02, 0.07, GM, 0, 0.014, -0.7, 14) // 소염기
    for (let i = 0; i < 3; i++) box(g, 0.044, 0.006, 0.008, 0x0a0b0d, 0, 0.014, -0.69 - i * 0.02)
    // 개머리판: 완충관 + 스톡 + 볼패드
    cyl(g, 0.022, 0.2, GM, 0, 0.01, 0.2, 10)
    box(g, 0.05, 0.085, 0.19, POLY, 0, -0.012, 0.25)
    box(g, 0.054, 0.02, 0.1, GRIPT, 0, 0.04, 0.24) // 볼패드
    box(g, 0.056, 0.098, 0.014, 0x101216, 0, -0.012, 0.35) // 어깨 패드
    // 탄창 (살짝 휘어진 모양)
    parts.mag = pivot(g, 0, -0.1, -0.15)
    box(parts.mag, 0.05, 0.17, 0.07, 0x15171b, 0, -0.06, 0).rotation.x = -0.12
    for (let i = 0; i < 4; i++) box(parts.mag, 0.054, 0.006, 0.072, 0x23262d, 0, -0.025 - i * 0.032, 0).rotation.x = -0.12
    box(parts.mag, 0.054, 0.014, 0.076, GM, 0, -0.152, 0.018).rotation.x = -0.12
    // 장전 손잡이
    parts.bolt = pivot(g, 0.05, 0.03, -0.05)
    box(parts.bolt, 0.03, 0.022, 0.05, STEEL, 0, 0, 0)
    box(parts.bolt, 0.016, 0.018, 0.022, 0x15171b, 0.014, 0, 0.018)
    // 세부: 셀렉터, 탄창 멈치, 노리쇠 멈치, 전진기, 먼지 덮개, 손잡이 위 장전 손잡이, 전방 손잡이, 플래시라이트·레이저, 멜빵 고리
    box(g, 0.068, 0.012, 0.02, STEEL, 0, -0.012, 0.03) // 셀렉터 축
    box(g, 0.004, 0.022, 0.008, GM, 0.034, -0.006, 0.03).rotation.z = 0.6
    box(g, 0.012, 0.018, 0.02, GM, 0.034, -0.04, -0.1) // 탄창 멈치
    box(g, 0.006, 0.028, 0.02, GM, -0.034, -0.02, -0.06) // 노리쇠 멈치
    cyl(g, 0.01, 0.02, GM, 0.04, 0.03, -0.02, 10).rotation.set(0, Math.PI / 2, 0) // 전진기
    box(g, 0.004, 0.036, 0.1, GM, 0.036, 0.018, -0.08) // 먼지 덮개
    box(g, 0.05, 0.014, 0.03, GM, 0, 0.06, 0.07) // 장전 손잡이(T자)
    box(g, 0.07, 0.012, 0.012, GM, 0, 0.06, 0.085)
    const vg = box(g, 0.032, 0.09, 0.032, POLY, 0, -0.055, -0.5) // 전방 수직 손잡이
    for (let i = 0; i < 3; i++) box(g, 0.036, 0.004, 0.036, DARKM, 0, -0.03 - i * 0.025, -0.5)
    vg.rotation.x = 0.06
    box(g, 0.03, 0.03, 0.08, GM, 0.04, 0.012, -0.52) // 플래시라이트
    cyl(g, 0.017, 0.006, new THREE.MeshBasicMaterial({ color: 0xfff4cc }), 0.04, 0.012, -0.563, 12)
    box(g, 0.026, 0.022, 0.05, mat(0x3a3428), -0.038, 0.012, -0.5) // 레이저 모듈
    cyl(g, 0.005, 0.004, RED, -0.038, 0.012, -0.527, 8)
    box(g, 0.012, 0.02, 0.012, STEEL, -0.03, -0.04, 0.33) // 뒤 멜빵 고리
    box(g, 0.012, 0.02, 0.012, STEEL, -0.03, -0.02, -0.56) // 앞 멜빵 고리
    cyl(g, 0.026, 0.02, STEEL, 0, 0.01, 0.105, 12) // 캐슬 너트
    muzzleZ = -0.74
    parts.baseR = [0.0, -0.09, 0.06]
    parts.baseL = [0.0, -0.07, -0.42]
    parts.eject = [0.05, 0.03, -0.08]
  } else if (id === 'sniper') {
    // 드라구노프 SVD: 리시버 + 목재 핸드가드(윗덮개) + 가스튜브 + 긴 총열·소염기 + PSO-1 스코프 + 구멍 뚫린 개머리판
    box(g, 0.064, 0.076, 0.34, GM, 0, 0.0, -0.02)
    box(g, 0.06, 0.018, 0.32, STEEL, 0, 0.046, -0.02) // 리시버 덮개
    box(g, 0.004, 0.034, 0.08, 0x070809, 0.033, 0.01, -0.06) // 탄피 배출구
    const pg = box(g, 0.044, 0.11, 0.05, WOOD2, 0, -0.098, 0.08)
    pg.rotation.x = 0.28
    box(g, 0.01, 0.034, 0.1, GM, 0, -0.07, 0.0) // 방아쇠울
    box(g, 0.01, 0.012, 0.09, GM, 0, -0.088, 0.04)
    box(g, 0.01, 0.024, 0.012, STEEL, 0, -0.058, 0.0) // 방아쇠
    box(g, 0.056, 0.036, 0.34, WOOD, 0, -0.012, -0.5) // 아래 핸드가드
    box(g, 0.05, 0.026, 0.3, WOOD2, 0, 0.034, -0.5) // 윗 핸드가드
    for (let i = 0; i < 5; i++) box(g, 0.054, 0.004, 0.012, 0x14100a, 0, -0.03, -0.38 - i * 0.055) // 손잡이 홈
    cyl(g, 0.011, 0.34, STEEL, 0, 0.056, -0.52, 10) // 가스튜브
    cyl(g, 0.0125, 0.55, STEEL, 0, 0.012, -0.98, 12) // 총열
    box(g, 0.026, 0.03, 0.03, GM, 0, 0.03, -0.77) // 가스블록
    box(g, 0.012, 0.034, 0.014, GM, 0, 0.04, -1.04) // 앞 가늠쇠 + 보호대
    box(g, 0.03, 0.004, 0.02, GM, 0, 0.056, -1.04)
    cyl(g, 0.019, 0.1, GM, 0, 0.012, -1.17, 14) // 소염기
    for (let i = 0; i < 3; i++) box(g, 0.036, 0.006, 0.008, 0x0a0b0d, 0, 0.012, -1.14 - i * 0.025)
    // PSO-1 스코프 (왼쪽 레일에 얹힘, 시점 중앙에 오도록 살짝만 치우침)
    box(g, 0.03, 0.022, 0.12, GM, -0.012, 0.062, -0.08) // 마운트
    cyl(g, 0.0235, 0.22, GM, -0.012, 0.094, -0.08, 14) // 경통
    cyl(g, 0.03, 0.06, GM, -0.012, 0.094, -0.2, 14) // 대물부
    cyl(g, 0.026, 0.004, new THREE.MeshBasicMaterial({ color: 0x4aa0d8, transparent: true, opacity: 0.55 }), -0.012, 0.094, -0.232, 14)
    cyl(g, 0.02, 0.05, POLY, -0.012, 0.094, 0.05, 12) // 접안부
    box(g, 0.012, 0.012, 0.03, STEEL, 0.008, 0.094, -0.07) // 조정 다이얼
    // 개머리판: 구멍 뚫린 골조 + 볼 받침 + 고무 패드
    for (const [y, rz] of [[0.03, -0.02], [-0.045, 0.04]]) box(g, 0.036, 0.018, 0.36, WOOD, 0, y, 0.34).rotation.x = rz
    box(g, 0.036, 0.09, 0.02, WOOD, 0, -0.006, 0.2)
    box(g, 0.036, 0.09, 0.02, WOOD, 0, -0.006, 0.4)
    box(g, 0.05, 0.04, 0.13, WOOD2, 0, 0.056, 0.3) // 볼 받침
    box(g, 0.05, 0.12, 0.018, mat(0x16181c), 0, -0.005, 0.52) // 어깨 패드
    // 탄창 (휘어진 10발)
    parts.mag = pivot(g, 0, -0.04, -0.03)
    box(parts.mag, 0.046, 0.16, 0.07, 0x15171b, 0, -0.07, 0).rotation.x = -0.1
    for (let i = 0; i < 4; i++) box(parts.mag, 0.05, 0.006, 0.072, 0x23262d, 0, -0.03 - i * 0.032, 0).rotation.x = -0.1
    box(parts.mag, 0.05, 0.014, 0.076, GM, 0, -0.15, 0.016).rotation.x = -0.1
    // 장전 손잡이 (오른쪽)
    parts.bolt = pivot(g, 0.04, 0.024, -0.03)
    box(parts.bolt, 0.034, 0.014, 0.012, STEEL, 0.012, 0, 0)
    box(parts.bolt, 0.014, 0.018, 0.02, 0x15171b, 0.03, 0, 0)
    // 세부: 리시버~핸드가드 사이 트러니언, 핸드가드 고정링, 큰 안전 레버, 가늠자, 스코프 조절 다이얼·고무 아이컵, 총검 꽂이, 멜빵
    box(g, 0.058, 0.064, 0.15, GM, 0, -0.004, -0.255) // 트러니언(빈틈 메움)
    box(g, 0.05, 0.02, 0.15, STEEL, 0, 0.04, -0.255)
    for (const z of [-0.33, -0.67]) box(g, 0.062, 0.084, 0.018, GM, 0, 0.012, z) // 핸드가드 고정링
    box(g, 0.004, 0.05, 0.12, GM, 0.034, -0.005, 0.03) // 안전 레버
    box(g, 0.004, 0.016, 0.03, GM, 0.034, 0.02, 0.09)
    box(g, 0.03, 0.016, 0.05, GM, 0, 0.062, -0.21) // 가늠자 받침
    box(g, 0.022, 0.012, 0.03, STEEL, 0, 0.072, -0.21)
    cyl(g, 0.012, 0.024, GM, -0.012, 0.124, -0.08, 12).rotation.set(0, 0, 0) // 위 조절 다이얼
    cyl(g, 0.012, 0.024, GM, -0.04, 0.094, -0.08, 12).rotation.set(0, 0, Math.PI / 2) // 옆 조절 다이얼
    cyl(g, 0.026, 0.035, mat(0x111214), -0.012, 0.094, 0.09, 14) // 고무 아이컵
    cyl(g, 0.026, 0.008, BRASS, -0.012, 0.094, -0.15, 14) // 경통 링 장식
    box(g, 0.02, 0.02, 0.04, GM, 0, -0.006, -1.06) // 총검 꽂이
    box(g, 0.012, 0.02, 0.012, STEEL, -0.03, -0.03, -0.62) // 멜빵 고리
    box(g, 0.012, 0.02, 0.012, STEEL, -0.03, -0.05, 0.46)
    muzzleZ = -1.24
    parts.baseR = [0.0, -0.1, 0.1]
    parts.baseL = [0.0, -0.05, -0.46]
    parts.eject = [0.045, 0.02, -0.05]
  } else {
    // 리시버 + 장전구 + 방아쇠울 + 목재 개머리판(나뭇결 두 톤) + 고무 패드
    box(g, 0.074, 0.088, 0.27, GM, 0, -0.005, -0.04)
    box(g, 0.078, 0.014, 0.27, STEEL, 0, 0.044, -0.04) // 윗면 광택
    box(g, 0.004, 0.034, 0.08, 0x070809, 0.038, 0.0, -0.06) // 탄피 배출구
    box(g, 0.075, 0.02, 0.07, 0x0a0b0d, 0, -0.056, -0.07) // 장전구
    box(g, 0.012, 0.038, 0.09, GM, 0, -0.08, -0.03) // 방아쇠울
    box(g, 0.012, 0.012, 0.1, GM, 0, -0.1, 0.01)
    box(g, 0.01, 0.026, 0.012, STEEL, 0, -0.068, -0.02) // 방아쇠
    const stock = pivot(g, 0, -0.025, 0.3)
    stock.rotation.x = 0.08
    for (let i = 0; i < 6; i++) box(stock, 0.052, 0.014, 0.27, i % 2 ? WOOD : WOOD2, 0, 0.035 - i * 0.014, 0) // 나뭇결
    box(stock, 0.054, 0.086, 0.02, mat(0x16181c), 0, 0, 0.145) // 고무 패드
    box(stock, 0.054, 0.016, 0.05, WOOD, 0, 0.046, -0.11) // 볼 라이저
    // 사이드 새들: 옆구리의 예비 탄환 3발
    for (let i = 0; i < 3; i++) { cyl(g, 0.014, 0.06, 0xd33a2a, 0.044, 0.008 - i * 0.0, -0.06 + i * 0.032, 10).rotation.set(Math.PI / 2, 0, 0); box(g, 0.014, 0.014, 0.014, BRASS, 0.044, 0.008, -0.06 + i * 0.032 + 0.0) }
    // 꺾이는 총열 + 탄창 튜브 + 앞 가늠쇠 + 펌프
    parts.barrel = pivot(g, 0, 0.02, -0.17)
    cyl(parts.barrel, 0.0215, 0.56, GM, 0, 0.012, -0.29, 14)
    cyl(parts.barrel, 0.017, 0.4, STEEL, 0, -0.034, -0.23, 12)
    box(parts.barrel, 0.008, 0.012, 0.01, new THREE.MeshBasicMaterial({ color: 0xffd23f }), 0, 0.04, -0.55) // 구슬 가늠쇠
    box(parts.barrel, 0.01, 0.012, 0.3, GM, 0, 0.037, -0.4) // 벤트 리브
    box(parts.barrel, 0.05, 0.05, 0.02, GM, 0, -0.012, -0.43) // 총열 고정 밴드
    cyl(parts.barrel, 0.026, 0.04, STEEL, 0, 0.012, -0.585, 14) // 총구 쪽 링
    parts.pump = pivot(parts.barrel, 0, -0.045, -0.24)
    box(parts.pump, 0.068, 0.056, 0.18, WOOD, 0, 0, 0)
    for (let i = 0; i < 7; i++) box(parts.pump, 0.072, 0.02, 0.008, 0x3a2410, 0, -0.012, -0.075 + i * 0.025) // 그립 홈
    box(parts.pump, 0.07, 0.012, 0.19, GM, 0, 0.03, 0)
    // 세부: 총열 방열판(구멍 뚫린 덮개), 안전 버튼, 펌프 해제 레버, 리시버 각인, 멜빵 고리
    box(parts.barrel, 0.05, 0.016, 0.22, GM, 0, 0.03, -0.16) // 방열판
    for (let i = 0; i < 6; i++) box(parts.barrel, 0.052, 0.006, 0.014, DARKM, 0, 0.039, -0.07 - i * 0.035)
    cyl(g, 0.007, 0.08, STEEL, 0, -0.07, 0.02, 8).rotation.set(0, 0, Math.PI / 2) // 안전 버튼
    box(g, 0.008, 0.02, 0.012, STEEL, -0.034, -0.065, -0.08) // 펌프 해제 레버
    for (let i = 0; i < 4; i++) box(g, 0.002, 0.004, 0.05 - i * 0.008, mat(0x9aa0aa), -0.038, 0.02 - i * 0.008, -0.04) // 각인 선
    box(g, 0.012, 0.02, 0.012, STEEL, -0.03, -0.06, 0.4) // 멜빵 고리
    parts.shell = pivot(g, 0, 0, 0)
    cyl(parts.shell, 0.015, 0.06, 0xd33a2a, 0, 0, 0, 10)
    cyl(parts.shell, 0.0155, 0.018, BRASS, 0, 0, 0.03, 10)
    parts.shell.visible = false
    muzzleZ = -0.8
    parts.baseR = [0.0, -0.075, 0.04]
    parts.baseL = [0.0, -0.075, -0.4]
    parts.eject = [0.04, 0.03, -0.1]
  }
  // 총구 화염: 십자로 겹친 뾰족한 뿔 + 밝은 심지
  const flash = new THREE.Group()
  const fmat = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.95, depthWrite: false })
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, id === 'shotgun' ? 0.3 : 0.2, 5), fmat)
    cone.rotation.x = -Math.PI / 2
    cone.rotation.z = (i / 3) * Math.PI
    cone.position.z = -0.08
    flash.add(cone)
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }))
  flash.add(core)
  flash.position.set(0, 0.02, muzzleZ - 0.03)
  flash.visible = false
  g.add(flash)
  g.userData = { flash, muzzleZ, parts }
  mergeLocal(g, new Set(), new THREE.MeshLambertMaterial({ vertexColors: true })) // 움직이는 부품(슬라이드·탄창 등)은 축 단위로 남기고 그 안의 조각만 합친다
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
  } else if (id === 'sniper') {
    // 발사: 장전 손잡이가 앞뒤로 움직인다
    let bolt = shotT < 0.12 ? Math.sin((shotT / 0.12) * Math.PI) : 0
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
    p.bolt.position.z = -0.03 + bolt * 0.08
    p.mag.position.y = -0.04 + magY
    p.mag.visible = magVis
    // 왼손: 평소엔 핸드가드, 재장전 땐 탄창으로 내려갔다 올라온다
    const toMag = hand
    const hx = 0
    p.handL.position.set(hx, -0.05 - 0.13 * toMag, -0.46 + 0.3 * toMag)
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

// ---- 근접용 칼: 오른손에 쥔 전투용 칼. animateKnife(k) 로 휘두르는 모션 (k: 0~1 진행률, -1 이면 대기 자세)
export function makeKnife() {
  const g = new THREE.Group()
  const box = (parent, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m) : m); o.position.set(x, y, z); parent.add(o); return o }
  const arm = new THREE.Group() // 어깨 쪽 축: 이걸 돌려 휘두른다
  g.add(arm)
  const hand = new THREE.Group()
  arm.add(hand)
  box(hand, 0.08, 0.055, 0.09, VM_STYLE.glove, 0, 0, 0) // 손바닥(칼자루를 쥔 주먹)
  for (let i = 0; i < 4; i++) box(hand, 0.016, 0.024, 0.07, 0x23262d, -0.028 + i * 0.019, -0.03, -0.01)
  box(hand, 0.09, 0.075, 0.04, 0x1a1c22, 0, -0.01, 0.075) // 장갑 소맷부리
  const sleeve = box(hand, 0.075, 0.075, 0.42, VM_STYLE.sleeve, 0, -0.05, 0.31)
  sleeve.rotation.x = -0.2
  const blade = new THREE.Group()
  hand.add(blade)
  box(blade, 0.03, 0.012, 0.03, mat(0x3a2a18), 0, 0, -0.01) // 자루 끝
  const handle = box(blade, 0.034, 0.04, 0.13, mat(0x24272d), 0, 0.0, -0.065) // 자루
  void handle
  box(blade, 0.07, 0.016, 0.02, metalMat(0x8a919e, 110), 0, 0, -0.135) // 가드
  const edge = box(blade, 0.014, 0.05, 0.27, metalMat(0xdfe5ee, 160), 0, 0.0, -0.285) // 칼날
  box(blade, 0.012, 0.014, 0.06, metalMat(0xdfe5ee, 160), 0, 0.016, -0.43).rotation.x = 0.55 // 칼끝
  box(blade, 0.016, 0.012, 0.25, metalMat(0x6a7280, 90), 0, -0.024, -0.285) // 칼등 쪽 어두운 면
  void edge
  hand.position.set(0.02, -0.06, -0.12)
  g.userData = { arm, hand, blade }
  mergeLocal(g, new Set(), new THREE.MeshLambertMaterial({ vertexColors: true }))
  return g
}
const lerpv = (a, b, t) => a + (b - a) * t
export function animateKnife(g, k, bob = 0) {
  const { hand } = g.userData
  // 대기 자세: 칼날을 위로 세워 든다
  const idle = { px: 0.02, py: -0.06 + bob * 0.2, pz: -0.12, rx: 0.9, ry: 0.15, rz: -0.1 }
  if (k < 0) { hand.position.set(idle.px, idle.py, idle.pz); hand.rotation.set(idle.rx, idle.ry, idle.rz); return }
  // 휘두르기: 0~0.25 뒤로 젖힘(오른쪽 위) → 0.25~0.6 빠르게 대각선으로 베기(왼쪽 아래) → 0.6~1 복귀
  const windup = sm(0, 0.25, k)
  const slash = sm(0.25, 0.6, k)
  const back = sm(0.6, 1, k)
  const w = windup * (1 - slash)
  const s = slash * (1 - back)
  hand.position.set(
    lerpv(idle.px, 0.14, w) + (-0.3 * s) * 1,
    lerpv(idle.py, 0.05, w) - 0.12 * s,
    lerpv(idle.pz, -0.0, w) - 0.18 * s,
  )
  hand.rotation.set(
    lerpv(idle.rx, 1.2, w) - 1.3 * s,
    lerpv(idle.ry, -0.2, w) + 0.9 * s,
    lerpv(idle.rz, -0.9, w) + 1.5 * s,
  )
}
