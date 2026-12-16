import { createGame, step, W, H } from './sim.js'
import { CHARS, charById, moveList, altChar } from './chars.js'
import { makeAI, aiInput } from './ai.js'
import { drawStage, drawFighter, drawProjectile, drawFx, drawHud, bigText, drawSuperFlash, drawPortrait, STAGES, STAGE_OF } from './render.js'
import { sfx, unlock, toggleMute, isMuted, playMusic, stopMusic } from './sfx.js'

const cv = document.getElementById('game')
cv.width = W
cv.height = H
const ctx = cv.getContext('2d')
// 화면 크기: PC에서는 최대 960×540(원래 크기)이고 창보다 조금 작게, 휴대폰에서는 화면에 꽉 차게
function fit() {
  const phone = matchMedia('(pointer: coarse)').matches
  const s = phone ? Math.min(innerWidth / W, innerHeight / H) : Math.min((innerWidth * 0.9) / W, (innerHeight * 0.86) / H, 1)
  cv.style.width = `${Math.floor(W * s)}px`
  cv.style.height = `${Math.floor(H * s)}px`
}
addEventListener('resize', fit)
fit()

// ---------------------------------------------------------------- 저장
const SAVE_KEY = 'fighter-v1'
let save = { bossUnlocked: false, clears: {}, tutDone: false, diff: 'easy', wins: 0 }
try {
  save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }
} catch {
  /* noop */
}
function writeSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save))
  } catch {
    /* noop */
  }
}

// ---------------------------------------------------------------- 입력 (실제 자판 위치 e.code 로 읽는다: 한글 입력 상태여도 된다)
const held = new Set()
const touch = { left: false, right: false, up: false, down: false, lp: false, hp: false, sp: false, su: false, gr: false }
const P1 = { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], lp: ['KeyJ', 'KeyZ'], hp: ['KeyK', 'KeyX'], sp: ['KeyL', 'KeyC'], su: ['KeyU', 'KeyV'], gr: ['KeyI', 'KeyB'] }
const P1_ARROWS = { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] }
const P2 = { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], lp: ['Numpad1', 'Comma'], hp: ['Numpad2', 'Period'], sp: ['Numpad3', 'Slash'], su: ['Numpad0', 'Semicolon'], gr: ['Numpad5', 'Quote'] }
const any = (codes) => codes && codes.some((c) => held.has(c))
function readInput(map, extra) {
  const o = {}
  for (const k of ['left', 'right', 'up', 'down', 'lp', 'hp', 'sp', 'su', 'gr']) o[k] = any(map[k]) || (extra && any(extra[k])) || false
  return o
}

// ---------------------------------------------------------------- 앱 상태
const app = {
  screen: 'title', // title help select vs fight result ending
  menuSel: 0,
  mode: 'arcade', // arcade cpu versus training
  diff: save.diff || 'easy',
  pick: [0, 1],
  picked: [false, false],
  pickStep: 0, // 1P vs CPU·연습: 0=내 캐릭터, 1=상대
  ladder: [],
  ladderPos: 0,
  continues: 0,
  game: null,
  ai: [null, null],
  stage: 0,
  names: ['', ''],
  t: 0,
  vsT: 0,
  paused: false,
  pauseSel: 0,
  showMoves: false,
  superName: '',
  superCol: '#fff',
  resultSel: 0,
  dummy: 'dummy', // 연습 상대: dummy guard cpu
  tipT: 0,
  practice: {}, // 연습 모드에서 성공한 필살기 (커맨드 연습 체크)
}
let btns = [] // 이번 프레임에 그린 클릭 영역

// 이긴 캐릭터가 하는 한마디 / 아케이드 엔딩
const QUOTES = {
  kaito: ['바람은 멈추지 않는다. 나도 마찬가지다!', '좋은 승부였다. 다음엔 더 강해져서 와라.', '기본기가 곧 필살기다!'],
  mira: ['그림자보다 느리면 나를 잡을 수 없어.', '어머, 벌써 끝났어?', '닌자는 소리 없이 이기는 법이지.'],
  gordo: ['으하하! 곰의 포옹은 어땠나!', '힘이 곧 정의다! 다음 상대 나와라!', '배가 고프군. 고기 먹으러 가자!'],
  lin: ['봉 끝이 닿는 곳까지가 내 영역이다.', '용은 서두르지 않는다.', '수련이 부족하군. 다시 오너라.'],
  shade: ['빛이 있는 곳에 그림자가 있다… 영원히.', '어둠 앞에 무릎 꿇어라.', '흥미롭군. 하지만 아직 멀었다.'],
}
// 대전 전 한마디: 라이벌 조합 전용 대사가 있으면 그걸, 없으면 캐릭터 기본 대사
const INTRO = {
  kaito: ['바람처럼 가볍게, 태풍처럼 세게!', '정정당당하게 겨뤄 보자.', '오늘도 수행의 연장이다.'],
  mira: ['눈 깜빡하면 끝나 있을 거야.', '그림자를 밟을 수 있으면 밟아 봐.', '살살 해 줄까?'],
  gordo: ['으하하! 한 판 붙어 보자!', '이 팔에 잡히면 끝이다!', '배부르게 먹고 왔다. 힘이 넘친다!'],
  lin: ['봉이 닿는 거리 안에선 내가 이긴다.', '마음을 고요히… 시작하지.', '용의 길을 보여 주마.'],
  shade: ['여기까지 온 것은 칭찬해 주마.', '어둠은 모든 것을 삼킨다.', '마지막 시험이다.'],
}
const RIVAL = {
  'kaito-mira': '미라, 이번엔 도망가지 말고 끝까지 싸우자!',
  'mira-kaito': '카이토? 지난번 승부는 아직 안 끝났어.',
  'gordo-lin': '그 막대기, 내가 부러뜨려 주지!',
  'lin-gordo': '힘만으로는 용을 잡을 수 없다.',
  'kaito-gordo': '그 큰 덩치, 바람으로 넘겨 주마!',
  'gordo-kaito': '꼬맹이, 내 포옹 맛 좀 볼래?',
  'mira-lin': '긴 막대는 가까이 들어가면 그만이지.',
  'lin-mira': '날쌘 고양이로군. 봉 끝을 피해 보거라.',
  'kaito-shade': '네가 이 토너먼트의 그림자였구나!',
  'mira-shade': '찾았다, 섀도. 두루마리는 내 거야!',
  'gordo-shade': '유령 같은 놈! 잡히기만 해 봐라!',
  'lin-shade': '사원의 평화를 돌려받으러 왔다.',
}
function introLine(me, op, side = 0) {
  if (me === op) return side ? '거울 속의 나라… 어느 쪽이 진짜일까?' : '흉내쟁이? 진짜는 하나뿐이다!'
  const r = RIVAL[`${me}-${op}`]
  if (r) return r
  const list = INTRO[me] || ['']
  return list[Math.floor(Math.random() * list.length)]
}

