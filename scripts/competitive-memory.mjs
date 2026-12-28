// H. Owner feedback through the real service and a local, pinned Hermes worker.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { build } from 'esbuild'

const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
assert(
  checkout && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint),
  'Use RUNORGS_TEST_HERMES and a loopback RUNORGS_TEST_OLLAMA.',
)
const model = 'qwen3:4b-instruct'
const feedback =
  'I prefer direct, professional writing. Stop giving me long introductions and generic strategy lists.'
const correction =
  'For dispatch updates, I prefer a short subject line followed by two sentences. Include the deadline.'
const question =
  'Write an internal update for our dispatch team about the schedule change and what happens next. Dock 3 closes at noon Friday for repairs. Use Dock 5 for incoming pallets from noon. Tess will confirm the reopening time by 4 pm.'
const employeeId = 'dispatcher'
const conversationId = randomUUID()
const a = randomUUID(),
  b = randomUUID()
const company = (id) => ({
  id,
  name: 'Fictional Supply',
  autonomy: 'Supervised',
  timezone: 'UTC',
  policies: [],
  settings: { execution: 'hermes', intelligenceEnabled: true, intelligenceLearning: true },
  employees: [employeeId, 'alternate'].map((id, i) => ({
    id,
    name: i ? 'Cory' : 'Alex',
    role: 'Dispatch supervisor',
    status: 'Idle',
    profile: { runtime: 'hermes' },
    permissions: { files: false, browse: false, communication: false, delegate: false, knowledge: true },
  })),
})
const home = await mkdtemp(join(tmpdir(), 'ro-h-'))
let service
const api = (method, data = {}) => service.request(method, data)
const memory = (action, data = {}, organizationId = a) => api('intelligence', { organizationId, action, ...data })
const retrieve = ({ orgId = a, person = employeeId, thread = conversationId, text = question } = {}) => {
  const c = service.coordinator
  const org = c.ledger.org(orgId)
  return c.intelligence.memory.retrieve(
    org,
    org.employees.find((e) => e.id === person),
    text,
    thread,
  )
}
const decide = (action, r) => memory(action, { id: r.id, expectedVersion: r.version }).then((x) => x.record)
function measure(text) {
  const words = text.trim().split(/\s+/)
  const firstFact = words.findIndex((w) => /dock|friday|pallet|tess|noon/i.test(w))
  return {
    words: words.length,
    wordsBeforeFact: firstFact < 0 ? words.length : firstFact,
    listLines: text.split('\n').filter((l) => /^\s*(?:[-*•]|\d+[.)])\s/.test(l)).length,
    subjectFirst: /^\s*\**subject\s*:/i.test(text),
    unsupportedDetail: /\b20\d\d\b|\S+@\S+\.\w+|\bno (?:further )?action (?:is )?required\b/i.test(text),
    facts: [
      /dock\s*3/i,
      /dock\s*5/i,
      /noon|12\s*(?::00)?\s*p\.?m/i,
      /Friday/i,
      /Tess/i,
      /\b4(?::00)?\s*p\.?m/i,
    ].filter((re) => re.test(text)).length,
  }
}
async function run(stage, record) {
  const id = randomUUID()
  const context = retrieve()
  assert.deepEqual(context.references, record ? [record.id] : [])
  if (record) assert(context.context.includes(record.text))
  await api('enqueue', { orgId: a, employeeId, conversationId, id, text: question, title: 'Dispatch change' })
  const start = performance.now()
  let job
  do {
    assert(performance.now() - start < 120000, 'Local model timeout.')
    service.coordinator.tick()
    await wait(100)
    job = service.coordinator.ledger.job(id, a)
  } while (job.status === 'running' || job.status === 'queued')
  assert.equal(job.status, 'completed', job.error || job.summary)
  assert.equal(job.runtime, 'hermes')
  assert(job.usage > 0 && job.result)
  const snapshot = await api('snapshot', { session: '', cursor: 0 })
  const evidence = snapshot.events.filter((e) => e.type === 'Knowledge' && e.taskId === id)
  assert.deepEqual(
    evidence.map((e) => e.detail),
    record ? ['Reference · ' + record.id] : [],
  )
  assert.equal(!!job.knowledge, !!record)
  const metrics = measure(job.result)
  console.log(
    JSON.stringify({ stage, revision: record?.version ?? null, tokens: job.usage, metrics, answer: job.result }),
  )
  return { id, metrics }
}
try {
  const outfile = join(home, 'service.cjs')
  await build({
    entryPoints: ['electron/runtime/service.ts'],
    platform: 'node',
    target: 'node24',
    format: 'cjs',
    bundle: true,
    external: ['electron'],
    outfile,
  })
  const { Service } = createRequire(import.meta.url)(outfile)
  service = new Service(home)
  await api('select', { checkout: resolve(checkout) })
  const connected = await api('configure', { provider: 'Ollama', model, endpoint })
  assert(connected.ready && connected.localDigest)
  await api('limits', { maxWorkers: 1, dailyLimit: 4 })
  await api('sync', [company(a), company(b)])
  const original = await run('baseline')
  const submit = () => memory('feedback', { taskId: original.id, text: feedback })
  await submit()
  await submit()
  const pending = (await memory('list')).records.filter((r) => r.kind === 'preference')
  assert.equal(pending.length, 1)
  const [pref] = pending
  assert.equal(pref.text, feedback)
  assert.equal(pref.author, 'feedback')
  assert.equal(pref.originJobId, original.id)
  assert.equal(pref.status, 'pending')
  assert.equal(pref.scope, 'conversation')
  assert.equal(pref.target, conversationId)
  assert.deepEqual(retrieve().references, [])
  const approved = await decide('approve', pref)
  await service.close()
  service = new Service(home)
  await service.restore()
  assert.deepEqual(retrieve({ orgId: b }).references, [])
  assert.deepEqual((await memory('list', {}, b)).records, [])
  assert.deepEqual(retrieve({ thread: randomUUID() }).references, [])
  assert.deepEqual(retrieve({ text: 'Count the pallets in the warehouse.' }).references, [])
  const learned = await run('approved', approved)
  const corrected = (
    await memory('save', {
      id: approved.id,
      expectedVersion: approved.version,
      input: {
        kind: 'preference',
        title: 'Dispatch writing',
        category: 'preferences',
        text: correction,
        scope: 'employee',
        target: employeeId,
      },
    })
  ).record
  assert.equal(corrected.status, 'pending')
  assert.deepEqual(retrieve().references, [])
  await assert.rejects(decide('approve', approved), /conflict/)
  const active = await decide('approve', corrected)
  assert(!retrieve().context.includes(feedback))
  assert.deepEqual(retrieve({ thread: randomUUID() }).references, [active.id])
  assert.deepEqual(retrieve({ person: 'alternate' }).references, [])
  assert.deepEqual(retrieve({ orgId: b }).references, [])
  const revised = await run('corrected', active)
  const revoked = await decide('revoke', active)
  assert.equal(revoked.status, 'revoked')
  await service.close()
  service = new Service(home)
  await service.restore()
  assert.deepEqual(retrieve().references, [])
  assert.deepEqual(retrieve({ thread: randomUUID() }).references, [])
  assert.deepEqual(
    (await memory('history', { id: pref.id })).history.map((r) => r.status),
    ['revoked', 'approved', 'pending', 'approved', 'pending'],
  )
  await run('revoked')
  const health = await api('health')
  assert.equal(health.calls, 4)
  const improved =
    learned.metrics.facts === 6 &&
    !learned.metrics.unsupportedDetail &&
    learned.metrics.words < original.metrics.words &&
    learned.metrics.wordsBeforeFact <= original.metrics.wordsBeforeFact &&
    learned.metrics.listLines <= original.metrics.listLines
  console.log(
    JSON.stringify({
      case: 'H',
      model,
      digest: connected.localDigest,
      tokens: health.tokens,
      scopeVerified: true,
      revoked: true,
      improved,
      correctedSubject: revised.metrics.subjectFirst,
      wordsSaved: original.metrics.words - learned.metrics.words,
    }),
  )
  assert(improved, 'No clear improvement on this sample. Inspect all four replies.')
} finally {
  await service?.close()
  await rm(home, { recursive: true, force: true })
}
