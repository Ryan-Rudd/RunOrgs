import * as T from 'three'
import { type Kit, PI, group, ramp, ink, slate, linen, steel, cream, paper, oak, ash, signal } from './office-kit'
import { state } from './demo'
import { chair, figure } from './office-people'

const books = [0x8a5b42, 0x667160, 0x908b7b, 0xe8e4d7, 0xf0e9db, 0x536364, 0x8f8575, 0xc6ad89]
const leaves = [0x6c7149, 0x82895c, 0x475a38, 0x697251, 0x889064]
function plant(k: Kit, parent: T.Group, x: number, z: number, s: number, seed: number) {
  const { shape, beam, shadow, disc } = k
  const p = group(parent, x, 0, z, seed)
  p.scale.setScalar(s)
  shadow(p, 0, 0.012, 0, 0.65, 0.65)
  shape(p, 'cone', 0, 0.146, 0, 0.329, 0.285, 0.329, 0xe9e5db)
  disc(p, 0, 0.283, 0, 0.339, 0.024, 0xf1ecdd)
  disc(p, 0, 0.296, 0, 0.303, 0.003, 0x604838)
  for (let j = 0; j < (k.low ? 5 : 9); j++) {
    const a = PI * j * 0.766 + seed
    const y = 0.842 + Math.sin(j * 1.731) * 0.205
    const r = 0.155 + 0.083 * Math.cos(j)
    const xo = r * Math.sin(a),
      zo = r * Math.cos(a)
    beam(p, [0, 0.29, 0], [xo, y, zo], 0.013, 0x736547)
    for (let l = 0; l < (k.low ? 3 : 5); l++) {
      const curl = a + (l - 1) * 2.31,
        sz = 0.7 + 0.3 * Math.sin(l * j + seed)
      shape(
        p,
        'leaf',
        xo + Math.cos(curl) * 0.061,
        y - 0.06 * l,
        zo + Math.sin(curl) * 0.056,
        0.102 * sz,
        0.274 * sz,
        0.048,
        leaves[(l + seed + j) % 5],
        'cloth',
        1.04,
        curl,
        a / 2,
      )
    }
  }
}

function bookcase(k: Kit, parent: T.Group, x: number, z: number, w: number, yaw: number, seed: number) {
  const { box, shadow } = k
  const p = group(parent, x, 0, z, yaw)
  const bays = Math.floor(w / 0.45)
  const pitch = w / bays
  shadow(p, 0, 0.011, 0, w * 1.28, 0.87)
  box(p, 0, 0.713, -0.166, w, 1.295, 0.017, 0xb7af9d)
  for (let i = 0; i <= bays; i++) box(p, -w / 2 + i * pitch, 0.713, 0, 0.024, 1.294, 0.34, ash, 'wood')
  for (let i = 0; i <= 4; i++) box(p, 0, 0.075 + i * 0.32, 0, w + 0.018, 0.025, 0.348, ash, 'wood')
  for (let i = 0; i < bays; i++) {
    const cx = -w / 2 + pitch * (i + 0.5)
    box(p, cx, 0.214, 0.173, pitch - 0.016, 0.291, 0.021, cream)
    box(p, cx, 0.274, 0.189, 0.138, 0.011, 0.014, steel, 'steel')
    for (let j = 1; j <= 3; j++) {
      const y = 0.087 + j * 0.32
      if ((i + j + seed) % 3 === 0) {
        for (let l = 0; l < 3; l++)
          box(
            p,
            cx,
            y + 0.034 + l * 0.056,
            0.021,
            0.306,
            0.052,
            0.258,
            books[(l + i + j) % 8],
            'solid',
            Math.cos(l + seed) * 0.031,
          )
      } else {
        const n = 3 + ((seed + i * 7 + j * 3) % 5)
        for (let l = 0; l < n; l++) {
          const h = 0.246 + 0.032 * Math.sin(l * 3.3 + j)
          const bx = cx - pitch / 2 + 0.063 + l * 0.048
          box(p, bx, y + h / 2, 0.015, 0.045, h, 0.234, books[(3 * l + j + seed) % 8])
          if (!k.low) box(p, bx, y + h * 0.688, 0.133, 0.036, 0.017, 0.004, paper)
        }
      }
    }
  }
}

