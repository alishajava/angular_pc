// 항구 사람들: 항구마다 주인·상점 점원·선원·의뢰인 4명.
// 초상화 그림은 public/portraits/<id>.webp 에 넣고 PORTRAIT_FILES 에 id를 적으면 대화 화면에 뜬다.
// (그림이 없으면 간단한 그림으로 대신 그린다)

// 지금 들어 있는 그림 파일 (없는 파일을 불러 404가 나지 않도록 목록으로 관리)
export const PORTRAIT_FILES = ['marco', 'dora', 'toby', 'nora', 'isabella', 'felix', 'bjorn', 'adrian', 'haru', 'mina', 'kai', 'rosa']

// look: 그림이 없을 때 쓰는 대체 그림 색 (hat이 null이면 모자 없음, long이면 긴 머리)
export const PEOPLE = {
  home: [
    {
      id: 'marco', role: 'owner', name: '마르코', title: '부두장',
      look: { skin: '#e0b48c', hat: '#3b5b8c', hair: '#7a7a7a', coat: '#3b5b8c', beard: true },
    },
    {
      id: 'dora', role: 'clerk', name: '도라', title: '잡화점 점원',
      look: { skin: '#f2cfae', hat: null, hair: '#7a3e1a', coat: '#c8643c', long: true },
      greet: '어서 오세요! 기항지 잡화점 도라예요. 뭐든 물어보세요~',
      chat: ['밧줄이랑 돛천은 늘 모자라요. 선장님들이 다 사 가시거든요!', '마르코 아저씨는 무뚝뚝해 보여도 정이 많아요.', '언젠가 저도 배를 타고 먼 항구에 가 보고 싶어요.'],
    },
    {
      id: 'toby', role: 'sailor', name: '토비', title: '견습 선원',
      look: { skin: '#f0c49a', hat: '#c03030', hair: '#c08040', coat: '#3a5a9a' },
      greet: '선장님! 저 토비예요. 언젠가 선장님 배에 태워 주세요!',
      chat: ['바다뱀은 배보다 빨라요. 바람이 안 좋으면 부스터로 도망쳐요!', '갑판 청소만 벌써 백 번째예요… 그래도 바다가 좋아요.', '등대 불빛이 보이면 기항지가 가까운 거예요.'],
    },
    {
      id: 'nora', role: 'client', name: '노라', title: '등대지기',
      look: { skin: '#e8c09a', hat: '#e8b830', hair: '#1c1c24', coat: '#e8b830' },
      greet: '선장님, 부탁이 있어요. 요즘 바다뱀 때문에 고깃배들이 나가질 못해요.',
      chat: ['등대 꼭대기에서는 바다가 다 보여요. 괴물 그림자까지요.', '밤마다 불을 켜는 게 제 일이에요. 하루도 거른 적 없죠.'],
      bounty: { kind: 'serpent', need: 2, reward: 150, story: '바다뱀 2마리만 쫓아 주시면 마을 어부들이 다시 바다로 나갈 수 있어요.' },
    },
  ],
  north: [
    {
      id: 'isabella', role: 'owner', name: '이사벨라', title: '상인 길드장',
      look: { skin: '#f0cfae', hat: '#a03a5a', hair: '#3a2418', coat: '#a03a5a', long: true },
    },
    {
      id: 'felix', role: 'clerk', name: '펠릭스', title: '길드 상점 서기',
      look: { skin: '#f2d0b0', hat: null, hair: '#d8b060', coat: '#3f7a4a', glasses: true },
      greet: '길드 상점입니다. 장부에 적힌 숫자라면 무엇이든 알려 드리죠.',
      chat: ['이사벨라 님은 숫자 하나 틀리는 것도 용서 안 하세요…', '모피는 비싸지만 북쪽에선 잘 팔리지 않아요. 남쪽으로 가져가세요.', '장부 정리하다 보면 하루가 금방 가요.'],
    },
    {
      id: 'bjorn', role: 'sailor', name: '비요른', title: '노련한 갑판장',
      look: { skin: '#e8b890', hat: null, hair: '#e0c060', coat: '#6a4a2a', beard: true },
      greet: '허허, 새파란 선장이로군. 바다 얘기라면 내가 좀 알지.',
      chat: ['대왕문어 먹물을 맞으면 배가 느려진다. 정면으로 붙지 말게.', '젊을 땐 심해왕과 마주친 적도 있지. 이 흉터가 그 증거야.', '철갑 장갑을 두르면 괴물 이빨이 덜 아프다네.'],
    },
    {
      id: 'adrian', role: 'client', name: '아드리안', title: '해양 학자',
      look: { skin: '#f0d8c0', hat: null, hair: '#e8e8e8', coat: '#4a4a6a', glasses: true },
      greet: '오, 선장! 마침 잘 왔소. 연구를 도와줄 용감한 사람이 필요했지.',
      chat: ['대왕문어의 먹물은 잉크로 쓰면 천 년은 간다오.', '바다 괴물은 항구 불빛을 싫어하지. 그래서 항구 근처는 안전한 게요.'],
      bounty: { kind: 'kraken', need: 1, reward: 170, story: '대왕문어 한 마리를 퇴치해 먹물 표본을 구해 주시오. 연구비로 넉넉히 드리리다.' },
    },
  ],
  west: [
    {
      id: 'haru', role: 'owner', name: '하루', title: '선술집 주인',
      look: { skin: '#d9a878', hat: '#6a5a2a', hair: '#1c1c24', coat: '#6a5a2a' },
    },
    {
      id: 'mina', role: 'clerk', name: '미나', title: '선술집 매점 담당',
      look: { skin: '#f0c8a0', hat: null, hair: '#e07a30', coat: '#7a3a5a', long: true },
      greet: '어서 와요! 술은 하루 아저씨, 물건은 저 미나한테 사요~',
      chat: ['선원들은 취하면 비싼 정보도 공짜로 흘려요. 후후.', '서쪽 항구 향신료는 싸요! 이건 비밀인데…', '언젠가 제 가게를 차릴 거예요.'],
    },
    {
      id: 'kai', role: 'sailor', name: '카이', title: '작살잡이',
      look: { skin: '#c88a5a', hat: '#2a6a7a', hair: '#2a2a2a', coat: '#2a6a7a' },
      greet: '작살 쓸 줄 아나? 괴물 사냥이라면 나한테 물어.',
      chat: ['작살은 괴물을 느리게 만든다. 맞히고 나서 대포로 마무리해.', '심해왕은 괴물 다섯 마리쯤 잡으면 냄새를 맡고 올라오지.', '내 작살은 아버지한테 물려받은 거다.'],
    },
    {
      id: 'rosa', role: 'client', name: '로사', title: '늙은 어부',
      look: { skin: '#d8b090', hat: null, hair: '#c8c8c8', coat: '#5a6a4a' },
      greet: '젊은 선장, 이 늙은이 이야기 좀 들어 주겠나.',
      chat: ['예전엔 이 바다가 참 평화로웠지.', '내 배는 바다뱀한테 반쪽이 났다오. 그래도 살아 돌아왔지.'],
      bounty: { kind: 'any', need: 3, reward: 230, story: '바다 괴물이 너무 많아졌어. 아무 괴물이나 세 마리만 잡아 주게나.' },
    },
  ],
  // 새 항구 (먼바다): 그림 파일이 없어 간단한 그림으로 그려진다
  east: [
    {
      id: 'layla', role: 'owner', name: '라일라', title: '동쪽 무역항 총독',
      look: { skin: '#c8905a', hat: '#d8a030', hair: '#2a1a10', coat: '#2a6a8a', long: true },
    },
    {
      id: 'serena', role: 'client', name: '세레나', title: '해군 대위',
      look: { skin: '#f0d0b0', hat: '#1a2a4a', hair: '#c83a2a', coat: '#1a2a4a' },
      greet: '선장, 해적 때문에 무역선이 털리고 있다. 해군만으로는 손이 모자라.',
      chat: ['해적은 궁지에 몰리면 백기를 든다. 그때 배를 대면 통째로 나포할 수 있지.', '먼바다로 갈수록 해적이 많다. 두 척씩 몰려다니기도 해.', '군함 프리깃이라면 해적쯤은 문제없지.'],
      bounty: { kind: 'pirate', need: 2, reward: 260, story: '해적선 두 척만 처리해 주게. 침몰이든 나포든 상관없다.' },
    },
  ],
  south: [
    {
      id: 'moana', role: 'owner', name: '모아나', title: '남쪽 섬마을 촌장',
      look: { skin: '#a8703a', hat: null, hair: '#1a1410', coat: '#e86a3a', long: true },
    },
    {
      id: 'tane', role: 'client', name: '타네', title: '진주 잡이',
      look: { skin: '#9a6a3a', hat: '#3a8a6a', hair: '#1a1410', coat: '#3a8a6a' },
      greet: '형제여, 대왕문어가 진주밭을 휘젓고 다녀. 잠수를 못 하겠어.',
      chat: ['남서쪽 바다 어딘가에 옛 난파선이 가라앉아 있대. 반짝이는 게 보이면 가 봐.', '섬마을 모피는 북쪽에서 비싸게 팔려.', '밤엔 등대 불빛만 믿고 가면 돼.'],
      bounty: { kind: 'kraken', need: 2, reward: 240, story: '대왕문어 두 마리만 쫓아 주면 진주밭이 살아나. 보수는 섭섭지 않게!' },
    },
  ],
}

export const ROLE_LABEL = { owner: '항구 주인', clerk: '상점', sailor: '선원', client: '의뢰인' }
export const BOUNTY_KIND = { serpent: '바다뱀', kraken: '대왕문어', pirate: '해적선', any: '아무 괴물' }

// 같은 의뢰인에게 여러 번 받으면 조금씩 어려워지고 보수도 오른다
export function bountyFor(person, done = 0) {
  const b = person.bounty
  return { kind: b.kind, need: b.need + done, reward: b.reward + done * 60, giverId: person.id }
}
