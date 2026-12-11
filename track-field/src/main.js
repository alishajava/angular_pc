// 육상 챔피언십 — 화면 · 입력 · HUD
import { Race, Field, EVENTS, EVENT_IDS, DIFFS, GAUGE, MEDAL_MARKS, medalPoints, BOARD, HURDLE_COUNT, VMAX } from './sim.js'
import { sfx, unlock, toggleMute, isMuted, bgm } from './sfx.js'

const $ = (id) => document.getElementById(id)
const canvas = $('view')
const ctx = canvas.getContext('2d')
const LW = 960, LH = 540 // 논리 해상도 (창에 맞춰 확대)
let S = 1, OX = 0, OY = 0, DPR = 1
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1)
  const w = window.innerWidth, h = window.innerHeight
  canvas.width = Math.round(w * DPR); canvas.height = Math.round(h * DPR)
  S = Math.min(w / LW, h / LH)
  OX = (w - LW * S) / 2; OY = (h - LH * S) / 2
}
window.addEventListener('resize', resize)
resize()

// ---------- 저장 ----------
const SAVE_KEY = 'trackfield-v1'
let save = { best: {}, diff: 0, medals: { gold: 0, silver: 0, bronze: 0 }, total: 0 }
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY)) || {}) } catch { /* noop */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch { /* noop */ } }
const fmtT = (t) => t.toFixed(2) + '초'
const fmtD = (d) => d.toFixed(2) + 'm'

// ---------- 메뉴 ----------
const MEDAL_ICON = { gold: '🥇', silver: '🥈', bronze: '🥉' }
function bestText(id) {
  const b = save.best[id]
  if (!b) return '기록 없음'
  return '최고 ' + (EVENTS[id].kind === 'race' ? fmtT(b) : fmtD(b))
}
function buildMenu() {
  $('cards').innerHTML = EVENT_IDS.map((id) => {
    const e = EVENTS[id]
    return `<div class="card" data-id="${id}"><div class="em">${e.icon}</div><b>${e.name}</b><p>${e.desc}</p><div class="rec">${bestText(id)}</div></div>`
  }).join('') + `<div class="card tour" data-id="tour"><div class="em">🏆</div><b>종합 대회</b><p>4종목을 차례로 겨뤄 메달 점수를 합산해요. 금 10 · 은 6 · 동 3점.</p><div class="rec">${save.total ? '최고 ' + save.total + '점' : '기록 없음'}</div></div>`
  for (const el of $('cards').children) el.onclick = () => { unlock(); sfx.click(); startMode(el.dataset.id) }
  $('segDiff').innerHTML = DIFFS.map((d, i) => `<button data-v="${i}" class="${save.diff === i ? 'on' : ''}">${d.name}</button>`).join('')
  for (const b of $('segDiff').children) b.onclick = () => { save.diff = Number(b.dataset.v); persist(); sfx.click(); buildMenu() }
  const m = save.medals
  $('medalCount').textContent = `획득 메달  🥇${m.gold} 🥈${m.silver} 🥉${m.bronze}`
}

// ---------- 게임 진행 ----------
let mode = 'menu' // menu | intro | play | result
let cur = null // { id, sim, tour }
let tour = null // { idx, medals:[], pts }
let paused = false

function startMode(id) {
  if (id === 'tour') { tour = { idx: 0, medals: [], pts: 0 }; beginEvent(EVENT_IDS[0]) } else { tour = null; beginEvent(id) }
}
function beginEvent(id) {
  const ev = EVENTS[id]
  $('menu').classList.remove('on')
  $('result').classList.remove('on')
  const box = $('introBox')
  const head = tour ? `<div class="lead" style="margin:0">종합 대회 ${tour.idx + 1} / ${EVENT_IDS.length}</div>` : ''
  box.innerHTML = `${head}<div class="center"><div class="medal">${ev.icon}</div><h1 style="font-size:1.7rem">${ev.name}</h1></div><p class="lead center">${ev.desc}</p>${introKeys(ev)}<div class="center"><button class="pri" id="btnGo" style="font-size:1.1rem;padding:12px 40px">시작 (Enter)</button></div>`
  $('intro').classList.add('on')
  mode = 'intro'
  $('btnGo').onclick = () => { unlock(); launch(id) }
}
function introKeys(ev) {
  const run = '<p class="help center" style="margin:6px 0">달리기: <b>←</b> <b>→</b> 를 번갈아 빠르게 (A D / Z X 도 돼요)</p>'
  if (ev.id === 'sprint') return run + '<p class="help center" style="margin:6px 0">총소리가 나기 전에 누르면 부정 출발!</p>'
  if (ev.id === 'hurdles') return run + '<p class="help center" style="margin:6px 0">허들 바로 앞에서 <b>Space</b> 로 점프 · 10개의 허들</p>'
  return run + '<p class="help center" style="margin:6px 0"><b>흰 선 앞</b>에서 <b>Space</b> 를 누르세요 (선을 넘으면 파울) · 게이지가 <b style="color:#5be07a">초록</b>일 때 최고!</p>'
}
function launch(id) {
  $('intro').classList.remove('on')
  const ev = EVENTS[id]
  const sim = ev.kind === 'race' ? new Race({ event: id, diff: save.diff }) : new Field({ event: id })
  sim.onEvent = (t, d) => onSimEvent(t, d, sim)
  cur = { id, sim, ev, shown: false, doneT: 0 }
  cam.x = ev.kind === 'race' ? -3.5 : -4
  particles.length = 0
  banner = null
  mode = 'play'
  paused = false
  doneHandled = false
  bgm.start(); bgm.setIntensity(0.3)
  if (ev.kind === 'race') banner = { text: '제자리에', t: 0, max: 1.6 }
  else banner = { text: '달려서 선 앞에서 Space!', t: 0, max: 2.6 }
  if (ev.kind === 'race') sfx.marks()
  syncTouch()
}
let doneHandled = false

