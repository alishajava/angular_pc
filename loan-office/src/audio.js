// 나니와 대부 사무소 — 배경음악 + 효과음 (WebAudio 합성, 오디오 파일 없음)
// BGM은 장면에 따라 세 가지 분위기를 즉석에서 연주한다.
//   office : 느긋한 재즈풍 (일렉트릭 피아노 + 베이스 + 브러시 드럼 + 고토 같은 멜로디)
//   story  : 이야기/타이틀 — 드럼 없이 잔잔한 아르페지오와 패드
//   tense  : 단속·위기 — 낮은 패드, 심장 박동, 불안한 시계 소리
const PREF_KEY = 'naniwa-audio-v1'
const pref = { bgm: true, sfx: true }
try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF_KEY)) || {}) } catch { /* noop */ }
const savePref = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(pref)) } catch { /* noop */ } }

let ac = null
let master, bgmBus, sfxBus, delaySend, analyser, noiseBuf
let want = 'off' // 원하는 분위기
let timer = null
let nextTime = 0
let step = 0
let melIdx = 6
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
const rnd = (a, b) => a + Math.random() * (b - a)

// ---------- 오디오 그래프 ----------
function ensure() {
  if (ac) return true
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)()
  } catch {
    ac = null
    return false
  }
  const comp = ac.createDynamicsCompressor()
  comp.threshold.value = -18
  comp.ratio.value = 4
  master = ac.createGain()
  master.gain.value = 0.85
  analyser = ac.createAnalyser()
  analyser.fftSize = 1024
  bgmBus = ac.createGain()
  bgmBus.gain.value = pref.bgm ? 0.9 : 0
  sfxBus = ac.createGain()
  sfxBus.gain.value = pref.sfx ? 0.8 : 0
  bgmBus.connect(comp)
  sfxBus.connect(comp)
  comp.connect(master)
  master.connect(analyser)
  analyser.connect(ac.destination)
  // 멜로디용 에코
  const dl = ac.createDelay(1)
  dl.delayTime.value = 0.34
  const fb = ac.createGain()
  fb.gain.value = 0.33
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 2200
  delaySend = ac.createGain()
  delaySend.gain.value = 1
  delaySend.connect(dl)
  dl.connect(lp)
  lp.connect(fb)
  fb.connect(dl)
  lp.connect(bgmBus)
  // 노이즈 버퍼 (타악기/효과음 공용)
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return true
}

