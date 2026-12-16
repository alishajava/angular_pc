// 바다 괴물과 해전 — DOM 없이 순수 로직만 (노드 테스트 가능).
// 괴물은 바다를 떠돌다가 배가 가까이 오면 쫓아온다. 대포(Space)·작살(F)로 싸우고,
// 부스터(Shift)로 잠깐 빠르게 달아날 수 있다. 항구 근처는 안전지대라 괴물이 들어오지 않는다.

export const MONSTERS = {
  serpent: { name: '바다뱀', hp: 40, speed: 120, aggro: 280, leash: 560, bite: 6, biteCd: 1.3, radius: 22, gold: 45 },
  kraken: { name: '대왕문어', hp: 85, speed: 55, aggro: 300, leash: 460, bite: 8, biteCd: 1.8, radius: 30, gold: 80, ink: { range: 270, cd: 3.4, dmg: 3 } },
  // 해적선: 대포를 쏘고, 체력이 1/4 아래로 떨어지면 백기를 든다 → 가까이 붙으면 나포(전리품)
  pirate: { name: '해적선', hp: 75, speed: 104, aggro: 320, leash: 640, bite: 7, biteCd: 1.7, radius: 24, gold: 110, cannon: { range: 270, cd: 2.5, dmg: 6 }, pirate: true },
  leviathan: { name: '심해왕 레비아', hp: 320, speed: 96, aggro: 400, leash: 900, bite: 13, biteCd: 1.6, radius: 46, gold: 400, spout: { range: 340, cd: 2.4, dmg: 8 }, boss: true },
}

// 받침에 따라 조사를 고른다: josa('바다뱀','이','가') → '바다뱀이'
export function josa(word, a, b) {
  const c = word.charCodeAt(word.length - 1) - 0xac00
  return word + (c >= 0 && c % 28 !== 0 ? a : b)
}

export const WEAPON_UPGRADES = [
  { id: 'cannon', name: '대포 위력', icon: '💥', max: 3, costs: [160, 320, 560], desc: (lv) => `포탄 피해 ${CANNON_DMG[lv]} → ${CANNON_DMG[lv + 1]}` },
  { id: 'reload', name: '장전 속도', icon: '⏱️', max: 3, costs: [140, 280, 480], desc: (lv) => `장전 ${RELOAD[lv]}초 → ${RELOAD[lv + 1]}초` },
  { id: 'range', name: '사거리', icon: '🎯', max: 3, costs: [120, 240, 420], desc: (lv) => `사거리 ${RANGE[lv]} → ${RANGE[lv + 1]}` },
  { id: 'armor', name: '철갑 장갑', icon: '🛡️', max: 3, costs: [150, 300, 520], desc: (lv) => `괴물에게 받는 피해 -${lv * 15}% → -${(lv + 1) * 15}%` },
  { id: 'booster', name: '부스터', icon: '🚀', max: 3, costs: [130, 260, 450], desc: (lv) => `지속 ${BOOST_TIME[lv]}초 → ${BOOST_TIME[lv + 1]}초 · 충전 더 빠르게` },
]
const CANNON_DMG = [10, 14, 19, 25]
const RELOAD = [1.3, 1.05, 0.85, 0.65]
const RANGE = [230, 270, 310, 360]
const BOOST_TIME = [2.5, 3.5, 4.5, 5.5]
const BOOST_RECHARGE = [9, 8, 7, 6] // 빈 게이지가 다 차는 데 걸리는 초
export const HARPOON = { dmg: 35, price: 25, max: 6, slow: 4 }
export const BOOST_MULT = 1.5
export const BOOST_ADD = 70 // 바람이 나빠도 부스터를 켜면 이만큼은 더 나간다
export const SAFE_RADIUS = 150 // 항구 반경 안으로는 괴물이 못 들어온다
const MAX_MONSTERS = 4
const SPAWN_EVERY = 12
const FIRST_SPAWN = 8
const BOSS_AFTER_KILLS = 5
const BOSS_RESPAWN = 180
const SHOT_SPEED = 520
const BOUNDS = { minX: -560, maxX: 1080, minY: -420, maxY: 980 } // 동쪽 무역항·남쪽 섬마을까지

