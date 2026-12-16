<script setup>
// 화면 위 창: I 키 메뉴(장비 · 파티와 기술 · 의뢰), 대장간 상점, 의뢰 게시판.
// 키보드: ←→ 탭 · ↑↓ 고르기 · Enter 결정 · Esc/I 닫기 (App.vue 가 키를 넘겨준다)
import { computed, ref, watch } from 'vue'
import { useTownStore } from '../stores/town'
import { useRpgStore, PLAYER_BASE_ATTACK, PLAYER_MAX_HP, PLAYER_MAX_MP, HEROINE_MAX_HP, FIGHTER_MAX_HP } from '../stores/rpg'
import { useFlowStore } from '../stores/flow'
import { GEAR, SHOP_GEAR, SLOT_NAMES, QUESTS, LEVEL_EXP, LEVEL_BONUS, LEARN } from '../rpgData'
import { HERO_SKILLS, SERA_SKILLS, SONGS } from '../battle'

const town = useTownStore()
const rpg = useRpgStore()
const flow = useFlowStore()
const emit = defineEmits(['close'])

const kind = computed(() => town.menu?.kind || 'party')
const TABS = [['gear', '장비'], ['party', '파티·기술'], ['quest', '의뢰']]
const tab = ref('gear')
const sel = ref(0)
const msg = ref('')
watch(kind, () => {
  sel.value = 0
  msg.value = ''
})

const lv = computed(() => town.partyLevel())
const inRun = computed(() => ['dungeon', 'forest'].includes(flow.stage))
const g = computed(() => town.gearStats())
const totals = computed(() => {
  const l = lv.value - 1
  return {
    atk: PLAYER_BASE_ATTACK + town.bonusAttack + g.value.atk + l * LEVEL_BONUS.atk,
    hp: PLAYER_MAX_HP + town.bonusMaxHp + g.value.hp + l * LEVEL_BONUS.hp,
    mp: PLAYER_MAX_MP + g.value.mp,
    def: g.value.def,
    crit: 8 + g.value.crit,
  }
})

// 지금 고를 수 있는 줄들
const rows = computed(() => {
  if (kind.value === 'shop') {
    return SHOP_GEAR.map((id) => {
      const it = GEAR[id]
      const owned = town.gearOwned.includes(id)
      return { id, icon: it.icon, title: it.name, sub: `${SLOT_NAMES[it.slot]} · ${it.desc}`, tag: owned ? '보유' : `${it.price}코인`, dim: owned }
    })
  }
  if (kind.value === 'board' || tab.value === 'quest') {
    return QUESTS.map((q) => {
      const st = town.quests[q.id]
      const p = town.questProgress(q)
      const tag = !st ? '받기' : st.st === 'rewarded' ? '✔ 완료' : p >= q.need ? '보상 받기!' : q.kind === 'kill' ? `${p}/${q.need}` : '진행 중'
      return { id: q.id, icon: st?.st === 'rewarded' ? '✅' : p >= q.need && st ? '🎁' : '📜', title: q.title, sub: q.desc, tag, dim: st?.st === 'rewarded', hot: !!st && st.st !== 'rewarded' && p >= q.need }
    })
  }
  if (tab.value === 'gear') {
    return town.gearOwned.map((id) => {
      const it = GEAR[id]
      const on = town.equip[it.slot] === id
      return { id, icon: it.icon, title: it.name, sub: `${SLOT_NAMES[it.slot]} · ${it.desc}`, tag: on ? '장착 중' : '장착', hot: on }
    })
  }
  return []
})

function rewardText(q) {
  const r = q.reward
  return [r.coins && `${r.coins}코인`, r.gear && GEAR[r.gear].name, r.item === 'herb3' && '약초 3개'].filter(Boolean).join(' · ')
}

function activate(i) {
  const r = rows.value[i]
  if (!r) return
  sel.value = i
  if (kind.value === 'shop') {
    const err = town.buyGear(r.id)
    msg.value = err || `${GEAR[r.id].name}을(를) 사서 바로 장착했다!`
  } else if (kind.value === 'board') {
    const q = QUESTS.find((x) => x.id === r.id)
    const st = town.quests[r.id]
    if (!st) {
      town.acceptQuest(r.id)
      msg.value = q.id === 'letter' ? '편지를 받았다. 숲길 동쪽 끝 단풍마을의 이장에게 전하자.' : `'${q.title}' 의뢰를 받았다! (보상: ${rewardText(q)})`
    } else if (st.st === 'active') {
      const got = town.claimQuest(r.id)
      msg.value = got ? `의뢰 완료! 보상: ${got}` : `아직이다. ${q.desc}`
    } else msg.value = '이미 끝낸 의뢰다.'
  } else if (tab.value === 'gear') {
    town.equipItem(r.id)
    if (inRun.value) rpg.recalcStats()
    msg.value = town.equip[GEAR[r.id].slot] === r.id ? `${GEAR[r.id].name} 장착!` : `${GEAR[r.id].name} 해제`
  }
}

