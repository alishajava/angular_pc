// 챔피언 로드 — 레이서 육성기: 화면 · 입력 (육성 로직은 career.js, 레이스는 race.js)
import * as C from './career.js'
import { createRaceView } from './race.js'
import { teamFor } from './racesim.js'
import { TRACKS, buildTrack } from './tracks.js'
import { TEAMS } from './car.js'
import { unlockAudio, toggleMute as toggleRaceMute, isMuted as raceMuted } from './sfx.js'
import { hubMusic } from './hubmusic.js'

const $ = (id) => document.getElementById(id)
const SAVE_KEY = 'racingcareer-v1'
let G = null
let meta = { endings: {}, diff: 0, best: 0, plays: 0 }
try { Object.assign(meta, JSON.parse(localStorage.getItem(SAVE_KEY + '-meta') || '{}')) } catch { /* noop */ }
const saveMeta = () => { try { localStorage.setItem(SAVE_KEY + '-meta', JSON.stringify(meta)) } catch { /* noop */ } }
const saveGame = () => { try { if (G && G.phase !== 'ending') localStorage.setItem(SAVE_KEY, C.serialize(G)); else localStorage.removeItem(SAVE_KEY) } catch { /* noop */ } }
const loadGame = () => { try { const t = localStorage.getItem(SAVE_KEY); return t ? C.deserialize(t) : null } catch { return null } }

const COLORS = ['#ff4a3a', '#2f8cff', '#ffd23f', '#3ec27a', '#ff8a2a', '#b46bff', '#ff6ab0', '#e8e8ee']
const fmtT = (s) => { const ms = Math.round(s * 1000); return `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}` }

// ---------- 화면 전환 ----------
const SCREENS = ['title', 'create', 'hub', 'brief', 'ending', 'gallery']
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('on', s === id)
  $('modal').classList.remove('on')
  window.scrollTo(0, 0)
  if (id === 'hub' || id === 'brief') hubMusic.start()
}
function modal(html) { $('modalBox').innerHTML = html; $('modal').classList.add('on') }
function closeModal() { $('modal').classList.remove('on') }

// ---------- 타이틀 ----------
function renderTitle() {
  const g = loadGame()
  $('bCont').disabled = !g
  $('bCont').textContent = g ? `↻ 이어하기 (${g.name} · ${C.STAGES[g.stage].name})` : '↻ 이어하기'
  show('title')
}
$('bNew').onclick = () => { unlockAudio(); hubMusic.start(); renderCreate() }
$('bCont').onclick = () => { unlockAudio(); hubMusic.start(); const g = loadGame(); if (g) { G = g; resume() } }
$('bGal').onclick = () => renderGallery('title')
$('bHome').onclick = () => { if (!raceActive) renderTitle() }
$('bMute').onclick = () => { unlockAudio(); const m = !hubMusic.muted; hubMusic.setMuted(m); if (raceMuted() !== m) toggleRaceMute(); $('bMute').textContent = m ? '🔇' : '🔊' }
$('bMute').textContent = hubMusic.muted ? '🔇' : '🔊'

