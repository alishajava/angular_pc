// 천하제패 배경음악·효과음 (전부 Web Audio로 합성, 음원 파일 없음)
// - 지도: 느린 5음계 가야금풍 뜯는 소리 + 낮은 지속음 + 가끔 북
// - 전투: 빠른 북 장단 + 피리풍 선율 + 베이스
// 미리 0.25초 앞까지 음을 예약하는 방식이라 화면이 버벅여도 박자가 흔들리지 않는다.

let ac = null
let out = null // 효과음·음악 모두 여기로 (게임의 masterGain)
let musicGain = null
let noiseBuf = null
let musicOn = true
try { musicOn = localStorage.getItem('sengoku-music') !== 'off' } catch (e) { /* 저장 불가 환경 */ }

export function initSound(audioCtx, master) {
  if (ac) return
  ac = audioCtx
  out = master
  musicGain = ac.createGain()
  musicGain.gain.value = musicOn ? 0.55 : 0
  musicGain.connect(out)
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  setInterval(schedule, 60)
}

export function isMusicOn() { return musicOn }
export function toggleMusic() {
  musicOn = !musicOn
  try { localStorage.setItem('sengoku-music', musicOn ? 'on' : 'off') } catch (e) { /* 무시 */ }
  if (musicGain) musicGain.gain.setTargetAtTime(musicOn ? 0.55 : 0, ac.currentTime, 0.15)
  return musicOn
}

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12)

// ---------- 악기 ----------
function pluck(t, midi, vol = 0.2, dest = musicGain) {
  // 가야금풍: 삼각파 + 배음, 빠른 감쇠, 살짝 음이 내려앉는 꺾임
  const f = hz(midi)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(f * 8, t)
  lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.6)
  for (const [mul, type, amp] of [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]]) {
    const o = ac.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f * mul * 1.012, t)
    o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.08)
    const og = ac.createGain()
    og.gain.value = amp
    o.connect(og); og.connect(lp)
    o.start(t); o.stop(t + 1.5)
  }
  lp.connect(g); g.connect(dest)
}
function flute(t, midi, dur, vol = 0.09) {
  // 피리풍: 톱니파를 거르고 비브라토, 숨소리 조금
  const f = hz(midi)
  const o = ac.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(f * 0.97, t)
  o.frequency.exponentialRampToValueAtTime(f, t + 0.06)
  const vib = ac.createOscillator()
  vib.frequency.value = 5.5
  const vg = ac.createGain()
  vg.gain.setValueAtTime(0, t)
  vg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6)
  vib.connect(vg); vg.connect(o.frequency)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = f * 3
  lp.Q.value = 2
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.04)
  g.gain.setValueAtTime(vol, t + dur * 0.8)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08)
  o.connect(lp); lp.connect(g); g.connect(musicGain)
  o.start(t); o.stop(t + dur + 0.1)
  vib.start(t); vib.stop(t + dur + 0.1)
}
function drone(t, midi, dur, vol = 0.05) {
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  for (const m of [midi, midi + 7]) {
    const o = ac.createOscillator()
    o.type = 'sine'
    o.frequency.value = hz(m)
    o.connect(g)
    o.start(t); o.stop(t + dur + 0.05)
  }
  g.connect(musicGain)
}
function bass(t, midi, dur, vol = 0.11) {
  const o = ac.createOscillator()
  o.type = 'triangle'
  o.frequency.value = hz(midi)
  const g = ac.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g); g.connect(musicGain)
  o.start(t); o.stop(t + dur + 0.02)
}
function noise(t, dur, freq, type, vol, dest) {
  const s = ac.createBufferSource()
  s.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  const g = ac.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f); f.connect(g); g.connect(dest)
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02)
}
function taiko(t, vol = 0.5, dest = musicGain, pitch = 1) {
  // 큰북: 낮은 사인파가 빠르게 내려가며 + 가죽 때리는 잡음
  const o = ac.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(110 * pitch, t)
  o.frequency.exponentialRampToValueAtTime(42 * pitch, t + 0.35)
  const g = ac.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
  o.connect(g); g.connect(dest)
  o.start(t); o.stop(t + 0.6)
  noise(t, 0.06, 900, 'lowpass', vol * 0.5, dest)
}
function rim(t, vol = 0.12, dest = musicGain) {
  noise(t, 0.04, 3200, 'bandpass', vol, dest)
}
function gongAt(t, vol, dest, base = 98) {
  for (const [mul, amp, len] of [[1, 1, 3.2], [2.41, 0.5, 2.2], [3.9, 0.25, 1.4], [5.3, 0.12, 0.9]]) {
    const o = ac.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(base * mul * 1.01, t)
    o.frequency.exponentialRampToValueAtTime(base * mul, t + 0.4)
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g); g.connect(dest)
    o.start(t); o.stop(t + len + 0.05)
  }
  noise(t, 0.12, 1500, 'bandpass', vol * 0.3, dest)
}

