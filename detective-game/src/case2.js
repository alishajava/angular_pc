// 사건 2 — "서재의 마지막 찻잔" (살인 사건)
//
//   1. 저택 서재에서 강태식 회장이 숨진 채 발견된다. 현장을 조사해 단서를 모은다.
//   2. 집사 문도식: 주인 곁을 지켰다는 증언 속에 조카를 감싸려는 거짓이 숨어 있다.
//   3. 아들 강민호: 아버지와 다툰 사실을 숨기다, 마침내 "내가 죽였다"는 거짓 자백까지 한다.
//   4. 비서 윤서하: 장부와 편지칼, 주차장 기록이 그녀를 가리킨다.
//
// 형식은 사건 1과 같다: { who, mood, text } 줄과, 증언마다 valid(모순을 깨는 증거)가 정해진 심문.

export const INTRO = [
  { who: 'hana', mood: 'worried', text: '탐정님, 큰일이에요! 강태식 회장님이 저택 서재에서 쓰러진 채 발견됐대요. ...이미 돌아가셨다고 해요.' },
  { who: 'park', mood: 'neutral', text: '한 탐정, 왔군. 사망 추정 시각은 밤 11시 전후. 흉기는 책상 위의 편지칼로 보이네. 현관도 서재 문도 잠겨 있지 않았어.' },
  { who: 'park', mood: 'neutral', text: '저택에는 집사 문도식, 비서 윤서하, 그리고 오늘 저녁 다녀갔다는 아들 강민호가 있네. 다들 자기는 아니라는 말뿐이지.' },
  { who: 'seojin', mood: 'determined', text: '사람은 말로 거짓을 꾸미지만, 물건은 시간표를 어기지 않아. 단서부터 모으자, 하나.' },
]

export const CLUES = {
  clock: { text: '바닥에 떨어진 손목시계. 유리가 깨져 23시 10분에 멈춰 있다. 그런데 파편이 전부 시계 안쪽에 있다. 바닥에 부딪혀 깨진 게 아니라, 누군가 일부러 맞춰 놓은 것 같다.' },
  cups: { text: '탁자 위 찻잔 두 개. 한 잔의 가장자리에 붉은 립스틱 자국이 선명하다. 회장님은 남자인데... 누군가 이 서재에서 같이 차를 마셨다.' },
  opener: { text: '책상 위 은색 편지칼. 깨끗이 닦아 놓았지만, 손잡이 틈에서 보랏빛 잉크가 미세하게 묻어난다.' },
  gate: { text: '저택 주차장 보안 단말기 기록이다. 22:05 윤서하 차량 출차 → 23:02 입차 → 23:35 출차. 같은 차량이 밤중에 다시 드나들었다.' },
  ledger: { text: '파쇄기에서 삐져나온 장부 조각. 법인 계좌에서 매달 800만 원이 "비서실 경비"로 빠져나갔고, 승인 서명은 위조처럼 보인다. 그 서명 잉크도 보라색이다.' },
  footprint: { text: '정원 쪽 창 아래 진흙 구두 발자국. 남성 구두, 270mm 정도. 창은 안쪽에서 열려 있고, 걸쇠가 부서진 흔적은 없다.' },
}

export const EVIDENCE = {
  clock: { name: '깨진 손목시계', icon: 'watch', desc: '23시 10분에 멈춘 시계. 유리 파편이 전부 안쪽에 있어 충격으로 깨진 것이 아니라 일부러 맞춘 흔적이다.' },
  cups: { name: '찻잔 두 개', icon: 'cup', desc: '서재 탁자의 찻잔 두 개. 한 잔에 붉은 립스틱 자국이 남아 있다. 서재에는 여성 방문객이 있었다.' },
  opener: { name: '편지칼', icon: 'knife', desc: '흉기로 보이는 은색 편지칼. 닦았지만 손잡이 틈에 보라색 잉크가 남았다.' },
  gate: { name: '주차장 출입 기록', icon: 'gate', desc: '22:05 윤서하 차량 출차 / 23:02 입차 / 23:35 출차. 퇴근했다던 비서의 차가 밤중에 다시 들어왔다.' },
  ledger: { name: '파쇄된 장부 조각', icon: 'ledger', desc: '매달 800만 원이 "비서실 경비"로 빠진 기록. 승인 서명은 보라색 잉크로 위조된 듯하다.' },
  footprint: { name: '정원 창 아래 발자국', icon: 'foot', desc: '진흙 묻은 남성 구두 발자국(270mm). 누군가 정원 쪽에서 서재로 들어왔거나 서성였다.' },
  diary: { name: '문 집사의 메모', icon: 'papers', desc: '"22:58 도련님이 택시를 타고 떠남. 23:05 서재 쪽으로 가는 서하를 봄. 23:30 서재 불이 꺼져 있었음."' },
  taxi: { name: '택시 영수증', icon: 'receipt', desc: '강민호의 영수증. 22:58 저택 앞 승차, 23:20 하차. 그는 22시 58분에 이미 저택을 떠났다.' },
}

export const CLUE_EVIDENCE = { clock: 'clock', cups: 'cups', opener: 'opener', gate: 'gate', ledger: 'ledger', footprint: 'footprint' }

