// 레이서 육성 로직 (화면과 분리: DOM 없이 Node 에서 봇으로 검증할 수 있다)
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const rint = (a, b) => Math.floor(rnd(a, b + 1))

export const STAT_KEYS = ['reflex', 'focus', 'stamina', 'skill', 'tech', 'courage', 'fame']
export const STAT_NAME = { reflex: '반응속도', focus: '집중력', stamina: '체력', skill: '운전기술', tech: '정비지식', courage: '담력', fame: '인지도' }
export const STAT_ICON = { reflex: '⚡', focus: '🎯', stamina: '💪', skill: '🏎️', tech: '🔧', courage: '🔥', fame: '⭐' }
export const STAT_DESC = {
  reflex: '출발 직후 부스터를 더 얻어요',
  focus: '충돌 피해가 줄어요',
  stamina: '레이스 후반에 덜 지쳐요',
  skill: '코너에서 더 잘 버텨요(그립)',
  tech: '차의 성능을 더 끌어내요(출력)',
  courage: '슬립스트림·부스터 충전이 좋아져요',
  fame: '후원금이 늘고, 아깝게 떨어져도 후원사가 밀어줘요',
}

export const DIFFS = [
  { name: '쉬움', ai: 0.9, need: 1, desc: '라이벌이 덜 공격적이고 진급 기준이 한 계단 낮아요.' },
  { name: '보통', ai: 1.0, need: 0, desc: '표준 난이도.' },
  { name: '어려움', ai: 1.07, need: 0, desc: '라이벌이 빨라요.' },
]

// ---------- 단계 ----------
// cls: 차량 등급에 따른 시간 배율(작을수록 느린 카트), disp: 속도계 표시 배율
export const STAGES = [
  { id: 'kart', name: '주니어 카트', cls: 0.62, disp: 0.42, age: 9, prep: 5, laps: 3, need: 4, sf: 1.0, base: 0.5, track: 3, team: 4, car: 'kart', place: '동네 카트장', goal: '카트 선수권 4위 이내' },
  { id: 'f5', name: 'F5', cls: 0.7, disp: 0.55, age: 13, prep: 4, laps: 3, need: 4, sf: 1.3, base: 0.57, track: 4, team: 2, car: 'f', place: '지역 서킷', goal: 'F5 시즌 최종전 4위 이내' },
  { id: 'f4', name: 'F4', cls: 0.78, disp: 0.66, age: 15, prep: 4, laps: 3, need: 3, sf: 1.7, base: 0.64, track: 5, team: 3, car: 'f', place: '전국 서킷', goal: 'F4 시즌 최종전 3위 이내' },
  { id: 'f3', name: 'F3', cls: 0.85, disp: 0.78, age: 17, prep: 4, laps: 3, need: 3, sf: 2.1, base: 0.71, track: 1, team: 1, car: 'f', place: '유럽 서킷', goal: 'F3 시즌 최종전 3위 이내' },
  { id: 'f2', name: 'F2', cls: 0.93, disp: 0.9, age: 19, prep: 4, laps: 3, need: 2, sf: 2.6, base: 0.78, track: 0, team: 5, car: 'f', place: '그랑프리 서킷', goal: 'F2 시즌 최종전 2위 이내' },
  { id: 'f1a', name: 'F1 — 신인 시즌', cls: 1.0, disp: 1.0, age: 21, prep: 3, laps: 3, need: 5, sf: 3.2, base: 0.84, track: 2, team: 0, car: 'f', place: 'F1 그랑프리', goal: '신인 시즌 5위 이내' },
  { id: 'f1b', name: 'F1 — 2년 차', cls: 1.0, disp: 1.0, age: 22, prep: 3, laps: 3, need: 3, sf: 3.6, base: 0.88, track: 1, team: 0, car: 'f', place: 'F1 그랑프리', goal: '시즌 3위 이내(포디움)' },
  { id: 'f1c', name: 'F1 — 챔피언 시즌', cls: 1.0, disp: 1.0, age: 23, prep: 3, laps: 4, need: 1, sf: 4.0, base: 0.92, track: 0, team: 0, car: 'f', place: 'F1 월드 챔피언십 최종전', goal: '우승! 월드 챔피언' },
]
export const FINAL_STAGE = STAGES.length - 1

// 라이벌 (단계마다 이름이 바뀌고, 주인공의 평생 라이벌은 마지막까지 같이 올라온다)
export const RIVAL_NAMES = ['KAI', 'MAX', 'LEO', 'NOA', 'ZEN', 'RIO', 'TOM', 'ARI', 'SKY', 'JIN', 'LUC', 'DAN', 'EVA', 'ROY']

