// Opt-in acceptance test. Real Electron/IPC/service/ACP/model/Chromium, no synthetic responses.
import { _electron, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, resolve, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { newOrg } from '../src/model.ts'
import { proofCompany } from './proof-company.mjs'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'

const capture = process.argv.includes('--screenshots')
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const checkout = process.env.RUNORGS_TEST_HERMES
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (
  !checkout ||
  !endpoint ||
  !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint) ||
  /cloud|@|\/\//i.test(model) ||
  !process.argv.includes('--approve-example-org')
)
  throw Error(
    'Set a test Hermes checkout and loopback Ollama URL, then explicitly allow one public read with --approve-example-org.',
  )
const root = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-proof-')))
const home = join(root, 'execution')
const out = resolve('qa', 'desktop-proof-' + randomUUID().slice(0, 8))
await mkdir(out, { recursive: true, mode: 0o700 })
console.log('Test evidence', out)
const env = { RUNORGS_HOME: home, RUNORGS_DATA: root, RUNORGS_HERMES_CHECKOUT: checkout }
for (const k of [
  'HOME',
  'PATH',
  'LANG',
  'SYSTEMROOT',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'TMPDIR',
  'TEMP',
  'TMP',
  'XDG_RUNTIME_DIR',
])
  if (process.env[k]) env[k] = process.env[k]
let app, page
const errors = []
const button = (name) => page.getByRole('button', { name, exact: true })
const runtime = (method, payload = {}) =>
  page.evaluate(([m, d]) => window.desktop.runtime(m, d), [method, payload])
