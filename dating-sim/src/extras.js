// 동아리 연애 시뮬 추가 기능: 선물 · 장소 미니게임 · 밤 메신저 · 우정/솔로 엔딩 · 회상 모드 · 대사 기록(백로그)
// main.js 가 initExtras(api)로 캐릭터·배경·초상화 함수를 넘겨준다.

let api = { chars: [], applyBackground: () => {}, renderPortrait: () => '', sfx: null, formatDialogue: (t) => t }
export function initExtras(a) {
  api = { ...api, ...a }
  injectStyle()
}
const NAME = { daeun: '다은', seojun: '서준', ria: '리아', eunseo: '은서', haram: '하람' }
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// ================================================================ 선물
export const GIFTS = [
  { id: 'flower', name: '꽃다발', icon: '💐', price: 12 },
  { id: 'choco', name: '수제 초콜릿', icon: '🍫', price: 10 },
  { id: 'film', name: '필름 롤 세트', icon: '🎞️', price: 15 },
  { id: 'novel', name: '고전 소설', icon: '📚', price: 14 },
  { id: 'pick', name: '기타 피크 세트', icon: '🎸', price: 10 },
  { id: 'muffler', name: '니트 머플러', icon: '🧣', price: 18 },
  { id: 'mug', name: '머그컵', icon: '☕', price: 12 },
  { id: 'lipbalm', name: '립밤 세트', icon: '💄', price: 14 },
]
// love: +4, like: +2, hate: -1, 나머지 +1
const TASTE = {
  daeun: { love: ['film'], like: ['choco', 'flower'], hate: ['novel'], loveLine: '필름이다! 선배 이거 비싼 거잖아요… 다음 사진은 무조건 선배 먼저 찍을게요!', hateLine: '아… 책이네요. 고마운데, 저 글자 많으면 바로 졸아요… 헤헤.' },
  seojun: { love: ['novel'], like: ['mug', 'muffler'], hate: ['flower'], loveLine: '…이 판본, 구하기 힘든 건데. 어떻게 알았어? …고맙다. 진짜로.', hateLine: '꽃…? 어, 고마워. 근데 이거 어디다 둬야 할지 모르겠다.' },
  ria: { love: ['pick'], like: ['choco', 'flower'], hate: ['muffler'], loveLine: '와아, 피크! 무대에서 선배 피크로 연주할게요. 이건 부적이에요, 부적!', hateLine: '머플러… 무대에선 목이 답답해서 잘 안 해요. 그래도 마음은 받을게요!' },
  eunseo: { love: ['mug'], like: ['novel', 'muffler'], hate: ['pick'], loveLine: '…이 머그컵, 스터디룸에 두고 매일 쓸게요. 볼 때마다 선배 생각나겠다.', hateLine: '기타 피크…? 저 악기는 하나도 못 하는데… 책갈피로 써 볼게요.' },
  haram: { love: ['lipbalm'], like: ['muffler', 'flower'], hate: ['mug'], loveLine: '이 색 완전 제 취향이에요! 선배, 코디 공부 좀 했죠? 런웨이 때 바를게요.', hateLine: '머그컵… 집에 열 개는 있는데. 헤헤, 그래도 선배가 준 거니까 하나 더!' },
}
export function giftReaction(chId, giftId) {
  const t = TASTE[chId]
  const g = GIFTS.find((x) => x.id === giftId)
  if (t.love.includes(giftId)) return { delta: 4, good: true, line: t.loveLine }
  if (t.hate.includes(giftId)) return { delta: -1, good: false, line: t.hateLine }
  if (t.like.includes(giftId)) return { delta: 2, good: true, line: `${g.name}! 고마워요, 선배. 잘 쓸게요.` }
  return { delta: 1, good: false, line: `${g.name}… 고마워요. 마음만으로도 좋아요.` }
}

