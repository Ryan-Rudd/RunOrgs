import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CompanyDrive } from './drive'
import { Ledger } from './ledger'
import { ComputerJournal, checkedVolume, verifiedSnapshot } from './computerRecovery'
import { reconcileTemporary, temporaryWork } from './computerTemporary'
import { optional, type ComputerProvider } from './dockerComputer'
import type { ExecutionOrg } from './types'

vi.mock('./dockerComputer', () => ({
  optional: vi.fn(),
  cli: vi.fn(),
  runtimeArgs: () => [],
  inspectImage: vi.fn(),
  dockerArchitecture: vi.fn(),
  docker: 'docker',
  localEngine: vi.fn(),
}))
const home = 'runorgs-' + randomUUID()
const point = { version: 1 as const, digest: 'a'.repeat(64), files: 12, bytes: 48 }
const o: ExecutionOrg = {
  id: randomUUID(),
  name: 'Fixture',
  autonomy: 'Supervised',
  settings: { execution: 'hermes', employeeDesktop: true },
  policies: [],
  employees: ['a', 'b'].map((id) => ({ id, name: id, role: 'Reviewer', status: 'Idle' })),
}
let ledger: Ledger
beforeEach(() => {
  ledger = new Ledger(':memory:')
  ledger.sync(o)
  vi.mocked(optional).mockReset()
})
afterEach(() => ledger.close())
it('allows one intent and rolls back a failed metadata commit with the pending token intact', () => {
  const first = new ComputerJournal(ledger, home),
    second = new ComputerJournal(ledger, home)
  const token = first.begin({ op: 'provision' })
  expect(() => second.begin({ op: 'provision' })).toThrow(/interrupted/)
  expect(() => second.finish('stale')).toThrow(/stale/)
  expect(() =>
    ledger.atomic(() => {
      first.finish(token)
      throw Error('transaction aborted')
    }),
  ).toThrow(/aborted/)
  expect(second.pending()?.token).toBe(token)
  second.finish(token)
  expect(first.pending()).toBeUndefined()
})
it('keeps the verified fallback across failure and replays only that point on retry', async () => {
  const j = new ComputerJournal(ledger, home)
  const id = randomUUID()
  j.begin({ op: 'restore', id: randomUUID(), fallback: { id, manifest: point } })
  const restore = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue(undefined)
  const device = { restore } as unknown as ComputerProvider
  await expect(j.recover(device)).rejects.toThrow(/offline/)
  expect(j.pending()?.op).toBe('restore')
  await expect(j.recover(device)).resolves.toBe('restore')
  expect(restore).toHaveBeenLastCalledWith(id, point)
  expect(await j.recover(device)).toBeUndefined()
  expect(restore).toHaveBeenCalledTimes(2)
})
it('protects published points even if an obsolete backup intent remains', async () => {
  const j = new ComputerJournal(ledger, home),
    id = randomUUID()
  j.begin({ op: 'backup', id })
  ledger.set('home:' + home, { snapshots: [{ id }] })
  await j.recover({} as ComputerProvider)
  expect(optional).not.toHaveBeenCalled()
})
it('rejects foreign ownership, mount options, name confusion and path syntax', async () => {
  const v = { Name: home, Labels: { 'runorgs.home': '' }, Driver: 'local', Options: null }
  for (const mismatch of [
    { Name: 'other' },
    { Labels: {} },
    { Options: { device: '/fixture' } },
    { Driver: 'unapproved' },
  ]) {
    vi.mocked(optional).mockResolvedValueOnce(JSON.stringify({ ...v, ...mismatch }))
    await expect(checkedVolume(home, 'runorgs.home')).rejects.toThrow(/ownership/)
  }
  await expect(verifiedSnapshot(home, '../elsewhere')).rejects.toThrow(/Invalid/)
  expect(optional).toHaveBeenCalledTimes(4)
})
it('requires a supported task and a current, explicitly granted file before provisioning', async () => {
  const drive = new CompanyDrive(ledger.db)
  const source = drive.request(o, 'a', { action: 'put', name: 'Case.csv', content: 'QQ==' }).file!
  const scope = { ledger, drive, home, employeeId: 'b', authorize: () => o }
  const q = { op: 'temporary', action: 'run', version: 1, task: 'check-csv', fileId: source.id }
  await expect(temporaryWork(scope, q)).rejects.toThrow(/unavailable/)
  drive.request(o, 'a', { action: 'grant', scope: 'employee', target: 'b', permissions: ['view'], id: source.id })
  for (const edit of [
    { orgId: 'other' },
    { employeeId: 'other' },
    { task: 'shell' },
    { path: 'private' },
    { version: 2 },
    { task: 'check-python' },
  ]) {
    await expect(temporaryWork(scope, { ...q, ...edit })).rejects.toThrow()
  }
  expect((await temporaryWork(scope, { op: 'temporary', action: 'list' })).temporaryHistory).toEqual([])
  expect(optional).not.toHaveBeenCalled()
})
it('retains expired work when the verified Drive revision is gone and hides internal metadata', async () => {
  const key = 'temporary-computers:' + home
  const job = {
    id: randomUUID(),
    orgId: o.id,
    employee: 'a',
    owner: 'prior-session',
    created: 1,
    fileId: randomUUID(),
    version: 1,
    task: 'check-json',
    state: 'retained',
    expires: 1,
    digest: 'private-digest',
    artifactId: randomUUID(),
  }
  ledger.set(key, [job, { ...job, id: randomUUID(), state: 'processing' }])
  await reconcileTemporary(ledger, home)
  const scope = { ledger, drive: new CompanyDrive(ledger.db), home, employeeId: 'a', authorize: () => o }
  const result = await temporaryWork(scope, { op: 'temporary', action: 'list' })
  expect(result.temporaryHistory?.map((j) => j.state)).toEqual(['pending', 'pending'])
  expect(JSON.stringify(result)).not.toMatch(/prior-session|private-digest|fileId/)
  expect(
    (await temporaryWork({ ...scope, employeeId: 'b' }, { op: 'temporary', action: 'list' })).temporaryHistory,
  ).toEqual([])
  expect(optional).not.toHaveBeenCalled()
})
