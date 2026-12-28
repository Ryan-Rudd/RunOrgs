// Opt-in native acceptance. James receives only an owner message. The test
// observes the real guest and never types, navigates, or edits network rules.
import assert from 'node:assert/strict'
import { createInterface } from 'node:readline/promises'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron, expect } from '@playwright/test'
import { acceptanceCompany } from './computer-acceptance-company.mjs'
import {
  activeWindow,
  digest,
  guestScreen,
  identifyDesktop,
  inspectDocument,
  verifyStopped,
} from './computer-acceptance-observe.mjs'

const endpoint = process.env.RUNORGS_TEST_OLLAMA
const checkout = process.env.RUNORGS_TEST_HERMES
const executablePath = process.env.RUNORGS_TEST_APP
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
const vision = process.argv[2] === '--review-calculator'
const independent = process.env.RUNORGS_TEST_INDEPENDENT === '1'
if (independent && vision) throw Error('Image review needs explicit supervision')
const calculator = vision || process.argv[2] === '--approve-calculator'
const draft = independent && process.argv[2] === '--approve-example-draft'
const scenario = draft ? 'public-draft' : calculator ? 'calculator' : 'wikipedia'
if (
  !checkout ||
  !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint || '') ||
  !/^[\w./:-]+$/.test(model) ||
  /cloud|\/\//i.test(model) ||
  process.argv.length !== 3 ||
  (!draft && !calculator && process.argv[2] !== '--approve-wikipedia')
)
  throw Error(
    'Set RUNORGS_TEST_HERMES, a loopback RUNORGS_TEST_OLLAMA and either --approve-wikipedia or --approve-calculator.',
  )

const prompt = draft
  ? 'Visit https://example.org/ in Firefox on your computer. Write the page title and the first sentence from the page in a new Writer document. Leave the document open.'
  : calculator
    ? 'Open Calculator on your computer, calculate 37 * 23, and tell me the result. Leave Calculator open so I can verify it.'
    : 'Go to Wikipedia on your computer, search for “Boca Raton, Florida,” open the article, click on the History section, and tell me the year the city was incorporated. Leave the browser open on that section so I can verify it.'
const workspace = acceptanceCompany()
const org = workspace.orgs[0]
const orgId = org.id
const [manager, james] = org.employees
assert.equal(james.id, 'james')
org.objective = 'Support the owner with general business operations.'
manager.profile.responsibilities = 'Coordinate the team.'
james.profile.responsibilities = 'Answer the owner’s questions and help with everyday research.'
if (!draft) james.profile.desktopPreset = 'micro'
org.employees = [manager, james]
org.conversations = org.conversations.filter((c) =>
  c.members.every((id) => org.employees.some((e) => e.id === id)),
)
org.chatId = org.conversations.find((c) => c.members.includes(james.id)).id
org.lastEmployeeId = james.id

const out = resolve('qa', 'computer-' + scenario + '-' + orgId.slice(0, 8))
await mkdir(out, { recursive: true, mode: 0o700 })
console.log('Private test evidence', out)
const root = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-wiki-')))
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
const evidence = { scenario, orgId, started, model, prompt, phases: [], events: [], screens: [], passed: false }
let app, page, home, desktop
const button = (name) => page.getByRole('button', { name, exact: true })
const runtime = (method, data = {}) => page.evaluate(([m, p]) => window.desktop.runtime(m, p), [method, data])
const pc = (op, fields = {}) => runtime('computer', { orgId, employeeId: james.id, op, ...fields })
const status = async () => (await pc('status')).status
const snapshot = () => runtime('snapshot', { cursor: 0, session: '' })
const clean = (s = '') =>
  String(s)
    .replaceAll(root, '[fixture]')
    .replaceAll(checkout, '[checkout]')
    .replace(/(?:\/Users\/|\/home\/|[a-z]:\\Users\\)\S+/gi, '[path]')
    .replace(/\b(?:password|secret|token|authorization|cookie|api[-_ ]?key|bearer)\s*[:= ]\s*\S+/gi, '[redacted]')
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S+/gi, '$1')
    .slice(0, 600)
