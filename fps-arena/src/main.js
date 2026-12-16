// FPS 아레나 — 웨이브 서바이벌 (three.js, 1인칭)
import * as THREE from 'three'
import { HALF, resolveXZ, groundAt, rayWorld } from './world.js'
import { buildStage, disposeStage, STAGE_LIST } from './stages.js'
import { MISSIONS, SPEAKERS } from './story.js'
import { WEAPONS, makeViewModel, animateViewModel, makeKnife, animateKnife, setViewStyle } from './weapons.js'
import { CHARS } from './chars.js'
import { ETYPES, makeEnemy, setEnemyPos, rayEnemy, updateEnemy, muzzleOf, markShot } from './enemies.js'
import { createFx } from './fx.js'
import { unlockAudio, sfx, toggleMute, isMuted } from './sfx.js'

const $ = (id) => document.getElementById(id)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const params = new URLSearchParams(location.search)

// ---------- 렌더러 / 장면 ----------
const canvas = $('view')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
// 화질(해상도) 단계: 느린 컴퓨터에서는 자동으로 낮춘다. Q 키로 직접 바꿀 수도 있다
const QUAL_KEY = 'fps-quality-v1'
const QUALS = [{ name: '높음', pr: 1.5 }, { name: '보통', pr: 1.15 }, { name: '낮음', pr: 0.85 }, { name: '아주 낮음', pr: 0.65 }]
let qLevel = 1
try { const v = localStorage.getItem(QUAL_KEY); if (v !== null) qLevel = Math.max(0, Math.min(QUALS.length - 1, +v)) } catch { /* noop */ }
renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALS[qLevel].pr))
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fa8c4)
scene.fog = new THREE.Fog(0x9db6d2, 55, 180)
const hemi = new THREE.HemisphereLight(0xeaf2ff, 0x8a8478, 2.1)
scene.add(hemi)
const ambient = new THREE.AmbientLight(0xffffff, 0.45)
scene.add(ambient)
const sun = new THREE.DirectionalLight(0xfff4e0, 1.6)
sun.position.set(30, 60, 20)
scene.add(sun)
// 밝기: B 키로 한 단계씩 (보통 / 더 밝게 / 어둡게)
const BRIGHT_KEY = 'fps-arena-bright-v1'
const BRIGHTS = [1, 1.35, 0.75]
let brightIdx = 0
try { brightIdx = clamp(+localStorage.getItem(BRIGHT_KEY) || 0, 0, 2) } catch { /* noop */ }
function applyBright() {
  const k = BRIGHTS[brightIdx] * (stage ? stage.look.k : 1)
  hemi.intensity = 2.1 * k
  ambient.intensity = 0.45 * k
  sun.intensity = 1.6 * k
}
const camera = new THREE.PerspectiveCamera(78, 1, 0.05, 300)
camera.rotation.order = 'YXZ'
scene.add(camera)
function resize() {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
resize()

// ---------- 스테이지 ----------
const colliders = []
let stage = null
function loadStage(id) {
  if (stage && stage.id === id) return
  disposeStage(scene, stage)
  stage = buildStage(id, scene, colliders)
  const L = stage.look
  scene.background = new THREE.Color(L.bg)
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2])
  hemi.color.set(L.hemi[0])
  hemi.groundColor.set(L.hemi[1])
  sun.color.set(L.sun)
  sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2])
  applyBright()
}
loadStage('arena')
const fx = createFx(scene, 16)

// ---------- 플레이어 ----------
const BEST_KEY = 'fps-arena-best-v1'
const SENS_KEY = 'fps-arena-sens-v1'
let sens = 0.0022
try { sens = +localStorage.getItem(SENS_KEY) || sens } catch { /* noop */ }
let best = { score: 0, wave: 0 }
try { best = JSON.parse(localStorage.getItem(BEST_KEY) || 'null') || best } catch { /* noop */ }
$('best').textContent = best.score ? `최고 기록: ${best.score}점 (웨이브 ${best.wave})` : ''

const P = {
  x: 4, z: 24, y: 0, vy: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, onGround: true,
  health: 100, maxHealth: 100, crouch: 0, shotT: 9, magDropped: true, pumpPending: false, weapon: 1, fireCd: 0, reloadT: 0, swapT: 0, bloom: 0, kick: 0, bob: 0,
  grenades: 2, throwCd: 0, throwAnim: 0, meleeT: 0, meleeCd: 0, meleeHit: true, shake: 0, scoped: false, ammo: WEAPONS.map((w) => ({ mag: w.mag, reserve: w.reserve0 })), lastHurt: -99, flashT: 0, wantWeapon: 1, shots: 0, hits: 0, heads: 0,
}
const RADIUS = 0.38
const EYE = 1.65
const CROUCH_DROP = 0.68 // 숙이면 눈높이가 이만큼 내려간다
const eyeH = () => EYE - CROUCH_DROP * P.crouch

// 1인칭 무기 모델
const vmHolder = new THREE.Group()
vmHolder.position.set(0.2, -0.19, -0.32)
vmHolder.scale.setScalar(0.8)
camera.add(vmHolder)
// ---------- 캐릭터 ----------
const CHAR_KEY = 'fps-char-v1'
let charIdx = 0
try { charIdx = clamp(+localStorage.getItem(CHAR_KEY) || 0, 0, CHARS.length - 1) } catch { /* noop */ }
const CH = () => CHARS[charIdx]
const vms = []
let knifeVM = null
// 1인칭 총·칼을 고른 캐릭터의 소매·장갑 색으로 다시 만든다
function buildViewModels() {
  for (const v of vms) vmHolder.remove(v)
  if (knifeVM) vmHolder.remove(knifeVM)
  setViewStyle({ sleeve: CH().sleeve, glove: CH().glove })
  vms.length = 0
  for (const w of WEAPONS) { const g = makeViewModel(w.id); g.visible = false; vmHolder.add(g); vms.push(g) }
  vms[P.weapon].visible = true
  knifeVM = makeKnife()
  knifeVM.visible = false
  vmHolder.add(knifeVM)
}
buildViewModels()
const muzzleLight = new THREE.PointLight(0xffc070, 0, 9)
muzzleLight.position.set(0.1, 0, -0.9)
camera.add(muzzleLight)

// ---------- 상태 ----------
let state = 'menu' // 'menu' | 'playing' | 'paused' | 'dead'
let t = 0 // 게임 시간
let wave = 0
let score = 0
let kills = 0
let breakT = 0
let queue = []
let spawnT = 0
let enemies = []
let pickups = []
let toastT = 0
const tracers = []
let started = false
// 모드: 'endless'(무한 웨이브) | 'story'(스토리 작전)
let mode = 'endless'
let missionIdx = 0
let endlessStage = 'arena'
const STORY_KEY = 'fps-story-v1'
let storyDone = 0 // 끝낸 작전 수
try { storyDone = Math.max(0, Math.min(MISSIONS.length, +localStorage.getItem(STORY_KEY) || 0)) } catch { /* noop */ }
const mission = () => MISSIONS[missionIdx]

