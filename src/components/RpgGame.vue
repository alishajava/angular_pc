<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRpgStore, TILE, STAGE_WIDTH, STAGE_HEIGHT, KIND_NAMES } from '../stores/rpg'
import { useTownStore } from '../stores/town'
import { useFlowStore } from '../stores/flow'
import { unlockAudio, playAttackSwing, playFireball, playMonsterDown, playPlayerHit, playPickup, playLevelUp, playGameOver, toggleMusic, isMusicEnabled, setMusicTrack } from '../audio'
import { drawHero, drawHeroine, drawMonster, drawBoss, drawSlash, drawFireball, drawForestMonster, FACE_ANGLE } from '../sprites'
import { makeDungeonBackdrop, drawDungeonLife, drawDungeonDarkness, drawPotion, drawBattleBackdrop, makeForestBackdrop, drawForestLife } from '../scenery'
import { canMoveTo } from '../mapUtils'

// level: 'dungeon' | 'forest' / entry: 숲길에 들어온 쪽 ('west' | 'east')
const props = defineProps({ level: { type: String, default: 'dungeon' }, entry: { type: String, default: 'west' } })
const store = useRpgStore()
const town = useTownStore()
const flow = useFlowStore()
const canvasRef = ref(null)
const showStats = ref(false)

const heldKeys = new Set()

const MOVE_UP = ['w', 'arrowup']
const MOVE_DOWN = ['s', 'arrowdown']
const MOVE_LEFT = ['a', 'arrowleft']
const MOVE_RIGHT = ['d', 'arrowright']
const ATTACK_KEYS = [' ', 'spacebar', 'j']
const FIREBALL_KEYS = ['k']
const FLEE_KEYS = ['r']
const GUARD_KEYS = ['g']
const CONFIRM_KEYS = [' ', 'spacebar', 'enter']

function onKeyDown(e) {
  unlockAudio()
  const key = e.key.toLowerCase()
  if ([...MOVE_UP, ...MOVE_DOWN, ...MOVE_LEFT, ...MOVE_RIGHT, ...ATTACK_KEYS, ...FIREBALL_KEYS, ...FLEE_KEYS, ...GUARD_KEYS, 'enter', 'escape', 'backspace'].includes(key)) {
    e.preventDefault()
  }
  if (e.repeat) return // 키를 꾹 눌러도 화면 전환/행동이 반복되지 않게
  heldKeys.add(key)
  if (key === 'i') showStats.value = !showStats.value
  if (key === 'm') toggleMusic()
  if (store.phase === 'gameOver' || store.phase === 'cleared') {
    leaveToTown()
    return
  }
  if (key === 'q') store.useHerbOutside()
  if (key === 'escape') {
    if (store.battle.active) {
      store.battleBack() // 전투 중에는 마을로 도망칠 수 없다 (서브메뉴만 닫는다)
      return
    }
    leaveToTown()
    return
  }
  if (store.battle.active && store.battle.turn === 'player') {
    const n = parseInt(key, 10)
    if (n >= 1 && n <= 9) store.battleChoose(n - 1)
    else if (key === 'arrowup' || key === 'w') store.battleMove(-1)
    else if (key === 'arrowdown' || key === 's') store.battleMove(1)
    else if (key === 'backspace') store.battleBack()
    else if (CONFIRM_KEYS.includes(key)) store.battleChoose(store.battle.sel)
    else if (key === 'j') store.battleAttack()
    else if (FIREBALL_KEYS.includes(key)) store.battleFireball()
    else if (FLEE_KEYS.includes(key)) store.battleFlee()
    else if (GUARD_KEYS.includes(key)) store.battleGuard()
  }
}

// 마을로 돌아가기: 던전·숲 어디서든 (숲에서는 들어온 쪽 마을로)
function leaveToTown() {
  if (props.level === 'forest' && props.entry === 'east') {
    flow.goToVillage2('west')
    return
  }
  town.enterTown()
  flow.goToTown()
}

