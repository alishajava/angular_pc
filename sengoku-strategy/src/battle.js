// 천하제패 — 전술 전투 규칙 (화면과 분리: DOM 없이 Node 에서 AI 대전으로 밸런스를 검증할 수 있다)
export const GRID_COLS = 8
export const GRID_ROWS = 5
export const MOVE_RANGE = { spear: 2, bow: 2, cavalry: 3 }
export const ATTACK_RANGE = { spear: 1, bow: 2, cavalry: 1 }
export const BASE_POWER = { spear: 1.0, bow: 1.0, cavalry: 1.2 }
export const COUNTER = { spear: 'cavalry', cavalry: 'bow', bow: 'spear' }
export const UNIT_NAME = { spear: '창병', bow: '궁병', cavalry: '기병' }
export const TILE = {
  plain: { def: 1, cost: 1, name: '평지' },
  forest: { def: 0.8, cost: 2, name: '숲' },
  hill: { def: 0.87, cost: 1, name: '언덕' },
  rock: { block: true, name: '바위' },
  water: { block: true, name: '강' },
}
export const K = 0.17
export const TACTICS = {
  fire: { id: 'fire', name: '화공', icon: '🔥', cost: 2, target: 'enemy', desc: '적 부대를 불태워 피해를 주고 2턴간 불이 번집니다. 숲에서는 훨씬 큰 피해! (4칸 이내)' },
  inspire: { id: 'inspire', name: '고무', icon: '📣', cost: 1, target: 'ally', desc: '아군 부대의 사기를 크게 올리고 다음 공격의 위력을 1.5배로 만듭니다.' },
  phalanx: { id: 'phalanx', name: '방진', icon: '🛡️', cost: 1, target: 'ally', desc: '다음 적 공격 때까지 받는 피해 35% 감소, 측면·후방 공격도 무효화합니다.' },
}

export const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by))
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// ---------- 전장 생성 ----------
function genTiles(terrain) {
  const t = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill('plain'))
  const spec = terrain === 'mountain' ? { rock: 3, hill: 4, forest: 2, water: 0 } : terrain === 'coast' ? { rock: 0, hill: 1, forest: 3, water: 3 } : { rock: 1, hill: 2, forest: 3, water: 0 }
  const place = (kind, n) => {
    let tries = 0
    while (n > 0 && tries++ < 100) {
      const x = 2 + Math.floor(Math.random() * 4)
      const y = Math.floor(Math.random() * GRID_ROWS)
      if (t[y][x] !== 'plain') continue
      if ((kind === 'rock' || kind === 'water') && y === 2) continue // 가운데 길은 항상 열어 둔다
      t[y][x] = kind
      n--
    }
  }
  for (const k of ['rock', 'water', 'hill', 'forest']) place(k, spec[k])
  return t
}
function buildSquads(side, troops, gx, lead) {
  const types = ['spear', 'bow', 'cavalry'].filter((x) => troops[x] > 0)
  const rows = types.length <= 1 ? [2] : types.length === 2 ? [1, 3] : [1, 2, 3]
  return types.map((type, i) => ({ id: `${side}_${type}`, side, type, count: troops[type], max: troops[type], gx, gy: rows[i], acted: false, moved: false, morale: clamp(72 + lead / 4, 70, 100), movedDist: 0, buff: null, brace: false, burn: null, fled: false }))
}
export function createBattle({ fromId, toId, attackerOwner, defenderOwner, attackerTroops, defenderTroops, terrain, leadAtt, leadDef, regionMult, maxTurns = 8 }) {
  const b = {
    fromId, toId, attackerOwner, defenderOwner, turn: 1, maxTurns, side: 'player', tiles: genTiles(terrain), terrain,
    lead: { attacker: leadAtt, defender: leadDef }, regionMult, tp: { attacker: 2, defender: 2 }, tacticUsed: { attacker: false, defender: false },
    squads: [], selectedSquadId: null, mode: 'select', reachTiles: [], attackableIds: [], tactic: null, resolved: false, outcome: null,
    stats: { lost: { attacker: 0, defender: 0 }, routed: { attacker: 0, defender: 0 } },
  }
  b.squads = [...buildSquads('attacker', attackerTroops, 0, leadAtt), ...buildSquads('defender', defenderTroops, GRID_COLS - 1, leadDef)]
  return b
}