// ---------- 입력 ----------
const keys = {}
let mouseDown = false
let lockEverGranted = false
window.addEventListener('keydown', (e) => {
  unlockAudio()
  keys[e.code] = true
  if (e.repeat) return
  if (e.code === 'KeyM') { toggleMute(); toastMsg(isMuted() ? '소리 끔' : '소리 켬', '', 0.8) }
  if (e.code === 'KeyB') { brightIdx = (brightIdx + 1) % 3; applyBright(); try { localStorage.setItem(BRIGHT_KEY, String(brightIdx)) } catch { /* noop */ } toastMsg(['밝기: 보통', '밝기: 더 밝게', '밝기: 어둡게'][brightIdx], '', 0.8) }
  if (e.code === 'KeyQ') setQuality((qLevel + 1) % QUALS.length, 'Q 키: 높음 → 보통 → 낮음 → 아주 낮음')
  if (e.code === 'BracketLeft') setSens(sens / 1.2)
  if (e.code === 'BracketRight') setSens(sens * 1.2)
  if (state === 'dead' && (e.code === 'KeyR' || e.code === 'Enter')) { startGame(mode === 'story' ? { mode, mission: missionIdx } : { mode, stage: endlessStage }); requestLock() }
  if (state !== 'playing') return
  if (e.code === 'Digit1') selectWeapon(0)
  if (e.code === 'Digit2') selectWeapon(1)
  if (e.code === 'Digit3') selectWeapon(2)
  if (e.code === 'Digit4') selectWeapon(3)
  if (e.code === 'KeyZ') toggleScope()
  if (e.code === 'KeyR') startReload()
  if (e.code === 'KeyG') gAiming = true
  if (e.code === 'KeyV') melee()
  if (e.code === 'Space') e.preventDefault()
})
window.addEventListener('keyup', (e) => {
  keys[e.code] = false
  if (e.code === 'KeyG' && gAiming) { gAiming = false; hideTrajectory(); throwGrenade() }
})
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; gAiming = false; hideTrajectory(); if (state === 'playing') pause() })
window.addEventListener('mousedown', (e) => { if (e.button === 0) mouseDown = true; if (e.button === 2 && state === 'playing') { if (WEAPONS[P.weapon].scope) toggleScope(); else melee() } })
window.addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false })
window.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('mousemove', (e) => {
  if (state !== 'playing') return
  if (document.pointerLockElement !== canvas && lockEverGranted) return
  const k = P.scoped ? 0.26 : 1 // 줌 중에는 조준이 느리고 정밀해진다
  P.yaw -= e.movementX * sens * k
  P.pitch = clamp(P.pitch - e.movementY * sens * k, -1.5, 1.5)
})
window.addEventListener('wheel', (e) => { if (state === 'playing') selectWeapon((P.weapon + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length) }, { passive: true })
function setSens(v) {
  sens = clamp(v, 0.0006, 0.008)
  try { localStorage.setItem(SENS_KEY, String(sens)) } catch { /* noop */ }
  toastMsg(`감도 ${(sens / 0.0022).toFixed(2)}x`, '', 0.8)
}
function requestLock() {
  try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}) } catch { /* noop */ }
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    lockEverGranted = true
    if (state === 'paused') resume()
  } else if (state === 'playing' && lockEverGranted) pause()
})
$('ovPause').addEventListener('click', () => { unlockAudio(); resume(); requestLock() })
// 메뉴 화면들 (버튼마다 data-act)
const OVERLAYS = ['ovStart', 'ovPause', 'ovDead', 'ovMissions', 'ovStages', 'ovBrief', 'ovClear']
function showOverlay(id) { for (const o of OVERLAYS) $(o).classList.toggle('on', o === id) }
const nameIn = (txt) => txt.replace(/레이븐/g, CH().name)
function talkHTML(lines) {
  return lines.map(([who, text]) => { const sp = SPEAKERS[who]; return `<div class="line"><span class="who" style="color:${sp.color}">${sp.icon} ${sp.name}</span><span class="txt"></span></div>` }).join('')
}
function fillTalk(el, lines) {
  el.innerHTML = talkHTML(lines)
  el.querySelectorAll('.txt').forEach((t, i) => { t.textContent = nameIn(lines[i][1]) })
}
// 캐릭터 미리보기 그림: 작은 렌더러로 한 번씩 찍어 이미지로 만든다
const portraits = {}
function makePortraits() {
  try {
    const cv = document.createElement('canvas')
    const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true })
    R.setSize(220, 300, false)
    const sc = new THREE.Scene()
    sc.add(new THREE.HemisphereLight(0xeef4ff, 0x6a6458, 2.2))
    const d = new THREE.DirectionalLight(0xffffff, 1.6)
    d.position.set(2, 4, 5)
    sc.add(d)
    const cam = new THREE.PerspectiveCamera(30, 220 / 300, 0.1, 50)
    cam.position.set(0.9, 1.45, 3.6)
    cam.lookAt(0, 1.05, 0)
    for (const c of CHARS) {
      const e = makeEnemy('ally', { female: false, hair: null, beard: false, light: null, ...c.look, gun: 'rifle' })
      e.group.rotation.y = 0.55
      sc.add(e.group)
      R.render(sc, cam)
      portraits[c.id] = cv.toDataURL('image/png')
      sc.remove(e.group)
    }
    R.dispose()
    R.forceContextLoss()
  } catch { /* 미리보기 없이도 선택은 된다 */ }
}
function renderChars() {
  const list = $('charList')
  if (!list) return
  if (!Object.keys(portraits).length) makePortraits()
  list.innerHTML = ''
  CHARS.forEach((c, i) => {
    const b = document.createElement('button')
    b.className = 'card char' + (i === charIdx ? ' sel' : '')
    b.innerHTML = `${portraits[c.id] ? `<img alt="" src="${portraits[c.id]}">` : ''}<b></b><small></small><span class="perks"></span>`
    b.querySelector('b').textContent = `${c.name} · ${c.role} (${c.gender})`
    b.querySelector('small').textContent = c.desc
    b.querySelector('.perks').innerHTML = c.perks.map((p) => `<span>${p}</span>`).join('')
    b.onclick = (e) => {
      e.stopPropagation()
      charIdx = i
      try { localStorage.setItem(CHAR_KEY, String(i)) } catch { /* noop */ }
      buildViewModels()
      renderChars()
    }
    list.appendChild(b)
  })
}
function renderMissions() {
  const list = $('missionList')
  list.innerHTML = ''
  MISSIONS.forEach((m, i) => {
    const st = STAGE_LIST.find((x) => x.id === m.stage)
    const locked = i > storyDone
    const b = document.createElement('button')
    b.className = 'card' + (locked ? ' locked' : '')
    b.innerHTML = `<span class="ic">${locked ? '🔒' : st.icon}</span><b></b><small></small><i>${i < storyDone ? '✔ 완료' : locked ? '앞 작전을 끝내면 열려요' : '▶ 도전'}</i>`
    b.querySelector('b').textContent = m.title
    b.querySelector('small').textContent = m.place
    if (!locked) b.onclick = (e) => { e.stopPropagation(); openBrief(i) }
    list.appendChild(b)
  })
}
function renderStages() {
  const list = $('stageList')
  list.innerHTML = ''
  for (const st of STAGE_LIST) {
    const b = document.createElement('button')
    b.className = 'card'
    b.innerHTML = `<span class="ic">${st.icon}</span><b></b><small></small>`
    b.querySelector('b').textContent = st.name
    b.querySelector('small').textContent = st.desc
    b.onclick = (e) => { e.stopPropagation(); unlockAudio(); endlessStage = st.id; startGame({ mode: 'endless', stage: st.id }); requestLock() }
    list.appendChild(b)
  }
}
function openBrief(i) {
  missionIdx = i
  const m = mission()
  loadStage(m.stage) // 브리핑 뒤로 그 장소가 미리 보인다
  P.x = stage.start.x; P.z = stage.start.z; P.y = 0; P.yaw = stage.start.yaw; P.pitch = 0.05
  $('briefTitle').textContent = m.title
  $('briefPlace').textContent = '📍 ' + m.place
  fillTalk($('briefTalk'), m.brief)
  showOverlay('ovBrief')
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (!b) return
  e.stopPropagation()
  unlockAudio()
  const act = b.dataset.act
  if (act === 'story') { renderMissions(); showOverlay('ovMissions') }
  else if (act === 'endless') { renderStages(); showOverlay('ovStages') }
  else if (act === 'menu') { state = 'menu'; renderChars(); showOverlay('ovStart') }
  else if (act === 'go') { startGame({ mode: 'story', mission: missionIdx }); requestLock() }
  else if (act === 'retry') { startGame(mode === 'story' ? { mode, mission: missionIdx } : { mode, stage: endlessStage }); requestLock() }
  else if (act === 'next') { if (missionIdx + 1 < MISSIONS.length) openBrief(missionIdx + 1); else { renderMissions(); showOverlay('ovMissions') } }
  else if (act === 'missions') { renderMissions(); showOverlay('ovMissions') }
}, true)
renderChars()
function pause() {
  if (state !== 'playing') return
  P.scoped = false
  state = 'paused'
  mouseDown = false
  $('ovPause').classList.add('on')
}
function resume() {
  if (state !== 'paused') return
  state = 'playing'
  $('ovPause').classList.remove('on')
}

// ---------- 무기 ----------
// 저격총 스코프: 줌 + 호흡 흔들림 (숙이면 안정). 장전·교체·칼질 땐 자동으로 풀린다
function toggleScope(force) {
  if (state !== 'playing' || !WEAPONS[P.weapon].scope) return
  const on = force === undefined ? !P.scoped : force
  if (on && (P.reloadT > 0 || P.swapT > 0 || P.meleeT > 0)) return
  if (on === P.scoped) return
  P.scoped = on
  sfx.scope(on)
}
function selectWeapon(i) {
  if (i === P.weapon || P.swapT > 0) return
  P.scoped = false
  P.wantWeapon = i
  P.swapT = 0.32
  P.reloadT = 0
  sfx.swap()
}
function startReload() {
  const w = WEAPONS[P.weapon]
  const a = P.ammo[P.weapon]
  if (P.reloadT > 0 || P.swapT > 0 || a.mag >= w.mag || a.reserve <= 0) return
  P.scoped = false
  P.reloadT = w.reload
  sfx.reload(w.id, w.reload)
  P.magDropped = false
}
const tmpV = new THREE.Vector3()
const fwd = new THREE.Vector3()
const rgt = new THREE.Vector3()
const upv = new THREE.Vector3()
function tracer(from, to, color, life = 0.07) {
  let tr = tracers.find((x) => x.life <= 0)
  if (!tr) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false }))
    line.frustumCulled = false
    scene.add(line)
    tr = { line, life: 0, max: 1 }
    tracers.push(tr)
  }
  const a = tr.line.geometry.attributes.position
  a.setXYZ(0, from.x, from.y, from.z)
  a.setXYZ(1, to.x, to.y, to.z)
  a.needsUpdate = true
  tr.line.material.color.set(color)
  tr.life = tr.max = life
  tr.line.visible = true
}
function fire() {
  const w = WEAPONS[P.weapon]
  const a = P.ammo[P.weapon]
  if (P.fireCd > 0 || P.reloadT > 0 || P.swapT > 0) return
  if (a.mag <= 0) { sfx.empty(); P.fireCd = 0.25; startReload(); return }
  a.mag--
  P.fireCd = w.rate
  P.shots++
  P.shotT = 0
  sfx[w.id]()
  if (w.id === 'shotgun') { sfx.pump(); P.pumpPending = true } else ejectCasing(false)
  // 조준 방향은 카메라가 아니라 현재 시점(yaw/pitch)에서 바로 계산한다 (프레임 지연 없이 정확하게)
  const ox = P.x, oy = P.y + eyeH(), oz = P.z
  const cp = Math.cos(P.pitch), sp0 = Math.sin(P.pitch)
  fwd.set(-Math.sin(P.yaw) * cp, sp0, -Math.cos(P.yaw) * cp)
  rgt.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw))
  upv.crossVectors(rgt, fwd).normalize()
  const moving = Math.hypot(P.vx, P.vz) > 1
  // 저격총: 스코프로 가만히 쏘면 거의 정확, 줌 없이(허리 사격)나 움직이며 쏘면 크게 흔들린다
  const scopedShot = w.scope && P.scoped
  const baseSp = scopedShot ? 0.0004 : w.spread
  const sp = (baseSp + P.bloom * (scopedShot ? 0.35 : 1) + (moving ? (scopedShot ? 0.02 : 0.008) : 0) + (P.onGround ? 0 : (scopedShot ? 0.05 : 0.02))) * (1 - 0.35 * P.crouch)
  // 총구 위치 (트레이서 시작점)
  const vm = vms[P.weapon]
  const mz = vm.userData.muzzleZ
  vm.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)
  const muzzle = vm.localToWorld(new THREE.Vector3(0, 0.02, mz))
  vm.userData.flash.visible = true
  vm.userData.flash.rotation.z = Math.random() * 6
  P.flashT = 0.05
  muzzleLight.intensity = 3.5
  let anyHit = false
  let anyHead = false
  for (let k = 0; k < w.pellets; k++) {
    const rx = (Math.random() + Math.random() + Math.random() - 1.5) * sp * 1.4
    const ry = (Math.random() + Math.random() + Math.random() - 1.5) * sp * 1.4
    const dir = new THREE.Vector3().copy(fwd).addScaledVector(rgt, rx).addScaledVector(upv, ry).normalize()
    const tw = rayWorld(colliders, ox, oy, oz, dir.x, dir.y, dir.z, 160)
    let bestE = null
    let bestHit = null
    for (const e of enemies) {
      const h = rayEnemy(e, ox, oy, oz, dir.x, dir.y, dir.z, tw)
      if (h && (!bestHit || h.t < bestHit.t)) { bestHit = h; bestE = e }
    }
    const tEnd = bestHit ? bestHit.t : tw
    const end = new THREE.Vector3(ox + dir.x * tEnd, oy + dir.y * tEnd, oz + dir.z * tEnd)
    if (w.id !== 'shotgun' || k < 3) tracer(muzzle, end, 0xfff0b0)
    if (bestE) {
      let dmg = w.dmg * (bestHit.head ? 2.3 : 1)
      if (w.id === 'shotgun') dmg *= clamp(1.15 - tEnd / 28, 0.35, 1)
      hurtEnemy(bestE, dmg, bestHit.head, end)
      anyHit = true
      anyHead = anyHead || bestHit.head
    } else if (tw < 160) {
      for (let i = 0; i < 4; i++) fx.chip(end.x, end.y, end.z, (Math.random() - 0.5) * 5 - dir.x * 2, 2 + Math.random() * 4, (Math.random() - 0.5) * 5 - dir.z * 2, i % 2 ? 0xffd27a : 0x8a8f99, 0.07, 0.07, 0.07, 0.4)
    }
  }
  if (anyHit) { P.hits++; if (anyHead) P.heads++; hitMarker(anyHead) }
  P.kick += w.kick
  P.pitch += 0.006 * w.kick * (0.6 + Math.random() * 0.8)
  P.yaw += (Math.random() - 0.5) * 0.004 * w.kick
  P.bloom = Math.min(0.045, P.bloom + w.bloom)
  if (a.mag === 0 && a.reserve > 0) setTimeout(() => { if (state === 'playing') startReload() }, 250)
}

