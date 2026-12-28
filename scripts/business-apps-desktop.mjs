// The current Electron build and an isolated, disposable owner workspace. No models or outbound requests.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { _electron, expect } from '@playwright/test'
import { newOrg } from '../src/model.ts'

const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-apps-')))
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
async function start() {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(8000)
  page.on('pageerror', (err) => errors.push(err.message))
  await page.waitForFunction(() => typeof window.desktop?.info === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), profile)
}
const content = () => page.locator('section.ba')
const dialog = () => page.getByRole('dialog')
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const click = async (name) => button(name).click()
const settings = () => content().getByRole('button', { name: 'Settings', exact: true }).click()
const state = async () => page.evaluate(async () => (await window.desktop.load()).orgs[0].apps?.items[0])
async function save() {
  await dialog().getByRole('button', { name: 'Add record' }).click()
  await expect(dialog()).toHaveCount(0)
}
async function download(name, path) {
  await app.evaluate(
    ({ session }, path) => session.defaultSession.once('will-download', (_event, item) => item.setSavePath(path)),
    path,
  )
  await click(name)
  await expect.poll(async () => !!(await readFile(path, 'utf8').catch(() => ''))).toBe(true)
  return readFile(path, 'utf8')
}
try {
  await start()
  const org = newOrg('QA Builder')
  org.page = 'Business'
  org.industry = 'Construction'
  org.settings = { execution: 'demo', businessView: 'apps' }
  org.employees = [{ id: 'reviewer', name: 'QA Reviewer', role: 'Manager', status: 'Idle' }]
  const workspace = {
    ready: true,
    owner: { name: 'QA owner' },
    orgs: [org],
    active: org.id,
    tabs: [org.id],
    prefs: { background: false, closeBehavior: 'Quit' },
    providers: [],
    environment: {},
  }
  await button('Get started').waitFor()
  await page.evaluate((w) => window.desktop.save(w), workspace)
  await app.close()
  await start()
  await page
    .getByLabel('Describe your app')
    .fill('Create a system to track our customers, quotes, jobs, invoices and follow-ups.')
  await click('Preview app')
  await expect(content()).toContainText('8 forms')
  await click('Test and activate')
  await click('New record')
  await dialog()
    .getByLabel(/Customer name/)
    .fill('Juniper Studio')
  await save()
  await click(/^Quotes /)
  await click('New record')
  await dialog()
    .getByLabel(/Quote number/)
    .fill('Q-001')
  await dialog()
    .getByLabel(/^Customer/)
    .selectOption({ label: 'Juniper Studio' })
  await dialog()
    .getByLabel(/^Status/)
    .selectOption('Sent')
  await dialog().getByLabel('Unit price').fill('42.50')
  await dialog().getByLabel('Quantity').fill('3')
  await save()
  await expect(content()).toContainText('127.50')
  await click(/^Jobs /)
  await click('New record')
  await dialog().getByLabel(/^Job/).fill('Shop retrofit')
  await dialog()
    .getByLabel(/^Customer/)
    .selectOption({ label: 'Juniper Studio' })
  await dialog()
    .getByLabel(/^Quote/)
    .selectOption({ label: 'Q-001' })
  await save()
  await click(/^Invoices /)
  await click('New record')
  await dialog()
    .getByLabel(/Invoice number/)
    .fill('INV-1')
  await dialog()
    .getByLabel(/^Customer/)
    .selectOption({ label: 'Juniper Studio' })
  await dialog().getByLabel(/^Job/).selectOption({ label: 'Shop retrofit' })
  await dialog().getByLabel('Amount').fill('127.50')
  await save()
  assert.match(await download('Export all', join(profile, 'invoices.csv')), /INV-1/)
  await click(/^Follow-ups /)
  await page.getByLabel('Search Follow-ups').fill('no-such-record')
  await expect(content()).toContainText('No matching records')
  await page.getByLabel('Search Follow-ups').fill('Juniper')
  await page.getByLabel('Filter status').selectOption('Done')
  await expect(content()).toContainText('No matching records')
  await page.getByLabel('Filter status').selectOption('Open')
  await page.getByLabel('Layout').selectOption('calendar')
  await expect(content()).toContainText('Check quote Q-001')
  await settings()
  await dialog().getByLabel('Access for QA Reviewer').selectOption('review')
  await expect.poll(async () => (await state()).permissions[0]?.access).toBe('review')
  await app.close()
  await start()
  await expect(content()).toContainText('Juniper Studio')
  const snapshot = await state()
  assert.deepEqual(
    snapshot.tables.map((t) => t.rows.length),
    [1, 0, 1, 1, 1, 1, 0, 0],
  )
  assert.equal(snapshot.permissions[0].access, 'review')
  await settings()
  const backup = join(profile, 'backup.json')
  const actual = JSON.parse(await download('Download backup', backup))
  assert.equal(actual.snapshot.organizationId, org.id)
  await click('Done')
  await click('Fields')
  await dialog().getByLabel('Label', { exact: true }).fill('Territory')
  await click('Preview change')
  await click('Apply changes')
  await expect(content()).toContainText('Territory')
  await click('Juniper Studio')
  await dialog().getByLabel('Territory').fill('East')
  await click('Save changes')
  await expect(content()).toContainText('East')
  await settings()
  await dialog().locator('input[type=file]').setInputFiles(backup)
  await click('Restore version')
  await expect(content()).not.toContainText('Territory')
  await expect.poll(async () => (await state()).schemaVersion).toBe(3)
  assert.deepEqual((await state()).permissions, [])
  assert.equal((await state()).tables[0].rows[0].values.name, 'Juniper Studio')
  assert.deepEqual(errors, [])
  console.log(
    'PASS · Electron generated and tested 8 forms, linked customer → quote → job → invoice, calculated total, automatic follow-up, search and status filters, role grant, cold restart, CSV and JSON downloads, schema preview, record edit and backup restore with cleared access.',
  )
} finally {
  try {
    await app?.close()
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
  }
}
