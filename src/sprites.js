// Small procedural "paper doll" character art, built from canvas shapes
// instead of image files. Each draw*() call is centered on (x, y).

function block(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

function darken(hex, f) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * f)
  const g = Math.round(((n >> 8) & 255) * f)
  const b = Math.round((n & 255) * f)
  return `rgb(${r},${g},${b})`
}

// `swing` is a small px offset (typically from a caller-computed sine wave)
// that alternates the legs and arms to fake a walk/idle-sway cycle. The
// upper body also bobs with |swing| so the motion reads clearly even at
// small amplitudes, instead of being limited to a couple of tiny blocks.
// Face details (eyes with highlights, brows, nose, mouth, ears, blush) and
// soft shading are drawn at this tiny scale so characters read as people
// rather than blobs; `mood` swaps the mouth, `eye` sets the iris colour.
function humanoid(ctx, x, y, { skin, hair, outfit, boots, pants = '#3a3f55', eye = '#2b2430', mood = 'smile', swing = 0 }) {
  ctx.save()
  ctx.translate(x, y)

  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath()
  ctx.ellipse(0, 15, 9, 3, 0, 0, Math.PI * 2)
  ctx.fill()

  // legs: trousers + boots
  ctx.fillStyle = pants
  block(ctx, -7, 2 + swing * 0.5, 5, 7, 2)
  block(ctx, 2, 2 - swing * 0.5, 5, 7, 2)
  ctx.fillStyle = boots
  block(ctx, -8, 8 + swing, 6, 6, 2)
  block(ctx, 2, 8 - swing, 6, 6, 2)

  ctx.save()
  ctx.translate(0, -Math.abs(swing) * 0.5)

  // arms: sleeve + hand
  ctx.fillStyle = outfit
  block(ctx, -12, -4 - swing, 4, 8, 2)
  block(ctx, 8, -4 + swing, 4, 8, 2)
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.arc(-10, 5 - swing, 2.2, 0, Math.PI * 2)
  ctx.arc(10, 5 + swing, 2.2, 0, Math.PI * 2)
  ctx.fill()

  // torso with a darker lower edge and a collar notch
  ctx.fillStyle = outfit
  block(ctx, -9, -5, 18, 13, 4)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  block(ctx, -9, 4, 18, 4, 3)
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  block(ctx, -7, -4, 6, 4, 2)
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.moveTo(-3, -5)
  ctx.lineTo(0, -1)
  ctx.lineTo(3, -5)
  ctx.closePath()
  ctx.fill()

  // ears
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.arc(-8, -11, 1.8, 0, Math.PI * 2)
  ctx.arc(8, -11, 1.8, 0, Math.PI * 2)
  ctx.fill()

  // head (soft outline so it pops against the grass)
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.arc(0, -12, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(60,30,20,0.35)'
  ctx.lineWidth = 0.8
  ctx.stroke()

  // hair: cap + fringe + side locks + shine
  ctx.fillStyle = hair
  ctx.beginPath()
  ctx.arc(0, -14.5, 8.4, Math.PI, 0)
  ctx.lineTo(7.6, -12)
  ctx.lineTo(5, -14)
  ctx.lineTo(2.5, -12.2)
  ctx.lineTo(0, -14.4)
  ctx.lineTo(-2.5, -12.2)
  ctx.lineTo(-5, -14)
  ctx.lineTo(-7.6, -12)
  ctx.closePath()
  ctx.fill()
  ctx.fillRect(-8.4, -15, 1.8, 6)
  ctx.fillRect(6.6, -15, 1.8, 6)
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(0, -14.5, 6.4, Math.PI * 1.15, Math.PI * 1.45)
  ctx.stroke()

  // eyes: white, iris, highlight
  for (const sx of [-1, 1]) {
    const ex = sx * 3.2
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(ex, -10.6, 2, 2.4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = eye
    ctx.beginPath()
    ctx.ellipse(ex, -10.4, 1.25, 1.8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(ex + 0.1, -11.4, 0.9, 0.9)
    ctx.strokeStyle = 'rgba(30,20,20,0.8)'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(ex - 2, -12.9 + (sx > 0 ? 0.2 : 0))
    ctx.lineTo(ex + 2, -12.9 + (sx > 0 ? 0 : 0.2))
    ctx.stroke()
  }

  // cheeks, nose, mouth
  ctx.fillStyle = 'rgba(255,120,120,0.32)'
  ctx.beginPath()
  ctx.ellipse(-5.2, -8, 1.7, 1.1, 0, 0, Math.PI * 2)
  ctx.ellipse(5.2, -8, 1.7, 1.1, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(150,80,60,0.55)'
  ctx.fillRect(-0.4, -9, 0.9, 1.3)
  ctx.strokeStyle = '#8a3b3b'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  if (mood === 'flat') {
    ctx.moveTo(-1.6, -6.4)
    ctx.lineTo(1.6, -6.4)
  } else {
    ctx.arc(0, -7.4, 2, 0.2 * Math.PI, 0.8 * Math.PI)
  }
  ctx.stroke()

  ctx.restore()
  ctx.restore()
}

export function drawHero(ctx, x, y, facing = 'down', swing = 0) {
  ctx.save()
  ctx.translate(x, y)
  if (facing === 'left') ctx.scale(-1, 1)
  humanoid(ctx, 0, 0, { skin: '#f2c79b', hair: '#5a3e1b', outfit: '#3f7fd1', boots: '#2b2440', eye: '#2f5fa0', swing })
  // spiky tuft + headband
  ctx.save()
  ctx.translate(0, -Math.abs(swing) * 0.5)
  ctx.fillStyle = '#5a3e1b'
  for (const [tx, tw] of [[-4, 3], [0, 4], [4, 3]]) {
    ctx.beginPath()
    ctx.moveTo(tx - tw / 2, -21)
    ctx.lineTo(tx, -26 + (tx === 0 ? -1 : 0))
    ctx.lineTo(tx + tw / 2, -21)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = '#e04a4a'
  ctx.fillRect(-8.4, -17.2, 16.8, 2)
  ctx.fillRect(7.6, -17, 4, 1.4)
  ctx.restore()
  // belt
  ctx.fillStyle = '#5a3e1b'
  ctx.fillRect(-9, 4, 18, 3)
  // tiny sword at the hip
  ctx.fillStyle = '#c9ccd6'
  ctx.fillRect(9, -2, 2, 10)
  ctx.fillStyle = '#8a6a2e'
  ctx.fillRect(7, 6, 6, 2)
  ctx.restore()
}

// 루미에: 허리까지 오는 푸른 긴 머리, 흰 블라우스에 푸른 드레스를 입은 노래하는 소녀.
export function drawHeroine(ctx, x, y, facing = 'down', swing = 0) {
  const HAIR = '#4a86e0'
  const HAIR_DARK = '#2f5fb8'
  const sway = Math.sin(swing * 0.6) * 1.2
  ctx.save()
  ctx.translate(x, y)
  if (facing === 'left') ctx.scale(-1, 1)
  const bob = -Math.abs(swing) * 0.5
  // 등 뒤로 늘어진 긴 머리 (허리 아래까지, 걸을 때 살랑인다)
  if (facing !== 'up') {
    ctx.save()
    ctx.translate(0, bob)
    ctx.fillStyle = HAIR_DARK
    ctx.beginPath()
    ctx.moveTo(-8.6, -17)
    ctx.quadraticCurveTo(-13.5, -4, -11.5 + sway, 8)
    ctx.quadraticCurveTo(-6, 12.5, 0, 11 + sway * 0.4)
    ctx.quadraticCurveTo(6, 12.5, 11.5 + sway, 8)
    ctx.quadraticCurveTo(13.5, -4, 8.6, -17)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  humanoid(ctx, 0, 0, { skin: '#f7d6b8', hair: HAIR, outfit: '#f4f7ff', boots: '#3d64b0', pants: '#eef2ff', eye: '#3168c8', swing })
  ctx.save()
  ctx.translate(0, bob)
  // 푸른 드레스 치마 + 흰 단
  ctx.fillStyle = '#4f86dc'
  ctx.beginPath()
  ctx.moveTo(-8.5, 2)
  ctx.lineTo(8.5, 2)
  ctx.lineTo(11.5, 11)
  ctx.quadraticCurveTo(0, 13.5, -11.5, 11)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.beginPath()
  ctx.moveTo(-3, 2)
  ctx.lineTo(0, 2)
  ctx.lineTo(-1, 12)
  ctx.lineTo(-5, 11.6)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f4f7ff'
  ctx.beginPath()
  ctx.moveTo(-11.5, 11)
  ctx.quadraticCurveTo(0, 13.5, 11.5, 11)
  ctx.lineTo(11.2, 12.4)
  ctx.quadraticCurveTo(0, 15, -11.2, 12.4)
  ctx.closePath()
  ctx.fill()
  // 허리 리본
  ctx.fillStyle = '#2d55a6'
  ctx.fillRect(-9, 1, 18, 2.2)
  ctx.beginPath()
  ctx.moveTo(-1, 2)
  ctx.lineTo(-5, 6)
  ctx.lineTo(-2.5, 6.5)
  ctx.closePath()
  ctx.fill()
  // 가슴의 작은 펜던트
  ctx.fillStyle = '#ffd166'
  ctx.beginPath()
  ctx.arc(0, -2, 1.3, 0, Math.PI * 2)
  ctx.fill()
  if (facing !== 'up') {
    // 얼굴 양옆으로 길게 내려오는 앞머리
    ctx.fillStyle = HAIR
    ctx.beginPath()
    ctx.moveTo(-9.2, -16)
    ctx.quadraticCurveTo(-10.5, -6, -8.5 + sway * 0.5, 1)
    ctx.lineTo(-6.4, 0)
    ctx.quadraticCurveTo(-7.6, -8, -6.6, -14)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(9.2, -16)
    ctx.quadraticCurveTo(10.5, -6, 8.5 + sway * 0.5, 1)
    ctx.lineTo(6.4, 0)
    ctx.quadraticCurveTo(7.6, -8, 6.6, -14)
    ctx.closePath()
    ctx.fill()
  }
  if (facing === 'up') {
    // 뒷모습: 머리 전체를 덮고 허리까지 내려오는 긴 머리
    ctx.fillStyle = HAIR
    ctx.beginPath()
    ctx.arc(0, -13, 8.6, Math.PI, 0)
    ctx.quadraticCurveTo(12, -2, 10.5 + sway, 9)
    ctx.quadraticCurveTo(0, 12.5 + sway * 0.4, -10.5 + sway, 9)
    ctx.quadraticCurveTo(-12, -2, -8.6, -13)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = HAIR_DARK
    ctx.lineWidth = 0.8
    for (const hx of [-4, 0, 4]) {
      ctx.beginPath()
      ctx.moveTo(hx, -18)
      ctx.quadraticCurveTo(hx * 1.4, -4, hx * 1.6 + sway, 9)
      ctx.stroke()
    }
  }
  // 정수리를 가로지르는 흰 머리띠 + 작은 금빛 장식
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(0, -13.6, 7.4, Math.PI * 1.12, Math.PI * 1.88)
  ctx.stroke()
  ctx.fillStyle = '#ffd166'
  ctx.beginPath()
  ctx.arc(-5.2, -19.2, 1.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.restore()
}

// 세라: 붉은 포니테일의 창술사. 가벼운 은빛 갑옷, 붉은 튜닉, 긴 창.
export function drawSera(ctx, x, y, facing = 'down', swing = 0) {
  const HAIR = '#c23b32'
  ctx.save()
  ctx.translate(x, y)
  if (facing === 'left') ctx.scale(-1, 1)
  const bob = -Math.abs(swing) * 0.5
  const up = facing === 'up'
  // 창 (몸 뒤쪽 손에 세워 든다)
  const drawSpear = () => {
    ctx.save()
    ctx.translate(11, bob)
    ctx.rotate(0.12)
    ctx.fillStyle = '#7a5530'
    ctx.fillRect(-1, -30, 2.2, 44)
    ctx.fillStyle = '#d9dee8'
    ctx.beginPath()
    ctx.moveTo(0.1, -40)
    ctx.lineTo(3, -31)
    ctx.lineTo(0.1, -29)
    ctx.lineTo(-2.8, -31)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#e05050'
    ctx.fillRect(-1.8, -29.5, 4, 2)
    ctx.restore()
  }
  // 포니테일 (뒤쪽)
  const drawTail = () => {
    ctx.save()
    ctx.translate(0, bob)
    ctx.fillStyle = '#9e2c25'
    ctx.beginPath()
    ctx.moveTo(-3, -19)
    ctx.quadraticCurveTo(-12 + swing * 0.4, -16, -11 + swing * 0.6, -3)
    ctx.quadraticCurveTo(-8, -9, -2, -15)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  if (!up) drawTail()
  humanoid(ctx, 0, 0, { skin: '#f0c49a', hair: HAIR, outfit: '#b8323e', boots: '#4a3326', pants: '#3a2e3a', eye: '#7a3a2a', swing })
  ctx.save()
  ctx.translate(0, bob)
  // 은빛 가슴받이 + 어깨 보호대
  ctx.fillStyle = '#c9d0dc'
  block(ctx, -7, -4.5, 14, 7, 3)
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  block(ctx, -5, -4, 4, 2, 1)
  ctx.fillStyle = '#aab3c4'
  ctx.beginPath()
  ctx.ellipse(-10, -4.5, 3.4, 2.4, 0, 0, Math.PI * 2)
  ctx.ellipse(10, -4.5, 3.4, 2.4, 0, 0, Math.PI * 2)
  ctx.fill()
  // 가죽 벨트
  ctx.fillStyle = '#5a3a22'
  ctx.fillRect(-9, 4, 18, 2.4)
  ctx.fillStyle = '#e0b24a'
  ctx.fillRect(-1.2, 3.8, 2.4, 2.8)
  if (!up) {
    // 이마 옆으로 흘러내린 앞머리 + 머리끈
    ctx.fillStyle = HAIR
    block(ctx, -8.8, -15, 2.4, 8, 1.2)
    ctx.fillStyle = '#f0e6c8'
    ctx.fillRect(-4, -21.4, 3, 2)
  } else {
    drawTail()
  }
  ctx.restore()
  drawSpear()
  ctx.restore()
}

export function drawVillager(ctx, x, y, outfit, hair = '#5a3e1b', swing = 0, facing = 'right') {
  ctx.save()
  ctx.translate(x, y)
  if (facing === 'left') ctx.scale(-1, 1)
  humanoid(ctx, 0, 0, { skin: '#f2c79b', hair, outfit, boots: '#3b2a1a', swing })
  ctx.restore()
}

export function drawElder(ctx, x, y, swing = 0, facing = 'right') {
  ctx.save()
  ctx.translate(x, y)
  if (facing === 'left') ctx.scale(-1, 1)
  humanoid(ctx, 0, 0, { skin: '#e8c6a0', hair: '#e8e8e8', outfit: '#6b4fa0', boots: '#3b2a1a', eye: '#4a6a8a', mood: 'flat', swing })
  // bushy brows, moustache and beard
  ctx.save()
  ctx.translate(0, -Math.abs(swing) * 0.5)
  ctx.fillStyle = '#f2f2f2'
  block(ctx, -6, -14, 5, 1.8, 1)
  block(ctx, 1, -14, 5, 1.8, 1)
  block(ctx, -3.5, -9, 7, 2, 1)
  ctx.beginPath()
  ctx.moveTo(-5, -8)
  ctx.quadraticCurveTo(0, 2, 5, -8)
  ctx.quadraticCurveTo(0, -5, -5, -8)
  ctx.fill()
  ctx.restore()
  // staff
  ctx.strokeStyle = '#8a6a2e'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(12, -10)
  ctx.lineTo(12, 10)
  ctx.stroke()
  ctx.fillStyle = '#9fd6ff'
  ctx.beginPath()
  ctx.arc(12, -12, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function drawMonster(ctx, x, y, { scale = 1, bodyColor = '#5a9b4a', bellyColor = '#7fc26b' } = {}) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  const edge = darken(bodyColor, 0.6)

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath()
  ctx.ellipse(0, 12, 10, 3, 0, 0, Math.PI * 2)
  ctx.fill()

  // feet with claws
  ctx.fillStyle = darken(bodyColor, 0.8)
  block(ctx, -8, 8, 6, 4, 2)
  block(ctx, 2, 8, 6, 4, 2)
  ctx.fillStyle = '#f2efe0'
  for (const fx of [-7, -5, 3, 5]) ctx.fillRect(fx, 11, 1, 2)

  // body + belly with ridges
  ctx.fillStyle = bodyColor
  block(ctx, -9, -2, 18, 13, 5)
  ctx.strokeStyle = edge
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.fillStyle = bellyColor
  block(ctx, -5, 2, 10, 8, 3)
  ctx.strokeStyle = 'rgba(0,0,0,0.2)'
  ctx.lineWidth = 0.7
  for (const by of [4.5, 7]) {
    ctx.beginPath()
    ctx.moveTo(-4, by)
    ctx.quadraticCurveTo(0, by + 1.2, 4, by)
    ctx.stroke()
  }

  // arms with claws
  ctx.fillStyle = bodyColor
  block(ctx, -12, -1, 4, 8, 2)
  block(ctx, 8, -1, 4, 8, 2)
  ctx.fillStyle = '#f2efe0'
  for (const cx of [-12, -10.5, 8.5, 10]) ctx.fillRect(cx, 6.5, 1, 2)

  // ears (with inner shading)
  for (const s of [-1, 1]) {
    ctx.fillStyle = bodyColor
    ctx.beginPath()
    ctx.moveTo(s * 7, -9)
    ctx.lineTo(s * 14, -16)
    ctx.lineTo(s * 5, -12)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = edge
    ctx.stroke()
    ctx.fillStyle = '#d98a8a'
    ctx.beginPath()
    ctx.moveTo(s * 7, -10)
    ctx.lineTo(s * 11.5, -14)
    ctx.lineTo(s * 6, -11.8)
    ctx.closePath()
    ctx.fill()
  }

  // head
  ctx.fillStyle = bodyColor
  ctx.beginPath()
  ctx.arc(0, -8, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = edge
  ctx.lineWidth = 0.9
  ctx.stroke()

  // angry brows
  ctx.strokeStyle = darken(bodyColor, 0.35)
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-6, -12.6)
  ctx.lineTo(-1.5, -10.8)
  ctx.moveTo(6, -12.6)
  ctx.lineTo(1.5, -10.8)
  ctx.stroke()
  ctx.lineCap = 'butt'

  // glowing eyes with slit pupils
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#ffe36b'
    ctx.beginPath()
    ctx.ellipse(sx * 3.3, -9, 2.1, 1.9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff3b3b'
    ctx.beginPath()
    ctx.arc(sx * 3.3, -9, 1.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1a0a0a'
    ctx.fillRect(sx * 3.3 - 0.35, -10.4, 0.7, 2.8)
  }

  // nostrils + snout shadow
  ctx.fillStyle = darken(bodyColor, 0.45)
  ctx.fillRect(-1.4, -6.4, 0.9, 0.9)
  ctx.fillRect(0.5, -6.4, 0.9, 0.9)

  // jagged mouth with fangs
  ctx.fillStyle = '#4a1218'
  ctx.beginPath()
  ctx.moveTo(-4.5, -4.6)
  ctx.quadraticCurveTo(0, -2, 4.5, -4.6)
  ctx.lineTo(3.5, -3)
  ctx.quadraticCurveTo(0, -0.6, -3.5, -3)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#fff'
  for (const fx of [-3.2, -1, 1, 3.2]) {
    const up = Math.abs(fx) > 2
    ctx.beginPath()
    ctx.moveTo(fx - 0.9, -4)
    ctx.lineTo(fx + 0.9, -4)
    ctx.lineTo(fx, up ? -1.8 : -2.6)
    ctx.closePath()
    ctx.fill()
  }

  ctx.restore()
}

// A bigger, darker goblin chief wearing a crown.
export function drawBoss(ctx, x, y) {
  drawMonster(ctx, x, y, { scale: 1.8, bodyColor: '#6b3fa0', bellyColor: '#9a6fc2' })

  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1.8, 1.8)
  // crown: band, points, jewels
  ctx.fillStyle = '#ffd700'
  ctx.beginPath()
  ctx.moveTo(-6, -15)
  ctx.lineTo(-6, -21)
  ctx.lineTo(-2, -16.5)
  ctx.lineTo(0, -22.5)
  ctx.lineTo(2, -16.5)
  ctx.lineTo(6, -21)
  ctx.lineTo(6, -15)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#a07d00'
  ctx.lineWidth = 0.7
  ctx.stroke()
  ctx.fillStyle = '#a07d00'
  ctx.fillRect(-6, -16.2, 12, 1.2)
  for (const [jx, jc] of [[-3.5, '#ff4d6a'], [0, '#6ad0ff'], [3.5, '#ff4d6a']]) {
    ctx.fillStyle = jc
    ctx.beginPath()
    ctx.arc(jx, -15.6, 0.9, 0, Math.PI * 2)
    ctx.fill()
  }
  // battle scar over the left eye
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(-5, -12)
  ctx.lineTo(-2.4, -6.5)
  ctx.stroke()
  ctx.restore()
}

export function drawGate(ctx, x, y) {
  ctx.save()
  ctx.translate(x, y)

  ctx.fillStyle = '#4a4a55'
  block(ctx, -14, -16, 8, 32, 2)
  block(ctx, 6, -16, 8, 32, 2)
  block(ctx, -14, -20, 28, 8, 2)

  const glow = ctx.createRadialGradient(0, 2, 2, 0, 2, 12)
  glow.addColorStop(0, '#d7f8ff')
  glow.addColorStop(1, 'rgba(79, 209, 255, 0.15)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.ellipse(0, 2, 9, 14, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

// Facing direction -> angle (radians) the sword swing sweeps around.
export const FACE_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }

// A sword-slash swipe: a fading crescent trail plus a small blade that
// travels along the arc as `progress` goes from 0 (swing start) to 1 (end).
export function drawSlash(ctx, x, y, angle, progress) {
  const innerR = 13
  const outerR = 29
  const sweep = Math.PI * 0.55
  const start = angle - sweep / 2
  const reveal = start + sweep * Math.min(1, progress * 1.6)
  const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3)

  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = alpha

  ctx.fillStyle = '#f5f8ff'
  ctx.beginPath()
  ctx.arc(0, 0, outerR, start, reveal)
  ctx.arc(0, 0, innerR, reveal, start, true)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 0, outerR, start, reveal)
  ctx.stroke()

  // the blade itself, riding the tip of the swing
  ctx.translate(Math.cos(reveal) * 21, Math.sin(reveal) * 21)
  ctx.rotate(reveal + Math.PI / 2)
  ctx.fillStyle = '#e8ecf5'
  ctx.fillRect(-2, -15, 4, 20)
  ctx.fillStyle = '#c9a227'
  ctx.fillRect(-6, 4, 12, 3)
  ctx.fillStyle = '#5a3e1b'
  ctx.fillRect(-2, 7, 4, 6)

  ctx.restore()
}

export function drawFireball(ctx, x, y) {
  ctx.save()
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 14)
  glow.addColorStop(0, '#fff3c4')
  glow.addColorStop(0.5, '#ff9f43')
  glow.addColorStop(1, 'rgba(255, 87, 34, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, 14, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#fff3c4'
  ctx.beginPath()
  ctx.arc(x, y, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// ------------------------------------------------------- forest monsters ----
// 숲길의 몬스터들: 슬라임·늑대·박쥐·독버섯. 던전의 고블린과 확실히 다른 실루엣으로 그린다.
// dir: -1이면 왼쪽을, 1이면 오른쪽을 본다. t: 애니메이션용 시간(초).

function monsterShadow(ctx, rx = 10) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath()
  ctx.ellipse(0, 12, rx, 3, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawSlime(ctx, t) {
  const squish = Math.sin(t * 4) * 0.08
  monsterShadow(ctx, 12)
  ctx.save()
  ctx.translate(0, 11)
  ctx.scale(1 + squish, 1 - squish)
  const g = ctx.createLinearGradient(0, -22, 0, 0)
  g.addColorStop(0, '#8fd8ff')
  g.addColorStop(1, '#2f8ad0')
  ctx.fillStyle = g
  ctx.strokeStyle = '#1f5a90'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(-13, 0)
  ctx.bezierCurveTo(-15, -14, -8, -22, 0, -22)
  ctx.bezierCurveTo(8, -22, 15, -14, 13, 0)
  ctx.quadraticCurveTo(0, 3, -13, 0)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // 반짝이는 하이라이트
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.beginPath()
  ctx.ellipse(-6, -15, 3.5, 2.2, -0.6, 0, Math.PI * 2)
  ctx.fill()
  // 눈과 입
  ctx.fillStyle = '#fff'
  for (const ex of [-5, 5]) {
    ctx.beginPath()
    ctx.ellipse(ex, -9, 3.2, 3.8, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#12233a'
  for (const ex of [-4.4, 5.6]) {
    ctx.beginPath()
    ctx.arc(ex, -8.4, 1.7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = '#12233a'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.arc(0, -3.5, 3, 0.2, Math.PI - 0.2)
  ctx.stroke()
  ctx.restore()
}

function drawWolf(ctx, t) {
  monsterShadow(ctx, 15)
  const run = Math.sin(t * 8)
  // 꼬리
  ctx.strokeStyle = '#5a4630'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(13, 0)
  ctx.quadraticCurveTo(22, -6 + run * 2, 20, -14)
  ctx.stroke()
  // 다리 네 개
  ctx.fillStyle = '#6a5238'
  for (const [lx, ph] of [[-11, 0], [-5, Math.PI], [6, Math.PI], [11, 0]]) {
    const lift = Math.max(0, Math.sin(t * 8 + ph)) * 3
    ctx.fillRect(lx - 1.6, 4, 3.4, 7 - lift)
  }
  // 몸통
  const body = ctx.createLinearGradient(0, -12, 0, 8)
  body.addColorStop(0, '#9a8a78')
  body.addColorStop(1, '#6a5640')
  ctx.fillStyle = body
  ctx.strokeStyle = '#3a2c1c'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.ellipse(2, -2, 15, 9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  // 등 털
  ctx.fillStyle = '#4a3a28'
  ctx.beginPath()
  ctx.moveTo(-8, -9)
  for (let i = 0; i < 5; i++) ctx.lineTo(-6 + i * 4, i % 2 ? -10 : -13)
  ctx.lineTo(12, -8)
  ctx.closePath()
  ctx.fill()
  // 머리와 주둥이 (왼쪽을 본다)
  ctx.fillStyle = '#8a7660'
  ctx.beginPath()
  ctx.ellipse(-15, -6, 8, 7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-20, -6)
  ctx.lineTo(-29, -3)
  ctx.lineTo(-20, 0)
  ctx.closePath()
  ctx.fillStyle = '#b8a48c'
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#1a1210'
  ctx.beginPath()
  ctx.arc(-29, -3.2, 1.8, 0, Math.PI * 2)
  ctx.fill()
  // 귀
  ctx.fillStyle = '#5a4630'
  for (const ex of [-17, -11]) {
    ctx.beginPath()
    ctx.moveTo(ex - 3, -11)
    ctx.lineTo(ex, -19)
    ctx.lineTo(ex + 3, -11)
    ctx.closePath()
    ctx.fill()
  }
  // 눈과 송곳니
  ctx.fillStyle = '#ff3a2a'
  ctx.beginPath()
  ctx.ellipse(-17, -7, 2.2, 1.6, 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  for (const fx of [-25, -22]) {
    ctx.beginPath()
    ctx.moveTo(fx - 1.2, -1)
    ctx.lineTo(fx, 3)
    ctx.lineTo(fx + 1.2, -1)
    ctx.closePath()
    ctx.fill()
  }
}

function drawBat(ctx, t) {
  const flap = Math.sin(t * 14)
  const hover = Math.sin(t * 3) * 3 - 6
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.beginPath()
  ctx.ellipse(0, 14, 8, 2.5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.save()
  ctx.translate(0, hover)
  // 날개
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#4a3a6a'
    ctx.strokeStyle = '#241a3a'
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(s * 4, -2)
    ctx.lineTo(s * (22 + flap * 2), -12 - flap * 6)
    ctx.quadraticCurveTo(s * 18, -3, s * 15, 2)
    ctx.quadraticCurveTo(s * 11, -1, s * 8, 5)
    ctx.quadraticCurveTo(s * 5, 2, s * 3, 6)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  // 몸통과 머리
  ctx.fillStyle = '#34284e'
  ctx.strokeStyle = '#150e24'
  ctx.beginPath()
  ctx.ellipse(0, 1, 6, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-5, -6)
  ctx.lineTo(-4, -14)
  ctx.lineTo(-1, -8)
  ctx.closePath()
  ctx.moveTo(5, -6)
  ctx.lineTo(4, -14)
  ctx.lineTo(1, -8)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ff4a5a'
  for (const ex of [-2.6, 2.6]) {
    ctx.beginPath()
    ctx.arc(ex, -3, 1.7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#fff'
  for (const fx of [-1.6, 1.6]) {
    ctx.beginPath()
    ctx.moveTo(fx - 0.8, 2)
    ctx.lineTo(fx, 5)
    ctx.lineTo(fx + 0.8, 2)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawMushroom(ctx, t) {
  const sway = Math.sin(t * 5) * 1.4
  monsterShadow(ctx, 11)
  // 작은 발
  ctx.fillStyle = '#d8c8a8'
  for (const [fx, ph] of [[-5, 0], [5, Math.PI]]) {
    ctx.beginPath()
    ctx.ellipse(fx, 11, 3.6, 2.4 + Math.max(0, Math.sin(t * 7 + ph)), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // 몸통(대)
  const stem = ctx.createLinearGradient(-8, 0, 8, 0)
  stem.addColorStop(0, '#d9c9a4')
  stem.addColorStop(1, '#f6ecd2')
  ctx.fillStyle = stem
  ctx.strokeStyle = '#8a7650'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(-7, 10)
  ctx.quadraticCurveTo(-9, -2, -6, -5)
  ctx.lineTo(6, -5)
  ctx.quadraticCurveTo(9, -2, 7, 10)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // 화난 얼굴
  ctx.fillStyle = '#2a1a10'
  for (const ex of [-3.2, 3.2]) {
    ctx.beginPath()
    ctx.ellipse(ex, 0, 1.6, 2.2, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = '#2a1a10'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(-6, -3.5)
  ctx.lineTo(-1.5, -1.8)
  ctx.moveTo(6, -3.5)
  ctx.lineTo(1.5, -1.8)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 6, 2.4, Math.PI + 0.3, -0.3)
  ctx.stroke()
  // 갓 (빨간 바탕에 흰 점)
  ctx.save()
  ctx.translate(sway * 0.4, -5)
  ctx.rotate(sway * 0.02)
  ctx.fillStyle = '#d6322a'
  ctx.strokeStyle = '#6a1410'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(-17, 0)
  ctx.bezierCurveTo(-17, -17, -8, -22, 0, -22)
  ctx.bezierCurveTo(8, -22, 17, -17, 17, 0)
  ctx.quadraticCurveTo(0, 5, -17, 0)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff6f0'
  for (const [px, py, pr] of [[-9, -10, 3], [2, -16, 3.4], [10, -8, 2.6], [-2, -6, 2]]) {
    ctx.beginPath()
    ctx.arc(px, py, pr, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// 지하 2·3층 몬스터는 숲 몬스터 그림의 색을 바꿔 쓴다: [바탕 모양, 색 필터]
const RECOLOR = {
  frost: ['slime', 'hue-rotate(-25deg) saturate(0.45) brightness(1.45)'],
  yeti: ['wolf', 'grayscale(0.85) brightness(1.75)'],
  magma: ['slime', 'hue-rotate(170deg) saturate(2.2) brightness(1.1)'],
  firebat: ['bat', 'hue-rotate(115deg) saturate(2.4) brightness(1.35)'],
}
export function drawForestMonster(ctx, x, y, kind, t = 0, dir = -1) {
  ctx.save()
  ctx.translate(x, y)
  const rc = RECOLOR[kind]
  if (rc) {
    kind = rc[0]
    ctx.filter = rc[1]
  }
  if (kind === 'wolf' || kind === 'bat') ctx.scale(-dir, 1) // 늑대 그림은 왼쪽을 보는 기준
  if (kind === 'slime') drawSlime(ctx, t)
  else if (kind === 'wolf') drawWolf(ctx, t)
  else if (kind === 'bat') drawBat(ctx, t)
  else drawMushroom(ctx, t)
  ctx.restore()
}
// 층 보스: 해골 기사(지하 1층)·얼음 골렘(지하 2층)은 마물의 왕 그림을 다른 색으로
const BOSS_FILTER = { knight: 'grayscale(0.9) brightness(1.55) contrast(1.1)', golem: 'hue-rotate(-75deg) saturate(0.8) brightness(1.45)' }
export function drawBossKind(ctx, x, y, kind = 'boss') {
  ctx.save()
  if (BOSS_FILTER[kind]) ctx.filter = BOSS_FILTER[kind]
  drawBoss(ctx, x, y)
  ctx.restore()
  if (kind === 'knight') {
    // 투구 장식과 검
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = '#c8ccd6'
    ctx.fillRect(18, -30, 4, 40)
    ctx.fillStyle = '#7a5a2a'
    ctx.fillRect(14, 6, 12, 4)
    ctx.restore()
  } else if (kind === 'golem') {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = 'rgba(220,245,255,0.85)'
    for (const [px, py, r] of [[-20, -18, 6], [20, -14, 5], [0, -40, 7]]) {
      ctx.beginPath()
      ctx.moveTo(px, py - r)
      ctx.lineTo(px + r * 0.6, py)
      ctx.lineTo(px, py + r)
      ctx.lineTo(px - r * 0.6, py)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }
}
// 보물상자 (열리면 뚜껑이 올라가고 반짝임)
export function drawChest(ctx, x, y, t, opened = false, hidden = false) {
  ctx.save()
  ctx.translate(x, y)
  if (hidden) {
    // 숨은 보물: 땅에서 살짝 반짝이기만 한다
    const a = 0.45 + Math.sin(t * 4) * 0.35
    ctx.fillStyle = `rgba(255,240,150,${a})`
    for (let i = 0; i < 4; i++) {
      const ang = t * 2 + (i * Math.PI) / 2
      ctx.beginPath()
      ctx.arc(Math.cos(ang) * 8, Math.sin(ang) * 4 + 4, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    return
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(0, 12, 16, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8a5a2a'
  ctx.strokeStyle = '#4a2e12'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(-14, -4, 28, 16, 3)
  ctx.fill()
  ctx.stroke()
  ctx.save()
  if (opened) {
    ctx.translate(0, -4)
    ctx.rotate(-0.9)
    ctx.translate(0, 4)
  }
  ctx.fillStyle = '#a06a30'
  ctx.beginPath()
  ctx.roundRect(-14, -12, 28, 9, [6, 6, 2, 2])
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e8c040'
  ctx.fillRect(-2.5, -7, 5, 6)
  ctx.restore()
  ctx.fillStyle = '#e8c040'
  ctx.fillRect(-14, 2, 28, 2)
  if (!opened) {
    const a = 0.4 + Math.sin(t * 5) * 0.3
    ctx.fillStyle = `rgba(255,240,150,${a})`
    ctx.beginPath()
    ctx.arc(10, -14, 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
// 아래층 계단 (열리면 빛난다)
export function drawStairs(ctx, x, y, t, open) {
  ctx.save()
  ctx.translate(x, y)
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = open ? ['#5a5478', '#48425f', '#363049', '#221d33'][i] : '#3a3646'
    ctx.fillRect(-20 + i * 2, -16 + i * 8, 40 - i * 4, 8)
  }
  if (open) {
    const a = 0.35 + Math.sin(t * 3) * 0.2
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 34)
    g.addColorStop(0, `rgba(120,200,255,${a})`)
    g.addColorStop(1, 'rgba(120,200,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(-36, -36, 72, 72)
  } else {
    ctx.strokeStyle = '#8a8a9a'
    ctx.lineWidth = 3
    for (const dx of [-12, 0, 12]) {
      ctx.beginPath()
      ctx.moveTo(dx, -18)
      ctx.lineTo(dx, 16)
      ctx.stroke()
    }
  }
  ctx.restore()
}
