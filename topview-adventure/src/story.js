// 탑뷰 어드벤처 스토리 모듈: 퀘스트 단계(flags/inventory)에 따라 바뀌는 대사와 목표.
// h(헬퍼)는 main.js가 넘겨 준다:
//   h.flag(name) / h.set(name) / h.has(item) / h.add(item) / h.remove(item)
//   h.say(speaker, text, cb) / h.seq(speaker, [lines], cb) / h.ask(speaker, text, [{label, cb}])
//   h.sfx / h.tryAssemble(cb) / h.moveCat() / h.finish(kind)
// 각 TALKS 함수는 대사를 처리했으면 true, 기본 대사를 쓰려면 false를 돌려준다.

export const PIECES = ['map1', 'map2', 'map3']

export const ITEM_INFO = {
  key: { name: '낡은 열쇠', msg: '낡은 열쇠를 주웠다. 손잡이에 "창고용"이라고 새겨져 있다.' },
  gear: { name: '톱니바퀴', msg: '숲 빈터 구석에서 반짝이는 톱니바퀴를 주웠다. 왠지 발명가의 물건 같다.' },
  glasses: { name: '둥근 안경', msg: '바닥에 떨어진 둥근 안경을 주웠다. 다리에 "할머니 것. 만지지 마시오"라고 적혀 있다.' },
  map1: { name: '지도 조각', msg: '' },
  map2: { name: '지도 조각', msg: '' },
  map3: { name: '지도 조각', msg: '' },
  map: { name: '완성된 지도', msg: '' },
}

const piecesOf = (h) => PIECES.filter((p) => h.has(p)).length
const gotAll = (h) => h.flag('gaveCat') && h.flag('gaveGear') && h.flag('gaveGlasses')

