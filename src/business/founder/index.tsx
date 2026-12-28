import { useState } from 'react'
import { ArrowDown, ArrowUp, UserPlus } from 'lucide-react'
import { Avatar } from '../../ui'
import { edit, go, open, toast, useOrg } from '../../store'
import { usesHermes } from '../../operations/execution'
import { useRecordAction, useRecords } from '../../intelligence/data'
import type { MemoryRecord } from '../../intelligence-types'
import { log } from '../../model'
import { openBusiness } from '../navigate'
import { Interview } from './Interview'
import { Kits } from './Kits'
import { establishPlan, evidenceStatus } from './plan'
import type { Assumption, FounderState } from './schema'
import { selectKit } from './catalog'
import './founder.css'

export function Founder() {
  const org = useOrg()
  if (!usesHermes(org)) return <p className="muted">Open a live organization to create a founder plan.</p>
  return (
    <div className="founder stack" key={org.id}>
      {org.founder ? <Plan plan={org.founder} /> : <Start />}
    </div>
  )
}

function Start() {
  const org = useOrg()
  const [starting, start] = useState(false)
  if (!starting)
    return (
      <>
        <h2>Founder brief</h2>
        <p>Plan the first test for {org.name}. Keep your current employees, permissions and objectives.</p>
        <div className="row">
          <button className="primary" onClick={() => start(true)}>
            Start founder interview
          </button>
          <button className="btn" onClick={() => open('appoint')}>
            Appoint employee
          </button>
        </div>
      </>
    )
  return (
    <Interview
      initial={{
        idea: org.description || '',
        name: org.name,
        goal: org.objective,
        existing: org.stage === 'Established',
      }}
      existingTeam
      onExit={() => start(false)}
      onComplete={(brief) =>
        edit((o) => {
          if (o.id !== org.id || o.founder) return
          establishPlan(o, brief)
          log(o, 'Prepared a founder brief', 'Business')
        })
      }
    />
  )
}

