// Tiny WebAudio sound effects - synthesized blips, no audio files. Browsers
// block audio until the first user gesture, so the context is created
// lazily by unlockSfx() (called from the first key/pointer event).
let ac = null
let muted = false

export function unlockSfx() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      initBgm()
    } else if (ac.state === 'suspended') ac.resume()
    startBgm()
  } catch {
    ac = null
  }
}

export function toggleMute() {
  muted = !muted
  applyBgmMute()
  return muted
}

export function isMuted() {
  return muted
}

function tone(freq, dur, { type = 'sine', vol = 0.1, to = null, delay = 0 } = {}) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain).connect(ac.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

function noise(dur, { vol = 0.12, freq = 1200, delay = 0 } = {}) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const len = Math.max(1, Math.floor(ac.sampleRate * dur))
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ac.createBufferSource()
  src.buffer = buf
  const filter = ac.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = freq
  const gain = ac.createGain()
  gain.gain.value = vol
  src.connect(filter).connect(gain).connect(ac.destination)
  src.start(t0)
}

export const sfx = {
  click: () => tone(520, 0.06, { type: 'triangle', vol: 0.07 }),
  start: () => { tone(392, 0.1, { type: 'triangle' }); tone(523, 0.1, { type: 'triangle', delay: 0.09 }); tone(784, 0.18, { type: 'triangle', delay: 0.18 }) },
  pickup: () => { tone(660, 0.07, { type: 'square', vol: 0.05 }); tone(990, 0.1, { type: 'square', vol: 0.05, delay: 0.06 }) },
  coin: () => { tone(988, 0.06, { type: 'square', vol: 0.05 }); tone(1319, 0.16, { type: 'square', vol: 0.05, delay: 0.06 }) },
  good: () => { tone(523, 0.09, { type: 'triangle' }); tone(659, 0.09, { type: 'triangle', delay: 0.08 }); tone(784, 0.16, { type: 'triangle', delay: 0.16 }) },
  bad: () => tone(220, 0.22, { type: 'sawtooth', vol: 0.06, to: 130 }),
  hit: () => { noise(0.08, { vol: 0.16, freq: 1800 }); tone(160, 0.08, { type: 'square', vol: 0.06, to: 90 }) },
  heavy: () => { noise(0.16, { vol: 0.2, freq: 900 }); tone(110, 0.16, { type: 'square', vol: 0.08, to: 55 }) },
  hurt: () => tone(300, 0.16, { type: 'sawtooth', vol: 0.07, to: 120 }),
  whoosh: () => noise(0.12, { vol: 0.07, freq: 2600 }),
  jump: () => tone(320, 0.14, { type: 'square', vol: 0.045, to: 640 }),
  build: () => { noise(0.05, { vol: 0.1, freq: 700 }); tone(240, 0.06, { type: 'square', vol: 0.04 }) },
  splash: () => noise(0.22, { vol: 0.09, freq: 1500 }),
  sleep: () => { tone(523, 0.2, { vol: 0.07 }); tone(440, 0.2, { vol: 0.07, delay: 0.18 }); tone(349, 0.36, { vol: 0.07, delay: 0.36 }) },
  fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { type: 'triangle', delay: i * 0.12 })); tone(1319, 0.4, { type: 'triangle', delay: 0.5 }) },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.08, delay: i * 0.16 })) },
  alarm: () => { tone(880, 0.12, { type: 'square', vol: 0.05 }); tone(660, 0.12, { type: 'square', vol: 0.05, delay: 0.14 }) },
}

