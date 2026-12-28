import { useState } from 'react'
import { at, baseline, display, projectMonth, signed, usd, type Statement, type Assumptions } from './analysis'

export function Scenario({ s }: { s: Statement }) {
  const [a, update] = useState<Assumptions>(baseline)
  const [lost, remove] = useState('')
  const [avoid, save] = useState(false)
  if (s.revenue <= 0) return <p>Post positive net sales to create a baseline.</p>
  const reset = () => {
    update(baseline)
    remove('')
    save(false)
  }
  const range = (
    key: keyof Assumptions,
    label: string,
    min: number,
    max: number,
    suffix = '%',
    dollars = false,
  ) => (
    <label className="field" key={key}>
      <span className="fin-heading">
        {label}
        <strong>{dollars ? usd(a[key]) : a[key] + suffix}</strong>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        value={a[key]}
        step={dollars ? 100 : 1}
        onChange={(e) => update({ ...a, [key]: Number(e.target.value) })}
      />
    </label>
  )
  let projection: ReturnType<typeof projectMonth> | undefined,
    error = ''
  try {
    projection = projectMonth(s, a, lost, avoid)
  } catch (e) {
    error = (e as Error).message
  }
  const possibleLoss = [...s.segments]
    .filter(([, x]) => x.revenue > 0 && x.revenue <= s.revenue)
    .sort(([, x], [, y]) => y.revenue - x.revenue)
  const relevant = s.rows.filter((x) =>
    x.kind === 'expense' ? x.measurement === 'confirmed' : ['Revenue', 'Refunds'].includes(x.metric),
  )
  return (
    <div className="stack">
      <div className="fin-heading">
        <h2>Hypothetical month</h2>
        <button className="btn" onClick={reset}>
          Reset assumptions
        </button>
      </div>
      <p className="muted">
        Posted baseline · {s.period} · {usd(s.revenue)} net sales · {usd(s.profit)} operating profit. Scenarios
        leave the journal unchanged.
      </p>
      {projection ? (
        <div className="fin-panel stack" aria-live="polite">
          <div className="fin-scenario-grid">
            <span>Price sensitivity</span>
            {projection.cases.map((x) => (
              <strong key={x.name}>
                {x.name}
                <small>
                  {x.variation > 0 ? '+' : ''}
                  {x.variation}%
                </small>
              </strong>
            ))}
          </div>
          {(
            [
              ['Net sales', 'sales'],
              ['Contribution', 'contribution'],
              ['Operating profit', 'profit'],
              ['Cash after costs', 'cash'],
            ] as const
          ).map(([name, key]) => (
            <div key={key} className="fin-scenario-grid">
              <span>{name}</span>
              {projection.cases.map((x) => (
                <strong key={x.name} className={x[key] < 0 ? 'fin-warn' : ''}>
                  {usd(x[key])}
                </strong>
              ))}
            </div>
          ))}
          <div className="fin-heading">
            <span>Base profit change · {signed(projection.base.profit - s.profit)}</span>
            <span>
              Break-even sales ·{' '}
              {projection.base.breakEven === undefined ? 'Unavailable' : usd(projection.base.breakEven)}
            </span>
          </div>
          <p className="muted">
            Each case holds volume and costs constant and varies the realized price around the base case. These are
            sensitivities without assigned probabilities.
          </p>
        </div>
      ) : (
        <p role="alert">{error}</p>
      )}
      <div className="fin-fields fin-two">
        {range('price', 'Price change', -100, 100)}
        {range('volume', 'Demand change', -100, 200)}
        {range('capacity', 'Capacity change', -100, 200)}
        {range('retained', 'Retained demand', 0, 100)}
        {range('staff', 'Additional employees', 0, 50, '')}
        {range('perEmployee', 'Cost per hire per month', 0, 2000000, '', true)}
        {range(
          'fixed',
          'Fixed cost change',
          -Math.min(Math.max(0, s.operating - s.variable), 10000000),
          10000000,
          '',
          true,
        )}
        {range('collection', 'Collected this month', 0, 100)}
        {range('range', 'Price sensitivity', 0, 50)}
        <label className="field">
          Customer or segment lost
          <select
            value={lost}
            onChange={(e) => {
              remove(e.target.value)
              save(false)
            }}
          >
            <option value="">No customer loss</option>
            {possibleLoss.map(([name, x]) => (
              <option key={name} value={name}>
                {name} · {usd(x.revenue)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {lost && (
        <label className="row">
          <input type="checkbox" checked={avoid} onChange={(e) => save(e.target.checked)} />
          Remove this segment’s direct costs as well
        </label>
      )}
      {projection && (
        <>
          <h3>Risks and assumptions</h3>
          {projection.risks.map((x) => (
            <p key={x}>{x}</p>
          ))}
          <p className="muted">
            The base case uses {usd(projection.delivery)} in direct and variable costs and {usd(projection.fixed)}{' '}
            in fixed costs. Retained orders are capped at capacity. Direct and variable costs scale with volume.
            Hiring adds cost only. Set extra capacity separately. Cash assumes same-month payment of all costs and
            excludes opening cash, taxes, financing and older receivables.
          </p>
        </>
      )}
      <details>
        <summary>Baseline evidence · {relevant.length} journal lines</summary>
        {relevant.map((x) => (
          <div key={x.id} className="fin-line">
            <span>
              {at(x).slice(0, 10)} · {x.segment} · {x.kind === 'outcome' ? x.metric : x.category} ·{' '}
              {x.sourceReference}
            </span>
            <strong>{display(x)}</strong>
          </div>
        ))}
        <p>
          Collections, reported subtotals and unconfirmed expenses stay outside the baseline. The collection
          percentage is an assumption, since cash receipts may relate to earlier sales.
        </p>
      </details>
    </div>
  )
}
