// 오디오: 파일 없이 WebAudio 로 효과음(톤·노이즈)과 간단한 음악 시퀀서를 합성
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)

export class AudioEngine {
  constructor() {
    this.ac = null
    this.master = null
    this.sfxBus = null
    this.musicBus = null
    this.muted = false
    this.sfxVol = 1
    this.musicVol = 0.7
    this.noiseBuf = null
    this._gate = {}
    this.music = null
  }
  /** 브라우저 정책상 사용자 입력(클릭·키) 직후에 호출해야 소리가 난다 */
  unlock() {
    try {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext
        this.ac = new AC()
        this.master = this.ac.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(this.ac.destination)
        this.sfxBus = this.ac.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(this.master)
        this.musicBus = this.ac.createGain(); this.musicBus.gain.value = this.musicVol; this.musicBus.connect(this.master)
        this.noiseBuf = this.ac.createBuffer(1, this.ac.sampleRate, this.ac.sampleRate)
        const d = this.noiseBuf.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      } else if (this.ac.state === 'suspended') this.ac.resume()
    } catch { this.ac = null }
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 1 }
  toggleMute() { this.setMuted(!this.muted); return this.muted }
  setSfxVolume(v) { this.sfxVol = v; if (this.sfxBus) this.sfxBus.gain.value = v }
  setMusicVolume(v) { this.musicVol = v; if (this.musicBus) this.musicBus.gain.value = v }
  /** 같은 키의 소리가 ms 안에 또 나오지 않게 막는다 */
  gate(key, ms) { const n = performance.now(); if (n - (this._gate[key] || 0) < ms) return false; this._gate[key] = n; return true }

  tone(f, dur, { type = 'sine', vol = 0.1, to = null, delay = 0, bus = null } = {}) {
    if (!this.ac) return
    const t = this.ac.currentTime + delay
    const o = this.ac.createOscillator(), g = this.ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(bus || this.sfxBus)
    o.start(t); o.stop(t + dur + 0.03)
  }
  noise(dur, { vol = 0.1, freq = 1500, type = 'lowpass', delay = 0, bus = null } = {}) {
    if (!this.ac) return
    const t = this.ac.currentTime + delay
    const s = this.ac.createBufferSource()
    s.buffer = this.noiseBuf
    const f = this.ac.createBiquadFilter(); f.type = type; f.frequency.value = freq
    const g = this.ac.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur)
    s.connect(f).connect(g).connect(bus || this.sfxBus)
    s.start(t, Math.random() * 0.5, dur + 0.05)
  }
  /** 이름 붙인 효과음 등록/재생: sfx.define('jump', (a) => a.tone(...)) → sfx.play('jump') */
  define(name, fn) { (this.defs ||= {})[name] = fn; return this }
  play(name, ...args) { const fn = this.defs && this.defs[name]; if (fn && this.ac) fn(this, ...args) }

  /**
   * 음악: { bpm, steps: 8분음표 단위 길이, chords: [[midi...]...], pattern: (ctx) => ... } 대신
   * 간단히 코드 진행 + 아르페지오/베이스를 자동 재생. 사용자 정의 콜백 onStep(step, time, audio) 도 지원.
   */
  playMusic(song) {
    this.stopMusic()
    if (!this.ac) { this._pending = song; return }
    this.music = { song, step: 0, next: this.ac.currentTime + 0.1, timer: null }
    this.music.timer = setInterval(() => this._sched(), 100)
  }
  stopMusic() { if (this.music && this.music.timer) clearInterval(this.music.timer); this.music = null }
  setMusicTempo(bpm) { if (this.music) this.music.song.bpm = bpm }
  _sched() {
    const m = this.music
    if (!m || !this.ac) return
    const { song } = m
    const spb = 60 / song.bpm / 2
    while (m.next < this.ac.currentTime + 0.3) {
      const delay = m.next - this.ac.currentTime
      const bar = Math.floor(m.step / 8) % song.chords.length
      const k = m.step % 8
      const ch = song.chords[bar]
      if (song.onStep) song.onStep(m.step, delay, this, ch)
      else {
        this.tone(mtof(ch[[0, 1, 2, 1, 2, 1, 2, 1][k] % ch.length] + 12), spb * 1.6, { type: song.lead || 'triangle', vol: 0.03, delay, bus: this.musicBus })
        if (k === 0 || k === 4) this.tone(mtof(ch[0] - 12), spb * 3.5, { type: 'sine', vol: 0.07, delay, bus: this.musicBus })
      }
      m.next += spb
      m.step++
    }
  }
  /** unlock() 이전에 요청된 음악을 시작 */
  flushPending() { if (this._pending && this.ac) { const s = this._pending; this._pending = null; this.playMusic(s) } }
}
export { mtof }
