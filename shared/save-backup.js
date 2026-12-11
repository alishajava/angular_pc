/* SAVEBK 글루 — shared/app-sync.js 의 createSync 위에서 "모든 게임의 저장 데이터"를 백업한다.
 * 게임들과 목록 페이지는 같은 주소(origin)라 localStorage 를 함께 쓰므로, 한 곳에서 전부 백업·복원할 수 있다.
 * - 게임 페이지: 연결돼 있으면 저장 데이터가 바뀔 때마다 조용히 백업 (연결은 목록 페이지에서)
 * - 목록 페이지: 연결·복원·내보내기 UI (window.SaveBackup 사용) */
(function () {
  if (window.SaveBackup) return
  // 제외: GitHub 토큰, 자체 백업이 있는 앱(할 일·가계부·타이머), 이 모듈의 메타
  var EXCLUDE = /(-gh-v1$|^app-(todo|budget|timer)|^saves-meta-v1$|^ecsy)/
  var META = 'saves-meta-v1'
  var meta = { updatedAt: 0, hash: '', count: 0 }
  try { var m = JSON.parse(localStorage.getItem(META) || '{}'); meta.updatedAt = m.updatedAt || 0; meta.hash = m.hash || ''; meta.count = m.count || 0 } catch (e) { /* noop */ }
  function saveMeta() { try { localStorage.setItem(META, JSON.stringify(meta)) } catch (e) { /* noop */ } }
  function snapshot() {
    var o = {}
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && !EXCLUDE.test(k)) o[k] = localStorage.getItem(k) } } catch (e) { /* noop */ }
    return o
  }
  function hashOf(o) {
    var s = JSON.stringify(Object.keys(o).sort().map(function (k) { return [k, o[k]] }))
    var h = 5381
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
    return h + ':' + s.length
  }
  // 복원: force=false 면 이 브라우저에 없는 항목만 채우고, true 면 백업 내용으로 덮어쓴다
  function restore(entries, force) {
    var n = 0
    Object.keys(entries || {}).forEach(function (k) {
      if (EXCLUDE.test(k)) return
      try { if (force || localStorage.getItem(k) === null) { localStorage.setItem(k, entries[k]); n++ } } catch (e) { /* noop */ }
    })
    return n
  }
  var lastPush = 0
  var trackGuard = false
  var trailing = null
  var api = { onChange: null, restored: 0 }
  var sync = createSync({
    id: 'saves',
    guardShrink: true,
    payload: function () { return { entries: snapshot() } },
    size: function (p) { return Object.keys((p && p.entries) || {}).length },
    getUpdated: function () { return meta.updatedAt },
    replace: function (p, at, force) { api.restored = restore(p.entries, !!force); var sn = snapshot(); meta.hash = hashOf(sn); meta.count = Object.keys(sn).length; meta.updatedAt = at || Date.now(); sync.state.guard = false; trackGuard = false; saveMeta(); if (api.onRestore) api.onRestore(api.restored, !!force) },
    merge: function (p) { api.restored = restore(p.entries, false); track(true); if (api.onRestore) api.onRestore(api.restored, false) },
    onChange: function (st) { if (api.onChange) api.onChange(st) },
  })
  // 저장 데이터가 바뀌었는지 확인하고, 바뀌었으면 (20초에 한 번 이하로) 백업을 예약한다
  function track(now) {
    var snap = snapshot()
    if (!Object.keys(snap).length) return // 비어 있으면(데이터가 지워진 직후) 절대 백업하지 않는다
    var n = Object.keys(snap).length
    // 안전장치: 저장 항목이 갑자기 절반 아래로 줄면(데이터 삭제 등) 백업을 덮어쓰지 않고 멈춘다
    if (sync.connected && meta.count && n < meta.count * 0.5) {
      if (!trackGuard) {
        trackGuard = true
        sync.state.guard = true
        sync.state.msg = '저장 항목이 ' + meta.count + '개에서 ' + n + '개로 크게 줄어 자동 백업을 멈췄어요. 데이터가 지워졌다면 〈백업에서 복원〉을 누르세요'
        if (api.onChange) api.onChange(sync.state)
      }
      return
    }
    if (trackGuard) { trackGuard = false; sync.state.guard = false }
    var h = hashOf(snap)
    if (h === meta.hash) return
    meta.hash = h
    meta.count = n
    meta.updatedAt = Date.now()
    saveMeta()
    if (!sync.connected) return
    clearTimeout(trailing)
    var wait = now ? 0 : Math.max(0, 20000 - (Date.now() - lastPush))
    trailing = setTimeout(function () { lastPush = Date.now(); sync.schedulePush() }, wait)
  }
  function flush() { if (trailing) { clearTimeout(trailing); trailing = null; lastPush = Date.now(); sync.schedulePush() } }
  // 현재 상태를 기준으로 받아들인다 (의도적으로 줄였을 때 〈지금 백업〉이 사용)
  api.accept = function () { var sn = snapshot(); meta.hash = hashOf(sn); meta.count = Object.keys(sn).length; meta.updatedAt = Date.now(); trackGuard = false; sync.state.guard = false; saveMeta() }
  api.sync = sync
  api.track = track
  api.flush = flush
  api.snapshot = snapshot
  api.meta = meta
  api.restore = restore
  api.stats = function () {
    var snap = snapshot()
    var keys = Object.keys(snap)
    var bytes = 0
    keys.forEach(function (k) { bytes += k.length + snap[k].length })
    return { count: keys.length, bytes: bytes, updatedAt: meta.updatedAt }
  }
  api.exportJson = function () { return JSON.stringify({ app: 'saves', version: 2, updatedAt: meta.updatedAt || Date.now(), data: { entries: snapshot() } }, null, 2) }
  api.importJson = function (text, force) {
    var d = JSON.parse(text)
    var entries = (d && d.data && d.data.entries) || (d && d.entries)
    if (!entries || typeof entries !== 'object') throw new Error('형식이 달라요')
    var n = restore(entries, !!force)
    api.accept()
    if (sync.connected) sync.schedulePush()
    return n
  }
  // 게임 페이지용: 연결돼 있으면 5초마다 변화를 확인하고, 탭을 떠날 때 바로 백업한다
  api.start = function () {
    sync.init({ pull: false }).then(function () {
      if (!sync.connected) return
      track()
      setInterval(track, 5000)
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { track(true); flush() } })
      window.addEventListener('pagehide', function () { track(true); flush() })
    })
  }
  window.SaveBackup = api
})()
