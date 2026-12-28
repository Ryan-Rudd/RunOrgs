import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { newOrg, type Workspace } from '../../src/model'
import { Credentials, type CredentialProvider } from '../credentials'
import { DesktopVault } from './desktopVault'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  vi.useRealTimers()
})

const secret = 'test-fixture-only'
const item = { orgId: 'north', itemId: 'login' }
const target = { ...item, employeeId: 'mira' }
const grant = { ...target, action: 'grant', hours: 1 }
const inspect = { ...item, action: 'inspect' }
const fill = { ...target, action: 'fill', lease: randomUUID() }
const list = { action: 'list', orgId: item.orgId, employeeId: target.employeeId }
const ref = 'vault:north:login'

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'runorgs-grants-'))
  dirs.push(dir)
  const org = newOrg('North')
  org.id = item.orgId
  org.settings.execution = 'hermes'
  org.settings.employeeDesktop = true
  org.employees.push(
    { id: 'mira', name: 'Mira', role: 'Research', status: 'Idle' },
    { id: 'finn', name: 'Finn', role: 'Sales', status: 'Idle' },
    { id: 'past', name: 'Past', role: 'Research', status: 'Idle', archived: true },
  )
  org.vault.push({ id: item.itemId, type: 'Logins', name: 'Work', data: { employees: ['mira'] } })
  const workspace: Workspace = {
    owner: { name: 'Owner' },
    orgs: [org],
    active: org.id,
    tabs: [org.id],
    prefs: {},
    providers: [],
    environment: {},
    ready: true,
  }
  // An opaque test double lets us exercise the real file and broker paths
  // without accessing a system keychain or storing credentials in a fixture.
  const records = new Map<string, string>()
  const secure: CredentialProvider = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString(text: string) {
      const key = randomUUID()
      records.set(key, text)
      return Buffer.from(key)
    },
    decryptString: vi.fn((cipher: Buffer) => records.get(cipher.toString())!),
  }
  const credentials = new Credentials(dir, secure)
  credentials.save(ref, secret, true)
  const send = vi.fn(async (_org: string, _employee: string, _password: string, _lease: string) => {})
  const consent = vi.fn(async () => true)
  const broker = (storage: Credentials) => new DesktopVault(storage, () => workspace, send)
  const vault = broker(credentials)
  const request = (input: unknown) => vault.request(input, consent)
  const restart = () => broker(new Credentials(dir, secure))
  return { dir, credentials, secure, workspace, org, vault, request, consent, send, restart }
}

test('a grant survives restart and allows only the owner-confirmed private recipient', async () => {
  const { request, dir, restart, workspace, consent, send } = fixture()
  expect((await request(list)).items).toEqual([])
  await expect(request(fill)).rejects.toThrow('Private login unavailable')
  expect(consent).not.toHaveBeenCalled()
  await request(grant)
  const vault = restart()
  expect((await vault.request(list, consent)).items).toEqual([{ id: 'login', name: 'Work' }])
  await expect(request({ ...fill, employeeId: 'finn' })).rejects.toThrow()
  consent.mockResolvedValueOnce(false)
  expect((await request(fill)).filled).toBe(false)
  expect(send).not.toHaveBeenCalled()
  const result = await vault.request(fill, consent)
  expect(result.filled).toBe(true)
  expect(send).toHaveBeenCalledExactlyOnceWith('north', 'mira', secret, fill.lease)
  const audit = await request(inspect)
  expect(audit.history.map((e) => e.action)).toEqual(['filled', 'authorize', 'grant'])
  expect(JSON.stringify([result, audit, workspace, consent.mock.calls])).not.toContain(secret)
  expect(readdirSync(dir)).toHaveLength(2)
  for (const path of readdirSync(dir))
    expect(readFileSync(join(dir, path), 'utf8')).not.toMatch(/test-fixture|mira/)
})

