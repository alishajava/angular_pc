// 파티클: 폭발·먼지·반짝임. 중력/감속/크기·투명도 변화 지원
export class Particles {
  constructor(max = 600, rng = Math.random) { this.list = []; this.max = max; this.rng = rng }
  emit(x, y, n, { color = '#fff', speed = [40, 160], angle = [0, 6.2832], life = [0.3, 0.7], size = [2, 4], gravity = 0, drag = 0, shrink = true, glow = false } = {}) {
    const R = this.rng
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift()
      const a = angle[0] + R() * (angle[1] - angle[0])
      const s = speed[0] + R() * (speed[1] - speed[0])
      const l = life[0] + R() * (life[1] - life[0])
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, size: size[0] + R() * (size[1] - size[0]), color: Array.isArray(color) ? color[Math.floor(R() * color.length)] : color, gravity, drag, shrink, glow })
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.life -= dt
      p.vy += p.gravity * dt
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k }
      p.x += p.vx * dt; p.y += p.vy * dt
    }
    this.list = this.list.filter((p) => p.life > 0)
  }
  render(ctx) {
    for (const p of this.list) {
      const k = p.life / p.max
      const s = p.shrink ? p.size * k : p.size
      ctx.globalAlpha = Math.min(1, k * 1.5)
      ctx.fillStyle = p.color
      if (p.glow) { ctx.beginPath(); ctx.arc(p.x, p.y, s * 1.6, 0, 6.2832); ctx.fill() } else ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s)
    }
    ctx.globalAlpha = 1
  }
}
