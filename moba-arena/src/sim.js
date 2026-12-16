// 게임 로직 (화면과 분리: DOM 없이 돌아가서 Node 에서 AI 대전으로 검증할 수 있다)
import { MAP, BASE, LANES, teamPath, pathLength, pointAlong, TURRET_DIST, NEXUS_TURRET_OFF, CHAMPS, CHAMP_IDS, ITEMS, BUILDS, MINION, TURRET, XP_TABLE, MAX_LEVEL, SUMMONERS } from './data.js'

const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const DEG = Math.PI / 180
// 난이도: 0 입문(초보자용) · 1 쉬움 · 2 보통 · 3 어려움
// foeDmg = 적이 우리 팀에게 주는 피해 배율, allyDmg = 우리 팀이 적에게 주는 피해 배율, humanTaken = 내가 받는 피해 추가 배율
// passive = 이 시간(초) 전에는 적 챔피언이 먼저 싸움을 걸지 않는다, humanRegen = 내 체력 재생 배율, humanRespawn = 내 부활 대기 배율
const DIFF = [
  { aim: 24 * DEG, think: 0.55, skillP: 0.18, retreat: 0.6, gold: 0.55, foeDmg: 0.45, allyDmg: 1.35, humanTaken: 0.65, passive: 240, humanRegen: 2.5, humanRespawn: 0.4, startGold: 900 },
  { aim: 14 * DEG, think: 0.34, skillP: 0.45, retreat: 0.42, gold: 0.8, foeDmg: 0.7, allyDmg: 1.15, humanTaken: 0.85, passive: 120, humanRegen: 1.6, humanRespawn: 0.7, startGold: 700 },
  { aim: 5 * DEG, think: 0.2, skillP: 0.8, retreat: 0.3, gold: 1.0, foeDmg: 1, allyDmg: 1, humanTaken: 1, passive: 0, humanRegen: 1, humanRespawn: 1, startGold: 500 },
  { aim: 1.5 * DEG, think: 0.12, skillP: 1.0, retreat: 0.26, gold: 1.1, foeDmg: 1, allyDmg: 1, humanTaken: 1, passive: 0, humanRegen: 1, humanRespawn: 1, startGold: 500 },
]
export const SKILL_KEYS = ['Q', 'W', 'E', 'R']

export class Game {
  constructor({ player = 'blade', difficulty = 0, lane = 'mid', botPlayer = false } = {}) {
    this.time = 0
    this.units = []
    this.projs = []
    this.zones = []
    this.delayed = []
    this.fx = []
    this.feed = []
    this.spawnQ = []
    this.nextId = 1
    this.waveN = 0
    this.nextWave = 12
    this.winner = null
    this.diff = DIFF[difficulty] || DIFF[2]
    this.teamKills = [0, 0]
    this.firstBlood = false
    this.botPlayer = botPlayer
    this.onEvent = null // (type, data) 효과음 등 화면 쪽 반응용
    this.buildStructures()
    this.structs = this.units.filter((u) => u.kind === 'turret' || u.kind === 'nexus')
    // 팀 구성: 팀마다 서로 다른 챔피언 세 명
    const pool = [...CHAMP_IDS].sort(() => Math.random() - 0.5)
    const pick = (taken) => { const c = pool.find((x) => !taken.includes(x)) || pool[0]; taken.push(c); return c }
    const lanes = ['top', 'mid', 'bot']
    const t0 = [player]
    const t1 = []
    const myLane = lanes.includes(lane) ? lane : 'mid'
    const otherLanes = lanes.filter((l) => l !== myLane)
    this.player = this.addChampion(0, player, myLane, { human: !botPlayer, name: '나' })
    for (const l of otherLanes) this.addChampion(0, pick(t0), l, { name: `아군 ${l === 'top' ? '탑' : '바텀'}` })
    for (const l of lanes) this.addChampion(1, pick(t1), l, { name: `적 ${l === 'top' ? '탑' : l === 'mid' ? '미드' : '바텀'}` })
    this.champs = this.units.filter((u) => u.kind === 'champ')
  }

  // ---------- 구조물 ----------
  buildStructures() {
    for (const team of [0, 1]) {
      const b = BASE[team]
      this.makeStruct('nexus', team, b.x, b.y, { hp: 3600, armor: 0, mr: 0, r: 70, lane: null })
      const off = NEXUS_TURRET_OFF[team]
      off.forEach((o, i) => this.makeStruct('turret', team, b.x + o[0], b.y + o[1], { hp: 2700, armor: TURRET.armor, mr: TURRET.mr, r: TURRET.radius, tier: 'base', lane: null, idx: i }))
      for (const lane of ['top', 'mid', 'bot']) {
        const path = teamPath(team, lane)
        const inner = pointAlong(path, TURRET_DIST.inner)
        const outer = pointAlong(path, TURRET_DIST.outer)
        this.makeStruct('turret', team, inner.x, inner.y, { hp: 2500, armor: TURRET.armor, mr: TURRET.mr, r: TURRET.radius, tier: 'inner', lane })
        this.makeStruct('turret', team, outer.x, outer.y, { hp: 2300, armor: TURRET.armor, mr: TURRET.mr, r: TURRET.radius, tier: 'outer', lane })
      }
    }
  }
  makeStruct(kind, team, x, y, p) {
    const u = { id: this.nextId++, kind, team, x, y, px: x, py: y, vx: 0, vy: 0, maxHp: p.hp, hp: p.hp, armor: p.armor, mr: p.mr, r: p.r, dead: false, st: [], atkCd: rnd(0, 0.5), tier: p.tier, lane: p.lane, aggro: null, locked: false, range: TURRET.range, face: 0 }
    this.units.push(u)
    return u
  }

