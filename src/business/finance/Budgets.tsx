import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { BudgetStatus } from '../../../electron/runtime/budget'
import { useOrg, toast, flush, useApp } from '../../store'
import { runtimeCall } from '../../runtime/client'
import { usesHermes } from '../../operations/execution'
import { policySchema, periods, scopes, type BudgetRule } from './schema'
import { decimal, parseMoney, usd } from './analysis'

type Change = Record<string, unknown>
type Send = (data: Change, done?: () => void) => void
type Charge = BudgetStatus['rows'][number]

function PolicyForm({ data, send, busy }: { data: BudgetStatus; send: Send; busy: boolean }) {
  const org = useOrg()
  const [rules, update] = useState(data.policy.rules)
  const [strict, toggle] = useState(data.policy.strict)
  const [rate, price] = useState(decimal(data.policy.localCents))
  const [scope, choose] = useState<BudgetRule['scope']>('company')
  const [error, fail] = useState('')
  const [editing, setEditing] = useState(false)
  const targetChoices =
    scope === 'employee'
      ? org.employees.map((x) => [x.id, x.name])
      : scope === 'department'
        ? [...new Set(org.employees.map((e) => e.department).filter((v): v is string => !!v))].map((x) => [x, x])
        : scope === 'assignment'
          ? org.tasks.filter((x) => !x.parentId).map((x) => [x.id, x.title])
          : []
  const name = (r: BudgetRule) =>
    r.scope === 'employee'
      ? org.employees.find((x) => x.id === r.target)?.name || r.target
      : r.scope === 'assignment'
        ? org.tasks.find((x) => x.id === r.target)?.title || r.target || 'Every root assignment'
        : r.target || org.name
  const save = () => {
    try {
      const policy = policySchema.safeParse({ strict, localCents: parseMoney(rate), rules })
      if (!policy.success) throw Error(policy.error.issues[0].message)
      send({ action: 'configure', policy: policy.data, revision: data.revision }, () => {
        setEditing(false)
        toast('Execution policy saved.')
      })
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <div className="fin-panel stack">
      <div className="fin-heading">
        <h2>{data.policy.strict ? 'Strict limits' : 'Monitoring only'} · execution host</h2>
        {!editing && (
          <button className="btn" onClick={() => setEditing(true)}>
            Edit limits
          </button>
        )}
      </div>
      <p>
        Local model estimate per dispatch ·{' '}
        {data.policy.localCents ? usd(data.policy.localCents) : 'No rate assigned'}. Model limits here are
        independent of onboarding and department planning figures.
      </p>
      {editing ? (
        <fieldset className="stack" disabled={busy}>
          <label className="row">
            <input type="checkbox" checked={strict} onChange={(e) => toggle(e.target.checked)} /> Enforce limits
            before model work starts
          </label>
          <p className="muted">
            Strict mode holds providers without a guaranteed maximum, including hosted models. Local loopback
            Ollama work uses your per-dispatch estimate, including failed calls. New limits apply to future
            dispatches. Existing costs stay in the balance.
          </p>
          <label className="field">
            Local dispatch estimate in USD
            <input value={rate} inputMode="decimal" onChange={(e) => price(e.target.value)} />
          </label>
          {rules.map((r, i) => (
            <div className="fin-heading" key={i}>
              <span>
                {r.scope} · {name(r)} · {r.period} · {usd(r.limitCents)}
              </span>
              <button
                className="btn"
                type="button"
                onClick={() => update(rules.filter((_, index) => index !== i))}
              >
                Remove
              </button>
            </div>
          ))}
          <form
            className="fin-fields"
            onSubmit={(e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              try {
                const rule = {
                  scope,
                  target: String(fields.get('target') || '').trim() || undefined,
                  period: fields.get('period') as BudgetRule['period'],
                  limitCents: parseMoney(String(fields.get('amount'))),
                }
                if (rules.some((r) => r.scope === scope && r.target === rule.target && r.period === rule.period))
                  throw Error('Remove the existing rule for this scope and period first.')
                if (scope !== 'assignment' && scope !== 'company' && !rule.target)
                  throw Error('Choose a target first.')
                update([...rules, rule])
                fail('')
              } catch (err) {
                fail((err as Error).message)
              }
            }}
          >
            <label className="field">
              Budget scope
              <select value={scope} onChange={(e) => choose(e.target.value as typeof scope)}>
                {scopes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {scope !== 'company' &&
              (scope === 'project' ? (
                <label className="field">
                  Project ID
                  <input required name="target" maxLength={200} list="budget-projects" />
                  <datalist id="budget-projects">
                    {org.objectives.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </datalist>
                </label>
              ) : (
                <label className="field">
                  {scope} target
                  <select key={scope} name="target" required={scope !== 'assignment'}>
                    {scope === 'assignment' && <option value="">Every root assignment</option>}
                    {targetChoices.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            <label className="field">
              Limit period
              <select name="period" defaultValue="month">
                {periods.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Cap in USD
              <input name="amount" inputMode="decimal" required placeholder="0.00" />
            </label>
            <button type="submit" className="btn">
              Add rule
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button className="primary" type="button" onClick={save}>
              Save limits
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                update(data.policy.rules)
                toggle(data.policy.strict)
                price(decimal(data.policy.localCents))
                setEditing(false)
                fail('')
              }}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      ) : (
        <>
          {data.limits.map((r, i) => {
            const warning = r.unpriced > 0 || (r.period !== 'event' && r.used >= Math.ceil((r.limitCents * 4) / 5))
            return (
              <div key={i} className="stack">
                <div className="fin-heading">
                  <span>
                    {name(r)} · {r.scope} / {r.period}
                  </span>
                  <strong className={warning ? 'fin-warn' : ''}>
                    {r.period === 'event'
                      ? 'Per dispatch'
                      : (r.scope === 'assignment' && !r.target ? 'Highest use ' : '') + usd(r.used) + ' of'}{' '}
                    {usd(r.limitCents)} {r.unpriced ? ' · Unpriced exposure' : ''}
                  </strong>
                </div>
                {r.period !== 'event' && (
                  <meter
                    max={Math.max(1, r.limitCents)}
                    min={0}
                    high={Math.max(1, r.limitCents * 0.8)}
                    optimum={0}
                    value={r.used}
                    aria-label={r.scope + ' ' + r.period + ' spend'}
                  />
                )}
              </div>
            )
          })}
          <p className="muted">
            {data.policy.strict
              ? 'Every matching limit must pass. Unpriced remote work is held.'
              : 'No monetary blocks. Charges can exceed displayed limits.'}{' '}
            Day and month boundaries use UTC. Weeks start on Monday. Assignment limits include delegated work.
          </p>
        </>
      )}
    </div>
  )
}

function Reconcile({ row, send, busy }: { row: Charge; send: Send; busy: boolean }) {
  const [error, fail] = useState('')
  return (
    <form
      className="fin-fields"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        try {
          const amountCents = parseMoney(String(form.get('net')))
          send(
            {
              action: 'reconcile',
              attemptId: row.attemptId,
              revision: row.revision,
              amountCents,
              reason: form.get('reason'),
              reference: form.get('reference'),
            },
            () => toast('Charge reconciled.'),
          )
        } catch (err) {
          fail((err as Error).message)
        }
      }}
    >
      <label className="field">
        Reason
        <select name="reason">
          <option value="invoice">Invoice or statement</option>
          <option value="correction">Usage correction</option>
          {row.measurement === 'confirmed' && <option value="refund">Refund</option>}
        </select>
      </label>
      <label className="field">
        Confirmed net amount in USD
        <input name="net" inputMode="decimal" required placeholder="After all credits" />
      </label>
      <label className="field">
        Evidence reference
        <input name="reference" maxLength={200} required placeholder="Invoice line or credit note" />
      </label>
      <button className="btn" disabled={busy}>
        Confirm net cost
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

export function Budgets() {
  const org = useOrg(),
    client = useQueryClient()
  const [cursor, page] = useState<number>()
  const enabled = usesHermes(org)
  const queryKey = ['finance', org.id]
  const q = useQuery({
    queryKey: [...queryKey, cursor],
    queryFn: () => runtimeCall<BudgetStatus>('budget', { orgId: org.id, action: 'status', before: cursor }),
    enabled,
    retry: false,
    gcTime: 0,
    refetchInterval: 15000,
  })
  const mutation = useMutation({
    mutationFn: async (data: Change) => {
      await flush()
      if (useApp.getState().ws.active !== org.id || useApp.getState().saveError)
        throw Error('Save this company before changing model limits.')
      return runtimeCall<BudgetStatus>('budget', { ...data, orgId: org.id })
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey })
    },
  })
  if (!enabled)
    return (
      <p className="muted">
        Open a company connected to the execution service to view model costs and enforce dispatch limits. Journal
        and scenario tools work without a provider.
      </p>
    )
  const send: Send = (data, done) => mutation.mutate(data, { onSuccess: done })
  const d = q.data,
    busy = mutation.isPending
  if (!d)
    return q.isError ? (
      <div className="stack">
        <p role="alert">{q.error.message}</p>
        <div>
          <button className="btn" onClick={() => void q.refetch()}>
            Retry
          </button>
        </div>
      </div>
    ) : (
      <p>Reading execution costs…</p>
    )
  const { totals: t } = d
  return (
    <div className="stack">
      <div className="fin-heading">
        <h2>Model costs · all time</h2>
        <button className="btn" disabled={q.isFetching} onClick={() => void q.refetch()}>
          Refresh
        </button>
      </div>
      {q.error && <p role="alert">Showing a previous snapshot. {q.error.message}</p>}
      {(t.unpriced > 0 || t.unknown > 0) && (
        <p className="fin-warn">
          {t.unpriced} unbounded dispatches · {usd(t.unknown)} held for missing cost reports. Check provider
          statements before recording net costs.
        </p>
      )}
      <div className="fin-stats">
        {[
          ['Confirmed', usd(t.confirmed)],
          ['Estimated', usd(t.estimated)],
          ['Reserved', usd(t.reserved)],
          ['Dispatches', t.turns.toLocaleString()],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p className="muted">
        {t.tokens.toLocaleString()} reported tokens · {t.missingUsage} dispatches without token counts.
        {t.unrated > 0 && ' ' + t.unrated + ' local dispatches have no cost estimate.'} This ledger stays separate
        from the owner journal.
      </p>
      {d.byEmployee?.length > 0 && (
        <details>
          <summary>Model costs by employee</summary>
          {d.byEmployee.map((row) => (
            <div key={row.employeeId} className="fin-line">
              <strong>{org.employees.find((e) => e.id === row.employeeId)?.name || row.employeeId}</strong>
              <span>
                {usd(row.confirmed)} confirmed · {usd(row.estimated)} estimated · {row.open} open or unknown
              </span>
            </div>
          ))}
        </details>
      )}
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      <PolicyForm key={d.revision} data={d} send={send} busy={busy} />
      {d.held.length > 0 && (
        <div className="fin-panel stack">
          <h2>Budget holds · {d.held.length}</h2>
          {d.held.map((j) => (
            <div key={j.id} className="fin-heading">
              <div>
                <strong>{j.title}</strong>
                <p>{j.reason}</p>
              </div>
              <button className="btn" disabled={busy} onClick={() => send({ action: 'resume', taskId: j.id })}>
                Recheck and resume
              </button>
            </div>
          ))}
        </div>
      )}
      <details>
        <summary>Financial activity · latest {d.audit.length}</summary>
        {d.audit.map((a, i) => (
          <div key={i} className="fin-line">
            <span>{new Date(a.at).toLocaleString()}</span>
            <span>{a.detail}</span>
          </div>
        ))}
      </details>
      <h2>Dispatches</h2>
      {!d.rows.length && <p className="muted">No model dispatches recorded.</p>}
      {d.rows.map((row) => (
        <details key={row.attemptId + row.revision} className="fin-record">
          <summary>
            <span>{new Date(row.occurredAt).toLocaleDateString()}</span>
            <strong>{org.employees.find((e) => e.id === row.employeeId)?.name || row.employeeId}</strong>
            <span>{row.provider}</span>
            <span>{row.measurement}</span>
            <b>
              {row.amountCents != null
                ? usd(row.amountCents)
                : row.category === 'Local model use' && !row.boundCents
                  ? 'No rate'
                  : row.boundCents != null
                    ? usd(row.boundCents) + ' held'
                    : 'Unpriced'}
            </b>
          </summary>
          <p>
            {row.model} · {row.usage == null ? 'Usage unavailable' : row.usage.toLocaleString() + ' tokens'} ·{' '}
            {row.department || 'No department'}
          </p>
          <p>
            Assignment · {row.assignmentId} {row.projectId && ' · Project ' + row.projectId}
          </p>
          <p>
            Dispatch · {row.attemptId} {row.sourceReference && ' · ' + row.sourceReference}
          </p>
          {row.measurement !== 'reserved' && <Reconcile row={row} send={send} busy={busy} />}
        </details>
      ))}
      <div className="row">
        {cursor && (
          <button className="btn" onClick={() => page(undefined)}>
            Latest dispatches
          </button>
        )}
        {d.next && (
          <button className="btn" onClick={() => page(d.next)}>
            Older dispatches
          </button>
        )}
      </div>
    </div>
  )
}