// 선물 고르기 / 가게 창 (모달). onPick(giftId) 은 고른 선물 id
export function openGiftPicker(state, { mode = 'give', onPick, onClose } = {}) {
  const wrap = document.createElement('div')
  wrap.className = 'ds-modal'
  const draw = () => {
    const items = mode === 'shop' ? GIFTS : GIFTS.filter((g) => (state.bag[g.id] || 0) > 0)
    wrap.innerHTML = `<div class="ds-box">
      <h3>${mode === 'shop' ? '🎁 선물 가게' : '🎁 어떤 선물을 줄까?'} <small>용돈 ${state.money}원</small></h3>
      ${items.length ? '' : `<p class="ds-hint">${mode === 'shop' ? '' : '가방이 비어 있어요. 산책 화면의 선물 가게에서 살 수 있어요.'}</p>`}
      <div class="ds-grid">${items.map((g, i) => `<button class="ds-item" data-id="${g.id}"><span class="ic">${g.icon}</span><b>${i + 1}. ${g.name}</b><small>${mode === 'shop' ? `${g.price}원 · 가진 것 ${state.bag[g.id] || 0}` : `${state.bag[g.id]}개`}</small></button>`).join('')}</div>
      <p class="ds-msg"></p>
      <button class="ds-close">닫기 (Esc)</button></div>`
    wrap.querySelectorAll('.ds-item').forEach((b) => (b.onclick = () => pick(b.dataset.id)))
    wrap.querySelector('.ds-close').onclick = close
  }
  const pick = (id) => {
    const g = GIFTS.find((x) => x.id === id)
    if (mode === 'shop') {
      if (state.money < g.price) {
        wrap.querySelector('.ds-msg').textContent = `용돈이 부족해요 (${g.price}원 필요). 장소 미니게임으로 벌 수 있어요!`
        return
      }
      state.money -= g.price
      state.bag[id] = (state.bag[id] || 0) + 1
      api.sfx?.good()
      draw()
      wrap.querySelector('.ds-msg').textContent = `${g.icon} ${g.name}을(를) 샀어요!`
      return
    }
    close()
    onPick?.(id)
  }
  const onKey = (e) => {
    if (e.key === 'Escape') return close()
    const n = Number(e.key)
    const btn = wrap.querySelectorAll('.ds-item')[n - 1]
    if (btn) {
      e.stopPropagation()
      btn.click()
    }
  }
  function close() {
    document.removeEventListener('keydown', onKey, true)
    wrap.remove()
    onClose?.()
  }
  document.addEventListener('keydown', onKey, true)
  draw()
  document.getElementById('app').appendChild(wrap)
}

// ================================================================ 장소 미니게임 (용돈 벌기)
export const SPOT_GAMES = {
  cafe: { kind: 'latte', name: '라떼 아트' },
  stage: { kind: 'rhythm', name: '리듬 연습' },
  library: { kind: 'quiz', name: '도서관 퀴즈' },
  reading: { kind: 'quiz', name: '독서 퀴즈' },
  gallery: { kind: 'photo', name: '스냅 사진' },
}
const QUIZ = [
  ['무지개의 색은 모두 몇 가지일까요?', ['5가지', '7가지', '9가지'], 1],
  ['한글을 만든 왕은?', ['세종대왕', '태조', '정조'], 0],
  ['물이 얼기 시작하는 온도는?', ['0℃', '10℃', '100℃'], 0],
  ['지구에서 가장 큰 바다는?', ['대서양', '인도양', '태평양'], 2],
  ['『어린 왕자』의 작가는?', ['생텍쥐페리', '헤밍웨이', '톨스토이'], 0],
  ['피아노 건반은 보통 몇 개?', ['66개', '88개', '108개'], 1],
  ['태양계에서 가장 큰 행성은?', ['토성', '목성', '지구'], 1],
  ['사진기의 빛이 들어오는 구멍을 조절하는 것은?', ['조리개', '셔터 버튼', '렌즈 캡'], 0],
  ['1년은 보통 며칠?', ['355일', '365일', '375일'], 1],
  ['우리나라의 국화(나라꽃)는?', ['진달래', '개나리', '무궁화'], 2],
  ['악보에서 "아주 세게"를 뜻하는 기호는?', ['pp', 'mf', 'ff'], 2],
  ['빨강과 파랑을 섞으면?', ['보라', '초록', '주황'], 0],
]