// ---------- 캐릭터 만들기 ----------
let cr = { trait: 'genius', model: 'max', color: COLORS[0], diff: 0 }
function renderCreate() {
  cr.diff = meta.diff || 0
  const draw = () => {
    $('optTrait').innerHTML = C.TRAITS.map((t) => `<div class="opt ${cr.trait === t.id ? 'sel' : ''}" data-t="${t.id}"><b>${t.icon} ${t.name}</b><div class="d">${t.desc}</div></div>`).join('')
    $('optModel').innerHTML = C.MODELS.map((m) => `<div class="opt ${cr.model === m.id ? 'sel' : ''}" data-m="${m.id}"><b>${m.icon} ${m.name}</b><div class="d">${m.desc}<br><span class="gold">특전: ${m.perkText}</span></div></div>`).join('')
    $('optColor').innerHTML = COLORS.map((c) => `<i style="background:${c}" class="${cr.color === c ? 'sel' : ''}" data-c="${c}"></i>`).join('')
    $('optDiff').innerHTML = C.DIFFS.map((d, i) => `<div class="opt ${cr.diff === i ? 'sel' : ''}" data-d="${i}"><b>${d.name}</b><div class="d">${d.desc}</div></div>`).join('')
    for (const el of $('optTrait').children) el.onclick = () => { cr.trait = el.dataset.t; draw() }
    for (const el of $('optModel').children) el.onclick = () => { cr.model = el.dataset.m; draw() }
    for (const el of $('optColor').children) el.onclick = () => { cr.color = el.dataset.c; draw() }
    for (const el of $('optDiff').children) el.onclick = () => { cr.diff = Number(el.dataset.d); draw() }
  }
  draw()
  show('create')
}
$('bBack').onclick = renderTitle
$('bStart').onclick = () => {
  unlockAudio()
  const name = ($('inName').value || '하루').trim().slice(0, 8) || '하루'
  meta.diff = cr.diff; meta.plays++; saveMeta()
  G = C.newGame({ name, trait: cr.trait, color: cr.color, diff: cr.diff, model: cr.model })
  plan = []
  saveGame()
  renderHub()
  const md = C.modelOf(G)
  modal(`<h2>🏁 ${name}의 이야기가 시작돼요</h2><p style="line-height:1.7">어릴 적부터 엔진 소리를 좋아하던 ${name}. 오늘 동네 카트장에서 처음 핸들을 잡았다. 롤모델은 <b class="gold">${md.icon} ${md.name}</b> — ${md.tip}</p><p class="sub">훈련으로 능력을 키우고, 시즌 마지막 레이스에서 <b class="gold">목표 순위</b>를 넘으면 다음 무대로 올라가요. 순위가 모자라면… 다른 인생이 기다리고 있죠. 목표는 <b class="gold">F1 월드 챔피언</b>!<br>특전: ${md.perkText}</p><div class="row"><button class="pri" id="mOk">시작하기</button></div>`)
  $('mOk').onclick = closeModal
}
function resume() {
  if (G.phase === 'briefing') renderBrief()
  else renderHub()
}

