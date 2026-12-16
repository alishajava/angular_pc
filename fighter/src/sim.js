// 1:1 대전 격투 엔진 — DOM 없이 순수 로직 (노드 테스트 가능). 1초 = 60프레임으로 step()을 부른다.
import { charById } from './chars.js'

export const W = 960
export const H = 540
export const GROUND = 470
const WALL_L = 46
const WALL_R = W - 46
const GRAV = 0.78
const BUF = 8 // 버튼 입력을 이만큼(프레임) 기억해 두어 살짝 일찍 눌러도 나가게 한다
export const ROUND_TIME = 60

let rng = Math.random
export function setRng(fn) {
  rng = fn || Math.random
}

// mod: { hp: 체력 배율, dmg: 공격력 배율 } — 쉬움 난이도의 보스처럼 조금 약하게 만들 때
export function makeFighter(chId, side, mod = {}) {
  const ch = charById(chId)
  const hp = Math.round(ch.hp * (mod.hp || 1))
  return {
    dmgScale: mod.dmg || 1,
    ch,
    side,
    x: side === 0 ? 330 : 630,
    y: GROUND,
    vx: 0,
    vy: 0,
    facing: side === 0 ? 1 : -1,
    hp,
    maxHp: hp,
    meter: 0,
    state: 'idle', // idle walk crouch jump land attack hit block kd getup ko win
    t: 0,
    walkDir: 0,
    move: null,
    mt: 0,
    hitCount: 0,
    connected: false,
    hitstun: 0,
    blockstun: 0,
    invul: 0,
    armor: 0,
    crouching: false,
    airborne: false,
    airAttacked: false,
    combo: 0,
    comboDmg: 0,
    comboShow: 0,
    kdT: 0,
    lag: 0,
    flash: 0,
    inp: {},
    prev: {},
    buf: { lp: 0, hp: 0, sp: 0, su: 0, gr: 0, cmd: 0, dashF: 0, dashB: 0 },
    cmdId: null, // 컴퓨터·간편 입력이 바로 고른 기술
    hist: [], // 방향 입력 기록 [{ d: 숫자패드 방향(1~9, 앞=6), fr }] — 커맨드(↓↘→ 등) 판정용
    simple: !!mod.simple, // 간편 입력: 방향 + L 하나로 필살기
    stun: 0, // 기절 게이지 (100이 되면 기절)
    stunT: 0, // 마지막으로 맞은 뒤 지난 프레임
    stunLock: false, // 기절에서 깨어나는 콤보 동안은 게이지가 안 쌓인다
    dizzyPending: false,
    dizzyT: 0,
    taps: { left: -99, right: -99 }, // 방향키를 마지막으로 누른 프레임 (두 번 빠르게 = 대시)
    backHeld: false,
  }
}

// opts: { p1, p2 (캐릭터 id), winsNeeded, training }
export function createGame(opts) {
  const f = [makeFighter(opts.p1, 0, (opts.mods || [])[0]), makeFighter(opts.p2, 1, (opts.mods || [])[1])]
  if (opts.p1 === opts.p2) f[1].alt = true // 같은 캐릭터끼리면 2P는 다른 색
  return {
    f,
    mods: opts.mods || [{}, {}],
    proj: [],
    fx: [],
    events: [],
    phase: opts.training ? 'fight' : 'intro', // intro fight ko roundEnd matchEnd
    phaseT: 0,
    round: 1,
    wins: [0, 0],
    winsNeeded: opts.winsNeeded || 2,
    timer: ROUND_TIME * 60,
    hitstop: 0,
    freeze: 0,
    freezeBy: -1,
    shake: 0,
    frame: 0,
    training: !!opts.training,
    koBy: -1,
    roundWinner: -1,
    winner: -1,
    timeOver: false,
  }
}

const sz = (f) => f.ch.size
const ev = (s, type, data = {}) => s.events.push({ type, ...data })
const NEUTRAL = ['idle', 'walk', 'crouch', 'land']

