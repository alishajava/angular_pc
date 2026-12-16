// 횡전투(사이드뷰) 라운드제 전투 엔진 — DOM·Vue 없이 순수 JS (노드 테스트 가능).
//
// 흐름: 라운드마다 모든 유닛이 속도 순서대로 차례를 받는다. 파티원 차례가 오면 명령을 고르고,
// 고르는 즉시 그 자리에서 행동한다.
// 유닛은 전장을 실제로 걸어 다닌다. 근접 공격은 한 턴에 걸을 수 있는 거리(move) 안의 적에게만
// 닿고, 더 멀면 이번 턴은 다가가기만 한다. 마법·노래·원거리 공격은 거리와 상관없다.

let rng = Math.random
export function setRng(fn) {
  rng = fn || Math.random
}
const rand = () => rng()

export const FIELD = { W: 624, H: 300, top: 172, bottom: 268, left: 40, right: 584 }
export const CONTACT = 48 // 근접 공격할 때 상대와의 거리
const WALK_SPEED = 400 // px/s (걷는 연출 속도)
const ACT_WAIT = 0.62 // 행동 후 다음 유닛까지 쉬는 시간
const GUARD_RATE = 0.4
const POISON_DAMAGE = 3
const BURN_DAMAGE = 3
export const HERB_HEAL = 15
export const MANA_HEAL = 8

export const HERO_SKILLS = [
  { id: 'power', name: '강타', mp: 4, range: 'melee', desc: '공격력의 1.8배 한 방. (근접 — 걸어가서 친다)' },
  { id: 'multi', name: '연속 베기', mp: 5, range: 'melee', desc: '3번 연달아 벤다. 각 0.6배. (근접)' },
  { id: 'fire', name: '파이어볼', mp: 6, range: 'any', desc: '12 피해 + 화상(2턴간 3 피해). 거리 상관없음.' },
  { id: 'bolt', name: '낙뢰', mp: 8, range: 'any', desc: '20 피해 + 50% 확률로 기절. 거리 상관없음.' },
  { id: 'heal', name: '치유', mp: 6, range: 'self', desc: '용사의 HP 18 회복, 독 치료.' },
  { id: 'frost', name: '얼음 칼날', mp: 6, range: 'any', lv: 2, elem: 'ice', desc: '14 피해(얼음) + 30% 확률로 얼려 한 번 쉬게 한다. 불 몬스터의 약점! (파티 Lv2)' },
  { id: 'holy', name: '성광참', mp: 9, range: 'melee', lv: 4, elem: 'holy', desc: '빛을 두른 베기. 공격력 2.2배 빛 속성. 보스에게 강하다. (파티 Lv4)' },
]
// 세라(창술사)의 기술
export const SERA_SKILLS = [
  { id: 'whirl', name: '회오리 창', mp: 5, range: 'melee', desc: '창을 크게 휘둘러 대상과 그 주변 적 모두에게 0.9배 피해. (근접)' },
  { id: 'dash', name: '돌격 찌르기', mp: 4, range: 'dash', desc: '평소보다 1.7배 멀리 달려가 1.7배로 찌른다.' },
  { id: 'taunt', name: '도발', mp: 3, range: 'self', desc: '다음 차례까지 적의 공격을 끌어모으고, 받는 피해 30% 감소.' },
  { id: 'triple', name: '연속 찌르기', mp: 5, range: 'melee', lv: 3, elem: 'pierce', desc: '눈에 보이지 않는 3연속 찌르기. 각 0.75배. (파티 Lv3)' },
  { id: 'skyspear', name: '천공창', mp: 9, range: 'any', lv: 5, elem: 'pierce', desc: '하늘로 뛰어올라 적 모두에게 창을 꽂는다. 각 1.1배. (파티 Lv5)' },
]
// lv: 파티 레벨 (이보다 높은 레벨에서 배우는 기술은 빠진다)
export const skillsFor = (u, lv = 99) => (u.id === 'hero' ? HERO_SKILLS : u.id === 'sera' ? SERA_SKILLS : []).filter((k) => (k.lv || 1) <= lv)

export const SONGS = [
  { id: 'heal', name: '치유의 노래', mp: 6, desc: '파티 모두의 HP를 14 회복한다.' },
  { id: 'brave', name: '용기의 노래', mp: 5, desc: '3라운드 동안 파티의 공격력이 1.4배가 된다.' },
  { id: 'lull', name: '자장가', mp: 5, desc: '적 모두를 잠재운다(2턴). 잠든 적은 맞으면 깬다. 보스는 잘 안 걸린다.' },
  { id: 'pure', name: '정화의 노래', mp: 3, desc: '파티의 독·약화를 풀고 HP 6 회복.' },
  { id: 'ward', name: '수호의 노래', mp: 6, lv: 3, desc: '2라운드 동안 파티가 받는 피해 40% 감소. 적이 힘을 모을 때! (파티 Lv3)' },
  { id: 'hymn', name: '빛의 찬가', mp: 10, lv: 5, desc: '적 모두에게 빛 속성 12 피해 + 파티 HP 8 회복. (파티 Lv5)' },
]
export const songsFor = (lv = 99) => SONGS.filter((k) => (k.lv || 1) <= lv)

// 몬스터 기술. ranged: 거리 상관없음 / charge: 이번 턴은 힘을 모으고 다음 행동에 그 기술 (방어로 대비!)
export const MOVES = {
  slam: { name: '몸통박치기', mult: 1.0 },
  splash: { name: '끈적이 튀기기', mult: 0.6, ranged: true, status: 'weak', text: '끈적한 점액! 공격력 감소' },
  bite: { name: '물어뜯기', mult: 1.0 },
  fang: { name: '필살 물어뜯기', mult: 2.2 },
  howl: { name: '으르렁', charge: 'fang', tele: '송곳니를 드러낸다…! 다음 행동에 큰 공격!' },
  sip: { name: '흡혈', mult: 0.8, drain: true },
  screech: { name: '초음파', mult: 0.4, ranged: true, status: 'weak', text: '머리가 울린다! 공격력 감소' },
  spore: { name: '독 포자', mult: 0.5, ranged: true, status: 'poison', text: '독 포자를 들이마셨다! (독)' },
  slash: { name: '베기', mult: 1.0 },
  smash: { name: '내려찍기', mult: 2.0 },
  wind: { name: '힘을 모은다', charge: 'smash', tele: '무기를 높이 치켜들었다…! 다음 행동에 강력한 일격!' },
  wave: { name: '암흑 파동', mult: 1.0, ranged: true, status: 'poison', text: '암흑 파동에 중독! (독)' },
  doom: { name: '파멸의 기운', charge: 'doomstrike', tele: '파멸의 기운을 모은다…! 방어하지 않으면 위험하다!' },
  doomstrike: { name: '파멸의 일격', mult: 2.2 },
  frostbite: { name: '얼음 숨결', mult: 0.7, ranged: true, status: 'weak', text: '몸이 얼어붙는다! 공격력 감소' },
  claw: { name: '할퀴기', mult: 1.0 },
  roar: { name: '포효', charge: 'avalanche', tele: '눈사태를 부르려 한다…!' },
  avalanche: { name: '눈사태', mult: 2.0 },
  lavaspit: { name: '용암 뱉기', mult: 0.8, ranged: true, status: 'poison', text: '뜨거운 용암! 화상 (독처럼 피해)' },
  dive: { name: '불꽃 급강하', mult: 1.2 },
  bash: { name: '방패 치기', mult: 1.3 },
  raise: { name: '검을 치켜든다', charge: 'execute', tele: '해골 기사가 검을 높이 들었다…! 방어하라!' },
  execute: { name: '처형 베기', mult: 2.1 },
  punch: { name: '얼음 주먹', mult: 1.1 },
  icewave: { name: '빙결 파동', mult: 0.8, ranged: true, status: 'weak', text: '빙결 파동! 공격력 감소' },
  stomp: { name: '땅을 구른다', charge: 'crush', tele: '골렘이 발을 들어올린다…! 다음 행동에 대지 분쇄!' },
  crush: { name: '대지 분쇄', mult: 2.2 },
}