let menuRects = []
function stagePoint(e) {
  const r = canvasRef.value.getBoundingClientRect()
  return { x: ((e.clientX - r.left) * STAGE_WIDTH) / r.width, y: ((e.clientY - r.top) * STAGE_HEIGHT) / r.height }
}
function onCanvasMove(e) {
  if (!store.battle.active || store.battle.turn !== 'player') return
  const { x, y } = stagePoint(e)
  const i = menuRects.findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h)
  if (i >= 0) store.battle.sel = i
}
function onCanvasClick(e) {
  unlockAudio()
  if (store.phase === 'gameOver' || store.phase === 'cleared') {
    leaveToTown()
    return
  }
  if (!store.battle.active || store.battle.turn !== 'player') return
  const { x, y } = stagePoint(e)
  const i = menuRects.findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h)
  if (i >= 0) store.battleChoose(i)
}

function onKeyUp(e) {
  heldKeys.delete(e.key.toLowerCase())
}

function buildInput() {
  return {
    up: MOVE_UP.some((k) => heldKeys.has(k)),
    down: MOVE_DOWN.some((k) => heldKeys.has(k)),
    left: MOVE_LEFT.some((k) => heldKeys.has(k)),
    right: MOVE_RIGHT.some((k) => heldKeys.has(k)),
  }
}

watch(
  () => store.battle.actionId,
  () => {
    const ef = store.battle.effect
    if (ef === 'attack' || ef === 'power' || ef === 'multi') playAttackSwing()
    else if (ef === 'fire' || ef === 'bolt') playFireball()
    else if (ef === 'heal' || ef === 'item' || ef === 'guard') playPickup()
  },
)
watch(
  () => store.kills,
  (n, o) => {
    if (n > o) playMonsterDown()
  },
)
watch(
  () => store.player.hp,
  (n, o) => {
    if (n < o) playPlayerHit()
  },
)
watch(
  () => store.potions.length,
  (n, o) => {
    if (n < o) playPickup()
  },
)
watch(
  () => store.toastTimer,
  (n, o) => {
    if (n > o) playLevelUp()
  },
)
watch(
  () => store.phase,
  (n) => {
    if (n === 'gameOver') playGameOver()
  },
)

let rafId = null
let lastTime = 0
let animTime = 0

function walkSwing(moving) {
  return moving ? Math.sin(animTime * 10) * 3 : Math.sin(animTime * 2.4) * 3
}

function loop(time) {
  if (!lastTime) lastTime = time
  const dt = Math.min(0.05, (time - lastTime) / 1000)
  lastTime = time
  animTime += dt

  store.update(dt, buildInput())
  if (store.exitTo) {
    // 숲길 끝에 닿았다: 서쪽 = 처음 마을, 동쪽 = 단풍마을
    const to = store.exitTo
    store.exitTo = ''
    if (to === 'west') {
      town.enterTownFromForest()
      flow.goToTown()
    } else flow.goToVillage2('west')
    return
  }
  if (store.companion.active && !store.battle.active) updateFollower(dt)
  render()

  rafId = requestAnimationFrame(loop)
}

// Static dungeon (flagstones, brick walls, moss, bones) painted once into an
// offscreen canvas; torch flames are animated on top each frame.
let backdrop = null

function drawMap(ctx) {
  const lv = store.level
  if (lv.theme === 'forest') {
    if (!backdrop) backdrop = { canvas: makeForestBackdrop({ grid: store.grid, cols: lv.cols, rows: lv.rows, tile: TILE }) }
    ctx.drawImage(backdrop.canvas, 0, 0)
    drawForestLife(ctx, animTime, { cols: lv.cols, rows: lv.rows, tile: TILE })
    return
  }
  if (!backdrop) backdrop = makeDungeonBackdrop({ grid: store.grid, cols: lv.cols, rows: lv.rows, tile: TILE })
  ctx.drawImage(backdrop.canvas, 0, 0)
  drawDungeonLife(ctx, animTime, backdrop.torches)
}

function drawPotions(ctx) {
  for (const p of store.potions) drawPotion(ctx, p.x, p.y, animTime)
}

function drawMonsters(ctx) {
  for (const m of store.monsters) {
    if (m.isBoss) drawBoss(ctx, m.x, m.y)
    else if (m.kind) drawForestMonster(ctx, m.x, m.y, m.kind, animTime + m.x * 0.01, store.player.x < m.x ? -1 : 1)
    else drawMonster(ctx, m.x, m.y)

    const barW = m.isBoss ? 40 : 22
    const barY = m.isBoss ? -34 : -20
    ctx.fillStyle = '#000'
    ctx.fillRect(m.x - barW / 2, m.y + barY, barW, 4)
    ctx.fillStyle = m.isBoss ? '#d4af37' : '#4caf50'
    ctx.fillRect(m.x - barW / 2, m.y + barY, barW * (m.hp / m.maxHp), 4)
    if (m.isBoss) {
      ctx.textAlign = 'center'
      ctx.fillStyle = '#ffd700'
      ctx.font = 'bold 11px sans-serif'
      ctx.fillText('BOSS', m.x, m.y + barY - 4)
    }
  }
}

