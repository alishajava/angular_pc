// 소리: 파일 없이 WebAudio 로 합성 (총소리 · 피격 · 재장전 · 픽업 · 웨이브 신호)
let ctx = null
let master = null
let noiseBuf = null
let muted = false

export const isMuted = () => muted
export function toggleMute() {
  muted = !muted
  if (master) master.gain.value = muted ? 0 : 0.55
  return muted
}
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = muted ? 0 : 0.55
  master.connect(ctx.destination)
  const len = ctx.sampleRate
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
}

function noise(dur, { f0 = 2000, f1 = 300, vol = 0.3, type = 'lowpass', q = 1, delay = 0 } = {}) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  src.loopStart = Math.random() * 0.5
  const f = ctx.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(f0, t)
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(f).connect(g).connect(master)
  src.start(t, Math.random() * 0.5, dur + 0.05)
}
function tone(freq, dur, { vol = 0.15, type = 'sine', slide = 0, delay = 0 } = {}) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.02)
}

export const sfx = {
  pistol: () => { noise(0.16, { f0: 4200, f1: 500, vol: 0.5 }); tone(160, 0.12, { vol: 0.3, type: 'triangle', slide: -90 }) },
  rifle: () => { noise(0.12, { f0: 3600, f1: 400, vol: 0.42 }); tone(120, 0.1, { vol: 0.28, type: 'triangle', slide: -60 }) },
  shotgun: () => { noise(0.34, { f0: 3000, f1: 160, vol: 0.7 }); tone(70, 0.3, { vol: 0.45, type: 'sawtooth', slide: -40 }) },
  empty: () => tone(900, 0.04, { vol: 0.12, type: 'square' }),
  // 재장전 소리: 무기별 동작 타이밍에 맞춰 딸깍
  reload: (id, dur) => {
    const click = (at, f = 420, v = 0.12) => { tone(f, 0.05, { vol: v, type: 'square', delay: at }); noise(0.05, { f0: 3000, f1: 1200, vol: 0.12, delay: at }) }
    if (id === 'shotgun') {
      click(dur * 0.06, 180, 0.16)
      for (let i = 0; i < 4; i++) click(dur * (0.2 + i * 0.16), 520 + i * 40, 0.1)
      click(dur * 0.86, 240, 0.2)
    } else {
      click(dur * 0.24, 330)
      click(dur * 0.62, 500, 0.15)
      click(dur * 0.86, id === 'rifle' ? 280 : 380, 0.14)
      click(dur * 0.9, 560, 0.1)
    }
  },
  pump: () => { tone(260, 0.05, { vol: 0.12, type: 'square', delay: 0.2 }); noise(0.05, { f0: 2500, f1: 900, vol: 0.14, delay: 0.2 }); tone(340, 0.06, { vol: 0.14, type: 'square', delay: 0.36 }); noise(0.05, { f0: 2500, f1: 900, vol: 0.14, delay: 0.36 }) },
  enemyShot: (near = 1) => { noise(0.14, { f0: 2400, f1: 300, vol: 0.2 * near, type: 'bandpass', q: 0.8 }); tone(200, 0.1, { vol: 0.1 * near, type: 'square', slide: -100 }) },
  hit: (head) => (head ? (tone(1500, 0.08, { vol: 0.2, type: 'triangle' }), tone(2200, 0.1, { vol: 0.16, type: 'triangle', delay: 0.04 })) : tone(900, 0.05, { vol: 0.15, type: 'triangle' })),
  kill: () => tone(500, 0.18, { vol: 0.18, type: 'triangle', slide: 400 }),
  hurt: () => { noise(0.22, { f0: 600, f1: 150, vol: 0.5 }); tone(110, 0.2, { vol: 0.3, type: 'sawtooth', slide: -50 }) },
  pickup: () => { tone(660, 0.08, { vol: 0.16, type: 'triangle' }); tone(990, 0.12, { vol: 0.16, type: 'triangle', delay: 0.07 }) },
  wave: () => { tone(220, 0.5, { vol: 0.22, type: 'sawtooth', slide: 110 }); tone(330, 0.5, { vol: 0.14, type: 'square', slide: 165 }) },
  death: () => { tone(300, 1.0, { vol: 0.3, type: 'sawtooth', slide: -240 }); noise(0.8, { f0: 800, f1: 80, vol: 0.4 }) },
  swap: () => { tone(260, 0.05, { vol: 0.1, type: 'square' }); tone(390, 0.06, { vol: 0.1, type: 'square', delay: 0.05 }) },
  jump: () => noise(0.1, { f0: 500, f1: 200, vol: 0.12 }),
  land: () => noise(0.12, { f0: 400, f1: 100, vol: 0.2 }),
}
