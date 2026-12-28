import { useState } from 'react'
import { log } from '../../model'
import { edit, useApp, toast } from '../../store'
import { Dialog } from '../../ui'
import { Markup } from '../../resources/common'
import { usesHermes } from '../../operations/execution'
import { calculated, columnTypes, numeric } from './schema'
import {
  deleteRecord,
  findTable,
  managed,
  previewField,
  reviewDraft,
  rowLabel,
  saveRecord,
  type AppField,
  type AppTable,
  type AppRow,
  type Values,
  type FieldChange,
} from './domain'
import { prepareShare, recordReview, reviewMessages, shareableField, shareText } from './sharing'
import { explain, type EditorProps } from './workspace'

type Props = EditorProps & { table: AppTable }
export function RecordDialog(props: Props & { row?: AppRow }) {
  const { app, table, actor, row, org, close, save } = props
  const draft = table.id === 'outreach'
  const fields = table.fields.filter((f) => !draft || !managed.includes(f.id))
  const [values, set] = useState<Values>(() =>
    Object.fromEntries(
      fields
        .filter((f) => !f.formula)
        .map((f) => [f.id, row?.values[f.id] ?? (f.required && f.options ? f.options[0] : '')]),
    ),
  )
  const [confirm, setConfirm] = useState(false),
    [error, fail] = useState(''),
    [sharing, share] = useState(false)
  const [decision, note] = useState(''),
    [message, select] = useState(''),
    [verified, verify] = useState(false)
  const changed = fields.some((f) => !f.formula && values[f.id] !== (row?.values[f.id] ?? ''))
  const messages = draft && row ? reviewMessages(org, app, row) : []
  const action = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      fail(explain(e))
    }
  }
  if (sharing && row) return <ShareDialog {...props} row={row} back={() => share(false)} />
  function control(f: AppField) {
    const value = values[f.id] ?? '',
      setValue = (s: string) => set({ ...values, [f.id]: s })
    if (f.formula) {
      let result = ''
      try {
        result = calculated(f, values)
      } catch {
        result = 'Check the input amounts'
      }
      return <output>{result || '—'}</output>
    }
    const choices = f.target
      ? findTable(app, f.target)
          .rows.filter((r) => !r.values.customer || !values.customer || r.values.customer === values.customer)
          .map((r) => ({ id: r.id, name: rowLabel(findTable(app, f.target!), r) }))
      : (f.options?.map((x) => ({ id: x, name: x })) ??
        (f.type === 'employee'
          ? org.employees.filter((e) => actor.employeeIds.includes(e.id))
          : f.type === 'file'
            ? org.files.filter((file) => actor.fileIds?.includes(file.id))
            : null))
    if (choices)
      return (
        <select required={f.required} value={value} onChange={(e) => setValue(e.target.value)}>
          <option value="">
            {choices.length
              ? 'Choose…'
              : f.target
                ? 'Add a record in ' + findTable(app, f.target).name + ' first'
                : 'None available'}
          </option>
          {value && !choices.some((c) => c.id === value) && <option value={value}>Unavailable</option>}
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )
    if (f.type === 'rich')
      return (
        <textarea
          rows={f.id === 'body' ? 7 : 3}
          value={value}
          required={f.required}
          maxLength={6000}
          onChange={(e) => setValue(e.target.value)}
        />
      )
    return (
      <input
        type={numeric(f) ? 'number' : ['email', 'url', 'date'].includes(f.type) ? f.type : 'text'}
        step={f.type === 'currency' ? '0.01' : 'any'}
        maxLength={f.type === 'url' ? 2048 : 500}
        required={f.required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    )
  }
  return (
    <Dialog title={(row ? 'Edit record' : 'New record') + ' · ' + table.name} width={630} onClose={close}>
      <form
        className="stack ba-form"
        onSubmit={(e) => {
          e.preventDefault()
          action(() => save(saveRecord(app, actor, table.id, values, row?.id)))
        }}
      >
        <div className="ba-grid">
          {fields.map((f) => (
            <div key={f.id} className={f.type === 'rich' ? 'ba-span' : ''}>
              <label className="field">
                {f.name}
                {f.required ? ' *' : ''}
                {control(f)}
              </label>
              {f.type === 'rich' && values[f.id] && (
                <details>
                  <summary className="subtle">Preview formatting</summary>
                  <Markup value={values[f.id]} />
                </details>
              )}
            </div>
          ))}
        </div>
        {draft && (
          <div className="ba-note stack">
            <strong>{row?.values.status ?? 'Draft'} · Unsent</strong>
            {row?.values.review && <p>Review · {row.values.review}</p>}
            {row?.values.decision && <p>Owner decision · {row.values.decision}</p>}
            {row && changed && <p>Saving these changes resets earlier decisions.</p>}
            {row && !changed && row.values.status !== 'Approved' && (
              <>
                {row.values.status !== 'Reviewed' && (
                  <details>
                    <summary>Record a manager’s response</summary>
                    {messages.length ? (
                      <div className="stack">
                        <label className="field">
                          Reviewer message
                          <select
                            value={message}
                            onChange={(e) => {
                              select(e.target.value)
                              verify(false)
                            }}
                          >
                            <option value="">Choose a current message</option>
                            {messages.map((m) => (
                              <option value={m.id} key={m.id}>
                                {org.employees.find((e) => e.id === m.sender)?.name} · {m.text.slice(0, 50)}
                              </option>
                            ))}
                          </select>
                        </label>
                        {message && (
                          <>
                            <p className="ba-excerpt">{messages.find((m) => m.id === message)?.text}</p>
                            <label className="row">
                              <input
                                type="checkbox"
                                checked={verified}
                                onChange={(e) => verify(e.target.checked)}
                              />
                              I verified this message reviews this exact draft.
                            </label>
                            <button
                              type="button"
                              className="btn"
                              disabled={!verified}
                              onClick={() =>
                                action(() => save(recordReview(org, app, actor, row.id, message, verified)))
                              }
                            >
                              Record review
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      <p className="muted">
                        Grant Review access, then ask the reviewer in Chat about this saved draft. Only replies
                        after the last edit qualify.
                      </p>
                    )}
                  </details>
                )}
                <label className="field">
                  Decision note
                  <input value={decision} maxLength={500} onChange={(e) => note(e.target.value)} />
                </label>
                <div className="row">
                  <button
                    type="button"
                    className="btn"
                    disabled={!decision.trim()}
                    onClick={() =>
                      action(() => save(reviewDraft(app, actor, row.id, 'Changes requested', decision)))
                    }
                  >
                    Request changes
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={!decision.trim() || row.values.status !== 'Reviewed'}
                    onClick={() => action(() => save(reviewDraft(app, actor, row.id, 'Approved', decision)))}
                  >
                    Approve draft only
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {row && !draft && table.id === 'customers' && changed && (
          <p className="muted">Editing the customer returns linked outreach to Draft for a fresh review.</p>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        {confirm && row ? (
          <div className="stack">
            <p>Delete this record? A rollback copy will replace the previous checkpoint.</p>
            <div className="row">
              <button className="btn" type="button" onClick={() => setConfirm(false)}>
                Keep record
              </button>
              <button
                className="btn danger"
                type="button"
                onClick={() => action(() => save(deleteRecord(app, actor, table.id, row.id)))}
              >
                Confirm deletion
              </button>
            </div>
          </div>
        ) : (
          <div className="row ba-wrap">
            {row && (
              <button type="button" className="btn danger" onClick={() => setConfirm(true)}>
                Delete
              </button>
            )}
            {row && usesHermes(org) && (
              <button type="button" className="btn" disabled={changed} onClick={() => share(true)}>
                Share excerpt
              </button>
            )}
            <span className="grow" />
            <button type="button" className="btn" onClick={close}>
              Cancel
            </button>
            <button type="submit" disabled={!!row && !changed} className="primary">
              {row ? 'Save changes' : 'Add record'}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}

function ShareDialog({ app, actor, org, table, row, close, back }: Props & { row: AppRow; back: () => void }) {
  const [employeeId, select] = useState(''),
    [fields, set] = useState<string[]>([]),
    [approved, approve] = useState(false),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const preview = shareText(app, table.id, row, fields)
  async function submit() {
    wait(true)
    try {
      const apply = await prepareShare(
        org,
        app,
        { tableId: table.id, rowId: row.id, fields, employeeId },
        approved,
      )
      if (useApp.getState().locked || useApp.getState().ws.active !== org.id) throw Error('Reopen this company.')
      edit((current) => {
        apply(current)
        log(current, 'Shared a business app excerpt with one employee', 'Knowledge', employeeId)
      })
      toast('Shared for relevant Hermes tasks after synchronization.')
      close()
    } catch (e) {
      fail(explain(e))
      wait(false)
    }
  }
  return (
    <Dialog
      title="Share a read-only excerpt"
      width={540}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <div className="stack">
        <label className="field">
          Employee
          <select
            disabled={busy}
            value={employeeId}
            onChange={(e) => {
              select(e.target.value)
              approve(false)
            }}
          >
            <option value="">Select an employee with app access</option>
            {app.permissions
              .filter((p) => actor.employeeIds.includes(p.employeeId))
              .map((p) => (
                <option key={p.employeeId} value={p.employeeId}>
                  {org.employees.find((e) => e.id === p.employeeId)?.name}
                </option>
              ))}
          </select>
        </label>
        <div className="row ba-wrap">
          {table.fields
            .filter((f) => shareableField(f) && !!row.values[f.id])
            .map((f) => (
              <label className="row" key={f.id}>
                <input
                  disabled={busy}
                  type="checkbox"
                  checked={fields.includes(f.id)}
                  onChange={(e) => {
                    set(e.target.checked ? [...fields, f.id] : fields.filter((x) => x !== f.id))
                    approve(false)
                  }}
                />
                {f.name}
              </label>
            ))}
        </div>
        <p className="ba-excerpt">{preview || 'Select the fields to include.'}</p>
        <p className="muted">
          This adds an owner-approved snapshot to Knowledge. Relevant passages can reach the employee’s configured
          model provider. Revoking there blocks future retrieval after synchronization.
        </p>
        <label className="row">
          <input
            disabled={busy || !preview || !employeeId}
            type="checkbox"
            checked={approved}
            onChange={(e) => approve(e.target.checked)}
          />
          I reviewed these fields, removed any sensitive data and authorize this employee to use the excerpt.
        </label>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        <div className="row">
          <button className="btn" onClick={back} disabled={busy}>
            Back
          </button>
          <span className="grow" />
          <button className="primary" onClick={() => void submit()} disabled={busy || !approved}>
            Share this version
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export function FieldsDialog({ app, actor, table, save, close }: Props) {
  const [id, choose] = useState(''),
    [name, rename] = useState(''),
    [type, setType] = useState<AppField['type']>('text'),
    [target, link] = useState(''),
    [options, setOptions] = useState('')
  const [left, l] = useState(''),
    [right, r] = useState(''),
    [op, operation] = useState<'+' | '-' | '*' | '/'>('*')
  const [error, fail] = useState(''),
    [preview, set] = useState<ReturnType<typeof previewField>>()
  const existing = table.fields.find((f) => f.id === id)
  function pick(value: string) {
    const f = table.fields.find((f) => f.id === value)
    choose(value)
    rename(f?.name ?? '')
    setType(f?.type ?? 'text')
    link(f?.target ?? '')
    setOptions(f?.options?.join(', ') ?? '')
    l(f?.formula?.left ?? '')
    r(f?.formula?.right ?? '')
    operation(f?.formula?.operation ?? '*')
    fail('')
  }
  function propose(remove = false) {
    try {
      const field: AppField = existing?.fixed
        ? { ...existing, name }
        : {
            id: id || 'field_' + crypto.randomUUID().slice(0, 8),
            name,
            type,
            ...(type === 'status' ? { options: options.split(',').map((s) => s.trim()) } : {}),
            ...(type === 'relation' ? { target } : {}),
            ...(type === 'calculated' ? { formula: { left, right, operation: op } } : {}),
          }
      const update: FieldChange = remove ? { action: 'remove', id } : { action: 'upsert', field }
      set(previewField(app, actor, table.id, update))
      fail('')
    } catch (e) {
      fail(explain(e))
    }
  }
  const columns = table.fields
    .filter((f) => numeric(f) && f.id !== id)
    .map((f) => (
      <option key={f.id} value={f.id}>
        {f.name}
      </option>
    ))
  return (
    <Dialog title={'Fields · ' + table.name} onClose={close}>
      <div className="stack">
        {preview ? (
          <>
            <h3>
              Schema v{app.schemaVersion} → v{preview.next.schemaVersion}
            </h3>
            <p>
              {findTable(preview.next, table.id).fields.length < table.fields.length
                ? 'Remove ' + existing?.name + ' and ' + preview.filled + ' stored values.'
                : 'Save ' + name + ' for ' + preview.records + ' existing records.'}{' '}
              {preview.removedViews ? preview.removedViews + ' dependent views will be removed.' : ''}
            </p>
            <p className="muted">
              The current version replaces the previous rollback copy. Download a backup first if you need both
              versions.
            </p>
            <div className="row">
              <button className="btn" onClick={() => set(undefined)}>
                Back
              </button>
              <span className="grow" />
              <button
                className="primary"
                onClick={() => {
                  try {
                    save(preview.next)
                  } catch (e) {
                    fail(explain(e))
                  }
                }}
              >
                Apply changes
              </button>
            </div>
          </>
        ) : (
          <>
            <label className="field">
              Field
              <select value={id} onChange={(e) => pick(e.target.value)}>
                <option value="">Add a field</option>
                {table.fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Label
              <input value={name} maxLength={100} onChange={(e) => rename(e.target.value)} />
            </label>
            <label className="field">
              Type
              <select
                disabled={existing?.fixed}
                value={type}
                onChange={(e) => setType(e.target.value as AppField['type'])}
              >
                {columnTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            {existing?.fixed ? (
              <p className="muted">Built-in fields can be renamed. Their types support forms and workflows.</p>
            ) : (
              <>
                {type === 'status' && (
                  <label className="field">
                    Choices, separated by commas
                    <input value={options} onChange={(e) => setOptions(e.target.value)} />
                  </label>
                )}
                {type === 'relation' && (
                  <label className="field">
                    Link to
                    <select value={target} onChange={(e) => link(e.target.value)}>
                      <option value="">Choose a table</option>
                      {app.tables
                        .filter((t) => t.id !== table.id)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {type === 'calculated' && (
                  <div className="row">
                    <select aria-label="First numeric field" value={left} onChange={(e) => l(e.target.value)}>
                      <option value="">Amount</option>
                      {columns}
                    </select>
                    <select
                      aria-label="Operation"
                      value={op}
                      onChange={(e) => operation(e.target.value as typeof op)}
                    >
                      {['+', '-', '*', '/'].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <select aria-label="Second numeric field" value={right} onChange={(e) => r(e.target.value)}>
                      <option value="">Amount</option>
                      {columns}
                    </select>
                  </div>
                )}
              </>
            )}
            <div className="row">
              {existing && !existing.fixed && (
                <button className="btn danger" onClick={() => propose(true)}>
                  Preview removal
                </button>
              )}
              <span className="grow" />
              <button className="primary" disabled={!name.trim()} onClick={() => propose()}>
                Preview change
              </button>
            </div>
          </>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
