// 횡스크롤 슈팅 — 게임 로직 (화면과 분리: DOM 없이 Node 에서 봇으로 검증할 수 있다)
// 그리기·소리는 game.ev(이벤트 큐)를 읽어서 처리한다.
export const W = 960
export const H = 540
const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const rnd = (a, b) => a + Math.random() * (b - a)
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

export const DIFFS = [
  { name: '쉬움', hp: 5, lives: 3, bombs: 4, bspd: 0.7, brate: 0.55, inv: 2.4, bossHp: 0.75, desc: '하트 5칸 · 적 탄이 느리고 적어요. 처음이라면 여기!' },
  { name: '보통', hp: 3, lives: 3, bombs: 3, bspd: 0.88, brate: 0.82, inv: 2.0, bossHp: 0.9, desc: '하트 3칸 · 표준 난이도.' },
  { name: '어려움', hp: 3, lives: 2, bombs: 2, bspd: 1.06, brate: 1.1, inv: 1.6, bossHp: 1.1, desc: '하트 3칸 · 탄막이 빽빽해요.' },
]

export const WEAPONS = {
  vulcan: { id: 'vulcan', name: '벌컨', color: '#ffd23f', desc: '부채꼴로 퍼지는 연사. 넓은 범위를 정리해요.' },
  laser: { id: 'laser', name: '레이저', color: '#5ee7ff', desc: '적을 꿰뚫는 레이저. 일직선 화력이 강해요.' },
  missile: { id: 'missile', name: '호밍', color: '#7dff7a', desc: '적을 쫓아가는 미사일. 조준이 서툴러도 OK.' },
}
export const WEAPON_IDS = ['vulcan', 'laser', 'missile']

export const STAGES = [
  { id: 's1', name: '성운 회랑', en: 'NEBULA CORRIDOR', bg: 'nebula', scroll: 70, length: 92, boss: 'guardian', bossName: '가디언 코어' },
  { id: 's2', name: '소행성 지대', en: 'ASTEROID BELT', bg: 'asteroid', scroll: 85, length: 96, boss: 'crusher', bossName: '록 크러셔' },
  { id: 's3', name: '기계 요새', en: 'IRON FORTRESS', bg: 'fortress', scroll: 110, length: 100, boss: 'fortress', bossName: '포트리스 캐논', terrain: true },
  { id: 's4', name: '모함 심장부', en: 'MOTHERSHIP CORE', bg: 'mother', scroll: 95, length: 104, boss: 'mother', bossName: '마더 브레인' },
]

export const EDEF = {
  drone: { hp: 1, r: 15, score: 100 },
  swarm: { hp: 1, r: 14, score: 120 },
  darter: { hp: 4, r: 18, score: 250 },
  gunship: { hp: 18, r: 32, score: 900 },
  elite: { hp: 150, r: 44, score: 8000 },
  carrier: { hp: 6, r: 22, score: 300 },
  turret: { hp: 5, r: 18, score: 300 },
  mine: { hp: 3, r: 16, score: 150 },
  kamikaze: { hp: 2, r: 14, score: 160 },
  rock: { hp: 9, r: 36, score: 200 },
  rockS: { hp: 2, r: 17, score: 60 },
}
export const BOSSES = {
  guardian: { hp: 300, r: 64 },
  crusher: { hp: 380, r: 74 },
  fortress: { hp: 460, r: 70 },
  mother: { hp: 540, r: 86 },
}

// ---------- 지형 (3스테이지) ----------
export function terrainTop(s) { return 58 + 34 * Math.sin(s * 0.0042) + 22 * Math.sin(s * 0.011 + 1) }
export function terrainBot(s) { return 58 + 34 * Math.sin(s * 0.0051 + 2) + 22 * Math.sin(s * 0.0131 + 0.4) }

