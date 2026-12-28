import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Ledger } from './ledger'
import { ResourceManager, type ResourceMachine } from './resourceManager'
import { defaultSafety, checkResourcePolicy, fixedPolicy } from '../../src/workstations/resources'
import { headroom } from './resourceHost'
import type { ExecutionOrg } from './types'

const mib = 2 ** 20,
  now = Date.UTC(2026, 0, 1, 12)
const caps = { cpu: 4, memory: 4096 }
const limits = { ...caps, storage: 64, active: 3 }
const host = () => headroom(caps, {}, defaultSafety, false)
let ledger: Ledger, rm: ResourceManager
const org: ExecutionOrg = {
  id: 'org',
  name: 'Company',
  policies: [],
  autonomy: 'Delegated',
  settings: { execution: 'hermes' },
  employees: [
    { id: 'a', name: 'A', role: 'Marketing', status: 'Idle' },
    { id: 'b', name: 'B', role: 'Engineer', status: 'Idle' },
  ],
}
const workstation = (employee = 'a'): ResourceMachine => ({
  org: 'org',
  key: 'test-' + employee,
  employee,
  queued: now,
  running: false,
  reserved: false,
  hold: false,
  busy: false,
  generation: 0,
  saved: {
    hardware: { cpu: 1, memory: 1024, priority: 5, idleMinutes: 5, mode: 'automatic', storage: 8 },
    policy: {
      minCpu: 0.5,
      minMemory: 768,
      maxCpu: 2,
      maxMemory: 2048,
      burst: true,
      scaling: 'adaptive',
      maxIntensive: 1,
    },
    paused: false,
    storage: 0,
  },
  device: { resize: vi.fn(async (cpu, memory) => ({ cpu, memory })) },
})
function start(m: ResourceMachine) {
  const answer = rm.admit(m, [m], limits, host())
  expect(answer.allocation).toBeDefined()
  m.queued = undefined
  m.running = m.reserved = true
  rm.started(m)
}
async function sample(m: ResourceMachine, n: number, cpu = 90, mem = 850) {
  for (let i = 0; i < n; i++) {
    vi.setSystemTime(Date.now() + 5000)
    await rm.sample(m, { cpu, memory: mem * mib }, mib, [m], limits)
  }
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  ledger = new Ledger(':memory:')
  ledger.sync(org)
  rm = new ResourceManager(
    () => ledger,
    async () => caps,
    false,
  )
})
afterEach(() => {
  ledger.close()
  vi.useRealTimers()
})

