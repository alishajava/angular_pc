import test from 'node:test'
import assert from 'node:assert/strict'
import { RNG, clamp, lerp } from '../src/engine/rng.js'
import { Tweens, ease } from '../src/engine/tween.js'
import { aabb, circles, circleRect, SpatialHash, moveAndCollide } from '../src/engine/collision.js'
import { Loop } from '../src/engine/loop.js'
import { Camera } from '../src/engine/camera.js'
import { SceneManager, Scene } from '../src/engine/scene.js'
import { Store } from '../src/engine/store.js'
import { World } from '../src/engine/world.js'
import { Particles } from '../src/engine/particles.js'
import { Input } from '../src/engine/input.js'
import { Animator } from '../src/engine/renderer.js'

test('RNG: 같은 시드는 같은 수열, 범위 지킴', () => {
  const a = new RNG(42), b = new RNG(42)
  for (let i = 0; i < 50; i++) assert.equal(a.next(), b.next())
  const r = new RNG(7)
  for (let i = 0; i < 500; i++) { const v = r.range(3, 5); assert.ok(v >= 3 && v < 5); const n = r.int(1, 6); assert.ok(n >= 1 && n <= 6) }
  assert.equal(clamp(9, 0, 5), 5); assert.equal(lerp(0, 10, 0.5), 5)
})

test('Tween: 값 보간, 지연, 완료 콜백', () => {
  const tw = new Tweens(); const o = { x: 0, y: 10 }; let done = 0
  tw.to(o, { x: 100, y: 0 }, 1, { easing: 'linear', delay: 0.5, onDone: () => done++ })
  tw.update(0.4); assert.equal(o.x, 0)
  tw.update(0.6); assert.ok(Math.abs(o.x - 50) < 1e-6) // 지연(0.5s)이 끝난 뒤 0.5초 진행 → 절반
  tw.update(1); assert.equal(o.x, 100); assert.equal(o.y, 0); assert.equal(done, 1); assert.equal(tw.count, 0)
  for (const k of Object.keys(ease)) { assert.ok(Math.abs(ease[k](0)) < 1e-9, k); assert.ok(Math.abs(ease[k](1) - 1) < 1e-9, k) }
})

test('충돌: AABB / 원 / 원-사각형', () => {
  assert.ok(aabb({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 5, h: 5 }))
  assert.ok(!aabb({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 5, h: 5 }))
  assert.ok(circles({ x: 0, y: 0, r: 5 }, { x: 8, y: 0, r: 5 }))
  assert.ok(!circles({ x: 0, y: 0, r: 5 }, { x: 10, y: 0, r: 5 }))
  assert.ok(circleRect({ x: 12, y: 5, r: 3 }, { x: 0, y: 0, w: 10, h: 10 }))
  assert.ok(!circleRect({ x: 14, y: 5, r: 3 }, { x: 0, y: 0, w: 10, h: 10 }))
})

test('공간 해시: 근처 객체만, 중복 없이', () => {
  const h = new SpatialHash(50)
  const a = { n: 'a' }, b = { n: 'b' }, c = { n: 'c' }
  h.insert(a, 10, 10, 5, 5); h.insert(b, 40, 40, 40, 40); h.insert(c, 900, 900)
  const q = h.query(0, 0, 60, 60)
  assert.ok(q.includes(a) && q.includes(b)); assert.ok(!q.includes(c))
  assert.equal(new Set(q).size, q.length)
  h.clear(); assert.equal(h.query(0, 0, 1000, 1000).length, 0)
})

test('플랫포머 물리: 착지, 벽, 천장, 한 방향 발판', () => {
  const floor = { x: -100, y: 100, w: 400, h: 20 }
  const body = { x: 0, y: 0, w: 20, h: 40, vx: 0, vy: 0 }
  for (let i = 0; i < 120; i++) { body.vy += 1500 / 60; moveAndCollide(body, [floor], 1 / 60) }
  assert.equal(body.y, 60); assert.ok(body.onGround); assert.equal(body.vy, 0)
  const wall = { x: 100, y: 0, w: 20, h: 200 }
  for (let i = 0; i < 60; i++) { body.vx = 300; moveAndCollide(body, [floor, wall], 1 / 60) }
  assert.equal(body.x, 80); assert.equal(body.hitWall, 1)
  // 천장
  const b2 = { x: 0, y: 50, w: 20, h: 20, vx: 0, vy: -500 }
  moveAndCollide(b2, [{ x: -10, y: 0, w: 100, h: 40 }], 0.1)
  assert.equal(b2.y, 40); assert.equal(b2.vy, 0)
  // 한 방향 발판: 아래에서 위로는 통과, 위에서 아래로는 착지
  const plat = { x: -50, y: 100, w: 200, h: 10, oneWay: true }
  const up = { x: 0, y: 130, w: 20, h: 30, vx: 0, vy: -400 }
  moveAndCollide(up, [plat], 0.1); assert.ok(!up.onGround); assert.ok(up.y < 100)
  const down = { x: 0, y: 40, w: 20, h: 30, vx: 0, vy: 300 }
  for (let i = 0; i < 30; i++) moveAndCollide(down, [plat], 1 / 60)
  assert.ok(down.onGround); assert.equal(down.y, 70)
})

