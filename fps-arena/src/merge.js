// 그리기 횟수 줄이기: 같은 모양새(재질)의 부품들을 한 덩어리로 합친다.
// 물체가 많으면 컴퓨터가 화면 한 장마다 부품 수만큼 그리기를 반복해 느려지므로,
// 움직이지 않는 부품끼리 미리 합쳐 두면 훨씬 가볍다.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const KEEP_ATTR = ['position', 'normal', 'uv']
// 재질이 겉보기에 같은지 판단하는 열쇠 (같은 색으로 따로 만든 재질도 하나로 본다)
function matKey(m) {
  return [m.type, m.color && m.color.getHex(), m.map && m.map.uuid, m.bumpMap && m.bumpMap.uuid, m.transparent, m.opacity, m.side,
    m.specular && m.specular.getHex(), m.shininess, m.vertexColors, m.depthWrite, m.polygonOffset, m.fog].join('|')
}
function prep(geo, matrix, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  for (const k of Object.keys(g.attributes)) if (!KEEP_ATTR.includes(k)) g.deleteAttribute(k)
  if (color) {
    // 재질 색을 꼭짓점 색으로 옮긴다 → 색이 달라도 재질 하나로 그릴 수 있다
    const n = g.attributes.position.count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b }
    g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3))
  }
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
  g.morphAttributes = {}
  g.applyMatrix4(matrix)
  return g
}
function canMerge(o, keep) {
  return o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.children.length === 0 && !keep.has(o) && o.renderOrder === 0 && !Array.isArray(o.material) && o.visible
}
// 단색 불투명 재질(텍스처 없음)인지: 이런 부품은 꼭짓점 색으로 바꿔 하나로 합칠 수 있다
const plain = (m) => (m.isMeshLambertMaterial || m.isMeshPhongMaterial) && !m.map && !m.transparent && !m.vertexColors && m.side === THREE.FrontSide && !m.polygonOffset
function mergeList(parent, list, matrixOf, vcMat) {
  let saved = 0
  if (vcMat) {
    const flat = list.filter((o) => plain(o.material))
    if (flat.length >= 2) {
      const merged = mergeGeometries(flat.map((o) => prep(o.geometry, matrixOf(o), o.material.color)), false)
      if (merged) {
        merged.computeBoundingSphere()
        for (const o of flat) { o.parent.remove(o); o.geometry.dispose() }
        parent.add(new THREE.Mesh(merged, vcMat))
        saved += flat.length - 1
        list = list.filter((o) => !flat.includes(o))
      }
    }
  }
  const groups = new Map()
  for (const o of list) {
    const k = matKey(o.material)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(o)
  }
  for (const arr of groups.values()) {
    if (arr.length < 2) continue
    const merged = mergeGeometries(arr.map((o) => prep(o.geometry, matrixOf(o))), false)
    if (!merged) continue
    merged.computeBoundingSphere()
    for (const o of arr) { o.parent.remove(o); o.geometry.dispose() }
    parent.add(new THREE.Mesh(merged, arr[0].material))
    saved += arr.length - 1
  }
  return saved
}

// 움직이는 부품(축)이 있는 모델: 각 축(그룹) 안의 바로 아래 부품끼리만 합친다 → 애니메이션은 그대로
// vcMat: 단색 부품을 모아 그릴 꼭짓점 색 재질 (없으면 재질별로만 합친다)
export function mergeLocal(root, keep = new Set(), vcMat = null) {
  const nodes = []
  root.traverse((o) => { if (!o.isMesh || o.children.length) nodes.push(o) })
  let saved = 0
  for (const n of nodes) {
    const list = n.children.filter((c) => canMerge(c, keep))
    if (list.length < 2) continue
    saved += mergeList(n, list, (o) => { o.updateMatrix(); return o.matrix }, vcMat)
  }
  return saved
}

// 움직이지 않는 맵: 그룹을 가리지 않고 전부 월드 좌표로 구워 재질별로 합친다
export function mergeStatic(root, keep = new Set(), vcMat = new THREE.MeshLambertMaterial({ vertexColors: true })) {
  root.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const list = []
  root.traverse((o) => { if (canMerge(o, keep)) list.push(o) })
  const m = new THREE.Matrix4()
  const saved = mergeList(root, list, (o) => m.multiplyMatrices(inv, o.matrixWorld).clone(), vcMat)
  // 비어 버린 그룹 정리
  const empty = []
  root.traverse((o) => { if (o !== root && !o.isMesh && !o.isPoints && o.children.length === 0 && o.type === 'Group') empty.push(o) })
  for (const o of empty) o.parent && o.parent.remove(o)
  return saved
}
