/* SYNC:BEGIN — 공용 외부 저장 모듈 (원본: shared/app-sync.js, 앱 HTML 에는 shared/inline-sync.py 가 복사해 넣는다)
 * 브라우저 데이터를 지워도 남도록, 바뀔 때마다 (1) 내 컴퓨터의 파일, (2) GitHub 비공개 Gist 에 자동 저장한다.
 * 앱은 createSync({ id, name, payload, size, replace, merge, getUpdated }) 만 넘기면 된다. */
function createSync(cfg) {
  const GNAME = cfg.id + '-sync'
  const GFILE = cfg.id + '.json'
  const GH_KEY = cfg.id + '-gh-v1'
  const state = { fileSupported: typeof window.showSaveFilePicker === 'function', fileName: '', fileState: 'none', fileAt: 0, ghLogin: '', ghState: 'none', ghAt: 0, msg: '' }
  let fileHandle = null
  let gh = null
  let timer = null
  let busy = false
  let again = false
  const emit = () => { try { cfg.onChange && cfg.onChange(state) } catch (e) { /* noop */ } }

  // ---- IndexedDB: 파일 핸들 보관 ----
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('app-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
  const idbGet = async (k) => { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null) }) } catch (e) { return null } }
  const idbSet = async (k, v) => { try { const db = await idb(); await new Promise((res) => { const tx = db.transaction('kv', 'readwrite'); if (v === null) tx.objectStore('kv').delete(k); else tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = res }) } catch (e) { /* noop */ } }

  const envelope = () => ({ app: cfg.id, version: 2, updatedAt: cfg.getUpdated() || Date.now(), data: cfg.payload() })
  const unwrap = (env) => (env && env.data ? env.data : env)
  const stamp = (env) => (env && env.updatedAt) || 0
  const countOf = (env) => { try { return cfg.size(unwrap(env)) } catch (e) { return 0 } }

  // ---- 파일 ----
  const FTYPES = [{ description: 'JSON 백업 파일', accept: { 'application/json': ['.json'] } }]
  async function perm(h, ask) {
    const o = { mode: 'readwrite' }
    try {
      if ((await h.queryPermission(o)) === 'granted') return true
      if (ask && (await h.requestPermission(o)) === 'granted') return true
    } catch (e) { /* noop */ }
    return false
  }
  async function fileRead(h) { const f = await h.getFile(); const t = await f.text(); return t.trim() ? JSON.parse(t) : null }
  async function fileWrite(h, text) { const w = await h.createWritable(); await w.write(text); await w.close() }

  // ---- GitHub Gist ----
  async function ghFetch(path, opt = {}) {
    return fetch('https://api.github.com' + path, { ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + gh.token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } })
  }
  const ghSave = () => { try { localStorage.setItem(GH_KEY, JSON.stringify(gh)) } catch (e) { /* noop */ } }
  async function ghRead() {
    if (!gh.gistId) return null
    const r = await ghFetch('/gists/' + gh.gistId)
    if (r.status === 404) { gh.gistId = ''; ghSave(); return null }
    if (!r.ok) throw new Error(r.status === 401 ? '토큰이 만료되었거나 올바르지 않아요' : 'GitHub 오류 ' + r.status)
    const g = await r.json()
    const f = g.files && g.files[GFILE]
    if (!f) return null
    const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content
    return text && text.trim() ? JSON.parse(text) : null
  }
  async function ghWrite(text) {
    if (!gh.gistId) {
      const r = await ghFetch('/gists', { method: 'POST', body: JSON.stringify({ description: GNAME, public: false, files: { [GFILE]: { content: text } } }) })
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? '토큰 권한(gist)을 확인해 주세요' : 'GitHub 오류 ' + r.status)
      gh.gistId = (await r.json()).id
      ghSave()
      return
    }
    const r = await ghFetch('/gists/' + gh.gistId, { method: 'PATCH', body: JSON.stringify({ files: { [GFILE]: { content: text } } }) })
    if (!r.ok) throw new Error(r.status === 401 ? '토큰이 만료되었거나 올바르지 않아요' : 'GitHub 오류 ' + r.status)
  }

  // ---- 보호: (옵션) 백업보다 이 브라우저의 데이터가 훨씬 적으면 자동으로 덮어쓰지 않는다 (데이터가 지워진 직후의 실수 방지) ----
  let guarded = false
  async function guardOk() {
    if (!cfg.guardShrink || guarded) return true
    let local = 0
    try { local = cfg.size(cfg.payload()) } catch (e) { /* noop */ }
    let rc = 0
    if (fileHandle && (await perm(fileHandle, false))) { try { rc = Math.max(rc, countOf(await fileRead(fileHandle))) } catch (e) { /* noop */ } }
    if (gh) { try { rc = Math.max(rc, countOf(await ghRead())) } catch (e) { /* noop */ } }
    if (rc > 0 && local < rc * 0.5) { state.guard = true; state.msg = `백업(${rc}개)보다 이 브라우저(${local}개)가 훨씬 적어서 자동 백업을 멈췄어요. 데이터가 지워졌다면 〈복원〉을 먼저 눌러 주세요`; return false }
    guarded = true; state.guard = false
    return true
  }

  // ---- 밖으로 저장 (바뀐 뒤 0.7초 모아서) ----
  function schedulePush() {
    if (!fileHandle && !gh) return
    clearTimeout(timer)
    timer = setTimeout(pushNow, 700)
  }
  async function pushNow() {
    if (busy) { again = true; return }
    busy = true
    try {
      if (!(await guardOk())) return
      const text = JSON.stringify(envelope(), null, 2)
      if (fileHandle) {
        if (await perm(fileHandle, false)) {
          try { await fileWrite(fileHandle, text); state.fileState = 'ok'; state.fileAt = Date.now() } catch (e) { state.fileState = 'error'; state.msg = '파일 저장 실패: ' + e.message }
        } else state.fileState = 'perm'
      }
      if (gh) {
        try { await ghWrite(text); state.ghState = 'ok'; state.ghAt = Date.now() } catch (e) { state.ghState = 'error'; state.msg = 'GitHub: ' + e.message }
      }
    } finally { busy = false; emit(); if (again) { again = false; schedulePush() } }
  }

  // 새로 연결할 때: 저장된 쪽에 내용이 있는지에 따라 가져오기/합치기/올리기를 정한다
  async function resolveConnect(remote, where) {
    const rc = countOf(remote)
    const lc = (() => { try { return cfg.size(cfg.payload()) } catch (e) { return 0 } })()
    if (!rc) return 'push'
    if (!lc) { cfg.replace(unwrap(remote), stamp(remote)); state.msg = `${where}에서 ${rc}개를 불러왔어요`; return 'pulled' }
    if (confirm(`${where}에 ${rc}개, 이 브라우저에 ${lc}개가 있어요.\n\n[확인] 둘을 합쳐서 계속 저장\n[취소] 연결하지 않음`)) { cfg.merge(unwrap(remote)); state.msg = `${where}의 내용을 합쳤어요`; return 'merged' }
    return 'cancel'
  }

  const api = {
    state,
    schedulePush,
    pushNow,
    get connected() { return !!(fileHandle || gh) },
    async init(opts = {}) {
      try { const g = JSON.parse(localStorage.getItem(GH_KEY) || 'null'); if (g && g.token) { gh = g; state.ghState = 'idle'; state.ghLogin = g.login || '' } } catch (e) { /* noop */ }
      const h = await idbGet('handle:' + cfg.id)
      if (h) { fileHandle = h; state.fileName = h.name; state.fileState = (await perm(h, false)) ? 'idle' : 'perm' }
      emit()
      if (opts.pull !== false) await api.pull(false)
      else { if (fileHandle && state.fileState === 'idle') state.fileState = 'ok'; if (gh && state.ghState === 'idle') state.ghState = 'ok' }
      emit()
    },
    // 저장해 둔 쪽에서 불러오기: force=false 면 더 최신일 때만, true 면 항상(복원)
    async pull(force) {
      const cands = []
      if (fileHandle && (state.fileState === 'idle' || state.fileState === 'ok' || force)) {
        if (await perm(fileHandle, !!force)) { try { cands.push(await fileRead(fileHandle)); state.fileState = 'idle' } catch (e) { state.fileState = 'error'; state.msg = '파일을 읽지 못했어요' } } else state.fileState = 'perm'
      }
      if (gh) { try { cands.push(await ghRead()) } catch (e) { state.ghState = 'error'; state.msg = 'GitHub: ' + e.message } }
      const best = cands.filter((c) => c && countOf(c) >= 0).sort((a, b) => stamp(b) - stamp(a))[0]
      if (best && (force || stamp(best) > (cfg.getUpdated() || 0))) { cfg.replace(unwrap(best), stamp(best), !!force); state.msg = force ? '백업에서 복원했어요' : '저장해 둔 최신 내용을 불러왔어요'; guarded = true }
      else if (force) state.msg = '불러올 백업이 없어요'
      if (fileHandle && state.fileState === 'idle') state.fileState = 'ok'
      if (gh && state.ghState === 'idle') state.ghState = 'ok'
      emit()
    },
    async forcePush() { guarded = true; clearTimeout(timer); await pushNow() },
    // 파일: 새로 만들기 / 기존 파일 열기
    async linkFile(mode) {
      let h
      try {
        if (mode === 'new') h = await window.showSaveFilePicker({ suggestedName: cfg.id + '-backup.json', types: FTYPES })
        else [h] = await window.showOpenFilePicker({ types: FTYPES })
      } catch (e) { return }
      if (!(await perm(h, true))) { state.msg = '파일 쓰기 권한이 필요해요'; emit(); return }
      let remote = null
      try { remote = await fileRead(h) } catch (e) { remote = null }
      const r = await resolveConnect(remote, '파일')
      if (r === 'cancel') { emit(); return }
      fileHandle = h
      state.fileName = h.name
      await idbSet('handle:' + cfg.id, h)
      await pushNow()
    },
    async reauthFile() { if (fileHandle && (await perm(fileHandle, true))) { state.fileState = 'idle'; let r = null; try { r = await fileRead(fileHandle) } catch (e) { /* noop */ } if (r && stamp(r) > (cfg.getUpdated() || 0)) cfg.replace(unwrap(r), stamp(r)); await pushNow() } },
    async unlinkFile() { fileHandle = null; state.fileName = ''; state.fileState = 'none'; await idbSet('handle:' + cfg.id, null); emit() },
    // GitHub: 토큰으로 연결
    async connectGithub(token) {
      token = (token || '').trim()
      if (!token) throw new Error('토큰을 입력해 주세요')
      const prev = gh
      gh = { token, login: '', gistId: '' }
      try {
        const u = await ghFetch('/user')
        if (!u.ok) throw new Error(u.status === 401 ? '토큰이 올바르지 않아요' : 'GitHub 연결 실패 (' + u.status + ')')
        gh.login = (await u.json()).login
        for (let page = 1; page <= 3 && !gh.gistId; page++) {
          const l = await ghFetch('/gists?per_page=100&page=' + page)
          if (!l.ok) break
          const arr = await l.json()
          const f = arr.find((g) => g.description === GNAME)
          if (f) gh.gistId = f.id
          if (arr.length < 100) break
        }
        const remote = gh.gistId ? await ghRead() : null
        const r = await resolveConnect(remote, 'GitHub')
        if (r === 'cancel') { gh = prev; emit(); return }
        ghSave()
        state.ghLogin = gh.login
        state.ghState = 'idle'
        await pushNow()
      } catch (e) { gh = prev; throw e }
    },
    disconnectGithub() { gh = null; try { localStorage.removeItem(GH_KEY) } catch (e) { /* noop */ } state.ghState = 'none'; state.ghLogin = ''; emit() },
    get gistId() { return gh && gh.gistId },
  }
  return api
}
/* SYNC:END */
