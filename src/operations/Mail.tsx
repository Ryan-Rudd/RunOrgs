import { belongsToMode, usesHermes } from './execution'
import { useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  CheckCheck,
  ChevronRight,
  Clock,
  Download,
  Ellipsis,
  Inbox as InboxIcon,
  ListTodo,
  Mail as MailIcon,
  MailOpen,
  Pin,
  PinOff,
  Reply,
  Search,
  UserRound,
} from 'lucide-react'
import type { Conversation, EventRecord, Org } from '../model'
import { go, message, open, saveText, showChat, switchOrg, toast, update, useApp, useOrg } from '../store'
import { Avatar, Dialog, Menu, PageView } from '../ui'
import {
  contains,
  DateField,
  dayKey,
  Empty,
  FilterButton,
  SearchBox,
  Select,
  shortDate,
  timeOfDay,
  longDate,
  unique,
} from './controls'

function resource(org: Org, event: EventRecord) {
  const id = event.targetId
  if (id) {
    const review = org.approvals.find(
      (a) => belongsToMode(org, a) && (a.id === id || (event.type === 'Approval' && a.taskId === id)),
    )
    if (review) return { name: 'Review request', show: () => open('approval', review.id) }
    if (org.tasks.some((t) => t.id === id)) return { name: 'View task', show: () => open('task', id) }
    if (org.files.some((f) => f.id === id)) return { name: 'Open file', show: () => open('file', id) }
    if (org.knowledge.some((d) => d.id === id)) return { name: 'View document', show: () => open('knowledge', id) }
    if (org.conversations.some((c) => c.id === id)) return { name: 'Open conversation', show: () => showChat(id) }
    if (org.employees.some((e) => e.id === id)) return { name: 'View employee', show: () => open('employee', id) }
    if (org.computers.some((c) => c.id === id)) return { name: 'Computers', show: () => go('Computers') }
    if (org.policies.some((p) => p.id === id) || org.relationships.some((r) => r.id === id))
      return { name: 'Governance', show: () => go('Governance') }
  }
}