export const TALKS = {
  // 정신없는 마을 사람
  V(h) {
    if (h.flag('mapDone')) {
      h.say('정신없는 마을 사람', '지도 완성하셨어요? 어머, 저는 그 종이 한 조각 본 적도 없는데. 아, "철수"가 단서라고요? 우리 마을에 철수가 둘 있어요. 한 명은 화분이고요.')
      return true
    }
    if (h.flag('mapQuest')) {
      h.say('정신없는 마을 사람', '지도는 세 사람이 나눠 갖고 있대요. 저는 아니에요. 저는 그냥 20년째 지나가는 사람이에요. 우물 쪽 꼬마한테 먼저 말 걸어 보세요.')
      return true
    }
    if (h.flag('sock')) {
      h.seq('정신없는 마을 사람', [
        '상자 속에 양말이요? 아, 그거 마을 전통이에요. 모험가가 오면 양말을 넣어 두는 거죠. 보물? 그런 말은 한 적 없는데요.',
        '...아, 맞다. 숲지기가 메모 뒷면 얘기를 하던 것 같은데. 그 사람한테 가서 물어보세요. 심심해서 뭐든 말해 줄 거예요.',
      ])
      return true
    }
    if (h.has('key')) {
      h.say('정신없는 마을 사람', '열쇠 찾으셨네요! 숲지기네 문은 열쇠를 보여 주면 열려요. 안 보여 줘도 열리긴 하는데, 분위기가 중요하잖아요.')
      return true
    }
    return false
  },

  // 심심한 숲지기
  W(h) {
    if (h.flag('sock') && !h.flag('mapQuest')) {
      h.seq('심심한 숲지기', [
        '메모 뒷면을 봤다고? ...흠, 그럼 어쩔 수 없지. 그 상자는 마흔 해 전에 마을 어른들이 만든 거야.',
        '진짜 보물은 따로 묻어 뒀어. 그 위치를 적은 지도를 세 조각으로 찢어서 세 사람에게 맡겼지. 상자는 미끼야. 욕심만 많은 모험가를 걸러 내려고.',
        '지금 조각을 가진 사람은 우물 옆 꼬마 보리, 졸린 발명가, 그리고 할머니. 달라고만 하면 안 줄걸? 부탁을 들어줘 봐.',
        '아, 그리고 상자 안 양말은 내 거야. 내가 매년 새 양말을 넣어 두거든. 전통이니까. ...진짜로.',
      ], () => {
        h.set('mapQuest')
        h.tryAssemble()
      })
      return true
    }
    if (h.flag('mapDone')) {
      h.seq('심심한 숲지기', [
        '지도 완성했네? 글씨 읽어 봤어? "철수가 지켜보는 곳, 땅 속에." 철수가 누군진 나도 몰라.',
        '근데 마을 사람 이름이 아닐 수도 있어. 이름 붙이는 걸 좋아하는 사람이 있거든. 화분이라든가, 돌멩이라든가.',
      ])
      return true
    }
    if (h.flag('mapQuest')) {
      const n = piecesOf(h) + (h.has('map') ? 3 : 0)
      const need = []
      if (!h.flag('gaveCat')) need.push('우물 옆 꼬마(잃어버린 고양이)')
      if (!h.flag('gaveGear')) need.push('발명가(빠진 톱니바퀴)')
      if (!h.flag('gaveGlasses')) need.push('할머니(잃어버린 안경)')
      h.say('심심한 숲지기', `지도 조각은 ${n}/3. 남은 부탁: ${need.join(', ')}. 다들 뭔가 잃어버렸네. 이 동네는 왜 이렇게 물건을 잘 잃어버리는지.`)
      return true
    }
    return false
  },

  // 인심 좋은 할머니
  M(h) {
    if (h.flag('mapDone') && !h.flag('grannyHint')) {
      h.set('grannyHint')
      h.seq('인심 좋은 할머니', [
        '지도를 맞췄다고? 어머, 그 종이... 영감이 남긴 거네. 영감은 입이 무거워서 비밀을 전부 종이에 적었지.',
        '내가 좀 알려 주자면... 우리 집 화분들 이름은 철수, 영희, 민수야. 그중에 철수가 제일 오래 우리 집 벽을 지켜봤단다. 철수는 안쪽 벽 쪽에 있어.',
      ])
      return true
    }
    if (h.flag('mapQuest') && !h.flag('gaveGlasses')) {
      if (h.has('glasses')) {
        h.remove('glasses')
        h.set('gaveGlasses')
        h.sfx.good()
        h.seq('인심 좋은 할머니', [
          '어머, 내 안경! 이제 좀 보이네. ...어머, 손님 머리가 새집이네.',
          '고마워요. 약속한 거예요, 오래된 종이 조각. 영감이 남긴 건데 나는 글씨를 못 읽겠더라고.',
        ], () => {
          h.add('map3')
          h.sfx.pickup()
          h.say('시스템', '할머니에게서 지도 조각을 받았다.', () => h.tryAssemble())
        })
      } else {
        h.say('인심 좋은 할머니', '지도 조각? 있지, 영감이 남긴 거. 근데 안경이 없어서 어디 뒀는지 몰라. 발명가네 놀러 갔다가 벗어 놓은 것 같은데... 찾아 주면 줄게요.')
      }
      return true
    }
    if (h.flag('gaveGlasses') && !h.flag('mapDone')) {
      h.say('인심 좋은 할머니', '안경 덕분에 세상이 선명해. 어머, 발명가 집 벽지가 저런 색이었어?')
      return true
    }
    if (h.flag('mapDone')) {
      h.say('인심 좋은 할머니', '철수한테 너무 세게 말하진 말아요. 걔가 예민해서.')
      return true
    }
    return false
  },

  // 졸린 발명가
  N(h) {
    if (h.flag('mapQuest') && !h.flag('gaveGear')) {
      if (h.has('gear')) {
        h.remove('gear')
        h.set('gaveGear')
        h.sfx.good()
        h.seq('졸린 발명가', [
          '이거다! 톱니바퀴! 이게 왜 숲 빈터에...? 아, 기계가 도망쳤구나. 요즘 애들은 말을 안 들어.',
          '약속대로 지도 조각이에요. 사실 이게 뭔지 모르고 서랍 속에서 책받침으로 쓰고 있었어요.',
        ], () => {
          h.add('map2')
          h.sfx.pickup()
          h.say('시스템', '발명가에게서 지도 조각을 받았다.', () => h.tryAssemble())
        })
      } else {
        h.say('졸린 발명가', '지도 조각? 있어요, 서랍에. 근데 제 기계 톱니바퀴 하나가 빠져서 기계가 안 움직여요. 숲 빈터 쪽으로 굴러간 것 같은데... 아, 바닥에 떨어진 안경은 제 거 아니에요. 가져가세요.')
      }
      return true
    }
    if (h.flag('gaveGear') && !h.flag('mapDone')) {
      h.say('졸린 발명가', '기계가 다시 돌아가요! 근데 열쇠를 못 찾네요. 기계가 자기 자신을 찾고 있어요.')
      return true
    }
    if (h.flag('mapDone')) {
      h.say('졸린 발명가', '지도 완성하셨어요? 제 기계도 철수 방향을 가리키던데... 기계가 시키는 건 믿으면 안 되죠.')
      return true
    }
    return false
  },

  // 꼬마 보리 (마을, 우물 근처)
  kid(h) {
    if (!h.flag('kidAsked')) {
      h.set('kidAsked')
      h.seq('꼬마 보리', [
        '저기요, 저기요! 우리 고양이 두부가 없어졌어요. 하얀 털에 까만 점 하나!',
        '숲 쪽으로 간 것 같아요. 찾아 주시면 제 보물 1호를 드릴게요. 진짜 대단한 거예요.',
      ])
      return true
    }
    if (!h.flag('catFound')) {
      h.say('꼬마 보리', '두부 아직이에요? 걔 이름이 두부인데 성격은 하나도 두부 같지 않아요. 막 도망가고 그래요.')
      return true
    }
    if (!h.flag('gaveCat')) {
      h.set('gaveCat')
      h.sfx.good()
      h.seq('꼬마 보리', [
        '두부!!! 어디 갔었어! ...고마워요, 아저씨. 아니, 아줌마. 아니... 아무튼요!',
        '약속한 보물 1호예요. 땅에서 주운 종이인데 아무도 안 읽어서 내가 갖고 있었어요.',
      ], () => {
        h.add('map1')
        h.sfx.pickup()
        h.say('시스템', '보리에게서 찢어진 종이 조각을 받았다.', () => h.tryAssemble())
      })
      return true
    }
    h.say('꼬마 보리', '두부가 요즘 저만 졸졸 따라다녀요. 밥은 할머니네 가서 먹으면서요. 배신자.')
    return true
  },

  // 고양이 두부 (숲 → 구출되면 마을)
  cat(h) {
    if (!h.flag('kidAsked')) {
      h.say('하얀 고양이', '냐옹. (목걸이에 "보리네 두부"라고 적혀 있다. 보리가 누구지?)')
      return true
    }
    if (!h.flag('catFound')) {
      h.set('catFound')
      h.sfx.good()
      h.say('두부', '냐옹~ (두부는 한참 쳐다보다가 슬쩍 마을 쪽으로 걸어가기 시작했다. 따라오라는 걸까?)', () => h.moveCat())
      return true
    }
    h.say('두부', '냐옹. (골골골)')
    return true
  },

  // 팻말
  C(h) {
    if (h.flag('mapQuest')) {
      h.say('낡은 팻말', '뒷면에 누가 적어 놨다. "지도는 3등분. 욕심내지 말 것. —영감"')
      return true
    }
    return false
  },
}

