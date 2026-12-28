import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Ledger } from '../runtime/ledger'
import type { LiveJob } from '../runtime/types'
import { redact } from '../intelligence/archive'

const identifier = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)
const safe = (s: string) => {
  const text = s.normalize('NFKC')
  return (
    text === redact(text) &&
    !/[\p{Cf}\u0000-\u0008\u000b\u000c\u000e-\u001f]|[\w+/=-]{40,}|\b(?:runorgs[_-]?service[_-]?key|invitation code|session id)\b/iu.test(
      text,
    )
  )
}
const comment = z.string().trim().min(1).max(2000).refine(safe)
const role = z.enum(['observer', 'reviewer'])
const scope = z.strictObject({ org: identifier, project: identifier })
const inviteSchema = scope.extend({
  name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine((s) => safe(s) && !/[\r\n]/.test(s)),
  role,
  reports: z
    .array(identifier)
    .min(1)
    .max(12)
    .refine((ids) => new Set(ids).size === ids.length),
  minutes: z.int().min(1).max(1440),
})
const noteSchema = z.strictObject({
  report: identifier,
  request: z.uuid(),
  decision: z.enum(['comment', 'ready', 'changes']),
  body: comment,
})
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const hash = (domain: string, data: string) =>
  createHash('sha256')
    .update(domain + '\0' + data)
    .digest('hex')
const random = () => randomBytes(32).toString('base64url')
const minute = 60000
type Member = {
  id: string
  org: string
  project: string
  name: string
  role: z.infer<typeof role>
  expires: number
  lastSeen: number
}
type Scope = z.infer<typeof scope>
type Report = { id: string; title: string; text: string; updated: number; author: string; version: string }
export class TeamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
const denied = () => new TeamError(401, 'This code or session is unavailable. Request a new invitation.')
const unavailable = () => new TeamError(403, 'This report is unavailable in this project.')
function plain(job: LiveJob, org: string, project: string) {
  return (
    job.orgId === org &&
    job.projectId === project &&
    job.source === 'owner' &&
    job.status === 'completed' &&
    !!job.work &&
    ['analysis', 'review', 'revision'].includes(job.work.mode) &&
    job.knowledge === undefined &&
    !job.needsReview &&
    !job.desktop &&
    !job.artifact &&
    !job.siteOrigin &&
    !job.researchRead &&
    typeof job.result === 'string' &&
    !!job.result.trim() &&
    job.result.length <= 60000 &&
    safe(job.result) &&
    safe(job.title)
  )
}

