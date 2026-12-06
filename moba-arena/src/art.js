// 캐릭터·미니언 그림 (위에서 내려다본 모습). 로컬 좌표: 앞쪽 = +x, 길이 단위 = 반지름(r)
// paintChamp(ctx, id, {x, y, r, face, team, t, speed, atk})  atk = 마지막 공격 후 지난 시간(초)
const TAU = Math.PI * 2

function ell(g, x, y, rx, ry, fill, stroke, lw = 0.06, rot = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU)
  if (fill) { g.fillStyle = fill; g.fill() }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke() }
}
function circ(g, x, y, r, fill, stroke, lw = 0.06) { ell(g, x, y, r, r, fill, stroke, lw) }
function poly(g, pts, fill, stroke, lw = 0.06) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1])
  g.closePath()
  if (fill) { g.fillStyle = fill; g.fill() }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke() }
}
function line(g, x1, y1, x2, y2, col, lw, cap = 'round') {
  g.strokeStyle = col; g.lineWidth = lw; g.lineCap = cap
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke()
}
function rrect(g, x, y, w, h, rad, fill, stroke, lw = 0.06) {
  g.beginPath()
  if (g.roundRect) g.roundRect(x, y, w, h, rad); else g.rect(x, y, w, h)
  if (fill) { g.fillStyle = fill; g.fill() }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke() }
}
// 걸을 때 번갈아 움직이는 발
function feet(g, t, speed, col, spread = 0.46, len = 0.34) {
  const mv = Math.min(1, speed / 220)
  const s = Math.sin(t * 11) * len * mv
  ell(g, s, -spread, 0.26, 0.17, col, 'rgba(0,0,0,0.45)', 0.04)
  ell(g, -s, spread, 0.26, 0.17, col, 'rgba(0,0,0,0.45)', 0.04)
}

