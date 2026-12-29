import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const out = fileURLToPath(new URL('../../qa/website/', import.meta.url))
await mkdir(out, { recursive: true })
const root = 'http://127.0.0.1:4832/'
const failures = []
const b = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({ channel: 'chrome' })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 568],
    [375, 667],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [740, 375],
  ]) {
    const p = await b.newPage({ viewport: { width, height } })
    p.setDefaultTimeout(3500)
    p.on('pageerror', (e) => failures.push(String(e)))
    p.on('response', (r) => {
      if (r.status() >= 400) failures.push(r.url())
    })
    await p.goto(root)
    await p.evaluate(() => document.fonts.ready)
    const click = (s) => p.locator(s).first().click()
    async function shot(n) {
      await p.waitForTimeout(160)
      const issues = await p.evaluate(() => {
        const elements = document.querySelectorAll(
          'header a,.current h1,.current h2,.current .promise,.current .quote,.current .actions,.current footer,.current .cast,.current .paper',
        )
        return [...elements]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1
          })
          .map((el) => el.className || el.tagName)
      })
      if (issues.length) failures.push([width, n, issues])
      await p.screenshot({ path: out + 's' + width + '-' + n + '.png' })
    }
    await shot(0)
    const deep = [1440, 390].includes(width)
    if (deep) {
      await click('.promise a')
      await p.waitForSelector('dialog[open]')
      await p.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async () => {
              throw Error('denied')
            },
          },
        }),
      )
      await click('[data-copy=commands]')
      assert.match(await p.innerText('[role=status]'), /unavailable/)
      await p.keyboard.press('Escape')
      await p.waitForSelector('dialog', { state: 'hidden' })
      await click('header [data-panel=computers]')
      await click('.tabs button:last-child')
      assert.match(await p.getAttribute('.shots img', 'src'), /takeover/)
      await click('.close')
      await p.waitForSelector('dialog', { state: 'hidden' })
      await click('.portrait')
      await p.waitForTimeout(980)
      assert.equal(await p.getAttribute('.current', 'id'), 'brief')
    }
    for (const pos of [24, 49, 74, 100]) {
      await p.evaluate((n) => window.scrollTo(0, ((document.body.offsetHeight - innerHeight) * n) / 100), pos)
      await shot(pos)
      if (deep) {
        for (const el of await p.locator('.current [data-panel]').all()) {
          const before = await p.evaluate(() => scrollY)
          await el.click()
          await p.waitForSelector('dialog[open]')
          await p.keyboard.press('Escape')
          await p.waitForSelector('dialog', { state: 'hidden' })
          await p.waitForTimeout(80)
          assert.ok(Math.abs(before - (await p.evaluate(() => scrollY))) < 2)
        }
        if (pos === 74)
          for (const selector of ['.quote button:first-child', '.quote button:last-child']) {
            await click(selector)
            assert.equal(await p.innerText('.answer span'), 'One sentence left.')
            await click('.answer button')
            assert.equal(await p.innerText('.answer span'), 'Sam quoted two.')
          }
      }
    }
    if (deep) {
      await click('#replay')
      await p.waitForTimeout(1400)
      assert.equal(await p.getAttribute('.current', 'id'), 'home')
    }
    await p.close()
    console.log(width, failures)
  }
  for (const options of [{ javaScriptEnabled: false }, { reducedMotion: 'reduce' }]) {
    const page = await b.newPage(options)
    await page.goto(root)
    assert.ok(await page.locator('#review').isVisible())
    assert.equal(await page.locator('.motion').count(), 0)
    await page.goto(root + 'install.html')
    assert.match(await page.innerText('pre'), /npm run doctor/)
    await page.close()
  }
  assert.deepEqual(failures, [])
} finally {
  await b.close()
}
