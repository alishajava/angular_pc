// 엔진 데모: 별 모으기 — 엔진의 모든 모듈(루프·입력·카메라·렌더러·충돌·오디오·씬·저장·파티클·트윈·월드)을 사용한다
import { Engine, Scene, Store, World, ParallaxLayer, makeCanvas, moveAndCollide, aabb, RNG, ease } from '../engine/index.js'

const W = 800, H = 450
const GROUND_Y = 380
const LEVEL_W = 3600
const store = new Store('engine2d-demo', { best: 0, plays: 0 })

const game = new Engine({ canvas: document.getElementById('game'), width: W, height: H, seed: 1234 })
const { input, audio, camera, particles, tweens } = game
input.bind('left', ['ArrowLeft', 'KeyA']).bind('right', ['ArrowRight', 'KeyD']).bind('jump', ['ArrowUp', 'KeyW', 'Space']).bind('confirm', ['Enter', 'Space'])

// ---- 효과음/음악 (합성) ----
audio
  .define('jump', (a) => a.tone(320, 0.14, { type: 'triangle', vol: 0.06, to: 700 }))
  .define('star', (a) => { a.tone(1046, 0.08, { type: 'square', vol: 0.04 }); a.tone(1568, 0.14, { type: 'square', vol: 0.04, delay: 0.06 }) })
  .define('stomp', (a) => { a.noise(0.1, { vol: 0.1, freq: 900 }); a.tone(180, 0.12, { type: 'square', vol: 0.06, to: 90 }) })
  .define('hurt', (a) => { a.noise(0.2, { vol: 0.12, freq: 600 }); a.tone(150, 0.3, { type: 'sawtooth', vol: 0.06, to: 60 }) })
  .define('win', (a) => [523, 659, 784, 1047].forEach((f, i) => a.tone(f, 0.25, { type: 'triangle', vol: 0.07, delay: i * 0.1 })))
const SONG = { bpm: 108, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] }

// ---- 배경(코드로 한 번 그려 캐시) ----
const sky = makeCanvas(W, H, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, H)
  gr.addColorStop(0, '#0e1236'); gr.addColorStop(0.6, '#4a3a8a'); gr.addColorStop(1, '#e8906a')
  g.fillStyle = gr; g.fillRect(0, 0, W, H)
  const r = new RNG(5)
  g.fillStyle = '#fff'
  for (let i = 0; i < 70; i++) { g.globalAlpha = 0.3 + r.next() * 0.6; g.fillRect(r.next() * W, r.next() * H * 0.55, 1.5, 1.5) }
  g.globalAlpha = 1
  g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(640, 90, 34, 0, 6.2832); g.fill()
})
const hills = (color, base, amp, seed) => makeCanvas(1200, 260, (g, w, h) => {
  const r = new RNG(seed)
  const ph = [r.range(0, 6), r.range(0, 6), r.range(0, 6)]
  g.fillStyle = color; g.beginPath(); g.moveTo(0, h)
  for (let x = 0; x <= w; x += 8) g.lineTo(x, base - amp * (Math.sin((6.2832 * 2 * x) / w + ph[0]) * 0.6 + Math.sin((6.2832 * 5 * x) / w + ph[1]) * 0.3 + Math.sin((6.2832 * 9 * x) / w + ph[2]) * 0.1))
  g.lineTo(w, h); g.closePath(); g.fill()
})
const layers = [
  new ParallaxLayer(hills('#3a2f72', 150, 70, 1), 0.15, GROUND_Y - 260 + 40),
  new ParallaxLayer(hills('#251f55', 170, 50, 2), 0.35, GROUND_Y - 260 + 70),
]

// ---- 레벨 생성 ----
function buildLevel(rng) {
  const solids = [{ x: -200, y: GROUND_Y, w: LEVEL_W + 400, h: 200 }, { x: -220, y: -400, w: 40, h: 1000 }, { x: LEVEL_W + 180, y: -400, w: 40, h: 1000 }]
  const stars = []
  let x = 260
  while (x < LEVEL_W - 200) {
    const w = rng.int(90, 180), y = GROUND_Y - rng.int(70, 150)
    solids.push({ x, y, w, h: 14, oneWay: true })
    const n = Math.max(1, Math.floor(w / 40))
    for (let i = 0; i < n; i++) stars.push({ x: x + 24 + i * 40, y: y - 30, got: false })
    x += w + rng.int(80, 220)
  }
  for (let i = 0; i < 14; i++) stars.push({ x: rng.range(120, LEVEL_W - 120), y: GROUND_Y - 24, got: false })
  return { solids, stars }
}

