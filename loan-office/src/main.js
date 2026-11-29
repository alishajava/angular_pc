// 나니와 대부 사무소 — 오사카 뒷골목 대부업 이야기 + 경영 (오리지널 게임)
// 매 턴 만화 같은 사건(에피소드)이 벌어지고, 선택이 다음 화에 영향을 줍니다.
// 사이사이 창구에서 손님을 심사해 돈을 빌려주고 연체를 처리하는 경영 요소가 있습니다.
import { CAST, EPISODES, MINI } from './episodes.js'
import { initAudio, setMood, sfx, _debug } from './audio.js'

const SAVE_KEY = 'naniwa-loan-save-v2'
const LEGAL_RATE = 5 // 합법 최고 이율 (10일 1턴 당 %)
const MAX_TURNS = 40
const TARGET = 12_000_000
const START_CASH = 5_000_000
const BANK_LIMIT = 6_000_000
const BANK_RATE = 1.5 // 은행 차입 이율 (턴 당 %)
const INSPECT_COST = 5_000
const RENT = 20_000

const yen = (n) => `¥${Math.round(n).toLocaleString('ja-JP')}`
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const rand = (a, b) => a + Math.random() * (b - a)
const rint = (a, b) => Math.floor(rand(a, b + 1))
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ---------- 고객 데이터 ----------
const SURN = ['다나카', '스즈키', '사토', '야마다', '이토', '와타나베', '나카무라', '고바야시', '가토', '요시다', '하시모토', '마쓰모토']
const GIVEN = ['겐지', '다이스케', '마사루', '유미', '하나코', '신이치', '아키라', '료타', '에미', '도시오', '가즈오', '사치코']
const JOBS = [
  { job: '회사원', emoji: '👔', amt: [100, 500], risk: [0.03, 0.12], des: [0.1, 0.5], purposes: ['생활비가 모자라서요', '자동차 수리비가 급해서요', '결혼식 비용이 필요해서요', '이사 비용이에요'], col: 0.2 },
  { job: '가게 주인', emoji: '🍜', amt: [300, 1500], risk: [0.05, 0.2], des: [0.2, 0.7], purposes: ['가게 운영자금이에요', '재료비 결제일이 코앞이에요', '월세가 밀렸어요'], col: 0.4 },
  { job: '도박꾼', emoji: '🎰', amt: [100, 800], risk: [0.25, 0.55], des: [0.7, 1.0], purposes: ['경마에서 잃은 돈을 메워야 해요', '이번엔 파친코에서 꼭 따요', '도박 빚 돌려막기예요'], col: 0.1 },
  { job: '학생', emoji: '🎓', amt: [30, 200], risk: [0.1, 0.3], des: [0.3, 0.7], purposes: ['등록금이 모자라요', '월세가 밀렸어요', '교재비와 생활비요'], col: 0.02 },
  { job: '공장 노동자', emoji: '🏭', amt: [80, 400], risk: [0.06, 0.2], des: [0.3, 0.7], purposes: ['아이 병원비예요', '월급날까지만 버티면 돼요', '가전제품이 고장 났어요'], col: 0.1 },
  { job: '건설업 사장', emoji: '🏗️', amt: [500, 2500], risk: [0.08, 0.3], des: [0.3, 0.8], purposes: ['직원 월급을 먼저 줘야 해요', '자재비 결제가 막혔어요', '다음 달에 큰 공사 대금이 들어와요'], col: 0.5 },
  { job: '주부', emoji: '🧺', amt: [50, 300], risk: [0.05, 0.2], des: [0.3, 0.7], purposes: ['남편 몰래… 아이 학원비예요', '생활비 급전이에요'], col: 0.05 },
  { job: '프리랜서', emoji: '🎨', amt: [100, 700], risk: [0.1, 0.3], des: [0.2, 0.6], purposes: ['외주 대금이 아직 안 들어왔어요', '장비를 사야 해요'], col: 0.15 },
  { job: '퇴직한 어르신', emoji: '👴', amt: [50, 400], risk: [0.04, 0.15], des: [0.2, 0.6], purposes: ['손주 용돈이 필요해서요', '병원비예요'], col: 0.2 },
]
const COLLATERALS = [['중고 자동차', 0.8], ['금시계', 0.5], ['가게 권리금 문서', 1.2], ['오래된 땅 문서', 1.5], ['명품 가방', 0.4]]

function makeCustomer(state) {
  const j = pick(JOBS)
  const fraud = Math.random() < 0.06
  const trueRisk = fraud ? rand(0.8, 0.95) : rand(j.risk[0], j.risk[1])
  const des = rand(j.des[0], j.des[1])
  const amount = Math.round(rand(j.amt[0], j.amt[1]) / 10) * 10000
  const col = Math.random() < j.col ? pick(COLLATERALS) : null
  // 첫인상: 25% 는 실제와 다른 인상을 준다
  const tiers = ['안정적으로 보여요', '평범해 보여요', '불안해 보여요', '위험한 분위기예요']
  let tier = trueRisk < 0.07 ? 0 : trueRisk < 0.15 ? 1 : trueRisk < 0.3 ? 2 : 3
  if (Math.random() < 0.25) tier = clamp(tier + (Math.random() < 0.5 ? -1 : 1), 0, 3)
  return {
    id: ++state.seq,
    name: `${pick(SURN)} ${pick(GIVEN)}`, age: rint(20, 72), job: j.job, emoji: j.emoji, purpose: pick(j.purposes),
    amount, term: rint(3, 6), maxRate: Math.round((2.5 + des * 10 + rand(0, 3)) * 2) / 2, trueRisk, fraud, des,
    collateral: col ? { name: col[0], value: Math.round((amount * col[1]) / 10000) * 10000 } : null,
    hint: tiers[tier], inspected: null,
  }
}