export const TALK = {
  butler: [
    { mood: 'worried', text: '회장님께서... 이렇게 가시다니요. 저는 30년을 모셨습니다. 그날 밤도 평소처럼 10시에 차를 올렸을 뿐인데...' },
    { mood: 'worried', text: '저택 사람들은 모두 회장님을 존경했습니다. 누가 이런 일을... 저는 밤새 현관을 지켰을 뿐입니다.' },
  ],
  son: [
    { mood: 'nervous', text: '난 아니에요. 그날은 출장 중이었다고요. 아버지랑 사이가 안 좋은 건 다들 아니까 날 의심하는 거겠죠.' },
    { mood: 'angry', text: '경찰이 날 범인 취급하는 거 다 알아요. 하지만 난... 난 아버지를 해칠 사람이 아닙니다.' },
  ],
  secretary: [
    { mood: 'worried', text: '회장님... 저는 10시에 퇴근해서 아무것도 몰랐어요. 아침에 연락을 받고 얼마나 놀랐는지...' },
    { mood: 'worried', text: '회사 일은 제가 다 알고 있으니 필요하시면 말씀하세요. 하루빨리 범인이 잡히길 바랍니다.' },
  ],
  park: [
    { mood: 'neutral', text: '현관과 서재 문은 잠겨 있지 않았네. 외부 침입 흔적은 없어. 저택 사람 중에 범인이 있다는 얘기지.' },
    { mood: 'neutral', text: '회장은 법인 자금에 문제가 있다며 며칠 전부터 장부를 직접 들여다봤다더군. 그게 이번 일과 상관이 있을까?' },
  ],
  hana: [
    { mood: 'cheer', text: '탐정님! 수상한 곳은 노랗게 빛나고 있어요. 하나씩 눌러서 조사해 봐요! 얻은 증거는 오른쪽 위 "증거 파일"에 모여요.' },
    { mood: 'smile', text: '증언을 들을 땐 이상한 부분에 "추궁"을 눌러 보세요. 틀린 증거를 내밀면 신뢰도가 깎이니까 신중하게요!' },
  ],
  hanaDone: { mood: 'cheer', text: '단서가 다 모였어요! 이제 저택 사람들을 한 명씩 심문하러 가요, 탐정님!' },
  seojin: [
    { mood: 'determined', text: '...시간표부터 맞춰 보자. 11시 10분에 멈춘 시계, 그리고 그 시각 이후에 움직인 사람이 누군지.' },
    { mood: 'determined', text: '범인은 흔적을 지웠지만, 지우는 행동 자체가 흔적이 되는 법이야.' },
  ],
}

// ---- 심문 시퀀스 ----
export const BEFORE_BUTLER = [
  { who: 'park', mood: 'neutral', text: '먼저 집사 문도식일세. 저택에서 가장 오래 일한 사람이지. 사건 시각에 어디서 무엇을 했는지 직접 들어 보게.' },
  { who: 'hana', mood: 'cheer', text: '탐정님, 모순이 있다면 증거를 내밀어 보세요! 먼저 "추궁"으로 더 캐물으면 새로운 단서가 나올 수도 있어요!' },
  { who: 'seojin', mood: 'determined', text: '...좋아요, 증언을 들어 보겠습니다.' },
]

export const EXAM_BUTLER = {
  witness: 'butler',
  title: '문도식의 증언',
  needed: 3,
  wrong: [
    { mood: 'worried', text: '글쎄요... 그것이 이 일과 무슨 관계가 있는지 저는 잘 모르겠습니다.' },
    { mood: 'smile', text: '탐정님, 증거를 잘못 짚으신 것 같습니다. 저는 아무것도 숨기지 않았어요.' },
  ],
  statements: [
    {
      text: '회장님은 그날 밤 서재에 혼자 계셨습니다. 손님은 아무도 없었어요.',
      press: [{ mood: 'worried', text: '정말입니다. 제가 10시에 차를 가져다 드렸을 때도 회장님은 서류를 보고 계셨어요. 혼자서요.' }],
      valid: ['cups'],
      react: { mood: 'shocked', text: '그, 그건... 회장님이 찻잔을 두 개 쓰시는 버릇이 있어서...! 립스틱 자국이요? 저는 처음 봅니다!' },
    },
    {
      text: '저는 10시 이후로는 서재 복도에 얼씬도 안 했습니다. 현관만 지켰지요.',
      press: [{ mood: 'worried', text: '현관 불이 꺼질 때까지 계속 서 있었습니다. 맹세합니다. (손으로 주머니를 만지작거린다.)' }],
      unlock: 'diary',
      valid: ['diary'],
      react: { mood: 'shocked', text: '그건 제 개인 메모... 아니, 별 뜻 없는 기록입니다! 23시 5분에 그냥... 서재 쪽으로...!' },
    },
    {
      text: '윤 비서는 10시에 퇴근했습니다. 제가 직접 배웅했어요. 그 뒤로 저택에는 없었죠.',
      press: [{ mood: 'worried', text: '배웅했다니까요. 제가 거짓말할 이유가 뭐가 있겠습니까?' }],
      valid: ['gate'],
      react: { mood: 'defeated', text: '...차가 다시 들어온 건 알고 있었습니다. 서하는 제 하나뿐인 조카예요. 그 아이가 설마 그런 짓을...' },
    },
  ],
}

