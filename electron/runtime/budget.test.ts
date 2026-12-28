import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { BudgetRule } from '../../src/business/finance/schema'
import { BudgetBlocked, BudgetLedger, periodStart } from './budget'
import { Coordinator } from './coordinator'
import { Ledger } from './ledger'
import type { ExecutionOrg, LiveJob } from './types'
import { Service } from './service'

vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  freemem: () => 2 ** 31,
}))
const org: ExecutionOrg = {
  id: 'a',
  name: 'Depot',
  policies: [],
  autonomy: 'Delegated',
  settings: { execution: 'hermes' },
  employees: [
    { id: 'chief', name: 'Pat', role: 'CEO', status: 'Idle', department: 'Ops' },
    { id: 'research', name: 'Sam', role: 'Research', managerId: 'chief', status: 'Idle', department: 'Ops' },
  ],
}
const monday = Date.UTC(2026, 0, 5)
const local = { provider: 'Ollama', model: 'example' }
const remote = { provider: 'Remote', model: 'hosted' }
const daily = (limitCents: number): BudgetRule => ({ scope: 'company', period: 'day', limitCents })
const configure = (rules: BudgetRule[], revision = 0) => ({
  orgId: 'a',
  action: 'configure',
  policy: { rules, strict: true, localCents: 20 },
  revision,
})
const request = (employeeId = 'chief') => ({
  id: randomUUID(),
  orgId: 'a',
  employeeId,
  conversationId: 'dialog',
  title: 'Report',
  text: 'Review the inventory report',
})
let root: string, ledger: Ledger, budget: BudgetLedger
function job(employeeId = 'chief', details: Partial<LiveJob> = {}) {
  const input = request(employeeId)
  const j: LiveJob = {
    ...input,
    taskId: input.id,
    status: 'running',
    created: monday,
    updated: monday,
    attempt: 1,
    source: 'owner',
    due: monday,
    priority: 1,
    route: 'route',
    attemptId: randomUUID(),
    ...details,
  }
  ledger.write(j, 'Test', 'Budget exercise')
  return j
}
function open() {
  ledger = new Ledger(join(root, 'exercise.sqlite'))
  budget = new BudgetLedger(ledger)
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(monday)
  root = await mkdtemp(join(tmpdir(), 'runorgs-cost-'))
  open()
  ledger.sync(org)
})
afterEach(async () => {
  vi.useRealTimers()
  ledger.db.close()
  await rm(root, { recursive: true, force: true })
})

it('J · concurrent connections share live reservations, restart preserves them, settlement is idempotent', () => {
  budget.request('a', configure([daily(100)]))
  const first = job(),
    second = job('research')
  const other = new Ledger(join(root, 'exercise.sqlite'))
  try {
    const parallel = new BudgetLedger(other)
    budget.reserve(first, remote, { maxCents: 80, providerRef: 'external-1' })
    expect(() => parallel.reserve(second, remote, { maxCents: 21 })).toThrow(BudgetBlocked)
    expect(parallel.status('a').totals.reserved).toBe(80)
    expect(parallel.status('a').audit.some((x) => x.detail.includes('80%'))).toBe(true)
  } finally {
    other.db.close()
  }
  ledger.db.close()
  open()
  expect(() => budget.reserve(first, remote, { maxCents: 80 })).toThrow(/Duplicate/)
  expect(() => budget.reserve(second, remote, { maxCents: 5, providerRef: 'external-1' })).toThrow(/Duplicate/)
  budget.settle(first, { actualCents: 57, usage: 76 })
  budget.settle(first, { actualCents: 59, usage: 120 })
  budget.reserve(second, remote, { maxCents: 43 })
  expect(budget.status('a').totals).toMatchObject({ confirmed: 57, reserved: 43, turns: 2, tokens: 76 })
  expect(() => budget.reserve(job(), remote, { maxCents: 1 })).toThrow(BudgetBlocked)
})