// ---------- 조회 ----------
export const isActive = (s) => s.count > 0 && !s.fled
export const squadAt = (b, x, y) => b.squads.find((s) => isActive(s) && s.gx === x && s.gy === y)
export const sideSquads = (b, side) => b.squads.filter((s) => s.side === side && isActive(s))
export const otherSide = (side) => (side === 'attacker' ? 'defender' : 'attacker')
export const tileAt = (b, x, y) => TILE[b.tiles[y][x]]
export const tileKind = (b, x, y) => b.tiles[y][x]
export function attackRange(b, s, x = s.gx, y = s.gy) { return ATTACK_RANGE[s.type] + (s.type === 'bow' && b.tiles[y][x] === 'hill' ? 1 : 0) }

// 이동 가능한 칸 (숲은 2칸 분량, 바위·강은 통과 불가, 적은 막아선다, 아군 위는 지나갈 수 있지만 멈출 수 없다)
export function reach(b, s) {
  const range = MOVE_RANGE[s.type]
  const key = (x, y) => y * GRID_COLS + x
  const best = new Map()
  const start = { x: s.gx, y: s.gy, cost: 0, steps: 0 }
  best.set(key(s.gx, s.gy), start)
  const open = [start]
  while (open.length) {
    open.sort((a, c) => a.cost - c.cost)
    const cur = open.shift()
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue
        const nx = cur.x + dx, ny = cur.y + dy
        if (nx < 0 || ny < 0 || nx >= GRID_COLS || ny >= GRID_ROWS) continue
        const tile = TILE[b.tiles[ny][nx]]
        if (tile.block) continue
        const occ = squadAt(b, nx, ny)
        if (occ && occ.side !== s.side) continue
        const cost = cur.cost + tile.cost
        if (cost > range) continue
        const prev = best.get(key(nx, ny))
        if (!prev || cost < prev.cost || (cost === prev.cost && cur.steps + 1 < prev.steps)) {
          const n = { x: nx, y: ny, cost, steps: cur.steps + 1 }
          best.set(key(nx, ny), n)
          open.push(n)
        }
      }
    }
  }
  return [...best.values()].filter((t) => { const o = squadAt(b, t.x, t.y); return !o || o === s })
}
export function targetsFrom(b, s, x, y) {
  const r = attackRange(b, s, x, y)
  return b.squads.filter((e) => e.side !== s.side && isActive(e) && cheb(x, y, e.gx, e.gy) <= r)
}