test('company grants include current employees, expire and support individual or full revocation', async () => {
  vi.useFakeTimers()
  const { request, org } = fixture()
  const result = await request({ ...grant, employeeId: null })
  expect(result.grants.map((g) => g.employeeId)).toEqual(['mira', 'finn'])
  org.employees.push({ id: 'new', name: 'New', role: 'Research', status: 'Idle' })
  expect((await request({ ...list, employeeId: 'new' })).items).toEqual([])
  await request({ action: 'revoke', ...target })
  expect((await request(list)).items).toEqual([])
  expect((await request({ ...list, employeeId: 'finn' })).items).toHaveLength(1)
  vi.advanceTimersByTime(3_600_000)
  await expect(request({ ...fill, employeeId: 'finn' })).rejects.toThrow()
  expect((await request({ ...list, employeeId: 'finn' })).items).toEqual([])
  await request(grant)
  expect((await request({ ...item, action: 'revoke', employeeId: null })).grants).toEqual([])
})

test('malformed requests, other companies, locked workspaces, demo data and non-logins fail closed', async () => {
  const { request, org, workspace, send } = fixture()
  for (const bad of [
    { ...grant, orgId: 'south' },
    { ...grant, hours: 0 },
    { ...grant, employeeId: 'past' },
    { ...grant, password: secret },
    { ...fill, lease: '' },
    { ...grant, itemId: '../login' },
  ])
    await expect(request(bad)).rejects.toThrow('Private login unavailable')
  await request(grant)
  workspace.active = 'south'
  await expect(request(fill)).rejects.toThrow()
  workspace.active = org.id
  workspace.prefs.locked = true
  await expect(request(fill)).rejects.toThrow()
  workspace.prefs.locked = false
  org.demo = true
  await expect(request(fill)).rejects.toThrow()
  org.demo = false
  org.settings.employeeDesktop = false
  await expect(request(fill)).rejects.toThrow()
  org.settings.employeeDesktop = true
  org.employees[0].permissions = { computer: false }
  await expect(request(fill)).rejects.toThrow()
  org.employees[0].permissions = {}
  org.vault[0].type = 'API credentials'
  await expect(request(fill)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})

test.each(['revoke', 'rotate', 'archive', 'expire', 'lock'])(
  'rechecks %s during native confirmation',
  async (change) => {
    vi.useFakeTimers()
    const { request, consent, credentials, org, workspace, send } = fixture()
    await request(grant)
    consent.mockImplementationOnce(async () => {
      if (change === 'revoke') await request({ action: 'revoke', ...target })
      if (change === 'rotate') credentials.save(ref, secret, true)
      if (change === 'archive') org.employees[0].archived = true
      if (change === 'expire') vi.advanceTimersByTime(3_600_000)
      if (change === 'lock') workspace.prefs.locked = true
      return true
    })
    await expect(request(fill)).rejects.toThrow()
    expect(send).not.toHaveBeenCalled()
  },
)

test('an unavailable keychain never grants a session secret, and clearing removes policy files', async () => {
  const { secure, dir, request, credentials } = fixture()
  await request(grant)
  secure.isEncryptionAvailable = () => false
  expect(() => credentials.save(ref, 'changed', true)).toThrow('Encrypted storage required')
  await expect(request(fill)).rejects.toThrow()
  credentials.save(ref, 'session-only')
  secure.isEncryptionAvailable = () => true
  await expect(request(grant)).rejects.toThrow()
  credentials.clear()
  expect(readdirSync(dir)).toEqual([])
})

test('failed private input is audited without disclosing downstream errors or restoring revoked access', async () => {
  const { send, request } = fixture()
  await request(grant)
  send.mockImplementationOnce(async () => {
    await request({ action: 'revoke', ...target })
    throw Error(secret)
  })
  await expect(request(fill)).rejects.toThrow(/^Private login unavailable\.[^]*owner control\.$/)
  const audit = await request(inspect)
  expect(audit.grants).toEqual([])
  expect(audit.history.map((e) => e.action)).toEqual(['failed', 'revoke', 'authorize', 'grant'])
  expect(JSON.stringify(audit)).not.toContain(secret)
})

const autoGrant = { ...grant, action: 'autoGrant' }
const loginOrigin = 'https://accounts.example.invalid'
const account = { website: loginOrigin + '/login', username: 'fixture-user' }
const connect = { ...list, action: 'connect', origin: loginOrigin, taskId: randomUUID(), lease: randomUUID() }

test('saved sign-in is distinct from manual grants, bound to the site and usable once per task after restart', async () => {
  const { request, org, consent, send, restart, workspace } = fixture()
  org.vault[0].data = account
  await request(grant)
  expect((await request(connect)).filled).toBe(false)
  consent.mockResolvedValueOnce(false)
  expect((await request(autoGrant)).grants[0].automaticOrigin).toBeUndefined()
  expect((await request(autoGrant)).grants[0].automaticOrigin).toBe(loginOrigin)
  expect(consent).toHaveBeenLastCalledWith(
    expect.objectContaining({
      website: loginOrigin,
      employee: 'Mira',
      automatic: { username: account.username, hours: 1 },
    }),
  )
  expect((await request(list)).items).toEqual([])
  await expect(request(fill)).rejects.toThrow()
  for (const origin of ['https://example.invalid', 'https://other.example.invalid']) {
    expect((await request({ ...connect, origin })).filled).toBe(false)
  }
  expect((await request({ ...connect, employeeId: 'finn' })).filled).toBe(false)
  expect(send).not.toHaveBeenCalled()
  const result = await restart().request(connect, consent)
  expect(result.filled).toBe(true)
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'north',
    'mira',
    secret,
    connect.lease,
    { username: account.username, taskId: connect.taskId, origin: loginOrigin },
    expect.any(Function),
  )
  await expect(restart().request({ ...connect, lease: randomUUID() }, consent)).rejects.toThrow()
  expect(send).toHaveBeenCalledTimes(1)
  expect((await request({ ...connect, taskId: randomUUID() })).filled).toBe(true)
  expect(consent).toHaveBeenCalledTimes(2)
  expect(JSON.stringify([result, await request(inspect), workspace, consent.mock.calls])).not.toContain(secret)
})