function Plan({ plan }: { plan: FounderState }) {
  const org = useOrg()
  const b = plan.brief
  const kit = selectKit(b.idea, b.kitId)
  const lead = plan.assignments[0]
  const person = (id?: string) => org.employees.find((e) => e.id === id && !e.archived)
  const review = (a: typeof lead) => open('assign', a.employeeId, 'founder:' + a.id)
  const budget = (n?: number) =>
    n === undefined ? 'Undecided' : n.toLocaleString() + ' ' + (org.currency || 'USD')
  function move(i: number, by: number) {
    edit((o) => {
      const rows = o.founder?.milestones
      if (!rows || !rows[i + by]) return
      const [row] = rows.splice(i, 1)
      rows.splice(i + by, 0, row)
    })
  }
  const fields: Record<string, string | undefined> = {
    Offer: b.idea,
    Customer: b.customer,
    Market: b.market,
    Problem: b.problem,
    Solution: b.solution,
    Resources: b.resources,
    Expertise: b.expertise,
    'Starting capital': budget(b.capital),
    'Monthly budget': budget(b.monthlyBudget),
    'Hours per day': String(b.hoursPerDay ?? 'Undecided'),
    Risk: b.risk,
    Assets: b.assets,
    'Existing customers': b.customers,
    Requirements: b.technical,
    'Planning kit': kit.name,
  }
  return (
    <>
      <div className="row">
        <h2 className="grow">Founder plan</h2>
        <button className="btn" onClick={() => open('appoint')}>
          <UserPlus />
          Appoint employee
        </button>
      </div>
      <p className="founder-goal">{b.goal || b.idea}</p>
      {b.existing && (
        <div className="row">
          <button className="btn" onClick={() => go('Integrations')}>
            Import business records
          </button>
          <span className="muted">In Owner tools, select Import a file to review the table locally.</span>
        </div>
      )}
      <div className="row muted founder-context">
        <span>{b.customer || 'Customer to verify'}</span>
        <span>·</span>
        <span>{b.market || 'Market open'}</span>
        <span>·</span>
        <span>Capital {budget(b.capital)}</span>
      </div>
      {lead && (
        <div className="founder-next">
          <div>
            <span className="biz-kicker">Next assignment</span>
            <h3>{lead.title}</h3>
            <p className="muted">
              Draft for {person(lead.employeeId)?.name || 'a new assignee'} · Starts only when you submit it.
            </p>
          </div>
          <button className="primary" onClick={() => review(lead)}>
            Review assignment
          </button>
        </div>
      )}
      <div className="row founder-heading">
        <h3 className="grow">Operating plan</h3>
        <button className="btn" onClick={() => openBusiness('projects')}>
          View projects
        </button>
      </div>
      <div className="founder-steps">
        {plan.milestones.map((m, i) => {
          const goal = org.objectives.find((o) => o.id === m.id)
          const status = String(goal?.data?.status || m.status)
          const owner = person(goal?.employeeId || m.employeeId)
          return (
            <div className="founder-stage" data-status={status} key={m.id}>
              <span className="founder-phase">
                <b>{status === 'Complete' ? '✓' : i + 1}</b>
                {m.phase}
              </span>
              <div>
                <strong>{goal?.name || m.title}</strong>
                <div className="row muted founder-owner">
                  {owner && <Avatar person={owner} size={18} />}
                  {owner?.name || 'Unassigned'}
                </div>
              </div>
              <select
                value={status}
                aria-label={m.phase + ' status'}
                onChange={(e) =>
                  edit((o) => {
                    const row = o.founder?.milestones.find((x) => x.id === m.id)
                    if (!row) return
                    row.status = e.target.value as typeof m.status
                    const project = o.objectives.find((g) => g.id === m.id)
                    if (project) project.data = { ...project.data, status: row.status }
                    log(o, m.phase + ' · ' + row.status, 'Milestone', m.employeeId, m.id)
                  })
                }
              >
                {Array.from(new Set(['Planned', 'Active', 'Complete', status])).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <div className="row">
                <button
                  className="btn"
                  disabled={!i}
                  aria-label={'Move ' + m.phase + ' up'}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp />
                </button>
                <button
                  className="btn"
                  disabled={i === plan.milestones.length - 1}
                  aria-label={'Move ' + m.phase + ' down'}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <details>
        <summary>Founder brief</summary>
        <dl>
          {Object.entries(fields)
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
        <p className="muted">
          Owner inputs and planning constraints only. No capital is authorized for spending here.
        </p>
      </details>
      <details>
        <summary>Opportunity assessment</summary>
        <p className="muted">
          Open research questions. Demand and commercial viability remain unverified until relevant evidence is
          collected.
        </p>
        {plan.assessment.map((a) => (
          <p key={a.topic}>
            <strong>{a.topic}</strong> · {a.question}
          </p>
        ))}
      </details>
      <details>
        <summary>Assumptions and validation</summary>
        <Evidence plan={plan} />
      </details>
      <details>
        <summary>Assignment drafts · {plan.assignments.length}</summary>
        {!lead && <p className="muted">Appoint an employee to prepare work for this company.</p>}
        {plan.assignments.map((a) => (
          <div className="stack founder-card" key={a.id}>
            <div className="row">
              <strong className="grow">{a.title}</strong>
              <button className="btn" onClick={() => review(a)}>
                Review for {person(a.employeeId)?.name || 'another employee'}
              </button>
            </div>
            <p>{a.instructions}</p>
          </div>
        ))}
      </details>
      <details>
        <summary>Business kits</summary>
        <Kits />
      </details>
    </>
  )
}

function Evidence({ plan }: { plan: FounderState }) {
  const org = useOrg(),
    query = useRecords(),
    mutation = useRecordAction()
  const records = query.data?.records || []
  const available = records.filter((r) => eligible(r))
  const experimentName = 'Demand test · ' + org.name.slice(0, 105)
  const previous = records.find((r) => r.kind === 'experiment' && r.title === experimentName)
  function eligible(r: MemoryRecord) {
    return (
      r.status === 'approved' &&
      r.scope === 'company' &&
      ['result', 'observation', 'fact'].includes(r.kind) &&
      r.source &&
      r.evidence?.summary &&
      r.verifiedAt &&
      (!r.expiresAt || r.expiresAt > Date.now())
    )
  }
  function updateClaim(a: Assumption, fn: (draft: Assumption) => void) {
    edit((o) => {
      const claim = o.founder?.assumptions.find((x) => x.id === a.id)
      if (!claim || o.id !== org.id) return
      fn(claim)
      claim.status = evidenceStatus(claim, records)
      log(o, claim.category + ' · ' + claim.status, 'Assumption', claim.responsibleEmployeeId, claim.id)
    })
  }
  return (
    <div className="stack">
      <p className="muted">
        Link approved company facts, observations or results from Intelligence. A repeated claim does not count as
        evidence.
      </p>
      <div className="row">
        <button className="btn" onClick={() => go('Intelligence')}>
          Open Intelligence
        </button>
        <button
          className="btn"
          disabled={!query.isSuccess || !!previous || mutation.isPending}
          onClick={() =>
            mutation.mutate(
              {
                action: 'save',
                input: {
                  kind: 'experiment',
                  scope: 'company',
                  title: experimentName,
                  text: plan.assumptions[0].statement,
                  category: 'customers',
                  source: 'Founder plan',
                  experiment: {
                    objective: 'Evaluate an explicitly priced pilot without spending.',
                    method:
                      'After separate owner approval, interview five eligible buyers. Record each refusal or dated willingness to proceed. Count no unanswered request as support.',
                    metric: 'Written pilot commitments from five eligible buyers',
                    successThreshold: 2,
                    failureThreshold: 0,
                    budget: 0,
                    direction: 'increase',
                  },
                },
              },
              { onSuccess: () => toast('Experiment proposed. Review the plan in Intelligence before use.') },
            )
          }
        >
          {previous ? 'Experiment · ' + previous.status : 'Propose pilot experiment'}
        </button>
      </div>
      <p className="muted">
        Proposed test · Seek two written commitments among five eligible buyers. Zero means stop. This creates a
        plan only.
      </p>
      {(mutation.isError || query.isError) && (
        <p role="alert">Couldn’t reach Intelligence. Reopen that workspace to retry.</p>
      )}
      {plan.assumptions.map((a) => {
        const status = evidenceStatus(a, records)
        const stale = [...a.evidence, ...a.contraryEvidence].filter(
          (id) => !available.some((r) => r.id + '@' + r.version === id),
        )
        return (
          <div className="founder-card stack" key={a.id}>
            <div className="row">
              <strong>{a.category}</strong>
              <span className="muted">
                {a.impact} impact · {query.isSuccess ? status : 'Evidence unavailable'}
              </span>
            </div>
            <p>{a.statement}</p>
            <p className="muted">{a.verificationMethod}</p>
            {available.map((r) => {
              const key = r.id + '@' + r.version
              return (
                <label className="field" key={key}>
                  {r.title} · v{r.version}
                  <small>
                    {r.source} · {r.evidence?.summary}
                  </small>
                  <select
                    value={
                      a.evidence.includes(key) ? 'supports' : a.contraryEvidence.includes(key) ? 'contradicts' : ''
                    }
                    onChange={(e) =>
                      updateClaim(a, (d) => {
                        d.evidence = d.evidence.filter((v) => v !== key)
                        d.contraryEvidence = d.contraryEvidence.filter((v) => v !== key)
                        if (e.target.value === 'supports') d.evidence.push(key)
                        if (e.target.value === 'contradicts') d.contraryEvidence.push(key)
                        d.status = 'unverified'
                      })
                    }
                  >
                    <option value="">Unlinked</option>
                    <option value="supports">Supports</option>
                    <option value="contradicts">Contradicts</option>
                  </select>
                </label>
              )
            })}
            {query.isSuccess && stale.length > 0 && (
              <button
                className="btn"
                onClick={() =>
                  updateClaim(a, (d) => {
                    d.evidence = d.evidence.filter((k) => !stale.includes(k))
                    d.contraryEvidence = d.contraryEvidence.filter((k) => !stale.includes(k))
                    d.status = 'unverified'
                  })
                }
              >
                Clear outdated references
              </button>
            )}
            {status === 'partially-supported' && (
              <button
                className="btn"
                onClick={() =>
                  updateClaim(a, (d) => {
                    d.status = 'supported'
                  })
                }
              >
                Confirm sufficient direct evidence
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
