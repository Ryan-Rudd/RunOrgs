// Audit an isolated commercial proof run with real clicks and downloads.
// Network access and service workers are disabled in every temporary context.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const folder = process.argv[2]
assert.match(folder || '', /^qa\/intelligence\/proof-[a-zA-Z0-9]+$/)
const read = (name) => readFile(join(folder, name), 'utf8')
const previous = JSON.parse(await read('B.json'))
const revised = JSON.parse(await read('F.json'))
const html = await read('F.html')
assert.equal(previous.suite, 'commercial-roofing')
assert.equal(revised.suite, 'commercial-roofing')
assert.equal(revised.calls.length, 0)
assert.equal(revised.site.status, 'verified')
assert.equal(revised.site.prior, previous.site.digest)
assert.equal(createHash('sha256').update(html).digest('hex'), revised.site.digest)
assert.equal((await read('B.html')).replace('<span>Submit</span>', '<span>Review request</span>'), html)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [820, 1180],
    [1440, 900],
  ]) {
    const page = await browser.newPage({
      offline: true,
      serviceWorkers: 'block',
      viewport: { width, height },
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (request) => {
      if (request.url().startsWith('http')) errors.push('Unexpected request')
    })
    await page.setContent(html)
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    assert.equal(await overflow(), false)
    await page.keyboard.press('Tab')
    assert.equal(await page.locator('.skip:focus-visible').count(), 1)
    const menu = page.locator('#menu')
    if (await menu.isVisible()) {
      await menu.click()
      assert.equal(await page.locator('#nav').isVisible(), true)
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#nav').isVisible(), false)
    }
    await page.locator('#primary').click()
    assert.match(page.url(), /#inquiry$/)
    const review = page.getByRole('button', { name: 'Review request' })
    await review.click()
    assert.equal(await page.locator('#summary').isVisible(), false)
    const task = 'Inspect the roof over our loading dock. Access before 9 AM.'
    await page.locator('#notes').fill(task)
    await review.click()
    assert.equal(await page.locator('#summary:focus').count(), 1)
    assert.equal(await overflow(), false)
    const pending = page.waitForEvent('download')
    await page.locator('#download').click()
    const download = await pending
    assert.equal(download.suggestedFilename(), 'request.txt')
    assert.equal(await readFile(await download.path(), 'utf8'), 'Gable & Field\n\nCommercial roofing\n\n' + task)
    await page.screenshot({
      fullPage: true,
      type: 'jpeg',
      quality: 85,
      path: join(folder, 'F-review-' + width + '.jpg'),
    })
    await page.locator('#notes').fill('Updated access window')
    assert.equal(await page.locator('#summary').isVisible(), false)
    assert.equal(await page.locator('#download').getAttribute('href'), null)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width, 'px · keyboard, navigation, form, download, edit and overflow passed')
  }
} finally {
  await browser.close()
}
