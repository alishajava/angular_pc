// 격투 엔진 봇 테스트: node src/sim.test.mjs
import assert from 'node:assert/strict'
import { createGame, step, setRng } from './sim.js'
import { makeAI } from './ai.js'
import { CHARS } from './chars.js'

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}
const idle = { left: false, right: false, up: false, down: false, lp: false, hp: false, sp: false, su: false }

function match(c1, c2, l1, l2, seed, maxFrames = 60 * 60 * 6) {
  const r = rng(seed)
  setRng(r)
  const s = createGame({ p1: c1, p2: c2 })
  const a1 = l1 && makeAI(l1, r)
  const a2 = l2 && makeAI(l2, r)
  const stat = { hits: 0, blocks: 0, specials: 0, supers: 0, proj: 0, throws: 0 }
  let f = 0
  while (s.phase !== 'matchEnd' && f < maxFrames) {
    const [p, q] = s.f
    step(s, [a1 ? (await0(a1, p, q, s)) : idle, a2 ? await0(a2, q, p, s) : idle])
    for (const e of s.events) {
      if (e.type === 'hit') stat.hits++
      if (e.type === 'block') stat.blocks++
      if (e.type === 'special') stat.specials++
      if (e.type === 'super') stat.supers++
      if (e.type === 'proj') stat.proj++
      if (e.type === 'throw') stat.throws++
    }
    for (const fi of s.f) {
      assert.ok(Number.isFinite(fi.x) && Number.isFinite(fi.y), 'position finite')
      assert.ok(fi.x >= 40 && fi.x <= 920, `x in stage ${fi.x}`)
      assert.ok(fi.y <= 470.01, 'not under ground')
      assert.ok(fi.hp >= 0 && fi.hp <= fi.maxHp, 'hp range')
    }
    f++
  }
  return { s, f, stat }
}
import { aiInput } from './ai.js'
const await0 = (ai, me, op, s) => aiInput(ai, me, op, s)

// 1) 모든 캐릭터 조합이 CPU끼리 끝까지 싸워 승부가 난다
let total = 0
for (const a of CHARS) {
  for (const b of CHARS) {
    const { s, f, stat } = match(a.id, b.id, 'normal', 'normal', 7 + total)
    assert.equal(s.phase, 'matchEnd', `${a.id} vs ${b.id} should finish`)
    total++
    if (a.id === b.id) console.log(`${a.name} 미러전: ${Math.round(f / 60)}초, 라운드 ${s.round}, 타격 ${stat.hits} 막기 ${stat.blocks} 필살 ${stat.specials} 초필 ${stat.supers} 장풍 ${stat.proj} 잡기 ${stat.throws}`)
  }
}
console.log(`조합 ${total}개 모두 승부 결정`)

// 2) 레벨 차이: 어려움 CPU가 쉬움 CPU를 대부분 이긴다
let hardWins = 0
for (let i = 0; i < 12; i++) {
  const c = CHARS[i % 4].id
  const { s } = match(c, c, 'hard', 'easy', 100 + i)
  if (s.winner === 0) hardWins++
}
console.log(`어려움 vs 쉬움: ${hardWins}/12 승`)
assert.ok(hardWins >= 9, 'hard should beat easy')

// 3) 가만히 있는 사람은 쉬움 CPU에게도 진다 (CPU가 제대로 공격한다)
{
  const { s } = match('kaito', 'kaito', null, 'easy', 5)
  assert.equal(s.winner, 1, 'easy CPU beats idle player')
}

// 4) 조작 확인: L → 장풍, 아래+L → 무적 대공, 막기 → 피해 감소
{
  setRng(rng(1))
  const s = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  let projSeen = false
  for (let i = 0; i < 40; i++) {
    step(s, [{ ...idle, sp: i === 2 }, idle])
    if (s.proj.length) projSeen = true
  }
  assert.ok(projSeen, 'L spawns a projectile')
  // 장풍을 막으면 깎이는 피해만 받는다
  const s2 = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  s2.f[1].x = 520
  const hp0 = s2.f[1].hp
  let blocked = false
  for (let i = 0; i < 90; i++) {
    step(s2, [{ ...idle, sp: i === 2 }, { ...idle, right: true }])
    if (s2.events.some((e) => e.type === 'block')) blocked = true
  }
  assert.ok(blocked, 'holding back blocks')
  assert.ok(hp0 - s2.f[1].hp < 20, 'only chip damage when blocking')
  // 대공은 시작할 때 무적
  const s3 = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  step(s3, [{ ...idle, down: true, sp: true }, idle])
  step(s3, [{ ...idle, down: true }, idle])
  assert.ok(s3.f[0].state === 'attack' && s3.f[0].move.id === 'spD' && s3.f[0].invul > 0, 'down+L = invincible anti-air')
  // 약 → 필살기 캔슬 콤보
  const s4 = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  s4.f[0].x = 420
  s4.f[1].x = 490
  let maxCombo = 0
  for (let i = 0; i < 80; i++) {
    step(s4, [{ ...idle, lp: i === 1, right: i >= 6 && i < 12, sp: i === 9 }, idle])
    maxCombo = Math.max(maxCombo, s4.f[0].combo)
  }
  assert.ok(maxCombo >= 2, `jab cancels into special for a combo (got ${maxCombo})`)
  // 잡기
  const s5 = createGame({ p1: 'gordo', p2: 'kaito', training: true })
  s5.f[0].x = 440
  s5.f[1].x = 500
  let thrown = false
  for (let i = 0; i < 30; i++) {
    step(s5, [{ ...idle, sp: i === 1 }, idle])
    if (s5.events.some((e) => e.type === 'throw')) thrown = true
  }
  assert.ok(thrown, 'command grab works')
}
// 5) 대시(앞앞)·백스텝(뒤뒤)·카운터
{
  setRng(rng(3))
  const s6 = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  const x0 = s6.f[0].x
  const seq = [1, 0, 0, 1] // 앞(오른쪽)을 두 번 빠르게
  let dashed = false
  for (let i = 0; i < 30; i++) {
    step(s6, [{ ...idle, right: !!seq[i] }, idle])
    if (s6.f[0].state === 'dash') dashed = true
  }
  assert.ok(dashed && s6.f[0].x - x0 > 40, `double tap forward dashes (moved ${Math.round(s6.f[0].x - x0)})`)
  const s7 = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  let stepped = false
  for (let i = 0; i < 10; i++) {
    step(s7, [{ ...idle, left: !!seq[i] }, idle])
    if (s7.f[0].state === 'backstep' && s7.f[0].invul > 0) stepped = true
  }
  assert.ok(stepped, 'double tap back = invincible backstep')
  // 상대가 강 공격을 시작하는 순간 약 공격을 맞히면 카운터
  const s8 = createGame({ p1: 'mira', p2: 'gordo', training: true })
  s8.f[0].x = 440
  s8.f[1].x = 500
  let counter = false
  for (let i = 0; i < 30; i++) {
    step(s8, [{ ...idle, lp: i === 1 }, { ...idle, hp: i === 0 }])
    if (s8.events.some((e) => e.type === 'counter')) counter = true
  }
  assert.ok(counter, 'hitting during startup is a counter hit')
}
console.log('fighter ok')
