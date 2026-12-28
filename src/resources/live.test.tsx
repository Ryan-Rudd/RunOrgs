// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { newOrg } from '../model'
import { blank, flush, useApp } from '../store'
import { Files, FilePreview, Integrations, KnowledgeDetail, Vault } from './index'
import { requestRevision, requestUse, resourceDecision, revokeAllResources } from './decisions'

vi.mock('../storage', () => ({ repo: { save: async () => {} } }))

const org = () => useApp.getState().ws.orgs[0]
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const runtime = vi.fn()
describe('Hermes company resources', () => {
  beforeEach(() => {
    const primary = newOrg('North')
    primary.settings.execution = 'hermes'
    primary.employees.push({
      id: 'analyst',
      name: 'Mira',
      role: 'Researcher',
      status: 'Idle',
      permissions: { browse: false },
    })
    primary.knowledge.push(
      { id: 'notes', name: 'Meeting notes', text: 'Company facts.', at: 1, data: { scope: 'Every employee' } },
      { id: 'manual', name: 'Manual', data: { references: ['notes'] } },
    )
    primary.integrations.push({ id: 'slack', type: 'Slack', name: 'Slack', data: { status: 'Demo' } })
    primary.vault.push({
      id: 'token',
      name: 'Contacts',
      type: 'API credentials',
      data: { service: 'Catalog', employees: ['analyst'] },
    })
    primary.files.push({ id: 'artifact-job', name: 'Results.txt', text: 'Source text.', employeeId: 'analyst' })
    primary.tasks.push({
      id: 'job',
      title: 'Research report',
      employeeId: 'analyst',
      files: ['artifact-job'],
      status: 'Complete',
      data: { live: true },
    })
    useApp.setState({
      ws: { ...blank(), ready: true, active: primary.id, tabs: [primary.id], orgs: [primary] },
      loaded: true,
      locked: false,
      modal: undefined,
      confirm: undefined,
    })
  })
  afterEach(async () => {
    cleanup()
    await flush()
    delete window.desktop
    runtime.mockReset()
  })

  it('keeps demo grant and document approval functions inert even with migrated grants', () => {
    const o = org()
    const before = structuredClone(o)
    requestRevision(o, o.knowledge[0], 'analyst', 'Changed')
    requestUse(o, o.vault[0], 'analyst')
    expect(
      resourceDecision(
        o,
        {
          id: 'sim',
          type: 'Vault',
          title: 'Grant',
          at: 1,
          employeeId: 'analyst',
          status: 'Pending',
          data: { vaultId: 'token', revision: 0 },
        },
        true,
      ),
    ).toBe(false)
    revokeAllResources(o)
    expect(o).toEqual(before)
  })

  it('checks actual installation and connection configuration without calling external tools', async () => {
    runtime.mockImplementation(async (method: string) =>
      method === 'discover'
        ? { ready: true, version: '1.2.3' }
        : { ready: true, provider: 'openai-codex', model: 'configured-model', endpoint: 'never-expose.invalid' },
    )
    Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime } })
    render(
      <Tooltip.Provider>
        <Integrations />
      </Tooltip.Provider>,
    )
    expect(await screen.findByText(/Installation verified · 1.2.3/)).toBeDefined()
    expect(screen.getByText(/configured-model · Configured/)).toBeDefined()
    expect(screen.queryByText(/never-expose/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Connect Slack/ })).toBeNull()
    expect(screen.getByText('External tools and MCP')).toBeDefined()
    click(/Review access · Read a public URL/)
    expect(screen.getByText(/Blocked · Employee permission disabled/)).toBeDefined()
    expect(runtime.mock.calls.map((c) => c[0])).toEqual(['discover', 'config'])
  })

  it('does not present configured tools or offer sample connections when the bridge is missing', async () => {
    render(
      <Tooltip.Provider>
        <Integrations />
      </Tooltip.Provider>,
    )
    expect(await screen.findAllByText('Service unavailable')).toHaveLength(2)
    expect(screen.queryByText(/Slack|Demo/)).toBeNull()
  })

  it('shows vault metadata to the owner without payment, simulated grants or use requests', () => {
    render(
      <Tooltip.Provider>
        <Vault />
      </Tooltip.Provider>,
    )
    expect(screen.queryByText('Payment methods')).toBeNull()
    expect(screen.queryByText('Shared resources')).toBeNull()
    click(/Contacts/)
    expect(screen.queryByText('Request demo use')).toBeNull()
    expect(screen.queryByText(/Authorized employees/)).toBeNull()
    click('Edit item')
    expect(screen.queryByText(/Authorized employees/)).toBeNull()
    click('Save item')
    expect(org().vault[0].data).toEqual({ service: 'Catalog' })
    expect(org().approvals).toEqual([])
  })

  it('offers saved sign-in only for one employee with a saved site and account', async () => {
    const orgId = org().id
    org().settings.employeeDesktop = true
    org().employees[0].permissions = { browse: true }
    org().vault.push({
      id: 'login',
      type: 'Logins',
      name: 'Team Portal',
      data: { website: 'https://login.example.invalid/', username: 'fixture' },
    })
    const computerVault = vi
      .fn()
      .mockResolvedValueOnce({ grants: [], history: [] })
      .mockResolvedValueOnce({
        grants: [
          {
            employeeId: 'analyst',
            expiresAt: Date.now() + 3600000,
            automaticOrigin: 'https://login.example.invalid',
          },
        ],
        history: [],
      })
    Object.defineProperty(window, 'desktop', {
      configurable: true,
      value: { computerVault, info: async () => ({ secure: true }), hasSecret: async () => true },
    })
    render(
      <Tooltip.Provider>
        <Vault />
      </Tooltip.Provider>,
    )
    click(/Team Portal/)
    const employee = await screen.findByLabelText('Employee computer')
    fireEvent.change(employee, { target: { value: 'company' } })
    expect(screen.queryByLabelText(/Submit this login/)).toBeNull()
    fireEvent.change(employee, { target: { value: 'id:analyst' } })
    fireEvent.click(screen.getByLabelText(/Submit this login/))
    click('Grant access')
    expect(await screen.findByText(/Saved sign-in · https/)).toBeDefined()
    expect(computerVault).toHaveBeenLastCalledWith({
      action: 'autoGrant',
      orgId,
      itemId: 'login',
      employeeId: 'analyst',
      hours: 24,
    })
  })

  it('manages real computer grants separately from exported login metadata', async () => {
    const orgId = org().id
    org().settings.employeeDesktop = true
    org().vault.push({ id: 'login', type: 'Logins', name: 'Team Portal' })
    const empty = { grants: [], history: [] }
    const computerVault = vi
      .fn()
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce({
        grants: [{ employeeId: 'analyst', expiresAt: Date.now() + 3600000 }],
        history: [{ action: 'grant', employeeId: null, at: Date.now() }],
      })
      .mockResolvedValueOnce(empty)
    const secret = vi.fn(async () => 'secure')
    Object.defineProperty(window, 'desktop', {
      configurable: true,
      value: { computerVault, secret, info: async () => ({ secure: true }), hasSecret: async () => true },
    })
    render(
      <Tooltip.Provider>
        <Vault />
      </Tooltip.Provider>,
    )
    click(/Team Portal/)
    fireEvent.change(await screen.findByLabelText('Employee computer'), { target: { value: 'company' } })
    fireEvent.change(screen.getByLabelText('Access duration'), { target: { value: '1' } })
    click('Grant access')
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke access for Mira' }))
    await act(async () => {})
    expect(computerVault.mock.calls.map(([request]) => request)).toEqual([
      { action: 'inspect', orgId, itemId: 'login' },
      { action: 'grant', orgId, itemId: 'login', employeeId: null, hours: 1 },
      { action: 'revoke', orgId, itemId: 'login', employeeId: 'analyst' },
    ])
    expect(secret).not.toHaveBeenCalled()
    click('Edit item')
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'fixture-only' } })
    await act(async () => {
      click('Save item')
    })
    expect(secret).toHaveBeenCalledWith('vault:' + orgId + ':login', 'fixture-only')
    expect(JSON.stringify(org())).not.toContain('fixture-only')
    expect(org().events[0].title).toMatch(/grants cleared/)
    expect(org().vault.find((v) => v.id === 'login')?.data).toEqual({})
  })

  it('shows documents as owner-only, deletes versions on confirmation and clears references', () => {
    render(
      <Tooltip.Provider>
        <KnowledgeDetail id="notes" />
      </Tooltip.Provider>,
    )
    expect(screen.getByText(/Owner only/)).toBeDefined()
    expect(screen.queryByText('Propose')).toBeNull()
    expect(screen.queryByText('Access')).toBeNull()
    click('Delete document')
    expect(org().knowledge).toHaveLength(2)
    act(() => useApp.getState().confirm!.action())
    expect(org().knowledge).toHaveLength(1)
    expect(org().knowledge[0].data?.references).toEqual([])
    expect(org().approvals).toEqual([])
  })

  it('shows employee provenance for the local artifact and hides the sharing rail', () => {
    render(
      <Tooltip.Provider>
        <Files />
        <FilePreview id="artifact-job" />
      </Tooltip.Provider>,
    )
    expect(screen.getByText(/Created by Mira · Research report/)).toBeDefined()
    expect(screen.queryByText('Shared')).toBeNull()
    expect(screen.getByText('Source text.')).toBeDefined()
  })
})
