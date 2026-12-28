import { useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  Download,
  Ellipsis,
  File,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import * as Popover from '@radix-ui/react-popover'
import { type Conversation, type Org } from '../model'
import { useApp, useOrg, close, confirmAction, edit, open, showChat, toast, saveText } from '../store'
import { Avatar, Dialog, Menu } from '../ui'
import { isRelationshipActive, relationshipAvailable } from '../operations/policy'
import { canAttach } from '../resources/decisions'
import { createThread, orderedHistory, participants, removeThread, threadName } from './threads'
import { live } from '../runtime/client'
import { Picker } from './Picker'

export function exportConversation(org: Org, conversation: Conversation) {
  const title = threadName(org, conversation)
  const messages = conversation.messages.map((m) => {
    const who = m.sender === 'owner' ? 'Owner' : (org.employees.find((e) => e.id === m.sender)?.name ?? m.sender)
    const attached = (m.files || []).map((id) => org.files.find((f) => f.id === id)?.name).filter(Boolean)
    return [`## ${who} · ${new Date(m.at).toLocaleString()}`, m.action, m.text, ...attached]
      .filter(Boolean)
      .join('\n\n')
  })
  saveText(
    title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 140) + '.md',
    [`# ${org.name} · ${title}`, ...messages].join('\n\n'),
  )
}

const modes = ['People', 'Department', 'Project', 'Cross-company'] as const
type Mode = (typeof modes)[number]

