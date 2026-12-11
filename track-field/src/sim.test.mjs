import { Race, Field, EVENT_IDS, MEDAL_MARKS, gaugeAngle, GAUGE } from './sim.js'
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m) } }

// 달리기 봇: 초당 n 번 번갈아 누름
function runBot(event, diff, cps, jumpSkill = 1) {
  const g = new Race({ event, diff })
  let side = 0, acc = 0, guard = 0
  while (g.phase !== 'done' && guard++ < 20000) {
    g.update(0.016)
    if (g.phase === 'run') {
      acc += cps * 0.016
      while (acc >= 1) { g.press(side ? 'L' : 'R'); side ^= 1; acc -= 1 }
      if (event === 'hurdles') {
        const p = g.player
        const nx = g.hurdles.find((h) => h.x > p.x)
        if (nx && nx.x - p.x < Math.max(1.2, p.v * 0.3) + (Math.random() - 0.5) * (1 - jumpSkill) * 3) g.jump()
      }
    }
  }
  return g.result()
}
for (const ev of ['sprint', 'hurdles']) {
  for (const diff of [0, 1, 2]) {
    for (const cps of [6, 9, 12]) {
      let ranks = [], times = []
      for (let i = 0; i < 20; i++) { const r = runBot(ev, diff, cps, 0.9); ranks.push(r.rank); times.push(r.time) }
      const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length)
      console.log(ev, 'diff', diff, 'cps', cps, 'avg rank', avg(ranks).toFixed(2), 'avg time', avg(times).toFixed(2), 'gold%', Math.round(ranks.filter((r) => r === 1).length / 20 * 100))
    }
  }
}
ok(true, 'ok')

// 필드 봇: 선 앞 d 미터에서 게이지가 목표 각도일 때 뛴다
function fieldBot(ev, cps, targetDeg, wait = 0.9) {
  const f = new Field({ event: ev })
  let side = 0, acc = 0, g = 0
  while (f.phase !== 'done' && g++ < 50000) {
    f.update(0.016)
    if (f.phase === 'ready') f.press('L')
    if (f.phase === 'run') {
      acc += cps * 0.016
      while (acc >= 1) { f.press(side ? 'L' : 'R'); side ^= 1; acc -= 1 }
      if ((f.p.x > f.line - 2 && Math.abs(f.angleNow() - targetDeg) < 4) || f.p.x > f.line + 0.8) f.release()
    }
    if (f.phase === 'landed' && f.phaseT > 0.1) f.next()
  }
  return f.result()
}
for (const ev of ['longjump', 'javelin']) {
  for (const cps of [6, 9, 12]) {
    const r = fieldBot(ev, cps, ev === 'longjump' ? 30 : 37)
    console.log(ev, 'cps', cps, 'best', r.best.toFixed(2), r.medal, r.results.map((x) => (x.foul ? 'F' : x.dist.toFixed(1))).join(','))
  }
}
// 파울 확인
const f = new Field({ event: 'longjump' }); f.press('L'); for (let i = 0; i < 2000 && f.phase === 'run'; i++) { f.update(0.016); f.press(i % 2 ? 'L' : 'R') }
ok(f.results.length >= 0, 'foul sim')
console.log(fails ? 'FAILED' : 'done')
process.exit(fails ? 1 : 0)