// ---------- 악기 ----------
function env(g, t, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
}
function pluck(f, t, d, v, send = true) {
  const o = ac.createOscillator()
  const o2 = ac.createOscillator()
  const g2 = ac.createGain()
  const g = ac.createGain()
  const lp = ac.createBiquadFilter()
  o.type = 'triangle'
  o2.type = 'square'
  o.frequency.value = f
  o2.frequency.value = f * 2.003
  g2.gain.value = 0.12
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(3600, t)
  lp.frequency.exponentialRampToValueAtTime(900, t + d)
  env(g, t, 0.004, v, d)
  o.connect(lp)
  o2.connect(g2).connect(lp)
  lp.connect(g)
  g.connect(bgmBus)
  if (send) g.connect(delaySend)
  o.start(t)
  o2.start(t)
  o.stop(t + d + 0.05)
  o2.stop(t + d + 0.05)
}
function epiano(f, t, d, v) {
  const parts = [[1, 1, 0.9], [2, 0.28, 0.5], [4.01, 0.07, 0.18]]
  const g = ac.createGain()
  env(g, t, 0.006, v, d)
  g.connect(bgmBus)
  for (const [mul, amp, life] of parts) {
    const o = ac.createOscillator()
    const og = ac.createGain()
    o.type = 'sine'
    o.frequency.value = f * mul
    og.gain.setValueAtTime(amp, t)
    og.gain.exponentialRampToValueAtTime(0.0005, t + d * life)
    o.connect(og).connect(g)
    o.start(t)
    o.stop(t + d + 0.05)
  }
}
function bassNote(f, t, d, v) {
  const o = ac.createOscillator()
  const o2 = ac.createOscillator()
  const g = ac.createGain()
  const lp = ac.createBiquadFilter()
  o.type = 'sine'
  o2.type = 'triangle'
  o.frequency.value = f
  o2.frequency.value = f
  lp.type = 'lowpass'
  lp.frequency.value = 520
  env(g, t, 0.01, v, d)
  o.connect(lp)
  o2.connect(lp)
  lp.connect(g).connect(bgmBus)
  o.start(t)
  o2.start(t)
  o.stop(t + d + 0.05)
  o2.stop(t + d + 0.05)
}
function pad(notes, t, d, v, cutoff = 700) {
  const g = ac.createGain()
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = cutoff
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(v, t + Math.min(0.7, d * 0.4))
  g.gain.linearRampToValueAtTime(0.0001, t + d)
  lp.connect(g).connect(bgmBus)
  for (const m of notes) {
    for (const det of [-7, 7]) {
      const o = ac.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = mtof(m)
      o.detune.value = det
      o.connect(lp)
      o.start(t)
      o.stop(t + d + 0.05)
    }
  }
}
function noiseHit(t, d, { type = 'highpass', freq = 6000, v = 0.1, q = 0.7, bus = bgmBus } = {}) {
  const s = ac.createBufferSource()
  s.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = ac.createGain()
  env(g, t, 0.003, v, d)
  s.connect(f).connect(g).connect(bus)
  s.start(t, Math.random() * 0.5, d + 0.05)
}
function kick(t, v = 0.55) {
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = 'sine'
  o.frequency.setValueAtTime(130, t)
  o.frequency.exponentialRampToValueAtTime(42, t + 0.13)
  env(g, t, 0.003, v, 0.22)
  o.connect(g).connect(bgmBus)
  o.start(t)
  o.stop(t + 0.28)
}

// ---------- 곡 구성 ----------
const OFFICE = { bpm: 92, prog: [
  { bass: 45, chord: [57, 60, 64, 67] }, // Am7
  { bass: 50, chord: [57, 60, 65, 69] }, // Dm7
  { bass: 43, chord: [55, 59, 62, 65] }, // G7
  { bass: 48, chord: [55, 59, 64, 67] }, // Cmaj7
] }
const STORY = { bpm: 70, prog: [
  { bass: 45, chord: [57, 60, 64, 67] }, // Am7
  { bass: 41, chord: [57, 60, 64, 65] }, // Fmaj7
  { bass: 50, chord: [57, 60, 65, 69] }, // Dm7
  { bass: 40, chord: [56, 59, 62, 64] }, // E7
] }
const TENSE = { bpm: 108, prog: [
  { bass: 33, chord: [45, 52, 57], root: 57 },
  { bass: 33, chord: [45, 52, 57], root: 57 },
  { bass: 29, chord: [41, 48, 53], root: 53 },
  { bass: 28, chord: [40, 47, 52], root: 52 },
] }
const TENSE_PAT = [0, null, null, 12, null, null, 11, null, 0, null, null, 7, null, 6, null, null]
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81] // 라 단조 5음 음계

function melody(t, sd, prob, vol, lo = 2, hi = 10) {
  if (Math.random() > prob) return
  melIdx = Math.max(lo, Math.min(hi, melIdx + Math.round(rnd(-2.4, 2.4))))
  const len = [1, 2, 2, 3, 4][Math.floor(Math.random() * 5)]
  pluck(mtof(SCALE[melIdx]), t, sd * len * 1.6 + 0.2, vol)
}

