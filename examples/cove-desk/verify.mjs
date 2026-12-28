import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const output = new URL('./proof/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch().catch((error) => {
  if (!error.message.includes("Executable doesn't exist")) throw error
  return chromium.launch({ channel: 'chrome' })
})
try {
  for (const [name, width, height] of [
    ['desktop', 1440, 930],
    ['mobile', 390, 844],
    ['compact', 320, 750],
    ['tablet', 820, 980],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(5000)
    const bad = []
    page.on('pageerror', (e) => bad.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') bad.push(m.text())
    })
    await page.route(/^https?:/i, (r) => {
      bad.push(r.request().url())
      return r.abort()
    })
    const shot = async (id, fullPage = false) =>
      page.screenshot({ path: fileURLToPath(new URL(id + '.png', output)), animations: 'disabled', fullPage })
    const click = (text) => page.getByRole('button', { name: text, exact: true }).click()
    const fits = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await page.goto(new URL('./index.html', import.meta.url).href)
    await fits()
    await expect(page.locator('input,textarea,[contenteditable],form')).toHaveCount(0)
    if (name === 'desktop' || name === 'mobile') await shot(name)
    await page.getByRole('link', { name: 'Try a sample call' }).click()
    for (const request of ['Check office hours', 'Find the entrance']) {
      for (const slot of ['Morning', 'Afternoon', 'No preference']) {
        await click(request)
        await click(slot)
        await expect(page.locator('#topic')).toHaveText(request)
        await expect(page.locator('#when')).toHaveText(slot === 'No preference' ? 'Any time' : slot)
        await fits()
        if (name === 'mobile' && slot === 'Morning' && request === 'Check office hours') await shot('intake')
        await click('← Back')
        await click(slot)
        await click('Mark sample reviewed')
        await expect(page.getByRole('status').first()).toContainText('Nothing sent or booked')
        await click('Start over')
        await expect(page.locator('#topic')).toHaveText('')
      }
    }
    await click('Speak with a person')
    await expect(page.locator('#action')).toContainText('Direct handoff to staff')
    await expect(page.locator('#timing')).toBeHidden()
    await expect(page.locator('#window')).toBeHidden()
    if (name === 'desktop') await shot('handoff')
    await click('← Back')
    await expect(page.locator('#scenario')).toBeVisible()
    for (const value of [10, 25, 50, 100]) {
      await page.locator('#value').selectOption(String(value))
      await expect(page.locator('output')).toHaveText(Math.ceil(199 / value) + ' callbacks')
    }
    for (const q of await page.locator('summary').all()) await q.click()
    await expect(page.locator('details[open]')).toHaveCount(4)
    await fits()
    await page.reload()
    await expect(page.locator('#scenario')).toBeVisible()
    if (name === 'desktop') await shot('full', true)
    await page.getByRole('link', { name: 'Practice brief', exact: true }).click()
    await expect(page.locator('h1')).toContainText('callback')
    await fits()
    if (name === 'desktop') {
      const brief = await page.pdf({
        format: 'Letter',
        printBackground: true,
        margin: { top: '0.45in', bottom: '0.45in', left: '0.65in', right: '0.65in' },
      })
      expect(brief.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length).toBe(1)
    }
    await page.getByRole('link', { name: 'Try the demo' }).click()
    await expect(page.locator('#intake')).toBeVisible()
    await page.goto(new URL('./deck.html', import.meta.url).href)
    await expect(page.locator('section')).toHaveCount(5)
    await fits()
    if (name === 'desktop') {
      await shot('presentation')
      const deck = await page.pdf({ preferCSSPageSize: true, printBackground: true })
      expect(deck.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length).toBe(5)
    }
    for (const [from, to] of [
      ['opening', 'current'],
      ['current', 'walkthrough'],
      ['walkthrough', 'value'],
      ['value', 'decision'],
      ['decision', 'opening'],
    ]) {
      await page.locator('#' + from + ' a[href="#' + to + '"]').click()
      await expect(page.locator('#' + to)).toBeInViewport()
    }
    expect(bad).toEqual([])
    await page.close()
    console.log(
      name,
      width,
      'All callback branches, review, reset, zero external requests, calculator, FAQ, practice brief and deck passed.',
    )
  }
} finally {
  await browser.close()
}
