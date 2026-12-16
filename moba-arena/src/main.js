// 협곡 아레나 — 화면 · 입력 · HUD
import { Game, SKILL_KEYS } from './sim.js'
import { MAP, BASE, LANES, CHAMPS, CHAMP_IDS, ITEMS, MINION, TURRET, XP_TABLE, SUMMONERS, LANE_NAMES } from './data.js'
import { paintChamp, paintMinion, getPortrait } from './art.js'
import { sfx, unlock, toggleMute, isMuted, bgm } from './sfx.js'

const $ = (id) => document.getElementById(id)
const canvas = $('view')
const ctx = canvas.getContext('2d', { alpha: false })
let W = 0, H = 0, DPR = 1, Z = 1
let dprCap = 2 // 화면이 느리면 해상도를 자동으로 낮춘다 (2 → 1.5 → 1)
function resize() {
  DPR = Math.min(dprCap, window.devicePixelRatio || 1)
  W = window.innerWidth
  H = window.innerHeight
  canvas.width = Math.round(W * DPR)
  canvas.height = Math.round(H * DPR)
  Z = Math.max(0.7, Math.min(1.15, H / 820))
}
window.addEventListener('resize', resize)
resize()

// ---------- 메뉴 ----------
const SAVE_KEY = 'moba-arena-v2'
let sel = { champ: 'blade', lane: 'mid', diff: 0 }
try { Object.assign(sel, JSON.parse(localStorage.getItem(SAVE_KEY)) || {}) } catch { /* noop */ }
function buildMenu() {
  $('cards').innerHTML = CHAMP_IDS.map((id) => {
    const c = CHAMPS[id]
    return `<div class="card ${sel.champ === id ? 'sel' : ''}" data-id="${id}"><canvas class="em" width="140" height="110" data-champ="${id}"></canvas><b>${c.name}</b> <small>${c.title} · ${c.role}</small><p>${c.blurb}</p><div class="skills">${c.skills.map((s) => `<span title="${s.key} ${s.name}: ${s.desc}">${s.icon}</span>`).join('')}</div></div>`
  }).join('')
  for (const cv of $('cards').querySelectorAll('canvas.em')) { const g = cv.getContext('2d'); g.clearRect(0, 0, 140, 110); paintChamp(g, cv.dataset.champ, { x: 52, y: 55, r: 34, face: 0, team: 0, t: 0 }) }
  for (const el of $('cards').children) el.onclick = () => { sel.champ = el.dataset.id; sfx.click(); buildMenu() }
  const seg = (id, items, key) => {
    $(id).innerHTML = items.map(([v, label]) => `<button data-v="${v}" class="${String(sel[key]) === String(v) ? 'on' : ''}">${label}</button>`).join('')
    for (const b of $(id).children) b.onclick = () => { sel[key] = key === 'diff' ? Number(b.dataset.v) : b.dataset.v; sfx.click(); buildMenu() }
  }
  seg('segLane', [['top', '탑'], ['mid', '미드'], ['bot', '바텀']], 'lane')
  const HINTS = ['초보자용: 적이 약하고 먼저 싸움을 걸지 않아요. 내가 받는 피해는 줄고, 부활도 빨라요. 마음 편히 연습하세요!', '적이 조금 약해요. 기본 조작에 익숙해진 뒤 추천해요.', '보통 세기의 적이에요.', '적이 정확하고 공격적이에요. 숙련자용!']
  $('diffHint').textContent = HINTS[sel.diff] || ''
  seg('segDiff', [[0, '입문 🌱'], [1, '쉬움'], [2, '보통'], [3, '어려움']], 'diff')
}
buildMenu()
try { $('buildStamp').textContent = __BUILD__ } catch { /* noop */ }

// ---------- 게임 ----------
let G = null
let running = false
let paused = false
const cam = { x: 400, y: 2600 }
const mouse = { x: 0, y: 0, wx: 0, wy: 0, over: null }
const keys = {}
let amove = false
let clickFx = []
let hudRects = []
let tooltip = null
let toastT = 0

function startGame() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(sel)) } catch { /* noop */ }
  G = new Game({ player: sel.champ, difficulty: sel.diff, lane: sel.lane })
  G.onEvent = onGameEvent
  const p = G.player
  cam.x = p.x
  cam.y = p.y
  running = true
  paused = false
  amove = false
  clickFx = []
  combatT = -99
  bgm.stop(); bgm.start(); bgm.duck(0)
  for (const id of ['menu', 'end', 'shop', 'pause']) $(id).classList.remove('on')
  toast(`${LANE_NAMES[sel.lane]} 라인 — 첫 미니언이 곧 도착해요. 상점(P)에서 아이템을 사세요!`, 3.2)
}
function toast(msg, t = 1.6) { $('toast').textContent = msg; $('toast').classList.add('on'); toastT = t }
// 화면 왼쪽/오른쪽 위치에 따라 소리를 좌우로, 멀면 작게
const panFor = (x) => Math.max(-0.8, Math.min(0.8, ((x - cam.x) * Z) / (W / 2) * 0.8))
const distToMe = (x, y) => { const p = G && G.player; return p ? Math.hypot(x - p.x, y - p.y) : 1e9 }
let combatT = -99 // 마지막으로 격렬하게 싸운 시각 (배경음악 세기)
let hitStop = 0 // 내 공격이 맞는 순간 아주 잠깐 멈칫하는 시간(타격감)
let shakeAmt = 0 // 화면 흔들림
const atkKind = (u) => (u.kind === 'turret' ? 'turret' : u.kind === 'minion' ? 'minion' : u.champ.melee ? 'melee' : u.champ.id === 'archer' ? 'arrow' : 'magic')
function onGameEvent(type, d) {
  if (type === 'attack') {
    const u = d.u
    const dist = distToMe(u.x, u.y)
    if (u.human) { sfx.attack(atkKind(u), 1, panFor(u.x)); combatT = G.time }
    else if (u.kind === 'champ' && dist < 1100) sfx.attack(atkKind(u), 0.45, panFor(u.x))
    else if (u.kind === 'minion' && dist < 520) sfx.attack('minion', 0.7, panFor(u.x))
    else if (u.kind === 'turret' && dist < 1300) sfx.attack('turret', 0.55, panFor(u.x))
  } else if (type === 'autohit') {
    const { src, dst } = d
    const mine = !!src.human
    const dist = distToMe(dst.x, dst.y)
    if (dst.kind === 'nexus') { if (dist < 1500 && src.team !== 0) { if (!onGameEvent.nx || G.time - onGameEvent.nx > 1.2) { onGameEvent.nx = G.time; sfx.nexusHit() } } }
    else if (mine || dst.human || ((src.kind === 'champ' || dst.kind === 'champ') && dist < 900) || (dst.kind === 'turret' && dist < 1000)) {
      sfx.impact(dst.kind === 'champ' ? 'champ' : dst.kind === 'minion' ? 'minion' : 'turret', mine, panFor(dst.x))
    }
    if ((mine || dst.human) && (dst.kind === 'champ' || src.kind === 'champ')) combatT = G.time
    if (mine) { hitStop = Math.max(hitStop, dst.kind === 'champ' ? 0.06 : 0.035); shakeAmt = Math.max(shakeAmt, dst.kind === 'champ' ? 3.5 : 2) }
    else if (dst.human) shakeAmt = Math.max(shakeAmt, 5)
  } else if (type === 'cs') sfx.coin()
  else if (type === 'streak') { if (d.mine) sfx.streak(Math.min(4, d.n - 1 + (d.first ? 0 : 0))); else sfx.hurt() }
  else if (type === 'respawn') sfx.respawn()
  else if (type === 'cast') { if (d.u.human) { sfx.cast(d.kind); combatT = G.time } }
  else if (type === 'hit') { sfx.hit(); combatT = G.time }
  else if (type === 'hurt') { if (Math.random() < 0.5) sfx.hurt(); combatT = G.time }
  else if (type === 'kill') { sfx.kill(); shakeAmt = Math.max(shakeAmt, 9); hitStop = Math.max(hitStop, 0.09) }
  else if (type === 'death') { sfx.death(); bgm.duck(3.5) }
  else if (type === 'level') sfx.level()
  else if (type === 'turret') sfx.turret()
  else if (type === 'win') { bgm.stop(); sfx.win(); setTimeout(showEnd, 1500) }
  else if (type === 'lose') { bgm.stop(); sfx.lose(); setTimeout(showEnd, 1500) }
}
// 배경음악 세기: 시간이 갈수록 서서히 · 교전 중 · 체력이 위험할 때 · 적 챔피언이 가까울 때 올라간다
let musicTick = 0
function updateMusic(dt) {
  musicTick -= dt
  if (musicTick > 0 || !G || G.winner !== null) return
  musicTick = 0.4
  const p = G.player
  let I = 0.14 + Math.min(0.22, G.time / 1200)
  if (G.time - combatT < 6) I += 0.42
  if (!p.dead && p.hp / p.maxHp < 0.35) I += 0.2
  if (!p.dead) { for (const e of G.units) if (e.kind === 'champ' && !e.dead && e.team !== p.team && Math.hypot(e.x - p.x, e.y - p.y) < 950) { I += 0.18; break } }
  if (p.dead) I = 0.1
  bgm.setIntensity(I)
}
function showEnd() {
  if (!G || G.winner === null) return
  const win = G.winner === 0
  $('endTitle').innerHTML = win ? '<span class="win">승리!</span>' : '<span class="lose">패배…</span>'
  const m = Math.floor(G.time / 60), s = String(Math.floor(G.time % 60)).padStart(2, '0')
  $('endSub').textContent = `경기 시간 ${m}:${s} · 처치 ${G.teamKills[0]} : ${G.teamKills[1]}`
  const rows = G.summary()
  const me = G.player.name
  $('endStats').innerHTML = '<tr><th>팀</th><th>이름</th><th>챔피언</th><th>레벨</th><th>K / D / A</th><th>CS</th><th>입힌 피해</th><th>골드</th></tr>' + rows.sort((a, b) => a.team - b.team).map((r) => `<tr class="${r.name === me ? 'me' : ''}"><td>${r.team === 0 ? '🔵' : '🔴'}</td><td>${r.name}</td><td>${r.champ}</td><td>${r.lvl}</td><td>${r.k} / ${r.d} / ${r.a}</td><td>${r.cs}</td><td>${r.dealt.toLocaleString()}</td><td>${r.gold}</td></tr>`).join('')
  $('end').classList.add('on')
}
$('btnStart').onclick = () => { unlock(); sfx.click(); startGame() }
$('btnAgain').onclick = () => { sfx.click(); startGame() }
$('btnMenu').onclick = () => { $('end').classList.remove('on'); $('menu').classList.add('on'); running = false }
$('btnResume').onclick = () => setPaused(false)
$('btnQuit').onclick = () => { $('pause').classList.remove('on'); $('menu').classList.add('on'); running = false; paused = false }
function setPaused(v) { if (!running || (G && G.winner !== null)) return; paused = v; $('pause').classList.toggle('on', v); bgm.duck(v ? 1e6 : 0) }