// 탄피 · 빈 탄환 배출 (총의 오른쪽 위에서 튀어나와 바닥에 떨어진다)
function ejectCasing(shell) {
  const vm = vms[P.weapon]
  const e = vm.userData.parts.eject
  camera.updateMatrixWorld(true)
  const at = vm.localToWorld(new THREE.Vector3(e[0], e[1], e[2]))
  const rx = Math.cos(P.yaw)
  const rz = -Math.sin(P.yaw)
  const kv = 2.2 + Math.random() * 1.4
  fx.chip(at.x, at.y, at.z, rx * kv + (Math.random() - 0.5), 3.2, rz * kv + (Math.random() - 0.5), shell ? 0xd33a2a : 0xd9a441, shell ? 0.035 : 0.02, shell ? 0.035 : 0.02, shell ? 0.085 : 0.05, 1.6)
}

function hurtEnemy(e, dmg, head, at, byAlly = false) {
  if (e.dead) return
  e.hp -= dmg
  e.flash = 1
  for (let i = 0; i < 5; i++) fx.chip(at.x, at.y, at.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, 0xc23030, 0.06, 0.06, 0.06, 0.5)
  if (e.hp <= 0) {
    e.dead = true
    e.deadT = 0
    kills++
    const gain = e.def.score + (head ? 50 : 0)
    if (byAlly) { score += Math.round(gain * 0.5) } else {
      score += gain
      sfx.kill()
      toastSmall(`+${gain}${head ? '  헤드샷!' : ''}`)
    }
    if (e.type === 'boss') toastMsg('흑철 대장 격파!', '남은 부하들을 정리하세요', 3)
    if (Math.random() < 0.28) dropPickup(e.x, e.z)
  } else if (!byAlly) sfx.hit(head)
}

// ---------- 아군 (AI 팀원 2명) + 자동 난이도 보정 ----------
// 팀원은 가까운 적을 알아서 쏘고, 적이 없으면 플레이어 곁을 따라다닌다. 쓰러지면 잠시 뒤 되살아난다.
// 자동 보정(assist 0~1): 죽거나 체력이 위험하면 올라가 → 팀원이 세지고·빨리 부활하고·적이 덜 정확하고·적 수가 줄어든다.
// 잘 버티면 서서히 내려간다. 값은 브라우저에 저장된다.
const ASSIST_KEY = 'fps-assist-v1'
let assist = 0.35
try { const v = parseFloat(localStorage.getItem(ASSIST_KEY)); if (Number.isFinite(v)) assist = clamp(v, 0.1, 1) } catch { /* noop */ }
function saveAssist() { try { localStorage.setItem(ASSIST_KEY, assist.toFixed(3)) } catch { /* noop */ } }
// 지금 순간의 보정치: 체력이 40% 아래면 잠시 더 도와준다
const assistNow = () => clamp(assist + (P.health / P.maxHealth < 0.4 ? 0.15 : 0), 0, 1)
function adjustAssist(hpFrac) {
  assist = clamp(assist + (hpFrac < 0.5 ? 0.05 : hpFrac > 0.8 ? -0.04 : 0), 0.1, 1)
  saveAssist()
}
let allies = []
const allyEnv = { px: 0, pz: 0, py: 0, colliders, others: [], shoot(a) { allyShoot(a) }, melee() {} }
const allyHp = () => Math.round(160 * (1 + 0.6 * assistNow()))
const allyMarkGeo = new THREE.OctahedronGeometry(0.1)
function makeAlly(i) {
  const e = makeEnemy(i === 0 ? 'ally' : 'ally2')
  e.def = { ...e.def } // 따라다닐 땐 가까이, 싸울 땐 거리 유지: 능력치를 개별로 조정
  e.ally = true
  e.name = e.def.name
  e.maxHp = e.hp = allyHp()
  e.respT = 0
  e.tgtE = null
  const mark = new THREE.Mesh(allyMarkGeo, new THREE.MeshBasicMaterial({ color: i === 0 ? 0x66b8ff : 0x5fe6d8 }))
  mark.position.y = 2.15
  mark.scale.set(1, 1.5, 1)
  e.group.add(mark)
  e.mark = mark
  scene.add(e.group)
  return e
}
function placeNearPlayer(a, i) {
  for (let k = 0; k < 20; k++) {
    const side = i === 0 ? -1 : 1
    const off = 2 + k * 0.5
    const x = P.x + Math.cos(P.yaw) * side * off + Math.sin(P.yaw) * 1.5
    const z = P.z - Math.sin(P.yaw) * side * off + Math.cos(P.yaw) * 1.5
    const p = { x, z }
    resolveXZ(colliders, p, 0.45, 0, 1.8)
    if (Math.hypot(p.x - x, p.z - z) < 0.01) { setEnemyPos(a, x, z); return }
  }
  setEnemyPos(a, P.x + 2 * (i ? 1 : -1), P.z + 2)
}
function resetAllies() {
  for (const a of allies) scene.remove(a.group)
  allies = [makeAlly(0), makeAlly(1)]
  allies.forEach((a, i) => placeNearPlayer(a, i))
}
function reviveAlly(a, i) {
  a.dead = false; a.deadT = 0
  a.maxHp = a.hp = allyHp()
  a.group.rotation.x = 0
  a.group.position.y = 0
  for (const m of a.mats.concat(a.glows || [])) { m.transparent = false; m.opacity = 1 }
  placeNearPlayer(a, i)
  a.flash = 1
  toastSmall(`${a.name} 합류!`)
}
function reviveAlliesFull() {
  allies.forEach((a, i) => { if (a.dead) reviveAlly(a, i); else { a.maxHp = allyHp(); a.hp = a.maxHp } })
}
function hurtAlly(a, d) {
  if (a.dead) return
  a.hp -= d
  a.flash = 1
  if (a.hp <= 0) {
    a.dead = true
    a.deadT = 0
    a.respT = 14 - 8 * assistNow() // 도움이 클수록 빨리 돌아온다
    toastSmall(`${a.name} 쓰러짐 — ${Math.ceil(a.respT)}초 뒤 복귀`)
  }
}
function enemyShootAlly(e, a) {
  if (a.dead) return
  const def = e.def
  const ex = e.x, ey = 1.45 * def.scale, ez = e.z
  const dx = a.x - ex, dy = 1.15 - ey, dz = a.z - ez
  const L = Math.hypot(dx, dy, dz) || 1
  const blockT = rayWorld(colliders, ex, ey, ez, dx / L, dy / L, dz / L, L)
  const blocked = blockT < L - 0.35
  const hit = !blocked && Math.random() < clamp(def.acc * (1.05 - L / 55) * 0.8, 0.08, 0.8)
  markShot(e)
  const origin = muzzleOf(e, new THREE.Vector3())
  const end = blocked ? new THREE.Vector3(ex + (dx / L) * blockT, ey + (dy / L) * blockT, ez + (dz / L) * blockT) : new THREE.Vector3(a.x + (Math.random() - 0.5) * 0.6, 1.15, a.z + (Math.random() - 0.5) * 0.6)
  tracer(origin, end, 0xff7a4a, 0.09)
  const dp = Math.hypot(P.x - ex, P.z - ez)
  sfx.enemyShot(clamp(0.5 - dp / 70, 0.05, 0.4))
  if (hit) hurtAlly(a, def.dmg)
}
function allyShoot(a) {
  const t = a.tgtE
  if (!t || t.dead) return
  const ex = a.x, ey = 1.45, ez = a.z
  const dx = t.x - ex, dy = 1.2 * t.def.scale - ey, dz = t.z - ez
  const L = Math.hypot(dx, dy, dz) || 1
  const blockT = rayWorld(colliders, ex, ey, ez, dx / L, dy / L, dz / L, L)
  const blocked = blockT < L - 0.35
  const k = assistNow()
  const hit = !blocked && Math.random() < clamp(a.def.acc * (1.05 - L / 60) * (1 + 0.3 * k), 0.1, 0.92)
  markShot(a)
  const origin = muzzleOf(a, new THREE.Vector3())
  const end = blocked ? new THREE.Vector3(ex + (dx / L) * blockT, ey + (dy / L) * blockT, ez + (dz / L) * blockT) : new THREE.Vector3(t.x + (Math.random() - 0.5) * 0.5, 1.2 * t.def.scale, t.z + (Math.random() - 0.5) * 0.5)
  tracer(origin, end, 0x6ab0ff, 0.08)
  const dp = Math.hypot(P.x - ex, P.z - ez)
  sfx.enemyShot(clamp(0.45 - dp / 80, 0.04, 0.3))
  if (hit) hurtEnemy(t, a.def.dmg * (1 + 0.8 * k), false, end, true)
}
function updateAllies(dt) {
  const alive = enemies.filter((e) => !e.dead)
  allyEnv.others = allies.concat(alive)
  allies.forEach((a, i) => {
    if (a.dead) {
      updateEnemy(a, dt, allyEnv) // 쓰러지는 모션
      a.respT -= dt
      if (a.respT <= 0) reviveAlly(a, i)
      return
    }
    a.mark.rotation.y += dt * 2
    a.mark.position.y = 2.15 + Math.sin(t * 3 + i) * 0.05
    a.hp = Math.min(a.maxHp, a.hp + dt * 1.2) // 천천히 회복
    // 가장 가까운 적을 목표로
    let best = null, bd = 1e9
    for (const e of alive) { const d = Math.hypot(e.x - a.x, e.z - a.z); if (d < bd) { bd = d; best = e } }
    const farFromPlayer = Math.hypot(a.x - P.x, a.z - P.z) > 28
    a.tgtE = best && bd < 55 && !farFromPlayer ? best : null
    if (a.tgtE) {
      allyEnv.px = best.x; allyEnv.pz = best.z; allyEnv.py = 1.2 * best.def.scale + 0.35
      a.def.keep = best.def.melee ? 16 : 13 // 돌격병은 멀리서 먼저 쏜다
    } else {
      // 플레이어 곁(좌우 뒤쪽)으로 모인다
      const side = i === 0 ? -1 : 1
      allyEnv.px = P.x + Math.cos(P.yaw) * side * 3 + Math.sin(P.yaw) * 3
      allyEnv.pz = P.z - Math.sin(P.yaw) * side * 3 + Math.cos(P.yaw) * 3
      allyEnv.py = 1.5
      a.def.keep = 1.5
    }
    updateEnemy(a, dt, allyEnv)
  })
}
function updateAlliesHUD() {
  const el = $('allies')
  const lv = assist < 0.25 ? '낮음' : assist < 0.55 ? '보통' : assist < 0.8 ? '높음' : '최대'
  const key = allies.map((a) => `${a.dead ? Math.ceil(a.respT) : 'ok'}${Math.round((a.hp / a.maxHp) * 20)}`).join('|') + lv
  if (updateAlliesHUD.key === key) return
  updateAlliesHUD.key = key
  el.innerHTML = allies.map((a, i) => `<div class="row"><span style="color:${i ? '#5fe6d8' : '#66b8ff'}">◆ ${a.name}</span> ${a.dead ? `<small>복귀 ${Math.ceil(a.respT)}초</small>` : ''}<div class="bar"><i style="width:${a.dead ? 0 : Math.round((a.hp / a.maxHp) * 100)}%"></i></div></div>`).join('') + `<small>🛡 자동 보정: ${lv}</small>`
}

