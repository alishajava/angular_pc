// 이징 함수 + 트윈 관리자
export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => t * (2 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2) },
  outBounce: (t) => {
    const n = 7.5625, d = 2.75
    if (t < 1 / d) return n * t * t
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
    return n * (t -= 2.625 / d) * t + 0.984375
  },
}

export class Tweens {
  constructor() { this.list = [] }
  /** obj 의 속성들을 to 값으로 dur 초 동안 보간. onDone 콜백 가능 */
  to(obj, to, dur, { easing = 'outQuad', delay = 0, onDone = null } = {}) {
    const fn = typeof easing === 'function' ? easing : ease[easing] || ease.linear
    const from = {}
    for (const k of Object.keys(to)) from[k] = obj[k]
    const tw = { obj, from, to, dur: Math.max(1e-6, dur), t: -delay, fn, onDone, dead: false }
    this.list.push(tw)
    return tw
  }
  cancel(tw) { tw.dead = true }
  update(dt) {
    for (const tw of this.list) {
      if (tw.dead) continue
      tw.t += dt
      if (tw.t < 0) continue
      const k = Math.min(1, tw.t / tw.dur)
      const e = tw.fn(k)
      for (const key of Object.keys(tw.to)) tw.obj[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * e
      if (k >= 1) { tw.dead = true; if (tw.onDone) tw.onDone() }
    }
    this.list = this.list.filter((t) => !t.dead)
  }
  get count() { return this.list.length }
}