// ---------------------------------------------------------------- 커맨드 입력
// 방향을 숫자패드로: 7 8 9 / 4 5 6 / 1 2 3 (6 = 상대 쪽, 4 = 뒤)
function numDir(inp, facing) {
  const fwd = facing > 0 ? inp.right : inp.left
  const back = facing > 0 ? inp.left : inp.right
  const h = fwd && !back ? 1 : back && !fwd ? -1 : 0
  const v = inp.down ? -1 : inp.up ? 1 : 0
  return 5 + h + v * 3
}
// 기록 속 방향 d 가 커맨드의 한 칸 want 에 맞는지. 2 는 아래 계열(1·2·3) 모두, 5 는 '아래가 아닌 것'
function dirOk(d, want) {
  if (want === 2) return d <= 3
  if (want === 5) return d >= 4
  return d === want
}
// 최근 win 프레임 안에 seq 순서대로 입력했는지 (사이에 다른 방향이 끼어도 된다).
// 맞으면 커맨드 첫 칸을 누른 프레임, 아니면 -1
function motionAt(s, f, seq, win) {
  let k = seq.length - 1
  for (let i = f.hist.length - 1; i >= 0 && k >= 0; i--) {
    const h = f.hist[i]
    if (h.fr < s.frame - win) break
    if (dirOk(h.d, seq[k])) {
      k--
      if (k < 0) return h.fr
    }
  }
  return -1
}
const motion = (s, f, seq, win) => motionAt(s, f, seq, win) >= 0
const MOTIONS = {
  spH: [[6, 2, 4], 32], // →↘↓↙← 반원
  spD: [[6, 2, 3], 20], // →↓↘ 승룡
  spN: [[2, 6], 16], // ↓↘→
  spF: [[2, 4], 16], // ↓↙←
  spQ: [[2, 5, 2], 20], // ↓↓
}
// 지금 낼 필살기 (없으면 null). 버튼을 쓰면 그 버튼 기억을 지운다
function specialFor(s, f) {
  const m = f.ch.moves
  if (f.buf.cmd > 0 && f.cmdId) {
    const id = f.cmdId
    consume(f, 'cmd')
    if (id === 'super') return f.meter >= 100 ? m.super : null
    return m[id] || null
  }
  const inp = f.inp
  if (f.simple) {
    if (pressed(f, 'su')) {
      consume(f, 'su')
      if (f.meter >= 100) return m.super
    }
    if (!pressed(f, 'sp')) return null
    consume(f, 'sp')
    const fwd = f.facing > 0 ? inp.right : inp.left
    const back = f.facing > 0 ? inp.left : inp.right
    if (inp.down && back && m.spQ) return m.spQ
    if (inp.down) return m.spD
    if (fwd) return m.spF
    if (back && m.spH) return m.spH
    return m.spN
  }
  // 커맨드 입력: ↓↘→↓↘→ + L(또는 U) = 초필살기, 그 밖엔 방향 커맨드 + L
  if (pressed(f, 'sp') || pressed(f, 'su')) {
    if (f.meter >= 100 && motion(s, f, [2, 6, 2, 6], 45)) {
      consume(f, 'sp', 'su')
      return m.super
    }
  }
  if (!pressed(f, 'sp')) return null
  const cur = f.hist.length ? f.hist[f.hist.length - 1].d : 5
  // 승룡(→↓↘)과 장풍(↓↘→)이 둘 다 맞을 때: 마지막이 ↘ 이거나 → 로 막 시작한 입력이면 승룡 우선
  const dp = motionAt(s, f, MOTIONS.spD[0], MOTIONS.spD[1])
  // (단, ↓↘→↓↘→ 는 초필살기 커맨드라 게이지가 없으면 장풍으로)
  const dpFirst = cur === 3 || (dp >= 0 && dp >= s.frame - 12 && !motion(s, f, [2, 6, 2, 6], 45))
  const order = dpFirst ? ['spH', 'spD', 'spN', 'spF', 'spQ'] : ['spH', 'spN', 'spD', 'spF', 'spQ']
  for (const id of order) {
    if (!m[id]) continue
    const [seq, win] = MOTIONS[id]
    if (motion(s, f, seq, win)) {
      consume(f, 'sp')
      return m[id]
    }
  }
  return null // 커맨드가 아직 안 끝났으면 버튼 기억(몇 프레임)이 남아 있어 조금 늦게 끝내도 나간다
}

function hurtbox(f) {
  const w = 26 * sz(f)
  const h = (f.crouching && !f.airborne ? 104 : 168) * sz(f)
  return [f.x - w, f.x + w, f.y - h, f.y]
}
function moveBox(f, box) {
  const a = f.x + f.facing * box[0] * sz(f)
  const b = f.x + f.facing * box[1] * sz(f)
  return [Math.min(a, b), Math.max(a, b), f.y + box[2] * sz(f), f.y + box[3] * sz(f)]
}
const overlap = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2]

function startMove(s, f, mv) {
  f.state = 'attack'
  f.move = mv
  f.mt = 0
  f.hitCount = 0
  f.connected = false
  f.armor = mv.armor || 0
  f.crouching = !!mv.crouch
  if (!f.airborne) f.vx = 0
  if (mv.invul) f.invul = Math.max(f.invul, mv.invul)
  if (mv.id === 'super') {
    f.meter = 0
    s.freeze = 40
    s.freezeBy = f.side
    ev(s, 'super', { side: f.side, name: mv.name })
  } else if (mv.special) {
    ev(s, 'special', { side: f.side, name: mv.name, id: mv.id })
    // 어떤 필살기가 나갔는지 머리 위에 잠깐 (커맨드 연습에 도움)
    if (mv.id !== 'ctr') s.fx.push({ type: 'text', text: mv.name, x: f.x, y: f.y - 215 * sz(f), t: 0, dur: 38, col: f.ch.look.accent || '#ffe9a8', small: true })
  }
  else ev(s, 'swing', { side: f.side, heavy: !!mv.heavy })
}

function canAct(f) {
  return NEUTRAL.includes(f.state)
}