class Title extends Scene {
  enter() { this.t = 0; this.bob = { y: 0 }; tweens.to(this.bob, { y: 8 }, 0.8, { easing: 'inOutQuad' }); audio.playMusic(SONG) }
  update(dt) {
    this.t += dt
    if (this.t % 1.6 < dt) tweens.to(this.bob, { y: this.bob.y > 4 ? 0 : 8 }, 0.8, { easing: 'inOutQuad' })
    if (input.pressed('confirm') || input.pointer.pressed) { audio.play('star'); game.scenes.go('play') }
  }
  render(r) {
    r.ctx.drawImage(sky, 0, 0)
    layers.forEach((l, i) => l.draw(r, this.t * (20 + i * 10) / l.factor * 0.3, W))
    r.rect(0, GROUND_Y - 60, W, H, '#1a1440')
    r.text('별 모으기', W / 2, 150 + this.bob.y, { size: 64, align: 'center', color: '#ffe58a', stroke: '#2a1c06' })
    r.text('2D 엔진 데모', W / 2, 190, { size: 20, align: 'center', color: '#cfd8ff' })
    r.text(`최고 점수 ${store.get('best')}`, W / 2, 250, { size: 18, align: 'center', color: '#fff' })
    r.text('← → 이동 · ↑ / Space 점프(2단) · 슬라임은 밟아서 처치', W / 2, 330, { size: 15, align: 'center', color: '#b8c4f0', weight: '500' })
    if (Math.floor(this.t * 2) % 2 === 0) r.text('Enter / 클릭으로 시작', W / 2, 370, { size: 20, align: 'center', color: '#ffd86a' })
  }
}

