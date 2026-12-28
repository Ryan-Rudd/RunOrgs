import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Ledger } from '../runtime/ledger'
import type { ExecutionOrg, LiveJob } from '../runtime/types'
import { TeamError, TeamStore } from './access'

const scope = { org: 'client', project: 'spring' }
const spec = { ...scope, name: 'Bea', minutes: 60, role: 'reviewer', reports: ['one'] }
const note = () => ({ report: 'one', request: randomUUID(), decision: 'ready', body: 'Add a delivery window.' })
let db: Ledger, store: TeamStore, now: number
function org(id = 'client'): ExecutionOrg {
  return {
    id,
    name: 'Company ' + id,
    settings: { execution: 'hermes' },
    timezone: 'UTC',
    policies: [],
    autonomy: 'Delegated',
    employees: [{ id: 'review', name: 'Rae', role: 'Analyst', status: 'Idle' }],
  }
}
function job(id: string, extra: Partial<LiveJob> = {}) {
  const report: LiveJob = {
    id,
    taskId: id,
    employeeId: 'review',
    orgId: 'client',
    projectId: 'spring',
    conversationId: 'private-thread',
    text: 'private-goal',
    work: { mode: 'analysis', batch: 'private-batch', after: [] },
    source: 'owner',
    title: 'Review',
    status: 'completed',
    created: now,
    updated: now,
    due: now,
    priority: 0,
    attempt: 1,
    route: 'private-route',
    result: 'Offer express delivery.',
    ...extra,
  }
  db.write(report, 'Report', 'Synthetic report')
}
beforeEach(() => {
  now = 100000000
  db = new Ledger(':memory:')
  db.sync(org())
  db.sync(org('other'))
  db.set('enabled', ['client', 'other'])
  store = new TeamStore(db, () => now)
  job('one')
  job('two')
  job('winter', { projectId: 'winter' })
  job('foreign', { orgId: 'other' })
})
afterEach(() => db.close())
describe('Scoped project review', () => {
  it('binds grants to one enabled company, project, report and exact revision', () => {
    expect(store.projects()).toEqual(
      expect.arrayContaining([{ org: 'client', company: 'Company client', project: 'spring', count: 2 }]),
    )
    const invite = store.invite(spec),
      { session } = store.join(invite.code)
    const page = store.read(session)
    expect(page.reports).toHaveLength(1)
    expect(Object.keys(page.reports[0]).sort()).toEqual(['author', 'id', 'notes', 'text', 'title', 'updated'])
    expect(JSON.stringify(page)).not.toContain('private')
    for (const report of ['two', 'winter', 'foreign']) {
      expect(() => store.comment(session, { ...note(), report })).toThrow(TeamError)
    }
    for (const report of ['winter', 'foreign'])
      expect(() => store.invite({ ...spec, reports: [report] })).toThrow(TeamError)
    store.ownerNote(scope, 'one', 'First round')
    job('one', { result: 'Changed terms' })
    expect(store.read(session).reports).toEqual([])
    expect(store.check(session).reports).toEqual([])
    expect(() => store.comment(session, note())).toThrow(TeamError)
    expect(store.read(store.join(store.invite(spec).code).session).reports[0].notes).toEqual([])
  })
  it('excludes other jobs and secret-like report contents from owner discovery and invitations', () => {
    const restricted: Partial<LiveJob>[] = [
      { status: 'waiting' },
      { source: 'employee' },
      { work: undefined },
      { needsReview: true },
      { knowledge: 'company' },
      { desktop: { stage: 'assigned' } },
      { siteOrigin: 'website' },
      { artifact: { name: 'doc', text: 'file' } },
      { researchRead: true },
      { result: ' ' },
      { result: 'password: synthetic' },
      { title: 'access token' },
      { result: 'a'.repeat(40) },
    ]
    restricted.forEach((data, i) => {
      const id = 'x' + i
      job(id, data)
      expect(() => store.invite({ ...spec, reports: ['one', id] })).toThrow(TeamError)
    })
    expect(
      store
        .reports(scope)
        .map((r) => r.id)
        .sort(),
    ).toEqual(['one', 'two'])
    expect(store.history(scope).members).toHaveLength(0)
  })
  it('stores only hashed one-time invitations and sessions, closes sessions explicitly', () => {
    const { code } = store.invite(spec)
    const members = () => JSON.stringify(db.db.prepare('SELECT * FROM team_member').all())
    expect(members()).not.toContain(code)
    const { session } = store.join(code)
    expect(members()).not.toContain(session)
    expect(() => store.join(code)).toThrow(TeamError)
    expect(() => store.read(code)).toThrow(TeamError)
    expect(() => store.join(session)).toThrow(TeamError)
    expect(JSON.stringify(store.history(scope))).not.toContain(session)
    db.set('halt:client', true)
    expect(store.logout(session)).toEqual({ active: false })
    db.set('halt:client', false)
    expect(() => store.read(session)).toThrow(TeamError)
  })
  it('enforces observer privileges, distributes reviewer feedback and audits actions without authorizing jobs', () => {
    const readOnly = store.join(store.invite({ ...spec, name: 'Ada', role: 'observer' }).code).session
    const editor = store.join(store.invite(spec).code).session
    const input = note()
    expect(() => store.comment(readOnly, input)).toThrow(TeamError)
    expect(() => store.comment(editor, { ...input, role: 'owner' })).toThrow()
    expect(() => store.comment(editor, { ...input, body: 'api key: private' })).toThrow()
    store.comment(editor, input)
    store.comment(editor, input)
    expect(() => store.comment(editor, { ...input, body: 'Replaced note' })).toThrow(/changed/)
    store.ownerNote(scope, 'one', 'Thanks')
    const notes = store.read(readOnly).reports[0].notes
    expect(notes).toHaveLength(2)
    expect(notes[0]).toMatchObject({ decision: 'ready', role: 'reviewer', name: 'Bea' })
    expect(notes[1]).toMatchObject({ role: 'owner', name: 'Owner', body: 'Thanks' })
    expect(store.history(scope).audit.some((x) => x.action === 'Posted ready')).toBe(true)
    expect(store.history({ ...scope, org: 'other' }).notes).toHaveLength(0)
    expect(db.db.prepare('SELECT count(*) AS n FROM review').get()?.n).toBe(0)
    expect(db.job('one', 'client').status).toBe('completed')
  })
  it('rejects suspended companies, inactive employees and disabled organizations on every operation', () => {
    const key = store.join(store.invite(spec).code).session
    db.set('halt:client', true)
    expect(() => store.read(key)).toThrow(TeamError)
    db.set('halt:client', false)
    const o = org()
    o.employees[0].paused = true
    db.sync(o)
    expect(store.read(key).reports).toHaveLength(0)
    expect(() => store.comment(key, note())).toThrow(TeamError)
    db.sync({ ...org(), paused: true })
    expect(() => store.check(key)).toThrow(TeamError)
    db.sync(org())
    db.set('enabled', ['other'])
    expect(() => store.comment(key, note())).toThrow(TeamError)
    expect(() => store.invite(spec)).toThrow(TeamError)
  })
  it('stops idle sessions, including sessions that only poll, and enforces absolute expiry', () => {
    const left = store.join(store.invite(spec).code).session
    const expiring = store.join(store.invite({ ...spec, minutes: 2 }).code).session
    const unused = store.invite({ ...spec, minutes: 1 })
    now += 60000
    expect(() => store.join(unused.code)).toThrow(TeamError)
    expect(store.read(expiring).reports).toHaveLength(1)
    now += 60000
    expect(() => store.read(expiring)).toThrow(TeamError)
    expect(store.check(left).active).toBe(true)
    now += 13 * 60000
    expect(() => store.read(left)).toThrow(TeamError)
  })
  it('allows only scoped owner revocation before and after redemption', () => {
    const pending = store.invite(spec),
      active = store.invite(spec)
    const key = store.join(active.code).session
    expect(() => store.revoke({ ...scope, project: 'winter' }, active.id)).toThrow(TeamError)
    expect(store.read(key).reports).toHaveLength(1)
    store.revoke(scope, pending.id)
    store.revoke(scope, active.id)
    expect(() => store.join(pending.code)).toThrow(TeamError)
    expect(() => store.read(key)).toThrow(TeamError)
    expect(() => store.comment(key, note())).toThrow(TeamError)
  })
  it('rejects unsafe role, duplicate reports, excessive lifetimes and rapid repeated submissions', () => {
    for (const extra of [
      { role: 'owner' },
      { reports: [] },
      { reports: ['one', 'one'] },
      { minutes: 0 },
      { minutes: 1441 },
    ])
      expect(() => store.invite({ ...spec, ...extra })).toThrow()
    const key = store.join(store.invite(spec).code).session
    for (let i = 0; i < 12; i++) store.comment(key, note())
    expect(() => store.comment(key, note())).toThrow(/minute/)
    now += 60000
    expect(store.comment(key, note())).toEqual({ saved: true })
  })
})
