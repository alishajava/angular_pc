// 서킷 정의와 생성. 극좌표 r(θ) 에 몇 개의 굴곡(harmonic)을 얹은 닫힌 곡선이라
// 스스로 교차하지 않는다. 일정한 간격(spacing)으로 다시 점을 찍어 중심선을 만들고,
// 각 점의 방향 · 곡률 · "이 점에서 낼 수 있는 최고 속도"(AI 가 쓰는 속도표)를 계산한다.

export const TRACKS = [
  {
    id: 'speedway',
    name: '스피드웨이',
    desc: '긴 직선과 빠른 코너. 최고속도 싸움.',
    width: 210,
    ctrl: [[-3600, -900], [-1800, -1000], [800, -1000], [3000, -950], [4400, -500], [4700, 500], [4000, 1300], [2900, 1100], [2100, 1600], [1100, 1900], [-100, 1500], [-900, 800], [-1800, 700], [-2700, 1200], [-3700, 900], [-4400, 200], [-4300, -500]],
    color: '#e4572e',
  },
  {
    id: 'harbor',
    name: '하버 스트리트',
    desc: '좁고 꺾이는 시가지 코스. 브레이킹이 중요.',
    width: 190,
    ctrl: [[-2600, -1200], [-800, -1300], [1200, -1300], [2400, -1000], [2700, -200], [2000, 300], [2300, 900], [2900, 1500], [2100, 2100], [900, 1900], [200, 1300], [-600, 1700], [-1500, 2200], [-2600, 1900], [-3000, 1000], [-2300, 300], [-3000, -300]],
    color: '#2e86e4',
  },
  {
    id: 'alpine',
    name: '알파인 링',
    desc: '연속되는 S자 코너. 리듬이 열쇠.',
    width: 200,
    ctrl: [[-2800, -300], [-2300, -1300], [-1200, -1700], [-200, -1200], [300, -300], [1200, -100], [2300, -500], [3100, -1200], [3800, -300], [3600, 800], [2600, 1400], [1500, 1000], [700, 1600], [-400, 2000], [-1700, 1700], [-2500, 1000]],
    color: '#3fae6b',
  },
]

// 육성 모드용 추가 서킷: 기존 코스를 좌우/상하 뒤집은 변형
const mirror = (def, id, name, desc, sx, sy, scale) => ({ ...def, id, name, desc, scale, ctrl: def.ctrl.map(([x, y]) => [x * sx, y * sy]).reverse() })
TRACKS.push(
  mirror(TRACKS[1], 'kartpark', '동네 카트장', '좁고 아기자기한 카트 코스.', -1, 1, 0.62),
  mirror(TRACKS[2], 'local', '지역 서킷', '리듬감 있는 S자 코스.', 1, -1, 0.92),
  mirror(TRACKS[0], 'national', '전국 서킷', '빠른 직선이 많은 코스.', -1, -1, 1.05),
)

export const SPACING = 34
export const ALAT_AI = 1250 // AI 가 가정하는 횡가속도 한계
const VTOP = 1150
const ACC_PROFILE = 330
const BRAKE_PROFILE = 1150

const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

function rawLoop(def) {
  // 중심(centripetal) Catmull-Rom: 제어점을 부드럽게 잇는 닫힌 곡선
  const SC = def.scale ?? 1.45 // 서킷 전체 크기 배율
  const P = def.ctrl.map(([x, y]) => ({ x: x * SC, y: y * SC }))
  const n = P.length
  const out = []
  const tj = (ti, a, b) => ti + Math.pow(Math.hypot(b.x - a.x, b.y - a.y), 0.5)
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n]
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3)
    for (let k = 0; k < 80; k++) {
      const t = t1 + ((t2 - t1) * k) / 80
      const L = (pa, pb, ta, tb) => ({ x: ((tb - t) * pa.x + (t - ta) * pb.x) / (tb - ta), y: ((tb - t) * pa.y + (t - ta) * pb.y) / (tb - ta) })
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3)
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3)
      out.push(L(B1, B2, t1, t2))
    }
  }
  return out
}