// 미니게임 하나를 띄우고, 끝나면 onDone({ score, max, money }) 를 부른다
export function runMinigame(kind, title, onDone) {
  const wrap = document.createElement('div')
  wrap.className = 'ds-modal mg'
  wrap.innerHTML = `<div class="ds-box mg-box"><h3>${esc(title)}</h3><canvas width="640" height="320"></canvas><p class="mg-help"></p><div class="mg-quiz"></div></div>`
  document.getElementById('app').appendChild(wrap)
  const cv = wrap.querySelector('canvas')
  const g = cv.getContext('2d')
  const help = wrap.querySelector('.mg-help')
  let alive = true
  let score = 0
  let max = 5
  let input = false
  const keys = (e) => {
    if (e.repeat) return
    if (e.key === ' ' || e.key === 'Enter') {
      input = true
      e.preventDefault()
      e.stopPropagation()
    }
    if (kind === 'rhythm') {
      const lane = { d: 0, f: 1, j: 2, k: 3 }[e.key.toLowerCase()]
      if (lane !== undefined) {
        hitLane(lane)
        e.stopPropagation()
      }
    }
    if (e.key === 'Escape') finish()
  }
  document.addEventListener('keydown', keys, true)
  cv.addEventListener('pointerdown', (e) => {
    if (kind === 'rhythm') {
      const r = cv.getBoundingClientRect()
      hitLane(Math.floor(((e.clientX - r.left) / r.width) * 4))
    } else input = true
  })
  function finish() {
    if (!alive) return
    alive = false
    document.removeEventListener('keydown', keys, true)
    const money = Math.round(5 + (score / max) * 20)
    g.fillStyle = 'rgba(20,10,30,0.82)'
    g.fillRect(0, 0, 640, 320)
    g.fillStyle = '#fff'
    g.font = 'bold 30px sans-serif'
    g.textAlign = 'center'
    g.fillText(`${score} / ${max}`, 320, 140)
    g.font = '18px sans-serif'
    g.fillStyle = '#ffd76a'
    g.fillText(`용돈 +${money}원!`, 320, 180)
    api.sfx?.good()
    setTimeout(() => {
      wrap.remove()
      onDone?.({ score, max, money })
    }, 1300)
  }

  // ---- 라떼 아트 / 스냅 사진: 움직이는 표시가 가운데에 올 때 Space
  if (kind === 'latte' || kind === 'photo') {
    help.textContent = kind === 'latte' ? '움직이는 우유 줄기가 가운데(초록)에 오면 Space 또는 클릭! 5번' : '고양이가 사진 틀 안에 들어오면 Space 또는 클릭! 5번 찍어요'
    let tries = 0
    let t = 0
    let flash = 0
    let last = performance.now()
    const hearts = []
    const loop = (now) => {
      if (!alive) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      t += dt * (1.6 + tries * 0.25)
      const x = 320 + Math.sin(t * 2.2) * 260 * (kind === 'photo' ? 0.9 : 1)
      const y = kind === 'photo' ? 170 + Math.sin(t * 3.1) * 70 : 190
      g.clearRect(0, 0, 640, 320)
      if (kind === 'latte') {
        g.fillStyle = '#f6efe6'
        g.fillRect(0, 0, 640, 320)
        g.fillStyle = '#8a5a3a'
        g.beginPath()
        g.ellipse(320, 130, 120, 70, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#c89a6a'
        g.beginPath()
        g.ellipse(320, 130, 100, 56, 0, 0, Math.PI * 2)
        g.fill()
        hearts.forEach((h, i) => {
          g.fillStyle = '#fff6ea'
          g.font = `${26 + i * 6}px sans-serif`
          g.textAlign = 'center'
          g.fillText('♥', 320, 150 - i * 4)
        })
        g.fillStyle = '#ddd'
        g.fillRect(40, 250, 560, 18)
        g.fillStyle = '#7ad48a'
        g.fillRect(320 - 34, 250, 68, 18)
        g.fillStyle = '#fff'
        g.fillRect(x - 4, 240, 8, 38)
      } else {
        g.fillStyle = '#d8e8f0'
        g.fillRect(0, 0, 640, 320)
        g.fillStyle = '#9ac08a'
        g.fillRect(0, 250, 640, 70)
        g.font = '44px sans-serif'
        g.textAlign = 'center'
        g.fillText('🐈', x, y + 16)
        g.strokeStyle = '#222'
        g.lineWidth = 3
        g.strokeRect(320 - 55, 170 - 45, 110, 90)
      }
      if (flash > 0) {
        flash -= dt
        g.fillStyle = `rgba(255,255,255,${flash * 2})`
        g.fillRect(0, 0, 640, 320)
      }
      g.fillStyle = '#333'
      g.font = 'bold 16px sans-serif'
      g.textAlign = 'left'
      g.fillText(`${tries}/5 · 성공 ${score}`, 14, 24)
      if (input) {
        input = false
        tries++
        flash = 0.25
        const ok = kind === 'latte' ? Math.abs(x - 320) < 38 : Math.abs(x - 320) < 52 && Math.abs(y - 170) < 42
        if (ok) {
          score++
          hearts.push(1)
          api.sfx?.pickup?.()
        }
        if (tries >= 5) return setTimeout(finish, 300)
      }
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    return
  }

  // ---- 리듬: 4줄로 내려오는 음표를 D F J K (또는 줄 클릭)로
  let notes = []
  function hitLane(lane) {
    const n = notes.find((q) => q.lane === lane && !q.done && Math.abs(q.y - 270) < 34)
    if (n) {
      n.done = true
      n.hit = true
      score++
      api.sfx?.pickup?.()
    }
  }
  if (kind === 'rhythm') {
    max = 16
    help.textContent = '음표가 아래 선에 닿을 때 D · F · J · K (또는 그 줄을 클릭)!'
    for (let i = 0; i < max; i++) notes.push({ lane: Math.floor(Math.random() * 4), y: -40 - i * 70, done: false })
    let last = performance.now()
    const loop = (now) => {
      if (!alive) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      g.fillStyle = '#1a1030'
      g.fillRect(0, 0, 640, 320)
      for (let l = 0; l < 4; l++) {
        g.fillStyle = l % 2 ? '#22163e' : '#281a48'
        g.fillRect(l * 160, 0, 160, 320)
        g.fillStyle = 'rgba(255,255,255,0.6)'
        g.font = 'bold 16px sans-serif'
        g.textAlign = 'center'
        g.fillText('DFJK'[l], l * 160 + 80, 310)
      }
      g.fillStyle = '#ff8fab'
      g.fillRect(0, 268, 640, 4)
      for (const n of notes) {
        n.y += dt * 190
        if (!n.done && n.y > 310) n.done = true
        if (n.done && !n.hit) continue
        g.fillStyle = n.hit ? 'rgba(255,215,106,0.5)' : '#ffd76a'
        g.beginPath()
        g.arc(n.lane * 160 + 80, n.y, n.hit ? 24 : 16, 0, Math.PI * 2)
        g.fill()
      }
      notes = notes.filter((n) => n.y < 340)
      g.fillStyle = '#fff'
      g.textAlign = 'left'
      g.fillText(`성공 ${score}`, 12, 22)
      if (!notes.length) return finish()
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    return
  }

  // ---- 퀴즈: 3문제, 1·2·3 또는 클릭
  max = 3
  cv.style.display = 'none'
  const qs = [...QUIZ].sort(() => Math.random() - 0.5).slice(0, 3)
  let qi = 0
  const box = wrap.querySelector('.mg-quiz')
  help.textContent = '1 · 2 · 3 또는 클릭으로 답하세요'
  const quizKey = (e) => {
    const n = Number(e.key)
    const b = box.querySelectorAll('button')[n - 1]
    if (b) {
      e.stopPropagation()
      b.click()
    }
  }
  document.addEventListener('keydown', quizKey, true)
  const show = () => {
    if (qi >= qs.length) {
      document.removeEventListener('keydown', quizKey, true)
      cv.style.display = ''
      box.innerHTML = ''
      return finish()
    }
    const [q, opts, ans] = qs[qi]
    box.innerHTML = `<p class="q">Q${qi + 1}. ${esc(q)}</p>${opts.map((o, i) => `<button class="ds-item">${i + 1}. ${esc(o)}</button>`).join('')}`
    box.querySelectorAll('button').forEach((b, i) => {
      b.onclick = () => {
        const ok = i === ans
        if (ok) score++
        b.classList.add(ok ? 'ok' : 'no')
        box.querySelectorAll('button')[ans].classList.add('ok')
        setTimeout(() => {
          qi++
          show()
        }, 650)
      }
    })
  }
  show()
}

// ================================================================ 밤 메신저
// min: 이 호감도 이상일 때 올 수 있는 메시지. 답장 [문장, 호감 변화, 상대 답]
const PHONE = {
  daeun: [
    { min: 3, msg: '선배! 오늘 하늘 봤어요? 노을 완전 예뻐서 찍었는데 보여드리고 싶어서 📷', replies: [['와 진짜 예쁘다. 다음엔 같이 찍으러 가자', 2, '진짜요?! 약속한 거예요! 🌅'], ['오 잘 찍었네', 0, '헤헤… 고마워요. 잘 자요, 선배!'], ['나도 오늘 노을 보면서 네 생각 했어', 3, '……선배 그런 말 갑자기 하면 반칙이에요. 😳']] },
    { min: 8, msg: '선배… 자요? 그냥, 내일 전시 준비 같이 해 주면 좋겠다 싶어서요. 부담이면 말고요!', replies: [['당연하지. 몇 시에 볼까?', 3, '아침 10시요! 늦으면 사진으로 박제할 거예요 😆'], ['내일은 좀 바쁠 것 같아', -1, '아… 그쵸. 괜찮아요! 혼자 해볼게요.']] },
  ],
  seojun: [
    { min: 3, msg: '아까 말한 책, 3장까지 읽었냐.', replies: [['응, 주인공이 너랑 좀 닮았더라', 3, '…어디가. 아니, 말하지 마. 생각해 보니까 알 것 같다.'], ['아직… 미안', 0, '그럴 줄 알았다. 천천히 읽어.']] },
    { min: 8, msg: '옥상 열려 있더라. …별 보러 갈 사람.', replies: [['지금 갈게. 따뜻한 거 사 갈게', 3, '…그래. 기다린다.'], ['내일 일찍 일어나야 해서 ㅠ', 0, '알았다. 잘 자라.']] },
  ],
  ria: [
    { min: 3, msg: '선배!!! 신곡 데모 녹음했어요 🎸 들어볼래요?? 솔직하게!!', replies: [['후렴이 진짜 좋다. 계속 흥얼거리게 돼', 3, '꺄아 진짜요?? 그 부분 선배 생각하면서 쓴 거예요!! …앗 아니 그게'], ['음… 조금 시끄러운 듯?', -1, '헐… 록이 원래 시끄러운 거예요 선배 🙄'], ['좋네!', 1, '고마워요! 내일 동아리방에서 라이브로 들려줄게요!']] },
    { min: 8, msg: '공연 전날이라 떨려서 잠이 안 와요… 선배 목소리 듣고 싶다', replies: [['전화할까? 내일 넌 최고일 거야', 3, '(10분 뒤) …고마워요. 이제 잘 수 있을 것 같아요. 🌙'], ['얼른 자! 컨디션이 중요해', 1, '네에… 잔소리 선배. 그래도 고마워요.']] },
  ],
  eunseo: [
    { min: 3, msg: '선배, 오늘 서점에서 선배가 좋아할 것 같은 책을 봤어요. …사진 보낼게요.', replies: [['오 이거 읽고 싶었어! 같이 읽을래?', 3, '…네. 저 이미 한 권 더 사 뒀어요.'], ['고마워, 나중에 볼게', 0, '네. 천천히요.']] },
    { min: 8, msg: '시험 공부하다가 문득… 선배는 지금 뭐 해요?', replies: [['너 생각하고 있었어', 3, '……공부 안 되게 왜 그래요. (웃음 이모티콘)'], ['나도 공부 중! 같이 힘내자', 2, '네! 끝나면 같이 카페 가요.']] },
  ],
  haram: [
    { min: 3, msg: '선배 내일 뭐 입어요? 제가 코디 짜 줄게요! 사진 보내 봐요 👗', replies: [['너한테 맡길게. 네 감각 믿어', 3, '꺄 맡겨 주세요!! 내일 선배 완전 바뀔 거예요 ✨'], ['그냥 대충 입을래', -1, '선배… 그게 제일 슬픈 말이에요 😭']] },
    { min: 8, msg: '런웨이 연습하는데… 선배가 객석에 있다고 생각하면 덜 떨려요.', replies: [['맨 앞줄에 앉아 있을게', 3, '약속이에요. 선배만 보고 걸을게요.'], ['파이팅!', 1, '네! 파이팅이에요!']] },
  ],
}
// 오늘 밤 메시지가 올까? (호감도가 높고 아직 안 본 메시지를 가진 사람 중 하나)
export function pickPhone(state) {
  if (state.day < 3 || Math.random() > 0.55) return null
  const cands = []
  for (const ch of state.chars) {
    const list = PHONE[ch.id] || []
    list.forEach((m, i) => {
      const key = `${ch.id}:${i}`
      if (ch.affection >= m.min && !state.phoneSeen.includes(key)) cands.push({ ch, m, key })
    })
  }
  if (!cands.length) return null
  cands.sort((a, b) => b.ch.affection - a.ch.affection)
  const top = cands.slice(0, 2)
  return top[Math.floor(Math.random() * top.length)]
}
export function renderPhone(app, state, p, onDone) {
  const ch = p.ch
  app.innerHTML = `<div class="vn-bg" id="bg"></div>
    <div class="phone"><div class="phone-top">${esc(ch.name)} <small>밤 ${new Date().getHours() >= 0 ? '11:2' + (state.day % 10) : ''}</small></div>
      <div class="phone-chat"><div class="bub them">${esc(p.m.msg)}</div></div>
      <div class="phone-replies">${p.m.replies.map((r, i) => `<button class="choice-btn" data-i="${i}"><i>${i + 1}</i>${esc(r[0])}</button>`).join('')}</div>
    </div>`
  api.applyBackground(document.getElementById('bg'), 'rooftop')
  api.sfx?.pickup?.()
  app.querySelectorAll('.phone-replies .choice-btn').forEach((b) => {
    b.onclick = () => {
      const r = p.m.replies[Number(b.dataset.i)]
      ch.affection += r[1]
      state.phoneSeen.push(p.key)
      const chat = app.querySelector('.phone-chat')
      chat.innerHTML += `<div class="bub me">${esc(r[0])}</div><div class="bub them typing">…</div>`
      app.querySelector('.phone-replies').innerHTML = ''
      setTimeout(() => {
        chat.querySelector('.typing').outerHTML = `<div class="bub them">${esc(r[2])}</div>`
        if (r[1] >= 3) api.sfx?.good()
        app.querySelector('.phone-replies').innerHTML = `<button class="continue-btn" id="phone-next">${r[1] > 0 ? `💗 ${esc(ch.name)} 호감 +${r[1]} · ` : ''}다음 날로 ▶</button>`
        app.querySelector('#phone-next').onclick = onDone
      }, 900)
    }
  })
}

// ================================================================ 우정 · 솔로 엔딩 + 엔딩 수집
const FRIENDSHIP = {
  daeun: '다은: "선배, 저 이번 학기에 사진이 제일 많이 늘었어요. 다 선배 덕분이에요."\n다은은 카메라를 들어 선배를 찍었다. "이건 \'최고의 선배\' 폴더에 넣을 거예요."\n\n두 사람은 앞으로도 셔터 소리처럼 경쾌한 선후배로 남았다.\n\n— ENDING: 다은과의 우정 —',
  seojun: '서준: "…너랑 있으면 편해. 친구로서. 이런 말 하는 사이, 흔하지 않잖아."\n서준은 책 한 권을 건넸다. 첫 장에는 "다음 학기에도 같이 읽자"라고 적혀 있었다.\n\n— ENDING: 서준과의 우정 —',
  ria: '리아: "선배는 내 영원한 첫 번째 팬이에요! 친구 겸 팬 겸 매니저 겸!"\n리아는 앙코르 곡 제목을 "베스트 프렌드"로 바꿨다.\n\n— ENDING: 리아와의 우정 —',
  eunseo: '은서: "선배는… 제 책갈피 같은 사람이에요. 어디까지 읽었는지 늘 알려 주는."\n두 사람은 다음 학기에도 같은 자리에서 책을 읽기로 했다.\n\n— ENDING: 은서와의 우정 —',
  haram: '하람: "선배, 제 컬렉션 이름이 뭔지 알아요? \'든든한 사람\'이에요. 선배 보고 지었어요!"\n런웨이 끝에서 하람은 객석을 향해 엄지를 들었다.\n\n— ENDING: 하람과의 우정 —',
}
const SOLO = '학기가 끝났다. 특별히 누군가와 가까워지지는 못했지만, 동아리방 창가에 앉아 있으면 이상하게 마음이 편했다.\n\n"뭐, 연애는 다음 학기에 해도 되잖아."\n\n선배는 기지개를 켜고, 내일도 동아리방 열쇠를 챙기기로 했다.\n\n— ENDING: 혼자서도 괜찮아 —'
export function extraEnding(best, chars) {
  const max = Math.max(...chars.map((c) => c.affection))
  if (max < 5) return { id: 'solo', text: SOLO }
  if (best.affection >= 8) return { id: `friend_${best.id}`, text: FRIENDSHIP[best.id] }
  return null
}
export const ENDING_LIST = [
  ...['daeun', 'seojun', 'ria', 'eunseo', 'haram'].map((id) => ({ id: `love_${id}`, title: `${NAME[id]} 해피 엔딩` })),
  ...['daeun', 'seojun', 'ria', 'eunseo', 'haram'].map((id) => ({ id: `friend_${id}`, title: `${NAME[id]}와(과)의 우정` })),
  { id: 'everyone', title: '모두의 좋은 선배(?)' },
  { id: 'near', title: '아직은 선후배 사이' },
  { id: 'solo', title: '혼자서도 괜찮아' },
]
const END_KEY = 'dating-endings-v1'
const loadList = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k)) || []
  } catch {
    return []
  }
}
const saveList = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* noop */
  }
}
export function recordEnding(id) {
  const l = loadList(END_KEY)
  if (!l.includes(id)) saveList(END_KEY, [...l, id])
}
export const endingCount = () => `${ENDING_LIST.filter((e) => loadList(END_KEY).includes(e.id)).length}/${ENDING_LIST.length}`