// ---------- 활동 ----------
export const ACTIONS = [
  { id: 'practice', name: '실전 주행 연습', icon: '🏁', cost: 45, stress: 10, gain: { skill: 4, reflex: 2, courage: 1 }, desc: '서킷을 달리며 감을 익혀요.' },
  { id: 'sim', name: '시뮬레이터', icon: '🖥️', cost: 20, stress: 6, gain: { focus: 3, reflex: 3 }, desc: '싸고 안전하게 반응속도와 집중력을.' },
  { id: 'gym', name: '체력 단련', icon: '🏋️', cost: 15, stress: 8, gain: { stamina: 5, courage: 1 }, desc: '레이스 후반까지 버티는 체력.' },
  { id: 'study', name: '레이스 분석 공부', icon: '📚', cost: 0, stress: 4, gain: { focus: 2, tech: 2, skill: 1 }, desc: '영상을 보며 라인과 전략을 공부해요.' },
  { id: 'mechanic', name: '정비소 견습', icon: '🔧', cost: 0, income: 25, stress: 8, gain: { tech: 4 }, desc: '정비를 배우며 약간의 용돈도 벌어요.' },
  { id: 'rest', name: '푹 쉬기', icon: '🛌', cost: 0, stress: -26, gain: { stamina: 1 }, desc: '스트레스를 크게 풀어요.' },
  { id: 'media', name: '인터뷰·팬 미팅', icon: '🎤', cost: 0, income: 20, stress: 8, gain: { fame: 4 }, minStage: 1, desc: '이름을 알리고 후원금을 모아요.' },
  { id: 'job', name: '아르바이트', icon: '💼', cost: 0, income: 85, stress: 12, gain: { stamina: 1 }, desc: '돈이 급할 때. 몸이 힘들어요.' },
  { id: 'camp', name: '해외 전지훈련', icon: '✈️', cost: 170, stress: 18, gain: { skill: 6, reflex: 3, focus: 3, stamina: 3 }, minStage: 2, desc: '비싸지만 모든 능력이 쑥쑥.' },
]
export const actionCost = (a, stage) => Math.round(a.cost * (STAGES[stage].sf))
export const actionIncome = (a, stage) => Math.round((a.income || 0) * (STAGES[stage].sf))

// ---------- 부품 ----------
export const PARTS = [
  { id: 'engine', name: '엔진', icon: '🔩', desc: '최고속도·가속이 올라요', base: 70 },
  { id: 'aero', name: '에어로', icon: '🪽', desc: '코너 그립이 올라요', base: 60 },
  { id: 'tires', name: '타이어', icon: '🛞', desc: '그립과 가속이 올라요', base: 55 },
]
export const PART_MAX = 5
export const partCost = (p, lv, stage) => Math.round((p.base + lv * 45) * (0.7 + STAGES[stage].sf * 0.3))

// ---------- 초기 특성 ----------
export const TRAITS = [
  { id: 'genius', name: '타고난 반응', icon: '⚡', desc: '반응속도·운전기술이 높게 시작해요. 돈은 적어요.', stats: { reflex: 18, skill: 12, focus: 6 }, money: -40 },
  { id: 'grit', name: '끈기 있는 노력가', icon: '💪', desc: '체력·집중력이 높게 시작해요.', stats: { stamina: 18, focus: 14, courage: 6 }, money: 0 },
  { id: 'rich', name: '부잣집 도련님·아가씨', icon: '💰', desc: '자금이 넉넉하고 인지도가 있어요. 능력은 평범.', stats: { fame: 12, tech: 6 }, money: 260 },
  { id: 'mech', name: '정비소 집 아이', icon: '🔧', desc: '정비지식이 높고 부품이 한 단계 올라 있어요.', stats: { tech: 22, courage: 6 }, money: 20, parts: { engine: 1 } },
]

// ---------- 롤모델 ----------
// 실존 드라이버를 '닮고 싶은 사람'으로만 삼는다 (게임 속 인물·대사는 모두 가상). 시작 능력과 작은 특전이 달라진다.
export const MODELS = [
  { id: 'max', name: '막스 베르스타펜', icon: '🔥', desc: '공격적인 추월과 강한 담력. 운전기술·담력↑, 슬립스트림 활용↑', stats: { skill: 8, courage: 8 }, perk: { slipK: 0.25 }, perkText: '슬립스트림 효과 +25%', tip: '영상을 돌려 보며 오버테이크 타이밍을 연구했다.' },
  { id: 'kimi', name: '키미 안토넬리', icon: '🌟', desc: '어린 나이에 두각을 나타낸 신예. 반응속도·집중력↑, 출발이 좋아요', stats: { reflex: 10, focus: 8 }, perk: { launch: 0.12 }, perkText: '출발 부스터 +12%', tip: '어린 나이에 무대를 오른 신예의 침착함을 배우고 싶다.' },
  { id: 'lewis', name: '루이스 해밀턴', icon: '👑', desc: '긴 커리어와 빗길 실력. 체력·운전기술·인지도↑, 충돌 피해↓', stats: { stamina: 6, skill: 6, fame: 6 }, perk: { damage: 0.9 }, perkText: '충돌 피해 -10%', tip: '꾸준함과 노련한 레이스 운영을 본받고 싶다.' },
  { id: 'senna', name: '아일턴 세나', icon: '⚡', desc: '전설적인 집념의 예선 속도. 담력·운전기술↑, 코너 그립↑', stats: { courage: 10, skill: 8 }, perk: { gr: 0.015 }, perkText: '코너 그립 +1.5%', tip: '한계에 도전하는 집념을 마음에 새겼다.' },
]
export const MODEL_BY_ID = Object.fromEntries(MODELS.map((m) => [m.id, m]))