const tabs = [
  'All',
  'Unread',
  'Mentions',
  'Employee messages',
  'Executive reports',
  'Cross-company messages',
  'System notifications',
  'Archived',
]
type Row = { o: Org; at: number; unread: boolean; c?: Conversation; n?: EventRecord }
export function Inbox() {
  const w = useApp((s) => s.ws)
  const active = useOrg()
  const [global, setGlobal] = useState(false)
  const [tab, setTab] = useState('All')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(50)
  const [notice, setNotice] = useState<EventRecord>()
  const scope = global ? w.orgs.filter((org) => usesHermes(org) === usesHermes(active)) : [active]
  const rows: Row[] = []
  const mentions = ['@owner', '@' + w.owner.name.split(' ')[0], w.owner.preferred ? '@' + w.owner.preferred : '']
    .filter(Boolean)
    .map((s) => s.toLowerCase())
  for (const o of scope) {
    for (const c of o.conversations) {
      if (
        !c.messages.length ||
        !!c.archived !== (tab === 'Archived') ||
        (tab === 'Unread' && !c.unread) ||
        tab === 'System notifications'
      )
        continue
      const e = o.employees.find((e) => e.id === c.members[0])
      const cross = !!(c.relationId || c.sourceId || c.category?.toLowerCase().includes('cross'))
      if (usesHermes(o) && cross) continue
      if (
        tab === 'Mentions' &&
        !c.messages.some(
          (m) => m.sender !== 'owner' && mentions.some((name) => m.text.toLowerCase().includes(name)),
        )
      )
        continue
      if (
        tab === 'Executive reports' &&
        (cross || !(/chief|executive|^c.o$/i.test(e?.role ?? '') || c.category?.toLowerCase().includes('report')))
      )
        continue
      if (tab === 'Cross-company messages' && !cross) continue
      if (tab === 'Employee messages' && cross) continue
      if (!contains(q, c.title, e?.name, o.name) && !c.messages.some((m) => contains(q, m.text))) continue
      rows.push({ o, c, at: c.messages.at(-1)!.at, unread: !!c.unread })
    }
    if (['All', 'Unread', 'System notifications'].includes(tab)) {
      for (const n of o.notifications) {
        if (tab === 'Unread' && n.read) continue
        if (contains(q, n.title, n.detail, n.type, o.name)) rows.push({ o, n, at: n.at, unread: !n.read })
      }
    }
  }
  rows.sort((a, b) => Number(!!b.c?.pinned) - Number(!!a.c?.pinned) || b.at - a.at)
  function mutate(row: Row, action: 'read' | 'archived' | 'muted' | 'pinned', unread = false) {
    update((ws) => {
      const o = ws.orgs.find((org) => org.id === row.o.id)
      const c = o?.conversations.find((c) => c.id === row.c?.id)
      const n = o?.notifications.find((n) => n.id === row.n?.id)
      if (action === 'read') {
        if (n) n.read = !unread
        if (c) c.unread = unread
      } else if (c) c[action] = !c[action]
    })
  }
  function show(row: Row, fn?: () => void) {
    mutate(row, 'read')
    if (row.n && !fn && !resource(row.o, row.n)) {
      setNotice(row.n)
      return
    }
    if (row.o.id !== active.id) switchOrg(row.o.id)
    if (fn) fn()
    else if (row.c) showChat(row.c.id)
    else if (row.n) resource(row.o, row.n)?.show()
  }
  function markRead() {
    const ids = new Set(rows.filter((row) => row.unread).map((row) => row.c?.id ?? row.n?.id))
    update((ws) => {
      for (const o of ws.orgs) {
        if (usesHermes(o) !== usesHermes(active) || (!global && o.id !== active.id)) continue
        for (const c of o.conversations) if (ids.has(c.id)) c.unread = false
        for (const n of o.notifications) if (ids.has(n.id)) n.read = true
      }
    })
    toast('Messages marked as read.')
  }
  return (
    <PageView
      title="Inbox"
      actions={
        <button className="btn" onClick={markRead} disabled={!rows.some((row) => row.unread)}>
          <CheckCheck />
          Mark all as read
        </button>
      }
    >
      <div className="ops">
        <div className="ops-toolbar">
          <SearchBox label="Search messages" query={q} onChange={setQ} />
          <Select
            bare
            label="Inbox filter"
            value={tab}
            items={usesHermes(active) ? tabs.filter((tab) => tab !== 'Cross-company messages') : tabs}
            onChange={setTab}
          />
          <Select
            bare
            label="Inbox scope"
            value={global ? 'all' : 'here'}
            items={[
              ['here', active.name],
              ['all', usesHermes(active) ? 'All Hermes companies' : 'All companies'],
            ]}
            onChange={(v) => setGlobal(v === 'all')}
          />
        </div>
        <div className="ops-list">
          {rows.slice(0, limit).map((row) => {
            const { o, c, n, at, unread } = row
            const last = c?.messages.at(-1)
            const external = w.orgs.find((org) => !usesHermes(org) && org.id === c?.sourceId)
            const sender =
              o.employees.find((e) => e.id === last?.sender) ??
              o.employees.find((e) => e.id === (n?.employeeId ?? c?.members[0]))
            const taskId =
              last?.tasks?.[0] ?? o.tasks.find((t) => (c ? t.conversationId === c.id : t.id === n?.targetId))?.id
            const title =
              n?.title ?? c?.title ?? c?.messages.find((m) => m.sender === 'owner')?.text ?? sender?.role
            return (
              <div key={c?.id ?? n?.id} className={'ops-mail ' + (unread ? 'is-unread' : '')}>
                <button className="ops-entry" onClick={() => show(row)}>
                  <span className="ops-unread" aria-label={unread ? 'Unread' : 'Read'} />
                  {sender && !external ? (
                    <Avatar person={sender} size={36} />
                  ) : (
                    <span className="ops-avatar">
                      <Bell />
                    </span>
                  )}
                  <span className="grow ops-lines">
                    <span className="row">
                      <strong className="truncate">{external?.name ?? sender?.name ?? 'RunOrgs'}</strong>
                      {global && <small className="truncate">{o.name}</small>}
                      {c?.pinned && <Pin />}
                      {c?.muted && <BellOff />}
                    </span>
                    <span className="truncate">{title}</span>
                    <small className="truncate">
                      {n?.detail ?? n?.type ?? (last?.sender === 'owner' ? 'You · ' : '') + last?.text}
                    </small>
                  </span>
                  <small>{shortDate(at, w.prefs)}</small>
                </button>
                <Menu
                  trigger={
                    <button className="ops-more" aria-label="Message actions">
                      <Ellipsis />
                    </button>
                  }
                  items={[
                    {
                      label: unread ? 'Mark as read' : 'Mark as unread',
                      icon: unread ? MailOpen : MailIcon,
                      onSelect: () => mutate(row, 'read', !unread),
                    },
                    ...(c
                      ? [
                          {
                            label: c.pinned ? 'Unpin' : 'Pin',
                            icon: c.pinned ? PinOff : Pin,
                            onSelect: () => mutate(row, 'pinned'),
                          },
                          {
                            label: c.muted ? 'Unmute' : 'Mute',
                            icon: c.muted ? Bell : BellOff,
                            onSelect: () => mutate(row, 'muted'),
                          },
                          {
                            label: c.archived ? 'Restore' : 'Archive',
                            icon: c.archived ? ArchiveRestore : Archive,
                            onSelect: () => mutate(row, 'archived'),
                          },
                        ]
                      : []),
                    ...(sender && !external
                      ? [
                          {
                            label: 'Reply',
                            icon: Reply,
                            onSelect: () => show(row, () => (c ? showChat(c.id) : message(sender.id))),
                          },
                          {
                            label: 'View employee',
                            icon: UserRound,
                            onSelect: () => show(row, () => open('employee', sender.id)),
                          },
                        ]
                      : []),
                    ...(taskId
                      ? [
                          {
                            label: 'Open related task',
                            icon: ListTodo,
                            onSelect: () => show(row, () => open('task', taskId)),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            )
          })}
        </div>
        {rows.length > limit && (
          <button className="btn" onClick={() => setLimit(limit + 50)}>
            Show more
          </button>
        )}
        {!rows.length && (
          <Empty
            icon={<InboxIcon />}
            title={q ? 'No matching messages' : tab === 'Unread' ? "You're all caught up." : 'No messages here'}
            help="Try another view or start a conversation."
          >
            <button className="btn" onClick={() => open('newChat')}>
              New conversation
            </button>
          </Empty>
        )}
        {notice && (
          <Dialog title={notice.title} onClose={() => setNotice(undefined)}>
            <p>{notice.detail || notice.type}</p>
            <small className="muted">{longDate(notice.at, w.prefs)}</small>
          </Dialog>
        )}
      </div>
    </PageView>
  )
}

const defaults = {
  company: '',
  employee: '',
  department: '',
  type: '',
  since: '',
  until: '',
  resource: '',
  outcome: '',
}
export function Activity() {
  const active = useOrg()
  const orgs = useApp((s) => s.ws.orgs).filter((org) => usesHermes(org) === usesHermes(active))
  const prefs = useApp((s) => s.ws.prefs)
  const [q, search] = useState('')
  const [limit, setLimit] = useState(70)
  const [f, set] = useState(defaults)
  const [expand, toggle] = useState(false)
  const o = orgs.find((org) => org.id === f.company) ?? active
  const reset = () => {
    set(defaults)
    search('')
  }
  const events = o.events
    .map((a) => ({ a, e: o.employees.find((e) => e.id === a.employeeId), r: resource(o, a) }))
    .filter(
      ({ a, e, r }) =>
        contains(q, a.type, a.title, e?.name, a.detail, a.outcome, a.targetId, r?.name) &&
        (!f.employee || e?.id === f.employee) &&
        (!f.department || e?.department === f.department) &&
        (!f.type || a.type === f.type) &&
        (!f.resource || r?.name === f.resource) &&
        (!f.outcome || (a.outcome ?? 'Recorded') === f.outcome) &&
        (!f.since || dayKey(a.at) >= f.since) &&
        (!f.until || dayKey(a.at) <= f.until),
    )
    .sort((a, b) => b.a.at - a.a.at)
  const exportHistory = () =>
    saveText(
      'Activity-' + dayKey() + '.json',
      JSON.stringify(
        { organization: o.name, events: events.map(({ a, e }) => ({ ...a, actor: e?.name })) },
        null,
        2,
      ),
    )
  return (
    <PageView
      title="Activity"
      actions={
        <button className="btn" disabled={!events.length} onClick={exportHistory}>
          <Download /> Export
        </button>
      }
    >
      <div className="ops">
        <div className="ops-toolbar">
          <SearchBox label="Search activity" query={q} onChange={search} />
          <FilterButton open={expand} onChange={toggle} count={Object.values(f).filter(Boolean).length} />
        </div>
        {expand && (
          <div className="ops-filters">
            <Select
              label="Company"
              items={orgs.map((org) => [org.id, org.name])}
              value={o.id}
              onChange={(company) => set({ ...defaults, company })}
            />
            <Select
              label="Employee"
              items={[['', 'All employees'], ...o.employees.map((e): [string, string] => [e.id, e.name])]}
              value={f.employee}
              onChange={(employee) => set({ ...f, employee })}
            />
            <Select
              label="Department"
              items={[['', 'All departments'], ...unique(o.employees.map((e) => e.department))]}
              value={f.department}
              onChange={(department) => set({ ...f, department })}
            />
            <Select
              label="Event type"
              items={[['', 'All types'], ...unique(o.events.map((e) => e.type))]}
              value={f.type}
              onChange={(type) => set({ ...f, type })}
            />
            <Select
              label="Resource"
              items={[['', 'All resources'], ...unique(o.events.map((e) => resource(o, e)?.name))]}
              value={f.resource}
              onChange={(resource) => set({ ...f, resource })}
            />
            <Select
              label="Outcome"
              items={[['', 'All outcomes'], ...unique(o.events.map((e) => e.outcome ?? 'Recorded'))]}
              value={f.outcome}
              onChange={(outcome) => set({ ...f, outcome })}
            />
            <DateField label="From" value={f.since} max={f.until} onChange={(since) => set({ ...f, since })} />
            <DateField label="Through" value={f.until} min={f.since} onChange={(until) => set({ ...f, until })} />
            <button className="ops-link" onClick={reset}>
              Clear filters
            </button>
          </div>
        )}
        <div className="ops-log">
          {events.slice(0, limit).map(({ a, e, r }, i) => {
            const date = new Date(a.at)
            const header =
              dayKey(a.at) === dayKey()
                ? 'Today'
                : prefs.dateFormat === 'ISO'
                  ? dayKey(a.at)
                  : date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
            return (
              <div key={a.id}>
                {(i === 0 || dayKey(events[i - 1].a.at) !== dayKey(a.at)) && <h3>{header}</h3>}
                <details>
                  <summary>
                    <time>{timeOfDay(a.at, prefs)}</time>
                    {e ? (
                      <Avatar person={e} size={28} />
                    ) : (
                      <span className="ops-avatar">
                        <Clock />
                      </span>
                    )}
                    <span className="grow ops-lines">
                      <strong>{a.title}</strong>
                      <small>
                        {e?.name ?? 'RunOrgs'} · {a.type}
                      </small>
                    </span>
                    {a.outcome && <small>{a.outcome}</small>}
                    <ChevronRight />
                  </summary>
                  <div className="ops-event">
                    <span>
                      {o.name} · {longDate(a.at, prefs)}
                    </span>
                    {a.detail && <p>{a.detail}</p>}
                    {r && (
                      <button
                        className="ops-link"
                        onClick={() => {
                          if (o.id !== active.id) switchOrg(o.id)
                          r.show()
                        }}
                      >
                        {r.name} <ChevronRight />
                      </button>
                    )}
                    <details>
                      <summary>Technical details</summary>
                      <code>
                        Event {a.id}
                        <br />
                        Organization {o.id}
                        <br />
                        {a.targetId && 'Resource ' + a.targetId}
                      </code>
                    </details>
                  </div>
                </details>
              </div>
            )
          })}
        </div>
        {events.length > limit && (
          <button className="btn" onClick={() => setLimit(limit + 70)}>
            Show earlier activity
          </button>
        )}
        {!events.length && (
          <Empty
            icon={<Search />}
            title="No matching activity"
            help="Recorded changes and decisions will appear here."
          >
            <button className="btn" onClick={reset}>
              Clear filters
            </button>
          </Empty>
        )}
      </div>
    </PageView>
  )
}
