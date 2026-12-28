// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { blank, flush, load, open, useApp } from '../store'
import { type Workspace } from '../model'
import { Onboarding } from './index'
import { Intelligence } from './Intelligence'
import { HermesSetup } from '../runtime/Setup'
import { type Authorization } from './runtime-types'
import { Appoint, AssignTask } from '../people/Appoint'
import { Founder } from '../business/founder'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

let persisted: Workspace | undefined
let discoveryFailure = false
let remote = false
let connected = false
vi.mock('../storage', () => ({
  repo: {
    save: vi.fn(async (ws: Workspace) => {
      persisted = structuredClone(ws)
    }),
    load: vi.fn(async () => persisted),
  },
}))

const available = {
  checkout: '/test/isolated',
  ready: true,
  version: 'test-version',
  python: '3.12',
  browser: 'Chromium detected',
  revision: 'test-revision',
  detail: 'Runtime verified.',
}
const noConnection = { provider: '', model: '', ready: false }
const runtime = vi.fn(async (method: string, payload: Record<string, unknown>): Promise<unknown> => {
  if (method === 'health') return { remote }
  if (method === 'discover' && discoveryFailure) throw Error('Service failed.')
  if (method === 'discover') return available
  if (method === 'choose') return '/test/isolated'
  if (method === 'config') return noConnection
  if (method === 'models') return payload.provider === 'openai-codex' ? ['test-codex-model'] : ['test-model']
  if (method === 'intelligence' && payload.action === 'list') return { records: [] }
  if (method === 'configure') return { provider: payload.provider, model: payload.model, ready: true }
  if (method === 'oauth') return { state: connected ? 'connected' : 'disconnected', detail: 'Sign in.' }
  throw new Error('Unexpected runtime method: ' + method)
})
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const next = () => click('Continue')
const data = () => useApp.getState().ws
const launch = () => {
  render(<Onboarding />)
  click('Get started')
  click('More options')
  click(/^Run locally/)
}

