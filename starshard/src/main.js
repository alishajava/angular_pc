import { Game, VIEW_W, VIEW_H } from './sim.js'
import { WEAPONS, PASSIVES, EVOLUTIONS, CHARACTERS, META, ACHIEVEMENTS, xpNeed } from './data.js'
import { sfx, unlock, toggleMute, isMuted, setBgm, setBgmState } from './sfx.js'

const $ = (id) => document.getElementById(id)
const cv = $('view')
const ctx = cv.getContext('2d')
const WIN_TIME = 720

// ---------- 저장 ----------
const KEY = 'starshard-v1'
const defSave = () => ({ gold: 0, meta: {}, owned: { luna: true }, ach: {}, life: { runs: 0, kills: 0, best: 0, wins: 0, bossKills: 0 }, sel: 'luna', endless: false })
let save = defSave()
try { save = { ...defSave(), ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* 무시 */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)) } catch { /* 무시 */ } }

// ---------- 화면 ----------
let W = 0, H = 0, DPR = 1, scale = 1
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1)
  W = window.innerWidth; H = window.innerHeight
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR)
  scale = Math.max(0.6, Math.min(W / VIEW_W, H / VIEW_H) * 1.0)
  if (W < 700) scale = Math.max(scale, 0.85)
}
window.addEventListener('resize', resize)
resize()

