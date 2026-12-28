// Opt-in native acceptance. All assignments, employee outputs and file writes
// must pass through the same RunOrgs application used by an owner.
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron, expect } from '@playwright/test'
import { acceptanceCompany, approvedUrl, requestText } from './computer-acceptance-company.mjs'
import {
  activeWindow,
  digest,
  guestScreen,
  identifyDesktop,
  inspectDocument,
  officePreferences,
  readerDifference,
  verifyStopped,
} from './computer-acceptance-observe.mjs'

const endpoint = process.env.RUNORGS_TEST_OLLAMA
const checkout = process.env.RUNORGS_TEST_HERMES
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (
  !checkout ||
  !endpoint ||
  !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint) ||
  /cloud|@|\/\//i.test(model) ||
  !process.argv.includes('--approve-example-org')
) {
  throw Error(
    'Set RUNORGS_TEST_HERMES, a loopback RUNORGS_TEST_OLLAMA, and --approve-example-org for one anonymous public read.',
  )
}

const workspace = acceptanceCompany()
const org = workspace.orgs[0]
const orgId = org.id
const name = (id) => org.employees.find((person) => person.id === id).name
const workers = ['james', 'sofia']
const root = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-pc-')))
const out = resolve('qa', 'computer-acceptance-' + orgId.slice(0, 8))
await mkdir(out, { mode: 0o700, recursive: true })
console.log('Private test evidence', out)
const env = { RUNORGS_DATA: root, RUNORGS_HOME: join(root, 'execution'), RUNORGS_HERMES_CHECKOUT: checkout }
for (const key of [
  'PATH',
  'HOME',
  'LANG',
  'LC_ALL',
  'USERPROFILE',
  'SystemRoot',
  'LOCALAPPDATA',
  'APPDATA',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'XDG_RUNTIME_DIR',
  'TMPDIR',
  'TEMP',
  'TMP',
]) {
  if (process.env[key]) env[key] = process.env[key]
}

const started = Date.now()
const evidence = { model, orgId, started, events: [], screens: [], errors: [], passed: false }
const event = (detail, data = {}) => {
  console.log(detail)
  evidence.events.push({ ms: Date.now() - started, detail, ...data })
}
let app,
  page,
  initialized = false
const button = (text) => page.getByRole('button', { name: text, exact: true })
const runtime = (method, message = {}) =>
  page.evaluate(([method, message]) => window.desktop.runtime(method, message), [method, message])
const snapshot = () => runtime('snapshot', { cursor: 0, session: '' })
const computer = (employeeId, op, data = {}) => runtime('computer', { orgId, employeeId, op, ...data })
const status = async (id) => (await computer(id, 'status')).status
const drive = (actor, request) => runtime('drive', { orgId, request, actor })
const viewer = (id) => page.getByAltText('Live desktop for ' + name(id), { exact: true })
const read = async (id, path, kind) => inspectDocument(page, (await computer(id, 'read', { path })).content, kind)
const workspaceState = () => page.evaluate(() => window.desktop.load())
const changes = new Map()
const card = (id) => page.getByRole('status', { name: 'Computer status for ' + name(id), exact: true })
const uiStatus = () => page.getByRole('status', { name: 'Computer status', exact: true })

