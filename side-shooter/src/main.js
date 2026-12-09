// 스타 스트라이커 — 입력 · 메뉴 · 메인 루프
import { Game, W, H, DIFFS, STAGES, WEAPONS, WEAPON_IDS } from './sim.js'
import { render, renderMenuBg, fx, explode, spark, floatText } from './render.js'
import { sfx, bgm, unlock, toggleMute, isMuted } from './sfx.js'

const $ = (id) => document.getElementById(id)
const canvas = $('view')
const ctx = canvas.getContext('2d', { alpha: false })
let S = 1, OX = 0, OY = 0, DPR = 1
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(innerWidth * DPR); canvas.height = Math.round(innerHeight * DPR)
  S = Math.min(innerWidth / W, innerHeight / H); OX = (innerWidth - W * S) / 2; OY = (innerHeight - H * S) / 2
}
addEventListener('resize', resize); resize()

// ---------- 저장 ----------
const KEY = 'shmup-v1'
const save = { hi: 0, unlocked: 0, diff: 0, weapon: 'vulcan', auto: true, stage: 0, clears: 0 }
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}) } catch { /* noop */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)) } catch { /* noop */ } }

// ---------- 메뉴 ----------
function buildTitle() {
  const seg = (id, items, cur, on) => { $(id).innerHTML = items.map(([v, label, small, dis]) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}" ${dis ? 'disabled' : ''}>${label}${small ? `<small>${small}</small>` : ''}</button>`).join(''); for (const b of $(id).children) b.onclick = () => { sfx.click(); on(b.dataset.v); buildTitle() } }
  seg('segDiff', DIFFS.map((d, i) => [i, d.name, d.desc]), save.diff, (v) => (save.diff = Number(v)))
  seg('segWeapon', WEAPON_IDS.map((w) => [w, WEAPONS[w].name]), save.weapon, (v) => (save.weapon = v))
  seg('segStage', STAGES.map((s, i) => [i, `${i + 1}. ${s.name}`, '', i > save.unlocked]), Math.min(save.stage, save.unlocked), (v) => (save.stage = Number(v)))
  seg('segAuto', [[1, '자동 사격 (추천)'], [0, '직접 누르기']], save.auto ? 1 : 0, (v) => (save.auto = v === '1'))
  $('wDesc').textContent = '— ' + WEAPONS[save.weapon].desc
  $('hiTxt').textContent = `최고 점수 ${save.hi.toLocaleString()}${save.clears ? ` · 전체 클리어 ${save.clears}회` : ''}`
  persist()
}
buildTitle()

// ---------- 게임 ----------
let game = null
let mode = 'title' // title | play | pause | over
function start(stage = Math.min(save.stage, save.unlocked)) {
  unlock()
  game = new Game({ diff: save.diff, stage, weapon: save.weapon, autoFire: save.auto })
  mode = 'play'
  for (const id of ['title', 'pause', 'over']) $(id).classList.remove('on')
  fx.parts.length = 0; fx.rings.length = 0; fx.texts.length = 0
  syncTouch()
}
$('bStart').onclick = () => start()
$('bResume').onclick = () => setPause(false)
$('bRetry').onclick = () => { const st = game.stageIdx; start(st) }
$('bQuit').onclick = toTitle
$('bPause').onclick = () => { if (mode === 'play') setPause(true); else if (mode === 'pause') setPause(false) }
$('bMute').onclick = () => { unlock(); $('bMute').textContent = toggleMute() ? '🔇' : '🔊' }
$('bMute').textContent = isMuted() ? '🔇' : '🔊'
function setPause(v) {
  if (!game) return
  mode = v ? 'pause' : 'play'
  $('pause').classList.toggle('on', v)
  if (v) bgm.stop(); else playMusic()
}
function toTitle() {
  mode = 'title'; game = null; bgm.stop()
  for (const id of ['pause', 'over']) $(id).classList.remove('on')
  $('title').classList.add('on'); buildTitle(); syncTouch()
}
function playMusic() { if (!game) return; bgm.play(game.phase === 'boss' || game.phase === 'warning' ? 'boss' : game.stageIdx) }

// ---------- 입력 ----------
const keys = {}
let bombEdge = false
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
  unlock()
  if (e.code === 'KeyM') { $('bMute').textContent = toggleMute() ? '🔇' : '🔊'; return }
  if (mode === 'title') { if (e.code === 'Enter') start(); return }
  if (mode === 'over') { if (e.code === 'Enter') { const b = document.querySelector('#overBox .pri'); if (b) b.click() } return }
  if (e.code === 'KeyP' || e.code === 'Escape') { setPause(mode === 'play'); return }
  if (!e.repeat && (e.code === 'KeyX' || e.code === 'KeyK')) bombEdge = true
  keys[e.code] = true
})
addEventListener('keyup', (e) => { keys[e.code] = false })
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (mode === 'play') setPause(true) })
// 터치: 화면을 끈 만큼 기체가 따라 움직인다 (손가락이 기체를 가리지 않게)
const touch = { id: null, sx: 0, sy: 0, px: 0, py: 0, tx: null, ty: null }
function toLogical(e) { return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S } }
canvas.addEventListener('pointerdown', (e) => {
  unlock()
  if (mode !== 'play' || !game) return
  if (e.pointerType === 'mouse') return
  touch.id = e.pointerId; const q = toLogical(e); touch.sx = q.x; touch.sy = q.y; touch.px = game.player.x; touch.py = game.player.y; touch.tx = touch.px; touch.ty = touch.py
  canvas.setPointerCapture(e.pointerId); usedTouch = true; syncTouch()
})
canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== touch.id || !game) return; const q = toLogical(e); touch.tx = touch.px + (q.x - touch.sx) * 1.3; touch.ty = touch.py + (q.y - touch.sy) * 1.3 })
const endTouch = (e) => { if (e.pointerId === touch.id) { touch.id = null; touch.tx = null; touch.ty = null } }
canvas.addEventListener('pointerup', endTouch); canvas.addEventListener('pointercancel', endTouch)
let usedTouch = false
function syncTouch() { $('touch').classList.toggle('on', mode === 'play' && (usedTouch || matchMedia('(pointer: coarse)').matches)) }
$('tBomb').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); unlock(); bombEdge = true })
function readInput() {
  const k = keys
  const inp = {
    up: k.ArrowUp || k.KeyW, down: k.ArrowDown || k.KeyS, left: k.ArrowLeft || k.KeyA, right: k.ArrowRight || k.KeyD,
    fire: k.KeyZ || k.Space || k.KeyJ || touch.id !== null, focus: k.ShiftLeft || k.ShiftRight, bomb: bombEdge,
    tx: touch.tx, ty: touch.ty,
  }
  bombEdge = false
  return inp
}

