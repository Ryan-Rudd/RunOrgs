import { at, compare, display, pct, signed, usd, type Statement } from './analysis'
const clean = (s: string) => s.replace(/[\r\n|<>]/g, ' ').replace(/([\\*_`\[\]])/g, '\\$1')
export function renderReport(first: Statement, last: Statement, title: string, prompt?: string) {
  const analysis = compare(first, last)
  if (!analysis) throw Error('Both periods need positive net sales.')
  return [
    '# ' + clean(title),
    '',
    ...(prompt ? ['> ' + clean(prompt), ''] : []),
    analysis.summary,
    '',
    '## Monthly results',
    '',
    '| Posted USD | ' + first.period + ' | ' + last.period + ' | Change |',
    '| --- | ---: | ---: | ---: |',
    ...(
      [
        ['Net revenue', 'revenue'],
        ['Direct costs', 'direct'],
        ['Gross profit', 'gross'],
        ['Operating expenses', 'operating'],
        ['Operating profit', 'profit'],
      ] as const
    ).map(
      ([name, key]) => `| ${name} | ${usd(first[key])} | ${usd(last[key])} | ${signed(last[key] - first[key])} |`,
    ),
    '',
    'Operating margin moved from ' +
      pct(first.profit, first.revenue) +
      ' to ' +
      pct(last.profit, last.revenue) +
      '. Revenue excludes customer refunds. Collections and reported subtotals do not increase revenue.',
    '',
    '## Reconciliation of operating profit',
    '',
    '| Change | Effect |',
    '| --- | ---: |',
    ...analysis.bridge.map((row) => '| ' + row.name + ' | ' + signed(row.value) + ' |'),
    '| Total movement | ' + signed(analysis.delta) + ' |',
    '',
    'Sales growth uses the opening gross margin. Mix reprices the closing sales distribution at opening segment margins. The remaining gross profit change measures shifts within segments.',
    '',
    '| Segment | Opening sales | Closing sales | Opening GM | Closing GM | Change in gross profit |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...analysis.segments.map(
      ({ name, before: a, after: b, grossChange }) =>
        '| ' +
        clean(name) +
        ' | ' +
        usd(a.revenue) +
        ' | ' +
        usd(b.revenue) +
        ' | ' +
        pct(a.revenue - a.direct, a.revenue) +
        ' | ' +
        pct(b.revenue - b.direct, b.revenue) +
        ' | ' +
        signed(grossChange) +
        ' |',
    ),
    '',
    '| Operating cost | Change in expense |',
    '| --- | ---: |',
    ...analysis.expenses.map((row) => '| ' + clean(row.name) + ' | ' + signed(row.change) + ' |'),
    '',
    '## Decisions to investigate',
    '',
    ...analysis.drivers.map((x) => '- ' + clean(x)),
    '',
    '## Limits of this analysis',
    '',
    ...analysis.limitations.map((x) => '- ' + clean(x)),
    '',
    '## Journal and supporting references',
    '',
    '| Date | Segment | Entry | Source | Value | Status |',
    '| --- | --- | --- | --- | ---: | --- |',
    ...[...first.rows, ...last.rows].map(
      (x) =>
        '| ' +
        at(x).slice(0, 10) +
        ' | ' +
        clean(x.segment) +
        ' | ' +
        clean(x.kind === 'expense' ? x.category + ' · ' + x.provider : x.metric) +
        ' | ' +
        clean(x.sourceReference) +
        ' | ' +
        display(x) +
        ' | ' +
        (x.kind === 'expense' ? x.measurement : 'Owner record') +
        ' |',
    ),
    '',
    'Only confirmed expenses from the owner journal enter these calculations. The model dispatch ledger is separate. Verify source references before relying on the result.',
    '',
  ].join('\n')
}
