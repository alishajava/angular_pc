// 캐릭터·적 그리기 (횡스크롤: 발이 땅에 닿는 옆모습)
import { WEAPONS } from './data.js'

function glow(ctx, x, y, r, color, a = 0.4) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  ctx.globalAlpha = a
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill()
  ctx.globalAlpha = 1
}
export { glow }
export function star(ctx, x, y, R, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.57, rr = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) } ctx.closePath(); ctx.fill() }

const STYLE = {
  luna: { robe: '#5a3fb8', trim: '#ffe58a', hat: 'wizard', hair: '#2a2150' },
  kai: { robe: '#2a7f99', trim: '#bff0ff', hat: 'cap', hair: '#5a3a22' },
  mira: { robe: '#b8402a', trim: '#ffd0a0', hat: 'circlet', hair: '#8a2a1a' },
  silver: { robe: '#5a7aa8', trim: '#eaf6ff', hat: 'hood', hair: '#d8e8f8' },
  eli: { robe: '#46468c', trim: '#ffe86a', hat: 'wizard', hair: '#e8d46a' },
}

export function drawPlayer(ctx, game, t) {
  const p = game.p, c = game.ch
  const st = STYLE[game.charId] || STYLE.luna
  const f = p.dirx >= 0 ? 1 : -1
  const air = !p.onGround
  const walk = p.moving && !air ? Math.sin(t * 15) : 0
  const flash = p.hitFlash > 0
  ctx.save()
  // 그림자 (땅 위)
  const h = Math.max(0, -p.y - 14)
  ctx.fillStyle = `rgba(0,0,0,${0.35 * Math.max(0.2, 1 - h / 260)})`
  ctx.beginPath(); ctx.ellipse(p.x, 8 + 0, 15 * Math.max(0.4, 1 - h / 300), 4, 0, 0, 6.283); ctx.fill()
  ctx.translate(p.x, p.y)
  if (p.invuln > 0 && Math.floor(t * 20) % 2 === 0) ctx.globalAlpha = 0.5
  glow(ctx, 0, -4, 46, c.color, 0.28)
  if (!p.moving && !air) ctx.translate(0, Math.sin(t * 3) * 0.8)
  const X = (x) => x * f
  const col = (x) => (flash ? '#fff' : x)
  // 망토
  const sway = p.moving ? Math.sin(t * 12) * 3 : Math.sin(t * 3) * 1.5
  ctx.fillStyle = col(st.robe)
  ctx.beginPath(); ctx.moveTo(X(-4), -10); ctx.quadraticCurveTo(X(-18 - (air ? p.vy * 0.01 : 0) - sway), 0, X(-14 - sway), 12); ctx.lineTo(X(-3), 10); ctx.closePath(); ctx.fill()
  // 다리
  ctx.strokeStyle = col('#2a2030'); ctx.lineWidth = 4.5; ctx.lineCap = 'round'
  const l1 = air ? 4 : walk * 7, l2 = air ? -5 : -walk * 7
  ctx.beginPath(); ctx.moveTo(X(-1), 6); ctx.lineTo(X(l1), 12); ctx.moveTo(X(1), 6); ctx.lineTo(X(l2 + 1), 12); ctx.stroke()
  ctx.fillStyle = col('#3a2418'); ctx.fillRect(X(l1) - 3, 11, 6, 3); ctx.fillRect(X(l2 + 1) - 3, 11, 6, 3)
  // 로브
  ctx.fillStyle = col(st.robe)
  ctx.beginPath(); ctx.moveTo(X(-6), -10); ctx.lineTo(X(6), -10); ctx.lineTo(X(9), 9); ctx.lineTo(X(-9), 9); ctx.closePath(); ctx.fill()
  ctx.fillStyle = col(st.trim); ctx.fillRect(-9, 4, 18, 2); ctx.fillRect(-6, -2, 12, 2)
  // 지팡이를 든 팔
  ctx.strokeStyle = col('#f0d0b0'); ctx.lineWidth = 3.5
  ctx.beginPath(); ctx.moveTo(X(2), -7); ctx.lineTo(X(10), -2); ctx.stroke()
  ctx.strokeStyle = col('#6a4a2a'); ctx.lineWidth = 2.5
  ctx.beginPath(); ctx.moveTo(X(10), 12); ctx.lineTo(X(10), -22); ctx.stroke()
  glow(ctx, X(10), -24, 14, c.color, 0.7)
  ctx.fillStyle = col(c.color); ctx.beginPath(); ctx.arc(X(10), -24, 3.8, 0, 6.283); ctx.fill()
  // 머리
  ctx.fillStyle = col('#f2d4b4'); ctx.beginPath(); ctx.arc(X(1), -16, 7.2, 0, 6.283); ctx.fill()
  ctx.fillStyle = col(st.hair)
  ctx.beginPath(); ctx.arc(X(-1), -17, 7.4, Math.PI * 0.55, Math.PI * 1.7, f < 0); ctx.fill()
  ctx.fillStyle = '#1a1a22'; ctx.beginPath(); ctx.arc(X(4.2), -16, 1.3, 0, 6.283); ctx.fill()
  // 모자
  ctx.fillStyle = col(st.robe)
  if (st.hat === 'wizard') {
    ctx.beginPath(); ctx.ellipse(X(1), -21, 11, 3, 0, 0, 6.283); ctx.fill()
    ctx.beginPath(); ctx.moveTo(X(-5), -22); ctx.quadraticCurveTo(X(-3), -34, X(-9 - sway * 0.5), -40); ctx.quadraticCurveTo(X(5), -34, X(7), -22); ctx.closePath(); ctx.fill()
    ctx.fillStyle = col(st.trim); ctx.fillRect(X(-5) - (f < 0 ? 12 : 0), -24, 12, 2.5)
    ctx.fillStyle = '#fff4b0'; star(ctx, X(0), -30, 3.2, 1.4)
  } else if (st.hat === 'cap') {
    ctx.beginPath(); ctx.arc(X(1), -20, 7.5, Math.PI, 0); ctx.fill()
    ctx.fillStyle = col(st.trim); ctx.beginPath(); ctx.moveTo(X(-2), -26); ctx.quadraticCurveTo(X(-10), -34, X(-14), -26); ctx.quadraticCurveTo(X(-8), -28, X(-2), -24); ctx.fill()
  } else if (st.hat === 'circlet') {
    ctx.strokeStyle = col(st.trim); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(1), -17, 7.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke()
    ctx.fillStyle = '#ff6a3a'; ctx.beginPath(); ctx.arc(X(1), -24.5, 2.2, 0, 6.283); ctx.fill()
  } else {
    ctx.beginPath(); ctx.moveTo(X(-8), -12); ctx.quadraticCurveTo(X(-9), -28, X(1), -27); ctx.quadraticCurveTo(X(9), -26, X(7), -17); ctx.quadraticCurveTo(X(4), -22, X(-1), -18); ctx.closePath(); ctx.fill()
  }
  ctx.restore()
}