// ---------- 상점 ----------
function statText(it) {
  const t = []
  if (it.ad) t.push(`공격력 +${it.ad}`)
  if (it.ap) t.push(`주문력 +${it.ap}`)
  if (it.hp) t.push(`체력 +${it.hp}`)
  if (it.mp) t.push(`마나 +${it.mp}`)
  if (it.armor) t.push(`방어력 +${it.armor}`)
  if (it.mr) t.push(`마법저항 +${it.mr}`)
  if (it.as) t.push(`공속 +${Math.round(it.as * 100)}%`)
  if (it.ms) t.push(`이속 +${it.ms}`)
  if (it.ls) t.push(`흡혈 ${Math.round(it.ls * 100)}%`)
  return t.join(' · ')
}
function doRecall() {
  const p = G.player
  if (p.dead) return
  if (G.inBase(p)) { toggleShop(true); return }
  if (G.startRecall(p)) { sfx.recall(); toast('귀환 중… 도착하면 상점이 열려요 (움직이거나 맞으면 취소)', 1.6) }
}
let prevRecall = 0
function shopOnArrival() {
  const p = G.player
  if (prevRecall > 0 && p.recall === 0 && G.inBase(p) && !p.dead && !shopOpen()) toggleShop(true)
  prevRecall = p.recall
}
function shopOpen() { return $('shop').classList.contains('on') }
function toggleShop(force) {
  if (!running || !G || G.winner !== null) return
  const p = G.player
  const want = force === undefined ? !shopOpen() : force
  if (want && !(G.inBase(p) || p.dead)) { toast('상점은 기지에서만 쓸 수 있어요 (B로 귀환)', 1.6); sfx.deny(); return }
  $('shop').classList.toggle('on', want)
  if (want) renderShop()
}
function renderShop() {
  const p = G.player
  $('shopGold').textContent = Math.floor(p.gold)
  $('inv').innerHTML = Array.from({ length: 6 }, (_, i) => `<div class="slot" data-i="${i}" title="${p.items[i] ? ITEMS[p.items[i]].name + ' — 판매' : '빈 칸'}">${p.items[i] ? ITEMS[p.items[i]].icon : ''}</div>`).join('')
  for (const el of $('inv').children) el.onclick = () => { if (G.sell(p, Number(el.dataset.i))) { sfx.buy(); renderShop() } }
  $('shopGrid').innerHTML = Object.values(ITEMS).map((it) => `<div class="item ${p.gold < it.cost || p.items.length >= 6 ? 'no' : ''}" data-id="${it.id}"><span class="ic">${it.icon}</span><span><b>${it.name}</b><small>${statText(it)}</small></span><span class="cost">${it.cost}</span></div>`).join('')
  for (const el of $('shopGrid').children) el.onclick = () => { if (G.buy(p, el.dataset.id)) { sfx.buy(); renderShop() } else sfx.deny() }
}
// 열려 있는 동안엔 요소를 다시 만들지 않고 골드/구매 가능 표시만 갱신한다 (클릭이 끊기지 않게)
function updateShopLive() {
  const p = G.player
  $('shopGold').textContent = Math.floor(p.gold)
  for (const el of $('shopGrid').children) el.classList.toggle('no', p.gold < ITEMS[el.dataset.id].cost || p.items.length >= 6)
  if (!(G.inBase(p) || p.dead)) toggleShop(false)
}
$('shopClose').onclick = () => toggleShop(false)