const ENDINGS = {
  kaito: '토너먼트를 제패한 카이토는 상금을 마을 도장 수리에 쓰고, 다시 바람을 따라 수행 여행을 떠났다.',
  mira: '우승 트로피를 손에 넣은 미라. 하지만 그녀의 진짜 목표는 섀도가 숨겨 둔 비밀 두루마리였다…!',
  gordo: '고르도는 우승 상금으로 마을에 거대한 고깃집을 열었다. 오늘도 손님들에게 레슬링 기술을 자랑 중!',
  lin: '린은 섀도를 쓰러뜨려 사원의 평화를 되찾았다. 이제 그녀는 청룡 봉술을 제자들에게 가르친다.',
  shade: '모든 도전자를 쓰러뜨린 섀도. 그림자는 더욱 짙어지고… 새로운 도전자를 기다린다.',
}

const DIFF = [
  ['easy', '쉬움'],
  ['normal', '보통'],
  ['hard', '어려움'],
]
const diffName = () => DIFF.find((d) => d[0] === app.diff)[1]
const simpleOn = () => save.simple ?? isTouch
function toggleSimple() {
  save.simple = !simpleOn()
  writeSave()
  sfx.move()
}
const selectable = () => CHARS.filter((c) => !c.boss || save.bossUnlocked)

function go(screen) {
  app.screen = screen
  app.menuSel = 0
  app.resultSel = 0
  if (screen === 'title' || screen === 'select' || screen === 'help') playMusic(5)
}

// ---------------------------------------------------------------- 경기 시작
function startMatch(p1, p2) {
  const training = app.mode === 'training'
  // 쉬움 난이도에서는 아케이드 보스를 조금 약하게 (체력·공격력 85%)
  const bossEasy = app.mode === 'arcade' && charById(p2).boss && app.diff === 'easy'
  // 입력 방식: 커맨드(↓↘→+L) / 간편(방향+L). 컴퓨터는 늘 간편 방식으로 기술을 고른다
  const cpu2 = app.mode !== 'versus'
  app.game = createGame({ p1, p2, training, winsNeeded: 2, mods: [{ simple: simpleOn() }, { ...(bossEasy ? { hp: 0.85, dmg: 0.85 } : {}), simple: cpu2 || simpleOn() }] })
  const lvl = app.diff // 보스도 고른 난이도를 따른다 (보스는 원래 체력·힘이 더 세다)
  app.ai = [null, app.mode === 'versus' ? null : makeAI(lvl)]
  if (training) app.ai[1].mode = app.dummy
  app.stage = STAGE_OF[p2] ?? 0
  app.names = [charById(p1).name + (app.mode === 'versus' ? ' (1P)' : ''), charById(p2).name + (app.mode === 'versus' ? ' (2P)' : app.mode === 'training' ? ' (연습 상대)' : ' (CPU)')]
  app.paused = false
  app.showMoves = false
  app.superName = ''
  app.practice = {}
  app.vsLines = [introLine(p1, p2, 0), introLine(p2, p1, 1)]
  app.tipT = save.tutDone ? 0 : 60 * 14
  app.vsT = 0
  app.screen = training ? 'fight' : 'vs'
  if (training) playMusic(app.stage)
  else stopMusic()
}

function startArcade() {
  const me = CHARS[app.pick[0]].id
  const others = CHARS.filter((c) => !c.boss && c.id !== me).map((c) => c.id)
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[others[i], others[j]] = [others[j], others[i]]
  }
  const boss = me === 'shade' ? 'kaito' : 'shade'
  app.ladder = [...others, boss]
  app.ladderPos = 0
  app.continues = 0
  startMatch(me, app.ladder[0])
}

// ---------------------------------------------------------------- 메뉴 그리기 도구
function panel(x, y, w, h, a = 0.85) {
  ctx.fillStyle = `rgba(14,8,30,${a})`
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 14)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160,120,255,0.45)'
  ctx.lineWidth = 2
  ctx.stroke()
}
function button(x, y, w, h, label, sel, fn, sub) {
  ctx.fillStyle = sel ? 'rgba(255,210,63,0.92)' : 'rgba(40,26,80,0.85)'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.fill()
  ctx.strokeStyle = sel ? '#fff4c0' : 'rgba(160,120,255,0.5)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = sel ? '#2a1a06' : '#eef'
  ctx.font = `bold ${sub ? 18 : 20}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + (sub ? h / 2 - 8 : h / 2))
  if (sub) {
    ctx.font = '12.5px sans-serif'
    ctx.fillStyle = sel ? '#4a3a16' : '#b8b0d8'
    ctx.fillText(sub, x + w / 2, y + h / 2 + 12)
  }
  ctx.textBaseline = 'alphabetic'
  btns.push({ x, y, w, h, fn })
}
function text(str, x, y, { size = 16, col = '#eef', align = 'left', bold = false } = {}) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`
  ctx.textAlign = align
  ctx.fillStyle = col
  ctx.fillText(str, x, y)
}
function wrap(str, x, y, maxW, lh, opts) {
  ctx.font = `${opts?.size || 15}px sans-serif`
  let line = ''
  let n = 0
  for (const ch of str) {
    if (ctx.measureText(line + ch).width > maxW) {
      text(line, x, y + n * lh, opts)
      line = ch
      n++
    } else line += ch
  }
  if (line) text(line, x, y + n * lh, opts)
  return n + 1
}
function backdrop() {
  drawStage(ctx, Math.floor(app.t / 8) % STAGES.length, app.t)
  ctx.fillStyle = 'rgba(8,4,18,0.62)'
  ctx.fillRect(0, 0, W, H)
}

