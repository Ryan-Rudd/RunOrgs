// Run after npm run build. Set RUNORGS_TEST_OLLAMA to a local Ollama origin
// to include a real Hermes turn. Without it, no model requests are attempted.
// Add RUNORGS_TEST_BACKGROUND=1 to schedule a second turn with the window closed.
import { _electron, expect } from '@playwright/test'
import { randomInt, randomUUID } from 'node:crypto'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { newOrg } from '../src/model.ts'

const endpoint = process.env.RUNORGS_TEST_OLLAMA
const background = process.env.RUNORGS_TEST_BACKGROUND === '1'
if (background && !endpoint) throw Error('Background verification needs RUNORGS_TEST_OLLAMA.')
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (endpoint && (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(endpoint) || !Number(new URL(endpoint).port))) {
  throw Error('Use an explicit loopback Ollama URL, such as http://127.0.0.1:18756.')
}
if (endpoint && /(?:[-:]cloud\b|@|\/\/)/i.test(model)) throw Error('Use a local model without a cloud suffix.')

// Keep the Unix socket path short on macOS. Verify the selected workspace
// before saving anything, even if an old app build ignores the override.
const profile = await realpath(
  await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-runtime-')),
)
const home = join(profile, 'execution')
const org = newOrg('Local Runtime Lab')
const employee = randomUUID()
const conversation = randomUUID()
org.demo = false
org.settings = { execution: 'hermes', spendingEnabled: false, workerLimit: 1 }
org.timezone = 'UTC'
org.employees.push({
  id: employee,
  name: 'Casey Hill',
  role: 'Operations analyst',
  status: 'Idle',
  schedule: 'On demand',
  permissions: { delegate: false, communication: false, browse: false, files: false },
  profile: {
    responsibilities: 'Greet the owner and answer questions in direct conversation only.',
    communication: 'Brief, friendly, plain text. Respond in the conversation.',
  },
})
org.conversations.push({ id: conversation, members: [employee], messages: [] })
org.chatId = conversation
org.lastEmployeeId = employee
const workspace = {
  ready: true,
  owner: { name: 'Local Owner', timezone: 'UTC' },
  orgs: [org],
  active: org.id,
  tabs: [org.id],
  prefs: { background, closeBehavior: 'Quit' },
  environment: {},
  providers: [],
}
const errors = []
let app
const button = (p, name) => p.getByRole('button', { name, exact: true })
const runtime = (page, method, payload = {}) =>
  page.evaluate(([name, input]) => window.desktop.runtime(name, input), [method, payload])
const snapshot = (p) => runtime(p, 'snapshot', { cursor: 0, session: '' })
const load = (p) => p.evaluate(() => window.desktop.load())
const chat = (p) => p.getByRole('textbox', { name: 'Message', exact: true })

async function launch() {
  const env = { RUNORGS_DATA: profile, RUNORGS_HOME: home, VITE_DEV_SERVER_URL: '' }
  if (process.env.RUNORGS_TEST_HERMES) env.RUNORGS_HERMES_CHECKOUT = process.env.RUNORGS_TEST_HERMES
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
  const executablePath = process.env.RUNORGS_TEST_DESKTOP
  app = await _electron.launch({
    executablePath,
    args: executablePath ? ['--user-data-dir=' + profile] : ['.'],
    env,
    timeout: 45000,
  })
  const p = await app.firstWindow({ timeout: 45_000 })
  p.setDefaultTimeout(15_000)
  p.on('pageerror', (error) => errors.push(error.name))
  await p.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer network request')
    return route.abort()
  })
  await p.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await p.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(!!executablePath)
  expect(await realpath(dirname(info.path))).toBe(profile)
  return p
}

async function pauseEmployee(p, paused) {
  await button(p, 'Conversation options').click()
  await p.getByRole('menuitem', { name: paused ? 'Pause employee' : 'Resume employee', exact: true }).click()
  await expect.poll(async () => Boolean((await load(p)).orgs[0].employees[0].paused)).toBe(paused)
}

