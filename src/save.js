// 던전 RPG 저장: 자동 저장 칸 1개 + 직접 저장하는 슬롯 3개 (브라우저 localStorage).
// 저장되는 것은 마을 진행(코인·강화·임무·동료 등)이고, 던전·숲 안의 진행은 저장하지 않는다.
const AUTO_KEY = 'dungeon-rpg-save' // 예전 저장도 이 칸에 들어 있다
export const SLOT_COUNT = 3
export const SLOTS = ['auto', 1, 2, 3]

export function slotKey(slot) {
  return slot === 'auto' ? AUTO_KEY : `dungeon-rpg-save-${slot}`
}
export function slotLabel(slot) {
  return slot === 'auto' ? '자동 저장' : `슬롯 ${slot}`
}

export function readSave(slot = 'auto') {
  try {
    const raw = localStorage.getItem(slotKey(slot))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeSave(data, slot = 'auto') {
  try {
    localStorage.setItem(slotKey(slot), JSON.stringify({ ...data, savedAt: Date.now() }))
    return true
  } catch {
    return false
  }
}

// 저장이 하나라도 있나
export function hasSave() {
  return SLOTS.some((s) => !!readSave(s))
}

export function listSaves() {
  return SLOTS.map((slot) => ({ slot, label: slotLabel(slot), data: readSave(slot) }))
}

const PLACE = { town: '처음 마을', tavern: '선술집', village2: '단풍마을', forest: '숲길', dungeon: '던전' }
// 슬롯 목록에 보여 줄 한 줄 요약
export function saveSummary(d) {
  if (!d) return '비어 있음'
  const parts = []
  if (d.savedAt) {
    const t = new Date(d.savedAt)
    parts.push(`${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`)
  }
  if (d.place) parts.push(PLACE[d.place] || d.place)
  parts.push(`${d.coins ?? 0}코인`)
  if (d.bonusAttack) parts.push(`공격 +${d.bonusAttack}`)
  const team = [d.companionJoined && '루미에', d.fighterJoined && '세라'].filter(Boolean)
  parts.push(team.length ? `동료 ${team.join('·')}` : '혼자')
  if (d.questRewarded) parts.push('던전 임무 완료')
  else if (d.questDone) parts.push('던전 정복!')
  return parts.join(' · ')
}
