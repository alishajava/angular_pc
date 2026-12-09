// 효과음 · 배경음악 (WebAudio 합성)
let ac = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null
let muted = false
try { muted = localStorage.getItem('shmup-mute') === '1' } catch { /* noop */ }
export function unlock() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination)
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(comp)
      musicBus = ac.createGain(); musicBus.gain.value = 0.9; musicBus.connect(master)
      sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } catch { ac = null }
  }
  if (ac && ac.state === 'suspended') ac.resume()
}
export function toggleMute() { muted = !muted; try { localStorage.setItem('shmup-mute', muted ? '1' : '0') } catch { /* noop */ } if (master) master.gain.value = muted ? 0 : 0.85; return muted }
export const isMuted = () => muted
function tone(f, dur, { type = 'square', vol = 0.1, to = null, delay = 0, bus = null } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t)
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur)
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.05)
}
function noise(dur, { vol = 0.1, freq = 1500, to = null, type = 'lowpass', q = 1, delay = 0, bus = null } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t)
  if (to) f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur)
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f); f.connect(g); g.connect(bus || sfxBus); s.start(t); s.stop(t + dur + 0.05)
}
let lastShot = 0, lastHit = 0, lastExp = 0
export const sfx = {
  shot(w) { if (!ac) return; const n = ac.currentTime; if (n - lastShot < 0.07) return; lastShot = n; if (w === 'laser') tone(1400, 0.06, { type: 'sawtooth', vol: 0.025, to: 700 }); else tone(880, 0.04, { type: 'square', vol: 0.02, to: 520 }) },
  hit() { if (!ac) return; const n = ac.currentTime; if (n - lastHit < 0.05) return; lastHit = n; noise(0.04, { vol: 0.05, freq: 3000, type: 'highpass' }) },
  explode(big) { if (!ac) return; const n = ac.currentTime; if (!big && n - lastExp < 0.05) return; lastExp = n; noise(big ? 0.9 : 0.35, { vol: big ? 0.4 : 0.18, freq: big ? 1600 : 2200, to: 120 }); tone(big ? 90 : 160, big ? 0.7 : 0.25, { type: 'sine', vol: big ? 0.3 : 0.12, to: 35 }) },
  hurt() { tone(300, 0.25, { type: 'sawtooth', vol: 0.14, to: 80 }); noise(0.3, { vol: 0.2, freq: 900, to: 200 }) },
  death() { noise(1.2, { vol: 0.45, freq: 2000, to: 80 }); tone(400, 1.0, { type: 'sawtooth', vol: 0.12, to: 40 }) },
  power() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.06, delay: i * 0.05 })) },
  item() { tone(988, 0.08, { type: 'triangle', vol: 0.09 }); tone(1319, 0.12, { type: 'triangle', vol: 0.08, delay: 0.06 }) },
  weapon() { [660, 880, 1320].forEach((f, i) => tone(f, 0.1, { type: 'sawtooth', vol: 0.05, delay: i * 0.05 })) },
  medal() { tone(1568, 0.06, { type: 'triangle', vol: 0.06 }); tone(2093, 0.08, { type: 'triangle', vol: 0.05, delay: 0.04 }) },
  graze() { tone(2400, 0.03, { type: 'sine', vol: 0.02 }) },
  bomb() { noise(1.4, { vol: 0.5, freq: 400, to: 3000, type: 'bandpass', q: 0.5 }); tone(60, 1.2, { type: 'sine', vol: 0.4, to: 30 }); tone(220, 0.9, { type: 'sawtooth', vol: 0.08, to: 880 }) },
  warning() { for (let i = 0; i < 3; i++) { tone(880, 0.35, { type: 'square', vol: 0.08, delay: i * 0.8 }); tone(660, 0.35, { type: 'square', vol: 0.08, delay: i * 0.8 + 0.4 }) } },
  clear() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.07, delay: i * 0.11 })) },
  extend() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.1, delay: i * 0.08 })) },
  gameover() { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.1, delay: i * 0.25 })) },
  click() { tone(700, 0.04, { type: 'triangle', vol: 0.06 }) },
}