// The heroine trails the hero as if on a short leash: she only moves once
// the gap grows past FOLLOW_DIST, so she walks behind you along your path
// and stops a step away when you stop - instead of being glued to a fixed
// offset on top of the hero.
const FOLLOW_DIST = 34
const FOLLOW_SPEED = 240
const FOLLOWER_HALF = 10
const follower = { x: 0, y: 0, facing: 'right', moving: false, ready: false }

function updateFollower(dt) {
  const p = store.player
  let dx = p.x - follower.x
  let dy = p.y - follower.y
  let dist = Math.hypot(dx, dy)
  // first frame, or the hero jumped (new run / returned from elsewhere): snap beside him
  if (!follower.ready || dist > 170) {
    follower.x = p.x
    follower.y = p.y
    follower.ready = true
    follower.moving = false
    return
  }
  follower.moving = false
  if (dist <= FOLLOW_DIST) return
  const step = Math.min(dist - FOLLOW_DIST, FOLLOW_SPEED * dt)
  const sx = (dx / dist) * step
  const sy = (dy / dist) * step
  // slide along walls rather than cutting through corners
  if (canMoveTo(store.grid, store.level.cols, store.level.rows, TILE, follower.x + sx, follower.y, FOLLOWER_HALF)) follower.x += sx
  if (canMoveTo(store.grid, store.level.cols, store.level.rows, TILE, follower.x, follower.y + sy, FOLLOWER_HALF)) follower.y += sy
  follower.moving = step > 0.3
  if (Math.abs(dx) > 6) follower.facing = dx > 0 ? 'right' : 'left'
}

function drawPlayer(ctx) {
  const p = store.player
  const swing = walkSwing(p.moving)
  if (!store.companion.active) {
    drawHero(ctx, p.x, p.y, p.facing, swing)
    return
  }
  // while the two are still stacked (start of a run) stand her just beside him
  const stacked = Math.hypot(p.x - follower.x, p.y - follower.y) < 12
  const fx = follower.x + (stacked ? -21 : 0)
  const fy = follower.y + (stacked ? -3 : 0)
  const fswing = follower.moving ? Math.sin(animTime * 10 + 1.6) * 3 : Math.sin(animTime * 2.4 + 1) * 2
  const drawHer = () => drawHeroine(ctx, fx, fy, follower.facing, fswing)
  // whoever stands lower on screen is drawn last, so they overlap correctly
  if (fy > p.y) {
    drawHero(ctx, p.x, p.y, p.facing, swing)
    drawHer()
  } else {
    drawHer()
    drawHero(ctx, p.x, p.y, p.facing, swing)
  }
}

