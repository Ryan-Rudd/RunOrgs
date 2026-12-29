import * as T from 'three'
import {
  type Kit,
  kit,
  group,
  PI,
  ink,
  cream,
  slate,
  steel,
  paper,
  signal,
  ash,
  oak,
  mix,
  ramp,
  clamp,
} from './office-kit'
import { chair, figure } from './office-people'
import { state } from './demo'
import { architecture } from './office-architecture'

// World plan, in metres. The founder stays at (0,0). The original team and
// the optional hire keep the same IDs as the interactive company workspace.
export const positions: [number, number][] = [
  [2.4, -0.6],
  [-2.4, -0.6],
  [-2.4, -3],
  [2.4, -3],
  [-4.8, -3],
  [4.8, -3],
  [2.4, -5.4],
  [-2.4, -5.4],
  [0, -3],
]
const branches: [number, number][] = [
  [-4.8, -0.6],
  [4.8, -0.6],
  [-4.8, -5.4],
  [4.8, -5.4],
  [0, -5.4],
]
const times = [0.162, 0.277, 0.295, 0.309, 0.318, 0.325, 0.334, 0.343, 0.35, 0.519, 0.532, 0.544, 0.552, 0.568]
const titles = [
  'Daily briefing',
  'Opportunities',
  'Campaigns',
  'Forecast',
  'Operations',
  'Support',
  'Projects',
  'Research',
  'Leads',
]
const views = ['objectives', 'crm', 'marketing', 'finance', 'inventory', 'support', 'projects', 'research', 'crm']
const swatches = [0xa99b81, 0x676d68, 0xb6a38f, 0x4e6061, 0xbab5a3, 0x685c55, 0x85918a, 0x9b9782]
const shifts = [
  'Morning briefing',
  'Lead review',
  'Campaign review',
  'Reconciliation',
  'Order schedule',
  'Ticket triage',
  'Dependencies',
  'Research notes',
  'Lead summary',
]
function display(ctx: CanvasRenderingContext2D, id: number) {
  ctx.fillStyle = '#ecece9'
  ctx.fillRect(0, 0, 512, 288)
  ctx.fillStyle = '#24251f'
  ctx.fillRect(0, 0, 112, 288)
  ctx.font = '600 15px sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText('RunOrgs', 18, 28)
  ctx.font = '12px sans-serif'
  const nav = ['Overview', 'Employees', 'Activity', 'Approvals', 'Business', 'Computers', 'Settings']
  for (let i = 0; i < nav.length; i++) {
    if (i === (id === 0 ? 0 : 4)) {
      ctx.fillStyle = '#4c4c47'
      ctx.fillRect(6, 42 + i * 23, 96, 22)
    }
    ctx.fillStyle = '#e0e0d8'
    ctx.fillText(nav[i], 15, 57 + i * 23)
  }
  ctx.fillText(state.employees[id]?.name.split(' ')[0] || 'Research', 15, 270, 80)
  ctx.fillStyle = '#20221e'
  ctx.font = '600 20px sans-serif'
  ctx.fillText(state.hour >= 18 ? shifts[id] : titles[id], 134, 43)
  ctx.font = '12px sans-serif'
  const notes = ['Priority review', 'Pending approvals', 'Invoices', 'Project schedule', 'Morning priorities']
  const labels = ['Sales', 'Marketing', 'Finance', 'Projects', 'Executive']
  const agenda = state.hour >= 18 && id === 0
  for (let i = 0; i < 5; i++) {
    const d = state.opportunities[i]
    const margin = 1 - (d.hours * 45 + d.extras) / d.price
    const y = 59 + i * 41
    ctx.fillStyle = '#fff'
    ctx.fillRect(133, y, 357, 39)
    ctx.fillStyle = i === 0 ? '#da541a' : '#8e927e'
    ctx.fillRect(141, y + 10, 4, 18)
    ctx.fillStyle = '#30312f'
    ctx.fillText(agenda ? notes[i] : d.name, 154, y + 23, 119)
    if (id === 3) {
      ctx.fillStyle = '#dfdfd6'
      ctx.fillRect(279, y + 15, 108, 8)
      ctx.fillStyle = margin < 0.4 ? '#dc541a' : '#7f886d'
      ctx.fillRect(279, y + 15, 108 * clamp(margin), 8)
    } else {
      ctx.fillStyle = '#65675d'
      ctx.fillText(agenda ? labels[i] : d.opportunity, 276, y + 23, 121)
    }
    const description =
      id === 3 ? '$' + d.price.toLocaleString('en-US') : id === 2 ? (d.approved ? 'Approved' : 'Draft') : d.stage
    ctx.fillStyle = '#41413c'
    ctx.fillText(agenda ? 'Check' : description, 411, y + 23, 74)
  }
}
function station(k: Kit, x: number, z: number, id: number) {
  const { box, beam, shape, disc, ball, shadow, hit, label, pool } = k
  const main = id < 9,
    key = main ? id : (id * 3) % 8
  const start = times[id],
    end = start + (id === 0 ? 0.09 : 0.045)
  const angle = -(Math.sign(x) || 1) * (0.055 + (id % 3) * 0.055)
  const p = group(k.root, x, 0, z, angle)
  const guide = group(p),
    frame = group(p),
    top = group(p, 0, 0.74),
    storage = group(p, 0.524, 0, 0.037)
  const drawer = group(storage),
    screen = group(p, 0, 0.744, -0.161),
    surface = group(p, 0, 0.742)
  const light = group(screen),
    activeLine = group(light),
    pressLeft = group(surface),
    pressRight = group(surface)
  const roll = group(p),
    staff = figure(k, p, id),
    paperwork = group(surface, -0.42, 0.007, 0.086, -0.137)
  const floor = group(p)
  // Registration marks run just beyond every drawing. The central vacant
  // bay remains lightly marked until an employee is hired into it.
  for (const side of [-1, 1]) {
    box(guide, 0, 0.006, 0.2 + side * 0.86, 1.96, 0.001, 0.01, 0x877f70, 'markings')
    box(guide, side * 0.91, 0.006, 0.2, 0.01, 0.001, 1.86, 0x877f70, 'markings')
    for (const s of [-1, 1]) {
      disc(frame, side * 0.685, 0.013, s * 0.266, 0.049, 0.026, ink)
      beam(frame, [side * 0.685, 0.016, s * 0.266], [side * 0.685, 0.691, s * 0.266], 0.033, steel, 'steel')
      ball(frame, side * 0.685, 0.692, s * 0.266, 0.036, 0.036, 0.036, steel, 'steel')
    }
    beam(frame, [side * 0.685, 0.694, -0.266], [side * 0.685, 0.694, 0.266], 0.03, steel, 'steel')
    box(frame, 0, 0.682, side * 0.18, 1.376, 0.051, 0.023, steel, 'steel')
    box(frame, side * 0.685, 0.702, 0, 0.048, 0.03, 0.56, slate)
  }
  const plus = group(guide)
  if (id === 8) {
    for (const a of [0, PI / 2]) box(plus, 0, 0.011, 0.2, 0.47, 0.006, 0.037, signal, 'solid', a)
    hit(plus, 'hire', 8, 0, 0.025, 0.2, 1.65, 0.05, 1.58)
  }
  const wood = id % 3 === 1 ? 0xbf946b : id % 4 === 2 ? 0xdcbd95 : 0xd3aa7e
  box(top, 0, -0.016, 0, 1.58, 0.032, 0.714, wood, 'wood')
  box(top, 0, -0.025, 0.358, 1.58, 0.006, 0.004, 0x926b4c, 'wood')
  shadow(floor, 0, 0.003, 0.017, 2.3, 1.34)
  shadow(storage, 0, 0.006, 0, 0.86, 0.985)
  box(storage, 0, 0.065, 0, 0.312, 0.087, 0.435, slate)
  box(storage, 0, 0.366, 0, 0.352, 0.565, 0.493, cream)
  for (let j = 0; j < 3; j++) {
    const par = j === 0 ? drawer : storage
    const y = 0.572 - j * 0.151 - (j === 2 ? 0.043 : 0)
    box(par, 0, y, 0.248, 0.342, j === 2 ? 0.225 : 0.139, 0.029, 0xd9d4c8)
    box(par, 0, y, 0.266, 0.336, j === 2 ? 0.218 : 0.134, 0.016, cream)
    box(par, 0, y + 0.028, 0.276, 0.144, 0.009, 0.015, steel, 'steel')
  }
  box(drawer, 0, 0.571, 0.087, 0.31, 0.061, 0.31, 0xa99e88)
  for (let j = 0; j < 4; j++)
    box(drawer, 0, 0.614 + j * 0.004, 0.112, 0.233, 0.004, 0.21, paper, 'solid', j * 0.03)
  // Matte aluminium foot and a double-bezel display with a live status rail.
  box(screen, 0, 0.011, 0.009, 0.235, 0.022, 0.14, steel, 'steel')
  box(screen, 0, 0.152, -0.018, 0.063, 0.304, 0.031, steel, 'steel')
  box(screen, 0, 0.35, -0.005, 0.621, 0.368, 0.041, steel, 'steel')
  box(screen, 0, 0.35, 0.016, 0.618, 0.362, 0.014, ink)
  label(light, 'workspace' + key, 0, 0.348, 0.025, 0.594, 0.334, (ctx) => display(ctx, key))
  box(activeLine, -0.159, 0.348, 0.027, 0.003, 0.033, 0.002, signal, 'light')
  if (!k.low) disc(screen, 0.286, 0.18, 0.024, 0.006, 0.004, 0xd1e7c4, 'light', PI / 2)
  box(surface, 0, 0.008, 0.164, 0.336, 0.016, 0.122, steel, 'steel')
  // Work-specific desk equipment stays outside the incoming document area.
  if (key === 3 || key === 4) {
    const stand = group(surface, 0.507, 0, -0.169, -0.42)
    box(stand, 0, 0.014, 0, 0.156, 0.027, 0.136, steel, 'steel')
    box(stand, 0, 0.161, 0, 0.028, 0.319, 0.026, steel, 'steel')
    box(stand, 0, 0.313, 0, 0.302, 0.188, 0.023, ink)
    label(stand, 'workspace3', 0, 0.313, 0.014, 0.289, 0.164, (ctx) => display(ctx, 3))
  }
  if (key === 2 || key === 6) {
    const deck = group(surface, 0.673, 0.006, 0.117, -0.086)
    for (let j = 0; j < 6; j++)
      box(
        deck,
        0,
        j * 0.004,
        0,
        0.073,
        0.004,
        0.163,
        [0x626953, 0x77776b, 0x87765a, 0xc3ba98, 0xb68671, 0x7c9093][j],
        'solid',
        0.172 * j,
      )
  }
  if (key === 1 || key === 5) {
    const dock = group(surface, 0.648, 0.008, 0.064, -0.41)
    box(dock, 0, 0.011, 0, 0.125, 0.023, 0.155, slate)
    box(dock, 0, 0.078, -0.044, 0.102, 0.167, 0.019, ink, 'solid', 0, -0.37)
    box(dock, 0, 0.079, -0.031, 0.089, 0.147, 0.007, 0xe1e5dd, 'light', 0, -0.37)
  }

  for (let row = 0; row < 5; row++) {
    if (k.low) box(surface, 0, 0.018, 0.12 + row * 0.022, 0.32, 0.009, 0.018, cream)
    else
      for (let col = 0; col < 14; col++) {
        const keycap = row === 2 && col === 4 ? pressLeft : row === 1 && col === 9 ? pressRight : surface
        box(keycap, -0.145 + col * 0.0224, 0.018, 0.12 + row * 0.022, 0.02, 0.009, 0.018, paper)
      }
  }
  ball(surface, 0.245, 0.023, 0.174, 0.065, 0.049, 0.103, cream, 'solid', -0.038, 0.129)
  box(paperwork, 0, 0.005, 0, 0.156, 0.016, 0.211, swatches[key % 8])
  box(paperwork, 0, 0.016, 0, 0.151, 0.006, 0.203, paper)
  for (let j = 0; j < 8 && !k.low; j++)
    box(paperwork, -0.011, 0.02, -0.068 + j * 0.016, 0.108, 0.001, 0.004, 0xbcb4a4)
  beam(paperwork, [0.045, 0.027, -0.031], [0.104, 0.027, 0.12], 0.008, ink)
  if (id % 2 && key !== 3) {
    for (let j = 0; j < 4; j++)
      box(surface, 0.493, 0.017 + j * 0.023, -0.159, 0.159, 0.019, 0.217, j % 2 ? ash : slate, 'solid', -0.065 * j)
  } else if (key !== 4 && key !== 3) {
    shape(surface, 'cone', 0.457, 0.062, -0.114, 0.09, 0.134, 0.092, 0xe7e4dc)
    for (let j = 0; j < 5; j++)
      beam(
        surface,
        [0.46, 0.093, -0.113],
        [0.46 + Math.sin(j) * 0.063, 0.204 + 0.019 * Math.sin(j), -0.109 + Math.cos(j) * 0.061],
        0.009,
        j % 2 ? ink : oak,
      )
  }
  disc(surface, 0.47, 0.053, 0.14, 0.094, 0.107, cream)
  disc(surface, 0.47, 0.107, 0.14, 0.086, 0.003, 0x442a1e)
  beam(surface, [0.515, 0.091, 0.14], [0.541, 0.079, 0.14], 0.01, cream)
  beam(surface, [0.541, 0.079, 0.14], [0.541, 0.036, 0.14], 0.01, cream)
  beam(surface, [0.541, 0.036, 0.14], [0.51, 0.031, 0.14], 0.01, cream)
  const lamp = group(surface, -0.619, 0, -0.19, 0.05)
  disc(lamp, 0, 0.014, 0, 0.143, 0.025, slate)
  beam(lamp, [0, 0.02, 0], [-0.034, 0.258, 0.036], 0.014, steel, 'steel')
  beam(lamp, [-0.034, 0.258, 0.036], [0.157, 0.401, 0.082], 0.014, steel, 'steel')
  ball(lamp, -0.034, 0.258, 0.036, 0.042, 0.042, 0.042, slate)
  shape(lamp, 'shade', 0.167, 0.369, 0.08, 0.148, 0.088, 0.148, swatches[key % 8], 'solid', -0.104, 0, 0.247)
  const filament = group(lamp)
  disc(filament, 0.177, 0.328, 0.084, 0.128, 0.006, 0xffedc4, 'light', -0.104, 0.247)
  pool(filament, 0.208, 0.033, 0.19, 0.778, 0.677)
  // A folded proposal tray fills up more quickly under stricter oversight.
  const inbox = group(surface, -0.384, 0.032, 0.057, 0.058)
  for (let j = 0; j < 6; j++)
    box(inbox, 0, j * 0.004, 0.002 * j, 0.204, 0.004, 0.248, j === 4 ? 0xb87448 : paper, 'solid', -0.009 * j)

  pool(floor, 0, 0.01, 0, 3.44, 2.735)
  chair(k, roll, swatches[id % 8])
  const markers = group(p)
  if (main) {
    hit(markers, 'profile', id, 0, 0.921, 0.583, 0.613, 1.055, 0.483)
    hit(markers, 'computer', id, 0, 1.095, -0.158, 0.646, 0.405, 0.106)
    hit(markers, 'memory', id, 0.523, 0.344, 0.132, 0.381, 0.602, 0.409)
    hit(markers, views[id], id, -0.424, 0.781, 0.052, 0.255, 0.072, 0.313)
    hit(markers, 'profile', id, 0, 0.624, 0, 1.534, 0.212, 0.652)
  }
  let occupied = 0
  function draw(progress: number, t: number, hired: number, selected: number) {
    const available = progress >= start - 0.014
    p.visible = available
    if (!available) {
      occupied = 0
      return
    }
    const value = id === 8 ? hired : clamp((progress - start) / (end - start))
    guide.scale.x = ramp(progress, start - 0.014, start - 0.002)
    guide.scale.z = ramp(progress, start - 0.009, start + 0.003)
    guide.visible = value < 0.9
    plus.visible = value < 0.015
    const a = (s: number, e: number) => ramp(value, s, e)
    const arrive = a(0.686, 0.912),
      sit = a(0.859, 1)
    frame.visible = value > 0.005
    frame.scale.y = a(0, 0.301)
    floor.visible = value > 0.09
    top.visible = value > 0.245
    top.scale.x = a(0.245, 0.444)
    top.position.x = (1 - top.scale.x) * -0.738
    storage.visible = value > 0.376
    storage.position.z = 0.037 + 0.303 * (1 - a(0.376, 0.578))
    storage.scale.y = a(0.376, 0.515)
    const focus = selected === id
    drawer.position.z = mix(drawer.position.z, focus ? 0.178 : 0, t === 0 ? 1 : 0.19)
    screen.visible = value > 0.44
    screen.scale.y = a(0.44, 0.634)
    surface.visible = value > 0.522
    surface.position.y = 0.742 + 0.26 * (1 - a(0.522, 0.684))
    surface.scale.setScalar(a(0.522, 0.663))
    roll.visible = value > 0.577
    roll.scale.setScalar(a(0.577, 0.678))
    roll.position.z = 0.551 + 0.736 * (1 - a(0.577, 0.793)) + 0.244 * (1 - sit)
    roll.rotation.y = 0.14 * (1 - sit) + Math.sin(t * 0.52 + id * 2.61) * 0.021
    light.visible = value > 0.719
    filament.visible = light.visible
    inbox.visible = (id === 0 || id === 2 || id === 3) && progress > 0.519
    inbox.scale.y = state.autonomy === 'Suggest' ? 1.52 : state.autonomy === 'Prepare' ? 1 : 0.304
    pressLeft.position.y = -0.003 * Math.max(0, Math.sin(t * 10.64 + id))
    pressRight.position.y = -0.003 * Math.max(0, Math.sin(t * 9.56 + id * 1.151))
    activeLine.position.y = 0.063 - 0.047 * (Math.floor(t / 4 + id * 0.61) % 5)
    staff.body.visible = value > 0.686
    staff.body.scale.setScalar(a(0.686, 0.763))
    staff.body.position.set((1 - arrive) * (id % 2 ? -0.887 : 0.887), 0, 0.539 + 0.317 * (1 - arrive))
    staff.body.rotation.y = (1 - arrive) * (id % 2 ? -1 : 1) + roll.rotation.y
    if (staff.body.visible) {
      const phase = t * 0.239 + id * 0.734
      const reading = arrive === 1 && Math.sin(phase) > 0.76 && id % 3 !== 0
      staff.pose(t, sit, Math.sin(arrive * PI * 4) * (1 - sit), reading ? 'review' : 'type', focus ? 0.173 : 0)
    }
    markers.visible = sit > 0.553
    occupied = staff.body.visible ? 1 : 0
  }
  return {
    draw,
    get count() {
      return occupied
    },
  }
}