// ================================================================ 회상 모드 (본 장면 다시 보기)
const MEM_KEY = 'dating-memory-v1'
export function rememberScene(chId, idx) {
  const l = loadList(MEM_KEY)
  const k = `${chId}:${idx}`
  if (!l.includes(k)) saveList(MEM_KEY, [...l, k])
}
export function openRecall() {
  const seen = loadList(MEM_KEY)
  const ends = loadList(END_KEY)
  const wrap = document.createElement('div')
  wrap.className = 'ds-modal'
  const list = () => {
    wrap.innerHTML = `<div class="ds-box wide"><h3>📖 회상 — 본 장면 다시 보기</h3>
      ${api.chars.map((c) => `<div class="rc-row"><b style="color:${c.color}">${esc(c.name)}</b>${c.stages.map((st, i) => (seen.includes(`${c.id}:${i}`) ? `<button class="rc-ep" data-c="${c.id}" data-i="${i}">${i + 1}화</button>` : `<span class="rc-lock">🔒</span>`)).join('')}</div>`).join('')}
      <h3 style="margin-top:12px">🏁 엔딩 수집 ${endingCount()}</h3>
      <div class="ds-grid ends">${ENDING_LIST.map((e) => `<span class="end ${ends.includes(e.id) ? 'got' : ''}">${ends.includes(e.id) ? '✔ ' + esc(e.title) : '？？？'}</span>`).join('')}</div>
      <button class="ds-close">닫기 (Esc)</button></div>`
    wrap.querySelectorAll('.rc-ep').forEach((b) => (b.onclick = () => replay(b.dataset.c, Number(b.dataset.i))))
    wrap.querySelector('.ds-close').onclick = close
  }
  const replay = (cid, i) => {
    const c = api.chars.find((x) => x.id === cid)
    const st = c.stages[i]
    wrap.innerHTML = `<div class="rc-scene"><div class="vn-bg" id="rc-bg"></div><div class="vn-portrait">${api.renderPortrait(c, api.stagePose ? api.stagePose(c, i) : 'soft')}</div>
      <div class="vn-panel"><div class="speaker-tag">${esc(c.name)} · ${i + 1}화</div>
      <div class="dialogue-panel">${api.formatDialogue(`${st.text}\n${(st.beats || []).join('\n')}`, c.name)}${api.formatDialogue(`${c.name}: ${st.line}`)}
      ${st.choices.map((ch) => `<div class="rc-choice"><b>▸ ${esc(ch.label)}</b> ${ch.delta >= 3 ? '💗' : ''}<br>${esc(c.name)}: ${esc(ch.response)}</div>`).join('')}</div>
      <button class="continue-btn rc-back">목록으로 ◀</button></div></div>`
    api.applyBackground(wrap.querySelector('#rc-bg'), st.bg || 'clubroom')
    wrap.querySelector('.rc-back').onclick = list
  }
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }
  function close() {
    document.removeEventListener('keydown', onKey, true)
    wrap.remove()
  }
  document.addEventListener('keydown', onKey, true)
  list()
  document.getElementById('app').appendChild(wrap)
}

