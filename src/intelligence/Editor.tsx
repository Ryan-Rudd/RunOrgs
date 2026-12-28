import { useState } from 'react'
import {
  memoryCategories,
  memoryKinds,
  memoryScopes,
  type MemoryInput,
  type MemoryKind,
  type MemoryRecord,
  type MemoryScope,
} from '../intelligence-types'
import { label, targets, useRecordAction, verifiedKinds } from './data'
import { formValue, localDate, skillLists } from './form'
import { useOrg } from '../store'

type Value = string | number | undefined
function field(name: string, title: string, value?: Value, required = false, max = 500, rows = 0, locked = false) {
  const props = { name, required, maxLength: max, defaultValue: value ?? '', readOnly: locked }
  return (
    <label className="field" key={name}>
      {title}
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </label>
  )
}
function quantity(name: string, title: string, value?: number, required = false, locked = false) {
  return (
    <label className="field">
      {title}
      <input
        name={name}
        type="number"
        required={required}
        readOnly={locked}
        step={name === 'durationDays' ? 1 : 'any'}
        min={name === 'budget' || name === 'confidence' ? 0 : name === 'durationDays' ? 1 : undefined}
        max={name === 'confidence' ? 1 : undefined}
        defaultValue={value ?? ''}
      />
    </label>
  )
}
function date(name: string, title: string, value?: number) {
  return (
    <label className="field">
      {title}
      <input
        name={name}
        type="date"
        max={name === 'expiresAt' ? undefined : localDate(Date.now())}
        defaultValue={localDate(value)}
      />
    </label>
  )
}