function pressed(f, k) {
  return f.buf[k] > 0
}
function consume(f, ...ks) {
  for (const k of ks) f.buf[k] = 0
}

function faceOpp(f, o) {
  if (Math.abs(o.x - f.x) > 2) f.facing = o.x > f.x ? 1 : -1
}

function inThrowRange(f, o, range) {
  return Math.abs(o.x - f.x) <= range * sz(f) && !o.airborne && o.invul <= 0 && !['kd', 'getup', 'ko', 'hit', 'block'].includes(o.state)
}

// ---------------------------------------------------------------- 맞히기
function spark(s, x, y, kind, big) {
  s.fx.push({ type: kind, x, y, t: 0, dur: big ? 18 : 12, big })
}

function knockDown(def, dir, vy = 8.5, vx = 3.2) {
  def.state = 'kd'
  def.airborne = true
  def.vy = -vy
  def.vx = dir * vx
  def.y = Math.min(def.y, GROUND - 1)
  def.move = null
  def.crouching = false
  def.hitstun = 0
}

function checkKO(s, att, def) {
  if (def.hp > 0) return
  def.hp = 0
  if (s.training) {
    def.hp = 1
    return
  }
  if (s.phase === 'fight') {
    knockDown(def, att.facing, 10, 4)
    def.state = 'ko'
    s.phase = 'ko'
    s.phaseT = 0
    s.koBy = att.side
    ev(s, 'ko', { side: def.side })
  }
}

// 맞으면 true
function applyHit(s, att, def, mv, isProj, at) {
  if (def.invul > 0 || ['kd', 'getup', 'ko'].includes(def.state)) return false
  // 반격 자세: 자세를 잡은 동안 몸으로 들어오는 공격(장풍·잡기 제외)을 받으면 받아친다
  const dm = def.move
  if (def.state === 'attack' && dm && dm.counter && def.mt > dm.startup && def.mt <= dm.startup + dm.active && !isProj && mv.height !== 'grab' && mv.height !== 'quake' && def.ch.moves.ctr) {
    def.invul = 26
    faceOpp(def, att)
    s.hitstop = Math.max(s.hitstop, 12)
    s.fx.push({ type: 'text', text: '반격!', x: def.x, y: def.y - 210 * sz(def), t: 0, dur: 45, col: '#7ad8ff' })
    spark(s, at.x, at.y, 'block', true)
    ev(s, 'counter', { side: def.side })
    startMove(s, def, def.ch.moves.ctr)
    return true
  }
  const last = mv.hits ? att.hitCount + 1 >= mv.hits : true
  const special = !!(mv.special || isProj)
  // 막기: 서 있거나 앉아 있을 때 상대 반대쪽 방향을 누르고 있으면
  const canBlock = ['idle', 'walk', 'crouch', 'block', 'land'].includes(def.state) && !def.airborne && def.backHeld
  if (canBlock && mv.height !== 'grab' && mv.height !== 'quake') {
    const low = !!def.inp.down
    const ok = mv.height === 'mid' || (mv.height === 'low' && low) || (mv.height === 'high' && !low)
    if (ok) {
      def.state = 'block'
      def.crouching = low
      def.blockstun = mv.blockstun || 10
      def.move = null
      const chip = special ? Math.round(mv.dmg * att.ch.dmgMul * att.dmgScale * 0.12) : 0
      if (chip) def.hp = Math.max(1, def.hp - chip)
      def.vx = att.facing * (mv.push || 4) * 0.9
      if (def.x < WALL_L + 24 || def.x > WALL_R - 24) att.vx = -att.facing * (mv.push || 4) * 0.8
      att.meter = Math.min(100, att.meter + 3)
      def.meter = Math.min(100, def.meter + 4)
      s.hitstop = Math.max(s.hitstop, 5)
      spark(s, at.x, at.y, 'block', false)
      ev(s, 'block', { side: def.side })
      return true
    }
  }
  // 버티기(아머): 돌진 중 한 번은 맞아도 밀고 들어간다
  if (def.state === 'attack' && def.armor > 0 && def.move && def.mt <= def.move.startup + def.move.active && mv.height !== 'grab') {
    def.armor--
    const d = Math.round(mv.dmg * att.ch.dmgMul * att.dmgScale * 0.6)
    def.hp = Math.max(0, def.hp - d)
    def.flash = 10
    s.hitstop = Math.max(s.hitstop, 6)
    spark(s, at.x, at.y, 'armor', false)
    ev(s, 'armor', { side: def.side })
    checkKO(s, att, def)
    return true
  }
  // 맞음. 상대가 기술을 내려는 순간(시작 프레임)에 맞히면 카운터: 피해·경직 증가
  const counter = def.state === 'attack' && def.move && def.mt <= def.move.startup && !mv.hits
  const juggle = def.state === 'hit'
  if (juggle) att.combo++
  else {
    att.combo = 1
    att.comboDmg = 0
  }
  const scale = Math.max(0.35, 1 - 0.1 * (att.combo - 1))
  const dmg = Math.max(1, Math.round(mv.dmg * att.ch.dmgMul * att.dmgScale * scale * (counter ? 1.25 : 1)))
  if (counter) {
    s.fx.push({ type: 'text', text: 'COUNTER!', x: def.x, y: def.y - 200 * sz(def), t: 0, dur: 45, col: '#ff6a3a' })
    ev(s, 'counter', { side: att.side })
  }
  if (!s.firstHit && !s.training) {
    s.firstHit = true
    s.fx.push({ type: 'text', text: '선제공격!', x: att.x, y: att.y - 240 * sz(att), t: 0, dur: 55, col: '#ffd23f' })
    ev(s, 'first', { side: att.side })
  }
  def.hp = Math.max(0, def.hp - dmg)
  // 기절 게이지: 많이 맞으면 쌓인다 (기절 중 맞은 콤보 동안은 안 쌓임)
  if (def.state === 'dizzy') {
    def.stunLock = true
    def.dizzyT = 0
  }
  if (!def.stunLock && !s.training) {
    def.stun = Math.min(100, def.stun + dmg * 0.18 * (counter ? 1.5 : 1))
    if (def.stun >= 100) def.dizzyPending = true
  }
  def.stunT = 0
  att.comboDmg += dmg
  att.comboShow = 90
  if (mv.id !== 'super') att.meter = Math.min(100, att.meter + dmg * 0.08)
  def.meter = Math.min(100, def.meter + dmg * 0.05)
  att.connected = true
  def.flash = 6
  const kd = mv.kd || (mv.kdLast && last) || def.airborne
  if (kd) knockDown(def, att.facing)
  else {
    def.state = 'hit'
    def.hitstun = (mv.hitstun || 14) + (counter ? 6 : 0)
    def.vx = att.facing * (mv.push || 5)
    def.move = null
  }
  if (def.x < WALL_L + 24 || def.x > WALL_R - 24) att.vx = -att.facing * (mv.push || 5) * 0.9
  const heavy = !!(mv.heavy || mv.special)
  s.hitstop = Math.max(s.hitstop, mv.hits ? 4 : heavy ? 10 : 7)
  s.shake = Math.max(s.shake, heavy ? 7 : 3)
  spark(s, at.x, at.y, 'hit', heavy)
  ev(s, 'hit', { side: def.side, heavy, dmg, combo: att.combo })
  checkKO(s, att, def)
  return true
}