// ---------- 게임 이벤트 → 소리 · 연출 ----------
let lastStage = -1, lastPhase = ''
function handleEvents() {
  for (const ev of game.ev) {
    switch (ev.type) {
      case 'shot': sfx.shot(ev.w); break
      case 'hit': sfx.hit(); spark(ev.x, ev.y, ev.boss ? '#ffd8f0' : '#fff6c0', 2); break
      case 'explode': explode(ev.x, ev.y, ev.size, ev.color); sfx.explode(ev.big); if (ev.big) fx.shake = Math.max(fx.shake, 0.5); break
      case 'spark': spark(ev.x, ev.y, ev.color, 1); break
      case 'hurt': sfx.hurt(); fx.shake = 0.6; fx.flash = 0.5; floatText(ev.x, ev.y - 20, ev.why === 'beam' ? '레이저!' : ev.why === 'wall' ? '벽 충돌!' : '피격!', '#ff8a9a'); break
      case 'death': sfx.death(); explode(ev.x, ev.y, 2, '#5ee7ff'); fx.shake = 1; break
      case 'power': sfx.power(); floatText(game.player.x, game.player.y - 26, ev.lv >= 4 ? 'MAX POWER!' : `POWER ${ev.lv}`, '#ff7a6a', 18); break
      case 'item': sfx.item(); floatText(game.player.x, game.player.y - 26, ev.what, '#ffd8a0'); break
      case 'weapon': sfx.weapon(); floatText(game.player.x, game.player.y - 26, WEAPONS[ev.w].name + '!', WEAPONS[ev.w].color, 18); break
      case 'medal': sfx.medal(); floatText(ev.x, ev.y, `+${Math.round(500 * game.mult())}`, '#ffd23f', 13); break
      case 'graze': if (Math.random() < 0.4) sfx.graze(); spark(ev.x, ev.y, '#9fe8ff', 1); break
      case 'groupbonus': floatText(ev.x, ev.y - 10, '편대 격파!', '#ffd23f'); break
      case 'bomb': sfx.bomb(); fx.bombT = 1.0; fx.flash = 0.8; fx.shake = 0.8; break
      case 'warning': sfx.warning(); bgm.stop(); break
      case 'boss': bgm.play('boss'); break
      case 'bossdown': sfx.explode(true); fx.shake = 1.2; fx.flash = 1; explode(ev.x, ev.y, 3, '#ffb347'); bgm.stop(); break
      case 'clear': sfx.clear(); save.unlocked = Math.max(save.unlocked, Math.min(STAGES.length - 1, game.stageIdx + 1)); persist(); break
      case 'stage': playMusic(); break
      case 'extend': sfx.extend(); floatText(game.player.x, game.player.y - 30, '1UP!', '#7dff7a', 20); break
      case 'gameover': sfx.gameover(); bgm.stop(); setTimeout(showGameOver, 900); break
      case 'ending': bgm.stop(); setTimeout(showEnding, 600); break
      case 'continue': playMusic(); break
    }
  }
  game.ev.length = 0
}
function recordHi() { if (game.score > save.hi) { save.hi = game.score; persist(); return true } return false }
function showGameOver() {
  mode = 'over'; syncTouch()
  const newHi = recordHi()
  $('overBox').innerHTML = `<div class="big" style="color:#ff8a9a">GAME OVER</div><p class="center">STAGE ${game.stageIdx + 1} · ${game.stage.name}<br>점수 <b>${game.score.toLocaleString()}</b>${newHi ? ' <b style="color:#ffd23f">최고 기록!</b>' : ''}</p><p class="center" style="color:#9ab0d0;font-size:.85rem">이어하기를 하면 이 자리에서 다시 시작해요 (점수는 0부터).</p><div class="row"><button class="pri" id="oCont">이어하기 (Enter)</button><button id="oRetry">스테이지 처음부터</button><button id="oTitle">타이틀</button></div>`
  $('over').classList.add('on')
  $('oCont').onclick = () => { $('over').classList.remove('on'); game.continueGame(); mode = 'play'; syncTouch() }
  $('oRetry').onclick = () => start(game.stageIdx)
  $('oTitle').onclick = toTitle
}
function showEnding() {
  mode = 'over'; syncTouch()
  const newHi = recordHi()
  save.clears++; persist()
  const s = game.stats
  const rank = game.score >= 900000 ? 'S' : game.score >= 650000 ? 'A' : game.score >= 420000 ? 'B' : 'C'
  sfx.clear()
  $('overBox').innerHTML = `<div class="big" style="color:#ffd23f">🎉 ALL CLEAR!</div><p class="center">마더 브레인을 쓰러뜨리고 은하에 평화가 찾아왔습니다.<br>${DIFFS[save.diff].name} 난이도 · 무기 ${WEAPONS[game.player.weapon].name}</p><div class="big">랭크 ${rank}</div><p class="center">점수 <b>${game.score.toLocaleString()}</b>${newHi ? ' <b style="color:#ffd23f">최고 기록!</b>' : ''}<br>격파 ${s.kills} · 피격 ${s.hits} · 폭탄 사용 ${s.bombsUsed}</p><div class="row"><button class="pri" id="oAgain">다시 출격 (Enter)</button><button id="oTitle">타이틀</button></div>`
  $('over').classList.add('on')
  $('oAgain').onclick = () => start(0)
  $('oTitle').onclick = toTitle
}

// ---------- 메인 루프 ----------
let last = performance.now(), T = 0
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000)
  last = now; T += dt
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
  ctx.fillStyle = '#02040c'; ctx.fillRect(0, 0, innerWidth, innerHeight)
  ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * OX, DPR * OY)
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip()
  if (game) {
    if (mode === 'play') {
      game.update(dt, readInput())
      if (game.phase !== lastPhase) { if (game.phase === 'boss' && lastPhase !== 'boss') { /* 보스 음악은 이벤트에서 */ } lastPhase = game.phase }
      handleEvents()
    }
    render(ctx, game, T, mode === 'play' ? dt : 0, save.hi)
  } else renderMenuBg(ctx, T)
  ctx.restore()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
window.__ss = { get game() { return game }, start, save, get mode() { return mode } }