function links(k: Kit) {
  const { box, disc } = k
  const root = group(k.root)
  const edges: { node: T.Group; delay: number }[] = []
  function line(x1: number, z1: number, x2: number, z2: number, delay: number) {
    const angle = Math.atan2(x2 - x1, z2 - z1),
      length = Math.hypot(x2 - x1, z2 - z1)
    const node = group(root, x1, 0.009, z1, angle)
    box(node, 0, 0, length / 2, 0.012, 0.001, length, 0x69573e, 'markings')
    disc(node, 0, 0.002, 0, 0.041, 0.003, 0x615640, 'markings')
    edges.push({ node, delay })
  }
  line(0.42, -0.174, 2.4, -0.6, 0.17)
  line(2.4, -0.6, 2.4, -1.59, 0.264)
  line(2.4, -1.59, -2.4, -1.59, 0.269)
  line(-2.4, -1.59, -2.4, -0.6, 0.278)
  for (let sign of [-1, 1]) {
    line(2.4 * sign, -1.59, 2.4 * sign, -3, 0.288)
    line(2.4 * sign, -3, 4.8 * sign, -3, 0.304)
    line(2.4 * sign, -3, 2.4 * sign, -5.4, 0.318)
  }
  // Research and new hires report to Sales.
  const hire = group(root)
  box(hire, -1.2, 0.009, -1.59, 2.4, 0.001, 0.014, 0xcf672c, 'markings')
  box(hire, 0, 0.009, -2.295, 0.014, 0.001, 1.41, 0xcf672c, 'markings')
  return (p: number, hired: number) => {
    hire.visible = hired > 0.18
    root.visible = p > 0.165 && p < 0.424
    for (const { node, delay } of edges) {
      const amount = ramp(p, delay, delay + 0.017) * (1 - ramp(p, 0.399, 0.424))
      node.visible = amount > 0.001
      node.scale.z = amount
    }
  }
}