function doGrab(s, f, o, mv) {
  if (!inThrowRange(f, o, mv.range || 80)) {
    ev(s, 'whiff', { side: f.side })
    return
  }
  // 잡기 풀기: 보통 잡기는 잡히는 순간 맞춰 잡기(I 또는 J+K)를 누르면 풀린다. 필살 잡기는 못 푼다
  const techIn = o.buf.gr > 0 || (o.buf.lp > 0 && o.buf.hp > 0) || (o.state === 'attack' && o.move && o.move.id === 'throw' && o.mt <= o.move.startup + o.move.active)
  if (mv.id === 'throw' && techIn && ['idle', 'walk', 'crouch', 'land', 'attack'].includes(o.state)) {
    consume(o, 'gr', 'lp', 'hp')
    for (const [p, dir] of [[f, -f.facing], [o, f.facing]]) {
      p.state = 'block'
      p.blockstun = 16
      p.move = null
      p.crouching = false
      p.vx = dir * 7
    }
    s.hitstop = Math.max(s.hitstop, 8)
    spark(s, (f.x + o.x) / 2, f.y - 100, 'clash', true)
    s.fx.push({ type: 'text', text: '잡기 풀기!', x: (f.x + o.x) / 2, y: f.y - 220, t: 0, dur: 45, col: '#9af0ff' })
    ev(s, 'tech', { side: o.side })
    return
  }
  const dmg = Math.round(mv.dmg * f.ch.dmgMul * f.dmgScale)
  o.hp = Math.max(0, o.hp - dmg)
  f.connected = true
  f.meter = Math.min(100, f.meter + 10)
  // 상대를 등 뒤로 넘기거나(일반 잡기) 그 자리에 메친다(커맨드 잡기)
  knockDown(o, f.facing, mv.id === 'throw' ? 9 : 11, mv.id === 'throw' ? 4.5 : 1.5)
  s.hitstop = 10
  s.shake = 10
  spark(s, o.x, o.y - 80, 'hit', true)
  ev(s, 'throw', { side: o.side, dmg })
  f.comboShow = 90
  f.combo = 1
  f.comboDmg = dmg
  checkKO(s, f, o)
}

// ---------------------------------------------------------------- 한 사람의 1프레임
function physicsAir(f) {
  f.vy += GRAV
  f.y += f.vy
  f.x += f.vx
  if (f.y >= GROUND) {
    f.y = GROUND
    f.vy = 0
    f.airborne = false
    return true // 착지
  }
  return false
}

function friction(f) {
  f.x += f.vx
  f.vx *= 0.82
  if (Math.abs(f.vx) < 0.05) f.vx = 0
}