function approvedSource(taskId) {
  const db = new DatabaseSync(join(env.RUNORGS_HOME, 'control.sqlite'), { readOnly: true })
  try {
    const row = db.prepare('SELECT value FROM metadata WHERE key=?').get('page:' + taskId)
    if (!row) return
    const record = JSON.parse(row.value)
    assert.equal(record.url, approvedUrl)
    assert.ok(record.source?.trim())
    evidence.source = { url: record.url, sha256: digest(record.source) }
    return record.source
  } finally {
    db.close()
  }
}
async function waitFor(label, read, timeout = 200_000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const result = await read()
    if (result) return result
    await sleep(200)
  }
  throw Error('Timed out waiting for ' + label)
}
async function progress() {
  const state = await snapshot()
  for (const job of state.jobs) {
    assert.equal(job.orgId, orgId)
    const stage = job.desktop?.stage
    const phase = [job.employeeId, job.status, stage].join(' ')
    if (changes.get(job.id) !== phase) {
      event(phase, { taskId: job.id, attempt: job.attempt })
      changes.set(job.id, phase)
    }
    if (['failed', 'cancelled'].includes(job.status)) throw Error(job.error || phase)
  }
  return state
}
async function review(kind) {
  return waitFor('pending ' + kind, async () => {
    const state = await progress()
    const next = state.reviews.find((item) => item.status === 'Pending')
    if (next) {
      assert.equal(next.employeeId, 'james')
      assert.equal(next.data.kind, kind)
      return next
    }
    if (state.jobs.length && state.jobs.every((job) => job.status === 'completed'))
      throw Error('Expected ' + kind + ' proposal')
  })
}
async function approve(review) {
  await runtime('decision', { orgId, id: review.id, version: review.data.version, action: 'approve' })
  event('Owner approved ' + review.data.kind)
}
async function launch() {
  const executablePath = process.env.RUNORGS_TEST_APP
  app = await _electron.launch({
    executablePath,
    args: executablePath ? ['--user-data-dir=' + root, '--use-mock-keychain'] : ['.'],
    env,
    timeout: 60_000,
  })
  page = await app.firstWindow({ timeout: 45_000 })
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => evidence.errors.push(error.message))
  await page.route(/^https?:\/\//, (request) => request.abort())
  await page.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), root)
  await page.evaluate(() => document.fonts.ready)
}
async function capture(label) {
  const file = label + '.png'
  const bytes = await page.screenshot({ path: join(out, file), animations: 'disabled', timeout: 10_000 })
  evidence.screens.push({ ms: Date.now() - started, file, sha256: digest(bytes) })
  event('Captured ' + label)
}
async function reviewScreen(label, expected) {
  await button('Review request').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(expected)
  await capture(label)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
}
async function focus(id) {
  const stream = viewer(id)
  if (await stream.isVisible()) return
  if (await button('Switch computer').isVisible()) {
    await button('Switch computer').click()
    await page.getByRole('menuitem', { name: name(id), exact: true }).click()
  } else {
    await button('Computers').click()
    await button('Open computer for ' + name(id)).click()
  }
  await uiStatus().waitFor()
  await expect(button('Switch computer')).toContainText(name(id))
}

async function waitForWindow(id, desktop, expected) {
  const title = await waitFor(
    expected.source,
    async () => {
      await progress()
      const value = await activeWindow(desktop).catch(() => '')
      return expected.test(value) && value
    },
    80_000,
  )
  await expect(viewer(id)).toBeVisible()
  await expect.poll(() => viewer(id).evaluate((img) => img.naturalWidth)).toBeGreaterThan(400)
  await sleep(1000)
  if (/Firefox/i.test(title)) {
    const guest = await guestScreen(desktop)
    const file = '03-reader-guest.png'
    await writeFile(join(out, file), guest, { mode: 0o600 })
    evidence.screens.push({ ms: Date.now() - started, file, sha256: digest(guest) })
    await waitFor(
      'viewer to display the approved reader',
      async () => {
        const frame = await viewer(id).evaluate(async (img) => {
          await img.decode()
          return img.currentSrc.split(',')[1]
        })
        const difference = await readerDifference(guest, Buffer.from(frame, 'base64'))
        evidence.readerDifference = difference
        return difference < 3
      },
      15_000,
    )
    assert.match(await activeWindow(desktop), expected)
  }
  event(id + ' opened ' + title)
}
async function running(id) {
  const state = await waitFor(
    id + ' boot',
    async () => {
      await progress()
      const s = await status(id)
      if (s.state === 'Error') throw Error(s.error || 'Desktop failed to start')
      return s.running && !['Provisioning', 'Starting', 'Restoring'].includes(s.state) && s
    },
    120_000,
  )
  const desktop = await identifyDesktop(state.container)
  event(id + ' has a running guest', { ...desktop })
  return desktop
}
async function shutDown(id) {
  await focus(id)
  await button('Shut down computer').click()
  await button('Confirm').click()
  const stopped = await waitFor(
    id + ' shutdown',
    async () => {
      const s = await status(id)
      return s.state === 'Stopped' && !s.running && s
    },
    80_000,
  )
  assert.equal(stopped.cpu, 0)
  assert.equal(stopped.memory, 0)
  await expect(uiStatus()).toHaveText('Stopped', { timeout: 15_000 })
  event(id + ' stopped', { cpu: stopped.cpu, memory: stopped.memory })
}

