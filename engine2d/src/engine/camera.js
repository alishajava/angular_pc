// 카메라: 추적(lerp), 화면 흔들림, 줌, 월드↔화면 좌표 변환, 이동 범위 제한
export class Camera {
  constructor(viewW = 800, viewH = 450) {
    this.x = 0; this.y = 0 // 화면 중앙에 오는 월드 좌표
    this.zoom = 1
    this.viewW = viewW; this.viewH = viewH
    this.shakeT = 0; this.shakeMag = 0
    this.bounds = null // {x0,y0,x1,y1}
    this.ox = 0; this.oy = 0 // 흔들림 오프셋
  }
  resize(w, h) { this.viewW = w; this.viewH = h }
  setBounds(x0, y0, x1, y1) { this.bounds = { x0, y0, x1, y1 } }
  follow(tx, ty, lerp = 0.12, dt = 1 / 60) {
    // 프레임 시간에 영향받지 않는 보간
    const k = 1 - Math.pow(1 - lerp, dt * 60)
    this.x += (tx - this.x) * k
    this.y += (ty - this.y) * k
    this.clamp()
  }
  snap(tx, ty) { this.x = tx; this.y = ty; this.clamp() }
  clamp() {
    if (!this.bounds) return
    const hw = this.viewW / 2 / this.zoom, hh = this.viewH / 2 / this.zoom
    const { x0, y0, x1, y1 } = this.bounds
    this.x = x1 - x0 < hw * 2 ? (x0 + x1) / 2 : Math.max(x0 + hw, Math.min(x1 - hw, this.x))
    this.y = y1 - y0 < hh * 2 ? (y0 + y1) / 2 : Math.max(y0 + hh, Math.min(y1 - hh, this.y))
  }
  shake(mag = 8, dur = 0.25) { this.shakeMag = Math.max(this.shakeMag, mag); this.shakeT = Math.max(this.shakeT, dur); this._shakeDur = dur }
  update(dt, rand = Math.random) {
    if (this.shakeT > 0) {
      this.shakeT -= dt
      const k = Math.max(0, this.shakeT / (this._shakeDur || 0.25))
      this.ox = (rand() - 0.5) * 2 * this.shakeMag * k
      this.oy = (rand() - 0.5) * 2 * this.shakeMag * k
      if (this.shakeT <= 0) { this.shakeMag = 0; this.ox = this.oy = 0 }
    }
  }
  worldToScreen(wx, wy) { return { x: (wx - this.x) * this.zoom + this.viewW / 2 + this.ox, y: (wy - this.y) * this.zoom + this.viewH / 2 + this.oy } }
  screenToWorld(sx, sy) { return { x: (sx - this.viewW / 2 - this.ox) / this.zoom + this.x, y: (sy - this.viewH / 2 - this.oy) / this.zoom + this.y } }
  /** 월드 좌표로 그릴 수 있게 변환 적용 (사용 후 ctx.restore()) */
  apply(ctx) {
    ctx.save()
    ctx.translate(this.viewW / 2 + this.ox, this.viewH / 2 + this.oy)
    ctx.scale(this.zoom, this.zoom)
    ctx.translate(-this.x, -this.y)
  }
  /** 화면에 보이는 월드 영역 (컬링용) */
  get view() { const hw = this.viewW / 2 / this.zoom, hh = this.viewH / 2 / this.zoom; return { x: this.x - hw, y: this.y - hh, w: hw * 2, h: hh * 2 } }
}