describe('Hermes setup through a restricted desktop bridge', () => {
  beforeEach(() => {
    persisted = undefined
    discoveryFailure = false
    remote = false
    Object.defineProperty(window, 'desktop', { configurable: true, value: { platform: 'darwin', runtime } })
    useApp.setState({ ws: blank(), loaded: true, modal: undefined, confirm: undefined })
  })
  afterEach(async () => {
    cleanup()
    await flush()
    delete window.desktop
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  it('creates a supervised team from one form without showing a healthy runtime', async () => {
    render(<Onboarding />)
    click('Get started')
    type('Business name', 'Boca Detail')
    type('What do you want to do?', 'Mobile detailing in Boca Raton.')
    await screen.findByRole('button', { name: 'Create business' })
    expect(screen.queryByText(/Hermes/)).toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
    click('Create business')
    await waitFor(() => expect(data().ready).toBe(true))
    const org = data().orgs[0]
    expect(org.name).toBe('Boca Detail')
    expect(org.employees.length).toBeGreaterThan(0)
    expect(org.settings).toMatchObject({ execution: 'hermes', spendingEnabled: false })
    expect(org.autonomy).toBe('Supervised')
    expect(org.tasks).toHaveLength(0)
    expect(runtime.mock.calls.some(([m]) => m === 'install' || m === 'enqueue')).toBe(false)
  })

  it('offers installation only when missing and rechecks without losing the form', async () => {
    let installed = false
    runtime.mockImplementation(async (method) => {
      if (method === 'health') return { remote: false }
      if (method === 'install') {
        installed = true
        return { ok: true }
      }
      if (method === 'discover')
        return installed ? available : { ...available, checkout: '', ready: false, git: '/usr/bin/git', uv: '' }
      throw Error(method)
    })
    render(<Onboarding />)
    click('Get started')
    type('Business name', 'Boca Detail')
    await screen.findByText('Download and install')
    expect(installed).toBe(false)
    click('Download and install')
    await screen.findByRole('button', { name: 'Create business' })
    expect(runtime).toHaveBeenCalledWith('install', { action: 'start' })
    expect(screen.queryByText(/Hermes/)).toBeNull()
    expect(screen.getByDisplayValue('Boca Detail')).toBeDefined()
  })

  it('prepares a reviewed founder plan and editable hire without starting an employee', async () => {
    render(<Onboarding />)
    click('Get started')
    click('More options')
    click(/^Start a new business/)
    type(
      'Business idea',
      'An AI receptionist agency for independent dental practices in South Florida. I have $1,000 and one hour a day available.',
    )
    next()
    expect((screen.getByLabelText('Target customer') as HTMLInputElement).value).toBe(
      'independent dental practices',
    )
    expect((screen.getByLabelText('Geographic market') as HTMLInputElement).value).toBe('South Florida')
    click('Use your judgment')
    expect((screen.getByLabelText('Starting capital') as HTMLInputElement).value).toBe('1000')
    expect((screen.getByLabelText('Hours per day') as HTMLInputElement).value).toBe('1')
    type('Risk tolerance', 'Low')
    type('Desired outcome', 'Verify commercial demand and obtain five customers.')
    next()
    type('Company name', 'Reception Studio')
    click('Use this plan')
    click(/^Run locally/)
    await screen.findByText('Runtime verified.')
    next()
    expect(screen.queryByText('Choose an AI model')).toBeNull()
    next()
    type('Full name', 'Testing Owner')
    next()
    next()
    expect(screen.getByText('Call Flow Specialist')).toBeDefined()
    next()
    next()
    next()
    await screen.findByText('Hermes test-version · Ready')
    click('Create organization')
    await waitFor(() => expect(data().ready).toBe(true))
    const org = data().orgs[0]
    expect(org.page).toBe('Business')
    expect(org.founder?.brief.risk).toBe('Low')
    expect(org.settings.spendingEnabled).toBe(false)
    expect(org.tasks).toHaveLength(0)
    cleanup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Founder />
      </QueryClientProvider>,
    )
    click('Review assignment')
    cleanup()
    render(<AssignTask id={org.employees[0].id} />)
    expect((screen.getByLabelText('Task') as HTMLInputElement).value).toBe(org.founder?.assignments[0].title)
    cleanup()
    act(() => open('appoint'))
    render(<Appoint />)
    type(
      'What should this employee accomplish?',
      'Identify qualified prospects and prepare personalized outreach.',
    )
    click('Prepare role')
    type('Position', 'Business Development Associate')
    click('Appoint employee')
    const updated = data().orgs[0]
    expect(updated.employees.at(-1)?.role).toBe('Business Development Associate')
    expect(updated.conversations.at(-1)?.draft).toContain('Identify qualified prospects')
    expect(updated.tasks).toHaveLength(0)
    expect(runtime.mock.calls.some(([method]) => method === 'enqueue')).toBe(false)
  })

  it('resumes desktop discovery, creates real employees with empty threads and keeps demo identities separate', async () => {
    launch()
    expect(await screen.findByText('Runtime verified.')).toBeDefined()
    await flush()
    expect(persisted?.onboarding?.step).toBe(10)
    cleanup()
    useApp.setState({ ws: blank() })
    await load()
    render(<Onboarding />)
    expect(await screen.findByText('Runtime verified.')).toBeDefined()
    next()
    expect(screen.queryByText('Choose an AI model')).toBeNull()
    expect(screen.getByRole('heading', { name: /Where should/ })).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /Keep the RunOrgs service/ }))
    next()
    type('Full name', 'Casey Owner')
    next()
    type('Company name', 'Active company')
    type('Primary objective', 'Qualify three prospective buyers.')
    next()
    expect(screen.getByText('Founding team')).toBeDefined()
    expect(screen.getByText('Business Development Specialist')).toBeDefined()
    click(/James Foster/)
    type('Name', 'Research test')
    next()
    next()
    expect(screen.getByText(/Use a browser/)).toBeDefined()
    next()
    expect(await screen.findByText('Hermes test-version · Ready')).toBeDefined()
    click('Create organization')
    await waitFor(() => expect(data().ready).toBe(true))
    const org = data().orgs[0]
    expect(org.settings.execution).toBe('hermes')
    expect(org.demo).toBe(false)
    expect(org.employees).toHaveLength(3)
    const [lead, analyst, development] = org.employees
    expect(lead.role).toBe('Chief Executive Officer')
    expect(analyst.managerId).toBe(lead.id)
    expect(development.managerId).toBe(lead.id)
    expect(analyst.name).toBe('Research test')
    expect(org.employees.every((e) => e.profile?.computer === 'None' && !e.model)).toBe(true)
    expect(org.chatId).toBe(org.conversations.find((c) => c.members[0] === lead.id)?.id)
    expect(org.conversations).toHaveLength(3)
    expect(org.conversations.flatMap((c) => c.messages)).toEqual([])
    expect(org.objectives[0].name).toBe('Qualify three prospective buyers.')
    expect(org.computers).toEqual([])
    expect(org.approvals).toEqual([])
    expect(org.tasks).toEqual([])
    expect(persisted?.prefs.background).toBe(true)

    act(() => open('create'))
    click('More options')
    click(/Create a demo organization/)
    type('Company name', 'Simulated company')
    next()
    next()
    next()
    click('Skip for now')
    click('Create organization')
    await waitFor(() => expect(data().orgs).toHaveLength(2))
    expect(data().orgs[1].settings.execution).toBe('demo')
    expect(data().orgs[1].computers).toHaveLength(6)
    expect(data().orgs[0].computers).toEqual([])
  })

  it('keeps a failed service check honest and permits local setup without silently enabling a simulation', async () => {
    discoveryFailure = true
    launch()
    expect((await screen.findByRole('alert')).textContent).toContain('Service failed.')
    click('Set up later')
    expect(data().onboarding?.draft.settings.execution).toBe('hermes')
    click(/^Self-hosted server/)
    expect(screen.getByText(/Remote execution requires/)).toBeDefined()
    fireEvent.click(await screen.findByRole('button', { name: 'Continue locally' }))
    expect(data().onboarding?.data?.destination).toBe('local')
    expect(data().onboarding?.draft.settings.execution).toBe('hermes')
  })

  it('discloses a remote connection before offering a shared model', async () => {
    remote = true
    launch()
    await screen.findByText(/Manage the installation directly/)
    expect(screen.queryByRole('button', { name: 'Install managed copy' })).toBeNull()
    next()
    expect(screen.getByRole('heading', { name: /Where should/ })).toBeDefined()
    cleanup()
    render(<Intelligence />)
    await screen.findByText(/ChatGPT device authorization requires a local service/)
    expect(screen.queryByRole('button', { name: /Sign in with ChatGPT/ })).toBeNull()
  })

  it('asks before installing, exposes genuine installation status and supports cancellation', async () => {
    render(<HermesSetup />)
    await screen.findByText('Runtime verified.')
    click('Install managed copy')
    expect(runtime).not.toHaveBeenCalledWith('install', expect.anything())
    runtime
      .mockResolvedValueOnce('')
      .mockResolvedValueOnce({ ...available, installing: true, progress: 'Checking dependencies' })
    await act(async () => {
      useApp.getState().confirm?.action()
    })
    expect(await screen.findByText('Checking dependencies')).toBeDefined()
    expect(runtime).toHaveBeenCalledWith('install', { action: 'start' })
    runtime.mockResolvedValueOnce('')
    click('Cancel installation')
    expect(await screen.findByText('Runtime verified.')).toBeDefined()
    expect(runtime).toHaveBeenCalledWith('install', { action: 'cancel' })
  })

  it('recognizes a saved ChatGPT account after reload without a shared model', async () => {
    connected = true
    try {
      const first = render(<Intelligence />)
      await screen.findByText('ChatGPT connected')
      first.unmount()
      render(<Intelligence />)
      fireEvent.click(await screen.findByText('ChatGPT connected'))
      await screen.findByText('test-codex-model')
      expect(screen.queryByText('Start device sign-in')).toBeNull()
      expect(runtime).not.toHaveBeenCalledWith('oauth', { action: 'start' })
    } finally {
      connected = false
    }
  })

  it('holds temporary authorization codes only for the initiating view and allows cancellation', async () => {
    render(<Intelligence />)
    fireEvent.click(await screen.findByText('Sign in with ChatGPT'))
    await screen.findByText('Start device sign-in')
    const response: Authorization = {
      state: 'waiting',
      code: 'TEST-CODE',
      detail: 'Waiting',
      expiresAt: Date.now() + 120000,
    }
    runtime.mockResolvedValueOnce(response)
    click('Start device sign-in')
    expect(await screen.findByText('TEST-CODE')).toBeDefined()
    expect(screen.queryByLabelText('Default model')).toBeNull()
    expect(JSON.stringify(data())).not.toContain('TEST-CODE')
    runtime.mockResolvedValueOnce({ state: 'cancelled', detail: 'Stopped.' })
    click('Cancel sign-in')
    expect(await screen.findByText('Stopped.')).toBeDefined()
    expect(screen.queryByText('TEST-CODE')).toBeNull()
    expect(runtime).not.toHaveBeenCalledWith('configure', expect.anything())
  })

  it('waits for verified authentication, then requires explicit shared provider consent', async () => {
    render(<Intelligence />)
    fireEvent.click(await screen.findByText('Sign in with ChatGPT'))
    await screen.findByText('Start device sign-in')
    vi.useFakeTimers()
    runtime
      .mockResolvedValueOnce({ state: 'starting', detail: 'Starting' })
      .mockResolvedValueOnce({ state: 'connected', detail: 'Broker verified.' })
    await act(async () => {
      click('Start device sign-in')
    })
    expect(screen.queryByLabelText('Default model')).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1850)
    })
    expect(screen.getByText('Broker verified.')).toBeDefined()
    click('test-codex-model')
    expect((screen.getByRole('button', { name: 'Verify and use model' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /Allow all live employees/ }))
    await act(async () => {
      click('Verify and use model')
    })
    expect(runtime).toHaveBeenCalledWith('configure', { provider: 'openai-codex', model: 'test-codex-model' })
    expect(screen.getByText(/OpenAI Codex · test-codex-model/)).toBeDefined()
  })

  it.each(['cancelled', 'connected'])('reconciles device expiration with a %s broker result', async (state) => {
    render(<Intelligence />)
    fireEvent.click(await screen.findByText('Sign in with ChatGPT'))
    await screen.findByText('Start device sign-in')
    vi.useFakeTimers()
    runtime
      .mockResolvedValueOnce({ state: 'waiting', code: 'TEST-TEMP', expiresAt: Date.now() + 350 })
      .mockResolvedValueOnce({ state, detail: 'Authorization finished' })
    await act(async () => {
      click('Start device sign-in')
    })
    expect(screen.getByText('TEST-TEMP')).toBeDefined()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(runtime).toHaveBeenCalledWith('oauth', { action: 'cancel' })
    expect(screen.queryByText('TEST-TEMP')).toBeNull()
    expect(!!screen.queryByText(/device code expired/)).toBe(state === 'cancelled')
    expect(!!screen.queryByLabelText('Default model')).toBe(state === 'connected')
  })

  it('keeps API key input out of workspace data and masks failure details', async () => {
    render(<Intelligence />)
    click(/^Use an OpenAI API key/)
    const secret = 'test-key-for-configuration'
    type(/OpenAI API key/, secret)
    click('Load models')
    await screen.findByLabelText('Search models')
    click('test-model')
    fireEvent.click(screen.getByRole('checkbox', { name: /Allow all live employees/ }))
    runtime.mockRejectedValueOnce(new Error('Sensitive diagnostic ' + secret))
    click('Verify and use model')
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).not.toContain(secret)
    expect((screen.getByLabelText('OpenAI API key') as HTMLInputElement).value).toBe('')
    expect(JSON.stringify(data())).not.toContain(secret)
    expect(JSON.stringify(persisted) || '').not.toContain(secret)
  })
})
