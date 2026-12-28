// Original, deterministic screen-print illustration. All pixels are drawn locally.
const poster = document.querySelector('canvas')
const ctx = poster.getContext('2d')
const w = poster.width,
  h = poster.height
let state = 1427
function rand() {
  state = (Math.imul(state, 1664525) + 1013904223) | 0
  return (state >>> 0) / 4294967296
}
function flat(color, x, y, width, height) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, width, height)
}
function shape(color, path) {
  ctx.fillStyle = color
  ctx.fill(new Path2D(path))
}
const sky = ctx.createLinearGradient(0, 0, 0, 461)
sky.addColorStop(0, '#9bcad2')
sky.addColorStop(0.68, '#ffdeb9')
sky.addColorStop(1, '#ffbe84')
flat(sky, 0, 0, w, h)
ctx.fillStyle = '#fff2c1'
ctx.beginPath()
ctx.arc(634, 284, 126, 0, Math.PI * 2)
ctx.fill()
for (let i = 0; i < 66; i++) {
  const x = rand() * w,
    y = 80 + rand() * 260
  if (x < 800 && x > 390) continue
  flat('#fff8d737', x, y, 50 + rand() * 195, 1 + rand() * 5)
}
flat('#499797', 0, 387, w, 900)
for (let i = 0; i < 1600; i++) {
  const y = 388 + rand() * 430
  const x = rand() * w
  const sun = Math.abs(x - 620) < rand() * (150 + (y - 380) * 0.6)
  const color = sun ? (rand() < 0.65 ? '#ffeeaa' : '#ffb788') : rand() < 0.6 ? '#b9d8c480' : '#14757d66'
  flat(color, x, y, 3 + rand() * 75, 1 + rand() * 6)
}
function shoreline(x, y, rise, colour) {
  let yy = y
  for (let k = 0; k < 100; k += 1) {
    const xx = x + k * 4
    yy = y - k * rise
    ctx.beginPath()
    ctx.arc(xx, yy, 6 + rand() * 13, 0, Math.PI * 2)
    ctx.fillStyle = colour
    ctx.fill()
    flat(colour, xx - 4, yy, 9, y - yy + 10)
  }
}
shoreline(-74, 387, 0.19, '#26767b')
shoreline(797, 395, 0.55, '#16646d')
shape('#157077', 'M0 451 Q190 461 333 558 L0 685Z')
shape('#0f5961', 'M0 480 Q170 518 300 671 L0 812Z')
shape('#145562', 'M1080 560 Q920 595 778 734 L672 1280H1080Z')
shape('#efaa75', 'M0 781 Q247 1010 435 979 T1080 762V1280H0Z')
shape('#f9d298', 'M0 842 Q290 1111 500 994 T1080 807V1280H0Z')
function palm(x, y, scale, tilt) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.rotate(tilt)
  const ink = '#0a4350'
  shape(ink, 'M-100 742 Q26 312 -6 0 L6 -7 Q54 293 -38 742 Z')
  for (let k = 0; k < 10; k++) {
    ctx.save()
    const sign = k % 2 === 0 ? 1 : -1
    ctx.scale(sign, 1)
    ctx.rotate(-0.98 + Math.floor(k / 2) * 0.53 + rand() * 0.15)
    const length = 240 + rand() * 116
    const bow = 32 + rand() * 120
    const yAt = (t) => -350 * t * (1 - t) + bow * t
    for (let i = 0; i < 94; i++) {
      const t = i / 94,
        xx = t * length,
        yy = yAt(t)
      const dy = (14 + rand() * 45) * Math.sin(Math.PI * t) + 7
      ctx.beginPath()
      ctx.moveTo(xx, yy - 3)
      ctx.quadraticCurveTo(xx + 12, yy + dy * 0.48, xx + 18 + rand() * 4, yy + dy)
      ctx.lineTo(xx + 7, yy - 4)
      ctx.closePath()
      ctx.fillStyle = ink
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}
ctx.save()
ctx.beginPath()
ctx.rect(0, 0, w, 395)
ctx.clip()
palm(883, 359, 0.29, -0.11)
palm(973, 322, 0.42, 0.19)
ctx.restore()
palm(155, 229, 1.08, 0.24)
palm(5, 354, 0.72, 0.05)
for (const [x, y, s] of [
  [741, 137, 1],
  [806, 120, 0.75],
  [870, 147, 0.53],
  [420, 184, 0.66],
]) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  shape('#174654', 'M-32 1Q-11 -7 1 6Q12 -9 38 -9Q13 -4 1 13Q-13 0 -32 1')
  ctx.restore()
}
const pixels = ctx.getImageData(0, 0, w, h)
for (let i = 0; i < pixels.data.length; i += 4) {
  const noise = (rand() - 0.5) * 25 + (rand() > 0.995 ? 20 : 0)
  for (let c = 0; c < 3; c++) pixels.data[i + c] += noise
}
ctx.putImageData(pixels, 0, 0)