export const BUTLER_CLEAR = [
  { who: 'seojin', mood: 'determined', text: '문도식 씨. 찻잔 두 개, 23시 5분에 서재로 향하던 조카, 그리고 22시 5분 출차 후 23시 2분에 다시 들어온 비서의 차. 이제 보이는 게 있으시죠?' },
  { who: 'butler', mood: 'defeated', text: '...맞습니다. 저는 서하가 서재로 들어가는 걸 봤습니다. 그리고 얼마 뒤, 도련님 택시가 떠난 소리도 들었지요. 하지만 모른 척했습니다.' },
  { who: 'butler', mood: 'defeated', text: '서하는 어려서부터 제가 키운 아이입니다. 설마 회장님께 해를 끼칠 거라곤... 다만, 그 애가 두려워하던 건 장부였습니다.' },
  { who: 'park', mood: 'neutral', text: '비서가 다시 저택에 들어온 시각과 사망 추정 시각이 겹치는군. 하지만 먼저 확인할 사람이 하나 더 있네. 아들 강민호가 저택 근처에서 서성이다 연행되어 왔네.' },
  { who: 'hana', mood: 'worried', text: '도련님은 현장에 남은 발자국 때문에 제일 의심받고 있어요. ...탐정님, 이분의 말도 꼭 들어봐요.' },
]

export const BEFORE_SON = [
  { who: 'son', mood: 'angry', text: '나는 아니라니까요! 형사님, 내가 아버지를 죽였다고 생각하는 겁니까?' },
  { who: 'seojin', mood: 'determined', text: '그걸 확인하려는 겁니다, 강민호 씨. 그날 밤 행적을 처음부터 다시 들려주시죠.' },
]

export const EXAM_SON = {
  witness: 'son',
  title: '강민호의 증언',
  needed: 3,
  wrong: [
    { mood: 'angry', text: '그게 무슨 상관입니까! 나를 범인으로 몰려는 겁니까?!' },
    { mood: 'nervous', text: '(침을 삼키며) 그런 건 우리 집에 흔한 물건이에요.' },
  ],
  statements: [
    {
      text: '저는 그날 해외 출장 중이었습니다. 저택에는 발도 들이지 않았어요.',
      press: [{ mood: 'nervous', text: '인천공항 영수증도... 지금은 없지만 찾아볼 수 있습니다! 정말입니다!' }],
      valid: ['footprint'],
      react: { mood: 'shocked', text: '그, 그건 며칠 전에 갔을 때 묻은 겁니다! 정원은 자주 가니까요!' },
    },
    {
      text: '아버지와는 그날 한마디도 나누지 않았습니다. 사이가 안 좋은 건 사실이지만요.',
      press: [{ mood: 'angry', text: '연락도 안 했다니까요! 믿어 주세요! 집에 간 적도 없어요!' }],
      unlock: 'taxi',
      valid: ['taxi'],
      react: { mood: 'defeated', text: '...맞아요, 10시 50분쯤 갔습니다. 돈 문제로 소리를 지르고 5분 만에 뛰쳐나왔어요. 그때 아버지는 멀쩡히 살아 계셨습니다!' },
    },
    {
      text: '아버지가 돌아가신 건 제 탓입니다. 제가 밀쳤을 때 쓰러져서... 손목시계도 그때 깨진 거예요. 제가 범인입니다!',
      press: [{ mood: 'angry', text: '제가 밀쳤어요! 시계도 그때 깨졌고요! 제발 저를 체포하세요!' }],
      valid: ['clock'],
      react: { mood: 'shocked', text: '시계가... 유리가 안쪽으로만 깨졌다고요? 하지만 분명 제가...' },
    },
  ],
}

export const SON_CLEAR = [
  { who: 'seojin', mood: 'determined', text: '강민호 씨, 택시 영수증은 22시 58분. 당신이 저택을 떠난 시각입니다. 그런데 시계는 23시 10분에 맞춰져 있죠. 당신이 떠난 뒤에, 누군가 일부러 맞춘 겁니다.' },
  { who: 'son', mood: 'defeated', text: '...그럼 저는 죄책감 때문에 거짓 자백까지 하려던 거군요. 아버지와 마지막이 그렇게 끝나서... 믿을 수가 없어요.' },
  { who: 'park', mood: 'neutral', text: '22시 58분 이후에 서재에 들어갈 수 있던 사람. 그리고 시계를 맞출 정도로 시간표에 집착한 사람이라면...' },
  { who: 'seojin', mood: 'determined', text: '보랏빛 잉크가 묻은 편지칼, 파쇄된 장부, 22시에 퇴근했다는 비서의 차... 모든 게 한 사람을 가리킵니다. 윤서하 비서님을 불러 주십시오.' },
  { who: 'hana', mood: 'worried', text: '(속삭이며) 탐정님... 이 사람, 줄곧 저렇게 침착했어요. 오히려 그게 이상했어요.' },
]

export const BEFORE_SEC = [
  { who: 'secretary', mood: 'worried', text: '저를 부르셨다고요... 저는 회장님을 존경했습니다. 도울 수 있는 건 뭐든 돕겠어요.' },
  { who: 'seojin', mood: 'determined', text: '고맙습니다, 윤서하 씨. 그럼 그날 밤 행적을 처음부터 말씀해 주시죠.' },
]