it('J · missing cost or usage never releases an unknown maximum, even across midnight', () => {
  budget.request('a', configure([daily(75)]))
  const task = job()
  budget.reserve(task, remote, { maxCents: 75 })
  vi.setSystemTime(monday + 86400000)
  expect(() => budget.reserve(job(), local)).toThrow(BudgetBlocked)
  budget.settle(task, {})
  budget.settle(task, { usage: 700 })
  expect(budget.status('a').totals).toMatchObject({ reserved: 0, confirmed: 0, unknown: 75, missingUsage: 1 })
  expect(() => budget.reserve(job(), local)).toThrow(BudgetBlocked)
  const invoice = {
    action: 'reconcile',
    orgId: 'a',
    attemptId: task.attemptId,
    revision: 1,
    reason: 'invoice',
    amountCents: 73,
    reference: 'statement line 47',
  }
  expect(() => budget.request('b', invoice)).toThrow(/mismatch/)
  budget.request('a', invoice)
  expect(() => budget.request('a', invoice)).toThrow(/Reload/)
  budget.request('a', { ...invoice, revision: 2, reason: 'refund', amountCents: 42, reference: 'credit note 48' })
  expect(budget.status('a').totals).toMatchObject({ unknown: 0, confirmed: 42 })
  budget.reserve(job(), local)
  expect(budget.status('a').limits[0].used).toBe(20)
})
it('J · held work requires owner recovery and still rechecks limits on dispatch', () => {
  budget.request('a', configure([daily(10)]))
  const task = job('chief', { source: 'schedule', budgetHeld: true, status: 'blocked' })
  const resume = { action: 'resume', orgId: 'a', taskId: task.id }
  budget.request('a', resume)
  expect(ledger.job(task.id, 'a').status).toBe('queued')
  expect(() => budget.request('a', resume)).toThrow()
  expect(() => budget.reserve(task, local)).toThrow(BudgetBlocked)
  budget.request('a', configure([daily(20)], 1))
  budget.reserve(task, local)
  budget.settle(task, { usage: 12 })
  expect(budget.status('a').totals).toMatchObject({ estimated: 20, confirmed: 0 })
})

it('J · refuses unbounded models and high-cost generations under strict limits', () => {
  budget.request('a', configure([daily(600), { scope: 'company', period: 'event', limitCents: 40 }]))
  for (const r of [remote, { ...local, endpoint: 'https://example.test' }, { ...local, model: 'ollama:cloud' }])
    expect(() => budget.reserve(job(), r)).toThrow(/maximum/)
  expect(() => budget.reserve(job(), remote, { maxCents: 90 })).toThrow(/event/)
  expect(() => budget.request('a', { ...configure([daily(90)], 1), maxCents: 1 })).toThrow()
  expect(() => budget.request('a', configure([daily(75)]))).toThrow(/changed/)
  expect(budget.status('a').rows).toHaveLength(0)
})
it('J · unknown cost while monitoring blocks strict balance until reconciled', () => {
  const task = job()
  budget.reserve(task, remote)
  budget.settle(task, { usage: 60 })
  budget.request('a', configure([daily(500)]))
  expect(budget.status('a').totals.unpriced).toBe(1)
  expect(() => budget.reserve(job(), local)).toThrow(/unpriced/)
})
it('J · honors the smallest applicable scope and descendant assignment charges', () => {
  budget.request(
    'a',
    configure([
      daily(150),
      { scope: 'employee', target: 'chief', period: 'week', limitCents: 30 },
      { scope: 'department', target: 'Ops', period: 'month', limitCents: 65 },
      { scope: 'project', target: 'refresh', period: 'lifetime', limitCents: 35 },
      { scope: 'assignment', period: 'lifetime', limitCents: 25 },
    ]),
  )
  const parent = job('chief', { projectId: 'refresh' })
  budget.reserve(parent, local)
  expect(() => budget.reserve(job(), local)).toThrow(/employee/)
  expect(() => budget.reserve(job('research', { projectId: 'refresh' }), local)).toThrow(/project/)
  expect(() => budget.reserve(job('research', { parentId: parent.id }), remote, { maxCents: 12 })).toThrow(
    /assignment/,
  )
  budget.reserve(job('research'), local)
  budget.reserve(job('research'), local)
  expect(() => budget.reserve(job('research'), local)).toThrow(/department/)
  expect(periodStart('month', monday)).toBe(Date.UTC(2026, 0, 1))
  expect(periodStart('week', monday + 6 * 86400000)).toBe(monday)
})
it('owner API ignores stale companies and rejects untrusted charge or quote payloads', async () => {
  const service = new Service(root)
  try {
    service.coordinator.sync([org])
    const call = (payload: unknown) => service.request('budget', payload)
    await expect(call({ orgId: 'b', action: 'status' })).rejects.toThrow(/enabled/)
    await expect(call({ orgId: 'a', action: 'reserve', amountCents: 0 })).rejects.toThrow()
    await expect(call(configure([daily(20)]))).resolves.toMatchObject({ revision: 1 })
    service.coordinator.sync([])
    await expect(call({ orgId: 'a', action: 'status' })).rejects.toThrow(/enabled/)
  } finally {
    await service.close()
  }
})

