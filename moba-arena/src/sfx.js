// 소리: 파일 없이 WebAudio 로 합성 (효과음 + 상황에 따라 변하는 배경음악)
let ac = null
let muted = false
let noiseBuf = null
let master = null
let sfxBus = null
let musicBus = null
let musicAn = null
export const isMuted = () => muted
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; return muted }
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      master = ac.createGain(); master.gain.value = muted ? 0 : 1
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18
      master.connect(comp); comp.connect(ac.destination) // 음악+효과음이 겹쳐도 깨지지 않게
      sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master)
      musicBus = ac.createGain(); musicBus.gain.value = 2.0; musicBus.connect(master)
      musicAn = ac.createAnalyser(); musicAn.fftSize = 1024; musicBus.connect(musicAn) // 음악 신호 크기 측정(점검용)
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
    if (kind === 'melee') { noise(0.17, { vol: 0.38 * vol, freq: 700, to: 4200, type: 'bandpass', q: 0.8, pan }); tone(200, 0.12, { type: 'triangle', vol: 0.12 * vol, to: 80, pan }); noise(0.06, { vol: 0.12 * vol, freq: 6000, type: 'highpass', pan, delay: 0.03 }) }
    else if (kind === 'arrow') { tone(1100, 0.14, { type: 'triangle', vol: 0.16 * vol, to: 240, pan }); noise(0.12, { vol: 0.2 * vol, freq: 2200, to: 5600, type: 'bandpass', q: 1.2, pan }); tone(150, 0.07, { type: 'square', vol: 0.08 * vol, to: 70, pan }) }
    else if (kind === 'magic') { tone(620, 0.2, { type: 'sine', vol: 0.18 * vol, to: 1400, pan }); tone(1240, 0.15, { type: 'triangle', vol: 0.08 * vol, to: 2200, delay: 0.03, pan }); noise(0.1, { vol: 0.1 * vol, freq: 5000, type: 'highpass', pan }) }
    else if (kind === 'minion') { tone(320, 0.06, { type: 'square', vol: 0.05 * vol, to: 200, pan }) }
    else if (kind === 'turret') { tone(150, 0.32, { type: 'sawtooth', vol: 0.18 * vol, to: 55, pan }); noise(0.24, { vol: 0.24 * vol, freq: 2600, to: 400, type: 'bandpass', pan }) }
  },
  // 맞았을 때: 대상 종류별 타격음. mine=내가 한 공격이면 크게
  impact: (target, mine = true, pan = 0) => {
    const v = mine ? 1 : 0.5
    if (!gate('imp' + target + (mine ? 'm' : 'o'), mine ? 35 : 110)) return
    if (target === 'champ') { noise(0.13, { vol: 0.42 * v, freq: 800, to: 220, pan }); tone(95, 0.16, { type: 'sine', vol: 0.34 * v, to: 42, pan }); tone(1700, 0.05, { type: 'square', vol: 0.07 * v, pan }); noise(0.05, { vol: 0.2 * v, freq: 5200, type: 'highpass', pan }) }
    else if (target === 'minion') { tone(380, 0.09, { type: 'square', vol: 0.13 * v, to: 110, pan }); noise(0.08, { vol: 0.2 * v, freq: 1600, to: 500, pan }); tone(110, 0.08, { type: 'sine', vol: 0.18 * v, to: 55, pan }) }
    else { tone(900, 0.24, { type: 'triangle', vol: 0.12 * v, to: 650, pan }); tone(1330, 0.2, { type: 'triangle', vol: 0.08 * v, to: 1000, pan }); noise(0.14, { vol: 0.24 * v, freq: 2800, type: 'bandpass', pan }); tone(100, 0.14, { type: 'sine', vol: 0.26 * v, to: 50, pan }) }
  },
  // 공격 명령(적 우클릭) 확인음
  attackOrder: () => { tone(760, 0.06, { type: 'square', vol: 0.09 }); tone(1140, 0.1, { type: 'square', vol: 0.08, delay: 0.05 }); noise(0.08, { vol: 0.12, freq: 3500, type: 'highpass', delay: 0.03 }) },
  // 막타(CS) 골드 소리
  coin: () => { tone(1568, 0.08, { type: 'square', vol: 0.09 }); tone(2093, 0.2, { type: 'square', vol: 0.08, delay: 0.06 }) },
  // 연속 처치·첫 처치 알림
  streak: (n) => { const base = [523, 659, 784, 988, 1175]; for (let i = 0; i < Math.min(5, n + 1); i++) tone(base[i], 0.16, { type: 'sawtooth', vol: 0.05, delay: i * 0.07 }); tone(base[Math.min(4, n)] * 2, 0.45, { type: 'triangle', vol: 0.05, delay: 0.1 + n * 0.05 }) },
  respawn: () => { tone(262, 0.3, { type: 'triangle', vol: 0.07 }); tone(523, 0.4, { type: 'triangle', vol: 0.07, delay: 0.15 }); tone(784, 0.5, { type: 'sine', vol: 0.05, delay: 0.3 }) },
  heart: () => { tone(60, 0.12, { type: 'sine', vol: 0.18, to: 40 }); tone(55, 0.12, { type: 'sine', vol: 0.14, to: 38, delay: 0.17 }) },
  nexusHit: () => { noise(0.6, { vol: 0.2, freq: 700, to: 120 }); tone(55, 0.6, { type: 'sine', vol: 0.2, to: 30 }); tone(220, 0.5, { type: 'sawtooth', vol: 0.05, to: 110 }) },
  ready: () => { tone(1320, 0.06, { type: 'triangle', vol: 0.04 }); tone(1760, 0.08, { type: 'triangle', vol: 0.035, delay: 0.05 }) },
}

