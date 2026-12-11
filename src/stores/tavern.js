import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { parseGrid, canMoveTo, tileCenter } from '../mapUtils'
import { useTownStore } from './town'

// Small interior room. '#' = wall, 'D' is the door back to town (still floor).
const MAP = ['########', '#......#', '#..N...#', '#......#', '#......#', '####D###']

export const TILE = 52
export const COLS = MAP[0].length
export const ROWS = MAP.length
export const STAGE_WIDTH = COLS * TILE
export const STAGE_HEIGHT = ROWS * TILE

// Tables (col, row): furniture you walk around, so they're solid like walls.
export const TABLES = [
  [6, 1],
  [1, 4],
]

const grid = parseGrid(MAP)
for (const [c, r] of TABLES) grid[r][c] = 1
const PLAYER_START = [4, 4]
const NPC_POS = [3, 2]
const SERA_POS = [6, 2] // 창술사 세라: 구석 테이블 앞
const DOOR_POS = [4, 5]
const PLAYER_HALF = 12
const PLAYER_SPEED = 120

const KEEPER_LINES = [
  '어서 오게, 모험가 양반! 여기 앉아서 한 잔 하고 가게.',
  '요즘 다들 던전 이야기뿐이야. 가장 깊은 곳에 우두머리가 산다고 하더군.',
  '덩치가 산만 하고 왕관을 쓰고 있다던데... 조심해서 다녀오게나.',
]

const SERA_JOIN = [
  '……던전에 간다고? 그 차림으로 혼자서?',
  '나는 세라. 창 한 자루로 떠도는 용병이야. 마침 할 일이 없던 참이지.',
  '좋아, 같이 가 주지. 앞줄은 내가 맡을 테니 등 뒤는 걱정 마! (세라가 동료가 되었다)',
]
const SERA_IDLE = [
  '준비됐어? 적이 몰려오면 내가 도발로 끌어모을게.',
  '창은 길어서 조금 떨어져서도 닿아. 멀리 있는 적은 돌격 찌르기로 단숨에!',
]

export const useTavernStore = defineStore('tavern', () => {
  const player = reactive({ x: 0, y: 0, facing: 'up', moving: false })
  const npc = reactive({ ...tileCenter(...NPC_POS, TILE), touching: false })
  const sera = reactive({ ...tileCenter(...SERA_POS, TILE), touching: false })
  const door = tileCenter(...DOOR_POS, TILE)

  const conversation = ref(null) // { speaker, lines, index } | null

  function enterTavern() {
    const start = tileCenter(...PLAYER_START, TILE)
    player.x = start.x
    player.y = start.y
    player.facing = 'up'
    npc.touching = false
    sera.touching = false
    conversation.value = null
  }

  function advanceConversation() {
    if (!conversation.value) return
    conversation.value.index++
    if (conversation.value.index >= conversation.value.lines.length) {
      conversation.value = null
    }
  }

  function update(dt, input) {
    if (conversation.value) return null

    let dx = 0
    let dy = 0
    if (input.left) dx -= 1
    if (input.right) dx += 1
    if (input.up) dy -= 1
    if (input.down) dy += 1
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2
      dy *= Math.SQRT1_2
    }
    player.moving = dx !== 0 || dy !== 0
    if (player.moving) {
      player.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
    }
    const tryX = player.x + dx * PLAYER_SPEED * dt
    if (canMoveTo(grid, COLS, ROWS, TILE, tryX, player.y, PLAYER_HALF)) player.x = tryX
    const tryY = player.y + dy * PLAYER_SPEED * dt
    if (canMoveTo(grid, COLS, ROWS, TILE, player.x, tryY, PLAYER_HALF)) player.y = tryY

    const overlappingNpc = Math.abs(player.x - npc.x) < PLAYER_HALF + 14 && Math.abs(player.y - npc.y) < PLAYER_HALF + 14
    if (overlappingNpc && !npc.touching) {
      npc.touching = true
      conversation.value = { speaker: '선술집 주인', lines: KEEPER_LINES, index: 0 }
    } else if (!overlappingNpc) {
      npc.touching = false
    }

    const nearSera = Math.abs(player.x - sera.x) < PLAYER_HALF + 14 && Math.abs(player.y - sera.y) < PLAYER_HALF + 14
    if (nearSera && !sera.touching) {
      sera.touching = true
      const town = useTownStore()
      const first = !town.fighterJoined
      town.fighterJoined = true
      conversation.value = { speaker: '창술사 세라', portrait: 'sera', lines: first ? SERA_JOIN : [SERA_IDLE[Math.floor(Math.random() * SERA_IDLE.length)]], index: 0 }
    } else if (!nearSera) {
      sera.touching = false
    }

    if (Math.abs(player.x - door.x) < TILE / 2 && Math.abs(player.y - door.y) < TILE / 2) {
      return 'exit'
    }
    return null
  }

  return {
    grid,
    player,
    npc,
    sera,
    door,
    conversation,
    enterTavern,
    advanceConversation,
    update,
  }
})