// ---------- 아바타 그림 ----------
const SKIN = ['#f3cfa8', '#e8b98a', '#f6d9bf']
function hashStr(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
function drawAvatar() {
  const cv = $('avatar')
  const g = cv.getContext('2d')
  const W = cv.width, H = cv.height
  const st = C.stageOf(G)
  const h = hashStr(G.name)
  const age = C.ageOf(G)
  g.clearRect(0, 0, W, H)
  // 배경(단계별 풍경)
  const sky = g.createLinearGradient(0, 0, 0, H)
  const themes = { kart: ['#8fd0ff', '#d8f0ff'], f5: ['#79b8ff', '#c8e4ff'], f4: ['#7aa0e8', '#c0d4f6'], f3: ['#6a8ad0', '#b0c0ea'], f2: ['#4a5a9a', '#a0aad8'], f1: ['#2a2a5a', '#8a7ab8'] }
  const th = themes[st.id.startsWith('f1') ? 'f1' : st.id]
  sky.addColorStop(0, th[0]); sky.addColorStop(1, th[1])
  g.fillStyle = sky; g.fillRect(0, 0, W, H)
  // 먼 관중석 / 건물
  g.fillStyle = 'rgba(40,50,80,0.35)'
  for (let i = 0; i < 9; i++) g.fillRect(i * 28 - 4, 120 - ((i * 37) % 40), 22, 100)
  if (st.id === 'kart') { g.fillStyle = '#ff7a3a'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(20 + i * 62, 214); g.lineTo(30 + i * 62, 214); g.lineTo(25 + i * 62, 190); g.fill() } }
  // 트랙
  g.fillStyle = '#3a3f4a'; g.fillRect(0, 214, W, 60)
  g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 6; i++) g.fillRect(i * 44 + 6, 236, 24, 4)
  // 몸
  const team = TEAMS[st.team]
  const kid = age < 13 ? 1 : age < 16 ? 0.9 : 0.8 // 어릴수록 머리가 커 보인다
  const cx = W / 2
  const bodyY = 168
  g.fillStyle = team.body
  g.beginPath(); g.ellipse(cx, bodyY + 76, 78 * (age < 13 ? 0.82 : 1), 78, 0, Math.PI, 0); g.fill()
  g.fillRect(cx - 78 * (age < 13 ? 0.82 : 1), bodyY + 76, 156 * (age < 13 ? 0.82 : 1), 40)
  g.fillStyle = team.accent; g.fillRect(cx - 7, bodyY + 20, 14, 100)
  g.fillStyle = G.color; g.beginPath(); g.arc(cx - 34, bodyY + 60, 9, 0, 7); g.fill()
  g.fillStyle = '#fff'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText(st.id.toUpperCase().slice(0, 3), cx + 38, bodyY + 64)
  // 목 + 머리
  const sk = SKIN[h % 3]
  g.fillStyle = sk; g.fillRect(cx - 12, bodyY - 4, 24, 26)
  const hr = 46 * kid
  const hy = bodyY - 30
  g.fillStyle = sk; g.beginPath(); g.arc(cx, hy, hr, 0, 7); g.fill()
  // 머리카락
  const hairs = ['#2b2118', '#6a4326', '#c9a050', '#161616']
  g.fillStyle = hairs[(h >> 3) % 4]
  const style = (h >> 5) % 3
  g.beginPath(); g.arc(cx, hy - 4, hr + 2, Math.PI * 1.02, Math.PI * 1.98); g.fill()
  if (style === 1) { g.fillRect(cx - hr - 2, hy - 6, 10, 26); g.fillRect(cx + hr - 8, hy - 6, 10, 26) }
  if (style === 2) { g.beginPath(); g.arc(cx + hr - 2, hy - hr + 6, 12, 0, 7); g.fill() }
  // 머리띠(내 색)
  g.fillStyle = G.color; g.fillRect(cx - hr, hy - hr * 0.42, hr * 2, 8)
  // 표정
  const tired = G.stress >= 70, happy = G.stress < 35
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx - 16 * kid, hy + 2, 8, tired ? 5 : 8, 0, 0, 7); g.ellipse(cx + 16 * kid, hy + 2, 8, tired ? 5 : 8, 0, 0, 7); g.fill()
  g.fillStyle = '#25303f'; g.beginPath(); g.arc(cx - 15 * kid, hy + 3, 4, 0, 7); g.arc(cx + 17 * kid, hy + 3, 4, 0, 7); g.fill()
  g.strokeStyle = '#3a2a22'; g.lineWidth = 3; g.lineCap = 'round'
  g.beginPath(); g.moveTo(cx - 24 * kid, hy - (tired ? 8 : 13)); g.lineTo(cx - 8 * kid, hy - (tired ? 12 : 12)); g.moveTo(cx + 8 * kid, hy - 12); g.lineTo(cx + 24 * kid, hy - (tired ? 8 : 13)); g.stroke()
  g.beginPath()
  if (happy) { g.arc(cx, hy + 18, 12, 0.15, Math.PI - 0.15) } else if (tired) { g.arc(cx, hy + 30, 10, Math.PI * 1.15, Math.PI * 1.85) } else { g.moveTo(cx - 9, hy + 24); g.lineTo(cx + 9, hy + 24) }
  g.stroke()
  g.fillStyle = 'rgba(255,120,120,0.35)'; g.beginPath(); g.arc(cx - 28 * kid, hy + 16, 7, 0, 7); g.arc(cx + 28 * kid, hy + 16, 7, 0, 7); g.fill()
  if (tired) { g.fillStyle = '#8fd0ff'; g.beginPath(); g.moveTo(cx + hr + 4, hy - 20); g.quadraticCurveTo(cx + hr + 12, hy - 6, cx + hr + 4, hy - 2); g.quadraticCurveTo(cx + hr - 4, hy - 8, cx + hr + 4, hy - 20); g.fill() }
  // 헬멧(옆구리)
  g.fillStyle = G.color; g.beginPath(); g.arc(W - 44, H - 34, 24, Math.PI, 0); g.lineTo(W - 20, H - 24); g.lineTo(W - 68, H - 24); g.fill()
  g.fillStyle = '#10151e'; g.fillRect(W - 62, H - 40, 34, 12)
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(W - 58, H - 38, 14, 3)
}