// ================================================================ 대사 기록 (백로그)
const log = []
export function captureLog() {
  const el = document.querySelector('#app .dialogue-panel')
  if (!el) return
  const t = el.innerText.trim()
  if (t && log[log.length - 1] !== t) {
    log.push(t)
    if (log.length > 120) log.shift()
  }
}
export function openBacklog() {
  if (document.querySelector('.ds-modal')) return
  const wrap = document.createElement('div')
  wrap.className = 'ds-modal'
  wrap.innerHTML = `<div class="ds-box wide"><h3>📜 대사 기록 <small>최근 ${log.length}개</small></h3><div class="bl">${log.map((t) => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('') || '<p class="ds-hint">아직 기록이 없어요.</p>'}</div><button class="ds-close">닫기 (Esc · L)</button></div>`
  const onKey = (e) => {
    if (e.key === 'Escape' || e.key.toLowerCase() === 'l') {
      e.stopPropagation()
      close()
    }
  }
  function close() {
    document.removeEventListener('keydown', onKey, true)
    wrap.remove()
  }
  wrap.querySelector('.ds-close').onclick = close
  document.addEventListener('keydown', onKey, true)
  document.getElementById('app').appendChild(wrap)
  const bl = wrap.querySelector('.bl')
  bl.scrollTop = bl.scrollHeight
}

