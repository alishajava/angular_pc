// 무기 정의 + 1인칭 총 모델(상자로 조립)
import * as THREE from 'three'

export const WEAPONS = [
  { id: 'pistol', name: '권총', dmg: 30, rate: 0.2, mag: 12, reserveMax: 96, reserve0: 48, reload: 1.15, auto: false, spread: 0.004, bloom: 0.01, pellets: 1, kick: 0.9 },
  { id: 'rifle', name: '돌격소총', dmg: 18, rate: 0.085, mag: 30, reserveMax: 180, reserve0: 90, reload: 1.8, auto: true, spread: 0.007, bloom: 0.022, pellets: 1, kick: 0.6 },
  { id: 'shotgun', name: '샷건', dmg: 12, rate: 0.8, mag: 6, reserveMax: 36, reserve0: 18, reload: 2.3, auto: false, spread: 0.05, bloom: 0, pellets: 9, kick: 2.2 },
]

const mat = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra })
export function makeViewModel(id) {
  const g = new THREE.Group()
  const add = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); g.add(m); return m }
  const dark = 0x23262d
  const metal = 0x4d535f
  let muzzleZ = -0.4
  if (id === 'pistol') {
    add(0.06, 0.08, 0.26, metal, 0, 0, -0.1)
    add(0.055, 0.1, 0.07, dark, 0, -0.08, 0.0)
    add(0.03, 0.03, 0.06, 0xe8b030, 0, 0.05, -0.2)
    muzzleZ = -0.25
  } else if (id === 'rifle') {
    add(0.07, 0.09, 0.5, dark, 0, 0, -0.15)
    add(0.04, 0.04, 0.22, metal, 0, 0.01, -0.5)
    add(0.06, 0.14, 0.06, metal, 0, -0.1, -0.08)
    add(0.055, 0.1, 0.18, 0x6a4a2a, 0, -0.01, 0.2)
    add(0.03, 0.045, 0.12, metal, 0, 0.07, -0.2)
    muzzleZ = -0.62
  } else {
    add(0.08, 0.09, 0.55, 0x5a3d20, 0, -0.01, -0.12)
    add(0.045, 0.045, 0.5, metal, 0, 0.03, -0.45)
    add(0.075, 0.07, 0.16, 0x3a2a18, 0, -0.04, -0.3)
    muzzleZ = -0.72
  }
  const flash = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 }))
  flash.rotation.x = -Math.PI / 2
  flash.position.set(0, 0.02, muzzleZ - 0.08)
  flash.visible = false
  g.add(flash)
  g.userData = { flash, muzzleZ }
  return g
}