// weak: 약점 속성 (그 속성으로 맞으면 1.5배 + '약점!'), boss: 보스 취급
export const ENEMY_KINDS = {
  slime: { name: '슬라임', hp: 12, dmg: 5, coin: 4, spd: 4, move: 140, weak: 'fire', moves: [['slam', 3], ['splash', 2]] },
  wolf: { name: '늑대', hp: 16, dmg: 6, coin: 6, spd: 9, move: 250, weak: 'pierce', moves: [['bite', 3], ['howl', 2]] },
  bat: { name: '박쥐', hp: 10, dmg: 4, coin: 4, spd: 12, move: 270, weak: 'thunder', moves: [['sip', 3], ['screech', 2]] },
  mushroom: { name: '독버섯', hp: 15, dmg: 5, coin: 5, spd: 3, move: 90, weak: 'fire', moves: [['slam', 2], ['spore', 3]] },
  normal: { name: '마물', hp: 14, dmg: 6, coin: 5, spd: 6, move: 180, weak: 'holy', moves: [['slash', 3], ['wind', 2]] },
  frost: { name: '얼음 슬라임', hp: 20, dmg: 7, coin: 7, spd: 4, move: 140, weak: 'fire', moves: [['slam', 3], ['frostbite', 2]] },
  yeti: { name: '설인', hp: 26, dmg: 8, coin: 9, spd: 7, move: 220, weak: 'fire', moves: [['claw', 3], ['roar', 2]] },
  magma: { name: '용암 슬라임', hp: 26, dmg: 8, coin: 9, spd: 4, move: 140, weak: 'ice', moves: [['slam', 3], ['lavaspit', 2]] },
  firebat: { name: '불박쥐', hp: 20, dmg: 8, coin: 9, spd: 12, move: 270, weak: 'ice', moves: [['dive', 3], ['sip', 1], ['screech', 1]] },
  knight: { name: '해골 기사', hp: 46, dmg: 9, coin: 35, spd: 6, move: 190, weak: 'holy', boss: true, moves: [['slash', 3], ['bash', 2], ['raise', 2]] },
  golem: { name: '얼음 골렘', hp: 70, dmg: 11, coin: 50, spd: 3, move: 150, weak: 'thunder', boss: true, moves: [['punch', 3], ['icewave', 2], ['stomp', 2]] },
  boss: { name: '마물의 왕', hp: 60, dmg: 11, coin: 50, spd: 5, move: 170, weak: 'holy', boss: true, moves: [['slash', 3], ['wave', 2], ['doom', 2]] },
}
export const isBossKind = (k) => !!ENEMY_KINDS[k]?.boss

const ENEMY_SPOTS = {
  1: [[452, 222]],
  2: [[432, 200], [486, 250]],
  3: [[424, 224], [490, 186], [500, 258]],
}
const BOSS_SPOTS = [[486, 222], [416, 188], [420, 258]]

export function rollDamage(base) {
  return Math.max(1, base + Math.floor(rand() * 5) - 2)
}

// 받침이 있으면 a, 없으면 b
export function josa(word, a, b) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return word + (code >= 0 && code % 28 !== 0 ? a : b)
}

function makeUnit(o) {
  return {
    alive: true,
    hitT: 0,
    lunge: 0,
    deadT: 0,
    castT: 0,
    walking: false,
    guard: false,
    taunt: false,
    poison: 0,
    weak: 0,
    brave: 0,
    burn: 0,
    stun: false,
    sleep: 0,
    charged: null,
    chargeTarget: null,
    facing: o.side === 'party' ? 1 : -1,
    ...o,
  }
}

// opts: { hero:{hp,maxHp,mp,maxMp,atk,poison,weak}, heroine:null|{hp,maxHp,mp,maxMp,atk}, fighter:null|{...},
//         enemies:[{kind, hp?, maxHp?, dmg?, coin?, scale?}], bag:{herb,mana}, canFlee }
export function createBattle(opts) {
  const units = []
  // 파티 배치: 세라가 있으면 세라가 앞줄 위, 용사가 앞줄 아래, 루미에는 뒷줄
  const pos = opts.fighter ? { hero: [196, 250], sera: [214, 192], lumie: [112, 220] } : { hero: [200, 228], lumie: [116, 194] }
  const at = (id) => ({ x: pos[id][0], y: pos[id][1] })
  units.push(makeUnit({ id: 'hero', side: 'party', name: '용사', kind: 'hero', spd: 7, move: 240, ...at('hero'), ...opts.hero }))
  if (opts.fighter) units.push(makeUnit({ id: 'sera', side: 'party', name: '세라', kind: 'sera', spd: 8, move: 220, reach: 62, ...at('sera'), ...opts.fighter }))
  if (opts.heroine) units.push(makeUnit({ id: 'lumie', side: 'party', name: '루미에', kind: 'lumie', spd: 10, move: 150, ...at('lumie'), ...opts.heroine }))
  const n = opts.enemies.length
  const spots = isBossKind(opts.enemies[0]?.kind) ? BOSS_SPOTS : ENEMY_SPOTS[Math.min(3, n)]
  const total = {}
  for (const e of opts.enemies) total[e.kind] = (total[e.kind] || 0) + 1
  const seen = {}
  opts.enemies.forEach((e, i) => {
    const k = ENEMY_KINDS[e.kind]
    const sc = e.scale ?? 1
    const maxHp = e.maxHp ?? Math.max(4, Math.round(k.hp * sc))
    seen[e.kind] = (seen[e.kind] || 0) + 1
    const name = total[e.kind] > 1 ? `${k.name} ${'ABC'[seen[e.kind] - 1]}` : k.name
    const [x, y] = spots[i] || [470, 222]
    units.push(
      makeUnit({
        id: 'e' + i,
        side: 'enemy',
        name,
        kind: e.kind,
        hp: e.hp ?? maxHp,
        maxHp,
        dmg: e.dmg ?? Math.max(2, Math.round(k.dmg * (sc < 1 ? 0.75 : 1))),
        coin: e.coin ?? Math.max(1, Math.round(k.coin * sc)),
        spd: k.spd,
        move: k.move,
        small: sc < 1,
        x,
        y,
      }),
    )
  })
  const first = units.find((u) => u.side === 'enemy')
  return {
    active: true,
    level: opts.level || 1, // 파티 레벨: 쓸 수 있는 기술이 달라진다
    theme: opts.theme || 'dungeon',
    phase: 'intro', // intro | command | exec | victory | defeat | fled
    timer: 1.0,
    round: 0,
    units,
    bag: opts.bag,
    canFlee: opts.canFlee !== false,
    log: n > 1 ? `${first.name.replace(/ [ABC]$/, '')} 무리가 나타났다! (${n}마리)` : `${josa(first.name, '이', '가')} 나타났다!`,
    banner: null, // { text, color, t }
    pops: [], // { x, y, text, color, t, delay }
    fx: [], // { type, x, y, x0, y0, t, dur }
    cmd: { actorId: null, menu: 'main', sel: 0, pending: null, commands: {} },
    order: [],
    orderPos: 0,
    cur: null,
    act: null,
    walk: null,
    wait: 0,
    auto: !!opts.auto,
    effect: null,
    actionId: 0,
    done: null,
  }
}