function injectStyle() {
  if (document.getElementById('extras-style')) return
  const st = document.createElement('style')
  st.id = 'extras-style'
  st.textContent = `
  .ds-modal{position:absolute;inset:0;z-index:150;background:rgba(14,6,24,.62);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}
  .ds-box{width:min(560px,96%);max-height:94%;overflow:auto;background:#fff8fb;color:#3a2030;border-radius:16px;padding:14px 16px;box-shadow:0 12px 30px rgba(0,0,0,.4);text-align:left}
  .ds-box.wide{width:min(720px,96%)}
  .ds-box h3{margin:0 0 8px;color:#c1507a;font-size:1.05rem}
  .ds-box h3 small{color:#8a6a7a;font-weight:normal;font-size:.8rem;margin-left:6px}
  .ds-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  .ds-item{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 10px;border-radius:10px;border:1.5px solid #f0c8d8;background:#fff;cursor:pointer;font:inherit;color:inherit;text-align:left}
  .ds-item:hover{border-color:#ff8fab;background:#fff0f5}
  .ds-item .ic{font-size:1.6rem}
  .ds-item small{color:#8a6a7a}
  .ds-item.ok{background:#d8f5de;border-color:#5ac07a}
  .ds-item.no{background:#ffdede;border-color:#e06a6a}
  .ds-close{margin-top:10px;font:inherit;padding:6px 14px;border-radius:999px;border:0;background:#ff8fab;color:#fff;font-weight:bold;cursor:pointer}
  .ds-msg{min-height:1.2em;margin:6px 0 0;color:#c1507a;font-weight:bold}
  .ds-hint{opacity:.7;font-size:.85rem}
  .mg-box{width:min(680px,96%)}
  .mg-box canvas{width:100%;border-radius:10px;display:block}
  .mg-help{margin:6px 0 0;font-size:.85rem;color:#6a4a5a}
  .mg-quiz .q{font-weight:bold;margin:6px 0}
  .mg-quiz button{width:100%;margin:4px 0}
  .ds-toolbar{position:absolute;right:10px;bottom:10px;display:flex;gap:6px;z-index:20}
  .ds-toolbar button{font:inherit;font-size:.85rem;font-weight:bold;padding:6px 12px;border-radius:999px;border:1.5px solid rgba(255,255,255,.6);background:rgba(40,24,60,.85);color:#fff;cursor:pointer}
  .ds-toolbar button:hover{background:rgba(255,143,171,.9)}
  .phone{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,80%);height:82%;background:#111;border-radius:30px;padding:14px 10px;box-shadow:0 16px 40px rgba(0,0,0,.6);display:flex;flex-direction:column;z-index:5;border:3px solid #333}
  .phone-top{color:#fff;text-align:center;font-weight:bold;padding:6px 0 10px;border-bottom:1px solid #333}
  .phone-top small{display:block;font-weight:normal;opacity:.6;font-size:.75rem}
  .phone-chat{flex:1;overflow:auto;padding:10px 6px;display:flex;flex-direction:column;gap:8px;background:#b2c7da;border-radius:10px;margin-top:8px}
  .bub{max-width:80%;padding:8px 12px;border-radius:14px;font-size:.92rem;line-height:1.4;animation:bubin .3s ease-out}
  .bub.them{align-self:flex-start;background:#fff;color:#222;border-top-left-radius:4px}
  .bub.me{align-self:flex-end;background:#ffe14a;color:#222;border-top-right-radius:4px}
  @keyframes bubin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  .phone-replies{padding-top:8px;display:flex;flex-direction:column;gap:6px}
  .phone-replies .choice-btn{font-size:.85rem}
  .rc-row{display:flex;align-items:center;gap:6px;margin:4px 0;flex-wrap:wrap}
  .rc-row b{width:46px}
  .rc-ep{font:inherit;padding:3px 10px;border-radius:999px;border:1.5px solid #f0c8d8;background:#fff;cursor:pointer}
  .rc-lock{opacity:.4;width:38px;text-align:center}
  .ends .end{padding:6px 8px;border-radius:8px;background:#eee;color:#999;font-size:.82rem}
  .ends .end.got{background:#ffe4ee;color:#c1507a;font-weight:bold}
  .rc-scene{position:absolute;inset:0}
  .rc-choice{margin-top:8px;padding:6px 8px;background:rgba(255,255,255,.55);border-radius:8px;font-size:.88rem}
  .bl{max-height:60vh;overflow:auto}
  .bl p{margin:0 0 8px;padding-bottom:8px;border-bottom:1px dashed #f0c8d8;font-size:.9rem;line-height:1.5}
  `
  document.head.appendChild(st)
}
