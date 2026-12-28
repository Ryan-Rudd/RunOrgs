// @vitest-environment jsdom
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { CompanyDrive, type DriveRequest } from '../../../electron/runtime/drive'
import { blank, flush, useApp } from '../../store'
import { newOrg } from '../../model'
import { Integrations } from '../Integrations'

vi.mock('../../storage', () => ({ repo: { save: async () => {} } }))
let db: DatabaseSync, drive: CompanyDrive
const org = newOrg('North')
org.settings.execution = 'hermes'
const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
const change = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
const readIntegration = vi.fn()
const local = (r: DriveRequest) => drive.request(org, null, r)

beforeEach(async () => {
  db = new DatabaseSync(':memory:')
  drive = new CompanyDrive(db)
  useApp.setState({
    ws: { ...blank(), ready: true, active: org.id, tabs: [org.id], orgs: [org] },
    loaded: true,
    locked: false,
    saveError: undefined,
  })
  const runtime = vi.fn(async (method, data) => (method === 'drive' ? local(data.request) : { ready: true }))
  Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime, readIntegration } })
  render(
    <Tooltip.Provider>
      <Integrations />
    </Tooltip.Provider>,
  )
  await click('Owner tools')
})
afterEach(async () => {
  cleanup()
  await flush()
  db.close()
  delete window.desktop
  readIntegration.mockReset()
})
it('keeps a draft private until owner review and commits it only to Company Drive', async () => {
  await click(/Email draft/)
  change('From', 'team@example.invalid')
  change('To', 'test@example.invalid')
  change('Subject', 'Private review')
  change('Message', 'Temporary draft')
  await click('Preview')
  expect(await screen.findByText(/Temporary draft/)).toBeDefined()
  expect(local({ action: 'list' }).files).toEqual([])
  await click('Save to Company Drive')
  await waitFor(() => expect(local({ action: 'list' }).files).toHaveLength(1))
  expect(readIntegration).not.toHaveBeenCalled()
  const file = local({ action: 'list' }).files![0]
  expect(file.grants).toEqual([])
  expect(file.name.endsWith('.eml')).toBe(true)
  expect(JSON.stringify(useApp.getState().ws.orgs[0].events)).not.toMatch(
    /Temporary draft|example.invalid|Private review/,
  )
})
it('prepares an editable discovery note without copying CRM records', async () => {
  await click(/Import a file/)
  const records = new TextEncoder().encode('Customer,Invoice\r\nPrivate Buyer,12\r\nSomeone Else,15')
  const input = { name: 'Clients.csv', size: records.length, arrayBuffer: async () => records.buffer }
  fireEvent.change(screen.getByLabelText('Choose one file'), { target: { files: [input] } })
  await screen.findByText('Clients')
  change(/Prepare/, 'assessment')
  expect((screen.getByLabelText('Proposed findings') as HTMLTextAreaElement).value).toContain('Billing')
  change('Proposed findings', 'Review expired invoices manually.')
  change(/Assumed net/, '15')
  await click('Preview')
  expect(await screen.findByText(/Review expired invoices manually/)).toBeDefined()
  expect(local({ action: 'list' }).files).toEqual([])
  await click('Save to Company Drive')
  await waitFor(() => expect(local({ action: 'list' }).files).toHaveLength(1))
  const file = local({ action: 'list' }).files![0]
  const text = Buffer.from(local({ action: 'read', id: file.id }).content!, 'base64').toString()
  expect(text).toContain('0.5 hours')
  expect(text).not.toMatch(/Private Buyer|Someone Else/)
  expect(readIntegration).not.toHaveBeenCalled()
})
it('reads metadata only after an explicit action and discards it on close', async () => {
  readIntegration.mockResolvedValue({
    provider: 'GitHub',
    repository: 'owner/repo',
    openItems: 4,
    archived: false,
    updatedAt: '2026-12-10T00:00:00Z',
  })
  await click(/GitHub/)
  change('Public owner/repository', 'owner/repo')
  expect(readIntegration).not.toHaveBeenCalled()
  await click('Review read request')
  expect(await screen.findByText(/Open issues and pull requests/)).toBeDefined()
  expect(readIntegration).toHaveBeenCalledWith({ provider: 'GitHub', orgId: org.id, repository: 'owner/repo' })
  await click('Close')
  expect(local({ action: 'list' }).files).toEqual([])
  expect(JSON.stringify(useApp.getState().ws.orgs[0].events)).not.toContain('owner/repo')
})
it('directs missing credentials to Vault without simulating a connection', async () => {
  await click(/Stripe/)
  expect(screen.getByRole('button', { name: 'Open Vault' })).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Review read request' })).toBeNull()
  expect(readIntegration).not.toHaveBeenCalled()
})
