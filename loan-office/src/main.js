// 나니와 대부 사무소 — 오사카 뒷골목 대부업 경영 시뮬레이션 (오리지널 게임)
// 고객을 심사해 돈을 빌려주고, 이자를 받고, 연체를 처리해 순자산 목표를 달성하세요.
// 높은 이자는 큰 수익이지만 위법이고, 연체·평판·단속이라는 대가가 따릅니다.

const SAVE_KEY = 'naniwa-loan-save-v1'
const LEGAL_RATE = 5 // 합법 최고 이율 (10일 1턴 당 %)
const MAX_TURNS = 60
const TARGET = 12_000_000
const START_CASH = 3_000_000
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
  }
  dealQueue(s)
  addLog(s, '📣 나니와 대부 사무소 개업! 오늘부터 고객이 찾아옵니다.', 'y')
  return s
}
let S = null
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY) } catch { return false } }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)) } catch { /* noop */ } }
function load() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && d.loans) return d } catch { /* noop */ } return null }
function addLog(s, text, cls = '') { s.log.unshift({ t: s.turn, text, cls }); if (s.log.length > 80) s.log.pop() }
function dealQueue(s) {
  const n = 3 + Math.floor(s.rep / 35) + (Math.random() < 0.4 ? 1 : 0)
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
    addLog(S, `❌ ${c.name}: "이자가 너무 비싸요… 다른 데 가볼게요." (제시 ${rate}% > 감당 가능 ${c.maxRate}%)`, 'r')
    S.queue.shift(); save(); return render()
  }
  if (S.cash < amount) return toast('현금이 부족해요. 은행 탭에서 차입하세요')
  S.cash -= amount
  const illegal = rate > LEGAL_RATE
  S.loans.push({ id: c.id, name: c.name, emoji: c.emoji, job: c.job, principal: amount, rate, term, left: term, status: 'active', missed: 0, trueRisk: c.trueRisk, fraud: c.fraud, des: c.des, collateral: c.collateral, illegal, paid: 0 })
  S.stats.totalLoans++
  if (illegal) { S.stats.illegalLoans++; S.heat = clamp(S.heat + 3 + Math.round((rate - LEGAL_RATE) * 0.7), 0, 120) }
  addLog(S, `💴 ${c.name}에게 ${yen(amount)} 대출 (턴당 ${rate}% · ${term}턴${illegal ? ' · ⚠ 위법 이율' : ''})`, illegal ? 'y' : 'g')
  S.queue.shift(); S.amtSel = 0
  save(); render()
}
function reject() {
  const c = cur()
  if (!c) return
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
    if (Math.random() < base) {
      const back = Math.round(l.principal * l.rate / 100) * Math.max(1, l.missed)
      S.cash += back; l.paid += back; S.stats.interest += back
      l.status = 'active'; l.missed = 0
      addLog(S, `📞 ${l.name}: ${hard ? '강하게 독촉해' : '정중히 연락해'} 밀린 이자 ${yen(back)} 회수`, 'g')
      if (hard) { S.rep = clamp(S.rep - 2, 0, 100); S.heat = clamp(S.heat + 3, 0, 120); if (l.des > 0.6 && Math.random() < 0.5) { S.stats.ruined++; addLog(S, `   └ ${l.name}은(는) 생활이 무너졌다고 합니다…`, 'r') } }
    } else {
      l.missed++
      if (hard) { S.rep = clamp(S.rep - 3, 0, 100); S.heat = clamp(S.heat + 5, 0, 120) }
      if (hard && Math.random() < 0.15) { addLog(S, `💨 ${l.name}이(가) 잠적했습니다. ${yen(l.principal)} 손실`, 'r'); S.stats.losses += l.principal; closing() } else addLog(S, `📞 ${l.name}: 연락이 닿지 않거나 "조금만 더 시간을…" 이라고 합니다.`, 'y')
    }
  } else if (act === 'seize') {
    if (!l.collateral) return
    const v = Math.round(l.collateral.value * 0.8)
    S.cash += v
    const loss = Math.max(0, l.principal - v)
    S.stats.losses += loss
    if (l.des > 0.5) S.stats.ruined++
    S.rep = clamp(S.rep - 2, 0, 100)
    addLog(S, `📦 ${l.name}의 ${l.collateral.name}을(를) 압류해 ${yen(v)} 회수${loss ? ` (손실 ${yen(loss)})` : ''}`, 'y')
    closing()
  } else if (act === 'sell') {
    const v = Math.round(l.principal * rand(0.3, 0.5))
    S.cash += v; S.stats.losses += l.principal - v
    S.rep = clamp(S.rep - 1, 0, 100)
    addLog(S, `📄 ${l.name}의 채권을 ${yen(v)}에 매각 (손실 ${yen(l.principal - v)})`, 'y')
    closing()
  } else if (act === 'forgive') {
    S.stats.losses += l.principal; S.stats.kind++
    S.rep = clamp(S.rep + 4, 0, 100)
    addLog(S, `🕊️ ${l.name}의 빚 ${yen(l.principal)}을(를) 탕감했습니다. 소문이 좋게 납니다.`, 'g')
    closing()
  } else if (act === 'restructure') {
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
function toggleStaff(k) { S.hired[k] = !S.hired[k]; addLog(S, `${S.hired[k] ? '🧑‍💼 채용' : '👋 해고'}: ${STAFF[k].name}`, ''); save(); render() }
function borrow(n) { if (S.bank + n > BANK_LIMIT) return toast('은행 한도를 넘어요'); S.bank += n; S.cash += n; addLog(S, `🏦 은행에서 ${yen(n)} 차입`, ''); save(); render() }
function repay(n) { n = Math.min(n, S.bank, S.cash); if (n <= 0) return toast('갚을 돈이 없어요'); S.bank -= n; S.cash -= n; addLog(S, `🏦 은행 대출 ${yen(n)} 상환`, ''); save(); render() }

// ---------- 턴 진행 ----------
function nextTurn() {
  if (S.over) return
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
  // 종료 판정
  const nw = netWorth(S)
  S.turn++
  if (nw >= TARGET) return finish('win')
  if (nw <= 0 || (S.cash < -500_000)) return finish('bankrupt')
  if (S.turn > MAX_TURNS) return finish('time')
  dealQueue(S)
  save(); render()
}
function raid() {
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
  save(); render()
}
function toast(msg) { const t = document.getElementById('toast'); if (t) { t.textContent = msg; t.style.opacity = 1; clearTimeout(toast.tm); toast.tm = setTimeout(() => (t.style.opacity = 0), 1800) } }

// ---------- 화면 ----------
const app = document.getElementById('app')
const st = (l) => (l.status === 'active' ? '<span class="st-ok">정상</span>' : l.status === 'late' ? `<span class="st-late">연체 ${l.missed}회</span>` : '<span class="st-def">부실</span>')

function statusHTML() {
  const nw = netWorth(S)
  const bar = (v, c) => `<div class="bar"><i style="width:${clamp(v, 0, 100)}%;background:${c}"></i></div>`
  return `<div class="status">
    <div class="stat"><span>턴 (1턴 = 10일)</span><b>${Math.min(S.turn, MAX_TURNS)} / ${MAX_TURNS}</b>${bar((S.turn / MAX_TURNS) * 100, '#5aa0e0')}</div>
    <div class="stat"><span>보유 현금</span><b style="color:${S.cash < 0 ? '#ff7a6a' : '#f3ece4'}">${yen(S.cash)}</b>${S.bank ? `<span>은행 빚 ${yen(S.bank)}</span>` : ''}</div>
    <div class="stat"><span>순자산 → 목표 ${yen(TARGET)}</span><b>${yen(nw)}</b>${bar((nw / TARGET) * 100, '#e8b84a')}</div>
    <div class="stat"><span>평판 (고객 수 · 호감)</span><b>${Math.round(S.rep)}</b>${bar(S.rep, '#5fbf72')}</div>
    <div class="stat"><span>단속 위험 ${S.heat >= 70 ? '⚠' : ''}</span><b>${Math.round(S.heat)}</b>${bar(S.heat, S.heat >= 70 ? '#d4483a' : '#e8943a')}</div>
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
  const ill = S.stats.totalLoans ? Math.round((S.stats.illegalLoans / S.stats.totalLoans) * 100) : 0
  let title, emoji, text
  if (k === 'bankrupt') { title = '파산'; emoji = '💸'; text = '자금이 바닥나 사무소 문을 닫았습니다. 돈을 빌려주는 일은 받는 일만큼 위험합니다.' }
  else if (k === 'win') {
    if (ill >= 40 || S.stats.ruined >= 8) { title = '악덕 사채왕'; emoji = '🦈'; text = `목표 순자산을 달성했습니다. 하지만 위법 이율 ${ill}% · 삶이 무너진 고객 ${S.stats.ruined}명… 당신의 부는 누군가의 눈물 위에 서 있습니다.` }
    else if (S.stats.kind >= 4 && ill < 15) { title = '서민의 금융 파트너'; emoji = '🕊️'; text = '높은 이자 없이도 목표를 이뤘습니다. 어려운 이웃에게는 탕감으로 손을 내밀었죠. 오사카 뒷골목에서 가장 존경받는 금융업자입니다.' }
    else { title = '수완 좋은 금융업자'; emoji = '🏆'; text = '목표 순자산을 달성했습니다! 아슬아슬한 줄타기를 잘 해냈네요.' }
  } else { title = '기한 종료'; emoji = '⏳'; text = `60턴이 지났지만 목표(${yen(TARGET)})에는 닿지 못했습니다. 그래도 사무소는 살아남았어요.` }
  return `<div class="overlay"><div class="box"><div class="big">${emoji}</div><h2>${title}</h2><p>${text}</p>
    <div class="endstats"><span>최종 순자산</span><span>${yen(nw)}</span><span>받은 이자 총액</span><span>${yen(S.stats.interest)}</span><span>손실액</span><span>${yen(S.stats.losses)}</span><span>총 대출 건수</span><span>${S.stats.totalLoans}건</span><span>위법 이율 비율</span><span>${ill}%</span><span>탕감</span><span>${S.stats.kind}건</span><span>삶이 무너진 고객</span><span>${S.stats.ruined}명</span><span>단속 적발</span><span>${S.stats.raids}회</span></div>
    <button class="pri" data-act="restart">처음부터 다시</button></div></div>`
}
function titleHTML() {
  return `<div class="overlay"><div class="box"><div class="big">🏯💴</div><h2>나니와 대부 사무소</h2>
    <p>오사카 뒷골목, 작은 대부업 사무소를 이어받았습니다.<br>손님을 심사해 돈을 빌려주고, 이자를 받아 <b>순자산 ${yen(TARGET)}</b>을 만들어 보세요.<br>
    높은 이자는 달콤하지만 위법이고, 연체와 평판, 단속이 당신을 기다립니다.</p>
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
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (!b) return
  const a = b.dataset.act
  if (a === 'new') { S = newState(); started = true; save(); render() }
  else if (a === 'cont') { S = load() || newState(); started = true; render() }
  else if (a === 'restart') { S = newState(); save(); render() }
  else if (a === 'title') { started = false; render() }
  else if (!S || !started) return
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
render()
window.__loan = { get S() { return S }, newState, nextTurn, approve, start: () => { S = newState(); started = true; render() } }