// ---------------------------------------------------------------- helpers
export const byId = (s, id) => s.units.find((u) => u.id === id)
export const partyAlive = (s) => s.units.filter((u) => u.side === 'party' && u.alive)
export const enemiesAlive = (s) => s.units.filter((u) => u.side === 'enemy' && u.alive).sort((a, b) => a.x - b.x)
export const heroOf = (s) => s.units[0]

export function atkOf(u) {
  return Math.max(1, Math.round(u.atk * (u.weak > 0 ? 0.7 : 1) * (u.brave > 0 ? 1.4 : 1)))
}

function clampPos(x, y) {
  return { x: Math.max(FIELD.left, Math.min(FIELD.right, x)), y: Math.max(FIELD.top, Math.min(FIELD.bottom, y)) }
}

// 공격자가 대상에게 붙어 설 자리
function contactPoint(s, u, t) {
  const side = u.x <= t.x ? -1 : 1
  let p = clampPos(t.x + side * (u.reach || CONTACT), t.y)
  // 다른 유닛이 그 자리에 서 있으면 위/아래로 살짝 비켜 선다
  for (const o of s.units) {
    if (o === u || o === t || !o.alive) continue
    if (Math.abs(o.x - p.x) < 26 && Math.abs(o.y - p.y) < 22) p = clampPos(p.x, p.y + (p.y > o.y ? 24 : -24))
  }
  return p
}

function distTo(u, p) {
  return Math.hypot(p.x - u.x, p.y - u.y)
}

// 근접 공격 계획: 닿으면 { dest, reach:true }, 아니면 move만큼 다가간 자리 { dest, reach:false }
function meleePlan(s, u, t, moveMul = 1) {
  const p = contactPoint(s, u, t)
  const d = distTo(u, p)
  const move = u.move * moveMul
  if (d <= 4) return { dest: null, reach: true }
  if (d <= move) return { dest: p, reach: true }
  const k = move / d
  return { dest: clampPos(u.x + (p.x - u.x) * k, u.y + (p.y - u.y) * k), reach: false }
}
export function canReach(s, u, t, moveMul = 1) {
  return meleePlan(s, u, t, moveMul).reach
}

function pop(s, u, text, color, delay = 0, extra = {}) {
  s.pops.push({ x: u.x + (rand() * 10 - 5), y: u.y - (u.side === 'enemy' && isBossKind(u.kind) ? 92 : 62), text: String(text), color, t: -delay, ...extra })
}
function addFx(s, type, x, y, dur = 0.5, extra = {}) {
  s.fx.push({ type, x, y, t: 0, dur, ...extra })
}
function setEffect(s, name) {
  s.effect = name
  s.actionId++
}
function banner(s, text, color = '#ffe9a8') {
  s.banner = { text, color, t: 0 }
}

// by: 때린 파티원(치명타 확률), elem: 공격 속성(약점이면 1.5배). 실제로 준 피해를 돌려준다
function damageEnemy(s, e, dmg, color = '#ffd166', delay = 0, by = null, elem = null) {
  if (!e.alive) return 0
  let crit = false
  let weak = false
  if (by) {
    if (elem && ENEMY_KINDS[e.kind]?.weak === elem) {
      weak = true
      dmg = Math.round(dmg * 1.5)
    }
    if (rand() * 100 < (by.crit ?? 8)) {
      crit = true
      dmg = Math.round(dmg * 1.8)
    }
  }
  e.hp = Math.max(0, e.hp - dmg)
  e.hitT = crit ? 0.5 : 0.32
  pop(s, e, dmg, crit ? '#fff06a' : weak ? '#ffa14a' : color, delay, crit ? { big: true } : {})
  if (crit) {
    pop(s, e, '치명타!', '#ffe14a', delay + 0.05, { label: true, dy: -22 })
    addFx(s, 'crit', e.x, e.y - 30, 0.45)
    s.critCount = (s.critCount || 0) + 1
  }
  if (weak) pop(s, e, '약점!', '#ff9a4a', delay + 0.1, { label: true, dy: crit ? -40 : -22 })
  if (e.sleep > 0) e.sleep = 0
  if (e.hp <= 0) {
    e.alive = false
    e.deadT = 0
    e.charged = null
  }
  return dmg
}
function damageParty(s, t, dmg, guarded) {
  if (t.ward > 0) dmg = Math.max(1, Math.round(dmg * 0.6))
  if (t.def) dmg = Math.max(1, dmg - t.def) // 갑옷·장신구
  t.hp = Math.max(0, t.hp - dmg)
  t.hitT = 0.32
  pop(s, t, dmg, guarded ? '#9ecbff' : '#ff6b6b')
  if (t.id !== 'hero') setEffect(s, 'phit')
  if (t.hp <= 0) {
    t.alive = false
    t.guard = false
    t.poison = 0
    t.weak = 0
    t.brave = 0
  }
}
function healUnit(s, t, amount) {
  const before = t.hp
  t.hp = Math.min(t.maxHp, t.hp + amount)
  pop(s, t, `+${t.hp - before}`, '#7ee787')
  return t.hp - before
}

// ---------------------------------------------------------------- command menu
export function currentActor(s) {
  if (s.phase !== 'command') return null
  const a = byId(s, s.cmd.actorId)
  return a && a.alive ? a : null
}

const BACK = { id: 'back', label: '뒤로', cost: '', desc: '이전 선택으로 돌아간다. (Esc)', enabled: true }

function reservedItems() {
  return 0 // 명령을 고르는 즉시 행동하므로 미리 예약된 아이템이 없다
}

