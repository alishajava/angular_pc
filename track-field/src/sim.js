// 육상 경기 로직 (화면과 분리: DOM 없이 돌아가서 Node 에서 봇으로 검증할 수 있다)
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export const EVENTS = {
  sprint: { id: 'sprint', name: '100m 달리기', icon: '🏃', kind: 'race', length: 100, desc: '← → 를 번갈아 빠르게 눌러 달려요. 총소리가 나면 출발!' },
  hurdles: { id: 'hurdles', name: '110m 허들', icon: '🚧', kind: 'race', length: 110, desc: '달리다가 허들 앞에서 Space 로 뛰어넘어요. 부딪히면 크게 느려져요.' },
  longjump: { id: 'longjump', name: '멀리뛰기', icon: '🦘', kind: 'field', line: 45, desc: '달려서 선 앞에서 Space! 각도 게이지가 초록일 때 뛰면 가장 멀리 가요. 3번 도전.' },
  javelin: { id: 'javelin', name: '창던지기', icon: '🎯', kind: 'field', line: 28, desc: '달려서 선 앞에서 Space 로 던져요. 속도가 빠를수록, 각도가 알맞을수록 멀리 날아가요. 3번 도전.' },
}
export const EVENT_IDS = ['sprint', 'hurdles', 'longjump', 'javelin']

// 메달 기준: 달리기는 순위, 필드는 기록
export const MEDAL_MARKS = { longjump: [7.2, 6.2, 5.2], javelin: [72, 60, 48] }
export const FIELD_UNIT = { longjump: 'm', javelin: 'm' }

// 난이도: AI 최고 속도(m/s) 범위, 허들 실수 확률, 출발 반응(초)
export const DIFFS = [
  { name: '쉬움', vmax: [7.0, 8.3], miss: 0.35, react: [0.35, 0.6] },
  { name: '보통', vmax: [8.3, 9.4], miss: 0.2, react: [0.22, 0.4] },
  { name: '어려움', vmax: [9.8, 11.0], miss: 0.08, react: [0.15, 0.28] },
]

// ---------- 달리기 입력 모델 ----------
// 좌우를 번갈아 눌러야 속도가 붙는다. 같은 쪽을 계속 누르면 거의 늘지 않는다.
export const VMAX = 13
const GAIN = 1.0
const DECAY = 0.3
export function pressRun(r, side) {
  // r: {v, last}
  if (r.last !== side) { r.v += GAIN * (1 - r.v / VMAX); r.last = side; return true }
  r.v += GAIN * 0.12 * (1 - r.v / VMAX)
  return false
}
export function decayRun(r, dt, air = false) {
  r.v = Math.max(0, r.v - (r.v * DECAY + 0.15) * dt * (air ? 0.4 : 1))
}

// ---------- 달리기 경기 (100m / 허들) ----------
export const HURDLE_FIRST = 13.72
export const HURDLE_GAP = 9.14
export const HURDLE_COUNT = 10
const JUMP_DUR = 0.62
const JUMP_H = 1.15

export class Race {
  constructor({ event = 'sprint', diff = 0 } = {}) {
    this.ev = EVENTS[event]
    this.id = event
    this.d = DIFFS[diff] || DIFFS[0]
    this.length = this.ev.length
    this.t = 0
    this.phase = 'marks' // marks → set → run → done
    this.phaseT = 0
    this.setDur = rnd(0.9, 1.7)
    this.gunAt = null
    this.falseStart = 0 // 부정 출발 횟수 (한 번당 +0.5초)
    this.penalty = 0
    this.fx = []
    this.onEvent = null
    this.hurdles = event === 'hurdles' ? Array.from({ length: HURDLE_COUNT }, (_, i) => ({ x: HURDLE_FIRST + i * HURDLE_GAP, downs: [false, false, false, false] })) : []
    this.runners = []
    const names = ['나', '미나', '준호', '다온']
    for (let i = 0; i < 4; i++) {
      const me = i === 2
      const vmax = rnd(...this.d.vmax)
      this.runners.push({
        id: i, name: me ? names[0] : names[i < 2 ? i + 1 : i], me, lane: i,
        x: 0, v: 0, last: null, y: 0, air: 0, airT: 0, stun: 0, finished: false, finishT: 0, hits: 0, rank: 0,
        ai: me ? null : { vmax, tau: rnd(1.6, 2.4), react: rnd(...this.d.react), started: false, t0: 0, jumpedFor: -1 },
        stride: 0,
      })
    }
    this.player = this.runners[2]
    this.hurdleMiss = new Map()
  }
  emit(type, data) { if (this.onEvent) this.onEvent(type, data) }

