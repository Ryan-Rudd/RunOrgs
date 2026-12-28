import { useState } from 'react'
import { open, useOrg } from '../../store'
import { usesHermes } from '../../operations/execution'
import { runtimeCall } from '../../runtime/client'
import { Editor, type Draft } from '../../intelligence/Editor'
import { useRecords } from '../../intelligence/data'
import { at, display, pct, statement, usd } from './analysis'
import type { BudgetStatus } from '../../../electron/runtime/budget'
import { useInfiniteQuery } from '@tanstack/react-query'
import { displayText } from '../../runtime/presentation'
import { investigate, previousMonth } from './performance'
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
  const live = usesHermes(org)
  const costs = useInfiniteQuery({
    queryKey: ['assignment-costs', org.id],
    enabled: live,
    retry: false,
    gcTime: 0,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      runtimeCall<BudgetStatus>('budget', { orgId: org.id, action: 'status', before: pageParam }),
    getNextPageParam: (page) => page.next,
  })
  const charges = costs.data?.pages.flatMap((x) => x.rows) || []
  const [person, pick] = useState('')
  const employee = org.employees.find((x) => x.id === person)
  const journal = statement(
    rows.filter((x) => !person || x.employeeId === person),
    period,
  )
  const prior = previousMonth(period)
  const current = investigate(org.id, org.tasks, person, period, rows, charges)
  const earlier = investigate(org.id, org.tasks, person, prior, rows, charges)
  const previous = statement(
    rows.filter((x) => !person || x.employeeId === person),
    prior,
  )
  const { items: selected, finished, dated: due, onTime, failures, review, repeated } = current
  const cost = current.cost
  const m = journal.metrics
  const role = employee?.role || ''
  const coaching = [
    ...(review.length
      ? [
          'Review the flagged deliverables before counting them as accepted. Record the acceptance decision and any revisions against the assignment.',
        ]
      : []),
    ...(repeated.length
      ? [
          'Reproduce the repeated error on a small task. Correct the source issue before running another full assignment.',
        ]
      : []),
    ...(cost.unknown > 0
      ? ['Reconcile unknown model charges before comparing delivery costs across cohorts.']
      : []),
    ...(failures.length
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
            <small className="muted">
              {m.get(a) ?? '—'} / {m.get(b) ?? '—'} · {prior}{' '}
              {rate(previous.metrics.get(a), previous.metrics.get(b))}
            </small>
          </div>
        ))}
      </div>
      {live && (
        <div className="fin-panel stack">
          <div className="fin-heading">
            <h3>Assignments created in {period}</h3>
            <button className="btn" disabled={costs.isFetching} onClick={() => void costs.refetch()}>
              Refresh costs
            </button>
          </div>
          <p className="muted">
            Completion includes work awaiting quality review. Deadline performance uses the last recorded update of
            dated completions. Compare cohorts with similar time to finish.
          </p>
          <div className="fin-line">
            <span>
              Completed · {finished.length} of {selected.length}
            </span>
            <strong>
              {current.completion} · {prior} {earlier.completion}
            </strong>
          </div>
          <div className="fin-line">
            <span>
              By deadline · {onTime.length} of {due.length} dated completions
            </span>
            <strong>
              {current.onTimeRate} · {prior} {earlier.onTimeRate}
            </strong>
          </div>
          <div className="fin-line">
            <span>Failures · {failures.length}</span>
            <span>Needs review · {review.length}</span>
          </div>
          {repeated.map(([cause, count]) => (
            <p key={cause} className="fin-warn">
              {count} failures · {displayText(cause)}
            </p>
          ))}
          {costs.error && <p role="alert">Model costs unavailable. {costs.error.message}</p>}
          {costs.hasNextPage && (
            <div className="fin-heading">
              <span className="fin-warn">Partial dispatch history. Totals cover loaded records only.</span>
              <button className="btn" disabled={costs.isFetching} onClick={() => void costs.fetchNextPage()}>
                Load older dispatches
              </button>
            </div>
          )}
          {costs.data &&
            (cost.dispatches ? (
              <div className="stack">
                <strong>Model costs for these assignments</strong>
                <div className="fin-stats">
                  <div>
                    <span>Confirmed</span>
                    <strong>{usd(cost.confirmed)}</strong>
                  </div>
                  <div>
                    <span>Estimated</span>
                    <strong>{usd(cost.estimated)}</strong>
                  </div>
                  <div>
                    <span>Reserved</span>
                    <strong>{usd(cost.reserved)}</strong>
                  </div>
                  <div>
                    <span>Unknown</span>
                    <strong>{cost.unknown}</strong>
                  </div>
                </div>
                <p className="muted">
                  {cost.dispatches} dispatches over these assignments’ lifetimes. Confirmed and estimated costs
                  stay separate from journal expenses.
                </p>
              </div>
            ) : (
              <p className="muted">No matched model costs in the loaded history.</p>
            ))}
          {selected.map((x) => (
            <details key={x.task.id}>
              <summary>
                {displayText(x.task.title)} · {x.review ? 'Needs review' : x.status}
              </summary>
              <p>
                {org.employees.find((e) => e.id === x.task.employeeId)?.name || x.task.employeeId} ·{' '}
                {x.onTime === undefined ? 'No dated completion' : x.onTime ? 'By deadline' : 'Past deadline'}
              </p>
              {x.error && <p>{displayText(x.error)}</p>}
              {x.charges.map((d) => (
                <div className="fin-line" key={d.attemptId}>
                  <span>
                    {d.provider} · {d.sourceReference || d.attemptId}
                  </span>
                  <strong>
                    {d.measurement} ·{' '}
                    {d.amountCents != null
                      ? usd(d.amountCents)
                      : d.boundCents
                        ? usd(d.boundCents) + ' held'
                        : 'No amount'}
                  </strong>
                </div>
              ))}
              {x.records.map((r) => (
                <div className="fin-line" key={r.id}>
                  <span>
                    {at(r).slice(0, 10)} · {r.kind === 'expense' ? r.category + ' · ' + r.measurement : r.metric} ·{' '}
                    {r.sourceReference}
                  </span>
                  <strong>{display(r)}</strong>
                </div>
              ))}
              {!x.records.length && (
                <p>No linked journal evidence. Record an observed outcome or review before judging quality.</p>
              )}
              <button className="btn" onClick={() => open('task', x.task.id)}>
                Inspect assignment
              </button>
            </details>
          ))}
        </div>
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
