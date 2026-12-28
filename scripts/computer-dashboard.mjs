// Run scripts/workstations-hiring.mjs first. Every interaction runs against
// a disposable Electron profile, one real guest and synthetic operator data.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, writeFile, realpath, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron, expect } from '@playwright/test'
import { newOrg } from '../src/model.ts'
import { activeWindow, identifyDesktop, verifyStopped } from './computer-acceptance-observe.mjs'

const qa = 'qa/workstations'
const sarah = JSON.parse(await readFile(join(qa, 'hired-employee.json'), 'utf8'))
assert.equal(sarah.name, 'Sarah Patel')
assert.equal(sarah.profile.workstationProfile, 'automatic')
assert.equal(sarah.role, 'Marketing Specialist')
const office = newOrg('Northline Studio')
office.settings = { execution: 'hermes', employeeDesktop: true }
office.demo = false
office.page = 'Computers'
const person = (name, role, department, photo, responsibilities) => ({
  name,
  role,
  department,
  photo,
  status: 'Idle',
  id: randomUUID(),
  profile: { responsibilities, desktopMode: 'automatic', workstationProfile: 'automatic' },
})
office.employees = [
  sarah,
  person(
    'Jules Parker',
    'Software Engineer',
    'Product',
    'bot1:122',
    'Build TypeScript websites using Node.js and git.',
  ),
  person(
    'Sam Chen',
    'Data Assistant',
    'Operations',
    'bot1:212',
    'Validate CSV files with Python in an automated background workflow without a desktop.',
  ),
  person(
    'Erin Park',
    'Sales Lead',
    'Sales',
    'bot1:320',
    'Assemble proposals and presentations for sales reviews.',
  ),
]
office.conversations = office.employees.map((p) => ({ id: randomUUID(), members: [p.id], messages: [] }))
office.chatId = office.conversations[0].id
const ws = {
  ready: true,
  owner: { name: 'Studio Owner' },
  orgs: [office],
  active: office.id,
  tabs: [office.id],
  prefs: { closeBehavior: 'Quit', background: false },
  providers: [],
  environment: {},
}
const root = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-dash-')))
const env = { RUNORGS_DATA: root, RUNORGS_HOME: join(root, 'execution'), VITE_DEV_SERVER_URL: '' }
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
const orgId = office.id
let app,
  page,
  registered = false
const button = (name) => page.getByRole('button', { name, exact: true })
const rpc = (method, data = {}) =>
  page.evaluate(([method, data]) => window.desktop.runtime(method, data), [method, data])
const call = (op, data = {}) => rpc('computer', { orgId, employeeId: sarah.id, op, ...data })
const status = async () => (await call('status')).status
const frame = () => page.getByAltText('Live desktop for Sarah Patel', { exact: true })
const file = 'Campaign brief.txt'
const read = async () =>
  Buffer.from((await call('read', { path: 'Documents/' + file })).content, 'base64').toString()