export const EXAM_SEC = {
  witness: 'secretary',
  title: '윤서하의 증언',
  needed: 3,
  wrong: [
    { mood: 'smile', text: '(차분하게) 그 증거는 제 증언과 상관이 없는 것 같은데요, 탐정님.' },
    { mood: 'neutral', text: '글쎄요. 저는 흔들리지 않습니다. 다른 증거는 없으신가요?' },
  ],
  statements: [
    {
      text: '저는 그날 밤 10시에 서류를 전해 드리고 바로 퇴근했습니다. 그 뒤로는 저택에 오지도 않았어요.',
      press: [{ mood: 'neutral', text: '퇴근 후에는 집에서 혼자 쉬었습니다. 그게 전부예요.' }],
      valid: ['gate'],
      react: { mood: 'shocked', text: '그, 그건... 두고 간 휴대폰을 가지러 잠깐 들렀을 뿐이에요! 서재엔 가지도 않았고...!' },
    },
    {
      text: '회장님이 장부를 의심하셨다는 건 처음 듣습니다. 제 서명이 들어간 장부 같은 건 없고요.',
      press: [{ mood: 'neutral', text: '횡령이라니요, 터무니없어요. 저는 회사를 위해서만 일했습니다.' }],
      valid: ['ledger'],
      react: { mood: 'nervous', text: '그 서명은... 회장님이 대신 써 주신 거예요! 저와는 상관없어요!' },
    },
    {
      text: '저는 서재에서 찻잔 하나 만진 적 없습니다. 차는 집사님이 내오셨으니까요.',
      press: [{ mood: 'neutral', text: '저는 서류만 전했어요. 앉지도 않았습니다.' }],
      valid: ['cups'],
      react: { mood: 'shocked', text: '립스틱이요? 제 것과 같은 색이라고요...? 그, 그건 어제 들렀을 때...!' },
    },
    {
      text: '편지칼이요? 그런 건 쳐다본 적도 없습니다. 제가 왜 회장님을...!',
      press: [{ mood: 'angry', text: '저를 의심하시는 건가요? 저는 그 방에서 아무것도 만지지 않았습니다!' }],
      valid: ['opener'],
      react: { mood: 'defeated', text: '...손잡이에 잉크가... 그 만년필은 회장님이 입사 선물로 주신 건데...' },
    },
  ],
}

export const SEC_CLEAR = [
  { who: 'seojin', mood: 'determined', text: '윤서하 씨. 22시 5분에 퇴근한 당신은 23시 2분에 다시 들어왔습니다. 서재에서 장부 문제로 회장님과 마주쳤고, 편지칼로...' },
  { who: 'secretary', mood: 'defeated', text: '...회장님은 제 서명이 위조라는 걸 알고 계셨어요. 내일 아침 감사팀에 넘기겠다고. 저는 그만... 순간적으로 책상 위 칼을 잡았습니다.' },
  { who: 'secretary', mood: 'defeated', text: '아드님이 다녀간 뒤라는 걸 알고 있었어요. 시계를 23시 10분에 맞추면 도련님께 의심이 쏠릴 거라고... 그렇게 해 놓고 저는 떠났습니다.' },
  { who: 'butler', mood: 'defeated', text: '서하야... 왜 그랬느냐. 장부 문제는 회장님께 같이 말씀드리면 되는 일이었는데...' },
  { who: 'son', mood: 'defeated', text: '아버지가... 마지막까지 저를 걱정하셨다고 했죠. 저는 아무것도 모르고 소리만 질렀는데...' },
  { who: 'park', mood: 'angry', text: '윤서하. 살인과 횡령, 증거 은닉 혐의로 체포한다. ...한 탐정, 이번에도 자네가 아니었으면 아들이 누명을 쓸 뻔했군.' },
  { who: 'hana', mood: 'worried', text: '...시계를 맞춘 건 시간을 속이려던 건데, 그 때문에 오히려 모순이 생겼네요.' },
  { who: 'seojin', mood: 'worried', text: '거짓은 시간을 속여도 순서까지 속이진 못해, 하나. 누군가의 사정이 아무리 깊어도, 칼을 든 순간 그 이야기는 변명이 돼.' },
  { who: 'hana', mood: 'cheer', text: '그래도 모순을 하나하나 짚어내셨어요! 오늘도 사건 해결이에요!' },
  { who: 'seojin', mood: 'determined', text: '...비가 그쳤군. 가자, 하나. 다음 모순이 우릴 기다릴지도 몰라.' },
]