// ---------- 공격 계산 (미리보기와 실제 적용이 같은 식을 쓴다) ----------
const moraleMult = (s) => 0.6 + 0.4 * clamp(s.morale / 100, 0, 1)
export function calcAttack(b, A, D, { from = { x: A.gx, y: A.gy }, moved = 0 } = {}) {
  const mods = []
  const dist = cheb(from.x, from.y, D.gx, D.gy)
  const ranged = A.type === 'bow' && dist >= 2
  let pow = A.count * BASE_POWER[A.type] * (1 + b.lead[A.side] / 220) * moraleMult(A)
  if (A.morale < 40) mods.push('사기 저하')
  if (A.buff) { pow *= 1.5; mods.push('고무 ×1.5') }
  if (COUNTER[A.type] === D.type) { pow *= 1.35; mods.push('상성 우위') } else if (COUNTER[D.type] === A.type) { pow *= 0.85; mods.push('상성 불리') }
  if (A.side === 'defender') pow *= b.regionMult
  const face = D.side === 'attacker' ? 1 : -1
  const rel = (from.x - D.gx) * face // 양수: 정면에서, 음수: 뒤에서
  let flank = 0
  if (!D.brace) {
    if (rel < 0) { pow *= 1.3; mods.push('후방 공격!'); flank = 2 } else if (rel === 0 && from.y !== D.gy) { pow *= 1.15; mods.push('측면 공격'); flank = 1 }
  }
  let sup = 0
  for (const m of b.squads) if (m !== A && m.side === A.side && isActive(m) && cheb(from.x, from.y, m.gx, m.gy) <= 1) sup++
  if (sup) { pow *= 1 + 0.08 * Math.min(2, sup); mods.push(`지원 +${Math.min(2, sup) * 8}%`) }
  let charge = false
  let wall = false
  if (A.type === 'cavalry' && moved >= 2 && !ranged) {
    if (D.type === 'spear' && D.movedDist === 0 && !D.brace) { wall = true; mods.push('창벽에 막힘') }
    else { pow *= 1.35; charge = true; mods.push('돌격!') }
  }
  const dt = TILE[b.tiles[D.gy][D.gx]]
  if (dt.def < 1) { pow *= dt.def; mods.push(`${dt.name} 방어`) }
  if (D.brace) { pow *= 0.65; mods.push('방진') }
  const raw = pow * K
  const loss = Math.min(D.count, Math.max(1, Math.round(raw)))
  let ret = 0
  if (!ranged && loss < D.count && !charge) {
    let rp = (D.count - loss) * BASE_POWER[D.type] * (1 + b.lead[D.side] / 220) * moraleMult(D)
    if (D.side === 'defender') rp *= b.regionMult
    if (COUNTER[D.type] === A.type) rp *= 1.35
    if (wall) rp *= 1.5
    rp *= TILE[b.tiles[from.y][from.x]].def
    if (A.brace) rp *= 0.65
    ret = Math.min(A.count, Math.max(0, Math.round(rp * K * 0.55)))
  }
  return { loss, ret, ranged, charge, wall, flank, mods }
}

// 실제 적용. 반환값은 화면 효과용 이벤트
export function applyAttack(b, A, D, { from = { x: A.gx, y: A.gy }, moved = 0 } = {}) {
  const r = calcAttack(b, A, D, { from, moved })
  const events = []
  const dBefore = D.count, aBefore = A.count
  D.count -= r.loss
  A.count -= r.ret
  b.stats.lost[D.side] += r.loss
  b.stats.lost[A.side] += r.ret
  A.buff = null
  // 사기
  D.morale -= (r.loss / dBefore) * 85 + (r.flank === 2 ? 14 : r.flank === 1 ? 7 : 0) + (r.charge ? 8 : 0)
  A.morale -= (r.ret / aBefore) * 85
  A.morale = Math.min(100, A.morale + 4)
  const nearby = (S, side, rng) => b.squads.filter((m) => m !== S && m.side === side && isActive(m) && cheb(S.gx, S.gy, m.gx, m.gy) <= rng)
  if (D.count <= 0) {
    A.morale = Math.min(100, A.morale + 15)
    for (const m of nearby(D, D.side, 2)) m.morale -= 12
    for (const m of nearby(A, A.side, 2)) m.morale = Math.min(100, m.morale + 6)
    events.push({ type: 'wiped', squad: D })
  } else if (D.morale <= 0) {
    D.fled = true
    b.stats.routed[D.side]++
    A.morale = Math.min(100, A.morale + 8)
    for (const m of nearby(D, D.side, 2)) m.morale -= 8
    events.push({ type: 'routed', squad: D })
  }
  if (A.count <= 0) events.push({ type: 'wiped', squad: A })
  else if (A.morale <= 0) { A.fled = true; b.stats.routed[A.side]++; events.push({ type: 'routed', squad: A }) }
  A.acted = true
  return { ...r, events, dBefore }
}