// ---------- 허브(육성) ----------
let plan = []
function statBar(k) {
  const v = Math.round(G.stats[k])
  return `<div class="bar" title="${C.STAT_DESC[k]}"><span>${C.STAT_ICON[k]} ${C.STAT_NAME[k]}</span><div class="t"><i style="width:${v}%"></i></div><span class="v">${v}</span></div>`
}
function renderHub() {
  if (G.phase === 'briefing') return renderBrief()
  const st = C.stageOf(G)
  plan = plan.filter(Boolean).slice(0, 2)
  drawAvatar()
  $('whoName').textContent = G.name
  $('whoAge').textContent = `${C.ageOf(G)}세`
  $('whoStage').textContent = `${st.name} · ${st.place}`
  $('goal').innerHTML = `🎯 <b>${st.name} 시즌 최종전 ${C.needRank(G)}위 이내</b><br><span class="sub">${G.stage === C.FINAL_STAGE ? '넘으면 월드 챔피언!' : '넘으면 다음 무대로 진급'}${G.diff === 0 ? ' (쉬움 보정 포함)' : ''}<br>🌟 인지도 ${C.sponsorFame(G)} 이상이면 ${C.needRank(G) + 1}위도 후원사 추천 진급</span>`
  $('road').innerHTML = C.STAGES.map((_, i) => `<i class="${i < G.stage ? 'done' : i === G.stage ? 'now' : ''}"></i>`).join('')
  $('roadLbl').textContent = '카트 → F5 → F4 → F3 → F2 → F1 (신인·2년차·챔피언)'
  $('bars').innerHTML = C.STAT_KEYS.map(statBar).join('')
  const stress = Math.round(G.stress)
  $('resBars').innerHTML = `<div class="bar"><span>💰 자금</span><span class="money" style="grid-column: 2 / 4">${G.money}</span></div>
    <div class="bar stress" title="높으면 훈련 효율이 떨어지고 레이스에서 핸들이 떨려요"><span>😣 스트레스</span><div class="t"><i style="width:${stress}%"></i></div><span class="v">${stress}</span></div>
    <div class="bar"><span>💴 월 수입</span><span class="sub" style="grid-column: 2 / 4">+${C.monthlyIncome(G)} / 생활·정비 -${C.livingCost(G)}</span></div>`
  renderParts('parts')
  const left = st.prep - G.month
  $('monthSub').textContent = `— 시즌 최종전까지 ${left}개월`
  renderSlots()
  renderActs()
  const ct = C.coachTip(G)
  $('tip').innerHTML = G.turns === 0 ? '💡 아래에서 활동 <b>2개</b>를 고른 뒤 「한 달 보내기」를 눌러요. 처음엔 <b>실전 주행 연습</b>과 <b>시뮬레이터</b>가 좋아요.' : G.stress >= 70 ? '😣 스트레스가 높아요! <b>푹 쉬기</b>를 넣어 주세요. 번아웃이면 훈련 효과가 반으로 줄어요.' : `${ct.icon} <b>코치</b>: ${ct.text}`
  $('logBox').innerHTML = G.monthLog && G.monthLog.length ? `<b>지난 달</b><br>` + G.monthLog.map((l) => `<div ${l.bad ? 'style="color:#ff9a8a"' : ''}>${l.t}</div>`).join('') : '<span class="sub">아직 기록이 없어요. 첫 달을 시작해 보세요!</span>'
  show('hub')
}
function renderParts(target) {
  $(target).innerHTML = C.PARTS.map((p) => {
    const lv = G.car[p.id]
    const cost = C.partCost(p, lv, G.stage)
    const max = lv >= C.PART_MAX
    return `<div class="part"><div><b>${p.icon} ${p.name}</b> <span class="pips">${'■'.repeat(lv)}${'□'.repeat(C.PART_MAX - lv)}</span><div class="sub">${p.desc}</div></div><button data-p="${p.id}" ${max || cost > G.money ? 'disabled' : ''}>${max ? '최대' : `업그레이드 💰${cost}`}</button></div>`
  }).join('')
  for (const b of $(target).querySelectorAll('button[data-p]')) b.onclick = () => { const r = C.buyPart(G, b.dataset.p); saveGame(); if (G.phase === 'briefing') renderBrief(); else renderHub(); if (!r.ok) flash(r.msg) }
}
function flash(msg) { modal(`<p>${msg}</p><div class="row"><button class="pri" id="mOk">확인</button></div>`); $('mOk').onclick = closeModal }
function renderSlots() {
  const a = (id) => C.ACTIONS.find((x) => x.id === id)
  $('slots').innerHTML = [0, 1].map((i) => {
    const id = plan[i]
    const act = id && a(id)
    const nxt = !act && plan.length === i
    return `<button class="slot ${act ? 'fill' : ''} ${nxt ? 'next' : ''}" data-s="${i}">${act ? `<b>${act.icon} ${act.name}</b><div class="sub">눌러서 취소</div>` : `<span class="sub">${i === 0 ? '① 첫째 주' : '② 셋째 주'} — 활동을 고르세요</span>`}</button>`
  }).join('')
  for (const b of $('slots').children) b.onclick = () => { const i = Number(b.dataset.s); if (plan[i]) { plan.splice(i, 1); renderHub() } }
  $('bMonth').disabled = plan.length < 2
  $('bMonth').textContent = plan.length < 2 ? `활동을 ${2 - plan.length}개 더 고르세요` : '한 달 보내기 ▶'
}
function renderActs() {
  $('acts').innerHTML = C.ACTIONS.map((a) => {
    const can = C.canDo(G, a.id)
    const cost = C.actionCost(a, G.stage)
    const inc = C.actionIncome(a, G.stage)
    const poor = cost > G.money
    const eff = Object.entries(a.gain).map(([k, v]) => `${C.STAT_ICON[k]}${C.STAT_NAME[k]}+${v}`).join(' ')
    return `<button class="act" data-a="${a.id}" ${!can.ok ? 'disabled' : ''}><b>${a.icon} ${a.name}</b><div class="e">${eff}</div><div class="c ${poor ? 'bad' : ''}">${can.ok ? `${cost ? `💰-${cost} ` : ''}${inc ? `💰+${inc} ` : ''}😣${a.stress > 0 ? '+' : ''}${a.stress}` : can.why}</div><div class="c">${a.desc}</div></button>`
  }).join('')
  for (const b of $('acts').children) b.onclick = () => { if (plan.length >= 2) return; plan.push(b.dataset.a); renderHub() }
}
$('bMonth').onclick = () => {
  if (plan.length < 2) return
  const before = JSON.parse(JSON.stringify({ stats: G.stats, stress: G.stress, money: G.money }))
  const r = C.runMonth(G, plan)
  plan = []
  saveGame()
  const st = C.stageOf(G)
  const lines = r.lines.map((l) => `<div ${l.bad ? 'style="color:#ff9a8a"' : ''}>${l.t}</div>`).join('')
  modal(`<h2>📅 ${G.turns}번째 달 — 결과</h2><div style="line-height:1.8">${lines}</div><div class="row" style="margin-top:12px"><button class="pri" id="mNext">계속</button></div>`)
  $('mNext').onclick = () => { closeModal(); if (G.pendingEvent) openEvent(); else afterMonth() }
}
function afterMonth() { saveGame(); G.phase === 'briefing' ? renderBrief() : renderHub() }
function openEvent() {
  const ev = C.EVENTS.find((e) => e.id === G.pendingEvent)
  if (!ev) return afterMonth()
  modal(`<h2>📣 ${ev.title}</h2><p style="line-height:1.7">${C.eventText(G, ev)}</p><div class="choices">${ev.choices.map((c, i) => `<button data-i="${i}">${c.label}</button>`).join('')}</div>`)
  for (const b of $('modalBox').querySelectorAll('button[data-i]')) b.onclick = () => {
    const r = C.resolveEvent(G, ev, Number(b.dataset.i))
    saveGame()
    modal(`<h2>${ev.title}</h2><p style="line-height:1.7">${r.res}</p><div class="fx">${r.effects.map((e) => `<span>${e}</span>`).join('')}</div><div class="row"><button class="pri" id="mOk">확인</button></div>`)
    $('mOk').onclick = () => { closeModal(); afterMonth() }
  }
}

