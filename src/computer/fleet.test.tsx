// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import { Tooltip } from 'radix-ui'
import { newOrg } from '../model'
import { useApp, blank } from '../store'
import type { ComputerStatus, ComputerCommand } from '../runtime/computer'
import type { Session } from './desktopSession'
import { Fleet, fleetSummary } from './fleet'
import { diagnosticReport } from './MachineTools'
import { GuestNetwork } from './GuestNetwork'
import { Environment } from './Environment'
import { workstationImages } from '../workstations/plan'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../runtime/computer', () => ({ computer: rpc }))
vi.mock('../runtime/client', () => ({
  useLiveJobs: () => [{ employeeId: 'analyst', status: 'running', title: 'sensitive assignment' }],
}))
vi.mock('../storage', () => ({ repo: { save: vi.fn() } }))

function fixture() {
  const org = newOrg('Fixture')
  org.settings = { employeeDesktop: true, execution: 'hermes' }
  org.employees = [
    { id: 'analyst', name: 'Ana', department: 'Research', role: 'Analyst', status: 'Idle' },
    { id: 'operator', name: 'Omar', department: 'Operations', role: 'Operations manager', status: 'Idle' },
  ]
  org.computers = org.employees.map((e) => ({
    id: e.id + '-computer',
    employeeId: e.id,
    name: e.name + ' machine',
    status: 'Offline',
  }))
  useApp.setState({ ws: { ...blank(), orgs: [org], active: org.id, ready: true } })
  return org
}
function sample(fields: Partial<ComputerStatus> = {}): ComputerStatus {
  return {
    employeeId: 'analyst',
    container: 'private-instance',
    state: 'Ready',
    running: true,
    paused: false,
    private: false,
    cpu: 18,
    memory: 12 * 1024 * 1024,
    storage: 67,
    provider: 'Docker',
    hardware: { cpu: 1, memory: 1024, storage: 10, mode: 'automatic', idleMinutes: 10, priority: 5 },
    limits: { active: 2, cpu: 4, memory: 8192, storage: 100 },
    snapshots: [],
    activity: [],
    ...fields,
  }
}
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  useApp.setState({ ws: blank(), confirm: undefined })
})

it('reports measured usage only for running computers and storage across all reported homes', () => {
  const ready = sample(),
    stopped = sample({ employeeId: 'operator', running: false, state: 'Stopped', sleeping: true, storage: 5 })
  expect(fleetSummary([ready, stopped])).toMatchObject({
    total: 2,
    unknown: 0,
    running: 1,
    sleeping: 1,
    cpu: 18,
    memory: ready.memory,
    storage: 72,
  })
  expect(fleetSummary([ready, undefined])).toMatchObject({
    total: 2,
    unknown: 1,
    cpu: undefined,
    memory: undefined,
    storage: undefined,
  })
  expect(fleetSummary([sample({ memory: 0 }), stopped])).toMatchObject({
    cpu: undefined,
    memory: undefined,
    storage: 72,
  })
  expect(
    fleetSummary([sample({ running: false, state: 'Waiting for resources', sleeping: true, pending: true })]),
  ).toMatchObject({ waiting: 1, sleeping: 0, pending: 1, attention: 1 })
})

