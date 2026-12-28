import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { Ledger } from './ledger'
import { afterEach, expect, test } from 'vitest'
import { CompanyDrive, maxDriveBytes, type DriveRequest } from './drive'
import type { Employee } from '../../src/model'
import { readWorkbook } from '../../src/resources/files'

const bytes = (text: string) => Buffer.from(text).toString('base64')
const create = { action: 'put', name: 'Expenses.ods', content: bytes('first') } as const
function setup(quota?: number, path = ':memory:') {
  const { db } = new Ledger(path)
  const drive = new CompanyDrive(db, quota)
  const employees: Employee[] = ['alice', 'bob', 'eve'].map((id, i) => ({
    id,
    name: id,
    role: 'Analyst',
    department: i === 0 ? 'Operations' : 'Finance',
    status: 'Idle',
  }))
  const org = { id: 'company-a', employees }
  const as = (actor: string | null) => (command: DriveRequest) => drive.request(org, actor, command)
  afterEachDb.push(db)
  return { drive, db, org, owner: as(null), alice: as('alice'), bob: as('bob'), eve: as('eve') }
}
const afterEachDb: DatabaseSync[] = []
const dirs: string[] = []
function temporaryLedger() {
  const dir = mkdtempSync(join(tmpdir(), 'runorgs-drive-'))
  dirs.push(dir)
  return join(dir, 'ledger.db')
}
afterEach(() => {
  for (const db of afterEachDb.splice(0)) if (db.isOpen) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

test('Persists binary documents, revisions, permissions and activity across restarts without changing ledger user_version', () => {
  const path = temporaryLedger()
  const before = setup(undefined, path)
  expect(before.db.prepare('PRAGMA journal_mode').get()?.journal_mode).toBe('wal')
  const content = Buffer.from([80, 75, 3, 4, 0, 255, 188]).toString('base64')
  const file = before.alice({ ...create, content }).file!
  expect(file).toMatchObject({ name: create.name, ownerId: 'alice', version: 1, size: 7 })
  before.owner({ action: 'grant', id: file.id, scope: 'employee', target: 'bob', permissions: ['edit'] })
  before.db.close()
  const { db, owner, bob } = setup(undefined, path)
  expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(1)
  expect(bob({ action: 'read', id: file.id }).content).toBe(content)
  expect(bob({ ...create, id: file.id, expectedVersion: 1 }).file).toMatchObject({
    version: 2,
    ownerId: 'alice',
  })
  expect(owner({ action: 'read', id: file.id, version: 1 }).content).toBe(content)
  expect(owner({ action: 'activity', id: file.id }).activity).toEqual([
    expect.objectContaining({ actor: null, detail: 'Read version 1' }),
    expect.objectContaining({ actor: 'bob', detail: 'Saved version 2' }),
    expect.objectContaining({ actor: 'bob', detail: 'Read version 1' }),
    expect.objectContaining({ actor: null, detail: 'Granted edit to employee bob' }),
    expect.objectContaining({ actor: 'alice', detail: 'Created file' }),
  ])
  db.close()
})

test('Private files require a trusted identity, including list, search and cross-company lookups', () => {
  const { drive, org, owner, alice, bob } = setup()
  const { id } = owner(create).file!
  expect(bob({ action: 'list' }).files).toEqual([])
  expect(() => alice({ action: 'read', id })).toThrow('unavailable')
  expect(() => alice({ ...create, ownerId: 'bob' })).toThrow('Invalid file owner')
  expect(() => owner({ ...create, ownerId: 'outsider' })).toThrow('Invalid file owner')
  const assigned = owner({ ...create, ownerId: 'alice' }).file!
  expect(alice({ action: 'list', search: 'xpEN' }).files).toEqual([assigned])
  expect(owner({ action: 'list' }).files).toHaveLength(2)
  expect(() => alice({ ...create, name: 'EXPENSES.ods' })).toThrow('already exists')
  expect(() => drive.request({ ...org, id: 'company-b' }, null, { action: 'read', id })).toThrow('unavailable')
  expect(() => drive.request(org, 'outsider', { action: 'read', id })).toThrow('suspended')
  expect(() => drive.request(org, 'bob', { action: 'read', id, actor: null })).toThrow('Invalid drive')
  expect(() => drive.request({ ...org, paused: true }, 'alice', { action: 'list' })).toThrow('suspended')
  for (const state of [{ paused: true }, { archived: true }, { permissions: { files: false } }]) {
    const employee = { ...org.employees[0], ...state }
    expect(() => drive.request({ ...org, employees: [employee] }, employee.id, { action: 'list' })).toThrow(
      'suspended',
    )
  }
})

test('Live department membership and overlapping employee and company grants update on the next request', () => {
  const { org, owner, alice, bob, eve } = setup()
  const { id } = alice(create).file!
  const grant = { action: 'grant', id, scope: 'department', target: 'Finance' } as const
  expect(() => alice({ ...grant, target: 'Unknown', permissions: ['view'] })).toThrow('Invalid sharing target')
  alice({ ...grant, permissions: ['view'] })
  owner({ ...grant, scope: 'employee', target: 'bob', permissions: ['edit'] })
  expect(bob({ action: 'list' }).files![0].permissions).toEqual(['view', 'edit'])
  expect(() => eve({ ...create, id, expectedVersion: 1 })).toThrow('edit access')
  expect(() => bob({ ...create, name: 'renamed.ods', id, expectedVersion: 1 })).toThrow('manage access')
  expect(() => eve({ ...grant, permissions: ['manage'] })).toThrow('share access')
  org.employees[2].department = 'Research'
  expect(() => eve({ action: 'read', id })).toThrow('unavailable')
  owner({ ...grant, permissions: [] })
  expect(bob({ action: 'read', id }).content).toBe(create.content)
  owner({ ...grant, scope: 'employee', target: 'bob', permissions: [] })
  expect(() => bob({ action: 'read', id })).toThrow('unavailable')
  alice({ action: 'grant', id, scope: 'company', permissions: ['view'] })
  expect(eve({ action: 'read', id }).content).toBe(create.content)
  owner({ action: 'grant', id, scope: 'company', permissions: [] })
  expect(() => eve({ action: 'read', id })).toThrow('unavailable')
})

test('Share cannot delegate privileges beyond its own or strip a stronger grant. Private copies do not inherit access', () => {
  const { owner, alice, bob, eve } = setup()
  const { id } = alice(create).file!
  const grant = { action: 'grant', id, scope: 'employee', target: 'eve' } as const
  const copy = { action: 'copy', id, name: 'Mine.ods', expectedVersion: 1 } as const
  owner({ ...grant, target: 'bob', permissions: ['share'] })
  expect(() => bob(copy)).toThrow('create access')
  expect(() => bob({ ...grant, permissions: ['manage'] })).toThrow('manage access')
  expect(() => bob({ ...grant, permissions: ['share'] })).toThrow('manage access')
  bob({ ...grant, permissions: ['view'] })
  expect(eve({ action: 'read', id }).content).toBe(create.content)
  owner({ ...grant, permissions: ['create', 'delete'] })
  expect(() => bob({ ...grant, permissions: [] })).toThrow('create access')
  const fork = eve(copy).file!
  expect(fork).toMatchObject({ ownerId: 'eve', grants: [], version: 1 })
  expect(() => alice({ action: 'read', id: fork.id })).toThrow('unavailable')
  expect(eve({ action: 'read', id: fork.id }).content).toBe(create.content)
  expect(() => bob({ action: 'trash', id, expectedVersion: 1 })).toThrow('delete access')
  eve({ action: 'trash', id, expectedVersion: 1 })
  expect(() => eve({ action: 'purge', id, expectedVersion: 1 })).toThrow('manage access')
  expect(bob({ action: 'list' }).files).toEqual([])
  eve({ action: 'recover', id, expectedVersion: 1 })
  expect(bob({ action: 'read', id }).content).toBe(create.content)
})

test('Conflicting saves and restores cannot overwrite the current version, including across separate service connections', () => {
  const path = temporaryLedger()
  const { alice } = setup(undefined, path)
  const { id } = alice(create).file!
  const { owner } = setup(undefined, path)
  const next = { ...create, id, expectedVersion: 1, content: bytes('second') }
  expect(() => owner({ ...create, id })).toThrow('current version')
  expect(alice(next).file?.version).toBe(2)
  expect(() => owner(next)).toThrow('conflict')
  expect(() => owner({ action: 'trash', id, expectedVersion: 1 })).toThrow('conflict')
  expect(() => owner({ action: 'restore', id, version: 1, expectedVersion: 1 })).toThrow('conflict')
  expect(() => owner({ action: 'restore', id, version: 4, expectedVersion: 2 })).toThrow('unavailable')
  expect(owner({ action: 'restore', id, version: 1, expectedVersion: 2 }).file?.version).toBe(3)
  expect(alice({ action: 'read', id }).content).toBe(create.content)
  expect(alice({ action: 'read', id, version: 2 }).content).toBe(next.content)
  expect(alice({ action: 'versions', id }).versions?.map((v) => [v.version, v.size, v.actor])).toEqual([
    [3, 5, null],
    [2, 6, 'alice'],
    [1, 5, 'alice'],
  ])
})

test('Quota counts all retained bytes until purge and failed saves are atomic inside a coordinator transaction', () => {
  const { db, alice, owner } = setup(10)
  db.exec('BEGIN IMMEDIATE')
  const { id } = alice(create).file!
  db.exec(`CREATE TEMP TRIGGER fail_log BEFORE INSERT ON drive_activity
    BEGIN SELECT RAISE(ABORT, 'failed to log'); END`)
  expect(() => owner({ ...create, id, expectedVersion: 1 })).toThrow('failed to log')
  db.exec('DROP TRIGGER fail_log')
  expect(owner({ action: 'versions', id }).versions).toHaveLength(1)
  expect(owner({ ...create, id, expectedVersion: 1 }).used).toBe(10)
  expect(() => owner({ action: 'restore', id, version: 1, expectedVersion: 2 })).toThrow('quota')
  expect(() => owner({ action: 'purge', id, expectedVersion: 2 })).toThrow('trash')
  expect(owner({ action: 'trash', id, expectedVersion: 2 }).used).toBe(10)
  expect(() => owner({ action: 'read', id })).toThrow('Recover')
  expect(() => owner(create)).toThrow('quota')
  expect(owner({ action: 'purge', id, expectedVersion: 2 }).used).toBe(0)
  expect(db.prepare('SELECT COUNT(*) AS n FROM drive_revision').get()?.n).toBe(0)
  expect(db.prepare('SELECT COUNT(*) AS n FROM drive_activity').get()?.n).toBe(0)
  owner(create)
  db.exec('ROLLBACK')
  expect(owner({ action: 'list' })).toEqual({ used: 0, quota: 10, files: [] })
})

test('Recovery cannot replace a newer namesake, even with a different casing', () => {
  const { owner } = setup()
  const { id } = owner(create).file!
  owner({ action: 'trash', id, expectedVersion: 1 })
  const replacement = owner({ ...create, name: 'EXPENSES.ODS' }).file!
  expect(() => owner({ action: 'recover', id, expectedVersion: 1 })).toThrow('already exists')
  expect(owner({ action: 'list' }).files).toContainEqual(replacement)
})

test('Rejects host paths, unsafe basenames, noncanonical base64 and overlarge payloads', () => {
  const { owner } = setup()
  for (const name of [
    '..',
    '/etc/hosts',
    '../Budget',
    'C:\\report.xlsx',
    'a\u0000b',
    'a\u202Etxt.exe',
    'CON.txt',
    'a／b',
  ]) {
    expect(() => owner({ ...create, name })).toThrow('Invalid drive')
  }
  expect(() => owner({ ...create, content: '++??' })).toThrow('base64')
  expect(() => owner({ ...create, content: Buffer.alloc(maxDriveBytes + 1).toString('base64') })).toThrow('4 MiB')
  const content = Buffer.alloc(maxDriveBytes, 0xff).toString('base64')
  const { id } = owner({ ...create, content }).file!
  expect(owner({ action: 'read', id }).content).toBe(content)
  expect(owner({ ...create, name: 'Empty.txt', content: '' }).file!.size).toBe(0)
})

test('Owner can withdraw a grant without taking a file out of trash', () => {
  const { owner, alice, bob } = setup()
  const { id } = alice(create).file!
  const grant = { action: 'grant', id, scope: 'employee', target: 'bob' } as const
  alice({ ...grant, permissions: ['delete'] })
  bob({ action: 'trash', id, expectedVersion: 1 })
  expect(owner({ ...grant, permissions: [] }).file?.trashed).toBe(true)
  expect(() => bob({ action: 'recover', id, expectedVersion: 1 })).toThrow('unavailable')
  owner({ action: 'recover', id, expectedVersion: 1 })
  expect(() => bob({ action: 'read', id })).toThrow('unavailable')
})

test('A real workbook uploaded by one employee opens with cells intact for a shared reader after restart', async () => {
  const { default: ExcelJS } = await import('exceljs')
  const source = new ExcelJS.Workbook()
  const sheet = source.addWorksheet('Expenses')
  sheet.addRow(['Item', 'Cost'])
  sheet.addRow(['Equipment', 241.5])
  const content = Buffer.from(await source.xlsx.writeBuffer()).toString('base64')
  const path = temporaryLedger()
  const { db, alice } = setup(undefined, path)
  const { id } = alice({ action: 'put', name: 'Expenses.xlsx', content }).file!
  alice({ action: 'grant', id, scope: 'department', target: 'Finance', permissions: ['view'] })
  db.close()
  const { bob } = setup(undefined, path)
  const data = Uint8Array.from(Buffer.from(bob({ action: 'read', id }).content!, 'base64'))
  const reopened = await readWorkbook(data.buffer)
  expect(reopened.Expenses[1]).toEqual(['Equipment', '241.5'])
})
