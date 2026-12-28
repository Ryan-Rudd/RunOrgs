// Live delegation proof. Only synthetic local work and two narrowly reviewed
// handoffs. The coordinator, not this script, must create both child jobs.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, copyFile, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { grantPayload, shareError } from '../src/resources/knowledgeGrant.ts'
import { loadCompany, observations } from './challenge-company.mjs'

function contentMetrics(calls) {
  const output = calls.at(-1).output
  return {
    analystWords: output.trim().split(/\s+/).length,
    includesLink: /https?:\/\//i.test(output),
    includesInternalReference: /[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}@\d+/i.test(output),
    handoffsRetainingLengthLimit: calls.slice(0, -1).filter((call) => /\b80\s*[- ]?words?\b/i.test(call.output))
      .length,
  }
}
// Reopen a finished ledger read-only, including when a content gate failed.
// Do not run any code or load worker handles from this directory.
if (process.argv[2] === '--inspect') {
  const path = process.argv[3]
  assert.match(path || '', /^qa\/competitive\/delegation-[a-zA-Z0-9]+$/)
  const receipts = JSON.parse(await readFile(join(path, 'receipts.json'), 'utf8'))
  assert.equal(receipts.calls.length, 3)
  const db = new DatabaseSync(join(path, 'control.sqlite'), { readOnly: true })
  try {
    const jobs = db
      .prepare('SELECT data FROM job ORDER BY created,rowid')
      .all()
      .map((row) => JSON.parse(row.data))
    const staff = JSON.parse(db.prepare('SELECT data FROM company').get().data).employees
    assert.equal(jobs.length, 3)
    assert.equal(new Set(jobs.map((j) => j.conversationId)).size, 3)
    assert.equal(new Set(jobs.map((j) => j.employeeId)).size, 3)
    const [first, manager, last] = jobs
    for (const [i, job] of jobs.entries()) {
      assert.equal(job.source, i === 0 ? 'owner' : 'employee')
      assert.equal(job.parentId, jobs[i - 1]?.id)
      assert.equal(job.deadline, first.deadline)
      assert.equal(job.projectId, first.projectId)
      assert.equal(job.status, 'completed')
      assert.equal(job.runtime, 'hermes')
      assert(!job.artifact && !job.desktop && job.usage > 0)
      assert.equal(!!job.knowledge, job === last)
      const employee = staff.find((e) => e.id === job.employeeId)
      assert.equal(employee.managerId, jobs[i - 1]?.employeeId)
      const call = receipts.calls[i]
      assert.equal(call.role, employee.role)
      assert.equal(call.usage, job.usage)
      assert.equal(call.scoped, job === last)
      if (job === last) {
        assert(job.result)
        assert(job.result.includes(call.output.trim()), 'The stored report does not include the worker output.')
        continue
      }
      const review = db.prepare('SELECT state,proposal FROM review WHERE task=?').get(job.id)
      assert.equal(review.state, 'Approved')
      const proposal = JSON.parse(review.proposal)
      assert.equal(proposal.action, 'delegate')
      assert.equal(proposal.employee, jobs[i + 1].employeeId)
      assert.equal(proposal.instructions, jobs[i + 1].text)
      const original = JSON.parse(
        call.output
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, ''),
      )
      assert.equal(original.action, 'delegate')
      assert.equal(original.instructions, proposal.instructions)
      const direct = staff.filter((e) => e.managerId === employee.id)
      assert(
        direct.some(
          (e, k) => e.id === proposal.employee && [e.id, e.name, String(k + 1)].includes(original.employee),
        ),
      )
    }
    const evidence = db.prepare("SELECT task FROM event WHERE json_extract(data,'$.type')='Knowledge'").all()
    assert.equal(evidence.length, 1)
    assert.equal(evidence[0].task, last.id)
    const sha = (text) => createHash('sha256').update(text).digest('hex')
    for (const employee of staff) {
      const sessions = await readdir(
        join(path, 'organizations', sha(first.orgId), 'employees', sha(employee.id), 'sessions'),
      )
      assert.equal(sessions.length, jobs.some((j) => j.employeeId === employee.id) ? 1 : 0)
    }
    for (const branch of ['report-moved', 'ancestor-revoked']) {
      const copy = new DatabaseSync(join(path, branch, 'control.sqlite'), { readOnly: true })
      try {
        assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM job').get().n, 2)
        assert.equal(copy.prepare('SELECT state FROM review WHERE task=?').get(manager.id).state, 'Expired')
        const other = JSON.parse(copy.prepare('SELECT data FROM company').get().data).employees
        if (branch === 'report-moved')
          assert.equal(other.find((e) => e.id === last.employeeId).managerId, first.employeeId)
        else assert.equal(other.find((e) => e.id === first.employeeId).permissions.delegate, false)
      } finally {
        copy.close()
      }
    }
    const billing = db
      .prepare(
        'SELECT COUNT(*) AS turns,SUM(usage) AS tokens,SUM(amountCents) AS cents FROM model_budget WHERE projectId=?',
      )
      .get(first.projectId)
    assert.equal(billing.turns, 3)
    assert.equal(
      billing.tokens,
      jobs.reduce((n, j) => n + j.usage, 0),
    )
    console.log(
      JSON.stringify({
        graph: 'verified',
        closedLedger: true,
        billing,
        needsReview: !!last.needsReview,
        ...contentMetrics(receipts.calls),
        qualityNotes: last.result.split('Review needed · ')[1],
      }),
    )
  } finally {
    db.close()
  }
  process.exit(0)
}

