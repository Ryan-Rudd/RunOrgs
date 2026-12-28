// Rehearsal of a week, not elapsed time. Real local workers. No outreach, sales or public release.
import { mkdir, mkdtemp, writeFile, readdir } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { loadCompany, observations } from './challenge-company.mjs'
const checkout = process.env.RUNORGS_TEST_HERMES,
  endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
assert(
  checkout && endpoint && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint) && !/(?:cloud|@|\/\/)/i.test(model),
  'Provide a local Hermes checkout and local Ollama endpoint and weights.',
)
await mkdir('qa/competitive', { recursive: true })
const root = await mkdtemp(resolve('qa/competitive/challenge-'))
console.log('Evidence directory', root)
const { api, org, ceo, research, writer, reviewer } = await loadCompany(root, true)
writer.role = 'Writer and call flow specialist'
const orgId = org.id,
  projectId = org.objectives[0].id
const digest = await api.localDigest({ provider: 'Ollama', model, endpoint }, new AbortController().signal)
assert(digest, 'Local weights required.')
const probe = await api.discover(root, resolve(checkout))
assert(probe.ready, probe.detail)
const route = () => ({
  provider: 'Ollama',
  model,
  endpoint,
  localDigest: digest,
  checkout: probe.checkout,
  ready: true,
})
const started = Date.now()
const denied = async () => {
  throw Error('No browser access in this rehearsal.')
}
const open = () =>
  new api.Coordinator(root, { close: async () => {}, request: denied, read: denied }, api.runHermes, route)
let c = open(),
  drive = new api.CompanyDrive(c.db)