// ================= 배경음악 =================
// 모험 영웅담 풍. D장조 — 평화로울 땐 D-Bm-G-A 위로 하프 아르페지오와 플루트 선율이 흐르고,
// 교전이 격해지면 Bm-G-D-A 로 바뀌며 행진 북·킥·브라스 리드가 더해진다.
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
const PROG_CALM = [[50, [0, 4, 7]], [47, [0, 3, 7]], [43, [0, 4, 7]], [45, [0, 4, 7]]] // [베이스 음, 화음 구성]
const PROG_FIGHT = [[47, [0, 3, 7]], [43, [0, 4, 7]], [50, [0, 4, 7]], [45, [0, 4, 7]]]
// [16분음표 위치, MIDI 음]
const MEL_CALM = [[[0, 74], [4, 73], [6, 69], [8, 66], [12, 69]], [[0, 71], [4, 74], [8, 73], [10, 71], [12, 66]], [[0, 67], [4, 71], [6, 74], [8, 76], [12, 74]], [[0, 73], [4, 69], [8, 71], [10, 73], [12, 76]]]
const MEL_FIGHT = [[[0, 71], [3, 74], [6, 78], [8, 76], [12, 74]], [[0, 74], [3, 79], [6, 78], [8, 74], [12, 71]], [[0, 74], [3, 78], [6, 81], [8, 78], [12, 76]], [[0, 76], [2, 73], [4, 76], [6, 78], [8, 81], [12, 76]]]
const music = { on: false, timer: null, next: 0, step: 0, intensity: 0.15, target: 0.15, bpm: 96, prog: PROG_CALM, duckT: 0 }
function pad(freq, dur, vol) {
  if (!ac) return
  const t = ac.currentTime + 0.02
  const g = ac.createGain()
  const f = ac.createBiquadFilter()
  f.type = 'lowpass'; f.frequency.value = 1400 + music.intensity * 1400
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
  music.bpm += ((96 + 30 * I) - music.bpm) * 0.1
  const s16 = 60 / music.bpm / 4
  musicBus.gain.value = (muted ? 0 : 2.0) * (music.duckT > ac.currentTime ? 0.3 : 1)
  while (music.next < ac.currentTime + 0.35) {
    const d = Math.max(0, music.next - ac.currentTime)
    const k = music.step % 16
    const bar = Math.floor(music.step / 16) % 4
    if (k === 0 && bar === 0) music.prog = I > 0.5 ? PROG_FIGHT : PROG_CALM
    const fight = music.prog === PROG_FIGHT
    const [root, ints] = music.prog[bar]
    const B = { bus: musicBus, delay: d }
    // 패드: 따뜻한 화음 (마디마다)
    if (k === 0) for (const iv of ints) pad(mtof(root + 12 + iv), s16 * 16, 0.045 + I * 0.02)
    // 베이스: 근음-5도로 걷는다 (교전 땐 8분음표로 달린다)
    if (fight ? k % 2 === 0 : k % 8 === 0 || k === 6 || k === 12) tone(mtof(k % 8 === 6 || k % 8 === 4 ? root + 7 : root), s16 * (fight ? 1.8 : 3), { type: 'triangle', vol: 0.15, ...B })
    if (k === 0) tone(mtof(root - 12), s16 * 7, { type: 'sine', vol: 0.12, ...B })
    // 하프 아르페지오: 짧게 튕기는 소리 (처음부터 흐른다)
    if (k % 2 === 0) { const iv = ints[((k / 2) | 0) % 3]; tone(mtof(root + 24 + iv), s16 * (fight ? 2.2 : 3.2), { type: 'triangle', vol: fight ? 0.07 : 0.085, ...B }); if (k % 4 === 0) tone(mtof(root + 36 + iv), s16 * 1.4, { type: 'sine', vol: 0.03, ...B }) }
    // 선율: 평화 — 플루트 같은 부드러운 사인 / 교전 — 브라스 같은 밝은 리드
    const mel = (fight ? MEL_FIGHT : MEL_CALM)[bar]
    for (const [pos, m] of mel) if (k === pos) {
      if (fight) { tone(mtof(m), s16 * 2.6, { type: 'sawtooth', vol: 0.05 + (I - 0.5) * 0.05, ...B }); tone(mtof(m + 12), s16 * 2, { type: 'square', vol: 0.02, ...B }) }
      else { tone(mtof(m), s16 * 3.8, { type: 'sine', vol: 0.12, ...B }); tone(mtof(m + 12), s16 * 3, { type: 'triangle', vol: 0.035, ...B }) }
    }
    // 드럼: 점점 쌓인다
    if (I > 0.3 && (k === 0 || k === 8 || (I > 0.5 && (k === 4 || k === 12)))) tone(130, 0.17, { type: 'sine', vol: 0.3, to: 42, ...B })
    if (I > 0.35 && (k === 4 || k === 12)) noise(0.12, { vol: 0.2, freq: 2400, type: 'bandpass', q: 0.8, ...B }) // 스네어(행진 북)
    if (I > 0.55 && k % 4 === 2) noise(0.05, { vol: 0.09, freq: 2600, type: 'bandpass', q: 1, ...B }) // 뒷박 고스트 노트
    if (I > 0.25 && k % 2 === 0) noise(0.035, { vol: 0.045 + (k % 4 === 2 ? 0.025 : 0), freq: 7200, type: 'highpass', ...B })
    if (I > 0.6 && bar === 3 && k >= 12) { tone(190 - (k - 12) * 18, 0.12, { type: 'sine', vol: 0.17, to: 90, ...B }); noise(0.05, { vol: 0.1, freq: 2600, type: 'bandpass', q: 1, ...B }) } // 마디 끝 북 롤
    music.next += s16
    music.step++
  }
}

export const bgm = {
  start() {
    if (!ac || music.on) return
    music.on = true; music.step = 0; music.next = ac.currentTime + 0.1; music.intensity = music.target = 0.15; music.bpm = 96
    if (ac.state === 'suspended') ac.resume()
    music.timer = setInterval(musicSchedule, 100)
  },
  stop() { music.on = false; if (music.timer) clearInterval(music.timer); music.timer = null },
  // 0~1: 높을수록 템포가 빨라지고 층이 쌓인다
  setIntensity(v) { music.target = Math.max(0, Math.min(1, v)) },
  duck(sec = 2.5) { if (ac) music.duckT = ac.currentTime + sec },
  get on() { return music.on },
  // 점검용: 지금 음악 신호의 크기(0~1)와 상태
  level() {
    if (!musicAn) return 0
    const d = new Float32Array(musicAn.fftSize)
    musicAn.getFloatTimeDomainData(d)
    let s = 0
    for (let i = 0; i < d.length; i++) s += d[i] * d[i]
    return Math.sqrt(s / d.length)
  },
  state() { return { ctx: ac ? ac.state : 'none', on: music.on, intensity: +music.intensity.toFixed(2), bpm: Math.round(music.bpm), step: music.step } },
}