// ---------- 레이스 전 브리핑 ----------
const trackCache = {}
function drawMini(cv, trIdx) {
  const tr = trackCache[trIdx] || (trackCache[trIdx] = buildTrack(TRACKS[trIdx]))
  const g = cv.getContext('2d')
  g.clearRect(0, 0, cv.width, cv.height)
  const b = tr.bounds
  const sc = Math.min((cv.width - 30) / (b.maxX - b.minX), (cv.height - 30) / (b.maxY - b.minY))
  const ox = (cv.width - (b.maxX - b.minX) * sc) / 2, oy = (cv.height - (b.maxY - b.minY) * sc) / 2
  g.lineJoin = 'round'
  g.strokeStyle = '#2a3b5c'; g.lineWidth = 12; g.beginPath()
  tr.pts.forEach((p, k) => { const x = ox + (p.x - b.minX) * sc, y = oy + (p.y - b.minY) * sc; k ? g.lineTo(x, y) : g.moveTo(x, y) }); g.closePath(); g.stroke()
  g.strokeStyle = '#e8eefc'; g.lineWidth = 6; g.beginPath()
  tr.pts.forEach((p, k) => { const x = ox + (p.x - b.minX) * sc, y = oy + (p.y - b.minY) * sc; k ? g.lineTo(x, y) : g.moveTo(x, y) }); g.closePath(); g.stroke()
  const p0 = tr.pts[0]
  g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(ox + (p0.x - b.minX) * sc, oy + (p0.y - b.minY) * sc, 7, 0, 7); g.fill()
  return tr
}
function renderBrief() {
  const st = C.stageOf(G)
  const setup = C.raceSetup(G)
  const tr = drawMini($('miniMap'), setup.track)
  $('bTitle').textContent = `🏁 ${st.name} 시즌 최종전`
  $('bSub').textContent = `${st.place} · ${TRACKS[setup.track].name} · ${st.laps}랩 · ${G.name} ${C.ageOf(G)}세`
  $('trackSub').textContent = TRACKS[setup.track].desc
  const pwP = Math.round((setup.player.pw - 1) * 100), grP = Math.round((setup.player.gr - 1) * 100)
  const fat = Math.round(setup.player.fatigue * 100)
  $('cond').innerHTML = `<div class="fx"><span>출력 ${pwP >= 0 ? '+' : ''}${pwP}%</span><span>그립 ${grP >= 0 ? '+' : ''}${grP}%</span><span>출발 부스터 ${Math.round(setup.player.launch * 100)}%</span><span>충돌 피해 ×${setup.player.damageScale.toFixed(2)}</span>${fat > 0 ? `<span style="color:#ffb347">후반 피로 -${fat}%</span>` : ''}${G.stress >= 60 ? '<span style="color:#ff8a7a">😣 스트레스로 핸들 떨림</span>' : ''}</div>`
  renderParts('partsB')
  const ref = st.base * C.DIFFS[G.diff].ai
  const rating = (s) => Math.max(1, Math.min(5, Math.round(3 + (s - ref) / 0.02)))
  $('rivals').innerHTML = `<tr><th>#</th><th>선수</th><th>팀</th><th>실력</th></tr>` + setup.rivals.map((r, i) => `<tr class="${r.main ? 'rival' : ''}"><td>${i + 1}</td><td>${r.name}${r.main ? ' 🔥라이벌' : ''}</td><td>${TEAMS[teamFor(i < setup.grid ? i : i + 1, setup.team)].name}</td><td>${'★'.repeat(rating(r.skill))}${'☆'.repeat(5 - rating(r.skill))}</td></tr>`).join('') + `<tr class="me"><td>★</td><td>${G.name} (나)</td><td>${TEAMS[st.team].name}</td><td>?</td></tr>`
  const need = C.needRank(G)
  const sp = G.stage !== C.FINAL_STAGE ? `<br><span class="sub">🌟 인지도 ${G.stats.fame}/${C.sponsorFame(G)} — ${G.stats.fame >= C.sponsorFame(G) ? `${need + 1}위여도 후원사 추천으로 진급!` : `${need + 1}위일 때 후원사 추천을 받으려면 인지도가 더 필요해요`}</span>` : ''
  const gridTxt = `🏁 예선 결과: <b>${setup.grid + 1}번째</b> 출발 (능력치와 머신 성능이 반영돼요)`
  $('needBox').innerHTML = `${gridTxt}<br>🎯 <b>${need}위 이내</b>면 ${G.stage === C.FINAL_STAGE ? '월드 챔피언!' : '진급'}<br><span class="sub">못 넘으면 이 길은 끝… 다른 인생이 기다려요. 부품을 점검하세요!</span>${sp}`
  show('brief')
}
$('bRace').onclick = () => startRace()

