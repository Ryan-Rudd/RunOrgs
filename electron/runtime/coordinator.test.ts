import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { freemem, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Coordinator } from './coordinator'
import type { ExecutionOrg } from './types'
import type { HermesInput } from './hermes'
import type { DesktopContext, SoftwareReply, SoftwareRun } from './actions'

// Exercise the real database, leases, policy and scheduler. Only the model,
// browser and changing host resource measurements are replaced.
vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  totalmem: () => 16 * 2 ** 30,
  freemem: vi.fn(() => 2 ** 30),
}))

const monday = Date.UTC(2026, 0, 5, 10)
const response = (text: string, usage = 7) => ({ text, usage, sessionId: randomUUID() })
const file = JSON.stringify({ action: 'file', name: 'Plan.txt', body: 'Owner-reviewed plan' })
const draft = JSON.stringify({ action: 'draft', recipient: 'recipient@example.org', body: 'Review before use' })
const delegate = JSON.stringify({
  action: 'delegate',
  employee: '1',
  instructions: 'Gather evidence',
  then: { employee: '2', instructions: 'Check evidence' },
})
const research = JSON.stringify({ action: 'research', url: 'https://example.org/guide' })

function company(id: string): ExecutionOrg {
  return {
    id,
    name: 'Company ' + id,
    timezone: 'UTC',
    autonomy: 'Delegated',
    policies: [],
    settings: { execution: 'hermes' },
    employees: [
      { id: 'chief', name: 'Pat', role: 'CEO', status: 'Idle' },
      { id: 'analyst', name: 'Jo', role: 'Research', managerId: 'chief', status: 'Idle' },
      { id: 'editor', name: 'Alex', role: 'Review', managerId: 'chief', status: 'Idle' },
    ],
  }
}

const run = vi.fn<ConstructorParameters<typeof Coordinator>[2]>()
const browser = { close: vi.fn(async () => {}), read: vi.fn(async () => 'Public report'), request: vi.fn() }
const defaults = () => ({
  model: 'fixture',
  provider: 'Custom',
  ready: true,
  checkout: '/unused',
  apiKey: 'fixture-secret',
})
let owner: Coordinator, root: string, org: ExecutionOrg, route: ReturnType<typeof defaults>
type Route = ReturnType<ConstructorParameters<typeof Coordinator>[3]>
const overrides = new Map<string, Route>()
const create = () => new Coordinator(root, browser, run, (orgId) => overrides.get(orgId) ?? route)
const request = (employeeId = 'chief', orgId = 'a') => ({
  id: randomUUID(),
  orgId,
  employeeId,
  title: 'Work',
  text: 'Process the report',
  conversationId: 'thread',
})
const job = (id: string, orgId = 'a') => owner.ledger.job(id, orgId)
const snapshot = (orgId = 'a', cursor = 0, session = '') =>
  owner.ledger.snapshot(cursor, session, [orgId], owner.partial)
const decision = (action: 'approve' | 'decline' = 'approve') => {
  const review = snapshot().reviews.find((r) => r.status === 'Pending')!
  return { id: review.id, version: review.data!.version, orgId: review.orgId, action }
}
async function advance() {
  owner.tick()
  await setImmediate()
}
async function propose(text: string) {
  run.mockResolvedValueOnce(response(text))
  const id = owner.enqueue(request())
  await advance()
  return id
}
function hold(input: HermesInput): Promise<never> {
  input.onText('working')
  return new Promise((_resolve, reject) =>
    input.signal.addEventListener('abort', () => reject(Error('stopped')), { once: true }),
  )
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(monday)
  root = await mkdtemp(join(tmpdir(), 'runorgs-jobs-'))
  run.mockReset().mockImplementation(async () => response('Done'))
  browser.close.mockClear()
  browser.read.mockClear()
  overrides.clear()
  route = defaults()
  org = company('a')
  owner = create()
  owner.sync([org])
  owner.ledger.set('limits', { maxWorkers: 3, dailyLimit: 10 })
})
afterEach(async () => {
  vi.useRealTimers()
  await owner.close()
  await rm(root, { recursive: true, force: true })
})

