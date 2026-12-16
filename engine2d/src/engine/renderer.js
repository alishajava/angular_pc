// 렌더러: 캔버스 크기/해상도 관리, 가상 해상도 맞춤, 그리기 보조 함수, 시차 배경, 스프라이트 시트
export class Renderer {
  /** virtualW/H: 게임이 보는 고정 해상도(가로세로비 유지하며 화면에 맞춤) */
  constructor(canvas, { virtualW = 800, virtualH = 450, pixelArt = false } = {}) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.virtualW = virtualW
    this.virtualH = virtualH
    this.pixelArt = pixelArt
    this.scale = 1
    this.offX = 0; this.offY = 0
    this.w = virtualW; this.h = virtualH
    this.resize()
  }
  resize(cw = window.innerWidth, ch = window.innerHeight) {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    this.canvas.style.width = cw + 'px'
    this.canvas.style.height = ch + 'px'
    this.canvas.width = Math.round(cw * dpr)
    this.canvas.height = Math.round(ch * dpr)
    this.scale = Math.min(cw / this.virtualW, ch / this.virtualH)
    this.offX = (cw - this.virtualW * this.scale) / 2
    this.offY = (ch - this.virtualH * this.scale) / 2
    this.dpr = dpr
    this.cssW = cw; this.cssH = ch
    this.ctx.imageSmoothingEnabled = !this.pixelArt
  }
  /** 프레임 시작: 화면을 지우고 가상 해상도 좌표계로 맞춘다 */
  begin(clear = '#000') {
    const c = this.ctx
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    if (clear) { c.fillStyle = clear; c.fillRect(0, 0, this.cssW, this.cssH) }
    c.translate(this.offX, this.offY)
    c.scale(this.scale, this.scale)
    c.beginPath(); c.rect(0, 0, this.virtualW, this.virtualH); c.clip() // 레터박스 바깥 가림
    return c
  }
  /** 화면 좌표(CSS px) → 가상 해상도 좌표 */
  toVirtual(px, py) { return { x: (px - this.offX) / this.scale, y: (py - this.offY) / this.scale } }
  // ---- 그리기 보조 ----
  rect(x, y, w, h, color) { this.ctx.fillStyle = color; this.ctx.fillRect(x, y, w, h) }
  circle(x, y, r, color) { const c = this.ctx; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill() }
  line(x1, y1, x2, y2, color, width = 1) { const c = this.ctx; c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke() }
  text(str, x, y, { size = 16, color = '#fff', align = 'left', baseline = 'alphabetic', font = 'sans-serif', weight = '700', stroke = null } = {}) {
    const c = this.ctx
    c.font = `${weight} ${size}px ${font}`
    c.textAlign = align; c.textBaseline = baseline
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = Math.max(2, size / 6); c.lineJoin = 'round'; c.strokeText(str, x, y) }
    c.fillStyle = color
    c.fillText(str, x, y)
  }
  gradientV(x, y, w, h, stops) { const c = this.ctx; const g = c.createLinearGradient(0, y, 0, y + h); stops.forEach(([o, col]) => g.addColorStop(o, col)); c.fillStyle = g; c.fillRect(x, y, w, h) }
  glow(x, y, r, color, a = 0.5) { const c = this.ctx; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'transparent'); c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); c.globalAlpha = 1 }
  /** 스프라이트 그리기: 중심 기준, 좌우 반전/회전/배율 지원 */
  sprite(img, x, y, { w = img.width, h = img.height, flip = false, rot = 0, sx = 0, sy = 0, sw = img.width, sh = img.height, alpha = 1, ax = 0.5, ay = 0.5 } = {}) {
    const c = this.ctx
    c.save()
    c.globalAlpha = alpha
    c.translate(x, y)
    if (rot) c.rotate(rot)
    if (flip) c.scale(-1, 1)
    c.drawImage(img, sx, sy, sw, sh, -w * ax, -h * ay, w, h)
    c.restore()
  }
}

/** 오프스크린 캔버스: 코드로 한 번 그려 두고 재사용(타일/배경 캐시) */
export function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')
  if (draw) draw(g, w, h)
  return c
}

/** 스프라이트 시트: 가로 N칸 격자에서 프레임 번호로 그리기 */
export class SpriteSheet {
  constructor(img, frameW, frameH) { this.img = img; this.fw = frameW; this.fh = frameH; this.cols = Math.floor(img.width / frameW) }
  draw(r, frame, x, y, opt = {}) {
    const col = frame % this.cols, row = Math.floor(frame / this.cols)
    r.sprite(this.img, x, y, { w: this.fw, h: this.fh, sx: col * this.fw, sy: row * this.fh, sw: this.fw, sh: this.fh, ...opt })
  }
}

/** 프레임 애니메이션 상태 */
export class Animator {
  constructor(clips) { this.clips = clips; this.name = null; this.t = 0; this.frame = 0 } // clips: { run: {frames:[0,1,2], fps:10, loop:true} }
  play(name, restart = false) { if (this.name === name && !restart) return; this.name = name; this.t = 0; this.frame = this.clips[name].frames[0] }
  update(dt) {
    const c = this.clips[this.name]
    if (!c) return
    this.t += dt * c.fps
    const n = c.frames.length
    const i = c.loop === false ? Math.min(n - 1, Math.floor(this.t)) : Math.floor(this.t) % n
    this.frame = c.frames[i]
    this.done = c.loop === false && this.t >= n
  }
}

/** 시차 스크롤 배경 한 장: 이미지/캔버스를 가로로 반복 */
export class ParallaxLayer {
  constructor(img, factor, y = 0, { height = null } = {}) { this.img = img; this.factor = factor; this.y = y; this.height = height }
  draw(r, camX, virtualW) {
    const w = this.img.width
    const h = this.height ?? this.img.height
    let x = -((camX * this.factor) % w)
    if (x > 0) x -= w
    for (; x < virtualW; x += w) r.ctx.drawImage(this.img, Math.floor(x), this.y, w + 1, h)
  }
}
