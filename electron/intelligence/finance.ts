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
      ' change in paid customer-months (' +
      amount(oldPrice) +
      ' / ' +
      amount(newPrice) +
      ' − 1), assuming unchanged mix, collections and time horizon.',
  ]
  let margin: number | undefined
  if (unitCost === undefined)
    lines.push(
      'Contribution parity is (old price − variable cost) / (new price − variable cost) − 1. Unit cost is unknown.',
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
    /\bfrom\s+\$?([\d,]+(?:\.\d{1,2})?)\s+(?:down\s+|up\s+)?to\s+\$?([\d,]+(?:\.\d{1,2})?)(?![\d.]\d)/i.exec(text)
  if (pair && /pric\w*|subscription|monthly|fee|rate|plan|discount|charge/i.test(text)) {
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