const ART = {
  // ⚔️ 칼날: 붉은 갑옷, 깃털 투구, 장검과 둥근 방패
  blade(g, o) {
    const sw = o.atk < 0.2 // 휘두르는 중에는 별도 궤적이 그려진다
    feet(g, o.t, o.speed, '#5a2a1c')
    // 망토
    poly(g, [[-0.2, -0.55], [-1.15, -0.35 + Math.sin(o.t * 6) * 0.05], [-1.2, 0.35 - Math.sin(o.t * 6) * 0.05], [-0.2, 0.55]], '#b8321e', '#6e1a0f')
    // 몸통
    ell(g, 0, 0, 0.58, 0.9, '#d9552b', '#6e2a14', 0.07)
    ell(g, 0.1, 0, 0.36, 0.58, '#ee7a4a')
    line(g, 0.3, -0.5, 0.3, 0.5, 'rgba(110,40,15,0.5)', 0.05)
    // 어깨 갑옷
    circ(g, 0, -0.82, 0.38, '#cfd5e0', '#5b6577', 0.06); circ(g, 0, 0.82, 0.38, '#cfd5e0', '#5b6577', 0.06)
    circ(g, 0, -0.82, 0.18, '#f0c64a'); circ(g, 0, 0.82, 0.18, '#f0c64a')
    // 방패 (왼팔)
    line(g, 0.1, -0.85, 0.55, -0.95, '#c9ced8', 0.2)
    circ(g, 0.62, -0.98, 0.46, '#b8321e', '#f0c64a', 0.1)
    circ(g, 0.62, -0.98, 0.2, '#f0c64a'); circ(g, 0.62, -0.98, 0.09, '#b8321e')
    // 장검 (오른팔)
    line(g, 0.1, 0.85, 0.65, 0.8, '#c9ced8', 0.2)
    if (!sw) {
      line(g, 0.7, 0.8, 1.95, 0.8, '#eef2f8', 0.2, 'butt')
      line(g, 0.7, 0.8, 1.95, 0.8, '#9aa6ba', 0.07, 'butt')
      poly(g, [[1.95, 0.7], [2.25, 0.8], [1.95, 0.9]], '#eef2f8', '#9aa6ba', 0.03)
      line(g, 0.68, 0.5, 0.68, 1.1, '#f0c64a', 0.12)
    }
    // 투구
    circ(g, 0.12, 0, 0.44, '#dfe4ee', '#5b6577', 0.07)
    ell(g, 0.12, 0, 0.5, 0.1, '#b8321e') // 깃털 장식
    ell(g, -0.1, 0, 0.42, 0.13, '#e0452a', '#7a1a0c', 0.03)
    line(g, 0.46, -0.2, 0.46, 0.2, '#262c38', 0.09) // 얼굴 가리개 틈
  },
  // 🔮 아르카: 보랏빛 로브, 챙 넓은 뾰족 모자, 빛나는 지팡이, 떠다니는 별
  mage(g, o) {
    feet(g, o.t, o.speed, '#3a2266', 0.4)
    // 끌리는 로브 자락
    poly(g, [[-0.1, -0.7], [-1.25, -0.2], [-1.25, 0.2], [-0.1, 0.7]], '#6a3dc0', '#2f1a66')
    ell(g, 0, 0, 0.6, 0.82, '#8456e0', '#3a2080', 0.07)
    ell(g, 0.12, 0, 0.3, 0.5, '#a07af0')
    line(g, 0.35, -0.55, 0.35, 0.55, '#ffd86a', 0.06) // 금테
    // 소매 + 손
    line(g, 0.05, -0.75, 0.55, -0.62, '#7a4ad0', 0.24); circ(g, 0.62, -0.6, 0.12, '#f3d2b0')
    line(g, 0.05, 0.75, 0.55, 0.88, '#7a4ad0', 0.24); circ(g, 0.62, 0.9, 0.12, '#f3d2b0')
    // 지팡이
    line(g, -0.5, 0.9, 1.75, 0.9, '#7a4a22', 0.11)
    const pulse = 1 + Math.sin(o.t * 5) * 0.12
    const gl = g.createRadialGradient(1.8, 0.9, 0.02, 1.8, 0.9, 0.62 * pulse)
    gl.addColorStop(0, 'rgba(255,255,255,0.95)'); gl.addColorStop(0.35, 'rgba(210,150,255,0.8)'); gl.addColorStop(1, 'rgba(160,90,255,0)')
    g.fillStyle = gl; g.beginPath(); g.arc(1.8, 0.9, 0.62 * pulse, 0, TAU); g.fill()
    circ(g, 1.8, 0.9, 0.2, '#fff', '#c58aff', 0.05)
    // 모자: 챙 + 뒤로 휜 뿔
    circ(g, 0.05, 0, 0.82, '#4a2a8c', '#241058', 0.07)
    poly(g, [[0.3, -0.34], [-1.05, 0.12 + Math.sin(o.t * 3) * 0.04], [0.3, 0.34]], '#6a3ec2', '#241058', 0.05)
    circ(g, 0.05, 0, 0.38, '#7a4ad8', '#241058', 0.05)
    circ(g, 0.05, 0, 0.38, null, '#ffd86a', 0.1)
    // 별 장식
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * TAU * 2) / 5, b = -Math.PI / 2 + ((i + 1) * TAU * 2) / 5; line(g, 0.05 + Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.05 + Math.cos(b) * 0.17, Math.sin(b) * 0.17, '#ffe9a0', 0.04) }
    // 떠다니는 마력 구슬
    for (let i = 0; i < 3; i++) {
      const a = o.t * 2 + (i * TAU) / 3
      circ(g, Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0.1, '#e6ceff', '#9a6af0', 0.04)
    }
  },
  // 🏹 실비아: 초록 후드 망토, 땋은 머리, 큰 활과 화살통
  archer(g, o) {
    const pulled = o.atk < 0.16
    feet(g, o.t, o.speed, '#4a3320', 0.42)
    // 망토 자락
    poly(g, [[-0.1, -0.6], [-1.1, -0.15 + Math.sin(o.t * 7) * 0.04], [-1.1, 0.15 - Math.sin(o.t * 7) * 0.04], [-0.1, 0.6]], '#256b3c', '#123c20')
    ell(g, 0, 0, 0.5, 0.78, '#34a85e', '#14502c', 0.07)
    ell(g, 0.1, 0, 0.28, 0.46, '#5fd185')
    // 화살통 (등 뒤)
    rrect(g, -0.62, 0.05, 0.5, 0.3, 0.08, '#7a4a22', '#3a220e', 0.05)
    for (let i = 0; i < 3; i++) { line(g, -0.7 - i * 0.06, 0.12 + i * 0.08, -0.95 - i * 0.06, 0.2 + i * 0.08, '#fff', 0.05); circ(g, -0.95 - i * 0.06, 0.2 + i * 0.08, 0.05, '#e84a4a') }
    line(g, 0.35, -0.55, -0.4, 0.2, '#3a220e', 0.07) // 어깨끈
    // 활 (앞쪽): 시위를 당기면 화살이 나간다
    const bx = 0.95
    g.strokeStyle = '#8a5a2a'; g.lineWidth = 0.13; g.lineCap = 'round'
    g.beginPath(); g.arc(bx - 0.5, 0, 1.0, -1.05, 1.05); g.stroke()
    g.strokeStyle = '#d8b07a'; g.lineWidth = 0.04; g.beginPath(); g.arc(bx - 0.5, 0, 1.0, -1.05, 1.05); g.stroke()
    const tipX = bx - 0.5 + Math.cos(1.05), tipY = Math.sin(1.05)
    const pull = pulled ? 0 : -0.55
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 0.03
    g.beginPath(); g.moveTo(tipX, -tipY); g.lineTo(tipX + pull, 0); g.lineTo(tipX, tipY); g.stroke()
    if (!pulled) { line(g, tipX + pull, 0, tipX + 1.35, 0, '#d8c08a', 0.05); poly(g, [[tipX + 1.35, -0.09], [tipX + 1.6, 0], [tipX + 1.35, 0.09]], '#cfd5e0'); line(g, tipX + pull, 0, tipX + pull + 0.22, 0, '#e84a4a', 0.09) }
    // 팔
    line(g, 0.1, -0.7, bx - 0.2, -0.12, '#34a85e', 0.2); circ(g, bx - 0.15, -0.1, 0.12, '#f3d2b0')
    line(g, 0.1, 0.7, tipX + pull, 0.05, '#34a85e', 0.18)
    // 후드 + 머리카락
    ell(g, -0.78 + Math.sin(o.t * 6) * 0.05, 0.1, 0.5, 0.12, '#d9a24a', '#8a5a1a', 0.03)
    circ(g, 0.08, 0, 0.45, '#1f6a3a', '#0f3820', 0.07)
    ell(g, 0.25, 0, 0.26, 0.3, '#f3d2b0') // 얼굴
    poly(g, [[-0.1, -0.15], [-0.55, 0.0], [-0.1, 0.15]], '#38b866', '#0f3820', 0.04) // 후드 끝
    line(g, -0.05, -0.3, -0.45, -0.52, '#e84a4a', 0.08); line(g, -0.05, -0.3, -0.3, -0.62, '#fff', 0.04) // 깃털
  },
  // 🛡️ 바위: 푸른 중갑, 넓은 어깨, 뿔 투구, 거대한 탑 방패와 철퇴
  tank(g, o) {
    feet(g, o.t, o.speed, '#26324a', 0.56, 0.28)
    // 몸통: 두툼한 판금
    rrect(g, -0.7, -1.0, 1.4, 2.0, 0.55, '#3f78c4', '#1c3560', 0.08)
    rrect(g, -0.35, -0.7, 0.9, 1.4, 0.35, '#5a98e8')
    for (let i = -1; i <= 1; i++) line(g, -0.1, i * 0.4, 0.5, i * 0.4, 'rgba(20,40,90,0.5)', 0.05)
    // 거대한 어깨 갑옷 (가시)
    for (const s of [-1, 1]) {
      circ(g, -0.05, s * 1.0, 0.52, '#8a9ab8', '#2a3550', 0.08)
      circ(g, -0.05, s * 1.0, 0.26, '#c9d4e8')
      poly(g, [[0.0, s * 1.4], [0.2, s * 1.62], [0.28, s * 1.34]], '#e0e6f0', '#2a3550', 0.04)
      for (const k of [[-0.3, 0.82], [0.2, 0.78]]) circ(g, k[0], s * k[1] * 1.0, 0.05, '#fff')
    }
    // 철퇴 (오른팔)
    line(g, 0.2, 1.0, 0.95, 1.0, '#8a9ab8', 0.22)
    if (o.atk >= 0.2) {
      line(g, 0.95, 1.0, 1.65, 1.0, '#6a4a2a', 0.14)
      circ(g, 1.8, 1.0, 0.3, '#9aa6ba', '#2a3550', 0.07)
      for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; poly(g, [[1.8 + Math.cos(a - 0.2) * 0.28, 1.0 + Math.sin(a - 0.2) * 0.28], [1.8 + Math.cos(a) * 0.46, 1.0 + Math.sin(a) * 0.46], [1.8 + Math.cos(a + 0.2) * 0.28, 1.0 + Math.sin(a + 0.2) * 0.28]], '#dfe4ee') }
    }
    // 탑 방패 (왼팔, 앞을 막는다)
    line(g, 0.15, -0.95, 0.75, -0.85, '#8a9ab8', 0.22)
    rrect(g, 0.75, -1.35, 0.45, 1.5, 0.2, '#2f5ea8', '#e0c050', 0.1)
    rrect(g, 0.86, -1.22, 0.23, 1.24, 0.12, '#4a86d8')
    line(g, 0.97, -1.0, 0.97, -0.2, '#f0d060', 0.1); line(g, 0.9, -0.6, 1.04, -0.6, '#f0d060', 0.1)
    // 뿔 투구
    circ(g, 0.1, 0, 0.5, '#aab6cc', '#2a3550', 0.08)
    for (const s of [-1, 1]) {
      g.strokeStyle = '#f0e6c8'; g.lineWidth = 0.16; g.lineCap = 'round'
      g.beginPath(); g.moveTo(0.0, s * 0.42); g.quadraticCurveTo(0.1, s * 0.95, 0.65, s * 0.9); g.stroke()
    }
    rrect(g, 0.15, -0.09, 0.45, 0.18, 0.05, '#1c2438') // 눈 가리개
    ell(g, 0.0, 0, 0.35, 0.08, '#d84a3a')
  },
}

