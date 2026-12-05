// 소리: 파일 없이 WebAudio 로 합성 (효과음 + 상황에 따라 변하는 배경음악)
let ac = null
let muted = false
let noiseBuf = null
let master = null
let sfxBus = null
let musicBus = null
export const isMuted = () => muted
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; return muted }
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination)
      sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master)
      musicBus = ac.createGain(); musicBus.gain.value = 0.8; musicBus.connect(master)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } else if (ac.state === 'suspended') ac.resume()
  } catch { ac = null }
}
// pan: -1(왼쪽) ~ 1(오른쪽), bus: 기본은 효과음 버스
function route(node, pan, bus) {
  let out = node
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(p); out = p }
  out.connect(bus || sfxBus)
}
function tone(f, dur, { type = 'sine', vol = 0.1, to = null, delay = 0, pan = 0, bus = null, attack = 0.01 } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g)
  route(g, pan, bus)
  o.start(t)
  o.stop(t + dur + 0.03)
}
function noise(dur, { vol = 0.1, freq = 1500, to = null, type = 'lowpass', q = 1, delay = 0, pan = 0, bus = null } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const s = ac.createBufferSource()
  s.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(freq, t)
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur)
  s.connect(f).connect(g)
  route(g, pan, bus)
  s.start(t, Math.random() * 0.5, dur + 0.05)
}
// 같은 소리가 한꺼번에 쏟아지지 않게 간격 제한
const last = {}
const gate = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return false; last[k] = n; return true }