export function createOffice(scene: T.Scene, low = false) {
  const k = kit(scene, low)
  const desks = [...positions, ...branches].map(([x, z], i) => station(k, x, z, i))
  const lines = links(k)
  const rooms = architecture(k)
  k.finish()
  let count = 0,
    shown = false
  let signature = ''
  function syncScreens() {
    const current = [state.hour >= 18, state.employees.length, state.nextEvent, state.company].join('-')
    if (current === signature) return
    signature = current
    for (let id = 0; id < 9; id++) {
      const mat = k.materials['workspace' + id] as T.MeshBasicMaterial
      const map = mat.map!
      display((map.image as HTMLCanvasElement).getContext('2d')!, id)
      map.needsUpdate = true
    }
  }
  function update(
    progress: number,
    seconds: number,
    night: number,
    hired: number,
    selected: number,
    reduced: boolean,
    hour = 8 + progress * 15,
  ) {
    const p = clamp(progress)
    if (!shown && p < 0.145) return
    shown = p >= 0.145
    const t = reduced ? 0 : seconds
    syncScreens()
    count = 0
    for (const desk of desks) {
      desk.draw(p, t, hired, selected)
      count += desk.count
    }
    lines(p, hired)
    count += rooms(p, t, night, hour)
    k.visibility(k.root)
    const wide =
      selected < 0 &&
      p > 0.309 &&
      (low || p < 0.41 || (p > 0.539 && p < 0.678) || (p > 0.75 && p < 0.82) || (p > 0.846 && p < 0.96))
    k.update(night, wide)
  }
  return {
    update,
    targets: k.targets,
    get count() {
      return count
    },
  }
}