test('login metadata, insecure origins, company-wide grants and ambiguous accounts cannot authorize saved sign-in', async () => {
  const { request, org, send, credentials } = fixture()
  await expect(request(autoGrant)).rejects.toThrow()
  for (const website of [
    'http://example.invalid',
    'https://example.invalid/?private=fixture',
    'https://a:b@example.invalid/',
  ]) {
    org.vault[0].data = { ...account, website }
    await expect(request(autoGrant)).rejects.toThrow()
  }
  org.vault[0].data = account
  await expect(request({ ...autoGrant, employeeId: null })).rejects.toThrow()
  await request(autoGrant)
  org.vault.push({ ...org.vault[0], id: 'another', data: { ...account, username: 'other' } })
  credentials.save('vault:north:another', 'fixture-only', true)
  await request({ ...autoGrant, itemId: 'another' })
  expect((await request(connect)).filled).toBe(false)
  expect(send).not.toHaveBeenCalled()
})

test.each([
  'account',
  'website',
  'password',
  'lock',
  'revoke',
  'expire',
  'disable',
  'pause',
  'browse',
  'second matching grant',
  'keychain unavailable',
  'replacement grant',
])('rechecks %s just before saved sign-in dispatch', async (change) => {
  vi.useFakeTimers()
  const { request, org, send, credentials, workspace, secure } = fixture()
  org.vault[0].data = { ...account }
  await request(autoGrant)
  const dispatch = vi.fn()
  send.mockImplementationOnce(async (...args: unknown[]) => {
    if (change === 'account') org.vault[0].data = { ...account, username: 'changed' }
    if (change === 'website') org.vault[0].data = { ...account, website: 'https://other.example.invalid' }
    if (change === 'password') credentials.save(ref, secret, true)
    if (change === 'lock') workspace.prefs.locked = true
    if (change === 'keychain unavailable') secure.isEncryptionAvailable = () => false
    if (change === 'second matching grant') {
      org.vault.push({ ...org.vault[0], id: 'second', data: { ...account, username: 'different' } })
      credentials.save('vault:north:second', 'fixture-second', true)
      await request({ ...autoGrant, itemId: 'second' })
    }
    if (change === 'replacement grant') await request(autoGrant)
    if (change === 'revoke') await request({ action: 'revoke', ...target })
    if (change === 'expire') vi.advanceTimersByTime(3600000)
    if (change === 'disable') org.settings.employeeDesktop = false
    if (change === 'pause') org.employees[0].paused = true
    if (change === 'browse') org.employees[0].permissions = { browse: false }
    const guard = args[5] as () => void
    guard()
    dispatch()
  })
  await expect(request(connect)).rejects.toThrow('Private login unavailable')
  expect(dispatch).not.toHaveBeenCalled()
})
