// 입력: 키보드(액션 바인딩) · 마우스/터치(포인터) · 프레임 단위 pressed/released
export class Input {
  constructor() {
    this.keys = new Set()
    this.pressedKeys = new Set()
    this.releasedKeys = new Set()
    this.bindings = new Map() // action -> [code, ...]
    this.pointer = { x: 0, y: 0, down: false, pressed: false, released: false }
    this.virtual = new Set() // 터치 버튼 등이 직접 켜는 액션
    this._pressedVirtual = new Set()
    this.target = null
    this._h = null
  }
  /** 'jump' → ['Space','ArrowUp'] */
  bind(action, codes) { this.bindings.set(action, Array.isArray(codes) ? codes : [codes]); return this }
  attach(target = window, canvas = null) {
    this.target = target
    const kd = (e) => {
      if (!e.repeat) this.pressedKeys.add(e.code)
      this.keys.add(e.code)
      if (this.bindings.size) for (const codes of this.bindings.values()) if (codes.includes(e.code) && /^(Arrow|Space)/.test(e.code)) e.preventDefault()
    }
    const ku = (e) => { this.keys.delete(e.code); this.releasedKeys.add(e.code) }
    const blur = () => { this.keys.clear(); this.pointer.down = false }
    target.addEventListener('keydown', kd)
    target.addEventListener('keyup', ku)
    target.addEventListener('blur', blur)
    const pm = (e) => { const r = (canvas || e.target).getBoundingClientRect(); this.pointer.x = e.clientX - r.left; this.pointer.y = e.clientY - r.top }
    const pd = (e) => { pm(e); this.pointer.down = true; this.pointer.pressed = true }
    const pu = (e) => { pm(e); this.pointer.down = false; this.pointer.released = true }
    if (canvas) {
      canvas.addEventListener('pointermove', pm)
      canvas.addEventListener('pointerdown', pd)
      canvas.addEventListener('pointerup', pu)
      canvas.addEventListener('pointercancel', pu)
    }
    this._h = { kd, ku, blur, canvas, pm, pd, pu }
    return this
  }
  detach() {
    if (!this._h || !this.target) return
    const { kd, ku, blur, canvas, pm, pd, pu } = this._h
    this.target.removeEventListener('keydown', kd)
    this.target.removeEventListener('keyup', ku)
    this.target.removeEventListener('blur', blur)
    if (canvas) { canvas.removeEventListener('pointermove', pm); canvas.removeEventListener('pointerdown', pd); canvas.removeEventListener('pointerup', pu); canvas.removeEventListener('pointercancel', pu) }
    this._h = null
  }
  _any(set, action) { const codes = this.bindings.get(action) || [action]; return codes.some((c) => set.has(c)) }
  /** 누르고 있는 동안 true */
  down(action) { return this._any(this.keys, action) || this.virtual.has(action) }
  /** 이번 프레임에 막 눌렸을 때만 true */
  pressed(action) { return this._any(this.pressedKeys, action) || this._pressedVirtual.has(action) }
  released(action) { return this._any(this.releasedKeys, action) }
  /** -1 / 0 / 1 */
  axis(neg, pos) { return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0) }
  setVirtual(action, on) { if (on && !this.virtual.has(action)) this._pressedVirtual.add(action); if (on) this.virtual.add(action); else this.virtual.delete(action) }
  /** 매 프레임 갱신이 끝난 뒤 호출 */
  endFrame() {
    this.pressedKeys.clear()
    this.releasedKeys.clear()
    this._pressedVirtual.clear()
    this.pointer.pressed = false
    this.pointer.released = false
  }
}