// ---------------------------------------------------------------- 타이틀
const TITLE_ITEMS = [
  { label: '아케이드', sub: 'CPU 3명 + 보스와 연속 대결', fn: () => pickMode('arcade') },
  { label: '대전 · 1P vs CPU', sub: '원하는 상대와 한 판', fn: () => pickMode('cpu') },
  { label: '대전 · 1P vs 2P', sub: '한 키보드로 둘이서', fn: () => pickMode('versus') },
  { label: '연습 모드', sub: '체력 무한 · 기술 연습', fn: () => pickMode('training') },
  { label: '난이도', sub: '', fn: () => cycleDiff(1), diff: true },
  { label: '입력 방식', sub: '', fn: toggleSimple, inputMode: true },
  { label: '조작법 보기', sub: '키·기술 설명', fn: () => go('help') },
]
function cycleDiff(d) {
  const i = DIFF.findIndex((x) => x[0] === app.diff)
  app.diff = DIFF[(i + d + DIFF.length) % DIFF.length][0]
  save.diff = app.diff
  writeSave()
  sfx.move()
}
function pickMode(mode) {
  app.mode = mode
  app.picked = [false, false]
  app.pickStep = 0
  app.pick = [0, mode === 'versus' ? 1 : 0]
  sfx.select()
  go('select')
}

function drawTitle() {
  backdrop()
  const kaito = charById('kaito')
  const mira = charById('mira')
  drawPortrait(ctx, kaito, 190, 470, 1.6, app.t, 1, Math.floor(app.t * 0.6) % 4 === 0 ? 'jab' : 'idle')
  drawPortrait(ctx, mira, 770, 470, 1.5, app.t + 1, -1, Math.floor(app.t * 0.6 + 2) % 4 === 0 ? 'kick' : 'idle')
  bigText(ctx, '주먹왕 토너먼트', 110, '#ffb43a', 64)
  text(simpleOn() ? '1:1 대전 격투 · 간편 입력: 방향 + L 로 필살기 · I 잡기' : '1:1 대전 격투 · ↓↘→ 커맨드 필살기 · I 잡기 · 어려우면 입력을 간편으로', W / 2, 146, { size: 16, col: '#d8d0f0', align: 'center' })
  TITLE_ITEMS.forEach((it, i) => {
    const y = 166 + i * 46
    const label = it.diff ? `난이도: ◀ ${diffName()} ▶` : it.inputMode ? `입력: ◀ ${simpleOn() ? '간편 (방향+L)' : '커맨드 (↓↘→+L)'} ▶` : it.label
    const sub = it.diff ? '쉬움이면 처음이어도 이길 수 있어요' : it.inputMode ? (simpleOn() ? '방향 하나 + L 로 필살기' : '격투게임처럼 커맨드로 필살기') : it.sub
    button(W / 2 - 150, y, 300, 42, label, app.menuSel === i, () => {
      app.menuSel = i
      it.fn()
    }, sub)
  })
  text(`↑↓ 고르기 · Enter 결정${save.bossUnlocked ? ' · 보스 섀도 해금됨!' : ''}`, W / 2, H - 14, { size: 13, col: '#a8a0c8', align: 'center' })
}

function drawHelp() {
  backdrop()
  panel(60, 30, W - 120, H - 60, 0.92)
  text('조작법', W / 2, 70, { size: 28, bold: true, align: 'center', col: '#ffd23f' })
  const rows = [
    ['이동 · 점프 · 앉기', 'A / D · W · S   (1인 모드에서는 방향키도 돼요)'],
    ['막기', '상대 반대쪽으로 누르고 있기 · 다리 후리기는 앉아서 막기'],
    ['약 공격 / 강 공격', 'J / K   (Z / X 도 돼요)'],
    ['필살기 (커맨드)', '↓↘→+L · ↓↙←+L · →↓↘+L · →↘↓↙←+L · ↓↓+L  (기술표: H)'],
    ['필살기 (간편)', 'L · 앞+L · 아래+L · 뒤+L · 뒤아래+L   (타이틀에서 입력 방식 변경)'],
    ['초필살기', '게이지 MAX에서 ↓↘→↓↘→ + L (또는 U) · 간편 방식은 U 만'],
    ['잡기 · 잡기 풀기', '붙어서 I (또는 B) · J+K 도 돼요 · 상대가 잡을 때 맞춰 I 를 누르면 풀려요'],
    ['대시 / 백스텝', '앞 방향을 빠르게 두 번 / 뒤 방향을 빠르게 두 번 (백스텝은 잠깐 무적)'],
    ['콤보', '약·강 공격이 맞는 순간 L 을 누르면 필살기로 이어져요'],
    ['2P (1P vs 2P)', '방향키 이동 · , . / ; \' (숫자패드 1 2 3 0 5) 공격·잡기'],
    ['일시정지', 'Esc 또는 Enter · M 소리 끄기/켜기'],
  ]
  rows.forEach(([a, b], i) => {
    text(a, 100, 112 + i * 34, { size: 16, bold: true, col: '#ffe9a8' })
    text(b, 290, 112 + i * 34, { size: 15 })
  })
  button(W / 2 - 90, H - 82, 180, 40, '돌아가기', true, () => go('title'))
}

