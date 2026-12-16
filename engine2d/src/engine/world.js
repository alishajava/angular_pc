// 월드: 엔티티 목록 + 태그 검색 + 갱신 중 안전한 추가/삭제 (지연 처리)
let nextId = 1
export class World {
  constructor() { this.entities = []; this._add = []; this.byTag = new Map() }
  /** 엔티티는 평범한 객체. update(dt, world) / render(r) 메서드가 있으면 자동 호출. tags 배열로 분류 */
  add(e, ...tags) {
    e.id = e.id || nextId++
    e.tags = new Set([...(e.tags || []), ...tags])
    e.dead = false
    this._add.push(e)
    return e
  }
  remove(e) { e.dead = true }
  with(tag) { return this.entities.filter((e) => !e.dead && e.tags.has(tag)) }
  first(tag) { return this.entities.find((e) => !e.dead && e.tags.has(tag)) }
  get count() { return this.entities.length }
  update(dt) {
    if (this._add.length) { for (const e of this._add) this.entities.push(e); this._add.length = 0 }
    for (const e of this.entities) if (!e.dead && e.update) e.update(dt, this)
    if (this._add.length) { for (const e of this._add) this.entities.push(e); this._add.length = 0 }
    let w = 0
    for (let i = 0; i < this.entities.length; i++) { const e = this.entities[i]; if (e.dead) { if (e.onRemove) e.onRemove(this) } else this.entities[w++] = e }
    this.entities.length = w
  }
  /** layer(z) 낮은 것부터 그린다 */
  render(r) {
    const arr = this.entities.filter((e) => !e.dead && e.render)
    arr.sort((a, b) => (a.z || 0) - (b.z || 0))
    for (const e of arr) e.render(r)
  }
  clear() { this.entities.length = 0; this._add.length = 0 }
}
