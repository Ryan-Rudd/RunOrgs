// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { blank, flush, load, open, useApp } from '../store'
import { repo } from '../storage'
import type { Workspace } from '../model'
import { Onboarding, ProviderFields } from './index'
import { teamError, teamFor, withoutEmployee } from './templates'
import { policyError } from './validation'

let data: Workspace | undefined
vi.mock('../storage', () => ({
  repo: {
    save: vi.fn(async (workspace: Workspace) => {
      data = structuredClone(workspace)
    }),
    load: vi.fn(async () => data),
  },
}))

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
const state = () => useApp.getState().ws

describe('Workspace setup', () => {
  beforeEach(() => {
    useApp.setState({ ws: blank(), loaded: true })
    data = undefined
  })
  afterEach(async () => {
    cleanup()
    await flush()
    delete window.desktop
    vi.clearAllMocks()
  })

  it('restores a draft, edits the review, and creates a fresh company without historical chat', async () => {
    render(<Onboarding />)
    expect(screen.getByRole('heading').textContent).toBe('Welcome to RunOrgs')
    click('Get started')
    click('Continue')
    expect(screen.getByRole('alert').textContent).toContain('full name')
    type('Full name', 'Rowan Avery')
    type('Email address', 'nope')
    click('Continue')
    expect(screen.getByRole('alert').textContent).toContain('email')
    type('Email address', '')
    click('Continue')
    click('Skip for now')
    click('Continue')
    type('Company name', 'Field House')
    type('Primary objective', 'Build an operating plan.')
    await act(async () => {
      await flush()
    })
    cleanup()
    useApp.setState({ ws: blank() })
    await load()
    render(<Onboarding />)
    expect((screen.getByLabelText('Company name') as HTMLInputElement).value).toBe('Field House')
    click('Back')
    click('Continue')
    click('Continue')
    click(/Eleanor Hayes/)
    type('Name', 'Marie Cook')
    click('Continue')
    click('Continue')
    click('Skip for now')
    click('Edit company')
    type('Company name', 'Field Studio')
    click('Return to review')
    click('Create organization')
    await waitFor(() => expect(state().ready).toBe(true))
    expect(state().onboarding).toBeUndefined()
    const org = state().orgs[0]
    expect(org.name).toBe('Field Studio')
    expect(org.employees).toHaveLength(6)
    expect(org.computers).toHaveLength(6)
    expect(org.settings.spendingEnabled).toBe(false)
    const thread = org.conversations.find((c) => c.id === org.chatId)
    expect(thread?.messages).toHaveLength(1)
    expect(thread?.messages[0].text).toContain("Hi Rowan, I'm Marie")
    expect(data?.active).toBe(org.id)
  })

  it('enters a demo and retains all four organizations when another is created', async () => {
    render(<Onboarding />)
    click('Explore a demo workspace')
    click('Enter demo workspace')
    await waitFor(() => expect(state().orgs).toHaveLength(4))
    const first = state().orgs[0].id
    act(() => open('create'))
    type('Company name', 'Workshop')
    click('Continue')
    click(/Custom/)
    click('Continue')
    click('Continue')
    click('Skip for now')
    click('Create organization')
    await waitFor(() => expect(state().orgs).toHaveLength(5))
    expect(state().orgs[0].id).toBe(first)
    expect(state().orgs[4].demo).toBeFalsy()
    expect(state().orgs[4].employees).toEqual([])
  })

  it('only persists a credential reference when using the desktop adapter', async () => {
    const secret = 'credential-for-test-only'
    const store = vi.fn(async () => 'session')
    const test = vi.fn(async () => ['discovered-model'])
    Object.defineProperty(window, 'desktop', {
      value: {
        test,
        secret: store,
        info: async () => ({ secure: false }),
        hasSecret: async () => true,
      },
      configurable: true,
    })
    render(<ProviderFields />)
    click(/^OpenAI/)
    const key = screen.getByPlaceholderText('Enter key')
    fireEvent.change(key, { target: { value: secret } })
    click('Test connection')
    await waitFor(() => expect(test).toHaveBeenCalledOnce())
    await screen.findByDisplayValue('discovered-model')
    click('Save connection')
    await waitFor(() => expect(state().providers).toHaveLength(1))
    await flush()
    expect(store).toHaveBeenCalledWith(expect.stringMatching(/^provider:OpenAI:/), secret)
    expect(JSON.stringify(data)).not.toContain(secret)
    expect(data?.providers[0].data?.model).toBe('discovered-model')
    expect(data?.providers[0].data?.ref).toMatch(/^provider:OpenAI:/)
  })

  it('preserves reporting chains after removal and rejects cycles and unsafe limits', () => {
    const startup = teamFor('Startup')
    expect(teamError(startup)).toBe('')
    const team = withoutEmployee(startup, startup[1])
    expect(teamError(team)).toBe('')
    expect(team.at(-1)?.managerId).toBe(team[0].id)
    team[0].managerId = team[1].id
    expect(teamError(team)).toContain('manager')
    expect(policyError({ spendingEnabled: true })).toContain('limits')
    expect(policyError({ maxTransaction: 10, monthlyBudget: 5 })).toContain('monthly')
    expect(policyError({ maxEmployees: 0 })).toContain('whole number')
  })

  it('leaves the review and draft intact on failed persistence', async () => {
    const ws = blank()
    ws.owner.name = 'Test owner'
    ws.onboarding!.step = 8
    ws.onboarding!.draft.name = 'Save retry'
    useApp.setState({ ws })
    vi.mocked(repo.save).mockRejectedValueOnce(Error('Disk full'))
    render(<Onboarding />)
    click('Create organization')
    expect((await screen.findByRole('alert')).textContent).toContain('storage')
    expect(state().ready).toBe(false)
    expect(state().onboarding?.draft.name).toBe('Save retry')
    click('Create organization')
    await waitFor(() => expect(state().ready).toBe(true))
    expect(state().orgs).toHaveLength(1)
  })
})