export function combatStats(s) {
  const u = s.upgrades
  const gunner = s.crew && s.crew.gunner // 포수: 피해 +20%, 장전 -15%
  return {
    dmg: Math.round(CANNON_DMG[u.cannon || 0] * (gunner ? 1.2 : 1)),
    reload: Math.round(RELOAD[u.reload || 0] * (gunner ? 0.85 : 1) * 100) / 100,
    guns: s.guns || 1, // 배 종류: 군함은 한 번에 2발
    range: RANGE[u.range || 0],
    armor: (u.armor || 0) * 0.15,
    boostTime: BOOST_TIME[u.booster || 0],
    boostRecharge: BOOST_RECHARGE[u.booster || 0],
  }
}

export function initCombatState() {
  return {
    monsters: [],
    nextMonsterId: 1,
    monsterSpawnAt: FIRST_SPAWN,
    bossAt: null, // 보스 재등장 시각
    kills: 0,
    harpoons: 2,
    cannonCd: 0,
    harpoonCd: 0,
    shots: [], // { x, y, targetId, dmg, kind: 'ball'|'harpoon' }
    eshots: [], // { x, y, vx, vy, life, dmg, kind: 'ink'|'spout' }
    cfx: [], // { type, x, y, t, dur, text?, color? }
    boost: 1, // 부스터 게이지 0..1
    boosting: false,
    boostLatch: 0, // 버튼으로 켠 부스터가 유지되는 시간
    inkSlow: 0,
    noTargetMsgAt: -99,
  }
}

const rnd = (r, a, b) => a + r() * (b - a)

function nearPort(ports, x, y, pad = 0) {
  return ports.some((p) => Math.hypot(p.x - x, p.y - y) < SAFE_RADIUS + pad)
}
function inIsland(islands, x, y, pad = 0) {
  return islands.some((i) => Math.hypot(i.x - x, i.y - y) < i.r + pad)
}

export function spawnMonster(s, kind, world, r = Math.random) {
  const def = MONSTERS[kind]
  for (let tries = 0; tries < 40; tries++) {
    const x = rnd(r, BOUNDS.minX, BOUNDS.maxX)
    const y = rnd(r, BOUNDS.minY, BOUNDS.maxY)
    if (Math.hypot(x - s.boat.x, y - s.boat.y) < (def.boss ? 420 : 480)) continue
    if (nearPort(world.ports, x, y, 80)) continue
    if (inIsland(world.islands, x, y, def.radius + 40)) continue
    const m = {
      id: s.nextMonsterId++,
      kind,
      x,
      y,
      homeX: x,
      homeY: y,
      hp: def.hp,
      maxHp: def.hp,
      heading: r() * Math.PI * 2,
      mode: 'roam', // roam | chase | return
      biteCd: 0,
      rangedCd: 1.5,
      hitT: 0,
      slowT: 0,
      wander: r() * 100,
      trail: [],
      dead: false,
      deadT: 0,
      alertT: 0,
    }
    for (let i = 0; i < 14; i++) m.trail.push({ x, y })
    s.monsters.push(m)
    return m
  }
  return null
}

function nearestMonster(s, maxDist, skip = null) {
  let best = null
  let bd = maxDist
  for (const m of s.monsters) {
    if (m.dead || m.surrender || m === skip) continue
    const d = Math.hypot(m.x - s.boat.x, m.y - s.boat.y) - MONSTERS[m.kind].radius
    if (d < bd) {
      bd = d
      best = m
    }
  }
  return best
}

// 대포: 사거리 안에서 가장 가까운 괴물을 자동으로 노린다 (포탄은 살짝 유도된다)
export function fireCannon(s, now) {
  if (s.cannonCd > 0) return { ok: false, reason: 'reload' }
  const st = combatStats(s)
  const t = nearestMonster(s, st.range)
  if (!t) {
    if (now - s.noTargetMsgAt > 1.5) {
      s.noTargetMsgAt = now
      return { ok: false, reason: 'noTarget' }
    }
    return { ok: false, reason: 'quiet' }
  }
  s.cannonCd = st.reload
  const side = Math.sign(Math.sin(Math.atan2(t.x - s.boat.x, -(t.y - s.boat.y)) - s.boat.heading)) || 1
  // 뱃전(옆구리)에서 발사
  const ox = Math.cos(s.boat.heading) * 10 * side
  const oy = Math.sin(s.boat.heading) * 10 * side
  s.shots.push({ x: s.boat.x + ox, y: s.boat.y + oy, targetId: t.id, dmg: st.dmg, kind: 'ball' })
  s.cfx.push({ type: 'muzzle', x: s.boat.x + ox, y: s.boat.y + oy, t: 0, dur: 0.35 })
  // 대포가 2문이면 반대쪽 뱃전에서 한 발 더 (다른 적이 있으면 그쪽, 없으면 같은 적)
  for (let g = 1; g < st.guns; g++) {
    const t2 = nearestMonster(s, st.range, t) || t
    s.shots.push({ x: s.boat.x - ox, y: s.boat.y - oy, targetId: t2.id, dmg: st.dmg, kind: 'ball' })
    s.cfx.push({ type: 'muzzle', x: s.boat.x - ox, y: s.boat.y - oy, t: 0, dur: 0.35 })
  }
  return { ok: true, target: t }
}

