import { proofCompany } from './proof-company.mjs'
// Opt-in. Calls a real loopback Ollama server through the pinned Hermes ACP
// adapter. Can authorize exactly one public read. Never approves a draft.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'

const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (!checkout || !endpoint || !process.argv.includes('--approve-example-org')) {
  throw Error(
    'Set RUNORGS_TEST_HERMES and RUNORGS_TEST_OLLAMA, then use --approve-example-org to authorize one read.',
  )
}
assert.match(endpoint, /^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/, 'Use a local Ollama endpoint, without credentials.')
const qa = resolve('qa')
await mkdir(qa, { recursive: true })
const root = await mkdtemp(join(qa, 'hermes-proof-'))
const outfile = join(root, 'runtime.cjs')
console.log('Private test workspace', root)
await build({
  stdin: {
    contents: [
      "export { Coordinator } from './electron/runtime/coordinator'",
      "export { BrowserManager } from './electron/runtime/browser'",
      "export { runHermes } from './electron/runtime/hermes'",
      "export { discover } from './electron/runtime/discovery'",
    ].join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  platform: 'node',
  bundle: true,
  format: 'cjs',
  target: 'node24',
  outfile,
})
const { Coordinator, BrowserManager, runHermes, discover } = createRequire(import.meta.url)(outfile)
const runtime = await discover(root, resolve(checkout))
assert.equal(runtime.ready, true, runtime.detail)
console.log('Hermes', runtime.version, runtime.revision, '· Ollama', model)

const orgId = randomUUID()
const conversationId = randomUUID()
const { org, requestText, approvedUrl, recipient } = proofCompany(orgId)
const route = () => ({ checkout: runtime.checkout, model, endpoint, provider: 'Ollama', ready: true })
const seenPrompts = new Map()
const streamed = new Set()
const execute = (input) => {
  seenPrompts.set(input.employeeId, input.prompt)
  return runHermes({
    ...input,
    onText(delta) {
      streamed.add(input.employeeId)
      input.onText(delta)
    },
  })
}
let browser = new BrowserManager(root)
let coordinator = new Coordinator(root, browser, execute, route)
const snapshot = () => coordinator.ledger.snapshot(0, '', [orgId], coordinator.partial)
const started = Date.now()
const reported = new Map()
async function until(label, ready) {
  const deadline = Date.now() + 215_000
  while (Date.now() < deadline) {
    coordinator.tick()
    const state = snapshot()
    for (const job of state.jobs) {
      if (reported.get(job.id) === job.status) continue
      reported.set(job.id, job.status)
      console.log(job.employeeId, job.status, job.result?.slice(0, 900) ?? '')
      if (job.status === 'failed' || job.status === 'cancelled') throw Error(job.error || 'Unexpected job failure')
    }
    const value = await ready(state)
    if (value) return value
    await sleep(150)
  }
  throw Error('Timed out waiting for ' + label)
}

try {
  coordinator.sync([org])
  const request = coordinator.enqueue({
    id: randomUUID(),
    orgId,
    employeeId: 'ceo',
    conversationId,
    title: 'Review a documentation example',
    text: requestText,
  })
  const read = await until('the proposed research read', (state) => {
    const ceo = state.jobs.find((job) => job.id === request)
    if (ceo?.status === 'completed') {
      assert.equal(state.jobs.length, 3, 'The CEO must actually delegate both assignments.')
      const analyst = state.jobs.find((job) => job.employeeId === 'analyst')
      const bd = state.jobs.find((job) => job.employeeId === 'bd')
      assert.equal(analyst?.parentId, request)
      assert.equal(bd?.parentId, request)
      assert.equal(bd?.depends, analyst.id)
      assert.equal(bd?.status, 'blocked')
      assert.notEqual(analyst?.status, 'completed', 'The analyst must ask for review.')
    }
    return state.reviews.find((item) => item.status === 'Pending')
  })
  assert.equal(read.employeeId, 'analyst')
  assert.equal(read.data.kind, 'research')
  assert.equal(read.data.body, approvedUrl)
  assert.equal(
    snapshot().jobs.some((job) => job.artifact),
    false,
  )
  const viewer = randomUUID()
  const command = (action) => browser.request({ orgId, employeeId: 'analyst', viewer, action })
  assert.equal((await command('status')).state, 'Offline')
  await coordinator.decision({ id: read.id, orgId, version: read.data.version, action: 'approve' })
  const research = await until(
    'the real browser read',
    (state) => state.jobs.find((job) => job.id === read.taskId)?.artifact,
  )
  assert.ok(research.text.startsWith(approvedUrl))
  assert.ok(research.text.slice(approvedUrl.length).trim().length > 24, 'No usable source text returned.')
  assert.equal((await command('take')).mine, true)
  const frame = await until('a Chromium frame', async () => (await command('frame')).frame)
  assert.ok(frame?.length > 500, 'Expected a real Chromium frame')
  assert.equal((await command('release')).state, 'Ready')
  console.log(
    'Approved read saved',
    research.name,
    '· owner control taken and returned · Chromium frame length',
    frame.length,
  )
  const draft = await until('the draft review', (state) => {
    assert.notEqual(
      state.jobs.find((job) => job.employeeId === 'bd')?.status,
      'completed',
      'Draft review missing.',
    )
    return state.reviews.find((item) => item.status === 'Pending')
  })
  assert.equal(draft.employeeId, 'bd')
  assert.equal(draft.data.kind, 'draft')
  assert.equal(draft.data.recipient, recipient)
  assert.ok(
    seenPrompts.get('bd').includes(research.text),
    'Research must reach the specialist in its actual prompt.',
  )
  const sentences = research.text
    .split('\n')
    .slice(2)
    .flatMap((line) => line.split(/[.!?]\s+/))
    .filter((s) => s.length > 24)
  assert.ok(
    sentences.some((s) => draft.data.body.includes(s)),
    'Draft must quote the genuine research.',
  )
  assert.equal(snapshot().jobs.find((job) => job.employeeId === 'bd').artifact, undefined)
  assert.equal(coordinator.health().workers, 0)
  assert.equal(streamed.size, 3)
  const before = snapshot()
  assert.equal(before.reviews.length, 2)
  assert.equal(before.reviews.find((item) => item.id === read.id).status, 'Approved')
  const sessions = () => coordinator.db.prepare('SELECT employee,handle FROM session ORDER BY employee').all()
  const original = sessions()
  assert.equal(new Set(original.map((row) => row.handle)).size, 3)
  await coordinator.close()
  browser = new BrowserManager(root)
  coordinator = new Coordinator(root, browser, execute, route)
  assert.deepEqual(sessions(), original)
  assert.equal(coordinator.health().identities, 3)
  assert.deepEqual(snapshot().jobs, before.jobs)
  assert.deepEqual(snapshot().reviews, before.reviews)
  assert.deepEqual(
    coordinator.ledger.org(orgId).employees.map((e) => e.id),
    ['ceo', 'analyst', 'bd'],
  )
  const followup = coordinator.enqueue({
    id: randomUUID(),
    orgId,
    employeeId: 'ceo',
    conversationId,
    title: 'Confirm source',
    text: 'In one sentence of plain text, what URL did I ask you to research earlier? Do not delegate or propose an action.',
  })
  const confirmation = await until('the CEO to recall the prior turn', (state) =>
    state.jobs.find((job) => job.id === followup && job.status === 'completed'),
  )
  assert.match(confirmation.result, /example\.org/i)
  assert.deepEqual(sessions(), original)
  assert.equal(coordinator.health().workers, 0)
  assert.equal(snapshot().jobs.length, 4)
  assert.equal(snapshot().reviews.find((item) => item.id === draft.id).status, 'Pending')
  const report = {
    version: runtime.version,
    revision: runtime.revision,
    model,
    elapsedMs: Date.now() - started,
    workers: coordinator.health().workers,
    sessions: original,
    events: snapshot().events,
    jobs: snapshot().jobs,
    reviews: snapshot().reviews,
  }
  await writeFile(join(root, 'proof.json'), JSON.stringify(report, null, 2), { mode: 0o600 })
  console.log(
    'Verified three real employees, one approved public read, pending draft, restart, session recall and zero active workers.',
  )
} finally {
  await coordinator.close()
}