export function entries(s) {
  const a = currentActor(s)
  if (!a) return []
  const c = s.cmd
  if (c.menu === 'target') {
    const p = c.pending
    const list = p.side === 'party' ? partyAlive(s) : enemiesAlive(s)
    const range = p.type === 'attack' ? (a.id === 'lumie' ? 'any' : 'melee') : p.type === 'skill' ? skillsFor(a, s.level).find((k) => k.id === p.id)?.range : 'any'
    const melee = range === 'melee' || range === 'dash'
    const mul = range === 'dash' ? 1.7 : 1
    return [
      ...list.map((t) => {
        let desc
        if (p.side === 'party') desc = `${t.name}에게 사용한다. (HP ${t.hp}/${t.maxHp} · MP ${t.mp}/${t.maxMp})`
        else if (!melee) desc = `${t.name} — 거리와 상관없이 맞힌다.`
        else desc = canReach(s, a, t, mul) ? `${t.name} — 이번 턴에 닿는다!` : `${t.name} — 멀다! 이번 턴은 다가가기만 한다.`
        const far = melee && p.side !== 'party' && !canReach(s, a, t, mul)
        return { id: 't:' + t.id, label: t.name + (far ? ' (멀다)' : ''), cost: `HP ${t.hp}/${t.maxHp}`, desc, enabled: true, target: t.id }
      }),
      BACK,
    ]
  }
  if (c.menu === 'skill') {
    return [...skillsFor(a, s.level).map((k) => ({ id: 'skill:' + k.id, label: k.name, cost: `MP ${k.mp}`, desc: k.desc, enabled: a.mp >= k.mp })), BACK]
  }
  if (c.menu === 'song') {
    return [...songsFor(s.level).map((k) => ({ id: 'song:' + k.id, label: k.name, cost: `MP ${k.mp}`, desc: k.desc, enabled: a.mp >= k.mp })), BACK]
  }
  if (c.menu === 'item') {
    const herb = s.bag.herb - reservedItems(s, 'herb')
    const mana = s.bag.mana - reservedItems(s, 'mana')
    return [
      { id: 'item:herb', label: '약초', cost: `x${herb}`, desc: `HP ${HERB_HEAL} 회복.`, enabled: herb > 0 },
      { id: 'item:mana', label: '마나 약', cost: `x${mana}`, desc: `MP ${MANA_HEAL} 회복.`, enabled: mana > 0 },
      BACK,
    ]
  }
  const flee = { id: 'flee', label: '도망', cost: s.canFlee ? '75%' : '불가', desc: s.canFlee ? '75% 확률로 파티 모두 도망친다.' : '보스에게서는 도망칠 수 없다.', enabled: s.canFlee }
  const autoE = { id: 'auto', label: '오토', cost: '', desc: '지금부터 모두 알아서 싸운다. 아무 키나 누르면 해제.', enabled: true }
  const guard = { id: 'guard', label: '방어', cost: '', desc: '다음 차례까지 받는 피해 60% 감소, MP +3, 30% 반격. 적이 힘을 모을 때!', enabled: true }
  const item = { id: 'menu:item', label: '아이템', cost: `약초 ${s.bag.herb} · 마나 ${s.bag.mana}`, desc: '약초로 HP, 마나 약으로 MP를 회복한다.', enabled: true }
  if (a.id === 'lumie') {
    return [
      { id: 'menu:song', label: '노래', cost: `MP ${a.mp}`, desc: `${songsFor(s.level).map((k) => k.name.replace('의 노래', '')).join('·')}. 거리 상관없이 모두에게 닿는다.`, enabled: true },
      { id: 'attack', label: '공격', cost: '', desc: `음표를 날린다(원거리). 약 ${atkOf(a)} 피해.`, enabled: true },
      guard,
      item,
      autoE,
      flee,
    ]
  }
  if (a.id === 'sera') {
    return [
      { id: 'attack', label: '공격', cost: '', desc: `창으로 힘껏 찌른다. 약 ${Math.round(atkOf(a) * 1.15)} 피해. 창이 길어 조금 떨어져서도 닿는다.`, enabled: true },
      { id: 'menu:skill', label: '창술', cost: `MP ${a.mp}/${a.maxMp}`, desc: skillsFor(a, s.level).map((k) => k.name).join('·') + '.', enabled: true },
      guard,
      item,
      autoE,
      flee,
    ]
  }
  return [
    { id: 'attack', label: '공격', cost: '', desc: `걸어가서 2번 벤다. 약 ${Math.round(atkOf(a) * 0.6) * 2} 피해. 멀면 다가가기만 한다.`, enabled: true },
    { id: 'menu:skill', label: '스킬', cost: `MP ${a.mp}/${a.maxMp}`, desc: skillsFor(a, s.level).map((k) => k.name).join('·') + '.', enabled: true },
    guard,
    item,
    autoE,
    flee,
  ]
}

function askTarget(s, pending, side) {
  const c = s.cmd
  c.pending = { ...pending, side, from: c.menu }
  c.menu = 'target'
  c.sel = 0
  const a = currentActor(s)
  if (side === 'enemy') {
    // 기본 선택: 이번 턴에 닿는 적 중 HP가 가장 낮은 적
    const list = enemiesAlive(s)
    const mul = pending.id === 'dash' ? 1.7 : 1
    let best = 0
    list.forEach((t, i) => {
      const r = canReach(s, a, t, mul)
      const br = canReach(s, a, list[best], mul)
      if ((r && !br) || (r === br && t.hp < list[best].hp)) best = i
    })
    c.sel = best
  } else {
    // 파티 대상: HP 비율이 가장 낮은 동료
    const list = partyAlive(s)
    let best = 0
    list.forEach((t, i) => {
      if (t.hp / t.maxHp < list[best].hp / list[best].maxHp) best = i
    })
    c.sel = best
  }
}

// 명령을 고르면 그 파티원이 곧바로 행동한다
function commit(s, command) {
  const a = currentActor(s)
  const c = s.cmd
  c.commands[a.id] = command
  c.menu = 'main'
  c.sel = 0
  c.pending = null
  s.phase = 'exec'
  startUnitTurn(s, a)
}

export function choose(s, i) {
  if (s.phase !== 'command') return
  const list = entries(s)
  const e = list[i]
  if (!e) return
  const a = currentActor(s)
  const c = s.cmd
  c.sel = i
  if (!e.enabled) {
    s.log = e.id === 'flee' ? '보스에게서는 도망칠 수 없다!' : e.cost.startsWith('MP') ? 'MP가 부족하다!' : `${e.label}은(는) 지금 쓸 수 없다!`
    return
  }
  if (e.id === 'back') return back(s)
  if (e.id.startsWith('menu:')) {
    c.menu = e.id.slice(5)
    c.sel = 0
    return
  }
  if (e.id.startsWith('t:')) return commit(s, { ...c.pending, target: e.target })
  if (e.id === 'attack') return askTarget(s, { type: 'attack' }, 'enemy')
  if (e.id === 'guard') return commit(s, { type: 'guard' })
  if (e.id === 'flee') return flee(s)
  if (e.id === 'auto') {
    s.auto = true
    return commit(s, aiCommand(s, a))
  }
  if (e.id.startsWith('skill:')) {
    const sk = skillsFor(a, s.level).find((k) => k.id === e.id.slice(6))
    if (sk.range === 'self') return commit(s, { type: 'skill', id: sk.id, target: a.id })
    return askTarget(s, { type: 'skill', id: sk.id }, 'enemy')
  }
  if (e.id.startsWith('song:')) return commit(s, { type: 'song', id: e.id.slice(5) })
  if (e.id.startsWith('item:')) {
    const id = e.id.slice(5)
    if (partyAlive(s).length > 1) return askTarget(s, { type: 'item', id }, 'party')
    return commit(s, { type: 'item', id, target: a.id })
  }
}

export function back(s) {
  if (s.phase !== 'command') return
  const c = s.cmd
  if (c.menu === 'target') {
    c.menu = c.pending?.from || 'main'
    c.pending = null
    c.sel = 0
  } else if (c.menu !== 'main') {
    c.menu = 'main'
    c.sel = 0
  }
}

export function moveSel(s, d) {
  const n = entries(s).length
  if (!n) return
  s.cmd.sel = (s.cmd.sel + d + n) % n
}

// 단축키: 'attack' | 'fire' | 'guard' | 'flee' | 'auto' | 'song'
export function shortcut(s, name) {
  if (s.phase !== 'command') return
  const a = currentActor(s)
  if (!a) return
  s.cmd.menu = 'main'
  s.cmd.pending = null
  const list = entries(s)
  const find = (id) => list.findIndex((e) => e.id === id)
  if (name === 'fire') {
    if (a.id !== 'hero') return
    if (a.mp < 6) return void (s.log = 'MP가 부족하다!')
    return askTarget(s, { type: 'skill', id: 'fire' }, 'enemy')
  }
  const id = { attack: 'attack', guard: 'guard', flee: 'flee', auto: 'auto', song: 'menu:song' }[name]
  const i = find(id)
  if (i >= 0) choose(s, i)
}

// 필드에서 유닛을 클릭: 대상 선택 중이면 그 대상으로 확정
export function clickUnit(s, id) {
  if (s.phase !== 'command' || s.cmd.menu !== 'target') return false
  const i = entries(s).findIndex((e) => e.target === id)
  if (i < 0) return false
  choose(s, i)
  return true
}