async function waitFor(label, read, timeout = 240000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await read()
    if (value) return value
    await sleep(350)
  }
  throw Error('Timed out waiting for ' + label)
}
async function capture(label, bytes) {
  const image = bytes ?? (await page.screenshot({ scale: 'css', animations: 'disabled', timeout: 60000 }))
  const file = label + '.png'
  await writeFile(join(out, file), image, { mode: 0o600 })
  evidence.screens.push({ ms: Date.now() - started, file, sha256: digest(image) })
}
function remember(state) {
  evidence.events = state.events
    .filter((e) => e.orgId === orgId && ['Runtime', 'Computer', 'Approval', 'Decision'].includes(e.type))
    .map(({ seq, at, type, taskId, detail }) => ({ seq, at, type, taskId, detail: clean(detail) }))
  evidence.jobs = state.jobs
    .filter((j) => j.orgId === orgId)
    .map(({ id, status, employeeId, runtime, attempt, usage, desktop, error }) => ({
      id,
      status,
      employeeId,
      runtime,
      attempt,
      usage,
      stage: desktop?.stage,
      steps: desktop?.steps,
      error: clean(error),
    }))
}
async function progress() {
  const state = await snapshot()
  remember(state)
  assert.ok(state.jobs.length <= 1, 'Expected one owner assignment')
  assert.ok(state.reviews.length <= (vision ? 2 : 1), 'Unexpected additional approval request')
  const [job] = state.jobs
  if (job) {
    assert.equal(job.orgId, orgId)
    assert.equal(job.employeeId, james.id)
    assert.equal(job.conversationId, org.chatId)
    assert.equal(job.source, 'owner')
    assert.equal(job.text, prompt)
    assert.equal(job.runtime, 'hermes')
    const phase = [job.status, job.desktop?.stage, job.desktop?.steps].filter(Boolean).join(' ')
    if (evidence.phases.at(-1)?.phase !== phase) {
      console.log(phase)
      evidence.phases.push({ ms: Date.now() - started, phase })
    }
    if (['failed', 'cancelled', 'blocked'].includes(job.status)) throw Error(clean(job.error || phase))
  }
  return state
}
function validateRequest(review, job) {
  assert.equal(review.orgId, orgId)
  assert.equal(review.employeeId, james.id)
  assert.equal(review.taskId, job.id)
  assert.equal(review.status, 'Pending')
  if (calculator) {
    assert.equal(review.data.kind, 'desktopApp')
    assert.match(review.title, /\bcalculator\b/i)
    assert(!review.data.frameReview && !review.data.hosts, 'Only the local calculation is authorized')
    evidence.approval = { id: review.id, app: 'calculator', hosts: [] }
    return
  }
  assert.equal(review.data.kind, 'desktopResearch')
  assert.equal(review.data.interactive, true)
  assert(!review.data.signIn && !review.data.resumeBrowser)
  assert(
    /^https:\/\/(?:www|en)\.wikipedia\.org\/(?:wiki\/Main_Page)?$/.test(review.data.body),
    'Expected public Wikipedia home page',
  )
  const hosts = review.data.hosts.split(',').map((h) => h.trim())
  const allowed = ['www.wikipedia.org', 'en.wikipedia.org', 'upload.wikimedia.org', 'thumb.wikimedia.org']
  assert(hosts.includes(new URL(review.data.body).hostname) && hosts.includes('en.wikipedia.org'))
  assert(
    hosts.every((h) => allowed.includes(h)),
    'Request exceeds approved Wikipedia hosts',
  )
  evidence.approval = { id: review.id, site: review.data.body, hosts }
}
function verifyActions(state, job) {
  const log = state.events.filter((e) => e.taskId === job.id && e.orgId === orgId)
  const approved = log.find((e) => e.type === 'Decision')
  if (independent) assert(!approved && !state.reviews.length, 'Unexpected approval')
  else assert(approved, 'No recorded owner decision')
  // The Calculator driver compares pixels after entering the actual operation
  // with a reference rendering before producing this verified event.
  const observed = calculator
    ? /Calculator verified\s*37\s*\*\s*23\s*=\s*851\b/i
    : /Opened section [“"']?History\b/i
  const step = log.find((e) => e.type === 'Computer' && e.seq > (approved?.seq ?? 0) && observed.test(e.detail))
  assert(step, calculator ? 'Missing verified Calculator operation' : 'Missing approved visit to History')
  assert(
    log.some((e) => e.seq > step.seq && e.type === 'Runtime' && /initialized/i.test(e.detail)),
    'Missing Hermes initialization after the desktop action',
  )
  if (calculator) return
  const actions = log
    .filter((e) => e.type === 'Computer' && e.seq > (approved?.seq ?? 0))
    .map((e) => e.detail)
    .join('\n')
  assert.match(actions, /Opened (?:https:\/\/)?(?:www|en)\.wikipedia\.org/i)
  assert.match(actions, /Searched for [“"']?Boca Raton,? Florida/i)
  assert.match(actions, /Read (?:the visible page|.*Boca Raton)/i)
  const typed = actions.search(/Typed the search terms/i)
  const submitted = actions.search(/Pressed Enter to search/i)
  const clicked = actions.search(/Clicked the contents link/i)
  assert(
    typed >= 0 && submitted > typed && clicked > submitted && actions.indexOf(step.detail) > clicked,
    'Missing ordered guest search, submission and contents click',
  )
}
async function checkProfile() {
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), root)
  assert.equal(info.packaged, Boolean(executablePath))
  evidence.packaged = info.packaged
}
async function run() {
  const target = executablePath
    ? { executablePath, args: ['--user-data-dir=' + root, '--use-mock-keychain'] }
    : { args: ['.'] }
  app = await _electron.launch({ ...target, env, timeout: 60000 })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(20000)
  await page.route(/^https?:\/\//, (r) => r.abort())
  await button('Get started').waitFor()
  await checkProfile()
  const probe = await runtime('discover')
  assert(probe.ready, clean(probe.detail))
  evidence.hermes = { version: probe.version, revision: probe.revision }
  assert.equal((await runtime('configure', { provider: 'Ollama', model, endpoint })).ready, true)
  await page.evaluate((data) => window.desktop.save(data), workspace)
  await page.reload()
  const message = page.getByRole('textbox', { name: 'Message', exact: true })
  await message.waitFor()
  const initial = await status()
  assert.equal(initial.state, 'Unprovisioned')
  assert.equal(initial.network.company, undefined)
  assert.equal(initial.network.employee, undefined)
  assert.match(initial.container, /^runorgs-[0-9a-f]{32}$/)
  home = initial.container
  if (independent) {
    await button('Work style · Supervised').click()
    await capture('00-work-style')
    await page.getByRole('button', { name: /^Independent\b/ }).click()
    await button('Work style · Independent').waitFor()
    await page.reload()
    await button('Work style · Independent').waitFor()
    evidence.workStyle = 'independent'
  }
  await message.fill(prompt)
  await button('Send message').click()
  let review
  if (!independent) {
    review = await waitFor('interactive approval', async () => {
      const { jobs, reviews } = await progress()
      if (jobs[0]?.status === 'completed') throw Error('Completed without approval')
      if (!reviews.length) return
      validateRequest(reviews[0], jobs[0])
      return reviews[0]
    })
    const panel = page.locator('.work-review').filter({ hasText: review.data.body })
    const allow = panel.getByRole('button', { name: 'Allow once', exact: true })
    await expect(allow).toBeEnabled({ timeout: 15000 })
    for (const host of evidence.approval.hosts) await expect(panel).toContainText(host)
    await capture('01-approval')
    await allow.click()
  }
  if (vision) {
    const frame = await waitFor('separate image review', async () => {
      const { jobs, reviews } = await progress()
      if (jobs[0]?.status === 'completed') throw Error('This connection did not offer an image for review.')
      return reviews.find((r) => r.data?.frameReview === true && r.status === 'Pending')
    })
    assert.equal(frame.taskId, review.taskId)
    assert(frame.data.body.includes(model) && frame.data.body.includes(endpoint))
    await button('Review screenshot').click()
    await expect(button('Share this screenshot')).toBeDisabled()
    await button('View screenshot').click()
    await expect(button('Share this screenshot')).toBeEnabled()
    await capture('review')
    const input = createInterface({ input: process.stdin, output: process.stdout })
    try {
      const answer = await input.question(
        'Inspect review.png in the test directory. Type SHARE to approve this Calculator window for ' +
          model +
          ' at ' +
          endpoint +
          ' only: ',
      )
      if (answer !== 'SHARE') throw Error('Screenshot not approved.')
    } finally {
      input.close()
    }
    await button('Share this screenshot').click()
    await waitFor(
      'image approval',
      async () => (await progress()).reviews.find((r) => r.id === frame.id)?.status === 'Approved',
    )
    evidence.imageReviewed = true
  }
  const state = await waitFor(
    'James to complete the approved assignment',
    async () => {
      const snapshot = await progress()
      if (independent) {
        assert.equal(snapshot.reviews.length, 0, 'Unexpected interruption')
        return snapshot.jobs[0]?.status === 'completed' ? snapshot : undefined
      }
      const decision = snapshot.reviews.find((r) => r.id === review.id)
      assert.equal(decision.id, review.id)
      assert(['Pending', 'Approved'].includes(decision.status), 'The requested approval was not granted')
      const [job] = snapshot.jobs
      if (job.id !== review.taskId) throw Error('The original assignment changed')
      if (job.desktop?.stage === 'signin') throw Error('Unexpected private sign-in request')
      if (job.status === 'completed') return snapshot
    },
    360000,
  )
  const [job] = state.jobs
  evidence.interventions = state.reviews.length
  if (!independent) {
    evidence.approval.status = state.reviews.find((r) => r.id === review.id).status
    assert.equal(evidence.approval.status, 'Approved')
  }
  assert.equal(job.desktop?.stage, calculator || draft ? 'appControl' : 'browsing')
  assert(!job.localOnly)
  const current = await status()
  assert(current.running && !current.private)
  assert.equal(current.container, home)
  assert.equal(current.network.company, undefined)
  assert.equal(current.network.employee, undefined)
  assert.equal(current.network.status?.state, 'offline')
  desktop = await identifyDesktop(home)
  assert.equal(desktop.volume, home)
  const expectedWindow = draft
    ? /Writer/i
    : calculator
      ? /\bgalculator\b/i
      : /Boca Raton, Florida.*Wikipedia.*Firefox/i
  const title = await waitFor(
    calculator ? 'Galculator on the visible desktop' : 'Boca Raton Wikipedia article in Firefox',
    async () => {
      const title = await activeWindow(desktop).catch(() => '')
      if (expectedWindow.test(title)) return title
    },
    15000,
  )
  evidence[draft ? 'writer' : calculator ? 'calculator' : 'browser'] = {
    title: clean(title),
    image: current.actual?.image,
    digest: current.actual?.digest,
    networkAfterCompletion: current.network.status?.state,
  }
  await capture('02-guest', await guestScreen(desktop))
  const reply = page.locator('article.ro-incoming[data-message="answer-' + job.id + '"]')
  await expect(reply).toBeVisible({ timeout: 15000 })
  await reply.scrollIntoViewIfNeeded()
  await capture('03-chat')
  // The current name and the earlier town name have distinct incorporation
  // dates. Keep the expected year only in the assertions, never in the fixture.
  const answer = job.summary || job.result || ''
  evidence.answer = clean(answer)
  if (draft) {
    assert(!job.needsReview)
    assert.match(job.desktop.id, /^Documents\/Task-[a-f0-9-]+\.odt$/)
    const content = (await pc('read', { path: job.desktop.id })).content
    const doc = await inspectDocument(page, content, 'text')
    assert.match(doc.paragraphs.join(' '), /Example Domain/i)
    assert.deepEqual(doc.paragraphs.filter(Boolean), [
      'Example Domain',
      'This domain is for use in documentation examples without needing permission.',
    ])
    evidence.draftSha256 = doc.sha256
    await writeFile(join(out, 'Example Domain.odt'), Buffer.from(content, 'base64'), { mode: 0o600, flag: 'wx' })
    await button('Open document').click()
    await page
      .locator('.res-read')
      .filter({ hasText: /documentation/i })
      .waitFor()
    await capture('04-preview')
    assert(
      state.events.some(
        (e) => e.taskId === job.id && e.type === 'Computer' && /Opened example.org/.test(e.detail),
      ),
    )
    console.log('PASS · James read Example Domain and saved a verified Writer document without an approval.')
    return
  }
  const expected = calculator ? /\b851\b/ : /\b1925\b/
  assert.match(answer, expected, calculator ? 'Missing Calculator result' : 'Missing incorporation year')
  await expect(reply).toContainText(expected, { useInnerText: true })
  verifyActions(state, job)
  assert.equal((await identifyDesktop(home)).id, desktop.id)
  console.log(
    calculator
      ? 'PASS · James used Galculator in the guest and returned the verified product in chat.'
      : 'PASS · James completed the approved Wikipedia task in Firefox and returned the year in chat.',
  )
}
async function cleanup() {
  if (!home) return
  await checkProfile()
  assert.equal((await page.evaluate(() => window.desktop.load())).orgs[0].id, orgId)
  if (evidence.failure) {
    const inFlight = (j) =>
      j.orgId === orgId &&
      j.employeeId === james.id &&
      ['queued', 'waiting', 'blocked', 'running'].includes(j.status)
    for (const j of (await snapshot()).jobs.filter(inFlight))
      await runtime('control', { orgId, taskId: j.id, action: 'stop' }).catch(() => {})
    await waitFor('cancellation of disposable work', async () => !(await snapshot()).jobs.some(inFlight), 20000)
  }
  const current = await status()
  assert.equal(current.employeeId, james.id)
  assert.equal(current.container, home)
  if (['Terminated', 'Unprovisioned'].includes(current.state)) return
  await pc('forceStop')
  const removed = await pc('terminate', { confirm: james.name })
  assert.equal(removed.status.state, 'Terminated')
  if (desktop) await verifyStopped([desktop])
  evidence.cleaned = true
}
try {
  await run()
} catch (error) {
  evidence.failure = clean(error.message)
  if (home) {
    await snapshot()
      .then(remember)
      .catch(() => {})
    await capture('failure-chat').catch(() => {})
    const current = await status().catch(() => null)
    if (current?.running && current.container === home && !current.private)
      await identifyDesktop(home)
        .then(guestScreen)
        .then((image) => capture('failure-guest', image))
        .catch(() => {})
  }
  console.error(evidence.failure)
  process.exitCode = 1
} finally {
  await cleanup().catch((error) => {
    evidence.cleanupFailure = clean(error.message)
    console.error('Cleanup failed. Retained the isolated profile for recovery.', root, evidence.cleanupFailure)
    process.exitCode = 1
  })
  await app?.close()
  evidence.passed = process.exitCode !== 1
  await writeFile(join(out, 'evidence.json'), JSON.stringify(evidence, null, 2), { mode: 0o600 })
  if (!evidence.cleanupFailure) await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 })
}
