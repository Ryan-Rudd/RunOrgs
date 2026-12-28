// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Tooltip } from 'radix-ui'
import type { ReactNode } from 'react'
import { newOrg, type Task } from '../model'
import type { MemoryRecord } from '../intelligence-types'
import { blank, flush, useApp } from '../store'
import { Intelligence } from './index'
import { Assignment } from './Assignment'
import { exportProcedure, loadProcedure, formValue } from './form'
import { IntelligenceSettings } from './Settings'
import { assignLive } from '../runtime/client'

vi.mock('../storage', () => ({ repo: { save: vi.fn().mockResolvedValue(undefined) } }))
const runtime = vi.fn()
const setup = (children: ReactNode) => {
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Tooltip.Provider>{children}</Tooltip.Provider>
    </QueryClientProvider>,
  )
}
const preference: MemoryRecord = {
  id: 'preference',
  title: 'Tone',
  kind: 'preference',
  scope: 'company',
  text: 'Plain language.',
  version: 2,
  status: 'pending',
  conflicts: [],
  created: 100,
  updated: 200,
  author: 'owner',
}
const task: Task = {
  id: 't',
  title: 'Assignment',
  employeeId: 'e',
  conversationId: 'c',
  status: 'Complete',
  data: { live: true },
}
beforeEach(() => {
  runtime.mockReset()
  vi.stubGlobal('desktop', { runtime })
  const org = newOrg('Studio')
  org.id = 'org'
  org.settings.execution = 'hermes'
  org.employees.push({ id: 'e', name: 'Jess', role: 'Director', status: 'Idle' })
  org.conversations.push({ id: 'c', members: ['e'], messages: [], draft: 'Previous draft' })
  useApp.setState({
    ws: { ...blank(), orgs: [org], active: 'org', tabs: ['org'], ready: true },
    loaded: true,
    modal: undefined,
  })
})
afterEach(async () => {
  cleanup()
  await flush()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const fill = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })

it('keeps simulated companies out of the execution service', () => {
  useApp.getState().ws.orgs[0].demo = true
  setup(<Intelligence />)
  expect(screen.getByText(/Open a live organization/)).toBeDefined()
  expect(runtime).not.toHaveBeenCalled()
})

it('saves a scoped preference for review and requires an explicit versioned approval', async () => {
  const scoped = { ...preference, scope: 'employee', target: 'e' }
  runtime
    .mockResolvedValueOnce({ records: [] })
    .mockResolvedValueOnce({ records: [scoped], record: scoped })
    .mockRejectedValueOnce(Error('Version conflict'))
  setup(<Intelligence />)
  click('Preferences')
  click('New preference')
  fill('Title', 'Tone')
  fill('Statement', 'Plain language.')
  fill('Scope', 'employee')
  fill('Employee', 'e')
  click('Save for review')
  await screen.findByText('Employee · Jess')
  expect(runtime).toHaveBeenLastCalledWith('intelligence', {
    organizationId: 'org',
    action: 'save',
    input: expect.objectContaining({
      kind: 'preference',
      scope: 'employee',
      target: 'e',
      title: 'Tone',
      text: 'Plain language.',
    }),
  })
  click('Approve')
  await screen.findByText('Version conflict')
  expect(runtime).toHaveBeenLastCalledWith('intelligence', {
    organizationId: 'org',
    action: 'approve',
    id: 'preference',
    expectedVersion: 2,
  })
  expect(screen.getByText('Pending')).toBeDefined()
})

it('keeps mandatory evidence and test requirements visible', async () => {
  runtime.mockResolvedValue({ records: [{ ...preference, kind: 'observation' }] })
  setup(<Intelligence />)
  click('Evidence')
  fireEvent.click(await screen.findByText('Tone'))
  expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(/verification date and supporting evidence/)).toBeDefined()
})

