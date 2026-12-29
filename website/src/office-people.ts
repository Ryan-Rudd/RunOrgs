import * as T from 'three'
import { type Kit, PI, group, ink, linen, slate, cream, steel, paper, ramp, mix } from './office-kit'

const skins = [0xd89970, 0x915a37, 0xf1bd96, 0xd9aa8f, 0x975d3c, 0xba815b, 0xe1b486, 0x6f4936, 0xc48c62]
const hairColors = [0x472c1d, 0x201e1c, 0x262321, 0x775039, 0x251e1a, 0x302521, 0xa97747, 0x201d1a, 0x694133]
const shirts = [0xe7dccc, 0x505954, 0x6e7566, 0xc8d2cc, 0xefe9db, 0x7f736d, 0x273d45, 0xceb992, 0x72828c]
const pants = [0x5c5147, 0x4a4741, 0x393b40, 0x3f484f, 0x665949, 0x373739, 0x746a57, 0x435852, 0x272926]
const shoes = [0x3d3026, 0x312d2a, 0xede6d7, 0x342c27, 0xeae6d8, 0x2a2926, 0xeee8db, 0x29353d, 0xece8da]

// Seat and back are separately lofted shells. Chair faces -Z, just like the figure.
export function chair(k: Kit, p: T.Group, c: number = linen, swivel = true) {
  const { shape, beam, disc, ball, box, shadow } = k
  shadow(p, 0, 0.005, 0.008, 0.9, 0.8)
  if (swivel) {
    disc(p, 0, 0.215, 0, 0.054, 0.22, steel, 'steel')
    disc(p, 0, 0.145, 0, 0.074, 0.137, slate)
    box(p, 0, 0.377, 0, 0.205, 0.073, 0.16, slate)
    for (let i = 0; i < 5; i++) {
      const leg = group(p, 0, 0, 0, (i * 2 * PI) / 5)
      beam(leg, [0, 0.14, 0], [0, 0.09, 0.246], 0.029, steel, 'steel')
      beam(leg, [0, 0.093, 0.24], [0, 0.05, 0.25], 0.024, steel, 'steel')
      disc(leg, 0, 0.037, 0.25, 0.067, 0.047, ink, 'solid', 0, PI / 2)
      if (!k.low) disc(leg, 0, 0.037, 0.25, 0.028, 0.049, steel, 'steel', 0, PI / 2)
    }
  } else {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        beam(p, [i * 0.161, 0.413, j * 0.155], [i * 0.236, 0.018, j * 0.218], 0.022, steel, 'steel')
        ball(p, i * 0.236, 0.014, j * 0.218, 0.028, 0.03, 0.028, ink)
      }
  }
  shape(p, 'seat', 0, 0.443, 0, 0.499, 0.096, 0.465, c, 'cloth', 0.02)
  for (const sign of [-1, 1]) {
    beam(p, [sign * 0.158, 0.42, 0.145], [sign * 0.168, 0.733, 0.245], 0.024, steel, 'steel')
    if (swivel) {
      beam(p, [sign * 0.174, 0.416, -0.06], [sign * 0.246, 0.634, -0.077], 0.021, steel, 'steel')
      shape(p, 'round', sign * 0.243, 0.645, 0.01, 0.047, 0.033, 0.253, c, 'cloth', -0.035)
    }
  }
  shape(p, 'seat', 0, 0.752, 0.232, 0.487, 0.08, 0.333, c, 'cloth', PI / 2 - 0.13)
  shape(p, 'seat', 0, 0.754, 0.211, 0.473, 0.066, 0.312, c, 'cloth', PI / 2 - 0.13)
}