// Separate tables in the existing coordinator ledger. The web surface accepts
// no organization, database path or employee identity from a visitor.
export class TeamStore {
  constructor(
    private readonly ledger: Ledger,
    private readonly now = () => Date.now(),
  ) {
    ledger.atomic(() =>
      ledger.db.exec(`
 CREATE TABLE IF NOT EXISTS team_member(
 id TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES company(id), project TEXT NOT NULL,
 name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('observer','reviewer')),
 invitation TEXT UNIQUE, session TEXT UNIQUE, issued INTEGER NOT NULL, expires INTEGER NOT NULL,
 lastSeen INTEGER, revoked INTEGER) STRICT;
 CREATE INDEX IF NOT EXISTS team_scope ON team_member(org,project);
 CREATE TABLE IF NOT EXISTS team_share(
 member TEXT NOT NULL REFERENCES team_member(id), report TEXT NOT NULL, version TEXT NOT NULL,
 PRIMARY KEY(member,report)) STRICT;
 CREATE TABLE IF NOT EXISTS team_note(
 id INTEGER PRIMARY KEY, org TEXT NOT NULL,project TEXT NOT NULL,report TEXT NOT NULL,version TEXT NOT NULL,
 actor TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,decision TEXT NOT NULL,body TEXT NOT NULL,
 request TEXT NOT NULL,at INTEGER NOT NULL,UNIQUE(actor,request)) STRICT;
 CREATE INDEX IF NOT EXISTS team_thread ON team_note(org,project,report,version,id);
 CREATE TABLE IF NOT EXISTS team_audit(
 id INTEGER PRIMARY KEY, org TEXT NOT NULL, project TEXT NOT NULL, member TEXT NOT NULL, action TEXT NOT NULL,
 report TEXT, at INTEGER NOT NULL) STRICT;`),
    )
  }
  private get db() {
    return this.ledger.db
  }
  private audit(s: Scope, member: string, action: string, report?: string) {
    this.db
      .prepare('INSERT INTO team_audit(org,project,member,action,report,at) VALUES(?,?,?,?,?,?)')
      .run(s.org, s.project, member, action, report ?? null, this.now())
  }
  private company(org: string) {
    if (!this.ledger.get<string[]>('enabled', []).includes(org) || this.ledger.get('halt:' + org, false))
      throw unavailable()
    const company = this.ledger.org(org)
    if (company.id !== org || company.paused) throw unavailable()
    return company
  }
  private report(s: Scope, id: string): Report {
    const company = this.company(s.org)
    const row = this.db
      .prepare(
        "SELECT job.data FROM job JOIN identity ON identity.org=job.org AND identity.employee=job.employee WHERE job.id=? AND job.org=? AND identity.active=1 AND job.state='completed' AND json_extract(job.data,'$.projectId')=? AND json_extract(job.data,'$.employeeId')=job.employee",
      )
      .get(id, s.org, s.project)
    if (!row) throw unavailable()
    const j: LiveJob = JSON.parse(String(row.data))
    if (j.id !== id || !plain(j, s.org, s.project)) throw unavailable()
    const employee = company.employees.find((e) => e.id === j.employeeId && !e.archived && !e.paused)
    if (!employee || !safe(employee.name)) throw unavailable()
    const payload = { id, title: j.title, text: j.result!, author: employee.name, updated: j.updated }
    return { ...payload, version: hash('team-report', JSON.stringify([s.org, s.project, j.employeeId, payload])) }
  }
  projects() {
    const rows = this.db
      .prepare(
        "SELECT org,json_extract(data,'$.projectId') AS project FROM job WHERE state='completed' AND json_type(data,'$.work')='object' GROUP BY org,project ORDER BY max(created) DESC LIMIT 200",
      )
      .all()
    return rows.flatMap((row) => {
      const value = scope.safeParse(row)
      if (!value.success) return []
      try {
        const company = this.company(value.data.org)
        const count = this.reports(value.data).length
        return count ? [{ ...value.data, company: company.name, count }] : []
      } catch (e) {
        if (e instanceof TeamError) return []
        throw e
      }
    })
  }
  reports(input: unknown) {
    const s = scope.parse(input)
    this.company(s.org)
    const ids = this.db
      .prepare(
        "SELECT id FROM job WHERE org=? AND state='completed' AND json_extract(data,'$.projectId')=? ORDER BY created DESC LIMIT 200",
      )
      .all(s.org, s.project)
    return ids.flatMap(({ id }) => {
      try {
        const r = this.report(s, String(id))
        return [{ ...r, notes: this.thread(s, r) }]
      } catch (e) {
        if (e instanceof TeamError) return []
        throw e
      }
    })
  }
  invite(input: unknown) {
    const spec = inviteSchema.parse(input)
    return this.ledger.atomic(() => {
      const entries = spec.reports.map((id) => this.report(spec, id))
      const id = randomUUID(),
        code = random(),
        now = this.now(),
        expires = now + spec.minutes * minute
      this.db
        .prepare(
          'INSERT INTO team_member(id,org,project,name,role,invitation,issued,expires) VALUES(?,?,?,?,?,?,?,?)',
        )
        .run(id, spec.org, spec.project, spec.name, spec.role, hash('team-invite', code), now, expires)
      for (const r of entries) {
        this.db.prepare('INSERT INTO team_share VALUES(?,?,?)').run(id, r.id, r.version)
        this.audit(spec, id, 'Owner shared report', r.id)
      }
      this.audit(spec, id, 'Owner invited ' + spec.role)
      return { id, code, expires }
    })
  }
  join(code: unknown) {
    if (!token.safeParse(code).success) throw denied()
    return this.ledger.atomic(() => {
      const now = this.now()
      const row = this.db
        .prepare('SELECT id,org,project FROM team_member WHERE invitation=? AND expires>? AND revoked IS NULL')
        .get(hash('team-invite', String(code)), now)
      if (!row) throw denied()
      this.company(String(row.org))
      const key = random()
      this.db
        .prepare('UPDATE team_member SET invitation=NULL,session=?,lastSeen=? WHERE id=?')
        .run(hash('team-session', key), now, row.id)
      this.audit({ org: String(row.org), project: String(row.project) }, String(row.id), 'Invitation redeemed')
      return { session: key }
    })
  }
  private member(key: string, touch = true): Member {
    if (!token.safeParse(key).success) throw denied()
    const now = this.now()
    const row = this.db
      .prepare(
        'SELECT id,org,project,name,role,expires,lastSeen FROM team_member WHERE session=? AND expires>? AND lastSeen>? AND revoked IS NULL',
      )
      .get(hash('team-session', key), now, now - 15 * minute)
    if (!row) throw denied()
    this.company(String(row.org))
    if (touch) this.db.prepare('UPDATE team_member SET lastSeen=? WHERE id=?').run(now, row.id)
    return row as Member
  }
  check(key: string) {
    return { active: true, reports: this.visible(this.member(key, false)).map((r) => r.id) }
  }
  private thread(s: Scope, r: Report) {
    return this.db
      .prepare(
        'SELECT name,role,decision,body,at FROM team_note WHERE org=? AND project=? AND report=? AND version=? ORDER BY id DESC LIMIT 50',
      )
      .all(s.org, s.project, r.id, r.version)
      .reverse()
  }
  private visible(m: Member) {
    return this.db
      .prepare('SELECT report,version FROM team_share WHERE member=?')
      .all(m.id)
      .flatMap(({ report, version }) => {
        try {
          const visible = this.report(m, String(report))
          if (visible.version !== version) return []
          return [visible]
        } catch (e) {
          if (e instanceof TeamError) return []
          throw e
        }
      })
  }
  read(key: string) {
    return this.ledger.atomic(() => {
      const m = this.member(key)
      const reports = this.visible(m).map((r) => {
        this.audit(m, m.id, 'Viewed report', r.id)
        return {
          id: r.id,
          title: r.title,
          text: r.text,
          author: r.author,
          updated: r.updated,
          notes: this.thread(m, r),
        }
      })
      return { name: m.name, role: m.role, expires: m.expires, reports }
    })
  }
  private append(
    s: Scope,
    actor: string,
    name: string,
    kind: string,
    report: Report,
    entry: z.infer<typeof noteSchema>,
  ) {
    const old = this.db
      .prepare('SELECT org,project,report,version,decision,body FROM team_note WHERE actor=? AND request=?')
      .get(actor, entry.request)
    if (old) {
      if (
        old.org !== s.org ||
        old.project !== s.project ||
        old.report !== report.id ||
        old.version !== report.version ||
        old.body !== entry.body ||
        old.decision !== entry.decision
      )
        throw new TeamError(409, 'Request changed. Refresh and try again.')
      return { saved: true }
    }
    if (
      Number(
        this.db
          .prepare('SELECT count(*) AS n FROM team_note WHERE actor=? AND at>?')
          .get(actor, this.now() - minute)?.n,
      ) >= 12
    )
      throw new TeamError(429, 'Wait a minute before adding more notes.')
    this.db
      .prepare(
        'INSERT INTO team_note(org,project,report,version,actor,name,role,decision,body,request,at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      )
      .run(
        s.org,
        s.project,
        report.id,
        report.version,
        actor,
        name,
        kind,
        entry.decision,
        entry.body,
        entry.request,
        this.now(),
      )
    this.audit(s, actor, 'Posted ' + entry.decision, report.id)
    return { saved: true }
  }
  comment(key: string, input: unknown) {
    const entry = noteSchema.parse(input)
    return this.ledger.atomic(() => {
      const m = this.member(key)
      if (m.role !== 'reviewer') throw unavailable()
      const grant = this.db
        .prepare('SELECT version FROM team_share WHERE member=? AND report=?')
        .get(m.id, entry.report)
      if (!grant) throw unavailable()
      const report = this.report(m, entry.report)
      if (report.version !== grant.version) throw unavailable()
      return this.append(m, m.id, m.name, m.role, report, entry)
    })
  }
  ownerNote(input: unknown, report: string, body: string) {
    const s = scope.parse(input)
    const entry = noteSchema.parse({ report, body, decision: 'comment', request: randomUUID() })
    return this.ledger.atomic(() => this.append(s, 'owner', 'Owner', 'owner', this.report(s, report), entry))
  }
  history(input: unknown) {
    const s = scope.parse(input)
    return {
      members: this.db
        .prepare(
          'SELECT id,name,role,issued,expires,lastSeen,revoked FROM team_member WHERE org=? AND project=? ORDER BY issued DESC LIMIT 200',
        )
        .all(s.org, s.project),
      notes: this.db
        .prepare(
          'SELECT actor,name,role,decision,body,report,at FROM team_note WHERE org=? AND project=? ORDER BY id DESC LIMIT 200',
        )
        .all(s.org, s.project),
      audit: this.db
        .prepare(
          'SELECT member,action,report,at FROM team_audit WHERE org=? AND project=? ORDER BY id DESC LIMIT 200',
        )
        .all(s.org, s.project),
    }
  }
  revoke(input: unknown, member: string) {
    const s = scope.parse(input)
    return this.ledger.atomic(() => {
      const row = this.db
        .prepare(
          'UPDATE team_member SET revoked=?,invitation=NULL,session=NULL WHERE org=? AND project=? AND id=? AND revoked IS NULL',
        )
        .run(this.now(), s.org, s.project, z.uuid().parse(member))
      if (!row.changes) throw unavailable()
      this.audit(s, member, 'Owner revoked access')
      return { revoked: true }
    })
  }
  logout(key: string) {
    return this.ledger.atomic(() => {
      if (!token.safeParse(key).success) throw denied()
      const m = this.db
        .prepare('UPDATE team_member SET session=NULL WHERE session=? RETURNING id,org,project')
        .get(hash('team-session', key))
      if (!m) throw denied()
      this.audit({ org: String(m.org), project: String(m.project) }, String(m.id), 'Signed out')
      return { active: false }
    })
  }
}