function whiteboard(k: Kit, p: T.Group, x: number, y: number, z: number, id: number, groupBoard = false) {
  const { box, hit, label } = k
  box(p, x, y, z, 1.414, 0.823, 0.039, steel, 'steel')
  box(p, x, y - 0.412, z + 0.028, 1.07, 0.018, 0.071, steel, 'steel')
  label(p, 'goals' + id, x, y, z + 0.022, 1.38, 0.786, (c) => {
    c.fillStyle = '#f7f9f6'
    c.fillRect(0, 0, 512, 288)
    c.fillStyle = '#343831'
    c.font = 'bold 22px sans-serif'
    c.fillText(groupBoard ? 'Team objectives' : 'Current projects', 24, 41)
    c.fillRect(24, 53, 464, 1)
    const headings = groupBoard ? ['Research', 'Proposal', 'Review'] : ['Design', 'Build', 'Launch']
    c.font = '16px sans-serif'
    for (let i = 0; i < 3; i++) {
      c.fillStyle = '#393b31'
      c.fillText(headings[i], 28 + 157 * i, 85)
      for (let j = 0; j < 3 - i; j++) {
        c.fillStyle = ['#d3dcc5', '#ead6bc', '#d7e4e9'][i]
        c.fillRect(27 + 157 * i, 102 + 54 * j, 132, 48)
        c.fillStyle = '#766858'
        c.fillRect(37 + i * 157, 113 + j * 54, 79 - j * 9, 5)
        c.fillRect(37 + i * 157, 128 + j * 54, 109 - i * 11, 4)
      }
    }
  })
  hit(p, groupBoard ? 'objectives' : 'projects', id, x, y, z + 0.013, 1.42, 0.862, 0.119)
}