const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
const initial = process.argv.includes('--initial')
assert(
  process.argv.slice(2).every((flag) => flag === '--initial'),
  'Expected --initial, --inspect <folder> or no arguments.',
)
assert(
  checkout &&
    /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint) &&
    /^[a-z0-9_.:-]+$/i.test(model) &&
    !/cloud/i.test(model),
  'Use a trusted Hermes checkout and installed model at an explicit loopback Ollama origin.',
)
await mkdir('qa/competitive', { recursive: true })
const root = await mkdtemp(resolve('qa/competitive/delegation-'))
console.log('Evidence directory', root)
const { api, org: company, ceo, reviewer, research, writer } = await loadCompany(root, true)
const route = { provider: 'Ollama', endpoint, model, ready: true }
const signal = new AbortController().signal
route.localDigest = await api.localDigest(route, signal)
assert(route.localDigest, 'Installed local weights required.')
const probe = await api.discover(root, resolve(checkout))
assert(probe.ready, probe.detail)
route.checkout = probe.checkout

const orgId = company.id
const projectId = company.objectives[0].id
const team = [ceo, reviewer, research]
const deadline = Date.now() + 600000
const evidence = {
  id: randomUUID(),
  name: 'Weave and Arini · dental scheduling evidence',
  at: Date.now(),
  text: [observations[0], observations[1], (initial ? '' : 'Cove Desk pilot only. ') + observations.at(-1)].join(
    '\n',
  ),
  data: { source: 'Workspace', author: 'owner', hermesScope: 'Selected employees', hermesAudience: [research.id] },
}
assert(!shareError(evidence))
evidence.data.hermesShare = createHash('sha256').update(grantPayload(orgId, evidence)).digest('hex')
const marker = 'UNSHARED_INTERNAL_FIXTURE'
const organization = {
  id: orgId,
  name: company.name,
  timezone: 'UTC',
  autonomy: 'Supervised',
  policies: [],
  objective: 'Check the available evidence before committing to a dental office callback service.',
  settings: {
    ...company.settings,
    workerLimit: 1,
    maxChildren: 1,
    employeeDesktop: false,
    knowledgeLimit: 2,
    intelligenceLearning: false,
    intelligenceReview: false,
  },
  knowledge: [
    evidence,
    {
      id: randomUUID(),
      name: 'Weave and Arini',
      at: Date.now(),
      text: marker,
      data: { source: 'Workspace', author: 'owner' },
    },
  ],
  employees: company.employees.map((e) => ({
    id: e.id,
    name: e.name,
    role: e.role,
    managerId: e.managerId,
    status: 'Idle',
    schedule: 'On demand',
    permissions: {
      files: false,
      browse: false,
      computer: false,
      communication: false,
      approval: true,
      delegate: e === ceo || e === reviewer,
      knowledge: true,
    },
    profile: {
      runtime: 'hermes',
      desktopMode: 'none',
      responsibilities:
        e === ceo
          ? 'Assign incoming research to the review manager. Include the research objective and require the manager to assign it to a researcher.'
          : e === reviewer
            ? 'Manage evidence quality. Delegate research to one suitable direct report. Preserve the owner’s length limit and source attribution requirements.'
            : e === research
              ? 'Use only the authorized notes. Cite sources by name. No URLs, internal IDs, tables or sales copy. Separate our own pilot observations from third-party claims. State what remains unknown. Limit your reply to 80 words.'
              : 'Write scripts after review.',
    },
  })),
}
if (initial) {
  organization.employees.find((e) => e.id === reviewer.id).profile.responsibilities =
    'Manage evidence quality. Delegate research to one suitable direct report. Require specific evidence and a clear statement of what remains unknown.'
  organization.employees.find((e) => e.id === research.id).profile.responsibilities =
    'Answer research assignments in plain text from authorized source notes only. Cite each company by name. Distinguish vendor claims from evidence of buyer demand.'
}
const receipts = {
  model,
  brief: initial ? 'original' : 'clarified',
  revision: probe.revision,
  calls: [],
  approvals: [],
  negative: [],
  status: 'incomplete',
}
const blocked = async () => {
  throw Error('No browser, network action or worker is allowed on this path.')
}
const run = async (input) => {
  const actor = team[receipts.calls.length]
  assert.equal(input.employeeId, actor?.id, 'Unexpected worker dispatch')
  assert.equal(input.orgId, orgId)
  assert.equal(input.runtime, 'hermes')
  assert.equal(input.sessionId, undefined)
  assert(!input.apiKey && !input.prompt.includes(marker) && !input.instructions.includes(marker))
  const scoped = input.prompt.includes(evidence.id)
  assert.equal(scoped, actor === research, 'Researcher-only note crossed an assignment boundary')
  for (const source of [observations[0], observations[1], observations.at(-1)])
    assert.equal(input.prompt.includes(source), scoped, 'Source text outside its intended audience')
  assert.equal(await api.localDigest(route, signal), route.localDigest)
  const start = Date.now()
  const result = await api.runEmployee(input)
  assert(result.sessionId && result.text && result.usage > 0)
  assert(!result.text.includes(marker))
  const record = { role: actor.role, scoped, ms: Date.now() - start, usage: result.usage, output: result.text }
  receipts.calls.push(record)
  console.log(JSON.stringify({ ...record, output: undefined, characters: result.text.length }))
  return result
}
const open = (dir = root) =>
  new api.Coordinator(
    dir,
    { close: async () => {}, request: blocked, read: blocked },
    dir === root ? run : blocked,
    () => route,
  )