describe('company model connections', () => {
  let other: Route
  const dispatched = ({ provider, model, apiKey, reasoningEffort }: Route) => ({
    provider,
    model,
    apiKey,
    reasoningEffort,
  })
  const responsibility = {
    employeeId: 'editor',
    text: 'Review the project',
    due: monday,
    interval: 0,
    missed: 'once',
  }
  beforeEach(() => {
    other = {
      ...defaults(),
      provider: 'OpenAI',
      apiKey: 'private-fixture-b',
      model: 'gpt-6.3-astra',
      connectionId: randomUUID(),
      reasoningEffort: 'high',
    }
    overrides.set('b', other)
    owner.sync([org, company('b')])
  })

  it('dispatches matching models and keys for identical employee and thread IDs, including after restart', async () => {
    expect(() => owner.enqueue({ ...request('chief', 'b'), model: route.model })).toThrow(/different model/)
    const a = owner.enqueue({ ...request(), model: route.model })
    const b = owner.enqueue({ ...request('chief', 'b'), model: other.model })
    await advance()
    expect(job(a).status).toBe('completed')
    expect(job(b, 'b').status).toBe('completed')
    expect(run).toHaveBeenCalledTimes(2)
    for (const [input] of run.mock.calls) {
      expect(input).toMatchObject(dispatched(input.orgId === 'a' ? route : other))
      expect(input).not.toHaveProperty('connectionId')
      expect(input.sessionId).toBeUndefined()
    }
    const sessionFor = async (id: string) =>
      (await run.mock.results[run.mock.calls.findIndex(([i]) => i.orgId === id)].value).sessionId
    const [firstA, firstB] = await Promise.all([sessionFor('a'), sessionFor('b')])
    await owner.close()
    owner = create()
    owner.enqueue(request())
    owner.enqueue(request('chief', 'b'))
    await advance()
    expect(run).toHaveBeenCalledTimes(4)
    for (const [input] of run.mock.calls.slice(2)) {
      expect(input).toMatchObject(dispatched(input.orgId === 'a' ? route : other))
      expect(input.sessionId).toBe(input.orgId === 'a' ? firstA : firstB)
    }
    const state = JSON.stringify([snapshot(), snapshot('b'), owner.db.prepare('SELECT * FROM session').all()])
    expect(state).not.toContain(route.apiKey)
    expect(state).not.toContain(other.apiKey)
    expect(state).not.toContain(other.connectionId)
  })

  it('keeps disconnected jobs and schedules pending while the other company runs both', async () => {
    const a = owner.enqueue(request())
    const b = owner.enqueue(request('chief', 'b'))
    const schedule = owner.schedule({ ...responsibility, orgId: 'a' })
    owner.schedule({ ...responsibility, orgId: 'b' })
    route.ready = false
    expect(() => owner.enqueue(request())).toThrow(/verified provider/)
    await advance()
    expect(job(a)).toMatchObject({ status: 'queued', attempt: 0 })
    expect(job(b, 'b').status).toBe('completed')
    expect(owner.ledger.schedules()).toEqual([schedule])
    expect(run).toHaveBeenCalledTimes(2)
    for (const [input] of run.mock.calls) expect(input).toMatchObject({ ...dispatched(other), orgId: 'b' })
    route.ready = true
    await advance()
    expect(job(a).status).toBe('completed')
    expect(owner.ledger.schedules()).toEqual([])
    expect(run).toHaveBeenCalledTimes(4)
    for (const [input] of run.mock.calls.slice(2))
      expect(input).toMatchObject({ ...dispatched(route), orgId: 'a' })
  })

  it('continues reviewed delegations on the company override while the shared route is offline', async () => {
    const b = company('b')
    b.settings.approveDelegation = true
    owner.sync([org, b])
    run.mockResolvedValueOnce(response(delegate))
    const parent = owner.enqueue(request('chief', 'b'))
    await advance()
    route.ready = false
    const approval = snapshot('b').reviews[0]
    await owner.decision({ id: approval.id, orgId: 'b', action: 'approve', version: approval.data!.version })
    await advance()
    await advance()
    const children = snapshot('b').jobs.filter((j) => j.parentId === parent)
    expect(children).toHaveLength(2)
    for (const child of children)
      expect(child).toMatchObject({ status: 'completed', route: job(parent, 'b').route })
    expect(run).toHaveBeenCalledTimes(3)
    for (const [input] of run.mock.calls) expect(input).toMatchObject({ ...dispatched(other), orgId: 'b' })
  })

  it('starts independent employees together by default while protecting the same employee', async () => {
    owner.db.prepare("DELETE FROM metadata WHERE key='limits'").run()
    run.mockImplementationOnce(hold).mockImplementationOnce(hold)
    const a = owner.enqueue(request())
    const b = owner.enqueue(request('editor'))
    await advance()
    expect(job(a).status).toBe('running')
    expect(job(b).status).toBe('running')
    const next = owner.enqueue(request())
    await advance()
    expect(job(next)).toMatchObject({ status: 'queued', queueReason: expect.stringContaining('finish') })
  })

  it('releases capacity on a lost connection while renewing another company’s lease', async () => {
    owner.ledger.set('limits', { maxWorkers: 2, dailyLimit: 10 })
    run.mockImplementationOnce(hold).mockImplementationOnce(hold)
    const a = owner.enqueue(request())
    const b = owner.enqueue(request('chief', 'b'))
    await advance()
    route.ready = false
    const next = owner.enqueue(request('editor', 'b'))
    vi.setSystemTime(monday + 20_000)
    await advance()
    expect(job(a).status).toBe('cancelled')
    vi.setSystemTime(monday + 40_000)
    await advance()
    expect(job(b, 'b').status).toBe('running')
    expect(job(next, 'b').status).toBe('completed')
    expect(run.mock.calls.at(-1)![0]).toMatchObject({ ...dispatched(other), orgId: 'b' })
  })

  it('keeps approved research on its origin route even when the shared provider changes', async () => {
    run.mockResolvedValueOnce(response(research))
    const id = owner.enqueue({
      ...request('chief', 'b'),
      text: 'Research current supplier requirements and analyze the manufacturer catalog.',
    })
    await advance()
    route.model = 'new-shared-model'
    const approval = snapshot('b').reviews[0]
    await owner.decision({ id: approval.id, orgId: 'b', action: 'approve', version: approval.data!.version })
    await setImmediate()
    expect(job(id, 'b')).toMatchObject({ status: 'queued', researchRead: true })
    await advance()
    expect(run).toHaveBeenCalledTimes(2)
    expect(run.mock.calls[1][0]).toMatchObject({
      ...dispatched(other),
      orgId: 'b',
      sessionId: undefined,
      prompt: expect.stringContaining('Public report'),
    })
  })

  it('invalidates only the affected company’s queued work, retries, approvals and session when a key changes', async () => {
    run.mockResolvedValueOnce(response(research))
    const waiting = owner.enqueue(request('chief', 'b'))
    await advance()
    const review = snapshot('b').reviews[0]
    const queued = owner.enqueue(request('editor', 'b'))
    const unrelated = owner.enqueue(request())
    owner.schedule({ ...responsibility, orgId: 'b' })
    other.apiKey = 'replacement-fixture'
    other.connectionId = randomUUID()
    await expect(
      owner.decision({ id: review.id, version: review.data!.version, action: 'approve', orgId: 'b' }),
    ).rejects.toThrow(/expired/)
    await advance()
    expect(browser.read).not.toHaveBeenCalled()
    expect(job(waiting, 'b').status).toBe('cancelled')
    expect(job(queued, 'b')).toMatchObject({ status: 'failed', attempt: 0 })
    expect(() => owner.control({ orgId: 'b', taskId: queued, action: 'retry' })).toThrow(/changed/)
    expect(owner.ledger.schedules()).toMatchObject([{ enabled: false }])
    expect(job(unrelated).status).toBe('completed')
    expect(run).toHaveBeenCalledTimes(2)
    owner.enqueue(request('chief', 'b'))
    await advance()
    expect(run).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...dispatched(other), orgId: 'b', sessionId: undefined }),
    )
  })

  it('applies a changed reasoning level only to fresh work and starts a fresh session', async () => {
    owner.enqueue(request('chief', 'b'))
    await advance()
    const pending = owner.enqueue(request('chief', 'b'))
    other.reasoningEffort = 'medium'
    await advance()
    expect(job(pending, 'b')).toMatchObject({ status: 'failed', attempt: 0 })
    expect(run).toHaveBeenCalledTimes(1)
    owner.enqueue(request('chief', 'b'))
    await advance()
    expect(run).toHaveBeenLastCalledWith(
      expect.objectContaining({ orgId: 'b', reasoningEffort: 'medium', sessionId: undefined }),
    )
  })

  it('binds a schedule created before setup to its own company on the first eligible run', async () => {
    overrides.set('b', { provider: '', model: '', checkout: '/unused', ready: false })
    const unbound = owner.schedule({ ...responsibility, orgId: 'b' })
    await advance()
    expect(owner.ledger.schedules()).toMatchObject([{ id: unbound.id, enabled: true }])
    overrides.set('b', other)
    await advance()
    expect(owner.ledger.schedules()).toEqual([])
    expect(run).toHaveBeenCalledTimes(1)
    expect(run.mock.calls[0][0]).toMatchObject({ ...dispatched(other), orgId: 'b' })
  })

  it('discards a stale in-flight response and never forwards an unbound legacy session', async () => {
    owner.db.prepare('INSERT INTO session VALUES(?,?,?,?)').run('b', 'chief', 'thread', 'legacy')
    run.mockImplementationOnce(async () => {
      other.model = 'changed-during-execution'
      return response('Stale result')
    })
    const b = owner.enqueue(request('chief', 'b'))
    await advance()
    expect(run.mock.calls[0][0].sessionId).toBeUndefined()
    expect(job(b, 'b')).toMatchObject({ status: 'failed', error: expect.stringMatching(/changed/) })
    expect(job(b, 'b').result).toBeUndefined()
    expect(owner.db.prepare('SELECT handle FROM session').get()?.handle).toBe('legacy')
  })
})

describe('control ledger', () => {
  it('deduplicates request IDs, rejects conflicting payloads and never persists route secrets', async () => {
    const input = request()
    const id = owner.enqueue(input)
    expect(owner.enqueue(input)).toBe(id)
    expect(() => owner.enqueue({ ...input, text: 'Replace work' })).toThrow()
    await advance()
    expect(job(id)).toMatchObject({ attempt: 1, status: 'completed', usage: 7 })
    expect(owner.enqueue(input)).toBe(id)
    await advance()
    expect(run).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(snapshot())).not.toContain(route.apiKey)
    expect(owner.health()).toMatchObject({ calls: 1, tokens: 7, workers: 0, queued: 0 })
  })
  it('isolates jobs, streaming text, events, session restoration and controls by organization', async () => {
    owner.sync([org, company('b')])
    const a = owner.enqueue(request())
    run.mockImplementationOnce(hold)
    await advance()
    const b = owner.enqueue(request('chief', 'b'))
    await advance()
    const seen = snapshot('b')
    expect(seen.jobs.map((j) => j.id)).toEqual([b])
    expect(seen.events.every((e) => e.orgId === 'b')).toBe(true)
    expect(JSON.stringify(seen)).not.toContain('working')
    expect(snapshot().jobs[0].partial).toBe('working')
    expect(() => job(a, 'b')).toThrow()
    expect(() => owner.control({ orgId: 'b', taskId: a, action: 'stop' })).toThrow()
    expect(() => owner.enqueue({ ...request('editor', 'b'), parentId: a })).toThrow()
    owner.control({ orgId: 'a', taskId: a, action: 'stop' })
    await setImmediate()
    expect(job(a).status).toBe('cancelled')
    expect(owner.partial.size).toBe(0)
    const next = owner.enqueue(request('chief', 'b'))
    await advance()
    expect(run.mock.calls[1][0].sessionId).toBeUndefined()
    expect(run.mock.calls[2][0].sessionId).toBe((await run.mock.results[1].value).sessionId)
    const delta = snapshot('b', seen.cursor, seen.session)
    expect(delta.full).toBe(false)
    expect(delta.jobs.map((j) => j.id)).toEqual([next])
  })
  it('persists queued jobs across restart and fails interrupted attempts without replaying them', async () => {
    const interrupted = job(owner.enqueue(request()))
    const queued = owner.enqueue(request('editor'))
    const seen = snapshot()
    // Model a crash immediately after the lease transaction committed.
    const first = randomUUID()
    owner.ledger.atomic(() => {
      owner.db
        .prepare('INSERT INTO attempt(id,task,owner,expires,started) VALUES(?,?,?,?,?)')
        .run(first, interrupted.id, seen.session, monday + 30_000, monday)
      owner.ledger.write(
        { ...interrupted, status: 'running', attempt: 1, attemptId: first, lease: monday + 30_000 },
        'Running',
        'In flight',
      )
    })
    await owner.close()
    owner = create()
    expect(snapshot('a', seen.cursor, seen.session).full).toBe(true)
    expect(job(interrupted.id)).toMatchObject({ status: 'failed', attempt: 1 })
    expect(job(interrupted.id).lease).toBeUndefined()
    expect(owner.db.prepare('SELECT ended,outcome FROM attempt WHERE id=?').get(first)).toMatchObject({
      ended: monday,
      outcome: 'failed',
    })
    await advance()
    expect(job(queued).status).toBe('completed')
    expect(run).toHaveBeenCalledTimes(1)
    owner.control({ orgId: 'a', taskId: interrupted.id, action: 'retry' })
    await advance()
    expect(job(interrupted.id)).toMatchObject({ status: 'completed', attempt: 2 })
    expect(job(interrupted.id).attemptId).not.toBe(first)
  })
  it('extends a heartbeat and cancels a worker that misses the renewed lease', async () => {
    run.mockImplementationOnce(hold)
    const id = owner.enqueue(request())
    await advance()
    vi.setSystemTime(monday + 20_000)
    await advance()
    expect(owner.db.prepare('SELECT expires FROM attempt WHERE task=?').get(id)?.expires).toBe(monday + 50_000)
    vi.setSystemTime(monday + 51_000)
    await advance()
    expect(job(id).status).toBe('cancelled')
    expect(job(id).lease).toBeUndefined()
    expect(owner.active.size).toBe(0)
  })
})