function resample(raw, spacing) {
  const n = raw.length
  let len = 0
  const cum = [0]
  for (let i = 0; i < n; i++) {
    const a = raw[i]
    const b = raw[(i + 1) % n]
    len += Math.hypot(b.x - a.x, b.y - a.y)
    cum.push(len)
  }
  const N = Math.round(len / spacing)
  const step = len / N
  const out = []
  let j = 0
  for (let k = 0; k < N; k++) {
    const d = k * step
    while (cum[j + 1] < d) j++
    const a = raw[j % n]
    const b = raw[(j + 1) % n]
    const t = (d - cum[j]) / (cum[j + 1] - cum[j])
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return { pts: out, spacing: step }
}

export function buildTrack(def) {
  let { pts, spacing } = resample(rawLoop(def), SPACING)
  let N = pts.length
  // 곡률 (부호 있음)
  const headingOf = (arr) => arr.map((p, i) => { const q = arr[(i + 1) % N]; return Math.atan2(q.y - p.y, q.x - p.x) })
  let heading = headingOf(pts)
  let curvS = heading.map((h, i) => wrapAngle(heading[(i + 1) % N] - h) / spacing)
  const smooth = (arr, r) => arr.map((_, i) => { let s = 0; for (let k = -r; k <= r; k++) s += arr[(i + k + N) % N]; return s / (2 * r + 1) })
  curvS = smooth(curvS, 2)
  // 가장 곧은 구간을 출발선으로: 곡률 합이 가장 작은 창
  const WIN = 60
  let bestI = 0
  let bestS = Infinity
  for (let i = 0; i < N; i++) {
    let s = 0
    for (let k = 0; k < WIN; k += 2) s += Math.abs(curvS[(i + k) % N])
    if (s < bestS) { bestS = s; bestI = i }
  }
  const start = (bestI + 34) % N
  pts = pts.map((_, i) => pts[(i + start) % N])
  heading = headingOf(pts)
  curvS = heading.map((h, i) => wrapAngle(heading[(i + 1) % N] - h) / spacing)
  curvS = smooth(curvS, 2)
  const curv = curvS.map((c) => Math.abs(c))
  // 속도표: 코너 한계속도 → 브레이킹(역방향) → 가속(정방향)
  const v = curv.map((c) => Math.min(VTOP, Math.sqrt(ALAT_AI / Math.max(c, 1e-5))))
  for (let pass = 0; pass < 3; pass++) {
    for (let i = N * 2 - 1; i >= 0; i--) {
      const a = i % N
      const b = (i + 1) % N
      v[a] = Math.min(v[a], Math.sqrt(v[b] * v[b] + 2 * BRAKE_PROFILE * spacing))
    }
    for (let i = 0; i < N * 2; i++) {
      const a = i % N
      const b = (i + 1) % N
      v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + 2 * ACC_PROFILE * spacing))
    }
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of pts) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y) }
  // 부스터 패드: 곧은 구간에 골고루 (출발선 근처는 피한다)
  const pads = []
  const cand = curv.map((c, i) => {
    let m = 0
    for (let k = -4; k <= 4; k++) m = Math.max(m, curv[(i + k + N) % N])
    return { i, m }
  }).filter((o) => o.i > 26 && o.i < N - 12 && o.m < 0.0012).sort((x, y) => x.m - y.m)
  const want = 5
  for (const o of cand) {
    if (pads.length >= want) break
    if (pads.every((p) => Math.min(Math.abs(p - o.i), N - Math.abs(p - o.i)) > N / 8)) pads.push(o.i)
  }
  const minRadius = 1 / Math.max(...curv)
  // 나무: 코스에서 충분히 떨어진 곳에 (시드 고정)
  const trees = []
  let seed = 12345
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  for (let tries = 0; tries < 2500 && trees.length < 260; tries++) {
    const x = minX - 700 + rnd() * (maxX - minX + 1400)
    const y = minY - 700 + rnd() * (maxY - minY + 1400)
    let d = Infinity
    for (let i = 0; i < N; i += 3) d = Math.min(d, Math.hypot(pts[i].x - x, pts[i].y - y))
    if (d > def.width / 2 + 320) trees.push({ x, y, r: 40 + rnd() * 50, c: rnd() })
  }
  return {
    def, pts, N, spacing, heading, curv, vprof: v, width: def.width,
    length: N * spacing, bounds: { minX, minY, maxX, maxY }, minRadius, trees, pads,
  }
}