// ---------- 스테이지 스크립트 ----------
// [시각(초), 종류, 인자]
function line(t, n, y, gap = 0.32, type = 'drone', extra = {}) { const out = []; for (let i = 0; i < n; i++) out.push([t + i * gap, type, { y, ...extra }]); return out }
function swarmGroup(t, n, y, amp = 70) { const g = Math.random(); const out = []; for (let i = 0; i < n; i++) out.push([t + i * 0.26, 'swarm', { y, amp, ph: i * 0.45, group: g, size: n }]); return out }
function buildScript(si) {
  const S = []
  const add = (arr) => S.push(...arr)
  const one = (t, type, o = {}) => S.push([t, type, o])
  if (si === 0) {
    add(line(2, 5, 130)); add(line(6, 5, 410))
    one(9.5, 'carrier', { y: 270, drop: 'P' })
    add(swarmGroup(12, 6, 210)); one(16, 'darter', { y: 150 }); one(16.6, 'darter', { y: 390 })
    add(line(20, 4, 180, 0.3)); add(line(20.2, 4, 360, 0.3))
    add(swarmGroup(24, 6, 340)); one(28.5, 'carrier', { y: 160, drop: 'P' })
    one(31, 'gunship', { y: 270, drop: 'H' })
    for (let k = 0; k < 3; k++) { add(line(38 + k * 2.4, 4, k % 2 ? 420 : 120, 0.28)) }
    one(45, 'darter', { y: 120 }); one(45.5, 'darter', { y: 270 }); one(46, 'darter', { y: 420 })
    add(line(50, 4, 0, 0.55, 'kamikaze'))
    one(54, 'carrier', { y: 380, drop: 'W' })
    add(swarmGroup(57, 7, 170)); add(swarmGroup(59, 7, 370))
    one(64, 'gunship', { y: 160, drop: 'P' }); one(64.5, 'gunship', { y: 380, drop: 'B' })
    add(line(73, 6, 270, 0.25)); one(75, 'darter', { y: 140 }); one(76, 'darter', { y: 400 })
    one(79, 'carrier', { y: 270, drop: 'P' })
    add(swarmGroup(82, 6, 260, 120)); add(line(84, 4, 0, 0.5, 'kamikaze'))
    add(line(88, 5, 150, 0.25)); add(line(88.2, 5, 390, 0.25))
  } else if (si === 1) {
    for (let t = 3; t < 92; t += 1.7) one(t + rnd(-0.3, 0.3), Math.random() < 0.55 ? 'rock' : 'rockS', { y: rnd(60, 480) })
    add(line(5, 5, 270, 0.3)); one(10, 'carrier', { y: 200, drop: 'P' })
    add(line(14, 3, 0, 0.9, 'mine')); add(swarmGroup(18, 6, 150))
    one(23, 'darter', { y: 380 }); one(23.5, 'darter', { y: 160 })
    one(28, 'gunship', { y: 270, drop: 'H' })
    add(line(35, 4, 0, 0.7, 'mine')); add(swarmGroup(38, 7, 380))
    one(43, 'carrier', { y: 330, drop: 'P' }); add(line(46, 5, 120, 0.28))
    one(51, 'darter', { y: 120 }); one(51.4, 'darter', { y: 270 }); one(51.8, 'darter', { y: 420 })
    add(line(56, 4, 0, 0.5, 'kamikaze')); one(60, 'gunship', { y: 170, drop: 'B' }); one(61, 'gunship', { y: 380, drop: 'P' })
    add(line(68, 5, 0, 0.6, 'mine')); one(72, 'carrier', { y: 270, drop: 'W' })
    add(swarmGroup(76, 7, 200, 100)); add(swarmGroup(79, 7, 340, 100))
    one(84, 'darter', { y: 200 }); one(84.5, 'darter', { y: 340 }); add(line(88, 4, 0, 0.45, 'kamikaze'))
  } else if (si === 2) {
    for (let t = 6; t < 96; t += 2.6) one(t, 'turret', { side: Math.floor(t / 2.6) % 2 ? 'top' : 'bot' })
    add(line(3, 5, 270, 0.3)); one(8, 'carrier', { y: 270, drop: 'P' })
    add(swarmGroup(12, 6, 220)); one(17, 'darter', { y: 200 }); one(17.5, 'darter', { y: 340 })
    one(22, 'gunship', { y: 270, drop: 'H' }); add(line(28, 3, 0, 0.8, 'mine'))
    add(swarmGroup(33, 7, 300)); one(38, 'carrier', { y: 240, drop: 'P' })
    one(42, 'darter', { y: 180 }); one(42.4, 'darter', { y: 270 }); one(42.8, 'darter', { y: 360 })
    add(line(48, 4, 0, 0.5, 'kamikaze')); one(53, 'gunship', { y: 210, drop: 'B' }); one(54, 'gunship', { y: 330, drop: 'P' })
    add(line(62, 6, 270, 0.25)); add(line(66, 4, 0, 0.6, 'mine')); one(70, 'carrier', { y: 270, drop: 'W' })
    add(swarmGroup(74, 7, 230, 90)); one(79, 'darter', { y: 200 }); one(79.4, 'darter', { y: 340 })
    one(84, 'gunship', { y: 270, drop: 'H' }); add(line(90, 5, 0, 0.4, 'kamikaze'))
  } else {
    add(swarmGroup(2, 7, 150)); add(swarmGroup(3.5, 7, 390)); one(8, 'carrier', { y: 270, drop: 'P' })
    one(11, 'gunship', { y: 170, drop: 'H' }); one(11.5, 'gunship', { y: 370, drop: 'P' })
    add(line(18, 5, 0, 0.45, 'kamikaze')); add(line(20, 4, 0, 0.6, 'mine'))
    one(25, 'darter', { y: 110 }); one(25.4, 'darter', { y: 210 }); one(25.8, 'darter', { y: 330 }); one(26.2, 'darter', { y: 430 })
    add(swarmGroup(31, 8, 270, 140)); one(35, 'carrier', { y: 200, drop: 'B' })
    for (let k = 0; k < 4; k++) add(line(39 + k * 1.8, 4, k % 2 ? 430 : 110, 0.24))
    one(47, 'gunship', { y: 270, drop: 'P' }); add(line(48, 4, 0, 0.6, 'mine'))
    add(line(54, 6, 0, 0.4, 'kamikaze')); one(58, 'carrier', { y: 340, drop: 'H' })
    add(swarmGroup(62, 8, 180)); add(swarmGroup(64, 8, 360))
    one(69, 'gunship', { y: 140, drop: 'P' }); one(69.5, 'gunship', { y: 400, drop: 'B' })
    one(76, 'darter', { y: 150 }); one(76.3, 'darter', { y: 270 }); one(76.6, 'darter', { y: 390 })
    add(line(81, 5, 0, 0.5, 'mine')); one(85, 'carrier', { y: 270, drop: 'W' })
    add(swarmGroup(89, 8, 270, 150)); add(line(94, 6, 0, 0.35, 'kamikaze')); one(98, 'gunship', { y: 270, drop: 'H' })
  }
  // 중간 보스: 스테이지 한가운데
  S.push([[47, 48, 50, 52][si], 'elite', { y: 270, drop: 'P' }])
  return S.sort((a, b) => a[0] - b[0])
}