// ---------- 상태 ----------
function newState() {
  const s = {
    turn: 1, cash: START_CASH, bank: 0, rep: 40, heat: 0, econ: 1, econLeft: 0, seq: 0, hired: { appraiser: false, collector: false, lawyer: false },
    queue: [], loans: [], log: [], stats: { interest: 0, losses: 0, ruined: 0, kind: 0, illegalLoans: 0, totalLoans: 0, raids: 0 },
    tab: 'ledger', over: null, rateSel: 4, amtSel: 0, termSel: 4,
    cons: 50, flags: {}, seen: [], scene: null,
  }
  dealQueue(s)
  addLog(s, '📣 나니와 대부 사무소 개업!', 'y')
  startScene(EPISODES[0], s)
  return s
}
let S = null
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY) } catch { return false } }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)) } catch { /* noop */ } }
function load() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && d.loans) return d } catch { /* noop */ } return null }
function addLog(s, text, cls = '') { s.log.unshift({ t: s.turn, text, cls }); if (s.log.length > 80) s.log.pop() }
function dealQueue(s) {
  const n = 2 + (s.rep >= 60 ? 1 : 0) + (Math.random() < 0.3 ? 1 : 0)
  s.queue = Array.from({ length: n }, () => makeCustomer(s))
  s.amtSel = 0
}

// ---------- 계산 ----------
const outstanding = (l) => l.principal
function netWorth(s) {
  let v = s.cash - s.bank
  for (const l of s.loans) v += l.status === 'active' ? l.principal * 0.95 : l.status === 'late' ? l.principal * 0.55 : l.principal * 0.25
  return Math.round(v)
}
function missProb(s, l) {
  if (l.fraud) return 0.97
  return clamp(l.trueRisk * (1 + 0.06 * Math.max(0, l.rate - 4)) * s.econ, 0.01, 0.92)
}
function cur() { return S.queue[0] || null }

// ---------- 행동: 고객 ----------
function inspect() {
  const c = cur()
  if (!c || c.inspected) return
  const free = S.hired.appraiser
  if (!free) { if (S.cash < INSPECT_COST) return toast('조사비가 부족해요'); S.cash -= INSPECT_COST }
  const est = clamp(c.trueRisk + rand(-0.025, 0.025), 0.01, 0.97)
  sfx.inspect()
  c.inspected = { pct: Math.round(est * 100), fraudFlag: c.fraud ? Math.random() < 0.7 : Math.random() < 0.04 }
  save(); render()
}
function approve() {
  const c = cur()
  if (!c) return
  const amount = S.amtSel || c.amount
  const rate = S.rateSel
  const term = S.termSel
  if (rate > c.maxRate) {
    sfx.reject()
    addLog(S, `❌ ${c.name}: "이자가 너무 비싸요… 다른 데 가볼게요." (제시 ${rate}% > 감당 가능 ${c.maxRate}%)`, 'r')
    S.queue.shift(); save(); return render()
  }
  if (S.cash < amount) return toast('현금이 부족해요. 은행 탭에서 차입하세요')
  S.cash -= amount
  sfx.stamp(); setTimeout(() => sfx.coins(5), 160)
  const illegal = rate > LEGAL_RATE
  S.loans.push({ id: c.id, name: c.name, emoji: c.emoji, job: c.job, principal: amount, rate, term, left: term, status: 'active', missed: 0, trueRisk: c.trueRisk, fraud: c.fraud, des: c.des, collateral: c.collateral, illegal, paid: 0 })
  S.stats.totalLoans++
  if (illegal) { sfx.warn() }
  if (illegal) { S.stats.illegalLoans++; S.heat = clamp(S.heat + 3 + Math.round((rate - LEGAL_RATE) * 0.7), 0, 120) }
  addLog(S, `💴 ${c.name}에게 ${yen(amount)} 대출 (턴당 ${rate}% · ${term}턴${illegal ? ' · ⚠ 위법 이율' : ''})`, illegal ? 'y' : 'g')
  S.queue.shift(); S.amtSel = 0
  save(); render()
}
function reject() {
  const c = cur()
  if (!c) return
  sfx.reject()
  addLog(S, `🚪 ${c.name}의 대출을 거절했습니다.`, '')
  if (c.des > 0.75 && Math.random() < 0.5) { S.rep = clamp(S.rep - 1, 0, 100) }
  S.queue.shift(); save(); render()
}