// ---- 장면 데이터 ----
export const HOTSPOT_DEFS = [
  { id: 'footprint', label: '정원 쪽 창문', rect: { x: 90, y: 110, w: 170, h: 190 } },
  { id: 'ledger', label: '파쇄기', rect: { x: 128, y: 356, w: 80, h: 92 } },
  { id: 'cups', label: '찻잔', rect: { x: 232, y: 340, w: 90, h: 80 } },
  { id: 'gate', label: '보안 단말기', rect: { x: 610, y: 88, w: 150, h: 96 } },
  { id: 'opener', label: '책상', rect: { x: 560, y: 378, w: 170, h: 100 } },
  { id: 'clock', label: '바닥의 시계', rect: { x: 372, y: 478, w: 90, h: 48 } },
]
export const PEOPLE_DEFS = [
  { id: 'butler', x: 52, scale: 0.95, mood: 'worried' },
  { id: 'park', x: 372, scale: 0.95, mood: 'neutral' },
  { id: 'hana', x: 462, scale: 0.95, mood: 'smile' },
  { id: 'seojin', x: 540, scale: 0.95, mood: 'determined', isPlayer: true },
  { id: 'son', x: 780, scale: 0.95, mood: 'nervous' },
  { id: 'secretary', x: 858, scale: 0.95, mood: 'worried' },
]
export const IDLE_LINE = '서재를 둘러보자. 수상한 곳이나 사람을 클릭해 보자.'
export const FLOW = {
  order: ['butler', 'son', 'sec'],
  exams: { butler: EXAM_BUTLER, son: EXAM_SON, sec: EXAM_SEC },
  before: { butler: BEFORE_BUTLER, son: BEFORE_SON, sec: BEFORE_SEC },
  clear: { butler: BUTLER_CLEAR, son: SON_CLEAR, sec: SEC_CLEAR },
  proceedLabel: '저택 사람들을 심문하러 가기',
}
export const COURT_CASTS = {
  butler: [
    { id: 'seojin', x: 160, s: 1.15, mood: 'determined', pose: 'pockets' },
    { id: 'hana', x: 290, s: 1.05, mood: 'worried' },
    { id: 'park', x: 720, s: 1.1, mood: 'neutral' },
    { id: 'son', x: 835, s: 1.0, mood: 'nervous' },
  ],
  son: [
    { id: 'seojin', x: 160, s: 1.15, mood: 'determined', pose: 'pockets' },
    { id: 'hana', x: 290, s: 1.05, mood: 'worried' },
    { id: 'park', x: 720, s: 1.1, mood: 'neutral' },
    { id: 'butler', x: 835, s: 1.0, mood: 'defeated' },
  ],
  sec: [
    { id: 'seojin', x: 160, s: 1.15, mood: 'determined', pose: 'pockets' },
    { id: 'hana', x: 290, s: 1.05, mood: 'worried' },
    { id: 'park', x: 690, s: 1.1, mood: 'neutral' },
    { id: 'butler', x: 775, s: 0.95, mood: 'defeated' },
    { id: 'son', x: 850, s: 0.9, mood: 'defeated' },
  ],
}

// ---- 그림: 서재 배경 / 단서 / 증거 아이콘 ----
const lgrad = (ctx, y0, y1, c0, c1) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  g.addColorStop(0, c0)
  g.addColorStop(1, c1)
  return g
}

