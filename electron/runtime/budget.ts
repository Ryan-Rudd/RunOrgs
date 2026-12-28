import { z } from 'zod'
import { modelEndpoint } from '../discovery'
import type { Connection, LiveJob } from './types'
import type { Ledger } from './ledger'
import { maxCents, policySchema, type BudgetPolicy, type BudgetRule } from '../../src/business/finance/schema'

const key = z.string().trim().min(1).max(200)
const rev = z.int().nonnegative()
const cents = rev.max(maxCents)
const operation = z.discriminatedUnion('action', [
  z.strictObject({ orgId: key, action: z.literal('status'), before: rev.optional() }),
  z.strictObject({ orgId: key, action: z.literal('configure'), revision: rev, policy: policySchema }),
  z.strictObject({ orgId: key, action: z.literal('resume'), taskId: key }),
  z.strictObject({
    orgId: key,
    action: z.literal('reconcile'),
    attemptId: key,
    revision: rev,
    amountCents: cents,
    reference: key,
    reason: z.enum(['invoice', 'refund', 'correction']),
  }),
])
const quoteSchema = z.strictObject({ maxCents: cents, providerRef: key.optional() })
type Bound = z.infer<typeof quoteSchema>
type Report = { usage?: number; actualCents?: number; breakdown?: LiveJob['breakdown'] }
type MeterRoute = Pick<Connection, 'provider' | 'model' | 'endpoint'>
type Measurement = 'unknown' | 'confirmed' | 'reserved' | 'estimated'
type Charge = {
  seq: number
  organizationId: string
  assignmentId: string
  taskId: string
  employeeId: string
  department: string | null
  projectId: string | null
  provider: string
  model: string
  category: string
  attemptId: string
  occurredAt: number
  measurement: Measurement
  amountCents: number | null
  boundCents: number | null
  usage: number | null
  revision: number
  sourceReference: string | null
  currency: 'USD'
}
type Scope = Pick<Charge, 'organizationId' | 'assignmentId' | 'employeeId' | 'department' | 'projectId'>
type Policy = { revision: number; policy: BudgetPolicy }
type Totals = {
  confirmed: number
  estimated: number
  reserved: number
  unknown: number
  unpriced: number
  tokens: number
  missingUsage: number
  unrated: number
  turns: number
}
export type BudgetStatus = ReturnType<BudgetLedger['status']>
export class BudgetBlocked extends Error {}
const columns = {
  employee: 'employeeId',
  company: 'organizationId',
  department: 'department',
  project: 'projectId',
  assignment: 'assignmentId',
} as const