// ---------- 근접 칼 ----------
// V 키 / 마우스 우클릭: 칼 휘두르기. 적이 바로 앞(1.7m 이내)에 붙어 있을 때는 좌클릭도 칼로 벤다.
const MELEE_RANGE = 2.5 // 칼이 닿는 거리 (적 몸통 반경 포함 전 기준)
const MELEE_AUTO = 1.7 // 이 거리 안에 적이 있으면 좌클릭이 칼 공격으로 바뀐다
const MELEE_DMG = 58
const MELEE_TIME = 0.44
function meleeTarget(range, minDot) {
  const fx0 = -Math.sin(P.yaw), fz0 = -Math.cos(P.yaw)
  const oy = P.y + eyeH()
  let best = null
  let bd = 1e9
  for (const e of enemies) {
    if (e.dead) continue
    const dx = e.x - P.x, dz = e.z - P.z
    const d = Math.hypot(dx, dz) - e.hitR
    if (d > range) continue
    const dot = d <= 0.2 ? 1 : (dx * fx0 + dz * fz0) / Math.hypot(dx, dz)
    if (dot < minDot) continue
    // 벽 너머는 못 벤다 (가슴 높이로 확인)
    const ty = 1.15 * e.def.scale - oy
    const L = Math.hypot(dx, ty, dz) || 1
    if (rayWorld(colliders, P.x, oy, P.z, dx / L, ty / L, dz / L, L) < L - 0.3) continue
    if (d < bd) { bd = d; best = e }
  }
  return best
}
function melee() {
  if (state !== 'playing' || P.meleeCd > 0 || P.meleeT > 0 || P.swapT > 0.16) return
  P.scoped = false
  gAiming = false
  hideTrajectory()
  P.meleeT = MELEE_TIME
  P.meleeCd = MELEE_TIME + 0.12
  P.meleeHit = false
  P.reloadT = 0 // 재장전 중이었다면 취소하고 칼부터
  P.magDropped = true
  sfx.knife()
}
function meleeStrike() {
  P.meleeHit = true
  const hitAny = []
  const fx0 = -Math.sin(P.yaw), fz0 = -Math.cos(P.yaw)
  const oy = P.y + eyeH()
  for (const e of enemies) {
    if (e.dead) continue
    const dx = e.x - P.x, dz = e.z - P.z
    const d = Math.hypot(dx, dz) - e.hitR
    if (d > MELEE_RANGE) continue
    const dot = d <= 0.2 ? 1 : (dx * fx0 + dz * fz0) / Math.hypot(dx, dz)
    if (dot < 0.5) continue // 정면 ±60° 부채꼴
    const ty = 1.15 * e.def.scale - oy
    const L = Math.hypot(dx, ty, dz) || 1
    if (rayWorld(colliders, P.x, oy, P.z, dx / L, ty / L, dz / L, L) < L - 0.3) continue
    hitAny.push(e)
  }
  if (!hitAny.length) return
  for (const e of hitAny) {
    const at = new THREE.Vector3(e.x, 1.2 * e.def.scale, e.z)
    const wasAlive = !e.dead
    hurtEnemy(e, MELEE_DMG * CH().knife, false, at)
    // 베인 방향으로 살짝 밀려난다 (중무장은 버틴다)
    if (!e.dead && e.type !== 'heavy') { const l = Math.hypot(e.x - P.x, e.z - P.z) || 1; setEnemyPos(e, e.x + ((e.x - P.x) / l) * 0.45, e.z + ((e.z - P.z) / l) * 0.45) }
    for (let i = 0; i < 6; i++) fx.chip(at.x, at.y, at.z, (Math.random() - 0.5) * 3 + fx0 * 2, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3 + fz0 * 2, 0xc23030, 0.05, 0.05, 0.05, 0.5)
    if (wasAlive) P.hits++
  }
  sfx.stab()
  hitMarker(false)
  P.shake = Math.max(P.shake, 0.18)
}

