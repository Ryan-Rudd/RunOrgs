// Explicitly fictional owner journal. Never imported into an organization's records.
import { financeSchema, type Entry, type Expense } from './schema'
export const question = "Revenue is increasing, but we're making less money. Find out why."
export function exampleJournal() {
  const entries: Entry[] = []
  for (const [period, renewals, onDemand, contractCost, spotCost, cloud, software, paid] of [
    ['2026-03', 120000, 30000, 54000, 27000, 9000, 6000, 147000],
    ['2026-04', 96000, 84000, 43200, 75600, 18000, 7000, 158000],
  ] as const) {
    const date = period + '-28T12:00:00.000Z'
    const base = (source: string, segment = 'Shared') => ({
      sourceReference: period + ' ' + source,
      segment,
      organizationId: 'fictional-dispatch-service',
      recordedAt: date,
      id: period + '-' + source,
    })
    const sale = (segment: string, value: number, ref: string) =>
      entries.push({
        ...base(ref, segment),
        observedAt: date,
        kind: 'outcome',
        metric: 'Revenue',
        unit: 'USD cents',
        value: value * 100,
      })
    const cost = (
      category: Expense['category'],
      provider: string,
      amount: number,
      ref: string,
      segment?: string,
    ) =>
      entries.push({
        ...base(ref, segment),
        occurredAt: date,
        kind: 'expense',
        category,
        provider,
        currency: 'USD',
        measurement: 'confirmed',
        amount: amount * 100,
      })
    sale('Service contracts', renewals, 'SL-11')
    sale('On-demand customers', onDemand, 'SL-12')
    cost('Direct costs', 'Field labor', contractCost, 'WL-71', 'Service contracts')
    cost('Direct costs', 'Subcontractors', spotCost, 'WL-72', 'On-demand customers')
    cost('Cloud compute', 'Dispatch hosting', cloud, 'AP-31')
    cost('Application subscription', 'Fleet software', software, 'AP-32')
    cost('Other operating expense', 'Office payroll', 20000, 'PR-81')
    entries.push({
      ...base('CR-90'),
      observedAt: date,
      kind: 'outcome',
      metric: 'Payments collected',
      unit: 'USD cents',
      value: paid * 100,
    })
  }
  return financeSchema.parse({ entries }).entries
}
