// 바다 괴물·포탄·효과·전투 HUD 그리기
import { MONSTERS, combatStats, nearestThreat, HARPOON, josa } from './combat.js'

const TAU = Math.PI * 2

function outlined(ctx, text, x, y, fill, lw = 4) {
  ctx.lineJoin = 'round'
  ctx.lineWidth = lw
  ctx.strokeStyle = 'rgba(0,0,0,0.75)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
}

// 몸통이 물결처럼 물 위로 오르내리는 바다뱀(보스는 더 크고 짙은 색에 지느러미·뿔)
function drawSerpent(ctx, m, w2s, t, boss) {
  const def = MONSTERS[m.kind]
  const R = def.radius
  const body = boss ? '#1f3f6e' : '#2f8a6a'
  const belly = boss ? '#5aa0d8' : '#9fe0b0'
  const pts = m.trail.map((p) => w2s(p.x, p.y))
  // 꼬리부터 머리 쪽으로: 물속(흐림)과 물 위(진함)를 번갈아
  for (let i = pts.length - 1; i >= 1; i--) {
    const k = 1 - i / pts.length
    const r = R * (0.35 + 0.55 * k)
    const up = Math.sin(t * 4 - i * 0.9) > -0.2
    ctx.globalAlpha = up ? 1 : 0.35
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.arc(pts[i].x, pts[i].y, r, 0, TAU)
    ctx.fill()
    if (up) {
      ctx.fillStyle = belly
      ctx.beginPath()
      ctx.arc(pts[i].x - r * 0.25, pts[i].y - r * 0.25, r * 0.4, 0, TAU)
      ctx.fill()
      // 등지느러미
      if (i % 2 === 0) {
        ctx.fillStyle = boss ? '#c84a4a' : '#e0b84a'
        ctx.beginPath()
        ctx.moveTo(pts[i].x - r * 0.3, pts[i].y)
        ctx.lineTo(pts[i].x, pts[i].y - r * 1.15)
        ctx.lineTo(pts[i].x + r * 0.3, pts[i].y)
        ctx.closePath()
        ctx.fill()
      }
      // 물살
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(pts[i].x, pts[i].y + r * 0.6, r * 1.1, r * 0.35, 0, 0, Math.PI)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  // 머리
  const h = pts[0]
  ctx.save()
  ctx.translate(h.x, h.y)
  ctx.rotate(m.heading)
  const bite = m.bitingT > 0 ? 1 : 0
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.ellipse(0, -R * 0.2, R * 0.75, R * 1.0, 0, 0, TAU)
  ctx.fill()
  // 입 (물 때 벌린다)
  ctx.fillStyle = '#3a0a10'
  ctx.beginPath()
  ctx.ellipse(0, -R * 0.95, R * 0.45, R * (0.15 + bite * 0.35), 0, 0, TAU)
  ctx.fill()
  if (bite) {
    ctx.fillStyle = '#fff'
    for (const sx of [-0.25, 0, 0.25]) {
      ctx.beginPath()
      ctx.moveTo(R * sx - 2, -R * 1.2)
      ctx.lineTo(R * sx, -R * 0.95)
      ctx.lineTo(R * sx + 2, -R * 1.2)
      ctx.fill()
    }
  }
  // 눈 (보스는 빛난다)
  for (const sx of [-1, 1]) {
    ctx.fillStyle = boss ? '#ffe066' : '#fff6c8'
    if (boss) {
      ctx.shadowColor = '#ffe066'
      ctx.shadowBlur = 10
    }
    ctx.beginPath()
    ctx.ellipse(sx * R * 0.38, -R * 0.45, R * 0.16, R * 0.2, 0, 0, TAU)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#1a0a0a'
    ctx.beginPath()
    ctx.ellipse(sx * R * 0.38, -R * 0.48, R * 0.06, R * 0.14, 0, 0, TAU)
    ctx.fill()
  }
  if (boss) {
    // 왕관 같은 뿔
    ctx.fillStyle = '#d8c070'
    for (const sx of [-0.55, -0.2, 0.2, 0.55]) {
      ctx.beginPath()
      ctx.moveTo(R * sx - 4, R * 0.1)
      ctx.lineTo(R * sx * 1.2, R * 0.75)
      ctx.lineTo(R * sx + 4, R * 0.1)
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}

// 대왕문어: 둥근 머리 + 꿈틀대는 다리 8개
function drawKraken(ctx, m, w2s, t) {
  const R = MONSTERS.kraken.radius
  const p = w2s(m.x, m.y)
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.strokeStyle = '#a8384e'
  ctx.lineCap = 'round'
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.sin(t * 1.3 + i) * 0.15
    ctx.lineWidth = 9 - (i % 2) * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6)
    const wav = Math.sin(t * 3 + i * 1.7) * 14
    ctx.bezierCurveTo(
      Math.cos(a) * R * 1.3 - Math.sin(a) * wav,
      Math.sin(a) * R * 1.3 + Math.cos(a) * wav,
      Math.cos(a) * R * 1.8 + Math.sin(a) * wav,
      Math.sin(a) * R * 1.8 - Math.cos(a) * wav,
      Math.cos(a + 0.3) * R * 2.2,
      Math.sin(a + 0.3) * R * 2.2,
    )
    ctx.stroke()
  }
  // 빨판
  ctx.fillStyle = '#f0b8c0'
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    ctx.beginPath()
    ctx.arc(Math.cos(a) * R * 1.15, Math.sin(a) * R * 1.15, 2.2, 0, TAU)
    ctx.fill()
  }
  const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, 4, 0, 0, R * 1.1)
  g.addColorStop(0, '#e06a80')
  g.addColorStop(1, '#8a2a40')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(0, -R * 0.1, R * 0.95, R * 1.05, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,220,230,0.35)'
  for (const [sx, sy, sr] of [[-0.4, -0.5, 0.15], [0.3, -0.7, 0.1], [0.45, -0.2, 0.12]]) {
    ctx.beginPath()
    ctx.arc(R * sx, R * sy, R * sr, 0, TAU)
    ctx.fill()
  }
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#fff4c0'
    ctx.beginPath()
    ctx.ellipse(sx * R * 0.38, R * 0.25, R * 0.2, R * 0.24, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a0a10'
    ctx.fillRect(sx * R * 0.38 - R * 0.14, R * 0.22, R * 0.28, R * 0.08)
  }
  ctx.restore()
}