export const sfx = {
  click: () => tone(640, 0.05, { type: 'triangle', vol: 0.07 }),
  buy: () => { tone(880, 0.07, { type: 'square', vol: 0.05 }); tone(1320, 0.12, { type: 'square', vol: 0.05, delay: 0.06 }); noise(0.05, { vol: 0.05, freq: 5000, type: 'highpass', delay: 0.02 }) },
  deny: () => tone(200, 0.15, { type: 'sawtooth', vol: 0.06, to: 130 }),
  move: () => tone(420, 0.04, { type: 'triangle', vol: 0.04 }),
  hit: () => { noise(0.07, { vol: 0.1, freq: 1800 }); tone(220, 0.06, { type: 'square', vol: 0.04, to: 120 }) },
  hurt: () => { noise(0.14, { vol: 0.14, freq: 700 }); tone(140, 0.14, { type: 'sawtooth', vol: 0.06, to: 80 }) },
  cast: (kind) => {
    if (kind === 'skillshot') { noise(0.2, { vol: 0.11, freq: 1800, to: 4200, type: 'bandpass', q: 1.2 }); tone(500, 0.18, { type: 'triangle', vol: 0.07, to: 950 }); tone(1100, 0.12, { type: 'sine', vol: 0.03, delay: 0.04 }) }
    else if (kind === 'ground') { tone(300, 0.34, { type: 'sine', vol: 0.09, to: 720 }); noise(0.34, { vol: 0.06, freq: 900, to: 2400, type: 'bandpass' }); tone(900, 0.2, { type: 'triangle', vol: 0.04, delay: 0.1, to: 1500 }) }
    else if (kind === 'dash' || kind === 'leap') { noise(0.2, { vol: 0.14, freq: 1400, to: 3600, type: 'bandpass', q: 0.8 }); tone(260, 0.16, { type: 'sawtooth', vol: 0.06, to: 640 }); tone(90, 0.14, { type: 'sine', vol: 0.1, to: 50, delay: 0.1 }) }
    else if (kind === 'selfaoe') { noise(0.28, { vol: 0.15, freq: 1200, to: 300 }); tone(120, 0.26, { type: 'square', vol: 0.08, to: 60 }); tone(340, 0.18, { type: 'triangle', vol: 0.05, to: 700, delay: 0.03 }) }
    else if (kind === 'buff') { tone(523, 0.12, { type: 'triangle', vol: 0.07 }); tone(784, 0.2, { type: 'triangle', vol: 0.07, delay: 0.08 }); tone(1047, 0.26, { type: 'sine', vol: 0.04, delay: 0.16 }) }
    else tone(600, 0.1, { type: 'triangle', vol: 0.06, to: 1000 })
  },
  explode: () => { noise(0.55, { vol: 0.22, freq: 1100, to: 200 }); tone(90, 0.45, { type: 'sine', vol: 0.18, to: 40 }); noise(0.2, { vol: 0.12, freq: 4500, type: 'highpass' }) },
  kill: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, { type: 'triangle', vol: 0.08, delay: i * 0.07 })); tone(1568, 0.3, { type: 'sine', vol: 0.04, delay: 0.28 }) },
  death: () => { tone(300, 0.8, { type: 'sawtooth', vol: 0.1, to: 80 }); noise(0.6, { vol: 0.12, freq: 800, to: 120 }); tone(70, 0.7, { type: 'sine', vol: 0.15, to: 35 }) },
  level: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, { type: 'square', vol: 0.05, delay: i * 0.06 })); tone(1568, 0.4, { type: 'triangle', vol: 0.05, delay: 0.3 }) },
  turret: () => { noise(0.8, { vol: 0.27, freq: 900, to: 150 }); tone(70, 0.7, { type: 'sine', vol: 0.22, to: 32 }); [392, 330, 262].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.07, delay: 0.3 + i * 0.12 })) },
  win: () => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.1, delay: i * 0.13 })); [262, 330, 392].forEach((f) => tone(f, 1.2, { type: 'sine', vol: 0.08, delay: 0.7 })) },
  lose: () => { [392, 330, 262, 196, 147].forEach((f, i) => tone(f, 0.34, { type: 'triangle', vol: 0.1, delay: i * 0.22 })); tone(73, 1.3, { type: 'sine', vol: 0.12, delay: 0.8, to: 55 }) },
  recall: () => { tone(700, 0.55, { type: 'sine', vol: 0.05, to: 1400 }); tone(1400, 0.5, { type: 'triangle', vol: 0.03, to: 2100, delay: 0.1 }) },

  // ---- 일반공격 ----
  // 휘두르기/발사: 챔피언 종류에 따라 다르다 (melee 칼·방패 / arrow 활 / magic 마법)
  attack: (kind, vol = 1, pan = 0) => {
    if (!gate('atk' + kind + (vol < 1 ? 'q' : ''), vol < 1 ? 120 : 60)) return
    if (kind === 'melee') { noise(0.14, { vol: 0.16 * vol, freq: 900, to: 3800, type: 'bandpass', q: 0.9, pan }); tone(180, 0.09, { type: 'triangle', vol: 0.05 * vol, to: 90, pan }) }
    else if (kind === 'arrow') { tone(1000, 0.12, { type: 'triangle', vol: 0.07 * vol, to: 260, pan }); noise(0.1, { vol: 0.09 * vol, freq: 2400, to: 5200, type: 'bandpass', q: 1.4, pan }); tone(140, 0.05, { type: 'square', vol: 0.03 * vol, pan }) }
    else if (kind === 'magic') { tone(680, 0.16, { type: 'sine', vol: 0.07 * vol, to: 1300, pan }); tone(1360, 0.12, { type: 'triangle', vol: 0.03 * vol, to: 2000, delay: 0.03, pan }); noise(0.08, { vol: 0.04 * vol, freq: 4800, type: 'highpass', pan }) }
    else if (kind === 'minion') { tone(300, 0.05, { type: 'square', vol: 0.025 * vol, to: 200, pan }) }
    else if (kind === 'turret') { tone(150, 0.3, { type: 'sawtooth', vol: 0.09 * vol, to: 60, pan }); noise(0.22, { vol: 0.12 * vol, freq: 2600, to: 400, type: 'bandpass', pan }) }
  },
  // 맞았을 때: 대상 종류별 타격음. mine=내가 한 공격이면 크게
  impact: (target, mine = true, pan = 0) => {
    const v = mine ? 1 : 0.45
    if (!gate('imp' + target + (mine ? 'm' : 'o'), mine ? 40 : 110)) return
    if (target === 'champ') { noise(0.1, { vol: 0.16 * v, freq: 700, to: 250, pan }); tone(140, 0.12, { type: 'sine', vol: 0.12 * v, to: 60, pan }); tone(1400, 0.04, { type: 'square', vol: 0.03 * v, pan }) }
    else if (target === 'minion') { tone(320, 0.07, { type: 'square', vol: 0.05 * v, to: 130, pan }); noise(0.06, { vol: 0.08 * v, freq: 1500, pan }) }
    else { tone(900, 0.2, { type: 'triangle', vol: 0.06 * v, to: 700, pan }); tone(1330, 0.16, { type: 'triangle', vol: 0.04 * v, to: 1100, pan }); noise(0.12, { vol: 0.1 * v, freq: 2800, type: 'bandpass', pan }); tone(110, 0.1, { type: 'sine', vol: 0.1 * v, to: 60, pan }) }
  },
  // 공격 명령(적 우클릭) 확인음
  attackOrder: () => { tone(760, 0.05, { type: 'square', vol: 0.05 }); tone(1140, 0.08, { type: 'square', vol: 0.045, delay: 0.045 }); noise(0.06, { vol: 0.06, freq: 3500, type: 'highpass', delay: 0.03 }) },
  // 막타(CS) 골드 소리
  coin: () => { tone(1568, 0.07, { type: 'square', vol: 0.045 }); tone(2093, 0.16, { type: 'square', vol: 0.04, delay: 0.06 }) },
  // 연속 처치·첫 처치 알림
  streak: (n) => { const base = [523, 659, 784, 988, 1175]; for (let i = 0; i < Math.min(5, n + 1); i++) tone(base[i], 0.16, { type: 'sawtooth', vol: 0.05, delay: i * 0.07 }); tone(base[Math.min(4, n)] * 2, 0.45, { type: 'triangle', vol: 0.05, delay: 0.1 + n * 0.05 }) },
  respawn: () => { tone(262, 0.3, { type: 'triangle', vol: 0.07 }); tone(523, 0.4, { type: 'triangle', vol: 0.07, delay: 0.15 }); tone(784, 0.5, { type: 'sine', vol: 0.05, delay: 0.3 }) },
  heart: () => { tone(60, 0.12, { type: 'sine', vol: 0.18, to: 40 }); tone(55, 0.12, { type: 'sine', vol: 0.14, to: 38, delay: 0.17 }) },
  nexusHit: () => { noise(0.6, { vol: 0.2, freq: 700, to: 120 }); tone(55, 0.6, { type: 'sine', vol: 0.2, to: 30 }); tone(220, 0.5, { type: 'sawtooth', vol: 0.05, to: 110 }) },
  ready: () => { tone(1320, 0.06, { type: 'triangle', vol: 0.04 }); tone(1760, 0.08, { type: 'triangle', vol: 0.035, delay: 0.05 }) },
}