async function typeReference(marker) {
  const frame = viewer('james')
  await button('Take control').click()
  await expect(button('Return control')).toBeEnabled()
  assert.equal((await status('james')).state, 'Owner controlling')
  await frame.focus()
  // The owner edits A3 using real keyboard input. No file API or guest-shell
  // command is permitted to insert the reference or save the document.
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.type(marker, { delay: 90 })
  await page.keyboard.press('Enter')
  await page.keyboard.press('Control+s')
  await sleep(950)
  await capture('05-owner-edit')
  await button('Return control').click()
  await expect(button('Take control')).toBeEnabled()
  event('Owner returned control', { cell: 'A3', marker })
}

async function run() {
  await launch()
  await button('Get started').waitFor()
  const probe = await runtime('discover')
  assert.equal(probe.ready, true, probe.detail)
  evidence.hermes = { version: probe.version, revision: probe.revision }
  assert.equal((await runtime('configure', { provider: 'Ollama', model, endpoint })).ready, true)
  const resumePage = process.argv.includes('--resume-example')
  const privateFlow = resumePage || process.argv.includes('--private-handoff')
  if (privateFlow) {
    org.employees[1].profile.desktopPreset = 'micro'
    org.chatId = org.conversations[1].id
    org.lastEmployeeId = 'james'
    org.employees[1].profile.responsibilities =
      'Help the owner open a page for private sign-in. After the owner returns control, acknowledge their return in plain text.'
  }
  await page.evaluate((data) => window.desktop.save(data), workspace)
  await page.reload()
  const message = page.getByRole('textbox', { name: 'Message', exact: true })
  if (privateFlow) {
    initialized = true
    assert.equal((await status('james')).network.company, undefined)
    await message.fill(
      resumePage
        ? 'Open https://example.org/ on your computer for my private sign-in test. After I return control, read the open page and tell me its heading.'
        : 'Open https://example.org/ on your computer for my private sign-in test. After I return control, acknowledge in plain text. Do not read the page.',
    )
    await button('Send message').click()
    const proposal = await review('desktopResearch')
    assert.equal(proposal.data.body, 'https://example.org/')
    assert.equal(proposal.data.signIn, true)
    await button('Allow once').click()
    const current = async () => (await progress()).jobs.find((j) => j.id === proposal.taskId)
    await waitFor('private handoff', async () => (await current()).desktop?.stage === 'signin')
    await waitFor('private control', async () => (await status('james')).private, 15000)
    await page.getByLabel('Website password', { exact: true }).waitFor({ timeout: 10000 })
    const desktop = await identifyDesktop((await status('james')).container)
    await waitFor(
      'Firefox Example Domain title',
      async () => /Example Domain/i.test(await activeWindow(desktop).catch(() => '')),
      40000,
    )
    assert.equal((await status('james')).network.status.state, 'ready')
    event('Verified Firefox opened the approved page without manual network setup')

    if (process.argv.includes('--capture-example')) {
      await expect(page.getByLabel('Website password', { exact: true })).toHaveValue('')
      await expect(page.getByLabel('Website username', { exact: true })).toHaveValue('')
      await page.getByAltText(/Live desktop for James/).waitFor({ timeout: 15000 })
      await capture('example-private-form')
    }
    const closePanel = process.argv.includes('--close-panel')
    if (closePanel) {
      await page.getByRole('button', { name: 'Close computer', exact: true }).last().click()
      await expect(button('Return control')).toHaveCount(0)
      await expect(button('Confirm')).toHaveCount(0)
    } else {
      await button('Return control').click()
      await button('Confirm').click({ timeout: 5000 })
    }
    if (resumePage) {
      const consent = await review('desktopResearch')
      assert.equal(consent.taskId, proposal.taskId)
      assert.equal(consent.data.resumeBrowser, true)
      assert.equal((await status('james')).network.status.state, 'offline')
      if (process.argv.includes('--capture-example')) {
        await button('Allow signed-in text').waitFor()
        if (!closePanel) await page.getByAltText(/Live desktop for James/).waitFor({ timeout: 15000 })
        await capture('example-return')
      }
      await button('Allow signed-in text').click()
    }
    await waitFor('resumed task', async () => (await current()).status === 'completed')
    assert.equal((await current()).desktop.stage, resumePage ? 'browsing' : 'resumed')
    if (resumePage) assert.match((await current()).result, /Example Domain/i)
    assert.equal((await status('james')).network.status.state, 'offline')
    assert.equal((await status('james')).network.company, undefined)
    event('Private handoff resumed the original Hermes job and restored offline mode')
    return
  }
  await message.fill(requestText)
  const optIn = page.getByRole('checkbox', { name: 'Use employee desktop' })
  assert.equal(await optIn.count(), 0)
  assert.ok(!(await status('ceo')).running)
  initialized = true
  await button('Send message').click()
  await waitFor('owner assignment', async () => (await progress()).jobs.length)
  await capture('00-assignment')
  const research = await review('desktopResearch')
  assert.equal(research.data.body, approvedUrl)
  const state = await progress()
  assert.equal(state.jobs.length, 3)
  const ceo = state.jobs.find((job) => job.employeeId === 'ceo')
  const james = state.jobs.find((job) => job.employeeId === 'james')
  const sofia = state.jobs.find((job) => job.employeeId === 'sofia')
  assert.equal(ceo.source, 'owner')
  assert.equal(ceo.status, 'completed')
  assert.equal(james.parentId, ceo.id)
  assert.equal(james.id, research.taskId)
  assert.equal(sofia.parentId, ceo.id)
  assert.equal(sofia.depends, james.id)
  assert.equal(sofia.status, 'blocked')
  await expect(page.locator('.work-team')).toContainText(name('james'))
  await expect(page.locator('.work-team')).toContainText(name('sofia'))
  await expect(button('Review request')).toBeVisible()
  await capture('01-delegation')
  await reviewScreen('01-research-review', approvedUrl)
  await focus('james')
  assert.equal((await status('james')).running, false)
  await approve(research)
  await waitFor('James startup', async () => {
    await progress()
    const s = await status('james')
    return s.running || ['Provisioning', 'Starting'].includes(s.state)
  })
  await expect(uiStatus()).toHaveText(/Provisioning|Starting|Ready|Working|Idle/, { timeout: 15_000 })
  await capture('02-starting')
  const one = await running('james')
  await waitForWindow('james', one, /Approved reader.*Firefox/i)
  await capture('03-browser')
  const source = await waitFor('approved research evidence', async () => {
    await progress()
    return approvedSource(james.id)
  })
  const table = await waitFor('spreadsheet owner review', async () => {
    const current = (await progress()).jobs.find((job) => job.id === james.id)
    return current.desktop?.stage === 'review' && current.desktop
  })
  await waitForWindow('james', one, /Calc/i)
  const sheetPath = 'Documents/' + table.name
  const original = await read('james', sheetPath, 'spreadsheet')
  assert.ok(original.paragraphs.some((p) => p.includes(approvedUrl)))
  const fact = original.paragraphs
    .flatMap((p) => p.split(/(?<=[.!?])\s+/))
    .find((p) => p.length > 25 && source.includes(p) && !p.includes(approvedUrl))
  assert.ok(fact, 'The sheet must carry a real fact from the approved source')
  await capture('04-spreadsheet')
  const marker = 'ref' + randomInt(100000, 999999)
  assert.ok(!original.paragraphs.includes(marker))
  await typeReference(marker)
  const handoff = await review('shareSpreadsheet')
  const detail = JSON.parse(handoff.data.body)
  assert.equal(detail.cells[2]?.[0], marker)
  assert.ok(detail.employeeNote.includes(marker), 'James must acknowledge the actual edit')
  assert.ok(handoff.data.recipient.includes(name('sofia')))
  const revised = await read('james', sheetPath, 'spreadsheet')
  assert.notEqual(revised.sha256, original.sha256)
  assert.ok(revised.paragraphs.includes(marker))
  assert.ok(!(await drive('sofia', { action: 'list' })).files.some((f) => f.name === table.name))
  evidence.handoff = { file: detail.file, employeeNote: detail.employeeNote, cells: detail.cells }
  await page.getByTitle('Eleanor Reed · Chief Executive Officer', { exact: true }).click()
  await reviewScreen('06-handoff', detail.employeeNote)
  await focus('sofia')
  assert.equal((await status('sofia')).running, false)
  await approve(handoff)
  const two = await running('sofia')
  assert.notEqual(one.volume, two.volume)
  assert.notEqual(one.id, two.id)
  await waitForWindow('sofia', two, /Calc/i)
  await capture('07-shared')
  const listing = await drive('sofia', { action: 'list' })
  const shared = listing.files.find((f) => f.name === table.name)
  assert.equal(shared.ownerId, 'james')
  const transferred = await drive('sofia', { action: 'read', id: shared.id })
  // Calc's .uno:Save flushes the editor before review, sharing and opening.
  // It updates ZIP metadata even if no cell changed. Check all text against
  // the approved table, the Drive payload against the sender's final bytes
  // and each guest's final bytes against its own copy after a clean reboot.
  const sent = await read('james', sheetPath, 'spreadsheet')
  assert.equal(digest(Buffer.from(transferred.content, 'base64')), sent.sha256)
  assert.deepEqual(sent.paragraphs, revised.paragraphs)
  assert.deepEqual(
    sent.paragraphs,
    detail.cells
      .flat()
      .map((value) => value.trim())
      .filter(Boolean),
  )
  const copyPath = 'Shared/' + table.name
  await waitFor('Sofia to read the shared rows', async () => {
    const current = (await progress()).jobs.find((job) => job.id === sofia.id)
    return ['opened', 'document'].includes(current.desktop?.stage)
  })
  const received = await read('sofia', copyPath, 'spreadsheet')
  assert.deepEqual(received.paragraphs, sent.paragraphs)
  const document = await waitFor('Sofia draft', async () => {
    const current = (await progress()).jobs.find((job) => job.id === sofia.id)
    return current.status === 'completed' && current.desktop?.stage === 'document' && current.desktop
  })
  await waitForWindow('sofia', two, /Writer/i)
  const draftPath = 'Documents/' + document.name
  const draft = await read('sofia', draftPath, 'text')
  assert.ok(draft.paragraphs.join(' ').includes(marker), 'Sofia must cite the owner reference')
  assert.ok(draft.paragraphs.join(' ').includes(fact), 'Sofia must use the source from the real sheet')
  await capture('08-draft')
  evidence.documents = {
    original,
    revised,
    sent,
    received,
    draft,
    shared: shared.id,
    handoff: detail.employeeNote,
  }
  for (const [file, content, hash] of [
    ['sheet.ods', transferred.content, sent.sha256],
    ['draft.odt', (await computer('sofia', 'read', { path: draftPath })).content, draft.sha256],
  ]) {
    const bytes = Buffer.from(content, 'base64')
    assert.equal(digest(bytes), hash)
    await writeFile(join(out, file), bytes, { mode: 0o600 })
  }
  const before = await progress()
  assert.equal(before.reviews.length, 2)
  assert.ok(before.reviews.every((r) => r.status === 'Approved'))
  assert.ok(before.jobs.every((job) => job.status === 'completed'))
  assert.equal(before.jobs.find((j) => j.id === james.id).desktop.id, shared.id)
  assert.equal(before.jobs.find((j) => j.id === james.id).desktop.note, detail.employeeNote)
  evidence.serviceEvents = before.events.map(({ employeeId, type, at, detail }) => ({
    employeeId,
    type,
    at,
    detail,
  }))
  assert.equal((await runtime('health')).workers, 0)
  const settings = await Promise.all([one, two].map(officePreferences))
  evidence.officePreferences = settings
  await shutDown('sofia')
  await shutDown('james')
  await verifyStopped([one, two])
  await button('Grid').click()
  for (const id of workers) await expect(card(id)).toHaveText('Stopped')
  await capture('09-stopped')
  await app.close()
  app = undefined

  await launch()
  await button('Computers').waitFor()
  event('Relaunched native RunOrgs')
  await waitFor('restored company', async () => (await workspaceState()).orgs[0]?.id === orgId)
  assert.deepEqual((await progress()).jobs, before.jobs)
  for (const id of workers) assert.equal((await status(id)).running, false)
  for (const id of workers) await computer(id, 'wake')
  const rebooted = await Promise.all(workers.map(running))
  for (const [i, current] of rebooted.entries()) {
    const prior = [one, two][i]
    assert.equal(current.volume, prior.volume)
    assert.notEqual(current.id, prior.id)
    const preferences = await officePreferences(current)
    assert.deepEqual(preferences, settings[i])
    event(workers[i] + ' retained the same home and settings in a new container', { preferences })
  }
  const restoredSheet = await read('james', sheetPath, 'spreadsheet')
  const restoredDraft = await read('sofia', draftPath, 'text')
  assert.equal(restoredSheet.sha256, sent.sha256)
  assert.equal(restoredDraft.sha256, draft.sha256)
  const restoredCopy = await read('sofia', copyPath, 'spreadsheet')
  assert.equal(restoredCopy.sha256, received.sha256)
  event('Rechecked every saved document before reopening applications', {
    james: restoredSheet.sha256,
    sofia: restoredDraft.sha256,
    shared: restoredCopy.sha256,
  })
  for (const [id, other] of [
    ['james', draftPath],
    ['sofia', sheetPath],
  ]) {
    const { files } = await computer(id, 'list', { path: 'Documents' })
    assert.ok(!files.some((file) => file.path === other), 'A private file crossed guest volumes')
    assert.ok(files.some((file) => file.path === (id === 'james' ? sheetPath : draftPath)))
    event(id + ' sees only their own private documents', { paths: files.map((f) => f.path) })
  }
  await button('Computers').click()
  for (const [id, path, expected] of [
    ['james', sheetPath, /Calc/i],
    ['sofia', draftPath, /Writer/i],
  ]) {
    await focus(id)
    await computer(id, 'open', { path })
    await waitForWindow(id, rebooted[workers.indexOf(id)], expected)
    await capture('10-restored-' + id)
  }
  await button('Grid').click()
  for (const id of workers) await expect(card(id)).toHaveText(/Ready|Idle/)
  await sleep(1000)
  await capture('10-restored')
  await shutDown('sofia')
  await shutDown('james')
  await verifyStopped(rebooted)
  evidence.health = await runtime('health')
  assert.equal(evidence.health.workers, 0)
  assert.deepEqual(evidence.errors, [])
  event('Verified native restart, saved files, office settings, desktop isolation and released resources')
}

