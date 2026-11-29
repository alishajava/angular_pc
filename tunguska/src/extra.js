// 퉁구스카의 비밀 — 추가 구역(숙소 · 무전실 · 기록실)의 배경 그림. 모두 캔버스로 그린다.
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
    const g = ctx.createRadialGradient(x, y + 6, 4, x, y + 120, r)
    g.addColorStop(0, `rgba(255,225,150,${a * fl})`)
    g.addColorStop(1, 'rgba(255,225,150,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  const door = (x, y, w, h, color = '#3a3a30', label = '') => {
    rr(x, y, w, h, 4, color, '#14140f', 3)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(x + 8, y + 10, w - 16, h * 0.42)
    ctx.fillRect(x + 8, y + h * 0.55, w - 16, h * 0.38)
    ctx.fillStyle = '#c9a227'
    ctx.beginPath()
    ctx.arc(x + w - 14, y + h * 0.55, 4, 0, Math.PI * 2)
    ctx.fill()
    if (label) {
      ctx.fillStyle = '#d8d0b0'
      ctx.font = 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, x + w / 2, y - 8)
    }
  }

  // 로비에 덧그리는 숙소 문
  function drawLobbyDoor() {
    door(560, 300, 92, 172, '#42453a', '숙소')
  }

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
    floor(470, '#4a4434', '#2a281c')
    // 이층 침대
    rr(60, 270, 240, 200, 4, '#3a3226', '#14100c', 3)
    rr(70, 300, 220, 26, 4, '#7a2e2e', '#3a1414', 2)
    rr(70, 400, 220, 26, 4, '#4a5a6a', '#1c2430', 2)
    ctx.fillStyle = '#e0d8c0'
    ctx.fillRect(76, 292, 56, 14)
    ctx.fillRect(76, 392, 56, 14)
    // 침대 위 공책(일기)
    rr(200, 384, 56, 14, 2, '#d8cfae', '#6a5a3a', 1.5)
    ctx.fillStyle = '#6a5a3a'
    ctx.fillRect(206, 389, 44, 2)
    // 달력 (6월 30일에 빨간 동그라미)
    rr(360, 110, 120, 140, 4, '#e8e2cc', '#6a5a3a', 3)
    ctx.fillStyle = '#9a2a2a'
    ctx.fillRect(360, 110, 120, 24)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 14px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('6 月', 420, 128)
    ctx.fillStyle = '#4a4030'
    ctx.font = '11px sans-serif'
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) ctx.fillText(String(r * 6 + c + 1), 372 + c * 20, 154 + r * 20)
    ctx.strokeStyle = '#c42a2a'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(372 + 5 * 20 - 8 + 8, 154 + 4 * 20 - 4, 11, 0, Math.PI * 2)
    ctx.stroke()
    // 사물함
    rr(700, 200, 130, 270, 4, '#4a5a52', '#1a2420', 3)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    for (let i = 0; i < 3; i++) ctx.fillRect(710, 214 + i * 82, 110, 6)
    rr(704, 330, 122, 28, 3, '#2a3a32', '#0e1612', 2)
    ctx.fillStyle = state.flags.lockerOpened ? '#3a8a4a' : '#c9a227'
    ctx.fillRect(752, 338, 26, 12)
    ctx.fillStyle = '#10150f'
    ctx.font = 'bold 10px sans-serif'
    ctx.fillText(state.flags.lockerOpened ? 'OPEN' : '■■■■', 765, 347)
    // 문 두 개
    door(330, 300, 92, 170, '#3c3e34', '로비')
    door(560, 300, 92, 170, '#3c3e34', '무전실')
    // 얼어붙은 작은 창
    rr(560, 90, 110, 80, 3, '#2a3a4a', '#14100c', 3)
    ctx.fillStyle = 'rgba(200,225,245,0.15)'
    ctx.fillRect(564, 94, 102, 72)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 1
    for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.moveTo(566 + i * 10, 166); ctx.lineTo(566 + i * 10 + hash(i, 1) * 14 - 7, 100 + hash(i, 2) * 40); ctx.stroke() }
    lamp(240, 86, 280, 0.45)
  }

  function drawRadio(state) {
    skyGradient('#222a2c', '#2e3a38', 470)
    ctx.fillStyle = 'rgba(255,255,255,0.035)'
    for (let x = 0; x < W; x += 60) ctx.fillRect(x, 0, 3, 470)
    floor(470, '#3a4036', '#20241e')
    // 벽 패널 (퓨즈함)
    rr(140, 230, 130, 150, 4, '#46524c', '#101814', 3)
    ctx.strokeStyle = state.flags.panelOpened ? '#2a6a3a' : '#16201c'
    ctx.lineWidth = 3
    ctx.strokeRect(152, 242, 106, 126)
    ctx.fillStyle = '#c9a227'
    for (const [x, y] of [[160, 250], [250, 250], [160, 360], [250, 360]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill() }
    ctx.fillStyle = '#10150f'
    ctx.font = 'bold 12px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(state.flags.panelOpened ? '배전반 (열림)' : '배전반', 205, 306)
    // 무전기 본체
    rr(330, 220, 300, 200, 6, '#3a4640', '#0e1410', 4)
    rr(348, 238, 150, 80, 4, '#0e1a18', '#1c2c28', 2)
    const on = state.flags.radioOn
    if (on) {
      ctx.strokeStyle = '#5fe8b0'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let x = 0; x < 150; x += 3) {
        const y = 278 + Math.sin(x * 0.18 + T() * 6) * (10 + Math.sin(x * 0.05 + T()) * 6)
        x ? ctx.lineTo(348 + x, y) : ctx.moveTo(348 + x, y)
      }
      ctx.stroke()
      ctx.fillStyle = 'rgba(95,232,176,0.12)'
      ctx.fillRect(348, 238, 150, 80)
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.05)'
      ctx.fillRect(348, 238, 150, 80)
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#c9a227'
      ctx.beginPath()
      ctx.arc(540 + i * 28, 262, 11, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#14140f'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(540 + i * 28, 262)
      ctx.lineTo(540 + i * 28 + 7, 254)
      ctx.stroke()
    }
    ctx.fillStyle = on ? '#e84a3a' : '#4a1a16'
    ctx.beginPath()
    ctx.arc(590, 330, 7, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 8; i++) ctx.fillRect(360 + i * 14, 340, 8, 60)
    // 녹음기
    rr(660, 330, 130, 90, 5, '#2a3430', '#0e1410', 3)
    for (const x of [690, 750]) {
      ctx.fillStyle = '#111a16'
      ctx.beginPath()
      ctx.arc(x, 368, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#8a9a90'
      ctx.lineWidth = 2
      ctx.beginPath()
      const a = T() * (state.flags.tapePlayed ? 3 : 0)
      ctx.moveTo(x, 368)
      ctx.lineTo(x + Math.cos(a) * 18, 368 + Math.sin(a) * 18)
      ctx.stroke()
    }
    // 지도
    rr(660, 100, 190, 170, 3, '#d8cfae', '#4a3a20', 3)
    ctx.strokeStyle = '#8a7a52'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(670, 118 + i * 24); ctx.lineTo(840, 118 + i * 24); ctx.stroke() }
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(680 + i * 26, 108); ctx.lineTo(680 + i * 26, 262); ctx.stroke() }
    ctx.fillStyle = '#c42a2a'
    ctx.beginPath()
    ctx.arc(760, 186, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#c42a2a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(760, 186, 20, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#3a2a10'
    ctx.font = 'bold 11px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('1908.6.30', 760, 232)
    // 문
    door(850, 290, 88, 180, '#3c4038', '숙소')
    door(14, 290, 88, 180, '#3c4038', '기록실')
    lamp(480, 80, 280, 0.42)
  }

  function drawArchive(state) {
    skyGradient('#1e2428', '#2a3038', 470)
    floor(470, '#34382e', '#1c1e18')
    // 책장
    rr(40, 120, 270, 350, 3, '#4a3a26', '#14100a', 3)
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = '#2a2014'
      ctx.fillRect(48, 160 + r * 80, 254, 6)
      for (let i = 0; i < 14; i++) {
        const h = 40 + hash(i, r, 1) * 24
        ctx.fillStyle = ['#6a3a2a', '#3a4a5a', '#5a5a32', '#4a2a3a', '#2a4a3a'][Math.floor(hash(i, r, 2) * 5)]
        ctx.fillRect(54 + i * 17.5, 160 + r * 80 - h, 14, h)
      }
    }
    // 스크린
    rr(340, 80, 270, 170, 3, '#d8d8cc', '#1a1a14', 4)
    if (state.flags.slideShown) {
      ctx.fillStyle = '#10161a'
      ctx.fillRect(348, 88, 254, 154)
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
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.06)'
      ctx.fillRect(348, 88, 254, 154)
    }
    // 영사기와 탁자
    rr(330, 300, 220, 20, 3, '#5a4a32', '#1a140c', 3)
    rr(350, 320, 14, 120, 2, '#3a2e1c')
    rr(516, 320, 14, 120, 2, '#3a2e1c')
    rr(390, 262, 120, 40, 4, '#46504c', '#0e1410', 3)
    ctx.fillStyle = '#c9a227'
    ctx.beginPath()
    ctx.arc(500, 282, 11, 0, Math.PI * 2)
    ctx.fill()
    if (state.flags.slideShown) {
      ctx.fillStyle = 'rgba(255,240,180,0.18)'
      ctx.beginPath()
      ctx.moveTo(500, 282)
      ctx.lineTo(600, 90)
      ctx.lineTo(350, 90)
      ctx.closePath()
      ctx.fill()
    }
    // 캐비닛
    rr(700, 150, 190, 320, 4, '#46524c', '#101814', 3)
    for (let i = 0; i < 4; i++) {
      rr(712, 164 + i * 74, 166, 62, 3, '#3a4640', '#0e1410', 2)
      ctx.fillStyle = '#c9a227'
      ctx.fillRect(786, 188 + i * 74, 18, 8)
    }
    ctx.fillStyle = state.flags.cabinetOpened ? '#3a8a4a' : '#9a2a2a'
    ctx.beginPath()
    ctx.arc(868, 168, 5, 0, Math.PI * 2)
    ctx.fill()
    // 문
    door(590, 330, 80, 140, '#34382e', '무전실')
    lamp(520, 70, 300, 0.42)
  }

  return { drawLobbyDoor, drawDorm, drawRadio, drawArchive }
}
