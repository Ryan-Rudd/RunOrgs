import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowDownRight, Check, Plus, Trash2, Workflow } from 'lucide-react'
import type { Org } from '../../model'
import { categories, modes, operations, triggers, type Body, type Step, type Skill } from './schema'
import { defaults, fileStep, guidance, step } from './procedure'
import { fromZonedInput, zonedInput } from './clock'
export const available = (o: Org) => o.employees.filter((e) => !e.archived)
export const builtInTriggers = [
  'New document',
  'Spreadsheet update',
  'Approval decision',
  'Employee submission',
  'Deadline approaching',
  'Database record',
  'CRM record',
  'New customer',
  'Calendar event',
  'Support ticket',
  'Inventory change',
  'New invoice',
  'Project milestone',
]
export function TriggerNote({ body }: { body: Body }) {
  if (body.trigger === 'Recurring')
    return (
      <p>
        The execution service schedules an employee assignment. Enabling requires live service access, owner
        confirmation and Supervised or Delegated mode. Provider usage may apply.
      </p>
    )
  if (body.trigger === 'Manual')
    return <p>Runs only when requested. A computer replay requires owner control and separate approval.</p>
  return (
    <p>
      {builtInTriggers.includes(body.trigger)
        ? 'Workspace metadata triggers this workflow while the primary window is open and unlocked. Source contents are excluded.'
        : 'Submit an authorized event below. No external listener or third-party account is connected here.'}{' '}
      Event results stay in shadow mode for review.
    </p>
  )
}
function Timeline({ body, change }: { body: Body; change?: (next: Step[]) => void }) {
  const [add, setAdd] = useState<Step['kind']>('Draft')
  const rows = body.procedure
  function move(i: number, j: number) {
    const next = rows.slice()
    next.splice(j, 0, ...next.splice(i, 1))
    change?.(next)
  }
  return (
    <div className="au-flow">
      <div className="au-start">
        <Workflow /> {body.trigger}
      </div>
      {rows.map((s, i) => (
        <section className="au-step" key={i}>
          <div className="row">
            <span className="au-n">{i + 1}</span>
            {change ? (
              <select
                aria-label={'Step ' + (i + 1)}
                value={s.kind}
                onChange={(e) => {
                  const kind = e.target.value as Step['kind']
                  change(rows.map((r, j) => (i === j ? step(kind, defaults[kind]) : r)))
                }}
              >
                {operations.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            ) : (
              <strong>{s.kind}</strong>
            )}
            {change && (
              <>
                <button aria-label={'Move step ' + (i + 1) + ' up'} disabled={!i} onClick={() => move(i, i - 1)}>
                  <ArrowUp />
                </button>
                <button
                  aria-label={'Move step ' + (i + 1) + ' down'}
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  aria-label={'Remove step ' + (i + 1)}
                  disabled={rows.length === 1}
                  onClick={() => change(rows.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              </>
            )}
          </div>
          {change && defaults[s.kind] ? (
            <label>
              {guidance[s.kind]}
              <textarea
                rows={2}
                aria-label={'Step ' + (i + 1) + ' value'}
                value={s.value}
                maxLength={600}
                onChange={(e) => change(rows.map((r, j) => (i === j ? step(s.kind, e.target.value) : r)))}
              />
            </label>
          ) : s.kind === 'Branch' ? (
            <div className="au-branch">
              {s.value.split('|').map((v, j) => (
                <p key={j}>
                  <ArrowDownRight />
                  {['If current result contains ', 'Then ', 'Else '][j]}
                  {v}
                </p>
              ))}
            </div>
          ) : (
            <p>
              {s.value
                ? s.kind === 'Compare prices'
                  ? 'Flag changes of ' + s.value + '% or more'
                  : s.value
                : guidance[s.kind]}
            </p>
          )}
        </section>
      ))}
      {change && (
        <div className="row au-add">
          <select aria-label="New step" value={add} onChange={(e) => setAdd(e.target.value as Step['kind'])}>
            {operations.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <button
            className="btn"
            disabled={rows.length >= 24}
            onClick={() => {
              const review = rows.findIndex((r) => r.kind === 'Owner review')
              const next = rows.slice()
              next.splice(review < 0 || add === 'Notify owner' ? rows.length : review, 0, step(add, defaults[add]))
              change(next)
            }}
          >
            <Plus /> Add step
          </button>
        </div>
      )}
      <div className="au-start">
        <Check /> Finish · owner review
      </div>
    </div>
  )
}
export function Procedure({ body }: { body: Body }) {
  return <Timeline body={body} />
}
export function Editor({
  org,
  initial,
  editing,
  commit,
  cancel,
}: {
  org: Org
  initial: Body
  editing?: Skill
  commit: (b: Body) => void
  cancel: () => void
}) {
  const [body, set] = useState(initial)
  const zone = body.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const zones = [...new Set([zone, 'UTC', ...Intl.supportedValuesOf('timeZone')])]
  const patch = (values: Partial<Body>) => set((b) => ({ ...b, ...values }))
  const dependencies = org.automation?.skills.filter((s) => s.id !== editing?.id) ?? []
  return (
    <section className="au-editor">
      <div className="au-header">
        <h2>{editing ? 'Edit procedure' : 'Create skill'}</h2>
        <button className="btn" onClick={cancel}>
          Cancel
        </button>
        <button
          className="primary"
          onClick={() => commit(body.trigger === 'Recurring' ? { ...body, zone } : body)}
        >
          Save draft
        </button>
      </div>
      <div className="au-fields">
        <label>
          Skill name
          <input maxLength={96} value={body.name} onChange={(e) => patch({ name: e.target.value })} />
        </label>
        <label>
          Responsible employee
          <select value={body.employeeId} onChange={(e) => patch({ employeeId: e.target.value })}>
            {available(org).map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select value={body.category} onChange={(e) => patch({ category: e.target.value as Body['category'] })}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Authority ceiling
          <select value={body.mode} onChange={(e) => patch({ mode: e.target.value as Body['mode'] })}>
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Observe permits teaching and testing. Shadow produces local proposals. Assisted adds supervised computer
        replay. Higher levels can authorize live assignments within existing employee limits.
      </p>
      <label>
        Owner instructions
        <textarea
          maxLength={1200}
          value={body.description}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </label>
      <div className="au-fields">
        <label>
          Trigger
          <select
            value={body.trigger}
            onChange={(e) => patch({ trigger: e.target.value as Body['trigger'], filter: '', delayMinutes: 0 })}
          >
            {triggers.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {body.trigger === 'Recurring' ? (
          <>
            <label>
              First run
              <input
                type="datetime-local"
                value={zonedInput(body.due, zone)}
                onChange={(e) => patch({ due: fromZonedInput(e.target.value, zone), zone })}
              />
            </label>
            <label>
              Time zone
              <select
                value={zone}
                onChange={(e) =>
                  patch({
                    zone: e.target.value,
                    due: fromZonedInput(zonedInput(body.due, zone), e.target.value),
                  })
                }
              >
                {zones.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {!Number.isFinite(body.due) && <p role="alert">Choose a valid time in this zone.</p>}
            <label>
              Maximum runs
              <input
                type="number"
                min={1}
                max={10000}
                value={body.maxRuns ?? 10}
                onChange={(e) => patch({ maxRuns: Number(e.target.value) })}
              />
            </label>
            <label>
              Model turns per run, including delegated work
              <input
                type="number"
                min={1}
                max={250}
                value={body.runTurns ?? 20}
                onChange={(e) => patch({ runTurns: Number(e.target.value) })}
              />
            </label>
            <label>
              Minutes per run, including waits
              <input
                type="number"
                min={1}
                max={1440}
                value={body.runMinutes ?? 15}
                onChange={(e) => patch({ runMinutes: Number(e.target.value) })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={!!body.useDesktop}
                onChange={(e) => patch({ useDesktop: e.target.checked })}
              />
              Use the employee’s desktop under its current permissions
            </label>
            <label>
              Repeat every (minutes)
              <input
                type="number"
                min="1"
                max="525600"
                value={body.intervalMinutes}
                onChange={(e) => patch({ intervalMinutes: Number(e.target.value) })}
              />
            </label>
            <label>
              Missed runs
              <select value={body.missed} onChange={(e) => patch({ missed: e.target.value as Body['missed'] })}>
                <option value="once">Run once after recovery</option>
                <option value="skip">Skip missed time</option>
              </select>
            </label>
          </>
        ) : (
          body.trigger !== 'Manual' && (
            <>
              <label>
                Input contains
                <input value={body.filter} maxLength={160} onChange={(e) => patch({ filter: e.target.value })} />
              </label>
              <label>
                Wait before running (minutes)
                <input
                  type="number"
                  min="0"
                  max="1440"
                  value={body.delayMinutes}
                  onChange={(e) => patch({ delayMinutes: Number(e.target.value) })}
                />
              </label>
              <label>
                Retries with backoff
                <input
                  type="number"
                  min="0"
                  max="3"
                  value={body.retries}
                  onChange={(e) => patch({ retries: Number(e.target.value) })}
                />
              </label>
            </>
          )
        )}
      </div>
      <TriggerNote body={body} />
      <h3>Steps</h3>
      <Timeline body={body} change={(procedure) => patch({ procedure })} />
      <h3>Access and safeguards</h3>
      <label className="row">
        <input
          type="checkbox"
          checked={body.allowDocuments}
          onChange={(e) => patch({ allowDocuments: e.target.checked })}
        />{' '}
        Permit a new document during supervised computer replay
      </label>
      <p>
        {body.procedure.some(fileStep)
          ? 'Requires Mousepad, file access and live owner control. A test uses memory only.'
          : 'Local text processing · no model, network or desktop required.'}
      </p>
      <div className="au-fields">
        <label>
          Applicable phrases · any
          <input
            maxLength={200}
            placeholder="Comma separated"
            value={body.applicability}
            onChange={(e) => patch({ applicability: e.target.value })}
          />
        </label>
        <label>
          Excluded phrases · any
          <input
            maxLength={200}
            placeholder="Comma separated"
            value={body.exclusions}
            onChange={(e) => patch({ exclusions: e.target.value })}
          />
        </label>
      </div>
      {dependencies.length > 0 && (
        <details>
          <summary>Required approved skills ({body.prerequisites.length})</summary>
          {dependencies.map((d) => (
            <label key={d.id} className="row">
              <input
                type="checkbox"
                checked={body.prerequisites.includes(d.id)}
                onChange={(e) =>
                  patch({
                    prerequisites: e.target.checked
                      ? [...body.prerequisites, d.id]
                      : body.prerequisites.filter((id) => id !== d.id),
                  })
                }
              />
              {d.body.name}
            </label>
          ))}
        </details>
      )}
      <h3>Test case</h3>
      <p>Use synthetic data only. Tests run locally and do not write to a computer.</p>
      <div className="au-fields">
        <label>
          Sample input
          <textarea maxLength={2000} value={body.sample} onChange={(e) => patch({ sample: e.target.value })} />
        </label>
        <label>
          Expected result contains
          <textarea maxLength={2000} value={body.expected} onChange={(e) => patch({ expected: e.target.value })} />
        </label>
      </div>
      <label>
        Acceptance phrase for every run
        <input maxLength={300} value={body.acceptance} onChange={(e) => patch({ acceptance: e.target.value })} />
      </label>
      <label>
        Additional examples
        <textarea value={body.examples} maxLength={1200} onChange={(e) => patch({ examples: e.target.value })} />
      </label>
      <button className="primary" onClick={() => commit(body.trigger === 'Recurring' ? { ...body, zone } : body)}>
        Save and review
      </button>
    </section>
  )
}
