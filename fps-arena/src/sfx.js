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

// ---- 재장전용 소리 조각 ----
// 금속 부딪힘: 고음 노이즈 + 서로 정수배가 아닌 배음 3개(금속 막대처럼 울림)
function metal(at, pitch = 1800, v = 0.2) {
  noise(0.03, { f0: 7000, f1: 2600, vol: v * 0.7, type: 'highpass', delay: at })
  for (const [r, d, k] of [[1, 0.1, 1], [2.76, 0.065, 0.55], [5.4, 0.04, 0.3]]) tone(pitch * r, d, { vol: v * 0.32 * k, type: 'sine', delay: at })
}
// 둔탁한 충격: 저역 노이즈 + 짧게 떨어지는 저음
function thunk(at, v = 0.3, f = 150) {
  noise(0.08, { f0: 950, f1: 170, vol: v, delay: at })
  tone(f, 0.1, { vol: v * 0.8, type: 'sine', slide: -60, delay: at })
}
// 마찰: 대역통과 노이즈가 위/아래로 훑고 지나간다 (탄창·노리쇠·펌프가 미끄러지는 소리)
function scrape(at, dur, v = 0.1, up = false) {
  noise(dur, { f0: up ? 1100 : 2700, f1: up ? 2700 : 1000, vol: v, type: 'bandpass', q: 2.5, delay: at })
}
// 플라스틱/스프링 걸림쇠 '딸깍'
function snap(at, v = 0.12) {
  tone(2700, 0.018, { vol: v, type: 'square', delay: at })
  noise(0.02, { f0: 5200, f1: 3000, vol: v * 0.8, type: 'highpass', delay: at })
}

