// 엔진 진입점: 모든 모듈을 묶어 Engine 한 개로 쓰게 한다
import { Loop } from './loop.js'
import { Input } from './input.js'
import { Camera } from './camera.js'
import { Renderer } from './renderer.js'
import { AudioEngine } from './audio.js'
import { SceneManager } from './scene.js'
import { Tweens } from './tween.js'
import { Particles } from './particles.js'
import { World } from './world.js'
import { RNG } from './rng.js'

export * from './rng.js'
export * from './tween.js'
export * from './collision.js'
export * from './loop.js'
export * from './input.js'
export * from './camera.js'
export * from './renderer.js'
export * from './audio.js'
export * from './scene.js'
export * from './store.js'
export * from './particles.js'
export * from './world.js'

/**
 * 사용 예:
 *   const game = new Engine({ canvas, width: 800, height: 450 })
 *   game.scenes.register('play', PlayScene).change('play')
 *   game.start()
 */
export class Engine {
  constructor({ canvas, width = 800, height = 450, seed = Date.now(), pixelArt = false } = {}) {
    this.canvas = canvas
    this.renderer = new Renderer(canvas, { virtualW: width, virtualH: height, pixelArt })
    this.width = width
    this.height = height
    this.input = new Input().attach(window, canvas)
    this.camera = new Camera(width, height)
    this.audio = new AudioEngine()
    this.tweens = new Tweens()
    this.particles = new Particles()
    this.rng = new RNG(seed)
    this.scenes = new SceneManager(this)
    this.time = 0
    this.loop = new Loop({ update: (dt) => this._update(dt), render: (a) => this._render(a) })
    window.addEventListener('resize', () => this.renderer.resize())
    // 첫 입력에서 오디오 잠금 해제
    const unlock = () => { this.audio.unlock(); this.audio.flushPending() }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
  }
  _update(dt) {
    this.time += dt
    this.scenes.update(dt)
    this.tweens.update(dt)
    this.particles.update(dt)
    this.camera.update(dt, () => this.rng.next())
    this.input.endFrame()
  }
  _render(alpha) {
    this.renderer.begin('#000')
    this.scenes.render(this.renderer, alpha)
  }
  start() { this.loop.start(); return this }
  stop() { this.loop.stop() }
}
