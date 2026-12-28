import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import type { Assignment } from '../index'
import type { OptimizationReport, PromptVersion } from '../../../src/optimization-types'
import { evaluate, type Trial } from './evaluate'
import {
  benchmarkVersion,
  catalogVersion,
  deficiencies,
  describe,
  guided,
  refine,
  validStrategy,
  type Compiled,
  type Counts,
  type ProposalAdapter,
} from './strategy'
export { optimizationCandidate } from './strategy'
export { evaluate } from './evaluate'

const label = z
  .string()
  .trim()
  .regex(/^[\w.-][\w .:/-]{0,119}$/)
const scope = z.strictObject({ provider: label, model: label })
const ownerRequest = z.union([
  z.strictObject({ action: z.literal('optimization'), operation: z.literal('list').optional() }),
  z.strictObject({ action: z.literal('optimization'), operation: z.enum(['activate', 'rollback']), id: z.uuid() }),
  scope.extend({ action: z.literal('optimization'), operation: z.literal('propose') }),
])
const family = 'structured-reports'
// A newly introduced compiler line must never become editable by accident.
// Limit deployed pruning to optional report hints exercised by this suite.
const optionalHints = new Set([
  'Verify — Trace every headline number to the underlying report.',
  'Verify — Inspect exported pages, labels, references and accessibility at actual reading size.',
])
type Row = {
  id: string
  org: string
  provider: string
  model: string
  status: PromptVersion['status']
  parent: string | null
  version: number
  strategy: string
  benchmark: string
  created: number
  count: number
  trial: string | null
  catalog: string
}
type Target = z.infer<typeof scope>

function inspect(row: Row) {
  const strategy = JSON.parse(row.strategy)
  if (!validStrategy(strategy) || row.catalog !== catalogVersion || row.benchmark !== benchmarkVersion)
    throw Error('Unrecognized optimization version. Use the standard compiler.')
  const result = row.trial ? evaluate(JSON.parse(row.trial)) : undefined
  return { strategy, result }
}
function project(row: Row): PromptVersion {
  const { strategy, result } = inspect(row)
  return {
    id: row.id,
    family,
    version: '1.' + row.version,
    modelFamily: row.model,
    provider: row.provider,
    taskCategory: 'JSON reports',
    created: row.created,
    benchmarkVersion: row.benchmark,
    ...describe(strategy),
    parentVersion: row.parent ?? undefined,
    changeReason: row.count + ' different reports flagged ' + strategy.issue + ' issues.',
    evaluationResults: result?.evaluationResults ?? [],
    status: row.status,
    note: result?.evaluationResults.flatMap((r) => r.reasons)[0],
  }
}