// ---------- 수류탄 ----------
// G를 누르고 있으면 던질 궤적이 보이고, 떼면 던진다. 바닥·벽·상자에 튕기다가 2.4초 뒤 폭발한다.
const GREN_MAX = 5
const GREN_FUSE = 2.4
const GREN_R = 7.5 // 폭발 반경
let gAiming = false
const grenades = []
const blasts = []
const gGeo = new THREE.SphereGeometry(0.1, 12, 10)
const gMat = new THREE.MeshLambertMaterial({ color: 0x4d5f33 })
const gLeverMat = new THREE.MeshLambertMaterial({ color: 0x8a8f8a })
const blastLight = new THREE.PointLight(0xffa040, 0, 26)
scene.add(blastLight)
let blastLightT = 0
function makeGrenadeMesh() {
  const g = new THREE.Group()
  g.add(new THREE.Mesh(gGeo, gMat))
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.05, 8), gLeverMat)
  top.position.y = 0.11
  g.add(top)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12), gLeverMat)
  ring.position.set(0.05, 0.13, 0)
  g.add(ring)
  return g
}
function throwVector(out) {
  const cp = Math.cos(P.pitch + 0.17), sp = Math.sin(P.pitch + 0.17) // 살짝 위로 던진다
  out.set(-Math.sin(P.yaw) * cp, sp, -Math.cos(P.yaw) * cp)
  return out
}
// 한 걸음 진행. 바닥/상자/벽에 닿으면 튕긴다. 튕겼으면 충격 속도를 돌려준다.
function stepGrenade(g, dt) {
  const R = 0.1
  g.vy -= 22 * dt
  g.x += g.vx * dt
  g.y += g.vy * dt
  g.z += g.vz * dt
  let impact = 0
  // 상자·벽 (박스 안으로 파고들면 가장 얕게 파고든 면으로 밀어내며 반사)
  for (const b of colliders) {
    if (g.x + R <= b.minX || g.x - R >= b.maxX || g.z + R <= b.minZ || g.z - R >= b.maxZ || g.y + R <= b.minY || g.y - R >= b.maxY) continue
    const pen = [g.x + R - b.minX, b.maxX - (g.x - R), g.y + R - b.minY, b.maxY - (g.y - R), g.z + R - b.minZ, b.maxZ - (g.z - R)]
    let k = 0
    for (let i = 1; i < 6; i++) if (pen[i] < pen[k]) k = i
    const e = 0.45
    if (k === 0) { g.x = b.minX - R; impact = Math.max(impact, Math.abs(g.vx)); g.vx = -Math.abs(g.vx) * e; g.vz *= 0.8 }
    else if (k === 1) { g.x = b.maxX + R; impact = Math.max(impact, Math.abs(g.vx)); g.vx = Math.abs(g.vx) * e; g.vz *= 0.8 }
    else if (k === 2) { g.y = b.minY - R; impact = Math.max(impact, Math.abs(g.vy)); g.vy = -Math.abs(g.vy) * e }
    else if (k === 3) { g.y = b.maxY + R; impact = Math.max(impact, Math.abs(g.vy)); g.vy = Math.abs(g.vy) * e; g.vx *= 0.82; g.vz *= 0.82 }
    else if (k === 4) { g.z = b.minZ - R; impact = Math.max(impact, Math.abs(g.vz)); g.vz = -Math.abs(g.vz) * e; g.vx *= 0.8 }
    else { g.z = b.maxZ + R; impact = Math.max(impact, Math.abs(g.vz)); g.vz = Math.abs(g.vz) * e; g.vx *= 0.8 }
  }
  // 바닥
  if (g.y < R) {
    g.y = R
    impact = Math.max(impact, Math.abs(g.vy))
    g.vy = Math.abs(g.vy) < 1.4 ? 0 : -g.vy * 0.42
    g.vx *= 0.78
    g.vz *= 0.78
  }
  if (g.y <= R + 0.01 && g.vy === 0) { const f = Math.max(0, 1 - 3.2 * dt); g.vx *= f; g.vz *= f }
  return impact
}
function throwGrenade() {
  if (state !== 'playing' || P.grenades <= 0 || P.throwCd > 0 || P.swapT > 0) return
  P.grenades--
  P.throwCd = 0.9
  P.throwAnim = 0.4
  sfx.throwG()
  const d = throwVector(new THREE.Vector3())
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw)
  const mesh = makeGrenadeMesh()
  scene.add(mesh)
  grenades.push({
    mesh, x: P.x + d.x * 0.6 + rx * 0.2, y: P.y + eyeH() - 0.12 + d.y * 0.6, z: P.z + d.z * 0.6 + rz * 0.2,
    vx: d.x * 17 + P.vx * 0.6, vy: d.y * 17 + 1.2, vz: d.z * 17 + P.vz * 0.6,
    fuse: GREN_FUSE, spin: Math.random() * 6, bounceCd: 0, beepT: 0,
  })
}
// 궤적 미리보기
const trajGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, () => new THREE.Vector3()))
const trajLine = new THREE.Line(trajGeo, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, depthWrite: false }))
trajLine.frustumCulled = false
trajLine.visible = false
scene.add(trajLine)
const trajMark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.65, 24), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }))
trajMark.rotation.x = -Math.PI / 2
trajMark.visible = false
scene.add(trajMark)
function hideTrajectory() { trajLine.visible = false; trajMark.visible = false }
function updateTrajectory() {
  if (!gAiming || state !== 'playing' || P.grenades <= 0) { hideTrajectory(); return }
  const d = throwVector(new THREE.Vector3())
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw)
  const g = { x: P.x + d.x * 0.6 + rx * 0.2, y: P.y + eyeH() - 0.12 + d.y * 0.6, z: P.z + d.z * 0.6 + rz * 0.2, vx: d.x * 17 + P.vx * 0.6, vy: d.y * 17 + 1.2, vz: d.z * 17 + P.vz * 0.6 }
  const a = trajGeo.attributes.position
  let n = 0
  let landed = false
  for (let i = 0; i < 40; i++) {
    a.setXYZ(i, g.x, g.y, g.z)
    n = i
    if (landed) continue
    if (stepGrenade(g, 1 / 24) > 2) landed = true
  }
  a.needsUpdate = true
  trajGeo.setDrawRange(0, n + 1)
  trajLine.visible = true
  trajMark.position.set(g.x, 0.04, g.z)
  trajMark.visible = true
}
function explodeGrenade(g) {
  scene.remove(g.mesh)
  const cx = g.x, cy = Math.max(0.3, g.y), cz = g.z
  const eye = { x: P.x, y: P.y + eyeH() - 0.2, z: P.z }
  const pd = Math.hypot(eye.x - cx, eye.y - cy, eye.z - cz)
  sfx.boom(clamp(1.15 - pd / 55, 0.35, 1))
  // 불꽃 · 연기 · 파편
  for (let i = 0; i < 9; i++) fx.puffAt(cx + (Math.random() - 0.5) * 1.4, cy + Math.random() * 0.8, cz + (Math.random() - 0.5) * 1.4, 'fire')
  for (let i = 0; i < 12; i++) fx.puffAt(cx + (Math.random() - 0.5) * 2, cy + Math.random() * 1.2, cz + (Math.random() - 0.5) * 2, 'smoke')
  for (let i = 0; i < 38; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = 5 + Math.random() * 11
    fx.chip(cx, cy, cz, Math.cos(a) * sp, 3 + Math.random() * 9, Math.sin(a) * sp, i % 3 === 0 ? 0xffa030 : i % 3 === 1 ? 0x4a4a4f : 0x8a7a5a, 0.09, 0.09, 0.09, 0.9 + Math.random() * 0.5)
  }
  // 충격파 구
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd07a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }))
  flash.position.set(cx, cy, cz)
  scene.add(flash)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(cx, 0.06, cz)
  scene.add(ring)
  blasts.push({ flash, ring, life: 0.5, max: 0.5 })
  blastLight.position.set(cx, cy + 0.5, cz)
  blastLight.intensity = 16
  blastLightT = 0.35
  // 적 피해: 거리에 따라 줄어들고, 엄폐물이 막으면 크게 줄어든다
  const k0 = kills
  for (const e of enemies) {
    if (e.dead) continue
    const ey = 1.0 * e.def.scale
    const dx = e.x - cx, dy = ey - cy, dz = e.z - cz
    const d = Math.hypot(dx, dy, dz)
    if (d > GREN_R) continue
    const blocked = d > 0.6 && rayWorld(colliders, cx, cy, cz, dx / d, dy / d, dz / d, d) < d - 0.5
    const dmg = (25 + 175 * Math.pow(1 - d / GREN_R, 1.3)) * (blocked ? 0.35 : 1)
    hurtEnemy(e, dmg, false, { x: e.x, y: ey, z: e.z })
    // 폭풍에 밀려난다
    if (!e.dead) { e.x += (dx / (d || 1)) * 0.9; e.z += (dz / (d || 1)) * 0.9 }
  }
  const n = kills - k0
  if (n >= 2) { const bonus = n * 50; score += bonus; toastMsg(`수류탄 ${n}킬!`, `연속 처치 보너스 +${bonus}`, 1.6) }
  else if (n === 1) toastSmall('수류탄 처치!')
  // 내 피해: 가까울수록 크다 (자폭 주의)
  if (pd < 6.5 && state === 'playing') {
    const blocked = rayWorld(colliders, cx, cy, cz, (eye.x - cx) / pd, (eye.y - cy) / pd, (eye.z - cz) / pd, pd) < pd - 0.5
    const dmg = (12 + 78 * Math.pow(1 - pd / 6.5, 1.2)) * (blocked ? 0.35 : 1)
    if (dmg > 1) { damagePlayer(dmg, cx, cz); toastSmall('수류탄 피해!') }
  }
  P.shake = Math.max(P.shake, clamp(1.1 - pd / 22, 0, 1))
}
function updateGrenades(dt) {
  P.throwCd = Math.max(0, P.throwCd - dt)
  P.throwAnim = Math.max(0, P.throwAnim - dt)
  for (const g of grenades) {
    const sub = 3
    for (let i = 0; i < sub; i++) {
      const imp = stepGrenade(g, dt / sub)
      if (imp > 2 && g.bounceCd <= 0) { sfx.bounceG(clamp(imp / 12, 0.3, 1) * clamp(1.1 - Math.hypot(g.x - P.x, g.z - P.z) / 45, 0.2, 1)); g.bounceCd = 0.12 }
    }
    g.bounceCd -= dt
    g.fuse -= dt
    g.spin += dt * (Math.hypot(g.vx, g.vz) + 2)
    g.mesh.position.set(g.x, g.y, g.z)
    g.mesh.rotation.set(g.spin, g.spin * 0.7, 0)
    // 터지기 직전엔 삑삑 소리
    g.beepT -= dt
    if (g.fuse < 0.9 && g.beepT <= 0) { g.beepT = 0.18; sfx.beep() }
    if (g.fuse <= 0) g.dead = true
  }
  for (const g of grenades) if (g.dead) explodeGrenade(g)
  for (let i = grenades.length - 1; i >= 0; i--) if (grenades[i].dead) grenades.splice(i, 1)
}
function updateBlasts(dt) {
  for (let i = blasts.length - 1; i >= 0; i--) {
    const b = blasts[i]
    b.life -= dt
    const k = 1 - Math.max(0, b.life) / b.max
    b.flash.scale.setScalar(0.6 + k * 4.2)
    b.flash.material.opacity = 0.9 * (1 - k)
    b.ring.scale.setScalar(1 + k * 8)
    b.ring.material.opacity = 0.8 * (1 - k)
    if (b.life <= 0) { scene.remove(b.flash); scene.remove(b.ring); b.flash.geometry.dispose(); b.ring.geometry.dispose(); blasts.splice(i, 1) }
  }
  if (blastLightT > 0) { blastLightT -= dt; blastLight.intensity = Math.max(0, (blastLightT / 0.35) * 16) }
  P.shake = Math.max(0, P.shake - dt * 1.6)
}
function clearGrenades() {
  for (const g of grenades) scene.remove(g.mesh)
  grenades.length = 0
  for (const b of blasts) { scene.remove(b.flash); scene.remove(b.ring) }
  blasts.length = 0
  blastLight.intensity = 0
  hideTrajectory()
  gAiming = false
}

// ---------- 픽업 ----------
function dropPickup(x, z) {
  const r0 = Math.random()
  const type = r0 < 0.42 ? 'health' : r0 < 0.82 ? 'ammo' : 'gren'
  const g = new THREE.Group()
  const mk = (w, h, d, c, px = 0, py = 0, pz = 0, em = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: em })); m.position.set(px, py, pz); g.add(m) }
  if (type === 'gren') { mk(0.3, 0.3, 0.3, 0x4d5f33, 0, 0, 0, 0.25); mk(0.12, 0.1, 0.12, 0x9aa09a, 0, 0.19, 0, 0.3); mk(0.34, 0.06, 0.34, 0xff8a2a, 0, 0, 0, 0.9) } else if (type === 'health') { mk(0.5, 0.5, 0.5, 0xf2f2f2, 0, 0, 0, 0.15); mk(0.34, 0.1, 0.52, 0xe03a3a, 0, 0, 0, 0.6); mk(0.1, 0.34, 0.52, 0xe03a3a, 0, 0, 0, 0.6) } else { mk(0.5, 0.34, 0.34, 0x6a5a2a, 0, 0, 0, 0.1); mk(0.1, 0.36, 0.36, 0xffd23f, -0.12, 0, 0, 0.7); mk(0.1, 0.36, 0.36, 0xffd23f, 0.12, 0, 0, 0.7) }
  g.position.set(x, 0.6, z)
  scene.add(g)
  pickups.push({ type, g, life: 25, x, z, ph: Math.random() * 6 })
}
function updatePickups(dt) {
  for (const p of pickups) {
    p.life -= dt
    p.ph += dt * 3
    p.g.rotation.y += dt * 1.8
    p.g.position.y = 0.6 + Math.sin(p.ph) * 0.12
    if (Math.hypot(p.x - P.x, p.z - P.z) < 1.5 && Math.abs(P.y - 0) < 3) {
      if (p.type === 'gren') {
        if (P.grenades >= GREN_MAX) continue
        P.grenades++
        toastSmall('수류탄 +1')
      } else if (p.type === 'health') {
        if (P.health >= P.maxHealth) continue
        P.health = Math.min(P.maxHealth, P.health + 30)
        toastSmall('체력 +30')
      } else {
        WEAPONS.forEach((w, i) => { P.ammo[i].reserve = Math.min(w.reserveMax, P.ammo[i].reserve + Math.ceil(w.reserveMax * 0.25)) })
        toastSmall('탄약 보급')
      }
      sfx.pickup()
      p.life = 0
    }
  }
  pickups = pickups.filter((p) => { if (p.life <= 0) { scene.remove(p.g); return false } return true })
}

