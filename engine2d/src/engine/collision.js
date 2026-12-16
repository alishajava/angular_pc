// 충돌: 사각형(AABB)·원 판정, 공간 해시, 플랫포머용 이동+충돌 해소
export const aabb = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
export const circles = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y, r = a.r + b.r; return dx * dx + dy * dy < r * r }
export function circleRect(c, r) {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w))
  const ny = Math.max(r.y, Math.min(c.y, r.y + r.h))
  const dx = c.x - nx, dy = c.y - ny
  return dx * dx + dy * dy < c.r * c.r
}
export const pointInRect = (px, py, r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h

/** 격자 공간 해시: 많은 객체의 근처 검색을 빠르게 */
export class SpatialHash {
  constructor(cell = 96) { this.cell = cell; this.map = new Map() }
  clear() { this.map.clear() }
  _key(cx, cy) { return cx * 73856093 ^ cy * 19349663 }
  insert(obj, x, y, w = 0, h = 0) {
    const c = this.cell
    const x0 = Math.floor(x / c), x1 = Math.floor((x + w) / c), y0 = Math.floor(y / c), y1 = Math.floor((y + h) / c)
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const k = this._key(cx, cy)
      let b = this.map.get(k)
      if (!b) { b = []; this.map.set(k, b) }
      b.push(obj)
    }
  }
  /** 사각형 영역과 겹치는 칸의 객체들 (중복 제거) */
  query(x, y, w = 0, h = 0) {
    const c = this.cell
    const out = new Set()
    const x0 = Math.floor(x / c), x1 = Math.floor((x + w) / c), y0 = Math.floor(y / c), y1 = Math.floor((y + h) / c)
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const b = this.map.get(this._key(cx, cy))
      if (b) for (const o of b) out.add(o)
    }
    return [...out]
  }
}

/**
 * 플랫포머 물리: body = {x,y,w,h,vx,vy}, solids = [{x,y,w,h, oneWay?}]
 * 축을 나눠 이동하고 겹침을 풀어 준다. body.onGround / body.hitWall 갱신.
 */
export function moveAndCollide(body, solids, dt) {
  body.onGround = false
  body.hitWall = 0
  // X 축
  body.x += body.vx * dt
  for (const s of solids) {
    if (s.oneWay || !aabb(body, s)) continue
    if (body.vx > 0) body.x = s.x - body.w
    else if (body.vx < 0) body.x = s.x + s.w
    else body.x = body.x + body.w / 2 < s.x + s.w / 2 ? s.x - body.w : s.x + s.w
    body.hitWall = body.vx > 0 ? 1 : -1
    body.vx = 0
  }
  // Y 축
  const prevBottom = body.y + body.h
  body.y += body.vy * dt
  for (const s of solids) {
    if (!aabb(body, s)) continue
    if (s.oneWay) {
      // 위에서 내려올 때만 착지 (아래에서 뚫고 올라올 수 있음)
      if (body.vy >= 0 && prevBottom <= s.y + 0.5) { body.y = s.y - body.h; body.vy = 0; body.onGround = true }
      continue
    }
    if (body.vy > 0) { body.y = s.y - body.h; body.onGround = true }
    else if (body.vy < 0) body.y = s.y + s.h
    body.vy = 0
  }
  // 정확히 바닥 위에 서 있을 때도 onGround 가 유지되도록 발밑 1px 을 검사
  if (!body.onGround && body.vy >= 0) {
    const probe = { x: body.x, y: body.y + body.h, w: body.w, h: 1 }
    for (const s of solids) if (aabb(probe, s) && (!s.oneWay || prevBottom <= s.y + 0.5) && body.y + body.h <= s.y + 0.5) { body.onGround = true; break }
  }
  return body
}
