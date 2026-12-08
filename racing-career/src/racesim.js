// 레이스 시뮬레이션 코어 (DOM 없음 → Node 에서 AI 대전으로 균형을 검증한다)
// 화면/소리는 hooks 로 받는다: onEvent(type, data)
import { pointAt } from './tracks.js'
import { TEAMS, makeCar, placeCar, stepCar, trackInfo, aiDrive, collide, settleDamage, speedOf, wrapA, clamp } from './car.js'

export const GRID_BACK = 64
export const GRID_ROW = 92
export function gridSlot(k) {
  const row = Math.floor(k / 2)
  return { back: GRID_BACK + row * GRID_ROW, lat: k % 2 ? 36 : -36 }
}

// 팀(차 색) 배정: 단계마다 내 팀이 정해져 있고 나머지는 AI 팀
export function teamFor(i, playerTeam) {
  const rest = TEAMS.map((_, k) => k).filter((k) => k !== playerTeam)
  return rest[i % rest.length]
}

export const slotToRival = (k, playerSlot) => (k < playerSlot ? k : k - 1)
// setup = career.raceSetup() 결과. tr = buildTrack() 결과. opts.autoPlayer = 숫자면 내 차도 AI 가 운전(테스트용, 그 숫자가 실력)
export function createRaceSim(setup, tr, opts = {}) {
  const cars = []
  const playerSlot = typeof setup.grid === 'number' ? setup.grid : 4
  for (let k = 0; k < 8; k++) {
    const isPlayer = k === playerSlot
    const rv = isPlayer ? null : setup.rivals[slotToRival(k, playerSlot)]
    const team = isPlayer ? TEAMS[setup.team] : TEAMS[teamFor(k, setup.team)]
    const c = makeCar(k, team, isPlayer ? 'YOU' : rv.name, isPlayer ? 7 : 3 + k * 11, isPlayer)
    const g = gridSlot(k)
    placeCar(c, tr, -g.back / tr.spacing, g.lat)
    c.prog = -g.back / tr.spacing
    c.lastF = c.fidx
    c.maxLap = -1
    c.baseLane = (Math.random() - 0.5) * 70
    c.laneOff = c.baseLane
    c.react = 0.1 + Math.random() * 0.45
    if (isPlayer) {
      c.pw0 = setup.player.pw; c.pw = c.pw0; c.gr = setup.player.gr
      c.slipK = setup.player.slipK; c.boostK = setup.player.boostK
      c.skill = typeof opts.autoPlayer === 'number' ? opts.autoPlayer : 1
      c.react = 0.15
    } else {
      c.skill = rv.skill
      c.main = rv.main
    }
    cars.push(c)
  }
  const sim = {
    tr, cars, setup, laps: setup.laps, cls: setup.cls, t: 0, goT: opts.fast ? 0.5 : 6.4, lights: 0, go: false,
    finishCount: 0, player: cars[playerSlot], fastest: { t: Infinity, who: '' }, resultsAt: 0, wrongT: 0,
    order: [...cars], onEvent: null, autoPlayer: typeof opts.autoPlayer === 'number', done: false, boostPads: {},
  }
  return sim
}

const emit = (sim, type, data) => { if (sim.onEvent) sim.onEvent(type, data) }

