// 육상 효과음 · 배경음악 (WebAudio 합성, 외부 파일 없음)
let ac = null
let master = null
let comp = null
let musicBus = null
let noiseBuf = null
let muted = false
try { muted = localStorage.getItem('trackfield-mute') === '1' } catch { /* noop */ }

export function unlock() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      comp = ac.createDynamicsCompressor(); comp.connect(ac.destination)
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(comp)
      musicBus = ac.createGain(); musicBus.gain.value = 1.4; musicBus.connect(master)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } catch { ac = null }
  }
  if (ac && ac.state === 'suspended') ac.resume()
}
export function toggleMute() {
  muted = !muted
  try { localStorage.setItem('trackfield-mute', muted ? '1' : '0') } catch { /* noop */ }
  if (master) master.gain.value = muted ? 0 : 0.9
  return muted
}
export const isMuted = () => muted

function tone(freq, dur, { type = 'sine', vol = 0.1, to = null, delay = 0, bus = null } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const o = ac.createOscillator(); o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g); g.connect(bus || master)
  o.start(t); o.stop(t + dur + 0.05)
}
function noise(dur, { vol = 0.1, freq = 1500, to = null, type = 'lowpass', q = 1, delay = 0, attack = 0.005, bus = null } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q
  f.frequency.setValueAtTime(freq, t)
  if (to) f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f); f.connect(g); g.connect(bus || master)
  s.start(t); s.stop(t + dur + 0.05)
}

export const sfx = {
  click: () => tone(660, 0.05, { type: 'triangle', vol: 0.06 }),
  marks: () => { tone(520, 0.12, { type: 'triangle', vol: 0.1 }) },
  set: () => { tone(520, 0.12, { type: 'triangle', vol: 0.1 }); tone(520, 0.12, { type: 'triangle', vol: 0.1, delay: 0.28 }) },
  gun: () => { noise(0.25, { vol: 0.6, freq: 5000, to: 500, type: 'bandpass', q: 0.6 }); tone(180, 0.18, { type: 'square', vol: 0.18, to: 60 }); noise(0.9, { vol: 0.08, freq: 900, to: 300, delay: 0.1 }) },
  falseStart: () => { tone(220, 0.35, { type: 'sawtooth', vol: 0.12 }); tone(160, 0.35, { type: 'sawtooth', vol: 0.12, delay: 0.3 }) },
  step: (v = 8) => { noise(0.045, { vol: 0.05 + Math.min(0.05, v * 0.004), freq: 900 + v * 40, type: 'bandpass', q: 1.2 }); tone(90, 0.05, { type: 'sine', vol: 0.05 }) },
  jump: () => { noise(0.28, { vol: 0.12, freq: 600, to: 2500, type: 'bandpass', q: 0.8 }); tone(300, 0.2, { type: 'triangle', vol: 0.06, to: 520 }) },
  clear: () => { noise(0.2, { vol: 0.07, freq: 3000, to: 1000, type: 'highpass' }) },
  hit: () => { noise(0.25, { vol: 0.3, freq: 700, to: 140 }); tone(110, 0.22, { type: 'square', vol: 0.12, to: 55 }) },
  land: () => { noise(0.12, { vol: 0.09, freq: 500, to: 200 }) },
  sand: () => { noise(0.5, { vol: 0.28, freq: 1800, to: 300 }); tone(70, 0.3, { type: 'sine', vol: 0.12, to: 40 }) },
  throw: () => { noise(0.6, { vol: 0.14, freq: 500, to: 3500, type: 'bandpass', q: 0.7 }); tone(220, 0.4, { type: 'triangle', vol: 0.05, to: 640 }) },
  stick: () => { tone(150, 0.12, { type: 'square', vol: 0.12, to: 70 }); noise(0.15, { vol: 0.2, freq: 1200, to: 200 }) },
  foul: () => { tone(200, 0.5, { type: 'sawtooth', vol: 0.13, to: 140 }); tone(150, 0.5, { type: 'sawtooth', vol: 0.1, delay: 0.1 }) },
  finish: () => { noise(0.4, { vol: 0.12, freq: 4000, to: 800, type: 'bandpass', q: 0.6 }) },
  cheer: (big = 1) => { noise(1.4 * big, { vol: 0.09 * big, freq: 1400, to: 2600, type: 'bandpass', q: 0.4, attack: 0.25 }); noise(1.2 * big, { vol: 0.05 * big, freq: 3200, type: 'bandpass', q: 0.5, attack: 0.3, delay: 0.1 }) },
  medal: (kind) => { const n = kind === 'gold' ? [523, 659, 784, 1047] : kind === 'silver' ? [440, 554, 659] : [392, 494, 587]; n.forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.11, delay: i * 0.12 })); tone(n[n.length - 1] / 2, 0.8, { type: 'sine', vol: 0.08, delay: n.length * 0.12 }) },
  lose: () => { [392, 349, 311].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.09, delay: i * 0.15 })) },
  record: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.05, delay: i * 0.07 })) },
}

