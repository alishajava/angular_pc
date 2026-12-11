// 전투 엔진 봇 테스트: node src/battle.test.mjs
import assert from 'node:assert/strict'
import * as B from './battle.js'

function mulberry(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hero = (bonus = 0) => ({ hp: 30 + bonus, maxHp: 30 + bonus, mp: 20, maxMp: 20, atk: 8 })
const lumie = () => ({ hp: 22, maxHp: 22, mp: 24, maxMp: 24, atk: 4 })
const sera = () => ({ hp: 34, maxHp: 34, mp: 14, maxMp: 14, atk: 7 })

function run(opts, seed, { manual = false } = {}) {
  B.setRng(mulberry(seed))
  const s = B.createBattle({ bag: { herb: 1, mana: 0 }, canFlee: true, ...opts, auto: !manual })
  let t = 0
  while (!s.done && t < 600) {
    if (manual && s.phase === 'command') {
      // 사람처럼: 메뉴에서 '공격' → 첫 대상
      const e = B.entries(s)
      if (s.cmd.menu === 'main') B.choose(s, e.findIndex((x) => x.id === 'attack'))
      else B.choose(s, 0)
    }
    B.update(s, 1 / 30)
    t += 1 / 30
  }
  assert.ok(s.done, `battle did not finish (seed ${seed}, phase ${s.phase})`)
  for (const u of s.units) {
    assert.ok(u.hp >= 0 && u.hp <= u.maxHp, `hp out of range ${u.name} ${u.hp}`)
    assert.ok(u.x >= B.FIELD.left - 1 && u.x <= B.FIELD.right + 1, `x out of field ${u.name} ${u.x}`)
  }
  return { s, t }
}

const cases = [
  ['숲 슬라임 1마리 (혼자)', { hero: hero(), heroine: null, enemies: [{ kind: 'slime' }] }],
  ['숲 늑대+박쥐 (루미에)', { hero: hero(), heroine: lumie(), enemies: [{ kind: 'wolf' }, { kind: 'bat', scale: 0.7 }] }],
  ['숲 3마리 (루미에)', { hero: hero(), heroine: lumie(), enemies: [{ kind: 'mushroom' }, { kind: 'slime', scale: 0.7 }, { kind: 'wolf', scale: 0.7 }] }],
  ['숲 3마리 (루미에+세라)', { hero: hero(), heroine: lumie(), fighter: sera(), enemies: [{ kind: 'wolf' }, { kind: 'bat', scale: 0.7 }, { kind: 'mushroom', scale: 0.7 }] }],
  ['보스+졸개2 (세 명, 무보너스)', { hero: hero(), heroine: lumie(), fighter: sera(), enemies: [{ kind: 'boss', hp: 55, maxHp: 55 }, { kind: 'normal', scale: 0.7 }, { kind: 'normal', scale: 0.7 }], canFlee: false }],
  ['던전 마물 2 (혼자)', { hero: hero(), heroine: null, enemies: [{ kind: 'normal' }, { kind: 'normal', scale: 0.7 }] }],
  ['보스+졸개2 (루미에, 마을 보너스)', { hero: { ...hero(10), atk: 13 }, heroine: lumie(), enemies: [{ kind: 'boss' }, { kind: 'normal', scale: 0.7 }, { kind: 'normal', scale: 0.7 }], canFlee: false }],
  ['보스 단독 (혼자, 마을 보너스)', { hero: { ...hero(10), atk: 13 }, heroine: null, enemies: [{ kind: 'boss', hp: 55, maxHp: 55 }], canFlee: false }],
]
for (const [name, opts] of cases) {
  let win = 0
  let rounds = 0
  let secs = 0
  const N = 40
  for (let i = 0; i < N; i++) {
    const { s, t } = run(opts, 1000 + i)
    if (s.done === 'victory') win++
    rounds += s.round
    secs += t
  }
  console.log(`${name}: 오토 승률 ${win}/${N}, 평균 ${(rounds / N).toFixed(1)}라운드, ${(secs / N).toFixed(0)}초`)
}

// 수동 조작(공격만)도 끝나야 한다
for (let i = 0; i < 10; i++) run(cases[1][1], 50 + i, { manual: true })

// 메뉴: 차례가 온 파티원이 명령을 고르면 바로 행동한다
{
  B.setRng(mulberry(7))
  const s = B.createBattle({ hero: hero(), heroine: lumie(), fighter: sera(), enemies: [{ kind: 'slime' }, { kind: 'mushroom' }], bag: { herb: 1, mana: 0 } })
  let acted = 0
  for (let k = 0; k < 2000 && acted < 3; k++) {
    B.update(s, 1 / 30)
    if (s.phase !== 'command') continue
    const a = B.currentActor(s)
    assert.ok(a && a.side === 'party')
    B.shortcut(s, 'attack')
    assert.equal(s.cmd.menu, 'target')
    B.back(s)
    assert.equal(s.cmd.menu, 'main')
    B.shortcut(s, 'guard')
    assert.equal(s.phase, 'exec', 'acts right after choosing')
    assert.equal(s.cur, a.id)
    assert.ok(a.guard, 'guard is on right away')
    acted++
  }
  assert.equal(acted, 3)
}
console.log('battle ok')