function updateFighter(s, f, o) {
  const inp = f.inp
  const fwd = f.facing > 0 ? inp.right : inp.left
  const back = f.facing > 0 ? inp.left : inp.right
  f.backHeld = !!back
  if (f.invul > 0) f.invul--
  if (f.flash > 0) f.flash--
  if (f.comboShow > 0) f.comboShow--
  f.t++
  if (++f.stunT > 120 && f.stun > 0) f.stun = Math.max(0, f.stun - 0.25)

  switch (f.state) {
    case 'hit':
      if (f.airborne) physicsAir(f)
      else friction(f)
      if (--f.hitstun <= 0) {
        f.state = f.crouching ? 'crouch' : 'idle'
        o.combo = 0
        if (f.dizzyPending && !f.airborne) enterDizzy(s, f)
        else f.stunLock = false
      }
      return
    case 'dizzy':
      // 기절: 막을 수도 움직일 수도 없다. 버튼을 연타하면 빨리 깬다
      friction(f)
      if (--f.dizzyT <= 0) {
        f.state = 'idle'
        f.stunLock = false
      }
      return
    case 'block':
      friction(f)
      if (--f.blockstun <= 0) f.state = f.crouching ? 'crouch' : 'idle'
      return
    case 'kd':
    case 'ko':
      if (f.airborne) {
        if (physicsAir(f)) {
          f.kdT = f.state === 'ko' ? 9999 : 40
          f.vx = 0
          s.shake = Math.max(s.shake, 4)
          s.fx.push({ type: 'dust', x: f.x, y: GROUND, t: 0, dur: 20 })
          ev(s, 'land', { heavy: true })
        }
        f.x = Math.max(WALL_L, Math.min(WALL_R, f.x))
      } else if (f.state === 'kd' && --f.kdT <= 0) {
        f.state = 'getup'
        f.t = 0
        f.invul = 18
        o.combo = 0
      }
      return
    case 'getup':
      if (f.t >= 16) {
        f.state = 'idle'
        if (f.dizzyPending) enterDizzy(s, f)
        else f.stunLock = false
      }
      return
    case 'dash': {
      // 앞으로 빠르게 달려든다. 중간부터는 공격으로 끊을 수 있다
      const k = Math.max(0, 1 - f.t / 16)
      f.x += f.facing * (f.ch.walk * 2.7 + 2) * k
      if (f.t >= 6 && (pressed(f, 'lp') || pressed(f, 'hp') || pressed(f, 'sp'))) {
        f.state = 'idle'
        break
      }
      if (f.t >= 16) f.state = 'idle'
      return
    }
    case 'backstep': {
      // 뒤로 훌쩍 물러난다. 처음 몇 프레임은 무적
      const k = Math.max(0, 1 - f.t / 18)
      f.x -= f.facing * (f.ch.back * 2.8 + 2) * k
      if (f.t >= 18) f.state = 'idle'
      return
    }
    case 'win':
      return
    case 'attack':
      updateAttack(s, f, o)
      return
    case 'jump':
      if (!f.airAttacked && (pressed(f, 'lp') || pressed(f, 'hp'))) {
        const mv = pressed(f, 'hp') ? f.ch.moves.jhp : f.ch.moves.jlp
        consume(f, 'lp', 'hp')
        f.airAttacked = true
        startMove(s, f, mv)
        return
      }
      if (physicsAir(f)) land(s, f)
      return
  }

  // 땅 위 중립 상태
  if (f.state === 'land' && --f.lag > 0) return
  if (s.phase !== 'fight') {
    f.state = 'idle'
    return
  }
  const m = f.ch.moves
  const sp = specialFor(s, f)
  if (sp) return startMove(s, f, sp)
  // 잡기 버튼: 가까우면 잡아 던지고, 멀면 헛손질(빈틈)
  if (pressed(f, 'gr')) {
    consume(f, 'gr', 'lp', 'hp')
    return startMove(s, f, m.throw)
  }
  if (pressed(f, 'lp') && pressed(f, 'hp') && inThrowRange(f, o, m.throw.range)) {
    consume(f, 'lp', 'hp')
    return startMove(s, f, m.throw)
  }
  if (pressed(f, 'hp')) {
    consume(f, 'hp', 'lp')
    return startMove(s, f, inp.down ? m.chp : m.shp)
  }
  if (pressed(f, 'lp') && f.buf.lp <= BUF - 2) {
    // 강 공격과 동시에 눌렀는지(잡기) 2프레임 기다려 본다
    consume(f, 'lp')
    return startMove(s, f, inp.down ? m.clp : m.slp)
  }
  if (inp.up) {
    f.state = 'jump'
    f.airborne = true
    f.airAttacked = false
    f.crouching = false
    f.vy = -f.ch.jumpV
    f.vx = (fwd ? f.ch.jumpX : back ? -f.ch.jumpX : 0) * f.facing
    ev(s, 'jump', { side: f.side })
    return
  }
  if (f.buf.dashF > 0 && fwd) {
    consume(f, 'dashF')
    f.state = 'dash'
    f.t = 0
    f.crouching = false
    s.fx.push({ type: 'dust', x: f.x - f.facing * 20, y: GROUND, t: 0, dur: 14 })
    ev(s, 'dash', { side: f.side })
    return
  }
  if (f.buf.dashB > 0 && back) {
    consume(f, 'dashB')
    f.state = 'backstep'
    f.t = 0
    f.invul = Math.max(f.invul, 8)
    f.crouching = false
    ev(s, 'dash', { side: f.side })
    return
  }
  if (inp.down) {
    f.state = 'crouch'
    f.crouching = true
    return
  }
  f.crouching = false
  if (fwd) {
    f.state = 'walk'
    f.walkDir = 1
    f.x += f.ch.walk * f.facing
  } else if (back) {
    f.state = 'walk'
    f.walkDir = -1
    f.x -= f.ch.back * f.facing
  } else f.state = 'idle'
}

