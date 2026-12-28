/** Monetary inputs are in the same currency and period. No implied cost default. */
function money(v: string) {
  return Math.round(Number(v.replace(/[,$]/g, '')) * 100)
}
function percent(value: number) {
  return Number((100 * value).toFixed(2)) + '%'
}
function amount(cents: number) {
  return (cents / 100).toFixed(2)
}
export function priceBridge(oldPrice: number, newPrice: number, unitCost?: number) {
  if (
    ![oldPrice, newPrice, unitCost ?? 0].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    oldPrice <= 0 ||
    newPrice <= 0
  )
    throw Error('Use positive prices and nonnegative costs in cents.')
  const ratio = oldPrice / newPrice
  const lines = [
    'Revenue parity requires ' +
      percent(ratio - 1) +
      ' change in paid volume (' +
      amount(oldPrice) +
      ' / ' +
      amount(newPrice) +
      ' − 1), assuming unchanged mix, collections and time horizon.',
  ]
  let margin: number | undefined
  if (unitCost === undefined)
    lines.push(
      'To preserve total contribution, compare (old price − unit variable cost) / (new price − unit variable cost) − 1. Confirm per-unit costs first, including support and fees.',
    )
  else {
    const before = oldPrice - unitCost,
      after = newPrice - unitCost
    lines.push(
      'Per-unit contributions are ' +
        amount(before) +
        ' and ' +
        amount(after) +
        ' at constant cost ' +
        amount(unitCost) +
        '.',
    )
    if (before > 0 && after > 0) {
      margin = before / after - 1
      lines.push('Contribution parity requires ' + percent(margin) + ' change in paid volume at this cost.')
    } else lines.push('A non-positive contribution requires a cost or pricing review before volume targets.')
  }
  return { lines, revenue: ratio - 1, margin }
}
export function financialInputs(text: string, context = '') {
  const pair =
    /\bfrom\s+\$?(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s+(?:down\s+|up\s+)?to\s+\$?(\d+(?:,\d{3})*(?:\.\d{1,2})?)(?!\d|[.,]\d|%|[a-z])/i.exec(
      text,
    )
  if (pair && /\b(?:pric\w*|subscription|fee|charge)\b|\$[\d,.]+\s*(?:up |down )?to \$/i.test(text)) {
    const cost =
      /\b(?:variable|unit|marginal|per[- ](?:customer|user|unit)) cost(?: per (?:customer|unit|user))?\s*(?:is|of|:|=)?\s*\$?([\d,]+(?:\.\d{1,2})?)/i.exec(
        text,
      )
    const nums = [money(pair[1]), money(pair[2]), cost ? money(cost[1]) : undefined] as const
    if (nums.every((n) => n === undefined || Number.isSafeInteger(n)) && nums[0] > 0 && nums[1] > 0) {
      return [
        ...priceBridge(...nums).lines,
        'Model conversion and retention separately, including migration of existing accounts, positioning, payback and a controlled test with a contribution guardrail.',
      ]
    }
  }
  if (/\brevenue\b/i.test(text) && /less|profit|declin|margin|down|grow/i.test(text)) {
    const bridge = [
      'Compare matched periods. Bridge revenue → gross profit → contribution → operating income. Separate price, volume, mix, direct costs, acquisition, overhead and bottlenecks. Use records to test rival explanations.',
    ]
    const periods = [
      ...(text + '\n' + context).matchAll(
        /\brevenue\s*[:=]\s*\$?([\d,.]+)[;, ]+cogs\s*[:=]\s*\$?([\d,.]+)[;, ]+(?:other variable costs?|variable)\s*[:=]\s*\$?([\d,.]+)[;, ]+(?:fixed|overhead)\s*[:=]\s*\$?([\d,.]+)/gi,
      ),
    ]
    if (periods.length === 2) {
      const rows = periods.map((m) => m.slice(1).map(money))
      if (rows.every((r) => r[0] > 0 && r.every(Number.isSafeInteger))) {
        const results = rows.map(([sales, cogs, other, fixed]) => [
          sales - cogs,
          sales - cogs - other,
          sales - cogs - other - fixed,
        ])
        bridge.push(
          ...results.map(
            ([gross, contribution, profit], i) =>
              'Period ' +
              (i + 1) +
              ' gross profit ' +
              amount(gross) +
              ' (' +
              percent(gross / rows[i][0]) +
              '), contribution ' +
              amount(contribution) +
              ', operating income ' +
              amount(profit) +
              '.',
          ),
        )
        bridge.push(
          'Revenue changed by ' +
            amount(rows[1][0] - rows[0][0]) +
            ', cost of goods by ' +
            amount(rows[1][1] - rows[0][1]) +
            ', other variable costs by ' +
            amount(rows[1][2] - rows[0][2]) +
            ' and overhead by ' +
            amount(rows[1][3] - rows[0][3]) +
            '.',
          'Gross profit changed by ' +
            amount(results[1][0] - results[0][0]) +
            (results[0][0] > 0 ? ' (' + percent(results[1][0] / results[0][0] - 1) + ')' : '') +
            '.',
          'Reconciled operating income change ' +
            amount(results[1][2] - results[0][2]) +
            '. Assumes exclusive cost buckets and no other operating expenses.',
        )
      }
    }
    return bridge
  }
  return []
}

/** Let the model propose an investigation. The figures displayed to owners are
 * generated by the same local calculation that supplied the assignment. */
export function financialReport(lines: string[]) {
  if (lines[0]?.startsWith('Revenue parity')) return lines.slice(0, -1)
  if (lines.some((s) => s.startsWith('Reconciled operating'))) return lines.slice(1)
  return []
}
export function withFigures(report: string[], draft: string) {
  if (!report.length) return draft
  // An income bridge establishes movements, not causes. Keep proposed
  // investigations out of the statement itself and discard narrative restatements.
  const bridge = report.some((line) => line.startsWith('Reconciled operating'))
  const prose = draft
    .split(/\n+/)
    .map((s) => s.trim().replace(/^[*#\- ]*(?:\d+[.)]\s+)?/, ''))
    .filter(
      (s) =>
        s.length > 20 &&
        (bridge ||
          (/^(?:compare|check|review|ask|measure|segment|test|track|monitor|hold|limit|estimate|collect|request|verify|inspect|avoid|stop)\b/i.test(
            s,
          ) &&
            !/\b(?:always|never|permanent\w*|irreversible|guarantee\w*|cannot be reversed|will|certainly|already)\b/i.test(
              s,
            ))) &&
        (!bridge ||
          (/^(?:compare|inspect|review|test|verify|check|ask|break down|reconcile|collect|validate|request|measure|segment)\b/i.test(
            s,
          ) &&
            !/\b(?:rose|fell|grew|remained|stable|changed|increased|decreased|caused|driven|was|were)\b/i.test(
              s,
            ))) &&
        !/[\d$%=×÷]|(?:parity|break.even|unit contribution|formula|margin (?:is|equals)|operating income (?:is|equals))\b/i.test(
          s,
        ),
    )
  const parity = report[0].startsWith('Revenue')
  if (parity) {
    const action = report.some((line) => line.includes('non-positive'))
      ? 'A larger unprofitable cohort can deepen losses. Verify marginal service costs before expanding exposure.'
      : 'Test on comparable new prospects before broadening the offer. Track paid conversion, churn and acquisition costs over the same period. Stop if contribution per eligible prospect falls after support and acquisition. Check existing accounts separately for migration losses.'
    const inquiry = prose.find((s) => /^(?:request|ask|verify|collect|inspect)\b/i.test(s))
    return [
      '**Calculated from supplied inputs**',
      ...report,
      '**Next steps**',
      action,
      ...(inquiry ? [inquiry] : []),
    ].join('\n\n')
  }
  const next = prose.length
    ? prose.slice(0, 5).join('\n\n')
    : 'Compare changes in item mix, supplier invoices and acquisition costs before attributing the change to a particular cause.'
  return ['**Calculated from supplied inputs**', ...report, '**Next steps**', next].join('\n\n')
}

export function missingStatements(text: string, context: string, calculations: string[]) {
  return (
    calculations.length === 1 &&
    calculations[0].startsWith('Compare matched periods') &&
    !/[$€£]\s*\d|\d+\s*%|\d{3,}\s*(?:units|dollars)|\b(?:cogs|revenue|profit|costs?|expenses?)\s*(?:[:=]|of|was|is)\s*[\d,.]+/i.test(
      text + ' ' + context,
    )
  )
}

export const diagnostic = [
  'I need the figures for two comparable periods to explain the change. Can you share sales, units, discounts, returns, direct costs, other variable expenses and overhead by product or customer segment?',
  'I would reconcile the change in operating profit to revenue less the changes in direct costs, other variable costs and overhead. I’d check whether a shift to lower-margin sales, higher fulfillment costs, acquisition costs or staffing accounts for the gap.',
  'Until those figures reconcile, these are possible explanations. No cause has been verified.',
].join('\n\n')