// ---------- 게임 ----------
export class Game {
  constructor({ diff = 0, stage = 0, weapon = 'vulcan', score = 0, autoFire = true, god = false } = {}) {
    this.diff = DIFFS[diff] || DIFFS[0]
    this.diffIdx = diff
    this.stageIdx = stage
    this.score = score
    this.autoFire = autoFire
    this.god = god // 테스트용 무적
    this.nextExtend = (Math.floor(score / 100000) + 1) * 100000
    this.ev = []
    const d = this.diff
    this.player = { x: 150, y: H / 2, r: 5, hp: d.hp, maxHp: d.hp, lives: d.lives, bombs: d.bombs, power: 1, weapon, inv: 2, fireCd: 0, hist: [], dead: false, tilt: 0, bombT: 0 }
    this.stats = { kills: 0, hits: 0, bombsUsed: 0, deaths: 0, graze: 0, maxChain: 0 }
    this.startStage(stage)
  }
  emit(type, data = {}) { this.ev.push({ type, ...data }) }

  startStage(i) {
    this.stageIdx = i
    this.stage = STAGES[i]
    this.script = buildScript(i)
    this.si = 0
    this.t = 0
    this.phase = 'intro'
    this.phaseT = 0
    this.scroll = 0
    this.enemies = []
    this.pb = []
    this.eb = []
    this.items = []
    this.beams = []
    this.boss = null
    this.chain = 0
    this.chainT = 0
    this.groups = {}
    this.st = { kills: 0, graze: 0, maxChain: 0, hits: 0, spawned: 0 } // 이번 스테이지 통계
    this.terrainK = 0 // 지형 높이 배율 (0 → 1)
    const p = this.player
    p.x = 150; p.y = H / 2; p.inv = Math.max(p.inv, 2); p.hist = []
    this.emit('stage', { i })
  }

