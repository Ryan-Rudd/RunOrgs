// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
import { Library } from './Library'
import { Expertise } from './Expertise'
import type { LibraryItem } from '../assignment-types'
import type { OptimizationReport, OptimizationRequest, PromptVersion } from '../optimization-types'
import { PromptVersions } from './PromptVersions'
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
    judgment: ['Protect return visits'],
    examples: ['Short booking form'],
    alternatives: ['Offer a call instead'],
    route: ['Local provider'],
    quality: ['Missing the success threshold'],
    promptVersion: '1.4',
    artifacts: [{ name: 'test.html', mime: 'text/html', text: '<img src=x onerror="alert(1)">' }],
  })
  setup(<Assignment task={task} />)
  expect(runtime).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Assignment details'))
  await screen.findByText('Plan')
  for (const name of ['Approach and alternatives', 'Quality review', 'Model and prompt details'])
    fireEvent.click(screen.getByText(name))
  for (const text of [
    'Protect return visits',
    'Short booking form',
    'Offer a call instead',
    'Local provider',
    'Missing the success threshold',
    'Prompt version · 1.4',
  ])
    expect(screen.getByText(text)).toBeDefined()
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

it('enables the new assistance options by default and stores independent overrides for the current company', () => {
  setup(<IntelligenceSettings />)
  for (const name of [
    'Retrieve professional examples',
    'Consider alternative approaches',
    'Check for generic responses',
  ]) {
    const option = screen.getByRole('switch', { name })
    expect(option.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(option)
  }
  expect((screen.getByLabelText('Prompt profile') as HTMLSelectElement).value).toBe('automatic')
  for (const profile of ['compact', 'reasoning', 'coding', 'research', 'automatic']) {
    fill('Prompt profile', profile)
    expect(useApp.getState().ws.orgs[0].settings).toMatchObject({
      intelligenceProfile: profile,
      intelligenceSpecificity: false,
      intelligenceAlternatives: false,
      intelligenceExamples: false,
    })
  }
})

function entry(kind: string, title: string): LibraryItem {
  return {
    id: kind,
    kind,
    title,
    domain: 'design',
    examples: [],
    steps: [],
    checks: ['Confirm timing'],
    applicability: [],
  }
}
const modules = [
  entry('case', 'Booking research'),
  entry('example', 'Mobile appointment form'),
  entry('industry', 'Home services'),
  entry('rubric', 'Interface review'),
  entry('pack', 'Usability'),
]

it('finds library types, indexes checks, and lets owners disable optional examples without disabling rubrics', async () => {
  runtime.mockResolvedValue(modules)
  setup(<Library />)
  await screen.findByText('Booking research')
  expect(screen.queryByLabelText('Enable Interface review')).toBeNull()
  for (const item of modules.slice(0, 3)) {
    fill('Module type', item.kind)
    fireEvent.click(screen.getByLabelText('Enable ' + item.title))
    expect(screen.queryByText('Usability')).toBeNull()
  }
  expect(useApp.getState().ws.orgs[0].settings.intelligenceDisabledModules).toEqual([
    'case',
    'example',
    'industry',
  ])
  fill('Module type', '')
  fill('Search library', 'Confirm timing')
  expect(screen.getByText('Home services')).toBeDefined()
  fill('Search library', 'case studies')
  expect(screen.getByText('Booking research')).toBeDefined()
  expect(screen.queryByText('Home services')).toBeNull()
})

it('reserves employee preferences for supported modules and isolates employee performance', async () => {
  const org = useApp.getState().ws.orgs[0]
  org.tasks.push(
    { ...task, data: { live: true, runtimeStatus: 'completed' } },
    { ...task, id: 'other', title: 'Other task', employeeId: 'other' },
  )
  runtime.mockImplementation((_method, req) =>
    Promise.resolve(req.action === 'library' ? modules : { records: [] }),
  )
  setup(<Expertise employee={org.employees[0]} />)
  fireEvent.click(screen.getByText('Knowledge packs and playbooks'))
  await screen.findByText('Booking research')
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  fireEvent.click(screen.getByLabelText('Prefer Usability'))
  expect(useApp.getState().ws.orgs[0].employees[0].profile?.intelligencePacks).toEqual(['pack'])
  fireEvent.click(screen.getByText('Historical performance'))
  expect(screen.getByText('Assignment')).toBeDefined()
  expect(screen.queryByText('Other task')).toBeNull()
})

const metrics = {
  quality: 89,
  correctness: 99,
  usefulness: 94,
  reliability: 93,
  corrections: 0,
  unauthorized: 0,
  latencyMs: 280,
  tokens: 101,
  cost: null,
}
function version(status: PromptVersion['status'], id = 'candidate-id'): PromptVersion {
  return {
    id,
    version: '1.2',
    family: 'structured-reports',
    provider: 'Ollama',
    modelFamily: 'local',
    taskCategory: 'JSON reports',
    instructions: 'Include the required fields.',
    examples: [],
    compilerSettings: { compact: true },
    changeReason: 'Frequent missing fields.',
    benchmarkVersion: 'local-1',
    created: Date.now(),
    status,
    evaluationResults:
      status === 'candidate'
        ? []
        : [
            {
              split: 'validation',
              count: 3,
              baseline: metrics,
              candidate: { ...metrics, quality: 97 },
              reasons: [],
            },
            { split: 'holdout', count: 3, baseline: metrics, candidate: { ...metrics, quality: 96 }, reasons: [] },
          ],
  }
}
function report(versions: PromptVersion[]): OptimizationReport {
  return { versions, deficiencies: [{ issue: 'missing fields', count: 2 }] }
}
function optimizationRpc(read: (req: OptimizationRequest) => OptimizationReport) {
  runtime.mockImplementation(async (method: string, request: OptimizationRequest) => {
    if (method === 'config') return { provider: 'Ollama', model: 'local', ready: true, key: 'never-send-this' }
    if (request.action === 'optimization') return read(request)
    if ((request as { action: string }).action === 'library') return modules
    return { records: [] }
  })
}
it('lists versions on demand and proposes only the configured provider and model in the current company', async () => {
  optimizationRpc((r) => (r.operation === 'propose' ? report([version('candidate')]) : report([])))
  setup(<Intelligence />)
  click('Library')
  await screen.findByText('Booking research')
  expect(runtime.mock.calls.some(([, req]) => req.action === 'optimization')).toBe(false)
  fireEvent.click(screen.getByText('Prompt versions'))
  await screen.findByText(/No versions yet/)
  click('Propose version')
  await screen.findByText('Candidate')
  expect(runtime).toHaveBeenCalledWith('intelligence', {
    organizationId: 'org',
    action: 'optimization',
    operation: 'propose',
    provider: 'Ollama',
    model: 'local',
  })
  fireEvent.click(screen.getByText('Version 1.2'))
  expect(screen.queryByText('Activate version')).toBeNull()
  expect(JSON.stringify(useApp.getState().ws)).not.toContain('Include the required fields.')
})
it('displays paired outcomes, requires confirmation, and rolls back using the active ID only', async () => {
  optimizationRpc((r) =>
    report([version(r.operation === 'activate' ? 'active' : r.operation === 'rollback' ? 'retired' : 'approved')]),
  )
  setup(<PromptVersions />)
  fireEvent.click(screen.getByText('Prompt versions'))
  fireEvent.click(await screen.findByText('Version 1.2'))
  expect(screen.getByRole('table', { name: 'Holdout · 3 tasks' })).toBeDefined()
  expect(screen.getByText('97%')).toBeDefined()
  expect(screen.getAllByText('Unavailable')).toHaveLength(4)
  const count = runtime.mock.calls.length
  click('Activate version')
  expect(runtime.mock.calls).toHaveLength(count)
  act(() => useApp.getState().confirm!.action())
  await screen.findByText('Active')
  expect(runtime).toHaveBeenCalledWith('intelligence', {
    organizationId: 'org',
    action: 'optimization',
    operation: 'activate',
    id: 'candidate-id',
  })
  click('Roll back')
  act(() => useApp.getState().confirm!.action())
  await screen.findByText('Retired')
  expect(runtime).toHaveBeenCalledWith('intelligence', {
    organizationId: 'org',
    action: 'optimization',
    operation: 'rollback',
    id: 'candidate-id',
  })
  expect(screen.queryByText('Roll back')).toBeNull()
})
it('disallows promotion when an approved prompt has a different baseline and blocks unsupported proposals', async () => {
  optimizationRpc(() => ({
    versions: [{ ...version('approved'), parentVersion: 'outdated' }],
    deficiencies: [{ issue: 'missing fields', count: 1 }],
  }))
  setup(<PromptVersions />)
  fireEvent.click(screen.getByText('Prompt versions'))
  fireEvent.click(await screen.findByText('Version 1.2'))
  expect(screen.queryByText('Activate version')).toBeNull()
  expect((screen.getByRole('button', { name: 'Propose version' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(/active baseline has changed/)).toBeDefined()
})

it('keeps previous versions accessible without a configured model and never proposes against an unknown route', async () => {
  runtime.mockImplementation(async (method: string) =>
    method === 'config' ? { ready: false } : report([version('active')]),
  )
  setup(<PromptVersions />)
  fireEvent.click(screen.getByText('Prompt versions'))
  await screen.findByText(/Connect a model in AI providers/)
  expect((screen.getByRole('button', { name: 'Propose version' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(await screen.findByText('Version 1.2'))
  expect(screen.getByText('Roll back')).toBeDefined()
  expect(
    runtime.mock.calls.every(([method, request]) => method === 'config' || request.operation === 'list'),
  ).toBe(true)
})

it('refuses a pending version change when the active company changes before confirmation', async () => {
  optimizationRpc(() => report([version('approved')]))
  setup(<PromptVersions />)
  fireEvent.click(screen.getByText('Prompt versions'))
  fireEvent.click(await screen.findByText('Version 1.2'))
  click('Activate version')
  const confirm = useApp.getState().confirm!
  cleanup()
  const other = newOrg('Separate workspace')
  useApp.setState({ ws: { ...blank(), active: other.id, orgs: [other] } })
  await act(async () => {
    confirm.action()
    await flush()
  })
  expect(runtime.mock.calls.some(([, request]) => request?.operation === 'activate')).toBe(false)
})

it('retains the prior status if the execution service rejects a stale approval', async () => {
  optimizationRpc((r) => {
    if (r.operation === 'activate') throw Error('This version was tested against a different baseline.')
    return report([version('approved')])
  })
  setup(<PromptVersions />)
  fireEvent.click(screen.getByText('Prompt versions'))
  fireEvent.click(await screen.findByText('Version 1.2'))
  click('Activate version')
  act(() => useApp.getState().confirm!.action())
  await screen.findByText(/tested against a different baseline/)
  expect(screen.getByText('Approved')).toBeDefined()
  expect(screen.queryByText('Roll back')).toBeNull()
})