// ---------- 이벤트 ----------
// effects: { 스탯: 변화, money, stress } , part: 부품 한 단계 상승
export const EVENTS = [
  { id: 'rival_taunt', title: '라이벌의 도발', min: 0, text: '{rival} 가 대기실에서 말을 걸었다. "이번 시즌도 내가 이길 거야. 넌 구경이나 해."', choices: [
    { label: '무시하고 내 페이스를 지킨다', fx: { focus: 3, stress: -4 }, res: '마음이 차분해졌다. 집중력이 올랐다.' },
    { label: '"두고 보자!" 불을 붙인다', fx: { skill: 3, courage: 2, stress: 8 }, res: '승부욕이 활활 탔다! 하지만 조금 긴장된다.' } ] },
  { id: 'sponsor_offer', title: '후원 제안', min: 1, text: '동네 중소기업 사장님이 찾아왔다. "우리 로고를 헬멧에 붙여 준다면 후원금을 드리지."', choices: [
    { label: '기쁘게 수락한다', fx: { money: 260, fame: 4, stress: 6 }, res: '후원금을 받았다! 인터뷰 일정이 늘어서 피곤하다.', scale: true },
    { label: '아직은 내 힘으로 해보겠다', fx: { courage: 3, focus: 2 }, res: '자존심을 지켰다. 마음가짐이 단단해졌다.' } ] },
  { id: 'injury', title: '훈련 중 작은 부상', min: 0, text: '연습 중에 손목을 삐끗했다. 병원에서는 며칠 쉬라고 한다.', choices: [
    { label: '의사 말대로 쉰다', fx: { stress: -12, stamina: 1, money: -30 }, res: '푹 쉬고 나니 몸이 가볍다.', scale: true },
    { label: '참고 계속 연습한다', fx: { skill: 3, stamina: -3, stress: 14 }, res: '무리했다… 실력은 늘었지만 몸이 상했다.' } ] },
  { id: 'parents', title: '가족의 응원', min: 0, text: '식구들이 주말에 응원 도시락을 싸 들고 왔다. 아버지가 슬쩍 봉투를 건넨다.', choices: [
    { label: '고맙게 받는다', fx: { money: 140, stress: -14 }, res: '마음이 따뜻해졌다. 용돈도 생겼다!', scale: true },
    { label: '"괜찮아요, 제가 벌게요"', fx: { courage: 4, stress: -8 }, res: '든든한 어른이 된 기분이다.' } ] },
  { id: 'old_mechanic', title: '은퇴한 정비사 할아버지', min: 0, text: '서킷 구석에서 낡은 공구함을 든 할아버지가 말을 건다. "네 차 소리가 이상한데… 내가 좀 봐줄까?"', choices: [
    { label: '정성껏 배운다', fx: { tech: 6, focus: 2 }, res: '한 시간 만에 엔진 소리 듣는 법을 배웠다!' },
    { label: '부탁해서 차를 손봐 달라고 한다', fx: { part: 'engine', stress: -3 }, res: '할아버지가 엔진을 깔끔하게 튜닝해 주셨다!' } ] },
  { id: 'fan_meet', title: '꼬마 팬의 편지', min: 0, text: '경기장 앞에서 꼬마가 사인을 부탁했다. "형(누나)처럼 되고 싶어요!"', choices: [
    { label: '사인과 사진을 정성껏 해준다', fx: { fame: 5, stress: -8 }, res: '기분 좋은 하루! 인지도가 올랐다.' },
    { label: '시간이 없어 인사만 한다', fx: { focus: 2 }, res: '연습에 집중했다. 조금 미안하다.' } ] },
  { id: 'rain_practice', title: '갑작스런 비', min: 0, text: '연습 중 폭우가 쏟아졌다. 다른 선수들은 모두 피트로 돌아갔다.', choices: [
    { label: '빗길 주행에 도전한다', fx: { skill: 5, courage: 3, stress: 8 }, res: '미끄러운 노면에서 차를 다루는 법을 몸으로 익혔다!' },
    { label: '피트에서 영상 공부를 한다', fx: { tech: 3, focus: 3 }, res: '비 오는 날의 라인을 이론으로 정리했다.' } ] },
  { id: 'online_cup', title: '온라인 시뮬 대회', min: 0, text: '친구가 온라인 레이싱 대회에 같이 나가자고 한다. 상금도 걸려 있다.', choices: [
    { label: '참가한다', fx: { reflex: 4, fame: 2, money: 60, stress: 6 }, res: '밤새 달렸다! 반응속도와 상금을 얻었다.', scale: true },
    { label: '잠을 푹 잔다', fx: { stamina: 2, stress: -12 }, res: '충분히 쉬었다.' } ] },
  { id: 'money_trouble', title: '자금난', min: 1, text: '팀 매니저가 난처한 얼굴로 다가왔다. "이번 달 정비 비용이 모자라… 어떻게 하지?"', choices: [
    { label: '지갑을 열어 메운다', fx: { money: -120, fame: 1 }, res: '급한 불은 껐다.', scale: true },
    { label: '아르바이트로 직접 번다', fx: { money: 90, stamina: -2, stress: 12 }, res: '몸은 힘들지만 책임감이 늘었다.', scale: true } ] },
  { id: 'model_watch', title: '롤모델의 레이스 영상', min: 0, text: '{model} 의 명장면 모음을 밤새 돌려 봤다. 저 코너링, 저 판단… 나도 저렇게 달리고 싶다!', choices: [
    { label: '주행 라인을 따라 해 본다', fx: { skill: 4, courage: 2, stress: 6 }, res: '눈으로 본 라인을 몸으로 옮겨 봤다. 감이 잡힌다!' },
    { label: '레이스 운영과 인터뷰를 눈여겨본다', fx: { focus: 4, fame: 3, stress: -4 }, res: '달리기 밖의 자세도 배웠다. 마음이 단단해졌다.' } ] },
  { id: 'rival_help', title: '라이벌의 뜻밖의 친절', min: 1, text: '{rival} 가 내 차의 타이어 압력이 이상하다며 먼저 알려줬다. "공정하게 붙고 싶어서 말이야."', choices: [
    { label: '고맙다고 하고 같이 점검한다', fx: { tech: 4, fame: 3, stress: -6 }, res: '라이벌이지만 서로를 인정하게 됐다. 훈훈한 소문이 났다.' },
    { label: '속마음을 의심하며 직접 점검한다', fx: { tech: 2, focus: 3 }, res: '확인해 보니 정말 이상이 있었다. 괜히 의심했나 싶다.' } ] },
  { id: 'invite_cup', title: '초청 레이스', min: 1, text: '지역 레이싱 클럽이 친선 레이스에 초대했다. 상금은 적지만 팬을 만날 기회다.', choices: [
    { label: '출전한다', fx: { skill: 3, fame: 4, money: 50, stress: 9 }, res: '친선전이라 마음 편히 달렸다. 팬도 늘었다!', scale: true },
    { label: '정중히 사양하고 쉰다', fx: { stamina: 2, stress: -12 }, res: '몸을 아끼기로 했다.' } ] },
  { id: 'team_meeting', title: '팀 미팅', min: 2, text: '엔지니어가 세팅 방향을 묻는다. "직선 속도 중심으로 갈까요, 코너 그립 중심으로 갈까요?"', choices: [
    { label: '직선 속도 중심', fx: { part: 'engine', stress: 4 }, res: '엔진 쪽에 투자한 세팅으로 바뀌었다.' },
    { label: '코너 그립 중심', fx: { part: 'aero', stress: 4 }, res: '에어로 쪽에 투자한 세팅으로 바뀌었다.' } ] },
  { id: 'night_sim', title: '새벽의 시뮬레이터', min: 0, text: '잠이 안 와서 새벽까지 시뮬레이터를 돌렸다. 기록이 점점 줄어드는 게 재밌다.', choices: [
    { label: '조금만 더…', fx: { reflex: 3, focus: 3, stamina: -2, stress: 8 }, res: '기록은 좋아졌지만 눈이 뻑뻑하다.' },
    { label: '적당히 하고 잔다', fx: { focus: 1, stress: -6 }, res: '푹 자고 개운하게 일어났다.' } ] },
  { id: 'pro_advice', title: '현역 선수의 조언', min: 2, text: '유명 드라이버가 패독에서 지나가다 네 주행을 지켜봤다. "브레이킹 포인트가 너무 이르군."', choices: [
    { label: '조언을 받아 적는다', fx: { skill: 5, fame: 2 }, res: '프로의 시선은 날카로웠다. 코너링이 달라졌다.' },
    { label: '"저만의 방식이 있어요"', fx: { courage: 4, focus: 2 }, res: '자신감이 붙었다.' } ] },
  { id: 'cold', title: '독감', min: 0, text: '아침부터 열이 오른다. 목이 퉁퉁 부었다.', choices: [
    { label: '약 먹고 푹 쉰다', fx: { stamina: -1, stress: -8, money: -20 }, res: '이틀 만에 회복했다.', scale: true },
    { label: '약 기운으로 버티며 훈련', fx: { skill: 2, stamina: -4, stress: 10 }, res: '억지로 훈련했더니 더 지친다.' } ] },
  { id: 'friend_day', title: '친구들과 하루', min: 0, text: '오랜만에 학교 친구들이 놀러 가자고 한다. "레이스 말고 우리랑도 놀아줘!"', choices: [
    { label: '신나게 논다', fx: { stress: -22, fame: 1 }, res: '실컷 웃었다. 스트레스가 확 풀렸다.' },
    { label: '"미안, 연습해야 해"', fx: { focus: 3, stress: 6 }, res: '아쉽지만 목표가 더 선명해졌다.' } ] },
  { id: 'gift_helmet', title: '맞춤 헬멧', min: 1, text: '후원사가 이름이 새겨진 맞춤 헬멧을 선물했다. 가벼워서 목이 편하다.', choices: [
    { label: '감사히 쓴다', fx: { stamina: 2, fame: 3 }, res: '헬멧 덕분에 목 부담이 줄었다.' },
    { label: '팬에게 선물로 준다', fx: { fame: 6, stress: -6 }, res: 'SNS에서 화제가 됐다!' } ] },
  { id: 'scandal', title: '근거 없는 소문', min: 3, text: '"저 선수, 팀 오더를 무시한다더라" — 인터넷에 이상한 소문이 퍼졌다.', choices: [
    { label: '기자회견으로 해명한다', fx: { fame: 2, stress: 10 }, res: '오해는 풀렸다. 하지만 진이 빠졌다.' },
    { label: '무시하고 레이스로 증명한다', fx: { focus: 4, fame: -3, stress: 6 }, res: '결과로 말하겠다는 각오가 선다.' } ] },
  { id: 'sim_leak', title: '라이벌 팀의 데이터', min: 2, text: '정비소 선배가 몰래 라이벌 팀의 세팅 자료를 보여 주겠다고 한다.', choices: [
    { label: '정정당당하게 거절한다', fx: { courage: 3, fame: 3 }, res: '선배가 "역시 멋지다" 하며 웃었다.' },
    { label: '살짝 참고만 한다', fx: { tech: 4, fame: -4, stress: 8 }, res: '찜찜하지만 정보를 얻었다…' } ] },
  { id: 'part_deal', title: '부품 땡처리', min: 0, text: '근처 샵이 재고 부품을 절반 가격에 내놨다!', choices: [
    { label: '타이어를 산다', fx: { part: 'tires', money: -40 }, res: '새 타이어를 싸게 장착했다.', scale: true },
    { label: '에어로를 산다', fx: { part: 'aero', money: -40 }, res: '새 에어로 파츠를 달았다.', scale: true },
    { label: '다음에…', fx: { stress: -2 }, res: '지갑을 닫았다.' } ] },
]

