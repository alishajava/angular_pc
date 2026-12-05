// 소리: 파일 없이 WebAudio 로 합성 (엔진음 · 타이어 마찰음 · 출발 신호음 · 충돌음)
let ctx = null
let master = null
let muted = false
let eng = null
let skid = null

export function isMuted() { return muted }
export function toggleMute() {
  muted = !muted
  if (master) master.gain.value = muted ? 0 : 0.5
  return muted
}

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = muted ? 0 : 0.5
  master.connect(ctx.destination)
  // 엔진: 톱니파 2개 + 저역 필터
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 900
  const g = ctx.createGain()
  g.gain.value = 0
  const o1 = ctx.createOscillator()
  o1.type = 'sawtooth'
  const o2 = ctx.createOscillator()
  o2.type = 'square'
  const g2 = ctx.createGain()
  g2.gain.value = 0.35
  o1.connect(lp)
  o2.connect(g2).connect(lp)
  lp.connect(g).connect(master)
  o1.start()
  o2.start()
  eng = { o1, o2, g, lp }
  // 타이어: 대역 필터 잡음
  const len = ctx.sampleRate * 1
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1700
  bp.Q.value = 2.2
  const sg = ctx.createGain()
  sg.gain.value = 0
  src.connect(bp).connect(sg).connect(master)
  src.start()
  skid = { sg, bp }
}

// rpm 0..1, throttle 0..1, slide 0..1 (옆으로 미끄러지는 정도), on: 달리는 중인가
export function updateEngine(rpm, throttle, slide, on) {
  if (!ctx || !eng) return
  const t = ctx.currentTime
  const f = 55 + rpm * 190
  eng.o1.frequency.setTargetAtTime(f, t, 0.03)
  eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03)
  eng.lp.frequency.setTargetAtTime(500 + rpm * 1500 + throttle * 500, t, 0.05)
  eng.g.gain.setTargetAtTime(on ? 0.05 + throttle * 0.07 : 0.0, t, 0.08)
  skid.sg.gain.setTargetAtTime(on ? Math.min(0.1, slide * 0.12) : 0, t, 0.05)
  skid.bp.frequency.setTargetAtTime(1300 + slide * 900, t, 0.1)
}

function beep(freq, dur, vol = 0.18, type = 'square') {
  if (!ctx) return
  const t = ctx.currentTime
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.02)
}
// 잡음을 대역 필터로 훑어 올리는 '쉬익' 소리 (부스터)
function whoosh(dur) {
  if (!ctx) return
  const t = ctx.currentTime
  const len = Math.floor(ctx.sampleRate * dur)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 1.4
  bp.frequency.setValueAtTime(500, t)
  bp.frequency.exponentialRampToValueAtTime(3200, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0, t)
  g.gain.linearRampToValueAtTime(0.22, t + dur * 0.25)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(bp).connect(g).connect(master)
  src.start(t)
}
// 충돌 소리: 저역 잡음이 빠르게 사라지는 '쾅'
function crunch(vol) {
  if (!ctx) return
  const t = ctx.currentTime
  const len = Math.floor(ctx.sampleRate * 0.4)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ctx.createBufferSource()
  src.buffer = buf
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(1800, t)
  lp.frequency.exponentialRampToValueAtTime(200, t + 0.35)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.35 * vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.38)
  src.connect(lp).connect(g).connect(master)
  src.start(t)
}
export const sfx = {
  light: () => beep(740, 0.22),
  go: () => { beep(1480, 0.5, 0.2); beep(1110, 0.5, 0.12) },
  lap: () => { beep(988, 0.12, 0.15, 'triangle'); setTimeout(() => beep(1318, 0.18, 0.15, 'triangle'), 110) },
  best: () => { beep(784, 0.1, 0.15, 'triangle'); setTimeout(() => beep(1047, 0.1, 0.15, 'triangle'), 100); setTimeout(() => beep(1568, 0.25, 0.15, 'triangle'), 200) },
  hit: (v = 1) => beep(110 - v * 20, 0.18, Math.min(0.25, 0.08 + v * 0.1), 'sawtooth'),
  finish: () => { for (let i = 0; i < 4; i++) setTimeout(() => beep(660 + i * 220, 0.2, 0.16, 'triangle'), i * 140) },
  tick: () => beep(520, 0.05, 0.1, 'triangle'),
  boost: () => whoosh(0.45),
  crash: (v = 1) => { crunch(Math.min(1, 0.4 + v * 0.3)); beep(70, 0.25, 0.16, 'sawtooth') },
  pad: () => { beep(660, 0.08, 0.14, 'triangle'); setTimeout(() => beep(990, 0.14, 0.14, 'triangle'), 70); whoosh(0.3) },
}