function enterDizzy(s, f) {
  f.dizzyPending = false
  f.stun = 0
  f.state = 'dizzy'
  f.dizzyT = 120
  f.crouching = false
  f.move = null
  s.fx.push({ type: 'text', text: '기절!', x: f.x, y: f.y - 220 * sz(f), t: 0, dur: 50, col: '#ffd23f' })
  ev(s, 'dizzy', { side: f.side })
}

function land(s, f) {
  f.state = 'land'
  f.lag = 4
  f.vx = 0
  f.move = null
  s.fx.push({ type: 'dust', x: f.x, y: GROUND, t: 0, dur: 14 })
  ev(s, 'land', { heavy: false })
}

function updateAttack(s, f, o) {
  const mv = f.move
  f.mt++
  const t = f.mt
  const total = mv.startup + mv.active + mv.recovery
  // 기술마다 움직임
  if (mv.rise && t === mv.startup) {
    f.airborne = true
    f.vy = mv.rise.vy
    f.vx = mv.rise.vx * f.facing
  }
  if (mv.moveVx && t <= mv.startup + mv.active && !f.airborne) {
    const slow = f.connected && !mv.ghost ? 0.35 : 1
    f.x += mv.moveVx * f.facing * slow
  }
  if (mv.teleport && t === mv.startup && Math.abs(o.x - f.x) < 560) {
    const side = o.x > f.x ? 1 : -1
    let nx = o.x + side * 64 * sz(f)
    if (nx < WALL_L + 10 || nx > WALL_R - 10) nx = o.x - side * 64 * sz(f)
    s.fx.push({ type: 'smoke', x: f.x, y: f.y - 80, t: 0, dur: 18 })
    f.x = nx
    faceOpp(f, o)
    s.fx.push({ type: 'smoke', x: f.x, y: f.y - 80, t: 0, dur: 18 })
    ev(s, 'teleport', { side: f.side })
  }
  if (mv.proj && t === mv.startup) {
    if (!s.proj.some((p) => p.owner === f.side)) {
      const p = mv.proj
      s.proj.push({ owner: f.side, kind: p.kind, x: f.x + f.facing * 56 * sz(f), y: f.y + p.y * sz(f), vx: p.vx * f.facing, w: p.w, h: p.h, life: p.life, mv: { dmg: p.dmg, hitstun: p.hitstun, blockstun: p.blockstun, push: 4, height: 'mid', special: true }, t: 0 })
      ev(s, 'proj', { side: f.side, kind: p.kind })
    }
  }
  if (mv.type === 'grab' && t === mv.startup) doGrab(s, f, o, mv)
  if (mv.quake && t === mv.startup) {
    s.shake = 16
    s.fx.push({ type: 'quake', x: f.x, y: GROUND, t: 0, dur: 30 })
    ev(s, 'quake', { side: f.side })
    if (!o.airborne && o.invul <= 0 && !['kd', 'getup', 'ko'].includes(o.state)) applyHit(s, f, o, { ...mv, kd: true, heavy: true }, false, { x: o.x, y: GROUND - 40 })
  }
  // 공중 이동
  if (f.airborne) {
    if (physicsAir(f)) {
      if (mv.air) return land(s, f)
      if (t >= total || t > mv.startup + mv.active) {
        land(s, f)
        f.lag = 10
        return
      }
    }
  }
  // 콤보 캔슬: 맞혔을 때 약·강 공격을 필살기(또는 초필살기)로 끊고 이어 쓴다
  if (mv.cancel && f.connected && t > mv.startup && !f.airborne) {
    const m = f.ch.moves
    const sp = specialFor(s, f)
    if (sp) return startMove(s, f, sp)
    if (!mv.heavy && pressed(f, 'hp')) {
      consume(f, 'hp')
      return startMove(s, f, f.inp.down ? m.chp : m.shp)
    }
  }
  if (t >= total) {
    f.move = null
    if (f.airborne) f.state = 'jump'
    else f.state = mv.crouch ? 'crouch' : 'idle'
  }
}

