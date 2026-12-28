import { _electron, expect } from '@playwright/test'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const profile = mkdtempSync(join(tmpdir(), 'runorgs-ui-'))
mkdirSync('qa', { recursive: true })
let app
const errors = []
const launch = async () => {
  app = await _electron.launch({
    args: ['.'],
    env: { ...process.env, RUNORGS_DATA: profile, VITE_DEV_SERVER_URL: '' },
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (error) => {
    errors.push(error)
    console.error(error)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  return page
}
const b = (p, name) => p.getByRole('button', { name, exact: true })
try {
  let p = await launch()
  await b(p, 'Get started').waitFor()
  await p.screenshot({ path: 'qa/native-startup.png' })
  await b(p, 'Explore a demo workspace').click()
  await b(p, 'Enter demo workspace').click()
  await b(p, 'View all 12').waitFor()
  await p.mouse.move(0, 0)
  await p.waitForTimeout(600)
  await p.screenshot({ path: 'qa/native-workspace.png' })
  const win = app.waitForEvent('window', { timeout: 8000 })
  await b(p, 'Open separately').click()
  const pc = await win
  await b(pc, 'Take control').click()
  await expect(b(p, 'Return control')).toBeVisible()
  await b(p, 'Return control').click()
  await expect(b(pc, 'Take control')).toBeVisible()
  await pc.close()
  await p.getByPlaceholder('Message Eleanor…').fill('Preserve my draft')
  await p.getByRole('tab', { name: 'Statkin' }).click()
  await p.waitForTimeout(400)
  await expect(p.getByText(/Changes haven/)).toHaveCount(0)
  await app.close()
  p = await launch()
  await expect(p.getByRole('tab', { name: 'Statkin' })).toHaveAttribute('aria-selected', 'true')
  await p.getByRole('tab', { name: 'StrideACI' }).click()
  await expect(p.getByPlaceholder('Message Eleanor…')).toHaveValue('Preserve my draft')
  await b(p, 'Settings').click()
  await b(p, 'Appearance').click()
  await p.getByLabel('Theme', { exact: true }).selectOption('Light')
  await b(p, 'Back').click()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await p.waitForTimeout(350)
  await p.screenshot({ path: 'qa/native-light.png' })
  await expect(p.getByText(/Changes haven/)).toHaveCount(0)
  expect(errors).toHaveLength(0)
  console.log('Electron demo, shared control, restart, draft and theme passed.')
} finally {
  await app?.close()
  rmSync(profile, { recursive: true, force: true })
}
