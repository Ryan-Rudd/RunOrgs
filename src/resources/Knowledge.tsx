import { useRef, useState } from 'react'
import {
  Bold,
  BookOpen,
  FileText,
  Folder,
  FolderPlus,
  Heading2,
  History,
  Italic,
  Link,
  List,
  Paperclip,
  Pin,
  Plus,
  Table,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { type Item, type Org, type Options, uid, log } from '../model'
import { close, edit, open, toast, useOrg, useApp } from '../store'
import { Dialog, IconButton, PageView } from '../ui'
import { Blank, departmentNames, displayTime, Filter, Markup, Picker, Rail } from './common'
import { canAttach, canRead, invalidateRequests, list, requestRevision, updateDocument } from './decisions'
import { services } from '../services'

const defaults = [
  'Company overview',
  'Products and services',
  'Business strategy',
  'Operating procedures',
  'Brand guidelines',
  'Customer information',
  'Policies',
  'Research',
  'Meeting notes',
]
const scopes = ['Owner only', 'Executives only', 'Selected employees', 'Selected departments', 'Every employee']
const all = 'All documents'
function collections(org: Org) {
  return [
    ...new Set([
      ...defaults,
      ...list(org.settings.collections),
      ...org.knowledge.map((d) => d.type || defaults[0]),
    ]),
  ]
}

export function Knowledge() {
  const org = useOrg()
  const [filter, setFilter] = useState(all)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const categories = collections(org)
  const collection = categories.includes(filter) ? filter : defaults[0]
  const docs = org.knowledge
    .filter(
      (d) =>
        !d.trashed &&
        (filter === all || (filter === 'Pinned' ? d.pinned : (d.type ?? defaults[0]) === filter)) &&
        [d.name, d.text, d.type].join(' ').toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.at ?? 0) - (a.at ?? 0))
  function create() {
    if (!name.trim() || [...categories, all, 'Pinned'].some((c) => c.toLowerCase() === name.trim().toLowerCase()))
      return
    edit((o) => {
      o.settings.collections = [...list(o.settings.collections), name.trim()]
      log(o, 'Knowledge collection created', 'Knowledge')
    })
    setFilter(name.trim())
    setQuery('')
    setName('')
    setCreating(false)
  }
  async function importDocument(file: File) {
    try {
      setError('')
      const item = await services.files.readUpload(file)
      const doc: Item = {
        id: uid(),
        at: Date.now(),
        type: collection,
        name: item.name,
        text: item.text ?? '',
        data: { scope: 'Owner only', source: 'Upload', files: [item.id] },
      }
      edit((o) => {
        if (o.id !== org.id) return
        o.files.push(item)
        o.knowledge.push(doc)
        log(o, 'Knowledge document uploaded', 'Knowledge', undefined, doc.id)
      })
      toast('Uploaded to ' + collection + '.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this document.')
    }
  }
  return (
    <PageView
      title="Knowledge"
      actions={
        <>
          <button className="btn" onClick={() => upload.current?.click()}>
            <Upload />
            Upload
          </button>
          <button className="primary" onClick={() => open('knowledge', '', collection)}>
            <Plus />
            New document
          </button>
        </>
      }
    >
      <input
        hidden
        type="file"
        ref={upload}
        onChange={(e) => {
          if (e.target.files?.[0]) void importDocument(e.target.files[0])
          e.target.value = ''
        }}
      />
      <div className="res-frame">
        <Rail
          options={[[all, BookOpen], ['Pinned', Pin], ...categories.map((c): [string, LucideIcon] => [c, Folder])]}
          active={filter}
          change={(x) => {
            setFilter(x)
            setQuery('')
          }}
        >
          <hr />
          <button onClick={() => setCreating(true)}>
            <FolderPlus />
            New collection
          </button>
        </Rail>
        <section>
          <div className="res-tools">
            <Filter value={query} onChange={setQuery} placeholder="Search knowledge" />
          </div>
          {error && (
            <p className="res-error" role="alert">
              {error}
            </p>
          )}
          <div className="row res-heading">
            <span className="grow truncate">{filter}</span>
            <span>
              {docs.length} {docs.length === 1 ? 'document' : 'documents'}
            </span>
          </div>
          {!docs.length && (
            <Blank title={query ? 'No matching documents.' : 'No documents here yet.'} icon={BookOpen}>
              {query ? (
                <button className="btn" onClick={() => setQuery('')}>
                  Clear search
                </button>
              ) : (
                <button className="btn" onClick={() => open('knowledge', '', collection)}>
                  Create document
                </button>
              )}
            </Blank>
          )}
          {docs.map((doc) => (
            <div className="row res-line" key={doc.id}>
              <button className="res-item grow" onClick={() => open('knowledge', doc.id)}>
                <FileText />
                <span className="grow">
                  <b className="truncate">{doc.name}</b>
                  <small className="truncate">
                    {doc.type || defaults[0]} · {doc.data?.scope || scopes[0]} · {doc.data?.source || 'Workspace'}
                  </small>
                </span>
                <span className="res-date">{displayTime(doc.at)}</span>
              </button>
              <IconButton
                label={doc.pinned ? 'Unpin document' : 'Pin document'}
                onClick={() =>
                  edit((o) => {
                    o.knowledge.find((d) => d.id === doc.id)!.pinned = !doc.pinned
                  })
                }
              >
                <Pin fill={doc.pinned ? 'currentColor' : 'none'} />
              </IconButton>
            </div>
          ))}
        </section>
      </div>
      {creating && (
        <Dialog title="New collection" onClose={() => setCreating(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              create()
            }}
          >
            <label className="field">
              Collection name
              <input required autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </label>
            {[...categories, all, 'Pinned'].some((c) => c.toLowerCase() === name.trim().toLowerCase()) ? (
              <p role="alert" className="res-error">
                A collection with this name already exists.
              </p>
            ) : (
              <div className="res-actions">
                <button className="primary" disabled={!name.trim()}>
                  Create collection
                </button>
              </div>
            )}
          </form>
        </Dialog>
      )}
    </PageView>
  )
}

