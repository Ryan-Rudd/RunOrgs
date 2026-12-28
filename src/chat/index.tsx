import { closeComputerPanel } from '../computer/closePanel'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ClipboardPlus,
  Cpu,
  Download,
  Ellipsis,
  History,
  MessageSquarePlus,
  Monitor,
  Network,
  Pause,
  Play,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { status, type Org, type Conversation, type Message } from '../model'
import { Avatar, Dialog, IconButton, Menu } from '../ui'
import { edit, open, pauseEmployee, useOrg, viewComputer } from '../store'
import { live } from '../runtime/client'
import { Composer } from './Composer'
import { Delegation } from './Delegation'
import { Timeline, Find, type SearchState } from './Timeline'
import { ThreadDropdown, exportConversation } from './ThreadDialogs'
import { participants } from './threads'
import './chat.css'

export { ConversationHistory, NewConversation } from './ThreadDialogs'
export { TaskDetail } from './Delegation'

export function Chat() {
  const org = useOrg()
  const thread = org.conversations.find((c) => c.id === org.chatId)
  if (thread && participants(org, thread).length) {
    return <ActiveChat key={thread.id} org={org} thread={thread} />
  }
  const staff = org.employees.some((e) => !e.archived)
  return (
    <main className="ro-chat">
      <div className="empty grow">
        <h2>{staff ? 'Start a conversation.' : 'Your organization has no employees yet.'}</h2>
        <button className="primary" onClick={() => open(staff ? 'newChat' : 'appoint')}>
          {staff ? 'New conversation' : 'Appoint employee'}
        </button>
        {!!org.conversations.length && (
          <button className="btn" onClick={() => open('history')}>
            Conversation history
          </button>
        )}
      </div>
    </main>
  )
}

function ActiveChat({ org, thread }: { org: Org; thread: Conversation }) {
  const [find, setFind] = useState<SearchState>()
  const [jump, setJump] = useState<string>()
  const [reply, setReply] = useState<Message>()
  const [latest, setLatest] = useState(0)
  const [delegations, setDelegations] = useState(false)
  const members = participants(org, thread)
  const lead = members[0]
  const state = status(org, lead)
  const pc = org.computers.find((c) => c.id === org.computerId)
  const active = org.panel && pc?.employeeId === lead.id
  const matches = useMemo(() => {
    const q = find?.query.trim().toLowerCase()
    return q ? thread.messages.filter((m) => m.text.toLowerCase().includes(q)) : []
  }, [find?.query, thread.messages])
  const lastTasks = thread.messages.at(-1)?.tasks || []
  const connected = live(org)
  const assigned = delegations
    ? org.tasks.filter(
        (t) => t.conversationId === thread.id || thread.messages.some((m) => m.tasks?.includes(t.id)),
      )
    : []
  const running = org.tasks.filter((t) => lastTasks.includes(t.id) && t.status === 'Working')
  function changeSearch(next?: SearchState) {
    setJump(undefined)
    setFind(next)
  }
  function search(query = '') {
    changeSearch({ query, index: 0 })
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.ro-find input')?.select())
  }
  useEffect(() => {
    const start = (e: Event) => search(e instanceof CustomEvent ? e.detail : '')
    const navigate = (e: Event) => {
      if (e instanceof CustomEvent) {
        setFind(undefined)
        setJump(e.detail)
      }
    }
    window.addEventListener('searchChat', start)
    window.addEventListener('jumpToMessage', navigate)
    return () => {
      window.removeEventListener('searchChat', start)
      window.removeEventListener('jumpToMessage', navigate)
    }
  }, [])
  function focus() {
    requestAnimationFrame(() => window.dispatchEvent(new Event('focusChat')))
  }
  const quote = useCallback((m: Message) => {
    setReply(m)
    focus()
  }, [])
  const compose = useCallback(
    (draft: string, files?: string[]) => {
      edit((o) => {
        const c = o.conversations.find((c) => c.id === thread.id)
        if (!c) return
        c.draft = c.draft ? c.draft + '\n' + draft : draft
        if (files) c.attachments = [...new Set([...(c.attachments || []), ...files])]
      })
      focus()
    },
    [thread.id],
  )
  return (
    <main className="ro-chat" aria-label="Conversation">
      <header className="ro-conversation-head">
        <button
          className="ro-avatar-trigger"
          title="View profile"
          aria-label={'View ' + lead.name + ' profile'}
          onClick={() => open('employee', lead.id)}
        >
          <Avatar person={lead} size={36} />
        </button>
        <div className="grow">
          <ThreadDropdown org={org} thread={thread} />
          <div className="ro-chat-subtitle">
            <span className="truncate">
              {members.length > 1 ? members.map((e) => e.name).join(', ') : lead.role}
            </span>
            <span aria-hidden="true">·</span>
            <span data-state={state}>{state}</span>
          </div>
        </div>
        <div className="ro-head-controls">
          <IconButton
            label={active ? 'Close computer' : 'View computer'}
            aria-pressed={!!active}
            onClick={() => {
              if (active) void closeComputerPanel()
              else viewComputer(lead.id)
            }}
          >
            <Monitor size={19} />
          </IconButton>
          <IconButton label="Search conversation" onClick={() => (find ? changeSearch() : search())}>
            <Search size={19} />
          </IconButton>
          <Menu
            trigger={
              <button aria-label="Conversation options" title="Conversation options" className="ro-icon">
                <Ellipsis size={20} />
              </button>
            }
            items={[
              { label: 'Employee profile', icon: UserRound, onSelect: () => open('employee', lead.id) },
              { label: 'Conversation history', icon: History, onSelect: () => open('history') },
              {
                label: 'Start new conversation',
                icon: MessageSquarePlus,
                onSelect: () => open('newChat', lead.id),
              },
              'separator',
              { label: 'Assign task', icon: ClipboardPlus, onSelect: () => open('assign', lead.id) },
              { label: 'View delegated work', icon: Network, onSelect: () => setDelegations(true) },
              {
                label: 'Configure permissions',
                icon: ShieldCheck,
                onSelect: () => open('employee', lead.id, 'Permissions'),
              },
              {
                label: 'Change model',
                icon: Cpu,
                onSelect: () =>
                  connected
                    ? open('settings', undefined, 'AI providers')
                    : open('employee', lead.id, 'Intelligence'),
              },
              {
                label: lead.paused ? 'Resume employee' : 'Pause employee',
                icon: lead.paused ? Play : Pause,
                onSelect: () => pauseEmployee(lead.id),
              },
              'separator',
              {
                label: 'Export conversation',
                icon: Download,
                onSelect: () => exportConversation(org, thread),
              },
            ]}
          />
        </div>
      </header>
      {find && <Find value={find} total={matches.length} change={changeSearch} />}
      <Timeline
        org={org}
        thread={thread}
        compose={compose}
        reply={quote}
        target={find ? matches[find.index]?.id : jump}
        latest={latest}
      />
      <Composer
        org={org}
        thread={thread}
        reply={reply}
        dismissReply={() => setReply(undefined)}
        running={running}
        sent={() => {
          changeSearch()
          setLatest(latest + 1)
        }}
      />
      {delegations && (
        <Dialog title="Delegated work" onClose={() => setDelegations(false)}>
          <div
            onClick={(e) => {
              if ((e.target as Element).closest('.ro-task-row')) setDelegations(false)
            }}
          >
            {assigned.length ? (
              <Delegation org={org} tasks={assigned} />
            ) : (
              <p className="muted">No work has been delegated in this conversation.</p>
            )}
          </div>
        </Dialog>
      )}
    </main>
  )
}