// ---------- 레이스 ----------
const raceView = createRaceView($('raceCanvas'))
let raceActive = false
function startRace() {
  unlockAudio()
  hubMusic.stop()
  const setup = C.raceSetup(G)
  raceActive = true
  $('raceWrap').classList.add('on')
  $('topbtns').style.display = 'none'
  raceView.start(setup, onRaceDone)
}
function onRaceDone(r) {
  raceActive = false
  $('raceWrap').classList.remove('on')
  $('topbtns').style.display = ''
  const st = C.stageOf(G)
  const res = C.finishRace(G, r.rank)
  saveGame()
  hubMusic.start()
  const rows = r.order.map((o) => `<tr class="${o.you ? 'me' : o.main ? 'rival' : ''}"><td>${o.rank}</td><td>${o.you ? G.name + ' (나)' : o.name}${o.main ? ' 🔥' : ''}</td><td>${o.t ? fmtT(o.t) : '미완주'}</td></tr>`).join('')
  const head = r.forfeit ? '기권…' : r.rank === 1 ? '🏆 우승!' : `${r.rank}위`
  const table = `<table><tr><th>순위</th><th>선수</th><th>기록</th></tr>${rows}</table>`
  const rv = r.order.find((o) => o.main)
  const rivalTxt = rv ? `<span>🔥 라이벌 ${rv.name}: ${rv.rank}위${rv.rank > r.rank ? ' — 내가 앞섰다!' : rv.rank < r.rank ? ' — 졌다…' : ''}</span>` : ''
  const prize = `<div class="fx"><span>상금 💰+${res.prize}</span>${rivalTxt}${res.fameGain ? `<span>인지도 +${res.fameGain}</span>` : ''}</div>`
  if (res.kind === 'promote' || res.kind === 'sponsor') {
    const nx = C.STAGES[G.stage]
    modal(`<div class="center"><div class="big">${head}</div><div class="sub">${st.name} 시즌 최종전 (목표 ${res.need}위 이내)</div></div>${table}${prize}<div class="center" style="margin:12px 0"><div class="big gold">🎉 진급!</div><p>${res.kind === 'sponsor' ? `아깝게 ${r.rank}위였지만, 인지도 덕분에 <b>후원사의 추천</b>을 받아 ` : ''}<b>${nx.name}</b>에 진출해요! 새 후원금 💰+${res.bonus}</p><p class="sub">새 머신에 적응하느라 부품이 2단계 줄었어요.</p></div><div class="row" style="justify-content:center"><button class="pri" id="mOk">다음 무대로 ▶</button></div>`)
    $('mOk').onclick = () => { closeModal(); plan = []; renderHub() }
  } else if (res.kind === 'champion') {
    showEnding()
  } else {
    modal(`<div class="center"><div class="big">${head}</div><div class="sub">${st.name} 시즌 최종전 (목표 ${res.need}위 이내)</div></div>${table}<div class="center" style="margin:12px 0"><div class="big" style="color:#ff8a7a">목표 순위에 닿지 못했어요…</div><p class="sub">여기서 ${G.name}의 레이서 인생은 끝나고, 새로운 길이 열립니다.</p></div><div class="row" style="justify-content:center"><button class="pri" id="mOk">그 뒤 이야기 ▶</button></div>`)
    $('mOk').onclick = () => { closeModal(); showEnding() }
  }
}

