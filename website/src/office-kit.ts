import * as T from 'three'

export const steel = 0xa49f97,
  cream = 0xf5f0e5,
  ash = 0xe3d1af,
  oak = 0xc99e72,
  chalk = 0xfffdf6,
  slate = 0x464844,
  ink = 0x272822,
  linen = 0xd4ccbb,
  paper = 0xfaf6ec,
  signal = 0xdf5a22
export const PI = Math.PI
export const clamp = (v: number) => Math.max(0, Math.min(1, v))
export const ramp = (p: number, a: number, b: number) => {
  const u = clamp((p - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export type P = [number, number, number]
type Part = { p: T.Object3D; m: T.Matrix4; c: T.Color }
type Batch = {
  g: T.BufferGeometry
  coarse: T.BufferGeometry
  mat: T.Material
  parts: Part[]
  mesh?: T.InstancedMesh
}

// Elliptical loft. Per-ring radii and offsets describe tailored seams, shells and hair.
function loft(profile: number[][], n: number, width = 2, ripple = 0) {
  const v: number[] = [],
    f: number[] = []
  for (const [y, rx, rz, dz = 0, dx = 0] of profile) {
    for (let i = 0; i < n; i++) {
      const u = (i * 2 * PI) / n,
        c = Math.cos(u),
        s = Math.sin(u),
        fac = 1 + ripple * Math.sin(7 * u + 5 * y)
      v.push(
        dx + rx * Math.sign(c) * Math.abs(c) ** (2 / width) * fac,
        y,
        dz + rz * Math.sign(s) * Math.abs(s) ** (2 / width) * fac,
      )
    }
  }
  for (let j = 0; j < profile.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i,
        b = j * n + ((i + 1) % n)
      f.push(a, a + n, b, b, a + n, b + n)
    }
  const last = (profile.length - 1) * n
  for (let i = 1; i < n - 1; i++) f.push(0, i, i + 1, last, last + i + 1, last + i)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setIndex(f)
  g.computeVertexNormals()
  return g
}
export function group(p: T.Object3D, x = 0, y = 0, z = 0, yaw = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = yaw
  p.add(g)
  return g
}
export function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 2
  return t
}

// One draw per primitive/material, across all departments. Parent groups carry
// the motion, so attaching keys, casters, fingers etc. creates no scene meshes.
export function kit(scene: T.Scene, low = false) {
  const root = group(scene)
  root.name = 'Headquarters'
  const targets: T.Mesh[] = []
  const hitGeo = new T.BoxGeometry()
  const hitMat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, visible: false })
  const proxies: { node: T.Group; mesh: T.Mesh }[] = []
  function hit(
    p: T.Group,
    action: string,
    id: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const node = group(p, x, y, z)
    node.scale.set(w, h, d)
    const mesh = new T.Mesh(hitGeo, hitMat)
    mesh.visible = false
    mesh.matrixAutoUpdate = false
    mesh.name = action + ' ' + id
    mesh.userData = { action, id }
    scene.add(mesh)
    targets.push(mesh)
    proxies.push({ node, mesh })
    return mesh
  }
  const n = low ? 8 : 12
  const primitive: Record<string, T.BufferGeometry> = {
    box: new T.BoxGeometry(),
    round: loft(
      [
        [-0.5, 0.43, 0.43],
        [-0.4, 0.49, 0.49],
        [-0.18, 0.5, 0.5],
        [0.18, 0.5, 0.5],
        [0.4, 0.49, 0.49],
        [0.5, 0.43, 0.43],
      ],
      low ? 12 : 20,
      5,
    ),
    sphere: new T.SphereGeometry(0.5, low ? 7 : 10, low ? 5 : 7),
    pin: new T.SphereGeometry(0.5, 6, 4),
    leaf: loft(
      [
        [-0.5, 0.025, 0.015],
        [0, 0.5, 0.28],
        [0.5, 0.02, 0.016],
      ],
      4,
    ),
    hub: new T.CylinderGeometry(0.5, 0.5, 1, 9),
    rod: new T.CylinderGeometry(0.5, 0.5, 1, low ? 6 : 9),
    disk: new T.CylinderGeometry(0.5, 0.5, 1, low ? 16 : 24),
    cone: new T.CylinderGeometry(0.5, 0.39, 1, n),
    tube: new T.CylinderGeometry(0.48, 0.39, 1, n),
    shade: new T.CylinderGeometry(0.16, 0.5, 1, n),
    face: loft(
      [
        [-0.51, 0.15, 0.24, -0.15],
        [-0.4, 0.32, 0.42, -0.1],
        [-0.17, 0.44, 0.48, -0.03],
        [0.06, 0.46, 0.495],
        [0.29, 0.445, 0.466],
        [0.48, 0.303, 0.344],
        [0.54, 0.08, 0.12],
      ],
      n,
    ),
    shirt: loft(
      [
        [0, 0.42, 0.39],
        [0.035, 0.49, 0.475],
        [0.08, 0.475, 0.44],
        [0.13, 0.499, 0.463],
        [0.21, 0.456, 0.44],
        [0.42, 0.405, 0.407, -0.04],
        [0.67, 0.446, 0.493, -0.01],
        [0.84, 0.481, 0.46],
        [0.925, 0.464, 0.39],
        [0.972, 0.36, 0.32],
        [1, 0.19, 0.274],
      ],
      n,
      2.25,
      0.022,
    ),
    bob: loft(
      [
        [-0.59, 0.465, 0.366, 0.147],
        [-0.53, 0.5, 0.39, 0.136],
        [-0.2, 0.48, 0.438, 0.088],
        [0.06, 0.49, 0.503, 0.034],
        [0.31, 0.456, 0.46],
        [0.48, 0.328, 0.352],
        [0.55, 0.06, 0.1],
      ],
      n,
      2.2,
      0.017,
    ),
    seat: loft(
      [
        [-0.51, 0.39, 0.413],
        [-0.386, 0.47, 0.475],
        [-0.04, 0.5, 0.5],
        [0.3, 0.48, 0.495],
        [0.49, 0.424, 0.441],
        [0.52, 0.17, 0.2],
      ],
      low ? 16 : 24,
      3.75,
    ),
    plane: new T.PlaneGeometry(),
    glass: new T.BoxGeometry(),
  }
  const distant: Record<string, T.BufferGeometry> = {
    sphere: primitive.pin,
    disk: primitive.hub,
    rod: new T.CylinderGeometry(0.5, 0.5, 1, 5),
    round: loft(
      [
        [-0.5, 0.42, 0.42],
        [0, 0.5, 0.5],
        [0.5, 0.42, 0.42],
      ],
      8,
      5,
    ),
    seat: loft(
      [
        [-0.5, 0.426, 0.426],
        [0, 0.5, 0.5],
        [0.5, 0.426, 0.426],
      ],
      8,
      4,
    ),
    face: new T.SphereGeometry(0.5, 7, 5),
    shirt: loft(
      [
        [0, 0.474, 0.456],
        [0.39, 0.404, 0.427],
        [0.811, 0.49, 0.487],
        [1, 0.28, 0.294],
      ],
      8,
      2.1,
    ),
    bob: loft(
      [
        [-0.56, 0.456, 0.367, 0.12],
        [0.11, 0.5, 0.498, 0.027],
        [0.45, 0.308, 0.345],
      ],
      8,
    ),
  }
  const radial = texture(64, 64, (ctx) => {
    const r = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'white')
    r.addColorStop(0.5, 'rgba(255,255,255,.45)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = r
    ctx.fillRect(0, 0, 64, 64)
  })
  const materials: Record<string, T.Material> = {
    solid: new T.MeshStandardMaterial({ roughness: 0.64 }),
    steel: new T.MeshStandardMaterial({ roughness: 0.26, metalness: 0.8 }),
    cloth: new T.MeshStandardMaterial({ roughness: 0.9 }),
    wood: new T.MeshStandardMaterial({ roughness: 0.49 }),
    glass: new T.MeshStandardMaterial({
      transparent: true,
      opacity: 0.13,
      roughness: 0.13,
      metalness: 0.08,
      depthWrite: false,
    }),
    frost: new T.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false }),
    darken: new T.MeshBasicMaterial({ transparent: true, opacity: 0.225, map: radial, depthWrite: false }),
    markings: new T.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false }),
    light: new T.MeshBasicMaterial(),
    pool: new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      map: radial,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  }
  const batches = new Map<string, Batch>()
  function shape(
    p: T.Group,
    type: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    m = 'solid',
    rx = 0,
    ry = 0,
    rz = 0,
    q?: T.Quaternion,
  ) {
    if (type === 'sphere' && Math.max(w, h, d) < 0.092) type = 'pin'
    if (type === 'disk' && w < 0.084) type = 'hub'
    const key = type + '_' + m
    if (!batches.has(key))
      batches.set(key, {
        g: primitive[type],
        coarse: distant[type] || primitive[type],
        mat: materials[m],
        parts: [],
      })
    const local = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      q || new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
      new T.Vector3(w, h, d),
    )
    batches.get(key)!.parts.push({ p, m: local, c: new T.Color(c) })
  }
  function beam(p: T.Group, a: P, b: P, d: number, c: number, m = 'solid', type = 'rod') {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = v.length()
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
    shape(p, type, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, d, length, d, c, m, 0, 0, 0, q)
  }
  function box(
    p: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    m = 'solid',
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    shape(p, 'box', x, y, z, w, h, d, c, m, rx, ry, rz)
  }
  function disc(
    p: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    c: number,
    m = 'solid',
    rx = 0,
    rz = 0,
  ) {
    shape(p, 'disk', x, y, z, w, h, w, c, m, rx, 0, rz)
  }
  function ball(
    p: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    m = 'solid',
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    shape(p, 'sphere', x, y, z, w, h, d, c, m, rx, ry, rz)
  }
  function shadow(p: T.Group, x: number, y: number, z: number, w: number, d: number) {
    shape(p, 'plane', x, y, z, w, d, 1, 0x352516, 'darken', -PI / 2)
  }
  function pool(p: T.Group, x: number, y: number, z: number, w: number, d: number) {
    shape(p, 'plane', x, y, z, w, d, 1, 0xffba72, 'pool', -PI / 2)
  }
  function label(
    p: T.Group,
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ) {
    if (!materials[id]) materials[id] = new T.MeshBasicMaterial({ map: texture(512, 288, draw) })
    shape(p, 'plane', x, y, z, w, h, 1, 0xffffff, id)
  }
  const basis = new T.Matrix4()
  function finish() {
    for (const [key, b] of batches) {
      const mesh = new T.InstancedMesh(b.g, b.mat, b.parts.length)
      mesh.frustumCulled = false
      mesh.castShadow =
        !b.mat.transparent &&
        b.mat.type !== 'MeshBasicMaterial' &&
        !key.startsWith('pin_') &&
        !key.startsWith('hub_')
      mesh.receiveShadow = mesh.castShadow
      mesh.name = 'Office · ' + key
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.visible = false
      scene.add(mesh)
      b.mesh = mesh
    }
  }
  function update(night: number, wide: boolean) {
    root.updateMatrixWorld(true)
    materials.pool.opacity = 0.04 + night * 0.73
    materials.darken.opacity = 0.23 + night * 0.22
    materials.glass.opacity = 0.18 + night * 0.096
    for (const name of ['solid', 'steel', 'wood', 'cloth']) {
      const m = materials[name] as T.MeshStandardMaterial
      m.emissive.setHex(0xc18b5d)
      m.emissiveIntensity = night * 0.066
    }
    for (const { node, mesh } of proxies) {
      mesh.visible = !node.userData.hidden
      if (mesh.visible) {
        mesh.matrix.copy(node.matrixWorld)
        mesh.matrixWorld.copy(mesh.matrix)
      }
    }
    for (const b of batches.values()) {
      const mesh = b.mesh!
      mesh.geometry = wide ? b.coarse : b.g
      let j = 0
      for (const part of b.parts) {
        if (part.p.userData.hidden) continue
        mesh.setMatrixAt(j, basis.multiplyMatrices(part.p.matrixWorld, part.m))
        mesh.setColorAt(j++, part.c)
      }
      mesh.count = j
      mesh.visible = j > 0
      if (j) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.instanceColor!.needsUpdate = true
      }
    }
  }
  function visibility(p: T.Object3D, hidden = false) {
    p.userData.hidden = hidden || !p.visible
    for (const child of p.children) visibility(child, p.userData.hidden)
  }
  return {
    root,
    targets,
    low,
    shape,
    box,
    disc,
    ball,
    beam,
    shadow,
    pool,
    hit,
    label,
    materials,
    finish,
    update,
    visibility,
  }
}
export type Kit = ReturnType<typeof kit>
