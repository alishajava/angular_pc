// 소리: 파일 없이 WebAudio 로 합성
let ac = null
let muted = false
let noiseBuf = null
export const isMuted = () => muted
export function toggleMute() { muted = !muted; return muted }
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } else if (ac.state === 'suspended') ac.resume()
  } catch { ac = null }
}
function tone(f, dur, { type = 'sine', vol = 0.1, to = null, delay = 0 } = {}) {
  if (!ac || muted) return
  const t = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ac.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}
function noise(dur, { vol = 0.1, freq = 1500, type = 'lowpass', delay = 0 } = {}) {
  if (!ac || muted) return
  const t = ac.currentTime + delay
  const s = ac.createBufferSource()
  s.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  const g = ac.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur)
  s.connect(f).connect(g).connect(ac.destination)
  s.start(t, Math.random() * 0.5, dur + 0.05)
}
export const sfx = {
  click: () => tone(640, 0.05, { type: 'triangle', vol: 0.07 }),
  buy: () => { tone(880, 0.07, { type: 'square', vol: 0.05 }); tone(1320, 0.12, { type: 'square', vol: 0.05, delay: 0.06 }) },
  deny: () => tone(200, 0.15, { type: 'sawtooth', vol: 0.06, to: 130 }),
  move: () => tone(420, 0.04, { type: 'triangle', vol: 0.04 }),
  hit: () => { noise(0.07, { vol: 0.1, freq: 1800 }); tone(220, 0.06, { type: 'square', vol: 0.04, to: 120 }) },
  hurt: () => { noise(0.12, { vol: 0.12, freq: 700 }); tone(140, 0.12, { type: 'sawtooth', vol: 0.05, to: 80 }) },
  cast: (kind) => {
    if (kind === 'skillshot') { noise(0.18, { vol: 0.1, freq: 2800, type: 'bandpass' }); tone(500, 0.16, { type: 'triangle', vol: 0.06, to: 900 }) }
    else if (kind === 'ground') { tone(300, 0.3, { type: 'sine', vol: 0.08, to: 700 }); noise(0.3, { vol: 0.05, freq: 1200 }) }
    else if (kind === 'dash') { noise(0.15, { vol: 0.12, freq: 2200, type: 'bandpass' }); tone(260, 0.14, { type: 'sawtooth', vol: 0.05, to: 600 }) }
    else if (kind === 'selfaoe') { noise(0.22, { vol: 0.13, freq: 1000 }); tone(120, 0.2, { type: 'square', vol: 0.07, to: 70 }) }
    else if (kind === 'buff') { tone(523, 0.1, { type: 'triangle', vol: 0.07 }); tone(784, 0.18, { type: 'triangle', vol: 0.07, delay: 0.08 }) }
    else tone(600, 0.1, { type: 'triangle', vol: 0.06, to: 1000 })
  },
  explode: () => { noise(0.5, { vol: 0.2, freq: 900 }); tone(90, 0.4, { type: 'sine', vol: 0.15, to: 40 }) },
  kill: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.07, delay: i * 0.07 })) },
  death: () => { tone(300, 0.7, { type: 'sawtooth', vol: 0.09, to: 90 }); noise(0.5, { vol: 0.1, freq: 500 }) },
  level: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.05, delay: i * 0.06 })) },
  turret: () => { noise(0.7, { vol: 0.25, freq: 700 }); tone(70, 0.6, { type: 'sine', vol: 0.2, to: 35 }); [392, 330, 262].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.06, delay: 0.3 + i * 0.12 })) },
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.09, delay: i * 0.14 })) },
  lose: () => { [392, 330, 262, 196, 147].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.09, delay: i * 0.2 })) },
  recall: () => tone(700, 0.5, { type: 'sine', vol: 0.05, to: 1400 }),
}
