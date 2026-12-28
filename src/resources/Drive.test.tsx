// @vitest-environment jsdom
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import JSZip from 'jszip'
import { CompanyDrive, type DriveRequest } from '../../electron/runtime/drive'
import { newOrg } from '../model'
import { blank, useApp } from '../store'
import { Files } from './FilesScreen'
import { previewFile } from './DriveContent'
import { DrivePicker } from './DrivePreview'

// Each workflow traverses several asynchronous dialogs against a real SQLite drive.
vi.setConfig({ testTimeout: 20000 })

let db: DatabaseSync
const org = newOrg('North')
org.settings.execution = 'hermes'
org.employees.push(
  { id: 'james', name: 'James', role: 'Analyst', status: 'Idle', department: 'Research' },
  { id: 'sofia', name: 'Sofia', role: 'Writer', status: 'Idle', department: 'Development' },
)
let drive: CompanyDrive
const request = (input: DriveRequest) => drive.request(org, null, input)
const control = vi.fn()
const runtime = vi.fn()
const encode = (text: string) => Buffer.from(text).toString('base64')
const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
const select = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const mount = () =>
  render(
    <Tooltip.Provider>
      <Files />
    </Tooltip.Provider>,
  )
async function action(name: string, label: string) {
  const menu = await screen.findByRole('button', { name: 'Actions for ' + name })
  fireEvent.keyDown(menu, { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: label }))
}
beforeEach(() => {
  db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  drive = new CompanyDrive(db)
  useApp.setState({
    ws: { ...blank(), ready: true, active: org.id, tabs: [org.id], orgs: [org] },
    loaded: true,
    locked: false,
    modal: undefined,
    confirm: undefined,
  })
  runtime.mockImplementation(async (method, data) => {
    expect(data.orgId).toBe(org.id)
    if (method === 'drive') return drive.request(org, data.actor ?? null, data.request)
    if (method === 'computer') return control(data)
    throw Error('Unexpected request')
  })
  Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime } })
})
afterEach(() => {
  cleanup()
  db.close()
  delete window.desktop
  runtime.mockReset()
  control.mockReset()
})

test('creates a private drive document, shares it with a department, checks employee access and revokes', async () => {
  mount()
  await click('New document')
  select('File name', 'Outreach')
  select('Text', 'Call at noon.')
  await click('Create')
  await click('Outreach.txt')
  expect(await screen.findByText('Call at noon.')).toBeDefined()
  await click('Done')
  expect(org.files).toHaveLength(0)
  await action('Outreach.txt', 'Share')
  await screen.findByLabelText('Share with')
  select('Share with', 'department')
  select('Department', 'Development')
  await click('Save access')
  await screen.findByText('Development department')
  await click('Done')
  await click('Department Drive')
  await screen.findByRole('button', { name: 'Outreach.txt' })
  await click('Shared with Me')
  select('Employee', 'james')
  await screen.findByText('No files yet.')
  select('Employee', 'sofia')
  await screen.findByRole('button', { name: 'Outreach.txt' })
  await click('Company Drive')
  await action('Outreach.txt', 'Share')
  await click('Revoke access for Development')
  await waitFor(() => expect(drive.request(org, 'sofia', { action: 'list' }).files).toHaveLength(0))
})

test('stores the exact dropped payload in a new private version without overwriting a duplicate name', async () => {
  mount()
  await screen.findByText('No files yet.')
  const target = screen.getByText(/Drop files here/)
  const drop = (name: string, data: number[]) =>
    fireEvent.drop(target, { dataTransfer: { files: [new File([new Uint8Array(data)], name)] } })
  drop('Budget.ods', [0, 1, 2, 255])
  await screen.findByRole('button', { name: 'Budget.ods' })
  await click('Company Drive')
  await screen.findByRole('button', { name: 'Budget.ods' })
  drop('Budget.ods', [2, 3])
  await screen.findByText(/already exists/)
  const [file] = request({ action: 'list' }).files!
  expect(file).toMatchObject({ version: 1, ownerId: null, grants: [] })
  expect(request({ action: 'read', id: file.id }).content).toBe('AAEC/w==')
})