// 파티 탭: 멤버별 기술 (배운 것 / 배울 것)
const members = computed(() => {
  const out = [{ id: 'hero', name: '용사', hp: `HP ${totals.value.hp} · MP ${totals.value.mp}`, skills: HERO_SKILLS }]
  if (town.companionJoined) out.push({ id: 'lumie', name: '루미에 (노래)', hp: `HP ${HEROINE_MAX_HP + (lv.value - 1) * LEVEL_BONUS.allyHp}`, skills: SONGS })
  if (town.fighterJoined) out.push({ id: 'sera', name: '세라 (창술)', hp: `HP ${FIGHTER_MAX_HP + (lv.value - 1) * LEVEL_BONUS.allyHp}`, skills: SERA_SKILLS })
  return out
})
const nextExp = computed(() => LEVEL_EXP[lv.value] ?? null)
const nextLearn = computed(() => LEARN.filter((l) => l.lv > lv.value).slice(0, 2))

function onKey(e) {
  const key = (e.key || '').toLowerCase()
  const n = rows.value.length
  if (key === 'escape' || key === 'backspace' || key === 'i') return emit('close')
  if (kind.value === 'party' && (key === 'arrowleft' || key === 'a' || key === 'arrowright' || key === 'd' || key === 'tab')) {
    const i = TABS.findIndex((t) => t[0] === tab.value)
    tab.value = TABS[(i + (key === 'arrowleft' || key === 'a' ? TABS.length - 1 : 1)) % TABS.length][0]
    sel.value = 0
    msg.value = ''
    return
  }
  if (!n) return
  if (key === 'arrowup' || key === 'w') sel.value = (sel.value + n - 1) % n
  else if (key === 'arrowdown' || key === 's') sel.value = (sel.value + 1) % n
  else if (key === 'enter' || key === ' ') activate(sel.value)
}
defineExpose({ onKey })
</script>

<template>
  <div class="menu-back" @click.self="emit('close')">
    <div class="menu">
      <template v-if="kind === 'shop'">
        <h2>⚒️ 대장간 <small>보유 {{ town.coins }}코인</small></h2>
      </template>
      <template v-else-if="kind === 'board'">
        <h2>📋 의뢰 게시판 <small>받은 의뢰는 I 메뉴 '의뢰' 탭에서도 볼 수 있어요</small></h2>
      </template>
      <template v-else>
        <div class="tabs">
          <button v-for="[id, label] in TABS" :key="id" type="button" :class="{ on: tab === id }" @click="(tab = id), (sel = 0), (msg = '')">{{ label }}</button>
          <span class="coins">💰 {{ town.coins }} · 파티 Lv {{ lv }}</span>
        </div>
      </template>

      <div v-if="kind === 'party' && tab === 'gear'" class="totals">
        공격력 <b>{{ totals.atk }}</b> · 최대 HP <b>{{ totals.hp }}</b> · MP <b>{{ totals.mp }}</b> · 방어 <b>{{ totals.def }}</b> · 치명타 <b>{{ totals.crit }}%</b>
        <span class="eq">장착: {{ GEAR[town.equip.weapon]?.name }} / {{ GEAR[town.equip.armor]?.name }} / {{ GEAR[town.equip.acc]?.name || '장신구 없음' }}</span>
      </div>

      <div v-if="kind === 'party' && tab === 'party'" class="party">
        <p class="lv">
          파티 레벨 <b>{{ lv }}</b> · 처치 {{ town.exp }}{{ nextExp !== null ? ` / 다음 레벨 ${nextExp}` : ' (최고 레벨)' }}
          <template v-if="nextLearn.length"> · 다음에 배울 기술: {{ nextLearn.map((l) => `Lv${l.lv} ${l.name}`).join(', ') }}</template>
        </p>
        <div v-for="m in members" :key="m.id" class="member">
          <h3>{{ m.name }} <small>{{ m.hp }}</small></h3>
          <ul>
            <li v-for="k in m.skills" :key="k.id" :class="{ locked: (k.lv || 1) > lv }">
              <b>{{ k.name }}</b> <i>MP {{ k.mp }}</i>
              <span>{{ (k.lv || 1) > lv ? `🔒 파티 Lv${k.lv}에서 배움 — ` : '' }}{{ k.desc }}</span>
            </li>
          </ul>
        </div>
        <p v-if="members.length < 3" class="hint">동료: 루미에는 마을 광장, 세라는 선술집에 있어요.</p>
      </div>

      <div v-else class="rows">
        <p v-if="!rows.length" class="hint">아직 아무것도 없어요.</p>
        <button
          v-for="(r, i) in rows"
          :key="r.id"
          type="button"
          class="row"
          :class="{ sel: i === sel, dim: r.dim, hot: r.hot }"
          @mouseenter="sel = i"
          @click="kind === 'party' && tab === 'quest' ? null : activate(i)"
        >
          <span class="ic">{{ r.icon }}</span>
          <span class="body"><b>{{ r.title }}</b><small>{{ r.sub }}</small></span>
          <span class="tag">{{ r.tag }}</span>
        </button>
      </div>
      <p v-if="msg" class="msg">{{ msg }}</p>
      <p class="hint">
        <template v-if="kind === 'party'">←→ 탭 · </template>↑↓ 고르기 · Enter {{ kind === 'shop' ? '사기' : kind === 'board' ? '받기/보상' : tab === 'gear' ? '장착' : '' }} · Esc 닫기
        <template v-if="kind === 'party' && tab === 'quest'"> · 의뢰 받기와 보상은 마을 게시판(광장 오른쪽 아래)에서</template>
      </p>
    </div>
  </div>
