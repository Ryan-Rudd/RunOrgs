import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
await mkdir('../qa/company', { recursive: true })
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const [mode = 'final', width = '1440', height = '900', ...numbers] = process.argv.slice(2)
  const w = Number(width),
    h = Number(height)
  const p = await b.newPage({ viewport: { width: w, height: h } })
  p.on('pageerror', (e) => console.log('ERR', e))
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 1800))
  })
  p.on('response', (r) => {
    if (r.status() > 399) console.log(r.status(), r.url())
  })
  const positions = numbers.length ? numbers.map(Number) : Array.from({ length: 21 }, (_, i) => i * 5)
  await p.goto(
    (mode === 'dev' ? 'http://127.0.0.1:4834/' : 'http://127.0.0.1:4832/') +
      (mode === 'poster' ? '?quality=poster' : ''),
  )
  await p.evaluate(() => document.fonts.ready)
  await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 12000 })
  if (mode === 'poster' || mode === 'plain')
    await p.addStyleTag({ content: '#stage > :not(#environment){display:none!important}' })
  for (const v of positions) {
    await p.evaluate((val) => {
      scrollTo(
        0,
        ((document.querySelector('#track').offsetHeight - document.querySelector('#stage').offsetHeight) * val) /
          100,
      )
    }, v)
    await p.waitForTimeout(mode === 'poster' ? 1450 : 800)
    const shot = await p.screenshot()
    console.log(
      v,
      await p.evaluate(() => [
        document.body.dataset.ready,
        document.querySelector('canvas').dataset.draws,
        document.querySelector('.beat.on')?.id,
      ]),
    )
    await sharp(shot).toFile('../qa/company/' + mode + w + '-' + v + '.png')
    if (mode === 'poster') {
      const file = w < 800 ? 'portrait' : { 0: 'opening', 38: 'team', 60: 'office', 81: 'night', 100: 'final' }[v]
      await sharp(shot)
        .webp({ quality: 92 })
        .toFile('public/posters/' + file + '.webp')
    }
  }
} finally {
  await b.close()
}