function schedStep(st, time) {
  const cfg = want === 'tense' ? TENSE : want === 'story' ? STORY : OFFICE
  const sd = 60 / cfg.bpm / 4
  const s = st % 16
  const bar = Math.floor(st / 16) % cfg.prog.length
  const ch = cfg.prog[bar]
  const t = want === 'office' && s % 4 === 2 ? time + sd * 0.16 : time // 살짝 스윙
  if (want === 'office') {
    if (s === 0 || s === 8) kick(t, s === 0 ? 0.5 : 0.38)
    else if (s === 10 && Math.random() < 0.3) kick(t, 0.25)
    if (s === 4 || s === 12) noiseHit(t, 0.12, { type: 'bandpass', freq: 2400, v: 0.1, q: 0.9 })
    if (s % 2 === 0) noiseHit(t, 0.04, { freq: 7500, v: s % 4 === 0 ? 0.045 : 0.025 })
    else if (Math.random() < 0.25) noiseHit(t, 0.03, { freq: 8000, v: 0.018 })
    if (s === 0) bassNote(mtof(ch.bass), t, sd * 6, 0.5)
    if (s === 6 && Math.random() < 0.55) bassNote(mtof(ch.bass + 7), t, sd * 3, 0.32)
    if (s === 8) bassNote(mtof(ch.bass + (Math.random() < 0.5 ? 12 : 7)), t, sd * 4, 0.38)
    if (s === 14 && Math.random() < 0.6) {
      const nxt = cfg.prog[(bar + 1) % cfg.prog.length].bass
      bassNote(mtof(nxt + (Math.random() < 0.5 ? 1 : -1)), t, sd * 2, 0.3)
    }
    if (s === 0) for (const m of ch.chord) epiano(mtof(m), t, sd * 10, 0.085)
    if ((s === 6 && Math.random() < 0.7) || (s === 10 && Math.random() < 0.4)) for (const m of ch.chord) epiano(mtof(m), t, sd * 3, 0.06)
    if (s % 2 === 0) melody(t, sd, s % 4 === 0 ? 0.42 : 0.26, 0.11)
  } else if (want === 'story') {
    if (s === 0) {
      bassNote(mtof(ch.bass), t, sd * 14, 0.34)
      pad(ch.chord.map((m) => m - 12), t, sd * 16, 0.018, 520)
    }
    const arp = [0, 3, 6, 8, 11, 14]
    const k = arp.indexOf(s)
    if (k >= 0) epiano(mtof(ch.chord[[0, 1, 2, 3, 2, 1][k]] + (k === 3 ? 12 : 0)), t, sd * 6, 0.07)
    if (s % 4 === 2) melody(t, sd, 0.16, 0.1, 3, 9)
  } else if (want === 'tense') {
    if (s === 0) {
      pad(ch.chord, t, sd * 16, 0.016, 420)
      bassNote(mtof(ch.bass), t, sd * 14, 0.5)
    }
    if (s === 0) kick(t, 0.55)
    if (s === 2) kick(t, 0.32)
    if (s % 4 === 0) noiseHit(t, 0.035, { freq: 5200, v: 0.05 }) // 째깍
    const off = TENSE_PAT[s]
    if (off !== null) pluck(mtof(ch.root + off), t, sd * 2.4, 0.075, false)
    if (s === 8 && bar === 3) pluck(mtof(ch.root + 13), t, sd * 5, 0.06) // 불안한 높은음
  }
}

function tick() {
  if (!ac) return
  const cfg = want === 'tense' ? TENSE : want === 'story' ? STORY : OFFICE
  const sd = 60 / cfg.bpm / 4
  while (nextTime < ac.currentTime + 0.35) {
    schedStep(step, nextTime)
    nextTime += sd
    step++
  }
}
function startBgm() {
  if (timer || !ac || !pref.bgm || want === 'off') return
  nextTime = ac.currentTime + 0.12
  step = 0
  timer = setInterval(tick, 40)
}
function stopBgm() {
  clearInterval(timer)
  timer = null
}

