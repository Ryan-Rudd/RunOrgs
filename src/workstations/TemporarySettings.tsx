import { useEffect, useState } from 'react'
import type { Employee, Org } from '../model'
import type { Session } from '../computer/desktopSession'
import type { DriveFile } from '../../electron/runtime/drive'
import { computer, drive } from '../runtime/computer'
import { DriveViewer } from '../resources/DrivePreview'
import { temporaryTasks, type TemporaryCommand, type TemporaryRecord, type TemporaryTask } from './temporary'
type Props = { org: Org; person: Employee; session: Session }
export function TemporarySettings(props: Props) {
  return <Work key={JSON.stringify([props.org.id, props.person.id])} {...props} />
}
const stateLabel = {
  processing: 'Checking',
  pending: 'Needs attention',
  retained: 'Retained',
  secondary: 'Permanent check workspace',
  released: 'Workspace released',
  failed: 'Failed',
}
function Work({ org, person, session }: Props) {
  const [files, setFiles] = useState<DriveFile[]>([]),
    [history, setHistory] = useState<TemporaryRecord[]>([]),
    [fileId, select] = useState(''),
    [retain, setRetain] = useState(false)
  const [view, show] = useState(''),
    [error, setError] = useState(''),
    [refresh, reload] = useState(0),
    [loading, load] = useState(true)
  const disabled =
    !!session.busy ||
    !!session.status?.private ||
    person.permissions?.files === false ||
    person.paused ||
    org.paused
  const taskFor = (file?: DriveFile) =>
    (Object.keys(temporaryTasks) as TemporaryTask[]).find((k) =>
      file?.name.toLowerCase().endsWith('.' + temporaryTasks[k].extension),
    )
  const selected = files.find((f) => f.id === fileId)
  const task = taskFor(selected)
  useEffect(() => {
    if (session.status?.private || person.permissions?.files === false) return
    let active = true
    load(true)
    setError('')
    Promise.all([
      drive(org.id, { action: 'list' }, person.id),
      computer(org.id, person.id, { op: 'temporary', action: 'list' }),
    ])
      .then(([result, current]) => {
        if (!active) return
        setFiles(
          (result.files ?? []).filter(
            (f) => !f.trashed && f.size > 0 && f.permissions.includes('view') && taskFor(f),
          ),
        )
        setHistory(current.temporaryHistory ?? [])
      })
      .catch(() => {
        if (active) setError('Could not check Drive access. Refresh before starting a check.')
      })
      .finally(() => {
        if (active) load(false)
      })
    return () => {
      active = false
    }
  }, [org.id, person.id, refresh, session.status?.private, person.permissions?.files])
  async function submit(command: TemporaryCommand) {
    const result = await session.submit(command)
    if (result?.temporaryHistory) setHistory(result.temporaryHistory)
    else reload((r) => r + 1)
  }
  if (session.status?.private || person.permissions?.files === false) return <p>File access is suspended.</p>
  return (
    <div className="stack">
      <h3>Check a file in a clean workspace</h3>
      <p className="muted">
        Run an offline check without copying {person.name}’s home, settings or logins. Only the selected file
        version is copied. Source code is never executed.
      </p>
      <div className="row">
        <label className="field grow">
          Company Drive file
          <select
            value={fileId}
            disabled={disabled || loading || !!error}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">{loading ? 'Checking access…' : 'Choose CSV, JSON or Python'}</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · v{f.version}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn"
          disabled={loading || !!session.busy}
          onClick={() => {
            select('')
            reload((r) => r + 1)
          }}
        >
          Refresh
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !files.length && (
        <p className="muted">Share a nonempty CSV, JSON or .py file with this employee in Company Drive.</p>
      )}
      <label className="row">
        <input
          type="checkbox"
          checked={retain}
          disabled={disabled}
          onChange={(e) => setRetain(e.target.checked)}
        />
        Keep the isolated copy for 24 hours
      </label>
      <p className="muted">
        1 CPU · 512 MiB · 15 seconds per check · No paid services. The report is saved privately for this employee
        in Company Drive. Cleanup waits for a verified copy.
      </p>
      <button
        className="btn primary"
        disabled={disabled || !task || !selected || loading || !!error}
        onClick={() => {
          if (task && selected)
            void submit({
              op: 'temporary',
              action: 'run',
              task,
              fileId: selected.id,
              version: selected.version,
              retain,
            })
        }}
      >
        {session.busy === 'temporary' ? 'Working…' : task ? temporaryTasks[task].label : 'Check file'}
      </button>
      {!!history.length && <h3>Recent checks</h3>}
      {history.map((j) => (
        <div className="stack" key={j.id}>
          <div>
            {temporaryTasks[j.task].label} · {new Date(j.created).toLocaleString()}
          </div>
          <small>
            {stateLabel[j.state]}
            {j.expires ? ' until ' + new Date(j.expires).toLocaleString() : ''}
          </small>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {j.artifactId && (
              <button className="btn" onClick={() => show(j.artifactId!)}>
                View report
              </button>
            )}
            {['pending', 'secondary'].includes(j.state) && (
              <button
                className="btn"
                disabled={disabled}
                onClick={() => void submit({ op: 'temporary', action: 'retry', id: j.id })}
              >
                {j.state === 'secondary' ? 'Run again' : 'Retry check and save'}
              </button>
            )}
            {j.state === 'retained' && (
              <button
                className="btn"
                disabled={disabled}
                onClick={() => void submit({ op: 'temporary', action: 'keep', id: j.id })}
              >
                Keep permanently
              </button>
            )}
            {['pending', 'retained', 'secondary'].includes(j.state) && j.artifactId && (
              <button
                className="btn"
                disabled={disabled}
                onClick={() => void submit({ op: 'temporary', action: 'release', id: j.id })}
              >
                Release workspace
              </button>
            )}
          </div>
        </div>
      ))}
      {view && <DriveViewer orgId={org.id} employeeId={person.id} driveId={view} onClose={() => show('')} />}
    </div>
  )
}
