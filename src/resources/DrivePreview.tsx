import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Download, File, FileSpreadsheet, Folder, Power, RefreshCw } from 'lucide-react'
import { type ComputerFile, computer, drive } from '../runtime/computer'
import { type FileItem } from '../model'
import { Dialog, IconButton } from '../ui'
import { Sheet } from '../computer/Sheet'
import { Blank, displayTime, Filter } from './common'
import { PdfPreview } from './PdfPreview'
import { isImage } from './documentIO'
import { bytes, contentOf, downloadOriginal, errorText, fileLimit, fileName, previewFile } from './DriveContent'
import './drive.css'

type Computer = { orgId: string; employeeId: string }
type Dismiss = { onClose: () => void }

export function DrivePreview({
  name,
  content,
  error,
  onClose,
}: Dismiss & { name: string; content?: string; error?: string }) {
  const [preview, setPreview] = useState<FileItem | null>()
  useEffect(() => {
    let active = true
    setPreview(undefined)
    if (content === undefined) return
    previewFile(name, content).then(
      (item) => {
        if (active) setPreview(item)
      },
      () => {
        if (active) setPreview(null)
      },
    )
    return () => {
      active = false
    }
  }, [content, name])
  const src = preview?.content || ''
  const label = /^Task-[a-f0-9-]{36}\.od[st]$/i.test(name)
    ? name.endsWith('.ods')
      ? 'Calc spreadsheet'
      : 'Writer document'
    : name
  return (
    <Dialog title={label} width={preview?.sheets ? 1060 : 760} onClose={onClose}>
      <div className="stack">
        {error ? (
          <p className="res-error" role="alert">
            {error}
          </p>
        ) : preview === undefined ? (
          <p role="status">Preparing preview…</p>
        ) : preview?.sheets ? (
          <>
            <div className="res-sheet">
              <Sheet file={preview} />
            </div>
            <small className="res-caption">
              Read-only values. Download the original for formulas and formatting.
            </small>
          </>
        ) : preview?.text !== undefined ? (
          <>
            <pre className="res-read">{preview.text}</pre>
            {/\.odt$/i.test(name) && (
              <small className="res-caption">
                Plain text preview. Download the original for images and formatting.
              </small>
            )}
          </>
        ) : isImage.test(src) ? (
          <img className="res-media" alt={name} src={src} />
        ) : src.startsWith('data:application/pdf;base64,') ? (
          <PdfPreview data={src} />
        ) : (
          <Blank title="Preview unavailable" icon={File}>
            <small>Download the original to open this file.</small>
          </Blank>
        )}
        <div className="res-actions">
          {content !== undefined && (
            <button className="btn" onClick={() => downloadOriginal(name, content)}>
              <Download /> Download
            </button>
          )}
          <button className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export function DriveViewer({
  orgId,
  employeeId,
  path,
  driveId,
  onClose,
}: Computer & Dismiss & { path?: string; driveId?: string }) {
  const [data, setData] = useState<{ name: string; content: string }>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    async function read() {
      if (driveId) {
        const result = await drive(orgId, { action: 'read', id: driveId })
        return { name: result.file?.name || 'Drive file', content: contentOf(result) }
      }
      if (!path) throw Error('File location missing.')
      const result = await computer(orgId, employeeId, { op: 'read', path })
      return { name: fileName(path), content: contentOf(result) }
    }
    setData(undefined)
    setError('')
    read().then(
      (file) => {
        if (active) setData(file)
      },
      (e) => {
        if (active) setError(errorText(e))
      },
    )
    return () => {
      active = false
    }
  }, [orgId, employeeId, path, driveId])
  return (
    <DrivePreview
      name={data?.name || (path ? fileName(path) : 'Drive file')}
      content={data?.content}
      error={error}
      onClose={onClose}
    />
  )
}