test('Loop: 고정 간격 갱신, 따라잡기 상한, 일시정지', () => {
  let upd = 0, ren = 0
  const loop = new Loop({ update: () => upd++, render: () => ren++, step: 1 / 60, maxSteps: 5 })
  loop.last = 0
  loop.tick(1000 / 30) // 33ms → 2번 갱신
  assert.equal(upd, 2); assert.equal(ren, 1)
  loop.tick(1000 / 30 + 5000) // 아주 긴 프레임 → 상한(0.25s=15번 → maxSteps 5)
  assert.equal(upd, 7)
  loop.paused = true; loop.tick(1000 / 30 + 5100); assert.equal(upd, 7)
})

test('Camera: 추적·범위 제한·좌표 변환·흔들림', () => {
  const c = new Camera(800, 450)
  c.setBounds(0, 0, 2000, 450)
  c.snap(0, 225); assert.equal(c.x, 400)
  c.follow(1000, 225, 1, 1 / 60); assert.equal(c.x, 1000)
  c.snap(5000, 0); assert.equal(c.x, 1600)
  const s = c.worldToScreen(1600, 225); assert.equal(s.x, 400)
  const w = c.screenToWorld(s.x, s.y); assert.ok(Math.abs(w.x - 1600) < 1e-9)
  c.shake(10, 0.2); c.update(0.05, () => 1); assert.ok(c.ox !== 0); c.update(1, () => 1); assert.equal(c.ox, 0)
})

test('SceneManager: 등록/전환/페이드', () => {
  const log = []
  class A extends Scene { enter(p) { log.push('A+' + (p || '')) } exit() { log.push('A-') } update() { log.push('Au') } }
  class B extends Scene { enter() { log.push('B+') } update() { log.push('Bu') } }
  const m = new SceneManager({})
  m.register('a', A).register('b', B)
  m.change('a', 'x'); m.update(0.1)
  m.go('b', null, 10)
  m.update(0.1) // 페이드아웃 완료 → 전환
  assert.equal(m.currentName, 'b'); assert.deepEqual(log.slice(0, 4), ['A+x', 'Au', 'A-', 'B+'])
  m.update(0.2); assert.equal(m.fade.dir, 0)
  assert.throws(() => m.change('nope'))
})

test('Store: 저장/불러오기/기본값/깨진 데이터/버전', () => {
  const mem = new Map()
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) }
  const s = new Store('t', { best: 0, opts: { a: 1 } }, { storage, version: 1 })
  assert.equal(s.get('best'), 0)
  s.set('best', 99)
  assert.equal(new Store('t', { best: 0 }, { storage, version: 1 }).get('best'), 99)
  assert.equal(new Store('t', { best: 5 }, { storage, version: 2 }).get('best'), 5) // 버전 다르면 초기화
  mem.set('t', '{깨진'); assert.equal(new Store('t', { best: 7 }, { storage }).get('best'), 7)
  const bad = new Store('x', {}, { storage: { getItem() { throw new Error('x') }, setItem() { throw new Error('x') } } })
  assert.equal(bad.save(), false)
})

test('World: 지연 추가/삭제, 태그, 갱신 중 추가 안전', () => {
  const w = new World()
  const log = []
  const e1 = w.add({ update(dt, world) { log.push('e1'); world.add({ update() { log.push('child') } }, 'kid') } }, 'a')
  w.update(0.1)
  assert.deepEqual(log, ['e1']); assert.equal(w.count, 2)
  w.update(0.1); assert.ok(log.includes('child'))
  w.remove(e1); w.update(0.1)
  assert.ok(!w.with('a').length); assert.ok(w.with('kid').length >= 1)
  w.clear(); assert.equal(w.count, 0)
})

test('Particles: 개수 상한과 수명', () => {
  const p = new Particles(10, () => 0.5)
  p.emit(0, 0, 50, { life: [0.2, 0.2] })
  assert.equal(p.list.length, 10)
  p.update(0.3); assert.equal(p.list.length, 0)
})

test('Input: 액션 바인딩, pressed/released, axis, 가상 버튼', () => {
  const i = new Input().bind('jump', ['Space', 'KeyW']).bind('left', 'KeyA').bind('right', 'KeyD')
  i.keys.add('KeyD'); i.pressedKeys.add('Space'); i.keys.add('Space')
  assert.ok(i.down('jump')); assert.ok(i.pressed('jump')); assert.equal(i.axis('left', 'right'), 1)
  i.endFrame(); assert.ok(i.down('jump')); assert.ok(!i.pressed('jump'))
  i.setVirtual('left', true); assert.ok(i.pressed('left')); assert.equal(i.axis('left', 'right'), 0)
  i.endFrame(); assert.ok(!i.pressed('left')); assert.ok(i.down('left'))
})

test('Animator: 반복/한번만 재생', () => {
  const a = new Animator({ run: { frames: [4, 5, 6], fps: 10 }, hit: { frames: [8, 9], fps: 10, loop: false } })
  a.play('run'); a.update(0.11); assert.equal(a.frame, 5); a.update(0.2); assert.equal(a.frame, 4 + ((3 % 3)))
  a.play('hit'); a.update(1); assert.equal(a.frame, 9); assert.ok(a.done)
})
