<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRpgStore, TILE, STAGE_WIDTH, STAGE_HEIGHT } from '../stores/rpg'
import { SONGS, MOVES, currentActor, skillsFor, isBossKind } from '../battle'
import { useTownStore } from '../stores/town'
import { useFlowStore } from '../stores/flow'
import { unlockAudio, playAttackSwing, playFireball, playMonsterDown, playPlayerHit, playPickup, playLevelUp, playGameOver, playSong, playNote, playVictory, toggleMusic, isMusicEnabled, setMusicTrack } from '../audio'
import { drawHero, drawHeroine, drawSera, drawMonster, drawBoss, drawBossKind, drawChest, drawStairs, drawSlash, drawFireball, drawForestMonster, FACE_ANGLE } from '../sprites'
import { makeDungeonBackdrop, drawDungeonLife, drawDungeonDarkness, drawPotion, drawBattleBackdrop, makeForestBackdrop, drawForestLife, tintTheme } from '../scenery'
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
const BATTLE_KEYS = [' ', 'spacebar', 'j', 'k', 'r', 'g', 'o', 'l']
const CONFIRM_KEYS = [' ', 'spacebar', 'enter']

function onKeyDown(e) {
  unlockAudio()
  const key = e.key.toLowerCase()
  if ([...MOVE_UP, ...MOVE_DOWN, ...MOVE_LEFT, ...MOVE_RIGHT, ...BATTLE_KEYS, 'enter', 'escape', 'backspace'].includes(key)) {
    e.preventDefault()
  }
  if (e.repeat) {
    // 키를 꾹 눌러도 행동이 반복되지는 않게. 단, 전투 메뉴 위아래 이동은 계속 움직인다
    const b = store.battle
    if (b.active && b.phase === 'command' && ['arrowup', 'arrowdown', 'w', 's'].includes(key)) store.battleMove(key === 'arrowup' || key === 'w' ? -1 : 1)
    return
  }
  heldKeys.add(key)
  if (key === 'm') toggleMusic()
  if (store.phase === 'gameOver' || store.phase === 'cleared') {
    leaveToTown()
    return
  }
  if (store.battle.active) {
    onBattleKey(key)
    return
  }
  if (key === 'q') store.useHerbOutside()
  if (key === 'escape') {
    leaveToTown()
    return
  }
}

// 전투 중 키: 메뉴 이동/결정/뒤로 + 단축키. 오토 중에는 아무 키나 누르면 오토 해제.
function onBattleKey(key) {
  if (key === 'i' || key === 'm') return
  if (store.battleStopAuto()) return
  if (store.battle.phase !== 'command') return
  const n = parseInt(key, 10)
  if (n >= 1 && n <= 9) store.battleChoose(n - 1)
  else if (key === 'arrowup' || key === 'w' || key === 'arrowleft' || key === 'a') store.battleMove(-1)
  else if (key === 'arrowdown' || key === 's' || key === 'arrowright' || key === 'd') store.battleMove(1)
  else if (key === 'escape' || key === 'backspace') store.battleBack()
  else if (CONFIRM_KEYS.includes(key)) store.battleChoose(store.battle.cmd.sel)
  else if (key === 'j') store.battleShortcut('attack')
  else if (key === 'k') store.battleShortcut('fire')
  else if (key === 'g') store.battleShortcut('guard')
  else if (key === 'r') store.battleShortcut('flee')
  else if (key === 'o') store.battleShortcut('auto')
  else if (key === 'l') store.battleShortcut('song')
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
let unitRects = []
function stagePoint(e) {
  const r = canvasRef.value.getBoundingClientRect()
  return { x: ((e.clientX - r.left) * STAGE_WIDTH) / r.width, y: ((e.clientY - r.top) * STAGE_HEIGHT) / r.height }
}
const hit = (list, { x, y }) => list.findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h)
function onCanvasMove(e) {
  const b = store.battle
  if (!b.active || b.phase !== 'command') return
  const pt = stagePoint(e)
  const i = hit(menuRects, pt)
  if (i >= 0) {
    b.cmd.sel = i
    return
  }
  // 대상 고르는 중이면 필드의 유닛 위에 마우스를 올려도 선택된다
  const u = unitRects[hit(unitRects, pt)]
  if (u && b.cmd.menu === 'target') {
    const j = store.battleEntries().findIndex((en) => en.target === u.id)
    if (j >= 0) b.cmd.sel = j
  }
}
function onCanvasClick(e) {
  unlockAudio()
  if (store.phase === 'gameOver' || store.phase === 'cleared') {
    leaveToTown()
    return
  }
  const b = store.battle
  if (!b.active) return
  if (store.battleStopAuto()) return
  if (b.phase !== 'command') return
  const pt = stagePoint(e)
  const i = hit(menuRects, pt)
  if (i >= 0) {
    store.battleChoose(i)
    return
  }
  const u = unitRects[hit(unitRects, pt)]
  if (u) store.battleClickUnit(u.id)
}

function onKeyUp(e) {
  heldKeys.delete(e.key.toLowerCase())
}
// 다른 창으로 갔다 오면 눌린 키가 붙어 있지 않게
function onBlur() {
  heldKeys.clear()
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
    if (ef === 'attack' || ef === 'power' || ef === 'multi' || ef === 'enemy') playAttackSwing()
    else if (ef === 'fire' || ef === 'bolt' || ef === 'enemyMagic') playFireball()
    else if (ef === 'heal' || ef === 'item' || ef === 'guard') playPickup()
    else if (ef === 'song') playSong()
    else if (ef === 'note') playNote()
    else if (ef === 'phit') playPlayerHit()
    else if (ef === 'victory') playVictory()
  },
)
// 적이 하나 쓰러질 때마다 효과음
let enemiesUp = 0
function checkEnemyDowns() {
  const b = store.battle
  const n = b.active && b.units ? b.units.filter((u) => u.side === 'enemy' && u.alive).length : 0
  if (n < enemiesUp) playMonsterDown()
  enemiesUp = n
}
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

  if (!flow.paused) store.update(dt, buildInput())
  if (store.takeChestSound()) playLevelUp()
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
  if (!store.battle.active) updateFollowers(dt)
  checkEnemyDowns()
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
  tintTheme(ctx, lv.worldW, lv.worldH, animTime, lv.theme) // 지하 2층 얼음 · 3층 용암
}
// 층이 바뀌면(계단) 배경을 다시 그린다
watch(() => store.levelKey, () => (backdrop = null))

