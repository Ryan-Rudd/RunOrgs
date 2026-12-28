import { useState } from 'react'
import { Popover } from 'radix-ui'
import { Bell, CheckCheck, Ellipsis, Settings } from 'lucide-react'
import { Menu, IconButton } from './ui'
import { useApp, open, switchOrg, update, showChat, go, viewComputer } from './store'
import type { EventRecord, Org, Options } from './model'
import { usesHermes } from './operations/execution'
export const categories = [
  'Approvals',
  'Task completion',
  'Employee messages',
  'Budget warnings',
  'System issues',
  'Daily summaries',
  'Cross-company requests',
]
function category(n: EventRecord) {
  if (n.type === 'Learning') return 'Approvals'
  const s = n.type + ' ' + n.title
  return categories[
    /approv/i.test(s)
      ? 0
      : /budget/i.test(s)
        ? 3
        : /cross-company/i.test(s)
          ? 6
          : /task|complet/i.test(s)
            ? 1
            : /message/i.test(s)
              ? 2
              : /daily/i.test(s)
                ? 5
                : 4
  ]
}
function day(at: number) {
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000)
  return ago < 1 ? 'Today' : ago === 1 ? 'Yesterday' : 'Earlier'
}
export function notifyNative(org: Org, p: Options, newItems: EventRecord[]) {
  if (!p.nativeNotifications || !window.desktop) return
  const now = new Date(),
    h = now.toTimeString().slice(0, 5),
    from = String(p.quietStart || '22:00'),
    to = String(p.quietEnd || '08:00')
  if (p.quiet && (from > to ? h >= from || h < to : h >= from && h < to)) return
  const items = newItems.filter((n) => p[category(n)] !== false)
  if (items.length > 1 && p.group !== false) window.desktop.notify(org.name, items.length + ' new notifications')
  else items.slice(0, 3).forEach((n) => window.desktop?.notify(org.name, n.title))
}
export function Notifications() {
  const [shown, set] = useState(false),
    ws = useApp((s) => s.ws)
  const entries = ws.orgs
    .flatMap((o) => o.notifications.map((n) => ({ o, n })))
    .filter(({ n }) => ws.prefs[category(n)] !== false)
    .sort((a, b) => b.n.at - a.n.at)
  function mark(o: Org, n: EventRecord, dismiss = false) {
    update((w) => {
      const org = w.orgs.find((x) => x.id === o.id)
      if (!org) return
      const i = org.notifications.findIndex((x) => x.id === n.id)
      if (i >= 0) {
        if (dismiss) org.notifications.splice(i, 1)
        else org.notifications[i].read = !n.read
      }
    })
  }
  function follow(o: Org, n: EventRecord) {
    if (!n.read) mark(o, n)
    set(false)
    switchOrg(o.id)
    const id = n.targetId
    if (n.type === 'Learning' && usesHermes(o)) go('Intelligence')
    else if (o.approvals.some((a) => a.id === id)) open('approval', id)
    else if (o.tasks.some((t) => t.id === id)) open('task', id)
    else if (o.conversations.some((c) => c.id === id)) showChat(id!)
    else if (o.files.some((f) => f.id === id)) open('file', id)
    else if (n.employeeId && o.computers.some((c) => c.id === id)) viewComputer(n.employeeId)
    else go('Activity')
  }
  return (
    <Popover.Root open={shown} onOpenChange={set}>
      <Popover.Trigger asChild>
        <button className="ro-icon" aria-label="Notifications" title="Notifications">
          <Bell size={18} />
          {entries.some((x) => !x.n.read) && <span className="ro-unread" />}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="ro-menu ro-bell">
          <div className="row">
            <h3 className="grow">Notifications</h3>
            <IconButton
              label="Mark all as read"
              onClick={() =>
                update((w) => {
                  for (const o of w.orgs) for (const n of o.notifications) n.read = true
                })
              }
            >
              <CheckCheck />
            </IconButton>
            <IconButton
              label="Notification settings"
              onClick={() => {
                set(false)
                open('settings', undefined, 'Notifications')
              }}
            >
              <Settings />
            </IconButton>
          </div>
          {!entries.length && <div className="empty">No notifications.</div>}
          {entries.slice(0, 100).map(({ o, n }, i) => (
            <div key={o.id + n.id}>
              {(!i || day(entries[i - 1].n.at) !== day(n.at)) && <div className="section-label">{day(n.at)}</div>}
              <div className="row">
                <button className="grow" onClick={() => follow(o, n)}>
                  <span className="grow">
                    <span className="subtle">{o.name}</span>
                    <br />
                    {n.title}
                  </span>
                  {!n.read && <span className="ro-dot" data-state="Communicating" />}
                </button>
                <Menu
                  trigger={
                    <button className="ro-icon" aria-label="Notification options">
                      <Ellipsis />
                    </button>
                  }
                  items={[
                    { label: n.read ? 'Mark unread' : 'Mark read', onSelect: () => mark(o, n) },
                    { label: 'Dismiss', onSelect: () => mark(o, n, true) },
                    {
                      label: 'Mute ' + category(n),
                      onSelect: () =>
                        update((w) => {
                          w.prefs[category(n)] = false
                        }),
                    },
                  ]}
                />
              </div>
            </div>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
