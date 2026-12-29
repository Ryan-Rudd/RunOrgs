import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'
const out = fileURLToPath(new URL('../../qa/company/', import.meta.url))
await mkdir(out, { recursive: true })
const base = 'http://127.0.0.1:4832/'
const b = process.env.WEBKIT_PATH
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
async function page(width = 1440, height = 900, options = {}) {
  const p = await b.newPage({ viewport: { width, height }, ...options })
  p.setDefaultTimeout(8500)
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  return p
}
async function check() {
  const p = await page()
  const move = async (percent) => {
    await p.evaluate(
      (x) =>
        scrollTo(
          0,
          Math.round(
            ((document.querySelector('#track').offsetHeight - document.querySelector('#stage').offsetHeight) * x) /
              100,
          ),
        ),
      percent,
    )
    await p.waitForTimeout(620)
  }
  const click = (selector) => p.locator(selector).first().click()
  const text = async (name) =>
    ((await p.locator('dialog:open').count()) ? p.locator('dialog:open') : p)
      .getByText(name, { exact: true })
      .filter({ visible: true })
      .first()
      .click()
  const shot = async (n) => p.waitForTimeout(430).then(() => p.screenshot({ path: out + n + '.png' }))
  const close = async () => {
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog[open]', { state: 'hidden' })
  }
  await p.goto(base)
  await p.waitForFunction(() => document.body.dataset.ready)
  console.log('Mode:', await p.getAttribute('body', 'data-ready'))
  await click('#sound')
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  await click('#sound')
  await click('#menuBtn')
  await click('#nav a[href="#creation"]')
  await p.waitForTimeout(1500)
  await shot('setup')
  await click('.choices button')
  await p.waitForTimeout(550)
  await click('.enter')
  await shot('plan')
  await text('Create company')
  await p.waitForTimeout(3850)
  assert.equal(await p.getAttribute('.beat.on', 'id'), 'employee')
  await click('#employee [data-view=profile]')
  await shot('profile')
  await text('View computer')
  await shot('computer')
  await close()
  await move(37)
  await click('#organization [data-view=hire]')
  await click('#app form button[type=submit],#app form .rd-primary')
  await p.waitForTimeout(2150)
  await shot('hired')
  assert.equal(await p.locator('dialog[open]').count(), 0)
  await click('#explore')
  if (await p.locator('#return').isVisible()) {
    await p.mouse.move(780, 440)
    await p.mouse.down()
    await p.mouse.move(1010, 486, { steps: 10 })
    await p.mouse.up()
    await p.mouse.wheel(0, -380)
    await p.waitForTimeout(400)
    await shot('orbit')
    await click('#resetCamera')
    await click('#return')
  } else await close()
  await move(41)
  await click('#assign button')
  await p.waitForSelector('#demo[open]', { timeout: 19000 })
  await shot('margin')
  await text('Request a revision')
  await p.waitForSelector('#demo[open]')
  assert.match(await p.innerText('#app'), /\$2,000/)
  await shot('revision')
  await text('Approve proposal')
  await p.waitForSelector('#demo[open]')
  await close()
  await move(60)
  await click('#applications [data-view=crm]')
  await text('Northline Roofing')
  await text('Won')
  await p.waitForSelector('#demo[open]')
  await shot('won')
  assert.match(await p.innerText('#app'), /Northline/)
  await close()
  await move(70)
  await click('#control [data-view=approvals]')
  await text('Change budget')
  await p.locator('input[name=amount]').fill('230')
  await text('Update budget')
  await text('Approve')
  await p.waitForSelector('#demo[open]')
  await close()
  await move(80)
  await p.locator('#time input').focus()
  await p.keyboard.press('End')
  await p.waitForFunction(() => document.querySelector('#time output').textContent === '12:00 AM')
  await click('#shift')
  await shot('report')
  await close()
  await move(88)
  await click('#reveal [data-view=actual]')
  await text('Owner control')
  await close()
  await move(99)
  await shot('end')
  for (let i = 20; i >= 0; i--) await move(i * 5)
  await move(60)
  await p.reload()
  await p.waitForTimeout(1000)
  assert.equal(await p.getAttribute('.beat.on', 'id'), 'applications')
  await p.close()
}
async function interfaces() {
  const p = await page()
  const move = async (percent) => {
    await p.evaluate(
      (x) =>
        scrollTo(
          0,
          ((document.querySelector('#track').offsetHeight - document.querySelector('#stage').offsetHeight) * x) /
            100,
        ),
      percent,
    )
    await p.waitForTimeout(420)
  }
  await p.goto(base + '#software')
  await p.waitForFunction(() => document.body.dataset.ready === 'all')
  await move(86.5)
  assert.equal(await p.locator('#orgMap button:visible').count(), 9)
  for (const tile of await p.locator('#orgMap button:visible').all()) {
    await tile.click()
    await p.waitForSelector('#app .rd-body')
    assert.ok((await p.innerText('#app .rd-body')).length > 15)
    await p.keyboard.press('Escape')
  }
  await move(88)
  await p.click('#explore')
  assert.equal(await p.locator('#environment').evaluate((el) => getComputedStyle(el).opacity), '1')
  await p.click('#return')
  await p.click('#reveal .ctas [data-view=overview]')
  const keys = await p.locator('[data-nav] option').evaluateAll((opts) => opts.map((o) => o.value))
  for (const [i, key] of keys.entries()) {
    await p.locator('.rd-navitem').nth(i).click()
    assert.equal(await p.inputValue('[data-nav]'), key)
    assert.ok((await p.innerText('#app .rd-body')).length > 15)
  }
  await p.keyboard.press('Escape')
  await move(91)
  for (const layer of await p.locator('#stack button').all()) {
    await layer.click()
    await p.waitForSelector('#app .rd-body')
    await p.keyboard.press('Escape')
  }
  console.log('Tested org chart, exploration, applications and stack', keys)
  await p.close()
}
async function sizes() {
  const p = await page()
  await p.goto(base + '?quality=low')
  await p.waitForFunction(() => document.body.dataset.ready)
  for (const [width, height] of [
    [2560, 1440],
    [1920, 1080],
    [1728, 1117],
    [1512, 982],
    [1366, 768],
    [1280, 720],
    [3440, 1440],
    [768, 1024],
    [320, 568],
    [375, 667],
    [430, 932],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(330)
    const bounds = await p.evaluate(() => [
      document.body.scrollWidth,
      innerWidth,
      document.querySelector('h1').offsetHeight,
    ])
    console.log({ width, height, bounds })
    assert.ok(bounds[0] <= bounds[1] + 1)
    await p.screenshot({ path: out + 'size' + width + '.png' })
  }
  await p.close()
}
async function alternatives() {
  for (const [query, opts] of [
    ['?static', { hasTouch: true }],
    ['?quality=low', { hasTouch: true, reducedMotion: 'reduce' }],
  ]) {
    const p = await page(390, 844, opts)
    await p.goto(base + query + '#control')
    await p.waitForSelector('#control.on')
    await p.tap('#control [data-view=approvals]')
    await p.screenshot({ path: out + (query === '?static' ? 'fallback' : 'reduced') + '.png' })
    await p.tap('#demo .exit')
    await p.tap('#menuBtn')
    await p.tap('#nav a[href="#applications"]')
    await p.waitForTimeout(1600)
    await p.tap('#applications [data-view=crm]')
    await p.waitForSelector('#demo[open]')
    await p.close()
  }
  const p = await page()
  for (const slug of ['product', 'docs', 'open-source', 'cloud', 'privacy', 'terms']) {
    const resp = await p.goto(base + slug + '/')
    assert.equal(resp.status(), 200)
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: out + slug + '.png' })
  }
  await p.close()
}
try {
  const group = process.argv[2]
  if (!group || group === 'story') await check()
  if (!group || group === 'interfaces') await interfaces()
  if (!group || group === 'sizes') await sizes()
  if (!group || group === 'alternatives') await alternatives()
} finally {
  console.log('Browser errors:', errors)
  await b.close()
}
assert.deepEqual(errors, [])