async function checkControls(p) {
  await expect.poll(async () => (await runtime(p, 'health')).identities, { timeout: 30_000 }).toBe(1)
  expect(await runtime(p, 'health')).toMatchObject({ workers: 0, queued: 0, calls: 0 })
  expect((await snapshot(p)).jobs).toHaveLength(0)
  const hold = { orgId: org.id, paused: true }
  expect(await runtime(p, 'emergency', hold)).toMatchObject({ paused: true })
  const request = {
    orgId: org.id,
    employeeId: employee,
    text: 'Future local test',
    due: Date.now() + 86_400_000,
    interval: 0,
    missed: 'skip',
  }
  await expect(runtime(p, 'schedule', request)).rejects.toThrow()
  expect(await runtime(p, 'emergency', { ...hold, paused: false })).toMatchObject({ paused: false })
  await expect(runtime(p, 'schedule', { ...request, orgId: randomUUID() })).rejects.toThrow()
  await pauseEmployee(p, true)
  await chat(p).fill('Pause and resume check')
  await expect(button(p, 'Send message')).toBeDisabled()
  await expect(runtime(p, 'schedule', request)).rejects.toThrow()
  await pauseEmployee(p, false)
  await expect(button(p, 'Send message')).toBeEnabled()
  await chat(p).clear()
  const schedule = await runtime(p, 'schedule', request)
  expect(await runtime(p, 'schedules', { orgId: org.id })).toMatchObject([{ id: schedule.id }])
  expect((await snapshot(p)).jobs).toHaveLength(0)
  console.log('Desktop service, company isolation, emergency stop and employee pause/resume passed.')
  return schedule.id
}

async function send(p) {
  const probe = await runtime(p, 'discover')
  expect(probe.ready, probe.detail).toBe(true)
  expect(probe.acp).toBe(true)
  const selected = await runtime(p, 'configure', { orgId: org.id, provider: 'Ollama', model, endpoint })
  expect(selected.overridden).toBe(true)
  expect(await runtime(p, 'config')).toMatchObject({ ready: false, provider: '' })
  expect(selected).toMatchObject({ provider: 'Ollama', model, ready: true })
  const proof = 'RIVER' + randomInt(1000, 10000)
  const prompt =
    'Hello! My name is ' +
    proof +
    '. What is my name? Please answer me directly in this chat in one short sentence.'
  await chat(p).fill(prompt)
  await button(p, 'Send message').click()
  await expect(chat(p)).toHaveValue('', { timeout: 20_000 })
  const completed = await waitForTurn(p, prompt, proof, 'owner')
  expect(completed.conversationId).toBe(conversation)
  await checkReply(p, completed)
  expect(await runtime(p, 'health')).toMatchObject({ workers: 0, queued: 0, calls: 1 })
  console.log('Verified a desktop chat reply through Hermes ' + probe.version + ' and local ' + model + '.')
  return completed
}

async function waitForTurn(p, prompt, proof, source) {
  let completed
  await expect
    .poll(
      async () => {
        const { jobs } = await snapshot(p)
        const job = jobs.find((item) => item.text === prompt)
        if (job?.status === 'completed') completed = job
        if (['failed', 'cancelled', 'waiting', 'blocked'].includes(job?.status)) {
          const action = job.result?.match(/"action"\s*:\s*"(delegate|research|file|draft)"/)?.[1]
          throw Error(
            'Local turn ended in ' + job.status + (action ? ' (' + action + ')' : '') + '. ' + (job.error || ''),
          )
        }
        return job?.status
      },
      { timeout: 255_000, intervals: [150, 300, 800, 1200] },
    )
    .toBe('completed')
  expect(completed).toMatchObject({
    employeeId: employee,
    orgId: org.id,
    source,
    attempt: 1,
  })
  expect(completed.result.toUpperCase()).toContain(proof)
  return completed
}

async function checkReply(p, job, count = 1) {
  await expect
    .poll(
      async () => {
        const thread = (await load(p)).orgs[0].conversations.find((c) => c.id === job.conversationId)
        return thread?.messages.filter(
          (m) => m.id === 'answer-' + job.id && m.sender === employee && m.text === job.result,
        ).length
      },
      { timeout: 30_000 },
    )
    .toBe(1)
  const state = await snapshot(p)
  expect(state.jobs).toHaveLength(count)
  expect(state.jobs.find((item) => item.id === job.id)).toMatchObject({
    status: 'completed',
    result: job.result,
    attempt: 1,
  })
  expect(state.reviews).toHaveLength(0)
}