export function figure(k: Kit, parent: T.Group, id: number) {
  const { shape, beam, box, ball } = k
  const i = id % 9,
    skin = skins[i],
    hair = hairColors[i],
    shirt = shirts[i],
    pant = pants[i],
    shoe = shoes[i]
  const female = [0, 2, 4, 6].includes(i)
  const body = group(parent),
    hips = group(body),
    torso = group(hips),
    head = group(torso, 0, 0.636, 0)
  const build = [1, 0.99, 0.943, 1.064, 0.974, 1.005, 0.974, 1.067, 0.978][i]
  const breadth = female ? 0.344 : 0.382
  torso.scale.set(1, build, 1)
  shape(torso, 'shirt', 0, 0, 0, breadth, 0.47, 0.227, shirt, 'cloth')
  shape(torso, 'shirt', 0, 0.058, -0.003, breadth * 0.961, 0.027, 0.225, shirt, 'cloth')
  shape(torso, 'shirt', 0, 0.078, 0, breadth * 0.954, 0.012, 0.216, shirt, 'cloth', 0, 0, -0.05)
  ball(hips, 0, 0.009, 0, 0.353, 0.153, 0.245, pant, 'cloth')
  // Small lapel facings and a turned collar.
  shape(torso, 'tube', 0, 0.502, 0, 0.113, 0.147, 0.11, skin)
  shape(torso, 'cone', 0, 0.478, 0, 0.147, 0.038, 0.137, shirt, 'cloth')
  if (i === 0 || i === 3 || i === 1 || i === 4) {
    shape(torso, 'cone', 0, 0.422, -0.065, 0.113, 0.093, 0.083, paper)
    for (const s of [-1, 1])
      box(torso, s * 0.042, 0.415, -0.101, 0.036, 0.121, 0.013, shirt, 'cloth', s * 0.1, 0.22, -s * 0.33)
  }
  if (!k.low) for (let b = 0; b < 3; b++) ball(torso, 0, 0.35 - b * 0.064, -0.114, 0.011, 0.01, 0.012, cream)
  shape(head, 'face', 0, 0, 0, 0.191, 0.229, 0.211, skin)
  for (const s of [-1, 1]) {
    ball(head, s * 0.088, -0.02, 0.003, 0.035, 0.062, 0.03, skin)
    ball(head, s * 0.038, -0.013, -0.099, 0.009, 0.011, 0.007, hair)
    ball(head, s * 0.04, 0.008, -0.098, 0.031, 0.006, 0.007, hair, 'solid', 0, -s * 0.22, -s * 0.07)
    if (female) ball(head, s * 0.092, -0.048, 0.002, 0.014, 0.019, 0.014, 0xc69b6e, 'steel')
  }
  ball(head, 0, -0.039, -0.101, 0.023, 0.047, 0.026, skin, 'solid', 0.18)
  ball(head, 0, -0.072, -0.095, 0.042, 0.004, 0.007, 0x975f4a)
  if (i === 3 || i === 6 || i === 7) {
    for (const s of [-1, 1]) {
      const x = s * 0.04
      for (const sign of [-1, 1])
        box(head, x, -0.014 + 0.018 * sign, -0.111, 0.071, 0.004, 0.005, ink, 'solid', -s * 0.106)
      for (const sign of [-1, 1]) box(head, x + 0.035 * sign, -0.014, -0.111, 0.004, 0.038, 0.004, ink)
      beam(head, [s * 0.077, -0.004, -0.111], [s * 0.095, 0, 0.02], 0.005, ink)
    }
    box(head, 0, -0.011, -0.115, 0.019, 0.005, 0.004, ink)
  }
  // Distinct, deliberately asymmetric hair silhouettes.
  ball(head, 0, 0.072, 0.014, 0.205, 0.149, 0.225, hair, 'cloth', 0.085)
  ball(head, 0, 0.031, 0.064, 0.188, 0.166, 0.133, hair, 'cloth', 0.255)
  if (i === 0 || i === 4) {
    ball(head, -0.016, 0.088, 0.121, 0.144, 0.139, 0.13, hair, 'cloth')
    ball(head, -0.018, 0.114, 0.133, 0.111, 0.096, 0.11, hair, 'cloth')
    for (const s of [-1, 1])
      ball(head, s * 0.068, 0.062, -0.027, 0.077, 0.122, 0.123, hair, 'cloth', 0.065, s * 0.21, -s * 0.3)
  } else if (i === 2 || i === 6) {
    shape(head, 'bob', 0, 0.003, 0.023, 0.213, 0.266, 0.206, hair, 'cloth', -0.034)
    for (const s of [-1, 1])
      ball(head, s * 0.092, -0.046, -0.011, 0.05, 0.199, 0.129, hair, 'cloth', -0.27, 0, s * 0.04)
    if (i === 6) ball(head, 0, -0.107, 0.158, 0.084, 0.28, 0.107, hair, 'cloth', -0.225)
  } else if (i === 1 || i === 7) {
    for (let j = 0; j < 11; j++) {
      const a = (j * 2 * PI) / 11
      ball(
        head,
        Math.sin(a) * 0.074,
        0.077 + 0.008 * Math.cos(j * 2),
        Math.cos(a) * 0.088 + 0.009,
        0.076,
        0.075,
        0.073,
        hair,
        'cloth',
      )
    }
    if (i === 1) ball(head, 0, -0.091, -0.03, 0.14, 0.071, 0.148, hair, 'cloth')
  } else {
    ball(head, 0.017, 0.089, -0.052, 0.173, 0.095, 0.146, hair, 'cloth', 0.31, -0.45, 0.265)
    ball(head, -0.073, 0.055, -0.026, 0.068, 0.12, 0.133, hair, 'cloth', 0.36, 0, 0.27)
  }
  const parts = [-1, 1].map((sign) => {
    const x = sign * 0.178
    const shoulder = group(torso, x, 0.395, 0),
      elbow = group(shoulder, 0, -0.273, 0)
    const hand = group(elbow, 0, -0.252, 0),
      leg = group(hips, sign * 0.085, 0, 0),
      knee = group(leg, 0, -0.417, 0),
      foot = group(knee, 0, -0.401, 0)
    ball(shoulder, 0, 0, 0, 0.119, 0.129, 0.141, shirt, 'cloth')
    shape(shoulder, 'tube', 0, -0.129, 0, 0.131, 0.286, 0.141, shirt, 'cloth')
    ball(elbow, 0, 0, 0, 0.11, 0.114, 0.113, shirt, 'cloth')
    shape(elbow, 'cone', 0, -0.111, 0, 0.11, 0.221, 0.112, shirt, 'cloth')
    shape(elbow, 'rod', 0, -0.217, 0, 0.089, 0.029, 0.092, cream, 'cloth')
    if (i === 5 || i === 7) shape(elbow, 'rod', 0, -0.244, 0, 0.066, 0.018, 0.069, ink)
    ball(hand, 0, -0.029, 0, 0.073, 0.132, 0.059, skin)
    ball(hand, -sign * 0.031, -0.031, -0.018, 0.031, 0.057, 0.034, skin)
    if (!k.low)
      for (let finger = 0; finger < 4; finger++)
        ball(hand, (finger - 1.5) * 0.013, -0.086, -0.002, 0.018, 0.045, 0.028, skin)
    shape(leg, 'cone', 0, -0.208, 0, 0.163, 0.417, 0.16, pant, 'cloth')
    ball(knee, 0, 0, 0, 0.13, 0.135, 0.146, pant, 'cloth')
    shape(knee, 'cone', 0, -0.177, 0, 0.128, 0.356, 0.124, pant, 'cloth')
    shape(knee, 'rod', 0, -0.369, 0, 0.075, 0.081, 0.073, slate, 'cloth')
    shape(foot, 'seat', 0, -0.029, -0.051, 0.11, 0.093, 0.243, shoe, 'cloth')
    shape(foot, 'seat', 0, -0.067, -0.051, 0.114, 0.025, 0.251, shoe)
    return { sign, shoulder, elbow, hand, leg, knee, foot }
  })
  const folder = group(torso, 0, 0.224, -0.303)
  box(folder, 0, 0, 0, 0.21, 0.009, 0.289, 0xb6a37e)
  box(folder, 0, 0.005, -0.014, 0.204, 0.003, 0.261, paper)
  for (let l = 0; l < 8; l++) box(folder, -0.013, 0.007, 0.08 - l * 0.021, 0.132, 0.002, 0.004, 0x838076)
  function pose(
    t: number,
    seat: number,
    stride = 0,
    mode: 'type' | 'review' | 'carry' | 'converse' | 'walk' = 'type',
    turn = 0,
  ) {
    const phase = t * (0.76 + (i % 4) * 0.13) + id * 6.789
    const idle = Math.sin(phase) * 0.013,
      survey = ramp(Math.sin(phase * 0.52), 0.48, 0.97)
    const reading = mode === 'review' || mode === 'carry'
    const talk = mode === 'converse'
    const typing = mode === 'type'
    const armReach = reading && mode === 'carry' ? 1 : seat
    const hipY = mix(0.897, 0.563, seat)
    hips.position.y = hipY + Math.sin(phase * 2) * 0.014 * stride
    torso.rotation.x = mix(-0.025, (reading ? -0.173 : talk ? 0.065 : -0.113) + idle, seat)
    torso.rotation.y = turn + Math.sin(phase * 0.8) * 0.036 * seat
    head.rotation.x = (reading ? -0.315 : talk ? -0.045 : -0.052) + idle * 2 + 0.065 * survey
    head.rotation.y = (Math.sin(phase * 0.57) * 0.105 + survey * (talk ? 0.33 : -0.17)) * seat
    folder.visible = reading
    folder.rotation.x = mode === 'carry' ? -0.12 : -0.535
    folder.position.y = mode === 'carry' ? 0.151 : 0.267 + idle
    for (const { sign, shoulder, elbow, hand, leg, knee, foot } of parts) {
      const swing = sign * stride
      const key = typing ? Math.sin(phase * (10.1 + sign * 0.54)) * 0.036 : 0
      const gesture = talk ? ramp(Math.cos(phase * 1.44 + sign), 0.24, 0.95) : 0
      shoulder.rotation.x = mix(-swing * 0.43 + 0.032, reading ? 0.315 : 0.341 + idle, armReach)
      shoulder.rotation.z = sign * (0.102 - 0.033 * armReach)
      elbow.rotation.x = mix(0.11, reading ? 1.6 : 1.68 + key + 0.46 * gesture + 0.082 * survey, armReach)
      elbow.rotation.y = sign * 0.055
      elbow.rotation.z = -sign * armReach * 0.335
      hand.rotation.x = reading ? -0.36 : -0.119 + key * 0.37
      leg.rotation.x = mix(swing * 0.37, 1.485, seat)
      const ankle = hipY - 0.417 * Math.cos(leg.rotation.x) - 0.08
      const shinAngle = Math.acos(clampShin(ankle / 0.401))
      knee.rotation.x = -leg.rotation.x - shinAngle
      foot.rotation.x = shinAngle
    }
  }
  return { body, pose }
}
function clampShin(v: number) {
  return Math.min(1, Math.max(-1, v))
}