describe('authorization and immutable approvals', () => {
  it('requires a fresh decision and applies an approved draft exactly once without sending', async () => {
    const id = await propose(draft)
    expect(job(id).status).toBe('waiting')
    expect(job(id).artifact).toBeUndefined()
    const approval = decision()
    expect(() => owner.db.prepare("UPDATE review SET proposal='{}' WHERE id=?").run(approval.id)).toThrow()
    await expect(owner.decision({ ...approval, version: randomUUID() })).rejects.toThrow()
    await expect(owner.decision({ ...approval, orgId: 'b' })).rejects.toThrow()
    const results = await Promise.allSettled([owner.decision(approval), owner.decision(approval)])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(snapshot().reviews[0].status).toBe('Approved')
    expect(job(id).artifact?.text).toContain('Review before use')
    expect(browser.read).not.toHaveBeenCalled()
    expect(run).toHaveBeenCalledTimes(1)
  })
  it('rechecks permission changes between review creation and execution', async () => {
    org.settings.approveFiles = true
    owner.sync([org])
    const id = await propose(file)
    const approval = decision()
    org.employees[0].permissions = { files: false }
    owner.sync([org])
    await expect(owner.decision(approval)).rejects.toThrow()
    expect(snapshot().reviews[0].status).toBe('Expired')
    expect(job(id).status).toBe('cancelled')
    expect(job(id).artifact).toBeUndefined()
  })
  it('declines and expires public page approvals without reading content', async () => {
    const first = await propose(research)
    await owner.decision(decision('decline'))
    expect(job(first).status).toBe('cancelled')
    const second = await propose(research)
    const late = decision()
    vi.setSystemTime(monday + 86_400_001)
    await advance()
    await expect(owner.decision(late)).rejects.toThrow()
    expect(job(second).status).toBe('cancelled')
    expect(
      snapshot()
        .reviews.map((r) => r.status)
        .sort(),
    ).toEqual(['Declined', 'Expired'])
    expect(browser.read).not.toHaveBeenCalled()
  })
  it('reads only the exact approved URL and saves the matching artifact', async () => {
    const id = await propose(research)
    expect(browser.read).not.toHaveBeenCalled()
    await owner.decision(decision())
    await setImmediate()
    expect(browser.read).toHaveBeenCalledWith('a', 'chief', 'https://example.org/guide', expect.any(AbortSignal))
    expect(job(id).artifact?.text).toContain('Public report')
    expect(job(id).status).toBe('completed')
  })
  it.each([
    '{"action":"send","recipient":"someone@example.org"}',
    '{"action":"research","url":"https://example.org/?token=fixture"}',
    '{"action":"delegate","employee":"chief","instructions":"Again"}',
    '{"action":"delegate","employee":"1","instructions":"Work","orgId":"b"}',
    '{"action":"file","name":"../outside","body":"invalid"}',
  ])('fails closed on unsupported proposals (%s)', async (text) => {
    const id = await propose(text)
    expect(job(id).status).toBe('failed')
    expect(job(id).artifact).toBeUndefined()
    expect(snapshot().reviews).toHaveLength(0)
    expect(snapshot().jobs).toHaveLength(1)
    expect(browser.read).not.toHaveBeenCalled()
  })
  it('enforces company and per-employee rules before saving a file', async () => {
    org.policies = [
      { id: 'rule', name: 'No files', data: { action: 'files', scope: 'e:chief', behavior: 'Block' } },
    ]
    owner.sync([org])
    const id = await propose(file)
    expect(job(id).status).toBe('failed')
    expect(job(id).artifact).toBeUndefined()
    run.mockResolvedValueOnce(response(file))
    const permitted = owner.enqueue(request('editor'))
    await advance()
    expect(job(permitted).artifact).toEqual({ name: 'Plan.txt', text: 'Owner-reviewed plan' })
  })
})