export function paintChamp(g, id, o) {
  const fn = ART[id]
  g.save()
  g.translate(o.x, o.y)
  g.rotate(o.face || 0)
  g.scale(o.r, o.r)
  // 팀 색 고리 (바닥)
  const tc = o.team === 0 ? 'rgba(74,160,255,' : 'rgba(255,90,90,'
  g.lineWidth = 0.16; g.strokeStyle = tc + '0.95)'
  g.beginPath(); g.arc(0, 0, 1.25, 0, TAU); g.stroke()
  g.lineWidth = 0.05; g.strokeStyle = 'rgba(255,255,255,0.55)'
  g.beginPath(); g.arc(0, 0, 1.17, 0, TAU); g.stroke()
  g.fillStyle = tc + '0.14)'; g.beginPath(); g.arc(0, 0, 1.2, 0, TAU); g.fill()
  if (fn) fn(g, { t: o.t || 0, speed: o.speed || 0, atk: o.atk === undefined ? 9 : o.atk, team: o.team })
  g.restore()
}

// 메뉴·HUD 용 초상화: 앞을 오른쪽으로 보게 그린 확대 그림
export function paintPortrait(g, id, size, team = 0, t = 0) {
  g.clearRect(0, 0, size, size)
  paintChamp(g, id, { x: size * 0.38, y: size * 0.5, r: size * 0.27, face: 0, team, t, speed: 0, atk: 9 })
}