it('only requests inspection on expansion and never executes HTML source or sends a clarification automatically', async () => {
  runtime.mockResolvedValue({
    objective: 'Plan',
    approach: 'Draft',
    deliverables: [],
    expertise: [],
    verification: [],
    questions: ['Which segment?'],
    specification: 'Scope',
    prompt: 'Filtered prompt',
    artifacts: [{ name: 'test.html', mime: 'text/html', text: '<img src=x onerror="alert(1)">' }],
  })
  setup(<Assignment task={task} />)
  expect(runtime).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Assignment details'))
  await screen.findByText('Plan')
  expect(runtime).toHaveBeenCalledWith('intelligence', { organizationId: 'org', action: 'inspect', taskId: 't' })
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText(/<img src=x/)).toBeDefined()
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const objectURL = vi.fn().mockReturnValue('blob:download')
  vi.stubGlobal('URL', { createObjectURL: objectURL, revokeObjectURL: vi.fn() })
  click('Download index.html')
  expect(download.mock.instances[0]).toMatchObject({ download: 'index.html', href: 'blob:download' })
  expect(objectURL.mock.calls[0][0]).toMatchObject({ type: 'text/plain;charset=utf-8' })
  click('Use your judgment')
  expect(useApp.getState().ws.orgs[0].conversations[0].draft).toMatch(
    /Previous draft[\s\S]+Which segment\?[\s\S]+Use your judgment/,
  )
  expect(runtime).toHaveBeenCalledTimes(1)
})

it('sends a task model lock to the service without altering the company model', async () => {
  await assignLive('org', 'e', 'Review the test', 'Check the threshold', 'c', undefined, false, 'local-model')
  expect(runtime).toHaveBeenCalledWith(
    'enqueue',
    expect.objectContaining({ orgId: 'org', employeeId: 'e', model: 'local-model' }),
  )
  expect(useApp.getState().ws.orgs[0].settings.intelligenceModel).toBeUndefined()
})

it('starts revision calls off and stores the configured model name only', async () => {
  runtime.mockResolvedValue({ model: 'local-v2', ready: true, key: 'not-for-workspace' })
  setup(<IntelligenceSettings />)
  expect(screen.getByRole('switch', { name: 'Review completed work' }).getAttribute('aria-checked')).toBe('false')
  click('Lock model')
  await waitFor(() => expect(useApp.getState().ws.orgs[0].settings.intelligenceModel).toBe('local-v2'))
  expect(JSON.stringify(useApp.getState().ws)).not.toContain('not-for-workspace')
})

it('keeps zero-valued measurements and earlier observations on experiment updates', () => {
  const form = new FormData()
  form.set('successThreshold', '3')
  form.set('direction', 'decrease')
  form.set('reading', '0')
  form.set('baseline', '10')
  const input = formValue(form, 'experiment', 'company', {
    ...preference,
    kind: 'experiment',
    experiment: {
      objective: 'Time',
      metric: 'Hours',
      method: 'Timed trial',
      successThreshold: 3,
      observations: [{ at: 101, value: 5 }],
    },
  })
  expect(input.experiment).toMatchObject({
    baseline: 10,
    direction: 'decrease',
    observations: [{ at: 101, value: 5 }, { value: 0 }],
  })
})

it('transfers procedures without grants, employee scopes or previous test claims', () => {
  const raw = exportProcedure({
    ...preference,
    kind: 'skill',
    scope: 'employee',
    target: 'employee-ref',
    skill: {
      competency: 'Writing',
      procedure: ['Draft'],
      verification: ['Proofread'],
      tests: [{ at: 1200, passed: true, result: 'Private result' }],
    },
  })
  expect(raw).not.toContain('Private result')
  expect(raw).not.toContain('employee-ref')
  expect(loadProcedure(raw)).toMatchObject({
    kind: 'skill',
    scope: 'company',
    skill: { verification: ['Proofread'] },
  })
  expect(() => loadProcedure(JSON.stringify({ ...JSON.parse(raw), status: 'approved' }))).toThrow()
})
