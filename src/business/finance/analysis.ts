import { maxCents, type Entry } from './schema'

export function parseMoney(value: string) {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!match) throw Error('Use a positive USD amount with up to two decimal places.')
  const n = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  if (n > maxCents) throw Error('Amount exceeds the per-entry limit.')
  return n
}
function checked(n: bigint) {
  if (!Number.isSafeInteger(Number(n)))
    throw Error('Calculation exceeds the safe range. Reduce the scenario size.')
  return Number(n)
}
// Monetary inputs are safe integer cents. Multiplication and division round once per line.
export function ratio(value: number, numerator: number, denominator: number) {
  if (denominator <= 0) throw Error('A positive denominator is required.')
  const product = BigInt(value) * BigInt(numerator),
    divisor = BigInt(denominator)
  return checked((product + (product < 0 ? -1n : 1n) * (divisor / 2n)) / divisor)
}
export function decimal(n: number) {
  const raw = String(Math.abs(n)).padStart(3, '0')
  return (n < 0 ? '-' : '') + raw.slice(0, -2) + '.' + raw.slice(-2)
}
export function usd(n: number) {
  const [whole, fraction] = decimal(Math.abs(n)).split('.')
  return (n < 0 ? '−' : '') + '$' + Number(whole).toLocaleString('en-US') + '.' + fraction
}
export const signed = (n: number) => (n > 0 ? '+' : '') + usd(n)
export function pct(n: number, d: number) {
  if (d <= 0) return '—'
  const tenths = (BigInt(Math.abs(n)) * 1000n + BigInt(d) / 2n) / BigInt(d)
  return (n < 0 ? '−' : '') + (tenths / 10n).toString() + '.' + (tenths % 10n).toString() + '%'
}
export const at = (x: Entry) => (x.kind === 'expense' ? x.occurredAt : x.observedAt)
export const month = (x: Entry) => at(x).slice(0, 7)
export const amount = (x: Entry) =>
  x.kind === 'expense' ? (x.amount === undefined ? undefined : x.refundOf ? -x.amount : x.amount) : x.value
export const display = (x: Entry) =>
  x.kind === 'outcome' && x.unit === 'count'
    ? x.value.toLocaleString()
    : amount(x) === undefined
      ? 'Unpriced'
      : usd(amount(x)!)