// ---- 배경음악: 경쾌한 경기장 행진곡 (C장조, 어택과 함께 템포가 오른다) ----
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
const PROG = [[48, [0, 4, 7]], [45, [0, 3, 7]], [41, [0, 4, 7]], [43, [0, 4, 7]]] // C Am F G
const MEL = [[[0, 76], [3, 79], [6, 76], [8, 72], [11, 74]], [[0, 72], [3, 76], [6, 72], [8, 69], [11, 72]], [[0, 69], [3, 72], [6, 77], [8, 76], [11, 72]], [[0, 74], [3, 71], [6, 74], [8, 79], [12, 74]]]
const music = { on: false, timer: null, next: 0, step: 0, bpm: 112, intensity: 0.3, target: 0.3 }
function schedule() {
  if (!ac || !music.on) return
  music.intensity += (music.target - music.intensity) * 0.1
  const I = music.intensity
  music.bpm += (104 + 28 * I - music.bpm) * 0.1
  const s16 = 60 / music.bpm / 4
  while (music.next < ac.currentTime + 0.3) {
    const d = Math.max(0, music.next - ac.currentTime)
    const k = music.step % 16
    const bar = Math.floor(music.step / 16) % 4
    const [root, ints] = PROG[bar]
    const B = { bus: musicBus, delay: d }
    if (k % 4 === 0) tone(mtof(root), s16 * 3, { type: 'triangle', vol: 0.13, ...B })
    if (k % 8 === 4) tone(mtof(root + 7), s16 * 2, { type: 'triangle', vol: 0.09, ...B })
    if (k === 0 || k === 6 || k === 10) for (const iv of ints) tone(mtof(root + 24 + iv), s16 * 1.4, { type: 'square', vol: 0.016, ...B })
    for (const [pos, m] of MEL[bar]) if (k === pos) tone(mtof(m), s16 * 2.6, { type: 'triangle', vol: 0.07 + I * 0.03, ...B })
    if (k % 8 === 0) tone(120, 0.14, { type: 'sine', vol: 0.2, to: 45, ...B })
    if (I > 0.4 && k % 8 === 4) noise(0.1, { vol: 0.12, freq: 2400, type: 'bandpass', q: 0.8, ...B })
    if (k % 2 === 0) noise(0.03, { vol: 0.035, freq: 7500, type: 'highpass', ...B })
    music.next += s16
    music.step++
  }
}
export const bgm = {
  start() { if (!ac || music.on) return; music.on = true; music.step = 0; music.next = ac.currentTime + 0.1; music.timer = setInterval(schedule, 100) },
  stop() { music.on = false; if (music.timer) clearInterval(music.timer); music.timer = null },
  setIntensity(v) { music.target = Math.max(0, Math.min(1, v)) },
  get on() { return music.on },
}