// ---------- 행동: 장부 ----------
function loanAct(id, act) {
  const l = S.loans.find((x) => x.id === id)
  if (!l) return
  const closing = () => { S.loans = S.loans.filter((x) => x !== l) }
  const coll = S.hired.collector ? 0.2 : 0
  if (act === 'soft' || act === 'hard') {
    const hard = act === 'hard'
    if (hard) { if (S.cash < 5000) return toast('비용이 부족해요'); S.cash -= 5000 }
    const base = (hard ? 0.6 : 0.35) * (l.status === 'default' ? 0.5 : 1) + coll
    sfx.ring()
    if (Math.random() < base) {
      sfx.coins(3)
      const back = Math.round(l.principal * l.rate / 100) * Math.max(1, l.missed)
      S.cash += back; l.paid += back; S.stats.interest += back
      l.status = 'active'; l.missed = 0
      addLog(S, `📞 ${l.name}: ${hard ? '강하게 독촉해' : '정중히 연락해'} 밀린 이자 ${yen(back)} 회수`, 'g')
      if (hard) { S.rep = clamp(S.rep - 2, 0, 100); S.heat = clamp(S.heat + 3, 0, 120); if (l.des > 0.6 && Math.random() < 0.5) { S.stats.ruined++; addLog(S, `   └ ${l.name}은(는) 생활이 무너졌다고 합니다…`, 'r') } }
    } else {
      sfx.bad()
      l.missed++
      if (hard) { S.rep = clamp(S.rep - 3, 0, 100); S.heat = clamp(S.heat + 5, 0, 120) }
      if (hard && Math.random() < 0.15) { addLog(S, `💨 ${l.name}이(가) 잠적했습니다. ${yen(l.principal)} 손실`, 'r'); S.stats.losses += l.principal; closing() } else addLog(S, `📞 ${l.name}: 연락이 닿지 않거나 "조금만 더 시간을…" 이라고 합니다.`, 'y')
    }
  } else if (act === 'seize') {
    if (!l.collateral) return
    sfx.thud()
    const v = Math.round(l.collateral.value * 0.8)
    S.cash += v
    const loss = Math.max(0, l.principal - v)
    S.stats.losses += loss
    if (l.des > 0.5) S.stats.ruined++
    S.rep = clamp(S.rep - 2, 0, 100)
    addLog(S, `📦 ${l.name}의 ${l.collateral.name}을(를) 압류해 ${yen(v)} 회수${loss ? ` (손실 ${yen(loss)})` : ''}`, 'y')
    closing()
  } else if (act === 'sell') {
    sfx.paper(); sfx.coin()
    const v = Math.round(l.principal * rand(0.3, 0.5))
    S.cash += v; S.stats.losses += l.principal - v
    S.rep = clamp(S.rep - 1, 0, 100)
    addLog(S, `📄 ${l.name}의 채권을 ${yen(v)}에 매각 (손실 ${yen(l.principal - v)})`, 'y')
    closing()
  } else if (act === 'forgive') {
    sfx.chime()
    S.stats.losses += l.principal; S.stats.kind++
    S.rep = clamp(S.rep + 4, 0, 100)
    addLog(S, `🕊️ ${l.name}의 빚 ${yen(l.principal)}을(를) 탕감했습니다. 소문이 좋게 납니다.`, 'g')
    closing()
  } else if (act === 'restructure') {
    sfx.shake()
    l.rate = Math.max(1, Math.round(l.rate / 2 * 2) / 2)
    l.illegal = l.rate > LEGAL_RATE
    l.left += 3; l.status = 'active'; l.missed = 0; l.trueRisk *= 0.75
    S.rep = clamp(S.rep + 1, 0, 100)
    addLog(S, `🤝 ${l.name}: 이율 ${l.rate}%로 낮추고 기간을 3턴 늘려 재조정`, 'g')
  }
  save(); render()
}

// ---------- 행동: 직원 · 은행 ----------
const STAFF = { appraiser: { name: '심사원', cost: 30000, desc: '모든 고객의 신용 조사가 무료가 됩니다.' }, collector: { name: '수금 담당', cost: 40000, desc: '독촉 성공률 +20%p.' }, lawyer: { name: '고문 변호사', cost: 50000, desc: '위법 이율의 단속 위험이 크게 줄고 벌금이 절반이 됩니다.' } }
function toggleStaff(k) { S.hired[k] = !S.hired[k]; S.hired[k] ? sfx.hire() : sfx.fire(); addLog(S, `${S.hired[k] ? '🧑‍💼 채용' : '👋 해고'}: ${STAFF[k].name}`, ''); save(); render() }
function borrow(n) { if (S.bank + n > BANK_LIMIT) return toast('은행 한도를 넘어요'); S.bank += n; S.cash += n; sfx.coins(4); addLog(S, `🏦 은행에서 ${yen(n)} 차입`, ''); save(); render() }
function repay(n) { n = Math.min(n, S.bank, S.cash); if (n <= 0) return toast('갚을 돈이 없어요'); S.bank -= n; S.cash -= n; sfx.coin(); addLog(S, `🏦 은행 대출 ${yen(n)} 상환`, ''); save(); render() }