// ---------- 적 / 웨이브 ----------
const enemyEnv = {
  px: 0, pz: 0, py: 0, colliders, others: enemies,
  shoot(e) {
    if (e.tgtAlly) return enemyShootAlly(e, e.tgtAlly)
    const def = e.def
    const ex = e.x
    const ey = 1.45 * def.scale
    const ez = e.z
    const dx = P.x - ex
    const chestY = P.y + 1.2 - 0.62 * P.crouch // 숙이면 맞출 부위가 낮아진다
    const dy = chestY - ey
    const dz = P.z - ez
    const L = Math.hypot(dx, dy, dz)
    const moving = Math.hypot(P.vx, P.vz) > 2.5
    // 엄폐물이 가로막고 있으면 총알은 엄폐물에 맞는다
    const blockT = rayWorld(colliders, ex, ey, ez, dx / L, dy / L, dz / L, L)
    const blocked = blockT < L - 0.35
    const pHit = clamp(def.acc * (1.05 - L / 55) * (moving ? 0.8 : 1) * (1 - 0.2 * P.crouch) * (1 - 0.25 * assistNow()), 0.08, 0.85)
    const hit = !blocked && Math.random() < pHit
    const off = hit ? 0 : 1.2
    markShot(e)
    const origin = muzzleOf(e, new THREE.Vector3())
    let end
    if (blocked) {
      end = new THREE.Vector3(ex + (dx / L) * blockT, ey + (dy / L) * blockT, ez + (dz / L) * blockT)
      for (let i = 0; i < 3; i++) fx.chip(end.x, end.y, end.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, 0xffd27a, 0.07, 0.07, 0.07, 0.35)
    } else end = new THREE.Vector3(P.x + (Math.random() - 0.5) * off * 2, chestY + (Math.random() - 0.5) * off, P.z + (Math.random() - 0.5) * off * 2)
    tracer(origin, end, 0xff7a4a, 0.09)
    sfx.enemyShot(clamp(1 - L / 60, 0.2, 1))
    if (hit) damagePlayer(def.dmg, e.x, e.z)
  },
  melee(e) {
    if (e.tgtAlly) { if (Math.hypot(e.tgtAlly.x - e.x, e.tgtAlly.z - e.z) < 2.4) hurtAlly(e.tgtAlly, e.def.dmg * 1.2); return }
    if (Math.hypot(P.x - e.x, P.z - e.z) < 2.4) damagePlayer(e.def.dmg, e.x, e.z)
  },
}
function randSpawn() {
  if (stage.spawns) {
    // 스테이지가 정해 둔 출현 지점 중 플레이어에게서 먼 곳 (조금씩 흩어서)
    const far = stage.spawns.filter(([x, z]) => Math.hypot(x - P.x, z - P.z) > 20)
    const pool = far.length ? far : stage.spawns
    for (let i = 0; i < 30; i++) {
      const [bx, bz] = pool[Math.floor(Math.random() * pool.length)]
      const x = bx + (Math.random() - 0.5) * 4
      const z = bz + (Math.random() - 0.5) * 4
      const p = { x, z }
      resolveXZ(colliders, p, 0.6, 0, 1.8)
      if (Math.hypot(p.x - x, p.z - z) > 0.01) continue
      return p
    }
    return { x: pool[0][0], z: pool[0][1] }
  }
  for (let i = 0; i < 40; i++) {
    const side = Math.floor(Math.random() * 4)
    const a = (Math.random() * 2 - 1) * (HALF - 4)
    const m = HALF - 3
    const x = side === 0 ? -m : side === 1 ? m : a
    const z = side === 2 ? -m : side === 3 ? m : a
    if (Math.hypot(x - P.x, z - P.z) < 24) continue
    const p = { x, z }
    resolveXZ(colliders, p, 0.6, 0, 1.8)
    if (Math.hypot(p.x - x, p.z - z) > 0.01) continue
    return p
  }
  return { x: HALF - 4, z: -(HALF - 4) }
}
function spawnEnemy(type, x, z) {
  const e = makeEnemy(type)
  if (type === 'boss') { e.maxHp = e.hp = Math.round(e.def.hp * (1 - 0.35 * assist)); bossRef = e }
  if (x === undefined) { const p = randSpawn(); x = p.x; z = p.z }
  setEnemyPos(e, x, z)
  e.yaw = Math.atan2(P.x - x, P.z - z)
  scene.add(e.group)
  enemies.push(e)
  return e
}
let bossRef = null
function startWave(n) {
  wave = n
  if (mode === 'story') {
    const m = mission()
    const W = m.waves[n - 1]
    queue = []
    const k = 1 - 0.18 * assist
    for (const type of ['grunt', 'runner', 'heavy']) for (let i = 0; i < Math.max(W[type] ? 1 : 0, Math.round((W[type] || 0) * k)); i++) queue.push(type)
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]] }
    if (W.boss) queue.splice(Math.min(2, queue.length), 0, 'boss')
    spawnT = 1.5
    breakT = 0
    const rd = m.radio[n]
    toastMsg(`${m.title.split(' — ')[0]} · ${n}/${m.waves.length}`, rd ? `${SPEAKERS[rd[0]].icon} ${SPEAKERS[rd[0]].name}: ${nameIn(rd[1])}` : `${queue.length}명의 적`, rd ? 5 : 2.4)
    sfx.wave()
    return
  }
  const total = Math.max(4, Math.round(Math.min(40, 5 + n * 3) * (1 - 0.18 * assist)))
  queue = []
  for (let i = 0; i < total; i++) {
    let type = 'grunt'
    if (n >= 2 && Math.random() < Math.min(0.4, 0.12 + n * 0.04)) type = 'runner'
    queue.push(type)
  }
  const heavies = n >= 3 ? Math.floor(n / 3) : 0
  for (let i = 0; i < heavies; i++) queue.splice(Math.floor(Math.random() * queue.length), 0, 'heavy')
  spawnT = 1.5
  breakT = 0
  toastMsg(`WAVE ${n}`, `${queue.length}명의 적이 몰려옵니다`, 2.4)
  sfx.wave()
}
function updateWaves(dt) {
  const alive = enemies.filter((e) => !e.dead).length
  if (queue.length === 0 && alive === 0) {
    if (mode === 'story' && wave >= mission().waves.length && breakT <= 0) { missionClear(); return }
    if (breakT <= 0) {
      const bonus = 200 + wave * 50
      score += bonus
      adjustAssist(P.health / P.maxHealth)
      reviveAlliesFull()
      P.health = Math.min(P.maxHealth, P.health + 25)
      WEAPONS.forEach((w, i) => { P.ammo[i].reserve = Math.min(w.reserveMax, P.ammo[i].reserve + Math.ceil(w.reserveMax * 0.3)) })
      P.grenades = Math.min(GREN_MAX, P.grenades + 1)
      toastMsg(`웨이브 ${wave} 클리어!`, `보너스 +${bonus} · 체력/탄약/수류탄 보급`, 3)
      breakT = mode === 'story' ? 4.5 : 6
    } else {
      breakT -= dt
      if (breakT <= 0) startWave(wave + 1)
    }
    return
  }
  spawnT -= dt
  const maxAlive = Math.min(8 + wave, 15)
  if (queue.length && spawnT <= 0 && alive < maxAlive) {
    spawnEnemy(queue.shift())
    spawnT = Math.max(0.5, 1.4 - wave * 0.06)
  }
}

// ---------- 피격 / 사망 ----------
const dirEls = []
for (let i = 0; i < 4; i++) { const d = document.createElement('div'); d.className = 'dir'; $('dirs').appendChild(d); dirEls.push({ el: d, t: 0, a: 0 }) }
let vignT = 0
function damagePlayer(d, sx, sz) {
  if (state !== 'playing') return
  P.health -= d
  P.lastHurt = t
  vignT = Math.min(1, vignT + 0.35 + d * 0.02)
  sfx.hurt()
  const slot = dirEls.reduce((a, b) => (a.t < b.t ? a : b))
  slot.a = Math.atan2(sx - P.x, sz - P.z)
  slot.t = 1.2
  if (P.health <= 0) die()
}
function die() {
  P.scoped = false
  assist = clamp(assist + 0.15, 0, 1)
  saveAssist()
  P.health = 0
  state = 'dead'
  mouseDown = false
  sfx.death()
  if (document.pointerLockElement) document.exitPointerLock()
  const acc = P.shots ? Math.round((P.hits / P.shots) * 100) : 0
  if (mode === 'story') {
    $('stats').innerHTML = [['작전', mission().title], ['웨이브', `${wave} / ${mission().waves.length}`], ['처치', kills], ['명중률', `${acc}%`]].map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')
    $('newbest').textContent = '팀원이 더 강해졌어요(자동 보정). 다시 해 보세요!'
  } else {
    const isBest = score > best.score
    if (isBest) { best = { score, wave }; try { localStorage.setItem(BEST_KEY, JSON.stringify(best)) } catch { /* noop */ } }
    $('stats').innerHTML = [['장소', STAGE_LIST.find((x) => x.id === stage.id).name], ['도달 웨이브', wave], ['점수', score], ['처치', kills], ['명중률', `${acc}%`], ['헤드샷', P.heads], ['최고 점수', best.score]].map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')
    $('newbest').textContent = isBest ? '★ 새 최고 기록!' : ''
    $('best').textContent = `최고 기록: ${best.score}점 (웨이브 ${best.wave})`
  }
  setTimeout(() => { if (state === 'dead') showOverlay('ovDead') }, 900)
}
// 작전 성공: 대사 + 기록, 다음 작전 열기
function missionClear() {
  state = 'clear'
  mouseDown = false
  P.scoped = false
  gAiming = false
  hideTrajectory()
  if (document.pointerLockElement) document.exitPointerLock()
  if (missionIdx + 1 > storyDone) { storyDone = missionIdx + 1; try { localStorage.setItem(STORY_KEY, String(storyDone)) } catch { /* noop */ } }
  adjustAssist(P.health / P.maxHealth)
  sfx.wave()
  const m = mission()
  const last = missionIdx === MISSIONS.length - 1
  const acc = P.shots ? Math.round((P.hits / P.shots) * 100) : 0
  $('clearTitle').innerHTML = last ? '모든 작전 <em>완료!</em>' : '작전 <em>성공</em>'
  $('clearSub').textContent = m.title
  fillTalk($('clearTalk'), m.outro)
  $('clearStats').innerHTML = [['처치', kills], ['점수', score], ['명중률', `${acc}%`], ['헤드샷', P.heads]].map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')
  $('btnNext').textContent = last ? '작전 목록' : '다음 작전 ▶'
  setTimeout(() => showOverlay('ovClear'), 600)
}