export function NewConversation() {
  const org = useOrg()
  const connected = live(org)
  const initial = useApp((s) => s.modal?.id)
  const [mode, setMode] = useState<Mode>('People')
  const [selected, setSelected] = useState<string[]>(initial ? [initial] : [])
  const [scope, setScope] = useState('')
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState('')
  const [context, setContext] = useState('')
  const [files, setFiles] = useState<string[]>([])
  const [showFiles, setShowFiles] = useState(false)
  const staff = org.employees.filter((e) => !e.archived)
  const departments = [...new Set(staff.flatMap((e) => (e.department ? [e.department] : [])))]
  const projects = [...new Set([...org.objectives.map((x) => x.name), ...(org.objective ? [org.objective] : [])])]
  const external = mode === 'Cross-company'
  const relation = external ? org.relationships.find((r) => r.id === scope) : undefined
  const available = external
    ? staff.filter(
        (e) =>
          relation && relationshipAvailable(relation, e.id) && isRelationshipActive(org, relation.targetId, e.id),
      )
    : mode === 'Department'
      ? staff.filter((e) => e.department === scope)
      : staff
  const members = (mode === 'Department' ? available.map((e) => e.id) : selected).filter((id) =>
    available.some((e) => e.id === id),
  )
  const searched = available.filter((e) =>
    [e.name, e.role, e.department].join(' ').toLowerCase().includes(search.toLowerCase()),
  )
  const subject = title.trim() || relation?.name || scope
  const allowed =
    (!connected || (members.length === 1 && !external)) &&
    members.length > 0 &&
    (mode !== 'Project' || !!subject) &&
    (!external || !!relation)
  const toggle = (id: string) =>
    setSelected(
      members.includes(id) ? members.filter((x) => x !== id) : [...(external || connected ? [] : members), id],
    )
  const attachments =
    connected || external ? [] : org.files.filter((f) => f.type !== 'folder' && canAttach(f, org))
  return (
    <Dialog title="New conversation" width={550}>
      <form
        className="stack ro-thread-setup"
        onSubmit={(e) => {
          e.preventDefault()
          if (!allowed) return
          edit((o) => {
            const c = createThread(o, members, subject, relation?.id)
            c.draft = context
            c.attachments = attachments.filter((f) => files.includes(f.id)).map((f) => f.id)
          })
          close()
          requestAnimationFrame(() => window.dispatchEvent(new Event('focusChat')))
        }}
      >
        <div className="ro-switch">
          {(connected ? modes.filter((x) => x === 'People' || x === 'Project') : modes).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => {
                setMode(value)
                setSelected([])
                setSearch('')
                setScope('')
                if (value === 'Cross-company') {
                  setFiles([])
                  setShowFiles(false)
                }
              }}
            >
              {value}
            </button>
          ))}
        </div>
        {connected && (
          <p className="muted">
            Choose one employee for a private Hermes session. File attachments, group chat and cross-company
            delivery are unavailable here.
          </p>
        )}
        {mode === 'Department' && (
          <label className="field">
            Department
            <select value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="">Select a department</option>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        )}
        {mode === 'Project' && (
          <label className="field">
            Project or objective
            <input
              list="ro-project-list"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              placeholder="Choose or name a project"
            />
            <datalist id="ro-project-list">
              {projects.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </datalist>
          </label>
        )}
        {external && (
          <>
            <label className="field">
              Approved relationship
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value)
                  setSelected([])
                }}
              >
                <option value="">Select a relationship</option>
                {org.relationships
                  .filter((r) => relationshipAvailable(r))
                  .map((r) => (
                    <option value={r.id} key={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </label>
            <p className="muted">
              Choose one employee to share messages through this relationship. Files and private workspace data
              stay in {org.name}.
            </p>
          </>
        )}
        {members.length > 0 && mode !== 'Department' && (
          <div className="ro-chips">
            {members.map((id, i) => {
              const e = staff.find((x) => x.id === id)!
              return (
                <button type="button" key={id} onClick={() => toggle(id)} aria-label={'Remove ' + e.name}>
                  <Avatar person={e} size={19} />
                  {e.name}
                  {i === 0 && members.length > 1 && <small>Lead</small>}
                  <X />
                </button>
              )
            })}
          </div>
        )}
        <div className="ro-directory">
          <label className="ro-filter">
            <Search />
            <input
              type="search"
              value={search}
              autoFocus={!external}
              aria-label="Find employees"
              placeholder="Search employees, roles or departments"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="ro-list">
            {searched.map((e) => (
              <button
                key={e.id}
                type="button"
                disabled={mode === 'Department'}
                aria-pressed={members.includes(e.id)}
                onClick={() => toggle(e.id)}
              >
                <Avatar person={e} size={30} />
                <span className="grow">
                  {e.name}
                  <small>{e.role}</small>
                </span>
                {members.includes(e.id) && <Check />}
              </button>
            ))}
            {!searched.length && (
              <p className="muted">
                {mode === 'Department' && !scope
                  ? 'Select a department to include its members.'
                  : external
                    ? 'No eligible employee for this selection.'
                    : 'No matching employees.'}
              </p>
            )}
          </div>
        </div>
        <label className="field">
          Subject
          <input
            maxLength={200}
            value={title}
            placeholder={relation?.name || scope || 'Optional conversation name'}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field">
          Initial context
          <textarea
            rows={2}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Add an opening draft to review before sending…"
          />
        </label>
        {showFiles && (
          <div className="ro-directory">
            <Picker
              label="Find a workspace file"
              options={attachments.map((f) => ({
                key: f.id,
                name: f.name,
                scope: files.includes(f.id) ? 'Attached' : '',
                icon: <File />,
                choose: () =>
                  setFiles(files.includes(f.id) ? files.filter((id) => id !== f.id) : [...files, f.id]),
              }))}
              empty="No files yet. You can upload files in the conversation."
            />
          </div>
        )}
        <div className="dialog-actions">
          {!external && !connected && (
            <button
              className="btn"
              style={{ marginRight: 'auto' }}
              type="button"
              onClick={() => setShowFiles(!showFiles)}
            >
              <Paperclip />
              {showFiles ? 'Hide files' : 'Attach files'}
              {files.length ? ' (' + files.length + ')' : ''}
            </button>
          )}
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={!allowed}>
            Start conversation
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function label(o: Org, c: Conversation) {
  return c.title || c.messages.find((m) => m.sender === 'owner')?.text || c.messages[0]?.text || threadName(o, c)
}
export function ThreadDropdown({ org, thread }: { org: Org; thread: Conversation }) {
  const [visible, setVisible] = useState(false)
  const employee = participants(org, thread)[0]
  const history = visible
    ? orderedHistory(org.conversations.filter((c) => !c.archived && c.members.includes(thread.members[0])))
    : []
  const name =
    thread.members.length === 1 && !thread.relationId && employee ? employee.name : threadName(org, thread)
  return (
    <Popover.Root open={visible} onOpenChange={setVisible}>
      <Popover.Trigger
        className="ro-history-toggle"
        title="Conversation history"
        aria-label={'Conversation history · ' + name}
      >
        <span className="truncate">{name}</span>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="m4 6 4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="ro-pop"
          align="start"
          sideOffset={8}
          collisionPadding={10}
          aria-label="Conversation history"
        >
          <Picker
            label="Search threads"
            options={history.map((c) => ({
              key: c.id,
              name: label(org, c),
              scope: c.id === thread.id ? 'Current' : c.pinned ? 'Pinned' : '',
              icon: c.pinned ? <Pin /> : undefined,
              choose: () => {
                setVisible(false)
                showChat(c.id)
              },
            }))}
          />
          <div className="ro-pop-actions">
            <button
              onClick={() => {
                setVisible(false)
                open('newChat', employee?.id)
              }}
            >
              <MessageSquarePlus />
              New thread
            </button>
            <button
              onClick={() => {
                setVisible(false)
                open('history')
              }}
            >
              All conversations
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
export function ConversationHistory() {
  const org = useOrg()
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState(false)
  const [limit, setLimit] = useState(60)
  const [rename, setRename] = useState<string>()
  const [name, setName] = useState('')
  const needle = search.toLowerCase().trim()
  const results = orderedHistory(
    org.conversations.filter(
      (c) =>
        Boolean(c.archived) === archived &&
        (!needle ||
          [c.title, ...participants(org, c).map((e) => e.name)].join(' ').toLowerCase().includes(needle) ||
          c.messages.some((m) => m.text.toLowerCase().includes(needle))),
    ),
  )
  function change(id: string, patch: Partial<Conversation>) {
    edit((o) => {
      const found = o.conversations.find((c) => c.id === id)
      if (found) Object.assign(found, patch)
    })
  }
  return (
    <Dialog title="Conversation history" width={600}>
      <div className="stack">
        <div className="row">
          <input
            type="search"
            placeholder="Search messages, titles and participants"
            aria-label="Search conversation history"
            autoFocus
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLimit(60)
            }}
          />
          <button className="btn" aria-pressed={archived} onClick={() => setArchived(!archived)}>
            <Archive />
            {archived ? 'Show active' : 'Archived'}
          </button>
        </div>
        <div className="ro-history-list">
          {results.slice(0, limit).map((c) => {
            const members = participants(org, c)
            const title = label(org, c)
            const latest = c.messages.at(-1)
            return rename === c.id ? (
              <form
                className="row"
                key={c.id}
                onSubmit={(e) => {
                  e.preventDefault()
                  if (name.trim()) {
                    change(c.id, { title: name.trim() })
                    setRename(undefined)
                  }
                }}
              >
                <input
                  aria-label="Conversation name"
                  autoFocus
                  maxLength={200}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button type="button" className="btn" onClick={() => setRename(undefined)}>
                  Cancel
                </button>
                <button className="primary" disabled={!name.trim()}>
                  Save
                </button>
              </form>
            ) : (
              <div className="row" key={c.id}>
                <button
                  className="grow"
                  onClick={() => {
                    close()
                    showChat(c.id)
                  }}
                >
                  {members[0] && <Avatar person={members[0]} size={32} />}
                  <span className="grow truncate">
                    {title}
                    <small className="truncate">
                      {members.map((e) => e.name).join(', ')} ·{' '}
                      {latest ? new Date(latest.at).toLocaleDateString() : 'New thread'}
                    </small>
                  </span>
                  {c.pinned && <Pin />}
                </button>
                <Menu
                  trigger={
                    <button title="Manage conversation" aria-label={'Manage ' + title.slice(0, 40)}>
                      <Ellipsis />
                    </button>
                  }
                  items={[
                    {
                      label: 'Rename',
                      icon: Pencil,
                      onSelect: () => {
                        setRename(c.id)
                        setName(title.slice(0, 200))
                      },
                    },
                    {
                      label: c.pinned ? 'Unpin' : 'Pin',
                      icon: c.pinned ? PinOff : Pin,
                      onSelect: () => change(c.id, { pinned: !c.pinned }),
                    },
                    {
                      label: archived ? 'Restore' : 'Archive',
                      icon: archived ? ArchiveRestore : Archive,
                      onSelect: () => change(c.id, { archived: !archived }),
                    },
                    {
                      label: 'Export conversation',
                      icon: Download,
                      onSelect: () => exportConversation(org, c),
                    },
                    'separator',
                    {
                      label: live(org) ? 'Hermes history · archive only' : 'Delete conversation',
                      disabled: live(org),
                      icon: Trash2,
                      danger: true,
                      onSelect: () =>
                        confirmAction(
                          'Delete conversation?',
                          'This removes its local messages and unsent drafts. Files and related work will remain.',
                          () => {
                            edit((o) => {
                              removeThread(o, c.id)
                            })
                            toast('Conversation deleted.')
                          },
                        ),
                    },
                  ]}
                />
              </div>
            )
          })}
          {results.length > limit && (
            <button className="ro-load" onClick={() => setLimit(limit + 60)}>
              Load more conversations
            </button>
          )}
          {!results.length && (
            <p className="muted">
              No {archived ? 'archived ' : ''}conversations {needle ? 'found.' : 'yet.'}
            </p>
          )}
        </div>
        <div className="dialog-actions">
          <button className="btn" onClick={() => open('newChat')}>
            <MessageSquarePlus />
            New conversation
          </button>
        </div>
      </div>
    </Dialog>
  )
}
