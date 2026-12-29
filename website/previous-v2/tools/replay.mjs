import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({
    viewport: { width: 1080, height: 720 },
    recordVideo: { dir: 'qa/website/recording', size: { width: 1080, height: 720 } },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await p.goto('http://127.0.0.1:4832')
  await p.waitForTimeout(350)
  await p.mouse.move(520, 350)
  await p.mouse.down()
  for (let i = 0; i <= 15; i++) {
    await p.mouse.move(520, 350 + i * 8)
    await p.waitForTimeout(20)
  }
  await p.mouse.up()
  await p.waitForTimeout(850)
  assert.equal(await p.getAttribute('.current', 'id'), 'brief')
  async function go(percent, ms) {
    await p.evaluate(
      ([dest, time]) =>
        new Promise((resolve) => {
          const from = scrollY,
            start = performance.now(),
            to = ((document.body.offsetHeight - innerHeight) * dest) / 100
          function tick(now) {
            let t = Math.min(1, (now - start) / time)
            scrollTo(0, from + (to - from) * t)
            if (t === 1) resolve()
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
      [percent, ms],
    )
    await p.waitForTimeout(400)
  }
  await go(49, 2200)
  for (let i = 0; i < 3; i++) {
    const drawer = p.locator('.drawers button').nth(i)
    await drawer.hover()
    await p.waitForTimeout(480)
    console.log('Drawer', i, await p.getAttribute('#film img', 'src'))
    assert.ok((await p.getAttribute('#film img', 'src')).endsWith('/' + (101 + 8 * i) + '.webp'))
    await drawer.click()
    await p.waitForSelector('dialog[open]')
    await p.waitForTimeout(420)
    await p.keyboard.press('Escape')
    await p.waitForTimeout(180)
  }
  await go(74, 2250)
  await p.locator('.quote button').last().click()
  await p.waitForTimeout(800)
  await go(100, 2500)
  await go(0, 6500)
  await p.click('.promise a')
  await p.click('[data-copy=commands]')
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), await p.innerText('code'))
  await p.keyboard.press('Escape')
  await p.waitForTimeout(350)
  await p.close()
  await p.video().saveAs('qa/website/preview.webm')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
