import type { DatabaseSync } from 'node:sqlite'
import type { MemoryInput } from '../../src/intelligence-types'

// Small concept groups cover common paraphrases without requiring a remote
// embedding service. A match is only a retrieval hint, never an access grant.
const concepts = [
  ['cancel', 'cancellation', 'defection', 'churn', 'attrition', 'nonrenewal'],
  ['outreach', 'prospecting', 'acquisition', 'prospect', 'lead generation'],
  ['inventory', 'reorder', 'stockout', 'stock level', 'replenish'],
  ['debtors', 'receivable', 'outstanding invoice', 'unpaid invoice', 'overdue invoice'],
  ['hiring', 'recruitment', 'headcount', 'vacancy', 'staffing'],
  ['handover', 'handoff', 'escalation'],
  ['support ticket', 'help desk', 'service desk', 'customer support'],
  ['homepage', 'landing page', 'website', 'webpage'],
  ['throughput', 'bottleneck', 'queue time', 'capacity'],
  ['subscription', 'recurring fee', 'monthly fee'],
  ['take rate', 'commission', 'transaction fee'],
  ['acquisition cost', 'cac', 'cost per buyer'],
  ['service radius', 'service area', 'territory', 'coverage area'],
  ['cross sell', 'upsell', 'expansion revenue'],
]
const patterns = concepts.map((group) => new RegExp('\\b(?:' + group.join('|') + ')s?\\b', 'i'))
export function conceptKeys(input: string) {
  return patterns.flatMap((re, i) => (re.test(input.replace(/-/g, ' ')) ? ['~concept' + i] : []))
}
export function indexedBody(r: MemoryInput) {
  return [
    r.text,
    r.evidence?.summary,
    r.experiment?.metric,
    r.experiment?.channel,
    r.experiment?.segment,
    r.experiment?.offer,
    r.experiment?.conclusion,
    r.skill?.competency,
    r.skill?.procedure.join(' '),
    r.correction?.reason,
    r.correction?.corrected,
    r.correction?.inputs,
  ]
    .filter(Boolean)
    .join('\n')
}

// An execution-host-local FTS table is disposable. Rebuild on opening the
// ledger so older stores and SQLite builds without FTS5 still work. Writes
// participate in the same savepoint as the canonical record.
export class MemorySearch {
  readonly available: boolean
  constructor(private readonly db: DatabaseSync) {
    this.available = !!db.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') enabled").get()?.enabled
    if (!this.available) return
    db.exec(
      "CREATE VIRTUAL TABLE IF NOT EXISTS temp.employee_search USING fts5(org UNINDEXED, id UNINDEXED, title, body, tokenize='porter unicode61'); DELETE FROM temp.employee_search",
    )
    for (const row of db.prepare("SELECT org,id,data FROM intelligence_memory WHERE state='approved'").all()) {
      this.set(String(row.org), String(row.id), JSON.parse(String(row.data)))
    }
  }
  set(org: string, id: string, row?: MemoryInput) {
    if (!this.available) return
    this.db.prepare('DELETE FROM temp.employee_search WHERE org=? AND id=?').run(org, id)
    if (row)
      this.db
        .prepare('INSERT INTO temp.employee_search(org,id,title,body) VALUES(?,?,?,?)')
        .run(org, id, row.title, indexedBody(row))
  }
  find(org: string, keys: string[]) {
    const boosts = new Map<string, number>()
    if (!this.available) return boosts
    const literals = keys.filter((t) => /^[\p{L}\p{N}]{3,64}$/u.test(t)).slice(0, 20)
    if (!literals.length) return boosts
    // Do not let document frequencies from other companies influence order.
    // Return only IDs, then apply the canonical audience and validity filters.
    for (const row of this.db
      .prepare('SELECT id FROM temp.employee_search WHERE org=? AND employee_search MATCH ?')
      .all(org, literals.map((t) => '"' + t + '"').join(' OR ')))
      boosts.set(String(row.id), 2)
    return boosts
  }
}