// ---------- 엔딩 ----------
export const ENDINGS = [
  { id: 'legend', icon: '👑', title: '살아있는 전설', kind: 'win', text: '모든 능력을 갈고닦은 당신은 F1 월드 챔피언이 되었다. 트로피를 들고 선 당신 곁에서 아버지가 눈물을 닦았다. 후배들은 당신을 "카트장 소년의 전설"이라 부른다.' },
  { id: 'champion', icon: '🏆', title: 'F1 월드 챔피언', kind: 'win', text: '긴 여정 끝에 마침내 F1 월드 챔피언! 어릴 적 동네 카트장에서 시작한 꿈이 현실이 되었다. 시상대 위에서 당신은 처음 핸들을 잡던 날을 떠올렸다.' },
  { id: 'mechanic', icon: '🔧', title: '전설의 정비사', kind: 'alt', text: '드라이버의 꿈은 접었지만, 누구보다 차를 잘 아는 당신은 최고의 정비사가 되었다. 당신이 손본 차는 이상하게 빠르다고들 한다.' },
  { id: 'engineer', icon: '🛠️', title: 'F1 팀 수석 엔지니어', kind: 'alt', text: '높은 정비지식과 현장 경험을 인정받아 F1 팀의 레이스 엔지니어가 되었다. 무전기 너머 "박스, 박스!" 목소리는 당신의 것이다.' },
  { id: 'coach', icon: '🎓', title: '유망주를 키우는 레이싱 코치', kind: 'alt', text: '기술만큼은 누구에게도 뒤지지 않았다. 이제 후배들에게 코너링을 가르치며 새로운 보람을 찾았다. 제자 중 한 명이 챔피언을 꿈꾼다.' },
  { id: 'commentator', icon: '🎙️', title: '인기 레이싱 해설가', kind: 'alt', text: '유명세와 입담을 살려 해설가가 되었다. "여러분, 이 코너가 승부처입니다!" 팬들은 당신의 목소리를 듣기 위해 중계를 켠다.' },
  { id: 'esports', icon: '🎮', title: '프로 e스포츠 레이서', kind: 'alt', text: '번개 같은 반응속도는 가상의 서킷에서 빛났다. 시뮬레이션 월드 챔피언십 우승 트로피가 책장에 놓여 있다.' },
  { id: 'owner', icon: '🏢', title: '카트장·레이싱팀 사장님', kind: 'alt', text: '번 돈으로 카트장과 작은 레이싱팀을 세웠다. 오늘도 꼬마들이 헬멧을 쓰고 달린다. 어쩌면 그 중에 다음 챔피언이 있을지도.' },
  { id: 'trainer', icon: '🏃', title: '스포츠 트레이너', kind: 'alt', text: '단단한 체력을 살려 스포츠 트레이너가 되었다. 선수들의 몸을 만들어 주는 당신의 체육관은 늘 북적인다.' },
  { id: 'stunt', icon: '🎬', title: '영화 스턴트 드라이버', kind: 'alt', text: '두둑한 배짱 덕분에 영화판에서 카체이싱 스턴트로 이름을 날렸다. 크레딧 마지막에 당신의 이름이 올라간다.' },
  { id: 'tester', icon: '🧪', title: 'F1 테스트 드라이버', kind: 'alt', text: '정규 시트는 얻지 못했지만 팀의 테스트 드라이버로 신차를 가장 먼저 달려 본다. 언젠가 다시 기회가 올지도 모른다.' },
  { id: 'taxi', icon: '🚕', title: '시내 최고의 택시 기사', kind: 'alt', text: '레이서의 꿈은 접었지만 운전 실력은 어디 가지 않았다. 손님들은 "기사님 운전이 너무 부드러워요" 하며 팁을 놓고 간다.' },
  { id: 'rest', icon: '🌾', title: '시골 마을의 평화로운 삶', kind: 'alt', text: '너무 지친 당신은 서킷을 떠나 작은 마을에서 쉬기로 했다. 아침 햇살 속에 커피를 마시니 오랜만에 마음이 편안하다.' },
  { id: 'office', icon: '🏢', title: '평범한 직장인', kind: 'alt', text: '레이싱은 추억이 되었다. 출근길 핸들을 잡을 때마다 가끔 심장이 뛴다. 주말엔 카트장에서 친구들과 달린다.' },
]
export const ENDING_BY_ID = Object.fromEntries(ENDINGS.map((e) => [e.id, e]))