// ---------- 시뮬 이벤트 → 소리·연출 ----------
function onSimEvent(type, d, sim) {
  if (type === 'set') { banner = { text: '준비', t: 0, max: 1.5 }; sfx.set() }
  else if (type === 'gun') { banner = { text: '탕!', t: 0, max: 0.8 }; sfx.gun(); bgm.setIntensity(0.8) }
  else if (type === 'false') { sfx.falseStart(); banner = { text: '부정 출발! +0.5초', t: 0, max: 1.2, bad: true } }
  else if (type === 'step') sfx.step(d.v)
  else if (type === 'jump') { sfx.jump(); if (d && d.dist !== undefined) banner = { text: '', t: 0, max: 0 } }
  else if (type === 'throw') { sfx.throw() }
  else if (type === 'clear') { /* 조용히 */ sfx.clear() }
  else if (type === 'hit') { sfx.hit(); shake = 0.25; dust(d.x, 0, 8, '#f0e0c0') }
  else if (type === 'land') {
    if (sim.id === 'longjump') {
      sfx.sand(); shake = 0.2
      const f = sim.flight
      sandBurst(sim.line + d.dist, 14)
      banner = { text: fmtD(d.dist), t: 0, max: 2.2, big: true }
      sfx.cheer(d.dist > 6 ? 1 : 0.6)
    } else if (sim.id === 'javelin') {
      sfx.stick(); banner = { text: fmtD(d.dist), t: 0, max: 2.2, big: true }; sfx.cheer(d.dist > 60 ? 1 : 0.6)
      dustAt(sim.line + d.dist, 6)
    }
  }
  else if (type === 'foul') { sfx.foul(); banner = { text: '파울!', t: 0, max: 1.6, bad: true } }
  else if (type === 'finish') { sfx.finish(); bgm.setIntensity(0.4) }
  else if (type === 'done') { /* update 에서 처리 */ }
}

// ---------- 카메라 · 파티클 ----------
const PPM = 48 // 픽셀/미터
const cam = { x: 0 }
let shake = 0
let banner = null
const particles = []
function dust(x, lane, n, color = '#e8d0b0') {
  for (let i = 0; i < n; i++) particles.push({ x, y: 0, lane, vx: -0.5 - Math.random() * 1.5, vy: 0.5 + Math.random() * 1.5, t: 0, max: 0.5 + Math.random() * 0.3, color, r: 2 + Math.random() * 3, wx: true })
}
function dustAt(x, n) { for (let i = 0; i < n; i++) particles.push({ x, y: 0, lane: 'f', vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, t: 0, max: 0.6, color: '#8bbf5a', r: 2 + Math.random() * 3, wx: true }) }
function sandBurst(x, n) { for (let i = 0; i < n; i++) particles.push({ x, y: 0, lane: 'f', vx: (Math.random() - 0.3) * 5, vy: 1.5 + Math.random() * 3.5, t: 0, max: 0.8, color: '#e8d098', r: 2 + Math.random() * 3, wx: true }) }
function confetti() { for (let i = 0; i < 90; i++) particles.push({ x: 0, y: 0, lane: 'c', sx: Math.random() * LW, sy: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 120, t: 0, max: 3 + Math.random(), color: ['#ffd23f', '#ff5a4a', '#4ac0ff', '#7be07a', '#fff'][i % 5], r: 3 + Math.random() * 3 }) }

// ---------- 입력 ----------
const LEFT = new Set(['ArrowLeft', 'KeyA', 'KeyZ'])
const RIGHT = new Set(['ArrowRight', 'KeyD', 'KeyX'])
const JUMPK = new Set(['Space', 'ArrowUp', 'KeyW'])
function press(side) { if (mode !== 'play' || paused || !cur) return; cur.sim.press(side); flashKey(side) }
function act() {
  if (mode !== 'play' || paused || !cur) return
  const s = cur.sim
  if (cur.ev.kind === 'race') s.jump()
  else s.release()
}
const keyFlash = { L: 0, R: 0 }
function flashKey(side) { keyFlash[side] = 0.12 }
window.addEventListener('keydown', (e) => {
  if (e.repeat) { if (JUMPK.has(e.code) || LEFT.has(e.code) || RIGHT.has(e.code)) e.preventDefault(); return }
  unlock()
  if (e.code === 'KeyM') { $('btnMute').textContent = toggleMute() ? '🔇' : '🔊'; return }
  if (mode === 'intro' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); $('btnGo').click(); return }
  if (mode === 'result' && e.code === 'Enter') { e.preventDefault(); const b = document.querySelector('#resultBox .pri'); if (b) b.click(); return }
  if (e.code === 'Escape') { if (mode === 'play') togglePause(); else if (mode === 'intro') toMenu(); return }
  if (mode !== 'play' || paused) return
  if (LEFT.has(e.code)) { e.preventDefault(); press('L') }
  else if (RIGHT.has(e.code)) { e.preventDefault(); press('R') }
  else if (JUMPK.has(e.code)) { e.preventDefault(); act() }
  else if (e.code === 'Enter' && cur.sim.phase === 'landed') cur.sim.next()
})
$('btnMute').onclick = () => { unlock(); $('btnMute').textContent = toggleMute() ? '🔇' : '🔊' }
$('btnMute').textContent = isMuted() ? '🔇' : '🔊'
$('btnMenu').onclick = () => { if (mode === 'play') togglePause(); else toMenu() }
// 터치 버튼
for (const [id, fn] of [['tl', () => press('L')], ['tr', () => press('R')], ['tj', act]]) {
  const el = $(id)
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); fn() })
}
function syncTouch() { $('touch').classList.toggle('on', mode === 'play' && matchMedia('(pointer: coarse)').matches) }
// 화면을 눌러서 다음 시도로 (필드 경기)
canvas.addEventListener('pointerdown', () => { unlock(); if (mode === 'play' && cur && cur.ev.kind === 'field' && cur.sim.phase === 'landed' && cur.sim.phaseT > 0.6) cur.sim.next() })

let pauseBox = null
function togglePause() {
  paused = !paused
  if (paused) { bgm.stop(); showPause() } else { $('result').classList.remove('on'); bgm.start() }
}
function showPause() {
  $('resultBox').innerHTML = `<h1 class="center" style="font-size:1.6rem">일시정지</h1><div class="row" style="justify-content:center"><button class="pri" id="bResume">계속하기</button><button id="bRetry">처음부터</button><button id="bMenu">메뉴로</button></div>`
  $('result').classList.add('on')
  $('bResume').onclick = togglePause
  $('bRetry').onclick = () => { $('result').classList.remove('on'); paused = false; launch(cur.id) }
  $('bMenu').onclick = toMenu
}
function toMenu() {
  bgm.stop(); mode = 'menu'; paused = false; cur = null; tour = null
  $('result').classList.remove('on'); $('intro').classList.remove('on'); $('menu').classList.add('on')
  buildMenu(); syncTouch()
}

