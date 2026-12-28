// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Session } from '../computer/desktopSession'
import type { DriveFile } from '../../electron/runtime/drive'
import { newOrg, type Employee } from '../model'
import { computer, drive } from '../runtime/computer'
import { TemporarySettings } from './TemporarySettings'

vi.mock('../runtime/computer', () => ({ computer: vi.fn(), drive: vi.fn() }))
vi.mock('../resources/DrivePreview', () => ({ DriveViewer: () => null }))
const org = newOrg('Demo')
const person: Employee = { id: 'p', name: 'Reed', role: 'Analyst', status: 'Idle' }
const submit = vi.fn()
const session = { submit, busy: '', status: { private: false } } as unknown as Session
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
it('binds an explicit check to one visible Drive revision and never submits file contents', async () => {
  const f: DriveFile = {
    id: crypto.randomUUID(),
    name: 'Returns.csv',
    version: 7,
    size: 20,
    ownerId: null,
    updated: 0,
    trashed: false,
    permissions: ['view'],
    grants: [],
  }
  vi.mocked(drive).mockResolvedValue({
    quota: 100,
    used: 50,
    files: [
      f,
      { ...f, id: '2', name: 'Other.json', permissions: [] },
      { ...f, id: '3', name: 'Deleted.py', trashed: true },
    ],
  })
  vi.mocked(computer).mockResolvedValue({ status: session.status!, temporaryHistory: [] })
  submit.mockResolvedValue({
    status: session.status!,
    temporaryHistory: [{ id: 'task', task: 'check-csv', state: 'released', artifactId: 'report', created: 0 }],
  })
  render(<TemporarySettings org={org} person={person} session={session} />)
  expect(await screen.findByRole('option', { name: /Returns.csv · v7/ })).toBeDefined()
  expect(screen.queryByText(/Deleted.py|Other.json/)).toBeNull()
  expect(drive).toHaveBeenCalledWith(org.id, { action: 'list' }, person.id)
  expect(submit).not.toHaveBeenCalled()
  fireEvent.change(screen.getByRole('combobox'), { target: { value: f.id } })
  fireEvent.click(screen.getByRole('button', { name: /Check CSV/ }))
  expect(await screen.findByRole('button', { name: 'View report' })).toBeDefined()
  expect(submit).toHaveBeenCalledWith({
    op: 'temporary',
    action: 'run',
    fileId: f.id,
    version: f.version,
    task: 'check-csv',
    retain: false,
  })
})
it('does not fetch Drive metadata during private input or when file access is suspended', () => {
  const { rerender } = render(
    <TemporarySettings org={org} person={{ ...person, permissions: { files: false } }} session={session} />,
  )
  rerender(
    <TemporarySettings
      org={org}
      person={person}
      session={{ ...session, status: { ...session.status!, private: true } }}
    />,
  )
  expect(drive).not.toHaveBeenCalled()
  expect(computer).not.toHaveBeenCalled()
  expect(screen.queryByRole('combobox')).toBeNull()
})
