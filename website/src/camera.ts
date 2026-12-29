import { PerspectiveCamera, Vector3, MathUtils } from 'three'

export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const s = (v: number, a: number, b: number) => {
  const k = clamp((v - a) / (b - a))
  return k * k * (3 - 2 * k)
}
export const mix = MathUtils.lerp
export const mobile = () =>
  matchMedia('(max-width:740px) and (orientation:portrait),(max-aspect-ratio:4/5)').matches
export const stops = [0, 0.115, 0.25, 0.375, 0.416, 0.599, 0.71, 0.806, 0.88, 0.99]
export const edges = [0, 0.07, 0.16, 0.28, 0.4, 0.54, 0.66, 0.75, 0.84, 0.92]
export const chapter = (p: number) => edges.reduce((n, e, i) => (p >= e ? i : n), 0)
// Each shot is a target, focal plane height, azimuth, elevation and optical centre.
// Curves stop at the product views so the UI never slides out from under a pointer.
type Shot = [number, number, number, number, number, number, number, number, number]
const open: Shot = [0, -0.15, 0.625, 0.045, 3.7, 22, 22, 0.5, 0.603]
const shots: Shot[] = [
  open,
  [0.027, -0.12, 0.7, 0.01, 3.14, 18, 23, 0.5, 0.584],
  [0.055, -0.035, 0.929, -0.158, 1.65, 7, 15, 0.5, 0.55],
  [0.083, 0, 1.072, -0.224, 0.592, 0, 0, 0.5, 0.568],
  [0.146, 0, 1.072, -0.224, 0.592, 0, 0, 0.5, 0.568],
  [0.163, 0.38, 0.8, -0.06, 3.92, -14, 21, 0.642, 0.51],
  [0.196, 1.02, 0.62, -0.22, 5.25, -21, 26, 0.687, 0.52],
  [0.256, 1.12, 0.59, -0.24, 4.91, -22, 26, 0.69, 0.52],
  [0.28, 1.12, 0.59, -0.24, 5.13, -18, 29, 0.69, 0.52],
  [0.32, 0.36, 0.55, -1.25, 9.9, 9, 40, 0.687, 0.52],
  [0.372, 0, 0.54, -3.55, 15.8, 24, 46, 0.686, 0.52],
  [0.39, 0, 0.54, -3.55, 15.8, 24, 46, 0.686, 0.52],
  [0.414, -0.1, 0.69, 0.34, 4.7, 10, 29, 0.72, 0.56],
  [0.426, -0.1, 0.69, 0.34, 4.7, 10, 29, 0.72, 0.56],
  [0.437, -0.88, 0.86, -0.24, 2.24, 23, 28, 0.692, 0.5],
  [0.45, 2.4, 0.87, -0.55, 3.55, -19, 29, 0.698, 0.52],
  [0.465, -2.4, 0.82, -0.63, 4.2, 12, 26, 0.712, 0.54],
  [0.48, -2.4, 0.82, -3, 4.4, -19, 34, 0.71, 0.53],
  [0.495, 2.4, 0.82, -3, 4.2, 22, 32, 0.69, 0.53],
  [0.515, -0.08, 0.81, 0.05, 4.42, 16, 32, 0.712, 0.56],
  [0.533, -0.08, 0.81, 0.05, 4.42, 16, 32, 0.712, 0.56],
  [0.56, 0, 0.5, -4, 16.5, -20, 40, 0.69, 0.52],
  [0.637, 0, 0.5, -4, 16.2, -12, 38, 0.69, 0.52],
  [0.66, 0.22, 0.54, -1.32, 8.7, 9, 32, 0.69, 0.53],
  [0.69, -0.1, 0.69, 0.16, 4.9, 24, 29, 0.717, 0.57],
  [0.733, -0.1, 0.69, 0.16, 4.9, 24, 29, 0.717, 0.57],
  [0.77, 0, 0.63, -4, 16.4, 23, 33, 0.69, 0.53],
  [0.808, 0, 0.63, -4, 16.4, 24, 33, 0.69, 0.53],
  [0.83, 2.4, 1.02, -0.55, 3.44, -14, 26, 0.71, 0.54],
  [0.84, 2.4, 1.02, -0.55, 3.44, -14, 26, 0.71, 0.54],
  [0.862, 0, 0.64, -4.25, 23, 7, 38, 0.5, 0.544],
  [0.89, 0, 0.64, -4.25, 24, 0, 55, 0.5, 0.544],
  [0.91, 0, 0.64, -4.25, 16.4, -24, 34, 0.7, 0.51],
  [0.92, 0, 0.64, -4.25, 16.4, -24, 34, 0.7, 0.51],
  [0.94, 0, 0.64, -4.25, 18, 15, 34, 0.5, 0.69],
  [0.969, -0.06, 0.66, -1.6, 9.8, 19, 23, 0.5, 0.69],
  [1, -0.1, 0.62, -0.55, 6.25, 17, 17, 0.5, 0.738],
]
export type Orbit = { yaw: number; tilt: number; zoom: number; focus: Vector3 | null }
export function shot(camera: PerspectiveCamera, p: number, orbit: Orbit, cursor: number, phone: boolean) {
  let j = 1
  while (j < shots.length - 1 && p > shots[j][0]) j++
  const a = shots[j - 1],
    b = shots[j],
    t = s(p, a[0], b[0])
  const vector = (k: Shot) => {
    const [f, x, y, z, h, az, el, ox, oy] = k
    const monitor = f === 0.083 || f === 0.146,
      wide =
        (f >= 0.32 && f <= 0.39) ||
        f === 0.56 ||
        f === 0.637 ||
        (f >= 0.77 && f <= 0.808) ||
        (f >= 0.862 && f <= 0.94)
    const left = (f > 0.14 && f < 0.86) || f === 0.91 || f === 0.92
    const size = monitor ? 0.598 / Math.min(0.74 * camera.aspect, 0.966) : h
    if (!phone)
      return [x, y, z, Math.max(size, monitor ? 0 : (h * (wide ? 1.74 : 1.52)) / camera.aspect), az, el, ox, oy]
    const height = monitor
      ? 0.598 / (camera.aspect * 0.85)
      : wide
        ? 14.65 / camera.aspect
        : f < 0.03
          ? Math.max(3.62, 2.64 / camera.aspect)
          : f === 0.055
            ? 3.45
            : f === 1
              ? 4.7 / camera.aspect
              : Math.max(h * 1.16, (h * 0.94) / camera.aspect)
    return [
      x,
      y,
      z,
      height,
      az,
      el,
      0.5,
      f < 0.03 ? 0.623 : monitor ? 0.552 : left ? 0.676 : f > 0.92 ? 0.712 : 0.54,
    ]
  }
  const av = vector(a),
    bv = vector(b)
  const [x, y, z, h, az, el, ox, oy] = av.map((v, i) => mix(v, bv[i], t))
  const focus = new Vector3(x, y, z)
  const elev = MathUtils.degToRad(MathUtils.clamp(el + orbit.tilt, 0, 78)),
    yaw = MathUtils.degToRad(az + orbit.yaw + cursor)
  camera.fov = 22 + 6 * s(p, 0.02, 0.08) + 4 * s(p, 0.17, 0.38) - 10 * s(p, 0.93, 1)
  const distance = (h * orbit.zoom) / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)))
  camera.position
    .set(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev))
    .multiplyScalar(distance)
    .add(focus)
  camera.lookAt(focus)
  camera.near = Math.max(0.056, distance * 0.009)
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[8] = 1 - 2 * ox
  camera.projectionMatrix.elements[9] = 2 * oy - 1
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
}