// 해적선: 검은 돛과 해골 깃발. 항복하면 흰 깃발
function drawPirate(ctx, m, w2s, t) {
  const p = w2s(m.x, m.y)
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(m.heading)
  const bob = Math.sin(t * 3 + m.id) * 1.2
  ctx.translate(0, bob)
  // 선체
  ctx.fillStyle = '#4a2e1a'
  ctx.strokeStyle = '#2a1a0e'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -30)
  ctx.quadraticCurveTo(15, -12, 13, 18)
  ctx.lineTo(-13, 18)
  ctx.quadraticCurveTo(-15, -12, 0, -30)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#6a4428'
  ctx.fillRect(-9, -14, 18, 26)
  // 대포 구멍
  ctx.fillStyle = '#111'
  for (const yy of [-6, 4]) {
    ctx.fillRect(-14, yy, 3, 4)
    ctx.fillRect(11, yy, 3, 4)
  }
  // 돛 (항복하면 흰 깃발)
  ctx.fillStyle = m.surrender ? '#f4f4f4' : '#1a1a1e'
  ctx.beginPath()
  ctx.moveTo(-17, -6)
  ctx.quadraticCurveTo(0, -2 + Math.sin(t * 4) * 2, 17, -6)
  ctx.lineTo(15, 6)
  ctx.quadraticCurveTo(0, 10, -15, 6)
  ctx.closePath()
  ctx.fill()
  if (!m.surrender) {
    // 해골
    ctx.fillStyle = '#eee'
    ctx.beginPath()
    ctx.arc(0, 1, 3.4, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a1a1e'
    ctx.fillRect(-1.6, 0, 1.2, 1.2)
    ctx.fillRect(0.4, 0, 1.2, 1.2)
  }
  ctx.fillStyle = '#3a2a1a'
  ctx.fillRect(-1, -20, 2, 24)
  ctx.restore()
}