export function drawEnemy(ctx, game, e, t) {
  const r = e.r
  const flash = e.flash > 0
  const col = flash ? '#ffffff' : e.color
  const dark = flash ? '#ffffff' : 'rgba(0,0,0,0.35)'
  const face = Math.sign(game.p.x - e.x) || 1
  const gy = e.fly ? -e.y : r // 땅까지의 거리 (그림자 위치)
  // 그림자
  ctx.fillStyle = `rgba(0,0,0,${e.fly ? Math.max(0.08, 0.32 - gy / 900) : 0.32})`
  ctx.beginPath(); ctx.ellipse(e.x, e.y + gy - (e.fly ? 0 : 0), r * (e.fly ? 0.7 : 0.95), 4, 0, 0, 6.283); ctx.fill()
  ctx.save()
  ctx.translate(e.x, e.y)
  if (e.elite) glow(ctx, 0, 0, r * 2.2, '#ffd23f', 0.5)
  const eye = (x, y, s = 2.2, c = '#fff') => { ctx.fillStyle = flash ? '#888' : c; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.283); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + face * s * 0.3, y, s * 0.5, 0, 6.283); ctx.fill() }
  ctx.fillStyle = col
  ctx.strokeStyle = dark
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  const stride = Math.sin(t * 7 + e.ph)
  switch (e.shape) {
    case 'bat': {
      const w = Math.sin(t * 18 + e.ph)
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.55, r * 0.7, 0, 0, 6.283); ctx.fill()
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.3, -r * 0.1); ctx.quadraticCurveTo(s * r * 1.5, -r * (0.9 + w * 0.7), s * r * 1.8, r * 0.1 - w * r * 0.2); ctx.quadraticCurveTo(s * r * 1.0, r * 0.15, s * r * 0.3, r * 0.5); ctx.fill() }
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.5); ctx.lineTo(-r * 0.25, -r * 1.0); ctx.lineTo(-r * 0.05, -r * 0.55); ctx.moveTo(r * 0.4, -r * 0.5); ctx.lineTo(r * 0.25, -r * 1.0); ctx.lineTo(r * 0.05, -r * 0.55); ctx.fill()
      eye(-r * 0.2, -r * 0.1, 1.8, '#ff6a6a'); eye(r * 0.2, -r * 0.1, 1.8, '#ff6a6a')
      break
    }
    case 'blob': {
      const hop = Math.abs(Math.sin(t * 4 + e.ph))
      const sq = 1 + (1 - hop) * 0.12
      ctx.translate(0, -hop * 7)
      ctx.beginPath(); ctx.moveTo(-r * 1.05 * sq, r); ctx.bezierCurveTo(-r * 1.15 * sq, -r * 0.5, -r * 0.5, -r * 1.0, 0, -r * 0.95); ctx.bezierCurveTo(r * 0.5, -r * 1.0, r * 1.15 * sq, -r * 0.5, r * 1.05 * sq, r); ctx.closePath(); ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.25, r * 0.14, -0.5, 0, 6.283); ctx.fill()
      eye(face * r * 0.15 - r * 0.25, -r * 0.1, 2.5); eye(face * r * 0.15 + r * 0.3, -r * 0.1, 2.5)
      break
    }
    case 'skeleton': {
      ctx.strokeStyle = col; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(0, r * 0.2); ctx.lineTo(stride * 6, r); ctx.moveTo(0, r * 0.2); ctx.lineTo(-stride * 6, r); ctx.stroke()
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-r * 0.5, -r * 0.5, r, r * 0.8, 4); ctx.fill()
      ctx.strokeStyle = flash ? '#888' : '#6a5a40'; ctx.lineWidth = 1.5
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.3 + i * r * 0.22); ctx.lineTo(r * 0.45, -r * 0.3 + i * r * 0.22); ctx.stroke() }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(face * 2, -r * 0.85, r * 0.45, 0, 6.283); ctx.fill()
      ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(face * 6, -r * 0.9, 3, 0, 6.283); ctx.arc(face * -1, -r * 0.9, 2.4, 0, 6.283); ctx.fill()
      // 녹슨 검
      ctx.save(); ctx.translate(face * r * 0.7, -r * 0.1); ctx.rotate(face * (-0.9 + stride * 0.25))
      ctx.fillStyle = flash ? '#fff' : '#9aa0aa'; ctx.fillRect(-2, -r * 1.4, 4, r * 1.2); ctx.fillStyle = '#5a4020'; ctx.fillRect(-5, -r * 0.2, 10, 3)
      ctx.restore()
      break
    }
    case 'wolf': {
      ctx.save(); ctx.scale(face, 1)
      const run = Math.sin(t * 14 + e.ph) * 4
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.1, r * 0.62, 0, 0, 6.283); ctx.fill()
      ctx.beginPath(); ctx.moveTo(r * 0.7, -r * 0.5); ctx.lineTo(r * 1.55, -r * 0.05); ctx.lineTo(r * 0.8, r * 0.3); ctx.fill()
      ctx.beginPath(); ctx.moveTo(r * 0.75, -r * 0.5); ctx.lineTo(r * 0.95, -r * 1.0); ctx.lineTo(r * 1.1, -r * 0.4); ctx.fill()
      ctx.beginPath(); ctx.moveTo(-r, -r * 0.1); ctx.quadraticCurveTo(-r * 1.6, -r * 0.7 + run * 0.4, -r * 1.7, -r * 0.2); ctx.lineTo(-r * 0.9, r * 0.1); ctx.fill()
      ctx.strokeStyle = col; ctx.lineWidth = 3.5
      ctx.beginPath(); ctx.moveTo(r * 0.6, r * 0.3); ctx.lineTo(r * 0.8 + run, r * 0.95); ctx.moveTo(-r * 0.6, r * 0.3); ctx.lineTo(-r * 0.8 - run, r * 0.95); ctx.moveTo(r * 0.2, r * 0.4); ctx.lineTo(r * 0.1 - run, r * 0.95); ctx.moveTo(-r * 0.2, r * 0.4); ctx.lineTo(-r * 0.1 + run, r * 0.95); ctx.stroke()
      ctx.fillStyle = flash ? '#fff' : '#e8e8f0'
      for (let i = 0; i < 5; i++) { const sx = -r * 0.8 + i * r * 0.4; ctx.beginPath(); ctx.moveTo(sx - 4, -r * 0.5); ctx.lineTo(sx, -r * 1.0 - (i % 2) * 3); ctx.lineTo(sx + 4, -r * 0.5); ctx.fill() }
      ctx.fillStyle = '#ffeb66'; ctx.beginPath(); ctx.arc(r * 1.0, -r * 0.2, 2.2, 0, 6.283); ctx.fill()
      ctx.restore()
      if (e.dashT > 0) { ctx.strokeStyle = 'rgba(255,120,120,0.6)'; ctx.lineWidth = 2; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-e.dvx * r * 1.8, i * 6); ctx.lineTo(-e.dvx * r * 4.2, i * 6); ctx.stroke() } }
      break
    }
    case 'wisp': {
      const fl = Math.sin(t * 9 + e.ph)
      glow(ctx, 0, 0, r * 2.2, col, 0.55)
      ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.5); ctx.quadraticCurveTo(-r * 0.9, -r * 0.3, 0, -r * (1.5 + fl * 0.15)); ctx.quadraticCurveTo(r * 0.9, -r * 0.3, r * 0.6, r * 0.5); ctx.quadraticCurveTo(0, r * 0.95, -r * 0.6, r * 0.5); ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 0.3, r * 0.5, 0, 0, 6.283); ctx.fill()
      eye(-r * 0.22 + face, 0, 2); eye(r * 0.22 + face, 0, 2)
      break
    }
    case 'brute': {
      // 오우거
      ctx.strokeStyle = col; ctx.lineWidth = 8
      ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.4); ctx.lineTo(-r * 0.3 + stride * 5, r); ctx.moveTo(r * 0.3, r * 0.4); ctx.lineTo(r * 0.3 - stride * 5, r); ctx.stroke()
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-r * 0.75, -r * 0.7, r * 1.5, r * 1.2, r * 0.4); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#5a4636'; ctx.fillRect(-r * 0.75, r * 0.05, r * 1.5, r * 0.2)
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(face * r * 0.15, -r * 0.95, r * 0.42, 0, 6.283); ctx.fill()
      ctx.fillStyle = '#e8e0c8'; ctx.beginPath(); ctx.moveTo(face * r * 0.4, -r * 0.7); ctx.lineTo(face * r * 0.55, -r * 0.4); ctx.lineTo(face * r * 0.25, -r * 0.62); ctx.fill()
      eye(face * r * 0.3, -r * 1.0, 2.6, '#ffe86a')
      ctx.save(); ctx.translate(face * r * 0.8, -r * 0.2); ctx.rotate(face * (-0.6 + stride * 0.3))
      ctx.fillStyle = flash ? '#fff' : '#6a4a2a'; ctx.beginPath(); ctx.roundRect(-3, -r * 1.2, 6, r * 1.3, 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, -r * 1.3, r * 0.3, r * 0.4, 0, 0, 6.283); ctx.fill()
      ctx.restore()
      break
    }
    case 'boss1': {
      // 타락한 기사왕
      const rage = e.hp / e.maxHp < 0.5
      glow(ctx, 0, 0, r * 2.4, rage ? '#ff3a4a' : e.color, 0.45)
      const sway = Math.sin(t * 3) * 4
      ctx.fillStyle = flash ? '#fff' : '#3a1f58'
      ctx.beginPath(); ctx.moveTo(-face * r * 0.3, -r * 0.7); ctx.quadraticCurveTo(-face * r * 1.4, 0, -face * (r * 1.3 + sway), r); ctx.lineTo(-face * r * 0.2, r * 0.8); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = flash ? '#fff' : '#2a2a3a'; ctx.lineWidth = 11
      ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.4); ctx.lineTo(-r * 0.3 + stride * 8, r); ctx.moveTo(r * 0.3, r * 0.4); ctx.lineTo(r * 0.3 - stride * 8, r); ctx.stroke()
      ctx.fillStyle = flash ? '#fff' : '#4a4a62'; ctx.beginPath(); ctx.roundRect(-r * 0.6, -r * 0.8, r * 1.2, r * 1.3, 8); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#6a6a88'; ctx.fillRect(-r * 0.6, -r * 0.1, r * 1.2, 6)
      ctx.fillStyle = flash ? '#fff' : '#555570'; ctx.beginPath(); ctx.arc(face * r * 0.05, -r * 1.05, r * 0.4, 0, 6.283); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#d8d0b0'; ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 1.3); ctx.lineTo(-r * 0.5, -r * 1.85); ctx.lineTo(-r * 0.1, -r * 1.4); ctx.moveTo(r * 0.3, -r * 1.3); ctx.lineTo(r * 0.5, -r * 1.85); ctx.lineTo(r * 0.1, -r * 1.4); ctx.fill()
      ctx.fillStyle = rage ? '#ff3a3a' : '#ff9a3a'; ctx.fillRect(face * r * 0.05, -r * 1.12, r * 0.32, 5)
      ctx.save(); ctx.translate(face * r * 0.7, -r * 0.3); ctx.rotate(face * (-0.5 + (e.telegraph > 0 ? -0.9 : stride * 0.15)))
      ctx.fillStyle = flash ? '#fff' : '#c8d0e0'; ctx.fillRect(-4, -r * 1.9, 8, r * 1.8); ctx.beginPath(); ctx.moveTo(-4, -r * 1.9); ctx.lineTo(0, -r * 2.1); ctx.lineTo(4, -r * 1.9); ctx.fill()
      ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-12, -r * 0.15, 24, 6)
      ctx.restore()
      break
    }
    case 'boss2': {
      // 별을 삼킨 용
      glow(ctx, 0, 0, r * 2.6, e.color, 0.45)
      ctx.save(); ctx.scale(face, 1)
      const fl = Math.sin(t * 5)
      ctx.fillStyle = flash ? '#fff' : '#a83458'
      ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.quadraticCurveTo(-r * 1.8, r * 0.3 + fl * 6, -r * 2.5, -r * 0.2 + fl * 10); ctx.quadraticCurveTo(-r * 1.6, -r * 0.1, -r * 0.7, -r * 0.5); ctx.fill()
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.05, r * 0.6, -0.1, 0, 6.283); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#e8b0a0'; ctx.beginPath(); ctx.ellipse(r * 0.1, r * 0.25, r * 0.8, r * 0.28, 0, 0, 6.283); ctx.fill()
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.3); ctx.quadraticCurveTo(r * 1.1, -r * 0.9, r * 1.45, -r * 0.75); ctx.lineTo(r * 1.5, -r * 0.35); ctx.quadraticCurveTo(r * 1.0, -r * 0.2, r * 0.7, r * 0.1); ctx.fill()
      ctx.beginPath(); ctx.moveTo(r * 1.45, -r * 0.5); ctx.lineTo(r * 1.95, -r * 0.45); ctx.lineTo(r * 1.5, -r * 0.3); ctx.fill()
      ctx.fillStyle = '#ffe8c0'; ctx.beginPath(); ctx.moveTo(r * 1.4, -r * 0.35); ctx.lineTo(r * 1.55, -r * 0.15); ctx.lineTo(r * 1.65, -r * 0.35); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#ffd23f'; ctx.beginPath(); ctx.arc(r * 1.2, -r * 0.6, 3.5, 0, 6.283); ctx.fill()
      ctx.fillStyle = flash ? '#fff' : '#d8c8a8'; ctx.beginPath(); ctx.moveTo(r * 1.0, -r * 0.8); ctx.lineTo(r * 0.8, -r * 1.3); ctx.lineTo(r * 1.15, -r * 0.85); ctx.fill()
      // 날개
      ctx.fillStyle = flash ? '#fff' : '#7a2a4a'
      ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.4); ctx.quadraticCurveTo(-r * 0.9, -r * (1.6 + fl * 0.5), -r * 1.7, -r * (1.1 + fl * 0.6)); ctx.quadraticCurveTo(-r * 1.3, -r * 0.7, -r * 1.2, -r * 0.5); ctx.quadraticCurveTo(-r * 0.9, -r * 0.6, -r * 0.8, -r * 0.35); ctx.quadraticCurveTo(-r * 0.5, -r * 0.5, -r * 0.2, -r * 0.4); ctx.fill()
      ctx.restore()
      break
    }
    case 'boss3': {
      const pulse = 1 + Math.sin(t * 3) * 0.05
      glow(ctx, 0, 0, r * 2.6, '#ffb84a', 0.35)
      ctx.strokeStyle = flash ? '#fff' : '#ffd86a'; ctx.lineWidth = 3
      for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283 + t * 0.4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1); ctx.lineTo(Math.cos(a) * r * (1.5 + (i % 2) * 0.4) * pulse, Math.sin(a) * r * (1.5 + (i % 2) * 0.4) * pulse); ctx.stroke() }
      ctx.fillStyle = flash ? '#fff' : '#0a0a14'; ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, 6.283); ctx.fill()
      ctx.strokeStyle = flash ? '#fff' : '#ffe58a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, 6.283); ctx.stroke()
      ctx.fillStyle = flash ? '#888' : '#ff4a4a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.4, r * 0.18, 0, 0, 6.283); ctx.fill()
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(face * 4, -r * 0.1, r * 0.1, 0, 6.283); ctx.fill()
      break
    }
    default: ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill()
  }
  ctx.restore()
  // 보스 돌진 예고선
  if (e.boss && e.telegraph > 0) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,60,60,0.7)'; ctx.lineWidth = 6; ctx.setLineDash([12, 8])
    let tx, ty
    if (e.fly) { const dx = game.p.x - e.x, dy = game.p.y - e.y, l = Math.hypot(dx, dy) || 1; tx = (dx / l) * 460; ty = (dy / l) * 460 } else { tx = (game.p.x >= e.x ? 1 : -1) * 460; ty = 0 }
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + tx, e.y + ty); ctx.stroke(); ctx.restore()
  }
  if (e.elite && !e.boss) { const w = r * 2; ctx.fillStyle = '#000a'; ctx.fillRect(e.x - w / 2, e.y - r * 1.6, w, 4); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(e.x - w / 2, e.y - r * 1.6, w * Math.max(0, e.hp / e.maxHp), 4); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, r * 1.2, 0, 6.283); ctx.stroke() }
}
export { WEAPONS }