// ---------- 상태 ----------
export function newGame({ name = '하루', trait = 'genius', color = '#ff5a4a', diff = 0, model = 'max' } = {}) {
  const tr = TRAITS.find((t) => t.id === trait) || TRAITS[0]
  const stats = { reflex: 12, focus: 12, stamina: 12, skill: 10, tech: 8, courage: 10, fame: 2 }
  for (const k in tr.stats) stats[k] += tr.stats[k]
  const md = MODEL_BY_ID[model] || MODELS[0]
  for (const k in md.stats) stats[k] += md.stats[k]
  const car = { engine: 0, aero: 0, tires: 0, ...(tr.parts || {}) }
  const rivals = [...RIVAL_NAMES].sort(() => Math.random() - 0.5)
  return {
    name, trait, model: md.id, color, diff, stage: 0, month: 0, stats, stress: 10, money: 220 + tr.money, car,
    phase: 'plan', // plan → (event) → plan … → briefing(race) → result
    log: [], seen: [], rivalName: rivals[0], rivals, plan: [], monthLog: [], races: [], ending: null, turns: 0,
  }
}
export const stageOf = (s) => STAGES[s.stage]
export const ageOf = (s) => STAGES[s.stage].age + (s.stage === 0 ? Math.floor(s.month / 3) : s.stage >= FINAL_STAGE - 2 ? 0 : s.month > 2 ? 1 : 0)
export function needRank(s) {
  const st = STAGES[s.stage]
  const easy = DIFFS[s.diff].need
  if (s.stage === FINAL_STAGE) return easy ? 2 : 1
  return st.need + easy
}
export function sponsorFame(s) { return clamp(35 + s.stage * 7, 35, 90) } // 아깝게 떨어졌을 때 후원사가 밀어주는 인지도 기준
export function monthlyIncome(s) {
  const st = STAGES[s.stage]
  return Math.round((90 + s.stats.fame * 1.6 + s.stage * 30) * (0.7 + st.sf * 0.18))
}
export function livingCost(s) { return Math.round(45 * STAGES[s.stage].sf * 0.8) }