// ---------- 게임 시작 ----------
function startGame(opts = {}) {
  mode = opts.mode || mode
  if (mode === 'story') { missionIdx = opts.mission ?? missionIdx; loadStage(mission().stage) } else loadStage(opts.stage || endlessStage)
  bossRef = null
  for (const e of enemies) scene.remove(e.group)
  for (const p of pickups) scene.remove(p.g)
  enemies.length = 0
  pickups = []
  clearGrenades()
  enemyEnv.others = enemies
  Object.assign(P, { x: stage.start.x, z: stage.start.z, y: 0, vy: 0, yaw: stage.start.yaw, pitch: 0, vx: 0, vz: 0, onGround: true, crouch: 0, shotT: 9, magDropped: true, pumpPending: false, health: CH().hp, maxHealth: CH().hp, weapon: CH().weapon, fireCd: 0, reloadT: 0, swapT: 0, bloom: 0, kick: 0, flashT: 0, wantWeapon: CH().weapon, shots: 0, hits: 0, heads: 0, grenades: CH().gren, throwCd: 0, throwAnim: 0, meleeT: 0, meleeCd: 0, meleeHit: true, shake: 0, scoped: false })
  P.ammo = WEAPONS.map((w) => ({ mag: w.mag, reserve: w.reserve0 + (w.scope ? CH().sniperAmmo || 0 : 0) }))
  vms.forEach((v, i) => { v.visible = i === P.weapon })
  resetAllies()
  score = 0
  kills = 0
  t = 0
  state = 'playing'
  started = true
  showOverlay(null)
  startWave(1)
}

// ---------- HUD ----------
const radar = $('radar')
const rg = radar.getContext('2d')
let hudT = 0
// 화면 글자·막대는 값이 바뀔 때만 고친다 (매 프레임 다시 쓰면 느린 컴퓨터에서 부담)
const elCache = {}
const el = (id) => elCache[id] || (elCache[id] = $(id))
function txt(id, v) { const e = el(id); v = String(v); if (e._t !== v) { e._t = v; e.textContent = v } }
function sty(id, k, v) { const e = el(id); const key = '_s' + k; if (e[key] !== v) { e[key] = v; e.style[k] = v } }
function toastMsg(a, b = '', dur = 2) { txt('toast', a); txt('sub', b); toastT = dur }
let smallT = 0
function toastSmall(m) { txt('sub', m); smallT = 1.0; if (toastT <= 0) txt('toast', '') }
function hitMarker(head) {
  const el = $('hitm')
  el.querySelector('svg').setAttribute('stroke', head ? '#ffd23f' : '#fff')
  el.classList.add('on')
  clearTimeout(hitMarker.tm)
  hitMarker.tm = setTimeout(() => el.classList.remove('on'), 90)
}
let radarT = 0
function updateHUD(dt) {
  hudT += dt
  const w = WEAPONS[P.weapon]
  const a = P.ammo[P.weapon]
  txt('wave', mode === 'story' ? `${mission().title.split(' — ')[0]} · ${wave}/${mission().waves.length}` : `WAVE ${wave}`)
  const bossOn = bossRef && !bossRef.dead && enemies.includes(bossRef)
  $('boss').classList.toggle('on', !!bossOn)
  if (bossOn) sty('bossbar', 'width', `${clamp(bossRef.hp / bossRef.maxHp, 0, 1) * 100}%`)
  txt('score', `점수 ${score}`)
  txt('kills', `처치 ${kills} · 남은 적 ${queue.length + enemies.filter((e) => !e.dead).length}`)
  txt('hpn', Math.max(0, Math.ceil(P.health)))
  const hp = clamp(P.health / P.maxHealth, 0, 1)
  sty('hpbar', 'width', `${hp * 100}%`)
  txt('weapon', (P.reloadT > 0 ? `${w.name} — 재장전 중…` : w.name) + (P.crouch > 0.5 ? '  · 숙임' : ''))
  txt('mag', a.mag)
  txt('res', a.reserve)
  txt('gren', `💣 수류탄 ×${P.grenades}  [G]   🔪 칼 [V]` + (w.scope ? (P.scoped ? '   🔭 줌 중 [우클릭/Z]' : '   🔭 스코프 [우클릭/Z]') : ''))
  sty('gren', 'opacity', P.grenades > 0 ? '0.95' : '0.4')
  updateAlliesHUD()
  // 조준선: 퍼짐에 따라 벌어진다
  const gap = 5 + (w.spread + P.bloom + (Math.hypot(P.vx, P.vz) > 1 ? 0.008 : 0)) * 900
  const c = $('cross').children
  c[0].style.left = `${-gap - 9}px`
  c[1].style.left = `${gap}px`
  c[2].style.top = `${-gap - 9}px`
  c[3].style.top = `${gap}px`
  // 피격 효과
  vignT = Math.max(0, vignT - dt * 0.9)
  sty('vign', 'opacity', String(vignT))
  sty('low', 'opacity', String(P.health < 35 && state === 'playing' ? 0.5 + Math.sin(t * 6) * 0.25 : 0))
  for (const d of dirEls) {
    d.t = Math.max(0, d.t - dt)
    d.el.style.opacity = String(Math.min(1, d.t * 1.2))
    d.el.style.transform = `rotate(${(d.a - P.yaw + Math.PI) * -1 + Math.PI}rad)`
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) { txt('toast', ''); if (smallT <= 0) txt('sub', '') } }
  if (smallT > 0) { smallT -= dt; if (smallT <= 0 && toastT <= 0) txt('sub', '') }
  // 레이더 (초당 20번이면 충분)
  radarT -= dt
  if (radarT > 0 && dt > 0) return
  radarT = 0.05
  rg.clearRect(0, 0, 130, 130)
  rg.save()
  rg.translate(65, 65)
  rg.strokeStyle = 'rgba(255,255,255,0.18)'
  rg.beginPath(); rg.arc(0, 0, 32, 0, 6.3); rg.stroke()
  for (const e of enemies) {
    if (e.dead) continue
    const dx = e.x - P.x
    const dz = e.z - P.z
    // 플레이어 정면이 위쪽 (-z 방향 · yaw 회전)
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw)
    const rx = dx * c - dz * s
    const rz = dx * s + dz * c
    const R = 60 / 45
    const px = rx * R
    const py = rz * R
    if (Math.hypot(px, py) > 60) continue
    rg.fillStyle = e.type === 'boss' ? '#ff3af0' : e.type === 'heavy' ? '#ff9a3a' : '#ff4b3b'
    rg.beginPath(); rg.arc(px, py, e.type === 'boss' ? 6 : e.type === 'heavy' ? 4.5 : 3, 0, 6.3); rg.fill()
  }
  for (const a of allies) {
    if (a.dead) continue
    const dx = a.x - P.x, dz = a.z - P.z
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw)
    const px = (dx * c - dz * s) * (60 / 45), py = (dx * s + dz * c) * (60 / 45)
    if (Math.hypot(px, py) > 60) continue
    rg.fillStyle = '#4aa8ff'
    rg.beginPath(); rg.arc(px, py, 3.6, 0, 6.3); rg.fill()
  }
  for (const p of pickups) {
    const dx = p.x - P.x
    const dz = p.z - P.z
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw)
    const px = (dx * c - dz * s) * (60 / 45)
    const py = (dx * s + dz * c) * (60 / 45)
    if (Math.hypot(px, py) > 60) continue
    rg.fillStyle = p.type === 'health' ? '#4be38d' : p.type === 'gren' ? '#ff8a2a' : '#ffd23f'
    rg.fillRect(px - 2, py - 2, 4, 4)
  }
  rg.fillStyle = '#7ee8ff'
  rg.beginPath(); rg.moveTo(0, -6); rg.lineTo(4, 4); rg.lineTo(-4, 4); rg.closePath(); rg.fill()
  rg.restore()
}

