import { useState } from 'react'
import { Download, History, Pencil, RotateCcw } from 'lucide-react'
import type { MemoryRecord } from '../intelligence-types'
import { confirmAction, open, saveText, toast, useOrg } from '../store'
import { audience, label, useRecordAction, verifiedKinds } from './data'
import { Lines } from './Assignment'
import { exportProcedure, skillLists } from './form'
import type { Draft } from './Editor'

type Selection = (id?: string) => void
function time(n?: number) {
  return n ? new Date(n).toLocaleString() : undefined
}
function Facts({ rows }: { rows: [string, string | number | undefined][] }) {
  const values = rows.filter(([, value]) => value !== undefined && value !== '')
  return values.length ? (
    <dl className="intel-facts">
      {values.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ) : null
}
export function Status({ record: r }: { record: MemoryRecord }) {
  return (
    <span className="intel-status" data-state={r.status}>
      {label(r.status)}
    </span>
  )
}
export function RecordRow({ record: r, select }: { record: MemoryRecord; select: Selection }) {
  const org = useOrg()
  return (
    <button className="intel-item" onClick={() => select(r.id)}>
      <span className="grow">
        <strong>{r.title}</strong>
        <span className="intel-description">{r.text}</span>
        <small>
          {label(r.kind)} · {audience(org, r)}
          {r.category && ' · ' + label(r.category)}
          {r.experimentOutcome && ' · ' + label(r.experimentOutcome)}
          {r.conflicts.length > 0 && ' · Possible conflict'}
        </small>
      </span>
      <Status record={r} />
    </button>
  )
}

function Content({ record: r }: { record: MemoryRecord }) {
  const org = useOrg(),
    e = r.experiment,
    skill = r.skill,
    evidence = r.evidence,
    correction = r.correction
  return (
    <div className="stack">
      <p className="intel-body">{r.text}</p>
      <Facts
        rows={[
          ['Scope', audience(org, r)],
          ['Topic', r.category && label(r.category)],
          ['Source', r.source || label(r.author)],
          ['Confidence', r.confidence === undefined ? undefined : Math.round(r.confidence * 100) + '%'],
          ['Potential impact', r.impact],
          ['Verified', time(r.verifiedAt)],
          ['Expires', time(r.expiresAt)],
        ]}
      />
      {correction && (
        <Facts
          rows={[
            ['Original', correction.original],
            ['Correction', correction.corrected],
            ['Reason', correction.reason],
            ['Inputs', correction.inputs],
            ['Validation', correction.validation],
          ]}
        />
      )}
      {evidence && (
        <>
          <h3>Evidence</h3>
          <p>{evidence.summary}</p>
          <Facts
            rows={[
              ['URL', evidence.url],
              ['Published', time(evidence.publishedAt)],
              ['Accessed', time(evidence.retrievedAt)],
              ['Strength', evidence.strength && label(evidence.strength)],
              ['Conflicts', evidence.conflicting],
              ['Limitations', evidence.limitations],
              ['Recommendation', evidence.recommendation],
            ]}
          />
        </>
      )}
      {e && (
        <>
          <h3>Experiment · {label(r.experimentOutcome || 'planned')}</h3>
          <Facts
            rows={[
              ['Objective', e.objective],
              ['Method', e.method],
              ['Metric', e.metric],
              ['Goal', label(e.direction || 'increase')],
              ['Baseline', e.baseline],
              ['Success threshold', e.successThreshold],
              ['Failure threshold', e.failureThreshold],
              ['Budget', e.budget],
              ['Duration in days', e.durationDays],
              ['Channel', e.channel],
              ['Segment', e.segment],
              ['Offer', e.offer],
            ]}
          />
          {e.observations?.length ? (
            <>
              <h4>Observations</h4>
              <Lines
                items={e.observations.map((o) =>
                  [time(o.at), o.value, o.note].filter((v) => v !== undefined).join(' · '),
                )}
              />
              <small className="muted">
                The latest observation determines the threshold result. Check sample size and alternative
                explanations before drawing conclusions.
              </small>
              <Lines title="Limitations" items={e.limitations} />
              <Facts
                rows={[
                  ['Conclusion', e.conclusion],
                  ['Recommended decision', e.recommendation],
                ]}
              />
            </>
          ) : (
            <small className="muted">No observations yet. Edit the plan to record your first measurement.</small>
          )}
        </>
      )}
      {skill && (
        <>
          <h3>
            {skill.competency} · {label(r.skillStatus || 'draft')}
          </h3>
          {(Object.keys(skillLists) as (keyof typeof skillLists)[]).map((key) => (
            <Lines key={key} title={skillLists[key]} items={skill[key]} />
          ))}
          <Lines
            title="Manual tests"
            items={skill.tests?.map(
              (t) => (t.passed ? 'Passed' : 'Failed') + ' · ' + time(t.at) + ' · ' + t.result,
            )}
          />
        </>
      )}
    </div>
  )
}

export function RecordDetail({
  record: r,
  records,
  select,
  edit,
}: {
  record: MemoryRecord
  records: MemoryRecord[]
  select: Selection
  edit: (draft: Draft) => void
}) {
  const [versions, show] = useState<MemoryRecord[]>([])
  const action = useRecordAction(),
    org = useOrg()
  const related = records.filter(
    (x) => x.id === r.experimentId || x.experimentId === r.id || r.conflicts.includes(x.id),
  )
  function update(op: 'delete' | 'revoke' | 'approve' | 'rollback', version?: number) {
    const base = { id: r.id, expectedVersion: r.version }
    action.mutate(op === 'rollback' ? { ...base, action: op, version: version! } : { ...base, action: op }, {
      onSuccess: (result) => {
        show([])
        if (!result.record) select()
        toast(
          op === 'delete'
            ? 'Record deleted.'
            : op === 'rollback'
              ? 'Revision restored for review.'
              : op === 'approve'
                ? 'Approved.'
                : 'Revoked.',
        )
      },
    })
  }
  const missing =
    r.kind === 'skill' && !r.skill?.tests?.at(-1)?.passed
      ? 'Add a passing manual test before approval.'
      : verifiedKinds.includes(r.kind) && (!r.source || !r.verifiedAt || !r.evidence?.summary)
        ? 'Add a source, verification date and supporting evidence before approval.'
        : ''
  return (
    <div className="intel-detail stack">
      <div className="row intel-wrap">
        <span className="muted">
          {label(r.kind)} · v{r.version} · {label(r.author)} · {time(r.updated)}
        </span>
        <Status record={r} />
      </div>
      <h2>{r.title}</h2>
      <Content record={r} />
      {r.originJobId && org.tasks.some((t) => t.id === r.originJobId) && (
        <button className="btn" onClick={() => open('task', r.originJobId)}>
          View original assignment
        </button>
      )}
      {r.conflicts.length > 0 && (
        <p className="intel-warning">
          Review overlapping records below. Conflicting guidance can prevent employees from using either version.
        </p>
      )}
      {related.map((item) => (
        <RecordRow key={item.id} record={item} select={select} />
      ))}
      {r.status === 'pending' && (
        <p className="muted">
          {missing || 'Approval lets employees use this record within its scope when relevant to the assignment.'}
        </p>
      )}
      {action.error && (
        <p role="alert" className="danger">
          {action.error.message}
        </p>
      )}
      <div className="row intel-wrap">
        {r.status === 'pending' && (
          <button className="primary" disabled={action.isPending || !!missing} onClick={() => update('approve')}>
            Approve
          </button>
        )}
        <button className="btn" disabled={action.isPending} onClick={() => edit({ record: r, seed: r })}>
          <Pencil />
          {r.experiment ? 'Edit or add observation' : 'Edit'}
        </button>
        {r.kind === 'experiment' && r.status === 'approved' && (
          <button
            className="btn"
            onClick={() =>
              edit({
                seed: {
                  kind: 'decision',
                  title: 'Decision on ' + r.title,
                  scope: r.scope,
                  target: r.target,
                  experimentId: r.id,
                  source: r.title,
                },
              })
            }
          >
            Record a decision
          </button>
        )}
        <button
          className="btn"
          disabled={action.isPending}
          onClick={() => {
            if (versions.length) show([])
            else
              action.mutate({ action: 'history', id: r.id }, { onSuccess: (result) => show(result.history || []) })
          }}
        >
          <History />
          {versions.length ? 'Hide history' : 'Version history'}
        </button>
        {r.skill && (
          <button className="btn" onClick={() => saveText('procedure.json', exportProcedure(r))}>
            <Download />
            Export procedure
          </button>
        )}
        {(r.status === 'pending' || r.status === 'approved') && (
          <button className="btn" disabled={action.isPending} onClick={() => update('revoke')}>
            {r.status === 'approved' ? 'Revoke' : 'Reject'}
          </button>
        )}
        <button
          className="btn danger"
          disabled={action.isPending}
          onClick={() =>
            confirmAction(
              'Delete this record?',
              'This removes the record and its revisions. Existing assignments may still mention it.',
              () => update('delete'),
            )
          }
        >
          Delete
        </button>
      </div>
      {versions.map((v) => (
        <details className="intel-disclosure" key={v.version}>
          <summary>
            v{v.version} · {label(v.status)} · {time(v.updated)}
          </summary>
          <h3>{v.title}</h3>
          <Content record={v} />
          {v.version < r.version && (
            <button
              className="btn"
              disabled={action.isPending}
              onClick={() =>
                confirmAction(
                  'Restore version ' + v.version + '?',
                  'This version will replace the current record and require approval again.',
                  () => update('rollback', v.version),
                )
              }
            >
              <RotateCcw />
              Restore version {v.version}
            </button>
          )}
        </details>
      ))}
    </div>
  )
}