function drawHud(ctx) {
  const p = store.player
  const barW = 180
  ctx.fillStyle = '#000'
  ctx.fillRect(10, 10, barW, 16)
  ctx.fillStyle = p.hp / p.maxHp > 0.3 ? '#4caf50' : '#e53935'
  ctx.fillRect(10, 10, barW * (p.hp / p.maxHp), 16)
  ctx.strokeStyle = '#fff'
  ctx.strokeRect(10, 10, barW, 16)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(`HP ${p.hp}/${p.maxHp}`, 16, 22)
  ctx.fillStyle = '#000'
  ctx.fillRect(10, 29, barW, 8)
  ctx.fillStyle = '#3f8fe0'
  ctx.fillRect(10, 29, barW * (p.mp / p.maxMp), 8)
  ctx.strokeStyle = '#fff'
  ctx.strokeRect(10, 29, barW, 8)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 9px sans-serif'
  ctx.fillText(`MP ${p.mp}/${p.maxMp}`, 14, 36)

  ctx.textAlign = 'right'
  ctx.font = 'bold 14px sans-serif'
  ctx.fillText(`ATK ${p.attack}  KILLS ${store.kills}`, STAGE_WIDTH - 10, 24)
  ctx.font = 'bold 13px sans-serif'
  ctx.fillStyle = '#ffd700'
  ctx.fillText(`${town.coins} 코인 · 약초 ${store.bag.herb} · 마나 ${store.bag.mana}`, STAGE_WIDTH - 10, 40)

  if (town.quest) {
    ctx.textAlign = 'left'
    ctx.font = '11px sans-serif'
    ctx.fillStyle = '#ffe066'
    ctx.fillText(`임무: ${town.quest}`, 16, 52)
  }

  if (store.toastTimer > 0) {
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffe066'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText(store.toast, STAGE_WIDTH / 2, 50)
  }

  if (store.level.theme === 'forest' && !store.battle.active) {
    const pct = Math.max(0, Math.min(1, store.player.x / store.level.worldW))
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(0,0,0,0.5)'
    ctx.beginPath()
    ctx.roundRect(STAGE_WIDTH / 2 - 120, 8, 240, 20, 10)
    ctx.fill()
    ctx.fillStyle = '#ffe9a8'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText(`숲길  시작의 마을  ${'─'.repeat(Math.round(pct * 12))}●${'─'.repeat(12 - Math.round(pct * 12))}  단풍마을`, STAGE_WIDTH / 2, 22)
  }
  if (store.battle.active) return
  ctx.textAlign = 'right'
  ctx.fillStyle = '#aaa'
  ctx.font = '11px sans-serif'
  ctx.fillText(
    `[Q] 약초 먹기 · [I] 스탯 · [M] 음악 ${isMusicEnabled() ? 'ON' : 'OFF'} · [Esc] 마을로`,
    STAGE_WIDTH - 10,
    STAGE_HEIGHT - 10,
  )
}

const CHARGE_LABELS = { fang: '필살 물어뜯기', smash: '내려찍기', doomstrike: '파멸의 일격' }

function barRect(ctx, x, y, w, h, ratio, color, back = '#000') {
  ctx.fillStyle = back
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = color
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), h)
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

function drawLightning(ctx, x, y, t) {
  ctx.save()
  ctx.strokeStyle = `rgba(255,245,160,${Math.min(1, t * 3)})`
  ctx.lineWidth = 4
  ctx.shadowColor = '#fff6a0'
  ctx.shadowBlur = 16
  ctx.beginPath()
  let px = x + 18
  let py = y - 130
  ctx.moveTo(px, py)
  for (let i = 0; i < 6; i++) {
    px += (i % 2 ? 1 : -1) * (12 + i * 2)
    py += 24
    ctx.lineTo(px, py)
  }
  ctx.stroke()
  ctx.restore()
}

