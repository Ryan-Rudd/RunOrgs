import { expect, it } from 'vitest'
import { exampleJournal, question } from './fixture'
import { financeSchema, type Expense } from './schema'
import { baseline, compare, projectMonth, parseMoney, ratio, simulate, statement } from './analysis'
import { renderReport } from './report'

const all = exampleJournal()
const march = statement(all, '2026-03'),
  april = statement(all, '2026-04')
it('D · reconciles higher sales with declining profit, identifies the mix shift and increased hosting bill', () => {
  expect(march).toMatchObject({ revenue: 15000000, gross: 6900000, profit: 3400000 })
  expect(april).toMatchObject({ revenue: 18000000, gross: 6120000, profit: 1620000 })
  const report = compare(march, april)!
  expect(report.bridge.map((x) => x.value)).toEqual([1380000, -2160000, 0, -1000000])
  expect(report.delta).toEqual(report.bridge.reduce((s, x) => s + x.value, 0))
  expect(report.expenses[0]).toEqual({ name: 'Cloud compute · Dispatch hosting', change: 900000 })
  expect(report.drivers.join(' ')).toMatch(/On-demand customers grew from 20.0% to 46.7%/)
  const md = renderReport(march, april, 'Fictional review', question)
  for (const x of all) expect(md).toContain(x.sourceReference)
  expect(md).toContain('−$17,800.00')
})
it('changes its diagnosis when retained segment costs change and flags unverified spending', () => {
  const updated = all.map((row) =>
    row.kind === 'expense' && row.sourceReference === '2026-04 WL-71' ? { ...row, amount: 5200000 } : row,
  )
  const unknown: Expense = { ...(all[3] as Expense), id: 'unknown', measurement: 'unknown', amount: undefined }
  const period = statement([...updated, unknown], '2026-04')
  const result = compare(march, period)!
  expect(result.bridge[2].value).toBe(-880000)
  expect(result.drivers.join(' ')).toContain('invoice prices')
  expect(statement([...updated, unknown], '2026-03').warnings[0]).toContain('unconfirmed')
  expect(compare(statement([], '2026-03'), april)).toBeUndefined()
})
it('separates capacity, price, staffing, cash collection and sensitivity from historical profit', () => {
  expect(simulate(april, baseline).profit).toBe(1620000)
  expect(simulate(april, { ...baseline, price: -20 })).toMatchObject({ sales: 14400000, profit: -1980000 })
  expect(
    simulate(april, { ...baseline, volume: 20, staff: 3, perEmployee: 100000, collection: 90 }),
  ).toMatchObject({ capped: true, profit: 1320000, cash: -480000 })
  expect(simulate(april, { ...baseline, volume: 20, capacity: 20 }).sales).toBe(21600000)
  expect(simulate(april, { ...baseline, retained: 0 }).breakEven).toBeUndefined()
  expect(april.profit).toBe(1620000)
})
it('keeps integer cents, rejects malformed entries and prevents excessive refunds', () => {
  expect(parseMoney('9.09') + parseMoney('0.01')).toBe(910)
  expect(() => parseMoney('1.009')).toThrow()
  expect(ratio(100000000000, 99999999999, 100000000000)).toBe(99999999999)
  const expense = all[3] as Expense
  const refund = { ...expense, id: 'refund', refundOf: expense.id }
  expect(financeSchema.safeParse({ entries: [expense, refund] }).success).toBe(true)
  expect(financeSchema.safeParse({ entries: [expense, refund, { ...refund, id: 'second' }] }).success).toBe(false)
})
it('confirms an unpriced owner expense once and rejects mismatched refunds', () => {
  const original = { ...(all[2] as Expense), measurement: 'unknown' as const, amount: undefined }
  const confirmed = { ...(all[2] as Expense), id: 'bill', confirms: original.id }
  const entries = [original, confirmed]
  expect(financeSchema.safeParse({ entries }).success).toBe(true)
  expect(statement(entries, '2026-03')).toMatchObject({ direct: confirmed.amount, excluded: [] })
  expect(financeSchema.safeParse({ entries: [...entries, { ...confirmed, id: 'bill-again' }] }).success).toBe(
    false,
  )
  expect(
    financeSchema.safeParse({
      entries: [...entries, { ...all[2], id: 'credit', organizationId: 'other', refundOf: 'bill' }],
    }).success,
  ).toBe(false)
})
it('models three explicit price cases, customer loss, cost avoidability and break-even', () => {
  const result = projectMonth(april, baseline)
  expect(result.cases.map((x) => x.profit)).toEqual([-180000, 1620000, 3420000])
  expect(result.base.breakEven).toBe(13235295)
  expect(result.risks[0]).toContain('cash shortfall')
  const exit = projectMonth(april, baseline, 'Service contracts')
  expect(exit.base.sales).toBe(8400000)
  expect(exit.base.profit).toBe(-7980000)
  expect(projectMonth(april, baseline, 'Service contracts', true).base.profit).toBe(-3660000)
  expect(projectMonth(april, { ...baseline, staff: 3 }).risks.join(' ')).toContain('payroll')
  expect(projectMonth(april, { ...baseline, fixed: 2000000 }).base.breakEven).toBe(19117648)
  expect(projectMonth(april, { ...baseline, collection: 50 }).cases[1].cash).toBe(-7380000)
})
