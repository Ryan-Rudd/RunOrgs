// Development build only. Isolated workspace, no provider configuration,
// no model requests, no background execution and no host control.
import { _electron, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { newOrg } from '../src/model.ts'

const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-adapt-')))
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
])
  if (process.env[key]) env[key] = process.env[key]

const output = 'docs/implementation/runtime'
const org = newOrg('North Wharf Studio')
org.demo = false
org.timezone = 'UTC'
org.settings = { execution: 'hermes', spendingEnabled: false, workerLimit: 1 }
org.departments = [{ id: randomUUID(), name: 'Planning', data: { runtime: 'auto' } }]
const id = randomUUID()
org.employees = [
  {
    id,
    name: 'Casey Hill',
    role: 'Operations analyst',
    status: 'Idle',
    schedule: 'On demand',
    department: 'Planning',
    permissions: { delegate: false, browse: false, communication: false, files: false, computer: false },
    profile: { responsibilities: 'Prepare internal planning notes.' },
  },
]
org.chatId = randomUUID()
org.conversations = [{ id: org.chatId, members: [id], messages: [] }]
org.lastEmployeeId = id
const workspace = {
  ready: true,
  owner: { name: 'Studio Owner', timezone: 'UTC' },
  orgs: [org],
  active: org.id,
  tabs: [org.id],
  prefs: { closeBehavior: 'Quit', background: false, theme: 'Light' },
  environment: {},
  providers: [],
}
let app
const errors = []
const launch = async () => {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  const p = await app.firstWindow({ timeout: 45000 })
  p.setDefaultTimeout(10000)
  p.on('pageerror', (error) => errors.push(error.name))
  await p.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer network access')
    return route.abort()
  })
  await p.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await p.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(false)
  expect(await realpath(dirname(info.path))).toBe(profile)
  return p
}
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const openProfile = async (p) => {
  await btn(p, 'View Casey Hill profile').click()
  const pane = p.getByRole('dialog')
  await btn(pane, 'Settings').click()
  await btn(pane, 'Intelligence').click()
  await expect(pane.getByText(/RunOrgs Local is unavailable/)).toBeVisible()
  return pane
}
const rpc = (p, method) => p.evaluate((name) => window.desktop.runtime(name, {}), method)
const snapshot = async (p, name) => {
  await expect(p.locator('.ro-notice')).toHaveCount(0, { timeout: 10000 })
  await p.mouse.move(0, 0)
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: join(output, name + '.png'), animations: 'disabled', scale: 'css' })
}
try {
  await mkdir(output, { recursive: true })
  let page = await launch()
  await btn(page, 'Get started').waitFor()
  await page.evaluate((w) => window.desktop.save(w), workspace)
  await page.reload()
  await expect.poll(() => rpc(page, 'health'), { timeout: 25000 }).toMatchObject({ identities: 1, calls: 0 })
  const catalog = await rpc(page, 'adapters')
  expect(catalog.adapters.map((a) => [a.id, a.ready])).toEqual([
    ['hermes', false],
    ['local', false],
  ])
  const pane = await openProfile(page)
  const field = pane.getByRole('combobox', { name: 'Employee runtime' })
  await expect(field.locator('option:checked')).toHaveText('Inherit · Automatic · Department')
  await snapshot(page, 'inheritance')
  await field.selectOption('local')
  await pane.getByText('Specialized work and privacy', { exact: true }).click()
  await pane.getByRole('combobox', { name: 'Execution quality' }).selectOption('thorough')
  await pane.getByLabel('Require RunOrgs Local for model inference').check()
  await btn(pane, 'Save changes').click()
  await expect
    .poll(async () => await page.evaluate(async () => (await window.desktop.load()).orgs[0].employees[0].profile))
    .toMatchObject({
      runtime: 'local',
      runtimeQuality: 'thorough',
      runtimePrivate: true,
    })
  await app.close()
  app = undefined
  page = await launch()
  const restored = await openProfile(page)
  await expect(restored.getByRole('combobox', { name: 'Employee runtime' })).toHaveValue('local')
  await restored.getByText('Specialized work and privacy', { exact: true }).click()
  await expect(restored.getByRole('combobox', { name: 'Execution quality' })).toHaveValue('thorough')
  await expect(restored.getByLabel('Require RunOrgs Local for model inference')).toBeChecked()
  await restored
    .getByRole('combobox', { name: 'Execution quality' })
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await snapshot(page, 'privacy')
  await page.keyboard.press('Escape')
  await btn(page, 'Conversation options').click()
  await page.getByRole('menuitem', { name: 'Assign task', exact: true }).click()
  await page.getByText('Runtime · Inherit employee settings', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Assignment runtime' }).locator('option:checked')).toHaveText(
    'Inherit · RunOrgs Local · Employee',
  )
  expect(await rpc(page, 'health')).toMatchObject({ workers: 0, calls: 0, queued: 0 })
  expect(errors).toEqual([])
  console.log('Electron inheritance, privacy, restart and assignment controls passed. Zero model calls.')
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
