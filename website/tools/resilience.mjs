import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('http://127.0.0.1:4832/#organization')
  await p.waitForFunction(() => document.body.dataset.ready === 'all')
  await p.click('#continue')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForSelector('#assignment.on')
  await p.setViewportSize({ width: 1280, height: 800 })
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Performance.enable')
  const samples = []
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      await p.evaluate(async () => {
        const dist = document.querySelector('#track').offsetHeight - innerHeight
        for (const v of [0, 0.11, 0.23, 0.36, 0.444, 0.59, 0.72, 0.81, 0.865, 0.912, 1, 0.65, 0.4, 0]) {
          scrollTo(0, v * dist)
          await new Promise(requestAnimationFrame)
          await new Promise(requestAnimationFrame)
        }
      })
    }
    await p.waitForTimeout(400)
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    samples.push(
      Object.fromEntries(
        metrics
          .filter((m) => ['JSHeapUsedSize', 'Nodes', 'JSEventListeners'].includes(m.name))
          .map((m) => [m.name, m.value]),
      ),
    )
  }
  console.table(samples)
  assert.ok(samples[3].JSHeapUsedSize < samples[0].JSHeapUsedSize * 1.25)
  await p.evaluate(() =>
    document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(),
  )
  await p.waitForSelector('body.flat #still img:visible')
  await p.click('#continue')
  await p.waitForSelector('#creation.on #ideaForm:visible')
  assert.deepEqual(errors, [])
  console.log('Repeated tours, resize during transition and graphics context loss passed.')
} finally {
  await browser.close()
}