// playerControl(c): 사람이 운전할 때 c.thr/brk/steerTarget/boosting 을 채운다
export function stepRace(sim, dt, playerControl) {
  const { tr, cars, setup } = sim
  sim.t += dt
  if (!sim.go) {
    const n = clamp(Math.floor((sim.t - 1.0) / 0.9) + 1, 0, 5)
    if (n > sim.lights) { sim.lights = n; emit(sim, 'light', n) }
    if (sim.t >= sim.goT) {
      sim.go = true; sim.lights = 0
      sim.player.boost = Math.max(sim.player.boost, setup.player.launch)
      emit(sim, 'go')
    }
  }
  const pdt = dt * sim.cls // 차량 등급이 낮을수록 시간이 천천히 흐른다 (카트는 느리다)
  const t0 = sim.goT
  const diff = setup.diff
  const N = tr.N
  const p = sim.player
  for (const c of cars) {
    c.hitFlash = Math.max(0, c.hitFlash - dt * 3)
    c.bump = 0
    const ai = !c.isPlayer || sim.autoPlayer || c.finished
    if (ai) {
      if (sim.go && sim.t >= t0 + c.react) {
        // 초보자 배려: 쉬움/보통에서는 멀리 앞서가는 AI 가 조금 느려져 따라잡을 수 있다
        c.skillEff = c.skill
        if (!sim.autoPlayer && p && !c.isPlayer && diff < 2) {
          const gap = (c.prog - p.prog) * tr.spacing
          if (gap > 0) c.skillEff = c.skill * (1 - clamp(gap / (diff === 0 ? 5000 : 9000), 0, diff === 0 ? 0.28 : 0.15))
        }
        aiDrive(c, tr, cars, pdt, sim)
      } else { c.thr = 0; c.brk = 0; c.steerTarget = 0 }
    } else if (sim.go) playerControl(c)
    else { c.thr = 0; c.brk = 0; c.steerTarget = 0 }
    if (c.isPlayer && !ai && sim.go) {
      // 스트레스가 높으면 핸들이 살짝 떨린다
      c.steerTarget = clamp(c.steerTarget + setup.player.jitter * Math.sin(sim.t * 6.3 + 1.7) * Math.sin(sim.t * 2.1), -1, 1)
    }
    c.steer += (c.steerTarget - c.steer) * Math.min(1, dt * (ai ? 14 : 9))
    // 체력이 낮으면 레이스 후반에 지친다
    if (c.isPlayer) {
      const prog = clamp(c.prog / (N * sim.laps), 0, 1)
      c.pw = c.pw0 * (1 - setup.player.fatigue * clamp((prog - 0.4) / 0.6, 0, 1))
    }
    // 슬립스트림
    c.slip = false
    for (const o of cars) {
      if (o === c) continue
      const dx = o.x - c.x
      const dy = o.y - c.y
      const d = Math.hypot(dx, dy)
      if (d < 300 && d > 30) {
        const ang = Math.abs(wrapA(Math.atan2(dy, dx) - c.a))
        if (ang < 0.22 && Math.abs(wrapA(o.a - c.a)) < 0.5) { c.slip = true; break }
      }
    }
    stepCar(c, tr, pdt, sim.go)
  }
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) collide(cars[i], cars[j])
  for (const c of cars) {
    trackInfo(c, tr)
    for (let pi = 0; pi < tr.pads.length; pi++) {
      let d = c.fidx - tr.pads[pi]
      if (d > N / 2) d -= N
      if (d < -N / 2) d += N
      if (Math.abs(d) < 1.4 && Math.abs(c.lat) < 62 && (c.padCool[pi] || 0) <= sim.t) {
        c.padCool[pi] = sim.t + 6
        c.boost = Math.min(1, c.boost + 0.4)
        c.vx += Math.cos(c.a) * 120
        c.vy += Math.sin(c.a) * 120
        if (c.isPlayer) emit(sim, 'pad', c)
      }
    }
    if (c.isPlayer && c.boostOn && !c.wasBoost) emit(sim, 'boost', c)
    c.wasBoost = c.boostOn
    settleDamage(c, c.isPlayer ? setup.player.damageScale : 1)
    if (c.events.length) { for (const ev of c.events) emit(sim, 'car', { c, ev }); c.events.length = 0 }
    const li = Math.floor(c.prog / N)
    if (li > c.maxLap) {
      c.maxLap = li
      if (li === 0) c.lapStart = sim.t
      else if (li >= 1) {
        const lt = sim.t - c.lapStart
        c.lapStart = sim.t
        c.lapTimes.push(lt)
        c.lap = li
        if (lt < c.best) c.best = lt
        if (lt < sim.fastest.t) { sim.fastest = { t: lt, who: c.name }; emit(sim, 'best', { c, lt }) } else if (c.isPlayer) emit(sim, 'lap', { c, lt, li })
        if (li >= sim.laps && !c.finished) {
          c.finished = true
          c.finishT = sim.t
          c.finishRank = ++sim.finishCount
          if (c.isPlayer) { emit(sim, 'finish', c); sim.resultsAt = sim.t + 3.2 }
        }
      }
    }
  }
  const order = [...cars].sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog))
  order.forEach((c, i) => { c.pos = i + 1 })
  sim.order = order
  if (p && sim.go && !p.finished) {
    const h = tr.heading[p.idx]
    if (speedOf(p) > 120 && Math.abs(wrapA(Math.atan2(p.vy, p.vx) - h)) > 2.1) sim.wrongT += dt
    else sim.wrongT = Math.max(0, sim.wrongT - dt * 2)
  }
  if (p && p.finished && sim.t > sim.resultsAt && !sim.done) sim.done = true
  // 시간 초과(무한 주행 방지): 선두 완주 후 60초
  if (!sim.done && sim.finishCount > 0 && sim.t > (cars.find((c) => c.finishRank === 1).finishT + 60 + (p.finished ? 0 : 0))) {
    sim.done = true
  }
  return sim
}

// 최종 순위: 완주한 차 → 못 들어온 차는 진행도 순
export function finalOrder(sim) {
  return [...sim.cars].sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog))
}
