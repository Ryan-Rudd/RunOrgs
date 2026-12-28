// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { newOrg, type Workspace } from '../model'
import { blank, flush, useApp } from '../store'
import { Files, FilePreview, Integrations, Knowledge, KnowledgeDetail, Vault } from './index'

let stored: Workspace | undefined
vi.mock('../storage', () => ({
  repo: {
    save: async (workspace: Workspace) => {
      stored = structuredClone(workspace)
    },
  },
}))

function mount(Page: typeof Files) {
  function Subject() {
    const modal = useApp((state) => state.modal)
    return (
      <Tooltip.Provider>
        <Page />
        {modal?.name === 'file' && <FilePreview id={modal.id!} />}
        {modal?.name === 'knowledge' && <KnowledgeDetail id={modal.id!} />}
      </Tooltip.Provider>
    )
  }
  return render(<Subject />)
}
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const org = () => useApp.getState().ws.orgs[0]

describe('resource workflows', () => {
  beforeEach(() => {
    const primary = newOrg('First')
    const other = newOrg('Second')
    primary.employees.push({ id: 'mira', name: 'Mira', role: 'Analyst', status: 'Idle' })
    other.files.push({ id: 'other', name: 'private.txt', text: 'Keep private.' })
    useApp.setState({
      ws: { ...blank(), ready: true, active: primary.id, tabs: [primary.id, other.id], orgs: [primary, other] },
      loaded: true,
      modal: undefined,
    })
  })
  afterEach(async () => {
    cleanup()
    await flush()
    delete window.desktop
    vi.clearAllMocks()
  })

  it('opens, edits and saves a file without exposing another organization', async () => {
    org().files.push({ id: 'local', name: 'mine.txt', text: 'Initial text' })
    mount(Files)
    expect(screen.queryByText('private.txt')).toBeNull()
    click('mine.txt')
    expect(screen.getByText('Initial text')).toBeDefined()
    click('Edit')
    type('Edit file', 'Revised')
    click('Save changes')
    await flush()
    expect(stored?.orgs[0].files[0].text).toBe('Revised')
    expect(stored?.orgs[1].files[0].text).toBe('Keep private.')
  })
  it('saves an owner-only document, reviews markdown and creates a version', () => {
    mount(Knowledge)
    click('New document')
    type('Title', 'Operating practice')
    type('Document content', '**Original**')
    click('Save document')
    expect(org().knowledge[0].data?.scope).toBe('Owner only')
    click(/Operating practice/)
    expect(screen.getByText('Original').tagName).toBe('STRONG')
    click('Write')
    type('Document content', 'Revised')
    click('Save document')
    expect(org().knowledge[0].versions?.[0].text).toBe('**Original**')
  })
  it('connects an explicitly simulated service and disconnects it', () => {
    mount(Integrations)
    click('Connect Slack')
    type('Demo account', 'Workspace')
    click('Connect in demo')
    expect(org().integrations[0].data?.status).toBe('Demo')
    click('Connected')
    click('Manage Slack')
    click('Disconnect')
    expect(org().integrations[0].data?.status).toBe('Disconnected')
  })
  it('sends only a scoped key to the credential bridge and keeps exports clear of secrets', async () => {
    const secret = vi.fn(async () => 'secure')
    Object.defineProperty(window, 'desktop', {
      configurable: true,
      value: { secret, info: async () => ({ secure: true }), hasSecret: async () => true },
    })
    org().vault.push({ id: 'account', name: 'Catalog', type: 'API credentials' })
    mount(Vault)
    click(/Catalog/)
    click('Edit item')
    const value = 'example-private-key-1234'
    type(/^API key/, value)
    click('Save item')
    await waitFor(() => expect(secret).toHaveBeenCalledWith('vault:' + org().id + ':account', value))
    await flush()
    expect(JSON.stringify(stored)).not.toContain(value)
    expect(JSON.stringify(org())).not.toContain(value)
  })
})
