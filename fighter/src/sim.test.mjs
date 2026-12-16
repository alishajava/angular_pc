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
  const s = createGame({ p1: c1, p2: c2, mods: [{ simple: true }, { simple: true }] })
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

// 4) 간편 입력 확인: L → 장풍, 아래+L → 무적 대공, 막기 → 피해 감소
{
  setRng(rng(1))
  const s = createGame({ p1: 'kaito', p2: 'kaito', training: true, mods: [{ simple: true }, {}] })
  let projSeen = false
  for (let i = 0; i < 40; i++) {
    step(s, [{ ...idle, sp: i === 2 }, idle])
    if (s.proj.length) projSeen = true
  }
  assert.ok(projSeen, 'L spawns a projectile')
  // 장풍을 막으면 깎이는 피해만 받는다
  const s2 = createGame({ p1: 'kaito', p2: 'kaito', training: true, mods: [{ simple: true }, {}] })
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
  const s3 = createGame({ p1: 'kaito', p2: 'kaito', training: true, mods: [{ simple: true }, {}] })
  step(s3, [{ ...idle, down: true, sp: true }, idle])
  step(s3, [{ ...idle, down: true }, idle])
  assert.ok(s3.f[0].state === 'attack' && s3.f[0].move.id === 'spD' && s3.f[0].invul > 0, 'down+L = invincible anti-air')
  // 약 → 필살기 캔슬 콤보
  const s4 = createGame({ p1: 'kaito', p2: 'kaito', training: true, mods: [{ simple: true }, {}] })
  s4.f[0].x = 420
  s4.f[1].x = 490
  let maxCombo = 0
  for (let i = 0; i < 80; i++) {
    step(s4, [{ ...idle, lp: i === 1, right: i >= 6 && i < 12, sp: i === 9 }, idle])
    maxCombo = Math.max(maxCombo, s4.f[0].combo)
  }
  assert.ok(maxCombo >= 2, `jab cancels into special for a combo (got ${maxCombo})`)
  // 잡기
  const s5 = createGame({ p1: 'gordo', p2: 'kaito', training: true, mods: [{ simple: true }, {}] })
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
// 6) 커맨드 입력: ↓↘→+L 장풍, →↓↘+L 승룡(장풍 대신), ↓↙←+L, 반원+L, ↓↓+L 반격, ↓↘→↓↘→+L 초필살기, 잡기 버튼
{
  setRng(rng(9))
  const D = { 2: { down: true }, 3: { down: true, right: true }, 6: { right: true }, 1: { down: true, left: true }, 4: { left: true }, 5: {} }
  const doCmd = (s, dirs, extra = {}) => {
    for (const d of dirs) step(s, [{ ...idle, ...D[d] }, idle])
    step(s, [{ ...idle, ...D[dirs[dirs.length - 1]], sp: true, ...extra }, idle])
    for (let i = 0; i < 2; i++) step(s, [idle, idle])
    return s.f[0].move && s.f[0].move.id
  }
  const fresh = (ch = 'kaito') => createGame({ p1: ch, p2: 'kaito', training: true })
  assert.equal(doCmd(fresh(), [2, 3, 6]), 'spN', '↓↘→+L = 장풍')
  assert.equal(doCmd(fresh(), [6, 2, 3]), 'spD', '→↓↘+L = 승룡')
  assert.equal(doCmd(fresh(), [2, 1, 4]), 'spF', '↓↙←+L = 돌진기')
  assert.equal(doCmd(fresh(), [6, 3, 2, 1, 4]), 'spH', '반원+L')
  assert.equal(doCmd(fresh(), [2, 5, 2]), 'spQ', '↓↓+L = 반격 자세')
  // 커맨드 없이 L 만 누르면 아무 필살기도 안 나간다
  const sx = fresh()
  for (let i = 0; i < 12; i++) step(sx, [{ ...idle, sp: i === 2 }, idle])
  assert.ok(!sx.proj.length && sx.f[0].state !== 'attack', 'L alone does nothing in command mode')
  // 초필살기
  const ss = fresh()
  ss.f[0].meter = 100
  assert.equal(doCmd(ss, [2, 3, 6, 2, 3, 6]), 'super', '↓↘→↓↘→+L = 초필살기')
  // 게이지가 없으면 같은 커맨드로 장풍
  assert.equal(doCmd(fresh(), [2, 3, 6, 2, 3, 6]), 'spN', 'no meter -> fireball')
  // 반격 자세: 상대 강 공격을 받아친다
  const sc = fresh()
  sc.f[0].x = 440
  sc.f[1].x = 520
  doCmd(sc, [2, 5, 2])
  let countered = false
  for (let i = 0; i < 40; i++) {
    step(sc, [idle, { ...idle, hp: i === 0 }])
    if (sc.f[0].move && sc.f[0].move.id === 'ctr') countered = true
  }
  assert.ok(countered, 'counter stance answers a kick')
  // 잡기 버튼 I
  const sg = fresh()
  sg.f[0].x = 450
  sg.f[1].x = 510
  let thrown = false
  for (let i = 0; i < 30; i++) {
    step(sg, [{ ...idle, gr: i === 1 }, idle])
    if (sg.events.some((e) => e.type === 'throw')) thrown = true
  }
  assert.ok(thrown, 'grab button throws')
  // 중단(내려찍기)은 앉아 막을 수 없다
  const so = createGame({ p1: 'mira', p2: 'kaito', training: true })
  so.f[0].x = 440
  so.f[1].x = 520
  doCmd(so, [6, 3, 2, 1, 4])
  let hitOverhead = false
  for (let i = 0; i < 40; i++) {
    step(so, [idle, { ...idle, down: true, right: true }])
    if (so.events.some((e) => e.type === 'hit')) hitOverhead = true
  }
  assert.ok(hitOverhead, 'overhead beats crouch block')
  console.log('커맨드 입력 · 반격 · 잡기 버튼 · 중단 OK')
}
// 7) 잡기 풀기: 잡히는 순간 잡기 버튼을 누르면 풀리고 피해가 없다. 필살 잡기는 못 푼다
{
  setRng(rng(11))
  const st = createGame({ p1: 'kaito', p2: 'kaito', training: true })
  st.f[0].x = 450
  st.f[1].x = 510
  const hp0 = st.f[1].hp
  let teched = false
  for (let i = 0; i < 30; i++) {
    step(st, [{ ...idle, gr: i === 1 }, { ...idle, gr: i === 2 }])
    if (st.events.some((e) => e.type === 'tech')) teched = true
  }
  assert.ok(teched && st.f[1].hp === hp0, 'throw tech escapes')
  const sc = createGame({ p1: 'gordo', p2: 'kaito', training: true, mods: [{ simple: true }, {}] })
  sc.f[0].x = 450
  sc.f[1].x = 510
  let thrown = false
  for (let i = 0; i < 40; i++) {
    step(sc, [{ ...idle, sp: i === 1 }, { ...idle, gr: i === 3 }])
    if (sc.events.some((e) => e.type === 'throw')) thrown = true
  }
  assert.ok(thrown, 'command grab cannot be teched')
  // 선제공격 표시는 라운드에 한 번
  const sf = createGame({ p1: 'kaito', p2: 'kaito' })
  sf.phase = 'fight'
  sf.f[0].x = 440
  sf.f[1].x = 500
  let firsts = 0
  for (let i = 0; i < 90; i++) {
    step(sf, [{ ...idle, lp: i % 20 === 1 }, idle])
    firsts += sf.events.filter((e) => e.type === 'first').length
  }
  assert.equal(firsts, 1, 'first attack once per round')
  console.log('잡기 풀기 · 선제공격 OK')
}
// 8) 기절: 게이지가 차면 기절, 맞으면 깨고 그 콤보 동안은 다시 안 쌓임, 연타로 빨리 깸. 같은 캐릭터면 2P 색이 다르다
{
  const s = createGame({ p1: 'gordo', p2: 'kaito' })
  s.phase = 'fight'
  s.f[0].x = 440
  s.f[1].x = 500
  s.f[1].stun = 95
  let dizzyAt = -1
  for (let i = 0; i < 80 && dizzyAt < 0; i++) {
    step(s, [{ hp: i === 1 }, {}])
    if (s.f[1].state === 'dizzy') dizzyAt = i
  }
  assert.ok(dizzyAt > 0, 'stun meter full -> dizzy')
  // 연타하면 기절이 짧아진다
  const t0 = s.f[1].dizzyT
  for (let i = 0; i < 10; i++) step(s, [{}, { lp: i % 2 === 0 }])
  assert.ok(s.f[1].dizzyT < t0 - 20, 'mashing shortens dizzy')
  // 기절 중에 맞으면 깨어나고, 그 콤보로는 다시 기절하지 않는다
  for (let i = 0; i < 40; i++) step(s, [{ hp: i === 1 }, {}])
  assert.ok(s.f[1].state !== 'dizzy' && s.f[1].stun === 0, 'hit wakes up, no re-stun during combo')
  assert.ok(createGame({ p1: 'mira', p2: 'mira' }).f[1].alt && !createGame({ p1: 'mira', p2: 'lin' }).f[1].alt, 'mirror match uses alt colors')
  console.log('기절 · 2P 색 OK')
}
console.log('fighter ok')