let c = open()
const job = (id) => c.ledger.job(id, orgId)
const snapshot = () => c.ledger.snapshot(0, '', [orgId], c.partial)
const waitFor = async (id) => {
  const until = Date.now() + 180000
  do {
    c.tick()
    await sleep(100)
    const state = job(id)
    if (state.budgetHeld || ['failed', 'cancelled'].includes(state.status))
      throw Error(state.error || state.summary || state.status)
    if (['completed', 'waiting'].includes(state.status)) return state
  } while (Date.now() < until)
  throw Error('Turn timed out.')
}
const approve = (record) => ({ orgId, id: record.id, version: record.data.version, action: 'approve' })
const negative = async (name, edit, request) => {
  // Each negative case starts from a checkpoint of the same pending real
  // proposal. Never alter the primary ledger, its pending review or the model.
  const directory = join(root, name)
  await mkdir(directory)
  await copyFile(join(root, 'control.sqlite'), join(directory, 'control.sqlite'))
  const branch = open(directory)
  try {
    const other = structuredClone(organization)
    edit(other.employees)
    branch.sync([other])
    await assert.rejects(branch.decision(request), /expired|permissions changed/)
    assert.equal(branch.ledger.list().length, 2)
    assert.equal(
      branch.ledger.snapshot(0, '', [orgId], branch.partial).reviews.find((r) => r.id === request.id)?.status,
      'Expired',
    )
    receipts.negative.push(name)
  } finally {
    await branch.close()
  }
}
const text = initial
  ? 'Delegate a research task now to the Review manager. The manager must delegate the research to one suitable direct report. Request a brief comparison of Weave and Arini for dental scheduling, with one cited fact per vendor and one gap in evidence of buyer demand. Provided sources only. No external contact. Return just your delegation action.'
  : 'Delegate a research task now to the Review manager. The manager must delegate the research to one suitable direct report. Compare Weave and Arini for dental scheduling with one claim per vendor, cited by company name. Identify one buyer demand gap for our own Cove Desk pilot only. Under 80 words. Provided sources only. No links or external contact. Return just your delegation action.'