// ---------- 전술 ----------
export function tacticTargets(b, side, id) {
  const t = TACTICS[id]
  const mine = sideSquads(b, side)
  if (t.target === 'ally') return mine
  return sideSquads(b, otherSide(side)).filter((e) => mine.some((m) => cheb(m.gx, m.gy, e.gx, e.gy) <= 4))
}
export function canUseTactic(b, side, id) {
  const t = TACTICS[id]
  return !b.resolved && !b.tacticUsed[side] && b.tp[side] >= t.cost && tacticTargets(b, side, id).length > 0
}
export function applyTactic(b, side, id, target) {
  const t = TACTICS[id]
  const events = []
  b.tp[side] -= t.cost
  b.tacticUsed[side] = true
  if (id === 'fire') {
    const forest = b.tiles[target.gy][target.gx] === 'forest'
    const hit = (s, k) => {
      const loss = Math.min(s.count, Math.max(1, Math.round((s.count * 0.12 + 3) * k)))
      s.count -= loss
      b.stats.lost[s.side] += loss
      s.morale -= 15
      s.burn = { turns: 2, pct: 0.06 }
      events.push({ type: 'fire', squad: s, loss })
      if (s.count <= 0) events.push({ type: 'wiped', squad: s })
      else if (s.morale <= 0) { s.fled = true; b.stats.routed[s.side]++; events.push({ type: 'routed', squad: s }) }
    }
    hit(target, forest ? 1.7 : 1)
    if (forest) for (const e of sideSquads(b, target.side)) if (e !== target && cheb(e.gx, e.gy, target.gx, target.gy) <= 1) hit(e, 0.6)
  } else if (id === 'inspire') {
    target.morale = Math.min(100, target.morale + 35)
    target.buff = { atk: 1.5 }
    events.push({ type: 'inspire', squad: target })
  } else if (id === 'phalanx') {
    target.brace = true
    events.push({ type: 'phalanx', squad: target })
  }
  return events
}

// ---------- 턴 진행 ----------
export function startSideTurn(b, side) {
  const events = []
  b.tp[side] = Math.min(5, b.tp[side] + 1)
  b.tacticUsed[side] = false
  for (const s of b.squads) {
    if (s.side !== side || !isActive(s)) continue
    s.acted = false
    s.moved = false
    s.movedDist = 0
    s.brace = false
    if (s.burn) {
      const loss = Math.min(s.count, Math.max(1, Math.round(s.count * s.burn.pct)))
      s.count -= loss
      b.stats.lost[side] += loss
      s.morale -= 4
      s.burn.turns--
      if (s.burn.turns <= 0) s.burn = null
      events.push({ type: 'burn', squad: s, loss })
      if (s.count <= 0) events.push({ type: 'wiped', squad: s })
    }
    // 사기는 턴마다 조금씩 회복
    if (isActive(s)) s.morale = Math.min(100, s.morale + 3)
  }
  return events
}
export function checkOutcome(b) {
  if (b.resolved) return
  const att = sideSquads(b, 'attacker').length
  const def = sideSquads(b, 'defender').length
  if (!def) { b.resolved = true; b.outcome = 'attacker' } else if (!att) { b.resolved = true; b.outcome = 'defender' }
}