export function Directory({
  orgId,
  employeeId,
  onSelect,
  actions,
  toolbar,
  revision,
  onFolder,
}: Computer & {
  onSelect: (file: ComputerFile) => void
  actions?: (file: ComputerFile) => ReactNode
  toolbar?: () => ReactNode
  revision?: number
  onFolder?: (name: string) => void
}) {
  const [folder, setFolder] = useState('')
  const [search, setSearch] = useState('')
  const [files, setFiles] = useState<ComputerFile[]>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const wakeId = useRef(0)
  const [count, setCount] = useState(0)
  const refresh = () => setCount((c) => c + 1)
  function browse(path: string) {
    setSearch('')
    setFolder(path)
  }
  useEffect(() => {
    let active = true
    onFolder?.('')
    setFiles(undefined)
    setError('')
    computer(orgId, employeeId, { op: 'list', path: folder }).then(
      (result) => {
        if (!active) return
        if (result.files) {
          setFiles(result.files)
          onFolder?.(folder)
        } else setError(result.status.error || 'Wake this computer to browse its files.')
      },
      (e) => {
        if (active) setError(errorText(e))
      },
    )
    return () => {
      active = false
      wakeId.current++
    }
  }, [orgId, employeeId, folder, count, revision, onFolder])
  async function wake() {
    const id = ++wakeId.current
    setLoading(true)
    try {
      let { status } = await computer(orgId, employeeId, { op: 'wake' })
      const deadline = Date.now() + 60_000
      while (!status.running && !status.error && Date.now() < deadline) {
        if (id !== wakeId.current) return
        setError(status.state)
        await new Promise((resolve) => setTimeout(resolve, 700))
        if (id !== wakeId.current) return
        status = (await computer(orgId, employeeId, { op: 'status' })).status
      }
      if (id !== wakeId.current) return
      if (status.running) refresh()
      else setError(status.error || status.state)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }
  const entries = files?.filter((f) => fileName(f.path).toLowerCase().includes(search.trim().toLowerCase()))
  const parts = folder ? folder.split('/') : []
  return (
    <div>
      <div className="res-tools">
        <Filter value={search} onChange={setSearch} placeholder="Search this folder" />
        <IconButton label="Refresh folder" onClick={refresh} disabled={loading}>
          <RefreshCw />
        </IconButton>
        {folder && files && toolbar?.()}
      </div>
      <div className="res-path">
        <button onClick={() => browse('')}>Home</button>
        {parts.map((part, i) => (
          <Fragment key={i}>
            <ChevronRight />
            <button onClick={() => browse(parts.slice(0, i + 1).join('/'))}>
              <span className="truncate">{part}</span>
            </button>
          </Fragment>
        ))}
      </div>
      {error ? (
        <div className="stack">
          <p role={loading ? 'status' : 'alert'} className={loading ? 'res-caption' : 'res-error'}>
            {error}
          </p>
          <div className="row">
            {(loading || /wake|stopped/i.test(error)) && (
              <button className="btn" disabled={loading} onClick={wake}>
                <Power />
                {loading ? 'Starting…' : 'Wake computer'}
              </button>
            )}
            <button className="btn" disabled={loading} onClick={refresh}>
              Retry
            </button>
          </div>
        </div>
      ) : !entries ? (
        <p role="status">Loading files…</p>
      ) : entries.length === 0 ? (
        <Blank title={search ? 'No matching files.' : 'Folder is empty.'} icon={Folder} />
      ) : (
        <div className="res-list">
          {entries.map((f) => {
            const Icon = f.directory ? Folder : /\.(csv|ods|xlsx)$/i.test(f.path) ? FileSpreadsheet : File
            const tooLarge = !f.directory && f.size > fileLimit
            return (
              <div className="res-file res-line" key={f.path}>
                <button
                  className="res-item grow"
                  title={f.path}
                  disabled={tooLarge}
                  onClick={() => (f.directory ? browse(f.path) : onSelect(f))}
                >
                  <Icon data-kind={f.directory ? 'folder' : ''} />
                  <span className="grow truncate">
                    <b className="truncate">{fileName(f.path)}</b>
                    {!f.directory && (
                      <small>
                        {bytes(f.size)}
                        {tooLarge ? ' · Exceeds 4 MiB transfer limit' : ''}
                      </small>
                    )}
                  </span>
                  <span className="res-date">{displayTime(f.updated)}</span>
                </button>
                {!f.directory && actions?.(f)}
              </div>
            )
          })}
          {files?.length === 1000 && (
            <small className="res-caption">The computer lists up to 1,000 items per folder.</small>
          )}
        </div>
      )}
    </div>
  )
}
export function DrivePicker({
  orgId,
  employeeId,
  onSelect,
  onClose,
}: Computer &
  Dismiss & {
    onSelect: (file: Pick<ComputerFile, 'path' | 'size' | 'updated'>) => void
  }) {
  return (
    <Dialog title="Choose a computer file" width={640} onClose={onClose}>
      <Directory
        key={orgId + '/' + employeeId}
        orgId={orgId}
        employeeId={employeeId}
        onSelect={({ path, size, updated }) => onSelect({ path, size, updated })}
      />
    </Dialog>
  )
}