// ---------- 입력 ----------
const keys = new Set()
let joy = null
const joyEl = $('joy')
addEventListener('keydown', (e) => {
  unlock()
  if (e.code === 'KeyM') { $('btnMute').textContent = toggleMute() ? '🔇 소리' : '🔊 소리'; return }
  if (game && game.state === 'levelup') {
    if (e.code === 'Digit1' || e.code === 'Numpad1') pickChoice(0)
    else if (e.code === 'Digit2' || e.code === 'Numpad2') pickChoice(1)
    else if (e.code === 'Digit3' || e.code === 'Numpad3') pickChoice(2)
    else if (e.code === 'KeyR') doReroll()
    e.preventDefault()
    return
  }
  if (e.code === 'Escape' && game && (game.state === 'play')) { togglePause(); return }
  if (e.code === 'Escape' && paused) { togglePause(); return }
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
  keys.add(e.code)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => { keys.clear(); joy = null; joyEl.style.display = 'none' })
cv.addEventListener('pointerdown', (e) => {
  unlock()
  if (!game || game.state !== 'play' || paused) return
  joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }
  joyEl.style.display = 'block'
  joyEl.style.left = e.clientX - 65 + 'px'
  joyEl.style.top = e.clientY - 65 + 'px'
  joyEl.firstElementChild.style.transform = 'translate(0,0)'
  cv.setPointerCapture(e.pointerId)
})
cv.addEventListener('pointermove', (e) => {
  if (!joy || e.pointerId !== joy.id) return
  let dx = e.clientX - joy.x0, dy = e.clientY - joy.y0
  const l = Math.hypot(dx, dy), max = 50
  if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max }
  joy.dx = dx / max; joy.dy = dy / max
  joyEl.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`
})
const endJoy = (e) => { if (joy && e.pointerId === joy.id) { joy = null; joyEl.style.display = 'none' } }
cv.addEventListener('pointerup', endJoy)
cv.addEventListener('pointercancel', endJoy)
function readInput() {
  let dx = 0, dy = 0
  if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1
  if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1
  if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1
  if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1
  if (joy && (Math.abs(joy.dx) > 0.08 || Math.abs(joy.dy) > 0.08)) { dx = joy.dx; dy = joy.dy }
  window.__ssInput && ((dx = window.__ssInput.dx), (dy = window.__ssInput.dy))
  return { dx, dy }
}

// ---------- 상태 ----------
let game = null
let paused = false
let inMenu = true
let acc = 0
let lastT = performance.now()
let camX = 0, camY = 0
let selChar = save.sel in CHARACTERS && save.owned[save.sel] ? save.sel : 'luna'
const ov = (id, on) => $(id).classList.toggle('on', on)
function toast(txt, ms = 1800) { const t = $('toast'); t.textContent = txt; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms) }

function startGame() {
  unlock()
  save.sel = selChar
  save.endless = $('chkEndless').checked
  persist()
  game = new Game({ charId: selChar, meta: save.meta, endless: save.endless })
  game.onEvent = onEvent
  camX = game.p.x; camY = game.p.y
  paused = false; inMenu = false
  ;['menu', 'shop', 'ach', 'lv', 'end', 'pause'].forEach((i) => ov(i, false))
  $('btnPause').style.display = 'block'
  setBgm(true)
  window.__ss = game
}
function onEvent(t, d) {
  if (t === 'shoot') sfx.shoot(d)
  else if (sfx[t]) sfx[t]()
  if (t === 'level' || t === 'chest') showLevelUp(t === 'chest')
  if (t === 'boss') toast(game.announce ? game.announce.text : '', 2400)
  if (t === 'die' || t === 'win') setTimeout(() => endRun(), t === 'win' ? 1200 : 900)
}
function showLevelUp() { /* state 변화 후 loop 에서 처리 */ }

// ---------- 레벨업 UI ----------
let lvShown = false
function renderChoices() {
  const g = game
  $('lvTitle').textContent = g.choiceSource === 'chest' ? '🎁 보물상자!' : `레벨 ${g.level}!`
  $('lvChoices').innerHTML = g.choices.map((c, i) => `<button class="choice" data-i="${i}"><span class="ic">${c.icon}</span><span><div class="nm">${c.name}<span class="tag ${c.type === 'evolve' ? 'ev' : ''}">${c.tag}</span></div><div class="ds">${c.desc}</div></span><span class="key">${i + 1}</span></button>`).join('')
  $('rrN').textContent = g.rerolls
  $('btnReroll').disabled = g.rerolls <= 0
  $('skipHint').textContent = g.skips > 0 ? `선택지를 우클릭하면 제외 (남은 ${g.skips})` : ''
  document.querySelectorAll('.choice').forEach((b) => {
    b.onclick = () => pickChoice(+b.dataset.i)
    b.oncontextmenu = (e) => { e.preventDefault(); if (game.skipChoice(+b.dataset.i)) { sfx.click(); renderChoices() } }
  })
}
function pickChoice(i) { if (!game || game.state !== 'levelup' || !game.choices[i]) return; game.pick(i); lvShown = false; ov('lv', false) }
function doReroll() { if (game && game.reroll()) { sfx.click(); renderChoices() } }
$('btnReroll').onclick = doReroll

// ---------- 일시정지 ----------
function togglePause() {
  if (!game || game.state !== 'play') return
  paused = !paused
  ov('pause', paused)
  if (paused) $('pauseInfo').textContent = `${fmtTime(game.time)} · 처치 ${game.kills} · Lv.${game.level}`
}
$('btnPause').onclick = togglePause
$('btnResume').onclick = togglePause
$('btnQuit').onclick = () => { if (game) { game.state = 'dead'; paused = false; ov('pause', false); endRun() } }

// ---------- 결과 / 메타 ----------
const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function endRun() {
  if (!game || game.ended) return
  game.ended = true
  setBgm(false)
  $('btnPause').style.display = 'none'
  const s = game.summary()
  const earned = Math.round(s.gold + s.kills * 0.05 + s.time / 20 + (s.won ? 150 : 0))
  save.gold += earned
  const L = save.life
  L.runs++; L.kills += s.kills; L.best = Math.max(L.best, s.time); L.bossKills += s.bossKills; if (s.won) L.wins++
  const newly = []
  for (const a of ACHIEVEMENTS) if (!save.ach[a.id] && a.test(s)) { save.ach[a.id] = true; newly.push(a) }
  persist()
  $('endTitle').innerHTML = s.won ? '<span class="gold">🌅 새벽이 밝았다!</span>' : '<span style="color:var(--red)">💀 쓰러졌습니다</span>'
  $('endSub').textContent = s.won ? '일식의 왕을 쓰러뜨렸어요. 별조각이 하늘로 돌아갑니다.' : '모은 별가루로 영구 강화를 사서 다시 도전하세요.'
  const wl = s.weapons.map((w) => `${w.evolved ? EVOLUTIONS[w.id].icon : WEAPONS[w.id].icon}${w.level}`).join(' ')
  $('endStats').innerHTML = `<tr><td>생존 시간</td><td>${fmtTime(s.time)}</td></tr><tr><td>처치</td><td>${s.kills}</td></tr><tr><td>도달 레벨</td><td>${s.level}</td></tr><tr><td>총 피해</td><td>${s.dealt.toLocaleString()}</td></tr><tr><td>무기</td><td>${wl}</td></tr><tr><td>획득 별가루</td><td>+${earned} ✨</td></tr>`
  $('endAch').innerHTML = newly.map((a) => `<span class="on">🏆 ${a.name}</span>`).join('')
  ov('end', true)
}
$('btnAgain').onclick = () => { sfx.click(); startGame() }
$('btnToMenu').onclick = () => { game = null; inMenu = true; ov('end', false); openMenu() }

function openMenu() {
  ov('menu', true)
  $('mGold').textContent = save.gold
  $('chkEndless').checked = !!save.endless
  $('chars').innerHTML = Object.entries(CHARACTERS).map(([id, c]) => {
    const own = save.owned[id]
    return `<div class="card ${selChar === id ? 'sel' : ''} ${own ? '' : 'lock'}" data-id="${id}"><div class="em">${c.icon}</div><b>${c.name}</b> <small>${WEAPONS[c.start].icon} ${WEAPONS[c.start].name}</small><p>${c.desc}<br><span style="color:var(--gold)">${c.trait}</span></p>${own ? '' : `<div class="lv">🔒 ${c.cost} ✨</div>`}</div>`
  }).join('')
  document.querySelectorAll('#chars .card').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.id, c = CHARACTERS[id]
      if (!save.owned[id]) {
        if (save.gold >= c.cost) { save.gold -= c.cost; save.owned[id] = true; persist(); sfx.buy(); selChar = id } else { sfx.deny(); toast('별가루가 부족해요', 1200); return }
      } else { selChar = id; sfx.click() }
      openMenu()
    }
  })
  const L = save.life
  $('best').innerHTML = `최고 생존 <b>${fmtTime(L.best)}</b> · 누적 처치 ${L.kills.toLocaleString()} · 출격 ${L.runs}회 · 승리 ${L.wins}회`
}
function openShop() {
  ov('shop', true)
  $('sGold').textContent = save.gold
  $('metaGrid').innerHTML = Object.entries(META).map(([id, m]) => {
    const lv = save.meta[id] || 0
    const maxed = lv >= m.max
    const cost = m.cost[lv]
    return `<div class="meta"><span class="ic">${m.icon}</span><span><b>${m.name}</b><small>${m.desc}</small><span class="pips">${'●'.repeat(lv)}${'○'.repeat(m.max - lv)}</span></span><button data-id="${id}" ${maxed || save.gold < cost ? 'disabled' : ''}>${maxed ? 'MAX' : cost + ' ✨'}</button></div>`
  }).join('')
  document.querySelectorAll('#metaGrid button').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id, m = META[id], lv = save.meta[id] || 0
      if (lv >= m.max || save.gold < m.cost[lv]) { sfx.deny(); return }
      save.gold -= m.cost[lv]; save.meta[id] = lv + 1; persist(); sfx.buy(); openShop()
    }
  })
}
function openAch() {
  ov('ach', true)
  $('achList').innerHTML = ACHIEVEMENTS.map((a) => `<span class="${save.ach[a.id] ? 'on' : ''}" title="${a.desc}">${save.ach[a.id] ? '🏆' : '🔒'} ${a.name} — ${a.desc}</span>`).join('')
  const L = save.life
  $('lifeStats').innerHTML = `<tr><td>출격</td><td>${L.runs}</td></tr><tr><td>누적 처치</td><td>${L.kills.toLocaleString()}</td></tr><tr><td>최고 생존</td><td>${fmtTime(L.best)}</td></tr><tr><td>보스 처치</td><td>${L.bossKills}</td></tr><tr><td>승리</td><td>${L.wins}</td></tr>`
}
$('btnStart').onclick = () => { sfx.click(); startGame() }
$('btnShop').onclick = () => { sfx.click(); ov('menu', false); openShop() }
$('shopClose').onclick = () => { ov('shop', false); openMenu() }
$('btnAch').onclick = () => { sfx.click(); ov('menu', false); openAch() }
$('achClose').onclick = () => { ov('ach', false); openMenu() }
$('btnMute').onclick = () => { $('btnMute').textContent = toggleMute() ? '🔇 소리' : '🔊 소리'; unlock() }
$('chkEndless').onchange = () => { save.endless = $('chkEndless').checked; persist() }
openMenu()

// ---------- 그리기 ----------
const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.4, p: Math.random() * 0.5 + 0.1 }))
function drawBg() {
  const g = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, Math.max(W, H) * 0.8)
  g.addColorStop(0, '#16204a'); g.addColorStop(1, '#070a18')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(190,210,255,0.55)'
  for (const s of stars) {
    const x = (((s.x * W - camX * s.p * scale) % W) + W) % W
    const y = (((s.y * H - camY * s.p * scale) % H) + H) % H
    ctx.globalAlpha = 0.3 + s.r * 0.25
    ctx.fillRect(x, y, s.r, s.r)
  }
  ctx.globalAlpha = 1
  // 월드 격자(이동감)
  const step = 120
  ctx.strokeStyle = 'rgba(120,150,255,0.07)'
  ctx.lineWidth = 1
  ctx.beginPath()
  const ox = -((camX * scale) % (step * scale)), oy = -((camY * scale) % (step * scale))
  for (let x = ox - (W / 2 % (step * scale)); x < W; x += step * scale) { ctx.moveTo(x, 0); ctx.lineTo(x, H) }
  for (let y = oy - (H / 2 % (step * scale)); y < H; y += step * scale) { ctx.moveTo(0, y); ctx.lineTo(W, y) }
  ctx.stroke()
}

function glow(x, y, r, color, a = 0.4) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  ctx.globalAlpha = a
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill()
  ctx.globalAlpha = 1
}
function drawEnemy(e, t) {
  const r = e.r
  ctx.save()
  ctx.translate(e.x, e.y)
  const flash = e.flash > 0
  const col = flash ? '#ffffff' : e.color
  const dark = flash ? '#ffffff' : '#00000055'
  const face = Math.sign(game.p.x - e.x) || 1
  if (e.elite) { glow(0, 0, r * 2.2, '#ffd23f', 0.5) }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath(); ctx.ellipse(0, r * 0.8, r * 0.9, r * 0.35, 0, 0, 6.283); ctx.fill()
  ctx.fillStyle = col
  ctx.strokeStyle = dark
  ctx.lineWidth = 2
  const eye = (x, y, s = 2.2) => { ctx.fillStyle = flash ? '#888' : '#fff'; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.283); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + face * s * 0.3, y, s * 0.5, 0, 6.283); ctx.fill() }
  switch (e.shape) {
    case 'bat': {
      const w = Math.sin(t * 18 + e.ph) * 0.6
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.55, r * 0.7, 0, 0, 6.283); ctx.fill()
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.3, 0); ctx.quadraticCurveTo(s * r * 1.5, -r * (0.8 + w), s * r * 1.7, r * 0.2); ctx.quadraticCurveTo(s * r * 1.0, r * 0.1, s * r * 0.3, r * 0.5); ctx.fill() }
      eye(-r * 0.2, -r * 0.1, 1.8); eye(r * 0.2, -r * 0.1, 1.8)
      break
    }
    case 'blob': {
      const sq = 1 + Math.sin(t * 6 + e.ph) * 0.08
      ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * sq, r * 0.85 / sq, 0, 0, 6.283); ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.25, r * 0.15, -0.5, 0, 6.283); ctx.fill()
      eye(-r * 0.3, 0, 2.4); eye(r * 0.3, 0, 2.4)
      break
    }
    case 'ghoul': {
      ctx.beginPath(); ctx.roundRect(-r * 0.7, -r * 0.5, r * 1.4, r * 1.35, r * 0.4); ctx.fill()
      ctx.beginPath(); ctx.arc(0, -r * 0.7, r * 0.55, 0, 6.283); ctx.fill()
      const sw = Math.sin(t * 7 + e.ph) * 3
      ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(-r * 1.1, r * 0.4 + sw); ctx.moveTo(r * 0.6, 0); ctx.lineTo(r * 1.1, r * 0.4 - sw); ctx.stroke()
      eye(-r * 0.22, -r * 0.75, 2); eye(r * 0.22, -r * 0.75, 2)
      break
    }
    case 'wolf': {
      ctx.save(); ctx.scale(face, 1)
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.1, r * 0.65, 0, 0, 6.283); ctx.fill()
      ctx.beginPath(); ctx.moveTo(r * 0.7, -r * 0.5); ctx.lineTo(r * 1.5, -r * 0.1); ctx.lineTo(r * 0.8, r * 0.3); ctx.fill()
      ctx.beginPath(); ctx.moveTo(r * 0.75, -r * 0.5); ctx.lineTo(r * 0.95, -r * 1.0); ctx.lineTo(r * 1.1, -r * 0.4); ctx.fill()
      ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(-r * 1.7, -r * 0.5 + Math.sin(t * 10) * 3); ctx.lineTo(-r * 0.9, -r * 0.2); ctx.fill()
      ctx.fillStyle = '#ffeb66'; ctx.beginPath(); ctx.arc(r * 1.0, -r * 0.2, 2, 0, 6.283); ctx.fill()
      ctx.restore()
      if (e.dashT > 0) { ctx.strokeStyle = 'rgba(255,120,120,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-e.dvx * r * 2, -e.dvy * r * 2); ctx.lineTo(-e.dvx * r * 4.5, -e.dvy * r * 4.5); ctx.stroke() }
      break
    }
    case 'wisp': {
      glow(0, 0, r * 1.8, col, 0.5)
      ctx.beginPath(); ctx.arc(0, Math.sin(t * 5 + e.ph) * 3, r * 0.7, 0, 6.283); ctx.fill()
      eye(-r * 0.2, -1, 2); eye(r * 0.2, -1, 2)
      break
    }
    case 'brute': {
      ctx.beginPath(); ctx.roundRect(-r * 0.9, -r * 0.7, r * 1.8, r * 1.6, r * 0.35); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#00000033'
      ctx.beginPath(); ctx.arc(-r * 0.4, r * 0.1, r * 0.25, 0, 6.283); ctx.arc(r * 0.45, -r * 0.2, r * 0.2, 0, 6.283); ctx.fill()
      ctx.fillStyle = col
      ctx.beginPath(); ctx.arc(-r * 1.0, r * 0.2, r * 0.4, 0, 6.283); ctx.arc(r * 1.0, r * 0.2, r * 0.4, 0, 6.283); ctx.fill()
      eye(-r * 0.3, -r * 0.35, 3); eye(r * 0.3, -r * 0.35, 3)
      break
    }
    case 'boss1': case 'boss2': case 'boss3': {
      const k = e.shape
      glow(0, 0, r * 2.4, e.color, 0.45)
      const tele = e.telegraph > 0
      if (tele) { ctx.strokeStyle = 'rgba(255,60,60,0.7)'; ctx.lineWidth = 6; ctx.setLineDash([12, 8]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(((game.p.x - e.x) / (Math.hypot(game.p.x - e.x, game.p.y - e.y) || 1)) * 420, ((game.p.y - e.y) / (Math.hypot(game.p.x - e.x, game.p.y - e.y) || 1)) * 420); ctx.stroke(); ctx.setLineDash([]) }
      ctx.fillStyle = col
      if (k === 'boss1') {
        ctx.beginPath(); ctx.moveTo(-r, r * 0.9); ctx.quadraticCurveTo(-r * 1.2, -r * 0.4, 0, -r); ctx.quadraticCurveTo(r * 1.2, -r * 0.4, r, r * 0.9); for (let i = 0; i < 5; i++) ctx.lineTo(r - (i + 0.5) * (r * 0.4), r * 0.9 + (i % 2 ? -12 : 10)); ctx.fill()
        ctx.fillStyle = flash ? '#888' : '#ffe86a'; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.3, 6, 9, 0.3, 0, 6.283); ctx.ellipse(r * 0.3, -r * 0.3, 6, 9, -0.3, 0, 6.283); ctx.fill()
        ctx.fillStyle = flash ? '#fff' : '#2a1a66'; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.9); ctx.lineTo(-r * 0.35, -r * 1.5); ctx.lineTo(-r * 0.15, -r * 0.95); ctx.moveTo(r * 0.5, -r * 0.9); ctx.lineTo(r * 0.35, -r * 1.5); ctx.lineTo(r * 0.15, -r * 0.95); ctx.fill()
      } else if (k === 'boss2') {
        const w = Math.sin(t * 5) * 0.2
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.3, -r * 0.2); ctx.quadraticCurveTo(s * r * 1.9, -r * (1.3 + w), s * r * 2.1, r * 0.4); ctx.quadraticCurveTo(s * r * 1.2, r * 0.2, s * r * 0.4, r * 0.4); ctx.fill() }
        ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 0.75, r * 0.95, 0, 0, 6.283); ctx.fill()
        ctx.beginPath(); ctx.arc(0, -r * 0.8, r * 0.5, 0, 6.283); ctx.fill()
        ctx.fillStyle = flash ? '#fff' : '#ffd23f'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.85, 4, 0, 6.283); ctx.arc(r * 0.2, -r * 0.85, 4, 0, 6.283); ctx.fill()
        ctx.fillStyle = flash ? '#fff' : '#ff9a3a'; ctx.beginPath(); ctx.moveTo(-r * 0.15, -r * 0.55); ctx.lineTo(0, -r * 0.3); ctx.lineTo(r * 0.15, -r * 0.55); ctx.fill()
      } else {
        // 일식: 검은 원 + 코로나
        const pulse = 1 + Math.sin(t * 3) * 0.05
        ctx.strokeStyle = flash ? '#fff' : '#ffd86a'; ctx.lineWidth = 3
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + t * 0.4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1); ctx.lineTo(Math.cos(a) * r * (1.5 + (i % 2) * 0.35) * pulse, Math.sin(a) * r * (1.5 + (i % 2) * 0.35) * pulse); ctx.stroke() }
        ctx.fillStyle = flash ? '#fff' : '#0a0a14'; ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, 6.283); ctx.fill()
        ctx.strokeStyle = flash ? '#fff' : '#ffe58a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, 6.283); ctx.stroke()
        ctx.fillStyle = flash ? '#888' : '#ff4a4a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.4, r * 0.18, 0, 0, 6.283); ctx.fill()
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(face * 4, -r * 0.1, r * 0.1, 0, 6.283); ctx.fill()
      }
      break
    }
    default:
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill()
  }
  if (e.elite) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, 6.283); ctx.stroke() }
  if ((e.elite || e.boss) && !e.boss) { const w = r * 2; ctx.fillStyle = '#000a'; ctx.fillRect(-w / 2, -r * 1.5, w, 4); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(-w / 2, -r * 1.5, w * Math.max(0, e.hp / e.maxHp), 4) }
  ctx.restore()
}
function drawPlayer(t) {
  const p = game.p, c = game.ch
  ctx.save()
  ctx.translate(p.x, p.y)
  if (p.invuln > 0 && Math.floor(t * 20) % 2 === 0) ctx.globalAlpha = 0.5
  // 아우라 무기 범위
  for (const w of game.weapons) if (WEAPONS[w.id].kind === 'aura') {
    const r = w.r || 80
    const g = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r)
    g.addColorStop(0, 'rgba(255,230,140,0.0)'); g.addColorStop(1, w.evolved ? 'rgba(255,240,170,0.32)' : 'rgba(255,210,100,0.2)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill()
    ctx.strokeStyle = w.evolved ? 'rgba(255,245,190,0.7)' : 'rgba(255,215,120,0.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke()
  }
  glow(0, 0, 40, c.color, 0.35)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 14, 13, 5, 0, 0, 6.283); ctx.fill()
  const bob = p.moving ? Math.sin(t * 14) * 2 : Math.sin(t * 3) * 1
  ctx.translate(0, bob)
  const f = p.dirx >= 0 ? 1 : -1
  // 망토
  ctx.fillStyle = p.hitFlash > 0 ? '#fff' : c.color
  ctx.beginPath(); ctx.moveTo(-12, -2); ctx.quadraticCurveTo(-16 * f, 16, -6 * f, 16); ctx.lineTo(8, 14); ctx.quadraticCurveTo(14, 4, 11, -2); ctx.closePath(); ctx.fill()
  // 몸/머리
  ctx.fillStyle = '#f6dcc0'; ctx.beginPath(); ctx.arc(0, -10, 9, 0, 6.283); ctx.fill()
  ctx.fillStyle = p.hitFlash > 0 ? '#fff' : '#2a2150'; ctx.beginPath(); ctx.arc(0, -13, 9.5, Math.PI, 0); ctx.fill()
  ctx.fillRect(-9.5, -13, 3, 7)
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-3 + f, -9, 1.4, 0, 6.283); ctx.arc(3 + f, -9, 1.4, 0, 6.283); ctx.fill()
  // 별 장식
  ctx.fillStyle = '#fff4b0'; star(f * 11, -3, 5, 2.2)
  ctx.restore()
}
function star(x, y, R, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.57, rr = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) } ctx.closePath(); ctx.fill() }

function drawWorld(t) {
  const g = game
  ctx.save()
  const sh = g.shake > 0 ? g.shake * 12 : 0
  camX += (g.p.x - camX) * 0.18
  camY += (g.p.y - camY) * 0.18
  ctx.translate(W / 2 - camX * scale + (Math.random() - 0.5) * sh, H / 2 - camY * scale + (Math.random() - 0.5) * sh)
  ctx.scale(scale, scale)
  const vx0 = camX - W / 2 / scale - 80, vx1 = camX + W / 2 / scale + 80, vy0 = camY - H / 2 / scale - 80, vy1 = camY + H / 2 / scale + 80
  const vis = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1
  // 바닥 장판
  for (const z of g.zones) { const a = Math.min(1, z.life / 0.6); ctx.globalAlpha = 0.45 * a; const gr = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r); gr.addColorStop(0, z.color); gr.addColorStop(1, 'transparent'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = z.color; ctx.globalAlpha = 0.6 * a; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (0.9 + Math.sin(t * 8) * 0.04), 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1 }
  // 보석
  for (const gm of g.gems) { if (!vis(gm.x, gm.y)) continue; const big = gm.v >= 10; ctx.fillStyle = big ? '#ffd23f' : gm.v >= 3 ? '#7be8ff' : '#6aa8ff'; ctx.beginPath(); ctx.moveTo(gm.x, gm.y - 6); ctx.lineTo(gm.x + 4, gm.y); ctx.lineTo(gm.x, gm.y + 6); ctx.lineTo(gm.x - 4, gm.y); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(gm.x - 1, gm.y - 4, 2, 3) }
  // 아이템
  for (const it of g.pickups) {
    if (!vis(it.x, it.y)) continue
    const bob = Math.sin(it.t * 4) * 3
    glow(it.x, it.y, 24, it.kind === 'chest' ? '#ffd23f' : '#ffffff', 0.4)
    ctx.font = it.kind === 'chest' ? '26px sans-serif' : '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(it.kind === 'chest' ? '🎁' : it.kind === 'gold' ? '🪙' : it.kind === 'heart' ? '💖' : '🧲', it.x, it.y + bob)
  }
  // 적
  const list = g.enemies.filter((e) => vis(e.x, e.y)).sort((a, b) => a.y - b.y)
  for (const e of list) drawEnemy(e, t)
  drawPlayer(t)
  // 궤도 구
  for (const w of g.weapons) if (WEAPONS[w.id].kind === 'orbit') for (const o of w.orbs) { if (!o) continue; glow(o.x, o.y, o.r * 2.4, w.evolved ? '#ffe58a' : WEAPONS.orbit.color, 0.6); ctx.fillStyle = w.evolved ? '#fff3b0' : '#e8f4ff'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.283); ctx.fill(); ctx.fillStyle = WEAPONS.orbit.color; star(o.x, o.y, o.r * 0.9, o.r * 0.4) }
  // 투사체
  for (const pr of g.projs) {
    if (pr.boom) { ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(pr.spin); ctx.fillStyle = pr.color; for (let i = 0; i < 3; i++) { ctx.rotate(2.094); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(pr.r * 1.2, -pr.r * 0.6, pr.r * 1.6, 0); ctx.quadraticCurveTo(pr.r * 1.2, pr.r * 0.4, 0, 0); ctx.fill() } ctx.restore(); continue }
    glow(pr.x, pr.y, pr.r * 2.6, pr.color, 0.6)
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r * 0.6, 0, 6.283); ctx.fill()
    ctx.strokeStyle = pr.color; ctx.lineWidth = pr.r * 0.9; ctx.lineCap = 'round'; ctx.globalAlpha = 0.5
    const l = Math.hypot(pr.vx, pr.vy) || 1
    ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr.x - (pr.vx / l) * pr.r * 4, pr.y - (pr.vy / l) * pr.r * 4); ctx.stroke(); ctx.globalAlpha = 1
  }
  for (const b of g.eprojs) { glow(b.x, b.y, b.r * 2.4, '#ff4a8a', 0.7); ctx.fillStyle = '#ffd0e0'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.7, 0, 6.283); ctx.fill() }
  // 번개
  for (const l of g.lines) { const a = l.life / l.max; ctx.strokeStyle = l.color; ctx.globalAlpha = a; ctx.lineWidth = 3 + a * 3; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(l.x1, l.y1); const n = 5; for (let i = 1; i < n; i++) { const k = i / n; ctx.lineTo(l.x1 + (l.x2 - l.x1) * k + (Math.random() - 0.5) * 22, l.y1 + (l.y2 - l.y1) * k + (Math.random() - 0.5) * 22) } ctx.lineTo(l.x2, l.y2); ctx.stroke(); ctx.globalAlpha = 1 }
  // 이펙트
  for (const f of g.fx) {
    const a = Math.max(0, f.life / (f.max || 0.5))
    if (f.k === 'dot') { ctx.globalAlpha = a; ctx.fillStyle = f.color; ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size); ctx.globalAlpha = 1 }
    else if (f.k === 'ring') { const k = 1 - a; ctx.globalAlpha = a * 0.8; ctx.strokeStyle = f.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * k, 0, 6.283); ctx.stroke(); if (f.fill) { ctx.globalAlpha = a * 0.25; ctx.fillStyle = f.color; ctx.fill() } ctx.globalAlpha = 1 }
  }
  // 데미지 숫자
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const tx of g.texts) { ctx.globalAlpha = Math.min(1, tx.life * 2.5); ctx.font = `800 ${tx.big ? 17 : 12}px sans-serif`; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(tx.txt, tx.x, tx.y); ctx.fillStyle = tx.color; ctx.fillText(tx.txt, tx.x, tx.y); ctx.globalAlpha = 1 }
  ctx.restore()
}
function drawHud() {
  const g = game
  // 경험치 바
  ctx.fillStyle = '#0008'; ctx.fillRect(0, 0, W, 16)
  ctx.fillStyle = '#5aa8ff'; ctx.fillRect(0, 0, W * Math.min(1, g.xp / xpNeed(g.level)), 16)
  ctx.fillStyle = '#fff'; ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(`Lv.${g.level}`, W / 2, 9)
  // 시간
  ctx.font = '800 26px sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(fmtTime(g.time), W / 2, 40); ctx.fillStyle = g.time >= WIN_TIME - 60 ? '#ff9a6a' : '#fff'; ctx.fillText(fmtTime(g.time), W / 2, 40)
  ctx.textAlign = 'left'; ctx.font = '700 15px sans-serif'
  ctx.fillStyle = '#fff'; ctx.fillText(`💀 ${g.kills}`, 12, 36)
  ctx.fillStyle = '#ffd23f'; ctx.fillText(`✨ ${g.gold}`, 12, 58)
  // HP 바(플레이어 아래)
  const p = g.p
  const sx = W / 2 + (p.x - camX) * scale, sy = H / 2 + (p.y - camY) * scale
  const bw = 52
  ctx.fillStyle = '#000a'; ctx.fillRect(sx - bw / 2, sy + 26 * scale, bw, 6)
  ctx.fillStyle = p.hp / p.maxHp < 0.3 ? '#ff5a5a' : '#6aff8a'; ctx.fillRect(sx - bw / 2, sy + 26 * scale, bw * Math.max(0, p.hp / p.maxHp), 6)
  // 무기/패시브 아이콘
  ctx.font = '20px sans-serif'; ctx.textAlign = 'center'
  g.weapons.forEach((w, i) => { const x = 22 + i * 34, y = 92; ctx.fillStyle = '#0009'; ctx.fillRect(x - 15, y - 16, 30, 32); ctx.fillStyle = '#fff'; ctx.fillText(w.evolved ? EVOLUTIONS[w.id].icon : WEAPONS[w.id].icon, x, y); ctx.font = '700 10px sans-serif'; ctx.fillStyle = w.evolved ? '#ff7ad8' : '#ffd86a'; ctx.fillText(w.evolved ? '★' : w.level, x + 9, y + 12); ctx.font = '20px sans-serif' })
  Object.keys(g.passives).forEach((id, i) => { const x = 22 + i * 34, y = 128; ctx.fillStyle = '#0009'; ctx.fillRect(x - 15, y - 16, 30, 32); ctx.font = '18px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(PASSIVES[id].icon, x, y); ctx.font = '700 10px sans-serif'; ctx.fillStyle = '#7be8ff'; ctx.fillText(g.passives[id], x + 9, y + 12) })
  // 보스 체력
  if (g.boss) {
    const bw2 = Math.min(520, W - 40)
    ctx.fillStyle = '#000a'; ctx.fillRect(W / 2 - bw2 / 2, H - 46, bw2, 18)
    ctx.fillStyle = '#d84a6a'; ctx.fillRect(W / 2 - bw2 / 2, H - 46, bw2 * Math.max(0, g.boss.hp / g.boss.maxHp), 18)
    ctx.strokeStyle = '#fff6'; ctx.lineWidth = 1; ctx.strokeRect(W / 2 - bw2 / 2, H - 46, bw2, 18)
    ctx.fillStyle = '#fff'; ctx.font = '800 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(g.boss.name, W / 2, H - 37)
  }
  if (g.announce) { ctx.globalAlpha = Math.min(1, g.announce.t); ctx.font = '800 30px sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeText(g.announce.text, W / 2, H * 0.28); ctx.fillStyle = '#ff9a8a'; ctx.fillText(g.announce.text, W / 2, H * 0.28); ctx.globalAlpha = 1 }
  // 위험 비네트
  if (p.hp / p.maxHp < 0.3) { const a = 0.15 + Math.sin(performance.now() / 150) * 0.08; const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); gr.addColorStop(0, 'transparent'); gr.addColorStop(1, `rgba(255,0,0,${a})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H) }
}

// ---------- 메인 루프 ----------
function frame(now) {
  const rdt = Math.min(0.1, (now - lastT) / 1000)
  lastT = now
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
  if (game && !inMenu) {
    if (!paused) {
      acc += rdt
      const STEP = 1 / 60
      let n = 0
      while (acc >= STEP && n < 4) { game.update(STEP, readInput()); acc -= STEP; n++ }
      if (n === 4) acc = 0
    }
    if (game.state === 'levelup' && !lvShown) { lvShown = true; renderChoices(); ov('lv', true) }
    setBgmState(Math.min(1, game.time / 600), !!game.boss)
    drawBg()
    drawWorld(now / 1000)
    drawHud()
  } else {
    drawBg()
    camX += 0.4; camY += 0.2
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
window.__ssSave = () => save