const toolbar: [LucideIcon, string, string, string, string][] = [
  [Heading2, 'Heading', '\n## ', 'Heading', '\n'],
  [Bold, 'Bold', '**', 'Bold', '**'],
  [Italic, 'Italic', '_', 'Italic', '_'],
  [List, 'List', '\n- ', 'Item', '\n'],
  [Link, 'Link', '[', 'Label', '](https://example.com)'],
  [Table, 'Table', '\n| Item | Value |\n|---|---|\n| ', 'Example', ' | 1 |\n'],
]

export function KnowledgeDetail({ id }: { id: string }) {
  const org = useOrg()
  const doc = org.knowledge.find((d) => d.id === id && !d.trashed)
  if (id && !doc)
    return <Dialog title="Document unavailable">This document is no longer in this organization.</Dialog>
  return <DocumentEditor key={org.id + id} org={org} doc={doc} />
}

function DocumentEditor({ org, doc }: { org: Org; doc?: Item }) {
  const [name, setName] = useState(doc?.name ?? '')
  const [body, setBody] = useState(doc?.text ?? '')
  const [at] = useState(doc?.at)
  const [section, setSection] = useState(doc ? 'Read' : 'Write')
  const [pinned, setPinned] = useState(!!doc?.pinned)
  const [data, setData] = useState<Options>({ scope: scopes[0], source: 'Workspace', ...doc?.data })
  const [error, setError] = useState('')
  const [version, setVersion] = useState((doc?.versions?.length ?? 1) - 1)
  const [requester, setRequester] = useState('')
  const [proposal, setProposal] = useState(doc?.text ?? '')
  const editor = useRef<HTMLTextAreaElement>(null)
  const initial = useApp((s) => s.modal?.tab)
  const [category, setCategory] = useState(
    doc?.type || (initial && collections(org).includes(initial) ? initial : defaults[0]),
  )
  function update(key: string, value: Options[string]) {
    setData({ ...data, [key]: value })
  }
  function insert(prefix: string, fallback: string, suffix: string) {
    const input = editor.current
    if (!input) return
    const { selectionStart: start, selectionEnd: end } = input
    const text = body.slice(start, end) || fallback
    setBody(body.slice(0, start) + prefix + text + suffix + body.slice(end))
    requestAnimationFrame(() => {
      input.focus()
      input.setSelectionRange(start + prefix.length, start + prefix.length + text.length)
    })
  }
  function save() {
    setError('')
    if (!name.trim()) return setError('Enter a title.')
    if (doc && doc.at !== at) return setError('A newer revision exists. Reopen this document to review it.')
    const proposing = section === 'Propose'
    if (proposing && (!requester || !proposal.trim() || proposal === doc?.text))
      return setError('Select a contributing employee and change the proposed text.')
    if (
      (data.scope === 'Selected employees' && !list(data.employees).length) ||
      (data.scope === 'Selected departments' && !list(data.departments).length)
    )
      return setError('Select who can access this document or set it to Owner only.')
    edit((o) => {
      const current = o.knowledge.find((d) => d.id === doc?.id)
      if (proposing && current) {
        requestRevision(o, current, requester, proposal)
        return
      }
      const fields = { name: name.trim(), type: category, data, pinned }
      if (current) {
        invalidateRequests(o, current.id)
        updateDocument(current, body)
        Object.assign(current, fields)
      } else {
        o.knowledge.push({ ...fields, id: uid(), text: body, at: Date.now() })
      }
      log(
        o,
        current ? 'Knowledge document updated' : 'Knowledge document created',
        'Knowledge',
        undefined,
        current?.id ?? o.knowledge.at(-1)!.id,
      )
    })
    close()
    toast(proposing ? 'Revision submitted for approval.' : 'Document saved.')
  }
  const files = org.files.filter((f) => canAttach(f, org) && f.type !== 'folder')
  const references = org.knowledge.filter((d) => !d.trashed && d.id !== doc?.id)
  const versions = doc?.versions ?? []
  const employees = org.employees.filter((e) => !e.archived)
  const authors = doc ? employees.filter((e) => canRead(doc, e)) : []
  const tabs = doc ? ['Read', 'Write', 'Access', 'History', 'Propose'] : ['Write', 'Read', 'Access']
  return (
    <Dialog title={doc ? 'Knowledge document' : 'New document'} width={760}>
      <div className="res-tabs">
        {tabs.map((tab) => (
          <button
            key={tab}
            aria-pressed={section === tab}
            onClick={() => {
              setSection(tab)
              setError('')
            }}
          >
            {tab === 'History' ? <History /> : tab === 'Access' ? <Users /> : null}
            {tab}
          </button>
        ))}
      </div>
      <div className="stack">
        {section === 'Read' && (
          <>
            <div>
              <h2 style={{ overflowWrap: 'anywhere' }}>{name || 'Untitled document'}</h2>
              <small className="res-caption">
                {category} · {data.scope} · {data.source}
                {doc?.at ? ' · ' + displayTime(doc.at) : ''}
              </small>
            </div>
            <Markup value={body || '*No text yet.*'} />
            {files
              .filter((f) => list(data.files).includes(f.id))
              .map((f) => (
                <button key={f.id} className="res-item" onClick={() => open('file', f.id)}>
                  <Paperclip />
                  {f.name}
                </button>
              ))}
            {references
              .filter((d) => list(data.references).includes(d.id))
              .map((d) => (
                <button key={d.id} className="res-item" onClick={() => open('knowledge', d.id)}>
                  <BookOpen />
                  {d.name}
                </button>
              ))}
          </>
        )}
        {section === 'Write' && (
          <>
            <label className="field">
              Title
              <input
                required
                autoFocus={!doc}
                value={name}
                placeholder="Document title"
                maxLength={256}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="row">
              <select aria-label="Collection" value={category} onChange={(e) => setCategory(e.target.value)}>
                {collections(org).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <IconButton label={pinned ? 'Unpin' : 'Pin'} onClick={() => setPinned(!pinned)}>
                <Pin fill={pinned ? 'currentColor' : 'none'} />
              </IconButton>
            </div>
            <div>
              <div className="row">
                {toolbar.map(([Icon, label, prefix, fallback, suffix]) => (
                  <IconButton label={label} key={label} onClick={() => insert(prefix, fallback, suffix)}>
                    <Icon />
                  </IconButton>
                ))}
                <span className="grow" />
                <small className="res-caption">Markdown</small>
              </div>
              <textarea
                ref={editor}
                aria-label="Document content"
                style={{ minHeight: '26vh' }}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a note or paste Markdown…"
              />
            </div>
            <div className="res-split">
              <Picker
                label="Attachments"
                options={files}
                value={list(data.files)}
                onChange={(v) => update('files', v)}
              />
              <Picker
                label="References"
                options={references}
                value={list(data.references)}
                onChange={(v) => update('references', v)}
              />
            </div>
          </>
        )}
        {section === 'Access' && (
          <>
            <label className="field">
              Who can use this document?
              <select value={String(data.scope)} onChange={(e) => update('scope', e.target.value)}>
                {scopes.map((scope) => (
                  <option key={scope}>{scope}</option>
                ))}
              </select>
            </label>
            {data.scope === 'Selected employees' && (
              <Picker
                label="Employees"
                options={employees}
                value={list(data.employees)}
                onChange={(v) => update('employees', v)}
              />
            )}
            {data.scope === 'Selected departments' && (
              <Picker
                label="Departments"
                options={departmentNames(org).map((name) => ({ name, id: name }))}
                value={list(data.departments)}
                onChange={(v) => update('departments', v)}
              />
            )}
            <small className="res-caption">
              Only authorized employees can reference this text in a conversation. Attached files and linked
              documents retain their own access rules.
            </small>
          </>
        )}
        {section === 'History' &&
          (!versions.length ? (
            <Blank icon={History} title="No earlier versions." />
          ) : (
            <>
              <select aria-label="Version" value={version} onChange={(e) => setVersion(Number(e.target.value))}>
                {versions.map((v, i) => (
                  <option key={i} value={i}>
                    Version {i + 1} · {displayTime(v.at)}
                  </option>
                ))}
              </select>
              <Markup value={versions[version]?.text ?? ''} />
              <button
                className="btn"
                onClick={() => {
                  setBody(versions[version].text)
                  setSection('Write')
                }}
              >
                Restore to editor
              </button>
            </>
          ))}
        {section === 'Propose' &&
          (!authors.length ? (
            <Blank icon={Users} title="No authorized employees.">
              <small>Grant access and save the document before requesting a revision.</small>
            </Blank>
          ) : (
            <>
              <p className="muted">
                Simulate an employee proposal. The current version stays available until you approve the update in
                Approvals.
              </p>
              <label className="field">
                Employee
                <select value={requester} onChange={(e) => setRequester(e.target.value)}>
                  <option value="">Choose employee</option>
                  {authors.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Proposed text
                <textarea
                  style={{ minHeight: '28vh' }}
                  value={proposal}
                  onChange={(e) => setProposal(e.target.value)}
                />
              </label>
            </>
          ))}
        {error && (
          <p className="res-error" role="alert">
            {error}
          </p>
        )}
        <div className="res-actions">
          <button className="btn" onClick={close}>
            Close
          </button>
          {section === 'Propose' ? (
            authors.length > 0 && (
              <button className="primary" onClick={save}>
                Request approval
              </button>
            )
          ) : section === 'Read' && doc && body === doc.text ? (
            <button className="primary" onClick={() => setSection('Write')}>
              Edit document
            </button>
          ) : (
            <button className="primary" onClick={save}>
              Save document
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