it('J · live coordinator pauses a competing turn and a recurring schedule, then recovers after a budget increase', async () => {
  let finish!: () => void
  const release = {
    promise: new Promise<void>((resolve) => {
      finish = resolve
    }),
    resolve: () => finish(),
  }
  const run = vi.fn(async () => {
    await release.promise
    return { text: 'Done', usage: 8, sessionId: randomUUID() }
  })
  const c = new Coordinator(root, { close: vi.fn(), read: vi.fn(), request: vi.fn() }, run, () => ({
    ...local,
    ready: true,
    checkout: '/unused',
  }))
  const pump = async () => {
    c.tick()
    await setImmediate()
  }
  try {
    c.sync([org])
    c.ledger.set('limits', { maxWorkers: 3, dailyLimit: 100 })
    c.budget.request('a', configure([daily(20)]))
    c.enqueue(request())
    const waiting = c.enqueue(request('research'))
    await pump()
    await pump()
    expect(run).toHaveBeenCalledTimes(1)
    expect(c.budget.status('a').totals.reserved).toBe(20)
    expect(c.health().calls).toBe(1)
    expect(c.budget.status('a').held[0].reason).toMatch(/limit/)
    expect(c.ledger.job(waiting, 'a')).toMatchObject({ status: 'blocked', budgetHeld: true })
    release.resolve()
    await setImmediate()
    c.schedule({
      orgId: 'a',
      employeeId: 'chief',
      text: 'Inventory review',
      due: monday,
      interval: 60000,
      missed: 'once',
    })
    await pump()
    vi.setSystemTime(monday + 60000)
    await pump()
    expect(run).toHaveBeenCalledTimes(1)
    expect(c.budget.status('a').held).toHaveLength(2)
    expect(c.ledger.list().filter((x) => x.source === 'schedule')).toHaveLength(1)
    c.budget.request('a', configure([daily(40)], 1))
    c.budget.request('a', { orgId: 'a', action: 'resume', taskId: waiting })
    await pump()
    expect(c.ledger.job(waiting, 'a').status).toBe('completed')
    expect(c.budget.status('a').totals).toMatchObject({ estimated: 40, tokens: 16 })
  } finally {
    release.resolve()
    await c.close()
  }
})
it('J · failed dispatch and retry each retain one estimate, never charging an owner request twice', async () => {
  const run = vi.fn(async () => {
    throw Error('Model exited')
  })
  const c = new Coordinator(root, { close: vi.fn(), read: vi.fn(), request: vi.fn() }, run, () => ({
    ...local,
    ready: true,
    checkout: '/unused',
  }))
  const pump = async () => {
    c.tick()
    await setImmediate()
  }
  try {
    c.sync([org])
    c.budget.request('a', configure([daily(40)]))
    const input = request()
    const taskId = c.enqueue(input)
    expect(c.enqueue(input)).toBe(taskId)
    await pump()
    expect(c.ledger.job(taskId, 'a').status).toBe('failed')
    c.control({ orgId: 'a', taskId, action: 'retry' })
    await pump()
    c.control({ orgId: 'a', taskId, action: 'retry' })
    await pump()
    expect(c.health().calls).toBe(2)
    expect(run).toHaveBeenCalledTimes(2)
    expect(c.budget.status('a').totals).toMatchObject({ turns: 2, estimated: 40, confirmed: 0, missingUsage: 2 })
    expect(c.ledger.job(taskId, 'a')).toMatchObject({ status: 'blocked', attempt: 2, budgetHeld: true })
  } finally {
    await c.close()
  }
})
it('J · a restart classifies a lost paid attempt as unknown without freeing the reservation', async () => {
  const args = [
    join(root, 'restart'),
    { close: vi.fn(), read: vi.fn(), request: vi.fn() },
    vi.fn(),
    () => ({ ...remote, ready: true, checkout: '/unused' }),
  ] as const
  const { mkdir } = await import('node:fs/promises')
  await mkdir(args[0])
  const before = new Coordinator(...args)
  before.sync([org])
  before.budget.request('a', configure([daily(100)]))
  const input = request()
  before.enqueue(input)
  const j = before.ledger.job(input.id, 'a')
  j.status = 'running'
  j.attemptId = randomUUID()
  j.attempt = 1
  before.ledger.write(j, 'Running', 'Worker started')
  before.budget.reserve(j, remote, { maxCents: 95 })
  before.ledger.close()
  const after = new Coordinator(...args)
  try {
    expect(after.ledger.job(input.id, 'a').status).toBe('failed')
    expect(after.budget.status('a').totals).toMatchObject({ reserved: 0, unknown: 95, confirmed: 0, turns: 1 })
    expect(after.budget.status('a').limits[0].used).toBe(95)
  } finally {
    await after.close()
  }
})
it('J · keeps full employee totals across history pages and excludes another organization', () => {
  ledger.sync({ ...org, id: 'b' })
  const other = job('chief', { orgId: 'b' })
  budget.reserve(other, local)
  budget.settle(other, { usage: 12 })
  expect(budget.status('b').totals.unrated).toBe(1)
  budget.request('a', configure([daily(3000)]))
  for (let n = 0; n < 101; n++) {
    const j = job()
    budget.reserve(j, local)
    budget.settle(j, { usage: 1 })
  }
  const first = budget.status('a')
  const second = budget.status('a', first.next)
  expect(first.rows).toHaveLength(100)
  expect(second.rows).toHaveLength(1)
  expect(second.rows[0].organizationId).toBe('a')
  expect(second.byEmployee).toEqual([{ employeeId: 'chief', turns: 101, confirmed: 0, estimated: 2020, open: 0 }])
  expect(first.totals.tokens).toBe(101)
})

it('shares one routine turn budget across delegates and restarts, independent of later runs', () => {
  const first = job('chief', { source: 'schedule', routineTurns: 2 })
  const delegate = job('research', { parentId: first.id })
  budget.reserve(first, remote)
  budget.reserve(delegate, remote)
  budget.settle(delegate, { usage: 40 })
  ledger.db.close()
  open()
  const nested = job('research', { parentId: delegate.id })
  expect(() => budget.reserve(nested, remote)).toThrow(/Routine model-turn limit reached/)
  expect(() => budget.reserve({ ...first, attemptId: randomUUID() }, remote)).toThrow(
    /Routine model-turn limit reached/,
  )
  const second = job('chief', { source: 'schedule', routineTurns: 1 })
  budget.reserve(second, remote)
  expect(budget.status('a').totals.turns).toBe(3)
})
