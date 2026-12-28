import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  Info,
  Pencil,
  Reply,
  RotateCw,
  Search,
  X,
} from 'lucide-react'
import type { Conversation, Message, Org } from '../model'
import { message, open, saveText, toast, useApp } from '../store'
import { Dialog, IconButton, Menu, Avatar } from '../ui'
import { Attachment, Delegation } from './Delegation'
import { References } from './References'
import { live, useJobOutput } from '../runtime/client'
import { DriveViewer } from '../resources/DrivePreview'
import { Work } from './Work'
import { displayText } from '../runtime/presentation'
import { MessageBody } from './Markdown'

export type SearchState = { query: string; index: number }
function ComputerFile({ orgId, message }: { orgId: string; message: Message }) {
  const ref = useJobOutput(orgId, message.sender, message.id)
  const [selected, setSelected] = useState('')
  if (
    !ref?.id ||
    !['review', 'returned', 'shared', 'opened', 'document', 'saved', 'appControl', 'application'].includes(
      ref.stage,
    )
  )
    return null
  if (ref.stage === 'appControl' && !/^Documents\/Task-[a-f0-9-]+\.od[st]$/i.test(ref.id)) return null
  const drive = ref.stage === 'shared' || ref.stage === 'opened'
  const key = JSON.stringify([orgId, message.sender, ref.stage, ref.id])
  return (
    <>
      <button className="btn" onClick={() => setSelected(key)}>
        {drive ? 'Open shared file' : 'Open computer file'} ·{' '}
        {ref.stage === 'application' ? ref.id.split('/').at(-1) : ref.name || ref.id.split('/').at(-1)}
      </button>
      {selected === key && (
        <DriveViewer
          orgId={orgId}
          employeeId={message.sender}
          {...(drive ? { driveId: ref.id } : { path: ref.id })}
          onClose={() => setSelected('')}
        />
      )}
    </>
  )
}
export function Find({
  value,
  change,
  total,
}: {
  value: SearchState
  change: (next: SearchState | undefined) => void
  total: number
}) {
  function step(diff: number) {
    if (total) change({ ...value, index: (value.index + diff + total) % total })
  }
  return (
    <div className="ro-find">
      <Search />
      <input
        autoFocus
        type="text"
        aria-label="Search messages"
        placeholder="Search this conversation"
        value={value.query}
        onChange={(e) => change({ query: e.target.value, index: 0 })}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            change(undefined)
          }
          if (e.key === 'Enter') step(e.shiftKey ? -1 : 1)
        }}
      />
      {value.query && <small role="status">{total ? value.index + 1 + ' of ' + total : 'No matches'}</small>}
      <IconButton label="Previous match" disabled={!total} onClick={() => step(-1)}>
        <ArrowUp />
      </IconButton>
      <IconButton label="Next match" disabled={!total} onClick={() => step(1)}>
        <ArrowDown />
      </IconButton>
      <IconButton label="Close search" onClick={() => change(undefined)}>
        <X />
      </IconButton>
    </div>
  )
}

function day(at: number, iso: boolean) {
  const d = new Date(at)
  const now = new Date()
  if (iso)
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(
      '-',
    )
  const today = d.toDateString() === now.toDateString()
  return (
    (today ? 'Today, ' : '') +
    d.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    })
  )
}
type TimelineProps = {
  org: Org
  thread: Conversation
  reply: (m: Message) => void
  compose: (draft: string, files?: string[]) => void
  target?: string
  latest: number
}