it('distinguishes host capacity, engine VM limits, disk and OS memory pressure from configured caps', () => {
  const h = headroom(
    caps,
    { physical: { cpu: 8, memory: 16384 }, availableMemory: 5000, diskFreeMiB: 2048 },
    defaultSafety,
  )
  expect(h.provider.memory).toBe(4096)
  expect(h.usable).toEqual({ cpu: 3.5, memory: 3584 })
  expect(rm.admit(workstation(), [], limits, { ...h, warning: 'Critical host pressure' }).reason).toMatch(
    /Critical/,
  )
  expect(headroom(caps, { memoryPressure: 'critical' }, defaultSafety).warning).toMatch(/memory pressure/)
  expect(headroom(caps, { diskFreeMiB: 80 }, defaultSafety).warning).toMatch(/disk/)
  expect(headroom(caps, { cpuPercent: 99 }, defaultSafety).warning).toMatch(/CPU/)
  expect(() => rm.configureSafety({ ...defaultSafety, minDiskMiB: 0 })).toThrow()
  const next = { ...defaultSafety, maxStarting: 2 }
  rm.configureSafety(next)
  expect(
    new ResourceManager(
      () => ledger,
      async () => caps,
      false,
    ).safety(),
  ).toEqual(next)
})
it('enforces company and cross-company host envelopes and only reclaims safe idle candidates', () => {
  const a = workstation(),
    b = workstation('b')
  start(a)
  a.lease = 'owner'
  const constrained = rm.admit(b, [a, b], { ...limits, active: 1 }, host())
  expect(constrained.reclaim).toBe('org')
  expect(rm.foreground(a)).toBe(true)
  expect(rm.status(b).waiting).toContain('slots')
  expect(rm.status(b).waits).toBe(1)
  rm.admit(b, [a, b], { ...limits, active: 1 }, host())
  expect(rm.status(b).waits).toBe(1)
  b.org = 'other'
  expect(rm.admit(b, [a, b], limits, { ...host(), usable: { cpu: 1, memory: 2048 } }).reclaim).toBe('host')
  expect(rm.admit(b, [a, b], limits, { ...host(), availableMemory: 1000 }).allocation).toBeUndefined()
  expect(rm.admit(b, [a, b], limits, { ...host(), usable: { cpu: 1.5, memory: 1792 } }).allocation).toEqual({
    cpu: 0.5,
    memory: 768,
  })
})
it('limits simultaneous starts and intensive slots', () => {
  const a = workstation(),
    b = workstation('b')
  a.reserved = true
  expect(rm.admit(b, [a, b], limits, host()).reason).toMatch(/starting/)
  a.running = true
  rm.configureSafety({ ...defaultSafety, maxIntensive: 1 })
  rm.signal(a, 'build')
  rm.signal(b, 'sheet')
  expect(rm.admit(b, [a, b], limits, host()).reason).toMatch(/Intensive/)
})
it('respects priority, deadline, foreground watch and unbounded aging', () => {
  const a = workstation(),
    b = workstation('b')
  b.saved.hardware.priority = 9
  expect(rm.order([a, b])[0]).toBe(b)
  rm.signal(a, 'watch')
  expect(rm.order([a, b])[0]).toBe(a)
  vi.setSystemTime(now + 30000)
  expect(rm.foreground(a)).toBe(false)
  ledger.write(
    {
      id: '1',
      taskId: '1',
      orgId: org.id,
      employeeId: 'a',
      status: 'running',
      title: 'Deadline',
      created: now,
      updated: now,
      attempt: 1,
      source: 'owner',
      route: 'local',
      text: 'Report',
      due: now,
      priority: 0,
      conversationId: 'chat',
      deadline: Date.now() + 60000,
    },
    'Test',
    'Deadline',
  )
  expect(rm.order([a, b])[0]).toBe(a)
  vi.setSystemTime(now + 600000)
  rm.signal(b, 'watch')
  b.queued = Date.now()
  expect(rm.order([b, a])[0]).toBe(a)
})
it('ignores short spikes, verifies sustained increases and releases CPU only after stability and foreground exit', async () => {
  const m = workstation()
  start(m)
  await sample(m, 1)
  await sample(m, 2, 5, 100)
  expect(m.device.resize).not.toHaveBeenCalled()
  await sample(m, 3)
  expect(m.device.resize).toHaveBeenCalledWith(1.5, 1280)
  expect(rm.allocated(m)).toEqual({ cpu: 1.5, memory: 1280 })
  await sample(m, 5, 5, 100)
  m.lease = 'control'
  await sample(m, 2, 5, 100)
  expect(m.device.resize).toHaveBeenCalledTimes(1)
  delete m.lease
  await sample(m, 1, 5, 100)
  expect(m.device.resize).toHaveBeenLastCalledWith(1, 1280)
  expect(rm.status(m).deferred).toMatch(/safe restart/)
  expect(rm.status(m).boosts).toBe(1)
  m.running = m.reserved = false
  rm.stopped(m)
  expect(rm.allocated(m)).toEqual({ cpu: 1, memory: 1024 })
})
it('ignores unapproved bursts and preserves legacy fixed allocations', async () => {
  const m = workstation()
  m.saved.policy!.burst = false
  start(m)
  await sample(m, 8)
  await expect(rm.boost(m, [m], limits)).rejects.toThrow(/Enable/)
  expect(m.device.resize).not.toHaveBeenCalled()
  delete m.saved.policy
  expect(rm.status(m).policy).toEqual(fixedPolicy(m.saved.hardware))
  expect(() =>
    checkResourcePolicy({ ...fixedPolicy(m.saved.hardware), maxMemory: 700 }, m.saved.hardware),
  ).toThrow()
})
it('reserves before concurrent provider writes and preserves host capacity when verification fails', async () => {
  const a = workstation(),
    b = workstation('b')
  start(a)
  start(b)
  let release!: (value: { cpu: number; memory: number }) => void
  a.device.resize = vi.fn(
    () =>
      new Promise<{ cpu: number; memory: number }>((resolve) => {
        release = resolve
      }),
  )
  const budget = { ...limits, cpu: 3, memory: 3072 }
  await rm.probe()
  const pending = rm.boost(a, [a, b], budget)
  await vi.waitFor(() => expect(a.device.resize).toHaveBeenCalledOnce())
  expect(rm.status(a, [a, b]).company).toMatchObject({ cpu: 3, memory: 3072 })
  await expect(rm.boost(b, [a, b], budget)).rejects.toThrow(/capacity/)
  release({ cpu: 1, memory: 1024 })
  await expect(pending).rejects.toThrow(/unverified/)
  expect(rm.allocated(a)).toEqual({ cpu: 2, memory: 2048 })
  await rm.sample(a, { cpu: 1, memory: 30 * mib, limitCpu: 1, limitMemory: 1024 }, mib, [a, b], budget)
  expect(rm.allocated(a)).toEqual({ cpu: 1, memory: 1024 })
})
it('predicts before a task and uses measured demand to advise, suppress and restore recommendations across restarts', async () => {
  const m = workstation()
  rm.signal(m, 'build')
  expect(rm.admit(m, [m], limits, host()).allocation).toEqual({ cpu: 1.5, memory: 1280 })
  m.running = m.reserved = true
  m.queued = undefined
  rm.started(m)
  m.hold = true
  await sample(m, 3, 145, 200)
  await sample(m, 3, 190, 200)
  const advice = rm.status(m).advice!
  expect(advice.id).toBe('cpu')
  expect(advice.evidence).toMatch(/6 of 6/)
  expect(advice.proposed).toEqual({ cpu: 1.5, memory: 1024 })
  rm.feedback(m, advice.id, 'disable')
  rm = new ResourceManager(
    () => ledger,
    async () => caps,
    false,
  )
  expect(rm.status(m).advice).toBeUndefined()
  rm.feedback(m, 'cpu', 'restore')
  expect(rm.status(m).advice?.id).toBe('cpu')
  rm.feedback(m, 'cpu', 'dismiss')
  expect(rm.status(m).advice).toBeUndefined()
})
it('does not reuse prior measurements as current session pressure', async () => {
  const m = workstation()
  start(m)
  await sample(m, 2)
  m.running = m.reserved = false
  rm.stopped(m)
  vi.setSystemTime(Date.now() + 5000)
  start(m)
  await sample(m, 2)
  expect(m.device.resize).not.toHaveBeenCalled()
  rm.signal(m, 'app', 'editor')
  await rm.sample(m, { cpu: 20, memory: 240 * mib, oom: 1 }, 500 * mib, [m], limits)
  expect(rm.status(m).launches).toBe(1)
  expect(rm.status(m).advice?.id).toBe('memory')
})
it('respects active intensive leases and initializes recovered allocations from the provider', () => {
  const m = workstation()
  m.running = m.reserved = true
  m.queued = undefined
  rm.started(m, { cpu: 2, memory: 1536 })
  expect(rm.allocated(m)).toEqual({ cpu: 2, memory: 1536 })
  const release = rm.acquire(m, 'build', [m])
  expect(() => rm.acquire(m, 'sheet', [m])).toThrow(/slots/)
  expect(rm.foreground(m)).toBe(true)
  release()
  release()
  expect(rm.foreground(m)).toBe(false)
})
it('records application evidence separately from startup failures and filters recommendation feedback', () => {
  const m = workstation()
  start(m)
  rm.signal(m, 'failure')
  rm.signal(m, 'failure')
  rm.signal(m, 'failure')
  expect(rm.status(m).advice).toBeUndefined()
  rm.application(m, true, true)
  rm.application(m, false, true)
  for (let n = 0; n < 3; n++) rm.application(m, true, false)
  const summary = rm.status(m)
  expect(summary.launches).toBe(1)
  expect(summary.advice?.id).toBe('failure')
  expect(() => rm.feedback(m, 'failure', 'bogus' as 'dismiss')).toThrow(/Unknown/)
  rm.feedback(m, 'failure', 'disable')
  m.saved.storage = 7 * 2 ** 30
  rm.feedback(m, 'storage', 'disable')
  rm.feedback(m, 'failure', 'restore')
  expect(rm.status(m).suppressed).toEqual(['storage'])
  expect(rm.status(m).advice?.id).toBe('failure')
})
it('retains a bounded measurement history and exposes rapid observed storage growth', async () => {
  const m = workstation()
  start(m)
  for (let n = 0; n < 80; n++) {
    vi.setSystemTime(Date.now() + 5000)
    await rm.sample(m, { cpu: 5, memory: 300 * mib }, n * 10 * mib, [m], limits)
  }
  expect(rm.status(m).recent).toHaveLength(72)
  expect(rm.status(m).advice?.id).toBe('growth')
})
