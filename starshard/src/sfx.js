// 소리: 파일 없이 WebAudio 로 합성 (효과음 + 간단한 BGM)
let ac = null
let master = null
let noiseBuf = null
let muted = false
const last = {}
export const isMuted = () => muted
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; return muted }
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)()
      master = ac.createGain()
      master.gain.value = muted ? 0 : 1
      master.connect(ac.destination)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } else if (ac.state === 'suspended') ac.resume()
  } catch { ac = null }
}
function tone(f, dur, { type = 'sine', vol = 0.08, to = null, delay = 0, out = null } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out || master)
  o.start(t)
  o.stop(t + dur + 0.03)
}
function noise(dur, { vol = 0.08, freq = 1500, type = 'lowpass', delay = 0 } = {}) {
  if (!ac) return
  const t = ac.currentTime + delay
  const s = ac.createBufferSource()
  s.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  const g = ac.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur)
  s.connect(f).connect(g).connect(master)
  s.start(t, Math.random() * 0.5, dur + 0.05)
}
// 같은 소리가 한꺼번에 쏟아지지 않게 간격 제한
const gate = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return false; last[k] = n; return true }

export const sfx = {
  click: () => { if (!ac) return; tone(640, 0.05, { type: 'triangle', vol: 0.06 }) },
  buy: () => { tone(880, 0.07, { type: 'square', vol: 0.04 }); tone(1320, 0.12, { type: 'square', vol: 0.04, delay: 0.06 }) },
  deny: () => tone(200, 0.15, { type: 'sawtooth', vol: 0.05, to: 130 }),
  stomp: () => { tone(240, 0.1, { type: 'square', vol: 0.06, to: 110 }); noise(0.08, { vol: 0.09, freq: 900 }) },
  jump: () => { tone(300, 0.12, { type: 'triangle', vol: 0.04, to: 620 }) },
  shoot: (id) => {
    if (!gate('shoot', 70)) return
    if (id === 'boomerang') { tone(420, 0.2, { type: 'triangle', vol: 0.04, to: 260 }); return }
    tone(900, 0.07, { type: 'triangle', vol: 0.035, to: 1500 })
  },
  hit: () => { if (!gate('hit', 45)) return; noise(0.04, { vol: 0.05, freq: 2200 }) },
  kill: () => { if (!gate('kill', 50)) return; tone(300, 0.07, { type: 'square', vol: 0.025, to: 150 }) },
  gem: () => { if (!gate('gem', 40)) return; tone(1100 + Math.random() * 300, 0.05, { type: 'sine', vol: 0.03 }) },
  coin: () => { tone(1320, 0.06, { type: 'square', vol: 0.03 }); tone(1760, 0.1, { type: 'square', vol: 0.03, delay: 0.05 }) },
  zap: () => { if (!gate('zap', 120)) return; noise(0.12, { vol: 0.07, freq: 3500, type: 'highpass' }); tone(180, 0.1, { type: 'sawtooth', vol: 0.03, to: 700 }) },
  nova: () => { if (!gate('nova', 100)) return; noise(0.25, { vol: 0.08, freq: 900 }); tone(110, 0.25, { type: 'sine', vol: 0.07, to: 55 }) },
  pool: () => { if (!gate('pool', 150)) return; tone(380, 0.18, { type: 'sine', vol: 0.04, to: 200 }) },
  hurt: () => { if (!gate('hurt', 120)) return; noise(0.14, { vol: 0.12, freq: 600 }); tone(130, 0.14, { type: 'sawtooth', vol: 0.06, to: 70 }) },
  level: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.07, delay: i * 0.07 })) },
  pick: () => { tone(784, 0.08, { type: 'square', vol: 0.04 }); tone(1175, 0.14, { type: 'square', vol: 0.04, delay: 0.06 }) },
  chest: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.06, delay: i * 0.09 })) },
  evolve: () => { [262, 330, 392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, { type: 'sawtooth', vol: 0.045, delay: i * 0.08 })); noise(0.9, { vol: 0.08, freq: 1500, type: 'bandpass', delay: 0.3 }) },
  boss: () => { tone(70, 1.2, { type: 'sawtooth', vol: 0.12, to: 40 }); tone(105, 1.2, { type: 'square', vol: 0.06, to: 60, delay: 0.1 }); noise(1, { vol: 0.1, freq: 400 }) },
  bossdie: () => { noise(1.2, { vol: 0.2, freq: 900 }); tone(200, 1.0, { type: 'sawtooth', vol: 0.1, to: 40 }); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.06, delay: 0.7 + i * 0.12 })) },
  revive: () => { [262, 392, 523, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'sine', vol: 0.08, delay: i * 0.07 })) },
  die: () => { tone(330, 0.9, { type: 'sawtooth', vol: 0.09, to: 55 }); noise(0.8, { vol: 0.1, freq: 500 }) },
  win: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.08, delay: i * 0.13 })) },
}

// ----- BGM: 단조 아르페지오 + 베이스, 시간이 갈수록 빨라지고 보스전에서는 낮은 화음이 더해진다 -----
let bgmOn = false
let bgmTimer = null
let step = 0
let intensity = 0 // 0~1
let bossMode = false
let nextT = 0
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] // Am F C G
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
export function setBgm(on) {
  bgmOn = on
  if (!ac) return
  if (on && !bgmTimer) { nextT = ac.currentTime + 0.1; step = 0; bgmTimer = setInterval(sched, 120) }
  if (!on && bgmTimer) { clearInterval(bgmTimer); bgmTimer = null }
}
export function setBgmState(i, boss) { intensity = Math.max(0, Math.min(1, i)); bossMode = !!boss }
function sched() {
  if (!ac || !bgmOn) return
  const spb = 60 / (96 + intensity * 40 + (bossMode ? 12 : 0)) / 2 // 8분음표
  while (nextT < ac.currentTime + 0.35) {
    const bar = Math.floor(step / 8) % 4
    const k = step % 8
    const ch = CHORDS[bar]
    const t = nextT - ac.currentTime
    const arp = [0, 1, 2, 1, 2, 1, 2, 1][k]
    tone(mtof(ch[arp] + 12), spb * 1.6, { type: 'triangle', vol: 0.028, delay: t })
    if (k === 0 || k === 4) tone(mtof(ch[0] - 12), spb * 3.5, { type: 'sine', vol: 0.06 + intensity * 0.02, delay: t })
    if (intensity > 0.35 && (k === 2 || k === 6)) noise(0.05, { vol: 0.025, freq: 6000, type: 'highpass', delay: t })
    if (intensity > 0.6 && k % 2 === 0) tone(mtof(ch[0] - 24), spb * 1.2, { type: 'sawtooth', vol: 0.02, delay: t })
    if (bossMode && k === 0) tone(mtof(ch[0] - 12), spb * 6, { type: 'sawtooth', vol: 0.03, delay: t })
    if (bossMode && (k === 0 || k === 3 || k === 6)) { tone(70, 0.12, { type: 'sine', vol: 0.09, to: 40, delay: t }) }
    nextT += spb
    step++
  }
}