// Only remove homes belonging to this disposable company via the normal
// manager. Retain its private data on cleanup failure to allow recovery.
async function cleanup() {
  if (!initialized) return
  if (!app || !page || page.isClosed()) throw Error('The native app is unavailable for cleanup')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), root)
  assert.equal((await workspaceState()).orgs[0].id, orgId)
  const results = await Promise.allSettled(
    workers.map(async (id) => {
      const current = await status(id)
      if (['Terminated', 'Unprovisioned'].includes(current.state)) return
      assert.equal(current.employeeId, id)
      assert.match(current.container, /^runorgs-[0-9a-f]{32}$/)
      await computer(id, 'forceStop')
      const { status: removed } = await computer(id, 'terminate', { confirm: name(id) })
      assert.equal(removed.state, 'Terminated')
    }),
  )
  const failures = results.filter((r) => r.status === 'rejected')
  if (failures.length) throw Error(failures.map((r) => r.reason.message).join(', '))
  event('Removed disposable employee homes and restore points')
}

try {
  await run()
} catch (error) {
  await capture('error').catch(() => {})
  evidence.failure = error.message
  if (initialized) {
    const state = await snapshot().catch(() => null)
    evidence.failureJobs = state?.jobs
      .filter((j) => j.orgId === orgId)
      .map(({ id, employeeId, status, desktop, error, title }) => ({
        id,
        employeeId,
        status,
        desktop,
        error,
        title,
      }))
    evidence.failureEvents = state?.events.filter((e) => e.orgId === orgId)
  }
  throw error
} finally {
  await cleanup().catch((error) => {
    evidence.cleanupFailure = error.message
    console.error('Cleanup failed. Preserving private profile for recovery.', root, error.message)
    process.exitCode = 1
  })
  await app?.close()
  evidence.passed = !evidence.failure && !evidence.cleanupFailure
  await writeFile(join(out, 'evidence.json'), JSON.stringify(evidence, null, 2), { mode: 0o600 })
  if (!evidence.cleanupFailure) await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 })
}