// ---------- 엔딩 ----------
function showEnding() {
  const e = C.ENDING_BY_ID[G.ending]
  const first = !meta.endings[e.id]
  meta.endings[e.id] = (meta.endings[e.id] || 0) + 1
  const score = C.endingGrade(G)
  const newBest = score > (meta.best || 0)
  if (newBest) meta.best = score
  saveMeta()
  const sx = G.stats
  const total = C.ENDINGS.length
  const got = Object.keys(meta.endings).length
  $('endBox').innerHTML = `<div class="em">${e.icon}</div><div class="sub">${e.kind === 'win' ? 'HAPPY ENDING' : '또 다른 인생'}${first ? ' · <b class="gold">NEW 엔딩!</b>' : ''}</div><h1 style="margin:6px 0 10px" class="${e.kind === 'win' ? 'gold' : ''}">${e.title}</h1><p style="line-height:1.8;max-width:560px;margin:0 auto">${e.text.replace('당신', G.name)}</p>${e.kind === 'win' ? `<p class="sub">롤모델 ${C.modelOf(G).icon} ${C.modelOf(G).name} 처럼, 이제 ${G.name}의 이름이 누군가의 꿈이 되었다.</p>` : `<p class="sub">롤모델 ${C.modelOf(G).icon} ${C.modelOf(G).name} 의 영상은 지금도 가끔 다시 본다.</p>`}
    <div class="strip" style="margin:16px 0"></div>
    <div class="fx" style="justify-content:center">${C.STAT_KEYS.map((k) => `<span>${C.STAT_ICON[k]} ${C.STAT_NAME[k]} ${Math.round(sx[k])}</span>`).join('')}</div>
    <p class="sub">${G.name} · 도달 단계 ${C.STAGES[G.stage].name} · ${G.turns}개월 · 💰 ${G.money} · 평가 점수 <b class="gold">${score}</b>${newBest ? ' (최고 기록!)' : ''}</p>
    <p class="sub">엔딩 도감 ${got} / ${total}</p>
    <div class="row" style="justify-content:center"><button class="pri" id="eAgain">새 인생 시작</button><button id="eGal">🏅 엔딩 도감</button><button id="eTitle">타이틀</button></div>`
  saveGame()
  show('ending')
  $('eAgain').onclick = () => { renderCreate() }
  $('eGal').onclick = () => renderGallery('ending')
  $('eTitle').onclick = renderTitle
}
function renderGallery(back) {
  $('galSub').textContent = `${Object.keys(meta.endings).length} / ${C.ENDINGS.length} 수집 · 최고 평가 점수 ${meta.best || 0}`
  $('galGrid').innerHTML = C.ENDINGS.map((e) => {
    const n = meta.endings[e.id]
    return n ? `<div class="g"><div class="em">${e.icon}</div><b>${e.title}</b><div class="sub">${e.kind === 'win' ? '🏆 성공 엔딩' : '다른 인생'} · ${n}회</div></div>` : `<div class="g lock"><div class="em">❓</div><b>???</b><div class="sub">아직 만나지 못했어요</div></div>`
  }).join('')
  $('bGalBack').onclick = () => (back === 'ending' ? show('ending') : renderTitle())
  show('gallery')
}

renderTitle()
window.__rc = { get G() { return G }, C, set G(v) { G = v }, renderHub, renderBrief, startRace, raceView, onRaceDone, meta }