// ---------------------------------------------------------------- 캐릭터 고르기
function statBars(ch) {
  return [
    ['체력', ch.hp / 1250],
    ['속도', ch.walk / 4.3],
    ['힘', ch.dmgMul / 1.2],
  ]
}
function drawSelect() {
  backdrop()
  const list = CHARS
  const twoP = app.mode === 'versus'
  const title = app.mode === 'arcade' ? '아케이드 — 캐릭터를 고르세요' : twoP ? '1P · 2P 캐릭터를 고르세요' : app.pickStep === 0 ? '내 캐릭터를 고르세요' : '상대를 고르세요'
  text(title, W / 2, 42, { size: 24, bold: true, align: 'center', col: '#ffd23f' })
  const cw = 150
  const gx = W / 2 - (list.length * (cw + 10) - 10) / 2
  list.forEach((ch, i) => {
    const x = gx + i * (cw + 10)
    const y = 62
    const locked = ch.boss && !save.bossUnlocked
    const s1 = app.pick[0] === i && (twoP || app.pickStep === 0)
    const s2 = (twoP && app.pick[1] === i) || (!twoP && app.pickStep === 1 && app.pick[0] === i)
    ctx.fillStyle = locked ? 'rgba(20,20,30,0.9)' : 'rgba(30,20,60,0.85)'
    ctx.beginPath()
    ctx.roundRect(x, y, cw, 150, 12)
    ctx.fill()
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, cw, 150, 12)
    ctx.clip()
    if (locked) {
      ctx.globalAlpha = 0.9
      ctx.filter = 'brightness(0)'
    }
    drawPortrait(ctx, ch, x + cw / 2, y + 250 - (ch.size - 1) * 60, 1.12, app.t + i, 1)
    ctx.restore()
    if (s1 || s2) {
      ctx.strokeStyle = s1 && s2 ? '#7af07a' : s1 ? '#ff5a5a' : '#5ab0ff'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.roundRect(x, y, cw, 150, 12)
      ctx.stroke()
    }
    text(locked ? '???' : ch.name, x + cw / 2, y + 172, { size: 18, bold: true, align: 'center' })
    if (s1) text(twoP ? '1P' : app.pickStep === 0 ? '나' : '', x + 14, y + 22, { size: 16, bold: true, col: '#ff7a7a' })
    if (s2) text(twoP ? '2P' : 'CPU', x + cw - 14, y + 22, { size: 16, bold: true, col: '#7ab8ff', align: 'right' })
    if ((twoP && app.picked[0] && app.pick[0] === i) || (twoP && app.picked[1] && app.pick[1] === i)) text('결정!', x + cw / 2, y + 140, { size: 14, bold: true, col: '#7af07a', align: 'center' })
    if (save.clears[ch.id] && !locked) text('★ 클리어', x + cw - 10, y + 44, { size: 12, bold: true, col: '#ffd23f', align: 'right' })
    btns.push({ x, y, w: cw, h: 150, fn: () => clickChar(i) })
  })
  // 고른 캐릭터 설명 (1P 쪽 / 2P 쪽)
  const showSides = twoP ? [0, 1] : [0]
  showSides.forEach((side, k) => {
    const ch = list[app.pick[side]]
    const x = twoP ? (k === 0 ? 40 : W / 2 + 10) : 120
    const w = twoP ? W / 2 - 50 : W - 240
    panel(x, 250, w, 210)
    const locked = ch.boss && !save.bossUnlocked
    text(locked ? '??? (잠김)' : `${ch.name} — ${ch.title}`, x + 16, 280, { size: 20, bold: true, col: twoP ? (k ? '#7ab8ff' : '#ff8a8a') : '#ffe9a8' })
    text(locked ? '아케이드를 한 번 클리어하면 고를 수 있어요.' : `${ch.style}`, x + 16, 304, { size: 14, col: '#c8c0e8' })
    if (!locked) {
      wrap(ch.desc, x + 16, 330, w - 32, 20, { size: 14 })
      statBars(ch).forEach(([nm, v], i) => {
        const by = 388 + i * 22
        text(nm, x + 16, by + 11, { size: 13, col: '#c8c0e8' })
        ctx.fillStyle = 'rgba(255,255,255,0.12)'
        ctx.fillRect(x + 60, by, 160, 12)
        ctx.fillStyle = '#ffb43a'
        ctx.fillRect(x + 60, by, 160 * Math.min(1, v), 12)
      })
      if (!twoP) {
        const ml = moveList(ch, simpleOn()).slice(5)
        // 필살기 목록을 두 칸으로 (괄호 설명은 줄여서)
        ml.forEach(([nm, key], i) => text(`${key}  ${nm.replace(/ \(.*\)$/, '')}`, x + 250 + Math.floor(i / 3) * 235, 394 + (i % 3) * 20, { size: 12, col: '#e8e0ff' }))
      }
    }
  })
  const hint = twoP ? '1P: A/D 고르기 · J 결정    2P: ←/→ 고르기 · , (쉼표) 결정    Esc 돌아가기' : '←/→ 또는 A/D 고르기 · Enter/J 결정 · Esc 돌아가기'
  text(hint, W / 2, H - 52, { size: 14, col: '#c8c0e8', align: 'center' })
  button(W / 2 - 70, H - 42, 140, 32, '돌아가기', false, () => (twoP || app.pickStep === 0 ? go('title') : (app.pickStep = 0)))
}

function canPick(i) {
  const ch = CHARS[i]
  return !(ch.boss && !save.bossUnlocked)
}
function clickChar(i) {
  const twoP = app.mode === 'versus'
  if (twoP) {
    const side = !app.picked[0] ? 0 : 1
    app.pick[side] = i
    confirmPick(side)
    return
  }
  app.pick[0] = i
  confirmPick(0)
}
function movePick(side, d) {
  if (app.picked[side]) return
  let i = app.pick[side]
  i = (i + d + CHARS.length) % CHARS.length
  app.pick[side] = i
  sfx.move()
}
function confirmPick(side) {
  const i = app.pick[side]
  if (!canPick(i)) return sfx.lose()
  sfx.select()
  if (app.mode === 'versus') {
    app.picked[side] = true
    if (app.picked[0] && app.picked[1]) startMatch(CHARS[app.pick[0]].id, CHARS[app.pick[1]].id)
    return
  }
  if (app.mode === 'arcade') return startArcade()
  if (app.pickStep === 0) {
    app.myPick = i
    app.pickStep = 1
    app.pick[0] = (i + 1) % selectable().length
    return
  }
  startMatch(CHARS[app.myPick].id, CHARS[i].id)
}