// ---------- 턴 진행 ----------
function nextTurn() {
  if (S.over) return
  sfx.turn()
  const cash0 = S.cash
  addLog(S, `── ${S.turn}턴 마감 ──`, '')
  // 대출 처리
  for (const l of [...S.loans]) {
    if (l.status === 'default') continue
    const miss = Math.random() < missProb(S, l)
    if (miss) {
      l.missed++
      l.status = l.missed >= 3 ? 'default' : 'late'
      if (l.missed === 3) addLog(S, `⛔ ${l.name}의 대출이 부실채권이 되었습니다 (${yen(l.principal)})`, 'r')
      continue
    }
    if (l.status === 'late') l.status = 'active'
    l.missed = 0
    const interest = Math.round((l.principal * l.rate) / 100)
    S.cash += interest; l.paid += interest; S.stats.interest += interest
    l.left--
    if (l.left <= 0) {
      if (Math.random() < 1 - missProb(S, l) * 0.5) {
        S.cash += l.principal
        addLog(S, `✅ ${l.name} 원금 ${yen(l.principal)} 상환 완료 (누적 이자 ${yen(l.paid)})`, 'g')
        S.loans = S.loans.filter((x) => x !== l)
      } else { l.status = 'late'; l.missed = 1; l.left = 1; addLog(S, `⚠ ${l.name}: 만기에 원금을 못 갚았습니다.`, 'y') }
    }
  }
  // 비용
  const wages = Object.keys(S.hired).filter((k) => S.hired[k]).reduce((a, k) => a + STAFF[k].cost, 0)
  const bankInt = Math.round((S.bank * BANK_RATE) / 100)
  S.cash -= wages + bankInt + RENT
  addLog(S, `🧾 지출: 임대료 ${yen(RENT)}${wages ? ` · 인건비 ${yen(wages)}` : ''}${bankInt ? ` · 은행 이자 ${yen(bankInt)}` : ''}`, '')
  // 단속 게이지
  const illegalActive = S.loans.filter((l) => l.illegal).length
  S.heat = clamp(S.heat + illegalActive * 0.9 - 5, 0, 120)
  if (S.heat >= 100 || (S.heat >= 70 && Math.random() < (S.hired.lawyer ? 0.03 : 0.1))) raid()
  else if (S.heat >= 70) addLog(S, '👮 단속반이 사무소 주변을 맴돕니다. 위법 이율을 조심하세요.', 'y')
  // 경기
  if (S.econLeft > 0) { S.econLeft--; if (S.econLeft === 0) { S.econ = 1; addLog(S, '📰 경기가 평년 수준으로 돌아왔습니다.', '') } } else if (Math.random() < 0.12) {
    if (Math.random() < 0.5) { S.econ = 1.35; S.econLeft = 5; addLog(S, '📰 불황! 연체 위험이 커집니다 (5턴).', 'r') } else { S.econ = 0.75; S.econLeft = 5; addLog(S, '📰 호황! 연체가 줄어듭니다 (5턴).', 'g') }
  } else randomEvent()
  S.rep = clamp(S.rep + (S.stats.illegalLoans > S.stats.totalLoans * 0.5 ? -0.5 : 0.3), 0, 100)
  if (S.cash > cash0 + 5000) setTimeout(() => sfx.coins(5), 450)
  // 종료 판정
  const nw = netWorth(S)
  S.turn++
  if (nw <= 0 || (S.cash < -500_000)) return finish('bankrupt')
  if (S.stats.raids >= 3) return finish('arrest')
  if (S.turn > MAX_TURNS) return finish('story')
  dealQueue(S)
  startNextScene()
  save(); render(); showScene()
}
function raid() {
  sfx.siren()
  const fine = Math.round(Math.max(0, S.cash) * (S.hired.lawyer ? 0.15 : 0.3))
  S.cash -= fine; S.heat = 40; S.rep = clamp(S.rep - 15, 0, 100); S.stats.raids++
  for (const l of S.loans) if (l.illegal) { l.rate = LEGAL_RATE; l.illegal = false }
  addLog(S, `🚨 단속 적발! 벌금 ${yen(fine)}. 위법 약정은 모두 법정 이율(${LEGAL_RATE}%)로 무효 처리되었습니다.`, 'r')
}
function randomEvent() {
  const r = Math.random()
  if (r < 0.1) { const v = rint(2, 8) * 10000; S.cash += v; addLog(S, `🍀 우연히 오래된 채권에서 ${yen(v)}이 입금되었습니다.`, 'g') }
  else if (r < 0.18) { const v = rint(2, 6) * 10000; S.cash -= v; addLog(S, `🔧 사무소 에어컨이 고장 나 수리비 ${yen(v)}.`, 'r') }
  else if (r < 0.24) { S.rep = clamp(S.rep + 3, 0, 100); addLog(S, '📰 지역 신문에 "믿을 수 있는 동네 금융"으로 소개되었습니다.', 'g') }
  else if (r < 0.3 && S.loans.some((l) => l.status === 'active')) {
    const l = pick(S.loans.filter((x) => x.status === 'active'))
    addLog(S, `🧾 ${l.name}이(가) 갑자기 큰돈이 생겼다며 이번 턴 이자를 두 배로 냈습니다.`, 'g')
    const extra = Math.round((l.principal * l.rate) / 100); S.cash += extra; l.paid += extra; S.stats.interest += extra
  }
}
function finish(kind) {
  S.over = kind
  if (kind === 'story' && netWorth(S) >= TARGET) sfx.win(); else if (kind === 'story') sfx.shake(); else sfx.lose()
  save(); render()
}
function toast(msg) {
  let t = document.getElementById('toastG')
  if (!t) { t = document.createElement('div'); t.id = 'toastG'; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#000d;color:#fff;padding:9px 18px;border-radius:99px;z-index:50;transition:opacity .25s;pointer-events:none;font-size:0.95rem;max-width:92vw;text-align:center'; document.body.appendChild(t) }
  if (/부족|넘어요|갚을/.test(msg)) sfx.warn()
  t.textContent = msg; t.style.opacity = 1; clearTimeout(toast.tm); toast.tm = setTimeout(() => (t.style.opacity = 0), 2600)
}

// ---------- 이야기 엔진 ----------
function applyFx(fx) {
  if (!fx) return []
  const out = []
  const sgn = (n) => (n > 0 ? '+' : '')
  if (fx.cash) { S.cash += fx.cash; out.push(`💴 ${fx.cash > 0 ? '+' : '-'}${yen(Math.abs(fx.cash))}`) }
  if (fx.debt) S.bank += fx.debt
  if (fx.rep) { S.rep = clamp(S.rep + fx.rep, 0, 100); out.push(`평판 ${sgn(fx.rep)}${fx.rep}`) }
  if (fx.heat) { S.heat = clamp(S.heat + fx.heat, 0, 120); out.push(`단속 ${sgn(fx.heat)}${fx.heat}`) }
  if (fx.cons) { S.cons = clamp(S.cons + fx.cons, 0, 100); out.push(`양심 ${sgn(fx.cons)}${fx.cons}`) }
  if (fx.flags) for (const [k, v] of Object.entries(fx.flags)) S.flags[k] = typeof v === 'number' && typeof S.flags[k] === 'number' ? S.flags[k] + v : v
  if (fx.log) addLog(S, fx.log, fx.cons < 0 ? 'y' : fx.cons > 0 ? 'g' : '')
  return out
}
function findScene(id) { return EPISODES.find((e) => e.id === id) || MINI.find((e) => e.id === id) }
function startScene(ep, st = S) {
  st.scene = { ep: ep.id, node: ep.start }
  if (!st.seen.includes(ep.id)) st.seen.push(ep.id)
  sfx.scene()
  addLog(st, `🎬 ${ep.title}`, 'y')
}
function startNextScene() {
  const ep = EPISODES.find((e) => e.at === S.turn && !S.seen.includes(e.id))
  if (ep) return startScene(ep)
  if (S.turn < MAX_TURNS - 1 && Math.random() < 0.35) {
    const left = MINI.filter((e) => !S.seen.includes(e.id))
    if (left.length) startScene(pick(left))
  }
}
function curNode() {
  if (!S || !S.scene) return null
  const ep = findScene(S.scene.ep)
  return { ep, node: ep.nodes[S.scene.node] }
}
let typing = null
const whoOf = (w) => (typeof w === 'string' ? CAST[w] : w)
function showScene() {
  let host = document.getElementById('vn')
  const cn = started && !(S && S.over) ? curNode() : null
  if (!cn) { if (host) host.remove(); clearInterval(typing); typing = null; return }
  const { ep, node } = cn
  const who = whoOf(node.who)
  if (!host) { host = document.createElement('div'); host.id = 'vn'; document.body.appendChild(host) }
  host.innerHTML = `<div class="vn"><div class="vn-bg">${ep.bg}</div><div class="vn-title">${ep.title}</div>
    <div class="vn-stage">${who.emoji ? `<div class="vn-portrait">${who.emoji}</div>` : ''}</div>
    <div class="vn-box" data-act="vn-next"><div class="vn-name">${who.name || '　'}</div><div class="vn-text" id="vnText"></div><div class="vn-hint" id="vnHint"></div><div class="vn-choices" id="vnChoices"></div></div></div>`
  const text = typeof node.text === 'function' ? node.text(S) : node.text
  const el = document.getElementById('vnText')
  let i = 0
  clearInterval(typing)
  const done = () => {
    clearInterval(typing)
    typing = null
    el.textContent = text
    if (node.choices) document.getElementById('vnChoices').innerHTML = node.choices.map((c, k) => `<button data-act="vn-choice" data-k="${k}">${k + 1}. ${c.t}</button>`).join('')
    else document.getElementById('vnHint').textContent = node.end ? '▶ 클릭 / Enter — 이 화를 마무리' : '▶ 클릭 / Enter'
  }
  host.finishText = done
  typing = setInterval(() => { i += 2; if (i >= text.length) done(); else { el.textContent = text.slice(0, i); if ((i / 2) % 2 === 0 && text[i] !== ' ') sfx.type() } }, 24)
}
function sceneNext() {
  const cn = curNode()
  if (!cn) return
  if (typing) return document.getElementById('vn').finishText()
  if (cn.node.choices) return
  sfx.page()
  advanceTo(cn.node, null)
}
function advanceTo(node, choice) {
  const effects = []
  if (choice && choice.fx) effects.push(...applyFx(choice.fx))
  if (!choice && node.fx) effects.push(...applyFx(node.fx))
  let nxt = choice ? choice.next : node.next
  if (typeof nxt === 'function') nxt = nxt(S)
  if (effects.length) toast(effects.join('  ·  '))
  if (!nxt) {
    S.scene = null
    save(); render(); showScene()
    if (netWorth(S) <= 0 || S.cash < -500_000) finish('bankrupt')
    return
  }
  S.scene.node = nxt
  save(); showScene()
}
function sceneChoice(k) {
  const cn = curNode()
  if (!cn || typing) return
  const c = cn.node.choices[k]
  if (c) { sfx.choose(); advanceTo(cn.node, c) }
}

// 키보드: Enter/Space로 대사 넘기기, 선택지는 숫자 키(1~9)
document.addEventListener('keydown', (e) => {
  if (!document.getElementById('vn') || e.repeat) return
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    sceneNext()
  } else if (/^[1-9]$/.test(e.key)) {
    sceneChoice(Number(e.key) - 1)
  }
})

