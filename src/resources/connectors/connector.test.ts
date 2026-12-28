import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyDrive, type DriveRequest } from '../../../electron/runtime/drive'
import { newOrg } from '../../model'
import { exportWorkbook, readWorkbook } from '../files'
import { parseCsv } from '../documentIO'
import { inspectSelection, calendarFile, mailDraft, extract } from './formats'
import { discover, estimate } from './discovery'
import { applicationConnector, describe as metadata, kinds } from './connector'

const text = (s: string) => new TextEncoder().encode(s)
const decode = (s: string) => Buffer.from(s, 'base64').toString()
const visit = {
  title: 'Open house, July; 東京 '.repeat(5),
  start: '2030-06-10T09:00',
  end: '2030-06-10T10:00',
  location: 'Test',
  notes: 'Hello\r\nATTENDEE:invalid',
}
const message = {
  from: 'a@example.invalid',
  to: 'b@example.invalid',
  subject: 'Proposition de réparation 🪑 '.repeat(5),
  body: 'Ready?\nCallback',
}
const now = new Date('2026-12-28T00:00:00.000Z')
const org = newOrg('North')
org.employees.push({ id: 'local', name: 'Assistant', role: 'general', status: 'Idle' })
let db: DatabaseSync,
  disk: CompanyDrive,
  active = true
