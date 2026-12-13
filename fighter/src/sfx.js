// 효과음·배경음 (WebAudio 합성, 파일 없음)
let ac = null
let master = null
let muted = false
try {
  muted = localStorage.getItem('fighter-muted') === '1'
} catch {
  /* noop */
}

export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      master = ac.createGain()
      master.gain.value = muted ? 0 : 0.9
      master.connect(ac.destination)
    } else if (ac.state === 'suspended') ac.resume()
  } catch {
    ac = null
  }
}
export function toggleMute() {
  muted = !muted
  if (master) master.gain.value = muted ? 0 : 0.9
  try {
    localStorage.setItem('fighter-muted', muted ? '1' : '0')
  } catch {
    /* noop */
  }
  return muted
}
export const isMuted = () => muted

function tone(freq, dur, { type = 'square', vol = 0.1, to = null, delay = 0, out = null } = {}) {
  if (!ac) return
  const t0 = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t0)
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(out || master)
  o.start(t0)
  o.stop(t0 + dur + 0.03)
}
function noise(dur, { vol = 0.15, freq = 1500, q = 0.7, delay = 0, type = 'lowpass', out = null } = {}) {
  if (!ac) return
  const t0 = ac.currentTime + delay
  const n = Math.max(1, Math.floor(ac.sampleRate * dur))
  const buf = ac.createBuffer(1, n, ac.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2)
  const src = ac.createBufferSource()
  src.buffer = buf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = ac.createGain()
  g.gain.value = vol
  src.connect(f).connect(g).connect(out || master)
  src.start(t0)
}

export const sfx = {
  swing: (heavy) => noise(heavy ? 0.14 : 0.08, { vol: 0.08, freq: heavy ? 1800 : 3000, type: 'bandpass', q: 1.2 }),
  hit: (heavy) => {
    noise(heavy ? 0.22 : 0.12, { vol: heavy ? 0.42 : 0.3, freq: heavy ? 900 : 1600 })
    tone(heavy ? 120 : 200, heavy ? 0.18 : 0.1, { type: 'square', vol: 0.12, to: 50 })
  },
  block: () => {
    tone(1400, 0.05, { type: 'triangle', vol: 0.12 })
    noise(0.06, { vol: 0.12, freq: 4000, type: 'highpass' })
  },
  proj: () => {
    tone(220, 0.3, { type: 'sawtooth', vol: 0.07, to: 660 })
    noise(0.25, { vol: 0.08, freq: 2400, type: 'bandpass' })
  },
  special: () => tone(330, 0.12, { type: 'square', vol: 0.06, to: 520 }),
  super: () => {
    ;[262, 330, 392, 523].forEach((f, i) => tone(f, 0.5, { type: 'sawtooth', vol: 0.06, delay: i * 0.05 }))
    noise(0.6, { vol: 0.12, freq: 800, delay: 0.1 })
  },
  jump: () => tone(300, 0.08, { type: 'triangle', vol: 0.05, to: 500 }),
  land: (heavy) => noise(heavy ? 0.25 : 0.07, { vol: heavy ? 0.3 : 0.08, freq: heavy ? 400 : 700 }),
  throwHit: () => {
    noise(0.35, { vol: 0.45, freq: 500 })
    tone(90, 0.3, { type: 'square', vol: 0.14, to: 40 })
  },
  clash: () => {
    tone(880, 0.2, { type: 'triangle', vol: 0.12, to: 1400 })
    noise(0.2, { vol: 0.15, freq: 3000, type: 'highpass' })
  },
  teleport: () => tone(900, 0.2, { type: 'sine', vol: 0.1, to: 200 }),
  quake: () => {
    noise(0.9, { vol: 0.5, freq: 200 })
    tone(60, 0.8, { type: 'sawtooth', vol: 0.12, to: 30 })
  },
  counter: () => {
    tone(1200, 0.09, { type: 'square', vol: 0.08 })
    tone(1600, 0.12, { type: 'square', vol: 0.07, delay: 0.07 })
  },
  armor: () => tone(600, 0.08, { type: 'square', vol: 0.08, to: 400 }),
  ko: () => {
    noise(0.8, { vol: 0.5, freq: 600 })
    tone(220, 1.0, { type: 'sawtooth', vol: 0.12, to: 40 })
  },
  round: () => {
    tone(523, 0.12, { type: 'square', vol: 0.08 })
    tone(659, 0.12, { type: 'square', vol: 0.08, delay: 0.12 })
  },
  fight: () => {
    tone(392, 0.1, { type: 'square', vol: 0.1 })
    tone(784, 0.35, { type: 'square', vol: 0.1, delay: 0.1 })
    noise(0.3, { vol: 0.12, freq: 2000, delay: 0.1 })
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.5 : 0.14, { type: 'square', vol: 0.08, delay: i * 0.12 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.1, delay: i * 0.18 })),
  move: () => tone(660, 0.04, { type: 'square', vol: 0.05 }),
  select: () => {
    tone(784, 0.07, { type: 'square', vol: 0.07 })
    tone(1175, 0.12, { type: 'square', vol: 0.07, delay: 0.06 })
  },
}