const pageSize = 60
const scrollPositions = new Map<string, { start: number; end?: number; offset: number }>()
function MessageList({ org, thread, reply, compose, target, latest }: TimelineProps) {
  const list = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const [away, setAway] = useState(false)
  const [details, setDetails] = useState<Message>()
  const [focus, setFocus] = useState<string>()
  const iso = useApp((s) => s.ws.prefs.dateFormat === 'ISO')
  const format = useApp((s) => s.ws.prefs.timeFormat)
  const count = thread.messages.length
  const lastPage = Math.max(0, count - pageSize)
  const [start, setStart] = useState(() => Math.min(scrollPositions.get(thread.id)?.start ?? lastPage, lastPage))
  const [end, setEnd] = useState<number | undefined>(() => scrollPositions.get(thread.id)?.end)
  const restore = useRef<number | undefined>(scrollPositions.get(thread.id)?.offset)
  const preserve = useRef<number | undefined>(undefined)
  const anchor = useRef<string | undefined>(undefined)
  const initialCount = useRef(count)
  const range = thread.messages
    .slice(start, end)
    .map((m) => (live(org) && m.sender !== 'owner' ? { ...m, text: displayText(m.text) } : m))
  const answers = new Set(range.map((m) => m.id))
  const sceneDate =
    !live(org) &&
    org.demo &&
    !iso &&
    thread.category === 'Executive reports' &&
    typeof org.settings.demoDate === 'string'
      ? org.settings.demoDate
      : undefined
  function displayDay(m: Message) {
    return sceneDate && m.id.startsWith(org.id + '-') ? sceneDate : day(m.at, iso)
  }

  function jump(id: string) {
    const index = thread.messages.findIndex((m) => m.id === id)
    if (index < 0) return
    if (index < start || index >= (end ?? count)) {
      setStart(Math.max(0, index - 15))
      setEnd(index + pageSize < count ? index + pageSize : undefined)
    }
    anchor.current = id
    follow.current = false
    setFocus(id)
  }

  useLayoutEffect(() => {
    const node = list.current
    if (!node) return
    if (restore.current !== undefined) {
      node.scrollTop = restore.current
      follow.current = false
      restore.current = undefined
    }
    if (preserve.current !== undefined) {
      node.scrollTop = node.scrollHeight - preserve.current
      preserve.current = undefined
    }
    if (anchor.current) {
      const hit = node.querySelector<HTMLElement>('[data-message="' + CSS.escape(anchor.current) + '"]')
      if (hit) {
        hit.scrollIntoView({ block: 'center' })
        anchor.current = undefined
      }
    } else if (follow.current) {
      node.scrollTop = node.scrollHeight
    }
  }, [start, end, target, focus, latest, count])
  useLayoutEffect(() => {
    const node = list.current
    if (!node) return
    return () => {
      if (follow.current) scrollPositions.delete(thread.id)
      else {
        scrollPositions.set(thread.id, { start, end, offset: node.scrollTop })
        if (scrollPositions.size > 80) scrollPositions.delete(scrollPositions.keys().next().value!)
      }
    }
  }, [thread.id, start, end])
  useEffect(() => {
    if (target) jump(target)
    else setFocus(undefined)
  }, [target])
  useEffect(() => {
    if (latest) goLatest()
  }, [latest])
  useEffect(() => {
    if (!focus || focus === target) return
    const timer = window.setTimeout(() => setFocus(undefined), 2000)
    return () => window.clearTimeout(timer)
  }, [focus, target])
  useEffect(() => {
    const node = list.current
    if (!node) return
    const resize = new ResizeObserver(() => {
      if (follow.current) node.scrollTop = node.scrollHeight
    })
    resize.observe(node)
    if (node.firstElementChild) resize.observe(node.firstElementChild)
    return () => resize.disconnect()
  }, [])
  function goLatest() {
    follow.current = true
    setStart(lastPage)
    setEnd(undefined)
    setAway(false)
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }

  return (
    <div className="ro-scroll-wrap">
      <div
        className="ro-timeline"
        role="log"
        aria-label="Messages"
        aria-live="polite"
        ref={list}
        onScroll={(e) => {
          const node = e.currentTarget
          follow.current = end === undefined && node.scrollHeight - node.scrollTop - node.clientHeight < 36
          setAway(!follow.current)
        }}
      >
        <div className="ro-messages">
          {start > 0 && (
            <button
              className="ro-load"
              onClick={() => {
                const node = list.current
                if (node) preserve.current = node.scrollHeight - node.scrollTop
                follow.current = false
                setStart(Math.max(0, start - pageSize))
              }}
            >
              Load earlier messages
            </button>
          )}
          {!range.length && (
            <div className="ro-welcome">
              {org.employees
                .filter((e) => thread.members.includes(e.id))
                .slice(0, 3)
                .map((person) => (
                  <Avatar key={person.id} person={person} size={46} />
                ))}
              <h2>{thread.members.length > 1 ? 'What should the team work on?' : 'What can I help with?'}</h2>
            </div>
          )}
          {range.map((m, i) => {
            const owner = m.sender === 'owner'
            const sender = org.employees.find((e) => e.id === m.sender)
            const actionTarget = org.employees.find((e) => e.id === m.targetId)
            const actionText =
              m.action === 'messaged'
                ? [sender?.name.split(' ')[0], m.action, actionTarget?.name].join(' ')
                : m.action
            const time = new Date(m.at)
            const prev = range[i - 1]
            const firstOfDay =
              !prev ||
              (sceneDate
                ? displayDay(m) !== displayDay(prev)
                : time.toDateString() !== new Date(prev.at).toDateString())
            const tasks = (m.tasks || []).flatMap((id) => org.tasks.find((t) => t.id === id) ?? [])
            const request =
              live(org) &&
              org.tasks.find(
                (t) =>
                  t.conversationId === thread.id &&
                  thread.members.includes(t.employeeId) &&
                  (m.id === 'answer-' + t.id || (m.id === 'request-' + t.id && !answers.has('answer-' + t.id))),
              )
            const attachedReply = m.replyTo && thread.messages.find((x) => x.id === m.replyTo)
            const prior =
              !owner && start + i === count - 1 ? thread.messages.findLast((x) => x.sender === 'owner') : undefined
            const classes = [
              'ro-message',
              owner ? 'ro-out' : 'ro-incoming',
              m.action ? 'ro-action' : '',
              focus === m.id ? 'ro-hit' : '',
              start + i >= initialCount.current ? 'ro-fresh' : '',
            ].join(' ')
            const writable =
              !thread.archived &&
              !thread.sourceId &&
              !org.employees.some((e) => thread.members.includes(e.id) && e.archived)
            return (
              <Fragment key={m.id}>
                {firstOfDay && (prev || sceneDate || time.toDateString() !== new Date().toDateString()) && (
                  <div className="ro-date">{displayDay(m)}</div>
                )}
                <article
                  className={classes}
                  data-message={m.id}
                  aria-label={
                    (owner
                      ? 'You'
                      : m.sender === 'schedule'
                        ? 'Scheduled task'
                        : sender?.name || 'Shared message') +
                    ' · ' +
                    time.toLocaleTimeString()
                  }
                >
                  {m.sender === 'schedule' && <strong className="ro-sender">Scheduled task</strong>}
                  {m.action && (
                    <button
                      className="ro-inline-action"
                      onClick={() => {
                        if (actionTarget) message(actionTarget.id)
                        else if (m.targetId && org.tasks.some((t) => t.id === m.targetId)) open('task', m.targetId)
                        else setDetails(m)
                      }}
                    >
                      {actionText}
                      <ChevronRight />
                    </button>
                  )}
                  {!owner &&
                    !m.action &&
                    sender &&
                    (thread.members.length > 1 || sender.id !== thread.members[0]) && (
                      <strong className="work-speaker">
                        <Avatar person={sender} size={30} />
                        {sender.name}
                      </strong>
                    )}
                  {attachedReply && (
                    <button className="ro-quote" onClick={() => jump(attachedReply.id)}>
                      <Reply />
                      <span className="truncate">
                        {live(org) ? displayText(attachedReply.text) : attachedReply.text}
                      </span>
                    </button>
                  )}
                  {m.text && <MessageBody text={m.text} />}
                  {!owner &&
                    live(org) &&
                    m.id.startsWith('answer-') &&
                    !(request && request.data?.computerFile) && (
                      <ComputerFile key={m.id} orgId={org.id} message={m} />
                    )}
                  {owner && !live(org) && m.text.includes('@') && (
                    <References org={org} thread={thread} text={m.text} />
                  )}
                  {!live(org) && tasks.length > 0 && <Delegation org={org} tasks={tasks} />}
                  {!!m.files?.length && (
                    <div className="ro-attachments">
                      {m.files.map((id) => (
                        <Attachment key={id} org={org} id={id} />
                      ))}
                    </div>
                  )}
                  {!live(org) && m.suggestions && writable && i + start === count - 1 && (
                    <div className="ro-suggestions">
                      {m.suggestions.map((option) => (
                        <button key={option} onClick={() => compose(option)}>
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                  {m.text && (
                    <div className="ro-msg-actions">
                      <IconButton
                        label="Copy message"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(m.text)
                            toast('Message copied.')
                          } catch {
                            toast('Clipboard unavailable. Select the message text to copy manually.')
                          }
                        }}
                      >
                        <Copy />
                      </IconButton>
                      {writable && !live(org) && (
                        <IconButton label="Reply" onClick={() => reply(m)}>
                          <Reply />
                        </IconButton>
                      )}
                      {owner && writable && (
                        <IconButton
                          label="Edit as new draft"
                          onClick={() => compose(m.text, live(org) ? undefined : m.files)}
                        >
                          <Pencil />
                        </IconButton>
                      )}
                      {prior && writable && !live(org) && (
                        <IconButton label="Retry in composer" onClick={() => compose(prior.text, prior.files)}>
                          <RotateCw />
                        </IconButton>
                      )}
                      <Menu
                        trigger={
                          <button className="ro-icon" title="Message options" aria-label="Message options">
                            <Ellipsis />
                          </button>
                        }
                        items={[
                          { label: 'View details', icon: Info, onSelect: () => setDetails(m) },
                          {
                            label: 'Export message',
                            icon: Download,
                            onSelect: () => saveText('Message.md', m.text),
                          },
                        ]}
                      />
                    </div>
                  )}
                </article>
                {request && <Work org={org} root={request} />}
              </Fragment>
            )
          })}

          {end !== undefined && (
            <button
              className="ro-load"
              onClick={() => setEnd(end + pageSize >= count ? undefined : end + pageSize)}
            >
              Load later messages
            </button>
          )}
        </div>
      </div>
      {away && (
        <IconButton label="Scroll to latest" className="ro-latest" onClick={goLatest}>
          <ArrowDown />
        </IconButton>
      )}
      {details && (
        <Dialog title="Message details" onClose={() => setDetails(undefined)}>
          <div className="stack ro-task-detail">
            <p>
              <strong>
                {details.sender === 'owner'
                  ? 'You'
                  : details.sender === 'schedule'
                    ? 'Scheduled task'
                    : org.employees.find((e) => e.id === details.sender)?.name || 'Shared message'}
              </strong>
            </p>
            <p className="muted">
              {org.name} · {day(details.at, iso)} ·{' '}
              {new Date(details.at).toLocaleTimeString([], { hour12: format ? format === '12h' : undefined })}
            </p>
            <MessageBody text={details.text || details.action || ''} />
            {live(org) && (
              <p className="muted">
                Private conversation ·{' '}
                {details.sender === thread.members[0]
                  ? 'To owner'
                  : 'To ' + org.employees.find((e) => e.id === thread.members[0])?.name}
              </p>
            )}
            {details.files?.map((id) => (
              <Attachment key={id} id={id} org={org} />
            ))}
            <small>Message ID</small>
            <code>{details.id}</code>
            {details.tasks?.map((id) => (
              <button
                className="btn"
                key={id}
                onClick={() => {
                  setDetails(undefined)
                  open('task', id)
                }}
              >
                {org.tasks.find((t) => t.id === id)?.title}
                <ArrowRight />
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  )
}

// Drafts and live computer cursor changes should not re-render a page of
// Markdown and interactive menus. Compare references retained by Immer.
export const Timeline = memo(
  MessageList,
  (a, b) =>
    a.thread.messages === b.thread.messages &&
    a.thread.members === b.thread.members &&
    a.thread.id === b.thread.id &&
    a.thread.archived === b.thread.archived &&
    a.thread.sourceId === b.thread.sourceId &&
    a.thread.relationId === b.thread.relationId &&
    a.org.name === b.org.name &&
    a.org.paused === b.org.paused &&
    a.org.settings === b.org.settings &&
    a.org.files === b.org.files &&
    a.org.knowledge === b.org.knowledge &&
    a.org.employees === b.org.employees &&
    a.org.tasks === b.org.tasks &&
    (!live(b.org) || a.org.events === b.org.events) &&
    a.org.approvals === b.org.approvals &&
    a.org.computers === b.org.computers &&
    a.target === b.target &&
    a.latest === b.latest &&
    a.reply === b.reply &&
    a.compose === b.compose,
)
