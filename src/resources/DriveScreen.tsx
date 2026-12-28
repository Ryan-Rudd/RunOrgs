import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Clock3,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  Folders,
  HardDrive,
  History as HistoryIcon,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import type { DriveFile, DriveResult } from '../../electron/runtime/drive'
import { type ComputerFile, drive, computer } from '../runtime/computer'
import { confirmAction, toast, useOrg } from '../store'
import { IconButton, Menu, type MenuItem, PageView } from '../ui'
import { Blank, departmentNames, displayTime, Filter, Rail } from './common'
import {
  bytes,
  checkUpload,
  contentOf,
  downloadOriginal,
  encode,
  errorText,
  fileLimit,
  fileName,
} from './DriveContent'
import { Directory, DriveViewer } from './DrivePreview'
import { actorName, EmployeeOptions, EditDriveFile, History, Sharing, useFileAction } from './DriveDetails'

type Modal =
  | { type: 'new' }
  | { type: 'preview' | 'edit' | 'version' | 'history' | 'share' | 'copy' | 'send'; file: DriveFile }
type Upload = (name: string, content: string) => Promise<void>

function UploadButton({ save, busy }: { save: (files: File[]) => void; busy: boolean }) {
  const picker = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        type="file"
        multiple
        hidden
        ref={picker}
        onChange={(e) => {
          save(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      <button className="btn" disabled={busy} onClick={() => picker.current?.click()}>
        <Upload />
        Upload files
      </button>
    </>
  )
}
async function uploadFiles(files: File[], write: Upload) {
  if (!files.length) return
  if (files.length > 20 || files.some((f) => f.size > fileLimit)) throw Error('Choose up to 20 files, 4 MiB each.')
  for (const file of files) checkUpload(file.name)
  let count = 0
  for (const file of files) {
    try {
      await write(file.name, await encode(file))
      count++
    } catch (e) {
      throw Error((count ? count + ' uploaded. ' : '') + 'Could not upload ' + file.name + '. ' + errorText(e))
    }
  }
  toast(count === 1 ? 'File uploaded.' : count + ' files uploaded.')
}
function FileDrop({ save, children }: { save?: (files: File[]) => void; children: ReactNode }) {
  const [drag, setDrag] = useState(false)
  return (
    <div
      className={drag ? 'res-drop' : ''}
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(!!save)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        save?.(Array.from(e.dataTransfer.files))
      }}
    >
      {children}
    </div>
  )
}

function ComputerFiles({ employeeId }: { employeeId: string }) {
  const org = useOrg()
  const { error, busy, run } = useFileAction()
  const [path, setPath] = useState('')
  const [folder, setFolder] = useState('')
  const [revision, setRevision] = useState(0)
  const call = (op: 'read' | 'open' | 'write', path: string, content?: string) =>
    computer(org.id, employeeId, { op, path, content })
  const upload = (files: File[]) =>
    void run(async () => {
      try {
        await uploadFiles(files, async (name, content) => {
          await call('write', folder + '/' + name, content)
        })
      } finally {
        setRevision((v) => v + 1)
      }
    })
  const actions = (file: ComputerFile) => {
    const name = fileName(file.path)
    const large = file.size > fileLimit
    const read = async () => contentOf(await call('read', file.path))
    return (
      <Menu
        trigger={
          <IconButton label={'Actions for ' + name}>
            <Ellipsis />
          </IconButton>
        }
        items={[
          { label: 'Preview', icon: FileText, disabled: large, onSelect: () => setPath(file.path) },
          {
            label: 'Open on computer',
            icon: ExternalLink,
            disabled: busy || !/\.(ods|odt|odp|txt|md|html?|csv|pdf)$/i.test(name),
            onSelect: () =>
              void run(async () => {
                await call('open', file.path)
                toast('Open request sent to the computer.')
              }),
          },
          {
            label: 'Copy to Company Drive',
            icon: HardDrive,
            disabled: large || busy,
            onSelect: () =>
              void run(async () => {
                await drive(org.id, { action: 'put', name, content: await read() })
                toast('Private copy saved to Company Drive.')
              }),
          },
          {
            label: 'Download',
            icon: Download,
            disabled: large || busy,
            onSelect: () => void run(async () => downloadOriginal(name, await read())),
          },
        ]}
      />
    )
  }
  return (
    <>
      {error}
      <FileDrop save={folder && !busy ? upload : undefined}>
        <Directory
          orgId={org.id}
          employeeId={employeeId}
          onSelect={(f) => setPath(f.path)}
          actions={actions}
          revision={revision}
          onFolder={setFolder}
          toolbar={() => <UploadButton save={upload} busy={busy} />}
        />
        <p className="res-caption drive-status">
          {folder
            ? 'Drop files here to add them to this computer. Existing files are never overwritten.'
            : 'Open a folder to upload files to this employee’s computer.'}{' '}
          Transfers are limited to 4 MiB per file.
        </p>
      </FileDrop>
      {path && <DriveViewer orgId={org.id} employeeId={employeeId} path={path} onClose={() => setPath('')} />}
    </>
  )
}

