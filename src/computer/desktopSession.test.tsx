// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ComputerCommand, ComputerResult, ComputerStatus } from '../runtime/computer'
import { useDesktop } from './desktopSession'
import { guestKey, location } from './RemoteInput'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../runtime/computer', () => ({ computer: rpc }))
let status: ComputerStatus
const received = () => rpc.mock.calls.map(([, , cmd]) => cmd) as ComputerCommand[]
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const frame = { image: '/9j/desktop', width: 1280, height: 800, at: 1200 }
beforeEach(() => {
  vi.useFakeTimers()
  status = {
    employeeId: 'j',
    container: 'fixture',
    state: 'Stopped',
    running: false,
    paused: false,
    private: false,
    cpu: 0,
    memory: 0,
    storage: 0,
    provider: 'fixture',
    hardware: { cpu: 1, memory: 1024, storage: 10, mode: 'automatic', idleMinutes: 10, priority: 5 },
    limits: { active: 2, cpu: 4, memory: 8192, storage: 100 },
    snapshots: [],
    activity: [],
  }
  rpc.mockImplementation(
    async (orgId: string, employeeId: string, cmd: ComputerCommand): Promise<ComputerResult> => {
      expect(orgId).toBe('company')
      expect(employeeId).toBe('j')
      if (cmd.op === 'take') {
        status = { ...status, state: 'Owner controlling', paused: true }
        return { status, lease: 'owner' }
      }
      if (cmd.op === 'private') status = { ...status, private: cmd.enabled }
      if (cmd.op === 'return') status = { ...status, state: 'Ready', paused: false, private: false }
      if (cmd.op === 'frame') return { status, ...frame }
      return { status }
    },
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})
it('never wakes stopped computers and only fetches a timestamped frame once', async () => {
  const hook = renderHook(() => useDesktop('company', 'j', 'thumbnail'))
  await tick(8000)
  expect(received().every((c) => c.op === 'status')).toBe(true)
  status = { ...status, lastFrame: 1200 }
  await tick(20000)
  expect(hook.result.current.frame?.at).toBe(1200)
  expect(received().filter((c) => c.op === 'frame')).toEqual([{ op: 'frame', width: 360, quality: 40 }])
  status = { ...status, private: true }
  await tick(6000)
  expect(hook.result.current.frame).toBeUndefined()
  expect(received().filter((c) => c.op === 'frame')).toHaveLength(1)
})
it('never requests a private stream without a lease, including after disconnect', async () => {
  status = { ...status, state: 'Owner controlling', private: true, running: true }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(3800)
  expect(received().every((c) => c.op === 'status')).toBe(true)
  expect(hook.result.current.frame).toBeUndefined()
})
it('serializes input against takeover and return, and discards private frames after return', async () => {
  status = { ...status, state: 'Ready', running: true }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(2)
  hook.result.current.send({ kind: 'text', text: 'blocked' })
  await act(async () => {
    await hook.result.current.submit({ op: 'take' })
  })
  await act(async () => {
    await hook.result.current.submit({ op: 'private', enabled: true, lease: 'owner' })
  })
  await tick(5)
  expect(received()).toContainEqual(expect.objectContaining({ op: 'frame', lease: 'owner' }))
  expect(hook.result.current.frame?.src).toContain('desktop')
  await act(async () => {
    hook.result.current.send({ kind: 'text', text: 'A' })
    hook.result.current.send({ kind: 'key', key: 'ctrl+s' })
    await hook.result.current.submit({ op: 'return', lease: 'owner' })
  })
  hook.result.current.send({ kind: 'text', text: 'blocked' })
  expect(received().filter((c) => c.op === 'input' || c.op === 'return')).toEqual([
    { op: 'input', kind: 'text', text: 'A', lease: 'owner' },
    { op: 'input', kind: 'key', key: 'ctrl+s', lease: 'owner' },
    { op: 'return', lease: 'owner' },
  ])
  expect(hook.result.current.lease).toBe('')
  expect(hook.result.current.frame).toBeUndefined()
})
it('heartbeats live leases and leaves input paused when a viewer unmounts', async () => {
  status = { ...status, state: 'Ready', running: true }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(2)
  await act(async () => {
    await hook.result.current.submit({ op: 'take' })
  })
  await tick(10010)
  expect(received()).toContainEqual({ op: 'heartbeat', lease: 'owner' })
  hook.unmount()
  const count = received().length
  await tick(45000)
  expect(received()).toHaveLength(count)
  expect(received().some((c) => c.op === 'return')).toBe(false)
})
it('scales pointer positions, clamps a drag outside the frame and maps keyboard shortcuts', () => {
  const box = { left: 120, top: 50, width: 640, height: 400 }
  expect(location(440, 250, box, frame)).toEqual({ x: 640, y: 400 })
  expect(location(-10, 860, box, frame)).toEqual({ x: 0, y: 799 })
  expect(guestKey(new KeyboardEvent('keydown', { key: 'Home', ctrlKey: true }))).toEqual({
    kind: 'key',
    key: 'ctrl+Home',
  })
  expect(guestKey(new KeyboardEvent('keydown', { key: 's', metaKey: true }))).toEqual({
    kind: 'key',
    key: 'ctrl+s',
  })
  expect(guestKey(new KeyboardEvent('keydown', { key: 'ArrowDown' }))).toEqual({ kind: 'key', key: 'Down' })
  expect(guestKey(new KeyboardEvent('keydown', { key: 'A', shiftKey: true }))).toEqual({ kind: 'text', text: 'A' })
})
it('drops stale private frames if an older request finishes after return', async () => {
  status = { ...status, state: 'Ready', running: true }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(2)
  await act(async () => {
    await hook.result.current.submit({ op: 'take' })
  })
  await act(async () => {
    await hook.result.current.submit({ op: 'private', enabled: true, lease: 'owner' })
  })
  let resolve!: (result: ComputerResult) => void
  const pending = new Promise<ComputerResult>((done) => {
    resolve = done
  })
  const hidden = { ...status }
  rpc.mockReturnValueOnce(pending)
  await tick(5)
  await act(async () => {
    await hook.result.current.submit({ op: 'return', lease: 'owner' })
  })
  await act(async () => {
    resolve({ status: hidden, ...frame })
  })
  expect(hook.result.current.frame).toBeUndefined()
  expect(hook.result.current.lease).toBe('')
})
it('stops accepting owner input after a failed heartbeat', async () => {
  status = { ...status, state: 'Ready', running: true }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(2)
  await act(async () => {
    await hook.result.current.submit({ op: 'take' })
  })
  const poll = rpc.getMockImplementation()!
  rpc.mockImplementation((org: string, employee: string, cmd: ComputerCommand) =>
    cmd.op === 'heartbeat' ? Promise.reject(Error('lost')) : poll(org, employee, cmd),
  )
  await tick(11000)
  expect(hook.result.current.lease).toBe('')
  hook.result.current.send({ kind: 'text', text: 'blocked' })
  await tick(20)
  expect(received().some((c) => c.op === 'input')).toBe(false)
})
it('makes no image requests for headless computers, even while they are running', async () => {
  status = {
    ...status,
    plan: { resolved: { desktop: 'none' } } as ComputerStatus['plan'],
    running: true,
    state: 'Working',
  }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(5100)
  expect(received().length).toBeGreaterThan(1)
  expect(received().every((c) => c.op === 'status')).toBe(true)
  expect(hook.result.current.frame).toBeUndefined()
})
it('invalidates queued owner keys immediately on emergency shutdown', async () => {
  status = { ...status, state: 'Ready', running: true }
  const hook = renderHook(() => useDesktop('company', 'j', 'full'))
  await tick(2)
  await act(async () => {
    await hook.result.current.submit({ op: 'take' })
  })
  await act(async () => {
    hook.result.current.send({ kind: 'text', text: 'do not send' })
    hook.result.current.send({ kind: 'key', key: 'Return' })
    await hook.result.current.submit({ op: 'forceStop' })
  })
  expect(received().filter((c) => c.op === 'input' || c.op === 'forceStop')).toEqual([{ op: 'forceStop' }])
  expect(hook.result.current.lease).toBe('')
})