function drawChests(ctx) {
  for (const ch of store.chests) drawChest(ctx, ch.x, ch.y, animTime, ch.opened, ch.hidden && !ch.opened)
  if (store.stairs.show) {
    drawStairs(ctx, store.stairs.x, store.stairs.y, animTime, store.stairs.open)
    ctx.textAlign = 'center'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillStyle = store.stairs.open ? '#9fe0ff' : '#aaa'
    ctx.fillText(store.stairs.open ? '▼ 아래층' : '🔒 보스를 쓰러뜨리면 열림', store.stairs.x, store.stairs.y - 24)
  }
}

function drawPotions(ctx) {
  for (const p of store.potions) drawPotion(ctx, p.x, p.y, animTime)
}

function drawMonsters(ctx) {
  for (const m of store.monsters) {
    if (m.isBoss) drawBossKind(ctx, m.x, m.y, m.bossKind)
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
      ctx.fillText({ knight: '층 보스 · 해골 기사', golem: '층 보스 · 얼음 골렘' }[m.bossKind] || 'BOSS · 마물의 왕', m.x, m.y + barY - 4)
    }
  }
}

// 동료들은 짧은 끈에 묶인 듯 앞사람을 따라 걷는다: 간격이 FOLLOW_DIST보다 벌어질 때만 움직여서
// 길을 따라 뒤에서 걸어오고, 멈추면 한 걸음 뒤에 선다. (루미에 → 세라 순으로 줄을 선다)
const FOLLOW_DIST = 34
const FOLLOW_SPEED = 240
const FOLLOWER_HALF = 10
const followers = {
  lumie: { x: 0, y: 0, facing: 'right', moving: false, ready: false },
  sera: { x: 0, y: 0, facing: 'right', moving: false, ready: false },
}
function activeFollowers() {
  const list = []
  if (store.companion.active) list.push(['lumie', followers.lumie])
  if (store.fighter.active) list.push(['sera', followers.sera])
  return list
}

function updateFollower(f, lead, dt) {
  const dx = lead.x - f.x
  const dy = lead.y - f.y
  const dist = Math.hypot(dx, dy)
  // first frame, or the hero jumped (new run / returned from elsewhere): snap beside him
  if (!f.ready || dist > 170) {
    f.x = lead.x
    f.y = lead.y
    f.ready = true
    f.moving = false
    return
  }
  f.moving = false
  if (dist <= FOLLOW_DIST) return
  const step = Math.min(dist - FOLLOW_DIST, FOLLOW_SPEED * dt)
  const sx = (dx / dist) * step
  const sy = (dy / dist) * step
  // slide along walls rather than cutting through corners
  if (canMoveTo(store.grid, store.level.cols, store.level.rows, TILE, f.x + sx, f.y, FOLLOWER_HALF)) f.x += sx
  if (canMoveTo(store.grid, store.level.cols, store.level.rows, TILE, f.x, f.y + sy, FOLLOWER_HALF)) f.y += sy
  f.moving = step > 0.3
  if (Math.abs(dx) > 6) f.facing = dx > 0 ? 'right' : 'left'
}
function updateFollowers(dt) {
  let lead = store.player
  for (const [, f] of activeFollowers()) {
    updateFollower(f, lead, dt)
    lead = f
  }
}

function drawPlayer(ctx) {
  const p = store.player
  const swing = walkSwing(p.moving)
  const list = [{ y: p.y, draw: () => drawHero(ctx, p.x, p.y, p.facing, swing) }]
  activeFollowers().forEach(([id, f], i) => {
    // 처음엔 다 같은 자리에 겹쳐 있으니 옆으로 비켜 세운다
    const stacked = Math.hypot(p.x - f.x, p.y - f.y) < 12
    const fx = f.x + (stacked ? -21 * (i + 1) : 0)
    const fy = f.y + (stacked ? -3 + i * 6 : 0)
    const fswing = f.moving ? Math.sin(animTime * 10 + 1.6 + i) * 3 : Math.sin(animTime * 2.4 + 1 + i) * 2
    list.push({ y: fy, draw: () => (id === 'sera' ? drawSera : drawHeroine)(ctx, fx, fy, f.facing, fswing) })
  })
  // 화면 아래쪽에 선 사람을 나중에 그려야 겹침이 맞는다
  list.sort((a, b) => a.y - b.y).forEach((d) => d.draw())
}

function drawHud(ctx) {
  const p = store.player
  if (store.battle.active) {
    if (store.toastTimer > 0) {
      ctx.textAlign = 'center'
      ctx.fillStyle = '#ffe066'
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText(store.toast, STAGE_WIDTH / 2, 50)
    }
    return
  }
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
    `[Q] 약초 먹기 · [I] 메뉴(장비·기술·의뢰) · [M] 음악 ${isMusicEnabled() ? 'ON' : 'OFF'} · [Esc] 마을로`,
    STAGE_WIDTH - 10,
    STAGE_HEIGHT - 10,
  )
}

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

// ---------------------------------------------------------------- 횡전투 화면
const FIELD_H = 300 // 위쪽 전장, 아래쪽은 명령창·파티 상태
const SONG_COLORS = ['#9fd6ff', '#ffd6f0', '#fff3a0', '#b8ffcf']

function unitScale(u) {
  if (u.side === 'party') return 2
  if (isBossKind(u.kind)) return 1.3
  if (u.kind === 'normal') return u.small ? 1.45 : 1.8
  return u.small ? 1.5 : 1.85
}
// 유닛 머리 위 높이 (커서·HP바 위치)
function unitTop(u) {
  if (isBossKind(u.kind)) return 96
  if (u.side === 'party') return 58
  return u.small ? 40 : 50
}

