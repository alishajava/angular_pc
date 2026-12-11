// 해전 로직 봇 테스트: node src/combat.test.mjs
import assert from 'node:assert/strict'
import * as C from './combat.js'

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}
const world = { ports: [{ x: 60, y: 300 }, { x: 380, y: 200 }, { x: -150, y: -5 }], islands: [{ x: 380, y: 120, r: 55 }, { x: -150, y: -80, r: 50 }] }
function makeState(up = {}) {
  return { elapsed: 0, boat: { x: 0, y: -300, heading: 0, speed: 0 }, hull: 100, upgrades: { cannon: 0, reload: 0, range: 0, armor: 0, booster: 0, ...up }, ...C.initCombatState() }
}

// 1) 제자리에서 계속 쏘면 괴물을 잡고, 5마리 뒤 보스가 나온다
for (const [label, up] of [['기본 장비', {}], ['풀강화', { cannon: 3, reload: 3, range: 3, armor: 3 }]]) {
  const r = rng(42)
  const s = makeState(up)
  let gold = 0
  let boss = false
  let bossKilled = false
  const dt = 1 / 30
  for (let i = 0; i < 30 * 400 && s.hull > -500; i++) {
    s.elapsed += dt
    // 테스트용: 괴물이 빨리 오게 근처에 소환
    if (i % 150 === 0 && !s.monsters.some((m) => !m.dead && m.mode === 'chase')) {
      const m = C.spawnMonster(s, r() < 0.6 ? 'serpent' : 'kraken', { ports: world.ports, islands: [] }, r)
      if (m) { m.x = s.boat.x + 200; m.y = s.boat.y; m.homeX = m.x; m.homeY = m.y }
    }
    C.fireCannon(s, s.elapsed)
    for (const ev of C.updateCombat(s, dt, world, r)) {
      if (ev.type === 'kill') { gold += ev.gold; if (ev.boss) bossKilled = true }
      if (ev.type === 'boss') boss = true
    }
    if (s.hull < 30) s.hull = 100 // 수리했다고 치자
  }
  console.log(`${label}: 처치 ${s.kills}마리, 골드 +${gold}, 보스 등장 ${boss}, 보스 처치 ${bossKilled}`)
  assert.ok(s.kills >= 5, 'should kill monsters')
  assert.ok(boss, 'boss should appear after 5 kills')
}

// 2) 바람이 나쁠 때(속도 80) 바다뱀에게 쫓기면: 부스터 없이 잡히고, 부스터를 쓰면 더 멀리 달아난다
function chase(useBoost) {
  const r = rng(7)
  const s = makeState()
  const m = C.spawnMonster(s, 'serpent', { ports: [], islands: [] }, r)
  m.x = 0; m.y = -300 + 150; m.homeX = m.x; m.homeY = m.y // 배 바로 뒤(남쪽)
  s.boat.heading = 0 // 북쪽으로 달아난다
  let bites = 0
  for (let i = 0; i < 30 * 8; i++) {
    const dt = 1 / 30
    s.elapsed += dt
    const b = C.updateBoost(s, dt, useBoost)
    s.boat.speed = 80 * b.mult + b.add
    s.boat.y -= s.boat.speed * dt
    for (const ev of C.updateCombat(s, dt, { ports: [], islands: [] }, r)) if (ev.type === 'hurt') bites++
  }
  return { bites, gap: Math.round(Math.hypot(m.x - s.boat.x, m.y - s.boat.y)) }
}
const slow = chase(false)
const fast = chase(true)
console.log(`도망: 부스터 없이 물린 횟수 ${slow.bites} (거리 ${slow.gap}) / 부스터 사용 ${fast.bites} (거리 ${fast.gap})`)
assert.ok(fast.bites < slow.bites, 'booster should help escape')

// 3) 부스터 게이지: 다 쓰면 꺼지고, 놓으면 다시 찬다
{
  const s = makeState()
  for (let i = 0; i < 30 * 4; i++) C.updateBoost(s, 1 / 30, true)
  assert.ok(s.boost < 0.05 && !s.boosting, 'gauge empties')
  for (let i = 0; i < 30 * 10; i++) C.updateBoost(s, 1 / 30, false)
  assert.ok(s.boost > 0.99, 'gauge refills')
}
// 4) 항구 안전지대에서는 괴물이 쫓지 않는다
{
  const r = rng(3)
  const s = makeState()
  s.boat.x = 60; s.boat.y = 300
  const m = C.spawnMonster(s, 'serpent', { ports: [], islands: [] }, r)
  m.x = 60; m.y = 520; m.homeX = m.x; m.homeY = m.y
  for (let i = 0; i < 30 * 6; i++) { s.elapsed += 1 / 30; C.updateCombat(s, 1 / 30, world, r) }
  assert.equal(s.hull, 100, 'safe in port')
}
console.log('combat ok')