export const FLAVOR_ALT = {
  village: (h) => {
    if (h.flag('mapQuest') && !h.flag('mapDone')) {
      const need = []
      if (!h.flag('gaveCat')) need.push('고양이')
      if (!h.flag('gaveGear')) need.push('톱니바퀴')
      if (!h.flag('gaveGlasses')) need.push('안경')
      if (need.length) return { speaker: '우물', text: `들여다보니 메아리가 돌아온다. "...${need.join('... ')}..." 누군가 장난치고 있다. 아니, 어쩌면 진짜 힌트일지도.` }
    }
    return null
  },
  forest: (h) => (h.flag('sock') ? { speaker: '버섯', text: '버섯 갓에 작은 글씨: "이건 힌트 아님." 오히려 수상하다.' } : null),
}

export function objective(h) {
  if (h.flag('dug')) return '금화를 어떻게 할지 정하자'
  if (h.flag('mapDone') && !h.flag('dug')) return '지도: "철수가 지켜보는 곳, 땅 속에." — 할머니 집에서 철수를 찾아라'
  if (h.flag('mapQuest')) {
    const n = piecesOf(h) + (h.has('map') ? 3 : 0)
    const need = []
    if (!h.flag('gaveCat')) need.push(h.flag('kidAsked') ? (h.flag('catFound') ? '보리에게 두부 데려가기' : '숲에서 두부 찾기') : '우물 옆 꼬마')
    if (!h.flag('gaveGear')) need.push(h.has('gear') ? '발명가에게 톱니바퀴 주기' : '빈터의 톱니바퀴')
    if (!h.flag('gaveGlasses')) need.push(h.has('glasses') ? '할머니에게 안경 주기' : '발명가 집의 안경')
    return `지도 조각 ${n}/3 — ${need.join(' / ')}`
  }
  if (h.flag('sock')) return '상자 메모 뒷면의 뜻을 숲지기에게 물어보자'
  if (h.has('key')) return '숲 문을 지나 빈터의 보물 상자를 열자'
  return '마을 풀밭에서 열쇠를 찾자'
}