export function drawBackdrop(ctx, t, W, H) {
  // 어두운 원목 패널 벽
  ctx.fillStyle = lgrad(ctx, 0, H, '#3a2a24', '#201512')
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(255,230,190,0.04)'
  for (let x = 0; x < W; x += 70) ctx.fillRect(x, 0, 32, 372)
  // 책장 두 개
  const shelf = (x0, w) => {
    ctx.fillStyle = '#2a1c14'
    ctx.fillRect(x0, 60, w, 300)
    ctx.strokeStyle = '#120b08'
    ctx.lineWidth = 3
    ctx.strokeRect(x0, 60, w, 300)
    for (let r = 0; r < 4; r++) {
      const y = 70 + r * 72
      ctx.fillStyle = '#3c2a1e'
      ctx.fillRect(x0 + 4, y + 62, w - 8, 6)
      let bx = x0 + 8
      let i = 0
      while (bx < x0 + w - 18) {
        const bw = 10 + ((i * 7 + r * 3) % 9)
        const bh = 40 + ((i * 5 + r * 11) % 18)
        ctx.fillStyle = ['#6a2a2a', '#2a4a6a', '#6a5a2a', '#2a5a3a', '#4a2a5a', '#5a3a2a'][(i + r) % 6]
        ctx.fillRect(bx, y + 62 - bh, bw, bh)
        ctx.fillStyle = 'rgba(255,255,255,0.12)'
        ctx.fillRect(bx + 1, y + 62 - bh, 2, bh)
        bx += bw + 2
        i++
      }
    }
  }
  shelf(300, 170)
  shelf(480, 110)
  // 벽시계(멈춰 있지 않은 서재의 괘종시계)
  ctx.fillStyle = '#2a1a12'
  ctx.fillRect(790, 70, 70, 250)
  ctx.strokeStyle = '#120b08'
  ctx.lineWidth = 3
  ctx.strokeRect(790, 70, 70, 250)
  ctx.fillStyle = '#e8dcb8'
  ctx.beginPath()
  ctx.arc(825, 118, 26, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#1a1210'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(825, 118)
  ctx.lineTo(825 + Math.cos(-Math.PI / 2 + (11 + 40 / 60) * (Math.PI / 6)) * 13, 118 + Math.sin(-Math.PI / 2 + (11 + 40 / 60) * (Math.PI / 6)) * 13)
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(825, 118)
  ctx.lineTo(825 + Math.cos(-Math.PI / 2 + (40 / 60) * Math.PI * 2) * 20, 118 + Math.sin(-Math.PI / 2 + (40 / 60) * Math.PI * 2) * 20)
  ctx.stroke()
  ctx.fillStyle = '#c9a85c'
  ctx.fillRect(820, 160 + Math.sin(t * 2) * 3, 10, 80)
  // 바닥: 나무 + 페르시안 러그
  ctx.fillStyle = lgrad(ctx, 440, H, '#4a3626', '#2a1c14')
  ctx.fillRect(0, 440, W, H - 440)
  ctx.fillStyle = '#5a4430'
  ctx.fillRect(0, 440, W, 8)
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'
  ctx.lineWidth = 2
  for (let y = 472; y < H; y += 30) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  ctx.fillStyle = '#6a2a2a'
  ctx.beginPath()
  ctx.roundRect(250, 468, 400, 112, 8)
  ctx.fill()
  ctx.strokeStyle = '#c9a85c'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.strokeStyle = 'rgba(201,168,92,0.5)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(266, 482, 368, 84)
  // 분필로 그린 시신 위치(사람 모양 윤곽)
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = 2.5
  ctx.setLineDash([6, 5])
  ctx.beginPath()
  ctx.arc(420, 502, 10, 0, Math.PI * 2)
  ctx.moveTo(430, 506)
  ctx.lineTo(480, 512)
  ctx.moveTo(446, 510)
  ctx.lineTo(466, 532)
  ctx.moveTo(446, 510)
  ctx.lineTo(472, 494)
  ctx.moveTo(480, 512)
  ctx.lineTo(520, 526)
  ctx.moveTo(480, 512)
  ctx.lineTo(522, 500)
  ctx.stroke()
  ctx.setLineDash([])
  // 스탠드 조명
  const lamp = ctx.createRadialGradient(660, 330, 6, 660, 360, 260)
  lamp.addColorStop(0, `rgba(255,214,140,${0.22 + Math.sin(t * 2) * 0.02})`)
  lamp.addColorStop(1, 'rgba(255,214,140,0)')
  ctx.fillStyle = lamp
  ctx.fillRect(380, 100, 520, 420)
}

export function drawHotspot(ctx, h, t) {
  const { x, y, w, h: hh } = h.rect
  const outline = () => {
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#120b08'
    ctx.stroke()
  }
  if (h.id === 'footprint') {
    // 정원 쪽 창문 + 창 아래 진흙 발자국
    ctx.fillStyle = '#4a3322'
    ctx.fillRect(x - 6, y - 6, w + 12, 150)
    const pane = ctx.createLinearGradient(0, y, 0, y + 138)
    pane.addColorStop(0, h.examined ? '#1a2535' : '#2a4468')
    pane.addColorStop(1, '#101a28')
    ctx.fillStyle = pane
    ctx.fillRect(x, y, w, 138)
    ctx.strokeStyle = 'rgba(200,220,255,0.35)'
    ctx.lineWidth = 1.2
    for (let i = 0; i < 18; i++) {
      const rx = x + ((i * 53 + t * 120) % w)
      const ry = y + ((i * 37 + t * 260) % 138)
      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 3, ry + 10)
      ctx.stroke()
    }
    ctx.strokeStyle = '#2a1c10'
    ctx.lineWidth = 3
    ctx.strokeRect(x, y, w, 138)
    ctx.beginPath()
    ctx.moveTo(x + w / 2, y)
    ctx.lineTo(x + w / 2, y + 138)
    ctx.moveTo(x, y + 70)
    ctx.lineTo(x + w, y + 70)
    ctx.stroke()
    ctx.fillStyle = '#a02828' // 커튼
    ctx.fillRect(x - 14, y - 8, 20, 156)
    ctx.fillRect(x + w - 6, y - 8, 20, 156)
    // 진흙 발자국
    ctx.fillStyle = 'rgba(70,45,25,0.85)'
    for (const [fx, fy, rot] of [[x + 40, y + 170, -0.2], [x + 70, y + 190, 0.15], [x + 108, y + 172, -0.1]]) {
      ctx.save()
      ctx.translate(fx, fy)
      ctx.rotate(rot)
      ctx.beginPath()
      ctx.ellipse(0, 0, 9, 17, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(0, -18, 8, 6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  } else if (h.id === 'ledger') {
    // 파쇄기와 삐져나온 종이 조각
    ctx.fillStyle = '#4a5560'
    ctx.beginPath()
    ctx.roundRect(x, y + 20, w, 40, 6)
    ctx.fill()
    outline()
    ctx.fillStyle = '#2a323a'
    ctx.fillRect(x + 8, y + 30, w - 16, 5)
    ctx.fillStyle = '#6a7580'
    ctx.beginPath()
    ctx.roundRect(x + 4, y + 58, w - 8, 34, [0, 0, 8, 8])
    ctx.fill()
    outline()
    ctx.fillStyle = '#f0e6c8'
    for (let i = 0; i < 9; i++) {
      ctx.save()
      ctx.translate(x + 12 + i * 7, y + 60)
      ctx.rotate(0.15 * (i % 3 - 1))
      ctx.fillRect(0, 0, 3, 22 + (i % 3) * 5)
      ctx.restore()
    }
    ctx.fillStyle = '#e8dcb8'
    ctx.save()
    ctx.translate(x + 22, y + 2)
    ctx.rotate(-0.08)
    ctx.fillRect(0, 0, 44, 26)
    ctx.fillStyle = '#7a4aa8'
    ctx.fillRect(6, 8, 26, 2)
    ctx.fillRect(6, 15, 18, 2)
    ctx.restore()
  } else if (h.id === 'cups') {
    // 작은 탁자 + 찻잔 2개 (한 잔에 립스틱 자국)
    ctx.fillStyle = '#2a1c14'
    ctx.fillRect(x + 36, y + 40, 8, 40)
    ctx.fillRect(x + 18, y + 76, 44, 6)
    ctx.fillStyle = '#5a3c26'
    ctx.beginPath()
    ctx.ellipse(x + 40, y + 40, 46, 11, 0, 0, Math.PI * 2)
    ctx.fill()
    outline()
    for (const [cx2, lip] of [[x + 22, true], [x + 60, false]]) {
      ctx.fillStyle = '#f4f0e8'
      ctx.beginPath()
      ctx.ellipse(cx2, y + 36, 14, 5, 0, 0, Math.PI * 2)
      ctx.fill()
      outline()
      ctx.fillStyle = '#f4f0e8'
      ctx.beginPath()
      ctx.moveTo(cx2 - 11, y + 22)
      ctx.lineTo(cx2 + 11, y + 22)
      ctx.lineTo(cx2 + 8, y + 36)
      ctx.lineTo(cx2 - 8, y + 36)
      ctx.closePath()
      ctx.fill()
      outline()
      ctx.fillStyle = '#6a3a1c'
      ctx.beginPath()
      ctx.ellipse(cx2, y + 23, 10, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      if (lip) {
        ctx.fillStyle = '#c0283a'
        ctx.beginPath()
        ctx.ellipse(cx2 + 8, y + 22, 4, 2.2, -0.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (h.id === 'gate') {
    // 벽걸이 보안 모니터
    ctx.fillStyle = '#16181e'
    ctx.beginPath()
    ctx.roundRect(x, y, w, hh, 6)
    ctx.fill()
    outline()
    ctx.fillStyle = '#0c2018'
    ctx.fillRect(x + 8, y + 8, w - 16, hh - 22)
    ctx.fillStyle = '#6aff9a'
    ctx.font = 'bold 11px monospace'
    ctx.textAlign = 'left'
    const rows = ['22:05 OUT  윤서하', '23:02 IN   윤서하', '23:35 OUT  윤서하']
    rows.forEach((r, i) => ctx.fillText(r, x + 14, y + 26 + i * 17))
    if (Math.floor(t * 2) % 2) ctx.fillRect(x + 14, y + 66, 7, 11)
    ctx.fillStyle = '#e04a4a'
    ctx.beginPath()
    ctx.arc(x + w - 12, y + hh - 8, 3, 0, Math.PI * 2)
    ctx.fill()
  } else if (h.id === 'opener') {
    // 서재 책상: 서류, 잉크병과 만년필, 편지칼
    ctx.fillStyle = lgrad(ctx, y, y + hh, '#6a4630', '#43291a')
    ctx.fillRect(x, y + 20, w, hh - 20)
    ctx.strokeStyle = '#120b08'
    ctx.lineWidth = 3
    ctx.strokeRect(x, y + 20, w, hh - 20)
    ctx.fillStyle = '#35200f'
    ctx.fillRect(x + 8, y + 52, 62, 42)
    ctx.strokeRect(x + 8, y + 52, 62, 42)
    ctx.fillRect(x + w - 70, y + 52, 62, 42)
    ctx.strokeRect(x + w - 70, y + 52, 62, 42)
    ctx.fillStyle = '#d4af37'
    ctx.fillRect(x + 34, y + 70, 10, 4)
    ctx.fillRect(x + w - 44, y + 70, 10, 4)
    // 서류 더미
    ctx.fillStyle = '#efe6c8'
    ctx.fillRect(x + 10, y + 8, 50, 14)
    ctx.strokeRect(x + 10, y + 8, 50, 14)
    ctx.fillStyle = '#9c8a5c'
    ctx.fillRect(x + 16, y + 12, 30, 2)
    // 잉크병 + 만년필
    ctx.fillStyle = '#3a2a5a'
    ctx.beginPath()
    ctx.roundRect(x + 78, y + 4, 18, 18, 4)
    ctx.fill()
    outline()
    ctx.strokeStyle = '#7a4aa8'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x + 104, y + 20)
    ctx.lineTo(x + 140, y + 10)
    ctx.stroke()
    // 편지칼
    ctx.save()
    ctx.translate(x + 98, y + 30)
    ctx.rotate(0.12)
    ctx.fillStyle = '#d8dde4'
    ctx.beginPath()
    ctx.moveTo(0, -2)
    ctx.lineTo(52, 0)
    ctx.lineTo(0, 4)
    ctx.closePath()
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#120b08'
    ctx.stroke()
    ctx.fillStyle = '#6a4aa0'
    ctx.fillRect(-18, -3, 18, 7)
    ctx.restore()
  } else if (h.id === 'clock') {
    // 바닥의 깨진 손목시계 (반짝임)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.beginPath()
    ctx.ellipse(x + 44, y + 38, 36, 8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#4a3a2a'
    ctx.fillRect(x + 6, y + 18, 24, 10)
    ctx.fillRect(x + 58, y + 18, 24, 10)
    ctx.fillStyle = '#d8dde4'
    ctx.beginPath()
    ctx.arc(x + 44, y + 24, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#120b08'
    ctx.stroke()
    ctx.fillStyle = '#f6f1e2'
    ctx.beginPath()
    ctx.arc(x + 44, y + 24, 15, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#120b08'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x + 44, y + 24)
    ctx.lineTo(x + 44 - 5, y + 24 - 8)
    ctx.moveTo(x + 44, y + 24)
    ctx.lineTo(x + 44 + 2, y + 24 - 12)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(80,100,130,0.9)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(x + 36, y + 16)
    ctx.lineTo(x + 46, y + 26)
    ctx.lineTo(x + 54, y + 20)
    ctx.moveTo(x + 46, y + 26)
    ctx.lineTo(x + 42, y + 36)
    ctx.stroke()
  }
  // 아직 조사하지 않은 단서는 노랗게 깜빡인다
  if (!h.examined) {
    const a = 0.35 + 0.35 * Math.sin(t * 4 + x)
    ctx.strokeStyle = `rgba(255,214,90,${a})`
    ctx.lineWidth = 3
    ctx.setLineDash([8, 6])
    ctx.strokeRect(x - 4, y - 4, w + 8, hh + 8)
    ctx.setLineDash([])
  }
}

// 사건 2 증거 아이콘. 처리했으면 true
export function drawIcon(ctx, kind, cx, cy, s = 1) {
  const kinds = ['watch', 'cup', 'knife', 'gate', 'ledger', 'foot']
  if (!kinds.includes(kind)) return false
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'
  const ol = () => {
    ctx.lineWidth = 2.2
    ctx.strokeStyle = '#1f1620'
    ctx.stroke()
  }
  if (kind === 'watch') {
    ctx.fillStyle = '#6a4a2a'
    ctx.fillRect(-9, -26, 18, 52)
    ol()
    ctx.fillStyle = '#d8dde4'
    ctx.beginPath()
    ctx.arc(0, 0, 17, 0, Math.PI * 2)
    ctx.fill()
    ol()
    ctx.fillStyle = '#f6f1e2'
    ctx.beginPath()
    ctx.arc(0, 0, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#1f1620'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-4, -6)
    ctx.moveTo(0, 0)
    ctx.lineTo(2, -9)
    ctx.stroke()
    ctx.strokeStyle = '#5a7090'
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(-8, -9)
    ctx.lineTo(1, 1)
    ctx.lineTo(7, -4)
    ctx.moveTo(1, 1)
    ctx.lineTo(-3, 9)
    ctx.stroke()
  } else if (kind === 'cup') {
    ctx.fillStyle = '#f4f0e8'
    ctx.beginPath()
    ctx.ellipse(0, 14, 24, 7, 0, 0, Math.PI * 2)
    ctx.fill()
    ol()
    ctx.beginPath()
    ctx.moveTo(-16, -12)
    ctx.lineTo(16, -12)
    ctx.lineTo(12, 14)
    ctx.lineTo(-12, 14)
    ctx.closePath()
    ctx.fill()
    ol()
    ctx.beginPath()
    ctx.arc(19, 0, 7, -1.2, 1.2)
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = '#7a4a22'
    ctx.beginPath()
    ctx.ellipse(0, -12, 14, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#c0283a'
    ctx.beginPath()
    ctx.ellipse(11, -12, 5, 2.6, -0.6, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'knife') {
    ctx.save()
    ctx.rotate(-0.6)
    ctx.fillStyle = '#d8dde4'
    ctx.beginPath()
    ctx.moveTo(-6, -28)
    ctx.lineTo(0, -34)
    ctx.lineTo(6, -28)
    ctx.lineTo(4, 8)
    ctx.lineTo(-4, 8)
    ctx.closePath()
    ctx.fill()
    ol()
    ctx.fillStyle = '#6a4aa0'
    ctx.beginPath()
    ctx.roundRect(-6, 8, 12, 24, 3)
    ctx.fill()
    ol()
    ctx.fillStyle = '#c9a85c'
    ctx.fillRect(-9, 6, 18, 4)
    ctx.restore()
    ctx.fillStyle = '#7a4aa8'
    ctx.beginPath()
    ctx.arc(14, 20, 4, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'gate') {
    ctx.fillStyle = '#16181e'
    ctx.beginPath()
    ctx.roundRect(-26, -22, 52, 40, 4)
    ctx.fill()
    ol()
    ctx.fillStyle = '#0c2018'
    ctx.fillRect(-21, -17, 42, 26)
    ctx.fillStyle = '#6aff9a'
    for (let i = 0; i < 3; i++) ctx.fillRect(-17, -13 + i * 8, 26 - (i % 2) * 6, 3)
    ctx.fillStyle = '#e04a4a'
    ctx.beginPath()
    ctx.arc(16, 13, 2.4, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'ledger') {
    ctx.fillStyle = '#efe6c8'
    ctx.save()
    ctx.rotate(-0.1)
    ctx.beginPath()
    ctx.roundRect(-22, -24, 36, 46, 2)
    ctx.fill()
    ol()
    ctx.fillStyle = '#9c8a5c'
    for (let i = 0; i < 4; i++) ctx.fillRect(-16, -16 + i * 8, 24, 2)
    ctx.fillStyle = '#7a4aa8'
    ctx.fillRect(-16, 14, 18, 3)
    ctx.restore()
    ctx.fillStyle = '#efe6c8'
    for (let i = 0; i < 5; i++) ctx.fillRect(10 + i * 4, 4 + (i % 2) * 3, 2.4, 20)
  } else if (kind === 'foot') {
    ctx.fillStyle = '#6a4a2a'
    ctx.beginPath()
    ctx.ellipse(0, 6, 12, 20, 0.1, 0, Math.PI * 2)
    ctx.fill()
    ol()
    ctx.beginPath()
    ctx.ellipse(1, -20, 10, 7, 0.1, 0, Math.PI * 2)
    ctx.fill()
    ol()
    ctx.fillStyle = 'rgba(40,24,10,0.5)'
    for (let i = 0; i < 4; i++) ctx.fillRect(-6 + i * 4, 0, 2, 12)
  }
  ctx.restore()
  return true
}

// 사건 해결 장면에 서는 인물들
export const FINALE_CAST = [
  { id: 'park', x: 120, s: 1.1, mood: 'smile' },
  { id: 'seojin', x: 290, s: 1.2, mood: 'determined', pose: 'point' },
  { id: 'secretary', x: 450, s: 1.1, mood: 'defeated', pose: 'idle' },
  { id: 'butler', x: 600, s: 1.0, mood: 'defeated' },
  { id: 'son', x: 730, s: 1.0, mood: 'worried' },
  { id: 'hana', x: 830, s: 1.1, mood: 'cheer', pose: 'cheer' },
]