  // 플레이어 입력
  press(side) {
    const p = this.player
    if (this.phase === 'done' || p.finished) return
    if (this.phase === 'marks' || this.phase === 'set') {
      // 부정 출발: 총소리 전에 누름
      if (this.phase === 'set' && !p.falsePressedAt) { p.falsePressedAt = this.t }
      this.falseStart++
      this.penalty += 0.5
      p.stun = 0.4
      this.emit('false', null)
      return
    }
    if (p.stun > 0) return
    const ok = pressRun(p, side)
    if (ok) { p.stride += 1; this.emit('step', p) }
  }
  jump() {
    const p = this.player
    if (this.phase !== 'run' || p.air > 0 || p.stun > 0 || p.finished) return
    this.startJump(p)
  }
  startJump(r) { r.air = JUMP_DUR; r.airT = 0; this.emit('jump', r) }
  height(r) { if (r.air <= 0) return 0; const s = 1 - r.air / JUMP_DUR; return 4 * JUMP_H * s * (1 - s) }

  update(dt) {
    this.t += dt
    this.phaseT += dt
    for (const f of this.fx) f.t += dt
    this.fx = this.fx.filter((f) => f.t < f.max)
    if (this.phase === 'marks' && this.phaseT > 1.6) { this.phase = 'set'; this.phaseT = 0; this.emit('set', null) }
    else if (this.phase === 'set' && this.phaseT > this.setDur) { this.phase = 'run'; this.phaseT = 0; this.gunAt = this.t; this.emit('gun', null) }
    if (this.phase !== 'run') return
    const T = this.phaseT
    for (const r of this.runners) {
      if (r.finished) { r.v = Math.max(0, r.v - 4 * dt); r.x += r.v * dt; continue }
      if (r.stun > 0) r.stun -= dt
      if (r.ai) this.aiStep(r, dt, T)
      else decayRun(r, dt, r.air > 0)
      if (r.stun > 0 && !r.ai) { /* 부정출발 직후엔 잠깐 못 누름 */ }
      const before = r.x
      r.x += r.v * dt * (r.stun > 0 && !r.ai ? 0.5 : 1)
      if (r.air > 0) { r.air -= dt; if (r.air <= 0) { r.air = 0; r.v *= 0.97; if (r.me) this.emit('land', r) } }
      // 허들 판정
      if (this.hurdles.length) {
        for (const h of this.hurdles) {
          if (h.x > before && h.x <= r.x) {
            const hh = this.height(r)
            if (hh < 0.42) {
              h.downs[r.lane] = true
              r.v *= 0.5; r.hits++; r.stun = r.me ? 0.25 : 0.3
              this.fx.push({ k: 'hit', x: h.x, t: 0, max: 0.6 })
              if (r.me) this.emit('hit', r)
            } else if (r.me) this.emit('clear', r)
          }
        }
      }
      if (r.x >= this.length) {
        r.finished = true
        r.finishT = T - (r.x - this.length) / Math.max(0.1, r.v) + (r.me ? this.penalty : 0)
        const rank = this.runners.filter((q) => q.finished).length
        r.rank = rank
        if (r.me) this.emit('finish', r)
      }
    }
    if (this.runners.every((r) => r.finished) || (this.player.finished && T - this.player.finishT > 2.5)) this.finishRace()
    if (this.player.finished && this.phase === 'run' && this.runners.filter((r) => r.finished).length === 4) this.finishRace()
  }
  aiStep(r, dt, T) {
    const a = r.ai
    if (T < a.react) return
    if (!a.started) { a.started = true; a.t0 = T }
    const t = T - a.t0
    // 가속 → 최고 속도, 후반에 약간 지친다
    const target = a.vmax * (1 - Math.exp(-t / a.tau)) * (1 - 0.06 * clamp((r.x - 60) / 50, 0, 1))
    r.v += (target - r.v) * clamp(dt * 3, 0, 1)
    if (r.stun > 0) r.v *= 1 - dt * 1.5
    if (this.hurdles.length && r.air <= 0) {
      const next = this.hurdles.findIndex((h) => h.x > r.x)
      if (next >= 0 && a.jumpedFor !== next) {
        const dx = this.hurdles[next].x - r.x
        const want = Math.max(1.2, r.v * 0.3) // 이 거리 안에서 점프
        if (dx < want) {
          a.jumpedFor = next
          // 실수: 점프 타이밍이 늦거나 이르다
          if (Math.random() < this.d.miss) { if (Math.random() < 0.5) return; r.air = 0.01; r.air = JUMP_DUR; r.airT = 0; r.air -= 0.38 } else this.startJump(r)
        }
      }
    }
    if (r.air > 0) { /* 공중 */ }
  }
  finishRace() {
    if (this.phase === 'done') return
    // 못 들어온 선수 순위 매기기
    const rest = this.runners.filter((r) => !r.finished).sort((a, b) => b.x - a.x)
    rest.forEach((r) => { r.finished = true; r.finishT = this.phaseT + (this.length - r.x) / Math.max(2, r.v); r.rank = 0 })
    const order = [...this.runners].sort((a, b) => a.finishT - b.finishT)
    order.forEach((r, i) => { r.rank = i + 1 })
    this.phase = 'done'
    this.emit('done', null)
  }
  result() {
    const p = this.player
    const rank = p.rank
    const medal = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null
    return { event: this.id, time: p.finishT, rank, medal, hits: p.hits, penalty: this.penalty, order: [...this.runners].sort((a, b) => a.rank - b.rank).map((r) => ({ name: r.name, me: r.me, t: r.finishT, rank: r.rank })) }
  }
}