// ---------- 공개 API: BGM ----------
export function setMood(m) {
  if (m === want) return
  want = m
  step = Math.ceil(step / 16) * 16 // 분위기가 바뀌면 다음 마디의 첫 박부터
  if (ac && ac.state === 'running') startBgm()
}
export function unlock() {
  if (!ensure()) return
  if (ac.state === 'suspended') ac.resume().then(startBgm).catch(() => {})
  else startBgm()
}
function applyPref() {
  if (!ac) return
  bgmBus.gain.setTargetAtTime(pref.bgm ? 0.9 : 0, ac.currentTime, 0.05)
  sfxBus.gain.setTargetAtTime(pref.sfx ? 0.8 : 0, ac.currentTime, 0.05)
  if (pref.bgm) startBgm()
  else stopBgm()
}
export function toggleBgm() { pref.bgm = !pref.bgm; savePref(); applyPref(); refreshUI(); return pref.bgm }
export function toggleSfx() { pref.sfx = !pref.sfx; savePref(); applyPref(); refreshUI(); return pref.sfx }

// ---------- 효과음 ----------
function tone(f, d, { type = 'sine', v = 0.12, to = null, delay = 0, a = 0.006 } = {}) {
  if (!ac || !pref.sfx) return
  const t = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d)
  env(g, t, a, v, d)
  o.connect(g).connect(sfxBus)
  o.start(t)
  o.stop(t + d + 0.05)
}
function hiss(d, { type = 'lowpass', freq = 1200, v = 0.12, delay = 0, q = 0.7 } = {}) {
  if (!ac || !pref.sfx) return
  noiseHit(ac.currentTime + delay, d, { type, freq, v, q, bus: sfxBus })
}
const bell = (f, d, v, delay = 0) => { tone(f, d, { v, delay }); tone(f * 2.76, d * 0.5, { v: v * 0.35, delay }); tone(f * 5.4, d * 0.25, { v: v * 0.15, delay }) }

export const sfx = {
  click: () => tone(720, 0.05, { type: 'triangle', v: 0.09 }),
  page: () => tone(520, 0.03, { type: 'triangle', v: 0.035 }),
  type: () => tone(rnd(380, 470), 0.022, { type: 'square', v: 0.012 }),
  choose: () => { tone(784, 0.07, { type: 'triangle', v: 0.09 }); tone(1175, 0.12, { type: 'triangle', v: 0.09, delay: 0.06 }) },
  scene: () => [64, 67, 69, 72, 76].forEach((m, i) => tone(mtof(m + 12), 0.5, { type: 'triangle', v: 0.07, delay: i * 0.08 })),
  inspect: () => { [1000, 1300, 1700].forEach((f, i) => tone(f, 0.05, { type: 'square', v: 0.04, delay: i * 0.07 })); bell(1568, 0.5, 0.07, 0.24) },
  stamp: () => { hiss(0.12, { freq: 500, v: 0.3 }); tone(95, 0.16, { v: 0.35, to: 45 }); hiss(0.18, { type: 'highpass', freq: 4000, v: 0.05, delay: 0.03 }) },
  coin: () => { tone(1568, 0.14, { type: 'square', v: 0.05 }); tone(2093, 0.3, { type: 'square', v: 0.05, delay: 0.07 }) },
  coins: (n = 4) => { for (let i = 0; i < n; i++) { const f = rnd(1500, 2400); tone(f, 0.16, { type: 'square', v: 0.035, delay: i * 0.065 }); tone(f * 1.5, 0.12, { type: 'triangle', v: 0.03, delay: i * 0.065 }) } },
  reject: () => { tone(220, 0.2, { type: 'sawtooth', v: 0.07, to: 130 }); tone(180, 0.28, { type: 'sawtooth', v: 0.07, to: 95, delay: 0.17 }) },
  turn: () => { bell(1046, 1.0, 0.1); bell(1568, 0.9, 0.07, 0.12); hiss(0.05, { type: 'highpass', freq: 3000, v: 0.08 }) },
  ring: () => { for (let i = 0; i < 3; i++) { tone(440, 0.13, { v: 0.07, delay: i * 0.22 }); tone(480, 0.13, { v: 0.07, delay: i * 0.22 }) } },
  thud: () => { hiss(0.2, { freq: 350, v: 0.4 }); tone(80, 0.25, { v: 0.4, to: 38 }) },
  siren: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 720 : 960, 0.24, { type: 'square', v: 0.055, delay: i * 0.25 }) },
  warn: () => { tone(440, 0.12, { type: 'triangle', v: 0.1 }); tone(440, 0.12, { type: 'triangle', v: 0.1, delay: 0.17 }) },
  hire: () => [523, 659, 784].forEach((f, i) => tone(f, 0.12, { type: 'triangle', v: 0.09, delay: i * 0.07 })),
  fire: () => [523, 392].forEach((f, i) => tone(f, 0.16, { type: 'triangle', v: 0.09, delay: i * 0.1 })),
  chime: () => [659, 880, 1319].forEach((f, i) => bell(f, 0.9, 0.07, i * 0.1)),
  shake: () => { tone(392, 0.14, { type: 'triangle', v: 0.08 }); tone(523, 0.3, { type: 'triangle', v: 0.08, delay: 0.1 }) },
  bad: () => tone(260, 0.3, { type: 'sawtooth', v: 0.06, to: 140 }),
  paper: () => hiss(0.14, { type: 'highpass', freq: 2500, v: 0.07 }),
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', v: 0.1, delay: i * 0.14 })); bell(1319, 1.4, 0.1, 0.6); bell(1568, 1.4, 0.07, 0.65) },
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, { type: 'triangle', v: 0.1, delay: i * 0.22 })),
}

