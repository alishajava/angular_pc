// 컴퓨터 상대. 몇 프레임마다 '계획'(버튼·방향을 몇 프레임 누를지)을 세우고,
// 상대가 공격해 오면 확률적으로 막거나 대공으로 받아친다. 레벨이 높을수록 빨리·정확하게 반응한다.

export const LEVELS = {
  easy: { think: 26, block: 0.22, anti: 0.12, aggro: 0.45, special: 0.16, superUse: 0.25, combo: 0.1, react: 16 },
  normal: { think: 15, block: 0.5, anti: 0.4, aggro: 0.6, special: 0.26, superUse: 0.6, combo: 0.4, react: 10 },
  hard: { think: 8, block: 0.8, anti: 0.75, aggro: 0.68, special: 0.32, superUse: 0.9, combo: 0.75, react: 6 },
}

export function makeAI(level = 'easy', rng = Math.random) {
  return { lv: LEVELS[level] || LEVELS.easy, rng, steps: [], cur: null, curT: 0, cool: 20, reactCool: 0, mode: 'cpu' }
}

// 계획 = 단계 목록. 단계: { k: { fwd, back, up, down, lp, hp, sp, su }, f: 프레임 }
function plan(ai, ...steps) {
  ai.steps = steps
  ai.cur = null
}

const dist = (a, b) => Math.abs(a.x - b.x)

function decide(ai, me, op, s) {
  const r = ai.rng()
  const lv = ai.lv
  const d = dist(me, op)
  const m = me.ch.moves
  const hasProj = !!m.spN.proj
  const myProj = s.proj.some((p) => p.owner === me.side)
  // 상대가 기절했으면 다가가서 콤보
  if (op.state === 'dizzy') {
    if (d > 110) return plan(ai, { k: { fwd: 1 }, f: 8 })
    return plan(ai, { k: { lp: 1 }, f: 6 }, { k: {}, f: 2 }, { k: { hp: 1 }, f: 8 }, { k: { fwd: 1 }, f: 2 }, { k: { fwd: 1, sp: 1 }, f: 4 }, { k: {}, f: 10 })
  }
  if (me.meter >= 100 && d < 230 && r < lv.superUse) return plan(ai, { k: { su: 1 }, f: 4 })
  if (d > 330) {
    if (hasProj && !myProj && r < lv.special + 0.15) return plan(ai, { k: { sp: 1 }, f: 6 })
    if (r < 0.55) return plan(ai, { k: { fwd: 1 }, f: 14 + Math.floor(ai.rng() * 16) })
    if (r < 0.7) return plan(ai, { k: { up: 1, fwd: 1 }, f: 3 }, { k: {}, f: 10 }, { k: { hp: 1 }, f: 2 }, { k: {}, f: 20 })
    if (r < 0.78 && m.spF.teleport) return plan(ai, { k: { fwd: 1, sp: 1 }, f: 4 })
    if (r < 0.84 && m.spQ && m.spQ.teleport) return plan(ai, { k: { back: 1, down: 1, sp: 1 }, f: 4 }, { k: {}, f: 8 }, { k: { hp: 1 }, f: 6 })
    return plan(ai, { k: {}, f: 12 })
  }
  if (d > 150) {
    if (r < lv.special * 0.6) return plan(ai, { k: { fwd: 1, sp: 1 }, f: 4 })
    if (hasProj && !myProj && r < lv.special + 0.12) return plan(ai, { k: { sp: 1 }, f: 6 })
    if (r < lv.aggro) return plan(ai, { k: { fwd: 1 }, f: 10 + Math.floor(ai.rng() * 12) })
    if (r < lv.aggro + 0.12) return plan(ai, { k: { up: 1, fwd: 1 }, f: 3 }, { k: {}, f: 12 }, { k: { hp: 1 }, f: 2 }, { k: {}, f: 18 })
    return plan(ai, { k: { back: 1 }, f: 10 })
  }
  // 가까이
  if (d < 80 && r < 0.1) return plan(ai, { k: { gr: 1 }, f: 4 })
  // 새 필살기: 하단 미끄럼·중단 내려찍기·커맨드 잡기·땅 울리기 (간편 입력: 뒤+L, 뒤아래+L)
  if (m.spH && r > 0.9 && r < 0.9 + lv.special * 0.35) {
    if (m.spH.type !== 'grab' || d < 100) return plan(ai, { k: { back: 1, sp: 1 }, f: 4 })
  }
  if (m.spQ && m.spQ.quake && d < 260 && r > 0.97) return plan(ai, { k: { back: 1, down: 1, sp: 1 }, f: 4 })
  if (m.spN.type === 'grab' && d < 105 && r < 0.18) return plan(ai, { k: { sp: 1 }, f: 4 })
  if (r < lv.combo * 0.5) {
    // 콤보: 약 → 강 → 필살기
    return plan(ai, { k: { lp: 1 }, f: 6 }, { k: {}, f: 2 }, { k: { hp: 1 }, f: 8 }, { k: { fwd: 1 }, f: 2 }, { k: { fwd: 1, sp: 1 }, f: 4 }, { k: {}, f: 10 })
  }
  if (r < 0.35) return plan(ai, { k: { lp: 1 }, f: 6 }, { k: {}, f: 3 }, { k: { lp: 1 }, f: 6 })
  if (r < 0.48) return plan(ai, { k: { down: 1, lp: 1 }, f: 8 })
  if (r < 0.6) return plan(ai, { k: { hp: 1 }, f: 10 })
  if (r < 0.7) return plan(ai, { k: { down: 1, hp: 1 }, f: 12 })
  if (r < 0.7 + lv.special * 0.5) return plan(ai, { k: { fwd: 1, sp: 1 }, f: 4 })
  if (r < 0.88) return plan(ai, { k: { back: 1 }, f: 12 })
  return plan(ai, { k: { back: 1, down: 1 }, f: 14 })
}

