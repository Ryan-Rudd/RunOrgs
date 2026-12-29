import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { s, clamp } from './camera'
import { state } from './demo'

export function mailroom(scene: T.Scene, positions: [number, number][]) {
  const printer = new T.Group(),
    targets: T.Mesh[] = []
  const white = new T.MeshStandardMaterial({ color: 0xeeeae0 }),
    ink = new T.MeshStandardMaterial({ color: 0x343531 }),
    orange = new T.MeshStandardMaterial({ color: 0xeb5218 })
  function box(
    parent: T.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: T.Material,
    bevel = 0.009,
  ) {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, bevel), mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function hit(mesh: T.Mesh, action: string, id?: number) {
    mesh.userData = { action, id }
    targets.push(mesh)
  }
  scene.add(printer)
  printer.position.set(-1.08, 0, -0.62)
  hit(box(printer, 0.56, 0.72, 0.5, 0, 0.37, 0, white, 0.018), 'review')
  box(printer, 0.45, 0.03, 0.43, 0, 0.02, 0, ink)
  box(printer, 0.59, 0.025, 0.535, 0, 0.74, 0, ink)
  hit(box(printer, 0.5, 0.19, 0.384, 0, 0.85, 0, white, 0.02), 'review')
  box(printer, 0.356, 0.088, 0.03, 0, 0.87, 0.185, ink)
  box(printer, 0.415, 0.021, 0.342, 0, 0.965, -0.01, white)
  box(printer, 0.31, 0.01, 0.224, 0, 0.83, 0.29, ink)
  box(printer, 0.036, 0.012, 0.032, 0.213, 0.949, 0.141, orange)
  for (let i = 0; i < 3; i++) box(printer, 0.435, 0.018, 0.018, 0, 0.21 * i + 0.24, 0.25, ink)
  const roller = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.31, 16), white)
  roller.rotation.z = Math.PI / 2
  roller.position.set(0, 0.875, 0.202)
  printer.add(roller)
  const tray = new T.Group()
  tray.position.set(0.44, 0.776, 0.2)
  scene.add(tray)
  for (let i = 0; i < 8; i++)
    hit(
      box(tray, 0.21, 0.007, 0.26, 0, 0.004 * i, 0, i % 3 ? white : orange, 0.002),
      i === 7 ? 'approvals' : 'activity',
    )
  const print = document.createElement('canvas')
  print.width = 420
  print.height = 570
  const ctx = print.getContext('2d')!,
    map = new T.CanvasTexture(print)
  map.colorSpace = T.SRGBColorSpace
  let last = ''
  function renderText() {
    if (last === state.objective + state.company) return
    last = state.objective + state.company
    ctx.fillStyle = '#e75116'
    ctx.fillRect(0, 0, 420, 570)
    ctx.fillStyle = '#fffdf6'
    ctx.fillRect(0, 0, 389, 545)
    ctx.fillStyle = '#1c1b19'
    ctx.font = 'bold 29px Arial'
    ctx.fillText(state.company, 24, 54, 338)
    ctx.fillRect(25, 84, 335, 2)
    ctx.font = 'bold 36px Arial'
    ctx.fillText('Objective', 24, 152)
    ctx.font = '21px Arial'
    let line = '',
      y = 204
    for (const word of state.objective.split(' ')) {
      if (ctx.measureText(line + word).width > 330) {
        ctx.fillText(line, 24, y, 330)
        y += 29
        line = ''
      }
      line += word + ' '
    }
    ctx.fillText(line, 24, y, 330)
    map.needsUpdate = true
  }
  const paper = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.85 })
  const sheets = Array.from({ length: 6 }, (_, i) => {
    const geo = new T.PlaneGeometry(0.229, 0.31, 6, 12)
    geo.rotateX(-Math.PI / 2)
    const mesh = new T.Mesh(geo, paper)
    scene.add(mesh)
    mesh.castShadow = true
    hit(mesh, ['objectives', 'research', 'proposal', 'pricing', 'approvals', 'review'][i])
    return mesh
  })
  let effect = '',
    start = -10
  function send(action: string, time: number) {
    effect = action
    start = time
  }
  const founder = new T.Vector3(0.44, 0.82, 0.2)
  const stations = positions.map(([x, z]) => new T.Vector3(x - 0.4, 0.803, z + 0.16))
  function update(p: number, t: number, hover: string, reduced: boolean) {
    renderText()
    printer.visible = p > 0.29
    printer.scale.y = Math.max(0.001, s(p, 0.29, 0.322))
    targets.slice(0, 2).forEach((m) => (m.visible = printer.visible))
    const attention = state.autonomy === 'Suggest' ? 1 : state.autonomy === 'Prepare' ? 0.67 : 0.33
    tray.visible = p > 0.51
    tray.scale.y = attention
    tray.children.forEach((o) => (o.visible = tray.visible))
    roller.rotation.y = -s(p, 0.427, 0.44) * 20
    const dt = reduced ? 20 : t - start
    const slide = (i: number, from: T.Vector3, to: T.Vector3, u: number, high = 1.26) => {
      const obj = sheets[i],
        arch = Math.sin(Math.PI * u)
      obj.visible = true
      obj.position.lerpVectors(from, to, u)
      obj.position.y += arch * high
      obj.rotation.set(0.26 * arch, 0.07 * i + 0.36 * arch, 0.22 * arch)
      obj.scale.setScalar(1 + arch * 0.75)
      const v = obj.geometry.attributes.position
      for (let j = 0; j < v.count; j++)
        v.setY(j, Math.pow(v.getZ(j), 2) * (arch * 1.8 + (hover === obj.userData.action ? 0.7 : 0.1)))
      v.needsUpdate = true
    }
    sheets.forEach((m) => (m.visible = false))
    if (p >= 0.427 && p < 0.454) {
      const print = s(p, 0.427, 0.439)
      slide(0, new T.Vector3(-1.08, 0.854, -0.58 + print * 0.31), stations[0], s(p, 0.439, 0.45))
      sheets[0].scale.z = Math.max(0.01, print)
    }
    for (let i = 1; i <= 3; i++) {
      if (p > 0.449 && p < 0.52) {
        const depart = 0.451 + (i - 1) * 0.002
        const u = s(p, depart, depart + 0.012 + (i - 1) * 0.003)
        if (p < 0.498) slide(i, stations[0], stations[i], u)
        else slide(i, stations[i], founder, s(p, 0.498 + i * 0.001, 0.513 + i * 0.002))
      }
      if (effect === 'won' && dt >= 0 && dt < 2.5)
        slide(i, stations[1], stations[[0, 3, 6, 4][i]], s(dt, 0.14 * i, 1.68 + i * 0.13))
    }
    if (p > 0.651 && p < 0.77 && state.campaign === 'Pending') slide(4, stations[2], founder, s(p, 0.651, 0.68))
    if (dt >= 0 && dt < 2.2) {
      if (effect === 'decline') slide(4, founder, stations[2], s(dt, 0, 2))
      if (effect === 'revision') slide(5, founder, stations[3], 1 - Math.abs(2 * clamp(dt / 2) - 1))
      if (effect === 'approve') slide(4, founder, new T.Vector3(0.5, 0.49, 0.31), s(dt, 0, 1.5), 0.22)
    } else if ((p > 0.77 && p < 0.855) || p > 0.95) slide(5, stations[3], stations[0], (t % 8) / 8)
  }
  return { targets, send, update }
}