export function fireHarpoon(s) {
  if (s.harpoonCd > 0) return { ok: false, reason: 'reload' }
  if (s.harpoons <= 0) return { ok: false, reason: 'empty' }
  const st = combatStats(s)
  const t = nearestMonster(s, st.range + 40)
  if (!t) return { ok: false, reason: 'noTarget' }
  s.harpoons--
  s.harpoonCd = 1
  s.shots.push({ x: s.boat.x, y: s.boat.y, targetId: t.id, dmg: HARPOON.dmg, kind: 'harpoon' })
  return { ok: true, target: t }
}

// 부스터 게이지를 쓰고/채운다. 반환값: 속도에 곱할 배수와 더할 값
export function updateBoost(s, dt, want) {
  const st = combatStats(s)
  if (s.boostLatch > 0) {
    s.boostLatch -= dt
    want = true
  }
  if (want && s.boost > 0.02) {
    s.boosting = true
    s.boost = Math.max(0, s.boost - dt / st.boostTime)
  } else {
    s.boosting = false
    if (!want) s.boost = Math.min(1, s.boost + dt / st.boostRecharge)
    if (s.boost <= 0.02) s.boostLatch = 0
  }
  return s.boosting ? { mult: BOOST_MULT, add: BOOST_ADD } : { mult: 1, add: 0 }
}

function damageMonster(s, m, dmg, events, color = '#ffd23f') {
  if (m.dead) return
  m.hp -= dmg
  m.hitT = 0.25
  if (m.mode !== 'chase') {
    m.mode = 'chase'
    m.alertT = 1.2
  }
  s.cfx.push({ type: 'pop', x: m.x, y: m.y - MONSTERS[m.kind].radius - 10, t: 0, dur: 0.9, text: String(dmg), color })
  s.cfx.push({ type: 'splash', x: m.x, y: m.y, t: 0, dur: 0.5 })
  const pdef = MONSTERS[m.kind]
  if (pdef.pirate && !m.surrender && m.hp > 0 && m.hp <= pdef.hp * 0.25) {
    m.surrender = true
    m.mode = 'roam'
    s.cfx.push({ type: 'pop', x: m.x, y: m.y - pdef.radius - 26, t: 0, dur: 1.6, text: '🏳️ 항복!', color: '#ffffff' })
    events.push({ type: 'surrender', monster: m, name: pdef.name })
  }
  if (m.hp <= 0) {
    m.hp = 0
    m.dead = true
    m.deadT = 0
    const def = MONSTERS[m.kind]
    s.kills++
    events.push({ type: 'kill', monster: m, gold: def.gold, name: def.name, boss: !!def.boss, pirate: !!def.pirate })
    if (def.boss) s.bossAt = s.elapsed + BOSS_RESPAWN
  }
}

function hurtBoat(s, dmg, events, what) {
  const st = combatStats(s)
  const d = Math.max(1, Math.round(dmg * (1 - st.armor)))
  s.hull -= d
  s.cfx.push({ type: 'pop', x: s.boat.x, y: s.boat.y - 30, t: 0, dur: 0.9, text: `-${d}`, color: '#ff6b6b' })
  events.push({ type: 'hurt', dmg: d, what })
}

