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
  // 새 층: 지하 1층 해골 기사, 2층(얼음) 몬스터·골렘, 3층(용암) 몬스터·마물의 왕 — 그 층에 올 때쯤의 장비·레벨 가정
  ['1층 해골 기사+졸개 (세 명, Lv2·철검)', { level: 2, hero: { ...hero(3), atk: 12, def: 0 }, heroine: lumie(), fighter: sera(), enemies: [{ kind: 'knight', hp: 64, maxHp: 64, dmg: 10 }, { kind: 'normal', scale: 0.7 }, { kind: 'normal', scale: 0.7 }], canFlee: false }],
  ['2층 얼음 3마리 (세 명, Lv3)', { level: 3, hero: { ...hero(14), atk: 15, def: 1 }, heroine: { ...lumie(), hp: 26, maxHp: 26 }, fighter: { ...sera(), hp: 38, maxHp: 38 }, enemies: [{ kind: 'yeti' }, { kind: 'frost', scale: 0.7 }, { kind: 'frost', scale: 0.7 }] }],
  ['2층 얼음 2마리 (혼자, Lv3)', { level: 3, hero: { ...hero(14), atk: 15, def: 1 }, heroine: null, enemies: [{ kind: 'frost' }, { kind: 'yeti', scale: 0.7 }] }],
  ['2층 얼음 골렘+졸개 (세 명, Lv3)', { level: 3, hero: { ...hero(14), atk: 15, def: 1 }, heroine: { ...lumie(), hp: 26, maxHp: 26 }, fighter: { ...sera(), hp: 38, maxHp: 38 }, enemies: [{ kind: 'golem', hp: 100, maxHp: 100, dmg: 12 }, { kind: 'frost', scale: 0.7 }, { kind: 'yeti', scale: 0.7 }], canFlee: false }],
  ['3층 용암 3마리 (세 명, Lv4)', { level: 4, hero: { ...hero(24), atk: 19, def: 2 }, heroine: { ...lumie(), hp: 28, maxHp: 28 }, fighter: { ...sera(), hp: 40, maxHp: 40 }, enemies: [{ kind: 'magma' }, { kind: 'firebat', scale: 0.7 }, { kind: 'magma', scale: 0.7 }] }],
  ['3층 마물의 왕+졸개 (세 명, Lv5·서리갑옷)', { level: 5, hero: { ...hero(32), atk: 22, def: 3, crit: 14 }, heroine: { ...lumie(), hp: 30, maxHp: 30 }, fighter: { ...sera(), hp: 42, maxHp: 42 }, enemies: [{ kind: 'boss', hp: 140, maxHp: 140, dmg: 15 }, { kind: 'magma', scale: 0.7 }, { kind: 'firebat', scale: 0.7 }], canFlee: false }],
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
// 치명타·약점: 얼음 칼날은 용암 슬라임의 약점, 치명타 100%면 1.8배
{
  B.setRng(mulberry(5))
  const s2 = B.createBattle({ level: 5, hero: { ...hero(), crit: 100 }, heroine: null, enemies: [{ kind: 'magma' }], bag: { herb: 0, mana: 0 } })
  const e = s2.units.find((u) => u.side === 'enemy')
  e.hp = e.maxHp = 999
  const before = e.hp
  const hero0 = s2.units[0]
  // 내부 함수 대신 실제 명령 흐름: 오토로 몇 번 행동시키며 '약점'·'치명타' 표시가 나오는지 본다
  s2.auto = true
  let sawWeak = false
  let sawCrit = false
  for (let i = 0; i < 2000 && !(sawWeak && sawCrit); i++) {
    B.update(s2, 1 / 30)
    if (s2.pops.some((p) => p.text === '약점!')) sawWeak = true
    if (s2.pops.some((p) => p.text === '치명타!')) sawCrit = true
    hero0.hp = hero0.maxHp
  }
  assert.ok(sawCrit, 'critical hits appear')
  assert.ok(sawWeak, 'weakness hits appear (frost vs magma)')
  assert.ok(e.hp < before)
  // 레벨에 따라 기술이 열린다
  assert.ok(!B.skillsFor({ id: 'hero' }, 1).some((k) => k.id === 'frost') && B.skillsFor({ id: 'hero' }, 2).some((k) => k.id === 'frost'))
  assert.ok(B.songsFor(3).some((k) => k.id === 'ward') && !B.songsFor(2).some((k) => k.id === 'ward'))
  console.log('치명타·약점·레벨 기술 OK')
}
console.log('battle ok')
