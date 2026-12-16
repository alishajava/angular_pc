<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import TownScene from './components/TownScene.vue'
import TavernScene from './components/TavernScene.vue'
import VillageScene from './components/VillageScene.vue'
import RpgGame from './components/RpgGame.vue'
import GameMenu from './components/GameMenu.vue'
import { useRpgStore } from './stores/rpg'
import { useFlowStore } from './stores/flow'
import { useTownStore } from './stores/town'
import { listSaves, saveSummary } from './save'

const flow = useFlowStore()
const town = useTownStore()
const rpg = useRpgStore()
const menuRef = ref(null)
// I 메뉴·대장간·게시판 창이 열려 있으면 게임을 멈춘다
watch(() => town.menu, (m) => (flow.paused = !!m || !!picker.value))
function closeMenu() {
  town.menu = null
}
const toast = ref('')
let toastTimer = 0
function showToast(msg) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 2400)
}

// ---- 저장 슬롯 창: P = 저장, L = 불러오기 (어느 화면에서나) ----
const picker = ref(null) // { mode: 'save' | 'load', sel, confirm, rows }
function openPicker(mode) {
  const rows = listSaves().filter((r) => mode === 'load' || r.slot !== 'auto')
  // 처음 선택: 저장이면 빈 슬롯, 불러오기면 가장 최근 저장
  let sel = 0
  if (mode === 'save') {
    const empty = rows.findIndex((r) => !r.data)
    sel = empty >= 0 ? empty : 0
  } else {
    let best = -1
    rows.forEach((r, i) => {
      if (r.data && (best < 0 || (r.data.savedAt || 0) > (rows[best].data.savedAt || 0))) best = i
    })
    sel = Math.max(0, best)
  }
  picker.value = { mode, sel, confirm: -1, rows }
  flow.paused = true
}
function closePicker() {
  picker.value = null
  flow.paused = !!town.menu
}
function choose(i) {
  const p = picker.value
  if (!p) return
  const row = p.rows[i]
  p.sel = i
  if (p.mode === 'save') {
    // 이미 저장된 슬롯은 한 번 더 눌러야 덮어쓴다
    if (row.data && p.confirm !== i) {
      p.confirm = i
      return
    }
    const ok = town.saveProgress({ silent: true, slot: row.slot, place: flow.stage })
    closePicker()
    const inRun = flow.stage === 'dungeon' || flow.stage === 'forest'
    showToast(ok ? `💾 ${row.label}에 저장했습니다.${inRun ? ' (던전·숲 안의 진행은 저장되지 않아요)' : ''}` : '저장에 실패했습니다.')
    return
  }
  if (!row.data) {
    showToast(`${row.label}: 비어 있어요.`)
    return
  }
  const ok = town.loadProgress(row.slot)
  closePicker()
  if (ok && flow.stage !== 'town') {
    // 불러오면 처음 마을에서 다시 시작한다
    town.enterTown()
    flow.goToTown()
  }
  showToast(ok ? `📂 ${row.label} 불러오기 완료!` : '불러오지 못했습니다.')
}

function onKey(e) {
  const key = (e.key || '').toLowerCase()
  if (town.menu && !picker.value) {
    e.stopImmediatePropagation()
    e.preventDefault()
    if (!e.repeat || ['arrowup', 'arrowdown', 'w', 's'].includes(key)) menuRef.value?.onKey(e)
    return
  }
  // I: 메뉴 (장비 · 파티와 기술 · 의뢰) — 전투 중·첫 화면에서는 열지 않는다
  if (key === 'i' && !e.repeat && !picker.value && town.phase !== 'intro' && !rpg.battle.active) {
    e.stopImmediatePropagation()
    town.menu = { kind: 'party' }
    return
  }
  const p = picker.value
  if (p) {
    // 창이 열려 있는 동안에는 게임에 키가 가지 않게 한다
    e.stopImmediatePropagation()
    e.preventDefault()
    if (e.repeat) return
    const n = parseInt(key, 10)
    if (key === 'escape' || key === 'backspace' || (key === 'p' && p.mode === 'save') || (key === 'l' && p.mode === 'load')) closePicker()
    else if (key === 'arrowup' || key === 'w') {
      p.sel = (p.sel + p.rows.length - 1) % p.rows.length
      p.confirm = -1
    } else if (key === 'arrowdown' || key === 's') {
      p.sel = (p.sel + 1) % p.rows.length
      p.confirm = -1
    } else if (key === 'enter' || key === ' ') choose(p.sel)
    else if (n >= 0 && n <= 9) {
      const i = p.rows.findIndex((r) => (r.slot === 'auto' ? 0 : r.slot) === n)
      if (i >= 0) choose(i)
    }
    return
  }
  if (e.repeat) return
  if (key === 'p' || key === 'l') {
    e.stopImmediatePropagation()
    openPicker(key === 'p' ? 'save' : 'load')
  }
}
window.addEventListener('keydown', onKey, true)
window.addEventListener('keyup', (e) => { if (picker.value || town.menu) e.stopImmediatePropagation() }, true)