// ---------- 화면 ----------
const app = document.getElementById('app')
const st = (l) => (l.status === 'active' ? '<span class="st-ok">정상</span>' : l.status === 'late' ? `<span class="st-late">연체 ${l.missed}회</span>` : '<span class="st-def">부실</span>')

function statusHTML() {
  const nw = netWorth(S)
  const bar = (v, c) => `<div class="bar"><i style="width:${clamp(v, 0, 100)}%;background:${c}"></i></div>`
  return `<div class="status">
    <div class="stat"><span>턴 (1턴 = 10일)</span><b>${Math.min(S.turn, MAX_TURNS)} / ${MAX_TURNS}</b>${bar((S.turn / MAX_TURNS) * 100, '#5aa0e0')}</div>
    <div class="stat"><span>보유 현금</span><b style="color:${S.cash < 0 ? '#ff7a6a' : '#f3ece4'}">${yen(S.cash)}</b>${S.bank ? `<span>은행 빚 ${yen(S.bank)}</span>` : ''}</div>
    <div class="stat"><span>순자산</span><b>${yen(nw)}</b>${bar((nw / 12_000_000) * 100, '#e8b84a')}</div>
    <div class="stat"><span>평판 (고객 수 · 호감)</span><b>${Math.round(S.rep)}</b>${bar(S.rep, '#5fbf72')}</div>
    <div class="stat"><span>단속 위험 ${S.heat >= 70 ? '⚠' : ''}</span><b>${Math.round(S.heat)}</b>${bar(S.heat, S.heat >= 70 ? '#d4483a' : '#e8943a')}</div>
    <div class="stat"><span>양심 (이야기에 영향)</span><b>${Math.round(S.cons)}</b>${bar(S.cons, '#9a7ae8')}</div>
    <div class="stat"><span>경기</span><b>${S.econ > 1 ? '📉 불황' : S.econ < 1 ? '📈 호황' : '보통'}</b></div>
  </div>`
}
function customerHTML() {
  const c = cur()
  if (!c) return `<div class="card"><h2>🏢 창구</h2><p>오늘 찾아온 손님은 모두 상대했습니다. <b>턴 넘기기</b>로 10일을 보내세요.</p></div>`
  if (!S.amtSel || S.amtSel > c.amount) S.amtSel = c.amount
  const ins = c.inspected
  const tags = [`<span class="tag">${c.age}세 · ${c.job}</span>`, `<span class="tag">첫인상: ${c.hint}</span>`]
  if (c.collateral) tags.push(`<span class="tag good">담보: ${c.collateral.name} (${yen(c.collateral.value)})</span>`)
  else tags.push('<span class="tag">담보 없음</span>')
  tags.push(`<span class="tag">희망 기간 ${c.term}턴</span>`)
  if (ins) tags.push(`<span class="tag ${ins.pct >= 25 ? 'warn' : 'good'}">조사: 턴당 연체 확률 약 ${ins.pct}%</span>`)
  if (ins && ins.fraudFlag) tags.push('<span class="tag warn">⚠ 서류 위조 의심</span>')
  return `<div class="card"><h2>🏢 창구 (${S.queue.length}명 대기)</h2>
    <div class="cust"><div class="avatar">${c.emoji}</div><div><h3>${c.name}</h3><div>${tags.join('')}</div></div></div>
    <div class="quote">"${c.purpose} <b>${yen(c.amount)}</b>만 빌려주실 수 없을까요?"</div>
    <div class="row"><label>빌려줄 금액</label><input type="range" id="amt" min="10000" max="${c.amount}" step="10000" value="${S.amtSel}"><output id="amtO">${yen(S.amtSel)}</output></div>
    <div class="row"><label>이율 (턴당)</label><input type="range" id="rate" min="1" max="30" step="0.5" value="${S.rateSel}"><output id="rateO">${S.rateSel}%</output></div>
    <div class="row"><label>기간</label><input type="range" id="term" min="2" max="8" step="1" value="${S.termSel}"><output id="termO">${S.termSel}턴</output></div>
    <div class="calc" id="calc"></div>
    <div class="actions">
      <button class="ok pri" data-act="approve">💴 대출 실행</button>
      <button data-act="inspect" ${ins ? 'disabled' : ''}>🔍 신용 조사 ${S.hired.appraiser ? '(무료)' : `(${yen(INSPECT_COST)})`}</button>
      <button class="dan" data-act="reject">🚪 거절</button>
    </div></div>`
}
function calcHTML() {
  const c = cur()
  if (!c) return ''
  const P = S.amtSel
  const rate = S.rateSel
  const term = S.termSel
  const legal = rate <= LEGAL_RATE
  const gross = Math.round((P * rate * term) / 100)
  const risk = c.inspected ? c.inspected.pct / 100 : null
  const lossEst = risk === null ? null : Math.round(P * (1 - Math.pow(1 - clamp(risk * (1 + 0.06 * Math.max(0, rate - 4)) * S.econ, 0, 1), term + 1)) * 0.7)
  const tooHigh = rate > c.maxRate
  return `${legal ? '<span class="good">✔ 합법 이율</span>' : `<span class="bad">⚠ 위법 이율 (법정 ${LEGAL_RATE}% 초과) — 단속 위험 상승</span>`}<br>
    만기까지 받을 이자 <b>${yen(gross)}</b> (턴당 ${yen(Math.round((P * rate) / 100))})<br>
    ${lossEst === null ? '연체 위험은 <b>신용 조사</b>를 해야 알 수 있어요.' : `예상 손실 약 <b class="${lossEst > gross ? 'bad' : ''}">${yen(lossEst)}</b> ${lossEst > gross ? '(이자보다 큼!)' : ''}`}<br>
    ${tooHigh ? '<span class="bad">이 손님은 이 이자를 감당하지 못해 떠날 것 같아요.</span>' : '<span class="good">손님이 받아들일 수 있는 이율이에요.</span>'}`
}
function ledgerHTML() {
  if (!S.loans.length) return '<p class="note">아직 나간 대출이 없어요. 창구에서 손님을 받아 보세요.</p>'
  const order = { default: 0, late: 1, active: 2 }
  const rows = [...S.loans].sort((a, b) => order[a.status] - order[b.status]).map((l) => {
    const btns = []
    if (l.status !== 'active') {
      btns.push(`<button class="mini" data-act="loan" data-id="${l.id}" data-a="soft">정중히 독촉</button>`)
      btns.push(`<button class="mini dan" data-act="loan" data-id="${l.id}" data-a="hard">강한 독촉(¥5,000)</button>`)
      if (l.collateral) btns.push(`<button class="mini" data-act="loan" data-id="${l.id}" data-a="seize">담보 압류</button>`)
      btns.push(`<button class="mini" data-act="loan" data-id="${l.id}" data-a="restructure">재조정</button>`)
      btns.push(`<button class="mini" data-act="loan" data-id="${l.id}" data-a="sell">채권 매각</button>`)
      btns.push(`<button class="mini ok" data-act="loan" data-id="${l.id}" data-a="forgive">탕감</button>`)
    }
    return `<tr><td>${l.emoji} ${l.name}<br><small class="st-late">${l.job}</small></td><td>${yen(l.principal)}<br><small>${l.rate}%${l.illegal ? ' ⚠' : ''} · ${l.left}턴</small></td><td>${st(l)}${btns.length ? '<br>' + btns.join('') : ''}</td></tr>`
  }).join('')
  return `<table><tr><th>고객</th><th>원금 / 이율</th><th>상태 · 조치</th></tr>${rows}</table>`
}
function staffHTML() {
  return Object.entries(STAFF).map(([k, v]) => `<div class="emp"><div><b>${v.name}</b> · ${yen(v.cost)}/턴<small>${v.desc}</small></div><button data-act="staff" data-k="${k}" class="${S.hired[k] ? 'dan' : 'ok'}">${S.hired[k] ? '해고' : '채용'}</button></div>`).join('')
}
function bankHTML() {
  return `<p>한도 ${yen(BANK_LIMIT)} · 이자 턴당 ${BANK_RATE}% · 현재 빚 <b>${yen(S.bank)}</b></p>
    <div class="actions"><button data-act="borrow" data-n="500000">+ ${yen(500000)} 차입</button><button data-act="borrow" data-n="1000000">+ ${yen(1000000)} 차입</button><button data-act="repay" data-n="500000">− ${yen(500000)} 상환</button><button data-act="repay" data-n="99999999">전액 상환</button></div>
    <p class="note">현금이 부족하면 대출을 실행할 수 없어요. 빚으로 판을 키울 수도 있지만, 은행 이자를 꼭 감안하세요.</p>`
}
function sideHTML() {
  const tabs = [['ledger', `📒 장부 (${S.loans.length})`], ['staff', '🧑‍💼 직원'], ['bank', '🏦 은행']]
  const body = S.tab === 'ledger' ? ledgerHTML() : S.tab === 'staff' ? staffHTML() : bankHTML()
  return `<div class="card"><div class="tabs">${tabs.map(([k, n]) => `<button data-act="tab" data-k="${k}" class="${S.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}</div>`
}
function logHTML() {
  return `<div class="card" style="margin-top:14px"><h2>📓 사무소 일지</h2><div class="log">${S.log.map((e) => `<div class="${e.cls}">[${e.t}턴] ${e.text}</div>`).join('')}</div></div>`
}
function endHTML() {
  const k = S.over
  const nw = netWorth(S)
  const F = S.flags
  const ill = S.stats.totalLoans ? Math.round((S.stats.illegalLoans / S.stats.totalLoans) * 100) : 0
  let title, emoji, text
  if (k === 'bankrupt') { title = '폐업'; emoji = '💸'; text = '자금이 바닥나 사무소 셔터가 내려갔습니다. 간판은 곧 다른 가게로 바뀌었고, 골목은 아무 일 없다는 듯 흘러갑니다.' }
  else if (k === 'arrest') { title = '구속'; emoji = '🚔'; text = '세 번째 단속에서 마쓰나가 형사가 영장을 들고 왔습니다. 사무소 문에는 노란 테이프가 붙었습니다. 뒷골목의 끝은 대개 이렇습니다.' }
  else if (F.finale === 'evil' || S.cons < 25) { title = nw > 5_000_000 ? '악덕 사채왕' : '몰락한 고리대금업자'; emoji = '🦈'; text = `재개발 부지엔 높은 건물이 올라갔지만, 사무소는 텅 비었습니다. 하나도, 구로다도 떠났습니다. 통장엔 돈이 있어도 이 골목 누구도 사장님과 눈을 마주치지 않습니다. (양심 ${Math.round(S.cons)})` }
  else if (S.cons >= 65 && S.rep >= 55) { title = '골목의 신뢰 금융'; emoji = '🕊️'; text = `간판 위에 새 글씨가 올라갔습니다. "나니와 신용 상담소". 하나는 정식 직원이 되었고, 구로다는 투덜대면서도 매일 출근합니다. 이 골목에서 가장 오래, 가장 많이 사랑받는 금융업자가 되었습니다. (양심 ${Math.round(S.cons)})` }
  else { title = '살아남은 사장'; emoji = '🏮'; text = '좋은 일도, 후회할 일도 있었던 마흔 번의 열흘. 사무소는 오늘도 불을 켜고 있습니다. 내일의 손님을 기다리면서.' }
  const epi = []
  const E = {
    ramen_end: { good: '🍜 고토 라멘은 지금도 줄이 늘어서요. 부부는 사장님 자리를 늘 비워 둡니다.', seized: '🍜 고토 라멘 자리에는 편의점이 들어섰습니다.', restructured: '🍜 고토 부부는 다시 국물 맛을 찾았습니다.', forgiven: '🍜 가게 앞에는 사장님 이름이 적힌 작은 의자가 있습니다.', closed: '🍜 고토 라멘의 셔터는 끝내 올라가지 않았습니다.' },
    miyu: { free: '🎓 미유는 졸업 후 첫 월급봉투를 들고 가장 먼저 사무소를 찾아왔습니다.', fair: '🎓 미유는 매달 꼬박꼬박 갚고 무사히 졸업했습니다.', refused: '🎓 미유는 휴학했다는 소문입니다. 하나는 가끔 그 이름을 입에 올립니다.' },
    yamada_end: { reform: '🐎 야마다는 상담소 자원봉사자가 되었습니다.', paid: '🐎 야마다는 빚을 갚고 사라졌습니다. 어딘가에서 또 경마장을 찾고 있겠죠.', ruined: '🐎 야마다의 이름은 장부에 붉은 글씨로 남아 있습니다.', gone: '🐎 야마다의 소식은 끊겼습니다.' },
    kuroda: { loyal: '🕶️ 구로다는 끝까지 곁을 지켰습니다.', left: '🕶️ 구로다는 이와사키 밑에서 잘 풀리지 못했다고 합니다.', bitter: '🕶️ 구로다는 계약 기간이 끝나자마자 말없이 떠났습니다.' },
    iw_end: { betrayed: '🦊 이와사키는 위조 채권으로 사장님 금고를 비우고 종적을 감췄습니다.', dodged: '🦊 이와사키는 다른 도시에서 같은 수법으로 또 누군가를 노린다는 소문입니다.', caught: '🦊 이와사키는 재판을 받고 있습니다.', fought: '🦊 이와사키는 어느 순간 골목에서 사라졌습니다.' },
    sato: { helped: '📜 사토 부부는 아이를 낳았고, 아이 이름에 사장님 글자를 한 자 넣었습니다.', hunt: '📜 사토는 직장에서 계속 일하고 있습니다.', refused: '📜 사토의 소식은 듣지 못했습니다.' },
    kaneda: { saved: '🏭 가네다의 공장은 직원 열두 명과 함께 다시 가동 중입니다.', policy: '📄 보험 증서 건은 끝내 사무소의 가장 어두운 기록으로 남았습니다.', refused: '🏭 가네다의 공장 셔터는 다시 올라가지 않았습니다.' },
    bill: { checked: '🧾 위조 어음을 간파한 일은 골목의 전설이 되었습니다.', bought: '🧾 호리의 위조 어음 사건은 두고두고 사무소의 쓴 교훈입니다.', declined: '🧾 호리는 다른 사무소에 어음을 팔았다고 합니다.' },
    matsu: { lawyer: '🕵️ 마쓰나가 형사는 이후에도 가끔 사무소 앞을 지나갑니다.', bribe: '🕵️ 마쓰나가 형사는 그날의 봉투를 끝내 잊지 않았습니다.', honest: '🕵️ 마쓰나가 형사는 사무소의 가장 든든한 우군이 되었습니다.', friend: '🕵️ 마쓰나가 형사는 정직한 업자로 사무소를 기억합니다.' },
  }
  for (const [key, map] of Object.entries(E)) if (F[key] && map[F[key]]) epi.push(map[F[key]])
  if (F.ramen_end && E.ramen_end[F.ramen_end]) { /* 중복 방지 */ }
  return `<div class="overlay"><div class="box" style="max-height:92vh;overflow:auto"><div class="big">${emoji}</div><h2>${title}</h2><p>${text}</p>
    <div class="epi">${epi.map((e) => `<div>${e}</div>`).join('')}</div>
    <div class="endstats"><span>최종 순자산</span><span>${yen(nw)}</span><span>받은 이자 총액</span><span>${yen(S.stats.interest)}</span><span>양심 / 평판</span><span>${Math.round(S.cons)} / ${Math.round(S.rep)}</span><span>위법 이율 비율</span><span>${ill}%</span><span>탕감</span><span>${S.stats.kind}건</span><span>단속 적발</span><span>${S.stats.raids}회</span></div>
    <button class="pri" data-act="restart">처음부터 다시 (다른 선택으로)</button></div></div>`
}
function titleHTML() {
  return `<div class="overlay"><div class="box"><div class="big">🏯💴</div><h2>나니와 대부 사무소</h2>
    <p>오사카 뒷골목, 작은 대부업 사무소를 이어받았습니다.<br>찾아오는 사람마다 사연이 있고, 선택마다 <b>다음 화</b>가 달라집니다.<br>
    라멘집 부부, 연대보증의 덫, 위조 어음, 여우 같은 경쟁업자, 그리고 마지막 거래까지 — 열세 개의 사건이 기다립니다.</p>
    <div class="actions" style="justify-content:center"><button class="pri" data-act="new">새로 시작</button>${hasSave() ? '<button data-act="cont">이어하기</button>' : ''}</div>
    <p class="note">이 게임은 오리지널 경영 시뮬레이션입니다. 실제 고금리 대부는 법으로 금지·제한되어 있고, 현실에서는 큰 피해를 낳습니다.<br>법정 이율은 이 게임에서 턴(10일)당 ${LEGAL_RATE}% 입니다.</p></div></div>`
}