// 지금 이 프레임에 맞힐 수 있는 공격 판정
function activeBox(f) {
  const mv = f.move
  if (!mv || !mv.box || f.state !== 'attack') return null
  const t = f.mt
  if (t <= mv.startup || t > mv.startup + mv.active) return null
  if (mv.hits) {
    const idx = Math.floor((t - mv.startup - 1) / mv.interval)
    if (idx >= mv.hits || f.hitCount > idx) return null
    return { box: moveBox(f, mv.box), idx }
  }
  if (f.hitCount > 0) return null
  return { box: moveBox(f, mv.box), idx: 0 }
}

function collide(s) {
  const [a, b] = s.f
  const hits = []
  for (const [att, def] of [[a, b], [b, a]]) {
    const ab = activeBox(att)
    if (!ab) continue
    const hb = hurtbox(def)
    if (overlap(ab.box, hb)) hits.push({ att, def, ab, hb, mv: att.move })
  }
  // 서로 동시에 맞히면 둘 다 맞는다
  for (const { att, def, ab, hb, mv } of hits) {
    const at = { x: (Math.max(ab.box[0], hb[0]) + Math.min(ab.box[1], hb[1])) / 2, y: (Math.max(ab.box[2], hb[2]) + Math.min(ab.box[3], hb[3])) / 2 }
    if (applyHit(s, att, def, mv, false, at) || def.invul > 0) att.hitCount = ab.idx + 1
  }
}

function updateProjectiles(s) {
  for (const p of s.proj) {
    p.x += p.vx
    p.life--
    p.t++
    if (p.x < -60 || p.x > W + 60) p.life = 0
  }
  // 장풍끼리 부딪히면 둘 다 사라진다
  for (const p of s.proj) {
    for (const q of s.proj) {
      if (p === q || p.owner === q.owner || p.life <= 0 || q.life <= 0) continue
      if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 && Math.abs(p.y - q.y) < (p.h + q.h) / 2) {
        p.life = 0
        q.life = 0
        spark(s, (p.x + q.x) / 2, p.y, 'clash', true)
        ev(s, 'clash')
      }
    }
  }
  for (const p of s.proj) {
    if (p.life <= 0) continue
    const def = s.f[1 - p.owner]
    const att = s.f[p.owner]
    const box = [p.x - p.w / 2, p.x + p.w / 2, p.y - p.h / 2, p.y + p.h / 2]
    if (overlap(box, hurtbox(def)) && def.invul <= 0 && !['kd', 'getup', 'ko'].includes(def.state)) {
      const saveFacing = att.facing
      att.facing = p.vx > 0 ? 1 : -1 // 밀려나는 방향은 장풍 방향
      applyHit(s, att, def, p.mv, true, { x: p.x, y: p.y })
      att.facing = saveFacing
      p.life = 0
    }
  }
  s.proj = s.proj.filter((p) => p.life > 0)
}

function separate(s) {
  const [a, b] = s.f
  const ghost = (f) => f.state === 'attack' && f.move && f.move.ghost && f.mt <= f.move.startup + f.move.active
  for (const f of s.f) f.x = Math.max(WALL_L, Math.min(WALL_R, f.x))
  if (ghost(a) || ghost(b) || a.state === 'ko' || b.state === 'ko') return
  const wa = 24 * sz(a)
  const wb = 24 * sz(b)
  const dx = b.x - a.x
  if (Math.abs(dx) >= wa + wb || Math.abs(a.y - b.y) > 120) return
  const push = (wa + wb - Math.abs(dx)) / 2
  const dir = dx === 0 ? (a.facing > 0 ? 1 : -1) : Math.sign(dx)
  a.x -= dir * push
  b.x += dir * push
  // 벽에 붙었으면 다른 쪽이 밀린다
  if (a.x < WALL_L) {
    b.x += WALL_L - a.x
    a.x = WALL_L
  }
  if (b.x < WALL_L) {
    a.x += WALL_L - b.x
    b.x = WALL_L
  }
  if (a.x > WALL_R) {
    b.x -= a.x - WALL_R
    a.x = WALL_R
  }
  if (b.x > WALL_R) {
    a.x -= b.x - WALL_R
    b.x = WALL_R
  }
}

// ---------------------------------------------------------------- 라운드
function resetRound(s) {
  const [a, b] = s.f
  for (const f of s.f) {
    const meter = f.meter
    const alt = f.alt
    Object.assign(f, makeFighter(f.ch.id, f.side, s.mods[f.side]), { meter, alt })
  }
  a.x = 330
  b.x = 630
  s.proj = []
  s.timer = ROUND_TIME * 60
  s.phase = 'intro'
  s.phaseT = 0
  s.firstHit = false
  s.perfect = false
  s.koBy = -1
  s.timeOver = false
}

function endRound(s, winner) {
  s.roundWinner = winner
  if (winner >= 0) s.wins[winner]++
  s.perfect = winner >= 0 && s.f[winner].hp >= s.f[winner].maxHp
  s.phase = 'roundEnd'
  s.phaseT = 0
  if (winner >= 0) {
    const w = s.f[winner]
    if (!['kd', 'ko'].includes(w.state)) {
      w.state = 'win'
      w.move = null
    }
  }
  ev(s, 'roundEnd', { winner })
}