const workspace = () => page.evaluate(() => window.desktop.load())
const snapshot = () => runtime('snapshot', { cursor: 0, session: '' })
async function launch() {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  page = await app.firstWindow()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(false)
  expect(await realpath(dirname(info.path))).toBe(root)
}
async function evidence(name, target = page) {
  if (capture && name !== 'error') {
    await page.mouse.move(1, 1)
    await page.locator('.ro-notice').waitFor({ state: 'hidden' })
    await page.evaluate(() => document.fonts.ready)
    const picture = await target.screenshot({ animations: 'disabled', caret: 'hide' })
    await sharp(picture)
      .webp({ lossless: true, effort: 5 })
      .toFile(join(out, name + '.webp'))
  }
  await page.screenshot({ path: join(out, name + '.png'), animations: 'disabled' })
}
const seen = new Map()
async function until(label, read) {
  const deadline = Date.now() + 215000
  while (Date.now() < deadline) {
    const state = await snapshot()
    for (const job of state.jobs) {
      if (seen.get(job.id) === job.status) continue
      seen.set(job.id, job.status)
      console.log(job.employeeId, job.status)
      if (['failed', 'cancelled'].includes(job.status)) throw Error(job.error || 'Unexpected failure')
    }
    const value = read(state)
    if (value) return value
    if (
      !state.jobs.some((j) => j.status === 'running' || j.status === 'queued') &&
      state.jobs.length &&
      state.jobs.every((j) => j.status === 'completed')
    )
      throw Error('Work ended without ' + label)
    await sleep(350)
  }
  throw Error('Waiting for ' + label + ' timed out.')
}
function sessions() {
  const db = new DatabaseSync(join(home, 'control.sqlite'), { readOnly: true })
  try {
    return db.prepare('SELECT employee,handle FROM session ORDER BY employee').all()
  } finally {
    db.close()
  }
}
const started = Date.now()
try {
  await launch()
  await button('Get started').waitFor()
  const probe = await runtime('discover')
  expect(probe.ready, probe.detail).toBe(true)
  expect(await runtime('configure', { provider: 'Ollama', model, endpoint })).toMatchObject({ ready: true, model })
  // Install an empty company through the normal workspace boundary. No prior tasks, replies, computers or approvals.
  const company = newOrg()
  const { org, requestText, approvedUrl, recipient } = proofCompany(company.id, capture)
  Object.assign(company, org, { demo: false, page: 'Chat', lastEmployeeId: 'ceo', chatId: randomUUID() })
  company.settings.execution = 'hermes'
  for (const e of company.employees) e.status = 'Idle'
  company.conversations = company.employees.map((e) => ({
    id: e.id === 'ceo' ? company.chatId : randomUUID(),
    members: [e.id],
    messages: [],
  }))
  await page.evaluate((w) => window.desktop.save(w), {
    ready: true,
    owner: { name: 'Local Owner', timezone: 'UTC' },
    orgs: [company],
    active: company.id,
    tabs: [company.id],
    prefs: { background: false, closeBehavior: 'Quit' },
    environment: {},
    providers: [],
  })
  await page.reload()
  await page.evaluate(() => {
    window.chatLeaks = 0
    new MutationObserver(() => {
      const chat = document.querySelector('.ro-messages')
      if (chat && /[{}]|"action"\s*:|```json/i.test(chat.textContent)) window.chatLeaks++
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill(requestText)
  await button('Send message').click()
  await expect(page.locator('.work-now')).toContainText('Thinking', { timeout: 45000 })
  await evidence('00-thinking')
  const research = await until('research review', (s) => s.reviews.find((a) => a.status === 'Pending'))
  expect(research).toMatchObject({ employeeId: 'analyst', data: { kind: 'research', body: approvedUrl } })
  const before = await snapshot()
  expect(before.jobs).toHaveLength(3)
  const ceo = before.jobs.find((j) => j.employeeId === 'ceo')
  expect(ceo).toMatchObject({ source: 'owner', status: 'completed' })
  expect(before.jobs.find((j) => j.employeeId === 'analyst')).toMatchObject({
    parentId: ceo.id,
    status: 'waiting',
  })
  expect(before.jobs.find((j) => j.employeeId === 'bd')).toMatchObject({
    parentId: ceo.id,
    status: 'blocked',
    depends: research.taskId,
  })
  expect(before.jobs.some((j) => j.artifact)).toBe(false)
  await expect.poll(async () => (await workspace()).orgs[0].approvals.length).toBe(1)
  await expect(button('Allow once')).toBeVisible()
  await expect(page.locator('.work-team')).toContainText('Waiting for Robin')
  await evidence('01-delegation')
  await button('Review request').click()
  await expect(page.getByRole('dialog')).toContainText(approvedUrl)
  await evidence('02-review', page.getByRole('dialog'))
  await page.keyboard.press('Escape')
  await button('Allow once').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  const file = await until('research artifact', (s) => s.jobs.find((j) => j.employeeId === 'analyst')?.artifact)
  expect(file.text.startsWith(approvedUrl)).toBe(true)
  await button('View Robin’s computer').click()
  const image = page.getByAltText('Chromium browser stream')
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0)
  await button('Take control').click()
  await expect(button('Return control')).toBeEnabled()
  await expect(page.getByLabel('Browser address')).toBeEnabled()
  await evidence('03-live')
  await button('Return control').click()
  await expect(button('Take control')).toBeEnabled()
  await expect(page.getByLabel('Browser address')).toBeDisabled()
  const draft = await until('pending draft', (s) => s.reviews.find((a) => a.status === 'Pending'))
  expect(draft).toMatchObject({ employeeId: 'bd', data: { recipient, kind: 'draft' } })
  const sentences = file.text
    .split('\n')
    .slice(2)
    .flatMap((line) => line.split(/[.!?]\s+/))
    .filter((s) => s.length > 24)
  expect(
    sentences.some((s) => draft.data.body.includes(s)),
    'Draft must quote actual source material',
  ).toBe(true)
  await button('Close computer').click()
  await expect(button('Review draft')).toBeVisible()
  await expect(page.locator('.work-file')).toContainText('Research source')
  await evidence('03-draft')
  await page.locator('.work-foot summary').click()
  await expect(page.locator('.work-foot ol')).toContainText('Public page saved to Files.')
  await evidence('03-timeline')
  await page.locator('.work-foot summary').click()
  await button('Task details').click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByText('Developer details')).toBeVisible()
  await expect(detail.locator('.ro-stream pre')).toHaveCount(0)
  await detail.getByText('Developer details').click()
  await expect(detail.locator('.ro-stream pre')).toContainText('delegate')
  await page.keyboard.press('Escape')
  await button('Review draft').click()
  expect(await page.evaluate(() => window.chatLeaks)).toBe(0)
  await expect(page.getByRole('dialog')).toContainText(recipient)
  await evidence('04-unsent', page.getByRole('dialog'))
  if (capture) {
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await button('Activity').click()
    await expect(page.getByRole('main')).toContainText('Public page saved to Files.')
    await evidence('05-activity')
    await button('Settings').click()
    await button('Execution').click()
    await expect(page.getByText('Local service connected')).toBeVisible()
    await expect(page.getByText('No scheduled responsibilities.')).toBeVisible()
    await evidence('06-execution', page.locator('.ro-settings'))
  }
  const original = sessions()
  expect(new Set(original.map((x) => x.handle)).size).toBe(3)
  const check = async () => {
    const w = await workspace()
    expect(w.orgs[0].id).toBe(company.id)
    expect(w.orgs[0].tasks).toHaveLength(3)
    expect(
      w.orgs[0].conversations.flatMap((c) => c.messages).filter((m) => m.id.startsWith('answer-')),
    ).toHaveLength(3)
    expect(w.orgs[0].files.find((f) => f.name === file.name).text).toBe(file.text)
    expect(w.orgs[0].approvals.find((a) => a.id === draft.id).status).toBe('Pending')
    expect(w.orgs[0].approvals.find((a) => a.id === research.id).status).toBe('Approved')
    expect(await runtime('health')).toMatchObject({ workers: 0, identities: 3, queued: 0, calls: 3 })
    expect((await snapshot()).jobs.find((j) => j.employeeId === 'bd').artifact).toBeUndefined()
  }
  await expect(async () => await check()).toPass({ timeout: 15000 })
  await app.close()
  app = undefined
  await launch()
  await button('Computers').waitFor()
  await check()
  await page.locator('.ro-person').filter({ hasText: 'Eleanor' }).locator('button').first().click()
  await expect(button('Review draft')).toBeVisible()
  await expect(page.locator('.ro-messages')).not.toContainText(/[{}]|"action"\s*:/)
  expect(sessions()).toEqual(original)
  expect(errors).toEqual([])
  const report = {
    model,
    version: probe.version,
    revision: probe.revision,
    elapsed: Date.now() - started,
    health: await runtime('health'),
    state: await snapshot(),
  }
  await writeFile(join(out, 'evidence.json'), JSON.stringify(report, null, 2), { mode: 0o600 })
  console.log(
    'PASS · desktop, CEO, research, live Chrome, owner control, source quotation, unsent draft and cold reopen',
    report.elapsed,
  )
} catch (e) {
  await evidence('error').catch(() => {})
  console.error(
    errors,
    (await snapshot().catch(() => ({ jobs: [] }))).jobs.map((j) => [j.employeeId, j.status, j.result, j.error]),
  )
  throw e
} finally {
  await app?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