// 매 프레임. world: { ports, islands }. 반환: 이벤트 목록 (토스트·효과음은 main.js가 처리)
export function updateCombat(s, dt, world, r = Math.random) {
  const events = []
  s.cannonCd = Math.max(0, s.cannonCd - dt)
  s.harpoonCd = Math.max(0, s.harpoonCd - dt)
  s.inkSlow = Math.max(0, s.inkSlow - dt)
  for (const f of s.cfx) f.t += dt
  if (s.cfx.some((f) => f.t > f.dur)) s.cfx = s.cfx.filter((f) => f.t <= f.dur)

  // 등장
  const alive = s.monsters.filter((m) => !m.dead && !MONSTERS[m.kind].boss)
  if (s.elapsed >= s.monsterSpawnAt) {
    s.monsterSpawnAt = s.elapsed + SPAWN_EVERY
    if (alive.length < MAX_MONSTERS) {
      // 먼바다(시작 지점에서 멀리)로 갈수록 해적이 자주 나오고, 가끔 두 척이 함께(해적 함대)
      const far = Math.hypot(s.boat.x, s.boat.y - 300) > 520
      const roll = r()
      const kind = roll < (far ? 0.5 : 0.18) ? 'pirate' : roll < 0.72 ? 'serpent' : 'kraken'
      const m = spawnMonster(s, kind, world, r)
      if (m && kind === 'pirate' && far && alive.length < MAX_MONSTERS - 1 && r() < 0.45) {
        const m2 = spawnMonster(s, 'pirate', world, r)
        if (m2) {
          m2.x = m2.homeX = m.x + 60
          m2.y = m2.homeY = m.y + 40
          for (const p of m2.trail) {
            p.x = m2.x
            p.y = m2.y
          }
          events.push({ type: 'fleet' })
        }
      }
    }
  }
  const bossAlive = s.monsters.some((m) => !m.dead && MONSTERS[m.kind].boss)
  if (!bossAlive && ((s.bossAt == null && s.kills >= BOSS_AFTER_KILLS) || (s.bossAt != null && s.elapsed >= s.bossAt))) {
    s.bossAt = s.elapsed + 99999
    if (spawnMonster(s, 'leviathan', world, r)) events.push({ type: 'boss' })
  }

  const boatSafe = nearPort(world.ports, s.boat.x, s.boat.y)
  for (const m of s.monsters) {
    const def = MONSTERS[m.kind]
    if (m.dead) {
      m.deadT += dt
      continue
    }
    m.hitT = Math.max(0, m.hitT - dt)
    m.biteCd = Math.max(0, m.biteCd - dt)
    m.rangedCd = Math.max(0, m.rangedCd - dt)
    m.slowT = Math.max(0, m.slowT - dt)
    m.alertT = Math.max(0, m.alertT - dt)
    m.wander += dt
    const dx = s.boat.x - m.x
    const dy = s.boat.y - m.y
    const dist = Math.hypot(dx, dy)
    const fromHome = Math.hypot(m.x - m.homeX, m.y - m.homeY)
    // 항복한 해적선: 그 자리에 떠 있고, 배를 대면(가까이 가면) 나포한다
    if (m.surrender) {
      m.heading += 0.3 * dt
      if (dist < def.radius + 34) {
        m.dead = true
        m.deadT = 0
        s.kills++
        s.cfx.push({ type: 'pop', x: m.x, y: m.y - 40, t: 0, dur: 1.4, text: '⚓ 나포!', color: '#ffd23f' })
        events.push({ type: 'capture', monster: m, gold: def.gold + 70, name: def.name })
      }
      continue
    }
    // 모드 전환
    if (m.mode !== 'chase' && dist < def.aggro && !boatSafe) {
      m.mode = 'chase'
      m.alertT = 1.2
      events.push({ type: 'aggro', monster: m, name: def.name })
    } else if (m.mode === 'chase' && (boatSafe || fromHome > def.leash || dist > def.aggro * 2.2)) {
      m.mode = 'return'
      events.push({ type: 'lost', monster: m, name: def.name })
    } else if (m.mode === 'return' && fromHome < 30) m.mode = 'roam'

    // 목표 방향
    let tx
    let ty
    let spd = def.speed * (m.slowT > 0 ? 0.5 : 1)
    if (m.mode === 'chase') {
      tx = s.boat.x
      ty = s.boat.y
    } else if (m.mode === 'return') {
      tx = m.homeX
      ty = m.homeY
    } else {
      tx = m.homeX + Math.cos(m.wander * 0.35) * 90
      ty = m.homeY + Math.sin(m.wander * 0.5) * 60
      spd *= 0.45
    }
    const want = Math.atan2(tx - m.x, -(ty - m.y))
    let diff = want - m.heading
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    m.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff))
    const reach = def.radius + 14
    const go = m.mode === 'chase' && dist < reach ? 0 : spd
    let nx = m.x + Math.sin(m.heading) * go * dt
    let ny = m.y - Math.cos(m.heading) * go * dt
    // 항구 안전지대·섬은 들어가지 못한다
    if (!nearPort(world.ports, nx, ny) && !inIsland(world.islands, nx, ny, def.radius * 0.6)) {
      m.x = nx
      m.y = ny
    } else m.heading += 1.2 * dt
    // 꼬리(몸통) 자취
    const last = m.trail[0]
    if (Math.hypot(last.x - m.x, last.y - m.y) > def.radius * 0.35) {
      m.trail.unshift({ x: m.x, y: m.y })
      if (m.trail.length > 14) m.trail.pop()
    }

    if (m.mode !== 'chase') continue
    // 물기
    if (dist < reach + 6 && m.biteCd <= 0) {
      m.biteCd = def.biteCd
      m.bitingT = 0.3
      hurtBoat(s, def.bite, events, def.name)
      // 살짝 밀려난다
      s.boat.x += (dx / (dist || 1)) * 10
      s.boat.y += (dy / (dist || 1)) * 10
    }
    if (m.bitingT > 0) m.bitingT -= dt
    // 원거리: 먹물 / 물기둥
    const rg = def.ink || def.spout || def.cannon
    if (rg && dist < rg.range && dist > reach + 20 && m.rangedCd <= 0) {
      m.rangedCd = rg.cd
      const v = def.ink ? 260 : def.cannon ? 300 : 330
      // 배가 갈 곳을 조금 앞질러 노린다
      const lead = (dist / v) * 0.6
      const ax = s.boat.x + Math.sin(s.boat.heading) * s.boat.speed * lead
      const ay = s.boat.y - Math.cos(s.boat.heading) * s.boat.speed * lead
      const d2 = Math.hypot(ax - m.x, ay - m.y) || 1
      const ek = def.ink ? 'ink' : def.cannon ? 'ball' : 'spout'
      s.eshots.push({ x: m.x, y: m.y, vx: ((ax - m.x) / d2) * v, vy: ((ay - m.y) / d2) * v, life: rg.range / v + 0.3, dmg: rg.dmg, kind: ek })
      if (def.cannon) s.cfx.push({ type: 'muzzle', x: m.x, y: m.y, t: 0, dur: 0.35 })
      events.push({ type: 'ranged', kind: ek })
    }
  }
  // 죽은 괴물 정리
  if (s.monsters.some((m) => m.dead && m.deadT > 1.2)) s.monsters = s.monsters.filter((m) => !(m.dead && m.deadT > 1.2))

  // 내 포탄 (목표를 따라간다)
  for (const sh of s.shots) {
    const t = s.monsters.find((m) => m.id === sh.targetId && !m.dead)
    if (!t) {
      sh.done = true
      continue
    }
    const ddx = t.x - sh.x
    const ddy = t.y - sh.y
    const d = Math.hypot(ddx, ddy)
    const step = (sh.kind === 'harpoon' ? 600 : SHOT_SPEED) * dt
    if (d <= step + MONSTERS[t.kind].radius * 0.6) {
      sh.done = true
      damageMonster(s, t, sh.dmg, events, sh.kind === 'harpoon' ? '#7fd8ff' : '#ffd23f')
      if (sh.kind === 'harpoon' && !t.dead) t.slowT = HARPOON.slow
      events.push({ type: 'impact', kind: sh.kind })
    } else {
      sh.x += (ddx / d) * step
      sh.y += (ddy / d) * step
    }
  }
  s.shots = s.shots.filter((sh) => !sh.done)

  // 괴물의 탄
  for (const e of s.eshots) {
    e.x += e.vx * dt
    e.y += e.vy * dt
    e.life -= dt
    if (Math.hypot(e.x - s.boat.x, e.y - s.boat.y) < 18) {
      e.life = 0
      hurtBoat(s, e.dmg, events, e.kind === 'ink' ? '먹물' : e.kind === 'ball' ? '해적 포탄' : '물기둥')
      if (e.kind === 'ink') s.inkSlow = 3
      s.cfx.push({ type: e.kind === 'ink' ? 'inksplat' : 'splash', x: s.boat.x, y: s.boat.y, t: 0, dur: 0.6 })
      events.push({ type: 'eshotHit', kind: e.kind })
    } else if (e.life <= 0) s.cfx.push({ type: 'splash', x: e.x, y: e.y, t: 0, dur: 0.4 })
  }
  s.eshots = s.eshots.filter((e) => e.life > 0)
  return events
}

// 화면 표시용: 쫓아오는 괴물 중 가장 가까운 것
export function nearestThreat(s) {
  let best = null
  let bd = Infinity
  for (const m of s.monsters) {
    if (m.dead || m.mode !== 'chase' || m.surrender) continue
    const d = Math.hypot(m.x - s.boat.x, m.y - s.boat.y)
    if (d < bd) {
      bd = d
      best = m
    }
  }
  return best ? { monster: best, dist: bd } : null
}