export class PromptOptimizer {
  constructor(readonly db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS prompt_versions(
        id TEXT PRIMARY KEY,org TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,
        version INTEGER NOT NULL,parent TEXT REFERENCES prompt_versions(id),created INTEGER NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('candidate','testing','approved','active','rejected','retired')),
        strategy TEXT NOT NULL CHECK(json_valid(strategy)),catalog TEXT NOT NULL,benchmark TEXT NOT NULL,
        count INTEGER NOT NULL CHECK(count>=2),trial TEXT CHECK(trial IS NULL OR json_valid(trial)),
        UNIQUE(org,provider,model,version)
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS active_prompt ON prompt_versions(org,provider,model) WHERE status='active';
      CREATE TRIGGER IF NOT EXISTS protect_prompt BEFORE UPDATE OF id,org,provider,model,version,parent,created,strategy,catalog,benchmark,count ON prompt_versions
        BEGIN SELECT RAISE(ABORT,'Prompt versions are immutable'); END;
      CREATE TRIGGER IF NOT EXISTS protect_trial BEFORE UPDATE OF trial ON prompt_versions WHEN OLD.trial IS NOT NULL
        BEGIN SELECT RAISE(ABORT,'Completed evaluations are immutable'); END;
    `)
  }
  private atomic<T>(fn: () => T): T {
    if (this.db.isTransaction) return fn()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      this.db.exec('COMMIT')
      return value
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
  private row(org: string, id: string): Row {
    const row = this.db.prepare('SELECT * FROM prompt_versions WHERE org=? AND id=?').get(org, id)
    if (!row) throw Error('No matching version in this company.')
    return row as Row
  }
  private active(org: string, target: Target) {
    return this.db
      .prepare("SELECT * FROM prompt_versions WHERE org=? AND provider=? AND model=? AND status='active'")
      .get(org, target.provider, target.model) as Row | undefined
  }
  private observations(org: string): Counts {
    if (!this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='assessment' AND type='table'").get()) return []
    // One vote per assignment. Fetch findings only; never copy report outputs
    // or company details into an experiment, an adapter, or a model call.
    const rows = this.db
      .prepare(
        `
      SELECT a.task,json_extract(v.data,'$.evaluation.issues') AS issues
      FROM assignment a JOIN assessment v ON v.task=a.task
      WHERE a.org=? AND coalesce(json_extract(a.data,'$.structured'),json_extract(a.data,'$.objective') LIKE '%json%')=1
      ORDER BY a.rowid DESC,v.attempt ASC LIMIT 500
    `,
      )
      .all(org)
    const seen = new Map<string, string[]>()
    for (const r of rows) {
      const issues = JSON.parse(String(r.issues))
      if (Array.isArray(issues) && !seen.has(String(r.task)))
        seen.set(
          String(r.task),
          issues.filter((x) => typeof x === 'string'),
        )
    }
    return deficiencies([...seen.values()])
  }
  report(org: string): OptimizationReport {
    const rows = this.db
      .prepare("SELECT * FROM prompt_versions WHERE org=? ORDER BY status='active' DESC,rowid DESC LIMIT 100")
      .all(org) as Row[]
    return { versions: rows.map(project), deficiencies: this.observations(org) }
  }
  request(org: string, input: unknown): OptimizationReport {
    const req = ownerRequest.parse(input)
    if (req.operation === 'propose')
      this.propose(org, { provider: req.provider, model: req.model }, this.observations(org))
    else if (req.operation === 'activate' || req.operation === 'rollback')
      this.switchVersion(org, req.id, req.operation)
    return this.report(org)
  }
  propose(org: string, target: Target, observations: Counts, adapter: ProposalAdapter = guided): PromptVersion[] {
    const route = scope.parse(target)
    return this.atomic(() => {
      const parent = this.active(org, route)?.id ?? null
      const plans = adapter.propose(structuredClone(observations), route.model)
      if (!plans.length) throw Error('Two different JSON reports with the same issue are required.')
      if (plans.length > 4) throw Error('Too many candidates.')
      return plans.map((s) => {
        if (!validStrategy(s)) throw Error('Only catalog strategies are permitted.')
        const count = observations.find((x) => x.issue === s.issue)?.count
        if (!count || !Number.isSafeInteger(count) || count < 2) throw Error('Missing recurring issue.')
        const key = JSON.stringify({ issue: s.issue, style: s.style })
        const prior = this.db
          .prepare(
            'SELECT * FROM prompt_versions WHERE org=? AND provider=? AND model=? AND strategy=? AND parent IS ? AND catalog=? AND benchmark=?',
          )
          .get(org, route.provider, route.model, key, parent, catalogVersion, benchmarkVersion) as Row | undefined
        if (prior) return project(prior)
        const n = Number(
          this.db
            .prepare('SELECT count(*) AS n FROM prompt_versions WHERE org=? AND provider=? AND model=?')
            .get(org, route.provider, route.model)?.n,
        )
        const id = randomUUID()
        this.db
          .prepare("INSERT INTO prompt_versions VALUES(?,?,?,?,?,?,?,'candidate',?,?,?,?,NULL)")
          .run(
            id,
            org,
            route.provider,
            route.model,
            n + 1,
            parent,
            Date.now(),
            key,
            catalogVersion,
            benchmarkVersion,
            count,
          )
        return project(this.row(org, id))
      })
    })
  }
  // Evaluator-only interfaces. Never dispatch these via the owner RPC.
  begin(org: string, id: string) {
    return this.atomic(() => {
      const row = this.row(org, id)
      if (row.trial || !['candidate', 'testing'].includes(row.status))
        throw Error('Use a new benchmark for a fresh trial.')
      if ((this.active(org, row)?.id ?? null) !== row.parent) throw Error('Baseline changed.')
      const { strategy } = inspect(row)
      this.set(org, id, 'testing')
      return strategy
    })
  }
  complete(org: string, id: string, trial: Trial) {
    return this.atomic(() => {
      const row = this.row(org, id)
      if (row.status !== 'testing' || row.trial) throw Error('No open trial.')
      if ((this.active(org, row)?.id ?? null) !== row.parent) throw Error('Baseline changed.')
      const { status } = evaluate(trial)
      this.db
        .prepare('UPDATE prompt_versions SET trial=?,status=? WHERE org=? AND id=?')
        .run(JSON.stringify(trial), status, org, id)
      return project(this.row(org, id))
    })
  }
  private set(org: string, id: string, status: PromptVersion['status']) {
    this.db.prepare('UPDATE prompt_versions SET status=? WHERE org=? AND id=?').run(status, org, id)
  }
  private switchVersion(org: string, id: string, op: 'activate' | 'rollback') {
    this.atomic(() => {
      const row = this.row(org, id)
      if (op === 'activate') {
        if (row.status !== 'approved' || inspect(row).result?.status !== 'approved')
          throw Error('Only verified versions can be activated.')
        const prior = this.active(org, row)
        if ((prior?.id ?? null) !== row.parent)
          throw Error('This version was tested against a different baseline.')
        if (prior) this.set(org, prior.id, 'retired')
        this.set(org, id, 'active')
      } else {
        if (row.status !== 'active') throw Error('Only the current version can be rolled back.')
        if (row.parent) {
          const prior = this.row(org, row.parent)
          if (
            prior.model !== row.model ||
            prior.provider !== row.provider ||
            prior.status !== 'retired' ||
            inspect(prior).result?.status !== 'approved'
          )
            throw Error('Cannot verify previous version.')
        }
        this.set(org, id, 'retired')
        if (row.parent) this.set(org, row.parent, 'active')
      }
    })
  }
  apply(org: string, a: Assignment): Compiled {
    // Do not generalize a JSON reporting trial to other tasks, high-stakes
    // assignments, exact edits, differently configured models or other tenants.
    if (
      a.domain !== 'documents' ||
      a.site ||
      a.risk === 'high' ||
      !a.provider ||
      !a.model ||
      !a.structuredReport ||
      !/\bjson\b/i.test(a.objective)
    )
      return a
    const row = this.active(org, { provider: a.provider, model: a.model })
    if (!row) return a
    try {
      const { strategy, result } = inspect(row)
      if (result?.status !== 'approved') return a
      const updated = refine(a, strategy, row.id)
      const preserved = new Set(updated.prompt.split('\n'))
      if (a.prompt.split('\n').some((line) => !preserved.has(line) && !optionalHints.has(line))) return a
      return updated
    } catch {
      return a
    }
  }
}