function flee(s) {
  if (!s.canFlee) return
  if (rand() < 0.75) {
    s.phase = 'fled'
    s.timer = 0.9
    s.log = '파티는 재빨리 도망쳤다!'
    banner(s, '도망!', '#cfe3ff')
    return
  }
  s.log = '도망칠 수 없었다!'
  commit(s, { type: 'none' })
}

// ---------------------------------------------------------------- AI
function nearest(u, list) {
  let best = null
  let bd = Infinity
  for (const t of list) {
    const d = Math.hypot(t.x - u.x, t.y - u.y)
    if (d < bd) {
      bd = d
      best = t
    }
  }
  return best
}

export function aiCommand(s, u) {
  const foes = enemiesAlive(s)
  const party = partyAlive(s)
  const lumie = party.find((p) => p.id === 'lumie')
  const threatened = foes.some((f) => f.charged && f.chargeTarget === u.id)
  if (u.id === 'sera') {
    const allyThreat = foes.some((f) => f.charged && f.chargeTarget && f.chargeTarget !== u.id)
    if (allyThreat && u.mp >= 3 && u.hp > u.maxHp * 0.5) return { type: 'skill', id: 'taunt', target: u.id }
    if (threatened && u.hp < u.maxHp * 0.5) return { type: 'guard' }
    const reach = foes.filter((f) => canReach(s, u, f))
    if (s.level >= 5 && u.mp >= 9 && foes.length >= 3) return { type: 'skill', id: 'skyspear', target: foes[0].id }
    if (s.level >= 3 && u.mp >= 5 && reach.length && rand() < 0.35) return { type: 'skill', id: 'triple', target: reach.reduce((a, b) => (b.hp > a.hp ? b : a)).id }
    if (u.mp >= 5) {
      const crowd = reach.find((t) => foes.filter((f) => Math.hypot(f.x - t.x, f.y - t.y) < 80).length >= 2)
      if (crowd) return { type: 'skill', id: 'whirl', target: crowd.id }
    }
    if (!reach.length && u.mp >= 4) {
      const far = foes.find((f) => canReach(s, u, f, 1.7))
      if (far) return { type: 'skill', id: 'dash', target: far.id }
    }
    const pool = reach.length ? reach : [nearest(u, foes)]
    return { type: 'attack', target: pool.reduce((a, b) => (b.hp < a.hp ? b : a)).id }
  }
  if (u.id === 'lumie') {
    const hurt = party.filter((p) => p.hp / p.maxHp < 0.5)
    if (hurt.length && u.mp >= 6) return { type: 'song', id: 'heal' }
    if (party.some((p) => p.poison > 0 || p.weak > 0) && u.mp >= 3) return { type: 'song', id: 'pure' }
    if (threatened && u.hp < u.maxHp * 0.7) return { type: 'guard' }
    if (s.level >= 3 && u.mp >= 6 && foes.some((f) => f.charged) && !party.some((p) => p.ward > 0)) return { type: 'song', id: 'ward' }
    if (s.level >= 5 && u.mp >= 10 && foes.length >= 2) return { type: 'song', id: 'hymn' }
    if (foes.length >= 2 && u.mp >= 11 && !foes.some((f) => f.sleep > 0) && rand() < 0.5) return { type: 'song', id: 'lull' }
    if (u.mp >= 11 && !party.some((p) => p.brave > 0) && foes.reduce((a, f) => a + f.hp, 0) > 20) return { type: 'song', id: 'brave' }
    return { type: 'attack', target: nearest(u, foes).id }
  }
  const lumieHeals = lumie && lumie.mp >= 6
  if (u.hp / u.maxHp < 0.35 && !lumieHeals) {
    if (u.mp >= 6) return { type: 'skill', id: 'heal', target: u.id }
    if (s.bag.herb - reservedItems(s, 'herb') > 0) return { type: 'item', id: 'herb', target: u.id }
  }
  if (threatened && u.hp < u.maxHp * 0.6) return { type: 'guard' }
  const boss = foes.find((f) => isBossKind(f.kind))
  if (boss && s.level >= 4 && u.mp >= 9 && canReach(s, u, boss) && rand() < 0.5) return { type: 'skill', id: 'holy', target: boss.id }
  if (boss && u.mp >= 8 && rand() < 0.6) return { type: 'skill', id: 'bolt', target: boss.id }
  // 약점 노리기: 불 몬스터에겐 얼음, 얼음 몬스터에겐 불
  const iceWeak = foes.find((f) => ENEMY_KINDS[f.kind]?.weak === 'ice')
  if (iceWeak && s.level >= 2 && u.mp >= 6 && rand() < 0.5) return { type: 'skill', id: 'frost', target: iceWeak.id }
  const fireWeak = foes.find((f) => ENEMY_KINDS[f.kind]?.weak === 'fire' && f.kind !== 'slime')
  if (fireWeak && u.mp >= 6 && rand() < 0.4) return { type: 'skill', id: 'fire', target: fireWeak.id }
  const reach = foes.filter((f) => canReach(s, u, f))
  if (!reach.length && u.mp >= 6 && rand() < 0.5) return { type: 'skill', id: 'fire', target: nearest(u, foes).id }
  const pool = reach.length ? reach : [nearest(u, foes)]
  const t = pool.reduce((a, b) => (b.hp < a.hp ? b : a))
  if (u.mp >= 4 && t.hp > atkOf(u) * 1.3 && rand() < 0.35) return { type: 'skill', id: 'power', target: t.id }
  return { type: 'attack', target: t.id }
}


function pickMove(k) {
  const total = k.moves.reduce((a, [, w]) => a + w, 0)
  let r = rand() * total
  for (const [id, w] of k.moves) {
    r -= w
    if (r <= 0) return id
  }
  return k.moves[0][0]
}

function pickPartyTarget(s) {
  const party = partyAlive(s)
  const taunter = party.find((p) => p.taunt)
  if (taunter && rand() < 0.85) return taunter
  if (party.length === 1) return party[0]
  // 앞줄(용사·세라)이 더 자주 노려진다
  const w = party.map((p) => (p.id === 'lumie' ? 0.6 : 1))
  let r = rand() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < party.length; i++) {
    r -= w[i]
    if (r <= 0) return party[i]
  }
  return party[0]
}

// ---------------------------------------------------------------- round execution
function startRound(s) {
  s.round++
  s.cmd.commands = {}
  const alive = s.units.filter((u) => u.alive)
  const keyed = alive.map((u) => ({ id: u.id, k: u.spd + rand() * 4 }))
  keyed.sort((a, b) => b.k - a.k)
  s.order = keyed.map((o) => o.id)
  s.orderPos = 0
  s.phase = 'exec'
  s.cur = null
  s.act = null
  s.wait = 0.3
}

// 파티원 차례: 명령을 기다린다 (오토면 바로 정한다)
function askCommand(s, u) {
  s.phase = 'command'
  const c = s.cmd
  c.actorId = u.id
  c.menu = 'main'
  c.sel = 0
  c.pending = null
  s.timer = 0.35
}

function endRound(s) {
  for (const u of partyAlive(s)) {
    if (u.weak > 0) u.weak--
    if (u.brave > 0) u.brave--
    if (u.ward > 0) u.ward--
    u.mp = Math.min(u.maxMp, u.mp + 2)
  }
  startRound(s)
}