// ---------- 경기 결과 ----------
function finishEvent() {
  const sim = cur.sim, id = cur.id
  const r = sim.result()
  const isRace = cur.ev.kind === 'race'
  let rec = false
  if (isRace) { if (r.time < 90 && (!save.best[id] || r.time < save.best[id])) { save.best[id] = r.time; rec = true } }
  else if (r.best > (save.best[id] || 0)) { save.best[id] = r.best; rec = true }
  if (r.medal) save.medals[r.medal]++
  let tourNote = ''
  if (tour) { tour.medals.push(r.medal); tour.pts += medalPoints(r.medal) }
  persist()
  if (r.medal) { sfx.medal(r.medal); if (r.medal === 'gold') confetti() } else sfx.lose()
  if (rec) setTimeout(sfx.record, 900)
  sfx.cheer(r.medal ? 1.2 : 0.5)
  setTimeout(() => showResult(r, rec), 1400)
  bgm.stop()
  mode = 'result'
}
function medalText(m) { return m ? `${MEDAL_ICON[m]} ${m === 'gold' ? '금메달' : m === 'silver' ? '은메달' : '동메달'}` : '메달 없음' }
function showResult(r, rec) {
  const isRace = cur.ev.kind === 'race'
  let body = `<div class="medal">${r.medal ? MEDAL_ICON[r.medal] : '🏁'}</div><div class="big">${cur.ev.name}</div>`
  if (isRace) {
    body += `<div class="big" style="color:var(--gold)">${r.rank}위 · ${fmtT(r.time)}${r.penalty ? ` <small style="font-size:.9rem">(부정 출발 +${r.penalty.toFixed(1)}초 포함)</small>` : ''}</div>`
    body += '<table>' + r.order.map((o) => `<tr class="${o.me ? 'me' : ''}"><td>${o.rank}위</td><td>${o.me ? '나' : o.name}</td><td>${o.t < 90 ? fmtT(o.t) : '기권'}</td></tr>`).join('') + '</table>'
    if (cur.id === 'hurdles') body += `<p class="help center">허들 ${r.hits}개와 부딪혔어요</p>`
  } else {
    body += `<div class="big" style="color:var(--gold)">${r.best ? fmtD(r.best) : '기록 없음'}</div>`
    body += '<table>' + r.results.map((x, i) => `<tr class="${!x.foul && x.dist === r.best ? 'me' : ''}"><td>${i + 1}차 시기</td><td>${x.foul ? '파울' : fmtD(x.dist)}</td><td>${x.foul ? '' : `각도 ${x.angle.toFixed(0)}°`}</td></tr>`).join('') + '</table>'
  }
  body += `<p class="center" style="margin:4px 0">${medalText(r.medal)}${rec ? ' · <b style="color:var(--gold)">🎉 최고 기록 갱신!</b>' : ''}</p>`
  if (!isRace) { const m = MEDAL_MARKS[cur.id]; body += `<p class="help center" style="margin:0">메달 기준: 금 ${m[0]}m · 은 ${m[1]}m · 동 ${m[2]}m</p>` }
  let btns
  if (tour && tour.idx < EVENT_IDS.length - 1) btns = `<button class="pri" id="bNext">다음 종목 ▶ (Enter)</button><button id="bMenu">메뉴</button>`
  else if (tour) btns = `<button class="pri" id="bTour">최종 결과 ▶ (Enter)</button>`
  else btns = `<button class="pri" id="bAgain">한 번 더 (Enter)</button><button id="bMenu">메뉴</button>`
  $('resultBox').innerHTML = body + `<div class="row" style="justify-content:center;margin-top:10px">${btns}</div>`
  $('result').classList.add('on')
  const g = (id) => $(id)
  if (g('bNext')) g('bNext').onclick = () => { tour.idx++; beginEvent(EVENT_IDS[tour.idx]) }
  if (g('bTour')) g('bTour').onclick = showTourResult
  if (g('bAgain')) g('bAgain').onclick = () => { $('result').classList.remove('on'); beginEvent(cur.id) }
  if (g('bMenu')) g('bMenu').onclick = toMenu
}
function showTourResult() {
  const pts = tour.pts
  const grade = pts >= 36 ? ['👑', '올림픽 챔피언!'] : pts >= 26 ? ['🏅', '국가대표급'] : pts >= 16 ? ['👟', '유망주'] : ['🌱', '신인 선수']
  const newRec = pts > (save.total || 0)
  if (newRec) { save.total = pts; persist() }
  sfx.medal(pts >= 26 ? 'gold' : pts >= 16 ? 'silver' : 'bronze')
  $('resultBox').innerHTML = `<div class="medal">${grade[0]}</div><div class="big">종합 대회 결과</div>
    <table>${EVENT_IDS.map((id, i) => `<tr><td>${EVENTS[id].icon} ${EVENTS[id].name}</td><td>${medalText(tour.medals[i])}</td><td>${medalPoints(tour.medals[i])}점</td></tr>`).join('')}</table>
    <div class="big" style="color:var(--gold)">합계 ${pts}점 · ${grade[1]}</div>
    ${newRec ? '<p class="center"><b style="color:var(--gold)">🎉 종합 최고 점수 갱신!</b></p>' : ''}
    <div class="row" style="justify-content:center"><button class="pri" id="bAgain2">다시 도전</button><button id="bMenu">메뉴</button></div>`
  $('bAgain2').onclick = () => startMode('tour')
  $('bMenu').onclick = toMenu
}

// ======================= 그리기 =======================
const TRACK_Y = 338 // 트랙 윗선(화면 y)
const LANE_C = [364, 402, 440, 478] // 레인 중심 y
const LANE_COL = ['#3a8cff', '#ffd23f', '#ff5a4a', '#3ec27a']
const SKIN = '#f0c8a0'
const rnd = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) })()

// 관중석 패턴
const crowd = (() => {
  const c = document.createElement('canvas'); c.width = 480; c.height = 120
  const g = c.getContext('2d')
  const cols = ['#e85a5a', '#f2c14a', '#4a8ae8', '#6ac26a', '#e8e8f0', '#c06ad0', '#ff9a4a']
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < 40; i++) {
      const x = i * 12 + (row % 2) * 6 + rnd() * 3, y = 14 + row * 18
      g.fillStyle = cols[Math.floor(rnd() * cols.length)]
      g.fillRect(x - 3, y + 4, 7, 9)
      g.fillStyle = '#f0c8a0'
      g.beginPath(); g.arc(x + 0.5, y, 3.2, 0, 7); g.fill()
    }
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, row * 18 + 22, 480, 3)
  }
  return c
})()
let crowdPat = null

function worldX(m) { return (m - cam.x) * PPM }