// ---- 배경음: 무대마다 조금 다른 베이스·멜로디 + 드럼 ----
const SONGS = [
  { bpm: 150, bass: [45, 45, 52, 45, 48, 48, 50, 52], lead: [69, 72, 74, 76, 74, 72, 69, 67] }, // 도장
  { bpm: 160, bass: [40, 40, 47, 40, 43, 43, 45, 47], lead: [64, 67, 71, 72, 71, 67, 64, 62] }, // 네온
  { bpm: 140, bass: [43, 43, 50, 43, 47, 47, 48, 50], lead: [67, 71, 74, 72, 71, 69, 67, 66] }, // 항구
  { bpm: 132, bass: [38, 38, 45, 38, 41, 41, 43, 45], lead: [62, 65, 69, 67, 65, 62, 60, 62] }, // 대나무
  { bpm: 168, bass: [36, 36, 43, 36, 39, 39, 41, 42], lead: [60, 63, 67, 66, 63, 60, 59, 60] }, // 신전
  { bpm: 120, bass: [45, 45, 48, 48, 43, 43, 47, 47], lead: [76, 74, 72, 74, 76, 79, 76, 74] }, // 메뉴
]
let bgm = null
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)

export function playMusic(idx) {
  stopMusic()
  if (!ac) return
  const song = SONGS[idx] || SONGS[0]
  const out = ac.createGain()
  out.gain.value = 0.32
  out.connect(master)
  const stepDur = 60 / song.bpm / 2
  let stepI = 0
  let next = ac.currentTime + 0.05
  const timer = setInterval(() => {
    if (!ac) return
    while (next < ac.currentTime + 0.2) {
      const i = stepI % 16
      const bar = Math.floor(stepI / 16) % 4
      const delay = next - ac.currentTime
      const b = song.bass[(i >> 1) % 8] + (bar === 2 ? 5 : bar === 3 ? 7 : 0)
      if (i % 2 === 0) tone(mtof(b), stepDur * 1.6, { type: 'sawtooth', vol: 0.09, delay, out })
      if (i % 4 === 0) {
        tone(150, 0.12, { type: 'sine', vol: 0.35, to: 45, delay, out })
      }
      if (i % 8 === 4) noise(0.12, { vol: 0.22, freq: 1800, type: 'bandpass', delay, out })
      noise(0.03, { vol: 0.05, freq: 8000, type: 'highpass', delay, out })
      if (bar % 2 === 1 && i % 2 === 0) {
        const n = song.lead[(i >> 1) % 8] + (bar === 3 ? 2 : 0)
        tone(mtof(n), stepDur * 1.8, { type: 'square', vol: 0.045, delay, out })
      }
      stepI++
      next += stepDur
    }
  }, 60)
  bgm = { timer, out }
}
export function stopMusic() {
  if (!bgm) return
  clearInterval(bgm.timer)
  try {
    bgm.out.gain.setTargetAtTime(0, ac.currentTime, 0.1)
  } catch {
    /* noop */
  }
  bgm = null
}