// ---------- 갱신 ----------
// 화질 자동 조절: 게임 중 2초 동안 평균이 40fps 아래면 해상도를 한 단계 낮춘다 (두 번 연속일 때만)
let qAcc = 0
let qN = 0
let qLow = 0
function setQuality(l, msg) {
  qLevel = Math.max(0, Math.min(QUALS.length - 1, l))
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALS[qLevel].pr))
  resize()
  try { localStorage.setItem(QUAL_KEY, String(qLevel)) } catch { /* noop */ }
  if (msg) toastMsg(`화질: ${QUALS[qLevel].name}`, msg, 1.6)
}
function autoQuality(raw) {
  if (state !== 'playing' || document.hidden) { qAcc = 0; qN = 0; return }
  qAcc += raw
  qN++
  if (qAcc < 2) return
  const fps = qN / qAcc
  qAcc = 0
  qN = 0
  if (fps < 40 && qLevel < QUALS.length - 1) {
    qLow++
    if (qLow >= 2) { qLow = 0; setQuality(qLevel + 1, '느려서 해상도를 낮췄어요 (Q 키로 바꿀 수 있어요)') }
  } else qLow = 0
}
let fpsAcc = 0
let fpsN = 0
function update(dt) {
  t += dt
  // 이동
  const fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0)
  const st = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)
  // 숙이기 (C 또는 Ctrl 누르고 있는 동안): 눈높이가 낮아지고 느려지지만, 낮은 엄폐물 뒤에서는 적에게 안 보인다
  const wantCrouch = keys.KeyC || keys.ControlLeft || keys.ControlRight ? 1 : 0
  P.crouch += (wantCrouch - P.crouch) * Math.min(1, dt * 12)
  if (Math.abs(P.crouch - wantCrouch) < 0.02) P.crouch = wantCrouch
  const sprint = (keys.ShiftLeft || keys.ShiftRight) && fw > 0 && P.reloadT <= 0.01 && !mouseDown && P.crouch < 0.2
  const speed = (sprint ? 9.2 : 6.0) * (1 - 0.5 * P.crouch) * CH().speed
  const sy = Math.sin(P.yaw)
  const cy = Math.cos(P.yaw)
  let wx = -sy * fw + cy * st
  let wz = -cy * fw - sy * st
  const wl = Math.hypot(wx, wz)
  if (wl > 0) { wx /= wl; wz /= wl }
  const accel = P.onGround ? 14 : 4
  P.vx += (wx * speed - P.vx) * Math.min(1, accel * dt)
  P.vz += (wz * speed - P.vz) * Math.min(1, accel * dt)
  P.x += P.vx * dt
  P.z += P.vz * dt
  const pos = { x: P.x, z: P.z }
  resolveXZ(colliders, pos, RADIUS, P.y, 1.8 - 0.7 * P.crouch, 0.45)
  P.x = pos.x
  P.z = pos.z
  // 점프 / 중력 / 상자 위
  const g = groundAt(colliders, P.x, P.z, RADIUS * 0.9, P.y, 0.45)
  if (P.onGround && P.y - g > 0.06) P.onGround = false
  if (P.onGround) {
    P.y = g
    P.vy = 0
    if (keys.Space && P.crouch < 0.3) { P.vy = 6.6; P.onGround = false; sfx.jump() }
  } else {
    P.vy -= 19 * dt
    P.y += P.vy * dt
    if (P.vy <= 0 && P.y <= g) { P.y = g; P.vy = 0; P.onGround = true; sfx.land() }
    if (P.y < g) P.y = g
  }
  // 발소리 대신 흔들림
  const moving = Math.hypot(P.vx, P.vz)
  if (P.onGround) P.bob += moving * dt * (sprint ? 1.5 : 1.2)
  // 무기
  P.fireCd = Math.max(0, P.fireCd - dt)
  P.shotT += dt
  if (P.pumpPending && P.shotT > 0.26) { P.pumpPending = false; ejectCasing(true) }
  P.bloom = Math.max(0, P.bloom - dt * 0.08)
  P.kick = Math.max(0, P.kick - dt * 9)
  if (P.swapT > 0) {
    P.swapT -= dt
    if (P.swapT <= 0.16 && P.weapon !== P.wantWeapon) {
      P.weapon = P.wantWeapon
      vms.forEach((v, i) => { v.visible = i === P.weapon })
    }
  }
  if (P.reloadT > 0) {
    P.reloadT -= dt
    if (P.reloadT <= 0) {
      const w = WEAPONS[P.weapon]
      const a = P.ammo[P.weapon]
      const need = w.mag - a.mag
      const take = Math.min(need, a.reserve)
      a.mag += take
      a.reserve -= take
    }
  }
  P.meleeCd = Math.max(0, P.meleeCd - dt)
  if (P.meleeT > 0) {
    P.meleeT -= dt
    if (!P.meleeHit && P.meleeT <= MELEE_TIME * 0.62) meleeStrike() // 휘두르는 중 가장 빠른 순간에 베기
    if (P.meleeT <= 0) P.meleeT = 0
  }
  const closeFoe = meleeTarget(MELEE_AUTO, 0.7)
  if (P.meleeT > 0) { /* 칼을 휘두르는 동안은 사격하지 않는다 */ }
  else if (mouseDown && closeFoe && (WEAPONS[P.weapon].auto || !P.fired)) { melee(); P.fired = true }
  else if (mouseDown && WEAPONS[P.weapon].auto) fire()
  else if (mouseDown && !P.fired) { fire(); P.fired = true }
  if (!mouseDown) P.fired = false
  if (P.flashT > 0) { P.flashT -= dt; if (P.flashT <= 0) { vms[P.weapon].userData.flash.visible = false; muzzleLight.intensity = 0 } }
  // 적
  for (const e of enemies) {
    // 목표 선택: 플레이어를 우선하되, 아군이 훨씬 가까우면 아군을 노린다
    let tx = P.x, tz = P.z, ty = P.y + eyeH()
    e.tgtAlly = null
    let bd = Math.hypot(P.x - e.x, P.z - e.z) * 0.85
    for (const a of allies) if (!a.dead) { const d = Math.hypot(a.x - e.x, a.z - e.z); if (d < bd) { bd = d; e.tgtAlly = a } }
    if (e.tgtAlly) { tx = e.tgtAlly.x; tz = e.tgtAlly.z; ty = 1.55 }
    enemyEnv.px = tx; enemyEnv.pz = tz; enemyEnv.py = ty
    updateEnemy(e, dt, enemyEnv)
  }
  enemies = enemies.filter((e) => { if (e.dead && e.deadT > 5) { scene.remove(e.group); return false } return true })
  enemyEnv.others = enemies.concat(allies)
  updateAllies(dt)
  updatePickups(dt)
  updateGrenades(dt)
  updateTrajectory()
  updateWaves(dt)
}

function updateCameraAndViewmodel(dt) {
  const bobY = Math.sin(P.bob * 2) * 0.035 * clamp(Math.hypot(P.vx, P.vz) / 6, 0, 1.2)
  const bobX = Math.cos(P.bob) * 0.025 * clamp(Math.hypot(P.vx, P.vz) / 6, 0, 1.2)
  camera.position.set(P.x + Math.cos(P.yaw) * bobX, P.y + eyeH() + bobY, P.z - Math.sin(P.yaw) * bobX)
  if (state === 'dead') {
    camera.position.y = Math.max(0.4, camera.position.y - (t % 1) * 0)
    camera.rotation.z = Math.min(0.9, camera.rotation.z + dt * 1.2)
  } else camera.rotation.z = 0
  camera.rotation.y = P.yaw
  camera.rotation.x = P.pitch
  if (P.shake > 0) {
    const s = P.shake * P.shake * 0.12
    camera.position.x += (Math.random() - 0.5) * s
    camera.position.y += (Math.random() - 0.5) * s
    camera.rotation.x += (Math.random() - 0.5) * s * 0.6
    camera.rotation.z += (Math.random() - 0.5) * s * 0.8
  }
  // 무기: 반동 · 흔들림 · 교체 모션 + 무기별 부품 애니메이션(슬라이드/펌프/탄창/총열)
  const w = WEAPONS[P.weapon]
  let dip = 0
  if (P.swapT > 0) { const k = 1 - P.swapT / 0.32; dip = Math.sin(k * Math.PI) * 0.3 }
  const rk = P.reloadT > 0 ? 1 - P.reloadT / w.reload : -1
  const vmNow = vms[P.weapon]
  const knifeOut = P.meleeT > 0
  vmNow.visible = !knifeOut
  knifeVM.visible = knifeOut
  if (knifeOut) animateKnife(knifeVM, 1 - P.meleeT / MELEE_TIME)
  else animateViewModel(vmNow, w.id, { shotT: P.shotT, rk, empty: P.ammo[P.weapon].mag === 0 })
  // 다 쓴 탄창이 떨어지는 순간
  if (rk >= 0.28 && !P.magDropped && w.id !== 'shotgun' && vmNow.userData.parts.mag) {
    P.magDropped = true
    camera.updateMatrixWorld(true)
    const at = vmNow.localToWorld(new THREE.Vector3(0, -0.12, 0))
    fx.chip(at.x, at.y, at.z, (Math.random() - 0.5) * 0.8, -0.5, (Math.random() - 0.5) * 0.8, 0x15171b, 0.045, 0.12, 0.06, 1.8)
  }
  // 수류탄 던지는 동작: 무기를 아래로 내렸다가 올린다
  if (P.throwAnim > 0) dip += Math.sin((1 - P.throwAnim / 0.4) * Math.PI) * 0.34
  vmHolder.position.set(0.22 + bobX * 0.4, -0.21 + bobY * 0.6 - dip, -0.36 + P.kick * 0.035)
  vmHolder.rotation.set(P.kick * 0.03, 0, 0)
  const targetFov = P.scoped ? 12 : 78 + (Math.hypot(P.vx, P.vz) > 8 ? 4 : 0)
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * (P.scoped ? 14 : 6))
  const scopeOn = P.scoped && camera.fov < 40
  vmHolder.visible = !scopeOn
  $('scope').classList.toggle('on', scopeOn)
  $('cross').style.display = scopeOn ? 'none' : ''
  if (P.scoped && state === 'playing') {
    // 호흡 흔들림 (숙이면 줄고, 움직이면 커진다)
    const calm = (1 - 0.55 * P.crouch) * (Math.hypot(P.vx, P.vz) > 1 ? 3 : 1) * CH().sway
    camera.rotation.y += Math.sin(t * 1.3) * 0.0012 * calm
    camera.rotation.x += Math.sin(t * 1.9 + 1) * 0.0011 * calm
  }
  camera.updateProjectionMatrix()
}

let last = performance.now()
function frame(now) {
  const raw = (now - last) / 1000
  last = now
  const dt = Math.min(0.05, raw)
  if (state === 'playing') update(dt)
  else if (state === 'dead') { for (const e of enemies) if (e.dead) updateEnemy(e, dt, enemyEnv) }
  // 트레이서 · 효과
  for (const tr of tracers) { if (tr.life > 0) { tr.life -= dt; tr.line.material.opacity = Math.max(0, tr.life / tr.max); if (tr.life <= 0) tr.line.visible = false } }
  if (state !== 'paused') { fx.update(dt); updateBlasts(dt); if (stage.update) stage.update(dt, camera) }
  updateCameraAndViewmodel(dt)
  renderer.render(scene, camera)
  if (started) updateHUD(state === 'paused' ? 0 : dt)
  autoQuality(raw)
  fpsAcc += raw
  fpsN++
  if (fpsAcc > 0.5) { if (params.has('debug')) $('fps').textContent = `${Math.round(fpsN / fpsAcc)} fps · ${renderer.info.render.calls} draw`; fpsAcc = 0; fpsN = 0 }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
window.__fps = { get allies() { return allies }, get assist() { return assist }, hurtAlly, P, rayWorld, colliders, enemyEnv, get state() { return state }, get enemies() { return enemies }, get wave() { return wave }, get score() { return score }, get kills() { return kills }, startGame, spawnEnemy, fire, throwGrenade, grenades, scene, camera, keys, clearQueue: () => { queue.length = 0 }, setMouse: (v) => { mouseDown = v } }
