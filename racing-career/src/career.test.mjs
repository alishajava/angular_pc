import { newGame, runMonth, resolveEvent, eventText, buyPart, raceSetup, finishRace, ACTIONS, EVENTS, ENDINGS, ENDING_BY_ID, STAGES, PARTS, needRank, canDo, actionCost, STAT_KEYS, TRAITS } from './career.js'
import { TRACKS, buildTrack } from './tracks.js'
import { createRaceSim, stepRace, finalOrder } from './racesim.js'
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m) } }

// 데이터 검증
ok(true, 'coach'); for (const e of EVENTS) { ok(e.choices.length >= 2, 'event choices ' + e.id); ok(e.text && e.title, 'event text ' + e.id) }
for (const e of ENDINGS) ok(e.text && e.title && e.icon, 'ending ' + e.id)
for (const a of ACTIONS) ok(a.gain && typeof a.stress === 'number', 'action ' + a.id)
STAGES.forEach((st, i) => { ok(TRACKS[st.track], 'track ' + i); ok(st.cls > 0 && st.cls <= 1, 'cls ' + i) })

const trk = {}
const trackOf = (i) => (trk[i] ||= buildTrack(TRACKS[i]))
// 봇: 활동 선택 전략
function choosePlan(s, strat) {
  const can = (id) => { const a = ACTIONS.find((x) => x.id === id); return canDo(s, id).ok && actionCost(a, s.stage) <= s.money }
  if (s.stress >= 70) return ['rest', can('sim') ? 'sim' : 'study']
  if (strat === 'driver') return [can('practice') ? 'practice' : 'sim', can('sim') ? 'sim' : 'study']
  if (strat === 'mech') return ['mechanic', 'study']
  if (strat === 'star') return [can('media') ? 'media' : 'study', 'sim']
  // balanced
  const order = ['practice', 'sim', 'gym', 'study', 'camp']
  return [order[s.turns % 5], order[(s.turns + 2) % 5]].map((id) => (can(id) ? id : 'rest'))
}
function playOne(strat, humanSkill) {
  const s = newGame({ trait: TRAITS[Math.floor(Math.random() * 4)].id, diff: 0 })
  let guard = 0
  while (s.phase !== 'ending' && guard++ < 400) {
    if (s.phase === 'plan') {
      // 부품 구매
      for (const p of PARTS) { while (buyPart(s, p.id).ok && Math.random() < 0.7) { /* 연속 구매 */ } }
      const r = runMonth(s, choosePlan(s, strat))
      if (s.pendingEvent) { const ev = EVENTS.find((e) => e.id === s.pendingEvent); ok(eventText(s, ev), 'event text'); resolveEvent(s, ev, Math.floor(Math.random() * ev.choices.length)) }
      for (const k of STAT_KEYS) ok(s.stats[k] >= 0 && s.stats[k] <= 100, 'stat range ' + k)
      ok(s.stress >= 0 && s.stress <= 100, 'stress range')
    } else if (s.phase === 'briefing') {
      const setup = raceSetup(s)
      ok(setup.rivals.length === 7, 'rivals')
      ok(setup.grid >= 0 && setup.grid <= 7, 'grid ' + setup.grid)
      const sk = Math.min(1.05, humanSkill + s.stats.skill * 0.002)
      const sim = createRaceSim(setup, trackOf(setup.track), { autoPlayer: sk, fast: true })
      let g = 0
      while (!sim.done && g++ < 60 * 60 * 15) stepRace(sim, 1 / 60, () => {})
      const rank = finalOrder(sim).indexOf(sim.player) + 1
      finishRace(s, rank)
    }
  }
  ok(s.phase === 'ending', 'reached ending')
  ok(ENDING_BY_ID[s.ending], 'ending id ' + s.ending)
  return s
}
const tally = {}
let reached = []
for (const strat of ['balanced', 'driver', 'mech', 'star']) {
  for (const hs of [0.5, 0.75]) {
    for (let i = 0; i < 2; i++) {
      const s = playOne(strat, hs)
      tally[s.ending] = (tally[s.ending] || 0) + 1
      reached.push(s.stage)
    }
  }
}
console.log('endings', JSON.stringify(tally))
console.log('stages reached', reached.join(','))
console.log(fails ? 'FAILED' : 'ok')
process.exit(fails ? 1 : 0)