const company = 'Company Drive'
const departments = 'Department Drive'
const shared = 'Shared with Me'
const pc = 'My Computer'
const recent = 'Recent Files'
const trash = 'Trash'
const local = 'Workspace files'
export function DriveScreen({ workspace }: { workspace: () => void }) {
  const org = useOrg()
  const [area, setArea] = useState(company)
  const [employee, setEmployee] = useState('')
  const [department, setDepartment] = useState('')
  const [query, setQuery] = useState('')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<DriveResult>()
  const [problem, setProblem] = useState('')
  const [modal, setModal] = useState<Modal>()
  const { error, busy, run } = useFileAction()
  const close = () => setModal(undefined)
  const refresh = () => setRevision((r) => r + 1)
  const employeeArea = area === pc || area === shared
  const active = org.employees.find((e) => e.id === employee && !e.archived)
  const scope = area === shared ? active?.id : undefined
  const shouldRead = area !== pc && (area !== shared || !!scope)
  function choose(next: string) {
    if (next === area) return refresh()
    setArea(next)
    setQuery('')
    setDepartment('')
    setEmployee('')
    setResult(undefined)
    setProblem('')
  }
  useEffect(() => {
    if (!shouldRead) return
    let active = true
    setProblem('')
    drive(org.id, { action: 'list' }, scope).then(
      (data) => {
        if (active) setResult(data)
      },
      (e) => {
        if (active) {
          setResult(undefined)
          setProblem(errorText(e))
        }
      },
    )
    return () => {
      active = false
    }
  }, [org.id, area, scope, shouldRead, revision])
  const files = (result?.files || [])
    .filter((f) => {
      if (
        f.trashed !== (area === trash) ||
        !f.name.normalize('NFKC').toLowerCase().includes(query.trim().normalize('NFKC').toLowerCase())
      )
        return false
      if (area === departments)
        return f.grants.some((g) => g.scope === 'department' && (!department || g.target === department))
      if (area === shared) return f.ownerId !== scope
      return true
    })
    .sort((a, b) => (area === recent ? b.updated - a.updated : a.name.localeCompare(b.name)))
  const upload = (files: File[]) =>
    void run(async () => {
      try {
        await uploadFiles(files, async (name, content) => {
          await drive(org.id, { action: 'put', name, content })
        })
      } finally {
        refresh()
      }
    })
  function move(file: DriveFile, action: 'recover' | 'purge' | 'trash') {
    void run(async () => {
      await drive(org.id, { action, id: file.id, expectedVersion: file.version })
      refresh()
      toast(
        action === 'recover' ? 'File restored.' : action === 'trash' ? 'Moved to trash.' : 'Permanently deleted.',
      )
    })
  }
  function actions(file: DriveFile): MenuItem[] {
    const share = () =>
      void run(async () => {
        // The employee-scoped listing hides grants. Load current owner-visible
        // metadata before editing to avoid treating a redacted list as empty.
        const current = await drive(org.id, { action: 'versions', id: file.id })
        if (!current.file) throw Error('File unavailable. Refresh the drive.')
        setModal({ type: 'share', file: current.file })
      })
    const history = {
      label: 'Version history and activity',
      icon: HistoryIcon,
      onSelect: () => setModal({ type: 'history', file }),
    }
    if (file.trashed)
      return [
        { label: 'Restore', icon: RotateCcw, onSelect: () => move(file, 'recover') },
        history,
        { label: 'Manage access', icon: Share2, onSelect: share },
        {
          label: 'Delete permanently',
          icon: Trash2,
          danger: true,
          onSelect: () =>
            confirmAction(
              'Permanently delete ' + file.name + '?',
              'All versions and this file’s activity will be deleted. This cannot be undone.',
              () => move(file, 'purge'),
            ),
        },
      ]
    return [
      { label: 'Preview', icon: FileText, onSelect: () => setModal({ type: 'preview', file }) },
      {
        label: 'Download',
        icon: Download,
        onSelect: () =>
          void run(async () => {
            const version = await drive(org.id, { action: 'read', id: file.id, version: file.version })
            downloadOriginal(file.name, contentOf(version))
          }),
      },
      { label: 'Edit or rename', icon: Pencil, onSelect: () => setModal({ type: 'edit', file }) },
      { label: 'Upload new version', icon: Upload, onSelect: () => setModal({ type: 'version', file }) },
      history,
      { label: 'Share', icon: Share2, onSelect: share },
      { label: 'Make a copy', icon: Copy, onSelect: () => setModal({ type: 'copy', file }) },
      { label: 'Copy to computer', icon: Monitor, onSelect: () => setModal({ type: 'send', file }) },
      { label: 'Move to trash', icon: Trash2, danger: true, onSelect: () => move(file, 'trash') },
    ]
  }
  const common = { org, close, refresh }
  return (
    <PageView
      title="Files"
      actions={
        area === company && (
          <>
            <UploadButton save={upload} busy={busy} />
            <button className="primary" onClick={() => setModal({ type: 'new' })}>
              <Plus />
              New document
            </button>
          </>
        )
      }
    >
      <div className="res-frame drive-screen">
        <Rail
          active={area}
          change={choose}
          options={[
            [pc, Monitor],
            [company, HardDrive],
            [departments, Users],
            [shared, Share2],
            [recent, Clock3],
            [trash, Trash2],
          ]}
        >
          <hr />
          <button onClick={workspace}>
            <Folders />
            {local}
          </button>
          {result && area !== pc && (
            <small className="res-caption drive-used" title="Versions and trash count toward storage.">
              {bytes(result.used)} of {bytes(result.quota)} used
            </small>
          )}
        </Rail>
        <section aria-label={area}>
          <div className="res-tools">
            {employeeArea && (
              <select
                aria-label="Employee"
                value={employee}
                onChange={(e) => {
                  setEmployee(e.target.value)
                  setResult(undefined)
                  setProblem('')
                }}
              >
                <option value="">Choose an employee</option>
                <EmployeeOptions org={org} />
              </select>
            )}
            {area === departments && (
              <select aria-label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="">All departments</option>
                {departmentNames(org).map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            )}
            {area !== pc && (
              <>
                <Filter value={query} onChange={setQuery} placeholder="Search files" />
                <IconButton label="Refresh files" onClick={refresh}>
                  <RefreshCw />
                </IconButton>
              </>
            )}
          </div>
          {error}
          {employeeArea && !active ? (
            <Blank title="Choose an employee" icon={area === pc ? Monitor : Share2}>
              <small>
                {area === pc
                  ? 'Browse files on an awake computer.'
                  : 'See the drive files shared with that employee. File actions use your owner permissions.'}
              </small>
            </Blank>
          ) : area === pc ? (
            <ComputerFiles key={employee} employeeId={employee} />
          ) : (
            <FileDrop save={area === company && !busy ? upload : undefined}>
              <p className="res-caption drive-info">
                {area === company
                  ? 'Owners can see all files. Employees see their own files and shared files. Drop files here up to 4 MiB each.'
                  : area === shared
                    ? 'Files shared with ' + active?.name + '. Actions use your owner permissions.'
                    : area === departments
                      ? 'Files explicitly shared with a department. Share a file from Company Drive to add it here.'
                      : area === recent
                        ? 'Company Drive files by last change.'
                        : 'Restore files to make them available again. Existing sharing permissions will apply.'}
              </p>
              {problem ? (
                <p role="alert" className="res-error">
                  {problem}
                </p>
              ) : !result ? (
                <p role="status">Loading files…</p>
              ) : !files.length ? (
                <Blank
                  title={query ? 'No matching files.' : area === trash ? 'Trash is empty.' : 'No files yet.'}
                  icon={Folder}
                />
              ) : (
                <div className="res-list">
                  {files.map((file) => {
                    const Icon = /\.(xlsx|ods|csv)$/i.test(file.name) ? FileSpreadsheet : FileText
                    return (
                      <div className="res-line res-file" key={file.id}>
                        <button
                          className="res-item grow"
                          aria-label={file.name}
                          onClick={() => setModal({ type: file.trashed ? 'history' : 'preview', file })}
                        >
                          <Icon data-kind={Icon === FileSpreadsheet ? 'sheet' : ''} />
                          <span className="grow truncate">
                            <b className="truncate">{file.name}</b>
                            <small className="truncate">
                              {actorName(org, file.ownerId)} · {bytes(file.size)} · v{file.version}
                              {area === shared
                                ? ' · ' + file.permissions.join(', ')
                                : file.grants.length
                                  ? ' · Shared'
                                  : ''}
                            </small>
                          </span>
                          <span className="res-date">{displayTime(file.updated)}</span>
                        </button>
                        <Menu
                          trigger={
                            <IconButton label={'Actions for ' + file.name} disabled={busy}>
                              <Ellipsis />
                            </IconButton>
                          }
                          items={actions(file)}
                        />
                      </div>
                    )
                  })}
                </div>
              )}
            </FileDrop>
          )}
        </section>
      </div>
      {modal &&
        (modal.type === 'preview' ? (
          <DriveViewer orgId={org.id} employeeId={employee} driveId={modal.file.id} onClose={close} />
        ) : modal.type === 'share' ? (
          <Sharing {...common} file={modal.file} />
        ) : modal.type === 'history' ? (
          <History {...common} file={modal.file} />
        ) : (
          <EditDriveFile {...common} mode={modal.type} file={modal.type === 'new' ? undefined : modal.file} />
        ))}
    </PageView>
  )
}
