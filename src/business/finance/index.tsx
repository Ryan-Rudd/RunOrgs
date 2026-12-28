import { useState } from 'react'
import { Download, Plus } from 'lucide-react'
import { saveText, useOrg } from '../../store'
import { compare, month, pct, signed, statement, usd, type Statement } from './analysis'
import { exampleJournal, question } from './fixture'
import { renderReport } from './report'
import { Budgets } from './Budgets'
import { Journal, RecordForm } from './Journal'
import { Scenario } from './Scenario'
import { Outcomes, Experiments } from './Review'
import { taskMonth } from './performance'
import type { Expense } from './schema'
import './finance.css'

const sections = ['Results', 'Journal', 'Model budgets', 'Scenarios', 'Outcomes', 'Experiments'] as const
type Section = (typeof sections)[number]
export function Finance() {
  const org = useOrg()
  return <Workspace key={org.id} />
}
function Workspace() {
  const org = useOrg()
  const [section, select] = useState<Section>('Results')
  const [sample, preview] = useState(false)
  const [form, record] = useState<true | Expense>()
  const [period, choose] = useState('')
  const [compareTo, prior] = useState('')
  const rows = sample ? exampleJournal() : (org.finance?.entries || []).filter((x) => x.organizationId === org.id)
  const cohortMonths =
    section === 'Outcomes' && !org.demo
      ? org.tasks
          .filter((t) => t.data?.live === true)
          .map(taskMonth)
          .filter(Boolean)
      : []
  const months = [...new Set([...rows.map(month), ...cohortMonths])].sort().reverse()
  const active = months.includes(period) ? period : months[0] || new Date().toISOString().slice(0, 7)
  const earlier = months.filter((m) => m < active)
  const previous = earlier.includes(compareTo) ? compareTo : earlier[0]
  const s = statement(rows, active)
  const independent = section === 'Model budgets' || section === 'Experiments'
  const toggle = () => {
    preview(!sample)
    choose('')
    prior('')
    record(undefined)
  }
  return (
    <div className="fin-root stack">
      <div className="fin-heading">
        <nav aria-label="Finance sections">
          {sections.map((tab) => (
            <button
              key={tab}
              aria-current={tab === section ? 'page' : undefined}
              onClick={() => {
                select(tab)
                record(undefined)
                if (tab === 'Model budgets' || tab === 'Experiments' || tab === 'Outcomes') preview(false)
              }}
            >
              {tab}
            </button>
          ))}
        </nav>
        {!sample && !independent && !form && (
          <button className="primary row" onClick={() => record(true)}>
            <Plus size={14} />
            Add record
          </button>
        )}
      </div>
      {form ? (
        <RecordForm
          credit={form === true ? undefined : form}
          cancel={() => record(undefined)}
          done={(m) => {
            choose(m)
            record(undefined)
            select('Journal')
          }}
        />
      ) : section === 'Model budgets' ? (
        <Budgets />
      ) : section === 'Experiments' ? (
        <Experiments />
      ) : (
        <>
          <div className="fin-heading">
            <div className="row">
              {months.length > 0 && (
                <select aria-label="Journal month" value={active} onChange={(e) => choose(e.target.value)}>
                  {months.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              )}
              {section === 'Results' && previous && (
                <>
                  <span className="muted">vs</span>
                  <select aria-label="Compare with" value={previous} onChange={(e) => prior(e.target.value)}>
                    {earlier.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </>
              )}
              <span className="muted">{sample ? 'Fictional journal' : 'Owner journal'} · USD</span>
            </div>
            {section !== 'Outcomes' && (
              <button className="btn" onClick={toggle}>
                {sample ? 'Return to company' : 'Explore example'}
              </button>
            )}
          </div>
          {sample && (
            <p className="fin-warn">
              Fictional dispatch service · Read-only example. No records are added to {org.name}.
            </p>
          )}
          {section === 'Outcomes' ? (
            <Outcomes rows={rows} period={active} />
          ) : !rows.length ? (
            <div className="fin-panel stack">
              <h2>Start with a month of sales and expenses</h2>
              <p>
                Post revenue and direct costs against the same customer segments. Add operating expenses with their
                source references. A second month unlocks a breakdown of changes in profit.
              </p>
              <p className="muted">
                Model usage and dispatch limits live in Model budgets. Costs enter this journal only when you post
                a record.
              </p>
              <div>
                <button className="btn" onClick={() => select('Model budgets')}>
                  View model budgets
                </button>
              </div>
            </div>
          ) : section === 'Journal' ? (
            <Journal rows={s.rows} refund={sample ? undefined : record} />
          ) : (
            <>
              {s.warnings.length > 0 && <p className="fin-warn">{s.warnings.join(' ')}</p>}
              {section === 'Scenarios' ? (
                <Scenario key={active + String(sample)} s={s} />
              ) : (
                <Results s={s} before={previous ? statement(rows, previous) : undefined} sample={sample} />
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
function Results({ s, before, sample }: { s: Statement; before?: Statement; sample: boolean }) {
  let analysis: ReturnType<typeof compare>
  try {
    analysis = before && compare(before, s)
  } catch {
    return (
      <p role="alert">
        The comparison exceeds the safe monetary range. Review near-zero segment revenue and large adjustments in
        the journal.
      </p>
    )
  }
  const metrics = [
    ['Net sales', 'revenue'],
    ['Gross profit', 'gross'],
    ['Operating expenses', 'operating'],
    ['Operating profit', 'profit'],
  ] as const
  return (
    <div className="stack">
      <div className="fin-stats">
        {metrics.map(([name, key]) => (
          <div key={name}>
            <span>{name}</span>
            <strong>{usd(s[key])}</strong>
            {before && <small className="muted">{signed(s[key] - before[key])}</small>}
          </div>
        ))}
      </div>
      <div className="fin-heading">
        <span>Gross margin · {pct(s.gross, s.revenue)}</span>
        <span>Contribution · {usd(s.contribution)}</span>
        <span>Operating margin · {pct(s.profit, s.revenue)}</span>
      </div>
      {analysis && before ? (
        <>
          <div className="fin-panel stack">
            <div className="fin-heading">
              <h2>What changed profit?</h2>
              <button
                className="btn row"
                onClick={() =>
                  saveText(
                    'profit-' + s.period + '.md',
                    renderReport(
                      before,
                      s,
                      sample
                        ? 'Dispatch service profitability · Fictional case D'
                        : 'Operating results · ' + s.period,
                      sample ? question : undefined,
                    ),
                  )
                }
              >
                <Download size={14} />
                Export report
              </button>
            </div>
            <p>{analysis.summary}</p>
            {analysis.bridge.map((row) => (
              <div key={row.name} className="fin-driver">
                <span>{row.name}</span>
                <span aria-hidden="true">
                  <i
                    className={row.value < 0 ? 'negative' : ''}
                    style={{
                      width:
                        (Math.abs(row.value) / Math.max(1, ...analysis.bridge.map((r) => Math.abs(r.value)))) *
                          50 +
                        '%',
                    }}
                  />
                </span>
                <strong>{signed(row.value)}</strong>
              </div>
            ))}
            <div className="fin-line">
              <strong>Operating profit change</strong>
              <strong>{signed(analysis.delta)}</strong>
            </div>
          </div>
          <h3>Where to investigate</h3>
          {analysis.drivers.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <p className="muted">{analysis.limitations.join(' ')}</p>
        </>
      ) : (
        <p className="muted">Post two months with positive net sales to compare margins and export a report.</p>
      )}
      <h3>Customer segments</h3>
      {[...s.segments].map(([name, x]) => (
        <div className="fin-line" key={name}>
          <strong>{name}</strong>
          <span>
            {usd(x.revenue)} · {pct(x.revenue - x.direct, x.revenue)} gross margin
          </span>
        </div>
      ))}
      <h3>Operating expenses</h3>
      {[...s.overhead].map(([name, cost]) => (
        <div className="fin-line" key={name}>
          <span>{name}</span>
          <span>{usd(cost)}</span>
        </div>
      ))}
      <p className="muted">
        {s.rows.length} owner records. Only confirmed journal expenses enter operating results. Provider
        reservations and estimates are separate.
      </p>
    </div>
  )
}