// ---------- 배경음악 ----------
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
// 스테이지마다 진행·템포·리드가 다르다
const SONGS = [
  { bpm: 138, prog: [[45, 0], [41, 1], [43, 1], [40, 0]], mel: [[0, 76], [3, 79], [6, 81], [10, 79], [12, 76]], lead: 'square' }, // Am F G Em
  { bpm: 128, prog: [[40, 0], [36, 1], [38, 1], [35, 0]], mel: [[0, 71], [4, 74], [6, 76], [8, 74], [12, 71]], lead: 'sawtooth' },
  { bpm: 146, prog: [[38, 0], [34, 1], [36, 1], [33, 0]], mel: [[0, 74], [2, 77], [4, 79], [8, 81], [11, 79], [14, 77]], lead: 'square' },
  { bpm: 132, prog: [[42, 0], [38, 1], [40, 1], [37, 0]], mel: [[0, 78], [3, 81], [6, 83], [8, 81], [12, 78]], lead: 'sawtooth' },
]
const BOSS = { bpm: 160, prog: [[40, 0], [40, 0], [41, 1], [39, 1]], mel: [[0, 76], [2, 75], [4, 76], [6, 79], [8, 76], [10, 75], [12, 72], [14, 71]], lead: 'sawtooth' }
const music = { on: false, timer: null, next: 0, step: 0, song: SONGS[0] }
function sched() {
  if (!ac || !music.on) return
  const sg = music.song
  const s16 = 60 / sg.bpm / 4
  while (music.next < ac.currentTime + 0.25) {
    const d = Math.max(0, music.next - ac.currentTime)
    const k = music.step % 16, bar = Math.floor(music.step / 16) % 4
    const [root, maj] = sg.prog[bar]
    const B = { bus: musicBus, delay: d }
    // 달리는 베이스 (8분음표 옥타브)
    if (k % 2 === 0) tone(mtof(root + (k % 4 === 2 ? 12 : 0)), s16 * 1.6, { type: 'sawtooth', vol: 0.06, ...B })
    // 킥 · 스네어 · 하이햇
    if (k % 4 === 0) tone(130, 0.12, { type: 'sine', vol: 0.22, to: 40, ...B })
    if (k === 4 || k === 12) noise(0.12, { vol: 0.12, freq: 2200, type: 'bandpass', q: 0.8, ...B })
    if (k % 2 === 1) noise(0.03, { vol: 0.03, freq: 8000, type: 'highpass', ...B })
    // 화음 펄스
    if (k % 4 === 2) for (const iv of [0, maj ? 4 : 3, 7]) tone(mtof(root + 24 + iv), s16 * 1.2, { type: 'square', vol: 0.012, ...B })
    // 리드 (두 마디에 한 번)
    if (bar % 2 === 0) for (const [pos, m] of sg.mel) if (k === pos) { tone(mtof(m + (bar === 2 ? -2 : 0)), s16 * 2.2, { type: sg.lead, vol: 0.035, ...B }); tone(mtof(m + 12), s16 * 1.4, { type: 'triangle', vol: 0.02, ...B }) }
    // 아르페지오
    if (bar % 2 === 1) tone(mtof(root + 24 + [0, maj ? 4 : 3, 7, 12][k % 4]), s16 * 0.9, { type: 'triangle', vol: 0.035, ...B })
    music.next += s16; music.step++
  }
}
export const bgm = {
  play(which) {
    if (!ac) return
    music.song = which === 'boss' ? BOSS : SONGS[which] || SONGS[0]
    music.step = 0; music.next = ac.currentTime + 0.05
    if (!music.on) { music.on = true; music.timer = setInterval(sched, 80) }
  },
  stop() { music.on = false; clearInterval(music.timer); music.timer = null },
}