function applyFx(s, fx, stageScale) {
  const out = []
  for (const k in fx) {
    if (k === 'part') {
      const p = fx.part
      if (s.car[p] < PART_MAX) { s.car[p]++; out.push(`${PARTS.find((x) => x.id === p).name} +1`) }
      continue
    }
    if (k === 'money') {
      const v = stageScale ? Math.round(fx.money * (0.6 + STAGES[s.stage].sf * 0.4)) : fx.money
      s.money += v; out.push(`자금 ${v >= 0 ? '+' : ''}${v}`)
    } else if (k === 'stress') {
      s.stress = clamp(s.stress + fx.stress, 0, 100); out.push(`스트레스 ${fx.stress >= 0 ? '+' : ''}${fx.stress}`)
    } else {
      s.stats[k] = clamp(s.stats[k] + fx[k], 0, 100); out.push(`${STAT_NAME[k]} ${fx[k] >= 0 ? '+' : ''}${fx[k]}`)
    }
  }
  return out
}

// ---------- 한 달 진행 ----------
export function canDo(s, id) {
  const a = ACTIONS.find((x) => x.id === id)
  if (!a) return { ok: false, why: '없는 활동' }
  if ((a.minStage || 0) > s.stage) return { ok: false, why: `${STAGES[a.minStage].name} 이상에서 가능` }
  return { ok: true }
}
// plan: 활동 id 2개. 자금이 모자라면 그 활동은 '휴식'으로 바뀐다(돈이 없어 못 감).
export function runMonth(s, plan) {
  const lines = []
  const burnt = s.stress >= 80
  const st = STAGES[s.stage]
  for (const id of plan) {
    let a = ACTIONS.find((x) => x.id === id)
    const cost = actionCost(a, s.stage)
    if (cost > s.money) { lines.push({ t: `${a.icon} ${a.name} — 자금이 모자라 못 갔다… (대신 쉬었다)`, bad: true }); a = ACTIONS.find((x) => x.id === 'rest') } else s.money -= cost
    const eff = burnt && a.id !== 'rest' ? 0.55 : 1
    const gained = []
    for (const k in a.gain) {
      let v = a.gain[k] * eff * rnd(0.8, 1.25)
      if (s.stats[k] > 70) v *= 0.7 // 높을수록 오르기 힘들다
      v = Math.max(a.gain[k] > 0 ? 1 : 0, Math.round(v))
      s.stats[k] = clamp(s.stats[k] + v, 0, 100)
      gained.push(`${STAT_NAME[k]} +${v}`)
    }
    const inc = actionIncome(a, s.stage)
    if (inc) { s.money += inc; gained.push(`자금 +${inc}`) }
    s.stress = clamp(s.stress + a.stress, 0, 100)
    if (a.stress) gained.push(`스트레스 ${a.stress > 0 ? '+' : ''}${a.stress}`)
    lines.push({ t: `${a.icon} ${a.name}  ${gained.join(' · ')}${burnt && a.id !== 'rest' ? '  (번아웃으로 효율 ↓)' : ''}` })
  }
  // 월 수입/생활비
  const inc = monthlyIncome(s)
  const liv = livingCost(s)
  s.money += inc - liv
  lines.push({ t: `💴 후원·용돈 +${inc}, 생활·정비 유지비 -${liv}` })
  s.stress = clamp(s.stress - 5, 0, 100)
  s.month++
  s.turns++
  s.monthLog = lines
  // 이벤트 (약 55%)
  let event = null
  if (Math.random() < 0.55) {
    const pool = EVENTS.filter((e) => e.min <= s.stage && !s.seen.slice(-5).includes(e.id))
    if (pool.length) { event = pick(pool); s.seen.push(event.id) }
  }
  s.pendingEvent = event ? event.id : null
  if (s.month >= st.prep) s.phase = 'briefing'
  return { lines, event }
}
export function eventText(s, ev) { return ev.text.replace('{rival}', s.rivalName).replace('{model}', (MODEL_BY_ID[s.model] || MODELS[0]).name) }
export function resolveEvent(s, ev, idx) {
  const c = ev.choices[idx]
  const out = applyFx(s, c.fx, c.scale)
  s.pendingEvent = null
  return { res: c.res, effects: out }
}
export function buyPart(s, partId) {
  const p = PARTS.find((x) => x.id === partId)
  const lv = s.car[partId]
  if (lv >= PART_MAX) return { ok: false, msg: '이미 최대 단계예요.' }
  const cost = partCost(p, lv, s.stage)
  if (cost > s.money) return { ok: false, msg: `자금이 부족해요. (${cost} 필요)` }
  s.money -= cost
  s.car[partId]++
  return { ok: true, msg: `${p.name} Lv${s.car[partId]} 장착!`, cost }
}