// ---------- 곡 ----------
// D 단조 5음계(레 파 솔 라 도). 0 = 쉼
const MAP_MELODY = [
  [74, 0, 72, 0, 69, 0, 0, 0, 67, 0, 69, 0, 0, 0, 0, 0],
  [65, 0, 67, 0, 69, 0, 72, 0, 69, 0, 0, 0, 67, 0, 0, 0],
  [74, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0, 69, 0, 0, 0],
  [67, 0, 65, 0, 62, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [69, 0, 72, 0, 74, 0, 0, 0, 72, 0, 74, 0, 77, 0, 0, 0],
  [79, 0, 77, 0, 74, 0, 72, 0, 74, 0, 0, 0, 0, 0, 0, 0],
  [72, 0, 69, 0, 67, 0, 69, 0, 65, 0, 67, 0, 0, 0, 0, 0],
  [62, 0, 0, 0, 65, 0, 67, 0, 62, 0, 0, 0, 0, 0, 0, 0],
]
const MAP_ROOTS = [50, 48, 46, 50, 53, 48, 46, 45]
// E 단조 5음계(미 솔 라 시 레)
const BATTLE_MELODY = [
  [76, 0, 0, 79, 0, 0, 76, 0, 74, 0, 71, 0, 74, 0, 0, 0],
  [76, 0, 0, 79, 0, 0, 81, 0, 83, 0, 0, 0, 81, 0, 79, 0],
  [76, 0, 0, 74, 0, 0, 71, 0, 69, 0, 71, 0, 74, 0, 0, 0],
  [71, 0, 0, 0, 0, 0, 0, 0, 64, 0, 67, 0, 69, 0, 71, 0],
]
const BATTLE_BASS = [40, 40, 38, 43]
// 북 장단: 2 = 큰북, 1 = 테 치기
const BATTLE_DRUM = [2, 0, 1, 0, 2, 0, 1, 1, 2, 0, 1, 0, 2, 1, 2, 1]

const TRACKS = {
  map: { bpm: 72, bars: 8, play: (t, bar, step, sd) => {
    const n = MAP_MELODY[bar][step]
    if (n) pluck(t, n, step % 4 === 0 ? 0.17 : 0.12)
    if (step === 0) {
      drone(t, MAP_ROOTS[bar] - 12, sd * 16 + 0.6, 0.05)
      pluck(t, MAP_ROOTS[bar], 0.1)
    }
    if (step === 8 && bar % 2 === 1) pluck(t, MAP_ROOTS[bar] + 7, 0.07)
    if (step === 0 && bar % 4 === 0) taiko(t, 0.22)
    if (step === 12 && bar % 4 === 3) taiko(t, 0.12, musicGain, 1.3)
  } },
  battle: { bpm: 128, bars: 4, play: (t, bar, step, sd) => {
    const d = BATTLE_DRUM[step]
    if (d === 2) taiko(t, step === 0 ? 0.42 : 0.3)
    else if (d === 1) rim(t, 0.09)
    if (step % 2 === 0) bass(t, BATTLE_BASS[bar] + (step % 8 === 6 ? 7 : 0), sd * 1.8)
    const n = BATTLE_MELODY[bar][step]
    if (n) {
      let len = 1
      while (step + len < 16 && !BATTLE_MELODY[bar][step + len] && len < 4) len++
      flute(t, n, sd * len * 0.95)
    }
  } },
}

let track = null
let nextT = 0
let pos = 0 // 전체 스텝 번호
function schedule() {
  if (!ac || !track || ac.state !== 'running') return
  const tr = TRACKS[track]
  const sd = 60 / tr.bpm / 4 // 16분음표 길이
  if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05
  while (nextT < ac.currentTime + 0.25) {
    const bar = Math.floor(pos / 16) % tr.bars
    if (musicOn) tr.play(nextT, bar, pos % 16, sd)
    nextT += sd
    pos++
  }
}
export function setTrack(name) {
  if (name === track) return
  track = name
  pos = 0
  if (ac) nextT = ac.currentTime + 0.12
}

// ---------- 효과음 ----------
const now = () => ac.currentTime + 0.01
export const sfx = {
  click() { if (!ac) return; rim(now(), 0.1, out); pluck(now(), 81, 0.05, out) },
  coin() {
    if (!ac) return
    const t = now()
    for (const [m, d] of [[88, 0], [93, 0.07]]) {
      const o = ac.createOscillator()
      o.type = 'square'
      o.frequency.value = hz(m)
      const g = ac.createGain()
      g.gain.setValueAtTime(0.06, t + d)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18)
      o.connect(g); g.connect(out)
      o.start(t + d); o.stop(t + d + 0.2)
    }
  },
  build() { if (!ac) return; const t = now(); taiko(t, 0.18, out, 1.8); taiko(t + 0.12, 0.14, out, 2.1); this.coin() },
  recruit() {
    if (!ac) return
    const t = now()
    taiko(t, 0.3, out); taiko(t + 0.14, 0.24, out, 1.15)
    for (const [i, m] of [69, 74].entries()) flute2(t + 0.05 + i * 0.12, m, 0.16)
  },
  horn() {
    // 출진 나팔(뿔피리): 낮게 시작해 올라가며 길게
    if (!ac) return
    const t = now()
    const o = ac.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(hz(45), t)
    o.frequency.exponentialRampToValueAtTime(hz(50), t + 0.25)
    o.frequency.setValueAtTime(hz(50), t + 0.9)
    o.frequency.exponentialRampToValueAtTime(hz(57), t + 1.1)
    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(400, t)
    lp.frequency.linearRampToValueAtTime(1400, t + 1.0)
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.12)
    g.gain.setValueAtTime(0.2, t + 1.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8)
    o.connect(lp); lp.connect(g); g.connect(out)
    o.start(t); o.stop(t + 1.9)
    for (let i = 0; i < 4; i++) taiko(t + 0.5 + i * 0.22, 0.3 - i * 0.03, out)
  },
  gong() { if (!ac) return; gongAt(now(), 0.22, out) },
  error() {
    if (!ac) return
    const t = now()
    const o = ac.createOscillator()
    o.type = 'square'
    o.frequency.setValueAtTime(180, t)
    o.frequency.setValueAtTime(140, t + 0.08)
    const g = ac.createGain()
    g.gain.setValueAtTime(0.05, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    o.connect(g); g.connect(out)
    o.start(t); o.stop(t + 0.22)
  },
  good() { if (!ac) return; const t = now(); [74, 77, 81].forEach((m, i) => pluck(t + i * 0.09, m, 0.16, out)) },
  bad() { if (!ac) return; const t = now(); [69, 65, 62].forEach((m, i) => pluck(t + i * 0.12, m, 0.14, out)) },
  enemyTurn() { if (!ac) return; const t = now(); for (let i = 0; i < 3; i++) taiko(t + i * 0.16, 0.22, out, 0.9) },
  alarm() { if (!ac) return; const t = now(); taiko(t, 0.3, out, 0.8); gongAt(t + 0.05, 0.12, out, 130) },
  ending(win) {
    if (!ac) return
    const t = now()
    gongAt(t, 0.3, out, win ? 110 : 82)
    const line = win ? [62, 65, 69, 74, 72, 74, 77, 81, 86] : [69, 67, 65, 62, 60, 57, 50]
    line.forEach((m, i) => pluck(t + 0.4 + i * (win ? 0.16 : 0.24), m, 0.18, out))
    if (win) for (let i = 0; i < 6; i++) taiko(t + 0.4 + i * 0.32, 0.3, out)
  },
}
function flute2(t, m, dur) {
  const o = ac.createOscillator()
  o.type = 'sawtooth'
  o.frequency.value = hz(m)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1200
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.08, t + 0.03)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(lp); lp.connect(g); g.connect(out)
  o.start(t); o.stop(t + dur + 0.02)
}