const id = randomUUID
const read = (key) => c.ledger.job(key, orgId)
const receipts = []
const task = (e, title, text, after = [], mode = 'analysis') => ({
  id: id(),
  employeeId: e.id,
  title,
  text,
  mode,
  after,
})
const submit = (work) => c.enqueue({ orgId, projectId, work })
async function waitFor(key) {
  const limit = Date.now() + 240000
  while (Date.now() < limit) {
    c.tick()
    await sleep(250)
    const j = read(key)
    if (['completed', 'waiting'].includes(j.status)) return j
    if (j.budgetHeld || ['failed', 'cancelled'].includes(j.status))
      throw Error(j.title + ' · ' + (j.error || j.summary || j.status))
  }
  throw Error('Worker timeout')
}
async function record(key, name) {
  const j = await waitFor(key)
  assert(j.status === 'completed' && j.result)
  await writeFile(join(root, name + '.md'), j.result)
  const content = Buffer.from(j.result).toString('base64')
  const { file } = drive.request(org, j.employeeId, { action: 'put', name: name + '.md', content })
  const get = (actor) => drive.request(org, actor, { action: 'read', id: file.id }).content
  assert.equal(get(j.employeeId), content)
  const recipient = j.employeeId === ceo.id ? reviewer.id : ceo.id
  assert.throws(() => get(recipient))
  if (!j.needsReview)
    drive.request(org, null, {
      action: 'grant',
      id: file.id,
      scope: 'employee',
      target: recipient,
      permissions: ['view'],
    })
  if (!j.needsReview) assert.equal(get(recipient), content)
  else assert.throws(() => get(recipient))
  receipts.push({
    held: !!j.needsReview,
    name,
    employee: org.employees.find((e) => e.id === j.employeeId).role,
    usage: j.usage,
    characters: j.result.length,
    dependencies: j.work?.sources?.length || 0,
  })
  console.log(name, j.status, j.usage, 'tokens', j.result.slice(0, 115))
  return j
}
async function exerciseDesktop(report) {
  const computers = new api.Computers(() => c)
  const run = (op, fields = {}) => computers.request({ orgId, employeeId: research.id, op, ...fields })
  try {
    computers.sync([org])
    await run('wake')
    for (let i = 0; i < 120; i++) {
      const { status } = await run('status')
      if (status.error) throw Error(status.error)
      if (status.running) break
      await sleep(500)
    }
    const { lease } = await run('take')
    const path = 'Documents/Market-evidence.txt',
      content = Buffer.from(report).toString('base64')
    await run('write', { path, content, lease })
    await run('open', { path, lease })
    assert.equal((await run('read', { path })).content, content)
    await run('return', { lease })
    console.log('Desktop round-trip', Buffer.byteLength(report), 'bytes')
  } finally {
    try {
      await run('forceStop')
      await run('terminate', { confirm: research.name })
    } finally {
      await computers.close()
    }
  }
}
try {
  c.sync([org])
  c.ledger.set('limits', { maxWorkers: 1, dailyLimit: 18 })
  c.budget.request(orgId, {
    orgId,
    action: 'configure',
    revision: 0,
    policy: {
      strict: true,
      localCents: 1,
      rules: [{ scope: 'project', target: projectId, period: 'lifetime', limitCents: 16 }],
    },
  })
  const context = observations.join('\n')
  const first = org.founder.assignments[0]
  const founder = task(
    ceo,
    first.title,
    first.instructions +
      '\n' +
      context +
      '\nCompetitor prices are unknown. Do not invent numbers. Choose a sequence for seven days in under 240 words.',
  )
  submit([founder])
  await record(founder.id, '01-opportunity')
  const analyst = task(
    research,
    'Inspect public evidence',
    context +
      '\nCompare Weave and Arini. Cite each by name and match each to one specific fact in this evidence. Explicitly name one missing fact about demand. Under 110 words.',
  )
  const copy = task(
    writer,
    'Write an interview invitation',
    'Prepare a short unsent interview invitation for the practice manager. Ask about current behavior, avoid claims of demand and never ask about patients. Limit 80 words.',
    [analyst.id],
  )
  const check = task(
    reviewer,
    'Inspect the draft',
    'Inspect the actual invitation against the source report. Identify one weakness and ask for a specific change. Do not rewrite it. Under 90 words.',
    [analyst.id, copy.id],
    'review',
  )
  analyst.required = ['Weave', 'Arini']
  submit([analyst, copy, check])
  const evidence = await record(analyst.id, '02-sources')
  assert.match(evidence.result, /weave/i)
  assert.match(evidence.result, /arini/i)
  await record(copy.id, '03-invitation')
  await record(check.id, '04-review')
  await c.close()
  c = open()
  drive = new api.CompanyDrive(c.db)
  assert.equal(read(check.id).work.sources.length, 2)
  assert.equal(drive.request(org, null, { action: 'list' }).files.length, 4)
  const revision = task(
    writer,
    'Revise with owner constraints',
    'Rewrite the invitation using the review. Owner requires a 10-minute research interview, a single operational question and no identifying information. No claims, no selling. Return the revised email only.',
    [copy.id, check.id],
    'revision',
  )
  const verdict = task(
    ceo,
    'Recommend the next decision',
    'Compare both invitations. What changed? Owner observation: 5 leads, zero replies, zero spend, no sales. State what cannot be concluded and one next decision. No paid work. 100 words maximum.',
    [copy.id, revision.id, check.id],
    'review',
  )
  revision.required = ['10-minute']
  submit([revision])
  let revised = await record(revision.id, '05-revised')
  if (revised.needsReview) {
    console.log('Owner rejected incomplete draft. Authorizing a fresh brief from approved evidence.')
    const correction = {
      ...revision,
      id: id(),
      text: 'Use this exact opening sentence: Could we schedule a 10-minute research interview? Then ask a single specific question about timing of callbacks on weekends. End with "No patient details, please." No commentary.',
    }
    submit([correction])
    revised = await record(correction.id, '05b-revised')
  }
  assert(!revised.needsReview && /10-minute/i.test(revised.result), 'Hold the submission for owner review')
  verdict.after = [copy.id, revised.id, check.id]
  submit([verdict])
  await record(verdict.id, '06-decision')
  const homes = new Set(org.employees.map((e) => api.hermesIdentity(root, orgId, e.id, 'identity').home))
  assert.equal(homes.size, 4)
  for (const home of homes) assert((await readdir(join(home, 'sessions'))).length)
  if (process.argv.includes('--desktop')) await exerciseDesktop(evidence.result)
  const summary = {
    simulation: true,
    model,
    receipts,
    homes: homes.size,
    seconds: (Date.now() - started) / 1000,
    totals: c.budget.status(orgId).totals,
    leads: 5,
    contacts: 0,
    purchases: 0,
  }
  await writeFile(join(root, 'receipts.json'), JSON.stringify(summary, null, 2))
  console.log('Review complete', JSON.stringify(summary))
} finally {
  await c.close()
}
