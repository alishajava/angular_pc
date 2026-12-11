// Tiny WebAudio sound effects - synthesized blips, no audio files. Browsers
// block audio until the first user gesture, so the context is created
// lazily by unlockSfx() (called from the first key/pointer event).
let ac = null
let muted = false

export function unlockSfx() {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)()
    else if (ac.state === 'suspended') ac.resume()
  } catch {
    ac = null
  }
  startMusic()
}

export function toggleMute() {
  muted = !muted
  if (musicGain && ac) musicGain.gain.setTargetAtTime(muted ? 0 : 0.55, ac.currentTime, 0.05)
  return muted
}

// ---- 배경음악: 계절마다 다른 분위기의 잔잔한 오음음계 선율 (파일 없이 합성) ----
// 봄: 밝고 경쾌 / 여름: 조금 빠르고 리듬 / 가을: 느리고 쓸쓸 / 겨울: 맑은 종소리처럼 듬성듬성
const MUSIC = [
  { bpm: 92, root: 50, scale: [0, 2, 4, 7, 9], lead: 'triangle', leadVol: 0.075, density: 0.7, oct: 12, hat: false, seed: 11 },
  { bpm: 104, root: 52, scale: [0, 2, 4, 7, 9], lead: 'triangle', leadVol: 0.07, density: 0.78, oct: 12, hat: true, seed: 23 },
  { bpm: 72, root: 48, scale: [0, 3, 5, 7, 10], lead: 'sine', leadVol: 0.09, density: 0.55, oct: 12, hat: false, seed: 37 },
  { bpm: 66, root: 55, scale: [0, 2, 4, 7, 9], lead: 'sine', leadVol: 0.085, density: 0.38, oct: 24, hat: false, seed: 51 },
]
let musicGain = null
let musicTimer = null
let musicStep = 0
let musicNext = 0
let musicSeason = 0
let melody = []
const mhz = (m) => 440 * Math.pow(2, (m - 69) / 12)
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function makeMelody(m) {
  const r = rng(m.seed)
  const notes = []
  let deg = 5 // 스케일 안에서의 위치(두 옥타브 = 10칸)
  for (let i = 0; i < 16; i++) {
    if (r() > m.density) { notes.push(0); continue }
    deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)]))
    notes.push(m.root + 24 + Math.floor(deg / 5) * 12 + m.scale[deg % 5])
  }
  // 앞 8칸을 반복(A A' 구조)해서 귀에 익게 한다
  return [...notes.slice(0, 8), ...notes.slice(0, 6), notes[14], notes[15]]
}
export function setMusicSeason(i) {
  musicSeason = i % 4
  melody = makeMelody(MUSIC[musicSeason])
  musicStep = 0
}
function mtone(freq, t0, dur, type, vol, decay = 1) {
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * decay)
  osc.connect(g).connect(musicGain)
  osc.start(t0)
  osc.stop(t0 + dur * decay + 0.03)
}
function mhat(t0) {
  const len = Math.floor(ac.sampleRate * 0.04)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ac.createBufferSource()
  src.buffer = buf
  const f = ac.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 6500
  const g = ac.createGain()
  g.gain.value = 0.04
  src.connect(f).connect(g).connect(musicGain)
  src.start(t0)
}
function scheduleStep(i, t0, step) {
  const m = MUSIC[musicSeason]
  const s = i % 16
  const bar = Math.floor(i / 8) % 4
  const chordRoot = m.root - 12 + [0, 0, m.scale[3], m.scale[2]][bar]
  if (s % 8 === 0) {
    mtone(mhz(chordRoot), t0, step * 6, 'sine', 0.11, 1) // 낮은 베이스
    for (const k of [7, 12, 16]) mtone(mhz(chordRoot + 12 + k - 7), t0, step * 8, 'sine', 0.035, 1) // 부드러운 화음
  }
  if (s === 4 || s === 12) mtone(mhz(chordRoot + 12), t0, step * 2, 'triangle', 0.04, 1)
  if (m.hat && s % 2 === 1) mhat(t0)
  const n = melody[s]
  if (n) {
    mtone(mhz(n), t0, step * (m.lead === 'sine' ? 3.2 : 1.8), m.lead, m.leadVol, 1)
    if (m.lead === 'sine') mtone(mhz(n + 12), t0, step * 2, 'sine', m.leadVol * 0.3, 1) // 종소리 배음
  }
}
function musicTick() {
  if (!ac) return
  if (ac.state === 'running') {
    const step = 60 / MUSIC[musicSeason].bpm / 2
    if (musicNext < ac.currentTime) musicNext = ac.currentTime + 0.05
    while (musicNext < ac.currentTime + 0.35) {
      scheduleStep(musicStep, musicNext, step)
      musicNext += step
      musicStep = (musicStep + 1) % 64
    }
  }
  musicTimer = setTimeout(musicTick, 90)
}
function startMusic() {
  if (!ac || musicTimer) return
  try {
    if (!melody.length) setMusicSeason(0)
    musicGain = ac.createGain()
    musicGain.gain.value = muted ? 0 : 0.55
    musicGain.connect(ac.destination)
    musicTick()
  } catch {
    musicTimer = null
  }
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
  blip: (f = 420) => tone(f, 0.035, { type: 'square', vol: 0.025 }),
  door: () => { noise(0.1, { vol: 0.1, freq: 600 }); tone(180, 0.12, { type: 'square', vol: 0.04, to: 120 }) },
  unlock: () => { tone(900, 0.05, { type: 'square', vol: 0.05 }); tone(1200, 0.08, { type: 'square', vol: 0.05, delay: 0.07 }); noise(0.08, { vol: 0.08, freq: 3000, delay: 0.12 }) },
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