let started = false
function render() {
  if (!started) { app.innerHTML = titleHTML(); return }
  app.innerHTML = `<h1>🏯 나니와 대부 사무소<small>1턴 = 10일 · 법정 이율 턴당 ${LEGAL_RATE}%</small></h1>${statusHTML()}
    <div class="grid"><div>${customerHTML()}</div><div>${sideHTML()}</div></div>
    <div class="actions" style="margin:14px 0 0"><button class="pri" data-act="next">⏭ 턴 넘기기 (10일 경과)${S.queue.length ? ` — 대기 ${S.queue.length}명 돌려보냄` : ''}</button><button data-act="title">타이틀</button></div>
    ${logHTML()}<div id="toast" style="position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#000c;padding:8px 16px;border-radius:99px;opacity:0;transition:opacity .2s"></div>${S.over ? endHTML() : ''}`
  updateCalc()
}
function updateCalc() { const el = document.getElementById('calc'); if (el) el.innerHTML = calcHTML() }

app.addEventListener('input', (e) => {
  const id = e.target.id
  if (!S) return
  if (id === 'amt') { S.amtSel = +e.target.value; document.getElementById('amtO').textContent = yen(S.amtSel) }
  if (id === 'rate') { S.rateSel = +e.target.value; document.getElementById('rateO').textContent = `${S.rateSel}%` }
  if (id === 'term') { S.termSel = +e.target.value; document.getElementById('termO').textContent = `${S.termSel}턴` }
  updateCalc()
})
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (!b) return
  const a = b.dataset.act
  if (['new', 'cont', 'restart', 'title', 'tab'].includes(a)) sfx.click()
  if (a === 'new') { S = newState(); started = true; save(); render(); showScene() }
  else if (a === 'cont') { S = load() || newState(); started = true; render(); showScene() }
  else if (a === 'restart') { S = newState(); save(); render(); showScene() }
  else if (a === 'title') { started = false; render(); showScene() }
  else if (!S || !started) return
  else if (a === 'vn-next') sceneNext()
  else if (a === 'vn-choice') sceneChoice(+b.dataset.k)
  else if (a === 'approve') approve()
  else if (a === 'reject') reject()
  else if (a === 'inspect') inspect()
  else if (a === 'next') nextTurn()
  else if (a === 'tab') { S.tab = b.dataset.k; render() }
  else if (a === 'loan') loanAct(+b.dataset.id, b.dataset.a)
  else if (a === 'staff') toggleStaff(b.dataset.k)
  else if (a === 'borrow') borrow(+b.dataset.n)
  else if (a === 'repay') repay(+b.dataset.n)
})
// ---------- 배경음악 분위기 ----------
function updateMusic() {
  let mood = 'story'
  if (started && S && !S.over) mood = document.getElementById('vn') ? 'story' : S.heat >= 70 ? 'tense' : 'office'
  else if (started && S && S.over) mood = S.over === 'story' && netWorth(S) >= TARGET ? 'office' : 'story'
  setMood(mood)
}
const _render = render
render = function () { _render(); updateMusic() }
const _showScene = showScene
showScene = function () { _showScene(); updateMusic() }
initAudio()
render()
window.__loan_audio = _debug
window.__loan = { get S() { return S }, newState, nextTurn, approve, start: () => { S = newState(); started = true; render() } }