// ---------- 레이스 설정 (스탯·부품 → 차량 보정) ----------
export function raceSetup(s) {
  const st = STAGES[s.stage]
  const sx = s.stats
  const c = s.car
  const stressPenalty = clamp((s.stress - 55) / 45, 0, 1)
  const pw = 1 + 0.02 * c.engine + 0.01 * c.tires + (sx.tech / 100) * 0.045 - stressPenalty * 0.03
  const gr = 1 + 0.018 * c.aero + 0.014 * c.tires + (sx.skill / 100) * 0.06 - stressPenalty * 0.03
  const diffAi = DIFFS[s.diff].ai
  const perk = (MODEL_BY_ID[s.model] || MODELS[0]).perk
  // AI 실력: 단계가 올라갈수록 빨라진다 (사람이 낼 수 있는 한계 = 1.0)
  const aiBase = st.base * diffAi
  const rivals = []
  const names = s.rivals.filter((n) => n !== s.rivalName)
  for (let i = 0; i < 7; i++) {
    const isMain = i === 0
    const skill = clamp(aiBase + (6 - i) * 0.0085 + (isMain ? 0.035 : 0) + (Math.random() - 0.5) * 0.03, 0.35, 1.05)
    rivals.push({ name: isMain ? s.rivalName : names[(i + s.stage * 2) % names.length], skill, main: isMain })
  }
  // 예선: 내 머신·능력치로 낸 기록으로 출발 순서가 정해진다 (좋을수록 앞)
  const playerPw = clamp(pw, 0.9, 1.2), playerGr = clamp(gr + (perk.gr || 0), 0.9, 1.25)
  const q = st.base * diffAi * 0.9 + (playerPw - 1) * 1.1 + (playerGr - 1) * 1.1 + (sx.skill / 100) * 0.12 + (sx.focus / 100) * 0.05 - stressPenalty * 0.04 + (Math.random() - 0.5) * 0.03
  const sorted = [...rivals].sort((a, b) => b.skill + (Math.random() - 0.5) * 0.03 - (a.skill + (Math.random() - 0.5) * 0.03))
  let grid = 0
  for (const r of sorted) if (r.skill > q) grid++
  rivals.length = 0
  rivals.push(...sorted)
  return {
    grid, stage: s.stage, track: st.track, laps: st.laps, cls: st.cls, disp: st.disp, car: st.car, diff: s.diff,
    player: {
      pw: clamp(pw, 0.9, 1.2), gr: clamp(gr + (perk.gr || 0), 0.9, 1.25),
      damageScale: [0.55, 0.85, 1.15][s.diff] * (1 - 0.45 * (sx.focus / 100)) * (perk.damage || 1),
      launch: clamp(0.1 + sx.reflex * 0.006 + (perk.launch || 0), 0, 0.8), // 출발 직후 부스터 게이지
      fatigue: clamp((60 - sx.stamina) / 60, 0, 1) * 0.09, // 레이스 후반에 최대 이만큼 느려진다
      slipK: 1 + sx.courage * 0.006 + (perk.slipK || 0), boostK: 1 + sx.courage * 0.01,
      jitter: stressPenalty * 0.18,
    },
    team: st.team, rivals, need: needRank(s),
  }
}
// 레이스 전 예상 (브리핑 화면용): 0..100 대략의 '경쟁력'
export function powerRating(s) {
  const r = raceSetup(s)
  return Math.round(((r.player.pw - 1) * 400 + (r.player.gr - 1) * 300 + 50) * 10) / 10
}