export function drawMonsters(ctx, s, w2s, t, W, H) {
  for (const m of s.monsters) {
    const def = MONSTERS[m.kind]
    const p = w2s(m.x, m.y)
    if (p.x < -200 || p.x > W + 200 || p.y < -200 || p.y > H + 200) continue
    ctx.save()
    if (m.dead) {
      const a = Math.max(0, 1 - m.deadT / 1.2)
      ctx.globalAlpha = a
      ctx.translate(p.x, p.y)
      ctx.scale(1, 0.4 + a * 0.6)
      ctx.translate(-p.x, -p.y)
    } else if (m.hitT > 0 && Math.floor(t * 30) % 2) ctx.globalAlpha = 0.55
    // 그림자처럼 짙은 물빛
    ctx.fillStyle = 'rgba(0,20,40,0.25)'
    ctx.beginPath()
    ctx.ellipse(p.x, p.y + 6, def.radius * 1.6, def.radius * 0.9, 0, 0, TAU)
    ctx.fill()
    if (m.kind === 'kraken') drawKraken(ctx, m, w2s, t)
    else if (m.kind === 'pirate') drawPirate(ctx, m, w2s, t)
    else drawSerpent(ctx, m, w2s, t, m.kind === 'leviathan')
    ctx.restore()
    if (m.dead) continue
    // 작살에 맞아 느려짐
    if (m.slowT > 0) {
      ctx.strokeStyle = 'rgba(127,216,255,0.8)'
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(p.x, p.y, def.radius + 8, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
    }
    // 이름·체력: 쫓아오거나 다쳤을 때
    if (m.mode === 'chase' || m.hp < m.maxHp || def.boss) {
      const bw = def.boss ? 120 : 60
      const by = p.y - def.radius - (def.boss ? 30 : 22)
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.fillRect(p.x - bw / 2 - 1, by - 1, bw + 2, 8)
      ctx.fillStyle = def.boss ? '#ffb84d' : '#ff5c5c'
      ctx.fillRect(p.x - bw / 2, by, bw * (m.hp / m.maxHp), 6)
      ctx.font = `bold ${def.boss ? 14 : 12}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      outlined(ctx, m.surrender ? '🏳️ 항복 — 배를 대면 나포' : def.name, p.x, by - 5, def.boss ? '#ffd23f' : m.surrender ? '#bff' : '#fff', 3)
    }
    if (m.alertT > 0) {
      ctx.font = 'bold 24px sans-serif'
      ctx.textAlign = 'center'
      outlined(ctx, '!', p.x + def.radius, p.y - def.radius - 6 - (1.2 - m.alertT) * 10, '#ff5c5c', 4)
    }
  }
}

export function drawShots(ctx, s, w2s, t) {
  for (const sh of s.shots) {
    const p = w2s(sh.x, sh.y)
    if (sh.kind === 'harpoon') {
      const tg = s.monsters.find((m) => m.id === sh.targetId)
      const a = tg ? Math.atan2(tg.y - sh.y, tg.x - sh.x) : 0
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(a)
      ctx.strokeStyle = '#6a4a2a'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-18, 0)
      ctx.lineTo(6, 0)
      ctx.stroke()
      ctx.fillStyle = '#d8e8f0'
      ctx.beginPath()
      ctx.moveTo(12, 0)
      ctx.lineTo(4, -5)
      ctx.lineTo(4, 5)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
      // 밧줄
      ctx.strokeStyle = 'rgba(230,210,170,0.7)'
      ctx.lineWidth = 1
      const b = w2s(s.boat.x, s.boat.y)
      ctx.beginPath()
      ctx.moveTo(b.x, b.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    } else {
      ctx.fillStyle = 'rgba(80,80,80,0.35)'
      ctx.beginPath()
      ctx.arc(p.x + 3, p.y + 4, 5, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#222'
      ctx.beginPath()
      ctx.arc(p.x, p.y, 5, 0, TAU)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      ctx.beginPath()
      ctx.arc(p.x - 1.5, p.y - 1.5, 1.6, 0, TAU)
      ctx.fill()
    }
  }
  for (const e of s.eshots) {
    const p = w2s(e.x, e.y)
    if (e.kind === 'ball') {
      ctx.fillStyle = '#1a1a1a'
      ctx.beginPath()
      ctx.arc(p.x, p.y, 5, 0, TAU)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,120,60,0.6)'
      ctx.beginPath()
      ctx.arc(p.x - e.vx * 0.02, p.y - e.vy * 0.02, 3, 0, TAU)
      ctx.fill()
    } else if (e.kind === 'ink') {
      ctx.fillStyle = 'rgba(30,10,40,0.85)'
      for (let i = 0; i < 4; i++) {
        ctx.beginPath()
        ctx.arc(p.x + Math.sin(t * 9 + i * 2) * 5, p.y + Math.cos(t * 7 + i) * 5, 6 - i, 0, TAU)
        ctx.fill()
      }
    } else {
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 14)
      g.addColorStop(0, 'rgba(255,255,255,0.95)')
      g.addColorStop(1, 'rgba(120,190,255,0.2)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(p.x, p.y, 14, 0, TAU)
      ctx.fill()
    }
  }
}

export function drawCombatFx(ctx, s, w2s) {
  for (const f of s.cfx) {
    const k = f.t / f.dur
    const p = w2s(f.x, f.y)
    ctx.globalAlpha = Math.max(0, 1 - k)
    if (f.type === 'splash') {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, 8 + k * 30, 4 + k * 14, 0, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      for (let i = 0; i < 5; i++) {
        const a = i * 1.25
        ctx.beginPath()
        ctx.arc(p.x + Math.cos(a) * k * 26, p.y - Math.sin(k * Math.PI) * 18 + Math.sin(a) * k * 10, 2.5, 0, TAU)
        ctx.fill()
      }
    } else if (f.type === 'muzzle') {
      ctx.fillStyle = '#ffd27a'
      ctx.beginPath()
      ctx.arc(p.x, p.y, 7 * (1 - k) + 2, 0, TAU)
      ctx.fill()
      ctx.fillStyle = 'rgba(200,200,200,0.7)'
      ctx.beginPath()
      ctx.arc(p.x + k * 8, p.y - k * 10, 6 + k * 10, 0, TAU)
      ctx.fill()
    } else if (f.type === 'inksplat') {
      ctx.fillStyle = 'rgba(30,10,40,0.7)'
      for (let i = 0; i < 6; i++) {
        ctx.beginPath()
        ctx.arc(p.x + Math.cos(i) * (10 + k * 16), p.y + Math.sin(i * 1.3) * (8 + k * 12), 6, 0, TAU)
        ctx.fill()
      }
    } else if (f.type === 'pop') {
      ctx.font = 'bold 20px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      outlined(ctx, f.text, p.x, p.y - k * 30, f.color, 4)
    }
  }
  ctx.globalAlpha = 1
}

// 부스터를 켰을 때 배 뒤로 흰 물보라
export function drawBoostTrail(ctx, s, w2s, t) {
  if (!s.boosting) return
  const b = w2s(s.boat.x, s.boat.y)
  const bx = -Math.sin(s.boat.heading)
  const by = Math.cos(s.boat.heading)
  for (let i = 0; i < 10; i++) {
    const d = 18 + i * 7 + ((t * 120) % 7)
    const side = (i % 2 ? 1 : -1) * (4 + i * 1.2)
    ctx.globalAlpha = 0.7 - i * 0.06
    ctx.fillStyle = i < 3 ? '#ffe9a8' : '#ffffff'
    ctx.beginPath()
    ctx.arc(b.x + bx * d + Math.cos(s.boat.heading) * side, b.y + by * d + Math.sin(s.boat.heading) * side, 4 - i * 0.25, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

// 화면 아래 오른쪽: 포격·작살·부스터 버튼 (클릭/터치도 된다). 반환: 클릭 영역 목록
export function drawCombatHud(ctx, s, W, H, t) {
  const st = combatStats(s)
  const rects = []
  const btn = (x, y, w, h, icon, label, sub, ratio, color, id) => {
    ctx.fillStyle = 'rgba(6,16,32,0.72)'
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 12)
    ctx.fill()
    // 준비 게이지
    ctx.fillStyle = color
    ctx.globalAlpha = 0.35
    ctx.beginPath()
    ctx.roundRect(x, y + h * (1 - ratio), w, h * ratio, 12)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = ratio >= 1 ? color : 'rgba(255,255,255,0.25)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 12)
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '22px sans-serif'
    ctx.fillStyle = '#fff'
    ctx.fillText(icon, x + w / 2, y + 20)
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(label, x + w / 2, y + 42)
    ctx.font = '11px sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.fillText(sub, x + w / 2, y + 57)
    rects.push({ x, y, w, h, id })
  }
  const by = H - 82
  btn(W - 300, by, 90, 70, '💥', '포격', 'Space', 1 - s.cannonCd / st.reload, '#ffb84d', 'fire')
  btn(W - 202, by, 90, 70, '🔱', `작살 ×${s.harpoons}`, 'F', s.harpoons > 0 ? 1 - s.harpoonCd : 0, '#7fd8ff', 'harpoon')
  btn(W - 104, by, 90, 70, s.boosting ? '🔥' : '🚀', s.boosting ? '부스터!' : '부스터', 'Shift 누르기', s.boost, '#ff7a5a', 'boost')
  // 왼쪽 아래: 사냥 기록 + 위협 경고
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = 'bold 13px sans-serif'
  outlined(ctx, `⚔ 괴물 처치 ${s.kills} · 대포 ${st.dmg}피해 · 사거리 ${st.range}`, 14, H - 14, '#ffe9a8', 3)
  if (s.bounty) {
    const b = s.bounty
    const kind = { serpent: '바다뱀', kraken: '대왕문어', any: '아무 괴물' }[b.kind]
    outlined(ctx, b.got >= b.need ? '📜 퇴치 의뢰 달성! 의뢰인에게 보고하러 가자' : `📜 퇴치 의뢰: ${kind} ${b.got}/${b.need}`, 14, H - 34, b.got >= b.need ? '#7ee787' : '#9fd6ff', 3)
  }
  const th = nearestThreat(s)
  if (th) {
    const def = MONSTERS[th.monster.kind]
    const blink = 0.6 + Math.sin(t * 8) * 0.4
    ctx.font = 'bold 15px sans-serif'
    const inRange = th.dist - def.radius < st.range
    outlined(ctx, `⚠ ${josa(def.name, '이', '가')} 쫓아온다! ${Math.round(th.dist)}m — ${inRange ? 'Space로 포격!' : '사거리 밖 · Shift 부스터로 도망'}`, 14, 188, `rgba(255,110,110,${blink})`, 3)
    // 방향 화살표
    const a = Math.atan2(th.monster.y - s.boat.y, th.monster.x - s.boat.x)
    const cx = W / 2 + Math.cos(a) * 70
    const cy = H / 2 + Math.sin(a) * 70
    if (th.dist > 120) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(a)
      ctx.fillStyle = `rgba(255,90,90,${blink})`
      ctx.beginPath()
      ctx.moveTo(12, 0)
      ctx.lineTo(-6, -8)
      ctx.lineTo(-6, 8)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  }
  // 먹물: 시야 가장자리가 어두워지고 느려진다
  if (s.inkSlow > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75)
    g.addColorStop(0, 'rgba(20,5,30,0)')
    g.addColorStop(1, `rgba(20,5,30,${Math.min(0.75, s.inkSlow * 0.3)})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.font = 'bold 14px sans-serif'
    ctx.textAlign = 'center'
    outlined(ctx, '먹물을 뒤집어썼다! 잠시 느려진다', W / 2, H - 100, '#d8b8ff', 3)
  }
  void HARPOON
  return rects
}