  // ---------- 진행 ----------
  update(dt, input) {
    this.phaseT += dt
    const st = this.stage
    if (this.phase === 'gameover' || this.phase === 'ending') return
    this.scroll += st.scroll * dt
    if (st.terrain) this.terrainK = clamp(this.terrainK + dt * (this.phase === 'boss' || this.phase === 'warning' ? -0.4 : 0.35), this.phase === 'boss' ? 0.35 : 0, 1)
    if (this.phase === 'intro') { if (this.phaseT > 2.4) { this.phase = 'play'; this.phaseT = 0 } }
    else if (this.phase === 'play') {
      this.t += dt
      while (this.si < this.script.length && this.script[this.si][0] <= this.t) { const [, type, o] = this.script[this.si++]; this.spawn(type, o) }
      if (this.t > st.length && (this.enemies.length === 0 || this.t > st.length + 6)) { this.phase = 'warning'; this.phaseT = 0; this.emit('warning') }
    } else if (this.phase === 'warning') {
      if (this.phaseT > 3) { this.phase = 'boss'; this.phaseT = 0; this.spawnBoss() }
    } else if (this.phase === 'bossdown') {
      if (Math.random() < 0.5) this.emit('explode', { x: this.boss.x + rnd(-80, 80), y: this.boss.y + rnd(-70, 70), size: rnd(0.6, 1.4), color: '#ffb347' })
      if (this.phaseT > 2.6) {
        this.boss = null
        const p = this.player
        this.bonus = { hp: p.hp * 1000 * (this.stageIdx + 1), bomb: p.bombs * 500, nomiss: this.st.hits === 0 ? 20000 * (this.stageIdx + 1) : 0 }
        this.addScore(this.bonus.hp + this.bonus.bomb + this.bonus.nomiss)
        this.phase = 'clear'; this.phaseT = 0; this.emit('clear')
      }
    } else if (this.phase === 'clear') {
      if (this.phaseT > 4.5) {
        if (this.stageIdx >= STAGES.length - 1) { this.phase = 'ending'; this.emit('ending') }
        else this.startStage(this.stageIdx + 1)
        return
      }
    }
    this.updatePlayer(dt, input)
    this.updateEnemies(dt)
    if (this.boss && this.phase === 'boss') this.updateBoss(dt)
    this.updateBullets(dt)
    this.updateItems(dt)
    this.updateBeams(dt)
    this.collide()
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) this.chain = 0 }
  }

  // ---------- 플레이어 ----------
  updatePlayer(dt, input) {
    const p = this.player
    if (p.dead) {
      p.deadT -= dt
      if (p.deadT <= 0) { p.dead = false; p.x = 120; p.y = H / 2; p.inv = 3; this.emit('respawn') }
      return
    }
    p.inv = Math.max(0, p.inv - dt)
    const sp = input.focus ? 165 : 300
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0)
    if (input.tx !== undefined && input.tx !== null) { // 터치: 손가락 위치를 따라간다
      const dx = input.tx - p.x, dy = input.ty - p.y
      const d = Math.hypot(dx, dy)
      if (d > 4) { mx = dx / Math.max(d, 40); my = dy / Math.max(d, 40) } else { mx = 0; my = 0 }
    }
    const ml = Math.hypot(mx, my)
    if (ml > 1) { mx /= ml; my /= ml }
    p.x = clamp(p.x + mx * sp * dt, 24, W - 40)
    p.y = clamp(p.y + my * sp * dt, 22, H - 22)
    p.tilt += (my - p.tilt) * Math.min(1, dt * 10)
    // 지형에 닿으면 밀려나며 피해
    if (this.stage.terrain && this.terrainK > 0.05) {
      const top = terrainTop(this.scroll + p.x) * this.terrainK, bot = H - terrainBot(this.scroll + p.x) * this.terrainK
      if (p.y < top + 8) { p.y = top + 10; this.hurt('wall') }
      if (p.y > bot - 8) { p.y = bot - 10; this.hurt('wall') }
    }
    p.hist.unshift({ x: p.x, y: p.y })
    if (p.hist.length > 60) p.hist.length = 60
    // 사격
    p.fireCd -= dt
    if ((input.fire || this.autoFire) && p.fireCd <= 0 && this.phase !== 'clear' && this.phase !== 'intro') this.shoot()
    if (input.bomb) this.useBomb()
    p.bombT = Math.max(0, p.bombT - dt)
  }
  options() {
    const p = this.player
    const n = p.power >= 4 ? 2 : p.power >= 3 ? 1 : 0
    const out = []
    for (let k = 1; k <= n; k++) { const h = p.hist[Math.min(p.hist.length - 1, k * 8)] || p; out.push({ x: h.x - 14, y: h.y + (k === 1 ? -32 : 32) }) }
    return out
  }
  shoot() {
    const p = this.player
    const w = p.weapon, pw = p.power
    const push = (o) => this.pb.push({ x: p.x + 22, y: p.y, vx: 900, vy: 0, dmg: 1, r: 6, kind: w, life: 1.4, hit: null, ...o })
    if (w === 'vulcan') {
      p.fireCd = 0.085
      const ys = pw >= 2 ? [-5, 5] : [-4, 4]
      for (const dy of ys) push({ y: p.y + dy })
      const spread = pw >= 4 ? [0.14, 0.28] : pw >= 3 ? [0.12, 0.24] : pw >= 2 ? [0.13] : []
      for (const a of spread) { push({ vx: 900 * Math.cos(a), vy: -900 * Math.sin(a) }); push({ vx: 900 * Math.cos(a), vy: 900 * Math.sin(a) }) }
    } else if (w === 'laser') {
      p.fireCd = 0.11
      push({ vx: 1400, dmg: 0.85 + pw * 0.18, r: 5 + pw * 2.2, len: 60 + pw * 14, pierce: true })
    } else {
      p.fireCd = 0.13
      push({ vx: 950, dmg: 1 })
      if (!p.missCd || p.missCd <= 0) {
        const n = 1 + pw
        for (let i = 0; i < n; i++) this.pb.push({ x: p.x, y: p.y + (i % 2 ? 12 : -12), vx: 180, vy: (i % 2 ? 1 : -1) * (120 + i * 30), dmg: 1.6, r: 6, kind: 'homing', life: 2.6, target: null })
        p.missCd = 0.55
      }
    }
    if (p.missCd > 0) p.missCd -= p.fireCd
    // 옵션도 같이 쏜다
    for (const o of this.options()) this.pb.push({ x: o.x + 12, y: o.y, vx: w === 'laser' ? 1400 : 950, vy: 0, dmg: w === 'laser' ? 0.7 : 0.8, r: w === 'laser' ? 6 : 5, kind: w === 'laser' ? 'laser' : 'opt', len: w === 'laser' ? 50 : 0, pierce: w === 'laser', life: 1.2, hit: null })
    this.emit('shot', { w })
  }
  useBomb() {
    const p = this.player
    if (p.bombs <= 0 || p.bombT > 0 || p.dead) return
    p.bombs--
    p.bombT = 1.2
    p.inv = Math.max(p.inv, 2.2)
    this.stats.bombsUsed++
    for (const b of this.eb) this.emit('spark', { x: b.x, y: b.y, color: '#ffe27a' })
    this.eb.length = 0
    this.beams.length = 0
    for (const e of this.enemies) this.damage(e, 18, true)
    if (this.boss && this.phase === 'boss') this.damageBoss(this.boss.maxHp * 0.06 + 10)
    this.emit('bomb', { x: p.x, y: p.y })
  }
  hurt(why) {
    const p = this.player
    if (this.god || p.inv > 0 || p.dead || this.phase === 'clear') return
    p.hp--
    this.stats.hits++
    this.st.hits++
    p.inv = this.diff.inv
    p.power = Math.max(1, p.power - 1)
    this.chain = 0
    this.emit('hurt', { x: p.x, y: p.y, why })
    if (p.hp <= 0) {
      this.stats.deaths++
      p.lives--
      this.emit('death', { x: p.x, y: p.y })
      if (p.lives < 0) { this.phase = 'gameover'; this.phaseT = 0; this.emit('gameover'); return }
      p.dead = true; p.deadT = 1.4
      p.hp = p.maxHp
      p.bombs = Math.max(p.bombs, this.diff.bombs)
      this.eb.length = 0
    }
  }

  // ---------- 적 ----------
  spawn(type, o = {}) {
    const def = EDEF[type]
    const e = { type, hp: def.hp * (o.hpMul || 1), maxHp: def.hp, r: def.r, x: o.x ?? W + 40, y: o.y ?? rnd(80, H - 80), vx: 0, vy: 0, t: 0, flash: 0, fireT: rnd(0.6, 1.6), ...o }
    e.y0 = e.y
    if (type === 'drone') e.vx = -180
    if (type === 'swarm') e.vx = -210
    if (type === 'darter') { e.vx = -520; e.stopX = rnd(560, 760) }
    if (type === 'gunship') { e.vx = -90; e.stopX = rnd(700, 780) }
    if (type === 'elite') { e.vx = -120; e.stopX = 740; e.hp = e.maxHp = Math.round(def.hp * this.diff.bossHp); this.emit('elite') }
    if (type === 'carrier') e.vx = -130
    if (type === 'mine') { e.vx = -75; e.y = e.y0 = o.y || rnd(90, H - 90) }
    if (type === 'kamikaze') { e.y = e.y0 = o.y || rnd(60, H - 60); e.vx = -160 }
    if (type === 'rock' || type === 'rockS') { e.vx = -rnd(70, 130); e.vy = rnd(-25, 25); e.rot = rnd(0, TAU); e.vr = rnd(-1, 1); e.shape = Array.from({ length: 9 }, () => rnd(0.78, 1.08)) }
    if (type === 'turret') { e.side = o.side || 'bot'; e.x = W + 30 }
    this.enemies.push(e)
    if (this.st) this.st.spawned++
    return e
  }
  aimed(x, y, speed, n = 1, spread = 0.22, opt = {}) {
    const p = this.player
    const base = Math.atan2(p.y - y, p.x - x)
    const s = speed * this.diff.bspd
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * spread
      this.eb.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: opt.r || 6, kind: opt.kind || 'orb', ay: opt.ay || 0 })
    }
  }
  ring(x, y, speed, n, off = 0, opt = {}) {
    const s = speed * this.diff.bspd
    for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU; this.eb.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: opt.r || 6, kind: opt.kind || 'orb' }) }
  }
  updateEnemies(dt) {
    const p = this.player
    const rate = this.diff.brate
    for (const e of this.enemies) {
      e.t += dt
      e.flash = Math.max(0, e.flash - dt)
      const canFire = e.x < W - 30 && e.x > 80 && this.phase !== 'clear' && !p.dead
      switch (e.type) {
        case 'drone':
          e.x += e.vx * dt; e.y = e.y0 + 46 * Math.sin(e.t * 3.2 + e.y0)
          if (this.stageIdx >= 2 && canFire) { e.fireT -= dt * rate; if (e.fireT <= 0) { e.fireT = rnd(2.5, 4); this.aimed(e.x, e.y, 210) } }
          break
        case 'swarm':
          e.x += e.vx * dt; e.y = e.y0 + (e.amp || 70) * Math.sin(e.t * 2.6 + (e.ph || 0))
          if (canFire) { e.fireT -= dt * rate * 0.6; if (e.fireT <= 0) { e.fireT = rnd(2.5, 4.5); if (Math.random() < 0.5) this.aimed(e.x, e.y, 200) } }
          break
        case 'darter':
          if (e.mode !== 'leave') {
            if (e.x > e.stopX) { e.x += e.vx * dt; e.vx = Math.min(-80, e.vx * (1 - dt * 1.6)) } else { e.mode = 'aim'; e.vx = 0; e.aimT = (e.aimT || 0) + dt
              if (canFire && !e.fired && e.aimT > 0.45) { e.fired = true; this.aimed(e.x, e.y, 250, this.diffIdx === 0 ? 1 : 3, 0.2) }
              if (e.aimT > 1.3) { e.mode = 'leave'; e.vy = e.y < H / 2 ? -60 : 60 } }
          } else { e.vx -= 520 * dt; e.vy *= 1 + dt * 2; e.x += e.vx * dt; e.y += e.vy * dt }
          break
        case 'gunship':
          if (e.x > e.stopX) e.x += e.vx * dt
          else { e.y = e.y0 + 60 * Math.sin(e.t * 0.9); if (e.t > 13) e.x -= 120 * dt }
          if (canFire) { e.fireT -= dt * rate; if (e.fireT <= 0) { e.fireT = 1.7; if (e.t % 2 < 1) this.aimed(e.x - 24, e.y, 230, 5, 0.18); else this.ring(e.x, e.y, 160, this.diffIdx === 0 ? 8 : 12, e.t) } }
          break
        case 'elite': {
          if (e.x > e.stopX) e.x += e.vx * dt
          else { e.y = e.y0 + 110 * Math.sin(e.t * 0.8); if (e.t > 26) e.x -= 140 * dt }
          if (canFire) {
            e.fireT -= dt * (0.6 + 0.4 * rate)
            if (e.fireT <= 0) {
              e.pat = (e.pat || 0) + 1
              const easy = this.diffIdx === 0
              if (e.pat % 3 === 0) this.ring(e.x, e.y, 170, easy ? 10 : 16, e.t)
              else if (e.pat % 3 === 1) this.aimed(e.x - 30, e.y, 250, easy ? 3 : 5, 0.17)
              else { for (let k = 0; k < (easy ? 2 : 3); k++) this.aimed(e.x - 30, e.y + (k - 1) * 30, 230, 1) }
              e.fireT = 1.1
            }
          }
          break
        }
        case 'carrier':
          e.x += e.vx * dt; e.y = e.y0 + 22 * Math.sin(e.t * 2)
          break
        case 'turret': {
          e.x -= this.stage.scroll * dt
          const s = this.scroll + e.x
          e.y = e.side === 'top' ? terrainTop(s) * this.terrainK + 14 : H - terrainBot(s) * this.terrainK - 14
          e.aim = Math.atan2(p.y - e.y, p.x - e.x)
          if (canFire) { e.fireT -= dt * rate; if (e.fireT <= 0) { e.fireT = rnd(1.8, 2.6); this.aimed(e.x, e.y, 230, this.diffIdx === 0 ? 1 : 2, 0.16) } }
          break
        }
        case 'mine':
          e.x += e.vx * dt; e.y = e.y0 + 18 * Math.sin(e.t * 1.6); e.rot = e.t * 1.5
          break
        case 'kamikaze': {
          const a = Math.atan2(p.y - e.y, p.x - e.x)
          if (e.t > 0.6 && e.x > p.x - 40) { e.vx += Math.cos(a) * 260 * dt; e.vy += Math.sin(a) * 260 * dt }
          const sp = Math.hypot(e.vx, e.vy), max = 260
          if (sp > max) { e.vx *= max / sp; e.vy *= max / sp }
          if (e.x < p.x - 40) e.vx = Math.min(e.vx, -200)
          e.x += e.vx * dt; e.y += e.vy * dt; e.rot = Math.atan2(e.vy, e.vx)
          break
        }
        case 'rock': case 'rockS':
          e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt
          if (e.y < 30 || e.y > H - 30) e.vy *= -1
          break
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead && e.x > -120 && e.x < W + 260 && e.y > -150 && e.y < H + 150)
  }
  damage(e, dmg, bomb = false) {
    if (e.dead) return
    e.hp -= dmg
    e.flash = 0.08
    if (e.hp <= 0) this.kill(e, bomb)
    else this.emit('hit', { x: e.x, y: e.y })
  }
  kill(e) {
    e.dead = true
    this.stats.kills++
    this.st.kills++
    this.chain++
    this.st.maxChain = Math.max(this.st.maxChain, this.chain)
    this.stats.maxChain = Math.max(this.stats.maxChain, this.chain)
    this.chainT = 1.6
    const mult = this.mult()
    const def = EDEF[e.type]
    this.addScore(def.score * mult)
    const big = e.type === 'gunship' || e.type === 'rock' || e.type === 'elite'
    if (e.type === 'elite') { this.dropItem(e.x, e.y - 20, 'B'); this.emit('elitedown', { x: e.x, y: e.y }) }
    this.emit('explode', { x: e.x, y: e.y, size: big ? 1.4 : e.r / 22, color: e.type === 'rock' || e.type === 'rockS' ? '#b89a7a' : '#ffb347', big })
    if (e.drop) this.dropItem(e.x, e.y, e.drop)
    else if (e.type === 'gunship') this.dropItem(e.x, e.y, 'P')
    else if (Math.random() < 0.06) this.dropItem(e.x, e.y, 'M')
    if (e.group) {
      const g = (this.groups[e.group] = (this.groups[e.group] || 0) + 1)
      if (g >= e.size) { this.dropItem(e.x, e.y, 'M'); this.emit('groupbonus', { x: e.x, y: e.y }) }
    }
    if (e.type === 'mine') this.ring(e.x, e.y, 150, this.diffIdx === 0 ? 6 : 10, e.t)
    if (e.type === 'rock') for (const s of [-1, 1]) { const r = this.spawn('rockS', { x: e.x, y: e.y + s * 14 }); r.vy = s * 70; r.vx = -110 }
  }
  mult() { return 1 + Math.min(this.chain, 30) / 10 }
  addScore(v) {
    this.score += Math.round(v / 10) * 10
    if (this.score >= this.nextExtend) { this.nextExtend += 100000; this.player.lives++; this.emit('extend') }
  }

  // ---------- 아이템 ----------
  dropItem(x, y, type) {
    let t = type
    if (t === 'P' && this.player.power >= 4) t = 'M'
    this.items.push({ x, y, vx: -60, vy: rnd(-40, 40), type: t, t: 0, w: 0 })
  }
  updateItems(dt) {
    const p = this.player
    for (const it of this.items) {
      it.t += dt
      // 플레이어 근처면 끌려온다
      const d = Math.hypot(p.x - it.x, p.y - it.y)
      if (d < 110 && !p.dead) { it.vx += (p.x - it.x) / d * 900 * dt; it.vy += (p.y - it.y) / d * 900 * dt }
      it.x += it.vx * dt; it.y += it.vy * dt
      it.vx *= 1 - dt * 0.5; it.vy *= 1 - dt * 1.2
      if (it.y < 30 || it.y > H - 30) it.vy *= -1
      if (it.type === 'W') it.w = Math.floor(it.t / 1.6) % 3
      if (!p.dead && d < 26) { it.got = true; this.pickup(it) }
    }
    this.items = this.items.filter((it) => !it.got && it.x > -40 && it.t < 14)
  }
  pickup(it) {
    const p = this.player
    if (it.type === 'P') { p.power = Math.min(4, p.power + 1); this.emit('power', { lv: p.power }) }
    else if (it.type === 'B') { p.bombs = Math.min(6, p.bombs + 1); this.emit('item', { what: '폭탄 +1' }) }
    else if (it.type === 'H') { if (p.hp < p.maxHp) p.hp++; else this.addScore(3000); this.emit('item', { what: p.hp < p.maxHp ? '하트 +1' : '+3000' }) }
    else if (it.type === 'W') { p.weapon = WEAPON_IDS[it.w]; this.emit('weapon', { w: p.weapon }) }
    else { this.addScore(500 * this.mult()); this.emit('medal', { x: it.x, y: it.y }) }
  }

  // ---------- 보스 ----------
  spawnBoss() {
    const kind = this.stage.boss
    const def = BOSSES[kind]
    const hp = Math.round(def.hp * this.diff.bossHp)
    this.boss = { kind, x: W + 160, y: H / 2, r: def.r, hp, maxHp: hp, t: 0, flash: 0, pat: 0, patT: 0, spin: 0, parts: kind === 'mother' ? [{ dy: -130, hp: hp * 0.16, max: hp * 0.16 }, { dy: 130, hp: hp * 0.16, max: hp * 0.16 }] : null }
    this.emit('boss', { name: this.stage.bossName })
  }
  bossPhase() { const b = this.boss; return b.hp / b.maxHp > 0.66 ? 0 : b.hp / b.maxHp > 0.33 ? 1 : 2 }
  updateBoss(dt) {
    const b = this.boss
    b.t += dt
    b.flash = Math.max(0, b.flash - dt)
    // 등장
    const homeX = this.stage.boss === 'mother' ? 790 : 780
    if (b.x > homeX) { b.x -= 160 * dt; return }
    const ph = this.bossPhase()
    b.y = H / 2 + Math.sin(b.t * (0.6 + ph * 0.15)) * (this.stage.boss === 'fortress' ? 90 : 140)
    const rate = this.diff.brate
    b.patT -= dt * (0.7 + 0.3 * rate) * (1 + ph * 0.15)
    b.spin += dt * (1.2 + ph * 0.5)
    const p = this.player
    const k = this.stage.boss
    if (b.patT > 0) {
      // 패턴 진행 중 지속 사격
      if (b.stream) { b.streamT -= dt; if (b.streamT <= 0) { b.streamT = b.stream.gap; b.stream.fn(); b.stream.n--; if (b.stream.n <= 0) b.stream = null } }
      return
    }
    b.pat++
    const easy = this.diffIdx === 0
    const cx = b.x - 40, cy = b.y
    const stream = (n, gap, fn) => { b.stream = { n, gap, fn }; b.streamT = 0 }
    if (k === 'guardian') {
      const m = b.pat % (ph >= 1 ? 3 : 2)
      if (m === 0) { stream(3, 0.35, () => this.aimed(cx, cy, 240, easy ? 3 : 5, 0.18)); b.patT = 2.2 }
      else if (m === 1) { stream(easy ? 3 : 4, 0.5, () => this.ring(b.x, b.y, 170, easy ? 12 : 18, b.spin)); b.patT = 2.6 }
      else { stream(easy ? 16 : 26, 0.09, () => { this.ring(b.x, b.y, 190, 2, b.spin * 3) }); b.patT = 3 }
    } else if (k === 'crusher') {
      const m = b.pat % 3
      if (m === 0) { for (let i = 0; i < (easy ? 2 : 3); i++) { const r = this.spawn('rock', { x: b.x - 60, y: b.y + (i - 1) * 90 }); const a = Math.atan2(p.y - r.y, p.x - r.x) + (i - 1) * 0.2; r.vx = Math.cos(a) * 190; r.vy = Math.sin(a) * 190 } b.patT = 2.6 }
      else if (m === 1) { stream(3, 0.45, () => this.aimed(cx, cy, 230, easy ? 5 : 9, 0.15)); b.patT = 2.4 }
      else { stream(ph >= 1 ? 4 : 2, 0.6, () => { this.ring(b.x, b.y, 150, easy ? 10 : 16, b.spin); this.aimed(cx, cy, 280, 1) }); b.patT = 2.8 }
    } else if (k === 'fortress') {
      const m = b.pat % 3
      if (m === 0) { this.beams.push({ y: p.y, h: 44, t: 0, warn: easy ? 1.3 : 1.0, dur: 0.8 }); if (ph >= 1) this.beams.push({ y: clamp(p.y + (p.y < H / 2 ? 150 : -150), 60, H - 60), h: 44, t: 0, warn: 1.2, dur: 0.8 }); b.patT = 2.4 }
      else if (m === 1) { stream(easy ? 6 : 10, 0.18, () => { for (const sg of [-1, 1]) this.eb.push({ x: b.x - 30, y: b.y + sg * 50, vx: -rnd(150, 280) * this.diff.bspd, vy: sg * rnd(200, 320) * this.diff.bspd, ay: -sg * 230 * this.diff.bspd, r: 7, kind: 'shell' }) }); b.patT = 2.6 }
      else { for (const side of ['top', 'bot']) this.spawn('turret', { side, x: W + 10 }); stream(3, 0.5, () => this.aimed(cx, cy, 250, easy ? 3 : 5, 0.16)); b.patT = 2.6 }
    } else {
      // 마더 브레인: 양 날개 포대가 살아 있으면 날개도 쏜다
      const m = b.pat % (ph >= 2 ? 4 : 3)
      const wings = b.parts.filter((w) => w.hp > 0)
      if (m === 0) { stream(easy ? 18 : 30, 0.08, () => { this.ring(b.x, b.y, 180, ph >= 2 ? 3 : 2, b.spin * 2.4) }); b.patT = 2.8 }
      else if (m === 1) { for (const w of wings) this.aimed(b.x - 30, b.y + w.dy, 240, easy ? 3 : 5, 0.2); this.spawn('kamikaze', { x: b.x - 60, y: b.y - 60 }); this.spawn('kamikaze', { x: b.x - 60, y: b.y + 60 }); b.patT = 2.2 }
      else if (m === 2) { this.beams.push({ y: p.y, h: 50, t: 0, warn: easy ? 1.3 : 1.0, dur: 0.9 }); stream(2, 0.7, () => this.ring(b.x, b.y, 160, easy ? 12 : 18, b.spin)); b.patT = 2.6 }
      else { stream(4, 0.35, () => { this.aimed(cx, cy, 260, 7, 0.14); for (const w of wings) this.ring(b.x, b.y + w.dy, 150, 8, b.spin) }); b.patT = 2.6 }
    }
  }
  damageBoss(dmg, part = null) {
    const b = this.boss
    if (!b || this.phase !== 'boss' || b.x > W) return
    if (part) { part.hp -= dmg; if (part.hp <= 0 && !part.dead) { part.dead = true; this.emit('explode', { x: b.x - 10, y: b.y + part.dy, size: 1.6, color: '#ff7a5a', big: true }); this.addScore(5000) } return }
    b.hp -= dmg
    b.flash = 0.06
    if (b.hp <= 0) {
      b.hp = 0
      this.phase = 'bossdown'; this.phaseT = 0
      this.eb.length = 0; this.beams.length = 0
      for (const e of this.enemies) e.dead = true
      this.addScore(30000 * (this.stageIdx + 1))
      this.emit('bossdown', { x: b.x, y: b.y })
    }
  }
  updateBeams(dt) {
    for (const bm of this.beams) bm.t += dt
    this.beams = this.beams.filter((bm) => bm.t < bm.warn + bm.dur)
  }

  // ---------- 탄 ----------
  updateBullets(dt) {
    for (const b of this.pb) {
      b.life -= dt
      if (b.kind === 'homing') {
        if (!b.target || b.target.dead || (b.target === this.boss && this.phase !== 'boss')) b.target = this.nearestTarget(b)
        const sp = Math.min(760, Math.hypot(b.vx, b.vy) + 900 * dt)
        let a = Math.atan2(b.vy, b.vx)
        if (b.target) { const want = Math.atan2(b.target.y - b.y, b.target.x - b.x); let d = want - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; a += clamp(d, -7 * dt, 7 * dt) }
        else a += clamp(-a, -3 * dt, 3 * dt)
        b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp
      }
      b.x += b.vx * dt; b.y += b.vy * dt
    }
    this.pb = this.pb.filter((b) => b.life > 0 && b.x < W + 80 && b.x > -40 && b.y > -40 && b.y < H + 40 && !b.gone)
    for (const b of this.eb) { b.vy += (b.ay || 0) * dt; b.x += b.vx * dt; b.y += b.vy * dt }
    this.eb = this.eb.filter((b) => b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30 && !b.gone)
  }
  nearestTarget(b) {
    let best = null, bd = Infinity
    for (const e of this.enemies) { if (e.dead || e.x > W) continue; const d = dist2(b, e); if (d < bd) { bd = d; best = e } }
    if (this.boss && this.phase === 'boss' && this.boss.x < W) { const d = dist2(b, this.boss) * 0.6; if (d < bd) best = this.boss }
    return best
  }

  // ---------- 충돌 ----------
  collide() {
    const p = this.player
    // 내 탄 → 적
    for (const b of this.pb) {
      if (b.gone) continue
      for (const e of this.enemies) {
        if (e.dead) continue
        const reach = e.r + b.r + (b.len ? b.len * 0.5 : 0)
        const dx = Math.abs((b.x - (b.len || 0) * 0.5) - e.x), dy = Math.abs(b.y - e.y)
        if (dx < reach && dy < e.r + b.r) {
          if (b.pierce) { b.hit = b.hit || new Set(); if (b.hit.has(e)) continue; b.hit.add(e) } else b.gone = true
          this.damage(e, b.dmg)
          if (!b.pierce) break
        }
      }
      const B = this.boss
      if (!b.gone && B && this.phase === 'boss' && B.x < W - 10) {
        if (B.parts) for (const part of B.parts) {
          if (part.hp <= 0) continue
          if (Math.abs(b.x - (B.x - 10)) < 46 + b.r && Math.abs(b.y - (B.y + part.dy)) < 36 + b.r) { if (b.pierce) { b.hit = b.hit || new Set(); if (b.hit.has(part)) continue; b.hit.add(part) } else b.gone = true; this.damageBoss(b.dmg, part); this.emit('hit', { x: b.x, y: b.y }) }
        }
        if (!b.gone && Math.abs(b.x - B.x) < B.r + b.r + (b.len || 0) * 0.5 && Math.abs(b.y - B.y) < B.r * 0.8 + b.r) {
          if (b.pierce) { b.hit = b.hit || new Set(); if (b.hit.has(B)) continue; b.hit.add(B) } else b.gone = true
          // 마더 브레인: 날개가 살아 있으면 본체 피해가 줄어든다
          const shield = B.parts && B.parts.some((w) => w.hp > 0) ? 0.6 : 1
          this.damageBoss(b.dmg * shield)
          this.emit('hit', { x: b.x, y: b.y, boss: true })
        }
      }
    }
    if (p.dead) return
    // 적 탄 → 나 (판정은 작은 원)
    for (const b of this.eb) {
      const d2 = (b.x - p.x) ** 2 + (b.y - p.y) ** 2
      if (d2 < (b.r * 0.7 + p.r) ** 2) { b.gone = true; this.hurt('bullet'); break }
      // 스침(그레이즈): 가까이 스치면 점수
      if (!b.grazed && d2 < 26 * 26) { b.grazed = true; this.addScore(20); this.st.graze++; this.stats.graze++; this.emit('graze', { x: b.x, y: b.y }) }
    }
    // 적 몸통 → 나
    for (const e of this.enemies) {
      if (e.dead) continue
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (e.r * 0.75 + p.r) ** 2) { this.hurt('body'); if (e.type !== 'rock') this.damage(e, 3) }
    }
    if (this.boss && this.phase === 'boss' && (this.boss.x - p.x) ** 2 + (this.boss.y - p.y) ** 2 < (this.boss.r * 0.8) ** 2) this.hurt('body')
    // 레이저 빔
    for (const bm of this.beams) {
      if (bm.t > bm.warn && bm.t < bm.warn + bm.dur && Math.abs(p.y - bm.y) < bm.h / 2 && p.x < (this.boss ? this.boss.x : W)) this.hurt('beam')
    }
  }

  // ---------- 이어하기 ----------
  continueGame() {
    const p = this.player
    p.lives = this.diff.lives; p.hp = p.maxHp; p.bombs = this.diff.bombs; p.inv = 3; p.dead = false
    this.score = 0 // 이어하면 점수는 0부터
    this.nextExtend = 100000
    this.eb.length = 0
    this.phase = this.boss ? 'boss' : 'play'
    this.phaseT = 0
    this.emit('continue')
  }
}
