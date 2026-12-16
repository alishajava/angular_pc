import { Game, STAGES, DIFFS, W, H } from './sim.js'
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m) } }
const DT = 1 / 60

// 봇: 가장 가까운 적/보스의 높이에 맞추고, 가까운 적 탄은 피한다
function bot(g, dodge) {
  const p = g.player
  const tgt = g.boss && g.phase === 'boss' ? g.boss : g.enemies.filter((e) => e.x < W && e.x > p.x).sort((a, b) => a.x - b.x)[0]
  let ty = tgt ? tgt.y : H / 2
  let tx = 170
  if (dodge) {
    for (const b of g.eb) {
      const dx = b.x - p.x, dy = b.y - p.y
      if (dx > -20 && dx < 140 && Math.abs(dy) < 40) { ty = p.y + (dy > 0 ? -70 : 70) }
    }
    for (const bm of g.beams) if (Math.abs(bm.y - p.y) < 60) ty = bm.y + (bm.y > H / 2 ? -120 : 120)
  }
  const inp = { up: ty < p.y - 6, down: ty > p.y + 6, left: tx < p.x - 6, right: tx > p.x + 6, fire: true, bomb: false, focus: false }
  if (dodge && g.eb.filter((b) => Math.hypot(b.x - p.x, b.y - p.y) < 60).length > 4 && p.bombs > 0) inp.bomb = true
  return inp
}
function run(diff, god, dodge, weapon) {
  const g = new Game({ diff, god, weapon })
  const log = []
  let steps = 0, stageStart = 0
  let prevStage = 0
  while (g.phase !== 'gameover' && g.phase !== 'ending' && steps < 60 * 60 * 25) {
    g.update(DT, bot(g, dodge))
    g.ev.length = 0
    steps++
    if (g.stageIdx !== prevStage) { log.push(`S${prevStage + 1}:${Math.round((steps - stageStart) / 60)}s`); stageStart = steps; prevStage = g.stageIdx }
    for (const k of ['x', 'y']) ok(Number.isFinite(g.player[k]), 'player pos')
  }
  if (g.phase === 'ending') log.push(`S4:${Math.round((steps - stageStart) / 60)}s`)
  return { g, log }
}
// 1) 무적 봇으로 전 스테이지 클리어 가능 (스크립트·보스가 끝까지 진행되는지)
for (const w of ['vulcan', 'laser', 'missile']) {
  const { g, log } = run(1, true, false, w)
  console.log('god', w, g.phase, log.join(' '), 'score', g.score)
  ok(g.phase === 'ending', 'god bot reaches ending with ' + w)
}
// 2) 피하기 봇: 난이도별 피격 수 (난이도 감각)
for (const d of [0, 1, 2]) {
  const res = []
  for (let k = 0; k < 3; k++) { const { g, log } = run(d, false, true, 'vulcan'); res.push(`${g.phase === 'ending' ? 'CLEAR' : 'S' + (g.stageIdx + 1)} hits${g.stats.hits} deaths${g.stats.deaths}`) }
  console.log(DIFFS[d].name, res.join(' | '))
}
console.log(fails ? 'FAILED' : 'ok')
process.exit(fails ? 1 : 0)
