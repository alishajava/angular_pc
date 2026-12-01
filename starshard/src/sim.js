// 별조각 서바이버 — 게임 로직 (DOM 없음: Node 에서 봇으로 밸런스를 검증할 수 있다)
import { WEAPONS, PASSIVES, EVOLUTIONS, ENEMIES, BOSSES, SWARMS, CHARACTERS, META, MAX_WEAPON_LV, MAX_PASSIVE_LV, xpNeed } from './data.js'

const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const CELL = 90
const ENEMY_CAP = 430
export const VIEW_W = 960
export const VIEW_H = 540

export class Game {
  constructor({ charId = 'luna', meta = {}, endless = false } = {}) {
    this.charId = charId
    this.ch = CHARACTERS[charId]
    this.meta = meta // { hp: 레벨, ... }
    this.time = 0
    this.state = 'play' // play | levelup | dead | won
    this.onEvent = null
    this.enemies = []
    this.projs = []
    this.eprojs = []
    this.gems = []
    this.pickups = []
    this.zones = []
    this.fx = []
    this.texts = []
    this.lines = []
    this.hash = new Map()
    this.nextId = 1
    this.kills = 0
    this.gold = 0
    this.level = 1
    this.xp = 0
    this.dealt = 0
    this.bossKills = 0
    this.evolved = false
    this.won = false
    this.spawnAcc = 0
    this.bossIdx = 0
    this.swarmIdx = 0
    this.eliteT = 80
    this.chestQueue = 0
    this.boss = null
    this.shake = 0
    this.choices = []
    this.choiceSource = 'level'
    this.rerolls = (meta.reroll || 0) + 1
    this.skips = (meta.skip || 0)
    this.banished = new Set()
    this.revives = meta.revive || 0
    this.announce = null
    const m = this.ch.mods
    const mv = (k) => (meta[k] || 0) * META[k].per
    this.mods = { hp: 1 + mv('hp') + (m.hp || 0), might: 1 + mv('might'), xp: 1 + mv('xp') + (m.xp || 0), speed: 1 + mv('speed') + (m.speed || 0), magnet: 1 + mv('magnet'), greed: 1 + mv('greed'), armor: mv('armor'), crit: m.crit || 0, cd: m.cd || 0, regen: m.regen || 0 }
    this.passives = {}
    this.weapons = []
    this.p = { x: 0, y: 0, r: 14, hp: 100, maxHp: 100, invuln: 0, face: 0, dirx: 1, diry: 0, moving: false, hitFlash: 0 }
    this.addWeapon(this.ch.start)
    this.recalc()
    this.p.hp = this.p.maxHp
    this.endless = endless
  }
  emit(t, d) { if (this.onEvent) this.onEvent(t, d) }

  // ---------- 능력치 ----------
  pl(k) { return this.passives[k] || 0 }
  recalc() {
    const pl = (k) => this.pl(k) * PASSIVES[k].per
    const oldMax = this.p.maxHp
    this.p.maxHp = Math.round(100 * (this.mods.hp + pl('maxhp')))
    if (this.p.maxHp > oldMax && this.p) this.p.hp += this.p.maxHp - oldMax
    this.speedMul = this.mods.speed + pl('speed')
    this.might = this.mods.might + pl('might')
    this.areaMul = 1 + pl('area')
    this.cdMul = Math.max(0.35, 1 - pl('haste') - this.mods.cd)
    this.magnetR = 75 * (this.mods.magnet + pl('magnet'))
    this.xpMul = this.mods.xp + pl('growth')
    this.armor = this.mods.armor + this.pl('armor')
    this.critP = 0.05 + this.mods.crit + pl('luck')
    this.regen = this.mods.regen + pl('regen')
  }
  weaponStats(w) {
    const def = WEAPONS[w.id]
    const s = { ...def.base }
    for (let i = 0; i < w.level - 1; i++) {
      for (const [k, v] of Object.entries(def.ups[i] || {})) {
        if (k === 'cdm') s.cd *= v
        else s[k] = (s[k] || 0) + v
      }
    }
    if (w.evolved) {
      const ev = EVOLUTIONS[w.id].mods
      for (const [k, v] of Object.entries(ev)) {
        if (k === 'dmgm') s.dmg *= v
        else if (k === 'cdm') s.cd *= v
        else s[k] = (s[k] || 0) + v
      }
    }
    s.dmg *= this.might
    s.cd *= this.cdMul
    s.area *= this.areaMul
    return s
  }
  addWeapon(id) {
    this.weapons.push({ id, level: 1, t: rnd(0.1, 0.5), evolved: false, orbs: [], zt: 0 })
  }