</template>

<style scoped>
.menu-back { position: absolute; inset: 0; background: rgba(4, 6, 16, 0.62); display: flex; align-items: center; justify-content: center; border-radius: 8px; z-index: 6; }
.menu { width: min(620px, 94%); max-height: 92%; overflow-y: auto; background: #121a33; border: 1px solid #4fd1ff; border-radius: 12px; padding: 12px 14px; color: #e6f3ff; text-align: left; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5); }
h2 { margin: 0 0 8px; font-size: 1.05rem; color: #ffe066; }
h2 small { font-size: 0.75rem; color: #bcd; font-weight: normal; margin-left: 6px; }
.tabs { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
.tabs button { font: inherit; padding: 4px 12px; border-radius: 999px; border: 1px solid #3a5a8a; background: #15203a; color: #cfe; cursor: pointer; }
.tabs button.on { background: #ffd23f; color: #222; border-color: #ffd23f; font-weight: bold; }
.coins { margin-left: auto; font-size: 0.85rem; color: #ffe066; }
.totals { font-size: 0.85rem; background: rgba(255, 255, 255, 0.05); border-radius: 8px; padding: 6px 10px; margin-bottom: 6px; }
.totals b { color: #ffe066; }
.totals .eq { display: block; opacity: 0.75; font-size: 0.78rem; margin-top: 2px; }
.row { display: flex; align-items: center; gap: 10px; width: 100%; margin: 4px 0; padding: 6px 10px; font: inherit; color: inherit; text-align: left; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 9px; cursor: pointer; }
.row.sel { background: rgba(79, 209, 255, 0.18); border-color: #4fd1ff; }
.row.dim { opacity: 0.55; }
.row.hot .tag { background: #ffd23f; color: #222; }
.row .ic { font-size: 1.3rem; width: 28px; text-align: center; }
.row .body { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.row small { font-size: 0.76rem; opacity: 0.8; }
.row .tag { flex: none; font-size: 0.78rem; padding: 2px 8px; border-radius: 999px; background: #24345e; }
.party .lv { font-size: 0.85rem; margin: 0 0 6px; }
.party .lv b { color: #ffe066; }
.member h3 { margin: 6px 0 2px; font-size: 0.95rem; color: #9fd6ff; }
.member h3 small { color: #bcd; font-weight: normal; font-size: 0.75rem; }
.member ul { margin: 0; padding-left: 16px; font-size: 0.8rem; }
.member li { margin: 2px 0; }
.member li i { font-style: normal; color: #9fd6ff; margin: 0 4px; }
.member li span { opacity: 0.85; }
.member li.locked { opacity: 0.5; }
.msg { margin: 6px 0 0; color: #ffe066; font-weight: bold; font-size: 0.85rem; }
.hint { margin: 6px 0 0; font-size: 0.74rem; opacity: 0.7; }
</style>