function meeting(k: Kit, small: boolean) {
  const { box, beam, shape, label, pool, shadow, hit, disc } = k
  const x = small ? -4.46 : 3.43,
    z = -8.78
  const w = small ? 3.83 : 5.96,
    d = 3.658,
    h = 2.529
  const p = group(k.root, x, 0, z)
  const plan = group(p),
    frame = group(p),
    panels = group(p),
    furniture = group(p),
    lights = group(p)
  const door = group(panels, w / 2 - 1.17, 0, d / 2)
  // Technical floor lines, base plates and mullions.
  for (const s of [-1, 1]) {
    box(plan, 0, 0.011, (s * d) / 2, w + 0.244, 0.002, 0.017, 0x685c48, 'markings')
    box(plan, (s * w) / 2, 0.011, 0, 0.017, 0.003, d + 0.244, 0x685c48, 'markings')
    for (const b of [-1, 1]) {
      box(frame, (s * w) / 2, 0.049, (b * d) / 2, 0.087, 0.088, 0.087, steel, 'steel')
      box(frame, (s * w) / 2, h * 0.5, (b * d) / 2, 0.047, h, 0.047, steel, 'steel')
      box(frame, (s * w) / 2, h - 0.039, (b * d) / 2, 0.069, 0.081, 0.069, steel, 'steel')
    }
    for (const y of [0.041, h - 0.031]) {
      box(frame, (s * w) / 2, y, 0, 0.04, 0.063, d, steel, 'steel')
      box(frame, 0, y, (s * d) / 2, w, 0.063, 0.039, steel, 'steel')
    }
    for (let i = 0; i < 3; i++) {
      const zz = ((i - 1) * d) / 3
      shape(panels, 'glass', (s * w) / 2, h / 2, zz, 0.016, h, d / 3 - 0.013, 0x9ab4ac, 'glass')
      shape(panels, 'glass', (s * w) / 2, 1.18, zz, 0.018, 0.112, d / 3 - 0.02, 0xe0e4d9, 'frost')
      if (i !== 2) box(frame, (s * w) / 2, h / 2, zz + d / 6, 0.03, h, 0.019, steel, 'steel')
    }
  }
  // Door occupies the final panel bay. Frosted band interrupted by joints.
  const bays = small ? 3 : 4,
    pitch = (w - 1.17) / bays
  for (let j = 0; j < bays; j++) {
    const xx = -w / 2 + (j + 0.5) * pitch
    shape(panels, 'glass', xx, h / 2, d / 2, pitch - 0.008, h, 0.016, 0x92a8a1, 'glass')
    shape(panels, 'glass', xx, 1.18, d / 2, pitch - 0.018, 0.114, 0.018, cream, 'frost')
    box(frame, xx + pitch / 2, h / 2, d / 2, 0.023, h, 0.033, steel, 'steel')
  }
  shape(door, 'glass', 0.574, h / 2, 0, 1.143, h - 0.055, 0.016, 0x91a09c, 'glass')
  box(door, 1.035, 1.069, 0.044, 0.021, 0.454, 0.022, steel, 'steel')
  for (const sy of [-0.2, 0.2]) box(door, 1.033, 1.07 + sy, 0.025, 0.021, 0.017, 0.068, steel, 'steel')
  box(frame, 0, 1.26, -d * 0.5, w, 2.51, 0.074, 0xe1d9ca)
  for (let j = 0; j < Math.floor(w / 0.068); j++) {
    const xx = -w / 2 + j * 0.068
    if (xx < -w * 0.364 || xx > w * 0.366) box(frame, xx, 1.25, -d / 2 + 0.056, 0.047, 2.5, 0.052, oak, 'wood')
  }
  box(frame, 0, 0.055, -d * 0.5 + 0.061, w, 0.109, 0.047, linen)
  const id = small ? 6 : 0
  whiteboard(k, furniture, small ? 0 : 1.36, 1.427, -d / 2 + 0.084, id, !small)
  const screen = group(furniture, small ? 1.155 : -0.917, 1.431, -d * 0.5 + 0.092)
  screen.scale.setScalar(small ? 0.46 : 1)
  box(screen, 0, 0, 0, 1.92, 1.097, 0.065, ink)
  label(screen, 'presentation', 0, 0, 0.036, 1.882, 1.061, (c) => {
    c.fillStyle = '#232a2b'
    c.fillRect(0, 0, 512, 288)
    c.fillStyle = '#faf9f3'
    c.font = '500 28px sans-serif'
    c.fillText('Weekly pipeline', 31, 51)
    c.font = '16px sans-serif'
    c.fillText('32 reviewed     5 proposals', 31, 86)
    c.font = '15px sans-serif'
    state.opportunities.forEach((d, i) => {
      c.fillStyle = '#f8f6ef'
      c.fillText(d.name, 30, 123 + i * 32)
      c.fillStyle = '#899d82'
      c.fillRect(216, 110 + i * 32, (245 * d.original) / 3000, 14)
    })
  })
  const table = group(furniture, small ? -0.155 : -0.095, 0, 0)
  if (small) {
    disc(table, 0, 0.757, 0, 1.176, 0.051, oak, 'wood')
    disc(table, 0, 0.371, 0, 0.101, 0.731, steel, 'steel')
    disc(table, 0, 0.032, 0, 0.59, 0.042, steel, 'steel')
  } else {
    shape(table, 'round', 0, 0.753, 0, 3.674, 0.057, 1.134, oak, 'wood')
    for (const s of [-1, 1]) {
      box(table, s * 1.208, 0.374, 0, 0.074, 0.744, 0.9, oak, 'wood')
      box(table, s * 1.208, 0.02, 0, 0.085, 0.043, 0.924, slate)
    }
    box(table, 0, 0.689, 0, 2.471, 0.067, 0.051, slate)
    box(table, 0, 0.783, 0, 0.97, 0.006, 0.114, slate)
  }
  shadow(table, 0, 0.011, 0, small ? 2.59 : 5.233, 2.61)
  const actors: ReturnType<typeof figure>[] = []
  const seats = small ? 3 : 8
  for (let j = 0; j < seats; j++) {
    const theta = (j * PI * 2) / 3 + 0.028
    const zz = small ? 0.945 * Math.cos(theta) : j < 4 ? 0.92 : -0.92
    const xx = small ? 0.945 * Math.sin(theta) : ((j % 4) - 1.5) * 0.874
    const yaw = small ? theta : j < 4 ? 0.017 : PI + 0.022
    const unit = group(table, xx, 0, zz, yaw)
    chair(k, unit, j % 3 === 1 ? 0x93897b : 0xc0b6a3, false)
    const a = figure(k, unit, j + (small ? 19 : 24))
    actors.push(a)
    box(unit, 0.038, 0.79, -0.527, 0.18, 0.013, 0.235, paper, 'solid', 0.11 * j)
    if (!small && j % 2 === 0) {
      box(unit, 0.04, 0.807, -0.559, 0.29, 0.016, 0.19, steel, 'steel')
      box(unit, 0.04, 0.908, -0.668, 0.293, 0.194, 0.014, steel, 'steel', 0, -0.245)
      box(unit, 0.04, 0.911, -0.658, 0.27, 0.173, 0.012, slate, 'solid', 0, -0.245)
    }
    disc(unit, -0.194, 0.84, -0.522, 0.071, 0.119, cream)
  }
  hit(furniture, 'conversation', id, -0.1, 0.973, 0, small ? 2.25 : 4.187, 1.332, 2.35)
  plant(k, furniture, -w / 2 + 0.388, -d / 2 + 0.458, 1.28, id + 2)
  plant(k, furniture, w / 2 - 0.451, -d / 2 + 0.553, 0.885, id + 3)
  const lamp = group(lights, 0, h, 0)
  label(frame, 'sign' + id, -w * 0.375, 2.238, d * 0.5 + 0.026, 0.688, 0.141, (ctx) => {
    ctx.fillStyle = '#323431'
    ctx.fillRect(0, 0, 512, 288)
    ctx.fillStyle = '#faf8ee'
    ctx.textAlign = 'center'
    ctx.font = 'bold 39px sans-serif'
    ctx.scale(1, 2.35)
    ctx.fillText(small ? '01    PROJECTS' : '02    BOARDROOM', 256, 75, 468)
  })

  for (const s of [-1, 1]) {
    const xx = s * (small ? 0.48 : 1.339)
    beam(lamp, [xx, 0, 0], [xx, -0.43, 0], 0.009, slate)
    if (small) {
      shape(lamp, 'shade', xx, -0.525, 0, 0.34, 0.207, 0.34, cream, 'solid')
      disc(lamp, xx, -0.625, 0, 0.306, 0.015, 0xffdea3, 'light')
    }
  }
  box(lamp, 0, 0, 0, w, 0.047, 0.057, steel, 'steel')
  if (!small) {
    box(lamp, 0, -0.418, 0, 3.047, 0.068, 0.113, slate)
    box(lamp, 0, -0.459, 0, 3.016, 0.021, 0.099, 0xffecd0, 'light')
  }
  pool(furniture, 0, 0.028, 0, w * 1.13, d * 1.32)
  pool(furniture, 0, 0.788, 0, w * 0.71, 1.58)
  const start = small ? 0.308 : 0.522
  return function draw(progress: number, t: number) {
    p.visible = progress > start
    if (!p.visible) return 0
    const f = (progress - start) / (small ? 0.088 : 0.124)
    plan.scale.x = ramp(f, 0, 0.17)
    plan.scale.z = ramp(f, 0.035, 0.209)
    frame.visible = f > 0.124
    frame.scale.y = ramp(f, 0.124, 0.462)
    panels.visible = f > 0.38
    panels.scale.y = ramp(f, 0.38, 0.623)
    door.rotation.y = 0.036 + 0.26 * ramp(Math.sin(t * 0.42 + id), 0.59, 0.95)
    furniture.visible = f > 0.53
    furniture.scale.y = ramp(f, 0.53, 0.734)
    lights.visible = f > 0.685
    lights.scale.y = ramp(f, 0.685, 0.885)
    lights.position.y = h * (1 - lights.scale.y)
    let count = 0
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i]
      const amount = ramp(f, 0.723 + i * 0.022, 0.843 + i * 0.022)
      a.body.visible = amount > 0.001
      if (!a.body.visible) continue
      a.body.scale.setScalar(amount)
      a.pose(t, 1, 0, i % 3 === 1 ? 'review' : 'converse', 0.076 * Math.sin(i + t * 0.57))
      count++
    }
    return count
  }
}