  // ---------- 보조 ----------
  buildHash() {
    this.hash.clear()
    for (const e of this.enemies) {
      const k = (Math.floor(e.x / CELL) & 1023) * 1024 + (Math.floor(e.y / CELL) & 1023)
      let b = this.hash.get(k)
      if (!b) { b = []; this.hash.set(k, b) }
      b.push(e)
    }
  }
  query(x, y, r, fn) {
    const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL)
    const r0 = Math.floor((y - r) / CELL), r1 = Math.floor((y + r) / CELL)
    for (let cx = c0; cx <= c1; cx++) {
      for (let cy = r0; cy <= r1; cy++) {
        const b = this.hash.get((cx & 1023) * 1024 + (cy & 1023))
        if (b) for (const e of b) if (!e.dead) fn(e)
      }
    }
  }
  nearest(x, y, maxR = 1e9, skip = null) {
    let best = null, bd = maxR * maxR
    for (const e of this.enemies) {
      if (e.dead || (skip && skip.has(e.id))) continue
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y)
      if (d < bd) { bd = d; best = e }
    }
    return best
  }
  text(x, y, txt, color = '#fff', big = false) {
    if (this.texts.length > 80) this.texts.shift()
    this.texts.push({ x, y, txt, color, life: 0.7, big })
  }
  burst(x, y, color, n = 6, spd = 120) {
    for (let i = 0; i < n; i++) {
      if (this.fx.length > 400) return
      const a = Math.random() * 6.283
      const s = rnd(spd * 0.3, spd)
      this.fx.push({ k: 'dot', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.25, 0.5), max: 0.5, color, size: rnd(2, 4) })
    }
  }

  // ---------- 피해 ----------
  hurtEnemy(e, dmg, opts = {}) {
    if (e.dead) return
    let d = dmg
    let crit = false
    if (Math.random() < this.critP && !opts.noCrit) { d *= 2; crit = true }
    e.hp -= d
    e.flash = 0.09
    this.dealt += d
    if (opts.slow) e.slowT = 1.2, e.slow = Math.max(e.slow || 0, opts.slow)
    if (opts.knock && !e.boss) { const dx = e.x - this.p.x, dy = e.y - this.p.y, l = Math.hypot(dx, dy) || 1; e.kx = (dx / l) * opts.knock; e.ky = (dy / l) * opts.knock }
    this.text(e.x + rnd(-6, 6), e.y - e.r, Math.round(d), crit ? '#ffd23f' : '#fff', crit)
    if (e.hp <= 0) this.killEnemy(e)
    else this.emit('hit', e)
  }
  killEnemy(e) {
    e.dead = true
    this.kills++
    this.burst(e.x, e.y, e.color, e.boss ? 24 : 5)
    this.emit(e.boss ? 'bossdie' : 'kill', e)
    if (e.boss) {
      this.bossKills++
      this.gold += Math.round(e.gold * this.mods.greed)
      for (let i = 0; i < 18; i++) this.gems.push({ x: e.x + rnd(-60, 60), y: e.y + rnd(-60, 60), v: 20, t: 0 })
      this.pickups.push({ x: e.x, y: e.y, kind: 'chest', t: 0 })
      this.boss = null
      this.shake = 0.6
      if (e.final) { this.won = true; if (!this.endless) { this.state = 'won'; this.emit('win') } }
      return
    }
    if (e.split) for (let i = 0; i < 2; i++) this.spawnEnemy('slime', e.x + rnd(-12, 12), e.y + rnd(-12, 12), true)
    const v = e.xp
    if (this.gems.length > 360) this.addXp(v)
    else this.gems.push({ x: e.x, y: e.y, v, t: 0 })
    if (e.elite) this.pickups.push({ x: e.x, y: e.y, kind: 'chest', t: 0 })
    else if (Math.random() < 0.06) this.pickups.push({ x: e.x, y: e.y, kind: 'gold', v: 1 + Math.floor(this.time / 120), t: 0 })
    else if (Math.random() < 0.004) this.pickups.push({ x: e.x, y: e.y, kind: 'heart', t: 0 })
    else if (Math.random() < 0.003) this.pickups.push({ x: e.x, y: e.y, kind: 'magnet', t: 0 })
  }
  hurtPlayer(dmg) {
    const p = this.p
    if (p.invuln > 0 || this.state !== 'play') return
    const d = Math.max(1, Math.round(dmg - this.armor))
    p.hp -= d
    p.invuln = 0.45
    p.hitFlash = 0.2
    this.shake = Math.max(this.shake, 0.2)
    this.text(p.x, p.y - 20, `-${d}`, '#ff6a6a', true)
    this.emit('hurt')
    if (p.hp <= 0) {
      if (this.revives > 0) {
        this.revives--
        p.hp = Math.round(p.maxHp * 0.6)
        p.invuln = 2
        this.fx.push({ k: 'ring', x: p.x, y: p.y, r: 320, life: 0.8, max: 0.8, color: '#ffd23f' })
        for (const e of this.enemies) if (!e.boss && Math.hypot(e.x - p.x, e.y - p.y) < 320) { e.hp -= 9999; e.dead = true }
        this.text(p.x, p.y - 40, '부활!', '#ffd23f', true)
        this.emit('revive')
      } else { p.hp = 0; this.state = 'dead'; this.emit('die') }
    }
  }
  addXp(v) {
    this.xp += v * this.xpMul
    while (this.xp >= xpNeed(this.level) && this.state === 'play') {
      this.xp -= xpNeed(this.level)
      this.level++
      this.openChoices('level')
      this.emit('level')
    }
  }

  // ---------- 선택지 ----------
  openChoices(source) {
    const c = this.makeChoices(source === 'chest' ? 3 : 3, source)
    if (!c.length) { this.p.hp = Math.min(this.p.maxHp, this.p.hp + 30); this.gold += 15; return }
    this.choices = c
    this.choiceSource = source
    this.state = 'levelup'
  }
  makeChoices(n, source) {
    const out = []
    // 진화는 항상 우선 제시
    for (const w of this.weapons) {
      const ev = EVOLUTIONS[w.id]
      if (ev && !w.evolved && w.level >= MAX_WEAPON_LV && this.pl(ev.needs) > 0) out.push({ type: 'evolve', id: w.id, name: ev.name, icon: ev.icon, desc: ev.desc, tag: '진화' })
    }
    const pool = []
    for (const w of this.weapons) if (w.level < MAX_WEAPON_LV) pool.push({ type: 'weapon', id: w.id, name: WEAPONS[w.id].name, icon: WEAPONS[w.id].icon, desc: WEAPONS[w.id].upText[w.level - 1], tag: `Lv.${w.level + 1}`, w: 3 })
    if (this.weapons.length < 6) for (const id of Object.keys(WEAPONS)) if (!this.weapons.find((w) => w.id === id)) pool.push({ type: 'newweapon', id, name: WEAPONS[id].name, icon: WEAPONS[id].icon, desc: WEAPONS[id].desc, tag: 'NEW', w: 2 })
    const pk = Object.keys(this.passives)
    for (const id of pk) if (this.passives[id] < MAX_PASSIVE_LV) pool.push({ type: 'passive', id, name: PASSIVES[id].name, icon: PASSIVES[id].icon, desc: PASSIVES[id].desc, tag: `Lv.${this.passives[id] + 1}`, w: 2.5 })
    if (pk.length < 6) for (const id of Object.keys(PASSIVES)) if (!this.passives[id]) pool.push({ type: 'passive', id, name: PASSIVES[id].name, icon: PASSIVES[id].icon, desc: PASSIVES[id].desc, tag: 'NEW', w: 1.5 })
    const avail = pool.filter((c) => !this.banished.has(`${c.type}:${c.id}`))
    while (out.length < n && avail.length) {
      const tot = avail.reduce((a, c) => a + c.w, 0)
      let r = Math.random() * tot
      let idx = 0
      for (; idx < avail.length; idx++) { r -= avail[idx].w; if (r <= 0) break }
      out.push(avail.splice(Math.min(idx, avail.length - 1), 1)[0])
    }
    return out.slice(0, Math.max(n, out.filter((c) => c.type === 'evolve').length))
  }
  reroll() {
    if (this.state !== 'levelup' || this.rerolls <= 0) return false
    this.rerolls--
    this.choices = this.makeChoices(3, this.choiceSource)
    return true
  }
  skipChoice(i) {
    if (this.state !== 'levelup' || this.skips <= 0 || !this.choices[i]) return false
    const c = this.choices[i]
    if (c.type === 'evolve') return false
    this.skips--
    this.banished.add(`${c.type}:${c.id}`)
    this.choices = this.makeChoices(3, this.choiceSource)
    return true
  }
  pick(i) {
    if (this.state !== 'levelup') return
    const c = this.choices[i]
    if (!c) return
    if (c.type === 'weapon') this.weapons.find((w) => w.id === c.id).level++
    else if (c.type === 'newweapon') this.addWeapon(c.id)
    else if (c.type === 'passive') { this.passives[c.id] = (this.passives[c.id] || 0) + 1; this.recalc() }
    else if (c.type === 'evolve') { this.weapons.find((w) => w.id === c.id).evolved = true; this.evolved = true; this.emit('evolve', c); this.fx.push({ k: 'ring', x: this.p.x, y: this.p.y, r: 260, life: 0.9, max: 0.9, color: '#ffe58a' }) }
    this.choices = []
    this.state = 'play'
    this.emit('pick')
    // 연달아 레벨이 오른 경우
    if (this.xp >= xpNeed(this.level)) this.addXp(0)
    else if (this.chestQueue > 0) { this.chestQueue--; this.openChoices('chest') }
  }

  // ---------- 적 생성 ----------
  spawnEnemy(id, x, y, free = false) {
    const d = ENEMIES[id]
    const t = this.time
    const hpMul = 1 + (t / 60) * 0.15 + Math.pow(t / 60, 2) * 0.006
    const e = { id: this.nextId++, type: id, x, y, r: d.r, speed: d.speed * (1 + Math.min(0.35, t / 1800)), hp: d.hp * hpMul, maxHp: d.hp * hpMul, dmg: d.dmg * (1 + (t / 60) * 0.05), xp: d.xp, color: d.color, shape: d.shape, dead: false, flash: 0, kx: 0, ky: 0, slow: 0, slowT: 0, behavior: d.behavior, split: d.behavior === 'split', charge: rnd(2, 4), dashT: 0, shootT: rnd(1, 2.5), elite: false, boss: false, ph: Math.random() * 6 }
    this.enemies.push(e)
    return e
  }
  spawnAround(id, elite = false) {
    const a = Math.random() * 6.283
    const R = Math.hypot(VIEW_W, VIEW_H) / 2 + 40
    const e = this.spawnEnemy(id, this.p.x + Math.cos(a) * R, this.p.y + Math.sin(a) * R)
    if (elite) { e.elite = true; e.r *= 1.5; e.hp *= 7; e.maxHp = e.hp; e.dmg *= 1.4; e.xp *= 5; e.speed *= 0.95 }
    return e
  }
  spawnBoss(def) {
    const a = Math.random() * 6.283
    const R = 480
    const e = this.spawnEnemy('slime', this.p.x + Math.cos(a) * R, this.p.y + Math.sin(a) * R)
    Object.assign(e, { type: def.id, name: def.name, boss: true, r: def.r, speed: def.speed, hp: def.hp * (1 + this.time / 3000), maxHp: def.hp * (1 + this.time / 3000), dmg: def.dmg, color: def.color, shape: def.shape, gold: def.gold, final: !!def.final, split: false, behavior: 'boss', t1: 2, t2: 5, t3: 4, charging: 0, telegraph: 0, xp: 0 })
    this.boss = e
    this.announce = { text: `⚠ ${def.name} 출현!`, t: 3 }
    this.shake = 0.5
    this.emit('boss')
  }
  directorUpdate(dt) {
    const t = this.time
    // 보스
    while (this.bossIdx < BOSSES.length && t >= BOSSES[this.bossIdx].at) { this.spawnBoss(BOSSES[this.bossIdx]); this.bossIdx++ }
    // 박쥐 떼 포위
    while (this.swarmIdx < SWARMS.length && t >= SWARMS[this.swarmIdx]) {
      this.swarmIdx++
      const R = Math.hypot(VIEW_W, VIEW_H) / 2 + 30
      const n = 36
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; const e = this.spawnEnemy('bat', this.p.x + Math.cos(a) * R, this.p.y + Math.sin(a) * R); e.speed *= 1.1 }
      this.announce = { text: '⚠ 박쥐 떼가 몰려온다!', t: 2.5 }
    }
    this.eliteT -= dt
    if (this.eliteT <= 0) { this.eliteT = 75; const ids = Object.keys(ENEMIES).filter((k) => ENEMIES[k].from <= t && k !== 'spitter'); this.spawnAround(ids[Math.floor(Math.random() * ids.length)], true) }
    // 일반 스폰
    if (this.enemies.length >= ENEMY_CAP) return
    const rate = 1.5 + (t / 60) * 1.45 + Math.pow(t / 60, 2) * 0.05
    this.spawnAcc += rate * dt * (this.boss ? 0.6 : 1)
    const ids = Object.keys(ENEMIES).filter((k) => ENEMIES[k].from <= t)
    const tot = ids.reduce((a, k) => a + ENEMIES[k].w * (ENEMIES[k].from <= t - 120 && ENEMIES[k].w < 4 ? 1.3 : 1), 0)
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1
      let r = Math.random() * tot
      let pick = ids[0]
      for (const k of ids) { r -= ENEMIES[k].w; if (r <= 0) { pick = k; break } }
      // 초반 박쥐/슬라임 이후에는 약한 몹 비중을 줄인다
      if (t > 300 && (pick === 'bat' || pick === 'slime') && Math.random() < 0.5) pick = ids[ids.length - 1 - Math.floor(Math.random() * Math.min(3, ids.length))]
      this.spawnAround(pick)
    }
  }

  // ---------- 무기 ----------
  fireWeapons(dt) {
    const p = this.p
    for (const w of this.weapons) {
      const def = WEAPONS[w.id]
      const s = this.weaponStats(w)
      if (def.kind === 'orbit') { this.updateOrbit(w, s, dt); continue }
      if (def.kind === 'aura') { this.updateAura(w, s, dt); continue }
      w.t -= dt
      if (w.t > 0) continue
      if (def.kind === 'proj') {
        const used = new Set()
        const n = Math.round(s.count)
        let fired = 0
        for (let i = 0; i < n; i++) {
          const tg = this.nearest(p.x, p.y, 520, i < 3 ? used : null) || this.nearest(p.x, p.y, 520)
          if (!tg && i === 0) break
          const aimX = tg ? tg.x - p.x : Math.cos(p.face)
          const aimY = tg ? tg.y - p.y : Math.sin(p.face)
          if (tg) used.add(tg.id)
          const spread = n > 1 && !tg ? (i - (n - 1) / 2) * 0.18 : 0
          const base = Math.atan2(aimY, aimX) + spread + (n > 1 && tg && i >= used.size ? rnd(-0.2, 0.2) : 0)
          this.projs.push({ x: p.x, y: p.y, vx: Math.cos(base) * s.speed, vy: Math.sin(base) * s.speed, r: 7 * s.area, dmg: s.dmg, pierce: s.pierce, life: s.dur, hit: new Set(), color: def.color, slow: s.slow || 0, explode: s.explode || 0, kind: w.id })
          fired++
        }
        if (fired) { w.t = s.cd; this.emit('shoot', w.id) } else w.t = 0.15
      } else if (def.kind === 'chain') {
        w.t = s.cd
        let any = false
        for (let i = 0; i < Math.round(s.count); i++) {
          const cand = this.enemies.filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 420)
          if (!cand.length) break
          let cur = cand[Math.floor(Math.random() * cand.length)]
          const hit = new Set()
          let px = p.x, py = p.y - 20
          for (let j = 0; j <= Math.round(s.chain); j++) {
            if (!cur) break
            hit.add(cur.id)
            this.lines.push({ x1: px, y1: py, x2: cur.x, y2: cur.y, life: 0.18, max: 0.18, color: def.color })
            this.hurtEnemy(cur, s.dmg, { noCrit: false })
            px = cur.x; py = cur.y
            cur = this.nearest(cur.x, cur.y, 230, hit)
          }
          any = true
        }
        if (any) this.emit('zap')
      } else if (def.kind === 'nova') {
        w.t = s.cd
        const R = 115 * s.area
        this.fx.push({ k: 'ring', x: p.x, y: p.y, r: R, life: 0.45, max: 0.45, color: def.color, fill: true })
        this.query(p.x, p.y, R + 30, (e) => { if (Math.hypot(e.x - p.x, e.y - p.y) <= R + e.r) this.hurtEnemy(e, s.dmg, { knock: s.knock }) })
        this.emit('nova')
      } else if (def.kind === 'boomerang') {
        w.t = s.cd
        const n = Math.round(s.count)
        const tg = this.nearest(p.x, p.y, 600)
        const base = tg ? Math.atan2(tg.y - p.y, tg.x - p.x) : p.face
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.5
          this.projs.push({ x: p.x, y: p.y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: 16 * s.area, dmg: s.dmg, pierce: 999, life: s.dur, max: s.dur, hit: new Set(), color: def.color, boom: true, spin: 0, kind: w.id, speed: s.speed })
        }
        this.emit('shoot', w.id)
      } else if (def.kind === 'pool') {
        w.t = s.cd
        for (let i = 0; i < Math.round(s.count); i++) {
          const tg = this.nearest(p.x + rnd(-60, 60), p.y + rnd(-60, 60), 500)
          const x = tg ? tg.x : p.x + rnd(-160, 160)
          const y = tg ? tg.y : p.y + rnd(-160, 160)
          this.zones.push({ x, y, r: 58 * s.area, life: s.dur, max: s.dur, dmg: s.dmg, tick: s.tick, tt: 0.05, color: def.color })
        }
        this.emit('pool')
      }
    }
  }
  updateOrbit(w, s, dt) {
    const p = this.p
    const n = Math.round(s.count)
    w.ang = (w.ang || 0) + s.speed * dt
    w.orbs.length = n
    const R = 72 * s.area
    const rings = w.evolved ? 2 : 1
    for (let i = 0; i < n; i++) {
      const ring = w.evolved ? i % 2 : 0
      const k = Math.floor(i / rings)
      const per = Math.ceil(n / rings)
      const a = w.ang * (ring ? -0.8 : 1) + (k / per) * 6.283
      const rr = R * (ring ? 1.55 : 1)
      const x = p.x + Math.cos(a) * rr
      const y = p.y + Math.sin(a) * rr
      w.orbs[i] = { x, y, r: 12 * Math.sqrt(s.area) }
      this.query(x, y, 40, (e) => {
        if (Math.hypot(e.x - x, e.y - y) <= e.r + 12 * Math.sqrt(s.area) && this.time - (e.orbHit || -9) > 0.35) { e.orbHit = this.time; this.hurtEnemy(e, s.dmg, { knock: 90 }) }
      })
    }
  }
  updateAura(w, s, dt) {
    const p = this.p
    w.zt -= dt
    w.r = 78 * s.area
    if (w.zt > 0) return
    w.zt = s.tick
    this.query(p.x, p.y, w.r + 40, (e) => { if (Math.hypot(e.x - p.x, e.y - p.y) <= w.r + e.r) this.hurtEnemy(e, s.dmg, { noCrit: true }) })
    if (s.heal) this.p.hp = Math.min(this.p.maxHp, this.p.hp + 1)
  }

  // ---------- 갱신 ----------
  update(dt, input = { dx: 0, dy: 0 }) {
    if (this.state !== 'play') { this.updateFx(dt); return }
    this.time += dt
    const p = this.p
    // 이동
    let dx = input.dx, dy = input.dy
    const l = Math.hypot(dx, dy)
    p.moving = l > 0.05
    if (l > 1) { dx /= l; dy /= l }
    if (p.moving) { p.dirx = dx; p.diry = dy; p.face = Math.atan2(dy, dx) }
    p.x += dx * 175 * this.speedMul * dt
    p.y += dy * 175 * this.speedMul * dt
    p.invuln = Math.max(0, p.invuln - dt)
    p.hitFlash = Math.max(0, p.hitFlash - dt)
    p.hp = Math.min(p.maxHp, p.hp + this.regen * dt)
    this.buildHash()
    this.directorUpdate(dt)
    this.updateEnemies(dt)
    this.fireWeapons(dt)
    this.updateProjs(dt)
    this.updateEnemyProjs(dt)
    this.updateZones(dt)
    this.updateItems(dt)
    this.enemies = this.enemies.filter((e) => !e.dead)
    this.updateFx(dt)
    if (this.announce) { this.announce.t -= dt; if (this.announce.t <= 0) this.announce = null }
  }
  updateFx(dt) {
    for (const f of this.fx) { f.life -= dt; if (f.k === 'dot') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92 } }
    this.fx = this.fx.filter((f) => f.life > 0)
    for (const t of this.texts) { t.life -= dt; t.y -= 38 * dt }
    this.texts = this.texts.filter((t) => t.life > 0)
    for (const l of this.lines) l.life -= dt
    this.lines = this.lines.filter((l) => l.life > 0)
    this.shake = Math.max(0, this.shake - dt)
  }
  updateEnemies(dt) {
    const p = this.p
    for (const e of this.enemies) {
      if (e.dead) continue
      e.flash = Math.max(0, e.flash - dt)
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0 }
      const dxp = p.x - e.x, dyp = p.y - e.y
      const d = Math.hypot(dxp, dyp) || 1
      let sp = e.speed * (1 - (e.slow || 0))
      if (e.behavior === 'charge') {
        e.charge -= dt
        if (e.charge <= 0 && e.dashT <= 0 && d < 380) { e.dashT = 0.7; e.charge = rnd(3, 5); e.dvx = dxp / d; e.dvy = dyp / d }
        if (e.dashT > 0) { e.dashT -= dt; sp *= 3.4; e.x += e.dvx * sp * dt; e.y += e.dvy * sp * dt; this.touch(e, p); continue }
      }
      if (e.behavior === 'ranged') {
        e.shootT -= dt
        if (d < 230) sp *= -0.4
        else if (d < 330) sp *= 0.2
        if (e.shootT <= 0 && d < 520) { e.shootT = rnd(2.2, 3.2); this.eprojs.push({ x: e.x, y: e.y, vx: (dxp / d) * 190, vy: (dyp / d) * 190, r: 6, dmg: e.dmg, life: 4 }) }
      }
      if (e.behavior === 'boss') { this.bossAI(e, dt, dxp, dyp, d); continue }
      e.x += (dxp / d) * sp * dt + e.kx * dt
      e.y += (dyp / d) * sp * dt + e.ky * dt
      e.kx *= 0.9; e.ky *= 0.9
      // 근처 적과 겹치지 않게 살짝 밀어낸다
      if (!e.boss) {
        this.query(e.x, e.y, e.r * 2, (o) => {
          if (o === e || o.dead || o.boss) return
          const ox = e.x - o.x, oy = e.y - o.y
          const dd = Math.hypot(ox, oy) || 0.01
          const min = (e.r + o.r) * 0.85
          if (dd < min) { const push = ((min - dd) / min) * 40 * dt; e.x += (ox / dd) * push; e.y += (oy / dd) * push }
        })
      }
      this.touch(e, p)
    }
  }
  touch(e, p) {
    if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r - 2) this.hurtPlayer(e.dmg)
  }
  bossAI(e, dt, dxp, dyp, d) {
    const hpP = e.hp / e.maxHp
    const rage = hpP < 0.5 ? 1.35 : 1
    e.ph += dt
    if (e.charging > 0) {
      e.charging -= dt
      e.x += e.cvx * e.speed * 4.5 * dt
      e.y += e.cvy * e.speed * 4.5 * dt
    } else if (e.telegraph > 0) {
      e.telegraph -= dt
      if (e.telegraph <= 0) { e.charging = 0.8; e.cvx = dxp / d; e.cvy = dyp / d }
    } else {
      e.x += (dxp / d) * e.speed * rage * dt
      e.y += (dyp / d) * e.speed * rage * dt
    }
    e.t1 -= dt; e.t2 -= dt; e.t3 -= dt
    if (e.type === 'lord' || e.type === 'eclipse') {
      if (e.t1 <= 0) { e.t1 = 3.2 / rage; const n = e.type === 'eclipse' ? 18 : 12; const off = Math.random() * 6; for (let i = 0; i < n; i++) { const a = off + (i / n) * 6.283; this.eprojs.push({ x: e.x, y: e.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, r: 8, dmg: e.dmg * 0.6, life: 5 }) } }
      if (e.t2 <= 0) { e.t2 = 9; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; this.spawnEnemy('bat', e.x + Math.cos(a) * 90, e.y + Math.sin(a) * 90) } }
    }
    if (e.type === 'dragon' || e.type === 'eclipse') {
      if (e.t3 <= 0) { e.t3 = 4.5 / rage; e.telegraph = 0.7 }
      if (e.type === 'dragon' && e.t1 <= 0) { e.t1 = 0.35 / rage; const a = e.ph * 3; this.eprojs.push({ x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, r: 7, dmg: e.dmg * 0.5, life: 5 }) }
    }
    this.touch(e, this.p)
  }
  updateProjs(dt) {
    for (const pr of this.projs) {
      if (pr.boom) {
        pr.life -= dt
        pr.spin += dt * 12
        const half = pr.max / 2
        if (pr.life > half) { pr.x += pr.vx * dt; pr.y += pr.vy * dt } else {
          if (pr.life + dt > half) pr.hit.clear()
          const dx = this.p.x - pr.x, dy = this.p.y - pr.y, d = Math.hypot(dx, dy) || 1
          pr.x += (dx / d) * pr.speed * 1.2 * dt
          pr.y += (dy / d) * pr.speed * 1.2 * dt
          if (d < 20) pr.life = 0
        }
      } else { pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt }
      let done = pr.life <= 0
      if (!done) {
        this.query(pr.x, pr.y, pr.r + 30, (e) => {
          if (done && !pr.boom) return
          if (pr.hit.has(e.id)) return
          if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.r + pr.r) {
            pr.hit.add(e.id)
            this.hurtEnemy(e, pr.dmg, { slow: pr.slow })
            if (pr.explode) { this.fx.push({ k: 'ring', x: pr.x, y: pr.y, r: pr.explode, life: 0.25, max: 0.25, color: pr.color }); this.query(pr.x, pr.y, pr.explode, (o) => { if (o !== e && Math.hypot(o.x - pr.x, o.y - pr.y) <= pr.explode) this.hurtEnemy(o, pr.dmg * 0.5, { noCrit: true }) }) }
            if (!pr.boom) { if (pr.pierce <= 0) done = true; else pr.pierce-- }
          }
        })
      }
      pr.dead = done
    }
    this.projs = this.projs.filter((p) => !p.dead)
  }
  updateEnemyProjs(dt) {
    const p = this.p
    for (const b of this.eprojs) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r - 2) { this.hurtPlayer(b.dmg); b.life = 0 }
    }
    this.eprojs = this.eprojs.filter((b) => b.life > 0)
  }
  updateZones(dt) {
    for (const z of this.zones) {
      z.life -= dt
      z.tt -= dt
      if (z.tt <= 0) { z.tt = z.tick; this.query(z.x, z.y, z.r + 30, (e) => { if (Math.hypot(e.x - z.x, e.y - z.y) <= z.r + e.r * 0.5) this.hurtEnemy(e, z.dmg, { noCrit: true, slow: 0.2 }) }) }
    }
    this.zones = this.zones.filter((z) => z.life > 0)
  }
  updateItems(dt) {
    const p = this.p
    const mr = this.magnetR
    for (const g of this.gems) {
      const dx = p.x - g.x, dy = p.y - g.y
      const d = Math.hypot(dx, dy) || 1
      if (g.mag || d < mr) { g.mag = true; const sp = 420 + g.t * 300; g.t += dt; g.x += (dx / d) * sp * dt; g.y += (dy / d) * sp * dt }
      if (d < p.r + 8) { g.got = true; this.addXp(g.v); this.emit('gem') }
    }
    this.gems = this.gems.filter((g) => !g.got)
    for (const it of this.pickups) {
      const dx = p.x - it.x, dy = p.y - it.y
      const d = Math.hypot(dx, dy) || 1
      it.t += dt
      if (it.kind !== 'chest' && d < mr * 0.8) { it.x += (dx / d) * 380 * dt; it.y += (dy / d) * 380 * dt }
      if (d < p.r + 14) {
        it.got = true
        if (it.kind === 'gold') { const g = Math.round(it.v * this.mods.greed); this.gold += g; this.text(p.x, p.y - 24, `+${g}`, '#ffd23f'); this.emit('coin') }
        else if (it.kind === 'heart') { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25); this.text(p.x, p.y - 24, '회복', '#7dffa0'); this.emit('coin') }
        else if (it.kind === 'magnet') { for (const g of this.gems) g.mag = true; this.text(p.x, p.y - 24, '자석!', '#8ad8ff'); this.emit('coin') }
        else if (it.kind === 'chest') { this.emit('chest'); if (this.state === 'play') this.openChoices('chest'); else this.chestQueue++ }
      }
    }
    this.pickups = this.pickups.filter((i) => !i.got)
  }

  // ---------- 결과 ----------
  summary() {
    return { time: this.time, kills: this.kills, level: this.level, gold: this.gold, dealt: Math.round(this.dealt), bossKills: this.bossKills, evolved: this.evolved, won: this.won, weapons: this.weapons.map((w) => ({ id: w.id, level: w.level, evolved: w.evolved })), passives: { ...this.passives } }
  }
}