// 상대 행동에 반응 (막기 / 대공 / 장풍 넘기)
function react(ai, me, op, s) {
  const lv = ai.lv
  const d = dist(me, op)
  const r = ai.rng()
  const mv = op.move
  // 잡히려는 순간 가끔 잡기 풀기
  if (op.state === 'attack' && mv && mv.id === 'throw' && op.mt <= mv.startup && d < 120 && r < lv.block * 0.6) return plan(ai, { k: { gr: 1 }, f: 3 })
  if (op.state === 'attack' && mv && mv.box && op.mt <= mv.startup + mv.active && d < 190) {
    // 반격 자세가 있으면 가끔 받아친다
    if (me.ch.moves.spQ && me.ch.moves.spQ.counter && op.mt < mv.startup - 2 && r > 1 - lv.anti * 0.3) return plan(ai, { k: { back: 1, down: 1, sp: 1 }, f: 4 })
    if (r < lv.block) return plan(ai, { k: { back: 1, down: mv.height === 'low' ? 1 : 0 }, f: mv.startup + mv.active - op.mt + 8 })
  }
  if (op.airborne && op.state !== 'kd' && op.state !== 'ko' && d < 190 && op.vy > -6 && (op.x - me.x) * me.facing > 0) {
    if (r < lv.anti) return plan(ai, { k: { down: 1, sp: 1 }, f: 4 })
    if (r < lv.anti + lv.block * 0.5) return plan(ai, { k: { back: 1 }, f: 18 })
  }
  const inc = s.proj.find((p) => p.owner !== me.side && Math.sign(me.x - p.x) === Math.sign(p.vx) && Math.abs(me.x - p.x) < 230)
  if (inc) {
    if (r < lv.anti * 0.7) return plan(ai, { k: { up: 1, fwd: 1 }, f: 3 }, { k: {}, f: 12 }, { k: { hp: 1 }, f: 2 }, { k: {}, f: 16 })
    if (r < lv.block + 0.1) return plan(ai, { k: { back: 1 }, f: 24 })
  }
  return false
}

// 이번 프레임 입력 { left, right, up, down, lp, hp, sp, su }
export function aiInput(ai, me, op, s) {
  const out = { left: false, right: false, up: false, down: false, lp: false, hp: false, sp: false, su: false, gr: false }
  if (s.phase !== 'fight' || ['hit', 'kd', 'ko', 'getup', 'win', 'dizzy'].includes(me.state)) {
    ai.steps = []
    ai.cur = null
    if (me.state === 'block') {
      // 막는 중엔 계속 막고 있는다
      out[me.facing > 0 ? 'left' : 'right'] = true
      out.down = !!me.crouching
    }
    return out
  }
  if (ai.mode === 'dummy') return out
  if (ai.mode === 'guard') {
    out[me.facing > 0 ? 'left' : 'right'] = true
    if (op.move && op.move.height === 'low') out.down = true
    return out
  }
  if (ai.reactCool > 0) ai.reactCool--
  const busy = me.state === 'attack' || me.airborne
  if (!busy && ai.reactCool <= 0) {
    const walking = !ai.cur || (!ai.cur.k.lp && !ai.cur.k.hp && !ai.cur.k.sp && !ai.cur.k.su && !ai.cur.k.gr)
    if (walking && react(ai, me, op, s) !== false) ai.reactCool = ai.lv.react
    else ai.reactCool = 3
  }
  if (!ai.cur && ai.steps.length) {
    ai.cur = ai.steps.shift()
    ai.curT = 0
  }
  if (!ai.cur) {
    if (--ai.cool <= 0) {
      decide(ai, me, op, s)
      ai.cool = Math.round(ai.lv.think * (0.6 + ai.rng() * 0.8))
    }
    return out
  }
  const k = ai.cur.k
  const fwdKey = me.facing > 0 ? 'right' : 'left'
  const backKey = me.facing > 0 ? 'left' : 'right'
  if (k.fwd) out[fwdKey] = true
  if (k.back) out[backKey] = true
  if (k.up && ai.curT === 0) out.up = true
  if (k.down) out.down = true
  // 버튼은 첫 프레임에만 누른다 (다음 단계에서 다시 누를 수 있게)
  if (ai.curT === 0) for (const b of ['lp', 'hp', 'sp', 'su', 'gr']) if (k[b]) out[b] = true
  if (++ai.curT >= ai.cur.f) ai.cur = null
  return out
}