function lounge(k: Kit) {
  const { box, disc, shape, beam, shadow, pool, hit } = k
  const p = group(k.root, -1.128, 0, -8.723)
  const cabinetry = group(p, 0, 0, -1.399)
  const steelLight = 0xddd9cf
  shadow(cabinetry, 0, 0.009, 0.087, 3.59, 1.38)
  box(cabinetry, 0, 0.401, 0, 2.526, 0.761, 0.53, 0xb7b09c)
  for (let j = 0; j < 5; j++) {
    box(cabinetry, -1.003 + j * 0.502, 0.438, 0.273, 0.493, 0.665, 0.035, ash, 'wood')
    box(cabinetry, -1.003 + j * 0.502, 0.716, 0.294, 0.194, 0.021, 0.018, steel, 'steel')
  }
  box(cabinetry, 0, 0.817, 0, 2.576, 0.068, 0.589, cream)
  box(cabinetry, 0, 1.269, -0.319, 2.59, 2.477, 0.084, 0xd6cab6)
  box(cabinetry, 0, 0.076, 0.247, 2.5, 0.133, 0.073, slate)
  for (const x of [-0.506, 0.495]) {
    box(cabinetry, x, 1.921, -0.155, 0.832, 0.038, 0.246, oak, 'wood')
    for (let j = 0; j < 4; j++) disc(cabinetry, x - 0.25 + j * 0.155, 1.997, -0.169, 0.106, 0.107, cream)
  }
  const machine = group(cabinetry, -0.845, 0.846, -0.045)
  box(machine, 0, 0.223, -0.051, 0.484, 0.43, 0.213, steel, 'steel')
  box(machine, 0, 0.236, 0.059, 0.391, 0.319, 0.025, ink)
  box(machine, 0, 0.417, 0.077, 0.511, 0.166, 0.349, steelLight, 'steel')
  box(machine, 0, 0.046, 0.085, 0.506, 0.066, 0.326, slate)
  for (const s of [-1, 1]) {
    disc(machine, s * 0.144, 0.419, 0.258, 0.056, 0.039, ink, 'solid', PI / 2)
    disc(machine, s * 0.113, 0.291, 0.14, 0.048, 0.106, steel, 'steel')
    disc(machine, s * 0.113, 0.135, 0.148, 0.106, 0.128, paper)
  }
  const water = group(cabinetry, 1.023, 0.848, 0)
  shape(water, 'round', 0, 0.203, 0, 0.298, 0.408, 0.292, steelLight)
  box(water, 0, 0.189, 0.151, 0.192, 0.239, 0.023, slate)
  disc(water, 0, 0.543, 0, 0.257, 0.306, 0xb6c5c5)
  disc(water, 0, 0.418, 0, 0.274, 0.029, 0x506060)
  for (let j = 0; j < 3; j++) {
    disc(cabinetry, 0.377 + j * 0.149, 0.928, 0.016, 0.11, 0.155, 0xe9deba)
    disc(cabinetry, 0.377 + j * 0.149, 1.018, 0.016, 0.112, 0.027, oak, 'wood')
  }
  const clock = group(cabinetry, 0, 1.572, -0.225)
  disc(clock, 0, 0, 0, 0.459, 0.05, slate, 'solid', PI / 2)
  disc(clock, 0, 0, 0.029, 0.42, 0.016, paper, 'solid', PI / 2)
  for (let i = 0; i < 12; i++) {
    const tick = group(clock)
    tick.rotation.z = (2 * PI * i) / 12
    box(tick, 0, 0.171, 0.038, 0.008, 0.036, 0.007, slate)
  }
  const short = group(clock),
    long = group(clock)
  box(short, 0, 0.055, 0.041, 0.016, 0.13, 0.009, ink)
  box(long, 0, 0.073, 0.047, 0.009, 0.174, 0.008, signal)
  hit(clock, 'clock', 0, 0, 0, 0.031, 0.503, 0.491, 0.16)
  const sofa = group(p, -0.867, 0, 0.562, PI / 2)
  shadow(sofa, 0, 0.009, 0, 2.448, 1.142)
  shape(sofa, 'round', 0, 0.228, 0, 1.773, 0.312, 0.754, linen, 'cloth')
  for (const s of [-1, 1]) {
    shape(sofa, 'round', s * 0.807, 0.48, 0, 0.209, 0.423, 0.741, linen, 'cloth')
    shape(sofa, 'seat', s * 0.336, 0.392, 0.058, 0.683, 0.178, 0.572, cream, 'cloth')
    shape(sofa, 'seat', s * 0.334, 0.596, -0.283, 0.698, 0.182, 0.55, cream, 'cloth', PI / 2 - 0.127)
    for (const z of [-1, 1])
      beam(sofa, [s * 0.738, 0.044, z * 0.278], [s * 0.69, 0.199, z * 0.248], 0.032, steel, 'steel')
  }
  const table = group(p, 0.154, 0, 0.514)
  shadow(table, 0, 0.008, 0, 1.259, 0.974)
  disc(table, 0, 0.41, 0, 0.855, 0.044, oak, 'wood')
  disc(table, 0, 0.234, 0, 0.072, 0.38, steel, 'steel')
  disc(table, 0, 0.038, 0, 0.433, 0.036, steel, 'steel')
  for (let j = 0; j < 3; j++) box(table, 0, 0.446 + j * 0.024, 0, 0.178, 0.023, 0.25, books[j], 'solid', j * 0.17)
  pool(p, 0, 0.025, 0, 3.134, 3.616)
  const person = figure(k, p, 15)
  person.body.position.set(-0.23, 0, -0.676)
  person.body.rotation.y = 0.343
  const walker = figure(k, k.root, 16)
  const courier = figure(k, k.root, 17)
  return (progress: number, t: number, hour: number) => {
    p.visible = progress > 0.538
    walker.body.visible = progress > 0.61
    courier.body.visible = progress > 0.413
    let count = 0
    if (p.visible) {
      p.scale.y = ramp(progress, 0.538, 0.599)
      long.rotation.z = -2 * PI * hour
      short.rotation.z = (-PI * hour) / 6
      person.body.visible = progress > 0.6
      if (person.body.visible) {
        person.body.scale.setScalar(ramp(progress, 0.6, 0.62))
        person.pose(t, 0, 0, 'carry', Math.sin(t * 0.66) * 0.063)
        count++
      }
    }
    // Crossing routes stay between desk rows. Slowing at the end of each
    // aisle gives the walkers time to turn, then reverse their steps.
    for (const [i, actor] of [walker, courier].entries()) {
      if (!actor.body.visible) continue
      const n = t * (i ? 0.229 : 0.187) + i * 1.63
      const travel = 4.471 * Math.sin(n),
        speed = Math.cos(n)
      actor.body.position.set(travel, 0, i ? -1.762 : -6.391)
      actor.body.scale.setScalar(ramp(progress, i ? 0.413 : 0.61, i ? 0.433 : 0.632))
      actor.body.rotation.y = PI * (ramp(-speed, -0.207, 0.207) - 0.5)
      actor.pose(t, 0, Math.sin(travel * 5.56) * speed, i ? 'carry' : 'walk')
      count++
    }
    return count
  }
}