// ---------- 미니언 ----------
export function paintMinion(g, kind, o) {
  g.save()
  g.translate(o.x, o.y)
  g.rotate(o.face || 0)
  g.scale(o.r, o.r)
  const blue = o.team === 0
  const body = blue ? '#5aa8ff' : '#ff6a6a'
  const light = blue ? '#a8d4ff' : '#ffb0b0'
  const dark = blue ? '#1f4a8a' : '#8a1f1f'
  const sw = o.atk < 0.2
  if (kind === 'melee') {
    const s = Math.sin(o.t * 12) * 0.25 * Math.min(1, o.speed / 200)
    ell(g, s, -0.5, 0.25, 0.15, '#2a2a2a'); ell(g, -s, 0.5, 0.25, 0.15, '#2a2a2a')
    ell(g, 0, 0, 0.62, 0.95, body, dark, 0.09)
    circ(g, 0.05, 0, 0.5, light, dark, 0.08) // 투구
    ell(g, 0.05, 0, 0.5, 0.1, dark) // 투구 능선
    if (!sw) { line(g, 0.5, 0.75, 1.9, 0.75, '#e6ebf2', 0.2, 'butt'); line(g, 0.55, 0.52, 0.55, 1.0, '#c9a24a', 0.13) }
    circ(g, 0.5, -0.85, 0.42, dark, '#e6ebf2', 0.08); circ(g, 0.5, -0.85, 0.14, light) // 방패
  } else if (kind === 'ranged') {
    const s = Math.sin(o.t * 12) * 0.22 * Math.min(1, o.speed / 200)
    ell(g, s, -0.4, 0.24, 0.14, '#2a2a2a'); ell(g, -s, 0.4, 0.24, 0.14, '#2a2a2a')
    ell(g, 0, 0, 0.55, 0.85, body, dark, 0.09)
    circ(g, 0.05, 0, 0.45, light, dark, 0.08)
    poly(g, [[0.3, -0.34], [-0.85, 0], [0.3, 0.34]], body, dark, 0.07) // 뾰족 두건
    line(g, -0.3, 0.85, 1.5, 0.85, '#7a4a22', 0.1)
    const pu = 1 + Math.sin(o.t * 6) * 0.15
    circ(g, 1.6, 0.85, 0.3 * pu, 'rgba(255,230,120,0.4)'); circ(g, 1.6, 0.85, 0.17, '#ffe36a', '#b8860b', 0.05)
  } else {
    // 대포 미니언: 바퀴 달린 포대
    rrect(g, -0.95, -0.95, 1.9, 1.9, 0.35, '#6a4a2a', dark, 0.1)
    rrect(g, -0.7, -0.7, 1.4, 1.4, 0.25, body)
    for (const sy of [-1.05, 1.05]) { ell(g, -0.4, sy, 0.4, 0.2, '#2a2a2a'); ell(g, 0.45, sy, 0.4, 0.2, '#2a2a2a') }
    const rec = o.atk < 0.25 ? -0.25 * (1 - o.atk / 0.25) : 0
    rrect(g, 0.1 + rec, -0.3, 1.5, 0.6, 0.2, '#4a4f5c', '#1c1f28', 0.07)
    rrect(g, 1.35 + rec, -0.38, 0.25, 0.76, 0.1, '#8a93a6')
    circ(g, -0.1, 0, 0.36, light, dark, 0.07)
    line(g, -0.1, 0, -0.1, 0, dark, 0.2)
  }
  g.restore()
}
