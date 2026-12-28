import { useEffect, useState, useRef } from 'react'
import { usesHermes } from './operations/execution'
import {
  Building2,
  Search,
  UserRound,
  SquarePen,
  Folder,
  BookOpen,
  MessageSquare,
  Monitor,
  Settings,
  Pause,
  Play,
  ShieldCheck,
  Plus,
  ListChecks,
  CheckCheck,
  FileUp,
  Keyboard,
  type LucideIcon,
} from 'lucide-react'
import { Dialog, OrgIcon } from './ui'
import {
  open,
  close,
  go,
  showChat,
  useApp,
  viewComputer,
  current,
  switchOrg,
  update,
  flush,
  edit,
  closeTab,
  toast,
  importWorkspace,
  detachedComputer,
} from './store'
import { navigation, toggleSidebar, togglePanel } from './layout'
import { requestEmergency } from './operations/live'
import { suspend } from './operations/emergency'
import { threadName } from './chat/threads'

export const shortcuts: Record<string, string> = {
  k: 'Search and commands',
  n: 'New conversation',
  'shift+n': 'Create organization',
  t: 'Open organization',
  w: 'Close tab',
  '1–9': 'Select tab',
  'shift+]': 'Next organization',
  'shift+[': 'Previous organization',
  b: 'Toggle sidebar',
  'shift+c': 'Toggle computer viewer',
  f: 'Search conversation',
  ',': 'Settings',
  l: 'Focus message composer',
}
export function keys(combo: string) {
  return (
    (window.desktop?.platform === 'darwin' || navigator.platform.includes('Mac') ? '⌘' : 'Ctrl + ') +
    combo.replace('shift+', '⇧').toUpperCase()
  )
}
export function handleCommand(cmd: string) {
  const s = useApp.getState(),
    w = s.ws,
    o = current(w)
  if (cmd === 'flush') {
    void flush()
    return
  }
  if (!s.loaded || s.locked || s.confirm) return
  if (cmd === 'lock') return open('lock')
  if ((document.activeElement as HTMLElement)?.closest('[data-computer-control]')) return
  if (cmd === 'about' || cmd === ',') return open('settings', undefined, cmd === 'about' ? 'About' : 'General')
  if (cmd === 'help') return open('help')
  if (detachedComputer) {
    if (cmd === 'w') window.close()
    return
  }
  if (!w.ready || w.onboarding) return
  if (s.modal) {
    if (cmd === 'w') close()
    return
  }
  const i = w.tabs.indexOf(w.active)
  switch (cmd) {
    case 'k':
      return open('palette')
    case 'shift+n':
      return open('create')
    case 't':
      return open('switch')
    case 'n':
      return o ? open('newChat') : open('switch')
    case 'w':
      return o ? closeTab(o.id) : window.close()
    case 'shift+]':
    case 'shift+[':
      if (w.tabs.length) switchOrg(w.tabs[(i + (cmd === 'shift+]' ? 1 : -1) + w.tabs.length) % w.tabs.length])
      return
    case 'b':
      return toggleSidebar()
    case 'shift+c':
      return togglePanel()
    case 'f':
      return o?.page === 'Chat' ? open('searchChat') : open('palette')
    case 'l':
      if (o) {
        go('Chat')
        requestAnimationFrame(() => window.dispatchEvent(new Event('focusChat')))
      }
      return
    default:
      if (Number(cmd) && w.tabs[Number(cmd) - 1]) switchOrg(w.tabs[Number(cmd) - 1])
  }
}
export function useShortcuts() {
  useEffect(() => {
    const native = window.desktop?.command(handleCommand)
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      if (e.key === 'Escape') {
        const s = useApp.getState()
        if (s.modal?.name === 'settings' && !s.confirm && !document.querySelector('[role=dialog]')) close()
        else if (
          !s.modal &&
          !s.confirm &&
          !document.querySelector('[role=dialog],[role=menu],[data-computer-full]') &&
          document.querySelector('.ro-panel-overlay')
        )
          togglePanel()
        return
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || window.desktop) return
      const cmd = (e.shiftKey ? 'shift+' : '') + e.key.toLowerCase().replace('{', '[').replace('}', ']')
      if (cmd in shortcuts || /^[1-9]$/.test(cmd)) {
        e.preventDefault()
        handleCommand(cmd)
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      native?.()
      window.removeEventListener('keydown', key)
    }
  }, [])
}
type Result = { label: string; group: string; icon: LucideIcon; run: () => void; hint?: string; id?: string }
export function Palette({ switcher = false }: { switcher?: boolean }) {
  const ws = useApp((s) => s.ws),
    o = current(ws)
  const [input, setInput] = useState(''),
    [index, setIndex] = useState(0)
  const selected = useRef<HTMLButtonElement>(null)
  const results: Result[] = []
  const query = input.trim().toLowerCase()
  function add(label: string, icon: LucideIcon, run: () => void, hint?: string, group = 'Commands', id?: string) {
    if (!query || query.split(/\s+/).every((term) => (label + ' ' + group).toLowerCase().includes(term)))
      results.push({ label, icon, run, hint, group, id })
  }
  if (!switcher) {
    if (o) {
      add('New conversation', SquarePen, () => open('newChat'), 'n')
      add('Appoint employee', UserRound, () => open('appoint'))
      add('Review approvals', CheckCheck, () => go('Approvals'))
      add('View computers', Monitor, () => go('Computers'))
      for (const [name, I] of navigation)
        if (name !== 'Intelligence' || usesHermes(o)) add('Open ' + name, I, () => go(name))
      if (usesHermes(o) && query)
        add('Intelligence', Settings, () => open('settings', undefined, 'Intelligence'), undefined, 'Settings')
      add('Emergency controls', ShieldCheck, () => {
        go('Governance')
        window.dispatchEvent(new Event('emergency'))
      })
      for (const key of ['communications', 'spending'] as const)
        add('Suspend ' + key, ShieldCheck, () => {
          edit((org) => suspend(org, key))
          toast('Suspended ' + key + '.')
        })
    }
    add('Pause all companies', Pause, () => {
      void requestEmergency(true)
    })
    add('Resume all companies', Play, () => {
      void requestEmergency(false)
    })
    add('Settings', Settings, () => open('settings'), ',')
    add('Change AI provider', Settings, () => open('settings', undefined, 'AI providers'))
    add('Keyboard shortcuts', Keyboard, () => open('settings', undefined, 'Keyboard shortcuts'))
    for (const section of [
      'Profile',
      'General',
      'Appearance',
      'Infrastructure',
      'Execution',
      'Computer environments',
      'Storage',
      'Security',
      'Notifications',
      'Accessibility',
      'Data and privacy',
      'Developer settings',
      'About',
    ])
      if (query) add(section, Settings, () => open('settings', undefined, section), undefined, 'Settings')
    add('Lock workspace', ShieldCheck, () => open('lock'))
  }
  add('Create organization', Plus, () => open('create'), 'shift+n')
  add('Import workspace', FileUp, importWorkspace)
  for (const org of ws.orgs) {
    const scope = org.name
    add('Open ' + scope, Building2, () => switchOrg(org.id), undefined, 'Organizations', org.id)
    if (!query || switcher) continue
    const item = (label: string, icon: LucideIcon, group: string, fn: () => void) =>
      add(
        label,
        icon,
        () => {
          switchOrg(org.id)
          fn()
        },
        undefined,
        scope + ' · ' + group,
      )
    for (const e of org.employees)
      if (!e.archived) item(e.name + ' · ' + e.role, UserRound, 'Employees', () => open('employee', e.id))
    for (const f of org.files)
      if (!f.trashed && f.type !== 'folder') item(f.name, Folder, 'Files', () => open('file', f.id))
    for (const d of org.knowledge)
      if (!d.trashed && d.type !== 'collection')
        item(
          d.name + (d.text?.toLowerCase().includes(query) ? ' · ' + d.text.slice(0, 100) : ''),
          BookOpen,
          'Knowledge',
          () => open('knowledge', d.id),
        )
    for (const t of org.tasks) item(t.title, ListChecks, 'Tasks', () => open('task', t.id))
    for (const a of org.approvals) item(a.title, CheckCheck, 'Approvals', () => open('approval', a.id))
    for (const pc of org.computers)
      item(pc.name, Monitor, 'Computers', () => (pc.employeeId ? viewComputer(pc.employeeId) : go('Computers')))
    for (const c of org.conversations) {
      if (results.length > 100) break
      item(threadName(org, c), MessageSquare, 'Conversations', () => showChat(c.id))
      for (const m of c.messages)
        if (m.text.toLowerCase().includes(query))
          item(m.text, MessageSquare, 'Messages', () => {
            showChat(c.id)
            setTimeout(() => window.dispatchEvent(new CustomEvent('jumpToMessage', { detail: m.id })), 60)
          })
    }
  }
  const recent = Array.isArray(ws.prefs.recent) ? ws.prefs.recent : []
  if (!query)
    results.sort((a, b) =>
      switcher ? Number(!!b.id) - Number(!!a.id) : recent.lastIndexOf(b.label) - recent.lastIndexOf(a.label),
    )
  function run(r?: Result) {
    if (!r) return
    close()
    if (r.group === 'Commands')
      update((w) => {
        w.prefs.recent = [...recent.filter((x) => x !== r.label), r.label].slice(-5)
      })
    r.run()
  }
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <Dialog title={switcher ? 'Open organization' : 'Search RunOrgs'} width={600}>
      <div className="ro-search row">
        <Search />
        <input
          aria-label="Search"
          data-initial-focus
          autoFocus
          placeholder={switcher ? 'Find an organization…' : 'Search companies, people, work or commands…'}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              run(results[index])
            }
            if (['ArrowUp', 'ArrowDown'].includes(e.key) && results.length) {
              e.preventDefault()
              setIndex((index + results.length + (e.key === 'ArrowUp' ? -1 : 1)) % results.length)
            }
          }}
        />
      </div>
      <div className="ro-results">
        {results.map((r, i) => (
          <button
            className={i === index ? 'chosen' : ''}
            ref={i === index ? selected : undefined}
            key={i}
            onClick={() => run(r)}
          >
            {r.id ? <OrgIcon org={ws.orgs.find((o) => o.id === r.id)!} size={18} /> : <r.icon />}
            <span className="grow truncate">{r.label}</span>
            <small className="muted truncate">
              {r.hint ? keys(r.hint) : r.group === 'Commands' && recent.includes(r.label) ? 'Recent' : r.group}
            </small>
          </button>
        ))}
        {!results.length && <div className="empty">No matches found.</div>}
      </div>
    </Dialog>
  )
}
