// 플레이어 캐릭터 4명: 능력치 + 겉모습(선택 화면 미리보기) + 1인칭 소매·장갑 색
export const CHARS = [
  {
    id: 'raven', name: '레이븐', role: '돌격형', gender: '남',
    desc: '균형 잡힌 기본 캐릭터. 처음이라면 추천!',
    hp: 100, speed: 1, weapon: 1, gren: 2, knife: 1, sway: 1,
    perks: ['체력 100', '소총으로 시작', '수류탄 2개'],
    look: { uni: '#4a6b3e', vest: '#3a4a30', camo: true, skin: '#d9b48f', helmet: 'helmet', face: 'goggles', hair: null, light: null },
    sleeve: 0x3d6b48, glove: 0x2b2f38,
  },
  {
    id: 'hana', name: '하나', role: '저격형', gender: '여',
    desc: '스코프가 덜 흔들리는 명사수. 멀리서 머리를 노려요.',
    hp: 90, speed: 1, weapon: 3, gren: 2, knife: 1, sway: 0.4, sniperAmmo: 20,
    perks: ['저격총으로 시작', '스코프 흔들림 60% 감소', '저격 탄약 +20'],
    look: { female: true, hair: 'ponytail', hairCol: '#1a1210', uni: '#55604a', vest: '#3e4636', camo: true, skin: '#ecc8a8', helmet: 'beret', beretCol: '#2a3a2a', face: 'plain' },
    sleeve: 0x55604a, glove: 0x3a3226,
  },
  {
    id: 'doyun', name: '도윤', role: '중화기형', gender: '남',
    desc: '튼튼하고 수류탄이 많아요. 조금 느려요.',
    hp: 135, speed: 0.9, weapon: 2, gren: 4, knife: 1.2, sway: 1.2,
    perks: ['체력 135', '샷건으로 시작', '수류탄 4개', '이동 조금 느림'],
    look: { uni: '#8a7a5a', vest: '#5a4e36', camo: true, skin: '#c99a72', helmet: 'beanie', face: 'plain', beard: true, hairCol: '#2a1a10' },
    sleeve: 0x8a7a5a, glove: 0x3a3024,
  },
  {
    id: 'yuna', name: '유나', role: '기동형', gender: '여',
    desc: '빠르게 달리고 칼이 강해요. 체력은 조금 낮아요.',
    hp: 85, speed: 1.15, weapon: 1, gren: 2, knife: 1.7, sway: 1,
    perks: ['이동 15% 빠름', '칼 공격력 1.7배', '소총으로 시작', '체력 85'],
    look: { female: true, hair: 'bob', hairCol: '#5a3220', uni: '#2e3a5a', vest: '#222a40', camo: true, skin: '#f0cdb0', helmet: 'headset', face: 'plain' },
    sleeve: 0x2e3a5a, glove: 0x1e2230,
  },
]
