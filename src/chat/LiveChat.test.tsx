// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Tooltip } from 'radix-ui'
import { newOrg } from '../model'
import { blank, edit, flush, useApp } from '../store'
import { reconcile, type LiveJob } from '../runtime/client'
import { AssignTask } from '../people/Appoint'
import { EmployeeProfile } from '../people/Profile'
import { Chat, TaskDetail } from './index'
import { ComputerPanel } from '../computer/Panel'

// Keep the real runtime client, projection, store and components together.
// Only the desktop IPC boundary and local disk writes are replaced.
vi.mock('../storage', () => ({ repo: { save: vi.fn().mockResolvedValue(undefined) } }))
const runtime = vi.fn()
const config = vi.fn()
const now = Date.now()
function job(extra: Partial<LiveJob> = {}): LiveJob {
  return {
    id: 'turn',
    taskId: 'turn',
    orgId: 'org',
    employeeId: 'lead',
    conversationId: 'thread',
    text: 'Review this',
    title: 'Review this',
    created: now,
    updated: now,
    source: 'owner',
    due: now,
    priority: 1,
    attempt: 1,
    route: 'local',
    status: 'running',
    ...extra,
  }
}
function project(...jobs: LiveJob[]) {
  act(() => reconcile({ jobs, reviews: [], events: [], session: 'test', cursor: 0, full: true }))
}
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  runtime.mockReset().mockResolvedValue(undefined)
  config.mockReset().mockResolvedValue({ provider: '', model: '', ready: false })
  vi.stubGlobal('desktop', {
    runtime: (method: string, data: unknown) => (method === 'config' ? config(data) : runtime(method, data)),
  })
  const org = newOrg('Research')
  org.id = 'org'
  org.settings.execution = 'hermes'
  org.employees.push(
    { id: 'lead', name: 'Maya', role: 'Director', status: 'Idle' },
    { id: 'analyst', name: 'Emery', managerId: 'lead', role: 'Analyst', status: 'Idle' },
  )
  org.chatId = 'thread'
  org.conversations.push(
    { id: 'thread', members: ['lead'], messages: [] },
    { id: 'other', members: ['analyst'], messages: [] },
  )
  org.files.push({ id: 'file', name: 'PRIVATE_FILE', type: 'document', text: 'PRIVATE_TEXT' })
  org.knowledge.push({ id: 'doc', name: 'PRIVATE_DOC' })
  useApp.setState({
    ws: { ...blank(), orgs: [org], tabs: [org.id], active: org.id, ready: true },
    loaded: true,
    modal: undefined,
    confirm: undefined,
    locked: false,
  })
  project()
})
afterEach(async () => {
  cleanup()
  await flush()
  vi.unstubAllGlobals()
})
function renderChat() {
  render(
    <Tooltip.Provider>
      <Chat />
    </Tooltip.Provider>,
  )
  return screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement
}