// ---------- AI (적과 시뮬레이션용 자동 플레이) ----------
export function aiTactic(b, side) {
  if (b.tacticUsed[side]) return null
  const tp = b.tp[side]
  if (tp >= 2 && canUseTactic(b, side, 'fire')) {
    let best = null, bv = 12
    for (const e of tacticTargets(b, side, 'fire')) {
      const v = e.count * (b.tiles[e.gy][e.gx] === 'forest' ? 1.7 : 1) * (e.burn ? 0.5 : 1)
      if (v > bv) { bv = v; best = e }
    }
    if (best) return { id: 'fire', target: best }
  }
  if (tp >= 1 && Math.random() < 0.6) {
    const mine = sideSquads(b, side)
    const foes = sideSquads(b, otherSide(side))
    // 기병이 다가오면 창병에게 방진
    const threatened = mine.find((m) => foes.some((f) => f.type === 'cavalry' && cheb(f.gx, f.gy, m.gx, m.gy) <= 4) && m.count >= 8)
    if (threatened && canUseTactic(b, side, 'phalanx')) return { id: 'phalanx', target: threatened }
    // 교전 직전의 가장 강한 부대를 고무
    const strong = mine.filter((m) => foes.some((f) => cheb(f.gx, f.gy, m.gx, m.gy) <= MOVE_RANGE[m.type] + attackRange(b, m))).sort((a, c) => c.count - a.count)[0]
    if (strong && !strong.buff && tp >= 1 && canUseTactic(b, side, 'inspire')) return { id: 'inspire', target: strong }
  }
  return null
}
export function aiPlanSquad(b, s) {
  const opts = reach(b, s)
  const foes = sideSquads(b, otherSide(s.side))
  if (!foes.length) return { tile: { x: s.gx, y: s.gy, steps: 0 }, target: null }
  const wounded = s.count < s.max * 0.3 || s.morale < 30
  let best = null
  for (const t of opts) {
    for (const tg of targetsFrom(b, s, t.x, t.y)) {
      const r = calcAttack(b, s, tg, { from: t, moved: t.steps })
      let score = r.loss + (r.loss >= tg.count ? tg.count * 0.7 : 0) + (tg.count - r.loss < 4 ? 3 : 0) - r.ret * 1.3
      score += (1 - TILE[b.tiles[t.y][t.x]].def) * 25 // 숲·언덕 위가 유리
      score += r.flank * 2 + (r.charge ? 3 : 0)
      score -= t.steps * 0.2
      score += rnd(0, 1.5)
      if (wounded) score -= 8
      if (!best || score > best.score) best = { tile: t, target: tg, score }
    }
  }
  if (best && (best.score > -3 || !wounded)) return { tile: best.tile, target: best.target }
  // 공격할 수 없으면: 다친 부대는 후퇴, 아니면 가장 약한/가까운 적에게 접근 (유리한 지형을 선호)
  let pick = null
  for (const t of opts) {
    const dmin = Math.min(...foes.map((f) => cheb(t.x, t.y, f.gx, f.gy)))
    const dsum = foes.reduce((a, f) => a + cheb(t.x, t.y, f.gx, f.gy), 0)
    let score = wounded ? dmin * 4 + dsum : -dmin * 3 - dsum * 0.2
    score += (1 - TILE[b.tiles[t.y][t.x]].def) * 8
    // 창병은 제자리에서 창벽을 세우는 편이 유리할 때가 있다
    if (s.type === 'spear' && foes.some((f) => f.type === 'cavalry') && t.steps === 0 && dmin <= 4) score += 4
    score += rnd(0, 1)
    if (!pick || score > pick.score) pick = { tile: t, score }
  }
  return { tile: pick.tile, target: null }
}
// 시뮬레이션/테스트: 한 쪽의 한 턴을 즉시 수행
export function aiPlayTurn(b, side) {
  startSideTurn(b, side)
  const t = aiTactic(b, side)
  if (t) applyTactic(b, side, t.id, t.target)
  checkOutcome(b)
  for (const s of [...sideSquads(b, side)].sort((a, c) => c.count - a.count)) {
    if (b.resolved || !isActive(s)) continue
    const plan = aiPlanSquad(b, s)
    s.movedDist = plan.tile.steps
    s.moved = true
    s.gx = plan.tile.x
    s.gy = plan.tile.y
    const tg = plan.target && isActive(plan.target) && targetsFrom(b, s, s.gx, s.gy).includes(plan.target) ? plan.target : targetsFrom(b, s, s.gx, s.gy)[0]
    if (tg) applyAttack(b, s, tg, { moved: s.movedDist })
    s.acted = true
    checkOutcome(b)
  }
}
