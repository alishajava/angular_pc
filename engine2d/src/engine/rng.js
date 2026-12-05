// 시드 난수 (같은 시드 → 같은 결과, 테스트·리플레이에 유용)
export class RNG {
  constructor(seed = Date.now()) { this.s = seed | 0 }
  next() {
    this.s = (this.s + 0x6d2b79f5) | 0
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(a, b) { return a + this.next() * (b - a) }
  int(a, b) { return Math.floor(this.range(a, b + 1)) }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)] }
  chance(p) { return this.next() < p }
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const lerp = (a, b, t) => a + (b - a) * t
