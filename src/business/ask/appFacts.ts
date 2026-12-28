import type { Org } from '../../model'
import type { AppTable, AppRow, BusinessApplication } from '../apps/schema'
import { pct } from '../finance/analysis'
import { label, missing, type Citation, type Answer } from './evidence'

type Intent = 'quotes' | 'jobs' | 'support' | 'features' | 'sales'
const tableFor = {
  quotes: 'quotes',
  jobs: 'jobs',
  support: 'tickets',
  features: 'tickets',
  sales: 'opportunities',
}
function citation(app: BusinessApplication, t: AppTable, row: AppRow, detail: string): Citation {
  return {
    kind: 'apps',
    id: [app.id, t.id, row.id].join('/'),
    title: label(row.values.name) || 'Record',
    detail: [label(app.name), label(t.name), detail].filter(Boolean).join(' · '),
  }
}
function custom(t: AppTable, row: AppRow, pattern: RegExp, numeric = false) {
  const field = t.fields.find(
    (f) =>
      (numeric ? f.type === 'number' : f.type === 'text' || f.type === 'status') && pattern.test(f.name.trim()),
  )
  return field ? label(row.values[field.id]) : ''
}
export function appFacts(o: Org, intent: Intent): Answer {
  const citations: Citation[] = [],
    counts = new Map<string, number>(),
    wins = new Map<string, number>()
  const customers = new Map<string, Set<string>>()
  const pending: string[] = []
  let checked = 0,
    incomplete = 0,
    excluded = 0,
    scheduled = 0
  for (const app of o.apps?.items ?? []) {
    if (app.status !== 'active' || app.organizationId !== o.id || app.permissions.length) continue
    const table = app.tables.find((t) => t.id === tableFor[intent])
    if (!table) continue
    const names = new Map(
      app.tables.find((t) => t.id === 'customers')?.rows.map((r) => [r.id, label(r.values.name)]),
    )
    const follow = app.tables.find((t) => t.id === 'followups')
    const byQuote = new Map<string, AppRow[]>()
    if (intent === 'quotes')
      for (const row of follow?.rows || []) {
        if (row.values.quote) {
          const group = byQuote.get(row.values.quote) ?? []
          group.push(row)
          byQuote.set(row.values.quote, group)
        }
      }
    for (const row of table.rows) {
      const v = row.values
      if (intent === 'quotes' || intent === 'jobs') {
        if (intent === 'quotes' && v.status !== 'Sent') continue
        const customer = names.get(v.customer)
        if (!customer || (intent === 'quotes' && !follow)) {
          excluded++
          continue
        }
        if (intent === 'jobs') {
          if (!['New', 'In progress', 'Blocked', 'Complete'].includes(v.status)) {
            excluded++
            continue
          }
          checked++
          if (v.status !== 'Complete') {
            incomplete++
            pending.push([customer, label(v.name)].filter(Boolean).join(' · '))
          }
          citations.push(citation(app, table, row, [customer, v.status, label(v.due)].filter(Boolean).join(' · ')))
        } else if (follow) {
          checked++
          const linked = (byQuote.get(row.id) || []).filter((r) => r.values.customer === v.customer)
          const done = linked.some((r) => r.values.status === 'Done'),
            open = linked.some((r) => r.values.status === 'Open')
          if (!done) {
            pending.push([customer, label(v.name)].filter(Boolean).join(' · '))
            incomplete++
            if (open) scheduled++
          }
          citations.push(
            citation(
              app,
              table,
              row,
              customer +
                ' · Sent · ' +
                (done ? 'Followed up' : open ? 'Open follow-up' : 'No completed follow-up'),
            ),
          )
          for (const item of linked)
            citations.push(
              citation(
                app,
                follow,
                item,
                [label(v.name), label(item.values.status), label(item.values.due)].filter(Boolean).join(' · '),
              ),
            )
        }
      } else if (intent === 'sales') {
        if (!['Won', 'Lost'].includes(v.status)) continue
        const channel = custom(table, row, /^(?:sales )?(?:channel|approach|method)$/i)
        if (!channel) {
          excluded++
          continue
        }
        counts.set(channel, (counts.get(channel) ?? 0) + 1)
        if (v.status === 'Won') wins.set(channel, (wins.get(channel) ?? 0) + 1)
        citations.push(citation(app, table, row, channel + ' · ' + v.status))
      } else {
        const customer = custom(table, row, /^(?:customer|account)(?: name)?$/i)
        if (!customer) {
          excluded++
          continue
        }
        if (intent === 'support') {
          const raw = custom(table, row, /^(?:support )?minutes$/i, true)
          if (!/^\d{1,11}(?:\.\d{1,6})?$/.test(raw)) {
            excluded++
            continue
          }
          counts.set(customer, (counts.get(customer) ?? 0) + Number(raw))
          citations.push(citation(app, table, row, customer + ' · ' + raw + ' min'))
        } else {
          const feature = custom(table, row, /^(?:requested feature|feature(?: request)?)$/i)
          if (!feature) {
            excluded++
            continue
          }
          const group = customers.get(feature) ?? new Set<string>()
          group.add(customer.toLowerCase())
          customers.set(feature, group)
          counts.set(feature, group.size)
          citations.push(citation(app, table, row, customer + ' · ' + feature))
        }
      }
    }
  }
  const examples = pending.length
    ? ' ' + pending.slice(0, 4).join(', ') + (pending.length > 4 ? ' and ' + (pending.length - 4) + ' more.' : '.')
    : ''
  const caveat =
    'Active owner-only apps across all dates. ' + (excluded ? excluded + ' incomplete records excluded. ' : '')
  if (intent === 'quotes')
    return !checked
      ? missing('A sent quote needs a customer and a follow-ups table in the same active app.')
      : {
          summary:
            incomplete +
            ' of ' +
            checked +
            ' sent quotes lack a completed follow-up. ' +
            scheduled +
            ' of those have an open follow-up.' +
            examples,
          caveat:
            caveat +
            'Only Done rows linked to both the quote and its customer count. Contact outside this workflow is unknown.',
          citations,
        }
  if (intent === 'jobs')
    return !checked
      ? missing('No customer jobs with a known status. A task alone does not establish a customer promise.')
      : {
          summary: incomplete + ' of ' + checked + ' customer jobs are unfinished.' + examples,
          caveat:
            caveat +
            'These are possible commitments. Verify the actual promise and due date with the customer record.',
          citations,
        }
  const sorted = [...counts].sort((a, b) => b[1] - a[1])
  if (intent === 'features') {
    const repeated = sorted.filter(([, n]) => n >= 2)
    return !sorted.length
      ? missing('Add Customer and Requested feature fields to Support tickets.')
      : {
          summary: repeated.length
            ? repeated.length +
              ' features requested by multiple customers. ' +
              repeated
                .slice(0, 5)
                .map(([feature, n]) => feature + ' · ' + n + ' customers')
                .join(', ')
            : 'No feature was requested by two distinct customer labels.',
          caveat:
            caveat +
            'Counts distinct customer names per exact feature label. Similar names may refer to different buyers.',
          citations,
        }
  }
  if (intent === 'support')
    return !sorted.length
      ? missing(
          'Add a Customer label and numeric Support minutes to tickets. Ticket counts cannot establish time spent.',
        )
      : {
          summary:
            'Most recorded support time by customer — ' +
            sorted
              .slice(0, 5)
              .map(([name, n]) => name + ' · ' + n.toLocaleString('en-US', { maximumFractionDigits: 6 }) + ' min')
              .join(', '),
          caveat: caveat + 'Summed by exact customer name. Unlogged time is unknown.',
          citations,
        }
  const won = (name: string) => wins.get(name) ?? 0
  sorted.sort(([a, n], [b, m]) => won(b) / m - won(a) / n)
  return !sorted.length
    ? missing('Add a Sales approach or Channel field to closed opportunities.')
    : {
        summary:
          'Closed opportunity win rate — ' +
          sorted
            .slice(0, 5)
            .map(([name, n]) => name + ' · ' + won(name) + '/' + n + ' (' + pct(won(name), n) + ')')
            .join(', '),
        caveat:
          caveat +
          'Includes Won and Lost only. Small samples and differences in lead quality can change this ranking.',
        citations,
      }
}