it('shows a changing wait reason even for snapshots in the same millisecond, then clears it', () => {
  edit((o) => {
    o.settings.employeeDesktop = true
  })
  renderChat()
  const turn = job({ desktop: { stage: 'assigned' }, status: 'queued' })
  project(turn)
  expect(screen.getByText('Starting')).toBeDefined()
  project({ ...turn, queueReason: 'Waiting for memory on the host' })
  expect(screen.getByText('Waiting for memory on the host')).toBeDefined()
  project({ ...turn, queueReason: 'Computer paused · Choose Continue working on the desktop' })
  expect(screen.queryByText('Waiting for memory on the host')).toBeNull()
  expect(screen.getByText(/Computer paused/)).toBeDefined()
  expect(screen.getByRole('button', { name: 'Open computer' })).toBeDefined()
  const held = { ...turn, queueReason: 'Private control active · Return control when ready' }
  project(held)
  expect(screen.getByRole('button', { name: 'Review private session' })).toBeDefined()
  expect(useApp.getState().ws.orgs[0].panel).toBeTruthy()
  act(() =>
    edit((o) => {
      o.panel = false
    }),
  )
  project(held)
  expect(useApp.getState().ws.orgs[0].panel).toBeFalsy()
  project({ ...turn, status: 'running', queueReason: 'Stale reason' })
  expect(screen.queryByText(/Computer paused|Stale reason/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Watch computer' })).toBeDefined()
})

it('indicates blocked budget holds without showing tool output', () => {
  renderChat()
  project(job({ status: 'blocked', budgetHeld: true, summary: '{"action":"DO_NOT_SHOW"}' }))
  expect(screen.getByText(/Budget on hold/)).toBeDefined()
  expect(screen.getByRole('log').textContent).not.toMatch(/DO_NOT_SHOW|[{}]/)
})

it('watches the current task and shows only its confirmed steps without exposing protocol frames', async () => {
  edit((o) => {
    o.settings.employeeDesktop = true
  })
  renderChat()
  const turn = job({
    desktop: { stage: 'browsing', steps: 2 },
    summary: 'Scrolling through the results',
    partial: '{"action":"INTERNAL_PAYLOAD"}',
  })
  const step = { orgId: 'org', employeeId: 'lead', taskId: 'turn', version: 1, at: now, type: 'Computer' } as const
  act(() =>
    reconcile({
      jobs: [turn],
      reviews: [],
      events: [
        { ...step, id: 'a', seq: 1, detail: 'Opened Firefox' },
        { ...step, id: 'b', seq: 2, detail: 'Clicked search' },
        { ...step, id: 'c', seq: 3, detail: '{"action":"INTERNAL_PAYLOAD"}' },
        { ...step, id: 'd', seq: 4, detail: 'SECRET', orgId: 'different' },
      ],
      full: true,
      cursor: 4,
      session: 'test',
    }),
  )
  expect(screen.getByText('Scrolling through the results')).toBeDefined()
  const activity = screen.getByText('Activity')
  expect(activity.closest('details')?.open).toBe(false)
  fireEvent.click(activity)
  fireEvent.click(screen.getByText(/3 computer actions/))
  expect(screen.getByText(/2 steps/)).toBeDefined()
  expect(screen.getByText('Clicked search')).toBeDefined()
  expect(screen.getByRole('log').textContent).not.toMatch(/SECRET|INTERNAL_PAYLOAD|[{}]/)
  fireEvent.click(screen.getByRole('button', { name: 'Watch computer' }))
  expect(useApp.getState().ws.orgs[0]).toMatchObject({ panel: true, computerId: 'live-lead' })
  expect(runtime).not.toHaveBeenCalled()
  project({ ...turn, status: 'completed', summary: 'Finished checking the page.', updated: now + 3000 })
  expect(thread().messages.map((m) => m.text)).toEqual(['Review this', 'Finished checking the page.'])
  expect(screen.queryByRole('button', { name: 'Watch computer' })).toBeNull()
})

it.each([
  [true, -1],
  [false, -1],
  [true, 0],
  [false, 1],
] as const)('returns private control (authorized=%s, close button=%s)', async (granted, closeIndex) => {
  edit((o) => {
    o.settings.employeeDesktop = true
  })
  const origin = 'https://login.example.invalid'
  const computerVault = vi.fn().mockResolvedValue({ filled: granted })
  const privateLogin = vi.fn()
  vi.stubGlobal('desktop', { ...window.desktop, computerVault, privateLogin })
  const turn = job({
    status: 'waiting',
    desktop: { stage: 'signin', loginOrigin: origin },
    summary: 'Private sign-in required',
  })
  project(turn)
  let status = {
    employeeId: 'lead',
    running: true,
    state: 'Paused',
    private: true,
    paused: true,
    provider: 'Docker',
    hardware: { mode: 'automatic' },
    memory: 0,
    cpu: 0,
  }
  runtime.mockImplementation(async (method, data) => {
    if (method === 'health') return { remote: false }
    if (method !== 'computer') throw Error('Unexpected request')
    if (data.op === 'take') {
      status = { ...status, state: 'Owner controlling' }
      return { status, lease: 'private-lease' }
    }
    if (data.op === 'frame') return { status, image: '/9j/test', width: 1280, height: 800 }
    if (data.op === 'return') status = { ...status, state: 'Ready', private: false, paused: false }
    return { status }
  })
  function Shell() {
    const org = useApp((state) => state.ws.orgs[0])
    return (
      <>
        <Chat />
        {org.panel && <ComputerPanel id={org.computerId!} />}
      </>
    )
  }
  render(
    <Tooltip.Provider>
      <Shell />
    </Tooltip.Provider>,
  )
  expect((screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement).disabled).toBe(true)
  await screen.findByText(/Complete MFA manually/)
  if (granted) {
    await screen.findByText(/Vault submitted your login/)
    expect(screen.queryByLabelText('Website password')).toBeNull()
  } else {
    await screen.findByLabelText('Website password')
  }
  expect(computerVault).toHaveBeenCalledExactlyOnceWith({
    action: 'connect',
    orgId: 'org',
    employeeId: 'lead',
    taskId: 'turn',
    origin,
    lease: 'private-lease',
  })
  expect(privateLogin).not.toHaveBeenCalled()
  expect(screen.queryByText('Use Vault login')).toBeNull()
  expect(runtime).toHaveBeenCalledWith('computer', {
    orgId: 'org',
    employeeId: 'lead',
    op: 'take',
    signInTask: 'turn',
  })
  expect(runtime.mock.calls.filter(([, d]) => d?.op === 'take')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: 'Private input mode' })).toBeNull()
  await screen.findByAltText('Live desktop for Maya')
  expect(
    runtime.mock.calls.filter(([, d]) => d?.op === 'frame').every(([, d]) => d.lease === 'private-lease'),
  ).toBe(true)
  if (closeIndex === 1) {
    runtime.mockRejectedValueOnce(Error('Transfer failed'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Close computer' })[1])
    await screen.findByText(/Private action was not confirmed/)
    expect(useApp.getState().ws.orgs[0].panel).toBe(true)
  }
  if (closeIndex >= 0) {
    fireEvent.click(screen.getAllByRole('button', { name: 'Close computer' })[Number(closeIndex)])
    await waitFor(() => expect(useApp.getState().ws.orgs[0].panel).toBe(false))
    expect(useApp.getState().confirm).toBeFalsy()
    expect(runtime.mock.calls.filter(([, d]) => d?.op === 'return')).toHaveLength(closeIndex === 1 ? 2 : 1)
  } else {
    fireEvent.click(screen.getByRole('button', { name: 'Return control' }))
    const confirm = useApp.getState().confirm!
    expect(confirm.title).toContain('private input')
    expect(runtime.mock.calls.some(([, d]) => d?.op === 'return')).toBe(false)
    act(() => confirm.action())
  }
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith('computer', {
      orgId: 'org',
      employeeId: 'lead',
      op: 'return',
      lease: 'private-lease',
    }),
  )
  project({ ...turn, status: 'running', desktop: { stage: 'resumed' }, summary: 'Resuming work' })
  expect(screen.getByText('Resuming work', { selector: '.work-current > div' })).toBeDefined()
  expect(useApp.getState().ws.orgs[0].tasks).toHaveLength(1)
  expect(runtime.mock.calls.filter(([, d]) => d?.op === 'take')).toHaveLength(1)
})

it('does not open a background sign-in or reopen a dismissed sign-in on refresh', () => {
  edit((o) => {
    o.settings.employeeDesktop = true
  })
  const turn = job({ status: 'waiting', desktop: { stage: 'signin' } })
  project({ ...turn, id: 'other-task', taskId: 'other-task', conversationId: 'other', employeeId: 'analyst' })
  expect(useApp.getState().ws.orgs[0].panel).toBeFalsy()
  project()
  project(turn)
  expect(useApp.getState().ws.orgs[0].panel).toBe(true)
  edit((o) => {
    o.panel = false
  })
  project(turn)
  expect(useApp.getState().ws.orgs[0].panel).toBe(false)
})

it('drops an unclaimed automatic handoff when the owner navigates away', async () => {
  edit((o) => {
    o.settings.employeeDesktop = true
  })
  project(job({ status: 'waiting', desktop: { stage: 'signin' } }))
  renderChat()
  expect(useApp.getState().ws.orgs[0].panel).toBe(true)
  act(() =>
    edit((o) => {
      o.panel = false
    }),
  )
  cleanup()
  runtime.mockImplementation(async (method: string) =>
    method === 'health'
      ? { remote: false }
      : {
          status: {
            employeeId: 'lead',
            running: true,
            state: 'Paused',
            private: true,
            paused: true,
            provider: 'Docker',
            hardware: { mode: 'automatic' },
            memory: 0,
            cpu: 0,
          },
        },
  )
  render(
    <Tooltip.Provider>
      <ComputerPanel id="live-lead" />
    </Tooltip.Provider>,
  )
  await screen.findByText('Take control to sign in privately')
  expect(runtime.mock.calls.some(([, command]) => command?.op === 'take')).toBe(false)
})

it('separates signed-in page text consent from public browsing and keeps both decisions single-use', async () => {
  edit((o) => {
    o.settings.employeeDesktop = true
  })
  renderChat()
  const turn = job({ status: 'waiting', desktop: { stage: 'browsing' } })
  runtime.mockResolvedValue({ ok: true })
  for (const resumed of [false, true]) {
    const id = resumed ? 'private' : 'public'
    act(() =>
      reconcile({
        jobs: [turn],
        reviews: [
          {
            id,
            taskId: 'turn',
            employeeId: 'lead',
            orgId: 'org',
            status: 'Pending',
            type: 'Hermes',
            title: 'Review',
            at: now,
            data: {
              kind: 'desktopResearch',
              live: true,
              body: 'https://example.org/',
              interactive: true,
              hosts: 'example.org,docs.example.org',
              rememberRead: true,
              resumeBrowser: resumed,
              version: id,
            },
          },
        ],
        events: [],
        cursor: 0,
        session: 'test',
        full: false,
      }),
    )
    expect(screen.queryByRole('combobox', { name: 'Permission for this exact URL and employee' })).toBeNull()
    const label = resumed ? 'Allow signed-in text' : 'Allow once'
    expect(screen.getByText(resumed ? /private account information/ : /public page text/)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: label }))
    await waitFor(() =>
      expect(runtime).toHaveBeenCalledWith('decision', { version: id, orgId: 'org', id, action: 'approve' }),
    )
  }
})
const thread = () => useApp.getState().ws.orgs[0].conversations[0]
it('submits the scoped text once, without files or knowledge, and waits for the daemon to author history', async () => {
  const input = renderChat()
  expect(screen.queryByRole('button', { name: 'Attach or reference' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Record voice note' })).toBeNull()
  fireEvent.change(input, { target: { value: 'Review this' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(input.value).toEqual(''))
  expect(runtime).toHaveBeenCalledTimes(1)
  expect(runtime).toHaveBeenCalledWith('enqueue', {
    orgId: 'org',
    employeeId: 'lead',
    conversationId: 'thread',
    title: 'Review this',
    text: 'Review this',
    id: expect.any(String),
    parentId: undefined,
  })
  expect(thread().messages).toEqual([])
})
it('preserves edits made while a submission is pending', async () => {
  let finish!: () => void
  runtime.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  const input = renderChat()
  fireEvent.change(input, { target: { value: 'First task' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(runtime).toHaveBeenCalledOnce())
  fireEvent.change(input, { target: { value: 'Next task' } })
  await act(async () => finish())
  expect(thread().draft).toBe('Next task')
})
it('retains failed drafts without a fabricated response or local task', async () => {
  runtime.mockRejectedValueOnce(new Error('Provider unavailable'))
  const input = renderChat()
  fireEvent.change(input, { target: { value: 'Blocked task' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(await screen.findByText('Provider unavailable')).toBeTruthy()
  expect(input.value).toBe('Blocked task')
  expect(thread().messages).toEqual([])
  expect(useApp.getState().ws.orgs[0].tasks).toEqual([])
})
it('rejects stale attachments, paused employees and mixed recipients before dispatch', () => {
  act(() =>
    edit((o) => {
      o.conversations[0].attachments = ['file']
    }),
  )
  const input = renderChat()
  fireEvent.change(input, { target: { value: 'Review this' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.getByText(/Remove the attachments/)).toBeTruthy()
  act(() =>
    edit((o) => {
      o.conversations[0].attachments = []
      o.employees[0].paused = true
    }),
  )
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.getByText(/Resume Maya/)).toBeTruthy()
  act(() =>
    edit((o) => {
      o.employees[0].paused = false
      o.conversations[0].members.push('analyst')
    }),
  )
  expect(screen.queryByRole('textbox', { name: 'Message' })).toBeNull()
  expect(runtime).not.toHaveBeenCalled()
})
it('shows only the active turn’s status, stops and retries via the daemon, then shows one final result and artifact', async () => {
  renderChat()
  project(
    job({ partial: 'Working on it' }),
    job({ id: 'foreign', taskId: 'foreign', orgId: 'unrelated', partial: 'Secret' }),
    job({
      id: 'second',
      taskId: 'second',
      employeeId: 'analyst',
      conversationId: 'other',
      partial: 'Other thread',
    }),
  )
  expect(screen.queryByText('Working on it')).toBeNull()
  expect(screen.getByText('Thinking')).toBeTruthy()
  expect(screen.queryByText('Secret')).toBeNull()
  expect(screen.queryByText('Other thread')).toBeNull()
  expect(thread().messages.map((m) => m.text)).toEqual(['Review this'])
  fireEvent.click(screen.getByRole('button', { name: 'Stop generation' }))
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith('control', { orgId: 'org', taskId: 'turn', action: 'stop' }),
  )
  project(job({ status: 'failed', error: 'Service unavailable' }))
  expect(screen.queryByText('Working on it')).toBeNull()
  expect(screen.getByText('Service unavailable')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry task' }))
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith('control', { orgId: 'org', taskId: 'turn', action: 'retry' }),
  )
  const done = job({
    status: 'completed',
    attempt: 2,
    result: 'Final report',
    artifact: { name: 'Analysis.txt', text: 'Final report' },
  })
  project(done)
  project(done)
  expect(screen.queryByRole('button', { name: 'Retry task' })).toBeNull()
  expect(screen.getByText('Analysis.txt')).toBeTruthy()
  expect(thread().messages.map((m) => m.text)).toEqual(['Review this', 'Final report'])
})
it('flags completed responses that still need human review without offering a retry or stop', () => {
  const reply = job({ status: 'completed', result: 'Which segment should the offer target?' })
  project(reply)
  renderChat()
  expect(screen.queryByRole('button', { name: 'Needs review' })).toBeNull()
  project({ ...reply, needsReview: true })
  expect(useApp.getState().ws.orgs[0].tasks[0]).toMatchObject({
    status: 'Needs review',
    data: { runtimeStatus: 'completed', needsReview: true },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Needs review' }))
  expect(useApp.getState().modal).toMatchObject({ name: 'task', id: 'turn' })
  cleanup()
  render(
    <Tooltip.Provider>
      <TaskDetail id="turn" />
    </Tooltip.Provider>,
  )
  expect(screen.getByText('Hermes · Needs review')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Revise instructions' })).toBeDefined()
  expect(screen.queryByRole('button', { name: /Retry task|Cancel task/ })).toBeNull()
})
it('waits for every nested assignment and its review before reporting completion', () => {
  const lead = job({ status: 'completed' })
  const child = job({
    id: 'child',
    taskId: 'child',
    parentId: lead.id,
    employeeId: 'analyst',
    conversationId: 'other',
    source: 'employee',
    status: 'completed',
  })
  const nested = job({
    ...child,
    id: 'nested',
    taskId: 'nested',
    parentId: child.id,
    status: 'queued',
    queueReason: 'Employee paused',
  })
  project(lead, nested, child)
  renderChat()
  expect(screen.getByText('1 of 2 done')).toBeDefined()
  expect(screen.getByText('Employee paused')).toBeDefined()
  expect(screen.queryByText(/Completed by/)).toBeNull()
  project({ ...nested, status: 'completed', needsReview: true })
  expect(screen.queryByText(/Completed by/)).toBeNull()
  project({ ...nested, status: 'completed', needsReview: false })
  expect(screen.getByText('2 of 2 done')).toBeDefined()
  expect(screen.getByText(/Completed by/)).toBeDefined()
})

it('distinguishes a delegated child from its manager and links to the parent record', () => {
  project(
    job({ status: 'completed' }),
    job({
      id: 'child',
      taskId: 'child',
      parentId: 'turn',
      source: 'employee',
      employeeId: 'analyst',
      text: 'Analyze',
      title: 'Analyze',
      conversationId: 'other',
      usage: 123,
    }),
  )
  renderChat()
  expect(screen.getByRole('button', { name: 'Delegated to 1 agent' })).toBeTruthy()
  cleanup()
  render(
    <Tooltip.Provider>
      <TaskDetail id="child" />
    </Tooltip.Provider>,
  )
  expect(screen.getByText(/Assigned by Maya/)).toBeTruthy()
  expect(screen.getByRole('button', { name: /Parent/ })).toBeTruthy()
  expect(screen.getByText('123')).toBeTruthy()
})
it('dispatches an assignment only to an eligible direct report and includes its parent', async () => {
  project(job({ status: 'completed' }))
  useApp.setState({ modal: { name: 'assign', id: 'lead', tab: 'turn' } })
  render(
    <Tooltip.Provider>
      <AssignTask id="lead" />
    </Tooltip.Provider>,
  )
  expect(screen.getAllByRole('option')).toHaveLength(1)
  fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Verify' } })
  fireEvent.change(screen.getByLabelText('Instructions'), { target: { value: 'Find sources' } })
  fireEvent.click(screen.getByRole('button', { name: 'Assign task' }))
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith(
      'enqueue',
      expect.objectContaining({
        orgId: 'org',
        parentId: 'turn',
        employeeId: 'analyst',
        conversationId: 'other',
        title: 'Verify',
        text: 'Verify\nFind sources',
      }),
    ),
  )
  expect(useApp.getState().ws.orgs[0].tasks).toHaveLength(1)
})
it('reads provider metadata and reported usage without displaying a demo model', async () => {
  config.mockResolvedValue({ provider: 'Test provider', model: 'Test model', ready: true })
  project(
    job({ status: 'completed', usage: 42 }),
    job({ id: 'other', taskId: 'other', employeeId: 'analyst', conversationId: 'other', usage: 200 }),
  )
  render(
    <Tooltip.Provider>
      <EmployeeProfile id="lead" tab="Usage" />
    </Tooltip.Provider>,
  )
  expect(await screen.findByText('Test model')).toBeTruthy()
  expect(screen.getByText('42')).toBeTruthy()
  expect(screen.queryByText(/Demo|simulation/)).toBeNull()
})

it('never renders fragments, actions, mixed replies or malformed tool calls as employee text', () => {
  renderChat()
  const log = screen.getByRole('log')
  const wire = '{"action":"delegate","employee":"1","instructions":"INTERNAL_PAYLOAD"}'
  for (const partial of ['{', '{"ac', 'I will check.\n' + wire, '```json\n' + wire, wire]) {
    project(job({ partial }))
    expect(log.textContent).not.toMatch(/[{}]|INTERNAL_PAYLOAD|json/)
  }
  project(job({ status: 'completed', result: wire, summary: 'I asked Emery to start.' }))
  expect(log.textContent).toContain('I asked Emery to start.')
  for (const [i, result] of [
    wire,
    'Here is the plan. ' + wire,
    '```json\n' + wire,
    wire.slice(0, 34),
    '["INTERNAL_PAYLOAD"]',
  ].entries()) {
    const id = 'response-' + i
    project(job({ id, taskId: id, status: 'completed', result }))
    expect(log.textContent).not.toMatch(/[{}]|INTERNAL_PAYLOAD|json/)
    expect(thread().messages.some((m) => m.text.includes('INTERNAL_PAYLOAD'))).toBe(false)
  }
  cleanup()
  renderChat()
  expect(screen.getByRole('log').textContent).not.toMatch(/[{}]|INTERNAL_PAYLOAD|json/)
})

it('keeps pending draft decisions visible when folded and collapses a finished handoff', () => {
  const root = job({ status: 'completed', summary: 'I asked Emery to start.' })
  const child = job({
    id: 'child',
    taskId: 'child',
    employeeId: 'analyst',
    conversationId: 'other',
    source: 'employee',
    parentId: root.id,
    title: 'Write an email',
    text: 'Write an email',
    status: 'waiting',
    summary: 'I prepared a draft.',
  })
  const review = {
    id: 'request',
    orgId: 'org',
    employeeId: 'analyst',
    taskId: 'child',
    at: now,
    type: 'Hermes',
    title: 'Review draft',
    data: {
      kind: 'draft',
      body: 'Hello from Emery',
      recipient: 'test@example.invalid',
      live: true,
      version: 'v1',
    },
  }
  renderChat()
  act(() =>
    reconcile({
      jobs: [root, child],
      reviews: [{ ...review, status: 'Pending' }],
      events: [],
      session: 'test',
      cursor: 1,
      full: true,
    }),
  )
  const header = screen.getByRole('button', { name: 'Delegated to 1 agent' })
  fireEvent.click(header)
  expect(screen.getByText('Hello from Emery')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Review draft' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Allow once' })).toBeNull()
  fireEvent.click(header)
  act(() =>
    reconcile({
      jobs: [
        {
          ...child,
          status: 'completed',
          updated: now + 5000,
          artifact: { name: 'Draft-123.txt', text: 'Hello from Emery' },
        },
      ],
      reviews: [{ ...review, status: 'Approved' }],
      events: [],
      session: 'test',
      cursor: 2,
      full: false,
    }),
  )
  expect(header.getAttribute('aria-expanded')).toBe('false')
  expect(screen.getByText('Saved email draft')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Review draft' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Saved email draft/ }))
  expect(useApp.getState().modal).toMatchObject({ name: 'file', id: 'artifact-child' })
})

it('selects a model in the chat bar for this employee only', async () => {
  const scope = { orgId: 'org', employeeId: 'lead' }
  const original = { provider: 'OpenAI', model: 'first', ready: true, hasKey: true, overridden: false }
  config.mockResolvedValue(original)
  runtime.mockImplementation(async (method) => {
    if (method === 'models') return ['first', 'second']
    if (method === 'health') return { remote: false }
    if (method === 'configure') {
      const saved = { ...original, model: 'second', overridden: true }
      config.mockResolvedValue(saved)
      return saved
    }
  })
  renderChat()
  fireEvent.click(await screen.findByRole('button', { name: 'Maya model · first' }))
  expect(config).toHaveBeenCalledWith(scope)
  fireEvent.click(await screen.findByRole('button', { name: 'second' }))
  fireEvent.click(screen.getByRole('button', { name: 'Use model' }))
  expect(await screen.findByRole('button', { name: 'Maya model · second' })).toBeTruthy()
  expect(runtime).toHaveBeenCalledWith('configure', {
    ...scope,
    model: 'second',
    provider: 'OpenAI',
    reuseKey: true,
  })
})

it('adjusts Astra effort inline and resets without saving until applied', async () => {
  const active = { provider: 'OpenAI', model: 'gpt-6.3-astra', ready: true, hasKey: true, overridden: true }
  config.mockResolvedValue(active)
  runtime.mockImplementation(async (method, params) => {
    if (method === 'health') return { remote: false }
    if (method === 'models') return [active.model]
    if (method === 'configure') {
      const saved = { ...active, reasoningEffort: params.reasoningEffort }
      config.mockResolvedValue(saved)
      return saved
    }
  })
  renderChat()
  fireEvent.click(await screen.findByRole('button', { name: 'Maya model · gpt-6.3-astra' }))
  const slider = await screen.findByRole('slider', { name: 'Reasoning effort' })
  expect(document.querySelector('.ro-backdrop')).toBeNull()
  for (const [i, name] of ['Low', 'Medium', 'High', 'Extra high', 'Max'].entries()) {
    fireEvent.change(slider, { target: { value: String(i) } })
    expect(slider.getAttribute('aria-valuetext')).toBe(name)
  }
  fireEvent.click(screen.getByRole('button', { name: 'Reset effort' }))
  expect(slider.getAttribute('aria-valuetext')).toBe('Provider default')
  expect(runtime.mock.calls.some(([method]) => method === 'configure')).toBe(false)
  fireEvent.change(slider, { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Use model' }))
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith(
      'configure',
      expect.objectContaining({ employeeId: 'lead', reasoningEffort: 'max' }),
    ),
  )
})

it('loads the signed-in ChatGPT catalog in chat and retries without asking for an ID', async () => {
  let requests = 0
  runtime.mockImplementation(async (method, payload) => {
    if (method === 'health') return { remote: false }
    if (method === 'oauth') return { state: 'connected' }
    if (method === 'models') {
      if (++requests === 1) throw Error('Catalog unavailable')
      return { ids: ['account-model', 'small'], levels: { 'account-model': ['low', 'high'] } }
    }
    if (method === 'configure') {
      const saved = {
        provider: payload.provider,
        model: payload.model,
        reasoningEffort: payload.reasoningEffort,
        ready: true,
        overridden: true,
      }
      config.mockResolvedValue(saved)
      return saved
    }
  })
  renderChat()
  fireEvent.click(screen.getByRole('button', { name: 'Maya model · Choose model' }))
  expect(screen.queryByText('Choose a provider')).toBeNull()
  await screen.findByText('Catalog unavailable')
  expect(screen.queryByRole('textbox', { name: 'Employee model' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh models' }))
  const slider = await screen.findByRole('slider')
  expect(slider.getAttribute('max')).toBe('1')
  expect(screen.queryByText('small')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'account-model' }))
  await screen.findByText('small')
  fireEvent.click(screen.getByRole('button', { name: 'account-model' }))
  fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Use model' }))
  await screen.findByRole('button', { name: 'Maya model · account-model' })
  expect(runtime).toHaveBeenCalledWith('configure', {
    orgId: 'org',
    employeeId: 'lead',
    provider: 'openai-codex',
    model: 'account-model',
    reasoningEffort: 'low',
  })
})

it('lists connected models together without mixing API credentials into ChatGPT', async () => {
  config.mockResolvedValue({ provider: 'OpenAI', model: 'first', ready: true, hasKey: true })
  runtime.mockImplementation(async (method, payload) => {
    if (method === 'health') return { remote: false }
    if (method === 'oauth') return { state: 'connected' }
    if (method === 'models')
      return payload.provider === 'OpenAI' ? ['first', 'second'] : { ids: ['third'], levels: {} }
    if (method === 'configure') return { ...payload, ready: true, overridden: true }
  })
  renderChat()
  fireEvent.click(await screen.findByRole('button', { name: 'Maya model · first' }))
  await screen.findByText('second')
  fireEvent.click(await screen.findByText('third'))
  fireEvent.click(screen.getByRole('button', { name: 'Use model' }))
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith('configure', {
      provider: 'openai-codex',
      model: 'third',
      employeeId: 'lead',
      orgId: 'org',
    }),
  )
})

it('keeps likely credential pastes out of saved drafts and dispatch', async () => {
  const input = renderChat()
  const sample = 'Sign in using synthetic-user and fixture-secret'
  const event = fireEvent.paste(input, { clipboardData: { getData: () => sample, files: [] } })
  expect(event).toBe(false)
  expect(screen.getByText(/Keep credentials out of chat/)).toBeDefined()
  expect(input.disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
  expect(input.disabled).toBe(false)
  fireEvent.change(input, { target: { value: sample } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input.value).toBe('')
  expect(JSON.stringify(useApp.getState().ws)).not.toContain('fixture-secret')
  expect(JSON.stringify(runtime.mock.calls)).not.toContain('fixture-secret')
})
