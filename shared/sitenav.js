/* SITENAV — 모든 앱 공통: 게임 목록으로 돌아가는 버튼(잠깐 보였다가 숨고, 마우스를 화면 맨 위에 대면 다시 나온다)
 * + 한글 입력 상태에서도 게임 키가 먹게 고쳐 주기
 * + 가로 화면 게임을 휴대폰 세로로 볼 때 "가로로 돌려 주세요" 안내. (원본: shared/sitenav.js, shared/inline-sitenav.py 가 각 앱에 넣는다) */
(function () {
  if (window.__sitenav) return
  window.__sitenav = true
  var cfg = window.SITENAV_CFG || {}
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
  ready(function () {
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