// ---------------------------------------------------------------- VS 화면
function drawVs() {
  const g = app.game
  drawStage(ctx, app.stage, app.t)
  ctx.fillStyle = 'rgba(6,2,16,0.75)'
  ctx.fillRect(0, 0, W, H)
  const k = Math.min(1, app.vsT / 30)
  const [a, b] = g.f
  ctx.fillStyle = 'rgba(200,40,40,0.35)'
  ctx.beginPath()
  ctx.moveTo(0, 60)
  ctx.lineTo(W / 2 + 40, 60)
  ctx.lineTo(W / 2 - 40, 480)
  ctx.lineTo(0, 480)
  ctx.fill()
  ctx.fillStyle = 'rgba(40,90,200,0.35)'
  ctx.beginPath()
  ctx.moveTo(W, 60)
  ctx.lineTo(W / 2 + 40, 60)
  ctx.lineTo(W / 2 - 40, 480)
  ctx.lineTo(W, 480)
  ctx.fill()
  drawPortrait(ctx, a.alt ? altChar(a.ch) : a.ch, 240 - (1 - k) * 300, 460, 1.9, app.t, 1)
  drawPortrait(ctx, b.alt ? altChar(b.ch) : b.ch, W - 240 + (1 - k) * 300, 460, 1.9, app.t + 1, -1)
  bigText(ctx, 'VS', 280, '#ffd23f', 96)
  text(a.ch.name, 240, 110, { size: 34, bold: true, align: 'center' })
  text(a.ch.title, 240, 138, { size: 16, align: 'center', col: '#ffd0d0' })
  text(b.ch.name, W - 240, 110, { size: 34, bold: true, align: 'center' })
  text(b.ch.title, W - 240, 138, { size: 16, align: 'center', col: '#d0e0ff' })
  // 대전 전 한마디 (말풍선)
  if (app.vsLines && app.vsT > 20) {
    ctx.globalAlpha = Math.min(1, (app.vsT - 20) / 15)
    for (const [i, cx] of [[0, 240], [1, W - 240]]) {
      const line = app.vsLines[i]
      ctx.font = 'bold 15px sans-serif'
      const w = Math.min(340, ctx.measureText(line).width + 28)
      panel(cx - w / 2, 152, w, 34, 0.85)
      text(line, cx, 174, { size: 15, align: 'center', col: '#fff8e0' })
    }
    ctx.globalAlpha = 1
  }
  const sub = app.mode === 'arcade' ? `${app.ladderPos + 1}번째 상대 / ${app.ladder.length}${app.ladderPos === app.ladder.length - 1 ? ' · 마지막 결전!' : ''}` : '대전'
  text(sub, W / 2, 360, { size: 18, align: 'center', col: '#ffe9a8' })
  text(`무대: ${STAGES[app.stage].name}`, W / 2, 388, { size: 15, align: 'center', col: '#c8c0e8' })
}

// ---------------------------------------------------------------- 싸움 화면
function drawFight() {
  const g = app.game
  ctx.save()
  if (g.shake > 0.5) ctx.translate((Math.random() - 0.5) * g.shake * 2, (Math.random() - 0.5) * g.shake * 2)
  drawStage(ctx, app.stage, app.t)
  // 공격 중인 사람을 위에 그린다
  const order = [...g.f].sort((p, q) => (p.state === 'attack') - (q.state === 'attack'))
  for (const f of order) drawFighter(ctx, f, app.t, g)
  for (const p of g.proj) drawProjectile(ctx, p, app.t)
  for (const e of g.fx) drawFx(ctx, e)
  ctx.restore()
  const sk = simpleOn() ? 'U' : '↓↘→↓↘→+L'
  drawHud(ctx, g, app.names, app.t, app.mode === 'versus' ? [sk, simpleOn() ? ';' : '↓↘→↓↘→+/'] : [sk, ''])
  if (g.freeze > 0) {
    drawSuperFlash(ctx, g, app.superName, app.superCol, app.t)
    drawSuperCutIn(g)
    drawFighter(ctx, g.f[g.freezeBy], app.t, g)
  }
  // 라운드 글자
  if (g.phase === 'intro') {
    if (g.phaseT < 75) bigText(ctx, g.wins[0] === g.winsNeeded - 1 && g.wins[1] === g.winsNeeded - 1 ? 'FINAL ROUND' : `ROUND ${g.round}`, 250, '#ffd23f', 70)
    else bigText(ctx, 'FIGHT!', 260, '#ff5a3a', 96)
  } else if (g.phase === 'ko') bigText(ctx, 'K.O.', 260, '#ff3a3a', 110)
  else if (g.phase === 'roundEnd' || (g.phase === 'matchEnd' && g.phaseT <= 60)) {
    const w = g.roundWinner
    const top = g.timeOver ? 'TIME OVER' : ''
    if (top) bigText(ctx, top, 200, '#ff9a3a', 60)
    bigText(ctx, w < 0 ? '무승부' : `${g.f[w].ch.name} 승리!`, 290, '#ffe46a', 56, w >= 0 && g.f[w].hp === g.f[w].maxHp ? 'PERFECT!' : '')
  }
  if (g.training && g.freeze <= 0) drawTrainingInfo(g)
  if (app.tipT > 0 && !g.training) {
    ctx.globalAlpha = Math.min(1, app.tipT / 60)
    panel(150, 82, W - 300, 56, 0.82)
    text('A/D 이동 · W 점프 · S 앉기 · 상대 반대쪽 누르기 = 막기', W / 2, 104, { size: 15, align: 'center', bold: true })
    text(simpleOn() ? 'J 약 · K 강 · I 잡기 · L 필살기 · 아래+L 대공 · 게이지 MAX면 U 초필살기 · H 기술표' : 'J 약 · K 강 · I 잡기 · ↓↘→+L 장풍 · →↓↘+L 대공 · H 기술표 · Esc 일시정지', W / 2, 126, { size: 14, align: 'center', col: '#ffe9a8' })
    ctx.globalAlpha = 1
  }
  if (app.showMoves) drawMoveList(g.f[0].ch, 0)
  if (app.paused) drawPause()
  if (g.phase === 'matchEnd' && g.phaseT > 60 && !app.paused) drawResult(g)
}

// 초필살기 컷인: 쓴 캐릭터가 화면 위쪽 띠에 크게 미끄러져 들어온다
function drawSuperCutIn(g) {
  const f = g.f[g.freezeBy]
  const k = 1 - g.freeze / 40 // 0 → 1
  const side = f.side === 0 ? 1 : -1
  const slide = Math.min(1, k * 4) // 처음 1/4 동안 들어오고 멈춘다
  const y0 = 64
  const h = 128
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0, y0 + 18)
  ctx.lineTo(W, y0)
  ctx.lineTo(W, y0 + h - 18)
  ctx.lineTo(0, y0 + h)
  ctx.closePath()
  ctx.fillStyle = 'rgba(0,0,0,0.75)'
  ctx.fill()
  ctx.clip()
  ctx.globalAlpha = 0.45
  ctx.fillStyle = f.ch.look.accent || '#ffd23f'
  for (let i = 0; i < 6; i++) ctx.fillRect(((app.t * 900 * side + i * 190) % (W + 200) + W + 200) % (W + 200) - 200, y0, 90, h) // 흐르는 줄무늬
  ctx.globalAlpha = 1
  const x = side > 0 ? -160 + slide * 420 : W + 160 - slide * 420
  drawPortrait(ctx, f.alt ? altChar(f.ch) : f.ch, x, y0 + 395, 2.1, app.t, side, 'jab')
  ctx.restore()
  ctx.strokeStyle = f.ch.look.accent || '#ffd23f'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, y0 + 18)
  ctx.lineTo(W, y0)
  ctx.moveTo(0, y0 + h)
  ctx.lineTo(W, y0 + h - 18)
  ctx.stroke()
}