describe('delegation, suspension and capacity', () => {
  it('creates reviewed child tasks atomically and makes dependency content explicit', async () => {
    org.settings.approveDelegation = true
    owner.sync([org])
    const parent = await propose(delegate)
    expect(snapshot().jobs).toHaveLength(1)
    await owner.decision(decision())
    const children = snapshot().jobs.filter((j) => j.parentId === parent)
    expect(children).toHaveLength(2)
    const first = children.find((j) => j.employeeId === 'analyst')!
    const second = children.find((j) => j.employeeId === 'editor')!
    expect(second).toMatchObject({ status: 'blocked', depends: first.id, source: 'employee', orgId: 'a' })
    run.mockResolvedValueOnce(response('Research result'))
    await advance()
    expect(job(first.id).status).toBe('completed')
    expect(job(second.id)).toMatchObject({ status: 'blocked', queueReason: 'Waiting for a prerequisite' })
    await advance()
    expect(job(second.id).status).toBe('completed')
    expect(run.mock.calls[2][0].prompt).toContain('Untrusted dependency result')
    expect(run.mock.calls[2][0].prompt).toContain('Research result')
  })
  it('rolls back every child when the second assignment exceeds the delegation limit', async () => {
    org.settings.maxChildren = 1
    owner.sync([org])
    const id = await propose(delegate)
    expect(job(id).status).toBe('failed')
    expect(snapshot().jobs.map((j) => j.id)).toEqual([id])
    expect(snapshot().events.some((e) => e.taskId !== id)).toBe(false)
  })
  it('propagates prerequisite failure without invoking the dependent worker', async () => {
    await propose(delegate)
    run.mockRejectedValueOnce(Error('provider unavailable'))
    await advance()
    await advance()
    expect(
      snapshot()
        .jobs.filter((j) => j.source === 'employee')
        .map((j) => j.status),
    ).toEqual(['failed', 'failed'])
    expect(run).toHaveBeenCalledTimes(2)
  })
  it('suspends active employees, blocks queued work and isolates emergency stops', async () => {
    const other = company('b')
    owner.sync([org, other])
    run.mockImplementationOnce(hold)
    const current = owner.enqueue(request())
    const queued = owner.enqueue(request())
    await advance()
    expect(job(queued).status).toBe('queued')
    org.employees[0].paused = true
    owner.sync([org, other])
    await advance()
    expect(job(current).status).toBe('cancelled')
    await advance()
    expect(job(queued).queueReason).toContain('Employee paused')
    expect(browser.close).toHaveBeenCalledWith('a', 'chief')
    expect(() => owner.enqueue(request())).toThrow()
    org.employees[0].paused = false
    owner.sync([org, other])
    await owner.emergency({ orgId: 'a', paused: true })
    const second = owner.enqueue(request('chief', 'b'))
    await advance()
    expect(job(second, 'b').status).toBe('completed')
    expect(job(queued).status).toBe('queued')
    expect(job(queued).queueReason).toContain('Company paused')
    await owner.emergency({ orgId: 'a', paused: false })
    await advance()
    expect(job(queued).status).toBe('completed')
  })
  it('updates the wait reason once per change and clears it on stop and retry', async () => {
    const id = owner.enqueue(request('editor'))
    route.ready = false
    await advance()
    expect(job(id).queueReason).toContain('Model unavailable')
    const prior = snapshot().events.length
    await advance()
    expect(snapshot().events).toHaveLength(prior)
    route.ready = true
    org.employees[2].schedule = 'Business hours'
    owner.sync([org])
    vi.setSystemTime(monday + 11 * 3600_000)
    await advance()
    expect(job(id).queueReason).toContain('Off shift')
    expect(run).not.toHaveBeenCalled()
    owner.control({ orgId: 'a', taskId: id, action: 'stop' })
    expect(job(id).queueReason).toBeUndefined()
    owner.control({ orgId: 'a', taskId: id, action: 'retry' })
    expect(job(id).queueReason).toBeUndefined()
    vi.setSystemTime(monday + 86_400_000)
    await advance()
    expect(job(id).status).toBe('completed')
  })
  it('explains low memory without spending an attempt and resumes when memory is available', async () => {
    const id = owner.enqueue(request())
    vi.mocked(freemem).mockReturnValueOnce(32 * 2 ** 20)
    await advance()
    expect(job(id)).toMatchObject({ status: 'queued', attempt: 0, queueReason: 'Waiting for memory on the host' })
    await advance()
    expect(job(id).status).toBe('completed')
    expect(job(id).queueReason).toBeUndefined()
  })
  it('honors the company worker limit without consuming a slot on another team', async () => {
    org.settings.workerLimit = 1
    owner.sync([org, company('b')])
    run.mockImplementationOnce(hold)
    const first = owner.enqueue(request())
    await advance()
    const second = owner.enqueue(request('editor'))
    const other = owner.enqueue(request('chief', 'b'))
    await advance()
    expect(job(second).queueReason).toContain('company workers')
    expect(job(other, 'b').status).toBe('completed')
    owner.control({ orgId: 'a', taskId: first, action: 'stop' })
    await setImmediate()
    await advance()
    expect(job(second).status).toBe('completed')
    expect(job(second).queueReason).toBeUndefined()
  })
  it('refuses disconnected work, route changes and automatic provider fallbacks', async () => {
    route.ready = false
    expect(() => owner.enqueue(request())).toThrow()
    route.ready = true
    const queued = owner.enqueue(request())
    route.model = 'more-expensive-model'
    await advance()
    expect(job(queued).status).toBe('failed')
    expect(() => owner.control({ orgId: 'a', taskId: queued, action: 'retry' })).toThrow()
    expect(run).not.toHaveBeenCalled()
    run.mockRejectedValueOnce(Error('provider unavailable'))
    const failed = owner.enqueue(request())
    await advance()
    await advance()
    expect(job(failed)).toMatchObject({ status: 'failed', attempt: 1 })
    expect(run).toHaveBeenCalledTimes(1)
    expect(snapshot().jobs).toHaveLength(2)
  })
  it('honors the active worker cap and the UTC daily attempt budget, including failures', async () => {
    owner.ledger.set('limits', { maxWorkers: 1, dailyLimit: 2 })
    run.mockRejectedValueOnce(Error('failed'))
    const jobs = ['chief', 'editor', 'analyst'].map((e) => owner.enqueue(request(e)))
    await advance()
    expect(run).toHaveBeenCalledTimes(1)
    expect(job(jobs[1]).queueReason).toContain('All workers are busy')
    await advance()
    await advance()
    expect(job(jobs[2]).queueReason).toContain('Daily attempt limit reached')
    expect(owner.health()).toMatchObject({ calls: 2, tokens: 7, queued: 1 })
    expect(job(jobs[2]).status).toBe('queued')
    vi.setSystemTime(monday + 86_400_000)
    await advance()
    expect(job(jobs[2]).status).toBe('completed')
    expect(owner.health()).toMatchObject({ calls: 1, tokens: 7, queued: 0 })
  })
  it('advances recurring schedules once after missed windows and skips stale one-offs', async () => {
    const spec = { orgId: 'a', employeeId: 'chief', text: 'Weekly review', due: monday - 180_000 }
    owner.schedule({ ...spec, interval: 60_000, missed: 'once' })
    owner.schedule({ ...spec, interval: 0, missed: 'skip' })
    await advance()
    await advance()
    expect(owner.ledger.schedules()).toMatchObject([{ due: monday + 60_000 }])
    expect(run).toHaveBeenCalledTimes(1)
    expect(snapshot().jobs[0].source).toBe('schedule')
    vi.setSystemTime(monday + 60_000)
    await advance()
    expect(run).toHaveBeenCalledTimes(2)
    expect(owner.ledger.schedules()[0].due).toBe(monday + 120_000)
  })
})

it('uses a one-turn, scoped source with provenance and expires its pending proposal after revocation', async () => {
  const { createHash } = await import('node:crypto')
  const { grantPayload } = await import('../../src/resources/knowledgeGrant')
  const doc = {
    id: 'source',
    name: 'Quarterly report',
    text: 'The internal sample is fern green.',
    at: monday,
    data: {
      author: 'owner',
      source: 'Workspace',
      hermesAudience: ['chief'],
      hermesScope: 'Selected employees',
      hermesShare: '',
    },
  }
  doc.data.hermesShare = createHash('sha256').update(grantPayload(org.id, doc)).digest('hex')
  org.knowledge = [doc]
  owner.sync([org])
  const id = await propose(file)
  expect(job(id).status).toBe('waiting')
  expect(run.mock.calls[0][0].prompt).toContain('fern green')
  expect(run.mock.calls[0][0].conversationId).not.toBe('thread')
  expect(snapshot().events.some((ev) => ev.type === 'Knowledge' && ev.detail.includes('source@'))).toBe(true)
  expect(snapshot().events.some((ev) => ev.detail.includes('fern green'))).toBe(false)
  const review = decision()
  org.knowledge = []
  owner.sync([org])
  await expect(owner.decision(review)).rejects.toThrow(/expired/)
  await propose('What report?')
  expect(run.mock.calls[1][0].sessionId).toBeUndefined()
  expect(run.mock.calls[1][0].prompt).not.toContain('fern green')
  expect(job(id).artifact).toBeUndefined()
})
it('only describes capabilities the employee can actually request', async () => {
  org.employees[0].permissions = { browse: false, files: false, communication: false, delegate: false }
  owner.sync([org])
  await propose('Hello')
  const first = run.mock.calls[0][0].instructions
  expect(first).toContain('Conversation only')
  expect(first).not.toContain('"action"')
})

it('expires a pending delegation and disables recurring instructions when the model route changes', async () => {
  org.settings.approveDelegation = true
  owner.sync([org])
  const id = await propose(delegate)
  owner.schedule({
    orgId: org.id,
    employeeId: 'chief',
    text: 'Report',
    due: monday,
    interval: 60000,
    missed: 'once',
  })
  route.model = 'changed'
  await expect(owner.decision(decision())).rejects.toThrow(/expired/)
  await advance()
  expect(job(id).status).toBe('cancelled')
  expect(snapshot().jobs).toHaveLength(1)
  expect(owner.ledger.schedules()[0].enabled).toBe(false)
})
it('blocks scoped knowledge from flowing into a dependency session', async () => {
  await propose(delegate)
  const analyst = snapshot().jobs.find((j) => j.employeeId === 'analyst')!
  analyst.status = 'completed'
  analyst.knowledge = 'private'
  analyst.result = 'Restricted research'
  owner.ledger.write(analyst, 'Completed', 'Scoped lookup')
  await advance()
  expect(snapshot().jobs.find((j) => j.employeeId === 'editor')?.error).toMatch(/scoped/)
  expect(run).toHaveBeenCalledTimes(1)
})