// ---------- 필드 경기 (멀리뛰기 / 창던지기) ----------
export const GAUGE = {
  longjump: { lo: 10, hi: 50, good: [26, 34], period: 1.3 },
  javelin: { lo: 20, hi: 55, good: [32, 41], period: 1.3 },
}
export function gaugeAngle(ev, t) {
  const g = GAUGE[ev]
  const s = (Math.sin((t / g.period) * Math.PI * 2 - Math.PI / 2) + 1) / 2
  return g.lo + (g.hi - g.lo) * s
}
export function jumpDistance(v, deg, behind) {
  const th = (deg * Math.PI) / 180
  const vt = v * (1 - 0.009 * (deg - 10))
  return Math.max(0.3, (vt * vt * Math.sin(2 * th)) / 9.8 + 1.6 - behind)
}
export function throwDistance(v, deg) {
  const th = (deg * Math.PI) / 180
  const w = 12 + 20 * clamp(v / 12.5, 0, 1)
  const loss = 1 - 0.006 * Math.abs(deg - 37) // 최적 각도에서 벗어나면 줄어든다
  return Math.max(3, ((w * w * Math.sin(2 * th)) / 9.8) * loss * 0.97 + 2)
}

export const BOARD = 1.5
export class Field {
  constructor({ event = 'longjump', attempts = 3 } = {}) {
    this.ev = EVENTS[event]
    this.id = event
    this.line = this.ev.line
    this.attempts = attempts
    this.attempt = 0
    this.results = [] // {dist, foul, angle}
    this.phase = 'ready' // ready → run → air → landed → (다음 시도) → done
    this.phaseT = 0
    this.t = 0
    this.onEvent = null
    this.startRun()
  }
  emit(type, data) { if (this.onEvent) this.onEvent(type, data) }
  startRun() {
    this.attempt++
    this.p = { x: 0, v: 0, last: null, stride: 0 }
    this.phase = 'ready'
    this.phaseT = 0
    this.gaugeT = 0
    this.flight = null
    this.cur = null
  }
  go() { if (this.phase === 'ready') { this.phase = 'run'; this.phaseT = 0; this.emit('go', null) } }
  press(side) {
    if (this.phase === 'ready') { this.go() }
    if (this.phase !== 'run') return
    const ok = pressRun(this.p, side)
    if (ok) { this.p.stride++; this.emit('step', this.p) }
  }
  angleNow() { return gaugeAngle(this.id, this.gaugeT) }
  release() {
    if (this.phase !== 'run') return
    const p = this.p
    const deg = this.angleNow()
    const behind = Math.max(0, this.line - p.x) // 발구름판(1.5m) 안에서 뛰면 손해 없음
    if (p.x > this.line + BOARD) return this.foul(deg)
    let dist
    if (this.id === 'longjump') dist = jumpDistance(p.v, deg, behind)
    else dist = throwDistance(p.v, deg)
    if (p.v < 2.5) dist = Math.min(dist, 1.5) // 거의 안 뛰고 뛰면
    this.flight = { t: 0, dur: this.id === 'longjump' ? Math.max(0.5, dist * 0.09) : Math.max(1.2, dist * 0.045), dist, deg, v: p.v, behind, x0: p.x }
    this.phase = 'air'
    this.phaseT = 0
    this.emit(this.id === 'longjump' ? 'jump' : 'throw', this.flight)
  }
  foul(deg) {
    this.cur = { dist: 0, foul: true, angle: deg }
    this.results.push(this.cur)
    this.phase = 'landed'
    this.phaseT = 0
    this.emit('foul', this.cur)
  }
  update(dt) {
    this.t += dt
    this.phaseT += dt
    if (this.phase === 'run' || this.phase === 'ready') this.gaugeT += dt
    if (this.phase === 'run') {
      decayRun(this.p, dt)
      this.p.x += this.p.v * dt
      // 선을 넘어 달리면 자동 파울
      if (this.p.x > this.line + BOARD) this.foul(this.angleNow())
    } else if (this.phase === 'air') {
      this.flight.t += dt
      this.p.x = this.flight.x0 + Math.min(1, this.flight.t / this.flight.dur) * (this.id === 'longjump' ? this.flight.dist - 1.6 + this.flight.behind : 0)
      if (this.flight.t >= this.flight.dur) {
        this.cur = { dist: Math.round(this.flight.dist * 100) / 100, foul: false, angle: this.flight.deg }
        this.results.push(this.cur)
        this.phase = 'landed'
        this.phaseT = 0
        this.emit('land', this.cur)
      }
    }
  }
  // 'landed' 후 다음 시도 / 종료
  next() {
    if (this.phase !== 'landed') return false
    if (this.attempt >= this.attempts) { this.phase = 'done'; this.emit('done', null); return true }
    this.startRun()
    return true
  }
  best() { return this.results.reduce((m, r) => (!r.foul && r.dist > m ? r.dist : m), 0) }
  medal() {
    const b = this.best()
    const m = MEDAL_MARKS[this.id]
    return b >= m[0] ? 'gold' : b >= m[1] ? 'silver' : b >= m[2] ? 'bronze' : null
  }
  result() { return { event: this.id, best: this.best(), results: this.results, medal: this.medal() } }
}

export const MEDAL_POINTS = { gold: 10, silver: 6, bronze: 3, none: 1 }
export const medalPoints = (m) => MEDAL_POINTS[m || 'none']