// ---------- 배경음악 (시티팝풍 · WebAudio 합성) ----------
// 화면에 따라 분위기가 바뀐다: title(들뜬 시티팝) / day(산책) / scene(잔잔한 발라드) / ending(여운)
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12)
const rr = (a, b) => a + Math.random() * (b - a)
let bgmBus = null
let bgmAnalyser = null
let delayIn = null
let noiseBuf = null
let bgmTimer = null
let bgmNext = 0
let bgmStep = 0
let wantMood = 'off'
let melIdx = 3
const CITY = [
  { bass: 41, chord: [57, 60, 64, 65] }, // Fmaj7
  { bass: 43, chord: [55, 59, 62, 65] }, // G7
  { bass: 40, chord: [55, 59, 62, 64] }, // Em7
  { bass: 45, chord: [57, 60, 64, 67] }, // Am7
]
const BALLAD = [
  { bass: 48, chord: [60, 64, 67, 71] }, // Cmaj7
  { bass: 45, chord: [57, 60, 64, 67] }, // Am7
  { bass: 41, chord: [57, 60, 64, 65] }, // Fmaj7
  { bass: 43, chord: [55, 60, 62, 67] }, // G sus
]
const ENDING = [
  { bass: 45, chord: [57, 60, 64, 67] }, // Am7
  { bass: 41, chord: [57, 60, 64, 65] }, // Fmaj7
  { bass: 48, chord: [60, 64, 67, 71] }, // Cmaj7
  { bass: 43, chord: [55, 59, 62, 67] }, // G
]
const MOODS = {
  title: { bpm: 108, prog: CITY, drums: true, mel: 0.5, arp: true },
  day: { bpm: 98, prog: CITY, drums: true, mel: 0.3, arp: false },
  scene: { bpm: 76, prog: BALLAD, drums: false, mel: 0.2, arp: true },
  ending: { bpm: 66, prog: ENDING, drums: false, mel: 0.26, arp: true },
}
const PENTA = [67, 69, 72, 74, 76, 79, 81] // 도 장조 5음 음계 (G4 A4 C5 D5 E5 G5 A5)