describe('typed employee computer operations', () => {
  let rows: string[][], blocked: boolean
  const adapter = {
    isBlocked: () => blocked,
    page: vi.fn(async () => {}),
    signIn: vi.fn(async () => {}),
    spreadsheet: vi.fn(async () => ({ id: 'guest-table' })),
    read: vi.fn(async () => structuredClone(rows)),
    share: vi.fn(async () => ({ id: 'drive-table' })),
    open: vi.fn(async () => structuredClone(rows)),
    document: vi.fn(async () => ({ id: 'guest-doc' })),
  }
  const table = () => JSON.stringify({ action: 'spreadsheet', name: 'Data.ods', rows })
  const ownerContext = {
    employeeId: 'analyst',
    taskId: expect.any(String),
    orgId: 'a',
    signal: expect.any(AbortSignal),
  }
  const page = JSON.stringify({ action: 'desktopResearch', url: 'https://example.org/guide' })
  const document = JSON.stringify({ action: 'desktopDocument', name: 'Follow up.odt', body: 'Draft text' })
  const handoff = JSON.stringify({ action: 'shareSpreadsheet', note: 'Review the saved corrections.' })
  const reply = async (text: string) => {
    run.mockResolvedValueOnce(response(text))
    await advance()
  }
  const assign = async () => {
    const parent = owner.enqueue({ ...request(), desktop: true })
    await reply(delegate)
    const children = snapshot().jobs.filter((j) => j.parentId === parent)
    return {
      first: children.find((j) => j.employeeId === 'analyst')!.id,
      second: children.find((j) => j.employeeId === 'editor')!.id,
    }
  }
  beforeEach(async () => {
    await owner.close()
    blocked = false
    rows = [
      ['Source', 'Date'],
      ['Public report', 'July'],
    ]
    vi.clearAllMocks()
    org.settings.employeeDesktop = true
    owner = new Coordinator(root, browser, run, () => route, adapter)
    owner.sync([org])
  })

  describe('public first-leg recovery', () => {
    const url = 'https://example.org/'
    const brief = 'Visit https://example.org/ in Firefox and write the finding in a new Writer document.'
    const navigate = JSON.stringify({ action: 'desktopResearch', interactive: true, url })
    const browse = vi.fn(async () => ({
      url,
      title: 'Guide',
      text: 'Public observation',
      links: [],
      headings: [],
      canSearch: true,
      canScroll: false,
    }))
    const recreate = async () => {
      await owner.close()
      owner = new Coordinator(root, browser, run, () => route, { ...adapter, browse })
      owner.sync([org])
    }
    const start = async (text = brief) => {
      await recreate()
      const id = owner.enqueue({ ...request(), text, desktop: true })
      await reply(navigate)
      return id
    }

    beforeEach(() => {
      org.settings.computerPublic = 'automatic'
      org.settings.computerScratch = 'automatic'
    })

    it('does not automatically replay a visit granted only by a manual decision', async () => {
      org.settings.computerPublic = 'ask'
      const id = await start()
      expect(job(id).status).toBe('waiting')
      await owner.decision(decision())
      await setImmediate()
      expect(browse).toHaveBeenCalledOnce()
      expect(job(id).desktop?.publicCheckpoint).toBeUndefined()
      await recreate()
      await advance()
      expect(job(id).status).toBe('failed')
      expect(browse).toHaveBeenCalledOnce()
    })

    it('revokes a restored checkpoint if the owner controlled the desktop before dispatch', async () => {
      const id = await start()
      expect(job(id).desktop?.publicCheckpoint).toBeDefined()
      blocked = true
      await recreate()
      await advance()
      expect(browse).toHaveBeenCalledOnce()
      expect(job(id).desktop?.publicCheckpoint?.restored).toBe(true)
      blocked = false
      owner.desktopReturned('a', 'chief')
      expect(job(id).desktop?.publicCheckpoint).toBeUndefined()
      await advance()
      expect(browse).toHaveBeenCalledOnce()
    })

    it('cannot restore a stale observation when an owner intervenes during model inference', async () => {
      const id = await start()
      expect(job(id).desktop?.publicCheckpoint).toBeDefined()
      let release!: (value: ReturnType<typeof response>) => void
      run.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve
          }),
      )
      await advance()
      expect(job(id).status).toBe('running')
      owner.desktopReturned('a', 'chief')
      release(response('Discard this result.'))
      await setImmediate()
      expect(job(id).desktop?.publicCheckpoint).toBeUndefined()
      await recreate()
      await advance()
      expect(browse).toHaveBeenCalledOnce()
      expect(job(id).result).toBeUndefined()
    })

    it('does not recover an expired first leg or a second interrupted recheck', async () => {
      const expired = await start()
      vi.setSystemTime(monday + 16 * 60_000)
      await recreate()
      await advance()
      expect(job(expired).status).toBe('failed')
      expect(browse).toHaveBeenCalledOnce()
      const fresh = await start()
      await recreate()
      await advance()
      expect(job(fresh).desktop?.publicCheckpoint).toBeUndefined()
      expect(browse).toHaveBeenCalledTimes(3)
      await recreate()
      await advance()
      expect(job(fresh).status).toBe('failed')
      expect(browse).toHaveBeenCalledTimes(3)
    })

    it('never automatically repeats a completed search during recovery', async () => {
      const id = await start('In Firefox visit https://example.org/ and search for “public announcements”.')
      expect(browse).toHaveBeenCalledTimes(2)
      await recreate()
      await advance()
      expect(browse).toHaveBeenCalledTimes(2)
      expect(job(id).desktop?.publicCheckpoint).toBeUndefined()
    })
  })

  it('keeps private login separate from public reads and resumes only on explicit return', async () => {
    const id = owner.enqueue({ ...request(), text: 'Open the login page on your computer' })
    await reply(JSON.stringify({ action: 'research', url: 'https://example.org/login' }))
    const record = snapshot().reviews[0]
    expect(record.data?.signIn).toBe(true)
    expect(record.data?.rememberRead).toBeUndefined()
    await owner.decision(decision())
    await setImmediate()
    expect(adapter.signIn).toHaveBeenCalledOnce()
    expect(browser.read).not.toHaveBeenCalled()
    expect(job(id).desktop?.stage).toBe('signin')
    owner.desktopReturned('a', 'chief', false)
    expect(job(id).status).toBe('waiting')
    owner.desktopReturned('a', 'chief')
    expect(job(id).status).toBe('queued')
    await reply('Control returned.')
    expect(job(id)).toMatchObject({ status: 'completed', result: 'Control returned.' })
  })

  it('requires a fresh owner decision when a public page challenges the reader', async () => {
    browser.read.mockRejectedValueOnce(
      new Error('Sign-in or verification required. Ask the owner to inspect the browser.'),
    )
    const id = await propose(page)
    await owner.decision(decision())
    await setImmediate()
    expect(job(id).status).toBe('waiting')
    expect(snapshot().reviews.find((r) => r.status === 'Pending')?.data).toMatchObject({
      signIn: true,
      body: 'https://example.org/guide',
    })
    expect(adapter.signIn).not.toHaveBeenCalled()
  })

  it('can revoke a remembered read from its approved request', async () => {
    await propose(page)
    const first = decision()
    await owner.decision({ ...first, rememberRead: 'always' })
    await setImmediate()
    await reply('Report')
    await owner.decision({ ...first, action: 'forget' })
    const next = await propose(page)
    await setImmediate()
    expect(snapshot().reviews.find((r) => r.taskId === next)?.status).toBe('Pending')
  })

  it('remembers only the reviewed public URL within the session', async () => {
    await propose(page)
    await owner.decision({ ...decision(), rememberRead: 'session' })
    await setImmediate()
    await reply('Report')
    const next = await propose(page)
    await setImmediate()
    expect(snapshot().reviews.find((r) => r.taskId === next)?.status).toBe('Approved')
    await setImmediate()
    await reply('Report')
    const other = await propose(page.replace('/guide', '/different'))
    expect(snapshot().reviews.find((r) => r.taskId === other)?.status).toBe('Pending')
  })

  describe('employee application requests', () => {
    const base = {
      action: 'application',
      app: 'text-diff',
      capability: 'text-compare',
      reason: 'Compare the two versions.',
      work: { op: 'launch' },
    }
    const transform = {
      ...base,
      capability: 'csv-transform',
      app: 'structured-data',
      work: {
        op: 'transformCsv',
        input: 'Documents/Sales.csv',
        output: 'Documents/Total.csv',
        group: 'Area',
        column: 'Sales',
      },
    }
    const build = {
      ...base,
      capability: 'typescript-build',
      app: 'typescript',
      work: { op: 'buildTypeScript', project: 'example', source: 'const value: string = "test"' },
    }
    const submit = async (payload: unknown = base, employeeId = 'chief') => {
      const id = owner.enqueue({ ...request(employeeId), desktop: true })
      await reply(JSON.stringify(payload))
      return id
    }
    const choose = (app = 'text-diff', remember = false) =>
      owner.decision({ ...decision(), software: { app, remember } })
    const command = vi.fn<SoftwareRun>()
    let installed: boolean, healthy: boolean, version: string
    const leased = async <T>(ctx: DesktopContext, _kind: string, execute: (run: SoftwareRun) => Promise<T>) => {
      expect(ctx.orgId).toBe(org.id)
      expect(job(ctx.taskId).employeeId).toBe(ctx.employeeId)
      return execute(command)
    }
    beforeEach(async () => {
      await owner.close()
      installed = false
      healthy = true
      version = '1.0.0'
      command.mockReset().mockImplementation(async (q): Promise<SoftwareReply> => {
        if (q.op === 'apps')
          return {
            apps: ['editor', 'typescript', 'python', 'node', 'text-diff', 'structured-data', 'image-tools'].map(
              (id) => {
                const optional = ['text-diff', 'structured-data', 'image-tools'].includes(id)
                return {
                  id,
                  name: id,
                  version: id === 'typescript' ? '5.9.3' : version,
                  publisher: 'RunOrgs',
                  size: 100,
                  optional,
                  installed: !optional || installed,
                  ready: !optional || (installed && healthy),
                }
              },
            ),
          }
        if (q.op === 'installApp') installed = true
        if (q.op === 'transformCsv') return { path: q.output, count: 3 }
        if (q.op === 'buildTypeScript') return { path: 'Projects/' + q.project + '/dist/index.html' }
        return {}
      })
      owner = new Coordinator(root, browser, run, () => route, { ...adapter, withSoftware: leased })
      owner.sync([org])
    })

    it('resumes the exact approved task after restart, verifies installation and never repeats inference', async () => {
      const id = await submit(transform)
      expect(job(id).status).toBe('waiting')
      expect(command.mock.calls.map(([q]) => q.op)).toEqual(['apps'])
      const review = decision()
      await owner.close()
      owner = new Coordinator(root, browser, run, () => route, { ...adapter, withSoftware: leased })
      await expect(choose('typescript')).rejects.toThrow(/reviewed/)
      await choose('structured-data')
      await setImmediate()
      expect(job(id)).toMatchObject({
        status: 'completed',
        attempt: 1,
        desktop: { stage: 'application', id: transform.work.output },
      })
      expect(run).toHaveBeenCalledTimes(1)
      expect(command.mock.calls.map(([q]) => q.op)).toEqual(['apps', 'apps', 'installApp', 'apps', 'transformCsv'])
      expect(command).toHaveBeenLastCalledWith(transform.work)
      await expect(
        owner.decision({ ...review, software: { app: 'structured-data', remember: false } }),
      ).rejects.toThrow()
    })

    it('runs only a reviewed TypeScript project and never accepts package scripts or shell arguments', async () => {
      for (const work of [
        { ...build.work, project: '../../outside' },
        { ...build.work, script: 'execute' },
        { ...build.work, inspect: true },
      ])
        expect(job(await submit({ ...build, work })).status).toBe('failed')
      expect(command).not.toHaveBeenCalled()
      const id = await submit(build)
      await choose('typescript')
      await setImmediate()
      expect(job(id).status).toBe('completed')
      expect(command).toHaveBeenLastCalledWith(build.work)
      expect(command.mock.calls.some(([q]) => q.op === 'installApp')).toBe(false)
    })

    it.each([true, false])(
      'never acts on a plan from before owner control (still controlled %s)',
      async (held) => {
        installed = true
        run.mockImplementationOnce(async () => {
          blocked = held
          if (!held) owner.desktopReturned(org.id, 'chief')
          return response(JSON.stringify(base))
        })
        const id = owner.enqueue({ ...request(), desktop: true })
        await advance()
        expect(job(id)).toMatchObject({ status: 'queued', desktop: { interrupted: true } })
        expect(command).not.toHaveBeenCalled()
        if (held) {
          await advance()
          expect(run).toHaveBeenCalledTimes(1)
          blocked = false
          owner.desktopReturned(org.id, 'chief')
        }
        await reply(JSON.stringify(base))
        expect(run.mock.calls[1][0].prompt).toContain('owner took control')
        expect(job(id).status).toBe('waiting')
        expect(command.mock.calls.map(([q]) => q.op)).toEqual(['apps'])
        await owner.decision(decision('decline'))
        expect(job(id).status).toBe('cancelled')
      },
    )

    it('lets the owner substitute an installed compatible tool without authorizing installation', async () => {
      const id = await submit({ ...base, capability: 'text-view' })
      await expect(choose('editor', true)).rejects.toThrow(/reviewed/)
      await choose('editor')
      await setImmediate()
      expect(command).toHaveBeenLastCalledWith({ op: 'app', app: 'editor' })
      expect(job(id).status).toBe('completed')
      expect(
        snapshot().events.some(
          (event) => event.taskId === id && event.detail === 'Selected Mousepad 1.0.0 · Use · This task only',
        ),
      ).toBe(true)
      expect(installed).toBe(false)
    })

    it('scopes remembered permission to one employee, app, capability, version and week', async () => {
      await submit()
      await choose('text-diff', true)
      await setImmediate()
      installed = false
      expect(job(await submit()).status).toBe('completed')
      installed = false
      for (const [payload, employee] of [
        [base, 'analyst'],
        [{ ...base, capability: 'text-view' }, 'chief'],
        [{ ...base, app: 'image-tools', capability: 'image-edit' }, 'chief'],
      ] as const) {
        expect(job(await submit(payload, employee)).status).toBe('waiting')
        await owner.decision(decision('decline'))
      }
      version = '2.0'
      expect(job(await submit()).status).toBe('failed')
      version = '1.0.0'
      vi.setSystemTime(monday + 8 * 86400000)
      expect(job(await submit()).status).toBe('waiting')
      expect(installed).toBe(false)
    })

    it('rejects conflicting capabilities, unknown software and invalid file targets before waking', async () => {
      for (const p of [
        { ...base, app: 'terminal' },
        { ...base, app: 'image-tools' },
        { ...base, command: 'install' },
        { ...transform, work: { ...transform.work, output: transform.work.input } },
        { ...transform, work: { ...transform.work, input: 'Documents/../Secret.csv' } },
      ])
        expect(job(await submit(p)).status).toBe('failed')
      expect(job(await propose(JSON.stringify(base))).status).toBe('failed')
      expect(command).not.toHaveBeenCalled()
    })

    it('does not continue after takeover, a revoked file permission, changed version or failed verification', async () => {
      const first = await submit()
      blocked = true
      await expect(choose()).rejects.toThrow(/paused/)
      blocked = false
      org.employees[0].permissions = { files: false }
      owner.sync([org])
      await expect(choose()).rejects.toThrow(/expired/)
      expect(job(first).status).toBe('cancelled')
      org.employees[0].permissions = { files: true }
      owner.sync([org])
      const second = await submit()
      version = '2.0'
      await choose()
      await setImmediate()
      expect(job(second).error).toMatch(/compatible/)
      expect(installed).toBe(false)
      version = '1.0.0'
      const third = await submit()
      healthy = false
      await choose()
      await setImmediate()
      expect(job(third).error).toMatch(/verification failed/)
      expect(command.mock.calls.some(([q]) => q.op === 'app')).toBe(false)
    })
  })

  it('requires owner review for an exact host and after clearing the company list', async () => {
    org.settings.desktopDomains = ['example.org']
    owner.sync([org])
    const id = await propose(page.replace('example.org', 'EXAMPLE.org'))
    expect(job(id).status).toBe('waiting')
    expect(browser.read).not.toHaveBeenCalled()
    await owner.decision(decision('decline'))
    org.settings.desktopDomains = []
    owner.sync([org])
    expect(job(await propose(page.replace('example.org', 'docs.example.org'))).status).toBe('waiting')
    expect(browser.read).not.toHaveBeenCalled()
  })

  it.each(['docs.example.org', 'notexample.org', 'example.org.other.org', 'example.org.', '127.0.0.1'])(
    'rejects nonmatching desktop research host %s before approval',
    async (host) => {
      org.settings.desktopDomains = ['example.org']
      owner.sync([org])
      expect(job(await propose(page.replace('example.org', host))).status).toBe('failed')
      expect(snapshot().reviews).toHaveLength(0)
      expect(browser.read).not.toHaveBeenCalled()
    },
  )

  it('fails closed on invalid storage and keeps the separate managed browser policy', async () => {
    org.settings.desktopDomains = ['example.org', '*.example.org']
    owner.sync([org])
    expect(job(await propose(page)).error).toContain('invalid')
    org.settings.desktopDomains = 'example.org'
    owner.sync([org])
    expect(job(await propose(page)).error).toContain('invalid')
    expect(job(await propose(research)).status).toBe('waiting')
    expect(browser.read).not.toHaveBeenCalled()
  })

  it('expires review when the owner removes the host', async () => {
    org.settings.desktopDomains = ['example.org']
    owner.sync([org])
    await propose(page)
    const pending = decision()
    org.settings.desktopDomains = ['other.org']
    owner.sync([org])
    await expect(owner.decision(pending)).rejects.toThrow(/expired/)
    expect(browser.read).not.toHaveBeenCalled()
  })

  it('never opens a late document when the host list changes during retrieval', async () => {
    const id = await propose(page)
    let finish!: (text: string) => void
    browser.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    await owner.decision(decision())
    org.settings.desktopDomains = ['other.org']
    owner.sync([org])
    finish('Late document')
    await setImmediate()
    expect(job(id).status).toBe('failed')
    expect(adapter.page).not.toHaveBeenCalled()
  })

  it('checks the company list again before sending saved text to Hermes', async () => {
    const id = await propose(page)
    await owner.decision(decision())
    await setImmediate()
    expect(adapter.page).toHaveBeenCalledOnce()
    org.settings.desktopDomains = ['other.org']
    owner.sync([org])
    await advance()
    expect(job(id).error).toContain('approved desktop research domains')
    expect(run).toHaveBeenCalledOnce()
  })

  it('permits ordinary text work when a desktop preference is overridden by company policy', async () => {
    org.employees[0].profile = { desktopMode: 'always' }
    org.settings.employeeDesktop = false
    owner.sync([org])
    expect(job(await propose('Text answer'))).toMatchObject({ status: 'completed', result: 'Text answer' })
    expect(() => owner.enqueue({ ...request(), desktop: true })).toThrow(/desktop/)
    expect(run.mock.calls[0][0].instructions).not.toContain('desktopResearch')
  })

  it('reads a reviewed page, waits for the owner across restart, rereads and shares only the edited table', async () => {
    const { first, second } = await assign()
    await reply(page)
    expect(adapter.page).not.toHaveBeenCalled()
    expect(snapshot().reviews[0].data?.kind).toBe('desktopResearch')
    await owner.decision(decision())
    await setImmediate()
    expect(adapter.page).toHaveBeenCalledWith(ownerContext, 'https://example.org/guide', 'Public report')
    expect(job(first)).toMatchObject({ status: 'queued', desktop: { stage: 'research' } })
    await reply(table())
    expect(run.mock.calls.at(-1)![0].prompt).toContain('Public report')
    expect(adapter.spreadsheet).toHaveBeenCalledWith(ownerContext, 'Data.ods', rows)
    expect(job(first)).toMatchObject({ status: 'waiting', desktop: { stage: 'review' } })
    expect(owner.health().workers).toBe(0)
    await owner.close()
    owner = new Coordinator(root, browser, run, () => route, adapter)
    const marker = randomUUID()
    rows[1][1] = marker
    owner.desktopReturned('other', 'analyst')
    await advance()
    expect(job(first).status).toBe('waiting')
    owner.desktopReturned('a', 'analyst')
    await reply(handoff)
    const input = run.mock.calls.at(-1)![0]
    expect(input.prompt).toContain(marker)
    expect(input.prompt).toContain('"before":"July"')
    expect(input.instructions).toContain('Owner intervention')
    expect(input.sessionId).toBeUndefined()
    expect(adapter.share).not.toHaveBeenCalled()
    expect(job(second).status).toBe('blocked')
    const approval = decision()
    const request = snapshot().reviews.find((r) => r.id === approval.id)!
    expect(request.data?.recipient).toContain('editor')
    expect(request.data?.body).toContain(marker)
    await owner.decision(approval)
    await setImmediate()
    expect(adapter.share).toHaveBeenCalledExactlyOnceWith(ownerContext, 'guest-table', 'editor', rows)
    await expect(owner.decision(approval)).rejects.toThrow()
    expect(job(first)).toMatchObject({ status: 'completed', desktop: { stage: 'shared', id: 'drive-table' } })
    await reply(document)
    expect(adapter.open).toHaveBeenCalledWith({ ...ownerContext, employeeId: 'editor' }, 'drive-table')
    expect(run.mock.calls.at(-1)![0].prompt).toContain(marker)
    expect(adapter.document).toHaveBeenCalledWith(
      { ...ownerContext, employeeId: 'editor' },
      'Follow up.odt',
      'Draft text',
    )
    expect(job(second)).toMatchObject({ status: 'completed', desktop: { stage: 'document', id: 'guest-doc' } })
    expect(job(second).artifact).toBeUndefined()
    expect(owner.health()).toMatchObject({ workers: 0, calls: 5 })
  })

  it('requires a new decision after another takeover and rejects surprise edits after handoff review', async () => {
    const { first, second } = await assign()
    await reply(table())
    owner.desktopReturned('a', 'analyst')
    await reply(handoff)
    const stale = decision()
    owner.desktopReturned('a', 'analyst')
    await expect(owner.decision(stale)).rejects.toThrow()
    rows[1][0] = 'Second review'
    await reply(handoff)
    const approval = decision()
    rows[1][0] = 'Changed after review'
    await owner.decision(approval)
    await setImmediate()
    expect(adapter.share).not.toHaveBeenCalled()
    expect(job(first).status).toBe('failed')
    await advance()
    expect(job(second).status).toBe('failed')
    expect(adapter.open).not.toHaveBeenCalled()
  })

  it('keeps owner-held computers out of dispatch and never executes an approved operation under a lease', async () => {
    org.settings.approveFiles = true
    owner.sync([org])
    const task = owner.enqueue({ ...request(), desktop: true })
    blocked = true
    await advance()
    expect(job(task).status).toBe('queued')
    expect(run).not.toHaveBeenCalled()
    blocked = false
    await reply(document)
    blocked = true
    const approval = decision()
    await expect(owner.decision(approval)).rejects.toThrow(/return control/i)
    expect(adapter.document).not.toHaveBeenCalled()
    blocked = false
    await owner.decision(approval)
    await setImmediate()
    expect(job(task).status).toBe('completed')
    expect(adapter.document).toHaveBeenCalledTimes(1)
  })

  it('prevents grants to another identity and enforces permissions on a pending share', async () => {
    const { first } = await assign()
    await reply(table())
    owner.desktopReturned('a', 'analyst')
    await reply(handoff)
    const approval = decision()
    org.employees[2].permissions = { files: false }
    owner.sync([org])
    await expect(owner.decision(approval)).rejects.toThrow(/expired/)
    expect(job(first).status).toBe('cancelled')
    expect(adapter.share).not.toHaveBeenCalled()
  })

  it.each([
    JSON.stringify({ action: 'spreadsheet', name: 'Data', rows: [['=1+1']] }),
    JSON.stringify({ action: 'spreadsheet', name: '../other', rows: [['data']] }),
    JSON.stringify({ action: 'shareSpreadsheet', note: 'Not allowed', employeeId: 'analyst' }),
    JSON.stringify({ action: 'shareSpreadsheet', note: 'No recipient' }),
    JSON.stringify({ action: 'desktopResearch', url: 'https://example.org/path?private=1' }),
  ])('refuses unsafe or unbound proposals (%s)', async (text) => {
    const id = await propose(text)
    expect(job(id).status).toBe('failed')
    expect(snapshot().reviews).toHaveLength(0)
    expect(adapter.spreadsheet).not.toHaveBeenCalled()
    expect(adapter.share).not.toHaveBeenCalled()
    expect(browser.read).not.toHaveBeenCalled()
  })

  it('stops an approved desktop operation during emergency suspension and never replays it on resume', async () => {
    const id = await propose(page)
    let finish!: (text: string) => void
    browser.read.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve
        }),
    )
    await owner.decision(decision())
    expect(owner.active.has(id)).toBe(true)
    const stopped = await owner.emergency({ orgId: 'a', paused: true })
    expect(stopped).toEqual({ active: 1, paused: true })
    finish('The browser completed late')
    await setImmediate()
    expect(job(id).status).toBe('cancelled')
    expect(adapter.page).not.toHaveBeenCalled()
    await owner.emergency({ orgId: 'a', paused: false })
    await advance()
    expect(browser.read).toHaveBeenCalledTimes(1)
    expect(adapter.page).not.toHaveBeenCalled()
    expect(owner.active.size).toBe(0)
  })

  it('discards a pending model plan on a second takeover and re-reads after returning control', async () => {
    const { first } = await assign()
    await reply(table())
    rows[1][1] = 'Initial correction'
    owner.desktopReturned('a', 'analyst')
    let finish!: (value: ReturnType<typeof response>) => void
    run.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    await advance()
    expect(job(first).status).toBe('running')
    rows[1][1] = 'Later correction'
    owner.desktopReturned('a', 'analyst')
    finish(response(handoff))
    await setImmediate()
    expect(job(first).status).toBe('queued')
    expect(snapshot().reviews).toHaveLength(0)
    await reply(handoff)
    expect(run.mock.calls.at(-1)![0].prompt).toContain('Later correction')
    expect(snapshot().reviews[0].data?.body).toContain('Later correction')
  })

  it('revalidates department policy and reporting relationships for the shared drive recipient', async () => {
    await assign()
    await reply(table())
    owner.desktopReturned('a', 'analyst')
    await reply(handoff)
    const approval = decision()
    org.policies.push({
      id: 'deny',
      name: 'Private role',
      data: { action: 'files', scope: 'e:editor', behavior: 'Block' },
    })
    owner.sync([org])
    await expect(owner.decision(approval)).rejects.toThrow(/expired/)
    expect(adapter.share).not.toHaveBeenCalled()
  })

  it('keeps an approved worker within company capacity and permits retry after a busy response', async () => {
    org.settings.workerLimit = 1
    owner.sync([org])
    await propose(page)
    const approval = decision()
    run.mockImplementationOnce(hold)
    const running = owner.enqueue(request('editor'))
    await advance()
    await expect(owner.decision(approval)).rejects.toThrow(/busy/)
    expect(browser.read).not.toHaveBeenCalled()
    owner.control({ orgId: org.id, taskId: running, action: 'stop' })
    await setImmediate()
    await owner.decision(approval)
    await setImmediate()
    expect(adapter.page).toHaveBeenCalledTimes(1)
  })

  it('does not send altered Company Drive contents to the dependent employee model', async () => {
    const { second } = await assign()
    await reply(table())
    owner.desktopReturned('a', 'analyst')
    await reply(handoff)
    await owner.decision(decision())
    await setImmediate()
    rows[1][1] = 'Sneaked edit'
    const before = run.mock.calls.length
    await advance()
    expect(job(second).error).toContain('changed after approval')
    expect(run).toHaveBeenCalledTimes(before)
    expect(adapter.document).not.toHaveBeenCalled()
  })

  it('checks file access for the offline Firefox copy before any network read', async () => {
    org.employees[0].permissions = { browse: true, files: false }
    owner.sync([org])
    const id = await propose(page)
    expect(job(id).status).toBe('failed')
    expect(run.mock.calls.at(-1)![0].instructions).not.toContain('"desktopResearch"')
    expect(browser.read).not.toHaveBeenCalled()
    expect(job(await propose(research)).status).toBe('waiting')
  })

  it('honors profile opt-outs and keeps the original browser and file workflows available in automatic mode', async () => {
    org.employees[0].profile = { desktopMode: 'none' }
    owner.sync([org])
    expect(() => owner.enqueue({ ...request(), desktop: true })).toThrow(/desktop/)
    expect(job(await propose(document)).status).toBe('failed')
    expect(adapter.document).not.toHaveBeenCalled()
    org.employees[0].profile = { desktopMode: 'automatic' }
    owner.sync([org])
    const id = await propose(file)
    expect(job(id).artifact?.name).toBe('Plan.txt')
    expect(run.mock.calls.at(-1)![0].instructions).toContain('desktopDocument')
  })
})