export type Draft = { record?: MemoryRecord; seed: Partial<MemoryInput> }
export function Editor({
  draft,
  done,
  cancel,
}: {
  draft: Draft
  done: (r?: MemoryRecord) => void
  cancel: () => void
}) {
  const org = useOrg(),
    action = useRecordAction()
  const { record, seed } = draft
  const [kind, choose] = useState<MemoryKind>(seed.kind || 'assumption'),
    [scope, share] = useState<MemoryScope>(seed.scope || 'company')
  const options = targets(org, scope)
  const verified = verifiedKinds.includes(kind)
  const evidence = seed.evidence
  const locked = kind === 'experiment' && !!record?.experiment?.observations?.length
  return (
    <form
      className="intel-form stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (action.isPending) return
        const input = formValue(new FormData(e.currentTarget), kind, scope, record)
        action.mutate(
          { action: 'save', input, ...(record ? { id: record.id, expectedVersion: record.version } : {}) },
          { onSuccess: (result) => done(result.record) },
        )
      }}
    >
      <div className="row intel-wrap">
        <h2 className="grow">{record ? 'Edit ' + kind : 'New ' + kind}</h2>
        <button className="btn" type="button" onClick={cancel} disabled={action.isPending}>
          Cancel
        </button>
      </div>
      <p className="muted">
        Review this record before employees use it. Keep credentials and sensitive personal information out of
        these fields.
      </p>
      <div className="intel-grid">
        <label className="field">
          Record type
          <select value={kind} disabled={!!record} onChange={(e) => choose(e.target.value as MemoryKind)}>
            {memoryKinds.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Topic
          <select name="category" defaultValue={seed.category || ''}>
            <option value="">General</option>
            {memoryCategories.map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Scope
          <select value={scope} onChange={(e) => share(e.target.value as MemoryScope)}>
            {memoryScopes.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </label>
        {scope !== 'company' && (
          <label className="field">
            {label(scope)}
            <select
              name="target"
              key={scope}
              required
              defaultValue={scope === seed.scope ? seed.target || '' : ''}
            >
              <option value="">{options.length ? 'Choose ' + scope : 'No active ' + scope + ' available'}</option>
              {options.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {field('title', 'Title', seed.title, true, 160)}
      {field(
        'text',
        kind === 'experiment' ? 'Hypothesis' : kind === 'skill' ? 'Purpose' : 'Statement',
        seed.text,
        true,
        4096,
        3,
        locked,
      )}
      {kind === 'experiment' && <Experiment record={record} locked={locked} />}
      {kind === 'skill' && <Skill seed={seed} />}
      {kind === 'correction' && (
        <>
          {field('original', 'Original approach', seed.correction?.original, true, 1000)}
          {field('corrected', 'Correction', seed.correction?.corrected, true, 1000)}
          {field('reason', 'Reason', seed.correction?.reason, true, 1000)}
          {field('inputs', 'Relevant inputs', seed.correction?.inputs)}
          {field('validation', 'How to validate', seed.correction?.validation)}
        </>
      )}
      {verified && (
        <p className="muted">Approval requires a source, a verification date and an evidence summary.</p>
      )}
      <div className="intel-grid">
        {field('source', 'Source', seed.source)}
        {date('verifiedAt', 'Verified on', seed.verifiedAt)}
        {quantity('confidence', 'Confidence (0–1)', seed.confidence)}
        {date('expiresAt', 'Expires on', seed.expiresAt)}
      </div>
      {field('impact', 'Potential impact', seed.impact)}
      {seed.experimentId && <input name="experimentId" type="hidden" value={seed.experimentId} />}
      <details className="intel-disclosure" open={verified || !!evidence}>
        <summary>Supporting evidence</summary>
        <div className="stack">
          {field('summary', 'Evidence summary', evidence?.summary, false, 1600, 3)}
          <div className="intel-grid">
            {field('url', 'Source URL', evidence?.url, false, 1200)}
            <label className="field">
              Evidence strength
              <select name="strength" defaultValue={evidence?.strength || ''}>
                <option value="">Unrated</option>
                {['weak', 'moderate', 'strong'].map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
            {date('publishedAt', 'Published on', evidence?.publishedAt)}
            {date('retrievedAt', 'Retrieved on', evidence?.retrievedAt)}
          </div>
          {field('conflicting', 'Conflicting evidence', evidence?.conflicting, false, 1000)}
          {field('limitations', 'Limitations', evidence?.limitations, false, 1000)}
          {field('recommendation', 'Recommendation', evidence?.recommendation, false, 1000)}
        </div>
      </details>
      {action.error && (
        <p className="danger" role="alert">
          {action.error.message}
        </p>
      )}
      <div className="row intel-wrap">
        <button className="primary" disabled={action.isPending}>
          {action.isPending ? 'Saving…' : 'Save for review'}
        </button>
        <button className="btn" type="button" onClick={cancel} disabled={action.isPending}>
          Discard
        </button>
        {record?.status === 'approved' && <small className="muted">A new version will need approval.</small>}
      </div>
    </form>
  )
}

function Skill({ seed }: { seed: Partial<MemoryInput> }) {
  const skill = seed.skill
  return (
    <>
      {field('competency', 'Professional competency', skill?.competency, true)}
      <p className="muted">
        Enter one item per line. Tools and permissions here describe requirements and do not grant access.
      </p>
      {field('procedure', 'Procedure', skill?.procedure.join('\n'), true, 12000, 4)}
      {field('verification', 'Verification checks', skill?.verification.join('\n'), true, 12000, 3)}
      <details className="intel-disclosure">
        <summary>Examples, applicability and requirements</summary>
        <div className="intel-grid">
          {(Object.keys(skillLists) as (keyof typeof skillLists)[])
            .slice(2)
            .map((key) => field(key, skillLists[key], skill?.[key]?.join('\n'), false, 12000, 2))}
        </div>
      </details>
      <h3>Record a manual test</h3>
      <small className="muted">
        Test the procedure before approval. Retest after editing the steps or requirements.
      </small>
      <div className="intel-grid">
        {field('testResult', 'Test performed and result')}
        <label className="field">
          Outcome
          <select name="testOutcome">
            <option value="failed">Failed</option>
            <option value="passed">Passed</option>
          </select>
        </label>
      </div>
      {!!skill?.tests?.length && (
        <label className="row">
          <input type="checkbox" name="resetTests" />
          Save without tests for retesting
        </label>
      )}
    </>
  )
}

function Experiment({ record, locked }: { record?: MemoryRecord; locked: boolean }) {
  const e = record?.experiment
  return (
    <>
      <p className="muted">
        Save the plan before logging observations. The plan stays fixed once results are recorded. A budget here
        does not authorize spending.
      </p>
      {field('objective', 'Business objective', e?.objective, true, 500, 0, locked)}
      {field('method', 'Proposed method', e?.method, true, 1200, 2, locked)}
      <div className="intel-grid">
        {field('metric', 'Outcome metric', e?.metric, true, 500, 0, locked)}
        <label className="field">
          Desired change
          <select name="direction" defaultValue={e?.direction || 'increase'}>
            {['increase', 'decrease']
              .filter((d) => !locked || d === (e?.direction || 'increase'))
              .map((d) => (
                <option key={d} value={d}>
                  {label(d)}
                </option>
              ))}
          </select>
        </label>
        {quantity('successThreshold', 'Success threshold', e?.successThreshold, true, locked)}
        {quantity('failureThreshold', 'Failure threshold', e?.failureThreshold, false, locked)}
        {quantity('baseline', 'Baseline', e?.baseline, false, locked)}
        {quantity('budget', 'Budget', e?.budget, false, locked)}
        {quantity('durationDays', 'Duration in days', e?.durationDays, false, locked)}
        {field('channel', 'Channel', e?.channel, false, 500, 0, locked)}
        {field('segment', 'Customer segment', e?.segment, false, 500, 0, locked)}
        {field('offer', 'Offer', e?.offer, false, 500, 0, locked)}
      </div>
      {record && (
        <>
          <h3>Add an observation</h3>
          <div className="intel-grid">
            {quantity('reading', 'Observed value')}
            {field('readingNote', 'Observation notes')}
          </div>
          {field(
            'experimentLimitations',
            'Limitations, one per line',
            e?.limitations?.join('\n'),
            false,
            12000,
            2,
          )}
          {field('conclusion', 'Conclusion', e?.conclusion, false, 1000)}
          {field('next', 'Recommended decision', e?.recommendation, false, 1000)}
        </>
      )}
    </>
  )
}
