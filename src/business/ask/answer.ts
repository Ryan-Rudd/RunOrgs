import type { Org } from '../../model'
import { amount, month, signed, usd } from '../finance/analysis'
import type { Expense } from '../finance/schema'
import { appFacts } from './appFacts'
import { label, missing, records, type Answer, type Citation } from './evidence'

function spending(o: Org, q: string): Answer {
  const entries = (o.finance?.entries ?? []).filter(
    (x): x is Expense => x.organizationId === o.id && x.kind === 'expense' && x.category !== 'Direct costs',
  )
  const posted = entries.filter((x) => x.measurement === 'confirmed' && x.amount !== undefined)
  const months = [...new Set(posted.map(month))].sort()
  const requested = [...new Set(q.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/g))].sort()
  if (
    requested.length > 2 ||
    (/\b\d{4}-\d\d\b/.test(q) && !requested.length) ||
    /\b\d{4}|\b(?:weeks?|quarters?|years?|today|yesterday|last|this|previous|january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(
      q.replace(/\b\d{4}-(?:0[1-9]|1[0-2])\b(?!-)/g, ''),
    )
  )
    return missing('Use one or two calendar months in YYYY-MM format to compare posted operating expenses.')
  const periods = requested.length ? requested : months.slice(-2)
  if (!periods.length || periods.some((p) => !months.includes(p)))
    return missing(
      'No confirmed operating expenses for one or more periods. Missing months cannot be treated as zero.',
    )
  const totals = new Map<string, number>()
  const drivers = new Map<string, number>()
  const citations: Citation[] = [],
    taskIds = new Set<string>(),
    projects = new Set<string>()
  for (const x of posted) {
    const period = month(x)
    if (!periods.includes(period)) continue
    const name = [x.category, label(x.provider)].filter(Boolean).join(' · '),
      n = amount(x)!
    totals.set(period, (totals.get(period) ?? 0) + n)
    drivers.set(name, (drivers.get(name) ?? 0) + (period === periods[0] ? -n : n))
    citations.push({
      kind: 'finance',
      id: x.id,
      title: name,
      detail: [x.occurredAt.slice(0, 10), usd(n), label(x.sourceReference)].filter(Boolean).join(' · '),
    })
    if (x.assignmentId) taskIds.add(x.assignmentId)
    if (x.projectId) projects.add(x.projectId)
  }
  if (taskIds.size || projects.size) {
    const { all } = records(o)
    for (const { kind, id, title, detail } of all.values())
      if ((kind === 'task' && taskIds.has(id)) || (kind === 'objective' && projects.has(id)))
        citations.push({ kind, id, title, detail })
  }
  const summary = periods.map((p) => p + ' · ' + usd(totals.get(p)!)).join(' → ')
  const caveat =
    'Confirmed operating expenses net of refunds. Estimates and direct costs are excluded. Periods may be partial.'
  if (periods.length === 1)
    return { summary, caveat: caveat + ' Two recorded months are needed to explain a change.', citations }
  const delta = totals.get(periods[1])! - totals.get(periods[0])!
  const changes = [...drivers]
    .filter(([, n]) => n !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 4)
  return {
    summary:
      summary + ' (' + signed(delta) + '). ' + changes.map(([name, n]) => name + ' ' + signed(n)).join(', '),
    caveat:
      caveat + ' Changes by category and provider describe the movement. The underlying cause needs verification.',
    citations,
  }
}

