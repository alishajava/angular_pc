<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useTownStore, TILE, COLS, ROWS, STAGE_WIDTH, STAGE_HEIGHT, SCENERY } from '../stores/town'
import { makeTownBackdrop, drawTownLife } from '../scenery'
import { useFlowStore } from '../stores/flow'
import { PLAYER_MAX_HP, PLAYER_BASE_ATTACK } from '../stores/rpg'
import { unlockAudio, playPickup, toggleMusic, isMusicEnabled, setMusicTrack } from '../audio'
import { drawHero, drawHeroine, drawVillager, drawElder, drawGate, drawMonster, drawBoss } from '../sprites'
import { wrapText } from '../canvasText'
import { hasSave } from '../save'

const store = useTownStore()
const flow = useFlowStore()
const canvasRef = ref(null)
const showStats = ref(false)

const heldKeys = new Set()

const MOVE_UP = ['w', 'arrowup']
const MOVE_DOWN = ['s', 'arrowdown']
const MOVE_LEFT = ['a', 'arrowleft']
const MOVE_RIGHT = ['d', 'arrowright']

function onKeyDown(e) {
  unlockAudio()
  const key = e.key.toLowerCase()
  if ([...MOVE_UP, ...MOVE_DOWN, ...MOVE_LEFT, ...MOVE_RIGHT].includes(key)) e.preventDefault()
  heldKeys.add(key)
  if (key === 'm') toggleMusic()
  if (key === 'enter' && store.pendingPurchase) store.confirmPurchase()
  if (store.phase === 'intro') store.beginAdventure()
}

function onKeyUp(e) {
  heldKeys.delete(e.key.toLowerCase())
}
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

let rafId = null
let lastTime = 0
let prevDialogueTimer = 0
let animTime = 0

function idleSwing(seed = 0) {
  return Math.sin(animTime * 2.4 + seed) * 3
}

function wanderSwing(seed = 0) {
  return Math.sin(animTime * 6 + seed) * 3
}

function walkSwing(moving) {
  return moving ? Math.sin(animTime * 10) * 3 : idleSwing()
}

function loop(time) {
  if (!lastTime) lastTime = time
  const dt = Math.min(0.05, (time - lastTime) / 1000)
  lastTime = time
  animTime += dt

  if (store.dialogueTimer > prevDialogueTimer) playPickup()
  prevDialogueTimer = store.dialogueTimer

  const result = flow.paused ? null : store.update(dt, buildInput())
  if (result === 'enterDungeon') flow.goToDungeon()
  else if (result === 'enterTavern') flow.goToTavern()
  else if (result === 'enterForest') flow.goToForest('west')
  render()

  rafId = requestAnimationFrame(loop)
}

const TYPE_INFO = {
  weapon: { label: '대장간 (장비)', outfit: '#e67e22' },
  herb: { label: '약초상', outfit: '#2ecc71' },
  tavern: { label: '선술집', outfit: '#9b59b6' },
  villager1: { label: '마을 사람', outfit: '#8c9bab', hair: '#3a2f20' },
  villager2: { label: '마을 사람', outfit: '#b08968', hair: '#1c1c1c' },
  elder: { label: '촌장' },
  gate: { label: '던전 입구' },
  forestGate: { label: '숲길 →' },
  heroine: { label: '루미에' },
  board: { label: '의뢰 게시판' },
}

// The static scenery (grass, paths, forest, buildings, pond) is painted once
// into an offscreen canvas; each frame just blits it and adds the moving bits.
let backdrop = null
const sceneryInfo = { tile: TILE, scenery: SCENERY }

function drawMap(ctx) {
  if (!backdrop) backdrop = makeTownBackdrop({ grid: store.grid, cols: COLS, rows: ROWS, tile: TILE, scenery: SCENERY })
  ctx.drawImage(backdrop, 0, 0)
  drawTownLife(ctx, animTime, sceneryInfo)
}

const STATIC_TYPES = new Set(['gate', 'tavern'])

function drawLabel(ctx, text, x, y) {
  ctx.font = 'bold 11px sans-serif'
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(20,30,20,0.85)'
  ctx.lineWidth = 3
  ctx.strokeText(text, x, y)
  ctx.fillStyle = '#fff'
  ctx.fillText(text, x, y)
}