const errors = []
async function launch() {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(24000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route(/^https?:\/\//, (route) => route.abort())
  await page.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), root)
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.setContentSize(1300, 900)
    w.center()
  })
}
async function capture(name) {
  await page.mouse.move(8, 8)
  await page.evaluate(() => document.fonts.ready)
  await sleep(300)
  await page.screenshot({ path: 'docs/media/workstation-' + name + '.png', scale: 'css', animations: 'disabled' })
  console.log('Captured', name)
}
async function waitFor(fn, timeout = 90000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const answer = await fn()
    if (answer) return answer
    await sleep(350)
  }
  throw Error('Timed out waiting for the selected test workstation.')
}
async function up() {
  const s = await waitFor(async () => {
    const current = await status()
    if (current.state === 'Error') throw Error(current.error || 'Desktop startup failed.')
    if (current.running) return current
  })
  await expect(frame()).toBeVisible({ timeout: 30000 })
  const guest = await identifyDesktop(s.container)
  console.log('Booted', s.plan.resolved.profile, s.plan.resolved.environment)
  return guest
}
async function show(guest, pattern) {
  await waitFor(async () => pattern.test(await activeWindow(guest).catch(() => '')), 35000)
  await sleep(1300)
  assert.match(await activeWindow(guest), pattern)
}
async function openApplication(name, guest, pattern) {
  await button('Open application').click()
  await page.getByRole('menuitem', { name, exact: true }).click()
  await show(guest, pattern)
  console.log('Opened', name)
}
async function closeDialog() {
  await button('Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
async function run() {
  await mkdir('docs/media', { recursive: true })
  await launch()
  await button('Get started').waitFor()
  await page.evaluate((data) => window.desktop.save(data), ws)
  await app.close()
  await launch()
  await expect(button('Configure computer for Sarah Patel')).toBeEnabled()
  registered = true
  const first = await status()
  assert.equal(first.state, 'Unprovisioned')
  assert.equal(first.plan.desired.profile, 'automatic')
  assert(first.plan.resolved, JSON.stringify(first.plan.blocked))
  console.log('Resolved plan', first.plan.resolved.profile, first.plan.resolved.environment)
  await page.getByLabel('Filter by department').selectOption('Marketing')
  await expect(page.locator('.wf-list [role="row"]')).toHaveCount(2)
  await page.getByLabel('Filter by department').selectOption('')
  await button('Configure computer for Sarah Patel').click()
  await button('Environment').click()
  await expect(page.locator('.ws-summary')).toContainText('computer')
  await button('Customize').click()
  await page.getByRole('spinbutton', { name: /Preferred CPU/ }).waitFor()
  await page.locator('.ro-desk-config>.stack').evaluate((el) => {
    el.scrollTop = 0
  })
  await capture('advanced')
  await closeDialog()
  await button('Open computer for Sarah Patel').click()
  await button('Start computer').click()
  const guest = await up()
  await waitFor(async () => {
    const s = await status()
    return s.memory && s.resources?.host
  })
  await capture('running')
  await button('Take control').click()
  await expect(button('Return control')).toBeEnabled()
  const state = await status()
  assert.equal(state.state, 'Owner controlling')
  assert(state.paused)
  await assert.rejects(call('take'))
  const inventory = (await call('apps')).apps
  for (const id of ['browser', 'writer', 'editor'])
    assert(
      inventory.some((a) => a.id === id && a.ready !== false && a.installed !== false),
      'Missing ' + id,
    )
  await button('Computer settings').click()
  await button('Applications').click()
  await page.getByText('LibreOffice Writer', { exact: true }).first().waitFor()
  await capture('applications')
  await button('Performance').click()
  await capture('resources')
  await button('Storage').click()
  const content =
    'Spring collection\n\nAudience: independent design studios\nChannel: subscriber newsletter\nGoal: qualified requests for samples\n\nReview before publishing.\n'
  await page
    .locator('.ro-desk-config input[type=file]')
    .setInputFiles({ name: file, mimeType: 'text/plain', buffer: Buffer.from(content) })
  await button('Confirm').click()
  await waitFor(async () => (await read().catch(() => '')) === content)
  await closeDialog()
  await openApplication('Firefox', guest, /Firefox/i)
  await openApplication('Writer', guest, /Writer/i)
  await button('Open computer file').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Documents', { exact: true }).first().click()
  await dialog.getByText(file, { exact: true }).click()
  await show(guest, /Campaign brief\.txt.*Mousepad/i)
  await frame().focus()
  await page.keyboard.press('Control+End')
  const note = 'Owner edit: add a sample request link.'
  await page.keyboard.type(note, { delay: 80 })
  await page.keyboard.press('Control+s')
  await waitFor(async () => (await read()).includes(note), 15000)
  const saved = await read()
  assert(saved.includes(content.trim()))
  await capture('takeover')
  await button('Return control').click()
  await expect(button('Take control')).toBeEnabled()
  assert.equal((await status()).paused, false)
  await button('List').click()
  await expect(page.getByRole('status', { name: 'Computer status for Sarah Patel' })).toHaveText(/Ready|Idle/)
  await capture('dashboard')
  await button('Open computer for Sarah Patel').click()
  await expect(frame()).toBeVisible()
  await button('Shut down computer').click()
  await button('Confirm').click()
  await waitFor(async () => {
    const current = await status()
    const issue = (await page.locator('.ro-desk-alert[role=alert]').allTextContents()).join(' ')
    if (issue || current.state === 'Error') throw Error(issue || current.error || 'Shutdown failed')
    return current.state === 'Stopped' && current.snapshots.some((p) => p.auto)
  })
  await expect(button('Start computer')).toBeEnabled()
  await verifyStopped([guest])
  await button('List').click()
  await expect(page.getByRole('status', { name: 'Computer status for Sarah Patel' })).toHaveText('Stopped')
  await capture('lifecycle')
  await button('Start computer for Sarah Patel').click()
  await waitFor(async () => {
    const s = await status()
    if (s.error) throw Error(s.error)
    return s.running || s.state !== 'Stopped'
  }, 10000)
  await button('Open computer for Sarah Patel').click()
  const restarted = await up()
  assert.equal(restarted.volume, guest.volume)
  assert.notEqual(restarted.id, guest.id)
  assert.equal(await read(), saved)
  const fleet = (await call('fleet')).fleet
  assert.equal(fleet.length, 4)
  assert.equal(fleet.filter((s) => s.running).length, 1)
  assert.equal((await rpc('health')).calls, 0)
  assert.deepEqual(errors, [])
  await writeFile(
    join(qa, 'dashboard.json'),
    JSON.stringify(
      {
        profile: first.plan.resolved.profile,
        environment: first.plan.resolved.environment,
        software: ['Firefox', 'Writer', 'Mousepad'],
        savedBytes: Buffer.byteLength(saved),
        afterRestart: true,
        control: true,
        observedCPU: state.cpu,
        observedMemoryBytes: state.memory,
      },
      null,
      2,
    ),
  )
  console.log(
    'PASS · Automatic marketing setup, four-person dashboard, three native applications, owner control, saved keyboard edits and persistent files after restart.',
  )
}
async function cleanup() {
  if (!registered) return
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), root)
  assert.equal((await page.evaluate(() => window.desktop.load())).orgs[0].id, orgId)
  const s = await status()
  assert.equal(s.employeeId, sarah.id)
  assert.match(s.container, /^runorgs-[0-9a-f]{32}$/)
  if (['Unprovisioned', 'Terminated'].includes(s.state)) return
  await call('forceStop')
  assert.equal((await call('terminate', { confirm: sarah.name })).status.state, 'Terminated')
}
try {
  await run()
} catch (e) {
  console.error(errors)
  await page?.screenshot({ path: join(qa, 'dashboard-error.png'), scale: 'css' }).catch(() => {})
  throw e
} finally {
  let clean = false
  try {
    await cleanup()
    clean = true
  } finally {
    await app?.close()
    if (clean) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
    else console.error('Test home preserved for recovery:', root)
  }
}
