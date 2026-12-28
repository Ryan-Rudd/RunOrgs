import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { Coordinator } from './coordinator'
import { Computers } from './computers'
import { DockerComputer, runtimeArgs, type GuestResult } from './dockerComputer'
import type { ExecutionOrg } from './types'
import type { ComputerCommand } from '../../src/runtime/computer'

const guest = () => ({
  provision: vi.fn(async () => {}),
  start: vi.fn(async () => {}),
  stop: vi.fn(async () => {}),
  snapshot: vi.fn(async () => {}),
  deleteSnapshot: vi.fn(async () => {}),
  restore: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  usage: vi.fn(async () => 1000),
  stats: vi.fn(async () => ({ cpu: 1, memory: 2000 })),
  request: vi.fn(async (q: Record<string, unknown>): Promise<GuestResult> =>
    q.op === 'frame' ? { image: '/9j/sample' } : { ready: true },
  ),
})
let root: string, controller: Coordinator, manager: Computers, org: ExecutionOrg
let devices: ReturnType<typeof guest>[]
function request(q: ComputerCommand, employeeId = 'a', orgId = 'org') {
  return manager.request({ orgId, employeeId, ...q })
}
const status = async (id = 'a') => (await request({ op: 'status' }, id)).status
const tick = async (ms = 0) => vi.advanceTimersByTimeAsync(ms)
async function wake(id = 'a') {
  await request({ op: 'wake' }, id)
  await tick()
  expect((await status(id)).running).toBe(true)
}
beforeEach(() => {
  vi.useFakeTimers()
  root = mkdtempSync(join(tmpdir(), 'ro-scheduler-'))
  devices = []
  org = {
    id: 'org',
    name: 'Org',
    employees: ['a', 'b', 'c'].map((id) => ({ id, name: id, role: 'Research', status: 'Idle' })),
    policies: [],
    autonomy: 'Supervised',
    settings: { execution: 'hermes', employeeDesktop: true },
  }
  const browser = { close: vi.fn(async () => {}), request: vi.fn(), read: vi.fn() }
  controller = new Coordinator(root, browser, vi.fn(), () => ({
    provider: '',
    model: '',
    ready: false,
    checkout: '',
  }))
  manager = new Computers(
    () => controller,
    () => {
      const device = guest()
      devices.push(device)
      return device
    },
    async () => ({ cpu: 4, memory: 4096 }),
  )
  controller.sync([org])
  manager.sync([org])
})
afterEach(async () => {
  vi.useRealTimers()
  await manager.close()
  await controller.close()
  rmSync(root, { recursive: true, force: true })
})
it('separates storage identities by tenant and never boots for previews', async () => {
  const other = { ...org, id: 'other' }
  controller.sync([org, other])
  manager.sync([org, other])
  const own = await status()
  const second = (await request({ op: 'frame' }, 'a', 'other')).status
  expect(own.container).not.toBe(second.container)
  expect(own.container).not.toBe((await status('b')).container)
  expect(own.state).toBe('Unprovisioned')
  for (const d of devices) {
    expect(d.provision).not.toHaveBeenCalled()
    expect(d.start).not.toHaveBeenCalled()
  }
  await expect(request({ op: 'wake' }, 'a', 'unknown')).rejects.toThrow()
})
it('admits by priority under pressure and never evicts an active owner', async () => {
  const base = await status()
  await request({ op: 'limits', limits: { ...base.limits, active: 1 } })
  await request({ op: 'configure', hardware: { ...base.hardware, priority: 10 } }, 'c')
  await wake()
  const { lease } = await request({ op: 'take' })
  await request({ op: 'wake' }, 'b')
  await request({ op: 'wake' }, 'c')
  for (let i = 0; i < 6; i++) {
    await tick(7000)
    await request({ op: 'heartbeat', lease: lease! })
  }
  expect((await status('b')).state).toBe('Waiting for resources')
  expect((await status('c')).running).toBe(false)
  expect(devices[0].stop).not.toHaveBeenCalled()
  await request({ op: 'return', lease: lease! })
  await tick(41000)
  expect((await status('a')).state).toBe('Stopped')
  expect((await status('b')).running).toBe(false)
  expect((await status('c')).running).toBe(true)
})
it('refuses impossible sizes, changing active hardware and shrinking a reserved budget', async () => {
  const base = await status()
  await request({ op: 'configure', hardware: { ...base.hardware, memory: 8192 } }, 'b')
  await request({ op: 'wake' }, 'b')
  await tick()
  expect((await status('b')).state).toBe('Error')
  expect(devices[1].start).not.toHaveBeenCalled()
  await wake()
  await expect(request({ op: 'configure', hardware: base.hardware })).rejects.toThrow()
  await expect(request({ op: 'limits', limits: { ...base.limits, cpu: 1 } })).rejects.toThrow()
})
it('retires leases on expiry, keeps private mode across disconnect, and rejects stale input', async () => {
  await wake()
  const { lease } = await request({ op: 'take' })
  await request({ op: 'private', lease: lease!, enabled: true })
  await expect(request({ op: 'frame' })).rejects.toThrow()
  await expect(request({ op: 'pause' })).rejects.toThrow()
  await expect(request({ op: 'list', path: '' })).rejects.toThrow()
  await tick(50000)
  await expect(request({ op: 'input', lease: lease!, kind: 'text', text: 'hello' })).rejects.toThrow()
  await expect(request({ op: 'continue' })).rejects.toThrow()
  expect(await status()).toMatchObject({ paused: true, private: true })
  const next = await request({ op: 'take' })
  await request({ op: 'return', lease: next.lease! })
  expect(await status()).toMatchObject({ paused: false, private: false })
})
it('does not grant input until the desktop acknowledges the barrier', async () => {
  await wake()
  let confirm!: (value: GuestResult) => void
  devices[0].request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        confirm = resolve
      }),
  )
  const take = request({ op: 'take' })
  expect((await status()).paused).toBe(true)
  await expect(request({ op: 'take' })).rejects.toThrow()
  await request({ op: 'forceStop' })
  confirm({ ready: true })
  await expect(take).rejects.toThrow()
  expect((await status()).running).toBe(false)
})
it('retains offline recovery points, rejects traversal and starts duplicates clean', async () => {
  await wake()
  await expect(request({ op: 'read', path: 'Documents/../.mozilla/cookies' })).rejects.toThrow()
  await expect(request({ op: 'snapshot' })).rejects.toThrow()
  await request({ op: 'stop' })
  const snap = (await status()).snapshots[0]
  expect(snap.auto).toBe(true)
  await request({ op: 'restore', id: snap.id })
  expect(devices[0].restore).toHaveBeenCalledWith(snap.id)
  await request({ op: 'duplicate', target: 'b' })
  expect(devices[1].provision).toHaveBeenCalled()
  expect(devices[1].request).not.toHaveBeenCalled()
  await expect(request({ op: 'terminate', confirm: 'other' })).rejects.toThrow()
  await request({ op: 'terminate', confirm: 'a' })
  expect(devices[0].remove).toHaveBeenCalled()
  await expect(request({ op: 'wake' })).rejects.toThrow()
})
it('reclaims idle desktops and enforces the storage watchdog', async () => {
  const hardware = { ...(await status()).hardware, idleMinutes: 1 }
  await request({ op: 'configure', hardware })
  await wake()
  await tick(66000)
  expect((await status()).state).toBe('Stopped')
  await wake()
  devices[0].usage.mockResolvedValue(12 * 2 ** 30)
  await tick(6000)
  expect((await status()).state).toBe('Error')
  expect(devices[0].stop).toHaveBeenCalledWith(true)
})
it('cancels queued and active computers on suspension and permission revocation', async () => {
  await wake()
  org.employees[0].paused = true
  controller.sync([org])
  manager.sync([org])
  await tick()
  expect((await status()).running).toBe(false)
  await expect(request({ op: 'wake' })).rejects.toThrow()
  await wake('b')
  await controller.emergency({ paused: true })
  await manager.halt()
  expect((await status('b')).running).toBe(false)
  await expect(request({ op: 'wake' }, 'b')).rejects.toThrow()
})
it('rejects arbitrary backends or host-like paths as computer IDs', () => {
  expect(() => new DockerComputer('/Users/example')).toThrow()
  expect(runtimeArgs('io.containerd.kata.v2')).toEqual(['--runtime', 'io.containerd.kata.v2'])
  expect(() => runtimeArgs('custom')).toThrow()
})

