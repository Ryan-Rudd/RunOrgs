// Local cold load and animation probe. These are lab observations, not field Web Vitals.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
const out = fileURLToPath(new URL('../../qa/company/', import.meta.url))
await mkdir(out, { recursive: true })
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const samples = []
try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const page = await b.newPage({
      viewport: { width, height },
      hasTouch: width < 500,
      deviceScaleFactor: width < 500 ? 3 : 1,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400 || new URL(r.url()).origin !== 'http://127.0.0.1:4832') errors.push(r.url())
    })
    page.on('console', (m) => {
      if (m.text().startsWith('shift ')) console.log(m.text())
    })
    await page.addInitScript(() => {
      let start = -Infinity,
        end = -Infinity,
        total = 0
      window.probe = { lcp: 0, cls: 0, clicks: [] }
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.probe.lcp = e.startTime
      }).observe({ type: 'largest-contentful-paint', buffered: true })
      new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          if (!e.hadRecentInput) {
            const t = e.startTime
            if (t - end > 1000 || t - start > 5000) {
              total = 0
              start = t
            }
            end = t
            total += e.value
            window.probe.cls = Math.max(window.probe.cls, total)
            if (e.value > 0.001)
              console.log(
                'shift ' +
                  JSON.stringify([
                    +e.value.toFixed(4),
                    Math.round(t),
                    ...e.sources.map((s) => [
                      s.node?.nodeName,
                      s.node?.id,
                      s.node?.parentElement?.id,
                      Math.round(s.previousRect.y),
                      Math.round(s.currentRect.y),
                    ]),
                  ]),
              )
          }
      }).observe({ type: 'layout-shift', buffered: true })
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (e.interactionId) window.probe.clicks.push(e.duration)
      }).observe({ type: 'event', durationThreshold: 16 })
    })
    await page.goto('http://127.0.0.1:4832/')
    await page.waitForFunction(() => document.body.dataset.ready === 'live')
    await page.waitForTimeout(400)
    const entry = await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        bytes: performance
          .getEntries()
          .filter((e) => ['navigation', 'resource'].includes(e.entryType))
          .reduce((n, e) => n + e.transferSize, 0),
        openingCalls: +document.querySelector('canvas').dataset.draws,
      }
    })
    await page.click('#menuBtn')
    await page.click('#nav .exit')
    const run = async (from, to, ms) =>
      page.evaluate(
        ([from, to, ms]) =>
          new Promise((resolve) => {
            const length =
              document.querySelector('#track').offsetHeight - document.querySelector('#stage').offsetHeight
            const start = performance.now()
            let frames = 0,
              maxCalls = 0,
              slowest = 0,
              last = start
            requestAnimationFrame(function render(now) {
              const t = Math.max(0, Math.min(1, (now - start) / ms))
              scrollTo(0, length * (from + (to - from) * t))
              maxCalls = Math.max(maxCalls, +document.querySelector('canvas').dataset.draws)
              slowest = Math.max(slowest, now - last)
              last = now
              frames++
              if (t < 1) requestAnimationFrame(render)
              else
                resolve({
                  fps: Math.round((frames * 1000) / (now - start)),
                  slowestMs: Math.round(slowest),
                  maxCalls,
                })
            })
          }),
        [from, to, ms],
      )
    const forward = await run(0, 1, 6400)
    const reverse = await run(1, 0, 1900)
    await page.waitForTimeout(400)
    const probe = await page.evaluate(() => window.probe)
    const sample = { width, height, ...entry, ...probe, forward, reverse, errors }
    console.log(sample)
    samples.push(sample)
    assert.deepEqual(errors, [])
    await page.close()
  }
  await writeFile(out + 'performance.json', JSON.stringify(samples, null, 2))
} finally {
  await b.close()
}