// ---------- 입력 ----------
function worldMouse() { mouse.wx = (mouse.x - W / 2) / Z + cam.x; mouse.wy = (mouse.y - H / 2) / Z + cam.y }
let lastMouseMove = 0
window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; lastMouseMove = performance.now(); worldMouse() })
window.addEventListener('contextmenu', (e) => e.preventDefault())
function enemyAt(wx, wy) {
  if (!G) return null
  let best = null, bd = 1e9
  for (const u of G.units) {
    if (u.dead || u.team === 0 || !G.targetable(u)) continue
    const d = Math.hypot(u.x - wx, u.y - wy)
    const lim = u.r + (u.kind === 'champ' ? 14 : 8)
    if (d < lim && (d < bd || (u.kind === 'champ' && best && best.kind !== 'champ'))) { bd = d; best = u }
  }
  return best
}
function minimapRect() { const s = Math.min(200, Math.max(150, H * 0.26)); return { x: W - s - 12, y: H - s - 12, s } }
canvas.addEventListener('mousedown', (e) => {
  unlock()
  if (!running || !G || paused) return
  const p = G.player
  mouse.x = e.clientX; mouse.y = e.clientY; worldMouse()
  if (e.button === 0) {
    // HUD 클릭
    for (const r of hudRects) if (mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) { r.fn(); return }
    if (amove && !p.dead) { G.setAttackMove(p, mouse.wx, mouse.wy); addClickFx(mouse.wx, mouse.wy, '#ff6a6a'); amove = false; return }
    return
  }
  if (e.button === 2) {
    if (p.dead) return
    const mm = minimapRect()
    let tx = mouse.wx, ty = mouse.wy
    if (mouse.x >= mm.x && mouse.x <= mm.x + mm.s && mouse.y >= mm.y && mouse.y <= mm.y + mm.s) { tx = ((mouse.x - mm.x) / mm.s) * MAP; ty = ((mouse.y - mm.y) / mm.s) * MAP }
    else {
      const en = enemyAt(tx, ty)
      if (en) { G.setAttack(p, en); addClickFx(en.x, en.y, '#ff4a4a'); sfx.attackOrder(); return }
    }
    G.setMove(p, tx, ty)
    addClickFx(tx, ty, '#7dffa0')
    amove = false
  }
})
function addClickFx(x, y, color) { clickFx.push({ x, y, t: performance.now(), color }) }
// ---------- 키보드 조작 ----------
// 방향키: 항상 이동 · Space: 가까운 적 공격 · Q E R T: 스킬 · C F: 점멸/회복 · Tab: WASD 이동 모드(켜면 W A S D 가 이동)
const KB_KEY = 'moba-kbmode-v1'
let kbMode = true // 기본: WASD/방향키 이동 (Tab 으로 롤 방식 QWER 모드와 전환)
try { const v = localStorage.getItem(KB_KEY); if (v === '0') kbMode = false } catch { /* noop */ }
const held = {}
let kbMoving = false
let lastKb = 0
const MOVE_ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const MOVE_WASD = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }
// WASD 모드: 이동 키(W A S D)와 겹치지 않도록 스킬은 Q E R T, 점멸 C, 회복 F (손가락이 닿는 거리)
const KB_CAST = { q: 'Q', e: 'W', r: 'E', t: 'R', c: 'D', f: 'F' }
const NUM_SKILL = { 1: 'Q', 2: 'W', 3: 'E', 4: 'R', 5: 'D', 6: 'F' }
const skillLabel = (key) => (kbMode ? { Q: 'Q', W: 'E', E: 'R', R: 'T', D: 'C', F: 'F' }[key] || key : key)
// 스킬 조준: 마우스를 쓰고 있으면 커서, 키보드로 움직이는 중이면 가까운 적 챔피언(없으면 바라보는 방향)
function aimWorld() {
  const p = G.player
  const kbActive = performance.now() - lastKb < 2500 && performance.now() - lastMouseMove > 600
  if (!kbActive) return { x: mouse.wx, y: mouse.wy }
  const e = G.nearestEnemyChamp(p, 1150) || G.findTarget(p, 900, 'champ')
  if (e) return { x: e.x, y: e.y }
  return { x: p.x + Math.cos(p.face) * 600, y: p.y + Math.sin(p.face) * 600 }
}
function autoAttack(p) {
  const t = G.autoTarget(p)
  if (!t) { toast('가까운 적이 없어요', 0.8); return false }
  G.setAttack(p, t)
  addClickFx(t.x, t.y, '#ff4a4a')
  return true
}
// Space 를 누르고 있는 동안: 가장 알맞은 적(챔피언 > 막타 가능한 미니언 > 약한 미니언 > 포탑)을 계속 공격한다.
// 이동 키를 같이 누르면 이동이 우선이라 물러나며 싸울 수 있다.
let spaceHeld = false
let spaceOrder = false
function updateSpaceAttack(p) {
  if (!spaceHeld || p.dead) return
  if (kbMoving) { spaceOrder = false; return }
  const t = G.autoTarget(p)
  if (!t) return
  const o = p.order
  const cur = o && o.type === 'attack' && o.target && !o.target.dead ? o.target : null
  let sw = !cur
  if (cur && cur !== t) {
    if (t.kind === 'champ' && cur.kind !== 'champ') sw = true
    else if (t.kind === 'minion' && t.hp <= p.ad && !(cur.kind === 'minion' && cur.hp <= p.ad)) sw = true
    else if (Math.hypot(cur.x - p.x, cur.y - p.y) > p.range + 260 + cur.r) sw = true
  }
  if (sw) { G.setAttack(p, t); spaceOrder = true; lastKb = performance.now(); addClickFx(t.x, t.y, '#ff4a4a') }
}
function castKey(p, key, e) {
  if (e && e.ctrlKey) { if (key !== 'D' && key !== 'F' && G.levelSkill(p, key)) sfx.click(); return }
  if (p.dead) return
  const a = aimWorld()
  if (!G.cast(p, key, a.x, a.y) && key !== 'D' && key !== 'F') { if (p.skills[key] > 0 && p.cd[key] <= 0 && p.mp < G.skillDef(p, key).cost[p.skills[key] - 1]) toast('마나가 부족해요', 0.8) }
}
function updateKeyboardMove(p) {
  let dx = 0, dy = 0
  for (const k in held) {
    if (!held[k]) continue
    const v = MOVE_ARROWS[k] || (kbMode ? MOVE_WASD[k] : null)
    if (v) { dx += v[0]; dy += v[1] }
  }
  if (dx || dy) {
    if (p.dead) return
    const l = Math.hypot(dx, dy)
    G.setMove(p, p.x + (dx / l) * 280, p.y + (dy / l) * 280)
    kbMoving = true
    lastKb = performance.now()
  } else if (kbMoving) {
    kbMoving = false
    if (p.order && p.order.type === 'move') G.stop(p)
  }
}
window.addEventListener('keydown', (e) => {
  unlock()
  const k = e.key.toLowerCase()
  if (e.key === 'Escape') {
    if (shopOpen()) toggleShop(false)
    else setPaused(!paused)
    return
  }
  if (!running || !G || paused || G.winner !== null) return
  const p = G.player
  if (e.key === 'Tab') {
    e.preventDefault()
    kbMode = !kbMode
    try { localStorage.setItem(KB_KEY, kbMode ? '1' : '0') } catch { /* noop */ }
    for (const h in held) held[h] = false
    toast(kbMode ? 'WASD 이동 모드 켬 — 스킬은 Q E R T (점멸 C · 회복 F)' : 'WASD 이동 모드 끔 — 스킬은 Q W E R', 2)
    return
  }
  if (shopOpen()) { if (k === 'p') { toggleShop(); e.preventDefault() } return }
  if (MOVE_ARROWS[e.key]) { e.preventDefault(); held[e.key] = true; return }
  if (kbMode && MOVE_WASD[k] && !e.ctrlKey) { e.preventDefault(); held[k] = true; return }
  if (k === 'm') { toast(toggleMute() ? '소리 끔' : '소리 켬', 0.8); return }
  if (k === 'p') { toggleShop(); e.preventDefault(); return }
  if (k === 'b') { doRecall(); e.preventDefault(); return }
  if (e.code === 'Space') { e.preventDefault(); lastKb = performance.now(); if (!e.repeat) { spaceHeld = true; if (!p.dead && autoAttack(p)) { spaceOrder = true; sfx.attackOrder() } } return }
  if (NUM_SKILL[e.key]) { e.preventDefault(); lastKb = performance.now(); castKey(p, NUM_SKILL[e.key], e); return }
  if (!kbMode && k === 's') { G.stop(p); return }
  if (!kbMode && k === 'a') { amove = true; return }
  if (!kbMode && ['q', 'w', 'e', 'r'].includes(k)) { e.preventDefault(); castKey(p, k.toUpperCase(), e); return }
  if (kbMode && KB_CAST[k]) { e.preventDefault(); lastKb = performance.now(); castKey(p, KB_CAST[k], e); return }
  if (!kbMode && (k === 'd' || k === 'f')) { castKey(p, k.toUpperCase(), e); e.preventDefault(); return }
})
window.addEventListener('keyup', (e) => {
  delete held[e.key]; delete held[e.key.toLowerCase()]
  if (e.code === 'Space') { spaceHeld = false; if (G && spaceOrder && G.player.order && G.player.order.type === 'attack') G.stop(G.player); spaceOrder = false }
})
window.addEventListener('blur', () => { spaceHeld = false; for (const h in held) delete held[h]; if (running && G && G.winner === null && !paused) setPaused(true) })