test('detects conflicts, restores an earlier version and recovers from trash', async () => {
  const file = request({ action: 'put', name: 'Notes.txt', content: encode('Initial') }).file!
  mount()
  await action(file.name, 'Edit or rename')
  const text = await screen.findByDisplayValue('Initial')
  fireEvent.change(text, { target: { value: 'My stale edit' } })
  request({ action: 'put', name: file.name, id: file.id, expectedVersion: 1, content: encode('Second') })
  await click('Save')
  await screen.findByText(/Version conflict/)
  await click('Cancel')
  await click('Refresh files')
  await screen.findByText(/· v2/)
  await action(file.name, 'Version history and activity')
  await click('Activity')
  await screen.findByText('Saved version 2')
  await click('Version history')
  await click('Restore')
  await screen.findByText(/· v3/)
  expect(request({ action: 'read', id: file.id }).content).toBe(encode('Initial'))
  await action(file.name, 'Move to trash')
  await screen.findByText('No files yet.')
  await click('Trash')
  await action(file.name, 'Restore')
  await screen.findByText('Trash is empty.')
  expect(request({ action: 'list' }).files).toMatchObject([{ trashed: false, version: 3 }])
})

test('computer picker only wakes on request, and returns a reference without opening file bytes', async () => {
  const file = { path: 'Documents/plan.txt', size: 5, updated: 10, directory: false }
  const selected = vi.fn()
  control
    .mockRejectedValueOnce(Error('Computer stopped.'))
    .mockResolvedValueOnce({ status: { running: false, state: 'Waiting for resources' } })
    .mockResolvedValueOnce({ status: { running: true } })
    .mockResolvedValueOnce({ files: [{ path: 'Documents', directory: true, size: 0, updated: 1 }] })
    .mockResolvedValueOnce({ files: [file] })
  render(
    <Tooltip.Provider>
      <DrivePicker orgId={org.id} employeeId="james" onSelect={selected} onClose={vi.fn()} />
    </Tooltip.Provider>,
  )
  await screen.findByText('Computer stopped.')
  expect(control).toHaveBeenCalledTimes(1)
  await click('Wake computer')
  await screen.findByText('Waiting for resources')
  await screen.findByRole('button', { name: /Documents/ }, { timeout: 5000 })
  await click(/Documents/)
  await click(/plan.txt/)
  expect(selected).toHaveBeenCalledWith({ path: file.path, size: file.size, updated: file.updated })
  expect(control.mock.calls.map(([cmd]) => cmd.op)).toEqual(['list', 'wake', 'status', 'list', 'list'])
  expect(control.mock.calls.every(([cmd]) => cmd.employeeId === 'james')).toBe(true)
})

test('transfers a computer file to the company drive without changing its bytes and creates a new copy on a second computer', async () => {
  const binary = 'AAH+/w=='
  control.mockImplementation(async ({ op, path }) => {
    if (op === 'list')
      return {
        files: [
          path
            ? { path: 'Documents/test.bin', size: 4, updated: 1, directory: false }
            : { path: 'Documents', directory: true, size: 0, updated: 1 },
        ],
      }
    if (op === 'read') return { content: binary }
    if (op === 'write') return {}
    throw Error('Unexpected operation')
  })
  mount()
  await click('My Computer')
  select('Employee', 'james')
  await click(/Documents/)
  await action('test.bin', 'Copy to Company Drive')
  await waitFor(() => expect(request({ action: 'list' }).files).toHaveLength(1))
  const [file] = request({ action: 'list' }).files!
  expect(request({ action: 'read', id: file.id }).content).toBe(binary)
  expect(file.grants).toHaveLength(0)
  await click('Company Drive')
  await action('test.bin', 'Copy to computer')
  select('Employee computer', 'sofia')
  await click('Copy to Documents')
  await waitFor(() =>
    expect(control).toHaveBeenCalledWith({
      orgId: org.id,
      employeeId: 'sofia',
      op: 'write',
      path: 'Documents/test.bin',
      content: binary,
    }),
  )
})

async function office(xml: string) {
  const zip = new JSZip()
  zip.file(
    'content.xml',
    '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body>' +
      xml +
      '</office:body></office:document-content>',
  )
  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' })
}
test('renders only stored ODS and ODT values and rejects excessive cell repeats', async () => {
  const row =
    '<table:table-row><table:table-cell table:number-columns-repeated="2"/><table:table-cell table:formula="of:=1+2"><text:p>3</text:p></table:table-cell></table:table-row>'
  const sheet = '<office:spreadsheet><table:table table:name="Data">' + row + '</table:table></office:spreadsheet>'
  expect((await previewFile('records.ods', await office(sheet))).sheets).toEqual({ Data: [['', '', '3']] })
  await expect(
    previewFile('huge.ods', await office(sheet.replace('repeated="2"', 'repeated="9999999"'))),
  ).rejects.toThrow(/preview/)
  const text = '<office:text><text:h>Title</text:h><text:p>Item <text:span>one</text:span></text:p></office:text>'
  expect((await previewFile('notes.odt', await office(text))).text).toBe('Title\nItem one')
})