function textOutlined(ctx, text, x, y, fill, stroke = 'rgba(0,0,0,0.85)', lw = 4) {
  ctx.lineWidth = lw
  ctx.strokeStyle = stroke
  ctx.strokeText(text, x, y)
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
}

function wrapText(ctx, text, x, y, maxW, lh, maxLines = 3) {
  let line = ''
  let n = 0
  for (const ch of String(text)) {
    if (ch === '\n' || ctx.measureText(line + ch).width > maxW) {
      ctx.fillText(line, x, y + n * lh)
      n++
      line = ch === '\n' || ch === ' ' ? '' : ch
      if (n >= maxLines) return
    } else line += ch
  }
  if (line) ctx.fillText(line, x, y + n * lh)
}

function drawUnit(ctx, u) {
  let x = u.x
  const y = u.y
  const sc = unitScale(u)
  if (u.lunge > 0) x += u.facing * Math.sin(Math.min(1, u.lunge / 0.28) * Math.PI) * 16
  if (u.hitT > 0) x += Math.sin(animTime * 80) * 3
  ctx.save()
  ctx.translate(x, y)
  if (!u.alive) {
    if (u.side === 'enemy') {
      const a = 1 - u.deadT / 0.6
      if (a <= 0) {
        ctx.restore()
        return
      }
      ctx.globalAlpha = a
      ctx.scale(1 + (1 - a) * 0.3, a)
    } else {
      // 쓰러진 동료: 옆으로 누워 있다
      ctx.globalAlpha = 0.8
      ctx.translate(0, 14)
      ctx.rotate(-Math.PI / 2)
    }
  }
  if (u.hitT > 0 && Math.floor(animTime * 30) % 2) ctx.globalAlpha *= 0.45
  // 노래하는 동안 살짝 떠오르는 빛
  if (u.castT > 0) {
    const g = ctx.createRadialGradient(0, -20, 4, 0, -20, 60)
    g.addColorStop(0, u.id === 'lumie' ? 'rgba(160,210,255,0.55)' : 'rgba(255,200,120,0.5)')
    g.addColorStop(1, 'rgba(160,210,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(-60, -80, 120, 120)
  }
  if (u.charged) {
    const pulse = 0.35 + Math.sin(animTime * 10) * 0.2
    const g = ctx.createRadialGradient(0, -14, 6, 0, -14, 60 * (isBossKind(u.kind) ? 1.6 : 1))
    g.addColorStop(0, `rgba(255,60,60,${pulse})`)
    g.addColorStop(1, 'rgba(255,60,60,0)')
    ctx.fillStyle = g
    ctx.fillRect(-100, -120, 200, 200)
    ctx.translate(Math.sin(animTime * 40) * 1.2, 0)
  }
  ctx.scale(sc, sc)
  const swing = u.walking ? Math.sin(animTime * 14) * 3 : Math.sin(animTime * 2.4 + u.x * 0.1) * 1.6
  const dir = u.facing > 0 ? 'right' : 'left'
  if (u.kind === 'hero') drawHero(ctx, 0, 0, dir, swing)
  else if (u.kind === 'sera') drawSera(ctx, 0, 0, dir, swing)
  else if (u.kind === 'lumie') drawHeroine(ctx, 0, 0, dir, u.castT > 0 ? Math.sin(animTime * 6) * 1.5 : swing)
  else if (isBossKind(u.kind)) drawBossKind(ctx, 0, 0, u.kind)
  else if (u.kind === 'normal') drawMonster(ctx, 0, 0)
  else drawForestMonster(ctx, 0, 0, u.kind, u.sleep > 0 ? 0 : animTime + u.x * 0.01, u.facing)
  ctx.restore()
}

// 머리 위 표시: HP바·이름·상태·힘 모으기 경고
function drawUnitOverlay(ctx, u) {
  if (!u.alive) return
  const top = u.y - unitTop(u)
  ctx.textAlign = 'center'
  if (u.side === 'enemy') {
    const w = isBossKind(u.kind) ? 96 : 48
    barRect(ctx, u.x - w / 2, top - 8, w, 6, u.hp / u.maxHp, isBossKind(u.kind) ? '#d4af37' : u.hp / u.maxHp > 0.3 ? '#5bd16a' : '#ff6b6b')
    ctx.font = 'bold 10px sans-serif'
    textOutlined(ctx, u.name, u.x, top - 12, isBossKind(u.kind) ? '#ffd700' : '#fff', 'rgba(0,0,0,0.8)', 3)
    if (u.charged) {
      const a = 0.65 + Math.sin(animTime * 8) * 0.35
      ctx.font = 'bold 11px sans-serif'
      const tgt = store.battle.units.find((t) => t.id === u.chargeTarget)
      textOutlined(ctx, `⚠ ${MOVES[u.charged]?.name || '강공격'} → ${tgt?.name || ''}`, u.x, top - 26, `rgba(255,110,110,${a})`, 'rgba(0,0,0,0.85)', 3)
    }
  }
  const tags = []
  if (u.sleep > 0) tags.push('💤')
  if (u.stun) tags.push('⚡')
  if (u.burn > 0) tags.push('🔥')
  if (u.poison > 0) tags.push('☠')
  if (u.weak > 0) tags.push('▽')
  if (u.brave > 0) tags.push('ATK↑')
  if (u.taunt) tags.push('도발')
  if (tags.length) {
    ctx.font = '12px sans-serif'
    textOutlined(ctx, tags.join(' '), u.x, u.y + (u.side === 'party' ? 46 : 30), '#fff', 'rgba(0,0,0,0.7)', 3)
  }
  if (u.sleep > 0) {
    ctx.font = 'bold 14px sans-serif'
    for (let i = 0; i < 3; i++) {
      const k = (animTime * 0.6 + i / 3) % 1
      ctx.globalAlpha = 1 - k
      textOutlined(ctx, 'Z', u.x + 14 + k * 16, top - k * 26, '#cfe3ff', 'rgba(0,0,0,0.6)', 3)
    }
    ctx.globalAlpha = 1
  }
  if (u.burn > 0) {
    ctx.fillStyle = 'rgba(255,120,40,0.75)'
    for (let i = 0; i < 4; i++) {
      const k = (animTime * 1.5 + i * 0.25) % 1
      ctx.beginPath()
      ctx.arc(u.x - 16 + i * 11, u.y + 4 - k * 36, 4 * (1 - k) + 1, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (u.guard) {
    ctx.save()
    ctx.strokeStyle = `rgba(140,200,255,${0.7 + Math.sin(animTime * 6) * 0.2})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(u.x + u.facing * 8, u.y - 16, 36, u.facing > 0 ? -1.1 : Math.PI - 1.1, u.facing > 0 ? 1.1 : Math.PI + 1.1)
    ctx.stroke()
    ctx.restore()
  }
}

function lerp(a, b, k) {
  return a + (b - a) * k
}

function drawFx(ctx, f) {
  const k = Math.min(1, f.t / f.dur)
  ctx.save()
  if (f.type === 'slash') {
    const n = f.hits || 2
    for (let i = 0; i < n; i++) {
      const local = (k - i / (n + 0.6)) * (n + 0.6) * 0.9
      if (local > 0 && local < 1.2) drawSlash(ctx, f.x + (i - (n - 1) / 2) * 10, f.y + (i % 2 ? -6 : 4), FACE_ANGLE.down + (i % 2 ? 0.6 : -0.5), Math.min(1, local))
    }
  } else if (f.type === 'power') {
    drawSlash(ctx, f.x, f.y, FACE_ANGLE.down, Math.min(1, k * 1.4))
    drawSlash(ctx, f.x + 10, f.y - 6, FACE_ANGLE.down + 0.6, Math.max(0, k * 1.4 - 0.15))
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(f.x, f.y, 10 + k * 40, 0, Math.PI * 2)
    ctx.stroke()
  } else if (f.type === 'thrust') {
    // 창 찌르기: 앞으로 뻗는 빛줄기
    const len = Math.min(1, k * 3) * (f.big ? 70 : 50)
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#fff6d0'
    ctx.lineWidth = f.big ? 6 : 4
    ctx.lineCap = 'round'
    ctx.shadowColor = '#ffd27a'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.moveTo(f.x - f.dir * 40, f.y)
    ctx.lineTo(f.x - f.dir * 40 + f.dir * len, f.y)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(f.x + f.dir * 6, f.y, 6 + k * 22, 0, Math.PI * 2)
    ctx.stroke()
  } else if (f.type === 'whirl') {
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#ffe9a8'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    for (let i = 0; i < 2; i++) {
      const a0 = k * Math.PI * 4 + i * Math.PI
      ctx.beginPath()
      ctx.ellipse(f.x, f.y + 10, 70, 24, 0, a0, a0 + 1.8)
      ctx.stroke()
    }
  } else if (f.type === 'taunt') {
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#ff7a5a'
    ctx.lineWidth = 3
    for (let i = 0; i < 2; i++) {
      ctx.beginPath()
      ctx.arc(f.x, f.y - 16, 18 + ((k + i * 0.5) % 1) * 50, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.font = 'bold 18px sans-serif'
    ctx.textAlign = 'center'
    textOutlined(ctx, '!!', f.x, f.y - 70 - k * 10, '#ff7a5a')
  } else if (f.type === 'claw') {
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#ff5a5a'
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (let i = -1; i <= 1; i++) {
      const len = Math.min(1, k * 2.4) * 30
      ctx.beginPath()
      ctx.moveTo(f.x + 12 + i * 8, f.y - 14)
      ctx.lineTo(f.x + 12 + i * 8 - len * 0.6, f.y - 14 + len)
      ctx.stroke()
    }
  } else if (f.type === 'fire') {
    const fly = Math.min(1, k / 0.75)
    const x = lerp(f.x0, f.x, fly)
    const y = lerp(f.y0, f.y, fly) - Math.sin(fly * Math.PI) * 30
    if (fly < 1) drawFireball(ctx, x, y)
    else {
      ctx.globalAlpha = 1 - (k - 0.75) / 0.25
      const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, 46)
      g.addColorStop(0, 'rgba(255,240,160,1)')
      g.addColorStop(0.5, 'rgba(255,120,40,0.8)')
      g.addColorStop(1, 'rgba(255,60,20,0)')
      ctx.fillStyle = g
      ctx.fillRect(f.x - 50, f.y - 50, 100, 100)
    }
  } else if (f.type === 'bolt') {
    drawLightning(ctx, f.x, f.y - 10, 1 - k)
    ctx.globalAlpha = (1 - k) * 0.35
    ctx.fillStyle = '#fffbe0'
    ctx.fillRect(0, 0, STAGE_WIDTH, FIELD_H)
  } else if (f.type === 'heal') drawHealRings(ctx, f.x, f.y - 4, k, '#7ee787')
  else if (f.type === 'item') drawHealRings(ctx, f.x, f.y - 4, k, '#ffe066')
  else if (f.type === 'brave') {
    ctx.globalAlpha = 1 - k
    ctx.fillStyle = '#ff9f43'
    for (let i = 0; i < 3; i++) {
      const ax = f.x - 18 + i * 18
      const ay = f.y + 10 - k * 60 - i * 6
      ctx.beginPath()
      ctx.moveTo(ax, ay - 10)
      ctx.lineTo(ax + 7, ay)
      ctx.lineTo(ax - 7, ay)
      ctx.closePath()
      ctx.fill()
      ctx.fillRect(ax - 2.5, ay, 5, 10)
    }
  } else if (f.type === 'guard') {
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#9ecbff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(f.x, f.y - 16, 20 + k * 26, 0, Math.PI * 2)
    ctx.stroke()
  } else if (f.type === 'note') {
    const x = lerp(f.x0, f.x, k)
    const y = lerp(f.y0, f.y, k) - Math.sin(k * Math.PI) * 24
    ctx.font = 'bold 22px serif'
    ctx.textAlign = 'center'
    textOutlined(ctx, '♪', x, y, '#bfe3ff', 'rgba(20,40,90,0.9)', 3)
  } else if (f.type === 'song') {
    ctx.font = 'bold 18px serif'
    ctx.textAlign = 'center'
    for (let i = 0; i < 8; i++) {
      const kk = (k * 1.4 + i / 8) % 1
      const ang = i * 0.8 + k * 2
      ctx.globalAlpha = Math.min(1, (1 - k) * 2) * (1 - kk * 0.6)
      const x = f.x + Math.cos(ang) * (16 + kk * 70)
      const y = f.y - kk * 60 + Math.sin(ang * 1.7) * 8
      textOutlined(ctx, i % 2 ? '♫' : '♪', x, y, SONG_COLORS[i % 4], 'rgba(20,40,90,0.8)', 3)
    }
  } else if (f.type === 'spore' || f.type === 'wave' || f.type === 'ring') {
    const x = lerp(f.x0, f.x, Math.min(1, k * 1.3))
    const y = lerp(f.y0, f.y, Math.min(1, k * 1.3))
    if (f.type === 'spore') {
      ctx.fillStyle = 'rgba(176,124,255,0.85)'
      for (let i = 0; i < 6; i++) {
        ctx.beginPath()
        ctx.arc(x + Math.sin(i * 2.1 + k * 9) * 10, y + Math.cos(i * 1.7 + k * 7) * 8, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      ctx.strokeStyle = f.type === 'wave' ? 'rgba(150,70,220,0.9)' : 'rgba(220,230,255,0.85)'
      ctx.lineWidth = f.type === 'wave' ? 5 : 2.5
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.arc(x + i * 10, y, 10 + i * 5, Math.PI * 0.65, Math.PI * 1.35)
        ctx.stroke()
      }
    }
  } else if (f.type === 'zzz') {
    ctx.globalAlpha = 1 - k
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = 'center'
    textOutlined(ctx, 'Z z', f.x + k * 14, f.y - k * 24, '#cfe3ff', 'rgba(0,0,0,0.6)', 3)
  } else if (f.type === 'spark') {
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#fff3a0'
    ctx.lineWidth = 2.5
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + k * 4
      ctx.beginPath()
      ctx.moveTo(f.x + Math.cos(a) * 8, f.y + Math.sin(a) * 8)
      ctx.lineTo(f.x + Math.cos(a) * 22, f.y + Math.sin(a) * 22)
      ctx.stroke()
    }
  } else if (f.type === 'crit') {
    // 치명타: 하얀 섬광 + 별 모양 터짐
    ctx.globalAlpha = 1 - k
    ctx.fillStyle = '#fff6b0'
    ctx.beginPath()
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 10 : 44 * (0.5 + k)
      const a = (i * Math.PI) / 8
      ctx.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fill()
  } else if (f.type === 'frost') {
    const x = lerp(f.x0, f.x, Math.min(1, k * 1.6))
    const y = lerp(f.y0, f.y, Math.min(1, k * 1.6))
    ctx.fillStyle = '#c8f0ff'
    ctx.strokeStyle = '#5ab0e0'
    ctx.lineWidth = 2
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo(x - 14 + i * 4, y - 6 + i * 5)
      ctx.lineTo(x + 10 + i * 4, y - 2 + i * 5)
      ctx.lineTo(x - 14 + i * 4, y + 2 + i * 5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  } else if (f.type === 'holy') {
    ctx.globalAlpha = 1 - k
    const g = ctx.createLinearGradient(f.x, f.y - 90, f.x, f.y + 30)
    g.addColorStop(0, 'rgba(255,250,200,0)')
    g.addColorStop(0.5, 'rgba(255,250,200,0.95)')
    g.addColorStop(1, 'rgba(255,250,200,0)')
    ctx.fillStyle = g
    ctx.fillRect(f.x - 14 - k * 20, f.y - 90, 28 + k * 40, 120)
  } else if (f.type === 'charge') {
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#ff6b6b'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(f.x, f.y - 20, 60 * (1 - k) + 10, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

const MEMBER_COLOR = { hero: '#ffd27a', lumie: '#9fd6ff', sera: '#ff9a8a' }

function cmdText(c) {
  if (!c) return ''
  const units = store.battle.units
  const tn = (id) => units.find((u) => u.id === id)?.name || ''
  if (c.type === 'attack') return `공격 → ${tn(c.target)}`
  if (c.type === 'skill') {
    const sk = [...skillsFor({ id: 'hero' }), ...skillsFor({ id: 'sera' })].find((k) => k.id === c.id)
    return sk.range === 'self' ? sk.name : `${sk.name} → ${tn(c.target)}`
  }
  if (c.type === 'song') return SONGS.find((k) => k.id === c.id).name
  if (c.type === 'item') return `${c.id === 'herb' ? '약초' : '마나 약'} → ${tn(c.target)}`
  if (c.type === 'guard') return '방어'
  if (c.type === 'none') return '쉬기'
  return ''
}

function drawBattle(ctx) {
  const b = store.battle
  if (!b.units) return
  const W = STAGE_WIDTH
  const actor = currentActor(b)
  const entries = b.phase === 'command' ? store.battleEntries() : []
  const selEntry = entries[b.cmd.sel]

  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, W, FIELD_H)
  ctx.clip()
  drawBattleBackdrop(ctx, W, FIELD_H, animTime, store.level.theme)

  // 지금 고르는 동료의 이동 범위 (근접 공격이 닿는 거리)
  if (actor && actor.id === 'hero' && !b.auto) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 150, W, FIELD_H - 150)
    ctx.clip()
    ctx.fillStyle = 'rgba(120,200,255,0.10)'
    ctx.strokeStyle = 'rgba(120,200,255,0.45)'
    ctx.setLineDash([6, 6])
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(actor.x, actor.y + 20, actor.move + 48, (actor.move + 48) * 0.42, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()
  }
  // 대상 표시: 발밑 원
  const tgtId = b.phase === 'command' && b.cmd.menu === 'target' ? selEntry?.target : null
  const tgt = tgtId ? b.units.find((u) => u.id === tgtId) : null
  if (tgt) {
    ctx.strokeStyle = tgt.side === 'enemy' ? 'rgba(255,90,90,0.95)' : 'rgba(120,255,160,0.95)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.ellipse(tgt.x, tgt.y + unitScale(tgt) * 14, 30 * (isBossKind(tgt.kind) ? 1.6 : 1), 9, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (actor) {
    ctx.fillStyle = 'rgba(255,230,120,0.35)'
    ctx.beginPath()
    ctx.ellipse(actor.x, actor.y + 30, 26, 8, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // 유닛: 화면 안쪽(위)부터 그려야 겹침이 맞는다
  const sorted = [...b.units].sort((p, q) => p.y - q.y)
  unitRects = []
  for (const u of sorted) {
    drawUnit(ctx, u)
    if (u.alive) {
      const top = unitTop(u)
      unitRects.push({ id: u.id, x: u.x - 26 * (isBossKind(u.kind) ? 1.6 : 1), y: u.y - top, w: 52 * (isBossKind(u.kind) ? 1.6 : 1), h: top + 34 })
    }
  }
  for (const u of sorted) drawUnitOverlay(ctx, u)
  for (const f of b.fx) drawFx(ctx, f)

  // 커서: 대상 / 지금 행동을 고르는 동료
  const bounce = Math.sin(animTime * 7) * 4
  ctx.textAlign = 'center'
  if (tgt) {
    ctx.font = 'bold 20px sans-serif'
    textOutlined(ctx, '▼', tgt.x, tgt.y - unitTop(tgt) - (tgt.side === 'enemy' ? 30 : 8) + bounce, tgt.side === 'enemy' ? '#ff6b6b' : '#7ee787', 'rgba(0,0,0,0.8)', 3)
  }
  if (actor && !tgt) {
    ctx.font = 'bold 18px sans-serif'
    textOutlined(ctx, '▼', actor.x, actor.y - unitTop(actor) - 6 + bounce, '#ffe066', 'rgba(0,0,0,0.8)', 3)
  }
  // 지금 행동 중인 유닛
  const cur = b.phase === 'exec' && b.cur ? b.units.find((u) => u.id === b.cur) : null
  if (cur && cur.alive) {
    ctx.font = 'bold 14px sans-serif'
    textOutlined(ctx, '▼', cur.x, cur.y - unitTop(cur) - (cur.side === 'enemy' ? 30 : 6), '#fff', 'rgba(0,0,0,0.8)', 3)
  }

  // 떠오르는 피해 숫자
  for (const q of b.pops) {
    if (q.t < 0) continue
    ctx.globalAlpha = Math.max(0, 1 - q.t / 1.1)
    // 치명타는 크게 튀어 오르고, '치명타!'·'약점!' 글자는 작게 위에
    ctx.font = q.big ? `bold ${30 + Math.max(0, 0.2 - q.t) * 60}px sans-serif` : q.label ? 'bold 15px sans-serif' : 'bold 22px sans-serif'
    textOutlined(ctx, q.text, q.x, q.y + (q.dy || 0) - q.t * 34 - Math.max(0, 0.15 - q.t) * 40, q.color)
  }
  ctx.globalAlpha = 1

  // 라운드 / 행동 순서
  ctx.textAlign = 'left'
  ctx.font = 'bold 12px sans-serif'
  if (b.round > 0) {
    textOutlined(ctx, `ROUND ${b.round}`, 12, 20, '#ffe9a8', 'rgba(0,0,0,0.8)', 3)
    // 이번 라운드 행동 순서
    ctx.font = 'bold 11px sans-serif'
    let ox = 12
    const nowId = b.phase === 'command' ? b.cmd.actorId : b.cur
    b.order.forEach((id, i) => {
      const u = b.units.find((q) => q.id === id)
      if (!u) return
      const done = i < b.orderPos - 1 || (i === b.orderPos - 1 && id !== nowId)
      const label = (id === nowId ? '▶' : '') + u.name
      const w = ctx.measureText(label).width + 12
      ctx.fillStyle = id === nowId ? 'rgba(255,224,102,0.9)' : u.side === 'party' ? 'rgba(40,70,140,0.85)' : 'rgba(120,30,40,0.85)'
      ctx.globalAlpha = !u.alive || done ? 0.4 : 1
      ctx.beginPath()
      ctx.roundRect(ox, 28, w, 17, 8)
      ctx.fill()
      ctx.fillStyle = id === nowId ? '#1a1400' : '#fff'
      ctx.fillText(label, ox + 6, 40.5)
      ctx.globalAlpha = 1
      ox += w + 4
    })
  }
  if (b.auto) {
    ctx.textAlign = 'right'
    const a = 0.7 + Math.sin(animTime * 5) * 0.3
    textOutlined(ctx, 'AUTO ▶▶  (아무 키나 누르면 해제)', W - 12, 20, `rgba(120,220,255,${a})`, 'rgba(0,0,0,0.8)', 3)
  }

  // 기술 이름 띠
  if (b.banner) {
    const t = b.banner.t
    const a = Math.min(1, t * 6) * Math.min(1, (1.3 - t) * 4)
    ctx.globalAlpha = Math.max(0, a)
    const g = ctx.createLinearGradient(W / 2 - 170, 0, W / 2 + 170, 0)
    g.addColorStop(0, 'rgba(10,14,40,0)')
    g.addColorStop(0.2, 'rgba(10,14,40,0.85)')
    g.addColorStop(0.8, 'rgba(10,14,40,0.85)')
    g.addColorStop(1, 'rgba(10,14,40,0)')
    ctx.fillStyle = g
    ctx.fillRect(W / 2 - 170, 56, 340, 32)
    ctx.textAlign = 'center'
    ctx.font = 'bold 19px sans-serif'
    textOutlined(ctx, b.banner.text, W / 2 + (1 - Math.min(1, t * 6)) * 30, 79, b.banner.color, 'rgba(0,0,0,0.9)', 4)
    ctx.globalAlpha = 1
  }
  ctx.restore()

  drawBattlePanel(ctx, b, actor, entries, selEntry)
}

function drawBattlePanel(ctx, b, actor, entries, selEntry) {
  const W = STAGE_WIDTH
  const bg = ctx.createLinearGradient(0, FIELD_H, 0, STAGE_HEIGHT)
  bg.addColorStop(0, '#141a36')
  bg.addColorStop(1, '#0a0d1e')
  ctx.fillStyle = bg
  ctx.fillRect(0, FIELD_H, W, STAGE_HEIGHT - FIELD_H)
  ctx.fillStyle = '#6f86d6'
  ctx.fillRect(0, FIELD_H, W, 2)

  // 메시지
  const win = (x, y, w, h) => {
    ctx.fillStyle = 'rgba(20,28,66,0.9)'
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 6)
    ctx.fill()
    ctx.strokeStyle = 'rgba(160,190,255,0.55)'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  win(10, 307, W - 20, 40)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f2f5ff'
  ctx.font = '12.5px sans-serif'
  wrapText(ctx, b.log, 20, 323, W - 40, 16, 2)

  // 왼쪽: 명령창 / 행동 순서
  const lx = 10
  const ly = 353
  const lw = 236
  const lh = STAGE_HEIGHT - ly - 8
  win(lx, ly, lw, lh)
  menuRects = []
  ctx.textAlign = 'left'
  if (b.phase === 'command' && actor && !b.auto) {
    const title = { skill: '스킬', song: '노래', item: '아이템', target: '대상을 고르세요' }[b.cmd.menu] || '행동'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillStyle = MEMBER_COLOR[actor.id]
    ctx.fillText(`${actor.name} — ${title}`, lx + 10, ly + 17)
    const rowH = 19
    entries.forEach((e, i) => {
      const y = ly + 23 + i * rowH
      const sel = i === b.cmd.sel
      menuRects.push({ x: lx + 4, y, w: lw - 8, h: rowH - 1 })
      if (sel) {
        ctx.fillStyle = 'rgba(120,170,255,0.3)'
        ctx.beginPath()
        ctx.roundRect(lx + 4, y, lw - 8, rowH - 1, 4)
        ctx.fill()
      }
      ctx.textAlign = 'left'
      ctx.font = (sel ? 'bold ' : '') + '13px sans-serif'
      ctx.fillStyle = e.enabled ? (sel ? '#fff' : '#d8e2ff') : '#5d6688'
      ctx.fillText(`${sel ? '▶' : '  '} ${i + 1}. ${e.label}`, lx + 10, y + 14)
      ctx.textAlign = 'right'
      ctx.font = '11px sans-serif'
      ctx.fillStyle = e.enabled ? '#9ecbff' : '#5d6688'
      ctx.fillText(e.cost, lx + lw - 10, y + 14)
    })
  } else {
    ctx.font = 'bold 12px sans-serif'
    ctx.fillStyle = '#9fb3ff'
    const head = b.phase === 'intro' ? '전투 시작!' : b.phase === 'victory' ? '승리!' : b.phase === 'defeat' ? '패배…' : b.phase === 'fled' ? '도망!' : b.auto && b.phase === 'command' ? '오토 전투 중…' : `ROUND ${b.round} — 행동 중`
    ctx.fillText(head, lx + 10, ly + 17)
    if (b.phase === 'exec') {
      const ord = b.order.map((id) => b.units.find((u) => u.id === id)).filter(Boolean)
      ord.slice(0, 7).forEach((u, i) => {
        const done = i < b.orderPos - 1 || (i === b.orderPos - 1 && b.cur !== u.id)
        const now = u.id === b.cur
        ctx.font = (now ? 'bold ' : '') + '12px sans-serif'
        ctx.fillStyle = !u.alive ? '#4c5470' : now ? '#ffe066' : done ? '#7d88aa' : u.side === 'party' ? '#bfe0ff' : '#ffb3b3'
        ctx.fillText(`${now ? '▶' : i + 1 + '.'} ${u.name}${!u.alive ? ' (쓰러짐)' : ''}`, lx + 12, ly + 37 + i * 17)
      })
    } else if (b.phase === 'intro') {
      ctx.font = '12px sans-serif'
      ctx.fillStyle = '#d8e2ff'
      wrapText(ctx, '속도 순서대로 차례가 옵니다. 파티원 차례에 행동을 고르면 바로 움직여요. 근접 공격은 걸어가서 칩니다!', lx + 10, ly + 40, lw - 20, 16, 5)
    }
  }

  // 오른쪽: 파티 상태 + 설명
  const rx = 254
  const ry = 353
  const rw = W - rx - 10
  win(rx, ry, rw, lh)
  const party = b.units.filter((u) => u.side === 'party')
  const rowH = party.length >= 3 ? 31 : 38
  party.forEach((u, i) => {
    const y = ry + 8 + i * rowH
    const me = actor && actor.id === u.id
    if (me) {
      ctx.fillStyle = 'rgba(255,230,120,0.12)'
      ctx.fillRect(rx + 3, y - 3, rw - 6, rowH - 2)
    }
    ctx.textAlign = 'left'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillStyle = !u.alive ? '#7d6a6a' : MEMBER_COLOR[u.id]
    ctx.fillText(`${me ? '▶' : ''}${u.name}${!u.alive ? ' (쓰러짐)' : ''}`, rx + 10, y + 12)
    const hpR = u.hp / u.maxHp
    barRect(ctx, rx + 74, y + 2, 120, 11, hpR, hpR > 0.3 ? '#4caf50' : '#e53935')
    barRect(ctx, rx + 200, y + 2, 72, 11, u.mp / u.maxMp, '#3f8fe0')
    ctx.font = 'bold 9.5px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(`HP ${u.hp}/${u.maxHp}`, rx + 78, y + 11)
    ctx.fillText(`MP ${u.mp}/${u.maxMp}`, rx + 204, y + 11)
    const tags = []
    if (u.guard) tags.push('🛡방어')
    if (u.brave > 0) tags.push(`용기${u.brave}`)
    if (u.poison > 0) tags.push(`독${u.poison}`)
    if (u.weak > 0) tags.push(`약화${u.weak}`)
    ctx.font = '10.5px sans-serif'
    ctx.fillStyle = '#d6b8ff'
    ctx.fillText(tags.join(' '), rx + 278, y + 11)
    const c = b.cmd.commands[u.id]
    const subY = y + (rowH > 34 ? 27 : 24)
    if (c) {
      ctx.fillStyle = '#9fe6b0'
      ctx.font = '11px sans-serif'
      ctx.fillText(`✓ 이번 라운드: ${cmdText(c)}`, rx + 74, subY)
    } else {
      ctx.fillStyle = '#8f9bc4'
      ctx.font = '10.5px sans-serif'
      const atk = `ATK ${u.atk}${u.brave > 0 ? ' ×1.4' : ''}${u.weak > 0 ? ' ×0.7' : ''}`
      ctx.fillText(u.id === 'hero' ? `${atk} · 이동 ${u.move}` : u.id === 'sera' ? `${atk} · 창술사 · 긴 사거리` : `노래하는 동료 · 노래는 거리 상관없음`, rx + 74, subY)
    }
  })
  const dy = ry + 10 + party.length * rowH
  ctx.textAlign = 'left'
  if (b.phase === 'command' && selEntry && !b.auto) {
    ctx.fillStyle = '#ffe9a8'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(selEntry.label, rx + 10, dy + 6)
    ctx.fillStyle = '#e8eefc'
    ctx.font = '11.5px sans-serif'
    wrapText(ctx, selEntry.desc, rx + 10, dy + 22, rw - 20, 15, party.length >= 3 ? 1 : party.length > 1 ? 2 : 4)
  }
  ctx.fillStyle = '#7d8bb5'
  ctx.font = '10px sans-serif'
  ctx.fillText('↑↓·숫자·클릭 선택 · Enter 결정 · Esc 뒤로 · 적 클릭=대상', rx + 10, ry + lh - 20)
  ctx.fillText('단축키 J 공격 · K 파이어볼 · L 노래 · G 방어 · O 오토 · R 도망', rx + 10, ry + lh - 7)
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
    `동료: ${[store.companion.active && `루미에 HP ${store.companion.hp}/${store.companion.maxHp}`, store.fighter.active && `세라 HP ${store.fighter.hp}/${store.fighter.maxHp}`].filter(Boolean).join(' · ') || '없음'}`,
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
    drawChests(ctx)
    drawPotions(ctx)
    drawMonsters(ctx)
    drawPlayer(ctx)
    ctx.restore()
    if (lv.theme !== 'forest') drawDungeonDarkness(ctx, store.player.x - cameraX, store.player.y - cameraY, STAGE_WIDTH, STAGE_HEIGHT)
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
  if (store.lastResult && !store.battle.active) drawResult(ctx, store.lastResult)
}

// 전투 승리 결과 창: 코인·경험치·전리품·레벨 업·새 기술
function drawResult(ctx, r) {
  const lines = [`💰 ${r.coins} 코인 · ⭐ 경험치 +${r.exp}`]
  if (r.drops.length) lines.push(`🎁 ${r.drops.join(' · ')}`)
  if (r.atkUp) lines.push(`⚔️ 공격력 +${r.atkUp}`)
  if (r.levelUp) lines.push(`🎉 파티 레벨 ${r.levelUp}! (공격력·최대 HP 상승)`)
  for (const l of r.learned) lines.push(`✨ 새 기술 — ${l}`)
  const w = 300
  const h = 40 + lines.length * 22
  const x = (STAGE_WIDTH - w) / 2
  const y = 54
  ctx.globalAlpha = Math.min(1, r.t / 0.4)
  ctx.fillStyle = 'rgba(12,14,30,0.88)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.fill()
  ctx.strokeStyle = r.levelUp ? '#ffd23f' : '#4fd1ff'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillStyle = '#ffe066'
  ctx.fillText('VICTORY!', STAGE_WIDTH / 2, y + 24)
  ctx.font = '13px sans-serif'
  lines.forEach((l, i) => {
    ctx.fillStyle = l.startsWith('🎉') || l.startsWith('✨') ? '#ffe9a8' : '#e8f0ff'
    ctx.fillText(l, STAGE_WIDTH / 2, y + 46 + i * 22)
  })
  ctx.globalAlpha = 1
}

onMounted(() => {
  backdrop = null
  store.startGame(props.level, props.entry)
  setMusicTrack(props.level === 'forest' ? 'forest' : 'dungeon')
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  rafId = requestAnimationFrame(loop)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onBlur)
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div class="rpg-game">
    <canvas ref="canvasRef" :width="STAGE_WIDTH" :height="STAGE_HEIGHT" @mousemove="onCanvasMove" @click="onCanvasClick"></canvas>
    <div class="controls">
      WASD/방향키 이동 · 몬스터와 부딪히면 횡전투 시작 · 전투: 속도 순서대로 차례가 오고, 파티원 차례에 행동을 고르면 바로 움직인다 (↑↓·숫자·클릭, 적을 직접 클릭해도 대상 선택, Esc 뒤로) · 근접 공격은 멀면 다가가기만 한다 · 약점 속성으로 치면 1.5배 · 층 보스를 쓰러뜨리면 아래층 계단이 열린다 · 적이 힘을 모으면 방어! · O 오토 · Q 약초 · I 메뉴(장비·기술) · M 음악 · Esc 마을로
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