type Segment = { revenue: number; direct: number; costed: boolean }
export function statement(entries: Entry[], period: string) {
  const rows = entries.filter((x) => month(x) === period)
  const segments = new Map<string, Segment>()
  const overhead = new Map<string, number>()
  const metrics = new Map<string, number>()
  const confirmed = new Set(entries.flatMap((x) => (x.kind === 'expense' && x.confirms ? [x.confirms] : [])))
  const excluded: Entry[] = []
  let direct = 0,
    operating = 0,
    variable = 0
  for (const x of rows) {
    const v = amount(x)
    if ((x.kind === 'expense' && x.measurement !== 'confirmed') || v === undefined) {
      if (!confirmed.has(x.id)) excluded.push(x)
      continue
    }
    const segment = segments.get(x.segment) || { revenue: 0, direct: 0, costed: false }
    if (x.kind === 'expense') {
      if (x.category === 'Direct costs') {
        segment.direct += v
        segment.costed = true
        direct += v
        segments.set(x.segment, segment)
      } else {
        const name = x.category + ' · ' + x.provider
        operating += v
        overhead.set(name, (overhead.get(name) ?? 0) + v)
        if (x.category === 'Variable operations') variable += v
      }
    } else {
      metrics.set(x.metric, (metrics.get(x.metric) ?? 0) + v)
      if (x.metric === 'Revenue' || x.metric === 'Refunds') {
        segment.revenue += x.metric === 'Revenue' ? v : -v
        segments.set(x.segment, segment)
      }
    }
  }
  const revenue = (metrics.get('Revenue') ?? 0) - (metrics.get('Refunds') ?? 0)
  const gross = revenue - direct
  const warnings: string[] = []
  if (!metrics.has('Revenue')) warnings.push('No revenue posted.')
  if (!overhead.size) warnings.push('No operating expenses posted.')
  if ([...segments.values()].some((x) => !x.costed)) warnings.push('Some segments have no posted direct costs.')
  if (excluded.length) warnings.push(excluded.length + ' unconfirmed expenses excluded.')
  return {
    period,
    segments,
    overhead,
    metrics,
    revenue,
    direct,
    gross,
    operating,
    variable,
    contribution: gross - variable,
    profit: gross - operating,
    rows,
    excluded,
    warnings,
  }
}
export type Statement = ReturnType<typeof statement>
const emptySegment: Segment = { revenue: 0, direct: 0, costed: false }
export function compare(first: Statement, last: Statement) {
  if (first.revenue <= 0 || last.revenue <= 0) return
  const growth = last.revenue - first.revenue
  const scale = ratio(growth, first.gross, first.revenue)
  let atOldRates = 0
  const segments = [...new Set([...first.segments.keys(), ...last.segments.keys()])].map((name) => {
    const a = first.segments.get(name) || emptySegment,
      b = last.segments.get(name) || emptySegment
    const baseline = a.revenue > 0
    const currentAtOld = baseline
      ? ratio(b.revenue, a.revenue - a.direct, a.revenue)
      : ratio(b.revenue, first.gross, first.revenue)
    atOldRates = checked(BigInt(atOldRates) + BigInt(currentAtOld))
    return { name, before: a, after: b, baseline, grossChange: b.revenue - b.direct - a.revenue + a.direct }
  })
  const mix = checked(BigInt(atOldRates) - BigInt(first.gross) - BigInt(scale)),
    rate = checked(BigInt(last.gross) - BigInt(atOldRates))
  const expenses = [...new Set([...first.overhead.keys(), ...last.overhead.keys()])]
    .map((name) => ({
      name,
      change: (last.overhead.get(name) ?? 0) - (first.overhead.get(name) ?? 0),
    }))
    .sort((a, b) => b.change - a.change)
  const bridge = [
    { name: 'Net sales growth at prior margin', value: scale },
    { name: 'Customer mix at prior segment margins', value: mix },
    { name: 'Changes in segment margins', value: rate },
    { name: 'Operating expenses', value: first.operating - last.operating },
  ]
  const drivers: string[] = []
  if (mix < 0) {
    const shareGain = segments.filter(
      (x) =>
        x.after.revenue > ratio(x.before.revenue, last.revenue, first.revenue) &&
        x.after.revenue - x.after.direct < ratio(x.after.revenue, first.gross, first.revenue),
    )
    const low = shareGain.sort((a, b) => b.after.revenue - a.after.revenue)[0]
    if (low)
      drivers.push(
        `${low.name} grew from ${pct(low.before.revenue, first.revenue)} to ${pct(low.after.revenue, last.revenue)} of sales at a ${pct(low.after.revenue - low.after.direct, low.after.revenue)} gross margin. Review discounts and delivery costs on the next renewal cohort. Test a minimum contribution per contract and track wins lost to price.`,
      )
    else
      drivers.push(
        'Review the revenue shift between segments. Check that cost allocations and customer groupings are consistent across months.',
      )
  }
  if (rate < 0)
    drivers.push(
      'Match invoice prices and direct costs for the same accounts across both months. Separate higher unit costs from deeper discounts.',
    )
  const largest = expenses[0]
  if (largest?.change > 0)
    drivers.push(
      largest.name +
        ' increased by ' +
        usd(largest.change) +
        '. Match invoice quantities and unit rates before changing capacity. Verify any savings against the next bill.',
    )
  if (growth < 0)
    drivers.push(
      'Reconcile lost accounts, volumes and refunds with the sales register before attributing the decline to pricing.',
    )
  if (!drivers.length)
    drivers.push('Check the largest contracts for one-off charges before treating these margins as repeatable.')
  const delta = last.profit - first.profit
  return {
    growth,
    segments,
    bridge,
    expenses,
    drivers,
    delta,
    summary: `Net sales changed by ${signed(growth)}. Operating profit changed by ${signed(delta)}, from ${usd(first.profit)} to ${usd(last.profit)}. Gross margin moved from ${pct(first.gross, first.revenue)} to ${pct(last.gross, last.revenue)}.`,
    limitations: [
      'This comparison explains the arithmetic. It cannot establish why customers changed their purchases. Check contract terms, cost allocation and invoice timing.',
      ...(segments.some((x) => !x.baseline)
        ? ['New segments use the previous company margin as their comparison rate.']
        : []),
      ...[first, last].flatMap((s) => s.warnings.map((w) => s.period + ' · ' + w)),
    ],
  }
}
export type Assumptions = {
  price: number
  volume: number
  retained: number
  capacity: number
  staff: number
  perEmployee: number
  fixed: number
  collection: number
  range: number
}
export const baseline: Assumptions = {
  price: 0,
  volume: 0,
  retained: 100,
  capacity: 0,
  staff: 0,
  perEmployee: 0,
  fixed: 0,
  collection: 100,
  range: 10,
}
export function simulate(s: Statement, a: Assumptions) {
  const demand = (100 + a.volume) * a.retained
  const units = Math.min(demand, (100 + a.capacity) * 100)
  const fixed = checked(
    BigInt(s.operating - s.variable) + BigInt(a.fixed) + BigInt(a.staff) * BigInt(a.perEmployee),
  )
  const costs = ratio(s.direct + s.variable, units, 10000)
  const sales = ratio(s.revenue, units * (100 + a.price), 1000000)
  const profit = checked(BigInt(sales) - BigInt(costs) - BigInt(fixed))
  const collected = ratio(sales, a.collection, 100)
  const contribution = sales - costs
  const breakEven =
    sales > 0 && contribution > 0 && fixed >= 0
      ? checked((BigInt(fixed) * BigInt(sales) + BigInt(contribution) - 1n) / BigInt(contribution))
      : undefined
  const variance = ratio(sales, a.range, 100)
  return {
    sales,
    profit,
    collected,
    cash: checked(BigInt(collected) - BigInt(fixed) - BigInt(costs)),
    breakEven,
    capped: demand > units,
    low: checked(BigInt(profit) - BigInt(variance)),
    high: checked(BigInt(profit) + BigInt(variance)),
  }
}