function initBgm() {
  bgmBus = ac.createGain()
  bgmBus.gain.value = muted ? 0 : 1.6
  bgmBus.connect(ac.destination)
  bgmAnalyser = ac.createAnalyser()
  bgmAnalyser.fftSize = 1024
  bgmBus.connect(bgmAnalyser)
  // 멜로디 에코
  const dl = ac.createDelay(1)
  dl.delayTime.value = 0.3
  const fb = ac.createGain()
  fb.gain.value = 0.3
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 2400
  delayIn = ac.createGain()
  delayIn.connect(dl)
  dl.connect(lp)
  lp.connect(fb)
  fb.connect(dl)
  lp.connect(bgmBus)
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
}
function envG(g, t, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
}
function bgmEpiano(m, t, d, v) {
  const g = ac.createGain()
  envG(g, t, 0.006, v, d)
  g.connect(bgmBus)
  for (const [mul, amp, life] of [[1, 1, 0.9], [2, 0.3, 0.5], [4.01, 0.07, 0.2]]) {
    const o = ac.createOscillator()
    const og = ac.createGain()
    o.type = 'sine'
    o.frequency.value = midi(m) * mul
    og.gain.setValueAtTime(amp, t)
    og.gain.exponentialRampToValueAtTime(0.0005, t + d * life)
    o.connect(og).connect(g)
    o.start(t)
    o.stop(t + d + 0.05)
  }
}
function bgmBell(m, t, d, v, echo = true) {
  const o = ac.createOscillator()
  const o2 = ac.createOscillator()
  const g = ac.createGain()
  const g2 = ac.createGain()
  o.type = 'triangle'
  o2.type = 'sine'
  o.frequency.value = midi(m)
  o2.frequency.value = midi(m) * 3.01
  g2.gain.value = 0.18
  envG(g, t, 0.005, v, d)
  o.connect(g)
  o2.connect(g2).connect(g)
  g.connect(bgmBus)
  if (echo) g.connect(delayIn)
  o.start(t)
  o2.start(t)
  o.stop(t + d + 0.05)
  o2.stop(t + d + 0.05)
}
function bgmBass(m, t, d, v) {
  const o = ac.createOscillator()
  const g = ac.createGain()
  const lp = ac.createBiquadFilter()
  o.type = 'triangle'
  o.frequency.value = midi(m)
  lp.type = 'lowpass'
  lp.frequency.value = 600
  envG(g, t, 0.01, v, d)
  o.connect(lp).connect(g).connect(bgmBus)
  o.start(t)
  o.stop(t + d + 0.05)
}
function bgmHit(t, d, freq, v, type = 'highpass') {
  const s = ac.createBufferSource()
  s.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  const g = ac.createGain()
  envG(g, t, 0.003, v, d)
  s.connect(f).connect(g).connect(bgmBus)
  s.start(t, Math.random() * 0.5, d + 0.05)
}
function bgmKick(t, v) {
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.frequency.setValueAtTime(125, t)
  o.frequency.exponentialRampToValueAtTime(44, t + 0.12)
  envG(g, t, 0.003, v, 0.2)
  o.connect(g).connect(bgmBus)
  o.start(t)
  o.stop(t + 0.26)
}
function bgmStepAt(st, time) {
  const cfg = MOODS[wantMood]
  if (!cfg) return
  const sd = 60 / cfg.bpm / 4
  const s = st % 16
  const ch = cfg.prog[Math.floor(st / 16) % cfg.prog.length]
  const t = cfg.drums && s % 4 === 2 ? time + sd * 0.12 : time // 살짝 스윙
  if (cfg.drums) {
    if (s === 0 || s === 8) bgmKick(t, s === 0 ? 0.42 : 0.3)
    if (s === 4 || s === 12) bgmHit(t, 0.1, 2200, 0.08, 'bandpass') // 림샷
    if (s % 2 === 0) bgmHit(t, 0.04, 7500, s % 4 === 0 ? 0.04 : 0.024)
  }
  // 베이스
  if (s === 0) bgmBass(ch.bass, t, sd * 6, 0.4)
  if (s === 6 && cfg.drums) bgmBass(ch.bass + 12, t, sd * 2, 0.26)
  if (s === 8) bgmBass(ch.bass + (cfg.drums ? 7 : 0), t, sd * (cfg.drums ? 5 : 7), 0.3)
  // 코드
  if (s === 0) for (const m of ch.chord) bgmEpiano(m, t, sd * (cfg.drums ? 7 : 14), 0.065)
  if (cfg.drums && (s === 6 || s === 10)) for (const m of ch.chord) bgmEpiano(m, t, sd * 2.5, 0.045)
  // 아르페지오 (잔잔한 반짝임)
  if (cfg.arp && !cfg.drums && s % 3 === 0 && s !== 15) bgmEpiano(ch.chord[(s / 3) % 4] + 12, t, sd * 4, 0.04)
  if (cfg.arp && cfg.drums && s % 2 === 1 && Math.random() < 0.4) bgmBell(ch.chord[Math.floor(rr(0, 4))] + 24, t, sd * 2, 0.03)
  // 멜로디
  if (s % 2 === 0 && Math.random() < (s % 4 === 0 ? cfg.mel : cfg.mel * 0.6)) {
    melIdx = Math.max(0, Math.min(PENTA.length - 1, melIdx + Math.round(rr(-2.2, 2.2))))
    bgmBell(PENTA[melIdx], t, sd * [2, 3, 4, 6][Math.floor(rr(0, 4))], 0.08)
  }
}
function bgmTick() {
  if (!ac) return
  const cfg = MOODS[wantMood]
  if (!cfg) return
  const sd = 60 / cfg.bpm / 4
  while (bgmNext < ac.currentTime + 0.35) {
    bgmStepAt(bgmStep, bgmNext)
    bgmNext += sd
    bgmStep++
  }
}
function startBgm() {
  if (bgmTimer || !ac || muted || wantMood === 'off') return
  bgmNext = ac.currentTime + 0.1
  bgmStep = 0
  bgmTimer = setInterval(bgmTick, 40)
}
function stopBgm() {
  clearInterval(bgmTimer)
  bgmTimer = null
}
function applyBgmMute() {
  if (!ac || !bgmBus) return
  bgmBus.gain.setTargetAtTime(muted ? 0 : 1.6, ac.currentTime, 0.05)
  if (muted) stopBgm()
  else startBgm()
}
// 화면에 맞는 분위기로 바꾼다 (다음 마디부터 자연스럽게 전환)
export function setMood(m) {
  if (m === wantMood) return
  wantMood = m
  bgmStep = Math.ceil(bgmStep / 16) * 16
  if (ac && ac.state === 'running') startBgm()
}
document.addEventListener('visibilitychange', () => {
  if (!ac) return
  if (document.hidden) ac.suspend().catch(() => {})
  else ac.resume().catch(() => {})
})
// 테스트용
export function _bgmDebug() {
  let rms = 0
  if (bgmAnalyser) {
    const b = new Float32Array(bgmAnalyser.fftSize)
    bgmAnalyser.getFloatTimeDomainData(b)
    rms = Math.sqrt(b.reduce((a, v) => a + v * v, 0) / b.length)
  }
  return { ready: !!ac, state: ac && ac.state, mood: wantMood, playing: !!bgmTimer, muted, rms }
}