// ---------- 배경 (한 번만 그려 둔다) ----------
let bg = null
function buildBackground() {
  const S = 0.5
  bg = document.createElement('canvas')
  bg.width = bg.height = MAP * S
  const g = bg.getContext('2d')
  g.scale(S, S)
  // 풀밭
  const grd = g.createRadialGradient(MAP / 2, MAP / 2, 200, MAP / 2, MAP / 2, MAP * 0.8)
  grd.addColorStop(0, '#3f7a45')
  grd.addColorStop(1, '#2f6538')
  g.fillStyle = grd
  g.fillRect(0, 0, MAP, MAP)
  let seed = 11
  const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,60,30' : '90,150,80'},${0.12 + r() * 0.12})`; g.beginPath(); g.arc(r() * MAP, r() * MAP, 4 + r() * 12, 0, 7); g.fill() }
  // 정글 (진한 숲 덩어리)
  for (let i = 0; i < 70; i++) {
    const x = r() * MAP, y = r() * MAP
    // 라인에서 먼 곳에만
    if (nearLane(x, y, 260)) continue
    g.fillStyle = `rgba(14,48,26,${0.35 + r() * 0.25})`
    g.beginPath(); g.arc(x, y, 60 + r() * 110, 0, 7); g.fill()
  }
  // 강 (대각선)
  g.save()
  g.translate(MAP / 2, MAP / 2)
  g.rotate(Math.PI / 4)
  g.fillStyle = '#c9b98a'; g.fillRect(-MAP, -150, MAP * 2, 300)
  const rg = g.createLinearGradient(0, -120, 0, 120)
  rg.addColorStop(0, '#2f78b8'); rg.addColorStop(0.5, '#4aa0e0'); rg.addColorStop(1, '#2f78b8')
  g.fillStyle = rg; g.fillRect(-MAP, -115, MAP * 2, 230)
  g.restore()
  // 길(라인)
  g.lineCap = 'round'; g.lineJoin = 'round'
  for (const pass of [0, 1]) {
    for (const lane of Object.values(LANES)) {
      g.strokeStyle = pass === 0 ? '#6a5a3a' : '#b79b66'
      g.lineWidth = pass === 0 ? 250 : 220
      g.beginPath()
      lane.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
    }
  }
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 8; g.setLineDash([30, 40])
  for (const lane of Object.values(LANES)) { g.beginPath(); lane.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke() }
  g.setLineDash([])
  // 기지
  for (const team of [0, 1]) {
    const b = BASE[team]
    const col = team === 0 ? '60,130,230' : '230,80,80'
    const bgGr = g.createRadialGradient(b.x, b.y, 40, b.x, b.y, 500)
    bgGr.addColorStop(0, `rgba(${col},0.55)`); bgGr.addColorStop(1, `rgba(${col},0)`)
    g.fillStyle = bgGr; g.beginPath(); g.arc(b.x, b.y, 500, 0, 7); g.fill()
    g.strokeStyle = `rgba(${col},0.7)`; g.lineWidth = 10; g.beginPath(); g.arc(b.x, b.y, 470, 0, 7); g.stroke()
    g.fillStyle = '#9aa4b4'; g.beginPath(); g.arc(b.x, b.y, 130, 0, 7); g.fill()
    g.strokeStyle = '#5a6474'; g.lineWidth = 8; g.stroke()
  }
  // 수풀
  for (let i = 0; i < 90; i++) {
    const x = r() * MAP, y = r() * MAP
    if (nearLane(x, y, 140)) continue
    for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(30,110,50,${0.7})`; g.beginPath(); g.arc(x + r() * 70 - 35, y + r() * 50 - 25, 24 + r() * 14, 0, 7); g.fill() }
  }
}
function nearLane(x, y, r) {
  for (const lane of Object.values(LANES)) {
    for (let i = 1; i < lane.length; i++) {
      const [ax, ay] = lane[i - 1], [bx, by] = lane[i]
      const dx = bx - ax, dy = by - ay
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
      if (Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) < r) return true
    }
  }
  return false
}
buildBackground()

// ---------- 그리기 ----------
const TEAM_COL = ['#4aa0ff', '#ff5a5a']
function bar(x, y, w, h, frac, col, back = 'rgba(0,0,0,0.6)') {
  ctx.fillStyle = back
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
  ctx.fillStyle = col
  ctx.fillRect(x, y, Math.max(0, w * Math.min(1, frac)), h)
}
// 공격할 때 앞으로 쑥 나갔다 돌아오는(근접) / 뒤로 살짝 밀리는(원거리) 모션
function atkOffset(u) {
  const dtk = G.time - (u.atkAt === undefined ? -9 : u.atkAt)
  if (dtk < 0 || dtk > 0.2) return [0, 0]
  const ph = Math.sin(Math.PI * (dtk / 0.2))
  const mag = (u.kind === 'turret' || u.range > 220 ? -0.16 : 0.36) * u.r * ph
  return [Math.cos(u.atkAng || 0) * mag, Math.sin(u.atkAng || 0) * mag]
}
// 맞으면 때린 방향으로 순간 밀렸다 돌아온다
function hitOffset(u) {
  const dk = G.time - (u.flashAt === undefined ? -9 : u.flashAt)
  if (dk < 0 || dk > 0.14 || u.hitAng === undefined) return [0, 0]
  const mag = 9 * (1 - dk / 0.14) * (u.kind === 'champ' ? 0.7 : 1)
  return [Math.cos(u.hitAng) * mag, Math.sin(u.hitAng) * mag]
}
const flashing = (u) => G.time - (u.flashAt === undefined ? -9 : u.flashAt) < 0.12
function drawChampion(u) {
  const r = u.r
  const hover = mouse.over === u
  const [ox0, oy0] = atkOffset(u)
  const [hx, hy] = hitOffset(u)
  const ox = ox0 + hx, oy = oy0 + hy
  ctx.save()
  ctx.translate(ox, oy)
  // 그림자
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath(); ctx.ellipse(u.x, u.y + r * 0.7, r * 0.95, r * 0.4, 0, 0, 7); ctx.fill()
  // 몸통 (챔피언마다 다른 모습)
  paintChamp(ctx, u.champId, { x: u.x, y: u.y, r, face: u.face, team: u.team, t: G.time + u.id, speed: Math.hypot(u.vx || 0, u.vy || 0), atk: G.time - (u.atkAt === undefined ? -9 : u.atkAt) })
  if (hover) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(u.x, u.y, r * 1.32, 0, 7); ctx.stroke() }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  // 상태
  if (G.hasSt(u, 'stun')) { ctx.font = '20px sans-serif'; ctx.fillText('💫', u.x, u.y - r - 34) }
  if (G.slowAmt(u) > 0) { ctx.strokeStyle = 'rgba(120,200,255,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(u.x, u.y, r + 9, 0, 7); ctx.stroke() }
  const sh = u.st.reduce((a, e) => a + (e.t === 'shield' && e.until > G.time ? e.v : 0), 0)
  if (sh > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(u.x, u.y, r + 13, 0, 7); ctx.stroke() }
  // 근접 챔피언: 무기가 호를 그리며 휘둘러진다 (잔상 포함)
  const sk = (G.time - (u.atkAt === undefined ? -9 : u.atkAt)) / 0.2
  if (sk >= 0 && sk < 1 && u.champ.melee) {
    const e = 1 - Math.pow(1 - sk, 3)
    const a = (u.atkAng || 0) - 1.35 + 2.4 * e
    ctx.lineCap = 'round'
    for (let i = 3; i >= 0; i--) {
      const aa = a - i * 0.3
      ctx.globalAlpha = (1 - sk) * (0.16 + (3 - i) * 0.12)
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 9 - i * 1.5
      ctx.beginPath(); ctx.moveTo(u.x + Math.cos(aa) * r * 0.6, u.y + Math.sin(aa) * r * 0.6); ctx.lineTo(u.x + Math.cos(aa) * (r + 44), u.y + Math.sin(aa) * (r + 44)); ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = u.champ.color; ctx.lineWidth = 10
    ctx.beginPath(); ctx.moveTo(u.x + Math.cos(a) * r * 0.6, u.y + Math.sin(a) * r * 0.6); ctx.lineTo(u.x + Math.cos(a) * (r + 46), u.y + Math.sin(a) * (r + 46)); ctx.stroke()
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.moveTo(u.x + Math.cos(a) * r * 0.9, u.y + Math.sin(a) * r * 0.9); ctx.lineTo(u.x + Math.cos(a) * (r + 46), u.y + Math.sin(a) * (r + 46)); ctx.stroke()
    ctx.lineCap = 'butt'
  }
  if (flashing(u)) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(u.x, u.y, r + 4, 0, 7); ctx.fill() }
  ctx.restore()
  // 체력/마나/이름
  const bw = 76
  const by = u.y - r - 22
  bar(u.x - bw / 2, by, bw, 9, u.hp / u.maxHp, u.team === 0 ? '#4be38d' : '#ff5a4a')
  // 방패 표시
  if (sh > 0) bar(u.x - bw / 2, by - 3, bw, 3, sh / u.maxHp, '#fff', 'rgba(0,0,0,0)')
  bar(u.x - bw / 2, by + 10, bw, 4, u.mp / u.maxMp, '#5aa8ff')
  ctx.fillStyle = TEAM_COL[u.team]
  ctx.beginPath(); ctx.arc(u.x - bw / 2 - 9, by + 4, 9, 0, 7); ctx.fill()
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.fillText(u.lvl, u.x - bw / 2 - 9, by + 5)
  ctx.font = 'bold 12px sans-serif'
  ctx.fillStyle = u === G.player ? '#ffe36a' : '#fff'
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3
  ctx.strokeText(u.name, u.x, by - 8)
  ctx.fillText(u.name, u.x, by - 8)
  if (u.recall > 0) {
    bar(u.x - 30, u.y + r + 10, 60, 6, 1 - u.recall / 7, '#7ad8ff')
    ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.fillText('귀환', u.x, u.y + r + 24)
  }
}
function drawMinion(u) {
  const r = u.r
  const [ox0, oy0] = atkOffset(u)
  const [hx, hy] = hitOffset(u)
  ctx.save()
  ctx.translate(ox0 + hx, oy0 + hy)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath(); ctx.ellipse(u.x, u.y + r * 0.7, r * 0.9, r * 0.35, 0, 0, 7); ctx.fill()
  paintMinion(ctx, u.k, { x: u.x, y: u.y, r, face: u.face, team: u.team, t: G.time + u.id, speed: Math.hypot(u.vx || 0, u.vy || 0), atk: G.time - (u.atkAt === undefined ? -9 : u.atkAt) })
  if (flashing(u)) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(u.x, u.y, r, 0, 7); ctx.fill() }
  if (mouse.over === u) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(u.x, u.y, r + 4, 0, 7); ctx.stroke() }
  ctx.restore()
  if (G.hasSt(u, 'stun')) { ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💫', u.x, u.y - r - 18) }
  if (u.hp < u.maxHp) bar(u.x - r, u.y - r - 10, r * 2, 5, u.hp / u.maxHp, u.team === 0 ? '#4be38d' : '#ff5a4a')
}
function drawTurret(u) {
  const col = TEAM_COL[u.team]
  const px = u.x, py = u.y
  const near = G.player && Math.hypot(G.player.x - px, G.player.y - py) < 1300
  if (near && !u.dead && u.team !== 0) {
    ctx.strokeStyle = 'rgba(255,90,90,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([14, 12])
    ctx.beginPath(); ctx.arc(px, py, TURRET.range, 0, 7); ctx.stroke(); ctx.setLineDash([])
  }
  if (u.dead) { ctx.fillStyle = 'rgba(40,40,40,0.8)'; ctx.beginPath(); ctx.arc(px, py, 38, 0, 7); ctx.fill(); ctx.fillStyle = '#555'; ctx.fillRect(px - 24, py - 8, 18, 14); ctx.fillRect(px + 6, py, 20, 12); return }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath(); ctx.ellipse(px, py + 30, 50, 18, 0, 0, 7); ctx.fill()
  // 받침
  ctx.fillStyle = '#6a7484'; ctx.beginPath(); ctx.arc(px, py, 46, 0, 7); ctx.fill()
  ctx.strokeStyle = '#2a3240'; ctx.lineWidth = 4; ctx.stroke()
  ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(px, py, 38, 0, 7); ctx.stroke()
  // 몸통 (위로 솟은 기둥)
  ctx.fillStyle = '#8a94a6'; ctx.fillRect(px - 17, py - 62, 34, 62)
  ctx.fillStyle = '#5a6476'; ctx.fillRect(px + 6, py - 62, 11, 62)
  ctx.fillStyle = col; ctx.fillRect(px - 17, py - 36, 34, 8)
  // 수정
  ctx.fillStyle = u.locked ? '#9aa4b4' : col
  ctx.beginPath(); ctx.moveTo(px, py - 100); ctx.lineTo(px + 15, py - 78); ctx.lineTo(px, py - 60); ctx.lineTo(px - 15, py - 78); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke()
  if (u.locked) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, 54, 0, 7); ctx.stroke() }
  bar(px - 40, py - 118, 80, 8, u.hp / u.maxHp, u.team === 0 ? '#4be38d' : '#ff5a4a')
  if (mouse.over === u) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, 52, 0, 7); ctx.stroke() }
}
function drawNexus(u) {
  const col = TEAM_COL[u.team]
  const px = u.x, py = u.y
  if (u.dead) { ctx.fillStyle = 'rgba(30,30,30,0.9)'; ctx.beginPath(); ctx.arc(px, py, 90, 0, 7); ctx.fill(); return }
  const pulse = 1 + Math.sin(G.time * 3) * 0.04
  const gl = ctx.createRadialGradient(px, py, 10, px, py, 150)
  gl.addColorStop(0, u.team === 0 ? 'rgba(90,170,255,0.6)' : 'rgba(255,100,100,0.6)'); gl.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(px, py, 150, 0, 7); ctx.fill()
  ctx.fillStyle = '#6a7484'; ctx.beginPath(); ctx.arc(px, py, 80, 0, 7); ctx.fill()
  ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.stroke()
  ctx.fillStyle = col
  ctx.beginPath(); ctx.moveTo(px, py - 110 * pulse); ctx.lineTo(px + 46 * pulse, py - 20); ctx.lineTo(px, py + 40); ctx.lineTo(px - 46 * pulse, py - 20); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.beginPath(); ctx.moveTo(px, py - 110 * pulse); ctx.lineTo(px + 46 * pulse, py - 20); ctx.lineTo(px, py - 20); ctx.closePath(); ctx.fill()
  if (u.locked) { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(px, py, 94, 0, 7); ctx.stroke() }
  bar(px - 60, py - 134, 120, 10, u.hp / u.maxHp, u.team === 0 ? '#4be38d' : '#ff5a4a')
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText(u.team === 0 ? '아군 넥서스' : '적 넥서스', px, py - 142)
}
function drawFx() {
  const now = G.time
  // 지대
  for (const z of G.zones) {
    ctx.fillStyle = z.color + '33'
    ctx.strokeStyle = z.color + 'aa'
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.fill(); ctx.stroke()
  }
  for (const f of G.fx) {
    const k = (now - f.t) / f.max
    if (k < 0 || k > 1) continue
    if (typeof f.x === 'number' && !onScreen(f.x, f.y, 520)) continue
    if (f.k === 'tele') {
      const cx = f.follow && !f.follow.dead ? f.follow.x : f.x, cy = f.follow && !f.follow.dead ? f.follow.y : f.y
      ctx.fillStyle = f.color + '2a'; ctx.strokeStyle = f.color + 'cc'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(cx, cy, f.r, 0, 7); ctx.stroke()
      ctx.beginPath(); ctx.arc(cx, cy, f.r * k, 0, 7); ctx.fill()
    } else if (f.k === 'burst') {
      ctx.globalAlpha = 1 - k
      ctx.fillStyle = f.color
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.6 + k * 0.4), 0, 7); ctx.fill()
      ctx.globalAlpha = 1
    } else if (f.k === 'ring') {
      ctx.globalAlpha = 1 - k
      ctx.strokeStyle = f.color; ctx.lineWidth = 5
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.3 + k * 0.9), 0, 7); ctx.stroke()
      ctx.globalAlpha = 1
    } else if (f.k === 'slash') {
      // 근접 휘두름: 초승달 모양 궤적이 쓸고 지나간다
      const a0 = f.ang - 1.05, sweep = 2.1 * Math.min(1, k * 1.8)
      ctx.globalAlpha = 1 - k
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 15 * (1 - k * 0.5); ctx.lineCap = 'round'
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 30, a0, a0 + sweep); ctx.stroke()
      ctx.strokeStyle = f.color; ctx.lineWidth = 7
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 22, a0 + 0.1, a0 + sweep * 0.92); ctx.stroke()
      ctx.globalAlpha = 1; ctx.lineCap = 'butt'
    } else if (f.k === 'muzzle') {
      // 원거리 발사: 앞쪽에서 번쩍
      const mx = f.x + Math.cos(f.ang) * (f.r + 12), my = f.y + Math.sin(f.ang) * (f.r + 12)
      ctx.globalAlpha = 1 - k
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx, my, 9 * (1 - k) + 3, 0, 7); ctx.fill()
      ctx.strokeStyle = f.color; ctx.lineWidth = 3
      for (let i = -1; i <= 1; i++) { const a = f.ang + i * 0.5; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a) * 22 * (0.4 + k), my + Math.sin(a) * 22 * (0.4 + k)); ctx.stroke() }
      ctx.globalAlpha = 1
    } else if (f.k === 'spark') {
      // 타격 불꽃: 맞은 곳에서 튀어 나간다
      ctx.globalAlpha = 1 - k
      ctx.lineCap = 'round'
      for (let i = 0; i < 7; i++) {
        const a = f.ang + (i - 3) * 0.42 + Math.sin(i * 12.9) * 0.15
        const d0 = 10 + k * 34, d1 = d0 + 16 * (1 - k)
        ctx.strokeStyle = i % 2 ? '#fff' : f.color; ctx.lineWidth = 4.5
        ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * d0, f.y + Math.sin(a) * d0); ctx.lineTo(f.x + Math.cos(a) * d1, f.y + Math.sin(a) * d1); ctx.stroke()
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt'
    } else if (f.k === 'line') {
      ctx.globalAlpha = 1 - k
      ctx.strokeStyle = f.color; ctx.lineWidth = 10 * (1 - k)
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2, f.y2); ctx.stroke()
      ctx.globalAlpha = 1
    }
  }
}
function drawProjs() {
  for (const p of G.projs) {
    if (!onScreen(p.x, p.y, 200)) continue
    if (p.type === 'auto') {
      if (p.dx !== undefined && p.src.kind !== 'minion') { ctx.strokeStyle = p.color; ctx.globalAlpha = 0.55; ctx.lineWidth = p.src.kind === 'turret' ? 8 : 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x - p.dx * 34, p.y - p.dy * 34); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'butt' }
      ctx.fillStyle = p.color
      if (p.src.kind !== 'minion') { ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.arc(p.x, p.y, p.src.kind === 'turret' ? 15 : 12, 0, 7); ctx.fill(); ctx.globalAlpha = 1 }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.src.kind === 'turret' ? 9 : p.src.kind === 'champ' ? 7 : 5, 0, 7); ctx.fill()
      if (p.src.kind === 'turret') { ctx.fillStyle = 'rgba(255,170,60,0.4)'; ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, 7); ctx.fill() }
    } else {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(Math.atan2(p.dy, p.dx))
      ctx.fillStyle = p.color
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.ellipse(0, 0, Math.max(18, p.w * 0.9 + 10) + 8, Math.max(6, p.w * 0.55) + 6, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1
      ctx.beginPath(); ctx.ellipse(0, 0, Math.max(18, p.w * 0.9 + 10), Math.max(6, p.w * 0.55), 0, 0, 7); ctx.fill()
      ctx.restore()
    }
  }
}
function drawFloaters() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (const f of G.fx) {
    if (f.k !== 'dmg' && f.k !== 'text') continue
    const k = (G.time - f.t) / f.max
    if (k < 0 || k > 1) continue
    ctx.globalAlpha = 1 - k * k
    const pop = 1 + Math.max(0, 1 - k * 5) * 0.8
    ctx.font = `bold ${Math.round((f.big ? 24 : 15) * pop)}px sans-serif`
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4
    ctx.strokeText(f.text, f.x, f.y - k * 40)
    ctx.fillStyle = f.color
    ctx.fillText(f.text, f.x, f.y - k * 40)
  }
  ctx.globalAlpha = 1
}

// 화면 밖(여유 m)이면 그리지 않는다
function onScreen(x, y, m = 160) { return Math.abs(x - cam.x) < W / 2 / Z + m && Math.abs(y - cam.y) < H / 2 / Z + m }
function drawWorld() {
  const p = G.player
  ctx.save()
  const shx = (Math.random() - 0.5) * shakeAmt * 2, shy = (Math.random() - 0.5) * shakeAmt * 2
  ctx.setTransform(Z * DPR, 0, 0, Z * DPR, (W / 2 - cam.x * Z + shx) * DPR, (H / 2 - cam.y * Z + shy) * DPR)
  ctx.drawImage(bg, 0, 0, MAP, MAP)
  // 맵 밖
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 20; ctx.strokeRect(0, 0, MAP, MAP)
  // 마우스 아래 적
  mouse.over = running && !paused ? enemyAt(mouse.wx, mouse.wy) : null
  canvas.style.cursor = mouse.over ? 'url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2732%27 height=%2732%27><text y=%2724%27 font-size=%2722%27>⚔️</text></svg>") 6 6, crosshair' : ''
  drawFx()
  for (const u of G.units) if (u.kind === 'nexus' && onScreen(u.x, u.y, 260)) drawNexus(u)
  for (const u of G.units) if (u.kind === 'turret' && onScreen(u.x, u.y, TURRET.range + 60)) drawTurret(u)
  const mobile = G.units.filter((u) => !u.dead && (u.kind === 'minion' || u.kind === 'champ') && onScreen(u.x, u.y, 140)).sort((a, b) => a.y - b.y)
  for (const u of mobile) (u.kind === 'minion' ? drawMinion : drawChampion)(u)
  drawProjs()
  // 클릭 표시
  const now = performance.now()
  clickFx = clickFx.filter((c) => now - c.t < 450)
  for (const c of clickFx) { const k = (now - c.t) / 450; ctx.globalAlpha = 1 - k; ctx.strokeStyle = c.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(c.x, c.y, 10 + k * 26, 0, 7); ctx.stroke() }
  ctx.globalAlpha = 1
  // 공격 대상 표시(내가 공격 명령 중인 적에게 붉은 조준 표식) + Space 를 누르는 동안 공격 사거리
  if (p && !p.dead) {
    const o = p.order
    const tg = o && o.type === 'attack' && o.target && !o.target.dead ? o.target : null
    if (spaceHeld || tg) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.setLineDash([10, 10])
      ctx.beginPath(); ctx.arc(p.x, p.y, p.range + (tg ? tg.r : 0) * 0.0, 0, 7); ctx.stroke(); ctx.setLineDash([])
    }
    if (tg) {
      const t = performance.now() / 1000
      const rr = tg.r + 12 + Math.sin(t * 9) * 3
      ctx.strokeStyle = '#ff4a4a'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(tg.x, tg.y, rr, 0, 7); ctx.stroke()
      ctx.lineWidth = 4
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t * 2.2; ctx.beginPath(); ctx.arc(tg.x, tg.y, rr + 6, a - 0.22, a + 0.22); ctx.stroke() }
      // 나와 대상을 잇는 가는 선
      ctx.strokeStyle = 'rgba(255,74,74,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8])
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tg.x, tg.y); ctx.stroke(); ctx.setLineDash([])
    }
  }
  // 조준 보조선 (Q W E R 누르는 중이 아니라도 사거리 감각용: 공격 사거리)
  if (p && !p.dead && keys.alt) { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.range, 0, 7); ctx.stroke() }
  drawFloaters()
  ctx.restore()
}

// ---------- HUD ----------
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }
function drawHud() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
  hudRects = []
  tooltip = null
  const p = G.player
  // 상단 점수판
  const m = Math.floor(G.time / 60), s = String(Math.floor(G.time % 60)).padStart(2, '0')
  ctx.fillStyle = 'rgba(8,12,20,0.78)'
  roundRect(W / 2 - 130, 8, 260, 40, 12); ctx.fill()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = 'bold 22px sans-serif'
  ctx.fillStyle = TEAM_COL[0]; ctx.fillText(G.teamKills[0], W / 2 - 92, 29)
  ctx.fillStyle = TEAM_COL[1]; ctx.fillText(G.teamKills[1], W / 2 + 92, 29)
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.fillText(`${m}:${s}`, W / 2, 29)
  // 팀 상태 (생존 점)
  for (const c of G.champs) {
    const idx = G.champs.filter((x) => x.team === c.team).indexOf(c)
    const cx = W / 2 + (c.team === 0 ? -170 - idx * 26 : 170 + idx * 26)
    ctx.globalAlpha = c.dead ? 0.35 : 1
    ctx.drawImage(getPortrait(c.champId, c.team, 24), cx - 12, 16, 24, 24)
    ctx.strokeStyle = TEAM_COL[c.team]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, 28, 12, 0, 7); ctx.stroke()
    ctx.globalAlpha = 1
  }
  // 조작 안내
  ctx.textAlign = 'left'; ctx.font = '12px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.fillText(`⌨ 이동: ${kbMode ? 'WASD / 방향키' : '우클릭 / 방향키'} · Space(누르고 있기): 자동 공격 · Tab: WASD 모드 ${kbMode ? '켬(스킬 Q E R T)' : '끔'}`, 12, 22)
  // 알림 피드
  ctx.textAlign = 'right'
  ctx.font = 'bold 13px sans-serif'
  G.feed.slice(-6).forEach((f, i) => {
    const age = G.time - f.t
    ctx.globalAlpha = Math.min(1, 7 - age)
    const w = ctx.measureText(f.text).width + 20
    ctx.fillStyle = 'rgba(8,12,20,0.75)'; roundRect(W - 14 - w, 60 + i * 26, w, 22, 6); ctx.fill()
    ctx.fillStyle = f.team === 0 ? '#8ac8ff' : f.team === 1 ? '#ff9a9a' : '#fff'
    ctx.fillText(f.text, W - 24, 72 + i * 26)
  })
  ctx.globalAlpha = 1

  // 미니맵
  const mm = minimapRect()
  ctx.fillStyle = 'rgba(8,12,20,0.88)'; roundRect(mm.x - 4, mm.y - 4, mm.s + 8, mm.s + 8, 8); ctx.fill()
  ctx.save()
  roundRect(mm.x, mm.y, mm.s, mm.s, 4); ctx.clip()
  ctx.drawImage(bg, mm.x, mm.y, mm.s, mm.s)
  const mx = (x) => mm.x + (x / MAP) * mm.s, my = (y) => mm.y + (y / MAP) * mm.s
  for (const u of G.units) {
    if (u.dead) continue
    if (u.kind === 'minion') { ctx.fillStyle = TEAM_COL[u.team]; ctx.fillRect(mx(u.x) - 1.5, my(u.y) - 1.5, 3, 3) }
    else if (u.kind === 'turret') { ctx.fillStyle = TEAM_COL[u.team]; ctx.fillRect(mx(u.x) - 3.5, my(u.y) - 3.5, 7, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(mx(u.x) - 3.5, my(u.y) - 3.5, 7, 7) }
    else if (u.kind === 'nexus') { ctx.fillStyle = TEAM_COL[u.team]; ctx.beginPath(); ctx.arc(mx(u.x), my(u.y), 7, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke() }
  }
  for (const c of G.champs) {
    if (c.dead) continue
    ctx.fillStyle = TEAM_COL[c.team]; ctx.beginPath(); ctx.arc(mx(c.x), my(c.y), c === p ? 6 : 5, 0, 7); ctx.fill()
    ctx.strokeStyle = c === p ? '#ffe36a' : '#fff'; ctx.lineWidth = c === p ? 2 : 1; ctx.stroke()
  }
  // 카메라 영역
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1
  ctx.strokeRect(mx(cam.x - W / 2 / Z), my(cam.y - H / 2 / Z), (W / Z / MAP) * mm.s, (H / Z / MAP) * mm.s)
  ctx.restore()

  // 하단 패널
  const pw = Math.min(980, W - mm.s - 44)
  const px = 12 + Math.max(0, (W - mm.s - 30 - pw) / 2)
  const py = H - 140
  ctx.fillStyle = 'rgba(10,14,22,0.92)'; roundRect(px, py, pw, 128, 14); ctx.fill()
  ctx.strokeStyle = '#33465f'; ctx.lineWidth = 2; ctx.stroke()
  // 초상화 + 레벨 + 경험치
  const cx = px + 66, cy = py + 62
  ctx.drawImage(getPortrait(p.champId, 0, 84, 2), cx - 42, cy - 42, 84, 84)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 7); ctx.stroke()
  const xpFrac = p.lvl >= 18 ? 1 : p.xp / XP_TABLE(p.lvl)
  ctx.strokeStyle = '#c8a0ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * xpFrac); ctx.stroke()
  ctx.fillStyle = '#1a2438'; ctx.beginPath(); ctx.arc(cx + 34, cy + 34, 15, 0, 7); ctx.fill()
  ctx.strokeStyle = '#ffe36a'; ctx.lineWidth = 2; ctx.stroke()
  ctx.fillStyle = '#ffe36a'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(p.lvl, cx + 34, cy + 35)
  // 체력/마나
  const bx = px + 130
  bar(bx, py + 14, 300, 20, p.hp / p.maxHp, '#3fbf6a')
  bar(bx, py + 38, 300, 14, p.mp / p.maxMp, '#3a86e0')
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText(`${Math.ceil(p.hp)} / ${Math.ceil(p.maxHp)}`, bx + 150, py + 25)
  ctx.font = '11px sans-serif'; ctx.fillText(`${Math.ceil(p.mp)} / ${Math.ceil(p.maxMp)}`, bx + 150, py + 46)
  // 스킬
  SKILL_KEYS.forEach((key, i) => {
    const def = G.skillDef(p, key)
    const rank = p.skills[key]
    const x = bx + i * 66, y = py + 62, sz = 58
    const cd = p.cd[key]
    const ready = rank > 0 && cd <= 0 && p.mp >= def.cost[Math.max(0, rank - 1)]
    ctx.fillStyle = rank > 0 ? '#1c2a44' : '#10161f'
    roundRect(x, y, sz, sz, 10); ctx.fill()
    ctx.strokeStyle = ready ? '#ffe36a' : '#33465f'; ctx.lineWidth = ready ? 3 : 2; ctx.stroke()
    ctx.font = '28px sans-serif'; ctx.fillStyle = '#fff'; ctx.globalAlpha = rank > 0 ? 1 : 0.35
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(def.icon, x + sz / 2, y + sz / 2 + 2)
    ctx.globalAlpha = 1
    if (rank > 0 && cd > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)'
      ctx.beginPath(); ctx.moveTo(x + sz / 2, y + sz / 2); ctx.arc(x + sz / 2, y + sz / 2, sz, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cd / def.cd[rank - 1]), false); ctx.closePath()
      ctx.save(); roundRect(x, y, sz, sz, 10); ctx.clip(); ctx.fill(); ctx.restore()
      ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.fillText(cd >= 10 ? Math.ceil(cd) : cd.toFixed(1), x + sz / 2, y + sz / 2)
    } else if (rank > 0 && p.mp < def.cost[rank - 1]) { ctx.fillStyle = 'rgba(30,60,160,0.5)'; roundRect(x, y, sz, sz, 10); ctx.fill() }
    ctx.fillStyle = '#ffe36a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(skillLabel(key), x + 5, y + 10)
    // 랭크 점
    for (let r = 0; r < (key === 'R' ? 3 : 5); r++) { ctx.fillStyle = r < rank ? '#ffe36a' : '#33465f'; ctx.fillRect(x + 6 + r * 10, y + sz + 3, 7, 4) }
    // 레벨업 버튼
    if (G.canLevel(p, key)) {
      const bxr = x + sz - 17, byr = y - 5 // 아이콘 오른쪽 위 모서리에 걸친 + 버튼
      ctx.fillStyle = '#ffe36a'; ctx.beginPath(); ctx.arc(bxr + 11, byr + 11, 11, 0, 7); ctx.fill()
      ctx.strokeStyle = '#2a1c06'; ctx.lineWidth = 2; ctx.stroke()
      ctx.fillStyle = '#2a1c06'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('+', bxr + 11, byr + 12)
      hudRects.push({ x: bxr - 2, y: byr - 2, w: 26, h: 26, fn: () => { if (G.levelSkill(p, key)) sfx.click() } })
    }
    if (mouse.x >= x && mouse.x <= x + sz && mouse.y >= y && mouse.y <= y + sz) tooltip = { x, y, title: `${skillLabel(key)} — ${def.name}${rank > 0 ? ` (${rank}랭크)` : ''}`, lines: [def.desc, rank > 0 ? `재사용 ${def.cd[rank - 1]}초 · 마나 ${def.cost[rank - 1]}` : '아직 배우지 않았어요 (+ 또는 Ctrl+' + (kbMode ? '1234'['QWER'.indexOf(key)] : key) + ')'] }
  })
  // 소환사 주문
  ;['D', 'F'].forEach((key, i) => {
    const x = bx + 4 * 66 + 12 + i * 52, y = py + 68, sz = 44
    const cd = p.cd[key]
    ctx.fillStyle = '#1c2a44'; roundRect(x, y, sz, sz, 9); ctx.fill()
    ctx.strokeStyle = cd <= 0 ? '#7ad8ff' : '#33465f'; ctx.lineWidth = 2; ctx.stroke()
    ctx.font = '22px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(SUMMONERS[key].icon, x + sz / 2, y + sz / 2 + 2)
    if (cd > 0) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; roundRect(x, y, sz, sz, 9); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(Math.ceil(cd), x + sz / 2, y + sz / 2) }
    ctx.fillStyle = '#7ad8ff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(skillLabel(key), x + 4, y + 9)
    if (mouse.x >= x && mouse.x <= x + sz && mouse.y >= y && mouse.y <= y + sz) tooltip = { x, y, title: `${skillLabel(key)} — ${SUMMONERS[key].name}`, lines: [SUMMONERS[key].desc, `재사용 ${SUMMONERS[key].cd}초`] }
  })
  // 아이템
  const ix = px + 512
  for (let i = 0; i < 6; i++) {
    const x = ix + (i % 3) * 50, y = py + 16 + Math.floor(i / 3) * 50
    ctx.fillStyle = '#131c2b'; roundRect(x, y, 44, 44, 8); ctx.fill()
    ctx.strokeStyle = '#33465f'; ctx.lineWidth = 2; ctx.stroke()
    const it = p.items[i] && ITEMS[p.items[i]]
    if (it) {
      ctx.font = '24px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(it.icon, x + 22, y + 23)
      if (mouse.x >= x && mouse.x <= x + 44 && mouse.y >= y && mouse.y <= y + 44) tooltip = { x, y, title: it.name, lines: [statText(it)] }
    }
  }
  // 능력치 · 골드
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '12px sans-serif'; ctx.fillStyle = '#c5d2e4'
  const sx = px + 684
  const stats = [[`⚔ ${Math.round(p.ad)}`, `✨ ${Math.round(p.ap)}`], [`🛡 ${Math.round(p.armor)}`, `🔰 ${Math.round(p.mr)}`], [`👟 ${Math.round(p.ms)}`, `⚡ ${p.as.toFixed(2)}`]]
  stats.forEach((row, i) => { ctx.fillText(row[0], sx, py + 24 + i * 22); ctx.fillText(row[1], sx + 62, py + 24 + i * 22) })
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 18px sans-serif'; ctx.fillText(`💰 ${Math.floor(p.gold)}`, sx, py + 114)
  ctx.font = '12px sans-serif'; ctx.fillStyle = '#9fb0c6'; ctx.fillText(`CS ${p.cs}  ${p.k}/${p.d}/${p.a}`, sx, py + 90)
  // 상점 버튼: 기지 밖에서는 '귀환' 버튼으로 바뀐다 (누르면 7초 뒤 기지에 도착해 상점이 자동으로 열려요)
  const sbx = px + pw - 104, sby = py + 76
  const atBase = G.inBase(p) || p.dead
  const recalling = p.recall > 0
  ctx.fillStyle = atBase ? '#e8c060' : recalling ? '#2a6a8a' : '#4a8ad8'
  roundRect(sbx, sby, 92, 38, 10); ctx.fill()
  if (recalling) { ctx.save(); roundRect(sbx, sby, 92, 38, 10); ctx.clip(); ctx.fillStyle = 'rgba(160,230,255,0.45)'; ctx.fillRect(sbx, sby, 92 * (1 - p.recall / 7), 38); ctx.restore() }
  ctx.fillStyle = atBase ? '#2a1c06' : '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText(atBase ? '🛒 상점 (P)' : recalling ? '귀환 중…' : '🏠 귀환 (B)', sbx + 46, sby + 20)
  hudRects.push({ x: sbx, y: sby, w: 92, h: 38, fn: () => (atBase ? toggleShop() : doRecall()) })
  if (p.sp > 0 && Object.keys(p.skills).some((k) => G.canLevel(p, k))) { ctx.fillStyle = '#ffe36a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`▲ 스킬 포인트 ${p.sp} — 노란 + 를 누르세요`, px + 8, py - 10) }

  // 툴팁
  if (tooltip) {
    ctx.font = '12px sans-serif'
    const w = Math.max(220, ...tooltip.lines.map((l) => ctx.measureText(l).width + 20))
    const h = 28 + tooltip.lines.length * 18
    const tx = Math.min(W - w - 8, Math.max(8, tooltip.x)), ty = tooltip.y - h - 30
    ctx.fillStyle = 'rgba(6,9,14,0.96)'; roundRect(tx, ty, w, h, 8); ctx.fill()
    ctx.strokeStyle = '#ffe36a'; ctx.lineWidth = 1.5; ctx.stroke()
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffe36a'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(tooltip.title, tx + 10, ty + 16)
    ctx.fillStyle = '#d8e2f2'; ctx.font = '12px sans-serif'
    tooltip.lines.forEach((l, i) => ctx.fillText(l, tx + 10, ty + 36 + i * 18))
  }
  // 사망 화면
  if (p.dead && G.winner === null) {
    ctx.fillStyle = 'rgba(20,20,30,0.45)'; ctx.fillRect(0, 0, W, H - 150)
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 34px sans-serif'
    ctx.fillText(`부활까지 ${Math.ceil(p.respawn)}초`, W / 2, H * 0.38)
    ctx.font = '15px sans-serif'; ctx.fillStyle = '#c5d2e4'; ctx.fillText('상점(P)에서 아이템을 살 수 있어요', W / 2, H * 0.38 + 34)
  }
  if (amove) { ctx.fillStyle = '#ff6a6a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('공격 이동 — 클릭할 곳을 고르세요 (A)', W / 2, 70) }
  // 일시 정지 / 쿨다운 표기 외
  if (G.winner !== null) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H) }
}

// ---------- 루프 ----------
let last = performance.now()
let perfSum = 0, perfN = 0
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000)
  const rawMs = now - last
  last = now
  if (running && !paused && rawMs < 250) {
    perfSum += rawMs; perfN++
    if (perfN >= 120) {
      if (perfSum / perfN > 22 && dprCap > 1 && (window.devicePixelRatio || 1) > 1) { dprCap = dprCap > 1.5 ? 1.5 : 1; resize() }
      perfSum = 0; perfN = 0
    }
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on') }
  if (running && G) {
    if (!paused) {
      if (!shopOpen()) updateKeyboardMove(G.player)
      if (!shopOpen()) updateSpaceAttack(G.player)
      const sc = hitStop > 0 ? 0.1 : 1
      hitStop = Math.max(0, hitStop - dt)
      shakeAmt = Math.max(0, shakeAmt - dt * 28)
      G.update(dt * sc)
      updateMusic(dt)
      shopOnArrival()
      if (shopOpen()) updateShopLive()
    }
    const p = G.player
    // 카메라
    const tx = p.dead ? p.x : p.x, ty = p.dead ? p.y : p.y
    cam.x += (tx - cam.x) * Math.min(1, dt * 9)
    cam.y += (ty - cam.y) * Math.min(1, dt * 9)
    worldMouse()
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    ctx.fillStyle = '#06090e'
    ctx.fillRect(0, 0, W, H)
    drawWorld()
    drawHud()
  } else {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    ctx.fillStyle = '#0b1016'
    ctx.fillRect(0, 0, W, H)
    // 메뉴 뒤 배경
    ctx.globalAlpha = 0.5
    ctx.drawImage(bg, W / 2 - 400, H / 2 - 400, 800, 800)
    ctx.globalAlpha = 1
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
window.addEventListener('keydown', (e) => { if (e.key === 'Alt') keys.alt = true })
window.addEventListener('keyup', (e) => { if (e.key === 'Alt') keys.alt = false })
window.__moba = { get G() { return G }, startGame, sel, cam, toggleShop, bgm, sfx, get running() { return running }, get spaceHeld() { return spaceHeld }, onGameEvent }