const stops = new Set(
  'a an and the is are why how what when which that our me us have did was were do we against decide decided decision decisions approved approve reject rejected decline declined with to in on for about show list find of please'.split(
    ' ',
  ),
)
function terms(q: string) {
  return (q.match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((t) => !stops.has(t))
    .map((t) => t.replace(/^(?:integration|integrating|integrate)$/, 'integrat').replace(/s$/, ''))
}
export function askCompany(o: Org, question: string): Answer {
  const q = question.trim().toLowerCase()
  if (
    !q ||
    /\b(?:vault|secret|credential|password|private|cross[- ]company|other companies|other orgs?|api[- ]key)s?\b/.test(
      q,
    )
  )
    return missing('Ask about local business records. Restricted data and other companies are excluded.')
  if (/\b(?:operating expenses?|opex|overhead)\b/.test(q)) return spending(o, q)
  if (/\b(?:yesterday|today|this week|this month|last (?:week|month|quarter|year)|\d{4})\b/.test(q))
    return missing('Only operating expenses support date filters. Ask about current records without a date range.')
  if (/\b(?:proposals?|quotes?)\b/.test(q) && /follow[- ]?up|contact|chase/.test(q)) return appFacts(o, 'quotes')
  if (/\b(?:commitments?|promises?|unfulfilled|unfinished jobs?)\b/.test(q)) return appFacts(o, 'jobs')
  if (/\b(?:support|ticket)\b/.test(q) && /time|hours?|minutes?/.test(q)) return appFacts(o, 'support')
  if (/\bfeatures?\b/.test(q) && /request|ask|repeat/.test(q)) return appFacts(o, 'features')
  if (/\b(?:sales|win rates?|closed deals?)\b/.test(q) && /approach|perform|method|win|channel|best/.test(q))
    return appFacts(o, 'sales')

  const { all, tasks, decisions, linked } = records(o)
  if (/\b(?:assumptions?|hypothes[ie]s)\b/.test(q)) {
    const priority = ['critical', 'high', 'medium', 'low']
    const important = /\b(?:important|critical|high[- ]impact)\b/.test(q)
    const list = (o.founder?.assumptions ?? []).filter(
      (x) => x.organizationId === o.id && label(x.statement) && (!important || priority.indexOf(x.impact) < 2),
    )
    if (!list.length) return missing('No matching assumptions in the founder plan.')
    const open = list
      .filter((x) => !['supported', 'contradicted'].includes(x.status))
      .sort((a, b) => priority.indexOf(a.impact) - priority.indexOf(b.impact))
    const ids = new Set(open.flatMap((x) => x.dependentObjectives))
    const citations: Citation[] = [
      ...open,
      ...list.filter((x) => ['supported', 'contradicted'].includes(x.status)),
    ].map((x) => ({
      kind: 'founder',
      id: x.id,
      title: label(x.statement),
      detail: [x.impact + ' impact', x.status, label(x.verificationMethod)].filter(Boolean).join(' · '),
    }))
    for (const { kind, id, title, detail } of all.values())
      if (kind === 'objective' && ids.has(id)) citations.push({ kind, id, title, detail })
    return {
      summary:
        open.length +
        ' of ' +
        list.length +
        (important ? ' high or critical' : '') +
        ' assumptions still need verification. ' +
        open.filter((x) => x.status === 'unverified').length +
        ' are marked unverified.',
      caveat:
        'Partial, outdated and inconclusive evidence still needs review. Supporting records include the settled assumptions in the total.',
      citations,
    }
  }
  if (/\b(?:blocked|blockers?|stuck|blocking)\b/.test(q)) {
    if (!tasks.size) return missing('No eligible tasks. Department status is unknown.')
    const rows = [...tasks.values()].filter((t) => t.blocked),
      counts = new Map<string, number>()
    for (const { department } of rows) counts.set(department, (counts.get(department) ?? 0) + 1)
    const withTaskTotal = (matches: Parameters<typeof linked>[0]) => {
      const evidence = linked(matches)
      const shown = new Set(evidence.filter((c) => c.kind === 'task').map((c) => c.id))
      for (const { ref } of tasks.values()) {
        const { id, title, detail } = ref
        if (!shown.has(id)) evidence.push({ kind: 'task', id, title, detail })
      }
      return evidence
    }
    const groups = [...counts].sort((a, b) => b[1] - a[1])
    return {
      summary:
        rows.length +
        ' of ' +
        tasks.size +
        ' tasks are marked blocked. ' +
        groups.map(([name, n]) => name + ' · ' + n).join(', '),
      caveat:
        'Grouped by the current assignee’s department. A blocked task does not establish a department-wide halt. Blocked tasks appear first, followed by linked context and the remaining task records.',
      citations: withTaskTotal(rows.map((x) => x.ref)),
    }
  }
  const tokens = terms(q)
  if (/\b(?:decide|decided|decisions?|declined?|rejected?|approve[sd]?)\b/.test(q)) {
    const decline = /\b(?:against|declined?|rejected?)\b/.test(q)
    const matches = [...decisions.values()].filter(({ ref, status }) => {
      if (decline ? status !== 'Declined' : /\bapprove[sd]?\b/.test(q) && status !== 'Approved') return false
      const haystack = [ref.title, ref.detail, ...ref.linked.map((k) => all.get(k)?.title)].join(' ').toLowerCase()
      return tokens.every((t) => haystack.includes(t))
    })
    if (!matches.length)
      return missing('No matching recorded decision. Try the supplier name or the approval title.')
    const notes = matches.filter((x) => x.note).length
    return {
      summary:
        matches.length === 1
          ? matches[0].ref.title + ' · ' + matches[0].ref.detail + (notes ? '' : '. No rationale was recorded.')
          : matches.length +
            ' matching decisions. ' +
            (notes ? notes + ' include a decision note.' : 'No rationale was recorded.'),
      caveat:
        'Only the recorded decision notes can explain the choice. The request and linked work provide context.',
      citations: linked(matches.map((x) => x.ref)),
    }
  }
  const rows = tokens.length
    ? [...all.values()].filter((r) => {
        const haystack = (r.kind + ' ' + r.title + ' ' + r.detail).toLowerCase()
        return tokens.every((token) => haystack.includes(token))
      })
    : []
  if (!rows.length)
    return missing(
      'Try a project or task name, a decision, or a question about blockers, quotes, support time or operating expenses.',
    )
  return {
    summary: rows.length + ' matching records, followed by their direct links.',
    caveat: 'Matched names and statuses only. Open the sources to verify the answer.',
    citations: linked(rows),
  }
}