export const ENDINGS = {
  share: {
    title: '— END · 마을의 잔치 —',
    lines: [
      '금화는 우물을 고치고 잔치를 여는 데 쓰였다.',
      '우물 메아리가 이제는 이렇게 말한다. "...고마워요..."',
      '상자 속 양말은 새 전통이 되었다. 이제 한 켤레가 아니라 한 켤레씩.',
    ],
  },
  keep: {
    title: '— END · 철수는 다 봤다 —',
    lines: [
      '금화를 챙겨 몰래 마을을 떠났다.',
      '등 뒤에서 할머니의 목소리가 들린다. "철수가 다 봤어."',
      '그 후로 화분 앞을 지날 때마다 식은땀이 났다.',
    ],
  },
  bury: {
    title: '— END · 다음 모험가에게 —',
    lines: [
      '금화를 도로 묻고 그 위에 양말을 얹었다.',
      '숲지기는 이제 정말로 심심하지 않다. 다음 모험가가 올 테니까.',
      '지도는 세 조각으로 찢어서 다시 세 사람에게 맡겼다. 이번에는 우리가 미끼다.',
    ],
  },
}

// 할머니 집 철수 화분
export function dig(h) {
  if (!h.flag('mapDone')) return false
  if (h.flag('dug')) return false
  h.set('dug')
  h.sfx.fanfare()
  h.seq('철수', [
    '이름표에 "철수". 지도 글씨와 같은 필체다. 흙이 유난히 푸석하다.',
    '조심스레 흙을 파자 작은 상자가 나왔다. 안에는 금화 한 줌과 편지 한 장.',
    '"먼 훗날의 모험가에게. 이 마을은 작지만 따뜻하다. 그걸 알아본다면 이 금화의 주인이 될 자격이 있다. P.S. 철수를 괴롭히지 말 것."',
  ], () => {
    h.ask('시스템', '금화를 어떻게 할까?', [
      { label: '마을 사람들과 나눈다', cb: () => h.finish('share') },
      { label: '몰래 챙겨 떠난다', cb: () => h.finish('keep') },
      { label: '도로 묻고 양말을 얹는다', cb: () => h.finish('bury') },
    ])
  })
  return true
}