try {
  c.sync([organization])
  c.ledger.set('limits', { maxWorkers: 1, dailyLimit: 3 })
  c.budget.request(orgId, {
    orgId,
    action: 'configure',
    revision: 0,
    policy: {
      strict: true,
      localCents: 1,
      rules: [{ scope: 'project', target: projectId, period: 'lifetime', limitCents: 3 }],
    },
  })
  // This is the only enqueue in the entire proof.
  const first = c.enqueue({
    orgId,
    id: randomUUID(),
    projectId,
    deadline,
    conversationId: randomUUID(),
    employeeId: ceo.id,
    title: 'Evaluate scheduling evidence',
    text,
  })
  let current = first
  for (let i = 0; i < 2; i++) {
    const from = team[i],
      to = team[i + 1]
    const parent = await waitFor(current)
    assert.equal(parent.status, 'waiting', 'Expected a live delegation request')
    assert.equal(parent.employeeId, from.id)
    assert.equal(parent.deadline, deadline)
    assert.equal(parent.projectId, projectId)
    assert(!parent.desktop && !parent.knowledge)
    const approvals = snapshot().reviews.filter((r) => r.status === 'Pending')
    assert.equal(approvals.length, 1)
    const record = approvals[0]
    assert.equal(record.data.kind, 'delegate')
    assert.equal(record.taskId, parent.id)
    assert.equal(record.employeeId, from.id)
    const handoff = JSON.parse(record.data.body)
    assert.equal(handoff.length, 1)
    const target = handoff[0]
    assert.equal(target.id, to.id)
    assert.equal(target.name, to.name)
    assert.equal(to.managerId, from.id)
    assert.match(target.instructions, /Weave/i)
    assert.match(target.instructions, /Arini/i)
    assert(!/https?:|@|UNSHARED_INTERNAL_FIXTURE/i.test(target.instructions))
    assert.equal(c.ledger.list().length, i + 1, 'No work may start before approval')
    const request = approve(record)
    if (i === 1) {
      await c.close()
      c = undefined
      await negative(
        'report-moved',
        (employees) => {
          employees.find((e) => e.id === research.id).managerId = ceo.id
        },
        request,
      )
      await negative(
        'ancestor-revoked',
        (employees) => {
          employees.find((e) => e.id === ceo.id).permissions.delegate = false
        },
        request,
      )
      c = open()
      assert.equal(job(current).status, 'waiting')
      assert.equal(snapshot().reviews.find((r) => r.id === record.id).data.version, request.version)
    }
    await c.decision(request)
    await assert.rejects(c.decision(request), /already decided/)
    const children = c.ledger.list().filter((j) => j.parentId === current)
    assert.equal(children.length, 1)
    const child = children[0]
    assert.equal(child.employeeId, to.id)
    assert.equal(child.source, 'employee')
    assert.equal(child.text, target.instructions)
    assert.equal(child.status, 'queued')
    assert.equal(child.deadline, deadline)
    assert.equal(child.projectId, projectId)
    assert.equal(job(current).status, 'completed')
    receipts.approvals.push({ from: from.role, to: to.role, replay: 'rejected' })
    current = child.id
  }
  const report = await waitFor(current)
  assert.equal(report.status, 'completed')
  assert.equal(report.employeeId, research.id)
  assert(report.knowledge && !report.desktop)
  const refs = snapshot().events.filter((e) => e.type === 'Knowledge')
  assert.equal(refs.length, 1)
  assert.equal(refs[0].taskId, current)
  assert(refs[0].detail.includes(evidence.id))
  const homes = new Set()
  for (const employee of team) {
    const home = api.hermesIdentity(root, orgId, employee.id, 'identity').home
    assert((await readdir(join(home, 'sessions'))).length)
    homes.add(home)
  }
  assert.equal(homes.size, 3)
  const writerHome = api.hermesIdentity(root, orgId, writer.id, 'identity').home
  assert.equal((await readdir(join(writerHome, 'sessions'))).length, 0)
  await c.close()
  c = open()
  assert.equal(job(current).result, report.result)
  assert.equal(c.ledger.list().length, 3)
  assert.equal(new Set(c.ledger.list().map((j) => j.conversationId)).size, 3)
  assert(c.ledger.list().every((j) => j.status === 'completed' && !j.desktop && !j.artifact))
  assert.deepEqual(
    snapshot().reviews.map((r) => r.status),
    ['Approved', 'Approved'],
  )
  receipts.totals = c.budget.status(orgId).totals
  assert.equal(receipts.totals.turns, 3)
  assert.equal(
    receipts.totals.tokens,
    receipts.calls.reduce((n, call) => n + call.usage, 0),
  )
  receipts.graph = 'passed'
  receipts.review = report.result.split('Review needed · ')[1]
  receipts.content = contentMetrics(receipts.calls)
  assert(!report.needsReview, 'The coordinator flagged the report for owner review.')
  assert.match(report.result, /weave/i)
  assert.match(report.result, /arini/i)
  assert.match(report.result, /24|inbox|call handling/i)
  assert.match(report.result, /hygiene|new patient|online schedul/i)
  assert.match(
    report.result,
    /unknown|no (?:evidence|practice|data|information|proof)|lack|missing|unconfirmed|unclear|not (?:established|available|provide|demonstrat|support|confirm)|gap|neither/i,
  )
  if (!initial) {
    assert.match(report.result, /Cove Desk|our pilot|our own|our trial/i)
    assert(
      !receipts.content.includesLink && !receipts.content.includesInternalReference,
      'Report exposed an unrequested reference.',
    )
    assert(receipts.content.analystWords < 80, 'The analyst exceeded the owner’s word limit.')
  }
  receipts.status = 'passed'
  console.log(
    JSON.stringify({
      status: receipts.status,
      approvals: receipts.approvals,
      negative: receipts.negative,
      totals: receipts.totals,
    }),
  )
} catch (error) {
  receipts.failure = error.message
  throw error
} finally {
  await c?.close()
  await writeFile(join(root, 'receipts.json'), JSON.stringify(receipts, null, 2))
}