const local = async (request: DriveRequest) => disk.request(org, null, request)
const tools = { current: () => active, drive: local, read: vi.fn() }
const stage = (value = '9') => ({
  kind: 'import' as const,
  format: 'csv' as const,
  selection: { stem: 'Orders', sheets: { Data: [['Order'], [value]] } },
  sheet: 'Data',
})
beforeEach(() => {
  db = new DatabaseSync(':memory:')
  disk = new CompanyDrive(db)
  active = true
})
afterEach(() => {
  db.close()
  vi.useRealTimers()
})
describe('file and draft formats', () => {
  it('folds UTF-8 calendar content by byte length and rejects invalid or reversed local dates', () => {
    const ics = decode(calendarFile(visit, 'event', now).content)
    expect(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true)
    expect(ics).not.toMatch(/^ATTENDEE:/m)
    expect(ics).toContain('UID:event@runorgs.invalid')
    expect(ics).toContain('DTSTAMP:20261228T000000Z')
    expect(ics).toContain('SUMMARY:Open house\\, July\\;')
    expect(() => calendarFile({ ...visit, end: visit.start }, 'id', now)).toThrow()
    expect(() => calendarFile({ ...visit, start: '2029-02-29T09:00' }, 'id', now)).toThrow()
  })
  it('round trips encoded email subject and body, rejects header injection and credential content', () => {
    const data = decode(mailDraft(message, 'mail', now).content)
    const [headers, body] = data.split('\r\n\r\n')
    const subject = [...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map((m) => decode(m[1])).join('')
    expect(subject).toBe(message.subject)
    expect(headers).toContain('X-Unsent: 1')
    expect(decode(body)).toBe('Ready?\r\nCallback')
    for (const override of [
      { subject: 'Hi\r\nBcc: test' },
      { from: 'a@example.invalid\n' },
      { body: 'Bearer ' + 'x'.repeat(20) },
    ])
      expect(() => mailDraft({ ...message, ...override }, 'mail', now)).toThrow()
  })
  it('reads only selected sheet values and safely converts Excel to CSV or a single workbook', async () => {
    const table = [
      ['Customer', 'Cell', 'Change'],
      ['A, B', '=FAKE(1)', '-45'],
    ]
    const original = await exportWorkbook({ First: table, Ignore: [['private']] })
    const selection = await inspectSelection('Input.xlsx', new Uint8Array(original))
    const csv = await extract(selection, 'First', 'csv')
    expect(parseCsv(decode(csv.content))[1]).toEqual(['A, B', "'=FAKE(1)", '-45'])
    const encoded = await extract(selection, 'First', 'xlsx')
    const raw = new Uint8Array(Buffer.from(encoded.content, 'base64'))
    expect(await readWorkbook(raw.buffer)).toEqual({ Data: table })
  })
  it('rejects likely credentials and unsupported formats', async () => {
    for (const [name, data] of [
      ['Contacts.csv', 'email,password\na,b'],
      ['a.txt', 'client_secret = redact'],
      ['script.js', 'Hello'],
      ['.env', 'a'],
    ])
      await expect(inspectSelection(name, text(data))).rejects.toThrow()
  })
  it('describes a selected table without copying names or assuming a time saving', async () => {
    const rows = [
      ['Invoice', 'Customer'],
      ['10', 'Private customer'],
      ['', ''],
    ]
    const result = discover(rows)
    expect(result.count).toBe(1)
    expect(result.signals.map((r) => r.area)).toEqual(['Billing', 'Contacts'])
    expect(result.text).not.toContain('Private customer')
    expect(estimate(result.count, '')).toBe('')
    expect(estimate(20, '3')).toContain('1 hour')
    expect(() => estimate(20, '-1')).toThrow()
  })
})
describe('connection lifecycle and scoped updates', () => {
  it('describes permissions, cost, authentication, effect and verification for each action', () => {
    for (const kind of kinds) {
      const def = metadata(kind)
      expect(def.supportedEvents).toEqual([])
      for (const action of def.capabilities) {
        expect(def.permissionScopes).toContain(action.permission)
        expect(action.cost).toBe(0)
        expect(action.verify).toBeTruthy()
      }
    }
  })
  it('rejects unapproved operations, changed company, timeout, and use after disconnect', async () => {
    vi.useFakeTimers()
    const c = applicationConnector('import', org.id, tools)
    await expect(c.execute(stage())).rejects.toThrow()
    await c.connect()
    await expect(c.execute({ kind: 'mail', message })).rejects.toThrow()
    await c.execute(stage())
    active = false
    await expect(c.save()).rejects.toThrow()
    active = true
    vi.advanceTimersByTime(15 * 60 * 1000)
    await expect(c.save()).rejects.toThrow()
    await c.disconnect()
    await expect(c.connect()).rejects.toThrow()
    expect((await local({ action: 'list' })).files).toEqual([])
  })
  it('previews without writing, verifies revisions, skips duplicate data and isolates other companies and employees', async () => {
    const c = applicationConnector('import', org.id, tools)
    await c.connect()
    expect(await c.execute(stage())).not.toHaveProperty('content')
    expect((await local({ action: 'list' })).files).toEqual([])
    const saved = await c.save()
    expect(saved.version).toBe(1)
    await expect(c.save()).rejects.toThrow()
    await c.execute(stage())
    expect((await c.save()).changed).toBe(false)
    await c.execute(stage('21'))
    expect((await c.save()).version).toBe(2)
    expect(() => disk.request(newOrg('Other'), null, { action: 'read', id: saved.id })).toThrow()
    expect(() => disk.request(org, 'local', { action: 'read', id: saved.id })).toThrow()
  })
  it('catches a sharing change even between the last privacy check and the write', async () => {
    const c = applicationConnector('import', org.id, {
      ...tools,
      drive: async (req) => {
        if (req.action === 'put' && req.id)
          await local({ action: 'grant', id: req.id, scope: 'company', permissions: ['view'] })
        return local(req)
      },
    })
    await c.connect()
    await c.execute(stage())
    const { id } = await c.save()
    await c.execute(stage('42'))
    await expect(c.save()).rejects.toThrow('no longer private')
    expect((await local({ action: 'read', id })).file?.version).toBe(1)
    await expect(c.execute(stage('42'))).rejects.toThrow('private')
    expect(() =>
      disk.request(org, 'local', { action: 'put', privateOnly: true, name: 'new.csv', content: '' }),
    ).toThrow()
  })
  it('blocks stale revisions and rejects byte mismatches after writing', async () => {
    const c = applicationConnector('import', org.id, tools)
    await c.connect()
    await c.execute(stage())
    const { id, name } = await c.save()
    await c.execute(stage('10'))
    await local({ action: 'put', name, id, expectedVersion: 1, content: 'QQ==' })
    await expect(c.save()).rejects.toThrow('changed')
    const mismatch = applicationConnector('calendar', org.id, {
      ...tools,
      drive: async (req) => (req.action === 'read' ? { ...(await local(req)), content: 'AA==' } : local(req)),
    })
    await mismatch.connect()
    await mismatch.execute({ kind: 'calendar', visit })
    await expect(mismatch.save()).rejects.toThrow('verification failed')
  })
})