function updatePhase(s) {
  s.phaseT++
  if (s.phase === 'intro') {
    if (s.phaseT === 1) ev(s, 'round', { round: s.round })
    if (s.phaseT === 75) ev(s, 'fight')
    if (s.phaseT >= 95) {
      s.phase = 'fight'
      s.phaseT = 0
    }
  } else if (s.phase === 'fight' && !s.training) {
    if (--s.timer <= 0) {
      s.timer = 0
      s.timeOver = true
      const [a, b] = s.f
      const ra = a.hp / a.maxHp
      const rb = b.hp / b.maxHp
      ev(s, 'timeover')
      endRound(s, ra === rb ? -1 : ra > rb ? 0 : 1)
    }
  } else if (s.phase === 'ko') {
    if (s.phaseT >= 110) endRound(s, s.koBy)
  } else if (s.phase === 'roundEnd') {
    if (s.phaseT >= 120) {
      const w = s.wins.findIndex((n) => n >= s.winsNeeded)
      if (w >= 0) {
        s.phase = 'matchEnd'
        s.phaseT = 0
        s.winner = w
        ev(s, 'matchEnd', { winner: w })
      } else {
        s.round++
        resetRound(s)
      }
    }
  }
}

// 연습 모드: 콤보가 끝나면 체력·게이지가 다시 찬다
function trainingRefill(s) {
  for (const f of s.f) {
    const o = s.f[1 - f.side]
    if (NEUTRAL.includes(f.state) && o.combo === 0) {
      f.hp = Math.min(f.maxHp, f.hp + 12)
    }
    if (f.side === 0) f.meter = Math.min(100, f.meter + 0.5)
  }
}

// inputs: [p1, p2] 각 { left, right, up, down, lp, hp, sp, su, gr(잡기), cmd(기술 id를 바로: 컴퓨터용) }
export function step(s, inputs) {
  s.frame++
  s.events = []
  for (const e of s.fx) e.t++
  if (s.fx.length && s.fx.some((e) => e.t > e.dur)) s.fx = s.fx.filter((e) => e.t <= e.dur)
  if (s.shake > 0) s.shake *= 0.85
  if (s.shake < 0.3) s.shake = 0
  // 버튼은 '누른 순간'을 기억해 둔다 (멈춤 중에 눌러도 놓치지 않게)
  s.f.forEach((f, i) => {
    const inp = inputs[i] || {}
    for (const k of ['lp', 'hp', 'sp', 'su', 'gr']) if (inp[k] && !f.prev[k]) f.buf[k] = BUF
    // 기절 중 버튼·방향 연타로 빨리 깨기
    if (f.state === 'dizzy') for (const k of ['lp', 'hp', 'sp', 'su', 'gr', 'left', 'right', 'up', 'down']) if (inp[k] && !f.prev[k]) f.dizzyT -= 5
    if (inp.cmd && inp.cmd !== f.prev.cmd) {
      f.cmdId = inp.cmd
      f.buf.cmd = BUF
    }
    const nd = numDir(inp, f.facing)
    if (!f.hist.length || f.hist[f.hist.length - 1].d !== nd) {
      f.hist.push({ d: nd, fr: s.frame })
      if (f.hist.length > 24) f.hist.shift()
    }
    for (const d of ['left', 'right']) {
      // 아래를 누른 채 들어온 방향(→↓↘ 같은 커맨드)은 대시로 치지 않는다
      if (inp[d] && !f.prev[d] && !inp.down && !inp.up) {
        if (s.frame - f.taps[d] <= 14) {
          const fwdKey = f.facing > 0 ? 'right' : 'left'
          f.buf[d === fwdKey ? 'dashF' : 'dashB'] = 6
        }
        f.taps[d] = s.frame
      }
    }
    f.prev = { ...inp }
    f.inp = inp
  })
  if (s.phase === 'matchEnd') return
  if (s.freeze > 0) {
    s.freeze--
    return
  }
  if (s.hitstop > 0) {
    s.hitstop--
    return
  }
  // KO 직후에는 천천히 (슬로 모션)
  if (s.phase === 'ko' && s.phaseT < 50 && s.frame % 2) {
    s.phaseT++
    return
  }
  for (const f of s.f) for (const k of ['lp', 'hp', 'sp', 'su', 'gr', 'cmd', 'dashF', 'dashB']) if (f.buf[k] > 0) f.buf[k]--
  const [a, b] = s.f
  updateFighter(s, a, b)
  updateFighter(s, b, a)
  collide(s)
  updateProjectiles(s)
  separate(s)
  for (const f of s.f) {
    const o = s.f[1 - f.side]
    if (NEUTRAL.includes(f.state) || (f.state === 'block' && !f.airborne)) faceOpp(f, o)
  }
  if (s.training) trainingRefill(s)
  updatePhase(s)
}
