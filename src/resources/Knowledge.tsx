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
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { type Item, type Org, type Options, uid, log } from '../model'
import { usesHermes } from '../operations/execution'
import { close, confirmAction, edit, go, open, toast, useOrg, useApp } from '../store'
import { Dialog, IconButton, PageView } from '../ui'
import { Blank, departmentNames, displayTime, Filter, Markup, Picker, Rail } from './common'
import { canAttach, canRead, invalidateRequests, list, requestRevision, updateDocument } from './decisions'
import {
  audiences,
  excerptLimit,
  grantPayload,
  grantScope,
  maxSharedDocuments,
  ownerNote,
  privateNote,
  shareError,
} from './knowledgeGrant'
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

function visibility(org: Org, doc: Item) {
  if (!usesHermes(org)) return String(doc.data?.scope || scopes[0])
  if (!doc.data?.hermesShare || !ownerNote(doc)) return 'Owner only'
  if (!excerptLimit(org.settings)) return 'Sharing paused'
  return 'Hermes · ' + doc.data.hermesScope
}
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
          {usesHermes(org) && (
            <button className="btn" onClick={() => go('Intelligence')}>
              Company intelligence
            </button>
          )}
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
            {usesHermes(org) && (
              <label className="row">
                Excerpts per task
                <select
                  aria-label="Excerpts per task"
                  value={excerptLimit(org.settings)}
                  onChange={(event) => {
                    const limit = Number(event.target.value)
                    edit((o) => {
                      o.settings.knowledgeLimit = limit
                      log(o, 'Knowledge retrieval ' + (limit ? 'limit set to ' + limit : 'paused'), 'Knowledge')
                    })
                    toast('Retrieval settings apply after synchronization.')
                  }}
                >
                  <option value={0}>Off</option>
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {usesHermes(org) && (
            <p className="res-caption">
              {excerptLimit(org.settings)
                ? 'Documents are private by default. Open an owner-written note and choose Sharing to grant access to a saved version. Uploads and attachments stay private.'
                : 'Sharing is paused. Turning it back on restores access to previously shared versions after synchronization.'}
            </p>
          )}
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
                    {doc.type || defaults[0]} · {visibility(org, doc)} · {doc.data?.source || 'Workspace'}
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
  const live = usesHermes(org)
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
  function remove() {
    if (!doc) return
    confirmAction(
      'Delete document?',
      'The document and all versions will be removed. Files attached to it will remain in Files.',
      () => {
        const o = useApp.getState().ws.orgs.find((company) => company.id === org.id)
        if (useApp.getState().ws.active !== org.id || !o?.knowledge.some((d) => d.id === doc.id && d.at === at)) {
          setError('This document changed. Reopen it before deleting.')
          return
        }
        edit((current) => {
          invalidateRequests(current, doc.id)
          current.knowledge = current.knowledge.filter((d) => d.id !== doc.id)
          for (const other of current.knowledge) {
            if (list(other.data?.references).includes(doc.id)) {
              other.data = {
                ...other.data,
                references: list(other.data?.references).filter((id) => id !== doc.id),
              }
            }
          }
          log(current, 'Knowledge document deleted', 'Knowledge', undefined, doc.id)
        })
        close()
        toast('Document deleted.')
      },
    )
  }
  function save() {
    setError('')
    if (!name.trim()) return setError('Enter a title.')
    if (doc && doc.at !== at) return setError('A newer revision exists. Reopen this document to review it.')
    const proposing = !live && section === 'Propose'
    if (proposing && (!requester || !proposal.trim() || proposal === doc?.text))
      return setError('Select a contributing employee and change the proposed text.')
    if (
      !live &&
      ((data.scope === 'Selected employees' && !list(data.employees).length) ||
        (data.scope === 'Selected departments' && !list(data.departments).length))
    )
      return setError('Select who can access this document or set it to Owner only.')
    edit((o) => {
      const current = o.knowledge.find((d) => d.id === doc?.id)
      if (proposing && current) {
        requestRevision(o, current, requester, proposal)
        return
      }
      const fields = {
        name: name.trim(),
        type: category,
        data: live ? privateNote(current ? data : { ...data, author: 'owner' }) : data,
        pinned,
      }
      if (current) {
        invalidateRequests(o, current.id)
        updateDocument(current, body)
        if (live && at !== undefined) current.at = Math.max(current.at!, at + 1)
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
    toast(
      live && doc?.data?.hermesShare
        ? 'Saved privately. Previous access ends after synchronization.'
        : proposing
          ? 'Revision submitted for approval.'
          : 'Document saved.',
    )
  }
  const files = org.files.filter((f) => canAttach(f, org) && f.type !== 'folder')
  const references = org.knowledge.filter((d) => !d.trashed && d.id !== doc?.id)
  const versions = doc?.versions ?? []
  const employees = org.employees.filter((e) => !e.archived)
  const authors = doc ? employees.filter((e) => canRead(doc, e)) : []
  const tabs = (doc ? ['Read', 'Write', 'Access', 'History', 'Propose'] : ['Write', 'Read', 'Access']).filter(
    (tab) => !live || !['Access', 'Propose'].includes(tab),
  )
  if (live && doc && ownerNote(doc)) tabs.push('Sharing')
  const sharing = live && section === 'Sharing' && !!doc
  const dirty =
    doc &&
    (at !== doc.at ||
      body !== doc.text ||
      name !== doc.name ||
      category !== doc.type ||
      pinned !== !!doc.pinned ||
      list(data.files).join() !== list(doc.data?.files).join() ||
      list(data.references).join() !== list(doc.data?.references).join())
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
            {tab === 'History' ? <History /> : tab === 'Access' || tab === 'Sharing' ? <Users /> : null}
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
                {category} · {live && doc ? visibility(org, doc) : data.scope} · {data.source}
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
        {sharing && <Sharing org={org} doc={doc} dirty={!!dirty} />}
        {live && doc?.data?.hermesShare && section === 'Write' && (
          <p className="res-caption">
            Saving any edit revokes sharing for the previous version after synchronization. Review the new version
            before sharing again.
          </p>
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
        {!live && section === 'Access' && (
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
        {!live &&
          section === 'Propose' &&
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
          {doc && section === 'Read' && (
            <>
              <IconButton label="Delete document" className="danger" onClick={remove}>
                <Trash2 />
              </IconButton>
              <span className="grow" />
            </>
          )}
          <button className="btn" onClick={close}>
            Close
          </button>
          {sharing ? null : section === 'Propose' ? (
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

function Sharing({ org, doc, dirty }: { org: Org; doc: Item; dirty: boolean }) {
  const [audience, choose] = useState('')
  const [members, select] = useState<string[]>([])
  const [consent, check] = useState(false)
  const [error, fail] = useState('')
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const people = org.employees.filter((e) => !e.archived)
  const active = doc.data?.hermesShare
  const shared = list(doc.data?.hermesAudience)
  const blocked = dirty
    ? 'Save or discard edits before changing access.'
    : shareError(doc) ||
      (!excerptLimit(org.settings)
        ? 'Enable excerpts in Knowledge before sharing.'
        : org.knowledge.filter((d) => !d.trashed && d.data?.hermesShare).length >= maxSharedDocuments
          ? 'Revoke another document before sharing more than ' + maxSharedDocuments + ' notes.'
          : '')
  const candidate = {
    ...doc,
    data: { ...privateNote(doc.data ?? {}), hermesScope: audience, hermesAudience: members },
  }
  async function change(grant: boolean) {
    if (busy.current || (grant && (!consent || blocked || !grantScope(candidate.data)))) return
    busy.current = true
    setPending(true)
    fail('')
    try {
      const next = privateNote(doc.data ?? {})
      if (grant) {
        const bytes = new TextEncoder().encode(grantPayload(org.id, candidate))
        const digest = await crypto.subtle.digest('SHA-256', bytes)
        next.hermesShare = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
        next.hermesScope = audience
        next.hermesAudience = members
      }
      if (useApp.getState().locked || useApp.getState().ws.active !== org.id) return
      let saved = false
      edit((o) => {
        const current = o.knowledge.find((item) => item.id === doc.id)
        if (
          !current ||
          !usesHermes(o) ||
          !ownerNote(current) ||
          current.data?.hermesShare !== active ||
          grantPayload(o.id, current) !== grantPayload(org.id, doc)
        )
          return
        if (grant && (!excerptLimit(o.settings) || shareError(current))) return
        current.data = grant ? next : privateNote(current.data ?? {})
        // A later opt-in, even to the same audience, cannot revive an old review.
        if (!grant) current.at = Math.max(Date.now(), (current.at ?? 0) + 1)
        log(
          o,
          (grant ? 'Shared knowledge version ' : 'Revoked knowledge version ') + doc.id + '@' + doc.at,
          'Knowledge',
          undefined,
          doc.id,
        )
        saved = true
      })
      if (!saved) return fail('This document or company changed. Reopen it before changing access.')
      close()
      toast(grant ? 'Sharing starts after synchronization.' : 'Future retrieval stops after synchronization.')
    } catch {
      fail('Unable to update this version. Reopen the document and retry.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return (
    <>
      <h3>{doc.name}</h3>
      <small className="res-caption">
        Saved version · {displayTime(doc.at)} · {doc.text?.length ?? 0} characters
      </small>
      {active ? (
        <>
          <p>
            {doc.data?.hermesScope}
            {shared.length > 0
              ? ' · ' +
                shared
                  .map((id) =>
                    doc.data?.hermesScope === 'Selected employees'
                      ? (people.find((e) => e.id === id)?.name ?? 'Former employee')
                      : id,
                  )
                  .join(', ')
              : ''}
          </p>
          <p className="res-caption">
            Revoking stops future retrieval after synchronization. Previously sent text can remain in
            conversations, task results and provider records. Revoke before changing the audience.
          </p>
          <button className="btn danger" disabled={pending} onClick={() => void change(false)}>
            Revoke sharing
          </button>
        </>
      ) : blocked ? (
        <p role="status" className="res-caption">
          {blocked}
        </p>
      ) : (
        <>
          <p role="note">
            <strong>The execution host receives this entire saved title and text.</strong> The model provider may
            receive the title and matching excerpts. Only share content you can disclose to both. Never include
            credentials, payment details or secrets. Attachments, earlier versions and linked documents stay
            private.
          </p>
          <details className="res-picker">
            <summary>Inspect the exact text</summary>
            <pre className="res-read">{doc.text}</pre>
          </details>
          <label className="field">
            Audience
            <select
              disabled={pending}
              value={audience}
              onChange={(event) => {
                choose(event.target.value)
                select([])
                check(false)
              }}
            >
              <option value="">Choose an audience</option>
              {audiences.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          {(audience === 'Selected employees' || audience === 'Selected departments') && (
            <Picker
              label={audience === 'Selected employees' ? 'Employees' : 'Departments'}
              options={
                audience === 'Selected employees'
                  ? people
                  : departmentNames(org).map((name) => ({ id: name, name }))
              }
              value={members}
              onChange={(ids) => {
                if (!pending) {
                  select(ids)
                  check(false)
                }
              }}
            />
          )}
          {audience && audience !== 'Selected employees' && (
            <small className="res-caption">
              Includes future employees who join this{' '}
              {audience === 'Every employee' ? 'company' : 'department selection'}.
            </small>
          )}
          {members.length > 0 && !grantScope(candidate.data) && (
            <small role="alert">Choose up to 32 valid employees or departments.</small>
          )}
          <label className="res-checkbox">
            <input
              type="checkbox"
              checked={consent}
              disabled={pending || !grantScope(candidate.data)}
              onChange={(event) => check(event.target.checked)}
            />
            Share this version with Hermes for the selected audience
          </label>
          <button
            className="primary"
            disabled={pending || !consent || !grantScope(candidate.data)}
            onClick={() => void change(true)}
          >
            {pending ? 'Saving…' : 'Share this version'}
          </button>
        </>
      )}
      {error && (
        <p className="res-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
