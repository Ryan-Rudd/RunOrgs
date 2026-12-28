import { useRef, useState } from 'react'
import { Dialog } from '../../ui'
import { downloadBlob } from '../../resources/documentIO'
import {
  activateApp,
  archiveApp,
  backupApp,
  commitCsv,
  commitLeads,
  csvValues,
  draftFor,
  grantAccess,
  restoreApp,
  setWorkflow,
  stageCsv,
  stageLeads,
  type Access,
  type AppTable,
  type LeadStage,
} from './domain'
import { explain, type EditorProps } from './workspace'

export function Settings({ app, actor, org, save, close }: EditorProps) {
  const [error, fail] = useState(''),
    [preview, set] = useState<ReturnType<typeof restoreApp>>(),
    [archive, confirm] = useState(false)
  const run = (fn: () => void) => {
    try {
      fn()
      fail('')
    } catch (e) {
      fail(explain(e))
    }
  }
  const members = org.employees.filter(
    (e) => actor.employeeIds.includes(e.id) || app.permissions.some((p) => p.employeeId === e.id),
  )
  const [days, choose] = useState<Record<string, string>>({})
  return (
    <Dialog title={app.name + ' settings'} width={585} onClose={close}>
      <div className="stack ba-config">
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        {preview ? (
          <>
            <h3>Review restore</h3>
            <p>
              This replaces {app.tables.reduce((s, t) => s + t.rows.length, 0)} current records with{' '}
              {preview.tables.reduce((s, t) => s + t.rows.length, 0)} records. All employee access and outreach
              decisions will be cleared. The current version becomes your rollback copy.
            </p>
            {preview.tables.map((t) => (
              <div key={t.id}>
                {t.name} · {t.fields.length} fields · {t.rows.length} records
              </div>
            ))}
            <div className="row">
              <button className="btn" onClick={() => set(undefined)}>
                Back
              </button>
              <span className="grow" />
              <button className="primary" onClick={() => run(() => save(preview))}>
                Restore version
              </button>
            </div>
          </>
        ) : archive ? (
          <>
            <p>Archive {app.name}? Employee access will be revoked. You can reactivate this app later.</p>
            <div className="row">
              <button className="btn" onClick={() => confirm(false)}>
                Cancel
              </button>
              <button className="btn danger" onClick={() => run(() => save(archiveApp(app, actor)))}>
                Confirm archive
              </button>
            </div>
          </>
        ) : (
          <>
            <h3>Employee permissions</h3>
            <p className="muted">
              Only the owner can manage access. Hermes receives selected read-only excerpts after a separate
              confirmation. Write and Review permissions apply to the local app API.
            </p>
            {!members.length && <p className="muted">No active employees.</p>}
            {members.map((e) => (
              <label key={e.id} className="row">
                <span className="grow truncate">
                  {e.name} · {e.role}
                </span>
                <select
                  aria-label={'Access for ' + e.name}
                  value={app.permissions.find((p) => p.employeeId === e.id)?.access ?? 'none'}
                  onChange={(event) =>
                    run(() => save(grantAccess(app, actor, e.id, event.target.value as Access | 'none')))
                  }
                >
                  <option value="none">No access</option>
                  <option value="read">Read</option>
                  <option value="write">Write</option>
                  <option value="review">Review</option>
                </select>
              </label>
            ))}
            {app.workflows.length > 0 && (
              <>
                <hr />
                <h3>Local follow-ups</h3>
                <p className="muted">Creates a record when the event occurs. No emails or messages are sent.</p>
              </>
            )}
            {app.workflows.map((w) => (
              <div className="row ba-wrap" key={w.id}>
                <label className="row grow">
                  <input
                    type="checkbox"
                    checked={w.enabled}
                    onChange={(e) => run(() => save(setWorkflow(app, actor, w.id, e.target.checked, w.days)))}
                  />
                  {w.trigger === 'lead-import' ? 'Prospects imported' : 'Quote marked sent'}
                </label>
                <label className="row">
                  <input
                    type="number"
                    aria-label={'Days for ' + w.trigger}
                    min={1}
                    max={365}
                    value={days[w.id] ?? w.days}
                    onChange={(e) => choose({ ...days, [w.id]: e.target.value })}
                  />
                  days
                </label>
                <button
                  className="btn"
                  disabled={!days[w.id] || Number(days[w.id]) === w.days}
                  onClick={() => run(() => save(setWorkflow(app, actor, w.id, w.enabled, Number(days[w.id]))))}
                >
                  Update
                </button>
              </div>
            ))}
            <hr />
            <h3>Recovery · Schema v{app.schemaVersion}</h3>
            <p className="muted">
              Backups contain private records in plain text. Store them securely. Only restore backups you trust
              from this app.
            </p>
            <div className="row ba-wrap">
              <button
                className="btn"
                onClick={() =>
                  run(() =>
                    downloadBlob(
                      'app-' + app.id + '.json',
                      new Blob([backupApp(app, actor)], { type: 'application/json' }),
                    ),
                  )
                }
              >
                Download backup
              </button>
              <button
                className="btn"
                disabled={!app.checkpoint}
                onClick={() => run(() => set(restoreApp(app, actor)))}
              >
                Preview rollback
              </button>
            </div>
            <label className="field">
              Restore from backup
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  try {
                    if (file.size > 4 * 1024 * 1024) throw Error('Limit backups to 4 MiB.')
                    set(restoreApp(app, actor, await file.text()))
                    fail('')
                  } catch (err) {
                    fail(explain(err))
                  }
                }}
              />
            </label>
            <hr />
            <details>
              <summary>Activity · {app.history.length} recent changes</summary>
              {app.history.map((h) => (
                <p className="ba-log" key={h.revision}>
                  {new Date(h.at).toLocaleString()} ·{' '}
                  {org.employees.find((e) => e.id === h.actor)?.name ?? h.actor}
                  <br />
                  {h.detail}
                </p>
              ))}
            </details>
            <div className="row">
              {app.status === 'archived' ? (
                <button className="btn" onClick={() => run(() => save(activateApp(app, actor)))}>
                  Reactivate
                </button>
              ) : (
                <button className="btn danger" onClick={() => confirm(true)}>
                  Archive app
                </button>
              )}
              <span className="grow" />
              <button className="btn" onClick={close}>
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
export function ImportDialog({ app, actor, org, table, save, close }: EditorProps & { table: AppTable }) {
  const [raw, set] = useState(''),
    [error, fail] = useState(''),
    [leads, mode] = useState(false),
    [offer, service] = useState(''),
    [pending, wait] = useState(false)
  const [stage, review] = useState<ReturnType<typeof stageCsv> | LeadStage>()
  const reading = useRef(0)
  function next() {
    try {
      if (leads && (!org.name.trim() || org.name.length > 120 || /[\r\n]/.test(org.name + offer)))
        throw Error('Use a short, single-line company name and service for outreach.')
      if (!stage) review(leads ? stageLeads(app, actor, csvValues(raw)) : stageCsv(app, actor, table.id, raw))
      else
        save(
          'duplicates' in stage
            ? commitLeads(app, actor, stage, { offer, sender: org.name })
            : commitCsv(app, actor, stage),
        )
      fail('')
    } catch (e) {
      fail(explain(e))
    }
  }
  const skipped = stage
    ? 'duplicates' in stage
      ? [...stage.duplicates, ...stage.invalid].map((i) => 'Row ' + (i.line + 1) + ' · ' + i.name + ' ' + i.reason)
      : stage.skipped
    : []
  return (
    <Dialog title={'Import · ' + table.name} width={610} onClose={close}>
      <div className="stack">
        {!stage ? (
          <>
            {table.id === 'customers' && (
              <label className="row">
                <input type="checkbox" checked={leads} onChange={(e) => mode(e.target.checked)} />
                Prepare unsent outreach for these prospects
              </label>
            )}
            <p className="muted">
              {leads
                ? 'Include name, source (public URL) and signal. Optional columns are contact, email, phone, website, notes, qualification and draft.'
                : 'Use column labels as headers. Required fields are ' +
                  table.fields
                    .filter((f) => f.required && f.id !== 'status')
                    .map((f) => f.name)
                    .join(', ') +
                  '. Linked names must match one record.'}{' '}
              Limit 500 rows.
            </p>
            {leads && (
              <label className="field">
                Service offered
                <input
                  maxLength={180}
                  value={offer}
                  placeholder="Commercial cleaning"
                  onChange={(e) => service(e.target.value)}
                />
              </label>
            )}
            <label className="field">
              Choose CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  const seq = ++reading.current
                  try {
                    wait(true)
                    if (file.size > 1024 * 1024) throw Error('Choose a CSV up to 1 MiB.')
                    const body = await file.text()
                    if (seq === reading.current) {
                      set(body)
                      fail('')
                    }
                  } catch (err) {
                    if (seq === reading.current) fail(explain(err))
                  } finally {
                    if (seq === reading.current) wait(false)
                  }
                }}
              />
            </label>
            <label className="field">
              Or paste CSV
              <textarea
                rows={7}
                disabled={pending}
                maxLength={1024 * 1024}
                value={raw}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <h3>
              {stage.accepted.length} ready · {skipped.length} skipped
            </h3>
            {skipped.length > 0 && <div className="ba-excerpt">{skipped.join('\n')}</div>}
            {'duplicates' in stage ? (
              <>
                {stage.accepted.map((lead, i) => (
                  <details key={i}>
                    <summary>{lead.name} · draft</summary>
                    <p>{lead.source}</p>
                    <p className="ba-excerpt">{draftFor(lead, { offer, sender: org.name }).body}</p>
                  </details>
                ))}
              </>
            ) : (
              <div className="ba-excerpt">
                {stage.accepted.map((v) => Object.values(v).filter(Boolean).join(' · ')).join('\n')}
              </div>
            )}
            <p className="muted">
              Only ready rows will be added. Check your data before continuing. This replaces the previous rollback
              copy. Nothing will be sent.
            </p>
          </>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button
            className="btn"
            onClick={() => {
              if (stage) {
                review(undefined)
                fail('')
              } else close()
            }}
          >
            {stage ? 'Back' : 'Cancel'}
          </button>
          <span className="grow" />
          <button
            className="primary"
            disabled={pending || !raw.trim() || (leads && !offer.trim()) || (!!stage && !stage.accepted.length)}
            onClick={next}
          >
            {stage ? 'Import ' + stage.accepted.length + ' records' : 'Review import'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
