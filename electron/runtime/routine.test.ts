import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Coordinator } from './coordinator'
import type { DesktopOperations } from './actions'
import type { ExecutionOrg } from './types'

vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  freemem: () => 2 ** 30,
}))

const orgId = 'studio'
const employeeId = 'editor'
const monday = Date.UTC(2026, 0, 5, 10)
let root: string, owner: Coordinator, org: ExecutionOrg
const run = vi.fn<ConstructorParameters<typeof Coordinator>[2]>()
const reader = { close: vi.fn(async () => {}), read: vi.fn(async () => 'Public page'), request: vi.fn() }
const interact = vi.fn<NonNullable<DesktopOperations['interact']>>()
const route = { provider: 'Ollama', model: 'fixture', ready: true, connectionId: 'initial', checkout: '/unused' }
const create = () =>
  new Coordinator(root, reader, run, () => route, {
    isBlocked: () => false,
    interact,
    page: vi.fn(async () => {}),
    spreadsheet: vi.fn(async () => ({ id: 'sheet' })),
    read: vi.fn(async () => []),
    share: vi.fn(async () => ({ id: 'sheet' })),
    open: vi.fn(async () => []),
    document: vi.fn(async () => ({ id: 'doc' })),
  })
const spec = () => ({
  orgId,
  employeeId,
  text: 'Report on outstanding issues.',
  due: monday + 60000,
  interval: 60000,
  missed: 'once',
  routine: { skillId: 'example', version: 1, zone: 'UTC', maxRuns: 2, minutes: 15, desktop: false },
})
async function advance(n: number) {
  vi.setSystemTime(monday + n * 60000)
  owner.tick()
  await setImmediate()
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(monday)
  root = await mkdtemp(join(tmpdir(), 'runorgs-routine-'))
  route.connectionId = 'initial'
  interact.mockReset()
  run.mockReset().mockImplementation(async () => ({ sessionId: randomUUID(), text: 'Done', usage: 10 }))
  org = {
    id: orgId,
    name: 'Test',
    timezone: 'UTC',
    autonomy: 'Delegated',
    policies: [],
    settings: { execution: 'hermes', employeeDesktop: true, computerScratch: 'automatic' },
    employees: [{ id: employeeId, name: 'Alex', role: 'Analyst', status: 'Idle' }],
  }
  owner = create()
  owner.sync([org])
})
afterEach(async () => {
  vi.useRealTimers()
  await owner.close()
  await rm(root, { recursive: true, force: true })
})
it('deduplicates a standing assignment and tracks deadlines and launch limits after restart', async () => {
  const s = owner.schedule(spec())
  expect(() => owner.schedule(spec())).toThrow(/already scheduled/)
  await advance(4)
  await advance(4)
  expect(owner.ledger.list()).toMatchObject([{ scheduleId: s.id, deadline: monday + 19 * 60000 }])
  await owner.close()
  owner = create()
  owner.sync([org])
  await advance(6)
  await advance(20)
  expect(run).toHaveBeenCalledTimes(2)
  expect(owner.ledger.schedules()).toMatchObject([{ enabled: false, routine: { runs: 2 } }])
  expect(() => owner.pauseRoutine({ orgId, id: s.id, paused: false })).toThrow(/ended/)
})
it('skips missed occurrences on resume, preserves scope and rejects wrong-company access', async () => {
  const { id } = owner.schedule(spec())
  expect(() => owner.pauseRoutine({ id, orgId: 'other', paused: true })).toThrow()
  owner.pauseRoutine({ id, orgId, paused: true })
  await advance(5)
  expect(run).not.toHaveBeenCalled()
  expect(owner.pauseRoutine({ id, orgId, paused: false }).due).toBe(monday + 6 * 60000)
  await advance(6)
  expect(run).toHaveBeenCalledTimes(1)
  org.employees[0].permissions = { files: false }
  owner.sync([org])
  await advance(7)
  expect(run).toHaveBeenCalledTimes(1)
  expect(owner.ledger.schedules()[0].enabled).toBe(false)
})
it('stops after a change to the configured account and refuses paused resume', async () => {
  const { id } = owner.schedule(spec())
  owner.pauseRoutine({ id, orgId, paused: true })
  route.connectionId = 'other'
  expect(() => owner.pauseRoutine({ id, orgId, paused: false })).toThrow(/Access changed/)
  await advance(5)
  expect(run).not.toHaveBeenCalled()
})
it('uses the same real coordinator desktop path for opted-in calculator routines', async () => {
  const input = spec()
  input.text = 'In Calculator, calculate 12 + 8.'
  input.routine.desktop = true
  owner.schedule(input)
  const work = { app: 'calculator', op: 'calculate', left: 12, operator: '+', right: 8 }
  run.mockResolvedValueOnce({
    sessionId: randomUUID(),
    text: JSON.stringify({ action: 'desktopApp', work }),
    usage: 5,
  })
  interact.mockImplementationOnce(async (_ctx, _action, _frame, check) => {
    check()
    return { app: 'calculator', result: '20', verified: true, summary: 'Calculator shows 20' }
  })
  await advance(1)
  expect(owner.ledger.list()[0].routineDesktop).toBe(true)
  expect(interact).toHaveBeenCalledTimes(1)
})

it('finishes twenty clock-driven fixture runs without approval or duplicate jobs', async () => {
  const input = spec()
  input.routine.maxRuns = 20
  owner.schedule(input)
  for (let n = 1; n <= 20; n++) {
    await advance(n)
    await advance(n)
    expect(run).toHaveBeenCalledTimes(n)
  }
  const tasks = owner.ledger.list()
  expect(tasks).toHaveLength(20)
  expect(tasks.every((j) => j.status === 'completed' && j.source === 'schedule')).toBe(true)
  expect(owner.ledger.snapshot(0, '', [orgId], owner.partial).reviews).toHaveLength(0)
  expect(owner.ledger.schedules()[0].enabled).toBe(false)
})
