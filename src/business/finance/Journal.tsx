import { useState } from 'react'
import { log, uid } from '../../model'
import { edit, toast, useOrg } from '../../store'
import {
  categories,
  countMetrics,
  financeSchema,
  financialMetrics,
  isFinancial,
  type Entry,
  type Expense,
  type Outcome,
} from './schema'
import { at, display, parseMoney } from './analysis'

export function RecordForm({
  cancel,
  done,
  credit,
}: {
  cancel: () => void
  done: (period: string) => void
  credit?: Expense
}) {
  const org = useOrg()
  const [kind, changeKind] = useState<'expense' | 'outcome'>(credit ? 'expense' : 'outcome')
  const [metric, setMetric] = useState<Outcome['metric']>('Revenue')
  const [measurement, setMeasurement] = useState<Expense['measurement']>('confirmed')
  const [error, fail] = useState('')
  const reconcile = !!credit && credit.measurement !== 'confirmed'
  const expense = kind === 'expense',
    money = expense || isFinancial(metric)
  return (
    <form
      className="fin-panel stack"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const field = (k: string) => String(data.get(k) || '').trim()
        try {
          const base = {
            id: uid(),
            organizationId: org.id,
            sourceReference: field('source'),
            recordedAt: new Date().toISOString(),
            segment: credit?.segment ?? (field('segment') || 'General'),
            employeeId: credit?.employeeId || field('employee') || undefined,
            assignmentId: credit?.assignmentId || field('assignment') || undefined,
            projectId: credit?.projectId || field('project') || undefined,
            note: field('note') || undefined,
          }
          const date = new Date(field('date') + 'T12:00:00Z').toISOString()
          const record: Entry = expense
            ? {
                ...base,
                kind: 'expense',
                category: credit?.category ?? (field('category') as Expense['category']),
                currency: 'USD',
                measurement,
                occurredAt: date,
                provider: credit?.provider ?? field('provider'),
                amount: measurement === 'unknown' ? undefined : parseMoney(field('amount')),
                refundOf: reconcile ? undefined : credit?.id,
                confirms: reconcile ? credit.id : undefined,
              }
            : {
                ...base,
                kind: 'outcome',
                metric,
                value: money ? parseMoney(field('amount')) : Number(field('amount')),
                unit: money ? 'USD cents' : 'count',
                observedAt: date,
                attributionConfidence: (field('confidence') as Outcome['attributionConfidence']) || undefined,
                attributionMethod: (field('method') as Outcome['attributionMethod']) || undefined,
              }
          const entries = org.finance?.entries || []
          if (
            entries.some(
              (e) =>
                e.sourceReference === base.sourceReference &&
                e.organizationId === org.id &&
                e.kind === record.kind &&
                (record.kind === 'expense' || (e.kind === 'outcome' && record.metric === e.metric)),
            )
          )
            throw Error('Reference already used. Enter a unique invoice line or observation ID.')
          const validated = financeSchema.safeParse({ entries: [...entries, record] })
          if (!validated.success) throw Error(validated.error.issues[0].message)
          edit((o) => {
            if (o.id !== org.id) throw Error('Company changed. Try again.')
            o.finance = validated.data
            log(
              o,
              'Recorded ' +
                (record.kind === 'expense' ? record.category : record.metric) +
                ' · ' +
                display(record),
              'Finance',
              record.employeeId,
              record.id,
            )
          })
          toast('Journal updated.')
          done(date.slice(0, 7))
        } catch (e) {
          fail((e as Error).message)
        }
      }}
    >
      <div className="fin-heading">
        <h2>
          {credit
            ? (reconcile ? 'Confirm cost for ' : 'Record refund for ') + credit.provider
            : 'Add a financial record'}
        </h2>
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
      </div>
      <div className="fin-fields">
        {!credit && (
          <label className="field">
            Record type
            <select value={kind} onChange={(e) => changeKind(e.target.value as typeof kind)}>
              <option value="outcome">Revenue or outcome</option>
              <option value="expense">Operating expense</option>
            </select>
          </label>
        )}
        {!credit &&
          (expense ? (
            <label className="field">
              Category
              <select name="category">
                {categories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="field">
              Metric
              <select value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)}>
                <optgroup label="USD">
                  {financialMetrics.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </optgroup>
                <optgroup label="Count">
                  {countMetrics.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </optgroup>
              </select>
            </label>
          ))}
        {expense && !credit && (
          <>
            <label className="field">
              Provider
              <input name="provider" required maxLength={200} />
            </label>
            <label className="field">
              Measurement
              <select value={measurement} onChange={(e) => setMeasurement(e.target.value as typeof measurement)}>
                <option value="confirmed">Confirmed</option>
                <option value="estimated">Estimated</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>
          </>
        )}
        {(!expense || measurement !== 'unknown') && (
          <label className="field">
            {reconcile
              ? 'Confirmed cost (USD)'
              : credit
                ? 'Refund (USD)'
                : money
                  ? 'Amount (USD)'
                  : 'Observed count'}
            <input
              key={String(money)}
              required
              inputMode={money ? 'decimal' : 'numeric'}
              name="amount"
              pattern={money ? '[0-9]+([.][0-9]{1,2})?' : '[0-9]+'}
              placeholder={money ? '0.00' : '0'}
            />
          </label>
        )}
        <label className="field">
          Date
          <input
            type="date"
            name="date"
            required
            defaultValue={reconcile ? credit.occurredAt.slice(0, 10) : new Date().toISOString().slice(0, 10)}
            max={new Date().toISOString().slice(0, 10)}
          />
        </label>
        {!credit && (
          <label className="field">
            Customer or segment
            <input name="segment" maxLength={200} placeholder="General" />
          </label>
        )}
        <label className="field">
          Source reference
          <input name="source" required maxLength={200} placeholder="Invoice or report line" />
        </label>
      </div>
      <p className="muted">
        {expense
          ? 'Direct costs reduce gross profit. Variable operations reduce contribution. All other expenses are fixed in scenarios.'
          : 'Enter each outcome once. Only Revenue and Refunds affect net sales. Other metrics are supporting observations.'}
      </p>
      {!credit && (
        <details>
          <summary>Link work or describe the evidence</summary>
          <div className="fin-fields">
            <label className="field">
              Employee
              <select name="employee">
                <option value="">No employee link</option>
                {org.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Assignment
              <select name="assignment">
                <option value="">No assignment link</option>
                {org.tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Project ID
              <input name="project" maxLength={200} list="journal-projects" />
              <datalist id="journal-projects">
                {org.objectives.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </datalist>
            </label>
            {!expense && (
              <>
                <label className="field">
                  Attribution
                  <select name="method">
                    <option>Linked work</option>
                    <option>Owner assessment</option>
                    <option>Source attribution</option>
                  </select>
                </label>
                <label className="field">
                  Confidence
                  <select name="confidence">
                    <option>Unassessed</option>
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>
                </label>
              </>
            )}
            <label className="field">
              Evidence notes
              <textarea name="note" maxLength={600} />
            </label>
          </div>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <div>
        <button className="primary" type="submit">
          Post record
        </button>
      </div>
    </form>
  )
}

export function Journal({ rows, refund }: { rows: Entry[]; refund?: (e: Expense) => void }) {
  const org = useOrg()
  const [search, find] = useState('')
  const [limit, more] = useState(50)
  const visible = rows
    .filter((x) =>
      [
        x.segment,
        x.sourceReference,
        x.kind === 'expense' ? x.provider + ' ' + x.category : x.metric,
        x.projectId,
        x.note,
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => at(b).localeCompare(at(a)))
  return (
    <div className="stack">
      <div className="fin-heading">
        <h2>{visible.length} journal records</h2>
        <input
          aria-label="Search journal"
          type="search"
          placeholder="Search sources or segments"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      {visible.slice(0, limit).map((x) => (
        <details key={x.id} className="fin-record">
          <summary>
            <span>{at(x).slice(0, 10)}</span>
            <strong>
              {x.kind === 'expense' ? x.category : x.metric}
              {x.kind === 'expense' && x.refundOf ? ' · credit' : ''}
            </strong>
            <span>{x.segment}</span>
            <span>{x.kind === 'expense' ? x.measurement : 'observed'}</span>
            <b>{display(x)}</b>
          </summary>
          <p>
            {x.kind === 'expense' ? x.provider + ' · ' : ''}
            {x.sourceReference} · Posted {x.recordedAt.slice(0, 10)}
          </p>
          {x.employeeId && (
            <p>Employee · {org.employees.find((e) => e.id === x.employeeId)?.name || x.employeeId}</p>
          )}
          {x.projectId && <p>Project · {x.projectId}</p>}
          {x.assignmentId && <p>Assignment · {x.assignmentId}</p>}
          {x.kind === 'outcome' && x.employeeId && (
            <p>
              {x.attributionMethod || 'Association'} · {x.attributionConfidence || 'Unassessed'} confidence
            </p>
          )}
          {x.note && <p>{x.note}</p>}
          {x.kind === 'expense' && x.confirms && <p>Confirms · {x.confirms}</p>}
          {refund &&
            x.kind === 'expense' &&
            !x.refundOf &&
            !org.finance?.entries.some((row) => row.kind === 'expense' && row.confirms === x.id) && (
              <button className="btn" onClick={() => refund(x)}>
                {x.measurement === 'confirmed' ? 'Record refund' : 'Confirm expense'}
              </button>
            )}
        </details>
      ))}
      {visible.length > limit && (
        <button className="btn" onClick={() => more(limit + 50)}>
          Show more
        </button>
      )}
    </div>
  )
}
