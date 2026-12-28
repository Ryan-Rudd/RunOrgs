// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { blank, flush, useApp } from '../store'
import { newOrg } from '../model'
import { Knowledge, KnowledgeDetail } from './Knowledge'
import { selectKnowledge } from '../../electron/runtime/knowledge'

vi.mock('../storage', () => ({ repo: { save: async () => {} } }))
const org = () => useApp.getState().ws.orgs[0]
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

function Workspace() {
  const modal = useApp((s) => s.modal)
  return (
    <Tooltip.Provider>
      <Knowledge />
      {modal?.name === 'knowledge' && <KnowledgeDetail id={modal.id!} />}
    </Tooltip.Provider>
  )
}
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
  const primary = newOrg('North')
  primary.settings.execution = 'hermes'
  primary.employees.push({ id: crypto.randomUUID(), name: 'Alba', role: 'Analyst', status: 'Idle' })
  useApp.setState({
    ws: { ...blank(), ready: true, active: primary.id, tabs: [primary.id], orgs: [primary] },
    locked: false,
    loaded: true,
    modal: undefined,
  })
  render(<Workspace />)
  click('New document')
  type('Title', 'Tundra guide')
  type('Document content', 'Observe lichens carefully.')
  click('Save document')
})
afterEach(async () => {
  cleanup()
  await flush()
  vi.unstubAllGlobals()
})
async function share() {
  click(/Tundra guide/)
  click('Sharing')
  expect(screen.getByText(/execution host receives/)).toBeDefined()
  const consent = screen.getByRole('checkbox') as HTMLInputElement
  expect(consent.checked).toBe(false)
  expect((screen.getByLabelText('Audience') as HTMLSelectElement).value).toBe('')
  type('Audience', 'Selected employees')
  click('Alba')
  fireEvent.click(consent)
  expect(consent.checked).toBe(true)
  type('Audience', 'Every employee')
  expect(consent.checked).toBe(false)
  fireEvent.click(consent)
  click('Share this version')
  await waitFor(() => expect(useApp.getState().modal).toBeUndefined())
  expect(selectKnowledge(org())).toHaveLength(1)
}
it('requires fresh explicit consent and revokes the old grant on document edits', async () => {
  expect(selectKnowledge(org())).toEqual([])
  await share()
  click(/Tundra guide/)
  click('Write')
  type('Document content', 'Changed text.')
  click('Save document')
  expect(selectKnowledge(org())).toEqual([])
  expect(org().knowledge[0].versions?.[0].text).toBe('Observe lichens carefully.')
  expect(org().knowledge[0].data?.hermesShare).toBeUndefined()
})
it('pauses retrieval and removes the stored grant when the owner revokes', async () => {
  await share()
  type('Excerpts per task', '0')
  expect(selectKnowledge(org())).toEqual([])
  click(/Tundra guide/)
  click('Sharing')
  click('Revoke sharing')
  type('Excerpts per task', '2')
  expect(selectKnowledge(org())).toEqual([])
  expect(org().knowledge[0].data?.hermesAudience).toBeUndefined()
})
