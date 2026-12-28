import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  ArrowUp,
  AtSign,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  File,
  Folder,
  Image,
  Mic,
  Monitor,
  Paperclip,
  Plus,
  Puzzle,
  Search,
  ShieldCheck,
  Square,
  UsersRound,
  X,
} from 'lucide-react'
import { levels, log, type Conversation, type Message, type Org, type Task } from '../model'
import { edit, go, toast, update, useApp } from '../store'
import { Avatar, Dialog, Menu, OrgIcon } from '../ui'
import { isRelationshipActive, relationshipAvailable } from '../operations/policy'
import { canAttach, canRead } from '../resources/decisions'
import { readUpload } from '../resources/files'
import { services } from '../services'
import { Voice } from './Voice'
import { Picker, type Choice } from './Picker'
import { setPaused } from './Delegation'
import { participants, autonomyCap, effectiveAutonomy } from './threads'

type Reference = 'Mention' | 'Files' | 'Folders' | 'Knowledge' | 'Tasks' | 'Computer sessions'
type Props = {
  org: Org
  thread: Conversation
  reply?: Message
  dismissReply: () => void
  running: Task[]
  sent: () => void
}

export function Composer({ org, thread, reply, dismissReply, running, sent }: Props) {
  const input = useRef<HTMLTextAreaElement>(null)
  const insertedAt = useRef<number | undefined>(undefined)
  const upload = useRef<HTMLInputElement>(null)
  const [record, setRecord] = useState(false)
  const [loading, setLoading] = useState(false)
  const [picker, setPicker] = useState<Reference>()
  const [error, setError] = useState('')
  const enterToSend = useApp((s) => s.ws.prefs.enterToSend !== false)
  const companies = useApp((s) => s.ws.orgs)
  const members = participants(org, thread)
  const lead = members[0]
  const draft = thread.draft ?? ''
  const attached = thread.attachments || []
  const orgId = org.id
  const threadId = thread.id
  const cap = autonomyCap(org, members)
  const level = effectiveAutonomy(org, thread)
  const external = Boolean(thread.relationId)
  const relation = org.relationships.find((r) => r.id === thread.relationId)
  const target = companies.find((o) => o.id === (thread.sourceId || relation?.targetId))
  const editable = !thread.archived && !members.some((e) => e.archived)
  const canSend = editable && !loading && !record && (!!draft.trim() || attached.length > 0)

  function patch(changes: Partial<Conversation>) {
    edit((o) => {
      const c = o.conversations.find((c) => c.id === thread.id)
      if (c) Object.assign(c, changes)
    })
  }
  useEffect(() => {
    const focus = () => input.current?.focus()
    window.addEventListener('focusChat', focus)
    return () => window.removeEventListener('focusChat', focus)
  }, [])
  useLayoutEffect(() => {
    const field = input.current
    if (field) {
      field.style.height = '0'
      field.style.height = field.scrollHeight + 'px'
      if (insertedAt.current !== undefined) {
        field.focus()
        field.setSelectionRange(insertedAt.current, insertedAt.current)
        insertedAt.current = undefined
      }
    }
  }, [draft, record, reply, attached.length])
  const attach = useCallback(
    async (files: File[]) => {
      if (!files.length) return
      setLoading(true)
      try {
        const items = await Promise.all(files.map((f) => readUpload(f)))
        update((w) => {
          const current = w.orgs.find((o) => o.id === orgId)
          const c = current?.conversations.find((t) => t.id === threadId)
          if (current && c && !c.archived && !c.relationId) {
            current.files.push(...items)
            c.attachments = [...(c.attachments || []), ...items.map((x) => x.id)]
            log(
              current,
              'Added ' + items.length + ' conversation attachment' + (items.length === 1 ? '' : 's'),
              'Files',
              undefined,
              c.id,
            )
          }
        })
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Unable to attach files. Try a smaller file.')
      } finally {
        setLoading(false)
      }
    },
    [orgId, threadId],
  )
  const voiceNote = useCallback(
    (file: File) => {
      setRecord(false)
      void attach([file])
    },
    [attach],
  )
  const chooseUpload = (images = false) => {
    if (!upload.current) return
    upload.current.accept = images ? 'image/png,image/jpeg,image/webp' : ''
    upload.current.click()
  }

  function submit() {
    if (!canSend) return
    if (attached.some((id) => !org.files.some((f) => f.id === id && canAttach(f, org)))) {
      setError('Remove unavailable attachments before sending.')
      return
    }
    try {
      update((w) => {
        const current = w.orgs.find((o) => o.id === org.id)
        const c = current?.conversations.find((t) => t.id === thread.id)
        if (!current || !c || (c.draft ?? '') !== draft) return
        const message = services.work.send(
          current,
          c.id,
          draft.trim() || 'Review the attached files.',
          [...attached],
          w,
        )
        if (reply) message.replyTo = reply.id
        c.draft = ''
        c.attachments = []
        c.unread = false
      })
      dismissReply()
      setError('')
      sent()
      requestAnimationFrame(() => input.current?.focus())
    } catch {
      setError('Message could not be sent. Your draft is saved here.')
    }
  }

  function insert(text: string) {
    const start = input.current?.selectionStart ?? draft.length
    const end = input.current?.selectionEnd ?? start
    const before = draft.slice(0, start)
    const prefix = before.endsWith('@') ? before.slice(0, -1) : before
    const inserted = prefix + (prefix && !/\s$/.test(prefix) ? ' ' : '') + '@' + text + ' '
    insertedAt.current = inserted.length
    patch({ draft: inserted + draft.slice(end) })
    setPicker(undefined)
  }

  function choices(): Choice[] {
    const options: Choice[] = []
    const mention = picker === 'Mention'
    const add = (key: string, name: string, scope: string, icon: Choice['icon'], choose = () => insert(name)) => {
      options.push({ key, name, scope, icon, choose })
    }
    if (mention) {
      for (const e of org.employees) if (!e.archived) add(e.id, e.name, e.role, <Avatar person={e} size={24} />)
      for (const d of org.departments) add(d.id, d.name, 'Department', <UsersRound />)
      if (!external) {
        for (const c of companies)
          if (isRelationshipActive(org, c.id, lead.id))
            add(c.id, c.name, 'Share via relationship', <OrgIcon org={c} size={20} />)
        for (const obj of org.objectives) add(obj.id, obj.name, 'Objective', <ClipboardList />)
      }
    }
    if (!external && (mention || picker === 'Files' || picker === 'Folders')) {
      for (const f of org.files) {
        const folder = f.type === 'folder'
        if (!canAttach(f, org) || (!mention && folder !== (picker === 'Folders'))) continue
        add(
          f.id,
          f.name,
          folder ? 'Folder' : 'File',
          folder ? <Folder /> : <File />,
          mention
            ? undefined
            : () => {
                patch({ attachments: [...new Set([...attached, f.id])] })
                setPicker(undefined)
                input.current?.focus()
              },
        )
      }
    }
    if (!external && (mention || picker === 'Knowledge')) {
      for (const doc of org.knowledge)
        if (members.every((e) => canRead(doc, e))) add(doc.id, doc.name, 'Knowledge', <BookOpen />)
    }
    if (!external && (mention || picker === 'Tasks')) {
      for (const t of org.tasks) add(t.id, t.title, 'Task', <ClipboardList />)
    }
    if (!external && picker === 'Computer sessions') {
      for (const pc of org.computers) add(pc.id, pc.name, pc.status, <Monitor />)
    }
    return options
  }

  if (thread.archived)
    return (
      <div className="ro-offline">
        This conversation is archived.
        <button className="btn" onClick={() => patch({ archived: false })}>
          Restore
        </button>
      </div>
    )
  if (!editable)
    return <div className="ro-offline">A participant has been archived. This history is read-only.</div>
  if (thread.sourceId)
    return (
      <div className="ro-offline">
        Shared from {target?.name || 'another organization'}. This channel is read-only.
      </div>
    )
  if (
    external &&
    (!relation ||
      !target ||
      !relationshipAvailable(relation, lead.id) ||
      !isRelationshipActive(org, target.id, lead.id))
  ) {
    return (
      <div className="ro-offline">
        Sharing is unavailable for this relationship.
        <button className="btn" onClick={() => go('Governance')}>
          Review access
        </button>
      </div>
    )
  }

  return (
    <div className="ro-composer-wrap">
      {error && (
        <div className="ro-offline" role="alert">
          {error}
          <button className="btn" onClick={submit}>
            Retry
          </button>
        </div>
      )}
      {external && (
        <div className="ro-offline">
          Text only · Sharing with {target?.name} through {lead.name}
        </div>
      )}
      <div
        className="ro-composer"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (!external && !loading) void attach(Array.from(e.dataTransfer.files))
        }}
      >
        {reply && (
          <div className="ro-reply">
            <span className="grow truncate">
              Replying to{' '}
              {reply.sender === 'owner' ? 'yourself' : org.employees.find((e) => e.id === reply.sender)?.name} ·{' '}
              {reply.text}
            </span>
            <button title="Cancel reply" aria-label="Cancel reply" onClick={dismissReply}>
              <X />
            </button>
          </div>
        )}
        {(attached.length > 0 || loading) && (
          <div className="ro-chips">
            {attached.map((id) => {
              const name =
                org.files.find((f) => f.id === id && canAttach(f, org))?.name ?? 'Attachment unavailable'
              return (
                <button
                  title={'Remove ' + name}
                  key={id}
                  onClick={() => patch({ attachments: attached.filter((x) => x !== id) })}
                >
                  <Paperclip />
                  <span className="truncate">{name}</span>
                  <X />
                </button>
              )
            })}
            {loading && <small>Attaching…</small>}
          </div>
        )}
        <input
          hidden
          style={{ display: 'none' }}
          type="file"
          multiple
          ref={upload}
          onChange={(e) => {
            void attach(Array.from(e.target.files || []))
            e.target.value = ''
          }}
        />
        <textarea
          ref={input}
          rows={1}
          value={draft}
          className="ro-entry"
          aria-label="Message"
          placeholder={
            'Message ' + (members.length > 1 ? thread.title || 'the team' : lead.name.split(' ')[0]) + '…'
          }
          onChange={(e) => {
            const value = e.target.value
            patch({ draft: value })
            const cursor = e.target.selectionStart
            if (!e.nativeEvent.isTrusted || value.length !== draft.length + 1) return
            if (/(^|\s)@$/.test(value.slice(0, cursor))) setPicker('Mention')
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && e.shiftKey !== enterToSend && !e.altKey) {
              e.preventDefault()
              if (!e.repeat) submit()
            }
            if (e.key === 'Escape' && reply) dismissReply()
          }}
          onPaste={(e) => {
            if (external || loading || !e.clipboardData.files.length) return
            e.preventDefault()
            void attach(Array.from(e.clipboardData.files))
          }}
        />
        {record ? (
          <Voice cancel={() => setRecord(false)} attach={voiceNote} />
        ) : (
          <div className="ro-controls">
            {!external && (
              <Menu
                trigger={
                  <button title="Attach or reference" aria-label="Attach or reference" disabled={loading}>
                    <Plus />
                  </button>
                }
                items={[
                  { label: 'Upload files', icon: Paperclip, onSelect: () => chooseUpload() },
                  { label: 'Select workspace files', icon: File, onSelect: () => setPicker('Files') },
                  { label: 'Share a folder', icon: Folder, onSelect: () => setPicker('Folders') },
                  { label: 'Attach a screenshot', icon: Image, onSelect: () => chooseUpload(true) },
                  'separator',
                  { label: 'Reference knowledge', icon: BookOpen, onSelect: () => setPicker('Knowledge') },
                  { label: 'Reference a task', icon: ClipboardList, onSelect: () => setPicker('Tasks') },
                  {
                    label: 'Share a computer session',
                    icon: Monitor,
                    onSelect: () => setPicker('Computer sessions'),
                  },
                  { label: 'Connect a tool', icon: Puzzle, onSelect: () => go('Integrations') },
                ]}
              />
            )}
            {picker && picker !== 'Mention' && (
              <Dialog title={picker} width={420} onClose={() => setPicker(undefined)}>
                <Picker
                  label={'Search ' + picker.toLowerCase()}
                  options={choices()}
                  empty={
                    picker === 'Knowledge'
                      ? 'No documents available to all participants.'
                      : 'No available ' + picker.toLowerCase() + '.'
                  }
                />
              </Dialog>
            )}
            <Popover.Root
              open={picker === 'Mention'}
              onOpenChange={(value) => setPicker(value ? 'Mention' : undefined)}
            >
              <Popover.Trigger title="Mention" aria-label="Mention">
                <AtSign />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  className="ro-pop"
                  align="start"
                  side="top"
                  sideOffset={10}
                  collisionPadding={12}
                  aria-label={picker}
                  onCloseAutoFocus={(e) => {
                    e.preventDefault()
                    input.current?.focus()
                  }}
                >
                  <Picker label="Search people, tasks and resources" options={choices()} />
                  {picker === 'Mention' && (
                    <div className="ro-pop-note">
                      <Search />
                      Use ↑ ↓ to navigate and Enter to insert
                    </div>
                  )}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
            <Menu
              trigger={
                <button
                  className="ro-autonomy"
                  title="Conversation autonomy"
                  aria-label={'Conversation autonomy · ' + level}
                >
                  <ShieldCheck />
                  {level}
                  <ChevronDown />
                </button>
              }
              items={levels.map((value, i) => ({
                label: value + (i > levels.indexOf(cap) ? ' · Restricted' : ''),
                icon: value === level ? Check : ShieldCheck,
                disabled: i > levels.indexOf(cap),
                onSelect: () => patch({ autonomy: value }),
              }))}
            />
            <span className="grow" />
            {!external && (
              <button title="Record voice note" aria-label="Record voice note" onClick={() => setRecord(true)}>
                <Mic />
              </button>
            )}
            {running.length > 0 && !canSend && (
              <button
                title="Pause current tasks"
                aria-label="Pause current tasks"
                onClick={() => {
                  edit((o) => {
                    for (const t of o.tasks) if (running.some((r) => r.id === t.id)) setPaused(o, t, true)
                  })
                  toast('Current tasks paused.')
                }}
              >
                <Square fill="currentColor" />
              </button>
            )}
            <button
              className="ro-send"
              title={enterToSend ? 'Send · Enter' : 'Send · Shift + Enter'}
              aria-label="Send message"
              disabled={!canSend}
              onClick={submit}
            >
              <ArrowUp />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