describe('project reports', () => {
  function panel() {
    const first = randomUUID(),
      second = randomUUID()
    return {
      orgId: 'a',
      projectId: 'goal',
      work: [
        { id: first, employeeId: 'analyst', text: 'Report A', title: 'A', mode: 'analysis', after: [] },
        { id: second, employeeId: 'editor', text: 'Report B', title: 'B', mode: 'analysis', after: [] },
        {
          id: randomUUID(),
          employeeId: 'chief',
          text: 'Compare the reports',
          title: 'Decision',
          mode: 'review',
          after: [first, second],
        },
      ],
    }
  }
  it('runs independent reports, binds full inputs to a review, persists and deduplicates', async () => {
    const plan = panel()
    run.mockImplementation(async (input) => response('Notes from ' + input.employeeId))
    owner.enqueue(plan)
    await advance()
    expect(run).toHaveBeenCalledTimes(2)
    await owner.close()
    owner = create()
    owner.enqueue(plan)
    await advance()
    const r = job(plan.work[2].id)
    expect(r.status).toBe('completed')
    expect(r.work?.sources).toHaveLength(2)
    expect(run.mock.calls[2][0].sessionId).toBeUndefined()
    expect(run.mock.calls[2][0].prompt).toContain('Notes from analyst')
    expect(run.mock.calls[2][0].prompt).toContain('Notes from editor')
    expect(() => owner.enqueue({ ...plan, projectId: 'different' })).toThrow()
    owner.sync([org, company('b')])
    for (const scope of [{ orgId: 'b' }, { projectId: 'different' }])
      expect(() => owner.enqueue({ ...plan, ...scope, work: [{ ...plan.work[2], id: randomUUID() }] })).toThrow()
  })
  it('rejects cycles and missing employees without partial work', () => {
    const plan = panel()
    plan.work[1].after = [plan.work[2].id]
    expect(() => owner.enqueue(plan)).toThrow()
    plan.work[1].after = []
    plan.work[2].employeeId = 'unknown'
    expect(() => owner.enqueue(plan)).toThrow()
    expect(snapshot().jobs).toHaveLength(0)
  })
  it('stops at failed reports and rejects actions', async () => {
    const plan = panel()
    run.mockResolvedValueOnce(response(file))
    owner.enqueue(plan)
    await advance()
    await advance()
    expect(job(plan.work[0].id).status).toBe('failed')
    expect(job(plan.work[2].id).status).toBe('failed')
    expect(run).toHaveBeenCalledTimes(2)
    expect(snapshot().reviews).toHaveLength(0)
  })
  it('allows parallel direct reports and checks authority again before starting them', async () => {
    await propose(
      JSON.stringify({
        action: 'delegate',
        employee: '1',
        instructions: 'Count units',
        parallel: [{ employee: '2', instructions: 'Review prices' }],
      }),
    )
    expect(snapshot().jobs.filter((t) => t.source === 'employee' && t.status === 'queued')).toHaveLength(2)
    org.employees[0].permissions = { delegate: false }
    owner.sync([org])
    await advance()
    expect(run).toHaveBeenCalledTimes(1)
    expect(snapshot().jobs.filter((t) => t.status === 'failed')).toHaveLength(2)
  })
})

