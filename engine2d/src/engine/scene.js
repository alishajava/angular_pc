// 씬 관리: 메뉴 → 게임 → 결과 같은 화면 전환 (fade 전환 지원)
export class Scene {
  /** game: Engine 인스턴스 (엔진이 주입) */
  constructor(game) { this.game = game }
  enter(_params) {}
  exit() {}
  update(_dt) {}
  render(_r, _alpha) {}
}

export class SceneManager {
  constructor(game) {
    this.game = game
    this.scenes = new Map()
    this.current = null
    this.currentName = null
    this.fade = { a: 0, dir: 0, speed: 3, next: null } // dir: 1 어두워짐, -1 밝아짐
  }
  register(name, SceneClass) { this.scenes.set(name, SceneClass); return this }
  /** 즉시 전환 */
  change(name, params) {
    if (this.current) this.current.exit()
    const C = this.scenes.get(name)
    if (!C) throw new Error(`scene not registered: ${name}`)
    this.current = typeof C === 'function' ? new C(this.game) : C
    this.currentName = name
    this.current.enter(params)
  }
  /** 페이드 아웃 → 전환 → 페이드 인 */
  go(name, params, speed = 3) {
    if (this.fade.dir === 1) return
    this.fade = { a: this.fade.a, dir: 1, speed, next: { name, params } }
  }
  update(dt) {
    const f = this.fade
    if (f.dir === 1) {
      f.a = Math.min(1, f.a + dt * f.speed)
      if (f.a >= 1) { this.change(f.next.name, f.next.params); f.next = null; f.dir = -1 }
    } else if (f.dir === -1) {
      f.a = Math.max(0, f.a - dt * f.speed)
      if (f.a <= 0) f.dir = 0
    }
    if (this.current && f.dir !== 1) this.current.update(dt)
  }
  render(r, alpha) {
    if (this.current) this.current.render(r, alpha)
    if (this.fade.a > 0) { r.ctx.fillStyle = `rgba(0,0,0,${this.fade.a})`; r.ctx.fillRect(0, 0, r.virtualW, r.virtualH) }
  }
}