async function inspectReply(p, job) {
  if ((await load(p)).orgs[0].chatId !== job.conversationId) {
    await button(p, 'Conversation options').click()
    await p.getByRole('menuitem', { name: 'Conversation history', exact: true }).click()
    const dialog = p.getByRole('dialog', { name: 'Conversation history' })
    await dialog.getByRole('searchbox').fill(job.text)
    await dialog.getByRole('button', { name: /Casey Hill/ }).click()
  }
  await expect(p.locator('[data-message="answer-' + job.id + '"]')).toBeVisible({ timeout: 20_000 })
}

async function runInBackground(p) {
  expect((await load(p)).prefs).toMatchObject({ background: true, closeBehavior: 'Quit' })
  const win = await app.browserWindow(p)
  const visible = () => win.evaluate((w) => w.isVisible())
  expect(await visible()).toBe(true)
  const proof = 'CEDAR' + randomInt(1000, 10000)
  const prompt = 'My name is ' + proof + '. What is my name? Answer in one short sentence.'
  const due = Date.now() + 5000
  const once = await runtime(p, 'schedule', {
    orgId: org.id,
    employeeId: employee,
    text: prompt,
    due,
    interval: 0,
    missed: 'once',
  })
  expect(once).toMatchObject({ due, enabled: true })
  await win.evaluate((w) => w.close())
  await expect.poll(visible).toBe(false)
  expect(Date.now()).toBeLessThan(due)
  const scheduled = await waitForTurn(p, prompt, proof, 'schedule')
  expect(scheduled.started).toBeGreaterThanOrEqual(due)
  expect(scheduled.conversationId).not.toBe(conversation)
  await checkReply(p, scheduled, 2)
  expect(await runtime(p, 'health')).toMatchObject({ workers: 0, queued: 0, calls: 2 })
  expect(await runtime(p, 'schedules', { orgId: org.id })).not.toContainEqual(
    expect.objectContaining({ id: once.id }),
  )
  expect(await visible()).toBe(false)
  await win.evaluate((w) => w.show())
  await expect.poll(visible).toBe(true)
  await inspectReply(p, scheduled)
  console.log('Scheduled reply persisted while hidden and was visible after reopening the window.')
  return scheduled
}

try {
  let p = await launch()
  await button(p, 'Get started').waitFor()
  await p.evaluate((w) => window.desktop.save(w), workspace)
  await p.reload()
  await expect(chat(p)).toBeVisible()
  const scheduleId = await checkControls(p)
  const reply = endpoint ? await send(p) : undefined
  if (reply) await inspectReply(p, reply)
  const scheduled = background ? await runInBackground(p) : undefined
  const session = (await snapshot(p)).session
  if (!reply) console.log('No RUNORGS_TEST_OLLAMA supplied. Skipping local model inference.')
  await app.close()
  app = undefined
  p = await launch()
  await expect(chat(p)).toBeVisible()
  expect((await load(p)).orgs[0].id).toBe(org.id)
  expect((await snapshot(p)).session).not.toBe(session)
  expect(await runtime(p, 'schedules', { orgId: org.id })).toMatchObject([{ id: scheduleId }])
  await runtime(p, 'unschedule', { orgId: org.id, id: scheduleId })
  expect(await runtime(p, 'schedules', { orgId: org.id })).toHaveLength(0)
  if (reply) {
    if (scheduled) {
      await checkReply(p, scheduled, 2)
      await inspectReply(p, scheduled)
    }
    await checkReply(p, reply, scheduled ? 2 : 1)
    await inspectReply(p, reply)
    await expect
      .poll(() => runtime(p, 'config', { orgId: org.id }), { timeout: 60_000 })
      .toMatchObject({ provider: 'Ollama', model, ready: true, overridden: true })
    expect(await runtime(p, 'config')).toMatchObject({ ready: false, provider: '' })
  }
  expect(await runtime(p, 'health')).toMatchObject({ workers: 0, queued: 0, calls: scheduled ? 2 : reply ? 1 : 0 })
  expect(errors).toEqual([])
  console.log('Reopen, persistence and idle worker checks passed.')
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