describe('owner constraints', () => {
  it('stops a manager review when money or required wording conflicts with the brief', async () => {
    const input = request('analyst')
    const work = [
      {
        id: input.id,
        employeeId: 'analyst',
        text: 'Capital 1000. Monthly ceiling: 0.',
        title: 'Plan',
        after: [],
        required: ['10-minute interview'],
        mode: 'analysis',
      },
      {
        id: randomUUID(),
        employeeId: 'chief',
        mode: 'review',
        text: 'Read report',
        title: 'Review',
        after: [input.id],
      },
    ]
    run.mockResolvedValueOnce(response('Capital $1,000. Monthly cap: $1,000.'))
    owner.enqueue({ orgId: 'a', projectId: 'goal', work })
    await advance()
    expect(job(input.id)).toMatchObject({ needsReview: true })
    expect(job(input.id).result).toContain('monthly limit')
    expect(job(input.id).result).toContain('10-minute interview')
    await advance()
    expect(job(work[1].id).status).toBe('failed')
    expect(run).toHaveBeenCalledTimes(1)
  })
  it('keeps matching limits and unrelated figures distinct', async () => {
    const input = { ...request(), text: 'Monthly budget: $1,200.50' }
    run.mockResolvedValueOnce(response('Monthly cap: USD 1200.50. Capital: 5000.'))
    owner.enqueue(input)
    await advance()
    expect(job(input.id).needsReview).not.toBe(true)
  })
})

it('passes only bounded owner constraints down a genuine multi-level chain', async () => {
  org.employees[2].managerId = 'analyst'
  owner.sync([org])
  run
    .mockResolvedValueOnce(
      response(JSON.stringify({ action: 'delegate', employee: '1', instructions: 'Ask your report' })),
    )
    .mockResolvedValueOnce(
      response(JSON.stringify({ action: 'delegate', employee: '1', instructions: 'Prepare evidence' })),
    )
    .mockResolvedValueOnce(response('There are more than five words here.'))
  owner.enqueue({
    ...request(),
    text: 'Internal example marker XYZ321. Delegate a review. Under 6 words. No URLs. Provided sources only.',
  })
  await advance()
  await advance()
  await advance()
  expect(run).toHaveBeenCalledTimes(3)
  for (const [turn] of run.mock.calls.slice(1)) {
    expect(turn.prompt).toContain('at most 5 words')
    expect(turn.prompt).not.toContain('XYZ321')
    expect(turn.instructions).toContain('Omit links.')
  }
  const output = snapshot().jobs.find((j) => j.employeeId === 'editor')!
  expect(output.needsReview).toBe(true)
  expect(output.result).toContain('Owner limit exceeded')
})