// UTC windows reset at midnight, Monday, or the first day of a calendar month.
export function periodStart(period: BudgetRule['period'], now: number) {
  const d = new Date(now)
  d.setUTCHours(0, 0, 0, 0)
  if (period === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  if (period === 'month') d.setUTCDate(1)
  return ['day', 'week', 'month'].includes(period) ? +d : 0
}
function localModel(r: MeterRoute) {
  if (r.provider !== 'Ollama' || /cloud|remote|@|:\/\//i.test(r.model)) return false
  try {
    return ['127.0.0.1', '[::1]', 'localhost'].includes(new URL(modelEndpoint('Ollama', r.endpoint)).hostname)
  } catch {
    return false
  }
}
const overRoutineBudget =
  'Routine model-turn limit reached. Review the partial results before scheduling more work.'
const cost = "CASE WHEN measurement IN ('unknown','reserved') THEN boundCents ELSE amountCents END"
const safe = (n: unknown) => {
  if (!Number.isSafeInteger(n)) throw Error('Cost total is out of range.')
  return Number(n)
}

// Each provider dispatch has exactly one reservation. Rows are never deleted.
// SQLite's writer lock covers all scoped balance reads and the new reservation.
export class BudgetLedger {
  constructor(private readonly ledger: Ledger) {
    this.db.exec(`
 CREATE TABLE IF NOT EXISTS model_budget(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,organizationId TEXT NOT NULL REFERENCES company(id),taskId TEXT NOT NULL REFERENCES job(id),
 attemptId TEXT NOT NULL UNIQUE,assignmentId TEXT NOT NULL,employeeId TEXT NOT NULL,department TEXT,
 projectId TEXT,provider TEXT NOT NULL,model TEXT NOT NULL,category TEXT NOT NULL,occurredAt INTEGER NOT NULL,
 boundCents INTEGER,amountCents INTEGER,measurement TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,
 usage INTEGER,sourceReference TEXT,currency TEXT NOT NULL DEFAULT 'USD', providerRef TEXT,
 UNIQUE(organizationId,provider,providerRef)) STRICT;
 CREATE INDEX IF NOT EXISTS by_company_cost ON model_budget(organizationId,occurredAt);
 CREATE INDEX IF NOT EXISTS by_assignment_turn ON model_budget(organizationId,assignmentId);
 CREATE TABLE IF NOT EXISTS budget_audit(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,org TEXT NOT NULL REFERENCES company(id),at INTEGER NOT NULL,
 detail TEXT NOT NULL,attempt TEXT,data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
 CREATE INDEX IF NOT EXISTS by_company_audit ON budget_audit(org,seq);
 `)
  }
  private get db() {
    return this.ledger.db
  }
  private config(org: string) {
    return this.ledger.get<Policy>('budget:' + org, {
      revision: 0,
      policy: { strict: false, localCents: 0, rules: [] },
    })
  }
  private audit(org: string, detail: string, attempt?: string, data: unknown = {}) {
    this.db
      .prepare('INSERT INTO budget_audit(org,at,detail,attempt,data) VALUES(?,?,?,?,?)')
      .run(org, Date.now(), detail, attempt ?? null, JSON.stringify(data))
  }
  private usage(org: string, r: BudgetRule, now: number, assignment?: string) {
    if (r.period === 'event') return { used: 0, unpriced: 0 }
    const target = r.scope === 'assignment' ? r.target || assignment : r.target
    // Pending exposure survives a window boundary until a provider report or owner reconciliation.
    const sql = `SELECT COALESCE(SUM(${cost}),0) AS used,COUNT(*)-COUNT(${cost}) AS unpriced FROM model_budget
   WHERE organizationId=? AND (occurredAt>=? OR measurement IN ('reserved','unknown'))${target ? ' AND ' + columns[r.scope] + '=?' : ''}`
    const params = [org, periodStart(r.period, now), ...(target ? [target] : [])]
    // A rule without a target covers each root assignment separately.
    const row = this.db
      .prepare(
        r.scope === 'assignment' && !target
          ? 'SELECT MAX(used) AS used, SUM(unpriced) AS unpriced FROM (' + sql + ' GROUP BY assignmentId)'
          : sql,
      )
      .get(...params)
    return { used: safe(row?.used ?? 0), unpriced: safe(row?.unpriced ?? 0) }
  }
  private scope(j: LiveJob): Scope & { routineTurns?: number } {
    const org = this.ledger.org(j.orgId)
    const employee = org.employees.find((e) => e.id === j.employeeId)
    if (!employee) throw new BudgetBlocked('Unrecognized employee.')
    let root = j
    for (let i = 0; root.parentId; i++) {
      if (i >= 8) throw new BudgetBlocked('Cannot identify the root assignment.')
      root = this.ledger.job(root.parentId, j.orgId)
    }
    return {
      organizationId: j.orgId,
      employeeId: j.employeeId,
      department: employee.department || null,
      projectId: root.projectId || j.projectId || null,
      assignmentId: root.id,
      routineTurns: root.routineTurns,
    }
  }
  // Only a trusted in-process adapter may supply a guaranteed maximum. Owner API accepts no quotes.
  reserve(j: LiveJob, route: MeterRoute, quote?: Bound) {
    const attempt = j.attemptId
    if (!attempt) throw new BudgetBlocked('No dispatch identity. Check this assignment before trying again.')
    const q = quote === undefined ? undefined : quoteSchema.parse(quote)
    const denied = this.ledger.atomic(() => {
      const { policy } = this.config(j.orgId),
        now = Date.now(),
        scope = this.scope(j)
      const local = localModel(route) && !q
      const bound = local ? policy.localCents : (q?.maxCents ?? null)
      const stop = (reason: string) => {
        this.audit(j.orgId, reason, attempt, { taskId: j.id, employeeId: j.employeeId, bound })
        this.ledger.log(j.orgId, 'Budget', reason, j)
        return reason
      }
      if (
        this.db
          .prepare(
            'SELECT 1 FROM model_budget WHERE attemptId=? OR (organizationId=? AND provider=? AND providerRef=?)',
          )
          .get(attempt, j.orgId, route.provider, q?.providerRef ?? null)
      )
        return stop('Duplicate dispatch or provider reference. Check the original charge.')
      // All workers under the same assignment spend from one immutable cap.
      // Count reserved and failed dispatches too, inside the existing writer lock.
      if (scope.routineTurns !== undefined) {
        const turns = this.db
          .prepare('SELECT COUNT(*) AS n FROM model_budget WHERE organizationId=? AND assignmentId=?')
          .get(j.orgId, scope.assignmentId)
        if (Number(turns!.n) >= scope.routineTurns) return stop(overRoutineBudget)
      }
      if (policy.strict && bound === null)
        return stop('Budget hold. This provider has no guaranteed per-call maximum.')
      for (const r of policy.rules) {
        if (r.target && scope[columns[r.scope]] !== r.target) continue
        const { used, unpriced } = this.usage(j.orgId, r, now, scope.assignmentId)
        const name = r.scope + ' ' + r.period
        if (policy.strict && (unpriced || bound === null || used > r.limitCents - bound))
          return stop(
            'Budget hold. ' +
              name +
              (unpriced ? ' has unpriced usage to reconcile.' : ' limit would be exceeded.'),
          )
        if (
          bound !== null &&
          used < Math.ceil((r.limitCents * 4) / 5) &&
          used + bound >= Math.ceil((r.limitCents * 4) / 5)
        ) {
          const warning = 'Reached 80% of the ' + name + ' budget including reservations.'
          this.audit(j.orgId, warning, attempt, { rule: r, used, bound })
          this.ledger.log(j.orgId, 'Budget', warning, j)
        }
      }
      this.db
        .prepare(
          `INSERT INTO model_budget(organizationId,taskId,attemptId,assignmentId,employeeId,department,projectId,provider,model,category,occurredAt,boundCents,measurement,providerRef)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'reserved',?)`,
        )
        .run(
          j.orgId,
          j.id,
          attempt,
          scope.assignmentId,
          j.employeeId,
          scope.department,
          scope.projectId,
          route.provider,
          route.model,
          local ? 'Local model use' : 'AI inference',
          now,
          bound,
          q?.providerRef ?? null,
        )
      this.audit(j.orgId, bound === null ? 'Unpriced dispatch' : `Reserved ${bound}¢`, attempt, {
        taskId: j.id,
        provider: route.provider,
      })
    })
    // A per-run ceiling cannot be raised by resuming a billing hold.
    if (denied === overRoutineBudget) throw Error(denied)
    if (denied) throw new BudgetBlocked(denied)
  }
  settle(j: LiveJob, report: Report) {
    const attempt = j.attemptId
    if (!attempt) return
    this.ledger.atomic(() => {
      const row = this.charge(j.orgId, attempt)
      if (row?.measurement !== 'reserved' || row.taskId !== j.id) return
      const actual = cents.safeParse(report.actualCents),
        local = row.category === 'Local model use'
      const measurement: Measurement = actual.success
        ? 'confirmed'
        : local && row.boundCents
          ? 'estimated'
          : 'unknown'
      const amount = actual.success ? actual.data : measurement === 'estimated' ? row.boundCents : null
      const tokens = rev.safeParse(report.usage)
      this.db
        .prepare(
          'UPDATE model_budget SET measurement=?,amountCents=?,usage=?,revision=revision+1 WHERE attemptId=?',
        )
        .run(measurement, amount, tokens.success ? tokens.data : null, attempt)
      const detail =
        measurement === 'unknown'
          ? local
            ? 'Local usage recorded without an assigned rate.'
            : 'Amount unavailable. Reconcile usage.'
          : `${measurement} · ${amount}¢`
      this.audit(j.orgId, detail, attempt, { taskId: j.id, usage: tokens.data ?? null })
      if (
        (measurement === 'unknown' && !local) ||
        (amount !== null && row.boundCents !== null && amount > row.boundCents)
      )
        this.ledger.log(
          j.orgId,
          'Budget',
          measurement === 'unknown' ? detail : 'Provider reported more than reserved. Review the charge.',
          j,
        )
    })
  }
  private charge(org: string, attempt: string) {
    return this.db
      .prepare('SELECT * FROM model_budget WHERE organizationId=? AND attemptId=?')
      .get(org, attempt) as Charge | undefined
  }
  status(org: string, before?: number) {
    const now = Date.now()
    const current = this.config(org)
    const history = this.db
      .prepare('SELECT * FROM model_budget WHERE organizationId=? AND seq<? ORDER BY seq DESC LIMIT 101')
      .all(org, before ?? Number.MAX_SAFE_INTEGER) as Charge[]
    const rows = history.slice(0, 100)
    const totals = this.db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN measurement='confirmed' THEN amountCents ELSE 0 END),0) confirmed,
  COALESCE(SUM(CASE WHEN measurement='estimated' THEN amountCents ELSE 0 END),0) estimated,
  COALESCE(SUM(CASE WHEN measurement='reserved' THEN boundCents ELSE 0 END),0) reserved,
  COALESCE(SUM(CASE WHEN measurement='unknown' THEN boundCents ELSE 0 END),0) unknown,
  COUNT(*) FILTER(WHERE measurement='unknown' AND category='Local model use') unrated,
  COUNT(*)-COUNT(${cost}) unpriced,COALESCE(SUM(usage),0) tokens,COUNT(*)-COUNT(usage) missingUsage,COUNT(*) turns
  FROM model_budget WHERE organizationId=?`,
      )
      .get(org) as Totals
    Object.values(totals).forEach(safe)
    const byEmployee = this.db
      .prepare(
        `SELECT employeeId,COUNT(*) AS turns,
      SUM(CASE WHEN measurement='confirmed' THEN amountCents ELSE 0 END) AS confirmed,
      SUM(CASE WHEN measurement='estimated' THEN amountCents ELSE 0 END) AS estimated,
      COUNT(*) FILTER(WHERE measurement IN ('reserved','unknown')) AS open
      FROM model_budget WHERE organizationId=? GROUP BY employeeId ORDER BY employeeId`,
      )
      .all(org) as { employeeId: string; turns: number; confirmed: number; estimated: number; open: number }[]
    const audit = this.db
      .prepare('SELECT at,detail,attempt FROM budget_audit WHERE org=? ORDER BY seq DESC LIMIT 60')
      .all(org) as { at: number; detail: string; attempt: string | null }[]
    const held = this.db
      .prepare(
        "SELECT id,json_extract(data,'$.title') AS title,COALESCE(json_extract(data,'$.summary'),json_extract(data,'$.error'),'Budget review') AS reason FROM job WHERE org=? AND state='blocked' AND json_extract(data,'$.budgetHeld')=1",
      )
      .all(org) as { id: string; title: string; reason: string }[]
    return {
      ...current,
      rows,
      totals,
      byEmployee,
      held,
      audit,
      next: history.length > 100 ? rows.at(-1)?.seq : undefined,
      limits: current.policy.rules.map((rule) => ({ ...rule, ...this.usage(org, rule, now) })),
    }
  }
  request(org: string, raw: unknown) {
    const op = operation.parse(raw)
    if (op.orgId !== org) throw Error('Company mismatch.')
    this.ledger.org(org)
    return this.ledger.atomic(() => {
      if (op.action === 'status') return this.status(org, op.before)
      let detail: string
      if (op.action === 'configure') {
        const current = this.config(org)
        if (op.revision !== current.revision)
          throw Error('Limits changed. Reload Finance and check the current rules.')
        this.ledger.set('budget:' + org, { revision: op.revision + 1, policy: op.policy })
        detail =
          'Owner set ' +
          (op.policy.strict ? 'strict limits' : 'monitoring only') +
          ' · version ' +
          (op.revision + 1)
        this.audit(org, detail, undefined, { from: current.policy, to: op.policy })
      } else if (op.action === 'reconcile') {
        const row = this.charge(org, op.attemptId)
        if (!row || row.measurement === 'reserved' || row.revision !== op.revision)
          throw Error('Charge changed or still in progress. Reload Finance.')
        if (op.reason === 'refund' && (row.measurement !== 'confirmed' || op.amountCents >= row.amountCents!))
          throw Error('Enter a lower net amount for a confirmed charge.')
        this.db
          .prepare(
            "UPDATE model_budget SET measurement='confirmed',amountCents=?,sourceReference=?,revision=revision+1 WHERE attemptId=?",
          )
          .run(op.amountCents, op.reference, op.attemptId)
        detail = `Owner ${op.reason} · ${row.amountCents === null ? 'unknown' : row.amountCents + '¢'} → ${op.amountCents}¢`
        this.audit(org, detail, row.attemptId, { previous: row, change: op })
      } else {
        const j = this.ledger.job(op.taskId, org)
        if (j.status !== 'blocked' || !j.budgetHeld) throw Error('This assignment has no budget hold.')
        delete j.budgetHeld
        delete j.summary
        delete j.error
        j.status = 'queued'
        j.due = Date.now()
        detail = 'Owner requested a new budget check · ' + j.id
        this.ledger.write(j, 'Budget', detail)
        this.audit(org, detail)
        return this.status(org)
      }
      this.ledger.log(org, 'Budget', detail)
      return this.status(org)
    })
  }
}