export const sfx = {
  pistol: () => { noise(0.16, { f0: 4200, f1: 500, vol: 0.5 }); tone(160, 0.12, { vol: 0.3, type: 'triangle', slide: -90 }) },
  rifle: () => { noise(0.12, { f0: 3600, f1: 400, vol: 0.42 }); tone(120, 0.1, { vol: 0.28, type: 'triangle', slide: -60 }) },
  sniper: () => { noise(0.4, { f0: 5600, f1: 260, vol: 0.9 }); tone(85, 0.4, { vol: 0.55, type: 'triangle', slide: -55 }); tone(190, 0.18, { vol: 0.3, type: 'sawtooth', slide: -120 }); noise(0.9, { f0: 1500, f1: 90, vol: 0.28, type: 'lowpass', delay: 0.12 }) },
  scope: (on) => { tone(on ? 520 : 400, 0.05, { vol: 0.1, type: 'square' }); noise(0.08, { f0: 2400, f1: 900, vol: 0.12, type: 'bandpass', delay: 0.02 }) },
  shotgun: () => { noise(0.34, { f0: 3000, f1: 160, vol: 0.7 }); tone(70, 0.3, { vol: 0.45, type: 'sawtooth', slide: -40 }) },
  empty: () => tone(900, 0.04, { vol: 0.12, type: 'square' }),
  // 재장전 소리: 금속 부딪힘(비조화 배음) + 마찰음 + 둔탁한 충격음을 겹쳐 무기별 동작 순서대로 재생한다
  reload: (id, dur) => {
    const T = (frac) => dur * frac
    if (id === 'shotgun') {
      // 펌프 잠금 해제 → 쉘 4발을 하나씩 밀어 넣고 → 펌프 장전
      snap(T(0.05), 0.14)
      thunk(T(0.07), 0.12, 220)
      for (let i = 0; i < 4; i++) {
        const at = T(0.14 + i * 0.15)
        scrape(at, 0.05, 0.07, true) // 쉘이 장전구로 미끄러져 들어가는 소리
        tone(1750, 0.06, { vol: 0.1, type: 'triangle', slide: -700, delay: at + 0.02 }) // 황동 '팅'
        thunk(at + 0.05, 0.12, 260 - i * 15) // 튜브 안에 안착
        snap(at + 0.07, 0.08) // 쉘 걸림쇠
      }
      scrape(T(0.74), 0.15, 0.13, false) // 펌프 뒤로
      metal(T(0.81), 760, 0.2)
      scrape(T(0.84), 0.1, 0.1, true)
      thunk(T(0.9), 0.34, 120) // 펌프 앞으로 '철컥'
      metal(T(0.9), 920, 0.3)
      metal(T(0.91), 1650, 0.14)
    } else if (id === 'rifle' || id === 'sniper') {
      snap(T(0.1), 0.16) // 탄창 해제 버튼
      scrape(T(0.13), 0.14, 0.1, false) // 탄창이 빠지는 소리
      thunk(T(0.32), 0.13, 200) // 바닥에 툭
      metal(T(0.33), 2400, 0.06)
      scrape(T(0.5), 0.15, 0.1, true) // 새 탄창 밀어 올림
      thunk(T(0.6), 0.36, 140) // 탄창 안착
      metal(T(0.6), 1500, 0.22)
      snap(T(0.62), 0.14)
      scrape(T(0.74), 0.13, 0.14, false) // 장전 손잡이를 뒤로
      metal(T(0.79), 1050, 0.18)
      scrape(T(0.82), 0.08, 0.1, true)
      thunk(T(0.88), 0.3, 110) // 노리쇠 전진
      metal(T(0.88), 1250, 0.3)
      metal(T(0.89), 2300, 0.1)
    } else {
      snap(T(0.1), 0.15) // 탄창 해제
      scrape(T(0.13), 0.1, 0.09, false)
      thunk(T(0.34), 0.11, 220) // 빈 탄창 떨어짐
      metal(T(0.35), 2600, 0.05)
      scrape(T(0.5), 0.1, 0.09, true) // 새 탄창
      thunk(T(0.58), 0.32, 160)
      metal(T(0.58), 2100, 0.2) // 안착
      scrape(T(0.72), 0.1, 0.12, false) // 슬라이드 후퇴
      metal(T(0.77), 1500, 0.16)
      thunk(T(0.84), 0.28, 130) // 슬라이드 전진 '착'
      metal(T(0.84), 1700, 0.28)
      metal(T(0.85), 3000, 0.08)
    }
  },
  pump: () => {
    scrape(0.12, 0.11, 0.12, false) // 펌프 뒤로
    metal(0.22, 780, 0.18)
    scrape(0.26, 0.08, 0.1, true)
    thunk(0.34, 0.3, 125) // 앞으로 '철컥'
    metal(0.34, 960, 0.28)
    metal(0.35, 1700, 0.12)
  },
  // 수류탄: 안전핀 → 투척 바람소리 → 바닥 튕김 → 폭발
  pin: () => { snap(0.0, 0.16); metal(0.05, 2100, 0.14); scrape(0.02, 0.08, 0.08, true) },
  throwG: () => { noise(0.22, { f0: 500, f1: 2600, vol: 0.16, type: 'bandpass', q: 1.2 }); thunk(0, 0.12, 170) },
  bounceG: (v = 1) => { metal(0, 1250, 0.2 * v); thunk(0, 0.16 * v, 210) },
  beep: () => tone(2600, 0.04, { vol: 0.07, type: 'square' }),
  boom: (near = 1) => {
    noise(1.0, { f0: 2200, f1: 60, vol: 0.95 * near, type: 'lowpass' })
    noise(0.28, { f0: 6000, f1: 900, vol: 0.6 * near, type: 'highpass' }) // 파열음
    tone(78, 0.7, { vol: 0.7 * near, type: 'sine', slide: -52 }) // 묵직한 저음
    tone(150, 0.35, { vol: 0.4 * near, type: 'sawtooth', slide: -100 })
    noise(0.7, { f0: 1400, f1: 120, vol: 0.28 * near, type: 'bandpass', q: 0.7, delay: 0.12 }) // 잔향
    for (let i = 0; i < 5; i++) thunk(0.18 + i * 0.07 + Math.random() * 0.05, 0.1 * near, 130 + Math.random() * 120) // 파편 떨어지는 소리
    tone(3200, 1.1, { vol: 0.05 * near, type: 'sine', slide: -300, delay: 0.05 }) // 귀 울림
  },
  enemyShot: (near = 1) => { noise(0.14, { f0: 2400, f1: 300, vol: 0.2 * near, type: 'bandpass', q: 0.8 }); tone(200, 0.1, { vol: 0.1 * near, type: 'square', slide: -100 }) },
  hit: (head) => (head ? (tone(1500, 0.08, { vol: 0.2, type: 'triangle' }), tone(2200, 0.1, { vol: 0.16, type: 'triangle', delay: 0.04 })) : tone(900, 0.05, { vol: 0.15, type: 'triangle' })),
  kill: () => tone(500, 0.18, { vol: 0.18, type: 'triangle', slide: 400 }),
  hurt: () => { noise(0.22, { f0: 600, f1: 150, vol: 0.5 }); tone(110, 0.2, { vol: 0.3, type: 'sawtooth', slide: -50 }) },
  pickup: () => { tone(660, 0.08, { vol: 0.16, type: 'triangle' }); tone(990, 0.12, { vol: 0.16, type: 'triangle', delay: 0.07 }) },
  wave: () => { tone(220, 0.5, { vol: 0.22, type: 'sawtooth', slide: 110 }); tone(330, 0.5, { vol: 0.14, type: 'square', slide: 165 }) },
  death: () => { tone(300, 1.0, { vol: 0.3, type: 'sawtooth', slide: -240 }); noise(0.8, { f0: 800, f1: 80, vol: 0.4 }) },
  knife: () => { noise(0.16, { f0: 1500, f1: 5200, vol: 0.12, type: 'bandpass', q: 0.9 }); tone(900, 0.1, { vol: 0.04, type: 'sawtooth', slide: -500 }) },
  stab: () => { noise(0.1, { f0: 1800, f1: 260, vol: 0.28, type: 'lowpass' }); tone(170, 0.12, { vol: 0.16, type: 'sawtooth', slide: -80 }); tone(2400, 0.05, { vol: 0.06, type: 'triangle' }) },
  swap: () => { tone(260, 0.05, { vol: 0.1, type: 'square' }); tone(390, 0.06, { vol: 0.1, type: 'square', delay: 0.05 }) },
  jump: () => noise(0.1, { f0: 500, f1: 200, vol: 0.12 }),
  land: () => noise(0.12, { f0: 400, f1: 100, vol: 0.2 }),
}