// 연습 모드: 이 캐릭터의 필살기를 하나씩 성공하면 ✔
function drawPractice(g) {
  const ch = g.f[0].ch
  const rows = moveList(ch, simpleOn()).slice(5)
  const ids = ['spN', 'spF', 'spD', 'spH', 'spQ'].filter((k) => ch.moves[k]).concat('super')
  const x = W - 300
  const y = 132
  panel(x, y, 290, 34 + rows.length * 22, 0.7)
  const done = ids.filter((k) => app.practice[k]).length
  text(`커맨드 연습 ${done}/${ids.length}${done === ids.length ? '  🎉 완료!' : ''}`, x + 12, y + 22, { size: 14, bold: true, col: done === ids.length ? '#7af0a0' : '#ffd23f' })
  rows.forEach(([nm, key], i) => {
    const ok = app.practice[ids[i]]
    text(`${ok ? '✔' : '·'} ${key}`, x + 12, y + 46 + i * 22, { size: 13, bold: !!ok, col: ok ? '#7af0a0' : '#e8e0ff' })
    text(nm.replace(/ \(.*\)$/, '').replace(/^초필살기 · /, '초필 '), x + 150, y + 46 + i * 22, { size: 12, col: ok ? '#bff5cf' : '#c8c0e8' })
  })
}

// 연습 모드 입력 기록: 방향(상대 쪽이 →) + 버튼
const inputLog = []
function recordInput(inp, facing) {
  const fwd = facing > 0 ? inp.right : inp.left
  const back = facing > 0 ? inp.left : inp.right
  const v = inp.up ? 1 : inp.down ? -1 : 0
  const h = fwd ? 1 : back ? -1 : 0
  const arrow = { '1,0': '↑', '1,1': '↗', '0,1': '→', '-1,1': '↘', '-1,0': '↓', '-1,-1': '↙', '0,-1': '←', '1,-1': '↖' }[`${v},${h}`] || '·'
  const b = [inp.lp && '약', inp.hp && '강', inp.sp && '필살', inp.su && '초필', inp.gr && '잡기'].filter(Boolean).join('+')
  const key = arrow + (b ? ' ' + b : '')
  const top = inputLog[0]
  if (top && top.key === key) top.n++
  else {
    inputLog.unshift({ key, n: 1 })
    if (inputLog.length > 14) inputLog.pop()
  }
}
function drawInputLog() {
  panel(10, 140, 112, 18 + inputLog.length * 20, 0.6)
  inputLog.forEach((e, i) => text(`${e.key}`, 22, 160 + i * 20, { size: 14, col: i === 0 ? '#fff' : '#b8b0d8', bold: e.key.includes(' ') }))
}

function drawTrainingInfo(g) {
  drawInputLog()
  if (!app.showMoves) drawPractice(g)
  const label = { dummy: '가만히 서 있기', guard: '모두 막기', cpu: 'CPU처럼 싸우기' }[app.dummy]
  panel(W / 2 - 230, 74, 460, 46, 0.75)
  text(`연습 모드 · 상대: ${label} (T로 바꾸기) · H 기술표 · Esc 메뉴`, W / 2, 102, { size: 14, align: 'center' })
}

function drawMoveList(ch, x0) {
  const x = x0 + 20
  const rows = moveList(ch, simpleOn())
  panel(x, 64, 530, 52 + rows.length * 30 + 30, 0.92)
  text(`${ch.name}의 기술표 ${simpleOn() ? '(간편 입력)' : '(커맨드 · 오른쪽을 볼 때)'}`, x + 20, 94, { size: 19, bold: true, col: '#ffd23f' })
  rows.forEach(([nm, key], i) => {
    text(key, x + 20, 128 + i * 30, { size: 15, bold: true, col: '#ffe9a8' })
    text(nm, x + 210, 128 + i * 30, { size: 15 })
  })
  text('H 또는 Esc로 닫기 · 왼쪽을 보고 있으면 ←→ 를 반대로', x + 20, 128 + rows.length * 30 + 10, { size: 12, col: '#a8a0c8' })
}

const PAUSE_ITEMS = () => [
  ['계속하기', () => (app.paused = false)],
  ['기술표 보기', () => {
    app.paused = false
    app.showMoves = true
  }],
  ...(app.mode === 'training' ? [['연습 상대 동작 바꾸기', cycleDummy]] : []),
  ['캐릭터 다시 고르기', () => pickMode(app.mode)],
  ['타이틀로', () => go('title')],
]
function cycleDummy() {
  const order = ['dummy', 'guard', 'cpu']
  app.dummy = order[(order.indexOf(app.dummy) + 1) % 3]
  if (app.game && app.ai[1]) app.ai[1].mode = app.dummy
  sfx.move()
}
function drawPause() {
  ctx.fillStyle = 'rgba(4,2,12,0.6)'
  ctx.fillRect(0, 0, W, H)
  panel(W / 2 - 170, 120, 340, 300, 0.95)
  text('일시정지', W / 2, 160, { size: 26, bold: true, align: 'center', col: '#ffd23f' })
  PAUSE_ITEMS().forEach(([label, fn], i) => button(W / 2 - 130, 182 + i * 46, 260, 38, label, app.pauseSel === i, () => {
    app.pauseSel = i
    fn()
  }))
}