// 중심선에서 가장 가까운 점 찾기. hint 가 있으면 그 근처(±win)만 훑어 빠르게.
export function nearest(tr, x, y, hint = -1, win = 30) {
  const { pts, N } = tr
  let bi = 0
  let bd = Infinity
  if (hint < 0) {
    for (let i = 0; i < N; i++) {
      const d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2
      if (d < bd) { bd = d; bi = i }
    }
  } else {
    for (let k = -win; k <= win; k++) {
      const i = (hint + k + N) % N
      const d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2
      if (d < bd) { bd = d; bi = i }
    }
  }
  let best = null
  for (const s of [(bi - 1 + N) % N, bi]) {
    const a = pts[s]
    const b = pts[(s + 1) % N]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const L2 = dx * dx + dy * dy
    let t = ((x - a.x) * dx + (y - a.y) * dy) / L2
    t = Math.max(0, Math.min(1, t))
    const cx = a.x + dx * t
    const cy = a.y + dy * t
    const d = Math.hypot(x - cx, y - cy)
    if (!best || d < best.dist) {
      const L = Math.sqrt(L2)
      const lat = (dx / L) * (y - a.y) - (dy / L) * (x - a.x) // + : 진행 방향 기준 오른쪽
      best = { idx: s, t, fidx: s + t, dist: d, lat, cx, cy }
    }
  }
  return best
}

export function pointAt(tr, fidx, lateral = 0) {
  const N = tr.N
  const i = ((Math.floor(fidx) % N) + N) % N
  const t = fidx - Math.floor(fidx)
  const a = tr.pts[i]
  const b = tr.pts[(i + 1) % N]
  const h = tr.heading[i]
  const x = a.x + (b.x - a.x) * t
  const y = a.y + (b.y - a.y) * t
  return { x: x - Math.sin(h) * lateral, y: y + Math.cos(h) * lateral, h }
}

// 서킷이 스스로 겹치는지 (겹치면 레이스가 망가진다): 멀리 떨어진 두 점이 너무 가까운 곳이 있는지 본다
export function minSeparation(tr) {
  const { pts, N } = tr
  let md = Infinity
  for (let i = 0; i < N; i += 2) {
    for (let j = i + 40; j < N; j += 2) {
      if (N - (j - i) < 40) continue
      md = Math.min(md, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y))
    }
  }
  return md
}

// 마우스로 그린 화면 좌표 → 서킷 제어점. 실패하면 { error } 를 돌려준다.
export function customFromStroke(raw, width = 200) {
  if (raw.length < 12) return { error: '조금 더 길게 그려 주세요' }
  const pts = raw.slice()
  pts.push(pts[0])
  let len = 0
  const cum = [0]
  for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); cum.push(len) }
  if (len < 400) return { error: '조금 더 크게 그려 주세요' }
  const M = 36
  let c = []
  let j = 0
  for (let k = 0; k < M; k++) {
    const d = (k / M) * len
    while (cum[j + 1] < d) j++
    const t = (d - cum[j]) / (cum[j + 1] - cum[j] || 1)
    c.push({ x: pts[j].x + (pts[j + 1].x - pts[j].x) * t, y: pts[j].y + (pts[j + 1].y - pts[j].y) * t })
  }
  for (let iter = 1; iter <= 9; iter++) {
    c = c.map((p, i) => {
      const a = c[(i - 1 + M) % M]
      const b = c[(i + 1) % M]
      return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 }
    })
    if (iter < 3) continue
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const p of c) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y) }
    const sc = 11000 / Math.max(maxX - minX, maxY - minY, 1)
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const ctrl = c.map((p) => [Math.round((p.x - cx) * sc), Math.round((p.y - cy) * sc)])
    const def = { id: 'custom', name: '내가 그린 코스', desc: '직접 그린 나만의 서킷.', width, ctrl, scale: 1, color: '#f2c14e' }
    const tr = buildTrack(def)
    if (minSeparation(tr) < width * 1.7) { if (iter === 9) return { error: '코스가 겹치거나 너무 가까워요. 겹치지 않게 다시 그려 주세요' }; continue }
    if (tr.minRadius < 170) { if (iter === 9) return { error: '코너가 너무 급해요. 더 부드럽게 그려 주세요' }; continue }
    return { def }
  }
  return { error: '다시 그려 주세요' }
}