it('reads the list without waking a desktop, hides private activity, and starts only the selected employee', async () => {
  const org = fixture()
  const sensitive = sample({ private: true, error: 'sensitive error', activeApps: ['sensitive app'] })
  const idle = sample({ employeeId: 'operator', running: false, state: 'Stopped', sleeping: true })
  rpc.mockImplementation(async (_org: string, employee: string, cmd: ComputerCommand) => {
    if (cmd.op === 'fleet') return { status: sensitive, fleet: [sensitive, idle] }
    if (cmd.op === 'wake' && employee === 'operator') return { status: idle }
    throw Error('Unexpected RPC')
  })
  render(
    <Tooltip.Provider>
      <Fleet org={org} grid={false} focus={vi.fn()} />
    </Tooltip.Provider>,
  )
  await waitFor(() =>
    expect(screen.getByRole('status', { name: 'Computer status for Omar' }).textContent).toEqual('Sleeping'),
  )
  expect(rpc.mock.calls).toEqual([[org.id, 'analyst', { op: 'fleet' }]])
  expect(screen.getByRole('table').outerHTML).not.toContain('sensitive')
  expect((screen.getByRole('button', { name: 'Configure computer for Ana' }) as HTMLButtonElement).disabled).toBe(
    true,
  )
  fireEvent.change(screen.getByLabelText('Filter by department'), { target: { value: 'Operations' } })
  expect(screen.queryByText('Ana')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Start computer for Omar' }))
  await waitFor(() => expect(rpc).toHaveBeenCalledWith(org.id, 'operator', { op: 'wake' }))
  expect(rpc.mock.calls.filter(([, , c]) => c.op !== 'fleet')).toHaveLength(1)
})

it('exports only allowlisted health measurements', () => {
  const text = diagnosticReport(
    sample({
      activity: [{ at: 1, detail: 'private activity' }],
      provider: 'private host',
      error: 'private failure',
      activeApps: ['private editor'],
      actual: { digest: 'private digest', arch: 'arm64', image: 'private image', startupMs: 219 },
      network: { employee: { mode: 'approved', approved: ['private.org'], blocked: [] } },
    }),
  )
  expect(text).not.toContain('private')
  expect(text).not.toContain('analyst')
  expect(JSON.parse(text)).toMatchObject({ hasError: true, cpuPercent: 18, storageBytes: 67, startupMs: 219 })
})

it('checks saved host restrictions locally, validates proposed hosts and requires owner confirmation', async () => {
  const org = fixture()
  const status = sample({
    network: { company: { mode: 'approved', approved: ['*.example.org'], blocked: ['no.example.org'] } },
  })
  const submit = vi.fn()
  render(<GuestNetwork org={org} person={org.employees[0]} session={{ status, submit } as unknown as Session} />)
  const check = screen.getByLabelText('Website hostname')
  fireEvent.change(check, { target: { value: 'workspace.example.org' } })
  screen.getByText('Allowed by saved policy.')
  fireEvent.change(check, { target: { value: 'sub.no.example.org' } })
  screen.getByText('Blocked by saved policy.')
  const button = screen.getByRole('button', { name: 'Save network policy' }) as HTMLButtonElement
  fireEvent.change(screen.getByLabelText('Network access'), { target: { value: 'approved' } })
  expect(button.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Approved websites'), { target: { value: 'http://127.0.0.1:80' } })
  expect(button.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Approved websites'), { target: { value: 'Workspace.Example.org' } })
  fireEvent.click(button)
  expect(submit).not.toHaveBeenCalled()
  expect(rpc).not.toHaveBeenCalled()
  expect(useApp.getState().confirm?.title).toContain('Ana')
  await useApp.getState().confirm!.action()
  expect(submit).toHaveBeenCalledWith({
    op: 'network',
    scope: 'employee',
    policy: { mode: 'approved', approved: ['workspace.example.org'], blocked: [] },
  })
})

it('stages legacy migration, requires confirmation, and keeps preferences unchanged if the host rejects it', async () => {
  const org = fixture()
  const person = org.employees[0]
  const status = sample({ state: 'Stopped', running: false, revision: 0 })
  const host = {
    cpu: 4,
    memory: 8192,
    arch: 'arm64' as const,
    limits: status.limits,
    imageDigests: Object.fromEntries(workstationImages().map((id) => [id, 'sha256:' + 'b'.repeat(64)])),
  }
  const submit = vi.fn().mockResolvedValue({ status: { ...status, error: 'Review the new image.' } })
  const session = { status, submit } as unknown as Session
  const props = { org, person, host, session }
  const { rerender } = render(<Environment {...props} />)
  screen.getByText(/Legacy setup/)
  fireEvent.change(screen.getByLabelText('Computer profile'), { target: { value: 'balanced' } })
  fireEvent.click(screen.getByRole('button', { name: 'Apply configuration' }))
  expect(submit).not.toHaveBeenCalled()
  expect(useApp.getState().confirm?.detail).toMatch(/migrate/)
  await useApp.getState().confirm!.action()
  expect(submit).toHaveBeenCalledWith({
    op: 'applyPlan',
    desired: { profile: 'balanced' },
    revision: 0,
    mode: 'automatic',
  })
  expect(useApp.getState().ws.orgs[0].employees[0].profile).toBeUndefined()
  rerender(<Environment {...props} person={{ ...person, profile: { desktopMode: 'none' } }} />)
  expect((screen.getByRole('button', { name: 'Apply configuration' }) as HTMLButtonElement).disabled).toBe(true)
  screen.getByText(/preferences changed/)
})
