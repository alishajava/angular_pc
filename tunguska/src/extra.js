// 퉁구스카의 비밀 — 추가 구역(숙소 · 무전실 · 기록실)의 배경 그림. 모두 캔버스로 그린다.
// + 로비/실험실 오브젝트에 덧그리는 디테일 레이어.
export function makeExtraScenes({ ctx, W, H, T, hash, rr, skyGradient }) {
  const floor = (y0, c0, c1) => {
    const g = ctx.createLinearGradient(0, y0, 0, H)
    g.addColorStop(0, c0)
    g.addColorStop(1, c1)
    ctx.fillStyle = g
    ctx.fillRect(0, y0, W, H - y0)
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 5; i++) {
      const y = y0 + i * i * 4 + i * 12
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
  }
  const lamp = (x, y, r = 260, a = 0.5) => {
    const fl = 0.93 + Math.sin(T() * 7 + x) * 0.04
    ctx.strokeStyle = '#141410'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, y - 18)
    ctx.stroke()
    ctx.fillStyle = '#34342a'
    ctx.beginPath()
    ctx.moveTo(x - 20, y)
    ctx.lineTo(x + 20, y)
    ctx.lineTo(x + 12, y - 18)
    ctx.lineTo(x - 12, y - 18)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    ctx.fillRect(x - 12, y - 18, 5, 18)
    const g = ctx.createRadialGradient(x, y + 6, 4, x, y + 120, r)
    g.addColorStop(0, `rgba(255,225,150,${a * fl})`)
    g.addColorStop(1, 'rgba(255,225,150,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  // ---------- 작은 그리기 도구들 ----------
  const shadowE = (cx, cy, rx, ry, a = 0.32) => {
    ctx.fillStyle = `rgba(0,0,0,${a})`
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const hGrad = (x, w, stops) => {
    const g = ctx.createLinearGradient(x, 0, x + w, 0)
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c))
    return g
  }
  const vGrad = (y, h, stops) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c))
    return g
  }
  const screw = (x, y, r = 3) => {
    ctx.fillStyle = '#8a8f8a'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#1a1c1a'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x - r * 0.7, y - r * 0.3)
    ctx.lineTo(x + r * 0.7, y + r * 0.3)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.fillRect(x - r * 0.5, y - r * 0.7, r * 0.6, r * 0.3)
  }
  // 녹 번짐: 위에서 아래로 흐르는 줄무늬
  const rust = (x, y, w, h, seed, n = 7, a = 0.22) => {
    for (let i = 0; i < n; i++) {
      const rx = x + 6 + hash(i, seed) * (w - 12)
      const len = h * (0.2 + hash(i, seed, 3) * 0.5)
      const g = ctx.createLinearGradient(0, y, 0, y + len)
      g.addColorStop(0, `rgba(140,80,40,${a})`)
      g.addColorStop(1, 'rgba(140,80,40,0)')
      ctx.fillStyle = g
      ctx.fillRect(rx, y, 2 + hash(i, seed, 5) * 3, len)
    }
  }
  const scratches = (x, y, w, h, seed, n = 7) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 1
    for (let i = 0; i < n; i++) {
      const sx = x + hash(i, seed) * w
      const sy = y + hash(i, seed, 1) * h
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + 6 + hash(i, seed, 2) * 18, sy + hash(i, seed, 3) * 10 - 5)
      ctx.stroke()
    }
  }
  const woodGrain = (x, y, w, h, seed, n = 8, a = 0.22) => {
    ctx.strokeStyle = `rgba(30,16,6,${a})`
    ctx.lineWidth = 1
    for (let i = 0; i < n; i++) {
      const gy = y + 3 + (i / n) * (h - 6) + hash(i, seed) * 3
      ctx.beginPath()
      ctx.moveTo(x + 2, gy)
      ctx.bezierCurveTo(x + w * 0.3, gy + hash(i, seed, 1) * 4 - 2, x + w * 0.65, gy + hash(i, seed, 2) * 4 - 2, x + w - 2, gy + hash(i, seed, 3) * 3 - 1.5)
      ctx.stroke()
    }
  }
  const metalBody = (x, y, w, h, c0, c1, c2, r = 4, edge = '#0e1410') => {
    rr(x, y, w, h, r, hGrad(x, w, [c0, c1, c2]), edge, 3)
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.fillRect(x + 3, y + 3, w - 6, 3)
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.fillRect(x + 3, y + h - 6, w - 6, 3)
  }
  const knob = (cx, cy, r, ang, base = '#c9a227') => {
    shadowE(cx + 1, cy + r * 0.8, r, r * 0.35, 0.3)
    ctx.fillStyle = '#141410'
    ctx.beginPath()
    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2)
    ctx.fill()
    const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, 1, cx, cy, r)
    g.addColorStop(0, '#f0dc8a')
    g.addColorStop(0.5, base)
    g.addColorStop(1, '#6a5412')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 1
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2))
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      ctx.stroke()
    }
    ctx.strokeStyle = '#14140f'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(ang) * (r - 2), cy + Math.sin(ang) * (r - 2))
    ctx.stroke()
  }
  const paper = (x, y, w, h, rot = 0, lines = true) => {
    ctx.save()
    ctx.translate(x + w / 2, y + h / 2)
    ctx.rotate(rot)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w, h)
    ctx.fillStyle = '#e0d8b8'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    if (lines) {
      ctx.strokeStyle = 'rgba(60,50,30,0.45)'
      ctx.lineWidth = 1
      for (let i = 1; i * 5 < h - 2; i++) {
        ctx.beginPath()
        ctx.moveTo(-w / 2 + 3, -h / 2 + i * 5)
        ctx.lineTo(w / 2 - 3 - (i % 3) * 5, -h / 2 + i * 5)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  // ---------- 문 ----------
  const door = (x, y, w, h, color = '#3a3a30', label = '') => {
    shadowE(x + w / 2, y + h + 2, w * 0.6, 5, 0.3)
    rr(x - 4, y - 4, w + 8, h + 4, 3, '#1c1c16', '#0e0e0a', 2)
    rr(x, y, w, h, 3, hGrad(x, w, [color, '#4a4c40', color]), '#14140f', 3)
    // 안쪽으로 들어간 패널 두 장
    for (const [py, ph] of [[y + 10, h * 0.4], [y + h * 0.55, h * 0.36]]) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'
      ctx.fillRect(x + 8, py, w - 16, ph)
      ctx.fillStyle = 'rgba(255,255,255,0.09)'
      ctx.fillRect(x + 8, py + ph - 2, w - 16, 2)
      ctx.fillRect(x + w - 10, py, 2, ph)
    }
    // 경첩
    for (const hy of [y + 18, y + h - 30]) {
      ctx.fillStyle = '#6a6a5a'
      ctx.fillRect(x - 2, hy, 6, 16)
      ctx.fillStyle = '#1a1a14'
      ctx.fillRect(x - 2, hy + 7, 6, 1.5)
    }
    // 하단 킥플레이트 + 긁힘
    ctx.fillStyle = 'rgba(160,150,110,0.5)'
    ctx.fillRect(x + 4, y + h - 18, w - 8, 14)
    scratches(x + 4, y + h - 18, w - 8, 14, x, 4)
    // 손잡이 + 열쇠구멍 판
    rr(x + w - 22, y + h * 0.5 - 12, 12, 30, 3, '#8a7a3a', '#2a2210', 1.5)
    ctx.fillStyle = '#e0c860'
    ctx.beginPath()
    ctx.arc(x + w - 14, y + h * 0.55, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1a1408'
    ctx.fillRect(x + w - 15, y + h * 0.55 + 8, 2, 5)
    rust(x, y, w, h, x, 3, 0.12)
    if (label) {
      rr(x + w / 2 - 22, y - 24, 44, 16, 2, '#2a2a22', '#8a8668', 1)
      ctx.fillStyle = '#d8d0b0'
      ctx.font = 'bold 11px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, x + w / 2, y - 12)
    }
  }

  // 로비에 덧그리는 숙소 문
  function drawLobbyDoor() {
    door(560, 300, 92, 172, '#42453a', '숙소')
  }

  // ---------- 숙소 ----------
  function drawDorm(state) {
    skyGradient('#2c2e2a', '#3a3a30', 470)
    ctx.fillStyle = 'rgba(255,255,255,0.04)'
    for (let x = 0; x < W; x += 70) ctx.fillRect(x, 0, 3, 470)
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = 'rgba(70,64,48,0.5)'
      ctx.beginPath()
      ctx.ellipse(60 + hash(i, 9) * 840, 30 + hash(i, 8) * 200, 16 + hash(i, 7) * 22, 9 + hash(i, 6) * 12, hash(i, 5), 0, Math.PI * 2)
      ctx.fill()
    }
    // 널판 벽 아래 쪽 어두운 징두리
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.fillRect(0, 400, W, 70)
    ctx.fillStyle = 'rgba(255,255,255,0.05)'
    ctx.fillRect(0, 400, W, 2)
    floor(470, '#4a4434', '#2a281c')
    // 낡은 러그
    ctx.fillStyle = 'rgba(90,50,40,0.55)'
    ctx.beginPath()
    ctx.ellipse(480, 506, 190, 22, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(210,180,120,0.35)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(480, 506, 170, 17, 0, 0, Math.PI * 2)
    ctx.stroke()

    // ===== 이층 침대 =====
    shadowE(180, 474, 150, 11, 0.35)
    // 뒷판
    rr(66, 276, 228, 192, 2, '#1c1610')
    // 아래 침대: 매트리스(줄무늬) + 격자 담요
    rr(72, 404, 216, 22, 4, '#8a8470', '#3a3628', 1.5)
    ctx.strokeStyle = 'rgba(60,56,40,0.35)'
    ctx.lineWidth = 1
    for (let x = 80; x < 286; x += 9) {
      ctx.beginPath()
      ctx.moveTo(x, 406)
      ctx.lineTo(x, 424)
      ctx.stroke()
    }
    rr(116, 398, 172, 26, 5, '#4a5a6a', '#1c2430', 2)
    ctx.strokeStyle = 'rgba(180,200,220,0.3)'
    for (let x = 124; x < 286; x += 18) {
      ctx.beginPath()
      ctx.moveTo(x, 400)
      ctx.lineTo(x, 422)
      ctx.stroke()
    }
    for (let y = 406; y < 422; y += 8) {
      ctx.beginPath()
      ctx.moveTo(118, y)
      ctx.lineTo(286, y)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.beginPath()
    ctx.moveTo(150, 400)
    ctx.quadraticCurveTo(160, 412, 152, 424)
    ctx.moveTo(220, 400)
    ctx.quadraticCurveTo(210, 412, 226, 424)
    ctx.stroke()
    rr(76, 390, 54, 18, 8, '#e0d8c0', '#8a8266', 1.5)
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.beginPath()
    ctx.ellipse(103, 402, 22, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    // 위 침대: 붉은 담요
    rr(72, 302, 216, 22, 4, '#8a8470', '#3a3628', 1.5)
    rr(110, 294, 178, 30, 5, '#7a2e2e', '#3a1414', 2)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(112, 304, 174, 4)
    ctx.fillStyle = 'rgba(230,200,150,0.5)'
    ctx.fillRect(112, 312, 174, 3)
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(170, 296)
    ctx.quadraticCurveTo(180, 310, 168, 322)
    ctx.moveTo(236, 296)
    ctx.quadraticCurveTo(226, 310, 242, 322)
    ctx.stroke()
    rr(76, 286, 54, 18, 8, '#e0d8c0', '#8a8266', 1.5)
    // 침대 프레임(받침대)
    rr(66, 322, 228, 8, 2, '#4a3c2c', '#14100c', 1.5)
    rr(66, 424, 228, 8, 2, '#4a3c2c', '#14100c', 1.5)
    // 침대 밑: 군화 한 켤레 + 가방
    ctx.fillStyle = '#1a1612'
    ctx.beginPath()
    ctx.roundRect(100, 452, 30, 16, [6, 8, 2, 2])
    ctx.roundRect(134, 454, 28, 14, [6, 8, 2, 2])
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.fillRect(102, 454, 18, 2)
    ctx.fillStyle = '#4a4630'
    ctx.beginPath()
    ctx.roundRect(210, 448, 62, 22, 5)
    ctx.fill()
    ctx.strokeStyle = '#1a180e'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = '#8a7a3a'
    ctx.fillRect(238, 454, 8, 6)
    // 기둥 4개 + 사다리
    for (const px of [60, 288]) {
      rr(px, 270, 12, 202, 2, hGrad(px, 12, ['#2a2018', '#6a5a42', '#2a2018']), '#14100c', 2)
      rr(px - 2, 266, 16, 8, 2, '#4a3a28', '#14100c', 1.5)
    }
    ctx.strokeStyle = '#6a5a42'
    ctx.lineWidth = 3
    for (let y = 334; y < 460; y += 18) {
      ctx.beginPath()
      ctx.moveTo(270, y)
      ctx.lineTo(288, y)
      ctx.stroke()
    }
    // 침대 기둥에 걸린 털모자(우샨카)와 목도리
    ctx.fillStyle = '#5a5a4a'
    ctx.beginPath()
    ctx.ellipse(66, 346, 11, 9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#2a2a22'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = '#7a2424'
    ctx.fillRect(292, 340, 6, 36)
    ctx.fillRect(292, 340, 6, 3)
    // 침대 위 공책(일기)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(204, 385, 56, 14)
    rr(200, 380, 56, 14, 2, '#8a6a3a', '#2a1a08', 1.5)
    ctx.fillStyle = '#e0d4a8'
    ctx.fillRect(204, 382, 48, 3)
    ctx.fillStyle = '#d8c48a'
    ctx.font = 'bold 8px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('일기', 228, 391)
    ctx.fillStyle = '#9a2a2a'
    ctx.fillRect(250, 394, 3, 8)

    // ===== 달력 =====
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(364, 114, 120, 140)
    rr(360, 110, 120, 140, 3, vGrad(110, 140, ['#efe9d2', '#d9d2b8']), '#6a5a3a', 2)
    ctx.fillStyle = '#9a2a2a'
    ctx.fillRect(360, 110, 120, 24)
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(360, 110, 120, 4)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 14px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('6 月', 420, 128)
    // 철사 고리 + 못
    ctx.strokeStyle = '#2a2a24'
    ctx.lineWidth = 2
    for (const hx of [380, 420, 460]) {
      ctx.beginPath()
      ctx.arc(hx, 110, 4, Math.PI, 0)
      ctx.stroke()
    }
    ctx.fillStyle = '#8a8a82'
    ctx.beginPath()
    ctx.arc(420, 102, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#4a4030'
    ctx.font = '11px sans-serif'
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const n = r * 6 + c + 1
        ctx.fillStyle = n % 7 === 0 ? '#9a2a2a' : '#4a4030'
        ctx.fillText(String(n), 372 + c * 20, 154 + r * 20)
        if (n < 30) {
          // 지나간 날은 연필로 긋는다
          ctx.strokeStyle = 'rgba(40,40,60,0.45)'
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.moveTo(366 + c * 20, 156 + r * 20)
          ctx.lineTo(378 + c * 20, 144 + r * 20)
          ctx.stroke()
        }
      }
    }
    ctx.strokeStyle = '#c42a2a'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.ellipse(372 + 5 * 20, 154 + 4 * 20 - 4, 12, 11, -0.2, 0, Math.PI * 2)
    ctx.stroke()
    // 말려 올라간 모서리
    ctx.fillStyle = '#c9c2a4'
    ctx.beginPath()
    ctx.moveTo(480, 232)
    ctx.lineTo(480, 250)
    ctx.lineTo(462, 250)
    ctx.closePath()
    ctx.fill()

    // ===== 사물함 =====
    shadowE(765, 474, 78, 8, 0.35)
    metalBody(700, 200, 130, 270, '#3a4a42', '#56685e', '#2c3a34', 4, '#1a2420')
    // 환기 슬릿
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = '#0c120e'
      ctx.fillRect(712, 212 + i * 7, 106, 3)
      ctx.fillStyle = 'rgba(255,255,255,0.1)'
      ctx.fillRect(712, 215 + i * 7, 106, 1)
    }
    // 문 이음선(두 칸) + 경첩
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(765, 268)
    ctx.lineTo(765, 466)
    ctx.stroke()
    for (const hy of [282, 380, 450]) {
      ctx.fillStyle = '#8a8f8a'
      ctx.fillRect(702, hy, 5, 12)
      ctx.fillRect(823, hy, 5, 12)
    }
    // 이름표
    rr(714, 262, 40, 20, 2, '#d8d0b0', '#4a3a20', 1)
    ctx.fillStyle = '#2a2a20'
    ctx.font = 'bold 10px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('B-07', 734, 276)
    rr(774, 262, 40, 20, 2, '#d8d0b0', '#4a3a20', 1)
    ctx.fillText('A. V', 794, 276)
    // 번호 자물쇠
    rr(704, 330, 122, 28, 3, '#26342c', '#0e1612', 2)
    const opened = state.flags.lockerOpened
    rr(748, 335, 34, 18, 2, '#0c1410', '#3a4a40', 1)
    ctx.fillStyle = opened ? '#6aff8a' : '#ffb84a'
    ctx.font = 'bold 12px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(opened ? 'OPEN' : '■■■■', 765, 348)
    ctx.fillStyle = opened ? '#3aff6a' : '#d03a2a'
    ctx.beginPath()
    ctx.arc(796, 344, 3.5, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#8a95a0'
      ctx.fillRect(712 + i * 10, 338, 7, 5)
      ctx.fillRect(712 + i * 10, 346, 7, 5)
    }
    // 손잡이
    for (const hx of [736, 794]) {
      rr(hx, 392, 10, 40, 4, '#1c2420', '#0a0e0c', 1)
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fillRect(hx + 2, 396, 2, 32)
    }
    if (opened) {
      // 살짝 열린 문틈에서 새어 나오는 어둠
      ctx.fillStyle = 'rgba(0,0,0,0.5)'
      ctx.fillRect(764, 270, 3, 194)
    }
    // 스티커, 찌그러짐, 녹
    ctx.fillStyle = '#c9a227'
    ctx.beginPath()
    ctx.moveTo(804, 412)
    ctx.lineTo(820, 412)
    ctx.lineTo(812, 426)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#2a2a20'
    ctx.font = 'bold 9px sans-serif'
    ctx.fillText('!', 812, 422)
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.beginPath()
    ctx.ellipse(722, 440, 10, 6, 0.4, 0, Math.PI * 2)
    ctx.fill()
    rust(700, 380, 130, 90, 11, 6, 0.2)
    scratches(702, 270, 126, 190, 12, 10)
    for (const [sx, sy] of [[706, 206], [824, 206], [706, 462], [824, 462]]) screw(sx, sy, 2.5)

    // 문 두 개
    door(330, 300, 92, 170, '#3c3e34', '로비')
    door(560, 300, 92, 170, '#3c3e34', '무전실')
    // 얼어붙은 작은 창
    rr(556, 86, 118, 88, 3, '#14100c')
    rr(560, 90, 110, 80, 3, '#2a3a4a', '#14100c', 3)
    ctx.fillStyle = 'rgba(200,225,245,0.15)'
    ctx.fillRect(564, 94, 102, 72)
    ctx.fillStyle = '#14100c'
    ctx.fillRect(613, 90, 4, 80)
    ctx.fillRect(560, 128, 110, 4)
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.lineWidth = 1
    for (let i = 0; i < 10; i++) {
      ctx.beginPath()
      ctx.moveTo(566 + i * 10, 166)
      ctx.lineTo(566 + i * 10 + hash(i, 1) * 14 - 7, 100 + hash(i, 2) * 40)
      ctx.stroke()
    }
    // 창턱의 눈과 성에
    ctx.fillStyle = 'rgba(230,240,250,0.65)'
    ctx.fillRect(556, 172, 118, 5)
    // 벽 옆 낡은 난방 파이프
    ctx.fillStyle = hGrad(520, 12, ['#2a2a24', '#5a5a50', '#2a2a24'])
    ctx.fillRect(520, 0, 12, 300)
    ctx.fillStyle = '#6a6a5a'
    for (const y of [60, 200]) ctx.fillRect(516, y, 20, 6)
    lamp(240, 86, 280, 0.45)
  }

  // ---------- 무전실 ----------
  function drawRadio(state) {
    skyGradient('#222a2c', '#2e3a38', 470)
    ctx.fillStyle = 'rgba(255,255,255,0.035)'
    for (let x = 0; x < W; x += 60) ctx.fillRect(x, 0, 3, 470)
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.fillRect(0, 410, W, 60)
    floor(470, '#3a4036', '#20241e')

    // 케이블 트레이와 늘어진 전선
    ctx.fillStyle = '#1a201c'
    ctx.fillRect(0, 40, W, 10)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(0, 40, W, 2)
    ctx.lineWidth = 3
    for (const [x0, x1, c, sag] of [[200, 330, '#6a1a1a', 60], [330, 470, '#1a3a5a', 40], [600, 700, '#3a3a1a', 50]]) {
      ctx.strokeStyle = c
      ctx.beginPath()
      ctx.moveTo(x0, 50)
      ctx.quadraticCurveTo((x0 + x1) / 2, 50 + sag, x1, 50 + 10)
      ctx.stroke()
    }

    // ===== 배전반 =====
    const po = state.flags.panelOpened
    shadowE(205, 384, 70, 6, 0.3)
    metalBody(138, 226, 134, 158, '#3c4842', '#56645c', '#34403a', 4, '#101814')
    // 위로 올라가는 배선관
    ctx.fillStyle = hGrad(196, 14, ['#1a201c', '#4a564e', '#1a201c'])
    ctx.fillRect(196, 50, 14, 176)
    ctx.fillStyle = '#6a6a5a'
    ctx.fillRect(193, 110, 20, 5)
    ctx.fillRect(193, 180, 20, 5)
    if (po) {
      // 열린 문: 안쪽 퓨즈 줄
      rr(148, 236, 114, 138, 3, '#0a100e', '#1a2420', 2)
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          const fx = 158 + c * 20
          const fy = 248 + r * 30
          ctx.fillStyle = '#2a3430'
          ctx.fillRect(fx, fy, 14, 22)
          ctx.fillStyle = (r + c) % 3 === 0 ? '#3aff8a' : '#e8c050'
          ctx.fillRect(fx + 3, fy + 3, 8, 6)
          ctx.fillStyle = 'rgba(255,255,255,0.15)'
          ctx.fillRect(fx + 3, fy + 13, 8, 2)
        }
      }
      // 열린 문짝
      ctx.fillStyle = '#2e3a34'
      ctx.beginPath()
      ctx.moveTo(148, 236)
      ctx.lineTo(120, 248)
      ctx.lineTo(120, 362)
      ctx.lineTo(148, 374)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#101814'
      ctx.lineWidth = 2
      ctx.stroke()
    } else {
      rr(148, 236, 114, 138, 3, hGrad(148, 114, ['#46524c', '#566860', '#3e4a44']), '#16201c', 3)
      // 경첩 + 손잡이 + 잠금 레버
      for (const hy of [250, 350]) {
        ctx.fillStyle = '#8a8f8a'
        ctx.fillRect(146, hy, 6, 14)
      }
      rr(240, 296, 14, 30, 3, '#1c2420', '#0a0e0c', 1)
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fillRect(243, 299, 2, 24)
      // 위험 표지판
      ctx.fillStyle = '#e8c050'
      ctx.beginPath()
      ctx.moveTo(190, 250)
      ctx.lineTo(214, 292)
      ctx.lineTo(166, 292)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#14100a'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = '#14100a'
      ctx.beginPath()
      ctx.moveTo(193, 260)
      ctx.lineTo(188, 260)
      ctx.lineTo(186, 276)
      ctx.lineTo(195, 276)
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.arc(190.5, 283, 2.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#10150f'
      ctx.font = 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('배전반', 205, 318)
      ctx.fillStyle = '#c9c0a0'
      ctx.font = '8px monospace'
      ctx.fillText('380V · 3φ', 205, 334)
      rust(148, 236, 114, 138, 3, 5, 0.18)
    }
    for (const [sx, sy] of [[146, 234], [264, 234], [146, 376], [264, 376]]) screw(sx, sy)

    // ===== 무전기 선반(탁자) =====
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(318, 436, 324, 6)
    rr(310, 418, 340, 18, 3, '#5a4a32', '#1a140c', 2)
    woodGrain(310, 418, 340, 18, 21, 3, 0.3)
    for (const lx of [326, 616]) rr(lx, 436, 12, 34, 2, '#3a2e1c', '#14100a', 1.5)

    // ===== 무전기 본체 =====
    shadowE(480, 422, 150, 5, 0.4)
    metalBody(330, 220, 300, 198, '#34423c', '#4c5e56', '#2a3630', 6, '#0e1410')
    // 도장 벗겨짐
    ctx.fillStyle = 'rgba(160,160,140,0.15)'
    ctx.beginPath()
    ctx.ellipse(612, 400, 12, 6, 0.3, 0, Math.PI * 2)
    ctx.ellipse(348, 404, 9, 4, -0.2, 0, Math.PI * 2)
    ctx.fill()
    // 스피커 그릴(둥근) — 화면 아래 왼쪽
    rr(346, 340, 160, 62, 5, '#0c1412', '#1c2a26', 2)
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = '#26332e'
      ctx.fillRect(354, 346 + i * 7, 144, 3)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.fillRect(354, 349 + i * 7, 144, 1)
    }
    // 화면(브라운관 느낌)
    rr(344, 232, 160, 94, 8, '#06100e', '#1c2c28', 3)
    const on = state.flags.radioOn
    const sg = ctx.createRadialGradient(424, 280, 6, 424, 280, 100)
    sg.addColorStop(0, on ? 'rgba(95,232,176,0.22)' : 'rgba(255,255,255,0.08)')
    sg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = sg
    ctx.fillRect(348, 236, 152, 86)
    // 격자 + 눈금
    ctx.strokeStyle = on ? 'rgba(95,232,176,0.18)' : 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 1
    for (let i = 1; i < 6; i++) {
      ctx.beginPath()
      ctx.moveTo(348 + i * 25.3, 238)
      ctx.lineTo(348 + i * 25.3, 322)
      ctx.stroke()
    }
    for (let i = 1; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(350, 238 + i * 21)
      ctx.lineTo(498, 238 + i * 21)
      ctx.stroke()
    }
    if (on) {
      ctx.strokeStyle = '#5fe8b0'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let x = 0; x < 148; x += 3) {
        const y = 280 + Math.sin(x * 0.18 + T() * 6) * (10 + Math.sin(x * 0.05 + T()) * 6)
        x ? ctx.lineTo(350 + x, y) : ctx.moveTo(350 + x, y)
      }
      ctx.stroke()
      ctx.fillStyle = '#5fe8b0'
      ctx.font = 'bold 9px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('14.231 MHz', 354, 250)
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.15)'
      ctx.fillRect(350, 242, 40, 3)
    }
    // 유리 반사
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    ctx.beginPath()
    ctx.moveTo(350, 236)
    ctx.lineTo(420, 236)
    ctx.lineTo(380, 322)
    ctx.lineTo(350, 322)
    ctx.fill()
    // 주파수 다이얼 눈금띠
    rr(344, 330, 160, 8, 2, '#10100c', '#3a3a30', 1)
    ctx.fillStyle = '#d8d0b0'
    for (let i = 0; i < 28; i++) ctx.fillRect(348 + i * 5.6, 332, 1, i % 4 === 0 ? 5 : 3)
    ctx.fillStyle = '#e04a3a'
    ctx.fillRect(348 + ((Math.sin(T() * 0.7) + 1) / 2) * 150, 331, 2, 7)
    // 손잡이 다이얼 3개(눈금 포함)
    for (let i = 0; i < 3; i++) {
      const cx = 548 + i * 28
      ctx.strokeStyle = 'rgba(220,210,170,0.5)'
      ctx.lineWidth = 1
      for (let k = 0; k < 9; k++) {
        const a = Math.PI * 0.8 + (k / 8) * Math.PI * 1.4
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * 15, 262 + Math.sin(a) * 15)
        ctx.lineTo(cx + Math.cos(a) * 18, 262 + Math.sin(a) * 18)
        ctx.stroke()
      }
      knob(cx, 262, 11, -0.9 + i * 0.7)
    }
    // 토글 스위치 + VU 미터
    for (let i = 0; i < 3; i++) {
      const tx = 552 + i * 24
      rr(tx - 7, 296, 14, 22, 3, '#10160f', '#2a342e', 1)
      ctx.strokeStyle = '#c8c8c0'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(tx, 308)
      ctx.lineTo(tx + (on && i < 2 ? 0 : 4), on && i < 2 ? 298 : 316)
      ctx.stroke()
    }
    rr(528, 340, 86, 50, 4, '#0c1412', '#2a3a34', 2)
    ctx.fillStyle = '#d8d0a8'
    ctx.fillRect(534, 346, 74, 22)
    ctx.strokeStyle = '#3a3a2a'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(571, 372, 30, Math.PI * 1.2, Math.PI * 1.8)
    ctx.stroke()
    ctx.strokeStyle = '#a02a2a'
    ctx.lineWidth = 1.5
    const nd = on ? -1.4 + Math.sin(T() * 9) * 0.3 : -2.2
    ctx.beginPath()
    ctx.moveTo(571, 370)
    ctx.lineTo(571 + Math.cos(nd) * 24, 370 + Math.sin(nd) * 24)
    ctx.stroke()
    // 상태 램프
    ctx.fillStyle = on ? '#ff5a3a' : '#4a1a16'
    ctx.beginPath()
    ctx.arc(600, 330, 4, 0, Math.PI * 2)
    ctx.fill()
    if (on) {
      const lg = ctx.createRadialGradient(600, 330, 1, 600, 330, 16)
      lg.addColorStop(0, 'rgba(255,90,58,0.6)')
      lg.addColorStop(1, 'rgba(255,90,58,0)')
      ctx.fillStyle = lg
      ctx.fillRect(580, 310, 40, 40)
    }
    // 안테나 케이블과 헤드셋
    ctx.strokeStyle = '#141410'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(610, 220)
    ctx.quadraticCurveTo(620, 130, 590, 50)
    ctx.stroke()
    ctx.strokeStyle = '#2a2a24'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(404, 214, 22, Math.PI, 0)
    ctx.stroke()
    for (const hx of [380, 428]) rr(hx - 6, 208, 12, 18, 4, '#1a1a16', '#0a0a08', 1)
    for (const [sx, sy] of [[336, 226], [624, 226], [336, 412], [624, 412]]) screw(sx, sy)

    // ===== 녹음기 =====
    shadowE(725, 424, 70, 5, 0.35)
    metalBody(660, 328, 134, 92, '#2c3a34', '#3e4e46', '#222c28', 5, '#0e1410')
    rr(670, 336, 114, 44, 4, '#0c1412', '#1c2a26', 2)
    for (const x of [694, 760]) {
      ctx.fillStyle = '#e8dcb8'
      ctx.beginPath()
      ctx.arc(x, 358, 17, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1a1814'
      ctx.beginPath()
      ctx.arc(x, 358, 13, 0, Math.PI * 2)
      ctx.fill()
      const a = T() * (state.flags.tapePlayed ? 3 : 0)
      ctx.strokeStyle = '#c8c8c0'
      ctx.lineWidth = 2.5
      for (let k = 0; k < 3; k++) {
        const aa = a + (k / 3) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(x, 358)
        ctx.lineTo(x + Math.cos(aa) * 11, 358 + Math.sin(aa) * 11)
        ctx.stroke()
      }
      ctx.fillStyle = '#8a8f8a'
      ctx.beginPath()
      ctx.arc(x, 358, 3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.strokeStyle = '#3a2a1a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(694, 375)
    ctx.lineTo(727, 372)
    ctx.lineTo(760, 375)
    ctx.stroke()
    // 버튼 줄
    const btn = ['◀◀', '▶', '■', '●']
    for (let i = 0; i < 4; i++) {
      rr(670 + i * 29, 388, 26, 14, 2, i === 3 ? '#8a2a2a' : '#4a5650', '#0a0e0c', 1.5)
      ctx.fillStyle = '#e0e0d0'
      ctx.font = '8px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(btn[i], 683 + i * 29, 398)
    }
    ctx.fillStyle = state.flags.tapePlayed ? '#3aff8a' : '#2a3a30'
    ctx.beginPath()
    ctx.arc(780, 346, 2.5, 0, Math.PI * 2)
    ctx.fill()
    // 녹음기 라벨
    rr(672, 406, 70, 9, 1, '#d8d0b0')
    ctx.fillStyle = '#3a2a10'
    ctx.font = 'bold 6px sans-serif'
    ctx.fillText('MAGNITOFON · 1962', 707, 413)
    rust(660, 328, 134, 90, 31, 3, 0.1)

    // ===== 지도 =====
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(664, 104, 190, 170)
    rr(660, 100, 190, 170, 2, vGrad(100, 170, ['#e0d6b4', '#cbbf98']), '#4a3a20', 2)
    // 접힌 자국
    ctx.strokeStyle = 'rgba(80,60,30,0.25)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(755, 100)
    ctx.lineTo(755, 270)
    ctx.moveTo(660, 185)
    ctx.lineTo(850, 185)
    ctx.stroke()
    // 등고선
    ctx.strokeStyle = 'rgba(120,90,50,0.45)'
    ctx.lineWidth = 1
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.ellipse(715 + i * 3, 150 + i * 2, 50 - i * 12, 26 - i * 6, -0.4, 0, Math.PI * 2)
      ctx.stroke()
    }
    // 강
    ctx.strokeStyle = 'rgba(70,110,150,0.7)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(672, 238)
    ctx.bezierCurveTo(710, 200, 740, 240, 780, 214)
    ctx.bezierCurveTo(810, 196, 820, 150, 846, 130)
    ctx.stroke()
    ctx.strokeStyle = '#8a7a52'
    ctx.lineWidth = 1
    for (let i = 0; i < 6; i++) {
      ctx.beginPath()
      ctx.moveTo(668, 118 + i * 24)
      ctx.lineTo(842, 118 + i * 24)
      ctx.stroke()
    }
    for (let i = 0; i < 7; i++) {
      ctx.beginPath()
      ctx.moveTo(680 + i * 26, 106)
      ctx.lineTo(680 + i * 26, 262)
      ctx.stroke()
    }
    // 폭발 지점
    const pr = 20 + Math.sin(T() * 3) * 2
    ctx.fillStyle = 'rgba(196,42,42,0.9)'
    ctx.beginPath()
    ctx.arc(760, 186, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#c42a2a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(760, 186, pr, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(760, 156)
    ctx.lineTo(760, 216)
    ctx.moveTo(730, 186)
    ctx.lineTo(790, 186)
    ctx.stroke()
    // 방위표
    ctx.strokeStyle = '#4a3a20'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(830, 124, 11, 0, Math.PI * 2)
    ctx.moveTo(830, 108)
    ctx.lineTo(830, 140)
    ctx.stroke()
    ctx.fillStyle = '#9a2a2a'
    ctx.beginPath()
    ctx.moveTo(830, 108)
    ctx.lineTo(826, 124)
    ctx.lineTo(834, 124)
    ctx.fill()
    ctx.fillStyle = '#3a2a10'
    ctx.font = 'bold 8px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('N', 830, 105)
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText('1908.6.30', 760, 236)
    ctx.font = '8px monospace'
    ctx.fillText('60°55′N 101°57′E', 760, 250)
    // 압정과 테이프
    for (const [px, py, c] of [[668, 106, '#d03a2a'], [842, 106, '#3a6ac0']]) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.beginPath()
      ctx.arc(px + 2, py + 3, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(px, py, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      ctx.fillRect(px - 2, py - 3, 2, 2)
    }
    ctx.fillStyle = 'rgba(230,220,170,0.55)'
    ctx.fillRect(660, 262, 26, 10)
    ctx.fillRect(824, 262, 26, 10)

    // 문
    door(850, 290, 88, 180, '#3c4038', '숙소')
    door(14, 290, 88, 180, '#3c4038', '기록실')
    lamp(480, 80, 280, 0.42)
  }

  // ---------- 기록 보관실 ----------
  function drawArchive(state) {
    skyGradient('#1e2428', '#2a3038', 470)
    ctx.fillStyle = 'rgba(0,0,0,0.2)'
    ctx.fillRect(0, 420, W, 50)
    floor(470, '#34382e', '#1c1e18')

    // ===== 책장 =====
    shadowE(175, 474, 150, 9, 0.35)
    rr(40, 120, 270, 350, 3, hGrad(40, 270, ['#3a2c1a', '#523e28', '#3a2c1a']), '#14100a', 3)
    rr(52, 132, 246, 326, 2, '#1a1208')
    const spines = ['#6a3a2a', '#3a4a5a', '#5a5a32', '#4a2a3a', '#2a4a3a', '#7a6a3a', '#3a3a4a']
    for (let r = 0; r < 4; r++) {
      const by = 160 + r * 80
      let x = 56
      let i = 0
      while (x < 290) {
        const w = 9 + Math.floor(hash(i, r, 7) * 11)
        const h = 38 + hash(i, r, 1) * 26
        const col = spines[Math.floor(hash(i, r, 2) * spines.length)]
        // 한 권은 비스듬히 기대어 있다
        const lean = i === 6 && r === 1 ? -0.22 : 0
        ctx.save()
        ctx.translate(x + w / 2, by)
        ctx.rotate(lean)
        ctx.fillStyle = col
        ctx.fillRect(-w / 2, -h, w, h)
        ctx.fillStyle = 'rgba(255,255,255,0.12)'
        ctx.fillRect(-w / 2, -h, 2, h)
        ctx.fillStyle = 'rgba(0,0,0,0.3)'
        ctx.fillRect(w / 2 - 2, -h, 2, h)
        ctx.fillStyle = '#d8c890'
        ctx.fillRect(-w / 2, -h + 6, w, 2)
        ctx.fillRect(-w / 2, -h + 10, w, 1)
        if (hash(i, r, 4) > 0.5) {
          ctx.fillStyle = '#e8e0c0'
          ctx.fillRect(-w / 2 + 2, -h / 2 - 3, w - 4, 8)
        }
        ctx.restore()
        x += w + (lean ? 12 : 1)
        i++
        if (r === 2 && x > 200 && x < 230) x += 26 // 빈 자리(꺼내 간 책)
      }
      ctx.fillStyle = vGrad(by, 7, ['#6a5030', '#2a1e0e'])
      ctx.fillRect(48, by, 254, 7)
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.fillRect(52, by + 7, 246, 3)
    }
    // 바닥 칸: 문서 상자들
    for (const [bx, bw, lab] of [[58, 70, 'Д-1961'], [132, 70, 'Д-1962'], [206, 80, 'ЗАКР.']]) {
      rr(bx, 410, bw, 46, 2, '#8a7a52', '#3a2e18', 1.5)
      ctx.fillStyle = 'rgba(0,0,0,0.2)'
      ctx.fillRect(bx, 410, bw, 6)
      rr(bx + bw / 2 - 20, 426, 40, 16, 1, '#e0d8b8', '#4a3a20', 1)
      ctx.fillStyle = '#3a2a10'
      ctx.font = 'bold 8px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(lab, bx + bw / 2, 437)
    }
    // 거미줄과 먼지
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.lineWidth = 0.8
    for (let k = 0; k < 5; k++) {
      ctx.beginPath()
      ctx.moveTo(54, 134)
      ctx.lineTo(54 + k * 14, 134 + (4 - k) * 12)
      ctx.stroke()
    }
    for (let k = 1; k < 4; k++) {
      ctx.beginPath()
      ctx.arc(54, 134, k * 16, 0, Math.PI / 2)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(40, 120, 270, 8)

    // ===== 스크린 =====
    ctx.fillStyle = vGrad(72, 14, ['#6a6a60', '#2a2a24'])
    ctx.fillRect(330, 70, 290, 14)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fillRect(330, 72, 290, 2)
    for (const ex of [330, 620]) {
      ctx.fillStyle = '#14140f'
      ctx.fillRect(ex - 3, 68, 6, 18)
    }
    ctx.strokeStyle = '#14140f'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(334, 70)
    ctx.lineTo(334, 40)
    ctx.moveTo(616, 70)
    ctx.lineTo(616, 40)
    ctx.stroke()
    rr(336, 84, 278, 170, 2, '#c8c8bc', '#1a1a14', 3)
    // 천 결
    ctx.strokeStyle = 'rgba(0,0,0,0.04)'
    ctx.lineWidth = 1
    for (let x = 340; x < 612; x += 4) {
      ctx.beginPath()
      ctx.moveTo(x, 88)
      ctx.lineTo(x, 250)
      ctx.stroke()
    }
    rr(340, 88, 270, 162, 1, vGrad(88, 162, ['#e4e4d8', '#cfcfc2']))
    if (state.flags.slideShown) {
      ctx.fillStyle = '#10161a'
      ctx.fillRect(348, 92, 254, 154)
      ctx.fillStyle = '#e8f2f0'
      ctx.font = 'bold 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('1908.06.30  07:14', 475, 120)
      ctx.strokeStyle = '#ff7a4a'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(475, 175, 26 + Math.sin(T() * 4) * 3, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(380, 220)
      ctx.lineTo(475, 175)
      ctx.lineTo(570, 220)
      ctx.stroke()
      ctx.fillStyle = '#9fd4c8'
      ctx.font = '11px sans-serif'
      ctx.fillText('— 신호 발신: 미래 → 과거 —', 475, 236)
      ctx.fillStyle = 'rgba(255,255,255,0.04)'
      for (let y = 94; y < 244; y += 3) ctx.fillRect(348, y, 254, 1)
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.05)'
      ctx.fillRect(348, 92, 254, 154)
      // 주름 그림자
      ctx.strokeStyle = 'rgba(0,0,0,0.07)'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(400, 90)
      ctx.quadraticCurveTo(410, 170, 396, 250)
      ctx.moveTo(530, 90)
      ctx.quadraticCurveTo(520, 170, 534, 250)
      ctx.stroke()
    }
    // 당김 줄 + 고리
    ctx.strokeStyle = '#c8b890'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(475, 254)
    ctx.lineTo(475, 268)
    ctx.stroke()
    ctx.fillStyle = '#8a7a52'
    ctx.beginPath()
    ctx.arc(475, 272, 5, 0, Math.PI * 2)
    ctx.fill()

    // ===== 영사기와 탁자 =====
    shadowE(440, 446, 100, 6, 0.35)
    rr(326, 300, 228, 20, 3, '#5a4a32', '#1a140c', 2)
    woodGrain(326, 300, 228, 20, 41, 3, 0.3)
    for (const lx of [348, 516]) {
      rr(lx, 320, 14, 124, 2, hGrad(lx, 14, ['#2a2014', '#4a3a22', '#2a2014']), '#14100a', 1.5)
    }
    rr(348, 372, 182, 8, 2, '#3a2e1c', '#14100a', 1)
    // 필름 상자
    rr(374, 384, 60, 28, 2, '#46504c', '#0e1410', 1.5)
    ctx.fillStyle = '#d8d0b0'
    ctx.fillRect(382, 392, 44, 10)
    // 영사기 본체
    metalBody(388, 264, 124, 38, '#3a443f', '#566560', '#2a342f', 4, '#0e1410')
    // 필름 릴 두 개 (상판)
    const spin = state.flags.slideShown ? T() * 3 : 0
    for (const rx of [420, 458]) {
      ctx.fillStyle = '#1a1c18'
      ctx.beginPath()
      ctx.arc(rx, 248, 17, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#8a8f8a'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = '#0c0e0c'
      ctx.beginPath()
      ctx.arc(rx, 248, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#6a6a60'
      ctx.lineWidth = 2
      for (let k = 0; k < 3; k++) {
        const a = spin + (k / 3) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(rx, 248)
        ctx.lineTo(rx + Math.cos(a) * 15, 248 + Math.sin(a) * 15)
        ctx.stroke()
      }
    }
    // 필름 가닥
    ctx.strokeStyle = '#1a1814'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(432, 262)
    ctx.quadraticCurveTo(444, 276, 456, 262)
    ctx.stroke()
    // 렌즈 경통
    rr(504, 272, 26, 22, 3, hGrad(504, 26, ['#2a2e2a', '#7a827a', '#2a2e2a']), '#0e1410', 1.5)
    ctx.fillStyle = state.flags.slideShown ? '#fff0b0' : '#2a4a5a'
    ctx.beginPath()
    ctx.ellipse(531, 283, 4, 9, 0, 0, Math.PI * 2)
    ctx.fill()
    // 환기구와 켜짐 램프
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#0c100e'
      ctx.fillRect(396 + i * 8, 292, 5, 6)
    }
    ctx.fillStyle = state.flags.slideShown ? '#3aff8a' : '#2a3a30'
    ctx.beginPath()
    ctx.arc(492, 296, 2.5, 0, Math.PI * 2)
    ctx.fill()
    if (state.flags.slideShown) {
      const lg = ctx.createLinearGradient(531, 283, 475, 90)
      lg.addColorStop(0, 'rgba(255,240,180,0.35)')
      lg.addColorStop(1, 'rgba(255,240,180,0.05)')
      ctx.fillStyle = lg
      ctx.beginPath()
      ctx.moveTo(531, 283)
      ctx.lineTo(610, 96)
      ctx.lineTo(344, 96)
      ctx.closePath()
      ctx.fill()
    }

    // ===== 캐비닛 =====
    shadowE(795, 474, 104, 8, 0.35)
    metalBody(700, 150, 190, 320, '#3a4640', '#56665e', '#2e3a34', 4, '#101814')
    for (let i = 0; i < 4; i++) {
      const dy = 164 + i * 74
      const ajar = state.flags.cabinetOpened && i === 1
      if (ajar) {
        // 열려 있는 서랍: 서류가 삐져나온다
        rr(708, dy + 18, 174, 52, 3, '#0e1410', '#050806', 2)
        paper(720, dy + 8, 70, 40, -0.05, true)
        paper(800, dy + 4, 60, 44, 0.06, true)
        rr(712, dy + 40, 166, 30, 3, hGrad(712, 166, ['#3a4640', '#50605a', '#34403a']), '#0e1410', 2)
      } else {
        rr(712, dy, 166, 62, 3, hGrad(712, 166, ['#34403a', '#4a5a52', '#2e3a34']), '#0e1410', 2)
        ctx.fillStyle = 'rgba(255,255,255,0.08)'
        ctx.fillRect(715, dy + 2, 160, 2)
        // 라벨 홀더
        rr(750, dy + 8, 90, 18, 1, '#8a8f8a', '#2a2e2a', 1)
        rr(753, dy + 10, 84, 14, 1, '#e0d8b8')
        ctx.fillStyle = '#3a2a10'
        ctx.font = 'bold 8px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(['1960–61', '1962', '1963 · 폐쇄', '기밀'][i], 795, dy + 21)
        // 손잡이
        rr(768, dy + 36, 54, 10, 4, hGrad(768, 54, ['#6a6a62', '#d8d8d0', '#6a6a62']), '#1a1a16', 1.5)
        ctx.fillStyle = '#1a1a16'
        ctx.fillRect(772, dy + 46, 4, 3)
        ctx.fillRect(814, dy + 46, 4, 3)
      }
    }
    // 잠금 막대 + LED
    rr(878, 160, 6, 294, 2, '#1c2420', '#0a0e0c', 1)
    ctx.fillStyle = state.flags.cabinetOpened ? '#3aff6a' : '#d03a2a'
    ctx.beginPath()
    ctx.arc(868, 168, 5, 0, Math.PI * 2)
    ctx.fill()
    // 기밀 도장
    ctx.save()
    ctx.translate(722, 150)
    ctx.rotate(-0.12)
    ctx.strokeStyle = 'rgba(180,40,40,0.55)'
    ctx.lineWidth = 2
    ctx.strokeRect(-2, -14, 54, 14)
    ctx.fillStyle = 'rgba(180,40,40,0.55)'
    ctx.font = 'bold 10px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('СЕКРЕТНО', 25, -4)
    ctx.restore()
    rust(700, 380, 190, 90, 51, 8, 0.2)
    scratches(702, 160, 186, 300, 52, 10)
    for (const [sx, sy] of [[706, 156], [884, 156], [706, 464], [884, 464]]) screw(sx, sy, 2.5)

    // 문
    door(590, 330, 80, 140, '#34382e', '무전실')
    lamp(520, 70, 300, 0.42)
  }

  // ---------- 로비: 책상 · 금고 · 액자 · 엘리베이터에 덧그리는 디테일 ----------
  function detailLobby(state) {
    const t = T()
    // 책상 — 나뭇결, 앞판 장식, 서랍 자물쇠, 책상 위 소품
    woodGrain(320, 400, 220, 14, 61, 3, 0.3)
    woodGrain(330, 414, 200, 76, 62, 9, 0.14)
    ctx.fillStyle = 'rgba(255,230,180,0.1)'
    ctx.fillRect(322, 401, 216, 2)
    ctx.fillStyle = '#3a2818'
    ctx.fillRect(322, 414, 8, 82)
    ctx.fillRect(530, 414, 8, 82)
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.fillRect(322, 414, 2, 82)
    // 서랍 아래칸(손잡이만 있는 가짜 서랍) + 놋쇠 열쇠구멍
    ctx.strokeStyle = '#2a1a10'
    ctx.lineWidth = 2
    ctx.strokeRect(350, 468, 160, 18)
    rr(424, 472, 12, 10, 2, '#c9a227', '#2a1a08', 1)
    ctx.fillStyle = '#2a1a08'
    ctx.fillRect(429, 475, 2, 5)
    // 압지(가죽 깔개)와 서류
    rr(396, 392, 64, 8, 1, '#2a3a2a')
    for (let i = 0; i < 3; i++) {
      ctx.save()
      ctx.translate(372 + i * 3, 396 - i * 1.5)
      ctx.rotate(-0.08 + i * 0.05)
      ctx.fillStyle = i === 2 ? '#e8e0c0' : '#d0c8a8'
      ctx.fillRect(-24, -6, 48, 8)
      ctx.restore()
    }
    ctx.strokeStyle = 'rgba(60,50,30,0.5)'
    ctx.lineWidth = 1
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo(356, 390 + i * 2.2)
      ctx.lineTo(386, 389 + i * 2.2)
      ctx.stroke()
    }
    // 머그컵: 손잡이 + 김
    ctx.strokeStyle = '#7a7a84'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(486, 391, 5, -Math.PI / 2, Math.PI / 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(40,24,10,0.7)'
    ctx.fillRect(471, 383, 12, 3)
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = `rgba(230,230,230,${0.18 - i * 0.05})`
      ctx.lineWidth = 2
      ctx.beginPath()
      const sx = 474 + i * 6
      ctx.moveTo(sx, 380)
      ctx.quadraticCurveTo(sx + Math.sin(t * 2 + i) * 5, 368, sx - 2, 356 - i * 4)
      ctx.stroke()
    }
    // 책상 스탠드 불빛과 다이얼 전화기
    const lg = ctx.createRadialGradient(512, 384, 3, 512, 400, 70)
    lg.addColorStop(0, 'rgba(255,220,130,0.28)')
    lg.addColorStop(1, 'rgba(255,220,130,0)')
    ctx.fillStyle = lg
    ctx.fillRect(440, 340, 140, 100)
    ctx.fillStyle = '#2a3a2a'
    ctx.fillRect(496, 394, 34, 8)
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(498, 395, 30, 1.5)

    // 금고 — 경첩, 리벳, 브랜드 판, 다이얼 눈금 숫자, 레버 손잡이
    if (!state.flags.safeOpened) {
      for (const hy of [252, 350]) {
        rr(94, hy, 10, 22, 2, '#7a838c', '#14181c', 1.5)
        ctx.fillStyle = '#14181c'
        ctx.fillRect(94, hy + 10, 10, 2)
      }
      ctx.fillStyle = '#9aa5b0'
      ctx.font = 'bold 8px monospace'
      ctx.textAlign = 'center'
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
        ctx.fillText(String(i * 10), 160 + Math.cos(a) * 33, 303 + Math.sin(a) * 33)
      }
      // 레버
      ctx.strokeStyle = '#1a2026'
      ctx.lineWidth = 6
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(160, 300)
      ctx.lineTo(188, 312)
      ctx.stroke()
      ctx.lineCap = 'butt'
      ctx.strokeStyle = '#b8c2cc'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(160, 299)
      ctx.lineTo(187, 310)
      ctx.stroke()
      rr(128, 250, 64, 14, 2, '#1e242a', '#555', 1)
      ctx.fillStyle = '#c8b060'
      ctx.font = 'bold 8px sans-serif'
      ctx.fillText('СЕЙФ № 4', 160, 260)
    } else {
      // 열린 금고 안: 선반과 서류 뭉치
      ctx.fillStyle = '#2a323a'
      ctx.fillRect(112, 300, 96, 4)
      paper(120, 282, 40, 18, -0.04, true)
      ctx.fillStyle = '#6a5a3a'
      ctx.fillRect(168, 276, 34, 24)
    }
    for (const [sx, sy] of [[108, 238], [212, 238], [108, 382], [212, 382]]) screw(sx, sy, 2.5)
    scratches(104, 236, 112, 150, 71, 8)

    // 액자 유리 반사와 못
    ctx.save()
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.moveTo(620, 142)
    ctx.lineTo(660, 142)
    ctx.lineTo(626, 222)
    ctx.lineTo(620, 222)
    ctx.fill()
    ctx.fillStyle = '#6a6a62'
    ctx.beginPath()
    ctx.arc(675, 128, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#2a2016'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(675, 128)
    ctx.lineTo(642, 140)
    ctx.moveTo(675, 128)
    ctx.lineTo(708, 140)
    ctx.stroke()
    ctx.restore()

    // 엘리베이터 — 스테인리스 결, 흠집, 안전 띠, 층 표시 화살표
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'
    ctx.lineWidth = 1
    for (let x = 774; x < 906; x += 5) {
      if (x > 838 && x < 846) continue
      ctx.beginPath()
      ctx.moveTo(x, 162)
      ctx.lineTo(x, 494)
      ctx.stroke()
    }
    scratches(768, 160, 144, 336, 81, 14)
    ctx.fillStyle = '#d8b030'
    for (let i = 0; i < 12; i++) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(768, 484, 144, 12)
      ctx.clip()
      ctx.beginPath()
      ctx.moveTo(768 + i * 14, 496)
      ctx.lineTo(768 + i * 14 + 7, 496)
      ctx.lineTo(768 + i * 14 + 19, 484)
      ctx.lineTo(768 + i * 14 + 12, 484)
      ctx.fill()
      ctx.restore()
    }
    rr(766, 480, 148, 2, 0, '#0e1012')
    // 위 층표시 화살표
    ctx.fillStyle = state.flags.elevatorPowered ? '#4dff88' : '#5a2a2a'
    ctx.beginPath()
    ctx.moveTo(886, 124)
    ctx.lineTo(894, 132)
    ctx.lineTo(878, 132)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(886, 140)
    ctx.lineTo(878, 134)
    ctx.lineTo(894, 134)
    ctx.fill()
    // 문틀 볼트
    for (const [sx, sy] of [[756, 146], [924, 146], [756, 514], [924, 514]]) screw(sx, sy, 2.5)
    // 호출 패널 위의 작은 라벨
    ctx.fillStyle = '#d8d0b0'
    ctx.font = 'bold 6px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('B1', 942, 276)
  }

  // ---------- 지하 실험실 중앙 장치에 덧그리는 디테일 ----------
  function detailLab() {
    const t = T()
    // 장치 받침: 두툼한 판 + 리벳 + 발판
    rr(384, 464, 192, 12, 3, '#1a2a28', '#0a1412', 2)
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = '#3a5a52'
      ctx.beginPath()
      ctx.arc(396 + i * 21, 470, 2, 0, Math.PI * 2)
      ctx.fill()
    }
    // 본체 위 하이라이트, 패널 줄, 게이지
    ctx.fillStyle = 'rgba(160,255,230,0.12)'
    ctx.fillRect(399, 383, 162, 3)
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(480, 410)
    ctx.lineTo(480, 468)
    ctx.moveTo(399, 438)
    ctx.lineTo(561, 438)
    ctx.stroke()
    for (const gx of [424, 536]) {
      ctx.fillStyle = '#0a1412'
      ctx.beginPath()
      ctx.arc(gx, 424, 11, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#4a7a6c'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.strokeStyle = '#7dffd4'
      ctx.lineWidth = 1.5
      const a = -2.3 + (Math.sin(t * 1.3 + gx) + 1) * 0.9
      ctx.beginPath()
      ctx.moveTo(gx, 424)
      ctx.lineTo(gx + Math.cos(a) * 9, 424 + Math.sin(a) * 9)
      ctx.stroke()
    }
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = (Math.floor(t * 2) + i) % 5 === 0 ? '#ffd36b' : '#3a3a2a'
      ctx.fillRect(448 + i * 14, 448, 8, 8)
    }
    // 기둥을 감는 코일과 보조 지지대
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i % 2 ? '#b87333' : '#8a5a2a'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.ellipse(480, 312 + i * 11, 18, 4, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.strokeStyle = '#2a403c'
    ctx.lineWidth = 5
    for (const sgn of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(480 + sgn * 12, 380)
      ctx.lineTo(480 + sgn * 38, 330)
      ctx.lineTo(480 + sgn * 24, 300)
      ctx.stroke()
    }
    // 바닥으로 이어지는 굵은 케이블
    ctx.lineWidth = 6
    for (const [x0, x1] of [[396, 330], [564, 640]]) {
      ctx.strokeStyle = '#0c1a18'
      ctx.beginPath()
      ctx.moveTo(x0, 440)
      ctx.bezierCurveTo((x0 + x1) / 2, 500, x1, 470, x1, 520)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(125,255,212,0.25)'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.lineWidth = 6
    }
    // 궤도 링에 맞춰 도는 작은 위성 입자
    for (let i = 0; i < 3; i++) {
      const a = t * (1.4 + i * 0.6) + i * 2
      ctx.fillStyle = '#d8fff4'
      ctx.beginPath()
      ctx.arc(480 + Math.cos(a) * (62 - i * 10), 262 + Math.sin(a) * (22 + i * 12), 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  return { drawLobbyDoor, drawDorm, drawRadio, drawArchive, detailLobby, detailLab }
}