  // ---------- 챔피언 ----------
  addChampion(team, champId, lane, { human = false, name = '' } = {}) {
    const d = CHAMPS[champId]
    const b = BASE[team]
    const u = {
      id: this.nextId++, kind: 'champ', team, champ: d, champId, name, human, lane,
      x: b.x + (team === 0 ? 120 : -120) + rnd(-40, 40), y: b.y + (team === 0 ? -120 : 120) + rnd(-40, 40), px: 0, py: 0, vx: 0, vy: 0,
      r: d.radius, dead: false, lvl: 1, xp: 0, sp: 1, skills: { Q: 0, W: 0, E: 0, R: 0 }, cd: { Q: 0, W: 0, E: 0, R: 0, D: 0, F: 0 },
      items: [], gold: team === 0 && human ? this.diff.startGold : 500, k: 0, d: 0, a: 0, cs: 0, respawn: 0, recall: 0, st: [], order: null, atkCd: 0, face: team === 0 ? -Math.PI / 4 : (3 * Math.PI) / 4,
      dmgBy: new Map(), streak: { t: -99, n: 0 }, dealt: 0, forced: null, hp: 1, maxHp: 1, mp: 1, maxMp: 1, ai: { t: rnd(0, 0.3), mode: 'lane', buyIdx: 0, lastRecall: -99, kiteUntil: 0 }, tookDamageAt: -99,
    }
    u.px = u.x
    u.py = u.y
    this.units.push(u)
    this.recalc(u, true)
    u.hp = u.maxHp
    u.mp = u.maxMp
    // 1레벨 스킬 포인트 자동 사용 (플레이어도 편의상 Q)
    this.levelSkill(u, 'Q')
    return u
  }
  statSum(u, key) { let s = 0; for (const id of u.items) s += ITEMS[id][key] || 0; return s }
  buffSum(u, t) { let s = 0; for (const e of u.st) if (e.t === t && e.until > this.time) s += e.v; return s }
  hasSt(u, t) { for (const e of u.st) if (e.t === t && e.until > this.time) return true; return false }
  slowAmt(u) { let m = 0; for (const e of u.st) if (e.t === 'slow' && e.until > this.time) m = Math.max(m, e.v); return m }
  addStatus(u, t, dur, v = 1) {
    // 같은 종류는 갱신 (더 큰 값 / 더 긴 시간)
    for (const e of u.st) if (e.t === t) { e.until = Math.max(e.until, this.time + dur); e.v = t === 'shield' ? e.v + v : Math.max(e.v, v); return }
    u.st.push({ t, until: this.time + dur, v })
  }
  recalc(u, init = false) {
    if (u.kind !== 'champ') return
    const d = u.champ
    const L = u.lvl - 1
    const oldMax = u.maxHp
    u.maxHp = d.hp + d.hpLv * L + this.statSum(u, 'hp')
    u.maxMp = d.mp + d.mpLv * L + this.statSum(u, 'mp')
    u.ad = d.ad + d.adLv * L + this.statSum(u, 'ad')
    u.ap = this.statSum(u, 'ap')
    u.armor = d.armor + d.armorLv * L + this.statSum(u, 'armor') + this.buffSum(u, 'armor')
    u.mr = d.mr + d.mrLv * L + this.statSum(u, 'mr') + this.buffSum(u, 'mr')
    u.as = clamp(d.as * (1 + d.asLv * L + this.statSum(u, 'as') + this.buffSum(u, 'as')), 0.2, 2.6)
    u.ls = this.statSum(u, 'ls')
    u.range = d.range
    const slow = this.slowAmt(u)
    u.ms = Math.max(120, (d.ms + this.statSum(u, 'ms')) * (1 + this.buffSum(u, 'ms')) * (1 - slow))
    if (!init && u.maxHp > oldMax) u.hp += u.maxHp - oldMax
    u.hp = Math.min(u.hp, u.maxHp)
    u.mp = Math.min(u.mp, u.maxMp)
  }
  allowedRank(u, key) {
    if (key === 'R') return u.lvl >= 16 ? 3 : u.lvl >= 11 ? 2 : u.lvl >= 6 ? 1 : 0
    return Math.min(5, Math.ceil(u.lvl / 2))
  }
  canLevel(u, key) { return u.sp > 0 && u.skills[key] < this.allowedRank(u, key) }
  levelSkill(u, key) {
    if (!this.canLevel(u, key)) return false
    u.skills[key]++
    u.sp--
    return true
  }
  addXp(u, amount) {
    if (u.lvl >= MAX_LEVEL) return
    u.xp += amount
    while (u.lvl < MAX_LEVEL && u.xp >= XP_TABLE(u.lvl)) {
      u.xp -= XP_TABLE(u.lvl)
      u.lvl++
      u.sp++
      this.recalc(u)
      u.hp = Math.min(u.maxHp, u.hp + 70)
      if (u.human) this.emit('level', u)
      this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 70, t: this.time, max: 0.8, color: '#ffe36a' })
      this.fx.push({ k: 'text', x: u.x, y: u.y - 50, text: `레벨 ${u.lvl}!`, t: this.time, max: 1.4, color: '#ffe36a', big: true })
    }
  }
  giveXpNear(team, x, y, amount) {
    const near = this.units.filter((c) => c.kind === 'champ' && !c.dead && c.team === team && Math.hypot(c.x - x, c.y - y) < 1300)
    if (!near.length) return
    const each = amount / (1 + (near.length - 1) * 0.65)
    for (const c of near) this.addXp(c, each)
  }

  // ---------- 상점 ----------
  inBase(u) { const b = BASE[u.team]; return Math.hypot(u.x - b.x, u.y - b.y) < 460 }
  buy(u, itemId) {
    const it = ITEMS[itemId]
    if (!it || u.dead && !this.inBase(u)) return false
    if (!(this.inBase(u) || u.dead)) return false
    if (u.gold < it.cost || u.items.length >= 6) return false
    u.gold -= it.cost
    u.items.push(itemId)
    this.recalc(u)
    return true
  }
  sell(u, idx) {
    if (!(this.inBase(u) || u.dead)) return false
    const id = u.items[idx]
    if (!id) return false
    u.gold += Math.floor(ITEMS[id].cost * 0.7)
    u.items.splice(idx, 1)
    this.recalc(u)
    return true
  }

  // ---------- 피해 ----------
  targetable(u) { return !u.dead && !u.locked }
  mitigate(dst, raw, type) {
    if (type === 'true') return raw
    const k = type === 'magic' ? dst.mr : dst.armor
    return raw * (100 / (100 + Math.max(0, k)))
  }
  dealDamage(src, dst, raw, type = 'phys', opts = {}) {
    if (!dst || dst.dead || !this.targetable(dst)) return 0
    let dmg = this.mitigate(dst, raw, type)
    if (src) {
      if (src.team === 1 && dst.team === 0) dmg *= this.diff.foeDmg * (dst.human ? this.diff.humanTaken : 1)
      else if (src.team === 0 && dst.team === 1) dmg *= this.diff.allyDmg
    }
    // 방패
    for (const e of dst.st) {
      if (e.t === 'shield' && e.until > this.time && e.v > 0 && dmg > 0) {
        const a = Math.min(e.v, dmg)
        e.v -= a
        dmg -= a
      }
    }
    if (dmg <= 0) return 0
    dst.hp -= dmg
    dst.flashAt = this.time
    if (src) dst.hitAng = Math.atan2(dst.y - src.y, dst.x - src.x)
    dst.lastHitBy = src
    if (opts.auto && src) {
      this.emit('autohit', { src, dst, dmg })
      if (src.kind === 'champ' || dst.kind === 'champ') this.fx.push({ k: 'spark', x: dst.x, y: dst.y, ang: Math.atan2(dst.y - src.y, dst.x - src.x), t: this.time, max: 0.28, color: src.kind === 'champ' ? src.champ.color : '#ffe9a0' })
    }
    if (dst.kind === 'champ') {
      dst.tookDamageAt = this.time
      if (dst.recall > 0) dst.recall = 0
      if (src && src.kind === 'champ') {
        dst.dmgBy.set(src.id, this.time)
        // 챔피언끼리 싸우면 근처의 상대 포탑이 공격자를 노린다
        for (const t of this.units) {
          if (t.kind === 'turret' && !t.dead && t.team === dst.team && Math.hypot(t.x - src.x, t.y - src.y) < TURRET.range) t.aggro = { target: src, until: this.time + 2.5 }
        }
      }
    }
    if (src && src.kind === 'champ') {
      src.dealt += dmg
      if (opts.auto && src.ls > 0) src.hp = Math.min(src.maxHp, src.hp + dmg * src.ls)
    }
    if (opts.auto && src && src.human) this.fx.push({ k: 'ring', x: dst.x, y: dst.y, r: dst.r + 34, t: this.time, max: 0.22, color: '#fff' })
    if ((dst.kind === 'champ' || (src && src.human)) && dmg >= 1) this.fx.push({ k: 'dmg', big: !!(opts.auto && src && src.human), x: dst.x + rnd(-12, 12), y: dst.y - dst.r - 10, t: this.time, max: 0.8, text: Math.round(dmg), color: type === 'magic' ? '#c8a8ff' : type === 'true' ? '#fff' : dst.team === 0 ? '#ff8a7a' : '#ffe08a' })
    if (dst.human && dmg >= 1) this.emit('hurt', dst)
    else if (src && src.human && dst.kind === 'champ') this.emit('hit', dst)
    if (dst.hp <= 0) this.kill(dst, src)
    return dmg
  }
  heal(u, amount) {
    if (u.dead) return
    u.hp = Math.min(u.maxHp, u.hp + amount)
    this.fx.push({ k: 'dmg', x: u.x, y: u.y - u.r - 10, text: `+${Math.round(amount)}`, t: this.time, max: 0.8, color: '#7dffa0' })
  }
  emit(type, d) { if (this.onEvent) this.onEvent(type, d) }
  announce(text, team = -1) { this.feed.push({ t: this.time, text, team }); if (this.feed.length > 8) this.feed.shift() }
  kill(dst, killer) {
    dst.dead = true
    dst.hp = 0
    if (dst.kind === 'champ') {
      this.emit(dst.human ? 'death' : killer && killer.human ? 'kill' : 'champdie', dst)
      dst.d++
      dst.respawn = (5 + dst.lvl * 2.6 + this.time / 60 * 0.6) * (dst.human ? this.diff.humanRespawn : 1)
      dst.order = null
      dst.recall = 0
      dst.forced = null
      dst.st.length = 0
      const kc = killer && killer.kind === 'champ' ? killer : dst.lastHitBy && dst.lastHitBy.kind === 'champ' ? dst.lastHitBy : null
      if (kc) {
        kc.k++
        kc.gold += 300 + Math.min(150, dst.streak.n * 0)
        this.teamKills[kc.team]++
        // 어시스트: 10초 안에 피해를 준 아군
        for (const c of this.champs || this.units) {
          if (c.kind === 'champ' && c !== kc && c.team === kc.team && dst.dmgBy.has(c.id) && this.time - dst.dmgBy.get(c.id) < 10) { c.a++; c.gold += 120 }
        }
        // 연속 처치
        if (this.time - kc.streak.t < 10) kc.streak.n++
        else kc.streak.n = 1
        kc.streak.t = this.time
        if (kc.human || dst.human) this.emit('streak', { n: kc.streak.n, mine: !!kc.human, first: !this.firstBlood })
        const names = ['', '', '더블킬!', '트리플킬!', '쿼드라킬!', '펜타킬!']
        if (!this.firstBlood) { this.firstBlood = true; this.announce(`첫 번째 처치! ${kc.name}(${kc.champ.name})`, kc.team) }
        else if (kc.streak.n >= 2) this.announce(`${kc.name} ${names[Math.min(5, kc.streak.n)]}`, kc.team)
        else this.announce(`${kc.name}(${kc.champ.name}) → ${dst.name}(${dst.champ.name}) 처치`, kc.team)
        this.giveXpNear(kc.team, dst.x, dst.y, 120 + dst.lvl * 22)
      } else this.announce(`${dst.name}(${dst.champ.name}) 사망`, 1 - dst.team)
      dst.dmgBy.clear()
      this.fx.push({ k: 'ring', x: dst.x, y: dst.y, r: 120, t: this.time, max: 0.7, color: '#fff' })
    } else if (dst.kind === 'minion') {
      const kc = killer && killer.kind === 'champ' ? killer : null
      const m = dst.mdef
      if (kc) { kc.gold += m.gold; kc.cs++; if (kc.human) this.emit('cs', dst) }
      this.giveXpNear(1 - dst.team, dst.x, dst.y, m.xp)
      this.fx.push({ k: 'ring', x: dst.x, y: dst.y, r: 28, t: this.time, max: 0.35, color: '#ffe36a' })
      if (kc && kc.human) this.fx.push({ k: 'text', x: dst.x, y: dst.y - 28, text: `+${m.gold}`, t: this.time, max: 0.9, color: '#ffd23f' })
    } else if (dst.kind === 'turret') {
      const team = 1 - dst.team
      for (const c of this.units) if (c.kind === 'champ' && c.team === team) c.gold += 160
      if (killer && killer.kind === 'champ') killer.gold += 100
      this.announce(`${dst.team === 0 ? '아군' : '적'} 포탑 파괴!`, team)
      this.emit('turret', dst)
      this.fx.push({ k: 'ring', x: dst.x, y: dst.y, r: 260, t: this.time, max: 1.0, color: '#ff9a3a' })
    } else if (dst.kind === 'nexus') {
      this.winner = 1 - dst.team
      this.emit(this.winner === 0 ? 'win' : 'lose', dst)
      this.announce(`${dst.team === 0 ? '아군' : '적'} 넥서스 파괴!`, 1 - dst.team)
    }
  }

  // ---------- 명령 ----------
  setMove(u, x, y) { if (u.dead) return; u.order = { type: 'move', x: clamp(x, 30, MAP - 30), y: clamp(y, 30, MAP - 30) }; u.recall = 0 }
  setAttackMove(u, x, y) { if (u.dead) return; u.order = { type: 'amove', x: clamp(x, 30, MAP - 30), y: clamp(y, 30, MAP - 30) }; u.recall = 0 }
  setAttack(u, t) { if (u.dead || !t) return; u.order = { type: 'attack', target: t }; u.recall = 0 }
  stop(u) { u.order = null }
  startRecall(u) { if (u.dead || u.recall > 0 || this.inBase(u)) return false; u.recall = 7; u.order = null; return true }

  // ---------- 스킬 ----------
  skillDef(u, key) { return u.champ.skills[SKILL_KEYS.indexOf(key)] }
  skillDmg(u, def, rank, target) {
    let d = def.dmg ? def.dmg[rank - 1] : 0
    d += (def.ad || 0) * u.ad + (def.ap || 0) * u.ap + (def.hp || 0) * u.maxHp
    if (def.execute && target) d *= 1 + def.execute * (1 - target.hp / target.maxHp) * 0.9
    return d
  }
  canCast(u, key) {
    if (u.dead || u.forced) return false
    if (this.hasSt(u, 'stun')) return false
    if (key === 'D' || key === 'F') return u.cd[key] <= 0
    const rank = u.skills[key]
    if (rank <= 0) return false
    const def = this.skillDef(u, key)
    return u.cd[key] <= 0 && u.mp >= def.cost[rank - 1]
  }
  cast(u, key, tx, ty) {
    if (!this.canCast(u, key)) return false
    if (key === 'D') return this.castFlash(u, tx, ty)
    if (key === 'F') {
      u.cd.F = SUMMONERS.F.cd
      this.heal(u, u.maxHp * 0.16 + 60)
      this.addStatus(u, 'ms', 1.5, 0.25)
      this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 90, t: this.time, max: 0.6, color: '#7dffa0' })
      return true
    }
    const def = this.skillDef(u, key)
    const rank = u.skills[key]
    const ang = Math.atan2(ty - u.y, tx - u.x)
    const cursorD = Math.hypot(tx - u.x, ty - u.y)
    const pay = () => { this.emit('cast', { u, key, kind: def.kind }); u.mp -= def.cost[rank - 1]; u.cd[key] = def.cd[rank - 1]; u.recall = 0; u.face = ang }
    const dmg = () => this.skillDmg(u, def, rank)
    if (def.kind === 'skillshot') {
      pay()
      const n = def.count || 1
      for (let i = 0; i < n; i++) {
        const a = ang + (n > 1 ? (i - (n - 1) / 2) * (def.spread || 0) * DEG : 0)
        this.projs.push({ type: 'skill', src: u, team: u.team, x: u.x, y: u.y, dx: Math.cos(a), dy: Math.sin(a), speed: def.speed, range: def.range, trav: 0, w: def.width, dmg: dmg(), dtype: def.dtype, effect: def.effect || null, pierce: !!def.pierce, hit: new Set(), color: def.color || '#fff', key })
      }
      return true
    }
    if (def.kind === 'ground' || def.kind === 'selfaoe') {
      let x = tx, y = ty
      if (def.kind === 'selfaoe') { x = u.x; y = u.y } else if (cursorD > def.range) { x = u.x + Math.cos(ang) * def.range; y = u.y + Math.sin(ang) * def.range }
      pay()
      const d0 = dmg()
      const eff = def.effect || null
      const color = def.color || '#ffb08a'
      this.fx.push({ k: 'tele', x, y, r: def.radius, t: this.time, max: def.delay, color, follow: def.kind === 'selfaoe' ? u : null })
      this.delayed.push({ t: this.time + def.delay, fn: () => {
        const cx = def.kind === 'selfaoe' && !u.dead ? u.x : x
        const cy = def.kind === 'selfaoe' && !u.dead ? u.y : y
        this.hitCircle(u, cx, cy, def.radius, d0, def.dtype, eff)
        this.fx.push({ k: 'burst', x: cx, y: cy, r: def.radius, t: this.time, max: 0.45, color })
        if (def.zone) this.zones.push({ x: cx, y: cy, r: def.radius, until: this.time + def.zone.dur, next: this.time + def.zone.tick, tick: def.zone.tick, src: u, dmg: d0, dtype: def.dtype, effect: eff, color })
      } })
      return true
    }
    if (def.kind === 'dash') {
      pay()
      const len = Math.min(def.dist, Math.max(def.dist, 0))
      const nx = clamp(u.x + Math.cos(ang) * len, 30, MAP - 30)
      const ny = clamp(u.y + Math.sin(ang) * len, 30, MAP - 30)
      const d0 = dmg()
      u.forced = { x: nx, y: ny, speed: def.speed, onEnd: () => {
        if (def.aoe) { this.hitCircle(u, u.x, u.y, def.aoe.radius, d0, def.dtype, def.effect || null); this.fx.push({ k: 'burst', x: u.x, y: u.y, r: def.aoe.radius, t: this.time, max: 0.35, color: '#ffb08a' }) }
        if (def.msBuff) this.addStatus(u, 'ms', def.msBuff.dur, def.msBuff.amt)
      } }
      if (def.msBuff) this.addStatus(u, 'ms', def.msBuff.dur, def.msBuff.amt)
      this.fx.push({ k: 'line', x: u.x, y: u.y, x2: nx, y2: ny, t: this.time, max: 0.3, color: '#fff' })
      return true
    }
    if (def.kind === 'blink') {
      pay()
      const nx = clamp(u.x + Math.cos(ang) * def.dist, 30, MAP - 30)
      const ny = clamp(u.y + Math.sin(ang) * def.dist, 30, MAP - 30)
      this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 50, t: this.time, max: 0.4, color: '#c8a8ff' })
      u.x = nx
      u.y = ny
      u.order = null
      this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 50, t: this.time, max: 0.4, color: '#c8a8ff' })
      return true
    }
    if (def.kind === 'buff') {
      pay()
      if (def.shield) this.addStatus(u, 'shield', def.dur, def.shield[rank - 1] + (def.shieldAd || 0) * u.ad)
      if (def.asBuff) this.addStatus(u, 'as', def.dur, def.asBuff[rank - 1])
      if (def.armorBuff) this.addStatus(u, 'armor', def.dur, def.armorBuff[rank - 1])
      if (def.mrBuff) this.addStatus(u, 'mr', def.dur, def.mrBuff[rank - 1])
      if (def.auraSlow) u.aura = { until: this.time + def.dur, radius: def.auraSlow.radius, amt: def.auraSlow.amt }
      this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 80, t: this.time, max: 0.6, color: u.champ.color })
      return true
    }
    if (def.kind === 'leap') {
      // 커서에서 가장 가까운 적 챔피언
      let best = null
      let bd = 1e9
      for (const e of this.units) {
        if (e.kind !== 'champ' || e.dead || e.team === u.team) continue
        const d1 = Math.hypot(e.x - tx, e.y - ty)
        if (d1 < bd && Math.hypot(e.x - u.x, e.y - u.y) <= def.range + e.r) { bd = d1; best = e }
      }
      if (!best) return false
      pay()
      const tgt = best
      const dd = Math.hypot(tgt.x - u.x, tgt.y - u.y)
      const nx = tgt.x - ((tgt.x - u.x) / (dd || 1)) * (u.r + tgt.r + 6)
      const ny = tgt.y - ((tgt.y - u.y) / (dd || 1)) * (u.r + tgt.r + 6)
      u.forced = { x: nx, y: ny, speed: def.speed, onEnd: () => {
        if (!tgt.dead) { this.dealDamage(u, tgt, this.skillDmg(u, def, rank, tgt), def.dtype); this.fx.push({ k: 'burst', x: tgt.x, y: tgt.y, r: 110, t: this.time, max: 0.4, color: '#ff6a4a' }) }
      } }
      return true
    }
    return false
  }
  castFlash(u, tx, ty) {
    u.cd.D = SUMMONERS.D.cd
    const ang = Math.atan2(ty - u.y, tx - u.x)
    this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 50, t: this.time, max: 0.4, color: '#7ad8ff' })
    u.x = clamp(u.x + Math.cos(ang) * 400, 30, MAP - 30)
    u.y = clamp(u.y + Math.sin(ang) * 400, 30, MAP - 30)
    u.order = null
    u.recall = 0
    this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 50, t: this.time, max: 0.4, color: '#7ad8ff' })
    return true
  }
  enemiesOf(team) { return this.units.filter((e) => !e.dead && e.team !== team) }
  hitCircle(src, x, y, r, dmg, dtype, effect) {
    let n = 0
    for (const e of this.units) {
      if (e.dead || e.team === src.team || e.kind === 'turret' || e.kind === 'nexus') continue
      if (Math.hypot(e.x - x, e.y - y) <= r + e.r) {
        this.dealDamage(src, e, dmg, dtype)
        if (effect) this.applyEffect(src, e, effect)
        n++
      }
    }
    return n
  }
  applyEffect(src, tgt, eff) {
    if (tgt.dead || tgt.kind !== 'champ' && tgt.kind !== 'minion') return
    if (eff.type === 'slow') this.addStatus(tgt, 'slow', eff.dur, eff.amt)
    else if (eff.type === 'stun') { this.addStatus(tgt, 'stun', eff.dur); tgt.order = null; tgt.recall = 0 }
    else if (eff.type === 'pull') {
      const dx = src.x - tgt.x, dy = src.y - tgt.y
      const dd = Math.hypot(dx, dy) || 1
      const stopD = src.r + tgt.r + 14
      tgt.forced = { x: src.x - (dx / dd) * stopD, y: src.y - (dy / dd) * stopD, speed: 1700, onEnd: null }
      this.addStatus(tgt, 'stun', (eff.stun || 0.4) + 0.2)
      tgt.recall = 0
    }
  }

  // ---------- 기본 공격 ----------
  attack(u, t) {
    if (u.atkCd > 0 || !t || t.dead) return false
    const as = u.kind === 'champ' ? u.as : u.kind === 'minion' ? u.mdef.as : 1 / TURRET.interval
    u.atkCd = 1 / as
    u.recall = 0
    u.face = Math.atan2(t.y - u.y, t.x - u.x)
    let dmg
    if (u.kind === 'turret') dmg = t.kind === 'minion' ? t.maxHp * 0.42 : TURRET.dmg
    else dmg = u.kind === 'champ' ? u.ad : u.ad
    const ranged = u.kind === 'turret' || u.range > 220
    u.atkAt = this.time
    u.atkAng = u.face
    this.emit('attack', { u, t, ranged })
    if (u.kind === 'champ') this.fx.push({ k: ranged ? 'muzzle' : 'slash', x: u.x, y: u.y, ang: u.face, r: u.r, t: this.time, max: ranged ? 0.14 : 0.2, color: u.champ.color })
    // 근접은 휘두른 직후(0.09초) 맞는다 → 휘두름과 타격이 따로 느껴진다
    if (!ranged) {
      const hitAt = this.time + (u.kind === 'champ' ? 0.09 : 0.06)
      this.delayed.push({ t: hitAt, fn: () => { if (!t.dead && !u.dead) this.dealDamage(u, t, dmg, 'phys', { auto: true }) } })
    } else this.projs.push({ type: 'auto', src: u, team: u.team, x: u.x, y: u.y, target: t, speed: u.kind === 'turret' ? TURRET.speed : u.kind === 'minion' ? 1100 : 1700, dmg, color: u.kind === 'turret' ? '#ffb04a' : u.team === 0 ? '#9ad0ff' : '#ff9a9a' })
    return true
  }
  inRange(u, t) { return Math.hypot(t.x - u.x, t.y - u.y) <= u.range + t.r + (u.kind === 'champ' ? u.r * 0.3 : 0) }
  moveToward(u, x, y, dt, stop = 5) {
    const dx = x - u.x, dy = y - u.y
    const d = Math.hypot(dx, dy)
    if (d <= stop) return true
    let ux = dx / d, uy = dy / d
    // 포탑·넥서스는 돌아서 간다 (목적지가 그 구조물 자체일 때는 제외)
    for (const sct of this.structs) {
      if (sct.dead) continue
      if (Math.hypot(sct.x - x, sct.y - y) < sct.r + 140) continue
      const ox = sct.x - u.x, oy = sct.y - u.y
      const clear = sct.r + u.r * 0.7 + 26
      const od = Math.hypot(ox, oy)
      if (od > clear + 160 || od < 1e-3) continue
      const along = ox * ux + oy * uy
      if (along <= 0 || along > d + clear) continue
      const lat = ox * uy - oy * ux
      if (Math.abs(lat) < clear) {
        const tx = lat < 0 ? uy : -uy
        const ty = lat < 0 ? -ux : ux
        const w = 1 + (1 - Math.abs(lat) / clear) * 2.2
        ux += tx * w
        uy += ty * w
        const n = Math.hypot(ux, uy)
        ux /= n
        uy /= n
      }
    }
    const sp = (u.kind === 'champ' ? u.ms : u.mdef.ms * (1 - this.slowAmt(u))) * dt
    const step = Math.min(sp, d)
    u.x += ux * step
    u.y += uy * step
    u.face = Math.atan2(uy, ux)
    return d - step <= stop
  }
  findTarget(u, range, prefer = 'champ') {
    let bestM = null, bdM = 1e9, bestC = null, bdC = 1e9
    for (const e of this.units) {
      if (e.dead || e.team === u.team || !this.targetable(e)) continue
      if (e.kind === 'nexus') continue
      const d = Math.hypot(e.x - u.x, e.y - u.y)
      if (d > range + e.r) continue
      if (e.kind === 'champ') { if (d < bdC) { bdC = d; bestC = e } } else if (d < bdM) { bdM = d; bestM = e }
    }
    return prefer === 'champ' ? bestC || bestM : bestM || bestC
  }

  // Space 공격용: 사거리+여유 안에서 챔피언 > 한 대에 죽을 미니언 > 체력 낮은 미니언 > 포탑
  autoTarget(u, extra = 260) {
    const reach = u.range + extra
    let champ = null, cd = 1e9, kill = null, kd = 1e9, weak = null, wh = 1e9, struct = null, sd = 1e9
    for (const e of this.units) {
      if (e.dead || e.team === u.team || !this.targetable(e) || e.kind === 'nexus' && e.locked) continue
      const d = Math.hypot(e.x - u.x, e.y - u.y)
      if (d > reach + e.r) continue
      if (e.kind === 'champ') { if (d < cd) { cd = d; champ = e } }
      else if (e.kind === 'minion') {
        if (e.hp <= u.ad * 1.0 && d < kd) { kd = d; kill = e }
        if (e.hp < wh) { wh = e.hp; weak = e }
      } else if (d < sd) { sd = d; struct = e }
    }
    return champ || kill || weak || struct
  }

  // ---------- 갱신 ----------
  update(dt) {
    if (this.winner !== null) { this.time += dt; this.updateFx(); return }
    this.time += dt
    this.waves(dt)
    this.updateLocks()
    for (const u of this.units) {
      if (u.kind === 'champ') this.updateChamp(u, dt)
      else if (u.kind === 'minion') this.updateMinion(u, dt)
      else if (u.kind === 'turret') this.updateTurret(u, dt)
      if (!u.dead) {
        u.vx = (u.x - u.px) / Math.max(dt, 1e-4)
        u.vy = (u.y - u.py) / Math.max(dt, 1e-4)
        u.px = u.x
        u.py = u.y
      }
    }
    this.separate(dt)
    this.updateProjs(dt)
    for (let i = this.delayed.length - 1; i >= 0; i--) if (this.delayed[i].t <= this.time) { const d = this.delayed[i]; this.delayed.splice(i, 1); d.fn() }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]
      if (this.time >= z.until) { this.zones.splice(i, 1); continue }
      if (this.time >= z.next) { z.next += z.tick; this.hitCircle(z.src, z.x, z.y, z.r, z.dmg, z.dtype, z.effect) }
    }
    this.units = this.units.filter((u) => !u.dead || u.kind === 'champ' || u.kind === 'turret' || u.kind === 'nexus')
    this.updateFx()
  }
  updateFx() {
    this.fx = this.fx.filter((f) => this.time - f.t < f.max)
    this.feed = this.feed.filter((f) => this.time - f.t < 7)
  }
  updateLocks() {
    for (const team of [0, 1]) {
      const mine = this.units.filter((u) => u.kind === 'turret' && u.team === team)
      const alive = (tier, lane) => mine.some((t) => !t.dead && t.tier === tier && (lane == null || t.lane === lane))
      for (const t of mine) {
        if (t.tier === 'outer') t.locked = false
        else if (t.tier === 'inner') t.locked = alive('outer', t.lane)
        else t.locked = alive('inner', 'top') && alive('inner', 'mid') && alive('inner', 'bot') // 기지 포탑: 내부 포탑이 하나라도 부서져야
      }
      const nx = this.units.find((u) => u.kind === 'nexus' && u.team === team)
      nx.locked = mine.some((t) => !t.dead && t.tier === 'base')
    }
    // 기지 포탑은 내부 포탑이 하나라도 부서지면 공격 가능
    for (const team of [0, 1]) {
      const inn = this.units.filter((u) => u.kind === 'turret' && u.team === team && u.tier === 'inner')
      const anyDown = inn.some((t) => t.dead)
      for (const t of this.units) if (t.kind === 'turret' && t.team === team && t.tier === 'base') t.locked = !anyDown
    }
  }
  waves(dt) {
    if (this.time >= this.nextWave) {
      this.nextWave += 28
      this.waveN++
      for (const team of [0, 1]) {
        for (const lane of ['top', 'mid', 'bot']) {
          const kinds = ['melee', 'melee', 'melee', 'ranged', 'ranged']
          if (this.waveN % 3 === 0) kinds.push('cannon')
          kinds.forEach((k, i) => this.spawnQ.push({ t: this.time + i * 0.75, team, lane, k }))
        }
      }
    }
    for (let i = this.spawnQ.length - 1; i >= 0; i--) {
      const s = this.spawnQ[i]
      if (s.t <= this.time) { this.spawnQ.splice(i, 1); this.spawnMinion(s.team, s.lane, s.k) }
    }
  }
  spawnMinion(team, lane, k) {
    const m = MINION[k]
    const path = teamPath(team, lane)
    const late = Math.max(0, (this.time - 1100) / 60) // 20분이 넘으면 미니언이 급격히 강해져 승부가 난다
    const scale = 1 + (this.time / 60) * 0.035 + late * 0.22
    const b = BASE[team]
    const u = {
      id: this.nextId++, kind: 'minion', team, lane, k, mdef: m, x: b.x + rnd(-30, 30), y: b.y + rnd(-30, 30), px: 0, py: 0, vx: 0, vy: 0, r: m.radius,
      maxHp: m.hp * scale, hp: m.hp * scale, ad: m.ad * (1 + (this.time / 60) * 0.025 + late * 0.3), armor: m.armor, mr: m.mr, range: m.range, atkCd: rnd(0, 0.5), dead: false, st: [], wp: 1, path, face: 0, tgt: null, thinkT: rnd(0, 0.2), progress: 0,
    }
    u.px = u.x
    u.py = u.y
    this.units.push(u)
  }

  updateChamp(u, dt) {
    if (u.dead) {
      u.respawn -= dt
      if (u.respawn <= 0) {
        const b = BASE[u.team]
        u.dead = false
        if (u.human) this.emit('respawn', u)
        u.x = b.x + (u.team === 0 ? 120 : -120)
        u.y = b.y + (u.team === 0 ? -120 : 120)
        u.px = u.x
        u.py = u.y
        this.recalc(u)
        u.hp = u.maxHp
        u.mp = u.maxMp
        u.order = null
        u.atkCd = 0
      }
      return
    }
    // 상태 정리
    for (let i = u.st.length - 1; i >= 0; i--) if (u.st[i].until <= this.time || (u.st[i].t === 'shield' && u.st[i].v <= 0)) u.st.splice(i, 1)
    if (u.aura && u.aura.until > this.time) {
      for (const e of this.units) if (!e.dead && e.team !== u.team && (e.kind === 'champ' || e.kind === 'minion') && Math.hypot(e.x - u.x, e.y - u.y) < u.aura.radius) this.addStatus(e, 'slow', 0.3, u.aura.amt)
    }
    this.recalc(u)
    // 재생
    u.hp = Math.min(u.maxHp, u.hp + u.champ.hpRegen * dt / 5 * (u.human ? this.diff.humanRegen : 1))
    u.mp = Math.min(u.maxMp, u.mp + u.champ.mpRegen * dt / 5 * (1 + u.lvl * 0.05))
    u.gold += 1.9 * dt * (u.team === 1 ? this.diff.gold : 1)
    for (const k in u.cd) u.cd[k] = Math.max(0, u.cd[k] - dt)
    u.atkCd = Math.max(0, u.atkCd - dt)
    // 분수대
    const b = BASE[u.team]
    const eb = BASE[1 - u.team]
    if (Math.hypot(u.x - b.x, u.y - b.y) < 470) {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.14 * dt)
      u.mp = Math.min(u.maxMp, u.mp + u.maxMp * 0.14 * dt)
    }
    if (Math.hypot(u.x - eb.x, u.y - eb.y) < 520) this.dealDamage(null, u, 1200 * dt, 'true')
    if (u.dead) return
    // 귀환
    if (u.recall > 0) {
      u.recall -= dt
      if (u.recall <= 0) { u.recall = 0; u.x = b.x + (u.team === 0 ? 100 : -100); u.y = b.y + (u.team === 0 ? -100 : 100); this.fx.push({ k: 'ring', x: u.x, y: u.y, r: 90, t: this.time, max: 0.7, color: '#7ad8ff' }) }
      return
    }
    // 강제 이동 (돌진 · 끌려옴)
    if (u.forced) {
      const f = u.forced
      const dx = f.x - u.x, dy = f.y - u.y
      const d = Math.hypot(dx, dy)
      const step = f.speed * dt
      if (d <= step) { u.x = f.x; u.y = f.y; u.forced = null; if (f.onEnd) f.onEnd() } else { u.x += (dx / d) * step; u.y += (dy / d) * step; u.face = Math.atan2(dy, dx) }
      return
    }
    if (this.hasSt(u, 'stun')) return
    if (u.human || this.botPlayer && u === this.player) { if (this.botPlayer && u === this.player) this.aiChamp(u, dt) }
    else this.aiChamp(u, dt)
    this.updateOrder(u, dt)
  }
  updateOrder(u, dt) {
    const o = u.order
    if (!o) {
      // 가만히 있으면 사거리 안의 적을 자동 공격
      const t = this.findTarget(u, u.range + 20, 'champ')
      if (t) { u.face = Math.atan2(t.y - u.y, t.x - u.x); this.attack(u, t) }
      return
    }
    if (o.type === 'move') {
      if (this.moveToward(u, o.x, o.y, dt)) u.order = null
    } else if (o.type === 'attack') {
      const t = o.target
      if (!t || t.dead || !this.targetable(t)) { u.order = null; return }
      if (this.inRange(u, t)) { u.face = Math.atan2(t.y - u.y, t.x - u.x); this.attack(u, t) } else this.moveToward(u, t.x, t.y, dt, 1)
    } else if (o.type === 'amove') {
      const t = this.findTarget(u, u.range + 60, 'champ')
      if (t) { if (this.inRange(u, t)) { u.face = Math.atan2(t.y - u.y, t.x - u.x); this.attack(u, t) } else this.moveToward(u, t.x, t.y, dt, 1) } else if (this.moveToward(u, o.x, o.y, dt)) u.order = null
    }
  }
  updateMinion(u, dt) {
    if (u.dead) return
    u.atkCd = Math.max(0, u.atkCd - dt)
    for (let i = u.st.length - 1; i >= 0; i--) if (u.st[i].until <= this.time) u.st.splice(i, 1)
    if (u.forced) {
      const f = u.forced
      const dx = f.x - u.x, dy = f.y - u.y
      const d = Math.hypot(dx, dy)
      const step = f.speed * dt
      if (d <= step) { u.x = f.x; u.y = f.y; u.forced = null } else { u.x += (dx / d) * step; u.y += (dy / d) * step }
      return
    }
    if (this.hasSt(u, 'stun')) return
    u.thinkT -= dt
    if (u.thinkT <= 0) {
      u.thinkT = 0.2
      // 가장 가까운 적: 미니언 > 챔피언 > 포탑
      const aggro = 520
      let bm = null, bdm = 1e9, bc = null, bdc = 1e9, bt = null, bdt = 1e9
      for (const e of this.units) {
        if (e.dead || e.team === u.team || e.kind === 'nexus' && e.locked) continue
        const d = Math.hypot(e.x - u.x, e.y - u.y)
        if (d > aggro) continue
        if (e.kind === 'minion') { if (d < bdm) { bdm = d; bm = e } }
        else if (e.kind === 'champ') { if (d < bdc) { bdc = d; bc = e } }
        else if (!e.locked && d < bdt) { bdt = d; bt = e }
      }
      u.tgt = bm || bc || bt || null
    }
    const t = u.tgt
    if (t && !t.dead) {
      if (this.inRange(u, t)) this.attack(u, t)
      else this.moveToward(u, t.x, t.y, dt, 1)
    } else {
      // 라인 따라 전진
      const p = u.path
      const w = p[Math.min(u.wp, p.length - 1)]
      if (this.moveToward(u, w[0], w[1], dt, 12) && u.wp < p.length - 1) u.wp++
    }
  }
  updateTurret(u, dt) {
    if (u.dead) return
    u.atkCd = Math.max(0, u.atkCd - dt)
    let t = null
    if (u.aggro && u.aggro.until > this.time && !u.aggro.target.dead && Math.hypot(u.aggro.target.x - u.x, u.aggro.target.y - u.y) < TURRET.range + u.aggro.target.r) t = u.aggro.target
    if (!t) {
      let bm = null, bdm = 1e9, bc = null, bdc = 1e9
      for (const e of this.units) {
        if (e.dead || e.team === u.team || e.kind === 'turret' || e.kind === 'nexus') continue
        const d = Math.hypot(e.x - u.x, e.y - u.y)
        if (d > TURRET.range + e.r) continue
        if (e.kind === 'minion') { if (d < bdm) { bdm = d; bm = e } } else if (d < bdc) { bdc = d; bc = e }
      }
      t = bm || bc
    }
    if (t) { u.face = Math.atan2(t.y - u.y, t.x - u.x); this.attack(u, t) }
  }
  separate(dt) {
    const L = this.units.filter((u) => !u.dead && (u.kind === 'champ' || u.kind === 'minion'))
    const S = this.units.filter((u) => !u.dead && (u.kind === 'turret' || u.kind === 'nexus'))
    for (let i = 0; i < L.length; i++) {
      const a = L[i]
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]
        const dx = b.x - a.x, dy = b.y - a.y
        const min = (a.r + b.r) * 0.8
        const d2 = dx * dx + dy * dy
        if (d2 >= min * min || d2 < 1e-6) continue
        const d = Math.sqrt(d2)
        const push = (min - d) * 0.5 * Math.min(1, dt * 14)
        a.x -= (dx / d) * push; a.y -= (dy / d) * push
        b.x += (dx / d) * push; b.y += (dy / d) * push
      }
      for (const s of S) {
        const dx = a.x - s.x, dy = a.y - s.y
        const min = s.r + a.r * 0.6
        const d = Math.hypot(dx, dy)
        if (d < min && d > 1e-6) { a.x = s.x + (dx / d) * min; a.y = s.y + (dy / d) * min }
      }
      a.x = clamp(a.x, 20, MAP - 20)
      a.y = clamp(a.y, 20, MAP - 20)
    }
  }
  updateProjs(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i]
      if (p.type === 'auto') {
        const t = p.target
        if (!t || t.dead) { this.projs.splice(i, 1); continue }
        const dx = t.x - p.x, dy = t.y - p.y
        const d = Math.hypot(dx, dy)
        const step = p.speed * dt
        if (d <= step + t.r * 0.5) { this.projs.splice(i, 1); this.dealDamage(p.src, t, p.dmg, 'phys', { auto: true }) } else { p.x += (dx / d) * step; p.y += (dy / d) * step; p.dx = dx / d; p.dy = dy / d }
      } else {
        const total = p.speed * dt
        const n = Math.max(1, Math.ceil(total / 18))
        const s = total / n
        let dead = false
        for (let k = 0; k < n && !dead; k++) {
          p.x += p.dx * s
          p.y += p.dy * s
          p.trav += s
          for (const e of this.units) {
            if (e.dead || e.team === p.team || e.kind === 'turret' || e.kind === 'nexus' || p.hit.has(e.id)) continue
            if (Math.hypot(e.x - p.x, e.y - p.y) <= p.w + e.r) {
              p.hit.add(e.id)
              this.dealDamage(p.src, e, p.dmg, p.dtype)
              if (p.effect) this.applyEffect(p.src, e, p.effect)
              this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 30, t: this.time, max: 0.25, color: p.color })
              if (!p.pierce) { dead = true; break }
            }
          }
          if (p.trav >= p.range) dead = true
          if (p.x < 0 || p.y < 0 || p.x > MAP || p.y > MAP) dead = true
        }
        if (dead) this.projs.splice(i, 1)
      }
    }
  }

  // ---------- AI ----------
  autoLevel(u) {
    const order = u.champId === 'tank' ? ['R', 'Q', 'E', 'W'] : u.champId === 'mage' ? ['R', 'Q', 'W', 'E'] : ['R', 'Q', 'W', 'E']
    while (u.sp > 0) { let did = false; for (const k of order) if (this.levelSkill(u, k)) { did = true; break } if (!did) break }
  }
  aimPoint(u, t, speed) {
    // 이동하는 대상의 앞을 노린다 (난이도에 따라 오차)
    const d = Math.hypot(t.x - u.x, t.y - u.y)
    const tt = speed ? d / speed : 0
    let x = t.x + (t.vx || 0) * tt * 0.8
    let y = t.y + (t.vy || 0) * tt * 0.8
    const ang = Math.atan2(y - u.y, x - u.x) + rnd(-this.diff.aim, this.diff.aim)
    const dd = Math.hypot(x - u.x, y - u.y)
    return { x: u.x + Math.cos(ang) * dd, y: u.y + Math.sin(ang) * dd }
  }
  aiCast(u, target, retreating) {
    for (const key of ['R', 'Q', 'E', 'W']) {
      if (!this.canCast(u, key) || Math.random() > this.diff.skillP) continue
      const def = this.skillDef(u, key)
      const d = Math.hypot(target.x - u.x, target.y - u.y)
      const hpP = u.hp / u.maxHp
      if (def.kind === 'skillshot') {
        if (d < def.range * 0.92 && (key !== 'R' || target.hp < target.maxHp * 0.6 || d > 800)) { const a = this.aimPoint(u, target, def.speed); if (this.cast(u, key, a.x, a.y)) return true }
      } else if (def.kind === 'ground') {
        if (d < def.range) { const a = this.aimPoint(u, target, 0); if (key !== 'R' || target.hp < target.maxHp * 0.7) if (this.cast(u, key, a.x, a.y)) return true }
      } else if (def.kind === 'selfaoe') {
        if (d < def.radius * 0.85 + target.r) if (this.cast(u, key, target.x, target.y)) return true
      } else if (def.kind === 'dash') {
        if (retreating) { const b = BASE[u.team]; if (this.cast(u, key, b.x, b.y)) return true }
        else if (def.aoe && d > 200 && d < def.dist + 120) { if (this.cast(u, key, target.x, target.y)) return true }
      } else if (def.kind === 'leap') {
        if (target.hp < target.maxHp * 0.65 && d < def.range) if (this.cast(u, key, target.x, target.y)) return true
      } else if (def.kind === 'buff') {
        if (d < 600 && (def.shield || def.armorBuff ? hpP < 0.85 : true)) if (this.cast(u, key, u.x, u.y)) return true
      } else if (def.kind === 'blink') {
        if (retreating && d < 500) { const b = BASE[u.team]; if (this.cast(u, key, b.x, b.y)) return true }
      }
    }
    return false
  }
  frontMinion(u) {
    // 내 라인에서 가장 앞에 있는 아군 미니언
    let best = null, bp = -1
    for (const m of this.units) {
      if (m.kind !== 'minion' || m.dead || m.team !== u.team || m.lane !== u.lane) continue
      const p = (m.wp || 0) * 10000 - Math.hypot(m.x - (m.path[Math.min(m.wp, m.path.length - 1)][0]), m.y - (m.path[Math.min(m.wp, m.path.length - 1)][1]))
      if (p > bp) { bp = p; best = m }
    }
    return best
  }
  aiChamp(u, dt) {
    const ai = u.ai
    ai.t -= dt
    if (ai.t > 0) return
    ai.t = this.diff.think + rnd(0, 0.08)
    const tm = u.team
    const my = BASE[tm]
    const hpP = u.hp / u.maxHp
    this.autoLevel(u)
    // 상점
    if (this.inBase(u)) {
      const build = BUILDS[u.champId]
      let guard = 0
      while (guard++ < 4 && u.items.length < 6) {
        const id = build[Math.min(ai.buyIdx, build.length - 1)]
        if (this.buy(u, id)) ai.buyIdx++
        else break
      }
      // 회복 완료 전엔 기지에 머문다
      if ((u.hp < u.maxHp * 0.85 || u.mp < u.maxMp * 0.5) && !this.enemyNear(u, 700)) { this.setMove(u, my.x + (tm === 0 ? 90 : -90), my.y + (tm === 0 ? -90 : 90)); return }
    }
    if (u.recall > 0) {
      if (this.enemyNear(u, 650) || this.time - u.tookDamageAt < 0.6) u.recall = 0
      else return
    }
    const nextCost = ITEMS[BUILDS[u.champId][Math.min(ai.buyIdx, BUILDS[u.champId].length - 1)]].cost
    const farFromBase = !this.inBase(u) && Math.hypot(u.x - my.x, u.y - my.y) > 1300
    // 후퇴
    const lowMana = u.mp < u.maxMp * 0.12 && hpP < 0.6
    if (hpP < this.diff.retreat || lowMana || (u.items.length < 6 && u.gold >= nextCost * 1.1 && this.time - ai.lastRecall > 60 && farFromBase && !this.enemyNear(u, 900) && hpP < 0.95)) {
      ai.mode = 'retreat'
      if (hpP < this.diff.retreat + 0.1 && this.canCast(u, 'F') && this.enemyNear(u, 600)) this.cast(u, 'F', u.x, u.y)
      const near = this.nearestEnemyChamp(u, 800)
      if (near) this.aiCast(u, near, true)
      if (!this.inBase(u)) {
        if (!this.enemyNear(u, 700) && farFromBase) { if (this.startRecall(u)) { ai.lastRecall = this.time; return } }
        else if (!this.enemyNear(u, 700) && Math.hypot(u.x - my.x, u.y - my.y) > 460 && !farFromBase) { this.setMove(u, my.x, my.y); return }
        this.setMove(u, my.x, my.y)
        return
      }
    }
    // 방어: 우리 기지 근처의 적
    const intruder = this.units.find((e) => !e.dead && e.team !== tm && e.kind === 'champ' && Math.hypot(e.x - my.x, e.y - my.y) < 900)
    if (intruder && hpP > 0.4) {
      if (this.aiCast(u, intruder, false)) return
      this.setAttack(u, intruder)
      return
    }
    // 교전
    let foe = this.nearestEnemyChamp(u, 760)
    // 쉬운 난이도: 초반에는 적 챔피언이 먼저 싸움을 걸지 않는다 (맞으면 반격)
    if (foe && tm === 1 && this.time < this.diff.passive && this.time - u.tookDamageAt > 3) foe = null
    if (foe) {
      const underTurret = this.inEnemyTurretRange(foe)
      const myTurret = this.inEnemyTurretRange(u)
      const ok = (!underTurret || foe.hp < foe.maxHp * 0.3) && (hpP > 0.38 || foe.hp < u.hp * 0.6) && !(myTurret && this.alliedMinionsNear(u, 500) < 2)
      if (ok) {
        ai.mode = 'fight'
        this.aiCast(u, foe, false)
        const melee = u.champ.melee
        const d = Math.hypot(foe.x - u.x, foe.y - u.y)
        if (!melee && d < u.range * 0.55 && !foe.champ.melee === false) {
          // 원거리: 붙어오는 근접 적을 피하며 쏜다
          const ax = u.x + (u.x - foe.x), ay = u.y + (u.y - foe.y)
          if (u.atkCd > 0.25) { this.setMove(u, ax, ay); return }
        }
        this.setAttack(u, foe)
        return
      } else if (myTurret || (hpP <= 0.38)) {
        // 불리하면 아군 쪽으로 물러난다
        const path = teamPath(tm, u.lane)
        const back = pointAlong(path, Math.max(0, this.pathProgress(u) - 260))
        this.setMove(u, back.x, back.y)
        return
      }
    }
    // 라인 관리
    ai.mode = 'lane'
    const eT = this.nearestEnemyTurret(u)
    // 미니언 사냥 (막타)
    const mtarget = this.bestMinion(u)
    if (mtarget) { this.setAttack(u, mtarget); return }
    // 포탑 공략: 중반부터는 아군 미니언이 없어도, 주변에 적이 없고 체력이 충분하면 밀어붙인다
    const siege = this.time > 300 || u.lvl >= 6
    const st = siege ? this.pushTarget(u) : null
    if (st) {
      const help = this.alliedMinionsNear(st, 460)
      const foes = this.enemyNear(u, 850)
      const risky = help < 2 && (foes || hpP < 0.55)
      if (!risky) {
        if (Math.hypot(st.x - u.x, st.y - u.y) < u.range + st.r + 40) this.setAttack(u, st)
        else this.setAttackMove(u, st.x, st.y)
        return
      }
    }
    if (eT && !eT.locked && Math.hypot(eT.x - u.x, eT.y - u.y) < u.range + 260 && this.alliedMinionsNear(eT, 420) >= 2) { this.setAttack(u, eT); return }
    // 전진 위치
    const front = this.frontMinion(u)
    const path = teamPath(tm, u.lane)
    let tx, ty
    if (front) {
      // 아군 미니언 약간 뒤에서 따라간다
      const dxm = front.x - u.x, dym = front.y - u.y
      const dm = Math.hypot(dxm, dym)
      if (dm > 140) { tx = front.x - (dxm / dm) * 90; ty = front.y - (dym / dm) * 90 } else { tx = u.x; ty = u.y }
      // 적 포탑 사거리 안으로는 아군 미니언이 있을 때만
      if (eT && Math.hypot(eT.x - tx, eT.y - ty) < TURRET.range + 20 && this.alliedMinionsNear(eT, 420) < 2) { const back = pointAlong(path, Math.max(0, this.pathProgress(u) - 220)); tx = back.x; ty = back.y }
    } else {
      const p = pointAlong(path, Math.min(pathLength(path) * 0.42, 500 + this.time * 7))
      tx = p.x; ty = p.y
    }
    if (Math.hypot(tx - u.x, ty - u.y) > 40) this.setAttackMove(u, tx, ty)
    else u.order = null
  }
  pathProgress(u) {
    // 내 라인 경로에서 대략 얼마나 갔는지 (가장 가까운 점)
    const path = teamPath(u.team, u.lane)
    let best = 0, bd = 1e9, acc = 0
    for (let i = 1; i < path.length; i++) {
      const L = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
      for (let s = 0; s <= L; s += 80) {
        const k = s / L
        const x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * k
        const y = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * k
        const d = Math.hypot(x - u.x, y - u.y)
        if (d < bd) { bd = d; best = acc + s }
      }
      acc += L
    }
    return best
  }
  enemyNear(u, r) { return this.units.some((e) => !e.dead && e.team !== u.team && e.kind === 'champ' && Math.hypot(e.x - u.x, e.y - u.y) < r) }
  nearestEnemyChamp(u, r) {
    let b = null, bd = r
    for (const e of this.units) if (!e.dead && e.team !== u.team && e.kind === 'champ') { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; b = e } }
    return b
  }
  nearestEnemyTurret(u) {
    let b = null, bd = 1e9
    for (const e of this.units) if (!e.dead && e.team !== u.team && (e.kind === 'turret') && !e.locked) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; b = e } }
    return bd < 1500 ? b : null
  }
  // 지금 공격할 수 있는 가장 가까운 적 구조물 (자기 라인의 포탑을 우선)
  pushTarget(u) {
    let best = null, bs = 1e9
    for (const e of this.units) {
      if (e.dead || e.team === u.team || e.locked || (e.kind !== 'turret' && e.kind !== 'nexus')) continue
      const d = Math.hypot(e.x - u.x, e.y - u.y)
      const score = d + (e.lane && e.lane !== u.lane ? 900 : 0)
      if (score < bs) { bs = score; best = e }
    }
    return best
  }
  inEnemyTurretRange(u) {
    for (const t of this.units) if (t.kind === 'turret' && !t.dead && t.team !== u.team && Math.hypot(t.x - u.x, t.y - u.y) < TURRET.range + 30) return true
    return false
  }
  alliedMinionsNear(p, r) {
    let n = 0
    for (const m of this.units) if (m.kind === 'minion' && !m.dead && m.team !== (p.kind === 'turret' ? p.team : 1 - p.team) && Math.hypot(m.x - p.x, m.y - p.y) < r) n++
    return n
  }
  bestMinion(u) {
    // 사거리 근처의 적 미니언 중 막타 가능한 것 우선, 아니면 체력 낮은 것
    let last = null, low = null, lowHp = 1e9
    const reach = u.range + 160
    const dmg = u.ad * (100 / 100)
    for (const m of this.units) {
      if (m.kind !== 'minion' || m.dead || m.team === u.team) continue
      const d = Math.hypot(m.x - u.x, m.y - u.y)
      if (d > reach) continue
      if (this.inEnemyTurretRange(m) && this.alliedMinionsNear(m, 380) < 2) continue
      const real = dmg * (100 / (100 + m.armor))
      if (m.hp <= real * 1.2 && !last) last = m
      if (m.hp < lowHp) { lowHp = m.hp; low = m }
    }
    if (last) return last
    // 아군 미니언이 있을 때는 마구 때리지 않고 적당히 견제
    return Math.random() < 0.65 ? low : null
  }

  // ---------- 통계 ----------
  summary() {
    return this.units.filter((u) => u.kind === 'champ').map((u) => ({ name: u.name, champ: u.champ.name, team: u.team, k: u.k, d: u.d, a: u.a, cs: u.cs, gold: Math.round(u.gold), lvl: u.lvl, dealt: Math.round(u.dealt), items: u.items.length }))
  }
}
