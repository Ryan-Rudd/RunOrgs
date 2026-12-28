import { Fragment, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  Ellipsis,
  File,
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Folders,
  Grid2X2,
  List,
  MessageSquarePlus,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  Star,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react'
import { type FileItem, type Org, log, uid } from '../model'
import { close, edit, open, showChat, toast, useOrg } from '../store'
import { Dialog, IconButton, Menu, PageView } from '../ui'
import { Sheet } from '../computer/Sheet'
import { Blank, departmentNames, displayTime, Filter, Markup, Picker, Rail } from './common'
import { ancestry, canAttach } from './decisions'
import { isAudio, isImage, validName } from './documentIO'
import { usesHermes } from '../operations/execution'
import { services } from '../services'
import { PdfPreview } from './PdfPreview'
import { DriveScreen } from './DriveScreen'

const home = 'Company files'
const folder = (f: FileItem) => f.type === 'folder'
const kind = (f: FileItem) =>
  folder(f) ? 'Folders' : f.sheets ? 'Spreadsheets' : isImage.test(f.content ?? '') ? 'Images' : 'Documents'
const activeFiles = (org: Org) => org.files.filter((f) => canAttach(f, org))
function uniqueName(org: Org, file: FileItem) {
  const base = file.name.replace(/(\.[^.]+)?$/, ' copy$1')
  let next = base
  for (let i = 2; org.files.some((f) => f.name === next && f.parentId === file.parentId); i++)
    next = base.replace(/(\.[^.]+)?$/, ' ' + i + '$1')
  return next
}

type Action = 'New folder' | 'New document' | 'New spreadsheet' | 'Rename' | 'Move' | 'Share' | 'Attach'
type Editor = { action: Action; item?: FileItem }

export function Files() {
  const org = useOrg()
  const [workspace, setWorkspace] = useState('')
  if (!usesHermes(org)) return <WorkspaceFiles key={org.id} />
  if (workspace === org.id) return <WorkspaceFiles key={org.id} back={() => setWorkspace('')} />
  return <DriveScreen key={org.id} workspace={() => setWorkspace(org.id)} />
}

function WorkspaceFiles({ back }: { back?: () => void }) {
  const org = useOrg()
  const picker = useRef<HTMLInputElement>(null)
  const [view, setView] = useState(home)
  const [parent, setParent] = useState('')
  const [grid, setGrid] = useState(false)
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState('Name')
  const [filter, setFilter] = useState('All types')
  const [editor, setEditor] = useState<Editor>()
  const [drag, setDrag] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const sources =
    view === 'Departments'
      ? departmentNames(org).map((name) => ({ id: name, name }))
      : view === 'Employees'
        ? org.employees.filter((e) => !e.archived)
        : []
  const [source, setSource] = useState('')
  const dir = org.files.find((f) => f.id === parent)
  const path = dir ? [...ancestry(dir, org), dir] : []
  const visible = view === 'Trash' ? org.files.filter((f) => f.trashed) : activeFiles(org)
  const files = visible
    .filter((f) => {
      if ((filter !== 'All types' && kind(f) !== filter) || !f.name.toLowerCase().includes(query.toLowerCase()))
        return false
      if (parent) return f.parentId === parent
      const group = org.files.find((p) => p.id === f.parentId)
      if (view === 'Departments')
        return (
          (!!f.data?.department && (!source || f.data.department === source)) ||
          (group?.name === 'Departments' && (!source || f.name === source))
        )
      if (view === 'Employees') return !!f.employeeId && (!source || f.employeeId === source)
      if (view === 'Shared') return !!f.shared?.length || group?.name === 'Shared'
      if (view === 'Starred') return f.pinned
      return view !== home || !!query || !f.parentId
    })
    .sort((a, b) =>
      order === 'Modified' || view === 'Recent'
        ? (b.at ?? 0) - (a.at ?? 0)
        : Number(folder(b)) - Number(folder(a)) || a.name.localeCompare(b.name),
    )

  function browse(next: string, folderId = '') {
    setView(next)
    setParent(folderId)
    setFilter('All types')
    setQuery('')
    setSource('')
    setError('')
  }

  async function upload(files: File[]) {
    if (!files.length) return
    setError('')
    setUploading(true)
    try {
      if (files.length > 20 || files.reduce((sum, file) => sum + file.size, 0) > 15 * 1024 ** 2)
        throw Error('Choose up to 20 files and 15 MB per batch.')
      const items = await Promise.all(files.map(services.files.readUpload))
      let saved = false
      edit((o) => {
        if (o.id !== org.id) return
        for (const file of items) {
          file.parentId = parent || undefined
          if (view === 'Employees' && source) file.employeeId = source
          if (view === 'Departments' && source) file.data = { ...file.data, department: source }
          if (o.files.some((f) => f.parentId === file.parentId && f.name === file.name))
            file.name = uniqueName(o, file)
          o.files.unshift(file)
          log(o, 'File uploaded', 'File', undefined, file.id)
        }
        saved = true
      })
      if (saved) {
        browse(home, parent)
        toast(items.length === 1 ? 'File uploaded.' : items.length + ' files uploaded.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Choose another file.')
    } finally {
      setUploading(false)
    }
  }

  function change(file: FileItem, patch: Partial<FileItem>, title: string) {
    edit((o) => {
      if (o.id !== org.id) return
      const current = o.files.find((f) => f.id === file.id)
      if (current) {
        Object.assign(current, patch)
        log(o, title, 'File', undefined, file.id)
      }
    })
  }
  function copy(item: FileItem) {
    const originals = [item, ...activeFiles(org).filter((f) => ancestry(f, org).includes(item))]
    const ids = new Map(originals.map((f) => [f.id, uid()]))
    const copies = originals.map((f) => ({
      ...structuredClone(f),
      name: item === f ? uniqueName(org, f) : f.name,
      id: ids.get(f.id)!,
      parentId: f === item ? item.parentId : ids.get(f.parentId!),
      at: Date.now(),
      shared: [],
    }))
    edit((o) => {
      o.files.push(...copies)
      log(o, 'File copied', 'File', undefined, copies[0].id)
    })
    toast('Copy created.')
  }
  function commands(item: FileItem) {
    if (item.trashed)
      return [
        {
          label: 'Restore',
          icon: RotateCcw,
          onSelect: () => {
            change(
              item,
              { trashed: false, parentId: ancestry(item, org).some((f) => f.trashed) ? undefined : item.parentId },
              'File restored',
            )
            toast('File restored.')
          },
        },
      ]
    return [
      { label: 'Open', icon: ArrowUpRight, onSelect: () => select(item) },
      {
        label: item.pinned ? 'Remove star' : 'Star',
        icon: Star,
        onSelect: () => change(item, { pinned: !item.pinned }, 'Star changed'),
      },
      { label: 'Rename', icon: Pencil, onSelect: () => setEditor({ action: 'Rename', item }) },
      { label: 'Move', icon: FolderInput, onSelect: () => setEditor({ action: 'Move', item }) },
      { label: 'Copy', icon: Copy, onSelect: () => copy(item) },
      ...(!folder(item) ? [{ label: 'Download', icon: Download, onSelect: () => download(item) }] : []),
      ...(usesHermes(org)
        ? []
        : [
            { label: 'Share with employee', icon: Share2, onSelect: () => setEditor({ action: 'Share', item }) },
            {
              label: 'Attach to conversation',
              icon: MessageSquarePlus,
              onSelect: () => setEditor({ action: 'Attach', item }),
            },
          ]),
      {
        label: 'Move to trash',
        icon: Trash2,
        danger: true,
        onSelect: () => {
          change(item, { trashed: true }, 'File moved to trash')
          toast('File moved to trash.', () => change(item, { trashed: false }, 'File restored'))
        },
      },
    ]
  }

  function select(item: FileItem): void {
    if (item.trashed) return commands(item)[0].onSelect()
    if (folder(item)) browse(home, item.id)
    else open('file', item.id)
  }

  return (
    <PageView
      title={back ? 'Workspace files' : 'Files'}
      actions={
        <>
          {back && (
            <button className="btn" onClick={back}>
              Company Drive
            </button>
          )}
          <button className="btn" disabled={uploading} onClick={() => picker.current?.click()}>
            <Upload />
            {uploading ? 'Uploading…' : 'Upload files'}
          </button>
          <Menu
            trigger={
              <button className="primary">
                <Plus />
                New
              </button>
            }
            items={[
              { label: 'Create folder', icon: FolderPlus, onSelect: () => setEditor({ action: 'New folder' }) },
              { label: 'Document', icon: FilePlus2, onSelect: () => setEditor({ action: 'New document' }) },
              {
                label: 'Spreadsheet',
                icon: FileSpreadsheet,
                onSelect: () => setEditor({ action: 'New spreadsheet' }),
              },
            ]}
          />
        </>
      }
    >
      {back && (
        <p className="res-caption">
          Workspace copies and task results stay in this desktop workspace. Use Company Drive to share files with
          live employees.
        </p>
      )}
      <input
        type="file"
        multiple
        hidden
        ref={picker}
        onChange={(e) => {
          void upload(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <div
        className={'res-frame' + (drag ? ' res-drop' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          void upload(Array.from(e.dataTransfer.files))
        }}
      >
        <Rail
          active={view}
          change={(v) => browse(v)}
          options={[
            [home, Folders],
            ['Departments', Users],
            ['Employees', User],
            ...(!usesHermes(org) ? [['Shared', Share2] as [string, typeof Share2]] : []),
            ['Recent', Clock3],
            ['Starred', Star],
            ['Trash', Trash2],
          ]}
        />
        <section>
          <div className="res-tools">
            <Filter value={query} onChange={setQuery} placeholder="Search files" />
            <select aria-label="File type" value={filter} onChange={(e) => setFilter(e.target.value)}>
              {['All types', 'Folders', 'Documents', 'Spreadsheets', 'Images'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {view !== 'Recent' && (
              <select aria-label="Sort by" value={order} onChange={(e) => setOrder(e.target.value)}>
                <option>Name</option>
                <option>Modified</option>
              </select>
            )}
            <IconButton label={grid ? 'List view' : 'Grid view'} onClick={() => setGrid(!grid)}>
              {grid ? <List /> : <Grid2X2 />}
            </IconButton>
          </div>
          {path.length > 0 && (
            <div className="res-path">
              <button onClick={() => browse(view)}>{view}</button>
              {path.map((f) => (
                <Fragment key={f.id}>
                  <ChevronRight />
                  <button onClick={() => browse(home, f.id)}>
                    <span className="truncate">{f.name}</span>
                  </button>
                </Fragment>
              ))}
            </div>
          )}
          {sources.length > 0 && (
            <div className="res-path">
              <select
                aria-label={'Filter ' + view}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                style={{ width: 'auto', maxWidth: '70%' }}
              >
                <option value="">All</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {error && (
            <p role="alert" className="res-error">
              {error}
            </p>
          )}
          {files.length === 0 ? (
            <Blank
              title={
                query || filter !== 'All types'
                  ? 'No matching files.'
                  : view === 'Trash'
                    ? 'Trash is empty.'
                    : 'No files yet.'
              }
              icon={Folder}
            >
              {view !== 'Trash' && (
                <>
                  <small>Drop files here or choose files up to 5 MB each.</small>
                  <button className="btn" onClick={() => setEditor({ action: 'New folder' })}>
                    <FolderPlus />
                    Create folder
                  </button>
                </>
              )}
            </Blank>
          ) : (
            <div className={grid ? 'res-grid' : 'res-list'}>
              {files.map((item) => {
                const Icon = folder(item)
                  ? Folder
                  : item.sheets
                    ? FileSpreadsheet
                    : kind(item) === 'Images'
                      ? FileImage
                      : typeof item.text === 'string'
                        ? FileText
                        : File
                const who = org.employees.find((e) => e.id === item.employeeId)?.name
                return (
                  <div key={item.id} className="res-file res-line">
                    <Menu
                      context
                      trigger={
                        <button
                          className="res-item grow"
                          aria-label={item.trashed ? 'Restore ' + item.name : item.name}
                          title={item.trashed ? 'Restore ' + item.name : item.name}
                          onClick={() => select(item)}
                        >
                          <Icon data-kind={folder(item) ? 'folder' : item.sheets ? 'sheet' : ''} />
                          <span className="grow">
                            <b className="truncate">{item.name}</b>
                            <small className="truncate">
                              {item.trashed
                                ? 'Click to restore'
                                : [
                                    who || item.data?.department || 'Owner',
                                    !usesHermes(org) && item.shared?.length
                                      ? 'Shared with ' + item.shared.length
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </small>
                          </span>
                          {item.pinned && <Star data-kind="star" />}
                          <span className="res-date">{displayTime(item.at)}</span>
                        </button>
                      }
                      items={commands(item)}
                    />
                    <Menu
                      trigger={
                        <IconButton label={'Actions for ' + item.name}>
                          <Ellipsis />
                        </IconButton>
                      }
                      items={commands(item)}
                    />
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
      {editor && (
        <FileAction
          {...editor}
          parent={parent}
          dismiss={() => setEditor(undefined)}
          done={() => browse(home, parent)}
        />
      )}
    </PageView>
  )
}

function FileAction({
  action,
  item,
  parent,
  dismiss,
  done,
}: Editor & { parent: string; dismiss: () => void; done: () => void }) {
  const org = useOrg()
  const [name, setName] = useState(item?.name ?? '')
  const [body, setBody] = useState('')
  const [location, setLocation] = useState(item?.parentId ?? parent)
  const [employee, setEmployee] = useState(item?.employeeId ?? '')
  const [department, setDepartment] = useState(String(item?.data?.department ?? ''))
  const [shared, setShared] = useState(item?.shared ?? [])
  const [conversation, setConversation] = useState('')
  const [error, setError] = useState('')
  const creating = action.startsWith('New')
  const naming = creating || action === 'Rename'
  const moving = creating || action === 'Move'
  function submit() {
    if (usesHermes(org) && (action === 'Attach' || action === 'Share'))
      return setError('Attachments and file sharing are unavailable for these employees.')
    const extension = action === 'New spreadsheet' ? '.xlsx' : action === 'New document' ? '.md' : ''
    const title = name.trim() + (name.toLowerCase().endsWith(extension) ? '' : extension)
    if (naming && !validName(name)) return setError('Enter a valid name without slashes.')
    if (
      (moving || naming) &&
      activeFiles(org).some((f) => f.id !== item?.id && (f.parentId ?? '') === location && f.name === title)
    )
      return setError('That name is already in use here.')
    const id = item?.id ?? uid()
    edit((o) => {
      const file = o.files.find((f) => f.id === id) ?? { id, name: title, at: Date.now() }
      if (creating) {
        if (action === 'New folder') file.type = 'folder'
        if (action === 'New document') file.text = body
        if (action === 'New spreadsheet') file.sheets = { 'Sheet 1': [[]] }
        o.files.unshift(file)
      }
      if (naming) file.name = title
      if (moving) {
        file.parentId = location || undefined
        file.employeeId = employee || undefined
        file.data = { ...file.data, department }
      }
      if (action === 'Share') file.shared = shared
      if (action === 'Attach') {
        const chat = o.conversations.find((c) => c.id === conversation)!
        chat.attachments = [...new Set([...(chat.attachments ?? []), id])]
      }
      file.at = Date.now()
      log(o, creating ? 'File created' : action + ' · ' + file.name, 'File', undefined, id)
    })
    dismiss()
    if (action === 'Attach') showChat(conversation)
    else if (creating) {
      done()
      if (action !== 'New folder') open('file', id)
    }
    toast(creating ? 'Created ' + title + '.' : 'File updated.')
  }
  return (
    <Dialog title={action} onClose={dismiss}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {naming && (
          <label className="field">
            Name
            <input autoFocus required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        {action === 'New document' && (
          <label className="field">
            Markdown
            <textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
        )}
        {moving && (
          <>
            <label className="field">
              Location
              <select value={location} onChange={(e) => setLocation(e.target.value)}>
                <option value="">{home}</option>
                {activeFiles(org)
                  .filter((f) => folder(f) && f !== item && (!item || !ancestry(f, org).includes(item)))
                  .map((f) => (
                    <option value={f.id} key={f.id}>
                      {[...ancestry(f, org), f].map((x) => x.name).join(' / ')}
                    </option>
                  ))}
              </select>
            </label>
            <div className="res-split">
              <label className="field">
                Department folder
                <select value={department} onChange={(e) => setDepartment(e.target.value)}>
                  <option value="">None</option>
                  {departmentNames(org).map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Employee folder
                <select value={employee} onChange={(e) => setEmployee(e.target.value)}>
                  <option value="">None</option>
                  {org.employees
                    .filter((e) => !e.archived)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          </>
        )}
        {action === 'Share' && (
          <Picker
            label="Employees"
            options={org.employees.filter((e) => !e.archived)}
            value={shared}
            onChange={setShared}
          />
        )}
        {action === 'Attach' && (
          <label className="field">
            Conversation
            <select required value={conversation} onChange={(e) => setConversation(e.target.value)}>
              <option value="">Choose a local conversation</option>
              {org.conversations
                .filter((c) => !c.archived && !c.sourceId && !c.relationId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title || c.members.map((id) => org.employees.find((e) => e.id === id)?.name).join(', ')}
                  </option>
                ))}
            </select>
          </label>
        )}
        {error && (
          <p className="res-error" role="alert">
            {error}
          </p>
        )}
        <div className="res-actions">
          <button type="button" className="btn" onClick={dismiss}>
            Cancel
          </button>
          <button className="primary">{creating ? 'Create' : action === 'Attach' ? 'Attach' : 'Save'}</button>
        </div>
      </form>
    </Dialog>
  )
}

function download(file: FileItem) {
  void services.files.downloadFile(file).catch(() => toast('Could not export this file. Check the file format.'))
}

export function FilePreview({ id }: { id: string }) {
  const org = useOrg()
  const file = org.files.find((f) => f.id === id)
  const [text, setText] = useState<string>()
  if (!file || !canAttach(file, org))
    return <Dialog title="File unavailable">Check the trash or ask the owner to restore this file.</Dialog>
  const data = file.content || ''
  const source =
    usesHermes(org) &&
    org.tasks.find((t) => t.data?.live === true && file.id === 'artifact-' + t.id && t.files?.includes(file.id))
  function save(patch: Partial<FileItem>) {
    edit((o) => {
      const f = o.files.find((f) => f.id === id)
      if (f) {
        Object.assign(f, patch, { at: Date.now() })
        log(o, 'File edited', 'File', undefined, id)
      }
    })
  }
  return (
    <Dialog title={file.name} width={file.sheets ? 1060 : 760}>
      <div className="stack">
        {source && (
          <p className="res-caption">
            Created by {org.employees.find((e) => e.id === source.employeeId)?.name ?? 'a former employee'} ·{' '}
            {source.title}. Edits affect only this workspace copy.
            <button className="btn" onClick={() => open('task', source.id)}>
              View assignment
            </button>
          </p>
        )}
        {file.sheets ? (
          <>
            <div className="res-sheet">
              <Sheet file={file} onChange={(sheets) => save({ sheets })} />
            </div>
            <small className="res-caption">
              Cell edits save automatically. Workbook exports include values only.
            </small>
          </>
        ) : folder(file) ? (
          <div>
            {activeFiles(org)
              .filter((f) => f.parentId === id)
              .map((f) => (
                <button className="res-item" key={f.id} onClick={() => open('file', f.id)}>
                  {f.name}
                </button>
              ))}
            <small className="muted">Manage this folder in Files.</small>
          </div>
        ) : typeof file.text === 'string' ? (
          text !== undefined ? (
            <textarea aria-label="Edit file" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
          ) : /\.(md|markdown)$/i.test(file.name) ? (
            <Markup value={file.text} />
          ) : (
            <pre className="res-read">{file.text}</pre>
          )
        ) : isImage.test(data) ? (
          <img className="res-media" src={data} alt={file.name} />
        ) : isAudio.test(data) ? (
          <audio className="res-media" src={data} controls />
        ) : data.startsWith('data:application/pdf;base64,') ? (
          <PdfPreview data={data} />
        ) : (
          <Blank title="No preview for this file type." icon={File} />
        )}
        <div className="res-actions">
          {typeof file.text === 'string' &&
            !file.sheets &&
            (text === undefined ? (
              <button className="btn" onClick={() => setText(file.text)}>
                <Pencil />
                Edit
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  save({ text })
                  setText(undefined)
                  toast('File saved.')
                }}
              >
                Save changes
              </button>
            ))}
          {!folder(file) && (
            <button className="btn" onClick={() => download(file)}>
              <Download />
              Download
            </button>
          )}
          <button className="btn" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </Dialog>
  )
}