it('keeps the live session and reservations when telemetry briefly fails', async () => {
  await wake()
  devices[0].stats.mockRejectedValueOnce(Error('temporary timeout'))
  await tick(5001)
  const stale = await status()
  expect(stale.reason).toMatch(/Measurements unavailable/)
  expect(stale.running).toBe(true)
  expect(stale.resources?.company.active).toBe(1)
  expect(devices[0].stop).not.toHaveBeenCalled()
  await tick(5001)
  expect((await status()).reason).toBeUndefined()
})
it('honors unsaved work and a viewer even after the idle threshold', async () => {
  const canSleep = vi.fn(async () => false)
  Object.assign(devices[0], { canSleep })
  await request({ op: 'configure', hardware: { ...(await status()).hardware, idleMinutes: 1 } })
  await wake()
  await tick(66000)
  expect(canSleep).toHaveBeenCalled()
  expect(devices[0].stop).not.toHaveBeenCalled()
  await request({ op: 'frame', width: 800 })
  canSleep.mockResolvedValue(true)
  await tick(10000)
  expect((await status()).running).toBe(true)
  await tick(6000)
  expect(await status()).toMatchObject({ running: false, sleeping: true })
})
it('rejects old revisions and unsupported changes without switching a working computer', async () => {
  const desired = {
    profile: 'custom' as const,
    environment: 'runorgs' as const,
    apps: ['editor'],
    cpu: 1,
    memory: 1536,
  }
  const plan = (await request({ op: 'applyPlan', desired, revision: 0 })).status
  expect(plan.plan?.resolved?.environment).toBe('runorgs')
  await expect(request({ op: 'applyPlan', desired, revision: 0 })).rejects.toThrow(/Refresh/)
  await expect(
    request({ op: 'applyPlan', desired: { ...desired, apps: ['unknown'] }, revision: 1 }),
  ).rejects.toThrow()
  expect((await status()).plan).toEqual(plan.plan)
  expect(devices[0].provision).not.toHaveBeenCalled()
})
it('never treats a requested network as authorization and applies revocation to a live computer', async () => {
  const setNetwork = vi.fn(async (_policies: unknown) => {})
  Object.assign(devices[0], { setNetwork })
  const policy = { mode: 'standard' as const, approved: [], blocked: [] }
  await request({ op: 'applyPlan', revision: 0, desired: { profile: 'automatic', network: policy } })
  await wake()
  expect(setNetwork).toHaveBeenLastCalledWith([expect.objectContaining({ mode: 'offline' }), policy])
  await request({ op: 'network', scope: 'company', policy })
  expect(setNetwork).toHaveBeenLastCalledWith([policy, policy])
  org.employees[0].permissions = { browse: false }
  controller.sync([org])
  manager.sync([org])
  expect(setNetwork).toHaveBeenLastCalledWith([expect.objectContaining({ mode: 'offline' })])
})