// ---------- 켜고 끄는 버튼 ----------
let uiBgm, uiSfx
function refreshUI() {
  if (!uiBgm) return
  for (const [el, on, label] of [[uiBgm, pref.bgm, '배경음악'], [uiSfx, pref.sfx, '효과음']]) {
    el.style.opacity = on ? '1' : '0.45'
    el.title = `${label} ${on ? '끄기' : '켜기'}`
    el.setAttribute('aria-pressed', String(on))
    el.dataset.off = on ? '' : '1'
  }
  uiBgm.firstChild.textContent = '🎵'
  uiSfx.firstChild.textContent = '🔔'
  uiBgm.lastChild.style.display = pref.bgm ? 'none' : 'block'
  uiSfx.lastChild.style.display = pref.sfx ? 'none' : 'block'
}
function mountUI() {
  const box = document.createElement('div')
  box.id = 'audioCtl'
  box.style.cssText = 'position:fixed;top:10px;right:12px;z-index:60;display:flex;gap:6px'
  const mk = () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.style.cssText = 'width:38px;height:38px;padding:0;border-radius:50%;font-size:1.1rem;background:#000a;border:1px solid #7a5f50;position:relative'
    const ico = document.createElement('span')
    const slash = document.createElement('i')
    slash.style.cssText = 'display:none;position:absolute;left:7px;right:7px;top:50%;height:2px;background:#ff7a6a;transform:rotate(-40deg);border-radius:2px'
    b.append(ico, slash)
    return b
  }
  uiBgm = mk()
  uiSfx = mk()
  uiBgm.onclick = () => { unlock(); toggleBgm() }
  uiSfx.onclick = () => { unlock(); toggleSfx() }
  box.append(uiBgm, uiSfx)
  document.body.appendChild(box)
  refreshUI()
}

export function initAudio() {
  mountUI()
  const first = () => { unlock() }
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, first, { passive: true })
  document.addEventListener('visibilitychange', () => {
    if (!ac) return
    if (document.hidden) ac.suspend().catch(() => {})
    else ac.resume().catch(() => {})
  })
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { unlock(); toggleBgm() }
  })
}

// 테스트용: 지금 실제로 소리가 나오는지 확인한다
export function _debug() {
  if (!ac) return { ready: false }
  const buf = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(buf)
  let sum = 0
  for (const v of buf) sum += v * v
  return { ready: true, state: ac.state, rms: Math.sqrt(sum / buf.length), mood: want, step, playing: !!timer, pref: { ...pref } }
}