export function architecture(k: Kit) {
  const { box, shadow, hit, disc, shape } = k
  const standup = meeting(k, true),
    boardroom = meeting(k, false),
    rest = lounge(k)
  const rear = group(k.root),
    archive = group(k.root)
  bookcase(k, rear, 6.19, -4.921, 2.383, -PI / 2, 2)
  bookcase(k, rear, -6.19, -4.921, 2.383, PI / 2, 4)
  const project = group(rear, 4.177, 0, -6.095)
  whiteboard(k, project, 0, 1.189, 0, 6)
  for (const side of [-1, 1]) {
    box(project, side * 0.586, 0.728, 0, 0.029, 1.326, 0.033, steel, 'steel')
    box(project, side * 0.586, 0.039, 0, 0.074, 0.033, 0.432, steel, 'steel')
    for (const s of [-1, 1]) disc(project, side * 0.586, 0.022, s * 0.193, 0.043, 0.021, ink, 'solid', 0, PI / 2)
    plant(k, rear, side * 5.976, -2.793, 0.988, side + 3)
    plant(k, rear, side * 3.687, -4.801, 0.773, side + 2)
    plant(k, archive, side * 5.918, -0.381, 1.29, side + 8)
    // Freestanding interior glass with a frosted privacy stripe.
    const divide = group(archive, side * 3.612, 0, -2.858)
    for (const z of [-0.965, 0.965]) {
      box(divide, 0, 0.853, z, 0.033, 1.69, 0.037, steel, 'steel')
      box(divide, 0, 0.074, z, 0.207, 0.129, 0.103, steel, 'steel')
    }
    box(divide, 0, 1.695, 0, 0.044, 0.036, 1.972, steel, 'steel')
    shape(divide, 'glass', 0, 0.895, 0, 0.012, 1.601, 1.913, 0x91aba4, 'glass')
    shape(divide, 'glass', 0, 1.161, 0, 0.014, 0.12, 1.913, paper, 'frost')
  }
  const file = group(archive, -5.951, 0, -1.504, PI / 2)
  shadow(file, 0, 0.008, 0, 1.067, 0.709)
  box(file, 0, 0.38, 0, 0.672, 0.716, 0.427, steel)
  for (let j = 0; j < 3; j++) {
    box(file, 0, 0.167 + j * 0.215, 0.209, 0.653, 0.203, 0.031, cream)
    box(file, 0, 0.197 + j * 0.215, 0.239, 0.187, 0.016, 0.031, steel, 'steel')
  }
  hit(file, 'memory', 1, 0, 0.379, 0, 0.698, 0.746, 0.474)
  return (p: number, t: number, _night: number, hour: number) => {
    rear.visible = p > 0.348
    rear.scale.y = ramp(p, 0.348, 0.402)
    archive.visible = p > 0.543
    archive.scale.y = ramp(p, 0.543, 0.583)
    return standup(p, t) + boardroom(p, t) + rest(p, t, hour)
  }
}
