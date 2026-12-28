// Opt-in Electron QA. All writes go to a disposable profile, generated evidence,
// and one synthetic employee JSON for the separate computer dashboard exercise.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { _electron, expect } from '@playwright/test'
import { newOrg } from '../src/model.ts'

const org = newOrg('Northline Studio')
org.settings = { execution: 'hermes', employeeDesktop: true }
org.demo = false
org.page = 'Employees'
const workspace = {
  ready: true,
  owner: { name: 'Studio Owner' },
  orgs: [org],
  active: org.id,
  tabs: [org.id],
  prefs: { background: false, closeBehavior: 'Quit' },
  providers: [],
  environment: {},
}
const qa = 'qa/workstations'
const explicit = process.argv.includes('--requirements')
await mkdir(qa, { recursive: true })
await mkdir('docs/media', { recursive: true })
const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-hire-')))
const env = { RUNORGS_DATA: profile, RUNORGS_HOME: join(profile, 'execution'), VITE_DEV_SERVER_URL: '' }
for (const key of [
  'PATH',
  'HOME',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'SystemRoot',
  'SHELL',
  'LANG',
  'LC_ALL',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'XDG_RUNTIME_DIR',
  'TMPDIR',
  'TEMP',
  'TMP',
]) {
  if (process.env[key]) env[key] = process.env[key]
}
const errors = []
let app, page
const button = (name) => page.getByRole('button', { name, exact: true })
const field = (name) => page.getByLabel(name, { exact: true })
const rpc = (method, data = {}) => page.evaluate(([m, d]) => window.desktop.runtime(m, d), [method, data])
const saved = async () => page.evaluate(async () => (await window.desktop.load()).orgs[0])
async function launch() {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(16000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected web request.')
    return route.abort()
  })
  await page.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(info.packaged, false)
  assert.equal(await realpath(dirname(info.path)), profile)
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.setContentSize(1350, 1060)
    w.center()
  })
}
async function capture(name) {
  await page.mouse.move(10, 10)
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('.pe-form > .stack')).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'docs/media/workstation-' + name + '.png', animations: 'disabled', scale: 'css' })
}
async function prepare() {
  await page.locator('button.primary').filter({ hasText: 'Appoint employee' }).first().click()
  await field('What should this employee accomplish?').fill(
    'Hire a marketing specialist to research audiences, write campaign briefs, prepare presentations and review weekly results in spreadsheets.',
  )
  await button('Prepare role').click()
  await field('Name').fill('Sarah Patel')
  await expect(field('Computer profile')).toHaveValue('automatic')
  await expect(page.locator('.ws-summary')).toContainText(/(?:Balanced|Powerful|Fast) computer/, {
    timeout: 30000,
  })
  await expect(page.locator('.ws-summary')).not.toContainText('Preview')
}
try {
  await launch()
  await button('Get started').waitFor()
  await page.evaluate((w) => window.desktop.save(w), workspace)
  await app.close()
  await launch()
  await expect.poll(() => rpc('health'), { timeout: 30000 }).toMatchObject({ calls: 0 })
  const host = await rpc('workstationHost', { orgId: org.id })
  assert(host.cpu > 0 && host.memory > 0)
  console.log('Host', host.arch, host.cpu + ' CPU', host.memory + ' MiB', Object.keys(host.imageDigests))
  await prepare()
  await page.locator('.ro-dialog').evaluate((el) => {
    el.scrollTop = 0
  })
  await capture('hiring')
  await button('View configuration').click()
  await expect(page.locator('.ws-readout')).toContainText('verified locally')
  await page.locator('.ro-dialog').evaluate((el) => {
    el.scrollTop = 0
    const footer = el.querySelector('.dialog-actions').getBoundingClientRect()
    const summary = el.querySelector('.ws-summary').getBoundingClientRect()
    const name = el.querySelector('.pe-name').getBoundingClientRect()
    const need = summary.bottom + 14 - footer.top
    if (need > 0) el.scrollTop = Math.max(need, name.top - el.getBoundingClientRect().top - 14)
  })
  await expect(page.locator('.ws-readout')).toBeInViewport({ ratio: 0.98 })
  await capture('recommendation')
  await button('Hide configuration').click()
  await button('Customize').click()
  await expect(field('Computer profile')).toHaveValue('custom')
  await field('Preferred CPU').fill('32')
  await expect(page.getByRole('alert')).toContainText('Correct the highlighted')
  await page.getByRole('spinbutton', { name: /^Preferred CPU/ }).fill('1')
  await page.locator('.ws-fields summary').filter({ hasText: 'Company templates' }).click()
  await field('New template name').fill('Marketing workstation')
  await button('Save template').click()
  await expect(page.locator('.ws-fields')).toContainText('v1 saved')
  await field('Computer profile').selectOption('fast')
  await button('Apply template').click()
  await expect(field('Computer profile')).toHaveValue('custom')
  await expect(field('Preferred CPU')).toHaveValue('1')
  await field('Computer profile').selectOption('automatic')
  if (explicit) {
    const needs = page.locator('.ws-fields summary').filter({ hasText: 'Software and access requirements' })
    await needs.click()
    await field('Required software').fill('Microsoft Excel')
    await expect(page.locator('.ws-summary')).toContainText('Setup needs review')
    await field('Required software').fill('Image Tools, LibreOffice Calc')
    await field('Required integrations').fill('CRM')
    await field('File formats').fill('PDF, XLSX')
    await field('Required websites').fill('https://example.org/private')
    await expect(page.getByRole('alert')).toContainText('public hostnames')
    await field('Required websites').fill('example.org')
    await expect(page.locator('.ws-summary')).toContainText('Balanced computer')
    await needs.click()
  }
  await page.getByRole('dialog').getByRole('button', { name: 'Appoint employee', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(async () => (await saved()).employees.length).toBe(1)
  await app.close()
  await launch()
  await expect.poll(() => rpc('health'), { timeout: 30000 }).toMatchObject({ identities: 1, calls: 0 })
  const company = await saved()
  const [employee] = company.employees
  assert.equal(employee.name, 'Sarah Patel')
  assert.equal(employee.profile.workstationProfile, 'automatic')
  assert.equal(employee.profile.workstationCpu, undefined)
  assert.equal(company.settings.workstationTemplates.length, 1)
  if (explicit) {
    assert.deepEqual(employee.profile.requiredWebsites, ['example.org'])
    assert.deepEqual(employee.profile.requiredSoftware, ['Image Tools', 'LibreOffice Calc'])
  }
  const status = async () =>
    (await rpc('computer', { orgId: company.id, employeeId: employee.id, op: 'status' })).status
  const actual = await status()
  assert.equal(actual.running, false)
  assert.equal(actual.state, 'Unprovisioned')
  assert.equal(actual.plan.resolved.profile, 'balanced')
  if (explicit) {
    assert(actual.plan.requirements.requiredApps.includes('image-tools'))
    assert(actual.plan.requirements.requiredApps.includes('calc'))
    assert(actual.plan.resolved.apps.includes('image-tools'))
    assert(actual.plan.requirements.formats.includes('xlsx'))
    assert(actual.plan.requirements.integrations.includes('CRM'))
    assert(actual.plan.requirements.network.includes('Public HTTPS'))
  } else {
    assert(actual.plan.resolved.apps.includes('browser'))
    assert(actual.plan.resolved.apps.includes('impress'))
  }
  console.log('Service plan after restart', actual.plan.resolved.profile, actual.plan.resolved.apps, actual.state)
  await page.locator('button.pe-cell').filter({ hasText: 'Sarah Patel' }).first().click()
  await page.locator('.pe-side').getByRole('button', { name: 'Tools', exact: true }).click()
  await expect(field('Computer profile')).toHaveValue('automatic')
  await field('Computer profile').selectOption('fast')
  await button('Save changes').click()
  await expect.poll(async () => (await saved()).employees[0].profile.workstationProfile).toBe('fast')
  await expect.poll(async () => (await status()).pending).toBeTruthy()
  const unchanged = await status()
  assert.equal(unchanged.plan.resolved.profile, 'balanced')
  assert.equal(unchanged.running, false)
  assert.equal(unchanged.revision, actual.revision)
  console.log('Employee preferences persisted separately. Applying a worker change remains an owner action.')
  assert.equal(company.tasks.length, 0)
  // Runtime sync may have created an offline directory entry already.
  // The authoritative service state above verifies no provisioning occurred.
  assert(company.computers.length <= 1)
  for (const entry of company.computers) {
    assert.equal(entry.id, 'live-' + employee.id)
    assert.equal(entry.status, 'Offline')
    assert.equal(entry.started, undefined)
  }
  assert.equal(company.conversations[0].messages.length, 0)
  assert.equal((await rpc('health')).calls, 0)
  assert.deepEqual(errors, [])
  await writeFile(
    join(qa, explicit ? 'hired-requirements.json' : 'hired-employee.json'),
    JSON.stringify(employee, null, 2) + '\n',
  )
  console.log(
    'PASS · Host discovery, Automatic, reviewed plan, custom validation, versioned template, appointment and persistence after restart. Verified service software requirements and staged preferences. No employee work dispatched.',
  )
} catch (error) {
  if (page && !page.isClosed()) {
    await page.screenshot({ path: join(qa, 'hiring-error.png'), scale: 'css' }).catch(() => {})
    console.error(
      await page
        .locator('.ws-fields')
        .first()
        .textContent({ timeout: 1000 })
        .catch(() => ''),
      errors,
    )
  }
  throw error
} finally {
  try {
    await app?.close()
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
  }
}
