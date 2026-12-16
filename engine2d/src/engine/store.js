// 저장: localStorage 에 JSON 으로. 버전·기본값 병합·오류 무시(시크릿 모드 등)
export class Store {
  constructor(key, defaults = {}, { version = 1, storage = null } = {}) {
    this.key = key
    this.defaults = defaults
    this.version = version
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null)
    this.data = this.load()
  }
  load() {
    try {
      const raw = this.storage && this.storage.getItem(this.key)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && parsed.v === this.version) return { ...structuredClone(this.defaults), ...parsed.d }
      }
    } catch { /* 깨진 데이터는 무시하고 기본값 */ }
    return structuredClone(this.defaults)
  }
  save() {
    try { if (this.storage) this.storage.setItem(this.key, JSON.stringify({ v: this.version, d: this.data })); return true } catch { return false }
  }
  get(k) { return this.data[k] }
  set(k, v) { this.data[k] = v; this.save() }
  reset() { this.data = structuredClone(this.defaults); this.save() }
}