// 장소를 옮길 때마다 자동 저장 (직접 저장/불러오기를 한 뒤부터)
watch(() => flow.stage, (st) => town.autosave(st))
const timer = setInterval(() => { if (flow.stage !== 'dungeon' && !flow.paused) town.autosave(flow.stage) }, 30000)
const onHide = () => { if (document.visibilityState === 'hidden' && flow.stage !== 'dungeon') town.autosave(flow.stage) }
document.addEventListener('visibilitychange', onHide)
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onHide)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <main>
    <h1>던전 RPG</h1>
    <div class="stage-wrap">
      <TownScene v-if="flow.stage === 'town'" />
      <TavernScene v-else-if="flow.stage === 'tavern'" />
      <VillageScene v-else-if="flow.stage === 'village2'" />
      <RpgGame v-else-if="flow.stage === 'forest'" :key="'forest-' + flow.forestEntry" level="forest" :entry="flow.forestEntry" />
      <RpgGame v-else />

      <GameMenu v-if="town.menu && !picker" ref="menuRef" @close="closeMenu" />
      <div v-if="picker" class="picker-back" @click.self="closePicker">
        <div class="picker">
          <h2>{{ picker.mode === 'save' ? '💾 어디에 저장할까요?' : '📂 무엇을 불러올까요?' }}</h2>
          <button
            v-for="(r, i) in picker.rows"
            :key="r.slot"
            type="button"
            class="slot"
            :class="{ sel: i === picker.sel, empty: !r.data, warn: picker.confirm === i }"
            @mouseenter="picker.sel = i"
            @click="choose(i)"
          >
            <span class="num">{{ r.slot === 'auto' ? 0 : r.slot }}</span>
            <span class="body">
              <b>{{ r.label }}</b>
              <small>{{ picker.confirm === i ? '이미 저장된 칸이에요. 한 번 더 누르면 덮어써요!' : saveSummary(r.data) }}</small>
            </span>
          </button>
          <p class="hint">
            숫자키·↑↓·클릭으로 고르기 · Enter 결정 · Esc 닫기
            <template v-if="picker.mode === 'save'"><br />마을 진행(코인·강화·임무·동료)이 저장돼요. 던전·숲 안의 진행은 저장되지 않아요.</template>
            <template v-else><br />불러오면 처음 마을에서 다시 시작해요.</template>
          </p>
        </div>
      </div>
    </div>
    <div v-if="town.phase !== 'intro' || flow.stage !== 'town'" class="save-bar">
      <button type="button" @click="openPicker('save')">💾 저장 (P)</button>
      <button type="button" @click="openPicker('load')">📂 불러오기 (L)</button>
      <button type="button" @click="town.menu = { kind: 'party' }">🎒 메뉴 (I)</button>
      <span class="save-note">슬롯 3개 + 자동 저장 · 던전·숲 안의 진행은 저장되지 않아요</span>
      <span v-if="toast" class="save-toast">{{ toast }}</span>
    </div>
    <div v-else-if="toast" class="save-bar"><span class="save-toast">{{ toast }}</span></div>
  </main>
</template>

<style scoped>
.stage-wrap { position: relative; }
.picker-back { position: absolute; inset: 0; background: rgba(4, 6, 16, 0.62); display: flex; align-items: center; justify-content: center; border-radius: 8px; z-index: 5; }
.picker { width: min(460px, 92%); background: #121a33; border: 1px solid #4fd1ff; border-radius: 12px; padding: 14px 16px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5); color: #e6f3ff; text-align: left; }
.picker h2 { margin: 0 0 10px; font-size: 1.05rem; color: #ffe066; }
.slot { display: flex; align-items: center; gap: 10px; width: 100%; margin: 6px 0; padding: 8px 10px; font: inherit; color: inherit; text-align: left; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 9px; cursor: pointer; }
.slot.sel { background: rgba(79, 209, 255, 0.18); border-color: #4fd1ff; }
.slot.warn { background: rgba(255, 140, 80, 0.22); border-color: #ff9a5c; }
.slot.empty small { opacity: 0.55; }
.slot .num { flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: #24345e; font-weight: bold; }
.slot .body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.slot small { font-size: 0.78rem; opacity: 0.85; }
.hint { margin: 10px 0 0; font-size: 0.75rem; opacity: 0.7; line-height: 1.5; }
.save-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.6rem; font-size: 0.8rem; }
.save-bar button { font: inherit; padding: 0.35rem 0.8rem; border-radius: 8px; border: 1px solid #4fd1ff; background: #15203a; color: #e6f3ff; cursor: pointer; }
.save-bar button:hover { background: #1f3358; }
.save-note { opacity: 0.6; }
.save-toast { color: #ffe066; font-weight: bold; }
</style>