it('joins a simultaneous first wake without treating an active provision as a crash', async () => {
  let finish!: () => void
  devices[0].provision.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve
    }),
  )
  await request({ op: 'wake' })
  await tick()
  expect((await request({ op: 'wake' })).status.state).toBe('Provisioning')
  finish()
  await tick()
  expect((await status()).running).toBe(true)
  expect(devices[0].provision).toHaveBeenCalledTimes(1)
  expect(devices[0].start).toHaveBeenCalledTimes(1)
})

it('limits temporary public HTTPS to the signing-in employee and expires it without changing saved rules', async () => {
  const setNetwork = vi.fn(async (_policies: unknown) => {})
  Object.assign(devices[0], { setNetwork, networkStatus: () => ({ state: 'ready' }) })
  vi.spyOn(controller, 'awaitingSignIn').mockReturnValue(true)
  await wake()
  const ctx = { orgId: 'org', employeeId: 'a', taskId: 'task', signal: new AbortController().signal }
  await manager.signIn(ctx, 'https://example.org/login')
  expect(setNetwork).toHaveBeenLastCalledWith([{ mode: 'standard', approved: [], blocked: [] }])
  expect((await status()).network?.company).toBeUndefined()
  expect((await status('b')).network?.company).toBeUndefined()
  vi.setSystemTime(Date.now() + 901000)
  await status()
  expect(setNetwork).toHaveBeenLastCalledWith([expect.objectContaining({ mode: 'offline' })])
})

