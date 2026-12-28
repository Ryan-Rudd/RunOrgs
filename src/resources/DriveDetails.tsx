import { useEffect, useState } from 'react'
import { Download, Eye, RotateCcw, X } from 'lucide-react'
import type { DriveFile, DriveGrant, DrivePermission, DriveResult } from '../../electron/runtime/drive'
import type { Org } from '../model'
import { computer, drive } from '../runtime/computer'
import { toast } from '../store'
import { Dialog, IconButton } from '../ui'
import { displayTime } from './common'
import { bytes, checkUpload, contentOf, downloadOriginal, encode, errorText } from './DriveContent'
import { DrivePreview } from './DrivePreview'

type Props = { org: Org; file: DriveFile; close: () => void; refresh: () => void }
export const actorName = (org: Org, id: string | null) =>
  id === null ? 'Owner' : org.employees.find((e) => e.id === id)?.name || 'Former employee'
export function useFileAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(work: () => Promise<void>) {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    run,
    error: error ? (
      <p className="res-error" role="alert">
        {error}
      </p>
    ) : null,
  }
}

export function EmployeeOptions({ org }: { org: Org }) {
  return org.employees
    .filter((e) => !e.archived)
    .map((e) => (
      <option key={e.id} value={e.id}>
        {e.name} · {e.role}
      </option>
    ))
}
const rights: DrivePermission[] = ['view', 'edit', 'create', 'delete', 'share', 'manage']
export function Sharing({ org, file, close, refresh }: Props) {
  const [grants, setGrants] = useState(file.grants)
  const [scope, setScope] = useState<DriveGrant['scope']>('employee')
  const [target, setTarget] = useState('')
  const [permissions, setPermissions] = useState<DrivePermission[]>(['view'])
  const { error, run, busy } = useFileAction()
  const departments = [
    ...new Set(org.employees.flatMap((e) => (!e.archived && e.department ? [e.department] : []))),
  ]
  function select(next: DriveGrant['scope'], value: string) {
    setScope(next)
    setTarget(value)
    setPermissions(grants.find((g) => g.scope === next && g.target === value)?.permissions || ['view'])
  }
  const save = (grant: DriveGrant) =>
    run(async () => {
      const result = await drive(org.id, { action: 'grant', id: file.id, ...grant })
      if (!result.file) throw Error('File unavailable. Refresh the drive.')
      setGrants(result.file.grants)
      refresh()
      setScope('employee')
      setTarget('')
      setPermissions(['view'])
      toast(grant.permissions.length ? 'Access saved.' : 'Access revoked.')
    })
  return (
    <Dialog title={'Share · ' + file.name} onClose={close}>
      <div className="stack">
        <p className="res-caption">
          Access includes every version and the file activity log. Removing one grant leaves other grants in place.
        </p>
        <div>
          <div className="drive-line">
            <span className="grow">{actorName(org, file.ownerId)}</span>
            <small className="res-caption">File owner</small>
          </div>
          {grants.map((g) => (
            <div className="drive-line" key={g.scope + ':' + g.target}>
              <span className="grow">
                {g.scope === 'employee'
                  ? actorName(org, g.target)
                  : g.scope === 'company'
                    ? 'Entire company'
                    : g.target + ' department'}
                <small className="res-caption">{g.permissions.join(', ')}</small>
              </span>
              {!file.trashed && (
                <button className="btn" disabled={busy} onClick={() => select(g.scope, g.target)}>
                  Edit access
                </button>
              )}
              <IconButton
                label={
                  'Revoke access for ' +
                  (g.scope === 'employee' ? actorName(org, g.target) : g.target || 'company')
                }
                disabled={busy}
                onClick={() => save({ ...g, permissions: [] })}
              >
                <X />
              </IconButton>
            </div>
          ))}
        </div>
        {!file.trashed && (
          <>
            <div className="res-split">
              <label className="field">
                Share with
                <select value={scope} onChange={(e) => select(e.target.value as DriveGrant['scope'], '')}>
                  <option value="employee">Employee</option>
                  <option value="department">Department</option>
                  <option value="company">Entire company</option>
                </select>
              </label>
              {scope !== 'company' && (
                <label className="field">
                  {scope === 'employee' ? 'Employee' : 'Department'}
                  <select value={target} onChange={(e) => select(scope, e.target.value)}>
                    <option value="">Choose…</option>
                    {scope === 'employee' ? (
                      <EmployeeOptions org={org} />
                    ) : (
                      departments.map((d) => <option key={d}>{d}</option>)
                    )}
                  </select>
                </label>
              )}
            </div>
            <div className="drive-rights">
              {rights.map((right) => (
                <label key={right}>
                  <input
                    type="checkbox"
                    disabled={right === 'view' || (permissions.includes('manage') && right !== 'manage')}
                    checked={permissions.includes('manage') || permissions.includes(right)}
                    onChange={(e) =>
                      setPermissions(
                        e.target.checked ? [...permissions, right] : permissions.filter((p) => p !== right),
                      )
                    }
                  />
                  {right[0].toUpperCase() + right.slice(1)}
                </label>
              ))}
            </div>
            <small className="res-caption">
              Create allows private copies. Manage grants all permissions, including permanent deletion.
            </small>
          </>
        )}
        {error}
        <div className="res-actions">
          <button className="btn" onClick={close} disabled={busy}>
            Done
          </button>
          {!file.trashed && (
            <button
              className="primary"
              disabled={
                busy || (scope !== 'company' && !target) || (scope === 'employee' && target === file.ownerId)
              }
              onClick={() => save({ scope, target, permissions })}
            >
              Save access
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}

export function History({ org, file, close, refresh }: Props) {
  const [history, setHistory] = useState<DriveResult>()
  const [activity, setActivity] = useState(false)
  const [preview, setPreview] = useState<string>()
  const { error, run, busy } = useFileAction()
  const [problem, setProblem] = useState('')
  useEffect(() => {
    let active = true
    setHistory(undefined)
    setProblem('')
    drive(org.id, { action: activity ? 'activity' : 'versions', id: file.id }).then(
      (result) => {
        if (active) setHistory(result)
      },
      (e) => {
        if (active) setProblem(errorText(e))
      },
    )
    return () => {
      active = false
    }
  }, [org.id, file.id, activity])
  function read(version: number, download: boolean) {
    void run(async () => {
      const result = await drive(org.id, { action: 'read', id: file.id, version })
      const content = contentOf(result)
      if (download) downloadOriginal(file.name, content)
      else setPreview(content)
    })
  }
  function restore(version: number) {
    void run(async () => {
      await drive(org.id, { action: 'restore', id: file.id, version, expectedVersion: file.version })
      refresh()
      close()
      toast('Restored version ' + version + ' as a new version.')
    })
  }
  return (
    <Dialog title={file.name} width={604} onClose={close}>
      <div className="res-tabs">
        <button aria-pressed={!activity} onClick={() => setActivity(false)}>
          Version history
        </button>
        <button aria-pressed={activity} onClick={() => setActivity(true)}>
          Activity
        </button>
      </div>
      {error}
      {problem ? (
        <p role="alert" className="res-error">
          {problem}
        </p>
      ) : !history ? (
        <p role="status">Loading…</p>
      ) : null}
      {history?.versions?.map((v) => (
        <div key={v.version} className="drive-line">
          <span className="grow">
            Version {v.version}
            {v.version === history.file?.version ? ' · Current' : ''}
            <small className="res-caption">
              {displayTime(v.at)} · {actorName(org, v.actor)} · {bytes(v.size)}
            </small>
          </span>
          {!file.trashed && (
            <>
              <IconButton
                label={'Preview version ' + v.version}
                disabled={busy}
                onClick={() => read(v.version, false)}
              >
                <Eye />
              </IconButton>
              <IconButton
                label={'Download version ' + v.version}
                disabled={busy}
                onClick={() => read(v.version, true)}
              >
                <Download />
              </IconButton>
              {v.version !== history.file?.version && (
                <button className="btn" disabled={busy} onClick={() => restore(v.version)}>
                  <RotateCcw /> Restore
                </button>
              )}
            </>
          )}
        </div>
      ))}
      {history?.activity?.map((a, i) => (
        <div key={i} className="drive-line">
          <span>
            {a.detail}
            <small className="res-caption">
              {displayTime(a.at)} · {actorName(org, a.actor)}
            </small>
          </span>
        </div>
      ))}
      {preview !== undefined && (
        <DrivePreview name={file.name} content={preview} onClose={() => setPreview(undefined)} />
      )}
    </Dialog>
  )
}

export function EditDriveFile({
  org,
  file,
  close,
  refresh,
  mode,
}: Omit<Props, 'file'> & { file?: DriveFile; mode: 'new' | 'edit' | 'copy' | 'version' | 'send' }) {
  const { error, run, busy } = useFileAction()
  const [name, setName] = useState(
    mode === 'copy' ? file?.name.replace(/(\.[^.]+)?$/, ' copy$1') || '' : file?.name || '',
  )
  const [body, setBody] = useState<string | undefined>(file ? undefined : '')
  const [owner, setOwner] = useState('')
  const [upload, setUpload] = useState<File>()
  const editable = mode === 'edit' && !!file && /\.(txt|md|json|markdown|log)$/i.test(file.name)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (!editable || !file) return
    let active = true
    drive(org.id, { action: 'read', id: file.id, version: file.version })
      .then((result) => {
        const raw = atob(contentOf(result))
        const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
          Uint8Array.from(raw, (c) => c.charCodeAt(0)),
        )
        if (active) setBody(text)
      })
      .catch((e) => {
        if (active) setProblem(errorText(e))
      })
    return () => {
      active = false
    }
  }, [org.id, file, editable])
  const title = {
    new: 'New document',
    edit: 'Edit file',
    copy: 'Make a copy',
    version: 'Upload new version',
    send: 'Copy to computer',
  }[mode]
  async function save() {
    checkUpload(name)
    if (upload && upload.name.split('.').at(-1)?.toLowerCase() !== name.split('.').at(-1)?.toLowerCase())
      throw Error('Choose a file with the same extension.')
    const read = async (file: DriveFile) =>
      contentOf(await drive(org.id, { action: 'read', id: file.id, version: file.version }))
    if (mode === 'send' && file) {
      await computer(org.id, owner, { op: 'write', path: 'Documents/' + name, content: await read(file) })
    } else if (mode === 'copy' && file) {
      await drive(org.id, { action: 'copy', name, id: file.id, expectedVersion: file.version })
    } else if (file) {
      const content = upload
        ? await encode(upload)
        : body !== undefined
          ? await encode(new Blob([body]))
          : await read(file)
      await drive(org.id, { action: 'put', name, id: file.id, expectedVersion: file.version, content })
    } else {
      await drive(org.id, {
        action: 'put',
        name: /\.(txt|md)$/i.test(name) ? name : name + '.txt',
        ownerId: owner || undefined,
        content: await encode(new Blob([body || ''])),
      })
    }
    refresh()
    close()
    toast(mode === 'send' ? 'Copied to Documents.' : 'File saved to Company Drive.')
  }
  return (
    <Dialog title={title} onClose={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void run(save)
        }}
      >
        <label className="field">
          File name
          <input
            required
            maxLength={200}
            value={name}
            disabled={mode === 'version'}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {mode === 'version' && (
          <label className="field">
            New file for version {(file?.version || 0) + 1}
            <input type="file" required onChange={(e) => setUpload(e.target.files?.[0])} />
          </label>
        )}
        {(mode === 'new' || body !== undefined) && (
          <label className="field">
            Text
            <textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
        )}
        {(mode === 'new' || mode === 'send') && (
          <label className="field">
            {mode === 'send' ? 'Employee computer' : 'File owner'}
            <select required={mode === 'send'} value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">{mode === 'send' ? 'Choose an employee' : 'Owner'}</option>
              <EmployeeOptions org={org} />
            </select>
          </label>
        )}
        {mode === 'send' && (
          <small className="res-caption">
            Creates an independent copy in Documents on an awake computer. Drive permission changes will not affect
            this copy.
          </small>
        )}
        {mode === 'version' && (
          <small className="res-caption">
            Upload a file of the same type, up to 4 MiB. People with access can see the new version.
          </small>
        )}
        {problem && (
          <p className="res-error" role="alert">
            {problem}
          </p>
        )}
        {error}
        <div className="res-actions">
          <button type="button" className="btn" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={busy || !!problem || (editable && body === undefined) || (mode === 'version' && !upload)}
          >
            {mode === 'send' ? 'Copy to Documents' : mode === 'new' ? 'Create' : 'Save'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
