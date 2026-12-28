import { afterEach, expect, test } from 'vitest'
import { readdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { produceWithPatches } from 'immer'
import { demo } from '../src/simulation/demo'
import { avatarFor, presetAvatar } from '../src/avatar'
import { newOrg } from '../src/model'
import { validate } from './validate'
import { WorkspaceRepository } from './repository'
import { Credentials } from './credentials'

const scratch = new Set<string>()
function directory() {
  const dir = mkdtempSync(join(tmpdir(), 'runorgs-test-'))
  scratch.add(dir)
  return dir
}
afterEach(() => {
  for (const path of scratch) rmSync(path, { recursive: true, force: true })
  scratch.clear()
})

test('legacy portraits resolve to local characters and invalid choices cannot enter the workspace', () => {
  const w = demo()
  const person = w.orgs[0].employees[0]
  person.photo = '/avatars/6.webp'
  expect(() => validate(w)).not.toThrow()
  expect(avatarFor(person.photo, person.id)).toBe(presetAvatar(6))
  expect(avatarFor('data:image/png;base64,AA==', person.id)).toBe(avatarFor(undefined, person.id))
  person.photo = 'bot1:548'
  expect(() => validate(w)).toThrow()
  person.photo = 'bot1:547'
  expect(() => validate(w)).not.toThrow()
  w.orgs[0].logo = person.photo
  expect(() => validate(w)).toThrow()
})

test('first open, onboarding progress, window restore and complete workspace survive restart', () => {
  const path = join(directory(), 'test.sqlite')
  const a = new WorkspaceRepository(path)
  expect(a.load()).toBeNull()
  const w = demo()
  w.onboarding = { step: 4, draft: newOrg('New company') }
  a.save(w)
  const bounds = { x: 25, y: 55, width: 1300, height: 800, fullscreen: false, maximized: true }
  a.remember(bounds)
  a.close()
  const b = new WorkspaceRepository(path)
  expect(b.windowState()).toEqual(bounds)
  expect(b.load()).toEqual(w)
  const [next, patches] = produceWithPatches(w, (s) => {
    delete s.onboarding
    s.tabs.reverse()
    s.prefs.theme = 'Light'
    s.orgs[0].employees[2].permissions = { 'May publish': false }
    s.orgs[0].conversations[1].draft = 'Hello again'
    s.orgs[0].computers[1].session = { sheet: 'Notes' }
    s.orgs[1].employees[3].name = 'New name'
    s.orgs[2].knowledge[0].versions = [
      { at: 101, text: 'Original' },
      { at: 102, text: 'Another revision' },
    ]
    s.orgs[3].approvals[0].decision = 'Approved'
  })
  b.patch(patches)
  b.close()
  const c = new WorkspaceRepository(path)
  expect(c.load()).toEqual(next)
  c.close()
  const db = new DatabaseSync(path)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  expect(db.prepare('SELECT COUNT(*) AS total FROM agent WHERE org_id=?').get(w.orgs[0].id)?.total).toBe(12)
  expect(db.prepare('SELECT COUNT(*) AS total FROM message').get()?.total).toBeGreaterThan(50)
  db.close()
})

test('malformed edits and imported cycles are rejected before commit', () => {
  const db = new WorkspaceRepository(':memory:')
  const w = demo()
  db.save(w)
  const malformed = [{ op: 'replace', path: ['orgs', 0, 'employees', 0, 'role'], value: 2 }]
  expect(() => db.patch(malformed)).toThrow()
  expect(() => db.patch([{ op: 'add', path: ['orgs', 0, '__proto__', 'x'], value: 1 }])).toThrow()
  expect(() => db.save({ ...w, prefs: { apiKey: 'do-not-serialize' } })).toThrow()
  expect(() => db.save({ ...w, prefs: { password: 'do-not-serialize' } })).toThrow()
  expect(db.load()).toEqual(w)
  w.orgs[0].employees[0].managerId = w.orgs[0].employees[1].id
  expect(() => validate(w)).toThrow(/circular/i)
  db.close()
})

test('removing an organization cascades only its own resources', () => {
  const path = join(directory(), 'test.sqlite')
  const a = new WorkspaceRepository(path)
  const w = demo()
  a.save(w)
  const drop = w.orgs.pop()!
  w.tabs.pop()
  a.save(w)
  a.close()
  const b = new WorkspaceRepository(path)
  expect(b.load()).toEqual(w)
  b.close()
  const db = new DatabaseSync(path)
  expect(db.prepare('SELECT COUNT(*) AS total FROM message WHERE org_id=?').get(drop.id)?.total).toBe(0)
  db.close()
})

test('session keys stay in memory, cannot cross providers and expire on restart', () => {
  const path = directory()
  const unavailable = {
    isEncryptionAvailable: () => false,
    getSelectedStorageBackend: () => 'unknown' as const,
    encryptString: () => {
      throw Error('unexpected')
    },
    decryptString: () => {
      throw Error('unexpected')
    },
  }
  const vault = new Credentials(path, unavailable)
  const ref = 'provider:OpenAI:test'
  expect(vault.save(ref, 'test-only')).toBe('session')
  expect(vault.has(ref)).toBe(true)
  expect(vault.forProvider(ref, 'OpenAI')).toBe('test-only')
  expect(() => vault.forProvider(ref, 'Custom')).toThrow()
  expect(() => vault.forProvider('vault:company:test', 'OpenAI')).toThrow()
  expect(() => vault.forNativeDisplay(ref)).toThrow()
  vault.save('vault:company:test', 'note content')
  expect(vault.forNativeDisplay('vault:company:test')).toBe('note content')
  vault.save('vault:company:test', null)
  expect(vault.has('vault:company:test')).toBe(false)
  expect(() => vault.save('vault:company:../test', 'test-only')).toThrow()
  expect(() => readFileSync(join(path, Buffer.from(ref).toString('base64url') + '.enc'))).toThrow()
  expect(new Credentials(path, unavailable).has(ref)).toBe(false)
  vault.clear()
  expect(vault.has(ref)).toBe(false)
})

test('SQLite stress run with 10 companies, 100 employees, 1000 conversations and 50000 messages', () => {
  const w = demo()
  const path = join(directory(), 'test.sqlite')
  const db = new WorkspaceRepository(path)
  w.orgs = Array.from({ length: 10 }, (_, i) => {
    const o = newOrg('Company ' + i)
    o.employees = Array.from({ length: 10 }, (_, j) => ({
      id: i + '-e' + j,
      name: 'Person ' + j,
      status: 'Working',
      role: 'Analyst',
    }))
    o.tasks = Array.from({ length: 50 }, (_, j) => ({
      id: i + '-t' + j,
      title: 'Task ' + j,
      status: 'Working',
      employeeId: o.employees[j % 10].id,
    }))
    o.conversations = Array.from({ length: 100 }, (_, j) => ({
      id: i + '-c' + j,
      members: [o.employees[j % 10].id],
      messages: Array.from({ length: 50 }, (_, k) => ({
        id: [i, j, k].join('-'),
        sender: k % 2 ? 'owner' : o.employees[j % 10].id,
        at: Date.now(),
        text: 'I’m preparing the report with the latest revisions to the proposal and updated figures. '.repeat(3),
      })),
    }))
    return o
  })
  w.tabs = w.orgs.map((o) => o.id)
  w.active = w.tabs[0]
  const start = performance.now()
  db.save(w)
  db.close()
  const written = performance.now()
  const reopened = new WorkspaceRepository(path)
  const loaded = reopened.load()!
  const read = performance.now()
  expect(loaded.orgs[9].conversations[99].messages).toHaveLength(50)
  const times: number[] = []
  for (let i = 0; i < 5; i++) {
    const before = performance.now()
    reopened.patch([
      { op: 'add', path: ['orgs', 2, 'conversations', 45, 'draft'], value: 'A new message '.repeat(i + 1) },
    ])
    times.push(Math.round(performance.now() - before))
  }
  console.info('SQLite timing (ms)', {
    save: Math.round(written - start),
    load: Math.round(read - written),
    drafts: times,
  })
  reopened.close()
}, 30000)

test('refuses a newer database schema without overwriting it', () => {
  const path = join(directory(), 'test.sqlite')
  const db = new DatabaseSync(path)
  db.exec('PRAGMA user_version = 100')
  db.close()
  expect(() => new WorkspaceRepository(path)).toThrow(/newer/)
  const check = new DatabaseSync(path)
  expect(check.prepare('PRAGMA user_version').get()?.user_version).toBe(100)
  check.close()
})

test('upgrading a v1 workspace backs it up and keeps custom organizations in demo mode', () => {
  const dir = directory()
  const file = join(dir, 'workspace.sqlite')
  const original = new WorkspaceRepository(file)
  const w = demo()
  const org = newOrg('Untouched history')
  w.orgs.push(org)
  original.save(w)
  original.close()
  const legacy = new DatabaseSync(file)
  legacy.exec('PRAGMA user_version=1')
  legacy.close()
  const next = new WorkspaceRepository(file)
  const loaded = next.load()!
  expect(loaded.orgs.at(-1)?.settings.execution).toBe('demo')
  expect(loaded.orgs.at(-1)?.demo).toBeUndefined()
  expect(loaded.orgs[0].conversations).toEqual(w.orgs[0].conversations)
  next.close()
  const backup = readdirSync(dir).find((name) => name.startsWith('workspace.sqlite.v1-'))!
  const old = new DatabaseSync(join(dir, backup), { readOnly: true })
  expect(old.prepare('PRAGMA user_version').get()?.user_version).toBe(1)
  expect(old.prepare('SELECT payload FROM organization_settings WHERE org_id=?').get(org.id)?.payload).toBe('{}')
  old.close()
})