function drawHealRings(ctx, x, y, t, color) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.5
  for (let i = 0; i < 3; i++) {
    const k = (t + i * 0.25) % 1
    ctx.globalAlpha = 1 - k
    ctx.beginPath()
    ctx.ellipse(x, y + 26 - k * 70, 22 + k * 8, 7, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function drawBattle(ctx) {
  const b = store.battle
  const m = store.monsters[b.monsterIndex]
  if (!m) return
  const p = store.player
  const W = STAGE_WIDTH

  drawBattleBackdrop(ctx, W, STAGE_HEIGHT, animTime, store.level.theme)

  // the party stands to the left, facing the monster
  const idle = Math.sin(animTime * 2.4) * 2
  const lunge = b.effectTimer > 0 && ['attack', 'power', 'multi'].includes(b.effect) ? 14 : 0
  const hx = W * 0.2 + lunge
  const hy = STAGE_HEIGHT * 0.36
  ctx.save()
  ctx.translate(hx, hy)
  ctx.scale(2.2, 2.2)
  drawHero(ctx, 0, 0, 'right', idle)
  ctx.restore()
  if (store.companion.active) {
    ctx.save()
    ctx.translate(W * 0.09, STAGE_HEIGHT * 0.4)
    ctx.scale(2, 2)
    drawHeroine(ctx, 0, 0, 'right', -idle)
    ctx.restore()
  }
  if (p.guard) {
    ctx.strokeStyle = 'rgba(140,200,255,0.9)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(hx + 14, hy - 4, 34, -1.1, 1.1)
    ctx.stroke()
  }

  // monster
  const mx = W / 2 + 40
  const my = STAGE_HEIGHT * 0.3
  ctx.save()
  ctx.translate(mx, my)
  ctx.scale(m.isBoss ? 2.2 : 1.8, m.isBoss ? 2.2 : 1.8)
  if (m.charged) ctx.translate(Math.sin(animTime * 40) * 1.2, 0) // 힘을 모으며 부들부들
  if (m.isBoss) drawBoss(ctx, 0, 0)
  else if (m.kind) drawForestMonster(ctx, 0, 0, m.kind, animTime, -1)
  else drawMonster(ctx, 0, 0)
  ctx.restore()

  const fx = b.effectTimer
  if (fx > 0) {
    const e = b.effect
    if (e === 'attack') drawSlash(ctx, mx, my, FACE_ANGLE.down, 1 - fx / 0.3)
    else if (e === 'power') {
      drawSlash(ctx, mx, my, FACE_ANGLE.down, 1 - fx / 0.35)
      drawSlash(ctx, mx + 10, my - 6, FACE_ANGLE.down + 0.6, Math.max(0, 1 - fx / 0.35 - 0.1))
    } else if (e === 'multi') {
      const prog = 1 - fx / 0.45
      drawSlash(ctx, mx - 14, my, FACE_ANGLE.down - 0.5, Math.min(1, prog * 3))
      if (prog > 0.33) drawSlash(ctx, mx + 12, my - 4, FACE_ANGLE.down + 0.5, Math.min(1, (prog - 0.33) * 3))
      if (prog > 0.66) drawSlash(ctx, mx, my + 6, FACE_ANGLE.down, Math.min(1, (prog - 0.66) * 3))
    } else if (e === 'fire') drawFireball(ctx, mx, my - 10)
    else if (e === 'bolt') drawLightning(ctx, mx, my, fx)
    else if (e === 'heal') drawHealRings(ctx, hx, hy, 1 - fx / 0.5, '#7ee787')
    else if (e === 'item') drawHealRings(ctx, hx, hy, 1 - fx / 0.3, '#ffe066')
  }
  if (m.burn > 0) {
    ctx.fillStyle = 'rgba(255,120,40,0.75)'
    for (let i = 0; i < 4; i++) {
      const k = (animTime * 1.5 + i * 0.25) % 1
      ctx.beginPath()
      ctx.arc(mx - 16 + i * 11, my + 16 - k * 36, 4 * (1 - k) + 1, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // monster name / hp / status / intent
  const barW = m.isBoss ? 160 : 110
  const barY = my - (m.isBoss ? 96 : 62)
  barRect(ctx, mx - barW / 2, barY, barW, 10, m.hp / m.maxHp, m.isBoss ? '#d4af37' : '#4caf50')
  ctx.textAlign = 'center'
  ctx.fillStyle = m.isBoss ? '#ffd700' : '#fff'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText(`${m.isBoss ? 'BOSS' : KIND_NAMES[m.kind] || '몬스터'}  ${Math.max(0, m.hp)}/${m.maxHp}`, mx, barY - 7)
  const tags = []
  if (m.burn > 0) tags.push('🔥 화상')
  if (m.stun) tags.push('⚡ 기절')
  if (tags.length) {
    ctx.font = 'bold 11px sans-serif'
    ctx.fillStyle = '#ffb36b'
    ctx.fillText(tags.join('  '), mx, barY + 24)
  }
  if (m.charged) {
    const pulse = 0.65 + Math.sin(animTime * 8) * 0.35
    ctx.fillStyle = `rgba(255,70,70,${pulse})`
    ctx.font = 'bold 13px sans-serif'
    ctx.fillText(`⚠ 다음 행동: ${CHARGE_LABELS[m.charged] || '강공격'}! — 방어하자`, mx, barY - 24)
  }

  // 떠오르는 피해 숫자
  for (const q of b.pops) {
    const px = q.side === 'm' ? mx : hx + 10
    const py = (q.side === 'm' ? my - 30 : hy - 40) - q.t * 34
    ctx.globalAlpha = Math.max(0, 1 - q.t / 1.1)
    ctx.font = 'bold 22px sans-serif'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'
    ctx.strokeText(q.text, px, py)
    ctx.fillStyle = q.color
    ctx.fillText(q.text, px, py)
  }
  ctx.globalAlpha = 1

  // message log (two lines)
  const logY = 276
  ctx.fillStyle = 'rgba(0,0,0,0.68)'
  ctx.fillRect(20, logY, W - 40, 54)
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.strokeRect(20.5, logY + 0.5, W - 41, 53)
  ctx.fillStyle = '#fff'
  ctx.font = '13px sans-serif'
  ctx.textAlign = 'center'
  const logLines = String(b.log).split('\n')
  const lh = logLines.length > 1 ? 15 : 0
  logLines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, logY + (logLines.length > 1 ? 18 : 31) + i * lh))

  // status row: HP / MP / state tags / bag
  const sy = 340
  barRect(ctx, 20, sy, 170, 15, p.hp / p.maxHp, p.hp / p.maxHp > 0.3 ? '#4caf50' : '#e53935')
  barRect(ctx, 200, sy, 130, 15, p.mp / p.maxMp, '#3f8fe0')
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 11px sans-serif'
  ctx.fillText(`용사 HP ${p.hp}/${p.maxHp}`, 25, sy + 12)
  ctx.fillText(`MP ${p.mp}/${p.maxMp}`, 205, sy + 12)
  const ptags = []
  if (p.poison > 0) ptags.push(`☠ 독(${p.poison})`)
  if (p.weak > 0) ptags.push(`▽ 약화(${p.weak})`)
  if (p.guard) ptags.push('🛡 방어')
  ctx.fillStyle = '#d6b8ff'
  ctx.fillText(ptags.join('  '), 340, sy + 12)
  if (store.companion.active) {
    ctx.textAlign = 'right'
    ctx.fillStyle = '#ff8fb0'
    ctx.fillText('♥ 히로인 동행', W - 20, sy + 12)
  }

  // command menu
  const my0 = 364
  menuRects = []
  if (b.turn === 'player') {
    const entries = store.battleEntries()
    const rowH = 21
    ctx.fillStyle = 'rgba(8,10,24,0.82)'
    ctx.fillRect(20, my0, 286, 148)
    ctx.fillRect(314, my0, W - 334, 148)
    ctx.strokeStyle = 'rgba(79,209,255,0.6)'
    ctx.strokeRect(20.5, my0 + 0.5, 285, 147)
    ctx.strokeRect(314.5, my0 + 0.5, W - 335, 147)
    const title = b.menu === 'skill' ? '스킬' : b.menu === 'item' ? '아이템' : '어떻게 할까?'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#4fd1ff'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(title, 30, my0 + 16)
    entries.forEach((e, i) => {
      const y = my0 + 20 + i * rowH
      const sel = i === b.sel
      menuRects.push({ x: 24, y, w: 278, h: rowH - 2 })
      if (sel) {
        ctx.fillStyle = 'rgba(79,209,255,0.25)'
        ctx.fillRect(24, y, 278, rowH - 2)
      }
      ctx.textAlign = 'left'
      ctx.font = (sel ? 'bold ' : '') + '13px sans-serif'
      ctx.fillStyle = e.enabled ? (sel ? '#fff' : '#d8e6ff') : '#667'
      ctx.fillText(`${sel ? '▶' : ' '} ${i + 1}. ${e.label}`, 30, y + 15)
      ctx.textAlign = 'right'
      ctx.fillStyle = e.enabled ? '#9ecbff' : '#667'
      ctx.font = '11px sans-serif'
      ctx.fillText(e.cost, 298, y + 15)
    })
    const cur = entries[b.sel]
    if (cur) {
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffe9a8'
      ctx.font = 'bold 13px sans-serif'
      ctx.fillText(cur.label, 324, my0 + 22)
      ctx.fillStyle = '#e8eefc'
      ctx.font = '12px sans-serif'
      const words = [...cur.desc]
      let line = ''
      let ly = my0 + 44
      for (const ch of words) {
        if (ctx.measureText(line + ch).width > W - 354) {
          ctx.fillText(line, 324, ly)
          line = ch === ' ' ? '' : ch
          ly += 17
        } else line += ch
      }
      ctx.fillText(line, 324, ly)
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = '#8fa0c0'
    ctx.font = '11px sans-serif'
    ctx.fillText('↑↓·숫자·클릭 선택 / Esc 뒤로', 324, my0 + 126)
    ctx.fillText('단축: J 공격 · K 파이어볼 · G 방어 · R 도망', 324, my0 + 141)
  } else {
    ctx.fillStyle = 'rgba(8,10,24,0.6)'
    ctx.fillRect(20, my0, W - 40, 34)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#aaa'
    ctx.font = 'bold 14px sans-serif'
    ctx.fillText('...', W / 2, my0 + 22)
  }
}

function drawStats(ctx) {
  const p = store.player
  const w = 280
  const h = 190
  const x = (STAGE_WIDTH - w) / 2
  const y = (STAGE_HEIGHT - h) / 2

  ctx.fillStyle = 'rgba(10, 10, 20, 0.9)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 8)
  ctx.fill()
  ctx.strokeStyle = '#4fd1ff'
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffe066'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillText('모험가 스탯', STAGE_WIDTH / 2, y + 26)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff'
  ctx.font = '13px sans-serif'
  const lines = [
    `체력: ${p.hp} / ${p.maxHp}`,
    `공격력: ${p.attack} (마을 보너스 +${town.bonusAttack})`,
    `처치 수: ${store.kills}`,
    `코인: ${town.coins}`,
    `동료: ${store.companion.active ? '히로인과 함께 싸운다' : '없음'}`,
    `임무: ${town.quest || '없음'}`,
  ]
  lines.forEach((line, i) => ctx.fillText(line, x + 16, y + 52 + i * 22))

  ctx.textAlign = 'center'
  ctx.fillStyle = '#aaa'
  ctx.font = '11px sans-serif'
  ctx.fillText('[I] 닫기', STAGE_WIDTH / 2, y + h - 12)
}

function render() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT)

  if (store.battle.active) {
    drawBattle(ctx)
  } else {
    const lv = store.level
    const cameraX = Math.max(0, Math.min(store.player.x - STAGE_WIDTH / 2, lv.worldW - STAGE_WIDTH))
    const cameraY = Math.max(0, Math.min(store.player.y - STAGE_HEIGHT / 2, lv.worldH - STAGE_HEIGHT))
    ctx.save()
    ctx.translate(-cameraX, -cameraY)
    drawMap(ctx)
    drawPotions(ctx)
    drawMonsters(ctx)
    drawPlayer(ctx)
    ctx.restore()
    if (lv.theme === 'dungeon') drawDungeonDarkness(ctx, store.player.x - cameraX, store.player.y - cameraY, STAGE_WIDTH, STAGE_HEIGHT)
  }

  drawHud(ctx)

  if (store.phase !== 'playing') {
    const ended = store.phase === 'gameOver' || store.phase === 'cleared'
    const boxH = ended ? 104 : 80
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(0, STAGE_HEIGHT / 2 - boxH / 2, STAGE_WIDTH, boxH)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 26px sans-serif'
    ctx.fillText(store.message, STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - boxH / 2 + 34)
    if (ended) {
      ctx.font = '13px sans-serif'
      ctx.fillStyle = '#ffe066'
      ctx.fillText(store.ending, STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - boxH / 2 + 58)
      ctx.fillStyle = '#fff'
      ctx.fillText(`KILLS ${store.kills} — 아무 키나 눌러 마을로`, STAGE_WIDTH / 2, STAGE_HEIGHT / 2 - boxH / 2 + 82)
    }
  }

  if (showStats.value) drawStats(ctx)
}

onMounted(() => {
  backdrop = null
  store.startGame(props.level, props.entry)
  setMusicTrack(props.level === 'forest' ? 'forest' : 'dungeon')
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  rafId = requestAnimationFrame(loop)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div class="rpg-game">
    <canvas ref="canvasRef" :width="STAGE_WIDTH" :height="STAGE_HEIGHT" @mousemove="onCanvasMove" @click="onCanvasClick"></canvas>
    <div class="controls">
      WASD/방향키 이동 · 숲길 양 끝으로 나가면 다른 마을로 · 몬스터와 부딪히면 전투 시작 · 전투 메뉴: 공격/스킬(MP)/방어/아이템/도망 (↑↓·숫자·클릭, Esc 뒤로) · 적이 힘을 모으면 방어! · Q 약초 · I 스탯 보기 · M 음악 켜기/끄기 · Esc 마을로 돌아가기
    </div>
  </div>
</template>

<style scoped>
.rpg-game {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

canvas {
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
  max-width: 100%;
}

.controls {
  font-size: 0.85rem;
  opacity: 0.8;
}
</style>