export function projectMonth(s: Statement, a: Assumptions, lostSegment?: string, avoidDirect = false) {
  const lost = lostSegment ? s.segments.get(lostSegment) : undefined
  if (lost && (lost.revenue <= 0 || lost.revenue > s.revenue))
    throw Error('Choose a customer or segment with positive net sales within the recorded total.')
  const source = lost
    ? { ...s, revenue: s.revenue - lost.revenue, direct: s.direct - (avoidDirect ? lost.direct : 0) }
    : s
  const base = simulate(source, a)
  const fixed = checked(
    BigInt(s.operating - s.variable) + BigInt(a.fixed) + BigInt(a.staff) * BigInt(a.perEmployee),
  )
  const delivery = checked(BigInt(base.sales) - BigInt(base.profit) - BigInt(fixed))
  const cases = (['Downside', 'Base case', 'Upside'] as const).map((name, index) => {
    const variation = (index - 1) * a.range
    const sales = checked(BigInt(base.sales) + BigInt(ratio(base.sales, variation, 100)))
    const contribution = sales - delivery
    const profit = checked(BigInt(contribution) - BigInt(fixed))
    const cash = checked(BigInt(ratio(sales, a.collection, 100)) - BigInt(fixed) - BigInt(delivery))
    return { name, variation, sales, contribution, profit, cash }
  })
  const risks: string[] = []
  if (lost)
    risks.push(
      'Removing ' +
        lostSegment +
        ' removes ' +
        usd(lost.revenue) +
        ' of monthly sales before price and demand changes. ' +
        (avoidDirect
          ? 'Assumed avoidable direct costs are ' + usd(lost.direct) + '. Verify contract cancellation terms.'
          : 'Associated direct costs remain in the cost base.'),
    )
  if (a.staff > 0 && a.perEmployee === 0)
    risks.push('Hiring has no modeled payroll cost. Enter a loaded monthly cost per hire.')
  if (base.capped)
    risks.push('Demand exceeds capacity. Additional orders create no modeled revenue beyond the capacity ceiling.')
  if (base.breakEven === undefined)
    risks.push('The model cannot establish break-even with this sales volume and contribution.')
  if (base.breakEven !== undefined && base.breakEven > base.sales)
    risks.push(
      'At the modeled contribution rate, an additional ' +
        usd(base.breakEven - base.sales) +
        ' of sales would cover the operating gap. Confirm there is capacity.',
    )
  if (cases[0].cash < 0)
    risks.push(
      'The downside case has a cash shortfall of ' +
        usd(-cases[0].cash) +
        '. Check available cash and payment dates before committing.',
    )
  if (s.warnings.length)
    risks.push(
      'Incomplete posting could change the result. Reconcile the flagged inputs before relying on comparisons.',
    )
  if (!risks.length)
    risks.push(
      'Results assume unchanged unit costs. Check supplier commitments, collection dates and demand response before relying on this case.',
    )
  return { cases, base, risks, delivery, fixed }
}