function partyAct(s, u) {
  let cmd = s.cmd.commands[u.id] || aiCommand(s, u)
  const foes = enemiesAlive(s)
  const retarget = () => {
    let t = byId(s, cmd.target)
    if (!t || !t.alive) t = nearest(u, foes)
    return t
  }
  if (cmd.type === 'attack') {
    const t = retarget()
    if (!t) return { kind: 'none' }
    if (u.id === 'lumie') return { kind: 'note', target: t.id }
    const plan = meleePlan(s, u, t)
    return { kind: plan.reach ? 'attack' : 'approach', target: t.id, dest: plan.dest }
  }
  if (cmd.type === 'skill') {
    const sk = skillsFor(u, s.level).find((k) => k.id === cmd.id) || skillsFor(u)[0]
    if (sk.range === 'self') return { kind: 'skill', id: sk.id, target: u.id }
    const t = retarget()
    if (!t) return { kind: 'none' }
    if (sk.range === 'melee' || sk.range === 'dash') {
      const plan = meleePlan(s, u, t, sk.range === 'dash' ? 1.7 : 1)
      return { kind: plan.reach ? 'skill' : 'approach', id: sk.id, target: t.id, dest: plan.dest }
    }
    return { kind: 'skill', id: sk.id, target: t.id }
  }
  if (cmd.type === 'song') return { kind: 'song', id: cmd.id }
  if (cmd.type === 'item') {
    let t = byId(s, cmd.target)
    if (!t || !t.alive) t = u
    return { kind: 'item', id: cmd.id, target: t.id }
  }
  if (cmd.type === 'guard') return { kind: 'guard' }
  return { kind: 'none' }
}

function enemyAct(s, u) {
  const k = ENEMY_KINDS[u.kind]
  const wasCharged = u.charged
  const moveId = wasCharged || pickMove(k)
  u.charged = null
  let t = wasCharged ? byId(s, u.chargeTarget) : null
  if (!t || !t.alive) t = pickPartyTarget(s)
  const mv = MOVES[moveId]
  if (mv.charge) {
    u.charged = mv.charge
    u.chargeTarget = t.id
    return { kind: 'charge', move: moveId, target: t.id }
  }
  if (mv.ranged) return { kind: 'emove', move: moveId, target: t.id }
  const plan = meleePlan(s, u, t)
  if (!plan.reach) {
    if (wasCharged) {
      u.charged = wasCharged // 힘을 모은 채로 다가온다
      u.chargeTarget = t.id
    }
    return { kind: 'approach', target: t.id, dest: plan.dest }
  }
  return { kind: 'emove', move: moveId, target: t.id, dest: plan.dest }
}

function startUnitTurn(s, u) {
  s.cur = u.id
  s.act = null
  if (u.side === 'party') {
    // 방어·도발은 자기 다음 차례가 올 때까지 유지된다
    u.guard = false
    u.taunt = false
  }
  if (u.sleep > 0) {
    u.sleep--
    s.log = u.sleep > 0 ? `${josa(u.name, '은', '는')} 쿨쿨 잠들어 있다…` : `${josa(u.name, '은', '는')} 잠에서 깼다!`
    addFx(s, 'zzz', u.x, u.y - 50, 0.8)
    s.wait = 0.55
    return
  }
  if (u.stun) {
    u.stun = false
    u.charged = null
    s.log = `${josa(u.name, '은', '는')} 감전되어 움직이지 못한다!`
    addFx(s, 'spark', u.x, u.y - 30, 0.5)
    s.wait = 0.55
    return
  }
  const act = u.side === 'party' ? partyAct(s, u) : enemyAct(s, u)
  s.act = act
  if (act.dest && distTo(u, act.dest) > 2) {
    u.walking = true
    u.facing = act.dest.x >= u.x ? 1 : -1
    const d = distTo(u, act.dest)
    s.walk = { id: u.id, x0: u.x, y0: u.y, x1: act.dest.x, y1: act.dest.y, t: 0, dur: Math.max(0.18, d / WALK_SPEED) }
    if (act.kind === 'approach') s.log = `${josa(u.name, '이', '가')} 다가간다…`
    return
  }
  performAct(s)
}

function face(u, t) {
  if (t && t !== u) u.facing = t.x >= u.x ? 1 : -1
}

