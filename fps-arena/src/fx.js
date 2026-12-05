// 충돌 효과: 파편(인스턴스 박스) · 불꽃 · 연기/불 스프라이트 풀
import * as THREE from 'three'

export function createFx(root, gravity = 900) {
  const MAXD = 180
  const geo = new THREE.BoxGeometry(1, 1, 1)
  const debris = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXD)
  debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  debris.frustumCulled = false
  const col = new THREE.Color()
  const D = []
  const dummy = new THREE.Object3D()
  dummy.scale.setScalar(0)
  for (let i = 0; i < MAXD; i++) {
    D.push({ life: 0 })
    dummy.updateMatrix()
    debris.setMatrixAt(i, dummy.matrix)
    debris.setColorAt(i, col.set(0xffffff))
  }
  root.add(debris)
  let dHead = 0

  // 연기 · 불
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  const puff = new THREE.CanvasTexture(cv)
  const MAXS = 90
  const S = []
  for (let i = 0; i < MAXS; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0 }))
    sp.visible = false
    sp.frustumCulled = false
    root.add(sp)
    S.push({ sp, life: 0, max: 1, grow: 1, vx: 0, vy: 0, vz: 0, base: 20, a: 0.6 })
  }
  let sHead = 0

  function chip(x, y, z, vx, vy, vz, color, sx, sy, sz, life, bright = false) {
    const i = dHead++ % MAXD
    const d = D[i]
    Object.assign(d, { x, y, z, vx, vy, vz, sx, sy, sz, life, max: life, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, vrx: (Math.random() - 0.5) * 18, vry: (Math.random() - 0.5) * 18, bright })
    debris.setColorAt(i, col.set(color))
    debris.instanceColor.needsUpdate = true
  }
  function puffAt(x, y, z, kind) {
    const i = sHead++ % MAXS
    const s = S[i]
    const fire = kind === 'fire'
    s.life = s.max = fire ? 0.45 : 1.3
    s.vx = (Math.random() - 0.5) * 40
    s.vz = (Math.random() - 0.5) * 40
    s.vy = fire ? 60 + Math.random() * 40 : 35 + Math.random() * 30
    s.base = fire ? 14 : 18
    s.grow = fire ? 1.4 : 3.2
    s.a = fire ? 0.85 : 0.6
    s.sp.position.set(x, y, z)
    s.sp.material.color.set(fire ? 0xff8a2a : 0x3a3a3e)
    s.sp.material.blending = fire ? THREE.AdditiveBlending : THREE.NormalBlending
    s.sp.visible = true
  }
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const pos = new THREE.Vector3()
  const sc = new THREE.Vector3()
  function update(dt) {
    if (dt <= 0) return
    for (let i = 0; i < MAXD; i++) {
      const d = D[i]
      if (d.life <= 0) continue
      d.life -= dt
      if (d.life <= 0) { m.makeScale(0, 0, 0); debris.setMatrixAt(i, m); continue }
      d.vy -= gravity * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.z += d.vz * dt
      if (d.y < d.sy * 0.5) { d.y = d.sy * 0.5; d.vy *= -0.35; d.vx *= 0.7; d.vz *= 0.7; d.vrx *= 0.6; d.vry *= 0.6 }
      d.rx += d.vrx * dt
      d.ry += d.vry * dt
      const k = Math.min(1, d.life / 0.5)
      e.set(d.rx, d.ry, d.rz)
      q.setFromEuler(e)
      pos.set(d.x, d.y, d.z)
      sc.set(d.sx * k, d.sy * k, d.sz * k)
      m.compose(pos, q, sc)
      debris.setMatrixAt(i, m)
    }
    debris.instanceMatrix.needsUpdate = true
    for (const s of S) {
      if (s.life <= 0) continue
      s.life -= dt
      if (s.life <= 0) { s.sp.visible = false; continue }
      const t = 1 - s.life / s.max
      s.sp.position.x += s.vx * dt
      s.sp.position.y += s.vy * dt
      s.sp.position.z += s.vz * dt
      s.sp.scale.setScalar(s.base * (1 + t * s.grow))
      s.sp.material.opacity = s.a * (1 - t)
    }
  }
  return { chip, puffAt, update }
}