function drawInteractables(ctx) {
  store.interactables.forEach((item, idx) => {
    const info = TYPE_INFO[item.type]
    const swing = STATIC_TYPES.has(item.type) ? idleSwing(idx * 1.3) : wanderSwing(idx * 1.3)
    const facing = item.facing === 'left' ? 'left' : 'right'
    if (item.type === 'gate') {
      // stone landing + a larger, pulsing portal so the dungeon entrance reads as a landmark
      ctx.fillStyle = 'rgba(90,90,105,0.9)'
      ctx.beginPath()
      ctx.ellipse(item.x, item.y + 20, 30, 10, 0, 0, Math.PI * 2)
      ctx.fill()
      const pulse = 0.25 + Math.sin(animTime * 2.5) * 0.08
      ctx.fillStyle = `rgba(79,209,255,${pulse})`
      ctx.beginPath()
      ctx.arc(item.x, item.y, 34, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.translate(item.x, item.y + 4)
      ctx.scale(1.5, 1.5)
      drawGate(ctx, 0, 0)
      ctx.restore()
    } else if (item.type === 'forestGate') {
      // 마을 동쪽 끝의 나무 아치와 이정표
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.beginPath()
      ctx.ellipse(item.x - 6, item.y + 22, 20, 6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#6b4a2a'
      ctx.fillRect(item.x - 22, item.y - 34, 6, 56)
      ctx.fillStyle = '#c9a06a'
      ctx.strokeStyle = '#5a3e1b'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(item.x - 34, item.y - 46, 54, 20, 4)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#3a2410'
      ctx.font = 'bold 11px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('단풍마을 →', item.x - 7, item.y - 32)
    } else if (item.type === 'board') {
      // 나무 게시판 + 붙은 종이들. 받을 보상이 있으면 느낌표
      ctx.fillStyle = '#5a3e1b'
      ctx.fillRect(item.x - 16, item.y - 4, 4, 24)
      ctx.fillRect(item.x + 12, item.y - 4, 4, 24)
      ctx.fillStyle = '#9a6a3a'
      ctx.strokeStyle = '#4a2e12'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(item.x - 22, item.y - 28, 44, 28, 3)
      ctx.fill()
      ctx.stroke()
      for (const [px, py, c] of [[-16, -24, '#f4ecd2'], [-2, -22, '#ffe9a8'], [8, -25, '#f4ecd2']]) {
        ctx.fillStyle = c
        ctx.fillRect(item.x + px, item.y + py, 10, 12)
      }
      if (store.quests && Object.values(store.quests).some((q) => q.st === 'active')) {
        // 아무 의뢰나 진행 중이면 작게 표시
        ctx.fillStyle = '#ffd23f'
        ctx.font = 'bold 14px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('!', item.x + 24, item.y - 26)
      }
    } else if (item.type === 'tavern') {
      // the building itself is part of the backdrop; this tile is its doorway
    } else if (item.type === 'elder') drawElder(ctx, item.x, item.y, swing, facing)
    else if (item.type === 'heroine') drawHeroine(ctx, item.x, item.y, facing === 'left' ? 'left' : 'down', swing)
    else drawVillager(ctx, item.x, item.y, info.outfit, info.hair, swing, facing)

    drawLabel(ctx, info.label, item.x, item.y + (item.type === 'gate' ? 40 : 26))
  })
}

function drawPlayer(ctx) {
  const p = store.player
  drawHero(ctx, p.x, p.y, p.facing, walkSwing(p.moving))
}

function drawHud(ctx) {
  // a soft strip behind the HUD text so it stays readable over the treetops
  const hudShade = ctx.createLinearGradient(0, 0, 0, 46)
  hudShade.addColorStop(0, 'rgba(10,20,12,0.7)')
  hudShade.addColorStop(1, 'rgba(10,20,12,0)')
  ctx.fillStyle = hudShade
  ctx.fillRect(0, 0, STAGE_WIDTH, 46)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText(store.quest ? `임무: ${store.quest}` : '마을을 둘러보세요', 10, 20)
  ctx.textAlign = 'right'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillStyle = '#ffd700'
  ctx.fillText(`${store.coins} 코인`, STAGE_WIDTH - 10, 20)
  ctx.font = '11px sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText(`[I] 메뉴 · [M] 음악 ${isMusicEnabled() ? 'ON' : 'OFF'} · [P] 저장 · [L] 불러오기`, STAGE_WIDTH - 10, 36)

  if (store.dialogueTimer > 0) {
    ctx.textAlign = 'left'
    ctx.font = '13px sans-serif'
    const lines = wrapText(ctx, store.dialogueText, STAGE_WIDTH - 24)
    const boxH = 32 + lines.length * 18
    ctx.fillStyle = 'rgba(0,0,0,0.7)'
    ctx.fillRect(0, STAGE_HEIGHT - boxH, STAGE_WIDTH, boxH)
    ctx.fillStyle = '#ffe066'
    ctx.font = 'bold 13px sans-serif'
    ctx.fillText(store.dialogueSpeaker, 12, STAGE_HEIGHT - boxH + 18)
    ctx.fillStyle = '#fff'
    ctx.font = '13px sans-serif'
    lines.forEach((line, i) => ctx.fillText(line, 12, STAGE_HEIGHT - boxH + 38 + i * 18))
  }
}

const STORY_LINES = [
  '오랫동안 봉인되어 있던 던전이 다시 열렸다.',
  '마을을 위협하는 몬스터들이 쏟아져 나오고 있다.',
  '마지막 남은 모험가인 당신은 던전으로 떠나기 전,',
  '마을에서 장비를 갖추고 사람들의 이야기를 들어본다.',
]

function drawIntro(ctx) {
  const W = STAGE_WIDTH
  const H = STAGE_HEIGHT
  const t = performance.now() / 1000

  // night sky fading into the ground
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#0b0818')
  sky.addColorStop(0.6, '#1a1230')
  sky.addColorStop(1, '#241a2e')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 60; i++) {
    const sx = (Math.sin(i * 91.7) * 0.5 + 0.5) * W
    const sy = (Math.sin(i * 47.3) * 0.5 + 0.5) * H * 0.5
    ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * Math.abs(Math.sin(t * (0.5 + (i % 5) * 0.3) + i))})`
    ctx.fillRect(sx, sy, 1.6, 1.6)
  }

  // mountain with the dungeon mouth
  const gx = W / 2
  const gy = H - 150
  ctx.fillStyle = '#15101f'
  ctx.beginPath()
  ctx.moveTo(gx - 380, H - 90)
  ctx.lineTo(gx - 150, gy - 190)
  ctx.lineTo(gx - 40, gy - 130)
  ctx.lineTo(gx + 60, gy - 230)
  ctx.lineTo(gx + 380, H - 90)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#2a2236'
  ctx.beginPath()
  ctx.roundRect(gx - 76, gy - 108, 152, 150, [70, 70, 0, 0])
  ctx.fill()
  const glow = ctx.createRadialGradient(gx, gy - 20, 6, gx, gy - 20, 90)
  glow.addColorStop(0, 'rgba(160,80,255,0.55)')
  glow.addColorStop(1, 'rgba(20,10,30,1)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.roundRect(gx - 58, gy - 90, 116, 132, [56, 56, 0, 0])
  ctx.fill()
  // eyes lurking inside
  const blink = (t % 3.4) > 3.25 ? 0.15 : 1
  for (const [ex, ey, s] of [[-22, -38, 1], [20, -10, 0.7], [-8, 6, 0.55]]) {
    ctx.fillStyle = '#ff4d4d'
    for (const d of [-7, 7]) {
      ctx.beginPath()
      ctx.ellipse(gx + ex + d * s, gy + ey, 3.4 * s, 2.6 * s * blink, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // torches with flickering flames
  for (const s of [-1, 1]) {
    const tx = gx + s * 108
    ctx.fillStyle = '#5a3e1b'
    ctx.fillRect(tx - 3, gy - 60, 6, 70)
    const f = 1 + Math.sin(t * 11 + s) * 0.15
    ctx.fillStyle = 'rgba(255,170,60,0.22)'
    ctx.beginPath()
    ctx.arc(tx, gy - 70, 42 * f, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff9a3c'
    ctx.beginPath()
    ctx.moveTo(tx - 9, gy - 60)
    ctx.quadraticCurveTo(tx - 12, gy - 80, tx + Math.sin(t * 9 + s) * 3, gy - 60 - 30 * f)
    ctx.quadraticCurveTo(tx + 12, gy - 80, tx + 9, gy - 60)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffe066'
    ctx.beginPath()
    ctx.ellipse(tx, gy - 66, 4, 8 * f, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // ground
  ctx.fillStyle = '#1c2a1e'
  ctx.fillRect(0, H - 100, W, 100)
  ctx.fillStyle = '#263326'
  ctx.fillRect(0, H - 100, W, 6)

  // the party (in-game sprites, enlarged) facing the gate
  const big = (x, y, k, fn) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    fn()
    ctx.restore()
  }
  const sway = Math.sin(t * 2.4) * 1.2
  big(gx - 250, H - 128, 3.2, () => drawHero(ctx, 0, 0, 'right', sway))
  big(gx - 330, H - 122, 2.8, () => drawHeroine(ctx, 0, 0, 'right', -sway))
  big(gx + 250, H - 124, 2.6, () => drawMonster(ctx, 0, 0))
  big(gx + 330, H - 150, 2.2, () => drawBoss(ctx, 0, 0))

  // title + story
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 54px serif'
  ctx.shadowColor = 'rgba(255,200,80,0.55)'
  ctx.shadowBlur = 18
  ctx.strokeStyle = '#1a1024'
  ctx.lineWidth = 8
  ctx.strokeText('던전의 봉인', W / 2, 92)
  ctx.fillStyle = '#ffe066'
  ctx.fillText('던전의 봉인', W / 2, 92)
  ctx.shadowBlur = 0

  ctx.fillStyle = '#e6dff5'
  ctx.font = '15px sans-serif'
  STORY_LINES.forEach((line, i) => {
    ctx.fillText(line, W / 2, 138 + i * 24)
  })

  ctx.globalAlpha = 0.55 + Math.sin(t * 3) * 0.45
  ctx.fillStyle = '#4fd1ff'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillText('아무 키나 눌러 시작하세요', W / 2, H - 46)
  ctx.globalAlpha = 1

  if (hasSave()) {
    ctx.fillStyle = '#ffe066'
    ctx.font = '13px sans-serif'
    ctx.fillText('[L] 저장된 모험 불러오기', W / 2, H - 22)
  }
}

function drawStats(ctx) {
  const totalAttack = PLAYER_BASE_ATTACK + store.bonusAttack
  const totalMaxHp = PLAYER_MAX_HP + store.bonusMaxHp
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
    `공격력: ${PLAYER_BASE_ATTACK} (+${store.bonusAttack} 보너스) = ${totalAttack}`,
    `최대 체력: ${PLAYER_MAX_HP} (+${store.bonusMaxHp} 보너스) = ${totalMaxHp}`,
    `코인: ${store.coins}`,
    `동료: ${[store.companionJoined && '루미에(노래)', store.fighterJoined && '세라(창술)'].filter(Boolean).join(' · ') || '없음 (선술집에 창술사가 있다)'}`,
    `임무: ${store.quest || '아직 없음 (촌장에게 말을 걸어보세요)'}`,
  ]
  lines.forEach((line, i) => ctx.fillText(line, x + 16, y + 56 + i * 22))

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

  if (store.phase === 'intro') {
    drawIntro(ctx)
    return
  }

  drawMap(ctx)
  drawInteractables(ctx)
  drawPlayer(ctx)
  drawHud(ctx)
  if (showStats.value) drawStats(ctx)
}

onMounted(() => {
  setMusicTrack('town')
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
  <div class="town-scene">
    <canvas ref="canvasRef" :width="STAGE_WIDTH" :height="STAGE_HEIGHT"></canvas>
    <div class="controls">
      WASD/방향키 이동 · 상점 주인·마을 사람·촌장에게 부딪히면 대화 · 선술집은 안으로 입장 · 던전 입구로 가면 입장 · 동쪽 길로 나가면 숲길을 지나 다른 마을로 · 대장간=장비 상점 · 광장 아래 게시판=의뢰 · I 메뉴(장비·기술·의뢰) · M 음악 켜기/끄기 · P 저장 · L 불러오기
    </div>
  </div>
</template>

<style scoped>
.town-scene {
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
  text-align: center;
}
</style>
