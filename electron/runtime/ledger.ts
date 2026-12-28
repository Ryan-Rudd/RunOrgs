import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { EventRow, ExecutionOrg, LiveJob, Review, Schedule, Snapshot } from './types'
import { transaction } from '../migrations'

export class Ledger {
  readonly db: DatabaseSync
  readonly session = randomUUID()
  constructor(file: string) {
    this.db = new DatabaseSync(file)
    const db = this.db
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON')
    const version = Number(db.prepare('pragma user_version').get()?.user_version)
    if (version > 1) throw Error('Execution database requires a newer service.')
    if (!version)
      transaction(db, () =>
        db.exec(`
 CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
 CREATE TABLE company(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
 CREATE TABLE identity(org TEXT NOT NULL REFERENCES company(id), employee TEXT NOT NULL, active INTEGER NOT NULL, PRIMARY KEY(org,employee)) STRICT;
 CREATE TABLE session(org TEXT NOT NULL,employee TEXT NOT NULL,conversation TEXT NOT NULL,handle TEXT NOT NULL, PRIMARY KEY(org,employee,conversation), FOREIGN KEY(org,employee) REFERENCES identity(org,employee)) STRICT;
 CREATE TABLE job(id TEXT PRIMARY KEY,org TEXT NOT NULL,employee TEXT NOT NULL,conversation TEXT NOT NULL, state TEXT NOT NULL, due INTEGER NOT NULL, priority INTEGER NOT NULL,created INTEGER NOT NULL, parent TEXT REFERENCES job(id),dependency TEXT REFERENCES job(id),data TEXT NOT NULL CHECK(json_valid(data)), FOREIGN KEY(org,employee) REFERENCES identity(org,employee)) STRICT;
 CREATE INDEX ready_job ON job(state,due,priority);
 CREATE TABLE attempt(id TEXT PRIMARY KEY, task TEXT NOT NULL REFERENCES job(id),owner TEXT NOT NULL,expires INTEGER NOT NULL,started INTEGER NOT NULL,ended INTEGER,outcome TEXT,usage INTEGER) STRICT;
 CREATE TABLE event(seq INTEGER PRIMARY KEY AUTOINCREMENT,org TEXT NOT NULL REFERENCES company(id),task TEXT REFERENCES job(id),data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
 CREATE TABLE review(id TEXT PRIMARY KEY,task TEXT NOT NULL REFERENCES job(id),org TEXT NOT NULL REFERENCES company(id),version TEXT NOT NULL,proposal TEXT NOT NULL,policy TEXT NOT NULL,record TEXT NOT NULL,state TEXT NOT NULL,expires INTEGER NOT NULL) STRICT;
 CREATE TRIGGER immutable_snapshot BEFORE UPDATE OF task,org,version,proposal,policy,record,expires ON review BEGIN SELECT RAISE(ABORT,'Approval snapshots are immutable'); END;
 CREATE TABLE schedule(id TEXT PRIMARY KEY,org TEXT NOT NULL,employee TEXT NOT NULL,due INTEGER NOT NULL,data TEXT NOT NULL,FOREIGN KEY(org,employee) REFERENCES identity(org,employee)) STRICT;
 PRAGMA user_version=1;`),
      )
  }
  atomic<T>(work: () => T): T {
    if (this.db.isTransaction) return work()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  get<T>(key: string, def: T): T {
    const row = this.db.prepare('SELECT value FROM metadata where key=?').get(key)
    return row ? JSON.parse(String(row.value)) : def
  }
  set(key: string, value: unknown) {
    this.db.prepare('INSERT OR REPLACE INTO metadata VALUES(?,?)').run(key, JSON.stringify(value))
  }
  organizations(): ExecutionOrg[] {
    return this.db
      .prepare('SELECT data FROM company')
      .all()
      .map((r) => JSON.parse(String(r.data)))
  }
  org(id: string): ExecutionOrg {
    const row = this.db.prepare('SELECT data FROM company WHERE id=?').get(id)
    if (!row) throw Error('Company is not registered for execution.')
    return JSON.parse(String(row.data))
  }
  sync(o: ExecutionOrg) {
    this.db
      .prepare('INSERT INTO company VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data')
      .run(o.id, JSON.stringify(o))
    this.db.prepare('UPDATE identity SET active=0 WHERE org=?').run(o.id)
    const stmt = this.db.prepare(
      'INSERT INTO identity VALUES(?,?,?) ON CONFLICT(org,employee) DO UPDATE SET active=excluded.active',
    )
    for (const e of o.employees) stmt.run(o.id, e.id, Number(!e.archived))
  }
  job(id: string, orgId: string): LiveJob {
    const row = this.db.prepare('SELECT data FROM job WHERE id=? AND org=?').get(id, orgId)
    if (!row) throw Error('Task not found in this company.')
    return JSON.parse(String(row.data))
  }
  list(states?: string[]): LiveJob[] {
    return this.db
      .prepare(
        'SELECT data FROM job' +
          (states ? ' WHERE state IN (' + states.map(() => '?').join(',') + ')' : '') +
          ' ORDER BY priority, created, rowid',
      )
      .all(...(states || []))
      .map((r) => JSON.parse(String(r.data)))
  }
  write(j: LiveJob, type: string, detail: string) {
    // A wait belongs only to this dispatch. Never carry it across stops, retries or new attempts.
    if (j.status !== 'queued' && j.status !== 'blocked') delete j.queueReason
    j.updated = Date.now()
    this.db
      .prepare(
        `INSERT INTO job VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,due=excluded.due,data=excluded.data`,
      )
      .run(
        j.id,
        j.orgId,
        j.employeeId,
        j.conversationId,
        j.status,
        j.due,
        j.priority,
        j.created,
        j.parentId || null,
        j.depends || null,
        JSON.stringify(j),
      )
    this.log(j.orgId, type, detail, j)
  }
  log(orgId: string, type: string, detail: string, j?: LiveJob) {
    const row: Omit<EventRow, 'seq'> = {
      id: randomUUID(),
      at: Date.now(),
      version: 1,
      orgId,
      employeeId: j?.employeeId,
      conversationId: j?.conversationId,
      taskId: j?.id,
      type,
      detail: detail.slice(0, 360),
    }
    this.db
      .prepare('INSERT INTO event(org,task,data) VALUES(?,?,?)')
      .run(orgId, j?.id || null, JSON.stringify(row))
  }
  schedules(): Schedule[] {
    return this.db
      .prepare('SELECT data FROM schedule ORDER BY due')
      .all()
      .map((r) => JSON.parse(String(r.data)))
  }
  snapshot(cursor: number, session: string, ids: string[], partial: Map<string, string>): Snapshot {
    const full = session !== this.session
    const events: EventRow[] = this.db
      .prepare('SELECT seq,data FROM event WHERE seq>? ORDER BY seq LIMIT 500')
      .all(full ? 0 : cursor)
      .map((r) => ({ ...JSON.parse(String(r.data)), seq: Number(r.seq) }))
    const tasks = new Set(events.map((e) => e.taskId))
    const jobs = (
      full
        ? this.list()
        : [...new Set([...tasks, ...partial.keys()])].filter(Boolean).flatMap((id) => {
            const row = this.db.prepare('SELECT data FROM job WHERE id=?').get(id!)
            return row ? [JSON.parse(String(row.data)) as LiveJob] : []
          })
    )
      .filter((j) => ids.includes(j.orgId))
      .map((j) => ({ ...j, partial: partial.get(j.id) }))
    const reviews: Review[] = (
      full || events.length ? this.db.prepare('SELECT org,task,record,state FROM review').all() : []
    )
      .filter((r) => ids.includes(String(r.org)) && (full || tasks.has(String(r.task))))
      .map((r) => ({ ...JSON.parse(String(r.record)), status: r.state }))
    return {
      full,
      session: this.session,
      events: events.filter((e) => ids.includes(e.orgId)),
      jobs,
      reviews,
      cursor: events.at(-1)?.seq ?? (full ? 0 : cursor),
    }
  }
  close() {
    this.db.close()
  }
}
