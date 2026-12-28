import { chromium } from '@playwright/test'
import fs from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.error(e)
})
page.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text().slice(0, 200))
})
fs.mkdirSync('qa', { recursive: true })
async function shot(name) {
  await page.waitForTimeout(450)
  await page.screenshot({ path: 'qa/' + name + '.png' })
}
const btn = (name) => page.getByRole('button', { name, exact: true })
try {
  await page.goto(process.env.VISUAL_URL || 'http://127.0.0.1:5186/')
  await btn('Get started').waitFor()
  await shot('welcome')
  await btn('Explore a demo workspace').click()
  await shot('explain')
  await btn('Enter demo workspace').click()
  await btn('View all 12').waitFor()
  await page.mouse.move(1, 1)
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [1920, 1080],
    [2560, 1600],
    [1024, 680],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('demo-' + width)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('tab', { name: 'StrideACI' }).click({ button: 'right' })
  await shot('context')
  await page.keyboard.press('Escape')
  await btn('Search and commands').click()
  await shot('palette')
  await page.keyboard.press('Escape')
  await btn('Settings').click()
  await btn('Appearance').click()
  await page.getByLabel('Theme', { exact: true }).selectOption('Light')
  await shot('preferences')
  await btn('Back').click()
  await shot('light')
  for (const name of [
    'Overview',
    'Approvals',
    'Inbox',
    'Activity',
    'View all 12',
    'Computers',
    'Files',
    'Knowledge',
    'More tools',
    'Integrations',
    'Vault',
    'Governance',
  ]) {
    await btn(name).click()
    await shot(name)
  }
  for (const name of ['StrideACI', 'Statkin', 'SRDreams', 'Uncle Liability Games'])
    await btn('Close ' + name).click()
  await shot('empty-tabs')
  const chooser = page.waitForEvent('filechooser')
  await btn('New company').click()
  await page.getByRole('menuitem', { name: 'Import workspace' }).click()
  await (
    await chooser
  ).setFiles({
    name: 'invalid.runorgs',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1,"workspace":{}}'),
  })
  await shot('import-error')
  if (errors.length) process.exitCode = 1
} finally {
  await browser.close()
}