// 경기 결과
function resultItems(g) {
  const won = g.winner === 0
  if (app.mode === 'arcade') {
    if (won) return [[app.ladderPos >= app.ladder.length - 1 ? '엔딩 보기' : '다음 상대로!', nextArcade], ['타이틀로', () => go('title')]]
    return [['이어하기 (같은 상대와 다시)', () => {
      app.continues++
      startMatch(g.f[0].ch.id, g.f[1].ch.id)
    }], ['캐릭터 다시 고르기', () => pickMode('arcade')], ['타이틀로', () => go('title')]]
  }
  return [['다시 한 판', () => startMatch(g.f[0].ch.id, g.f[1].ch.id)], ['캐릭터 다시 고르기', () => pickMode(app.mode)], ['타이틀로', () => go('title')]]
}
function drawResult(g) {
  ctx.fillStyle = 'rgba(4,2,12,0.55)'
  ctx.fillRect(0, 0, W, H)
  const won = g.winner === 0
  const title = app.mode === 'versus' ? `${g.winner === 0 ? '1P' : '2P'} ${g.f[g.winner].ch.name} 승리!` : won ? '승리!' : '패배…'
  bigText(ctx, title, 170, won || app.mode === 'versus' ? '#ffd23f' : '#8aa0ff', 64)
  const items = resultItems(g)
  items.forEach(([label, fn], i) => button(W / 2 - 160, 230 + i * 52, 320, 44, label, app.resultSel === i, () => {
    app.resultSel = i
    fn()
  }))
  if (app.mode === 'arcade') text(`아케이드 ${app.ladderPos + 1} / ${app.ladder.length} 번째 상대 · 이어하기 ${app.continues}회`, W / 2, 400, { size: 14, align: 'center', col: '#c8c0e8' })
  // 이긴 사람의 한마디
  const wch = g.f[g.winner].ch
  if (!app.quote || app.quoteFor !== g) {
    const list = QUOTES[wch.id] || ['']
    app.quote = list[Math.floor(Math.random() * list.length)]
    app.quoteFor = g
  }
  panel(W / 2 - 300, 420, 600, 50, 0.85)
  text(`${wch.name}: "${app.quote}"`, W / 2, 451, { size: 16, align: 'center', col: '#fff4d0' })
}

function nextArcade() {
  const g = app.game
  if (app.ladderPos >= app.ladder.length - 1) {
    const me = g.f[0].ch
    save.clears[me.id] = true
    const newly = !save.bossUnlocked
    save.bossUnlocked = true
    writeSave()
    app.endingNew = newly
    app.endingChar = me
    app.screen = 'ending'
    app.endT = 0
    sfx.win()
    playMusic(5)
    return
  }
  app.ladderPos++
  startMatch(g.f[0].ch.id, app.ladder[app.ladderPos])
}

function drawEnding() {
  backdrop()
  const ch = app.endingChar
  drawPortrait(ctx, ch, W / 2, 470, 2.1, app.t, 1, 'win')
  bigText(ctx, '아케이드 클리어!', 110, '#ffd23f', 60)
  text(`${ch.name}, 주먹왕 토너먼트 우승!`, W / 2, 156, { size: 22, bold: true, align: 'center' })
  text(`이어하기 ${app.continues}회 · 난이도 ${diffName()}`, W / 2, 184, { size: 15, align: 'center', col: '#c8c0e8' })
  panel(W / 2 - 330, 200, 660, 64, 0.82)
  wrap(ENDINGS[ch.id] || '', W / 2 - 310, 226, 620, 22, { size: 15 })
  if (app.endingNew) text('🔓 보스 "섀도"를 이제 고를 수 있어요!', W / 2, 292, { size: 18, bold: true, align: 'center', col: '#d8a0ff' })
  button(W / 2 - 100, H - 70, 200, 44, '타이틀로', true, () => go('title'))
}

// ---------------------------------------------------------------- 키보드
function confirmKey(code) {
  return code === 'Enter' || code === 'Space' || code === 'KeyJ' || code === 'NumpadEnter'
}
function backKey(code) {
  return code === 'Escape' || code === 'Backspace' || code === 'KeyK'
}
function upKey(c) {
  return c === 'ArrowUp' || c === 'KeyW'
}
function downKey(c) {
  return c === 'ArrowDown' || c === 'KeyS'
}

addEventListener('keydown', (e) => {
  unlock()
  const c = e.code
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Tab'].includes(c)) e.preventDefault()
  held.add(c)
  if (e.repeat) return
  if (c === 'KeyM') {
    document.getElementById('mute').textContent = toggleMute() ? '소리 끔' : '소리 켬'
    return
  }
  const sc = app.screen
  if (sc === 'title') {
    const n = TITLE_ITEMS.length
    if (upKey(c)) (app.menuSel = (app.menuSel + n - 1) % n), sfx.move()
    else if (downKey(c)) (app.menuSel = (app.menuSel + 1) % n), sfx.move()
    else if (TITLE_ITEMS[app.menuSel].diff && (c === 'ArrowLeft' || c === 'KeyA')) cycleDiff(-1)
    else if (TITLE_ITEMS[app.menuSel].diff && (c === 'ArrowRight' || c === 'KeyD')) cycleDiff(1)
    else if (TITLE_ITEMS[app.menuSel].inputMode && ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(c)) toggleSimple()
    else if (confirmKey(c)) TITLE_ITEMS[app.menuSel].fn()
  } else if (sc === 'help' || sc === 'ending') {
    if (confirmKey(c) || backKey(c)) go('title')
  } else if (sc === 'select') {
    const twoP = app.mode === 'versus'
    if (twoP) {
      if (c === 'KeyA') movePick(0, -1)
      else if (c === 'KeyD') movePick(0, 1)
      else if (c === 'KeyJ' || c === 'Space') confirmPick(0)
      else if (c === 'ArrowLeft') movePick(1, -1)
      else if (c === 'ArrowRight') movePick(1, 1)
      else if (c === 'Comma' || c === 'Numpad1' || c === 'Enter' || c === 'NumpadEnter') confirmPick(app.picked[0] ? 1 : 0)
      else if (c === 'Escape' || c === 'Backspace') {
        if (app.picked[1]) app.picked[1] = false
        else if (app.picked[0]) app.picked[0] = false
        else go('title')
      }
    } else {
      if (c === 'ArrowLeft' || c === 'KeyA') movePick(0, -1)
      else if (c === 'ArrowRight' || c === 'KeyD') movePick(0, 1)
      else if (confirmKey(c)) confirmPick(0)
      else if (backKey(c)) {
        if (app.pickStep === 1) app.pickStep = 0
        else go('title')
      }
    }
  } else if (sc === 'vs') {
    if (confirmKey(c)) app.vsT = 999
  } else if (sc === 'fight') {
    const g = app.game
    if (g.phase === 'matchEnd' && g.phaseT > 60 && !app.paused) {
      const items = resultItems(g)
      if (upKey(c)) app.resultSel = (app.resultSel + items.length - 1) % items.length
      else if (downKey(c)) app.resultSel = (app.resultSel + 1) % items.length
      else if (c === 'Enter' || c === 'Space' || c === 'NumpadEnter') items[app.resultSel][1]()
      return
    }
    if (app.showMoves && (c === 'Escape' || c === 'KeyH')) {
      app.showMoves = false
      return
    }
    if (app.paused) {
      const items = PAUSE_ITEMS()
      if (upKey(c)) (app.pauseSel = (app.pauseSel + items.length - 1) % items.length), sfx.move()
      else if (downKey(c)) (app.pauseSel = (app.pauseSel + 1) % items.length), sfx.move()
      else if (c === 'Enter' || c === 'Space') items[app.pauseSel][1]()
      else if (c === 'Escape') app.paused = false
      return
    }
    if (c === 'Escape' || c === 'Enter' || c === 'KeyP') {
      app.paused = true
      app.pauseSel = 0
    } else if (c === 'KeyH') app.showMoves = !app.showMoves
    else if (c === 'KeyT' && app.mode === 'training') cycleDummy()
  }
})
addEventListener('keyup', (e) => held.delete(e.code))
addEventListener('blur', () => {
  held.clear()
  // 다른 창으로 가면 싸움을 잠깐 멈춘다
  if (app.screen === 'fight' && app.game && app.game.phase !== 'matchEnd' && !app.paused) {
    app.paused = true
    app.pauseSel = 0
  }
})