function drawBackground(t, kind) {
  // 하늘
  const sky = ctx.createLinearGradient(0, 0, 0, 200)
  sky.addColorStop(0, '#79b8ff'); sky.addColorStop(1, '#d6ecff')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, LW, 230)
  // 구름
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  for (let i = 0; i < 6; i++) {
    const x = (((i * 260 - cam.x * 6 + t * 5) % 1500) + 1500) % 1500 - 200
    ctx.beginPath(); ctx.ellipse(x, 40 + (i % 3) * 28, 60, 16, 0, 0, 7); ctx.ellipse(x + 30, 34 + (i % 3) * 28, 40, 14, 0, 0, 7); ctx.fill()
  }
  // 조명탑
  for (let i = 0; i < 5; i++) {
    const x = (((i * 520 - cam.x * 16) % 2600) + 2600) % 2600 - 300
    ctx.fillStyle = '#5a6678'; ctx.fillRect(x - 3, 40, 6, 130)
    ctx.fillStyle = '#e8eef8'; ctx.fillRect(x - 28, 28, 56, 16)
    ctx.fillStyle = '#fff'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 24 + k * 14, 31, 10, 10)
  }
  // 관중석
  const sy = 150
  const grad = ctx.createLinearGradient(0, sy, 0, 336)
  grad.addColorStop(0, '#5a6a85'); grad.addColorStop(1, '#2c3648')
  ctx.fillStyle = grad; ctx.fillRect(0, sy, LW, 336 - sy)
  if (!crowdPat) crowdPat = ctx.createPattern(crowd, 'repeat')
  const bob = cur && cur.sim && cur.sim.phase !== 'ready' ? Math.sin(t * 9) * 1.5 : Math.sin(t * 2) * 0.6
  ctx.save()
  ctx.beginPath(); ctx.rect(0, sy + 4, LW, 332 - sy); ctx.clip()
  ctx.translate(-((cam.x * PPM * 0.5) % 480), sy + 6 + bob)
  ctx.fillStyle = crowdPat; ctx.fillRect(-480, 0, LW + 960, 190)
  ctx.restore()
  ctx.fillStyle = 'rgba(20,30,50,0.25)'; ctx.fillRect(0, sy, LW, 8)
  // 광고판 벽
  ctx.fillStyle = '#1c2a44'; ctx.fillRect(0, 306, LW, 32)
  const boardW = PPM * 10
  const first = Math.floor(cam.x / 10) - 1
  for (let i = first; i < first + 5; i++) {
    const x = worldX(i * 10)
    const cols = ['#ff7a3a', '#2f9bff', '#ffd23f', '#3ec27a']
    ctx.fillStyle = cols[((i % 4) + 4) % 4]; ctx.fillRect(x + 3, 309, boardW - 6, 26)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'
    const label = cur && cur.ev.kind === 'race' ? (i >= 0 && i <= cur.sim.length / 10 ? `${i * 10}m` : '육상') : (cur && cur.id === 'javelin' && i * 10 >= cur.sim.line ? `${Math.round(i * 10 - cur.sim.line)}m` : '육상')
    ctx.fillText(label, x + boardW / 2, 328)
  }
}

function drawTrackBase(t) {
  const isRace = cur.ev.kind === 'race'
  // 잔디 띠 (트랙 위)
  ctx.fillStyle = '#3c8a44'; ctx.fillRect(0, 336, LW, 6)
  // 트랙
  const tg = ctx.createLinearGradient(0, TRACK_Y, 0, 520)
  tg.addColorStop(0, '#d0603f'); tg.addColorStop(1, '#a8432b')
  ctx.fillStyle = tg; ctx.fillRect(0, TRACK_Y + 4, LW, 190)
  if (isRace) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    for (let i = 0; i <= 4; i++) ctx.fillRect(0, 345 + i * 38 - 1, LW, 2)
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.fillRect(0, 347, LW, 2); ctx.fillRect(0, 498, LW, 2)
  }
  ctx.fillStyle = '#2f7a3a'; ctx.fillRect(0, 524, LW, 20)
}