class Play extends Scene {
  enter() {
    this.rng = new RNG(Math.floor(Math.random() * 1e9))
    const lv = buildLevel(this.rng)
    this.solids = lv.solids
    this.stars = lv.stars
    this.world = new World()
    this.score = 0
    this.timeLeft = 60
    this.shownScore = { v: 0 }
    this.player = this.world.add({
      x: 80, y: GROUND_Y - 44, w: 22, h: 40, vx: 0, vy: 0, face: 1, jumps: 2, onGround: false, hurt: 0, z: 5, coyote: 0, buffer: 0,
      update: (dt) => this.updatePlayer(dt),
      render: (r) => this.renderPlayer(r),
    }, 'player')
    for (let i = 0; i < 9; i++) this.addSlime(500 + i * 340 + this.rng.range(-80, 80))
    camera.setBounds(0, 0, LEVEL_W, H)
    camera.snap(this.player.x, H / 2)
    this.over = false
  }
  addSlime(x) {
    const range = this.rng.range(80, 160)
    return this.world.add({
      x, y: GROUND_Y - 22, w: 30, h: 22, vx: 0, vy: 0, home: x, range, dir: this.rng.chance(0.5) ? 1 : -1, z: 3, ph: this.rng.range(0, 6),
      update(dt) { this.ph += dt * 6; this.x += this.dir * 55 * dt; if (Math.abs(this.x - this.home) > this.range) this.dir *= -1 },
      render(r) { const s = 1 + Math.sin(this.ph) * 0.08; r.ctx.fillStyle = '#58c88a'; r.ctx.beginPath(); r.ctx.ellipse(this.x + 15, this.y + 22, 17 * s, 20 / s, 0, Math.PI, 0); r.ctx.fill(); r.circle(this.x + 10 + this.dir * 3, this.y + 12, 3, '#fff'); r.circle(this.x + 21 + this.dir * 3, this.y + 12, 3, '#fff'); r.circle(this.x + 11 + this.dir * 4, this.y + 12, 1.4, '#111'); r.circle(this.x + 22 + this.dir * 4, this.y + 12, 1.4, '#111') },
    }, 'slime')
  }
  updatePlayer(dt) {
    const p = this.player
    const ax = input.axis('left', 'right')
    const target = ax * 230
    p.vx += (target - p.vx) * Math.min(1, (ax ? 14 : 18) * dt) // 가속/감속
    if (ax) p.face = ax
    // 코요테 타임 / 점프 버퍼: 발판에서 막 떨어져도, 착지 직전에 눌러도 점프가 된다
    p.coyote = p.onGround ? 0.1 : p.coyote - dt
    p.buffer = input.pressed('jump') ? 0.12 : p.buffer - dt
    if (p.onGround) p.jumps = 2
    if (p.buffer > 0 && (p.coyote > 0 || p.jumps > 0)) {
      p.vy = p.jumps === 2 || p.coyote > 0 ? -520 : -450
      p.jumps = p.coyote > 0 ? 1 : p.jumps - 1
      p.coyote = 0; p.buffer = 0; p.onGround = false
      audio.play('jump')
      particles.emit(p.x + p.w / 2, p.y + p.h, 6, { color: '#fff', speed: [20, 80], angle: [3.3, 6.1], life: [0.2, 0.4], gravity: 200 })
    }
    if (!input.down('jump') && p.vy < -200) p.vy += 2200 * dt // 점프 키를 일찍 떼면 낮게
    p.vy += 1500 * dt
    const wasGround = p.onGround
    moveAndCollide(p, this.solids, dt)
    if (!wasGround && p.onGround) particles.emit(p.x + p.w / 2, p.y + p.h, 8, { color: '#d8d0ff', speed: [30, 110], angle: [3.3, 6.1], life: [0.2, 0.45], gravity: 300 })
    p.hurt = Math.max(0, p.hurt - dt)
    // 별
    for (const s of this.stars) if (!s.got && Math.hypot(s.x - (p.x + p.w / 2), s.y - (p.y + p.h / 2)) < 24) {
      s.got = true; this.score += 10; audio.play('star')
      particles.emit(s.x, s.y, 12, { color: ['#ffe58a', '#fff', '#ffd23f'], speed: [60, 200], life: [0.3, 0.6], glow: true })
      tweens.to(this.shownScore, { v: this.score }, 0.3)
    }
    // 슬라임
    for (const e of this.world.with('slime')) {
      if (!aabb(p, e)) continue
      if (p.vy > 80 && p.y + p.h - e.y < 18) { // 위에서 밟음
        e.dead = true; p.vy = -420; p.jumps = 1; this.score += 25; audio.play('stomp'); camera.shake(4, 0.15)
        particles.emit(e.x + 15, e.y + 14, 16, { color: ['#58c88a', '#9aff9a'], speed: [50, 220], life: [0.3, 0.6], gravity: 500 })
        tweens.to(this.shownScore, { v: this.score }, 0.3)
      } else if (p.hurt <= 0) {
        p.hurt = 1; p.vy = -300; p.vx = (p.x < e.x ? -1 : 1) * 260; this.timeLeft = Math.max(0, this.timeLeft - 5)
        audio.play('hurt'); camera.shake(9, 0.3)
        particles.emit(p.x + 11, p.y + 20, 14, { color: '#ff6a6a', speed: [60, 220], life: [0.3, 0.6], gravity: 300 })
      }
    }
    camera.follow(p.x + p.w / 2 + p.face * 40, H / 2, 0.1, dt)
  }
  renderPlayer(r) {
    const p = this.player
    if (p.hurt > 0 && Math.floor(p.hurt * 20) % 2) return
    const c = r.ctx
    const cx = p.x + p.w / 2, f = p.face
    const run = p.onGround ? Math.sin(game.time * 16) * Math.min(1, Math.abs(p.vx) / 200) : 0
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(cx, GROUND_Y + 2, 14, 4, 0, 0, 6.2832); c.fill()
    c.strokeStyle = '#2a2030'; c.lineWidth = 5; c.lineCap = 'round'
    c.beginPath(); c.moveTo(cx - 3, p.y + 28); c.lineTo(cx - 3 + run * 8, p.y + p.h); c.moveTo(cx + 3, p.y + 28); c.lineTo(cx + 3 - run * 8, p.y + p.h); c.stroke()
    c.fillStyle = '#5a3fb8'; c.beginPath(); c.moveTo(cx - 8, p.y + 14); c.lineTo(cx + 8, p.y + 14); c.lineTo(cx + 11, p.y + 32); c.lineTo(cx - 11, p.y + 32); c.fill()
    c.fillStyle = '#f2d4b4'; c.beginPath(); c.arc(cx, p.y + 9, 8, 0, 6.2832); c.fill()
    c.fillStyle = '#5a3fb8'; c.beginPath(); c.moveTo(cx - 10, p.y + 6); c.lineTo(cx + f * 2, p.y - 12); c.lineTo(cx + 10, p.y + 6); c.fill()
    c.fillStyle = '#111'; c.beginPath(); c.arc(cx + f * 4, p.y + 10, 1.5, 0, 6.2832); c.fill()
  }
  update(dt) {
    if (this.over) { if (input.pressed('confirm') || input.pointer.pressed) game.scenes.go('title'); return }
    this.world.update(dt)
    this.timeLeft -= dt
    if (this.timeLeft <= 0 || this.stars.every((s) => s.got)) this.finish()
  }
  finish() {
    this.over = true
    const best = store.get('best')
    this.newBest = this.score > best
    if (this.newBest) store.set('best', this.score)
    store.set('plays', store.get('plays') + 1)
    audio.play('win')
  }
  render(r) {
    const c = r.ctx
    c.drawImage(sky, 0, 0)
    for (const l of layers) l.draw(r, camera.x - W / 2, W)
    camera.apply(c)
    // 땅
    r.rect(-200, GROUND_Y, LEVEL_W + 400, 200, '#3a2a1e'); r.rect(-200, GROUND_Y, LEVEL_W + 400, 12, '#4a9a3a')
    const v = camera.view
    for (const s of this.solids) if (s.oneWay && s.x + s.w > v.x && s.x < v.x + v.w) { r.rect(s.x, s.y, s.w, 14, '#7a5a34'); r.rect(s.x, s.y, s.w, 4, '#5aaa44') }
    for (const s of this.stars) if (!s.got && s.x > v.x - 20 && s.x < v.x + v.w + 20) { const bob = Math.sin(game.time * 4 + s.x) * 3; r.glow(s.x, s.y + bob, 20, '#ffe58a', 0.5); r.text('★', s.x, s.y + bob + 7, { size: 20, align: 'center', color: '#ffd23f' }) }
    this.world.render(r)
    particles.render(c)
    c.restore()
    // HUD
    r.rect(0, 0, W, 34, 'rgba(0,0,0,0.35)')
    r.text(`★ ${Math.round(this.shownScore.v)}`, 14, 24, { size: 20, color: '#ffe58a' })
    r.text(`${Math.ceil(Math.max(0, this.timeLeft))}초`, W / 2, 24, { size: 20, align: 'center', color: this.timeLeft < 10 ? '#ff7a7a' : '#fff' })
    r.text(`남은 별 ${this.stars.filter((s) => !s.got).length}`, W - 14, 24, { size: 16, align: 'right', color: '#cfd8ff' })
    if (this.over) {
      r.rect(0, 0, W, H, 'rgba(0,0,0,0.55)')
      r.text(this.stars.every((s) => s.got) ? '모든 별 수집!' : '시간 종료', W / 2, 170, { size: 44, align: 'center', color: '#ffe58a', stroke: '#2a1c06' })
      r.text(`점수 ${this.score}${this.newBest ? '  ★ 최고 기록!' : ''}`, W / 2, 225, { size: 26, align: 'center', color: '#fff' })
      r.text('Enter / 클릭으로 처음으로', W / 2, 290, { size: 18, align: 'center', color: '#ffd86a' })
    }
  }
}

game.scenes.register('title', Title).register('play', Play).change('title')
game.start()

// 터치 버튼
if (matchMedia('(pointer: coarse)').matches) {
  for (const [id, act] of [['bl', 'left'], ['br', 'right'], ['bj', 'jump']]) {
    const b = document.getElementById(id)
    b.style.display = 'block'
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); input.setVirtual(act, true); input.pointer.pressed = true })
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => input.setVirtual(act, false))
  }
}
window.__engine = game
window.__ease = ease
