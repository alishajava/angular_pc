/* SITENAV — 모든 앱 공통: 게임 목록으로 돌아가는 버튼(잠깐 보였다가 숨고, 마우스를 화면 맨 위에 대면 다시 나온다)
 * + 한글 입력 상태에서도 게임 키가 먹게 고쳐 주기
 * + 휴대폰: 게임 화면을 크게 맞추고, 키보드가 필요한 게임엔 화면 버튼(방향 패드 + 행동 버튼)
 * + 가로 화면 게임을 휴대폰 세로로 볼 때 "가로로 돌려 주세요" 안내.
 * + 다른 탭으로 가면 소리를 멈췄다가 돌아오면 다시 켜기, 최근 플레이 기록(목록 페이지의 "이어서 하기"). (원본: shared/sitenav.js, shared/inline-sitenav.py 가 각 앱에 넣는다) */
(function () {
  if (window.__sitenav) return
  window.__sitenav = true
  var cfg = window.SITENAV_CFG || {}
  // ---- 탭을 떠나면 소리 정지: 게임이 만드는 AudioContext·오디오 요소를 기억해 두었다가 숨김/복귀 때 멈추고 다시 켠다
  try {
    var ctxs = []
    var medias = []
    ;['AudioContext', 'webkitAudioContext'].forEach(function (n) {
      var O = window[n]
      if (!O || O.__snWrapped) return
      var W = function (o) { var c = o === undefined ? new O() : new O(o); ctxs.push(c); return c }
      W.prototype = O.prototype
      W.__snWrapped = true
      window[n] = W
    })
    if (window.HTMLMediaElement) {
      var play0 = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        if (medias.indexOf(this) < 0) {
          if (medias.length > 40) medias = medias.filter(function (m) { return !m.paused && !m.ended })
          medias.push(this)
        }
        return play0.apply(this, arguments)
      }
    }
    var held = []
    var heldM = []
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        ctxs = ctxs.filter(function (c) { return c.state !== 'closed' })
        held = []
        heldM = []
        ctxs.forEach(function (c) { if (c.state === 'running') { held.push(c); c.suspend() } })
        medias.forEach(function (m) { if (!m.paused) { heldM.push(m); m.pause() } })
      } else {
        held.forEach(function (c) { if (c.state === 'suspended') c.resume() })
        heldM.forEach(function (m) { var r = m.play(); if (r && r.catch) r.catch(function () {}) })
        held = []
        heldM = []
      }
    })
  } catch (e) { /* noop */ }
  // ---- 최근 플레이 기록 (같은 사이트의 목록 페이지가 읽는다)
  try {
    var mm = location.pathname.match(/\/angular_pc\/(.*)$/)
    if (mm) {
      var key = mm[1].replace(/index\.html$/, '').replace(/^([^/]+\/).*/, '$1')
      var rec = []
      try { rec = JSON.parse(localStorage.getItem('sn-recent') || '[]') } catch (e) { rec = [] }
      rec = rec.filter(function (r) { return r && r.p !== key })
      rec.unshift({ p: key, t: Date.now() })
      localStorage.setItem('sn-recent', JSON.stringify(rec.slice(0, 12)))
    }
  } catch (e) { /* noop */ }
  var home = /github\.io$/.test(location.hostname) ? 'https://alishajava.github.io/TestGitHub/' : '/'
  var css = '#sn-home{position:fixed;left:50%;top:6px;transform:translate(-50%,-140%);z-index:2147483000;background:rgba(12,18,32,.88);color:#eef3ff;border:1px solid rgba(140,170,230,.5);border-radius:999px;padding:6px 14px;font:600 13px/1.2 system-ui,"Malgun Gothic",sans-serif;text-decoration:none;transition:transform .25s ease,opacity .25s;opacity:0;box-shadow:0 4px 14px rgba(0,0,0,.35)}' +
    '#sn-home.on{transform:translate(-50%,0);opacity:1}#sn-home:hover{background:rgba(30,50,90,.95)}' +
    '#sn-rot{position:fixed;inset:0;z-index:2147483001;background:rgba(6,10,20,.92);color:#fff;display:none;align-items:center;justify-content:center;flex-direction:column;gap:10px;text-align:center;font:600 16px/1.5 system-ui,"Malgun Gothic",sans-serif;padding:24px}' +
    '#sn-rot.on{display:flex}#sn-rot .ic{font-size:56px;animation:snr 1.6s ease-in-out infinite}#sn-rot small{opacity:.7;font-weight:400}' +
    '#sn-rot button{margin-top:8px;font:inherit;background:#2f6fff;color:#fff;border:0;border-radius:10px;padding:8px 18px}' +
    '@keyframes snr{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(90deg)}}'
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st)
  // 한글 입력 상태에서도 게임 키가 먹도록: 'Process'·한글 자모(ㅈ·ㅁ…)로 들어온 키를 실제 자판 글자로 바꿔 준다.
  // (게임들은 e.key 로 W·A·S·D 등을 읽는데, 한글 모드에서는 글자가 달라져 키가 무시되던 문제) 입력칸 안에서는 건드리지 않는다.
  var KEY_ODD = /^[\u3131-\u318e\uac00-\ud7a3]$|^Process$|^Unidentified$/
  var CODE_KEY = { Space: [' ', 32], Enter: ['Enter', 13], NumpadEnter: ['Enter', 13], Escape: ['Escape', 27], Backspace: ['Backspace', 8], Tab: ['Tab', 9],
    ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39],
    ShiftLeft: ['Shift', 16], ShiftRight: ['Shift', 16], ControlLeft: ['Control', 17], ControlRight: ['Control', 17] }
  function fixKey(e) {
    if (!KEY_ODD.test(e.key || '')) return
    var t = e.target
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
    var c = e.code || ''
    var k = null
    var kc = 0
    if (/^Key[A-Z]$/.test(c)) { kc = c.charCodeAt(3); k = e.shiftKey ? c.charAt(3) : c.charAt(3).toLowerCase() }
    else if (/^Digit[0-9]$/.test(c)) { k = c.charAt(5); kc = 48 + Number(k) }
    else if (/^Numpad[0-9]$/.test(c)) { k = c.charAt(6); kc = 96 + Number(k) }
    else if (CODE_KEY[c]) { k = CODE_KEY[c][0]; kc = CODE_KEY[c][1] }
    if (k === null) return
    try {
      Object.defineProperty(e, 'key', { value: k })
      Object.defineProperty(e, 'keyCode', { value: kc })
      Object.defineProperty(e, 'which', { value: kc })
      Object.defineProperty(e, 'isComposing', { value: false })
    } catch (er) { /* noop */ }
  }
  addEventListener('keydown', fixKey, true)
  addEventListener('keyup', fixKey, true)
  function ready(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn) }
  // ---- 휴대폰: 게임 화면을 크게(cfg.fitCss) + 키보드가 필요한 게임에 화면 버튼(cfg.pad) ----
  var touchDev = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches)
  if (touchDev) document.documentElement.classList.add('sn-touch')
  if (touchDev && cfg.fitCss) {
    var fs = document.createElement('style')
    fs.textContent = cfg.fitCss
    document.head.appendChild(fs)
  }
  var KEYMAP = { Enter: ['Enter', 'Enter', 13], Escape: ['Escape', 'Escape', 27], Space: [' ', 'Space', 32], Shift: ['Shift', 'ShiftLeft', 16],
    ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowDown: ['ArrowDown', 'ArrowDown', 40], ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], ArrowRight: ['ArrowRight', 'ArrowRight', 39] }
  function keyOf(name) {
    if (KEYMAP[name]) return KEYMAP[name]
    var c = name.toUpperCase()
    return [name.toLowerCase(), 'Key' + c, c.charCodeAt(0)]
  }
  function sendKey(type, k) {
    var ev = new KeyboardEvent(type, { key: k[0], code: k[1], bubbles: true, cancelable: true })
    try {
      Object.defineProperty(ev, 'keyCode', { value: k[2] })
      Object.defineProperty(ev, 'which', { value: k[2] })
    } catch (e) { /* noop */ }
    ;(document.body || document).dispatchEvent(ev)
  }
  function buildPad(p) {
    var pcss = '#sn-pad{position:fixed;inset:0;pointer-events:none;z-index:2147482000;font-family:system-ui,"Malgun Gothic",sans-serif}' +
      '#sn-pad .dp{position:absolute;left:14px;bottom:14px;width:132px;height:132px;border-radius:50%;background:rgba(20,20,40,.32);border:2px solid rgba(255,255,255,.35);pointer-events:auto;touch-action:none}' +
      '#sn-pad .dp i{position:absolute;color:rgba(255,255,255,.7);font:700 16px sans-serif;font-style:normal;transform:translate(-50%,-50%)}' +
      '#sn-pad .kn{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:rgba(255,255,255,.38);transition:transform .05s}' +
      '#sn-pad .bs{position:absolute;right:12px;bottom:12px;display:flex;flex-direction:row-reverse;flex-wrap:wrap-reverse;gap:8px;max-width:214px;pointer-events:none}' +
      '#sn-pad .b{pointer-events:auto;touch-action:none;width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,.42);background:rgba(30,20,60,.42);color:#fff;font:700 13px/1.1 system-ui,"Malgun Gothic",sans-serif;display:flex;align-items:center;justify-content:center;text-align:center;user-select:none;-webkit-user-select:none;white-space:pre-line}' +
      '#sn-pad .b.on{background:rgba(255,210,63,.7);color:#222}' +
      '#sn-pad .tg{position:absolute;left:14px;bottom:152px;pointer-events:auto;font:600 11px system-ui,sans-serif;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.3);background:rgba(10,10,30,.55);color:#ddd}' +
      '#sn-pad.off .dp,#sn-pad.off .bs{display:none}#sn-pad.off .tg{bottom:14px}'
    var st2 = document.createElement('style')
    st2.textContent = pcss
    document.head.appendChild(st2)
    var root = document.createElement('div')
    root.id = 'sn-pad'
    var dirs = p.dpad === 'wasd' ? { up: 'w', down: 's', left: 'a', right: 'd' } : { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
    var lr = p.lr
    var dp = document.createElement('div')
    dp.className = 'dp'
    dp.innerHTML = (lr ? '' : '<i style="left:50%;top:14%">▲</i><i style="left:50%;top:86%">▼</i>') + '<i style="left:14%;top:50%">◀</i><i style="left:86%;top:50%">▶</i><div class="kn"></div>'
    var kn = dp.querySelector('.kn')
    var held = {}
    function setDirs(want) {
      ;['up', 'down', 'left', 'right'].forEach(function (d) {
        var w = !!want[d]
        if (w && !held[d]) sendKey('keydown', keyOf(dirs[d]))
        if (!w && held[d]) sendKey('keyup', keyOf(dirs[d]))
        held[d] = w
      })
    }
    function moveDp(e) {
      var r = dp.getBoundingClientRect()
      var dx = e.clientX - (r.left + r.width / 2)
      var dy = e.clientY - (r.top + r.height / 2)
      if (lr) dy = 0
      var d = Math.hypot(dx, dy)
      var k = d > 42 ? 42 / d : 1
      kn.style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)'
      if (d < 12) return setDirs({})
      var t = d * 0.38
      setDirs({ right: dx > t, left: dx < -t, down: dy > t, up: dy < -t })
    }
    function endDp() {
      kn.style.transform = ''
      setDirs({})
    }
    dp.addEventListener('pointerdown', function (e) { e.preventDefault(); dp.setPointerCapture(e.pointerId); moveDp(e) })
    dp.addEventListener('pointermove', function (e) { if (dp.hasPointerCapture(e.pointerId)) moveDp(e) })
    dp.addEventListener('pointerup', endDp)
    dp.addEventListener('pointercancel', endDp)
    root.appendChild(dp)
    var bs = document.createElement('div')
    bs.className = 'bs'
    ;(p.btns || []).forEach(function (bd) {
      var b = document.createElement('div')
      b.className = 'b'
      b.textContent = bd[0]
      var k = keyOf(bd[1])
      var down = false
      function on(e) { e.preventDefault(); if (down) return; down = true; b.classList.add('on'); sendKey('keydown', k) }
      function off() { if (!down) return; down = false; b.classList.remove('on'); sendKey('keyup', k) }
      b.addEventListener('pointerdown', on)
      b.addEventListener('pointerup', off)
      b.addEventListener('pointercancel', off)
      b.addEventListener('pointerleave', off)
      bs.appendChild(b)
    })
    root.appendChild(bs)
    var tg = document.createElement('button')
    tg.type = 'button'
    tg.className = 'tg'
    var hidden = false
    try { hidden = localStorage.getItem('sn-pad-off') === '1' } catch (e) { /* noop */ }
    function apply() { root.classList.toggle('off', hidden); tg.textContent = hidden ? '🎮 화면 버튼 보이기' : '화면 버튼 숨기기' }
    tg.onclick = function () { hidden = !hidden; try { localStorage.setItem('sn-pad-off', hidden ? '1' : '0') } catch (e) { /* noop */ } if (hidden) endDp(); apply() }
    apply()
    root.appendChild(tg)
    document.body.appendChild(root)
  }

  ready(function () {
    if (touchDev && cfg.pad) buildPad(cfg.pad)
    var a = document.createElement('a')
    a.id = 'sn-home'; a.href = home; a.textContent = '← 게임 목록'; a.title = '모든 게임·앱 목록으로'
    document.body.appendChild(a)
    var hideT = null
    function show(ms) { a.classList.add('on'); clearTimeout(hideT); hideT = setTimeout(function () { if (!a.matches(':hover')) a.classList.remove('on') }, ms || 2500) }
    show(3500)
    document.addEventListener('mousemove', function (e) { if (e.clientY < 14) show(2500) }, { passive: true })
    a.addEventListener('mouseleave', function () { show(1200) })
    // 가로 화면 게임: 휴대폰 세로일 때 안내 (한 번 닫으면 이번 접속 동안은 다시 안 나온다)
    if (cfg.landscape) {
      var r = document.createElement('div')
      r.id = 'sn-rot'
      r.innerHTML = '<div class="ic">📱</div><div>휴대폰을 <b>가로로 돌리면</b> 화면이 훨씬 크게 보여요</div><small>세로로 계속하려면 아래 버튼을 누르세요</small><button type="button">세로로 계속하기</button>'
      document.body.appendChild(r)
      var closed = false
      try { closed = sessionStorage.getItem('sn-rot-' + location.pathname) === '1' } catch (e) { /* noop */ }
      r.querySelector('button').onclick = function (e) { e.stopPropagation(); closed = true; try { sessionStorage.setItem('sn-rot-' + location.pathname, '1') } catch (er) { /* noop */ } r.classList.remove('on') }
      function check() {
        var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches
        var portrait = innerHeight > innerWidth * 1.15
        r.classList.toggle('on', !!(touch && portrait && !closed && innerWidth < 760))
        if (touch && !portrait) show(2500)
      }
      check()
      addEventListener('resize', check)
      addEventListener('orientationchange', function () { setTimeout(check, 300) })
    }
  })
})()
