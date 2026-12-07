// 허브(육성 화면) 배경음악: 부드럽고 희망찬 아르페지오 (WebAudio 합성)
let ac = null, master = null, timer = null, on = false, next = 0, step = 0, muted = false
try { muted = localStorage.getItem('racingcareer-mute') === '1' } catch { /* noop */ }
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
const PROG = [[48, [0, 4, 7]], [43, [0, 4, 7]], [45, [0, 3, 7]], [41, [0, 4, 7]], [48, [0, 4, 7]], [43, [0, 4, 7]], [41, [0, 4, 7]], [43, [0, 4, 7, 10]]]
const MEL = [[[0, 76], [6, 79], [10, 76]], [[0, 74], [8, 71]], [[0, 72], [6, 76], [10, 79]], [[0, 77], [8, 76], [12, 72]], [[0, 79], [6, 76], [10, 72]], [[0, 74], [6, 71], [10, 74]], [[0, 72], [6, 77], [10, 81]], [[0, 79], [8, 74], [12, 71]]]
function tone(f, dur, vol, type, delay) {
  const t = ac.currentTime + delay
  const o = ac.createOscillator(); o.type = type; o.frequency.value = f
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05)
}
function sched() {
  if (!on || !ac) return
  const s16 = 60 / 88 / 4
  while (next < ac.currentTime + 0.3) {
    const d = Math.max(0, next - ac.currentTime)
    const k = step % 16, bar = Math.floor(step / 16) % PROG.length
    const [root, ints] = PROG[bar]
    if (k % 8 === 0) tone(mtof(root - 12), s16 * 7, 0.12, 'sine', d)
    if (k % 2 === 0) tone(mtof(root + 12 + ints[(k / 2 | 0) % ints.length]), s16 * 3, 0.06, 'triangle', d)
    for (const [pos, m] of MEL[bar]) if (k === pos) tone(mtof(m), s16 * 5, 0.07, 'sine', d)
    next += s16; step++
  }
}
export const hubMusic = {
  start() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination) } catch { return } }
    if (ac.state === 'suspended') ac.resume()
    if (on) return
    on = true; next = ac.currentTime + 0.1; step = 0; timer = setInterval(sched, 100)
  },
  stop() { on = false; clearInterval(timer); timer = null },
  setMuted(m) { muted = m; try { localStorage.setItem('racingcareer-mute', m ? '1' : '0') } catch { /* noop */ } if (master) master.gain.value = m ? 0 : 1 },
  get muted() { return muted },
}
