import { useState } from 'react'
import { useOrg } from '../../store'
import { usesHermes } from '../../operations/execution'
import { useLiveJobs } from '../../runtime/client'
import { Editor, type Draft } from '../../intelligence/Editor'
import { useRecords } from '../../intelligence/data'
import { at, pct, statement, usd } from './analysis'
import type { Entry } from './schema'

const rates = [
  ['Opportunity conversion', 'Customers won', 'Qualified opportunities'],
  ['Retention', 'Customers retained', 'Renewals due'],
  ['Support resolution', 'Tickets resolved', 'Tickets received'],
  ['Quality', 'Quality checks passed', 'Quality checks'],
  ['Citation accuracy', 'Accurate citations', 'Citations checked'],
]
function rate(value: number | undefined, total: number | undefined) {
  return value === undefined || total === undefined || total <= 0
    ? '—'
    : value > total
      ? 'Check cohorts'
      : pct(value, total)
}
export function Outcomes({ rows, period }: { rows: Entry[]; period: string }) {
  const org = useOrg()
  const jobs = useLiveJobs(org.id)
  const [person, pick] = useState('')
  const employee = org.employees.find((x) => x.id === person)
  const journal = statement(
    rows.filter((x) => !person || x.employeeId === person),
    period,
  )
  const selected = jobs.filter(
    (j) => (!person || j.employeeId === person) && new Date(j.created).toISOString().slice(0, 7) === period,
  )
  const finished = selected.filter((j) => j.status === 'completed')
  const due = finished.filter((j) => j.deadline)
  const onTime = due.filter((j) => j.updated <= j.deadline!)
  const failures = selected.filter((j) => j.status === 'failed')
  const retries = selected.filter((j) => j.attempt > 1)
  const m = journal.metrics
  const role = employee?.role || ''
  const coaching = [
    ...(failures.length || retries.length
      ? [
          'Inspect the first failure and compare repeated attempts. Review permission, source quality and worker availability before changing training.',
        ]
      : []),
    ...(due.length > onTime.length
      ? [
          'Break late assignments into a checkpoint and a smaller final handoff. Compare delivery dates next month.',
        ]
      : []),
    ...(m.get('Unsupported claims') || m.get('Errors')
      ? [
          'Review unsupported claims against the original records. Require a source citation and verify a sample of the next five deliverables.',
        ]
      : []),
    ...(m.get('Regressions')
      ? ['Add a regression test for each reopened issue and link the passing result to the fix.']
      : []),
    ...(m.get('Revisions')
      ? ['Look for recurring review comments. Agree on acceptance criteria before the next assignment.']
      : []),
  ]
  const skills = /sales|growth/i.test(role)
    ? 'qualified meetings, accepted outreach and downstream conversions'
    : /engineer|developer/i.test(role)
      ? 'passing tests, regressions and verified fixes'
      : /research/i.test(role)
        ? 'verified sources, citation checks and unsupported claims'
        : /support/i.test(role)
          ? 'resolved tickets, appropriate escalations and customer feedback'
          : 'accepted deliverables, quality checks and owner interventions'
  return (
    <div className="stack">
      <div className="fin-heading">
        <h2>Outcomes and performance</h2>
        <select aria-label="Review employee" value={person} onChange={(e) => pick(e.target.value)}>
          <option value="">All employees</option>
          {org.employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </div>
      <p className="muted">
        Records linked to an employee show association. They cannot establish individual credit for revenue. Rates
        require observations for the same cohort and period.
      </p>
      <div className="fin-stats">
        {rates.map(([label, a, b]) => (
          <div key={a}>
            <span>{label}</span>
            <strong>{rate(m.get(a), m.get(b))}</strong>
          </div>
        ))}
      </div>
      {selected.length > 0 && (
        <>
          <h3>Model assignments created in {period}</h3>
          <div className="fin-line">
            <span>Completed</span>
            <span>
              {finished.length} of {selected.length}
            </span>
          </div>
          <div className="fin-line">
            <span>Completed by deadline</span>
            <span>{due.length ? onTime.length + ' of ' + due.length : 'No dated completions'}</span>
          </div>
          <div className="fin-line">
            <span>Failed assignments / multiple dispatches</span>
            <span>
              {failures.length} / {retries.length}
            </span>
          </div>
        </>
      )}
      <div className="fin-line">
        <span>Confirmed journal expenses</span>
        <span>{usd(journal.direct + journal.operating)}</span>
      </div>
      {journal.rows
        .filter((x) => x.kind === 'outcome')
        .map(
          (x) =>
            x.kind === 'outcome' && (
              <div className="fin-line" key={x.id}>
                <span>
                  {x.metric} · {at(x).slice(0, 10)} · {x.sourceReference}
                </span>
                <span>{x.unit === 'count' ? x.value : usd(x.value)}</span>
              </div>
            ),
        )}
      <div className="fin-panel stack">
        <h3>{employee ? employee.name + ' · ' + employee.role : 'Review plan'}</h3>
        {coaching.map((text) => (
          <p key={text}>{text}</p>
        ))}
        <p>
          Track {skills}. Compare like-for-like assignments and keep the review criteria constant across months.
        </p>
      </div>
    </div>
  )
}

export function Experiments() {
  const org = useOrg()
  if (!usesHermes(org))
    return (
      <p className="muted">Open a live organization to propose experiments and record results in Intelligence.</p>
    )
  return <ExperimentReview />
}
function ExperimentReview() {
  const query = useRecords()
  const [draft, edit] = useState<Draft>()
  if (draft) return <Editor draft={draft} done={() => edit(undefined)} cancel={() => edit(undefined)} />
  const records = query.data?.records.filter((x) => x.kind === 'experiment') || []
  return (
    <div className="stack">
      <div className="fin-heading">
        <h2>Commercial experiments</h2>
        <button className="btn" onClick={() => edit({ seed: { kind: 'experiment', scope: 'company' } })}>
          New experiment
        </button>
      </div>
      <p className="muted">
        Set your baseline and thresholds before recording observations. Approve proposed experiments in
        Intelligence. The experiment budget documents a plan. It does not authorize spending or launch external
        campaigns.
      </p>
      {query.error && <p role="alert">{query.error.message}</p>}
      {records.map((r) => (
        <div key={r.id} className="fin-panel stack">
          <div className="fin-heading">
            <strong>{r.title}</strong>
            <span>
              {r.status} · {r.experimentOutcome || 'planned'}
            </span>
          </div>
          <p>{r.text}</p>
          {r.experiment && (
            <>
              <p>
                {r.experiment.method} · {r.experiment.metric} ·{' '}
                {r.experiment.direction === 'decrease' ? 'at most' : 'at least'} {r.experiment.successThreshold}
              </p>
              <p>
                {r.experiment.observations?.length || 0} observations ·{' '}
                {r.experiment.conclusion || 'No conclusion recorded'}
              </p>
            </>
          )}
          <div>
            <button className="btn" onClick={() => edit({ record: r, seed: r })}>
              Review or add observations
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