// ---------- 코치의 조언 ----------
export function coachTip(s) {
  const sx = s.stats
  const st = STAGES[s.stage]
  if (s.stress >= 70) return { icon: '😣', text: '스트레스가 너무 높아요. 이번 달엔 "푹 쉬기"를 꼭 넣으세요. 번아웃이면 훈련 효과가 반으로 줄어요.' }
  const left = st.prep - s.month
  if (left <= 1 && PARTS.some((p) => s.car[p.id] < 2 && partCost(p, s.car[p.id], s.stage) <= s.money)) return { icon: '🔧', text: '최종전이 코앞이에요! 부품 업그레이드로 머신부터 점검하세요.' }
  if (s.money < 60 && s.turns > 1) return { icon: '💰', text: '자금이 부족해요. 아르바이트나 정비소 견습으로 보충하세요.' }
  const key = ['skill', 'reflex', 'focus', 'stamina'].sort((a, b) => sx[a] - sx[b])[0]
  const act = { skill: '실전 주행 연습', reflex: '시뮬레이터', focus: '시뮬레이터나 레이스 분석', stamina: '체력 단련' }[key]
  return { icon: '🧑‍🏫', text: `${STAT_NAME[key]}(${Math.round(sx[key])})이 가장 낮아요. "${act}"을 추천해요.` }
}

// ---------- 레이스 결과 → 진급/실패 ----------
export function finishRace(s, rank, info = {}) {
  const st = STAGES[s.stage]
  const need = needRank(s)
  const sponsor = rank === need + 1 && s.stats.fame >= sponsorFame(s) && s.stage !== FINAL_STAGE
  s.races.push({ stage: s.stage, rank, need })
  // 상금
  const prize = Math.round([120, 80, 55, 35, 20, 10, 5, 0][clamp(rank - 1, 0, 7)] * (0.7 + st.sf * 0.3))
  s.money += prize
  const fameGain = rank <= 3 ? 4 - rank + (s.stage >= 4 ? 2 : 0) : 0
  s.stats.fame = clamp(s.stats.fame + fameGain, 0, 100)
  const res = { rank, need, prize, fameGain, stage: s.stage }
  if (rank <= need || sponsor) {
    res.kind = rank <= need ? 'promote' : 'sponsor'
    if (s.stage === FINAL_STAGE) {
      res.kind = 'champion'
      s.ending = championEnding(s)
      s.phase = 'ending'
    } else {
      s.stage++
      s.month = 0
      s.phase = 'plan'
      // 새 머신 적응: 부품 2단계 감소, 스트레스 회복
      for (const k of ['engine', 'aero', 'tires']) s.car[k] = Math.max(0, s.car[k] - 2)
      s.stress = clamp(s.stress - 15, 0, 100)
      s.money += Math.round(150 * (STAGES[s.stage].sf)) // 승급 축하금/새 후원
      res.bonus = Math.round(150 * STAGES[s.stage].sf)
      res.nextStage = s.stage
      if (Math.random() < 0.5) s.rivalName = s.rivalName // 라이벌 유지
    }
  } else {
    res.kind = 'fail'
    s.ending = failEnding(s)
    s.phase = 'ending'
  }
  return res
}
function championEnding(s) {
  const sx = s.stats
  const avg = (sx.reflex + sx.focus + sx.stamina + sx.skill + sx.tech + sx.courage) / 6
  return avg >= 55 && sx.fame >= 55 ? 'legend' : 'champion'
}
export function modelOf(s) { return MODEL_BY_ID[s.model] || MODELS[0] }
export function failEnding(s) {
  const sx = s.stats
  const stage = s.stage
  const cand = []
  if (s.stress >= 88) return 'rest'
  if (stage >= 5) { cand.push(['tester', 55 + sx.skill * 0.2]); if (sx.tech >= 50) cand.push(['engineer', 50 + sx.tech]) }
  if (sx.tech >= 35) cand.push(['mechanic', sx.tech * 1.1 + (stage < 3 ? 6 : 0)])
  if (sx.tech >= 55 && stage >= 3) cand.push(['engineer', sx.tech * 1.2])
  if (sx.skill >= 35) cand.push(['coach', sx.skill * 1.05])
  if (sx.fame >= 30) cand.push(['commentator', sx.fame * 1.15])
  if (sx.reflex >= 40) cand.push(['esports', sx.reflex * 1.1])
  if (s.money >= 700) cand.push(['owner', 40 + s.money / 25])
  if (sx.stamina >= 45) cand.push(['trainer', sx.stamina * 1.0])
  if (sx.courage >= 45) cand.push(['stunt', sx.courage * 1.0])
  if (sx.skill >= 22 && stage <= 2) cand.push(['taxi', 28 + sx.skill * 0.3])
  if (!cand.length) return 'office'
  cand.sort((a, b) => b[1] - a[1])
  return cand[0][0]
}
export function endingGrade(s) {
  // 평가 점수(재미용): 도달 단계 + 능력치 합
  const sum = STAT_KEYS.reduce((a, k) => a + s.stats[k], 0)
  return Math.round(s.stage * 120 + sum + s.races.length * 10)
}

// ---------- 저장 ----------
export function serialize(s) { return JSON.stringify(s) }
export function deserialize(txt) {
  try {
    const s = JSON.parse(txt)
    if (!s || !s.stats || typeof s.stage !== 'number') return null
    return s
  } catch { return null }
}