function drawRaceMarks(sim) {
  // 출발선 · 결승선
  const sx = worldX(0), fx = worldX(sim.length)
  ctx.fillStyle = '#fff'; ctx.fillRect(sx - 2, 346, 4, 152)
  // 결승선 (체크무늬)
  for (let r = 0; r < 19; r++) for (let c = 0; c < 2; c++) { ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff'; ctx.fillRect(fx + c * 6, 346 + r * 8, 6, 8) }
  ctx.fillStyle = '#fff'; ctx.fillRect(fx - 4, 280, 5, 220)
  ctx.fillStyle = '#ff5a4a'; ctx.fillRect(fx - 90, 284, 94, 20)
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FINISH', fx - 43, 299)
  // 10m 표시
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  for (let m = 10; m < sim.length; m += 10) ctx.fillRect(worldX(m), 346, 2, 152)
}

function drawHurdle(x, yBase, down, scale = 1) {
  ctx.save(); ctx.translate(x, yBase); ctx.scale(scale, scale)
  if (down) {
    ctx.rotate(-0.15)
    ctx.fillStyle = '#fff'; ctx.fillRect(-4, -6, 40, 6)
    ctx.fillStyle = '#ff7a3a'; ctx.fillRect(-4, -6, 14, 6)
    ctx.restore(); return
  }
  ctx.fillStyle = '#d9dde8'; ctx.fillRect(-1, -22, 3, 22); ctx.fillRect(10, -22, 3, 22)
  ctx.fillStyle = '#fff'; ctx.fillRect(-6, -28, 26, 8)
  ctx.fillStyle = '#ff7a3a'; ctx.fillRect(-6, -28, 9, 8); ctx.fillRect(11, -28, 9, 8)
  ctx.restore()
}

// 달리는 사람 (옆모습). 발이 (x,y), s = 배율, face = 오른쪽
function drawRunner(o) {
  const { x, y, s = 1, color, phase = 0, amp = 1, lift = 0, pose = 'run' } = o
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  // 그림자
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath(); ctx.ellipse(0, 1, 16 * (1 - Math.min(0.4, lift / 150)), 4, 0, 0, 7); ctx.fill()
  ctx.translate(0, -lift)
  const L = 15
  let hipY = 30, lean = 0.18 + amp * 0.12, legs, arms
  const limb = (x0, y0, a, len, w, col) => { const x1 = x0 + Math.sin(a) * len, y1 = y0 + Math.cos(a) * len; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); return [x1, y1] }
  if (pose === 'run') {
    legs = [0, 1].map((i) => { const ph = phase + i * Math.PI; return { a: Math.sin(ph) * 0.95 * amp + 0.1, k: (0.25 + 0.95 * Math.max(0, Math.cos(ph))) * amp + 0.1 } })
    arms = [0, 1].map((i) => { const ph = phase + i * Math.PI; return { a: -Math.sin(ph) * 0.9 * amp, e: 1.25 } })
  } else if (pose === 'crouch') {
    hipY = 20; lean = 0.9
    legs = [{ a: 1.0, k: 1.6 }, { a: -0.3, k: 1.2 }]; arms = [{ a: 0.2, e: 0.1 }, { a: 0.35, e: 0.1 }]
  } else if (pose === 'set') {
    hipY = 31; lean = 0.7
    legs = [{ a: 0.5, k: 1.1 }, { a: -0.6, k: 0.2 }]; arms = [{ a: 0.15, e: 0.1 }, { a: 0.3, e: 0.1 }]
  } else if (pose === 'hurdle') {
    lean = 0.55
    legs = [{ a: 1.45, k: 0.05 }, { a: -0.9, k: 1.9 }]; arms = [{ a: 1.2, e: 0.4 }, { a: -1.0, e: 0.6 }]
  } else if (pose === 'fly') {
    lean = 0.05; hipY = 30
    legs = [{ a: 1.35, k: 0.3 }, { a: 1.1, k: 0.5 }]; arms = [{ a: -2.2, e: 0.3 }, { a: -2.0, e: 0.3 }]
  } else if (pose === 'launch') {
    lean = 0.25
    legs = [{ a: 0.9, k: 1.4 }, { a: -0.5, k: 0.1 }]; arms = [{ a: -1.8, e: 0.3 }, { a: 1.4, e: 0.6 }]
  } else if (pose === 'throw') {
    lean = -0.25
    legs = [{ a: 0.7, k: 0.1 }, { a: -0.8, k: 0.1 }]; arms = [{ a: 2.2, e: 0.2 }, { a: -0.6, e: 0.4 }]
  } else if (pose === 'stumble') {
    lean = -0.25; legs = [{ a: 0.6, k: 0.4 }, { a: -0.2, k: 0.2 }]; arms = [{ a: -1.6, e: 0.5 }, { a: 1.5, e: 0.5 }]
  } else if (pose === 'cheer') {
    lean = 0; legs = [{ a: 0.1, k: 0 }, { a: -0.1, k: 0 }]; arms = [{ a: 2.8, e: 0.1 }, { a: -2.8, e: 0.1 }]
  } else { // idle
    lean = 0.05; legs = [{ a: 0.12, k: 0 }, { a: -0.12, k: 0 }]; arms = [{ a: 0.1, e: 0.3 }, { a: -0.1, e: 0.3 }]
  }
  const hipX = 0, hy = -hipY
  const shX = hipX + Math.sin(lean) * 22, shY = hy - Math.cos(lean) * 22
  const dark = shade(color, 0.7)
  // 뒤쪽 다리·팔
  const drawLeg = (lg, col) => { const k = limb(hipX, hy, lg.a, L, 6, col); const f = limb(k[0], k[1], lg.a - lg.k, L, 5, col); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(f[0] + 3, f[1], 5, 3, 0, 0, 7); ctx.fill() }
  const drawArm = (ar, col) => { const e = limb(shX, shY, ar.a, 11, 5, col); limb(e[0], e[1], ar.a + ar.e, 10, 4.5, SKIN) }
  drawLeg(legs[1], '#2b3a5a')
  drawArm(arms[1], dark)
  // 몸통
  ctx.strokeStyle = color; ctx.lineWidth = 13; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(hipX, hy); ctx.lineTo(shX, shY); ctx.stroke()
  ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'
  // 머리
  const hx = shX + Math.sin(lean) * 7 + 1, hy2 = shY - Math.cos(lean) * 7 - 2
  ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(hx, hy2, 7, 0, 7); ctx.fill()
  ctx.fillStyle = o.hair || '#2b2118'; ctx.beginPath(); ctx.arc(hx - 1, hy2 - 1.5, 7, Math.PI * 0.95, Math.PI * 2.1); ctx.fill()
  ctx.fillStyle = color; ctx.fillRect(hx - 7, hy2 - 2, 14, 2.5) // 머리띠
  // 앞쪽 다리·팔
  drawLeg(legs[0], '#33466e')
  drawArm(arms[0], color)
  ctx.restore()
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)))
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`
}

function drawRace(sim, t) {
  drawRaceMarks(sim)
  // 허들
  if (sim.hurdles.length) for (let lane = 0; lane < 4; lane++) for (const h of sim.hurdles) drawHurdle(worldX(h.x) + 8, LANE_C[lane] + 8, h.downs[lane], 0.9 + lane * 0.05)
  // 선수 (뒤 레인부터)
  for (const r of sim.runners) {
    const sc = 0.9 + r.lane * 0.06
    const y = LANE_C[r.lane] + 10
    const air = sim.height(r)
    let pose = 'run'
    if (sim.phase === 'marks') pose = 'crouch'
    else if (sim.phase === 'set') pose = 'set'
    else if (r.air > 0) pose = 'hurdle'
    else if (r.stun > 0 && r.hits) pose = 'stumble'
    else if (r.finished && r.v < 1.5) pose = 'cheer'
    else if (r.finished) pose = 'run'
    const sp = r.v
    r._ph = (r._ph || 0) + sp * 0.036 * (r.air > 0 ? 0.3 : 1) + (sim.phase === 'run' ? 0 : 0)
    const amp = Math.min(1.1, 0.35 + sp / 11)
    drawRunner({ x: worldX(r.x) + 4, y, s: sc * 1.0, color: LANE_COL[r.lane], phase: r._ph, amp, lift: air * PPM * 0.7, pose, hair: r.me ? '#2b1a10' : ['#3a2a1a', '#c8a050', '#1a1a2a', '#7a3a2a'][r.lane] })
    if (r.me) {
      const px = worldX(r.x) + 4
      ctx.fillStyle = '#ffd23f'
      ctx.beginPath(); ctx.moveTo(px, y - 82 * sc); ctx.lineTo(px - 7, y - 94 * sc); ctx.lineTo(px + 7, y - 94 * sc); ctx.closePath(); ctx.fill()
    }
    // 이름표 (결승 후)
    if (!r.me && sim.phase === 'run') { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(r.name, worldX(r.x) + 4, y - 68 * sc) }
    // 발자국 먼지
    if (sim.phase === 'run' && sp > 5 && Math.random() < sp * 0.004) particles.push({ x: r.x, y: 0, lane: r.lane, vx: -1 - Math.random(), vy: 0.8 + Math.random(), t: 0, max: 0.4, color: '#d9b08a', r: 2 + Math.random() * 2, wx: true })
  }
  // 파티클
  drawParticles(0)
}

function drawParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.t += dt
    if (p.t > p.max) { particles.splice(i, 1); continue }
    ctx.globalAlpha = 1 - p.t / p.max
    ctx.fillStyle = p.color
    if (p.lane === 'c') { const x = p.sx + p.vx * p.t, y = p.sy + p.vy * p.t; ctx.fillRect(x, y, p.r, p.r * 0.6) }
    else {
      const baseY = p.lane === 'f' ? 470 : (LANE_C[p.lane] || 440) + 8
      const x = worldX(p.x + p.vx * p.t), y = baseY - (p.vy * p.t - 4 * p.t * p.t) * PPM * 0.4
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, 7); ctx.fill()
    }
  }
  ctx.globalAlpha = 1
}

// ---------- 필드 경기 그리기 ----------
function drawField(sim, t) {
  const isJump = sim.id === 'longjump'
  const yG = 448 // 선수 발 y
  // 파울 선 / 발구름판
  const lx = worldX(sim.line)
  if (isJump) {
    // 발구름판 + 모래 구덩이
    ctx.fillStyle = '#fff'; ctx.fillRect(lx, 350, PPM * 0.3, 148)
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(lx - PPM * 0.2, 350, PPM * 0.2, 148)
    const px0 = worldX(sim.line + 1.2), px1 = worldX(sim.line + 12)
    ctx.fillStyle = '#e8d098'; ctx.fillRect(px0, 350, px1 - px0, 148)
    ctx.fillStyle = 'rgba(160,120,60,0.25)'
    for (let i = 0; i < 40; i++) { const x = px0 + ((i * 97) % (px1 - px0)); ctx.fillRect(x, 355 + ((i * 53) % 138), 3, 2) }
    ctx.strokeStyle = '#a8803a'; ctx.lineWidth = 3; ctx.strokeRect(px0, 350, px1 - px0, 148)
    // 거리 눈금
    ctx.fillStyle = 'rgba(70,40,10,0.7)'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'
    for (let m = 2; m <= 11; m++) { const x = worldX(sim.line + m); ctx.fillRect(x, 350, 1.5, 148); ctx.fillText(`${m}m`, x, 366) }
  } else {
    // 던지기 선(호)
    ctx.fillStyle = '#fff'; ctx.fillRect(lx, 350, PPM * 0.3, 148)
    ctx.fillStyle = '#3c8a44'; ctx.fillRect(lx + 14, 350, LW * 20, 148)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    for (let m = 10; m <= 110; m += 10) { const x = worldX(sim.line + m); ctx.fillRect(x, 350, 2, 148); ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText(`${m}m`, x, 366); ctx.fillStyle = 'rgba(255,255,255,0.25)' }
  }
  // 이전 기록 깃발
  sim.results.forEach((r, i) => {
    if (r.foul) return
    const x = worldX(sim.line + r.dist)
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, 410, 2, 40)
    ctx.fillStyle = i === sim.results.length - 1 && sim.phase !== 'ready' && sim.phase !== 'run' ? '#ff5a4a' : '#ffb347'; ctx.beginPath(); ctx.moveTo(x, 410); ctx.lineTo(x + 20, 416); ctx.lineTo(x, 422); ctx.fill()
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(r.dist.toFixed(1), x + 8, 404)
  })
  // 선수
  const p = sim.p
  let pose = 'run', lift = 0
  const sp = p.v
  cur._ph = (cur._ph || 0) + sp * 0.036
  let x = worldX(p.x) + 4
  let jx = x
  if (sim.phase === 'ready') pose = 'idle'
  else if (sim.phase === 'air') {
    const f = sim.flight
    const s = Math.min(1, f.t / f.dur)
    if (isJump) {
      const hmax = 0.5 + f.dist * 0.07
      lift = 4 * hmax * s * (1 - s) * PPM * 0.9
      pose = s < 0.15 ? 'launch' : s > 0.8 ? 'fly' : 'fly'
      x = worldX(f.x0 + s * (f.dist + sim.line - f.x0)) + 4
    } else { pose = 'throw'; x = worldX(f.x0) + 4 + 8 }
  } else if (sim.phase === 'landed') {
    if (isJump) {
      const c = sim.cur
      x = worldX(c && !c.foul ? sim.line + c.dist : p.x) + 4
      pose = 'idle'
    } else pose = sim.cur && !sim.cur.foul ? 'cheer' : 'idle'
  }
  drawRunner({ x, y: yG + 10, s: 1.05, color: '#ff5a4a', phase: cur._ph, amp: Math.min(1.1, 0.35 + sp / 11), lift, pose })
  const px = x
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(px, yG - 78); ctx.lineTo(px - 7, yG - 90); ctx.lineTo(px + 7, yG - 90); ctx.closePath(); ctx.fill()
  // 창
  if (!isJump) {
    if (sim.phase === 'run' || sim.phase === 'ready') {
      ctx.strokeStyle = '#d8d0a0'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(x - 24, yG - 58); ctx.lineTo(x + 34, yG - 78); ctx.stroke()
      ctx.strokeStyle = '#c0c8d8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 34, yG - 78); ctx.lineTo(x + 42, yG - 80.5); ctx.stroke()
    } else if (sim.phase === 'air') {
      const j = jav(sim)
      ctx.save(); ctx.translate(j.x, j.y); ctx.rotate(j.ang)
      ctx.strokeStyle = '#e8e0b0'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.stroke()
      ctx.fillStyle = '#c0c8d8'; ctx.beginPath(); ctx.moveTo(34, -2.5); ctx.lineTo(46, 0); ctx.lineTo(34, 2.5); ctx.fill()
      ctx.restore()
    } else if (sim.phase === 'landed' && sim.cur && !sim.cur.foul) {
      const lx2 = worldX(sim.line + sim.cur.dist)
      ctx.save(); ctx.translate(lx2, 466); ctx.rotate(-0.75)
      ctx.strokeStyle = '#e8e0b0'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(8, 0); ctx.stroke()
      ctx.restore()
    }
  }
  drawParticles(0)
}
// 창 비행 궤적 (화면 좌표)
function jav(sim) {
  const f = sim.flight
  const s = Math.min(1, f.t / f.dur)
  const landX = sim.line + f.dist
  const wx = f.x0 + 0.6 + s * (landX - f.x0 - 0.6)
  const th = (f.deg * Math.PI) / 180
  const hmaxM = (f.dist / 4) * Math.tan(th)
  const k = Math.min(1, 240 / (hmaxM * PPM + 1))
  const hpx = 4 * hmaxM * s * (1 - s) * PPM * k
  const slope = (4 * hmaxM * (1 - 2 * s) * PPM * k) / Math.max(1, (landX - f.x0) * PPM)
  return { x: worldX(wx) + 4, y: 392 - hpx + (1 - s) * 0, ang: -Math.atan(slope) }
}

// ---------- HUD ----------
function drawHud(t) {
  const sim = cur.sim, race = cur.ev.kind === 'race'
  // 상단 패널
  ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(12, 10, 250, 54, 12); ctx.fill()
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'left'
  ctx.fillText(`${cur.ev.icon} ${cur.ev.name}`, 24, 34)
  ctx.fillStyle = '#9db4d4'; ctx.font = '12px sans-serif'
  ctx.fillText(race ? `상대: ${DIFFS[save.diff].name}${tour ? `  ·  종합 ${tour.idx + 1}/4` : ''}` : `${sim.attempt} / ${sim.attempts} 번째 시도${tour ? `  ·  종합 ${tour.idx + 1}/4` : ''}`, 24, 54)
  const p = race ? sim.player : sim.p
  // 속도 게이지
  const gx = 12, gy = LH - 62, gw = 250
  ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(gx, gy, gw, 50, 12); ctx.fill()
  const frac = Math.min(1, p.v / 11)
  const gr = ctx.createLinearGradient(gx + 12, 0, gx + gw - 12, 0)
  gr.addColorStop(0, '#4ac0ff'); gr.addColorStop(0.6, '#7be07a'); gr.addColorStop(1, '#ff7a3a')
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(gx + 12, gy + 28, gw - 24, 10)
  ctx.fillStyle = gr; ctx.fillRect(gx + 12, gy + 28, (gw - 24) * frac, 10)
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'
  ctx.fillText(`속도 ${(p.v * 3.6).toFixed(1)} km/h`, gx + 14, gy + 20)
  // 좌우 키 표시 (다음에 눌러야 할 쪽 강조)
  const next = p.last === 'L' ? 'R' : 'L'
  const kx = gx + gw - 74
  for (const [i, side] of [['0', 'L'], ['1', 'R']]) {
    const x = kx + Number(i) * 34
    const on = keyFlash[side] > 0
    ctx.fillStyle = on ? '#ffd23f' : next === side ? 'rgba(255,210,63,0.35)' : 'rgba(255,255,255,0.15)'
    ctx.beginPath(); ctx.roundRect(x, gy + 6, 28, 18, 5); ctx.fill()
    ctx.fillStyle = on ? '#2a1206' : '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'
    ctx.fillText(side === 'L' ? '◀' : '▶', x + 14, gy + 20)
  }
  if (race) {
    // 시간
    const tt = sim.phase === 'run' ? sim.phaseT : sim.phase === 'done' ? sim.player.finishT : 0
    const showT = sim.player.finished ? sim.player.finishT : tt + (sim.phase === 'run' ? sim.penalty : 0)
    ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(LW / 2 - 80, 10, 160, 46, 12); ctx.fill()
    ctx.fillStyle = '#fff'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'center'
    ctx.fillText(showT.toFixed(2), LW / 2, 44)
    // 진행 바
    const bx = LW - 340, by = 20, bw = 200
    ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(bx - 12, 10, bw + 24, 46, 12); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(bx, by + 18, bw, 4)
    for (const r of sim.runners) { ctx.fillStyle = LANE_COL[r.lane]; ctx.beginPath(); ctx.arc(bx + Math.min(1, r.x / sim.length) * bw, by + 20, r.me ? 7 : 5, 0, 7); ctx.fill(); if (r.me) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke() } }
    ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText('🏁', bx + bw + 4, by + 8)
    ctx.textAlign = 'left'; ctx.fillText('출발', bx, by + 8)
    // 순위
    if (sim.phase === 'run') {
      const order = [...sim.runners].sort((a, b) => b.x - a.x)
      const rank = order.indexOf(sim.player) + 1
      ctx.fillStyle = rank === 1 ? '#ffd23f' : '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'right'
      ctx.fillText(`${rank}위`, LW - 22, 88)
    }
    // 허들 안내
    if (sim.hurdles.length && sim.phase === 'run' && !p.finished && p.air <= 0) {
      const nx = sim.hurdles.find((h) => h.x > p.x)
      if (nx) {
        const d = nx.x - p.x
        if (d < 4.5 && d > 0) {
          const k = 1 - d / 4.5
          ctx.fillStyle = `rgba(255,210,63,${0.25 + 0.5 * k})`
          ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'
          ctx.fillText(d < Math.max(1.6, p.v * 0.33) ? '지금! Space' : 'Space 준비', LW / 2, 130)
        }
      }
    }
  } else {
    // 선까지 거리 + 각도 게이지
    const d = sim.line - p.x
    ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(LW / 2 - 100, 10, 200, 46, 12); ctx.fill()
    ctx.textAlign = 'center'
    if (sim.phase === 'run' || sim.phase === 'ready') {
      ctx.fillStyle = d < 3 ? '#ffd23f' : '#fff'; ctx.font = 'bold 22px sans-serif'
      ctx.fillText(d > 0 ? `선까지 ${d.toFixed(1)}m` : '지금 Space!', LW / 2, 42)
    } else {
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'
      ctx.fillText(sim.cur ? (sim.cur.foul ? '파울' : fmtD(sim.cur.dist)) : `${sim.flight ? sim.flight.deg.toFixed(0) : ''}°`, LW / 2, 42)
    }
    // 각도 게이지 (반원)
    if (sim.phase === 'run' || sim.phase === 'ready') drawAngleGauge(sim)
    // 이전 기록 목록
    if (sim.results.length) {
      ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(LW - 150, 10, 138, 24 + sim.results.length * 20, 12); ctx.fill()
      ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      sim.results.forEach((r, i) => { ctx.fillStyle = r.foul ? '#ff8a7a' : '#fff'; ctx.fillText(`${i + 1}차  ${r.foul ? '파울' : r.dist.toFixed(2) + 'm'}`, LW - 138, 34 + i * 20) })
    }
    // 선 경고
    if ((sim.phase === 'run') && d < 6 && d > -BOARD) {
      ctx.fillStyle = 'rgba(255,90,70,0.7)'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText(d > 0 ? '▼ 흰 선 ▼' : '선 넘는 중! 지금!', LW / 2, 96)
    }
    if (sim.phase === 'landed' && sim.phaseT > 0.5) {
      ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText(sim.attempt >= sim.attempts ? 'Enter / 클릭: 결과 보기' : 'Enter / 클릭: 다음 시도', LW / 2, 500)
    }
  }
}
function drawAngleGauge(sim) {
  const g = GAUGE[sim.id]
  const R = 92
  const cx = LW - 168, cy = LH - 38
  ctx.fillStyle = 'rgba(10,20,36,0.82)'; ctx.beginPath(); ctx.roundRect(cx - 18, cy - R - 38, R + 36 + 24, R + 38 + 28, 14); ctx.fill()
  const ang = (deg) => -((deg * Math.PI) / 180)
  ctx.lineCap = 'butt'
  ctx.lineWidth = 16
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(cx, cy, R, ang(g.hi), ang(g.lo), false); ctx.stroke()
  ctx.strokeStyle = '#5be07a'; ctx.beginPath(); ctx.arc(cx, cy, R, ang(g.good[1]), ang(g.good[0]), false); ctx.stroke()
  const deg = sim.angleNow()
  const inGood = deg >= g.good[0] && deg <= g.good[1]
  ctx.strokeStyle = inGood ? '#b8ffc8' : '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang(deg)) * (R + 8), cy + Math.sin(ang(deg)) * (R + 8)); ctx.stroke()
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 7); ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = inGood ? '#5be07a' : '#fff'; ctx.font = 'bold 22px sans-serif'
  ctx.fillText(`${deg.toFixed(0)}°`, cx + 20, cy - 8)
  ctx.fillStyle = '#9db4d4'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText('초록일 때 Space!', cx + (R + 24) / 2 - 8, cy - R - 20)
}

function drawBanner(dt) {
  if (!banner) return
  banner.t += dt
  if (banner.t > banner.max) { banner = null; return }
  if (!banner.text) return
  const k = banner.t / banner.max
  const a = k < 0.1 ? k / 0.1 : k > 0.8 ? (1 - k) / 0.2 : 1
  ctx.save(); ctx.globalAlpha = Math.max(0, a)
  ctx.textAlign = 'center'
  const size = banner.big ? 64 : 46
  ctx.font = `800 ${size}px sans-serif`
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(10,20,36,0.85)'
  const y = banner.big ? 220 : 200
  ctx.strokeText(banner.text, LW / 2, y)
  ctx.fillStyle = banner.bad ? '#ff7a6a' : '#ffd23f'
  ctx.fillText(banner.text, LW / 2, y)
  ctx.restore()
}

// ======================= 메인 루프 =======================
let last = performance.now()
let tAcc = 0
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  tAcc += dt
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
  ctx.fillStyle = '#08101e'; ctx.fillRect(0, 0, window.innerWidth, window.innerHeight)
  ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * OX, DPR * OY)
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, LW, LH); ctx.clip()
  if (cur && (mode === 'play' || mode === 'result' || mode === 'intro')) {
    if (mode === 'play' && !paused) update(dt)
    render(dt)
  } else {
    // 메뉴 뒤 배경: 경기장 풍경
    cam.x = tAcc * 1.5
    drawBackgroundOnly(tAcc)
  }
  ctx.restore()
  requestAnimationFrame(frame)
}
function drawBackgroundOnly(t) {
  const saveCur = cur
  cur = null
  drawBackground(t, 'menu')
  ctx.fillStyle = '#3c8a44'; ctx.fillRect(0, 336, LW, 6)
  const tg = ctx.createLinearGradient(0, TRACK_Y, 0, 520); tg.addColorStop(0, '#d0603f'); tg.addColorStop(1, '#a8432b')
  ctx.fillStyle = tg; ctx.fillRect(0, TRACK_Y + 4, LW, 190)
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i <= 4; i++) ctx.fillRect(0, 345 + i * 38 - 1, LW, 2)
  ctx.fillStyle = '#2f7a3a'; ctx.fillRect(0, 524, LW, 20)
  cur = saveCur
}
function update(dt) {
  const sim = cur.sim
  sim.update(dt)
  for (const k in keyFlash) keyFlash[k] = Math.max(0, keyFlash[k] - dt)
  shake = Math.max(0, shake - dt)
  // 카메라
  const race = cur.ev.kind === 'race'
  let target
  if (race) target = Math.max(-3.5, Math.min(sim.length - 8, sim.player.x - 5))
  else if (sim.phase === 'air') {
    const f = sim.flight
    const s = Math.min(1, f.t / f.dur)
    const landX = sim.line + f.dist
    const wx = cur.id === 'longjump' ? f.x0 + s * (landX - f.x0) : f.x0 + 0.6 + s * (landX - f.x0 - 0.6)
    target = wx - 6
  } else if (sim.phase === 'landed') {
    const c = sim.cur
    target = (c && !c.foul ? sim.line + c.dist : sim.p.x) - 7
  } else target = sim.p.x - 5
  cam.x += (target - cam.x) * Math.min(1, dt * (sim.phase === 'air' && cur.id === 'javelin' ? 6 : 4))
  // 배경 음악 강도
  if (race && sim.phase === 'run') bgm.setIntensity(Math.min(1, 0.5 + sim.player.v / 20))
  // 경기 종료 처리
  if (race) {
    if (sim.phase === 'done' && !doneHandled) { doneHandled = true; finishEvent() }
    // 결승 직후 환호
    if (sim.player.finished && !cur.shown) { cur.shown = true; banner = { text: `${sim.runners.filter((r) => r.finished).length}위 골인!`, t: 0, max: 1.6 }; sfx.cheer(1) }
  } else {
    if (sim.phase === 'done' && !doneHandled) { doneHandled = true; finishEvent() }
  }
}
function render(dt) {
  const sim = cur.sim
  ctx.save()
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16)
  drawBackground(tAcc, cur.ev.kind)
  drawTrackBase(tAcc)
  if (cur.ev.kind === 'race') drawRace(sim, tAcc)
  else drawField(sim, tAcc)
  // 파티클 갱신 (draw 안에서 dt 0 이므로 여기서 진행)
  for (const p of particles) p.t += dt
  ctx.restore()
  if (mode !== 'intro') { drawHud(tAcc); drawBanner(dt) }
}

buildMenu()
requestAnimationFrame(frame)
window.__tf = { get cur() { return cur }, get mode() { return mode }, startMode, launch, save: () => save, cam, onSimEvent }