function performAct(s) {
  const u = byId(s, s.cur)
  const a = s.act
  u.walking = false
  s.wait = ACT_WAIT
  if (!a) return
  const t = a.target ? byId(s, a.target) : null
  face(u, t)
  if (a.kind === 'approach') {
    s.log = `${josa(u.name, '이', '가')} 다가갔다. (아직 닿지 않는다)`
    s.wait = 0.4
    return
  }
  if (a.kind === 'none') {
    s.wait = 0.2
    return
  }
  if (a.kind === 'guard') {
    u.guard = true
    u.mp = Math.min(u.maxMp, u.mp + 3)
    s.log = `${josa(u.name, '은', '는')} 방어 자세를 취했다! (피해 감소 · MP +3)`
    addFx(s, 'guard', u.x, u.y, 0.5)
    setEffect(s, 'guard')
    s.wait = 0.5
    return
  }
  if (a.kind === 'attack' && u.id === 'sera') {
    u.lunge = 0.3
    const d = damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 1.15)), '#ffd166', 0, u, 'pierce')
    addFx(s, 'thrust', t.x, t.y - 22, 0.36, { dir: u.facing })
    s.log = `세라의 찌르기! ${d}의 피해!${!t.alive ? ` ${josa(t.name, '을', '를')} 쓰러뜨렸다!` : ''}`
    setEffect(s, 'attack')
    return
  }
  if (a.kind === 'attack') {
    u.lunge = 0.28
    const hits = [0, 1].map((i) => damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 0.6)), '#ffd166', i * 0.16, u, u.elem))
    addFx(s, 'slash', t.x, t.y - 20, 0.42, { hits: 2 })
    s.log = `${u.name}의 2연격! ${hits.join(' + ')} = ${hits[0] + hits[1]}의 피해!${!t.alive ? ` ${josa(t.name, '을', '를')} 쓰러뜨렸다!` : ''}`
    setEffect(s, 'attack')
    return
  }
  if (a.kind === 'note') {
    u.castT = 0.4
    const d = damageEnemy(s, t, rollDamage(atkOf(u)), '#ffd166', 0.3, u, null)
    addFx(s, 'note', t.x, t.y - 26, 0.38, { x0: u.x + 12, y0: u.y - 30 })
    s.log = `${u.name}의 음표 공격! ${d}의 피해!${!t.alive ? ` ${josa(t.name, '을', '를')} 쓰러뜨렸다!` : ''}`
    setEffect(s, 'note')
    return
  }
  if (a.kind === 'skill') {
    const sk = skillsFor(u).find((k) => k.id === a.id)
    if (u.mp < sk.mp) {
      s.log = `MP가 부족해서 ${sk.name}을(를) 쓰지 못했다!`
      s.wait = 0.5
      return
    }
    u.mp -= sk.mp
    banner(s, sk.name)
    const fell = () => (t && !t.alive ? ` ${josa(t.name, '을', '를')} 쓰러뜨렸다!` : '')
    if (a.id === 'power') {
      u.lunge = 0.34
      const d = damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 1.8)), '#ffd166', 0, u, u.elem)
      addFx(s, 'power', t.x, t.y - 20, 0.45)
      s.log = `강타! 온 힘을 실어 내리쳤다! ${d}의 피해!${fell()}`
    } else if (a.id === 'multi') {
      u.lunge = 0.5
      const hits = [0, 1, 2].map((i) => damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 0.6)), '#ffd166', i * 0.14, u, u.elem))
      addFx(s, 'slash', t.x, t.y - 20, 0.55, { hits: 3 })
      s.log = `연속 베기! ${hits.join(' + ')} = ${hits.reduce((x, y) => x + y, 0)}의 피해!${fell()}`
    } else if (a.id === 'fire') {
      u.castT = 0.45
      const d = damageEnemy(s, t, rollDamage(12), '#ff9a4c', 0.35, u, 'fire')
      if (t.alive) t.burn = 2
      addFx(s, 'fire', t.x, t.y - 26, 0.45, { x0: u.x + 14, y0: u.y - 30 })
      s.log = `파이어볼! ${d}의 피해!${t.alive ? ' 적이 불타오른다! (화상)' : fell()}`
    } else if (a.id === 'bolt') {
      u.castT = 0.45
      const d = damageEnemy(s, t, rollDamage(20), '#fff3a0', 0.1, u, 'thunder')
      const stunned = t.alive && rand() < (isBossKind(t.kind) ? 0.3 : 0.5)
      if (stunned) t.stun = true
      addFx(s, 'bolt', t.x, t.y, 0.45)
      s.log = `낙뢰! ${d}의 피해!${stunned ? ' 감전되어 움직이지 못한다!' : fell()}`
    } else if (a.id === 'whirl') {
      u.lunge = 0.45
      const hit = enemiesAlive(s).filter((e) => e === t || Math.hypot(e.x - t.x, e.y - t.y) < 80)
      const ds = hit.map((e, i) => {
        const d = damageEnemy(s, e, rollDamage(Math.round(atkOf(u) * 0.9)), '#ffd166', i * 0.1, u, 'pierce')
        return `${e.name} ${d}`
      })
      addFx(s, 'whirl', t.x, t.y - 20, 0.55)
      const down = hit.filter((e) => !e.alive).length
      s.log = `회오리 창! ${ds.join(', ')}의 피해!${down ? ` ${down}마리를 쓰러뜨렸다!` : ''}`
    } else if (a.id === 'dash') {
      u.lunge = 0.4
      const d = damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 1.7)), '#ffd166', 0, u, 'pierce')
      addFx(s, 'thrust', t.x, t.y - 22, 0.42, { dir: u.facing, big: true })
      s.log = `돌격 찌르기! 단숨에 달려들어 ${d}의 피해!${fell()}`
    } else if (a.id === 'frost') {
      u.castT = 0.45
      const d = damageEnemy(s, t, rollDamage(14), '#a8e4ff', 0.3, u, 'ice')
      const froze = t.alive && rand() < (isBossKind(t.kind) ? 0.15 : 0.3)
      if (froze) t.stun = true
      addFx(s, 'frost', t.x, t.y - 26, 0.5, { x0: u.x + 14, y0: u.y - 30 })
      s.log = `얼음 칼날! ${d}의 피해!${froze ? ' 꽁꽁 얼어붙었다!' : fell()}`
    } else if (a.id === 'holy') {
      u.lunge = 0.4
      const d = damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 2.2)), '#fff8c0', 0, u, 'holy')
      addFx(s, 'holy', t.x, t.y - 24, 0.55)
      s.log = `성광참! 빛의 일격으로 ${d}의 피해!${fell()}`
    } else if (a.id === 'triple') {
      u.lunge = 0.5
      const hits = [0, 1, 2].map((i) => damageEnemy(s, t, rollDamage(Math.round(atkOf(u) * 0.75)), '#ffd166', i * 0.12, u, 'pierce'))
      addFx(s, 'thrust', t.x, t.y - 22, 0.5, { dir: u.facing, big: true })
      s.log = `연속 찌르기! ${hits.join(' + ')} = ${hits.reduce((x, y) => x + y, 0)}의 피해!${fell()}`
    } else if (a.id === 'skyspear') {
      u.castT = 0.6
      const hit = enemiesAlive(s)
      const ds = hit.map((e, i) => {
        const d = damageEnemy(s, e, rollDamage(Math.round(atkOf(u) * 1.1)), '#ffd166', 0.2 + i * 0.1, u, 'pierce')
        addFx(s, 'thrust', e.x, e.y - 22, 0.5, { dir: -1, big: true })
        return `${e.name} ${d}`
      })
      s.log = `천공창! 하늘에서 창이 쏟아진다! ${ds.join(', ')}`
    } else if (a.id === 'taunt') {
      u.taunt = true
      u.castT = 0.5
      addFx(s, 'taunt', u.x, u.y, 0.7)
      s.log = '세라의 도발! "덤벼라, 내가 상대해 주지!" (적의 공격이 세라에게 몰린다)'
    } else if (a.id === 'heal') {
      u.castT = 0.5
      const h = healUnit(s, u, 18)
      const cured = u.poison > 0
      u.poison = 0
      addFx(s, 'heal', u.x, u.y, 0.6)
      s.log = `치유! HP ${h} 회복!${cured ? ' 독도 나았다!' : ''}`
    }
    setEffect(s, ['power', 'multi', 'whirl', 'dash', 'holy', 'triple', 'skyspear'].includes(a.id) ? 'power' : a.id === 'taunt' ? 'guard' : a.id === 'frost' ? 'fire' : a.id)
    return
  }
  if (a.kind === 'song') {
    const sg = SONGS.find((k) => k.id === a.id)
    if (u.mp < sg.mp) {
      s.log = `MP가 부족해서 노래하지 못했다!`
      s.wait = 0.5
      return
    }
    u.mp -= sg.mp
    u.castT = 0.9
    banner(s, `♪ ${sg.name}`, '#bfe3ff')
    addFx(s, 'song', u.x, u.y - 34, 1.0)
    const party = partyAlive(s)
    if (a.id === 'heal') {
      const total = party.map((p) => healUnit(s, p, 14))
      party.forEach((p) => addFx(s, 'heal', p.x, p.y, 0.7))
      s.log = `${u.name}의 치유의 노래! 파티가 회복했다. (${party.map((p, i) => `${p.name} +${total[i]}`).join(', ')})`
    } else if (a.id === 'brave') {
      party.forEach((p) => {
        p.brave = 3
        addFx(s, 'brave', p.x, p.y, 0.7)
      })
      s.log = `${u.name}의 용기의 노래! 파티의 공격력이 올랐다! (3라운드)`
    } else if (a.id === 'lull') {
      const slept = []
      for (const e of enemiesAlive(s)) {
        if (rand() < (isBossKind(e.kind) ? 0.25 : 0.75)) {
          e.sleep = 2
          e.charged = null
          slept.push(e.name)
          addFx(s, 'zzz', e.x, e.y - 50, 0.9)
        }
      }
      s.log = slept.length ? `자장가… ${slept.join(', ')} 잠들었다! (힘 모으기도 풀린다)` : '자장가… 하지만 아무도 잠들지 않았다!'
    } else if (a.id === 'ward') {
      party.forEach((p) => {
        p.ward = 2
        addFx(s, 'guard', p.x, p.y, 0.7)
      })
      s.log = `${u.name}의 수호의 노래! 2라운드 동안 받는 피해가 줄어든다.`
    } else if (a.id === 'hymn') {
      const ds = enemiesAlive(s).map((e, i) => `${e.name} ${damageEnemy(s, e, rollDamage(12), '#fff8c0', 0.3 + i * 0.1, u, 'holy')}`)
      party.forEach((p) => {
        healUnit(s, p, 8)
        addFx(s, 'heal', p.x, p.y, 0.7)
      })
      s.log = `${u.name}의 빛의 찬가! ${ds.join(', ')} · 파티 회복 +8`
    } else if (a.id === 'pure') {
      for (const p of party) {
        p.poison = 0
        p.weak = 0
        healUnit(s, p, 6)
        addFx(s, 'heal', p.x, p.y, 0.6)
      }
      s.log = `${u.name}의 정화의 노래! 독과 약화가 풀렸다.`
    }
    setEffect(s, 'song')
    s.wait = 1.0
    return
  }
  if (a.kind === 'item') {
    const tt = t || u
    if (a.id === 'herb') {
      if (s.bag.herb <= 0) return void (s.log = '약초가 다 떨어졌다!')
      s.bag.herb--
      const h = healUnit(s, tt, HERB_HEAL)
      s.log = `${u.name}${tt !== u ? `이(가) ${tt.name}에게` : '이(가)'} 약초를 썼다! HP ${h} 회복.`
    } else {
      if (s.bag.mana <= 0) return void (s.log = '마나 약이 다 떨어졌다!')
      s.bag.mana--
      const before = tt.mp
      tt.mp = Math.min(tt.maxMp, tt.mp + MANA_HEAL)
      pop(s, tt, `MP+${tt.mp - before}`, '#7fc8ff')
      s.log = `${u.name}${tt !== u ? `이(가) ${tt.name}에게` : '이(가)'} 마나 약을 썼다! MP ${tt.mp - before} 회복.`
    }
    addFx(s, 'item', tt.x, tt.y, 0.5)
    setEffect(s, 'item')
    return
  }
  if (a.kind === 'charge') {
    const mv = MOVES[a.move]
    s.log = `${u.name}: ${mv.tele} (노리는 대상: ${t.name})`
    banner(s, `⚠ ${MOVES[mv.charge].name} 준비!`, '#ff8a8a')
    addFx(s, 'charge', u.x, u.y, 0.7)
    s.wait = 0.9
    return
  }
  if (a.kind === 'emove') {
    const mv = MOVES[a.move]
    if (!t || !t.alive) return
    const enraged = isBossKind(u.kind) && u.hp / u.maxHp < 0.5
    let dmg = rollDamage(Math.round(u.dmg * mv.mult * (enraged ? 1.25 : 1)))
    const guarded = t.guard
    if (guarded) dmg = Math.max(1, Math.round(dmg * GUARD_RATE))
    else if (t.taunt) dmg = Math.max(1, Math.round(dmg * 0.7))
    if (mv.mult >= 2) banner(s, mv.name + '!', '#ff8a8a')
    if (mv.ranged) addFx(s, a.move === 'spore' ? 'spore' : a.move === 'wave' || a.move === 'lavaspit' ? 'wave' : 'ring', t.x, t.y - 26, 0.42, { x0: u.x - 10, y0: u.y - 26 })
    else {
      u.lunge = 0.28
      addFx(s, 'claw', t.x, t.y - 22, 0.35)
    }
    damageParty(s, t, dmg, guarded)
    const lines = [`${u.name}의 ${mv.name}! ${t.name}에게 ${dmg}의 피해!${guarded ? ' (방어!)' : ''}${enraged ? ' (분노)' : ''}`]
    if (mv.drain) {
      const h = Math.max(1, Math.floor(dmg / 2))
      u.hp = Math.min(u.maxHp, u.hp + h)
      pop(s, u, `+${h}`, '#7ee787')
      lines.push(`피를 빨아 ${h} 회복!`)
    }
    if (t.alive && mv.status && !guarded) {
      if (mv.status === 'poison') t.poison = 3
      else t.weak = 2
      lines.push(mv.text)
    }
    if (!t.alive) lines.push(`${josa(t.name, '이', '가')} 쓰러졌다!`)
    else if (guarded && !mv.ranged && rand() < 0.3) {
      t.lunge = 0.25
      const c = damageEnemy(s, u, rollDamage(Math.round(atkOf(t) * 0.7)), '#ffd166', 0.2, t, t.elem)
      lines.push(`반격! ${c}의 피해!`)
    }
    s.log = lines.join(' ')
    setEffect(s, mv.ranged ? 'enemyMagic' : 'enemy')
  }
}

