import { createHash, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { IntelligenceResult, MemoryInput, MemoryRecord } from '../../src/intelligence-types'
import type { Employee } from '../../src/model'
import type { ExecutionOrg, LiveJob } from '../runtime/types'
import { MemorySearch } from './search'
import { browserUrl } from '../runtime/browserReader'
import {
  activeEmployee,
  indexTerms,
  markConflicts,
  noContext,
  permitted,
  queryTerms,
  rank,
  terms,
  topic,
  topics,
  type MemoryContext,
} from './memoryRetrieval'
import {
  inputSchema,
  parseRequest,
  project,
  savedSchema,
  validateApproval,
  validateUpdate,
  type Stored,
} from './memorySchema'

const migration = `
  CREATE TABLE IF NOT EXISTS intelligence_memory_schema (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1), version INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE intelligence_memory (
    org TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,updated INTEGER NOT NULL,
    state TEXT NOT NULL,scope TEXT NOT NULL,target TEXT,expires INTEGER,
    data TEXT NOT NULL CHECK(json_valid(data)), PRIMARY KEY(org,id)
  ) STRICT;
  CREATE TABLE intelligence_memory_history (
    org TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,operation TEXT NOT NULL,
    data TEXT NOT NULL CHECK(json_valid(data)),PRIMARY KEY(org,id,version),
    FOREIGN KEY(org,id) REFERENCES intelligence_memory(org,id) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE intelligence_memory_index (
    org TEXT NOT NULL,term TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(org,term,id),
    FOREIGN KEY(org,id) REFERENCES intelligence_memory(org,id) ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX intelligence_memory_by_record ON intelligence_memory_index(org,id);
  -- A retry must not recreate an owner's deleted proposal. No text is retained here.
  CREATE TABLE intelligence_memory_seen (
    org TEXT NOT NULL,job TEXT NOT NULL,author TEXT NOT NULL,PRIMARY KEY(org,job,author)
  ) STRICT;
  INSERT INTO intelligence_memory_schema VALUES(1,1);`

function decode(row: Record<string, unknown> | undefined): Stored | undefined {
  if (!row) return
  const parsed = savedSchema.safeParse(JSON.parse(String(row.data)))
  if (parsed.success && parsed.data.id === row.id && parsed.data.version === row.version) return parsed.data
}
function live(org: ExecutionOrg) {
  return org.settings.execution === 'hermes' && !('demo' in org && org.demo)
}

export class IntelligenceMemory {
  private readonly search: MemorySearch
  constructor(private readonly db: DatabaseSync) {
    this.search = this.atomic(() => {
      const exists = db
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='intelligence_memory_schema'")
        .get()
      if (!exists) db.exec(migration)
      const version = db.prepare('SELECT version FROM intelligence_memory_schema WHERE singleton=1').get()?.version
      if (version !== 1 && version !== 2)
        throw Error('Unsupported intelligence memory schema. Update the execution service.')
      if (version === 1) {
        db.exec('DELETE FROM intelligence_memory_index')
        const add = db.prepare('INSERT INTO intelligence_memory_index VALUES(?,?,?)')
        for (const item of db
          .prepare("SELECT org,id,version,data FROM intelligence_memory WHERE state='approved'")
          .all()) {
          const row = decode(item)
          if (row) for (const term of indexTerms(row)) add.run(item.org, term, row.id)
        }
        db.exec('UPDATE intelligence_memory_schema SET version=2 WHERE singleton=1')
      }
      return new MemorySearch(db)
    })
  }
  private atomic<T>(work: () => T): T {
    this.db.exec('SAVEPOINT intelligence_memory_write')
    try {
      const result = work()
      this.db.exec('RELEASE intelligence_memory_write')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK TO intelligence_memory_write; RELEASE intelligence_memory_write')
      throw error
    }
  }
  private load(org: string, id: string, version?: number) {
    const query =
      version === undefined
        ? 'SELECT id,version,data FROM intelligence_memory WHERE org=? AND id=?'
        : 'SELECT id,version,data FROM intelligence_memory_history WHERE org=? AND id=? AND version=?'
    const row = decode(this.db.prepare(query).get(org, id, ...(version === undefined ? [] : [version])))
    if (!row) throw Error('Learning record or revision unavailable.')
    return row
  }
  private audience(org: ExecutionOrg, input: MemoryInput, now: number) {
    if (
      (input.scope === 'employee' || input.scope === 'department') &&
      !org.employees.some(
        (e) => !e.archived && (input.scope === 'employee' ? e.id : e.department) === input.target,
      )
    )
      throw Error('Choose a current employee or department in this company.')
    if (input.experimentId) {
      const related = project(this.load(org.id, input.experimentId), now)
      if (
        related.kind !== 'experiment' ||
        related.status !== 'approved' ||
        input.kind === 'experiment' ||
        (related.scope !== 'company' && (related.scope !== input.scope || related.target !== input.target))
      )
        throw Error('Link an approved experiment available within this scope.')
    }
  }
  private append(org: string, row: Stored, operation: string) {
    if (!savedSchema.safeParse(row).success) throw Error('Invalid learning record.')
    if (
      row.version === 1 &&
      Number(this.db.prepare('SELECT count(*) AS n FROM intelligence_memory WHERE org=?').get(org)!.n) >= 512
    )
      throw Error('Review and remove obsolete learning records before adding more.')
    const body = JSON.stringify(row)
    const changed = this.db
      .prepare(
        `INSERT INTO intelligence_memory VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(org,id) DO UPDATE SET version=excluded.version,updated=excluded.updated,state=excluded.state,
      scope=excluded.scope,target=excluded.target,expires=excluded.expires,data=excluded.data
      WHERE intelligence_memory.version=excluded.version-1`,
      )
      .run(
        org,
        row.id,
        row.version,
        row.updated,
        row.status,
        row.scope,
        row.target ?? null,
        row.expiresAt ?? null,
        body,
      )
    if (!changed.changes) throw Error('Version conflict. Review the latest version before continuing.')
    this.db
      .prepare('INSERT INTO intelligence_memory_history VALUES(?,?,?,?,?)')
      .run(org, row.id, row.version, operation, body)
    this.db.prepare('DELETE FROM intelligence_memory_index WHERE org=? AND id=?').run(org, row.id)
    this.search.set(org, row.id, row.status === 'approved' ? row : undefined)
    if (row.status === 'approved') {
      const index = this.db.prepare('INSERT INTO intelligence_memory_index VALUES(?,?,?)')
      for (const term of indexTerms(row)) index.run(org, term, row.id)
    }
  }
  private list(org: ExecutionOrg, now: number) {
    const records = this.db
      .prepare('SELECT id,version,data FROM intelligence_memory WHERE org=? ORDER BY updated DESC,rowid DESC')
      .all(org.id)
      .flatMap((item) => {
        const row = decode(item)
        return row ? [project(row, now)] : []
      })
    markConflicts(org, records)
    return records
  }

  // Called only from the authenticated owner service, never from a tool proposal.
  request(org: ExecutionOrg, raw: unknown): IntelligenceResult {
    if (!live(org)) throw Error('Select a live company to manage intelligence.')
    const q = parseRequest(raw)
    return this.atomic(() => {
      const now = Date.now()
      let id: string | undefined, history: MemoryRecord[] | undefined
      if (q.action !== 'list') {
        const old = q.id ? this.load(org.id, q.id) : undefined
        id = old?.id ?? randomUUID()
        if (q.action === 'history') {
          history = this.db
            .prepare(
              'SELECT id,version,data FROM intelligence_memory_history WHERE org=? AND id=? ORDER BY version DESC LIMIT 256',
            )
            .all(org.id, id)
            .flatMap((item) => {
              const version = decode(item)
              return version ? [project(version, version.updated)] : []
            })
        } else {
          if (old?.version !== q.expectedVersion)
            throw Error('Version conflict. Review the latest version before continuing.')
          const metadata = { id, version: (old?.version ?? 0) + 1, created: old?.created ?? now, updated: now }
          if (q.action === 'save') {
            this.audience(org, q.input, now)
            validateUpdate(q.input, old, now)
            this.append(
              org.id,
              { ...q.input, ...metadata, status: 'pending', author: 'owner', originJobId: old?.originJobId },
              'save',
            )
          } else if (q.action === 'delete') {
            this.search.set(org.id, id)
            this.db.prepare('DELETE FROM intelligence_memory WHERE org=? AND id=?').run(org.id, id)
          } else if (q.action === 'rollback') {
            const prior = this.load(org.id, id, q.version)
            if (prior.version >= old!.version) throw Error('Choose a previous revision.')
            this.audience(org, prior, now)
            this.append(org.id, { ...prior, ...metadata, status: 'pending' }, 'rollback ' + prior.version)
          } else {
            if (q.action === 'approve') {
              this.audience(org, old!, now)
              validateApproval(old!, now)
            }
            this.append(
              org.id,
              { ...old!, ...metadata, status: q.action === 'approve' ? 'approved' : 'revoked' },
              q.action,
            )
          }
        }
      }
      const records = this.list(org, now)
      return { records, record: records.find((r) => r.id === id), history }
    })
  }

  // A small persisted inverted index works with SQLite builds without FTS.
  // No hydrated grants or plaintext prompts survive between calls.
  retrieve(org: ExecutionOrg, employee: Employee, text: string, conversationId?: string): MemoryContext {
    const current = activeEmployee(org, employee)
    if (!current) return noContext()
    const query = queryTerms(text)
    if (!query.length) return noContext()
    const now = Date.now()
    const search = (keys: string[]) =>
      this.db
        .prepare(
          `SELECT m.id,m.version,m.data FROM intelligence_memory_index i
      JOIN intelligence_memory m ON m.org=i.org AND m.id=i.id
      WHERE i.org=? AND i.term IN (${keys.map(() => '?').join(',')}) AND m.state='approved'
      AND (m.expires IS NULL OR m.expires>?) AND
        (m.scope='company' OR (m.scope='employee' AND m.target=?) OR
         (m.scope='department' AND m.target=?) OR (m.scope='conversation' AND m.target=?))
      GROUP BY m.id ORDER BY COUNT(*) DESC,m.updated DESC,m.id LIMIT 96`,
        )
        .all(org.id, ...keys, now, current.id, current.department ?? null, conversationId ?? null)
    const matches = search(query)
    const fullText = this.search.find(org.id, query)
    if (fullText.size) {
      const known = new Set(matches.map((r) => r.id))
      const found = this.db
        .prepare(
          "SELECT id,version,data FROM intelligence_memory WHERE org=? AND state='approved' AND (expires IS NULL OR expires>?) AND id IN (SELECT value FROM json_each(?))",
        )
        .all(org.id, now, JSON.stringify([...fullText.keys()]))
      for (const item of found) if (!known.has(item.id)) matches.push(item)
    }
    // A question may name a single source or number. Check competing accounts
    // of its subject even when they use none of the exact query terms.
    const ids = new Set(matches.map((match) => match.id))
    const subjects = new Set(
      matches.flatMap((match) => {
        const row = decode(match)
        return row && permitted(project(row, now), current, conversationId) ? [topic(row)] : []
      }),
    )
    if (subjects.size) for (const match of search([...subjects])) if (!ids.has(match.id)) matches.push(match)

    const visible = matches.flatMap((item) => {
      const stored = decode(item)
      if (!stored) return []
      const row = project(stored, now)
      if (!permitted(row, current, conversationId)) return []
      if (row.experimentId) {
        const related = decode(
          this.db
            .prepare('SELECT id,version,data FROM intelligence_memory WHERE org=? AND id=?')
            .get(org.id, row.experimentId),
        )
        if (!related || !permitted(project(related, now), current, conversationId)) return []
      }
      return [row]
    })
    return rank(org, current, visible, new Set(query), fullText, now)
  }

  private canLearn(org: ExecutionOrg, employee: Employee, job: LiveJob) {
    return (
      org.settings.intelligenceLearning !== false &&
      job.orgId === org.id &&
      job.employeeId === employee.id &&
      !['cancelled', 'failed'].includes(job.status) &&
      activeEmployee(org, employee)
    )
  }
  private propose(
    org: ExecutionOrg,
    job: LiveJob,
    author: 'feedback' | 'research' | 'planning',
    input: MemoryInput,
  ): MemoryRecord | undefined {
    const parsed = inputSchema.safeParse(input)
    if (!parsed.success) return
    return this.atomic(() => {
      // A single assignment can receive several independent owner corrections.
      const event = createHash('sha256')
        .update(JSON.stringify([job.id, input.source, input.text]))
        .digest('hex')
      const accepted = this.db
        .prepare('INSERT OR IGNORE INTO intelligence_memory_seen VALUES(?,?,?)')
        .run(org.id, event, author)
      if (!accepted.changes) return
      // Coalesce repeated suggestions without bumping confidence or reopening a rejection.
      if (
        this.db
          .prepare(
            `SELECT 1 FROM intelligence_memory WHERE org=? AND scope=? AND target IS ?
        AND json_extract(data,'$.text')=? AND json_extract(data,'$.kind')=? AND json_extract(data,'$.source')=?`,
          )
          .get(org.id, input.scope, input.target ?? null, input.text, input.kind, input.source ?? null)
      )
        return
      const now = Date.now()
      const row: Stored = {
        ...parsed.data,
        id: randomUUID(),
        version: 1,
        status: 'pending',
        author,
        originJobId: job.id,
        created: now,
        updated: now,
      }
      this.append(org.id, row, 'propose')
      return project(row, now)
    })
  }

  // A plan proposes a question for the owner. Model prose, retrieved records and
  // source claims never become the basis for a new company fact here.
  proposeAssumption(org: ExecutionOrg, employee: Employee, job: LiveJob, decision: string | undefined) {
    if (
      !this.canLearn(org, employee, job) ||
      job.status !== 'completed' ||
      job.source !== 'owner' ||
      !job.conversationId ||
      job.depends ||
      job.desktop ||
      job.text.length > 500
    )
      return
    const topic = job.text.replace(/\s+/g, ' ').trim()
    const hypothesis =
      decision === 'market'
        ? 'Both sides will keep transacting through the service after an introduction. Measure repeat trades and the fee left after support and disputes before building checkout.'
        : decision === 'replacement'
          ? 'A buyer will adopt a single workflow before a full switch. Test an authorized export and rollback alongside the incumbent before funding a migration.'
          : decision === 'supply'
            ? 'A recurring order can cover freight, returns and support. Validate the exact item, supplier terms and delivery deadline against a recent requisition before stocking it.'
            : 'A buyer will commit to a paid trial of the proposed offer. Identify who controls the budget and ask for a dated decision. Record declines separately from product failures.'
    return this.propose(org, job, 'planning', {
      kind: 'assumption',
      scope: 'conversation',
      target: job.conversationId,
      category: 'strategy',
      source: 'Planning question from owner request',
      title: 'Test before investing · ' + topic.slice(0, 95),
      text: 'Unverified assumption for “' + topic + '” — ' + hypothesis,
      impact:
        'A working demonstration alone does not justify expansion. Review commitments, collected revenue and contribution separately.',
    })
  }

  observe(org: ExecutionOrg, employee: Employee, job: LiveJob) {
    if (job.source !== 'owner' || !this.canLearn(org, employee, job)) return
    const text = job.text.trim()
    if (!text || text.length > 2000) return
    const decision =
      /\b(?:i|we)(?: have|'ve)? (?:decided|choose|accept the risk|understand|hear you|know the risks?)\b/i.test(
        text,
      ) && /\b(?:decided|choose|proceed|continue|go ahead|still|but (?:i|we))\b/i.test(text)
    const preference =
      /\b(?:i|we) (?:prefer|dislike|hate|don't like|don’t like|do not like|would rather|always want|never want)\b|\b(?:stop (?:using|adding|including|doing)|from now on|please avoid|never use|always use)\b/i.test(
        text,
      )
    const correction = /^(?:please )?(?:correct|change) (.{1,450}?) to (.{1,450}?) because (.{1,500})$/i.exec(text)
    if (!decision && !preference && !correction) return
    const area = topics(text)[0]
    return this.propose(org, job, 'feedback', {
      kind: correction ? 'correction' : decision ? 'decision' : 'preference',
      title: (correction ? 'Correction' : decision ? 'Owner decision' : 'Preference') + ' · ' + text.slice(0, 70),
      category: decision
        ? 'strategy'
        : area === 'economics'
          ? 'economics'
          : area === 'brand'
            ? 'brand'
            : 'preferences',
      correction: correction
        ? { original: correction[1], corrected: correction[2], reason: correction[3] }
        : undefined,
      text,
      source: 'Owner feedback',
      scope: job.conversationId ? 'conversation' : 'employee',
      target: job.conversationId || employee.id,
    })
  }

  capture(org: ExecutionOrg, employee: Employee, job: LiveJob, source: { url: string; text: string }) {
    const current = this.canLearn(org, employee, job)
    if (!current || current.permissions?.browse === false) return
    let url: URL
    try {
      url = browserUrl(source.url, undefined, true)
    } catch {
      return
    }
    const query = new Set(terms(job.text))
    const candidates = source.text
      .slice(0, 12000)
      .split(/\n+|(?<=[.!?])\s+/)
      .map((line) => line.trim())
      .filter((t) => t.length > 25)
      .map((line) => ({ line, score: terms(line).filter((t) => query.has(t)).length }))
      .sort((a, b) => b.score - a.score)
    const found = candidates[0]
    if (!found?.score) return
    const excerpt = found.line.split(/\s+/).slice(0, 24).join(' ').slice(0, 230)
    return this.propose(org, job, 'research', {
      kind: 'observation',
      title: 'Research · ' + url.hostname.slice(0, 120),
      text: excerpt,
      source: url.href,
      scope: 'employee',
      target: current.id,
      evidence: {
        summary: excerpt,
        url: url.href,
        retrievedAt: Date.now(),
        strength: 'weak',
        limitations:
          'Excerpt from one authorized page. Check the source, date, methods and context before relying on it.',
      },
    })
  }
}
