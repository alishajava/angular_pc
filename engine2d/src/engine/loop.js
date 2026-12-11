// 고정 시간 간격(fixed timestep) 게임 루프: 갱신은 항상 같은 dt, 그리기는 화면 주사율대로
export class Loop {
  constructor({ update, render, step = 1 / 60, maxSteps = 5, raf = null, now = null } = {}) {
    this.update = update
    this.render = render
    this.step = step
    this.maxSteps = maxSteps
    this.running = false
    this.acc = 0
    this.last = 0
    this.time = 0
    this.frame = 0
    this.fps = 0
    this._fpsT = 0
    this._fpsN = 0
    this.timeScale = 1
    this.paused = false
    this._raf = raf || ((fn) => requestAnimationFrame(fn))
    this._now = now || (() => performance.now())
  }
  start() {
    if (this.running) return
    this.running = true
    this.last = this._now()
    const tick = () => {
      if (!this.running) return
      this.tick(this._now())
      this._raf(tick)
    }
    this._raf(tick)
  }
  stop() { this.running = false }
  /** 한 프레임 진행 (테스트에서 직접 호출 가능). now 는 ms */
  tick(now) {
    let dt = Math.min(0.25, (now - this.last) / 1000)
    this.last = now
    this._fpsT += dt; this._fpsN++
    if (this._fpsT >= 0.5) { this.fps = this._fpsN / this._fpsT; this._fpsT = 0; this._fpsN = 0 }
    if (!this.paused) {
      this.acc += dt * this.timeScale
      let n = 0
      while (this.acc >= this.step && n < this.maxSteps) {
        this.update(this.step)
        this.acc -= this.step
        this.time += this.step
        n++
      }
      if (n === this.maxSteps) this.acc = 0 // 너무 느려지면 따라잡기 포기
    }
    this.frame++
    if (this.render) this.render(this.acc / this.step)
  }
}