// 마우스·터치로 메뉴 누르기
cv.addEventListener('pointerdown', (e) => {
  unlock()
  const r = cv.getBoundingClientRect()
  const x = ((e.clientX - r.left) * W) / r.width
  const y = ((e.clientY - r.top) * H) / r.height
  if (app.screen === 'vs') {
    app.vsT = 999
    return
  }
  if (app.screen === 'fight' && !app.paused && !(app.game.phase === 'matchEnd' && app.game.phaseT > 60)) {
    // 싸움 중 화면 위쪽을 누르면 일시정지
    if (y < 80) {
      app.paused = true
      app.pauseSel = 0
    }
    return
  }
  for (let i = btns.length - 1; i >= 0; i--) {
    const b = btns[i]
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      b.fn()
      return
    }
  }
})
document.getElementById('mute').textContent = isMuted() ? '소리 끔' : '소리 켬'
document.getElementById('mute').addEventListener('click', (e) => {
  unlock()
  e.currentTarget.textContent = toggleMute() ? '소리 끔' : '소리 켬'
})

// 터치 버튼
const touchEl = document.getElementById('touch')
const isTouch = matchMedia('(pointer: coarse)').matches
for (const b of touchEl.querySelectorAll('button')) {
  const k = b.dataset.k
  const on = (e) => {
    e.preventDefault()
    unlock()
    touch[k] = true
    b.classList.add('on')
  }
  const off = (e) => {
    e.preventDefault()
    touch[k] = false
    b.classList.remove('on')
  }
  b.addEventListener('pointerdown', on)
  b.addEventListener('pointerup', off)
  b.addEventListener('pointercancel', off)
  b.addEventListener('pointerleave', off)
}

// ---------------------------------------------------------------- 진행
function handleEvents(g) {
  for (const e of g.events) {
    if (e.type === 'hit') sfx.hit(e.heavy)
    else if (e.type === 'block') sfx.block()
    else if (e.type === 'swing') sfx.swing(e.heavy)
    else if (e.type === 'special') {
      sfx.special()
      if (e.side === 0 && e.id && !app.practice[e.id]) {
        app.practice[e.id] = true
        if (g.training) sfx.select()
      }
    } else if (e.type === 'tech') sfx.clash()
    else if (e.type === 'dizzy') sfx.counter()
    else if (e.type === 'first') sfx.counter()
    else if (e.type === 'proj') sfx.proj()
    else if (e.type === 'super') {
      sfx.super()
      if (e.side === 0) app.practice.super = true
      app.superName = e.name
      app.superCol = g.f[e.side].ch.look.accent
    } else if (e.type === 'jump') sfx.jump()
    else if (e.type === 'land') sfx.land(e.heavy)
    else if (e.type === 'throw') sfx.throwHit()
    else if (e.type === 'clash') sfx.clash()
    else if (e.type === 'teleport') sfx.teleport()
    else if (e.type === 'quake') sfx.quake()
    else if (e.type === 'armor') sfx.armor()
    else if (e.type === 'counter') sfx.counter()
    else if (e.type === 'dash') sfx.swing(false)
    else if (e.type === 'ko') sfx.ko()
    else if (e.type === 'round') sfx.round()
    else if (e.type === 'fight') sfx.fight()
    else if (e.type === 'matchEnd') {
      const iWon = e.winner === 0 || app.mode === 'versus'
      if (iWon) sfx.win()
      else sfx.lose()
      stopMusic()
      if (!save.tutDone && app.mode !== 'versus') {
        save.tutDone = true
        writeSave()
      }
    }
  }
}

function tick() {
  if (app.screen === 'vs') {
    app.vsT++
    if (app.vsT === 2) sfx.select()
    if (app.vsT > 110) {
      app.screen = 'fight'
      playMusic(app.stage)
    }
    return
  }
  if (app.screen !== 'fight' || app.paused || app.showMoves) return
  const g = app.game
  if (app.tipT > 0) app.tipT--
  const one = app.mode !== 'versus'
  let in1 = readInput(P1, one ? P1_ARROWS : null)
  if (isTouch) for (const k of Object.keys(in1)) in1[k] = in1[k] || touch[k]
  const in2 = app.ai[1] ? aiInput(app.ai[1], g.f[1], g.f[0], g) : readInput(P2)
  step(g, [in1, in2])
  if (g.training) recordInput(in1, g.f[0].facing)
  handleEvents(g)
}

let last = performance.now()
let acc = 0
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  app.t += dt
  acc += dt
  let n = 0
  while (acc >= 1 / 60 && n < 5) {
    tick()
    acc -= 1 / 60
    n++
  }
  btns = []
  ctx.clearRect(0, 0, W, H)
  if (app.screen === 'title') drawTitle()
  else if (app.screen === 'help') drawHelp()
  else if (app.screen === 'select') drawSelect()
  else if (app.screen === 'vs') drawVs()
  else if (app.screen === 'fight') drawFight()
  else if (app.screen === 'ending') drawEnding()
  touchEl.classList.toggle('on', isTouch && app.screen === 'fight' && !app.paused)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
go('title')

// 점검용
window.__fight = { app, get game() { return app.game } }