function endUnitTurn(s) {
  const u = byId(s, s.cur)
  s.cur = null
  s.act = null
  if (!u || !u.alive) return
  if (u.side === 'party' && u.poison > 0) {
    u.poison--
    const d = Math.min(POISON_DAMAGE, u.hp - 1) // 독으로는 쓰러지지 않는다
    if (d > 0) {
      u.hp -= d
      pop(s, u, d, '#b07cff')
    }
  }
  if (u.side === 'enemy' && u.burn > 0) {
    u.burn--
    damageEnemy(s, u, BURN_DAMAGE, '#ff8a4c')
  }
}

function checkEnd(s) {
  if (!heroOf(s).alive) {
    s.phase = 'defeat'
    s.timer = 1.6
    s.log = '용사가 쓰러졌다…'
    banner(s, '패배…', '#ff8a8a')
    return true
  }
  if (!enemiesAlive(s).length) {
    s.phase = 'victory'
    s.timer = 1.5
    const coins = s.units.filter((u) => u.side === 'enemy').reduce((a, u) => a + u.coin, 0)
    s.log = `적을 모두 물리쳤다! ${coins} 코인 획득!`
    banner(s, '승리!', '#ffe066')
    setEffect(s, 'victory')
    return true
  }
  return false
}

function nextUnit(s) {
  while (s.orderPos < s.order.length) {
    const u = byId(s, s.order[s.orderPos++])
    if (!u || !u.alive) continue
    if (u.side === 'party' && !s.cmd.commands[u.id]) {
      if (s.auto) s.cmd.commands[u.id] = aiCommand(s, u)
      else return askCommand(s, u)
    }
    startUnitTurn(s, u)
    return
  }
  endRound(s)
}

// 매 프레임 호출. 끝나면 s.done = 'victory' | 'defeat' | 'fled'
export function update(s, dt) {
  for (const p of s.pops) p.t += dt
  if (s.pops.length && s.pops.some((p) => p.t > 1.1)) s.pops = s.pops.filter((p) => p.t <= 1.1)
  for (const f of s.fx) f.t += dt
  if (s.fx.some((f) => f.t > f.dur)) s.fx = s.fx.filter((f) => f.t <= f.dur)
  if (s.banner) {
    s.banner.t += dt
    if (s.banner.t > 1.3) s.banner = null
  }
  for (const u of s.units) {
    if (u.hitT > 0) u.hitT -= dt
    if (u.lunge > 0) u.lunge -= dt
    if (u.castT > 0) u.castT -= dt
    if (!u.alive) u.deadT += dt
  }
  if (s.done) return
  if (s.phase === 'intro') {
    s.timer -= dt
    if (s.timer <= 0) startRound(s)
    return
  }
  if (s.phase === 'victory' || s.phase === 'defeat' || s.phase === 'fled') {
    s.timer -= dt
    if (s.timer <= 0) s.done = s.phase
    return
  }
  if (s.phase === 'command') {
    if (s.auto) {
      s.timer -= dt
      const a = currentActor(s)
      if (s.timer <= 0 && a) commit(s, aiCommand(s, a))
    }
    return
  }
  // exec
  if (s.walk) {
    const w = s.walk
    const u = byId(s, w.id)
    w.t += dt
    const k = Math.min(1, w.t / w.dur)
    u.x = w.x0 + (w.x1 - w.x0) * k
    u.y = w.y0 + (w.y1 - w.y0) * k
    if (k >= 1) {
      s.walk = null
      performAct(s)
    }
    return
  }
  if (s.wait > 0) {
    s.wait -= dt
    if (s.wait > 0) return
  }
  if (s.cur) endUnitTurn(s)
  if (checkEnd(s)) return
  nextUnit(s)
}

// 승리했을 때 받는 보상 (store가 사용)
export function rewards(s) {
  const foes = s.units.filter((u) => u.side === 'enemy')
  return { coins: foes.reduce((a, u) => a + u.coin, 0), count: foes.length, boss: foes.some((u) => isBossKind(u.kind)), kinds: foes.map((u) => u.kind), crits: s.critCount || 0 }
}