it.each(['company', 'employee'] as const)(
  'respects explicit %s network restrictions during handoff',
  async (scope) => {
    await request({ op: 'network', scope, policy: { mode: 'offline', approved: [], blocked: [] } })
    await wake()
    await expect(
      manager.signIn(
        { orgId: 'org', employeeId: 'a', taskId: 'task', signal: new AbortController().signal },
        'https://example.org/login',
      ),
    ).rejects.toThrow(/policy blocks/)
    expect(devices[0].request.mock.calls.some(([q]) => q.op === 'open')).toBe(false)
  },
)

it('keeps each approved redirect online through workspace sync and revokes the session after the last step', async () => {
  const setNetwork = vi.fn(async (_rules: unknown) => {})
  const hosts = ['example.org', 'www.example.org']
  const browserStep = vi.fn(async () => {
    manager.sync([org])
    return {
      url: 'https://www.example.org/',
      title: 'Article',
      text: 'Page',
      links: [],
      headings: [],
      canSearch: false,
      canScroll: false,
    }
  })
  Object.assign(devices[0], { setNetwork, browserStep, networkStatus: () => ({ state: 'ready' }) })
  await wake()
  setNetwork.mockClear()
  const ctx = { orgId: 'org', employeeId: 'a', taskId: 't1', signal: new AbortController().signal }
  await manager.browse(ctx, { op: 'navigate', url: 'https://example.org/' }, hosts, false, () => {})
  await manager.browse(ctx, { op: 'observe' }, hosts, false, () => {})
  expect(browserStep).toHaveBeenCalledTimes(2)
  expect(setNetwork.mock.calls.length).toBeGreaterThan(2)
  for (const [rules] of setNetwork.mock.calls)
    expect(rules).toEqual([{ mode: 'standard', approved: [], blocked: [] }])
  expect(browserStep).toHaveBeenCalledWith(
    expect.anything(),
    expect.arrayContaining([{ mode: 'approved', approved: hosts, blocked: [] }]),
    expect.any(Function),
    ctx.signal,
    expect.anything(),
  )
  await manager.endBrowsing(ctx)
  expect(setNetwork).toHaveBeenLastCalledWith([expect.objectContaining({ mode: 'offline' })])
  expect((await status()).network?.company).toBeUndefined()
})

it('keeps company, employee and research restrictions on secondary HTTPS requests', async () => {
  const company = { mode: 'standard' as const, approved: [], blocked: ['ads.example.org'] }
  const employee = { mode: 'approved' as const, approved: ['assets.example.org', 'example.org'], blocked: [] }
  org.settings.desktopDomains = ['example.org', 'assets.example.org', 'ads.example.org']
  controller.sync([org])
  manager.sync([org])
  const setNetwork = vi.fn(async (_rules: unknown) => {})
  Object.assign(devices[0], { setNetwork, networkStatus: () => ({ state: 'ready' }) })
  await request({ op: 'network', scope: 'company', policy: company })
  await request({ op: 'network', scope: 'employee', policy: employee })
  vi.spyOn(controller, 'awaitingSignIn').mockReturnValue(true)
  await wake()
  const ctx = { orgId: 'org', employeeId: 'a', taskId: 'task', signal: new AbortController().signal }
  await manager.signIn(ctx, 'https://example.org/login')
  expect(setNetwork).toHaveBeenLastCalledWith([
    company,
    employee,
    { mode: 'approved', approved: ['ads.example.org', 'assets.example.org', 'example.org'], blocked: [] },
  ])
  await manager.endBrowsing(ctx)
  expect(setNetwork).toHaveBeenLastCalledWith([company, employee])
})