// ================= 배경음악 =================
// A단조. 평화로울 땐 Am-F-C-G, 교전이 격해지면 Am-F-Dm-E 로 바뀌고 템포·리듬·멜로디 층이 더해진다.
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
const PROG_CALM = [[57, [0, 3, 7]], [53, [0, 4, 7]], [48, [0, 4, 7]], [55, [0, 4, 7]]]
const PROG_FIGHT = [[57, [0, 3, 7]], [53, [0, 4, 7]], [50, [0, 3, 7]], [52, [0, 4, 7]]]
const LEAD = [[0, 12], [3, 14], [6, 16], [8, 19], [11, 16]] // [16분음표 위치, 코드 루트 위 반음 수]
const music = { on: false, timer: null, next: 0, step: 0, intensity: 0.15, target: 0.15, bpm: 88, prog: PROG_CALM, duckT: 0 }
function pad(freq, dur, vol) {
  if (!ac) return
  const t = ac.currentTime + 0.02
  const g = ac.createGain()
  const f = ac.createBiquadFilter()
  f.type = 'lowpass'; f.frequency.value = 900 + music.intensity * 900
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  for (const det of [-6, 6]) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det
    o.connect(f); o.start(t); o.stop(t + dur + 0.05)
  }
  f.connect(g); g.connect(musicBus)
}
function musicSchedule() {
  if (!ac || !music.on) return
  music.intensity += (music.target - music.intensity) * 0.08
  const I = music.intensity
  music.bpm += ((88 + 24 * I) - music.bpm) * 0.1
  const s16 = 60 / music.bpm / 4
  musicBus.gain.value = (muted ? 0 : 0.8) * (music.duckT > ac.currentTime ? 0.35 : 1)
  while (music.next < ac.currentTime + 0.35) {
    const d = Math.max(0, music.next - ac.currentTime)
    const k = music.step % 16
    const bar = Math.floor(music.step / 16) % 4
    if (k === 0 && bar === 0) music.prog = I > 0.5 ? PROG_FIGHT : PROG_CALM
    const [root, ints] = music.prog[bar]
    // 패드: 마디마다 코드
    if (k === 0) for (const iv of ints) pad(mtof(root + 12 + iv), s16 * 16, 0.012 + I * 0.006)
    // 베이스
    if (k % 4 === 0) tone(mtof(root - 12), s16 * 3.2, { type: 'triangle', vol: 0.085, delay: d, bus: musicBus })
    if (I > 0.4 && k % 8 === 6) tone(mtof(root - 5), s16 * 1.6, { type: 'triangle', vol: 0.06, delay: d, bus: musicBus })
    // 아르페지오
    if (I > 0.22 && k % 2 === 0) { const iv = ints[((k / 2) | 0) % 3]; tone(mtof(root + 24 + iv), s16 * 1.7, { type: 'triangle', vol: 0.026 + I * 0.014, delay: d, bus: musicBus }) }
    // 드럼
    if (I > 0.12 && (k === 0 || k === 8 || (I > 0.7 && k === 10))) tone(130, 0.14, { type: 'sine', vol: 0.12, to: 42, delay: d, bus: musicBus })
    if (I > 0.3 && (k === 4 || k === 12)) noise(0.12, { vol: 0.07, freq: 2200, type: 'bandpass', q: 0.7, delay: d, bus: musicBus })
    if (I > 0.2 && k % 2 === 0) noise(0.03, { vol: 0.02 + (k % 4 === 2 ? 0.012 : 0), freq: 7000, type: 'highpass', delay: d, bus: musicBus })
    if (I > 0.7 && k % 2 === 1) noise(0.025, { vol: 0.015, freq: 7500, type: 'highpass', delay: d, bus: musicBus })
    if (I > 0.6 && bar === 3 && k >= 12) tone(180 - (k - 12) * 18, 0.1, { type: 'sine', vol: 0.06, to: 100, delay: d, bus: musicBus }) // 마디 끝 톰
    // 리드: 교전이 격해지면 영웅적인 멜로디
    if (I > 0.5 && bar % 2 === 0) for (const [pos, iv] of LEAD) if (k === pos) tone(mtof(root + iv + 12), s16 * 2.4, { type: 'square', vol: 0.02 + (I - 0.5) * 0.02, delay: d, bus: musicBus })
    music.next += s16
    music.step++
  }
}
export const bgm = {
  start() {
    if (!ac || music.on) return
    music.on = true; music.step = 0; music.next = ac.currentTime + 0.1; music.intensity = music.target = 0.15
    music.timer = setInterval(musicSchedule, 100)
  },
  stop() { music.on = false; if (music.timer) clearInterval(music.timer); music.timer = null },
  // 0~1: 높을수록 템포가 빨라지고 층이 쌓인다
  setIntensity(v) { music.target = Math.max(0, Math.min(1, v)) },
  duck(sec = 2.5) { if (ac) music.duckT = ac.currentTime + sec },
  get on() { return music.on },
}
