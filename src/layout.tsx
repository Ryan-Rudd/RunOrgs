import { closeComputerPanel } from './computer/closePanel'
import { reportingTree } from './people/hierarchy'
import { useEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import {
  Bell,
  BriefcaseBusiness,
  Search,
  Settings,
  Plus,
  ChevronDown,
  ChevronsUpDown,
  X,
  MoreHorizontal,
  Ellipsis,
  Building2,
  PanelLeft,
  Inbox,
  SquareCheckBig,
  Activity,
  Monitor,
  Folder,
  BookOpen,
  BrainCircuit,
  Blocks,
  Vault,
  ShieldCheck,
  Users,
  ChevronRight,
  MessageSquare,
  Pause,
  Play,
  UserRound,
  LockKeyhole,
  Sun,
  Keyboard,
  LifeBuoy,
  LayoutGrid,
  SlidersHorizontal,
  Network,
  AppWindow,
  Pencil,
  ImageIcon,
  Copy,
  FolderOpen,
  FileUp,
  ListTodo,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, Logo, Menu, OrgIcon, IconButton, type MenuItem } from './ui'
import {
  useApp,
  useOrg,
  update,
  edit,
  open,
  go,
  pauseEmployee,
  message,
  switchOrg,
  closeTab,
  importWorkspace,
  viewComputer,
  duplicateOrg,
  flush,
} from './store'
import { type Employee, type Org, type Page, status, log } from './model'
import { Notifications } from './notifications'
import { usesHermes } from './operations/execution'
import './layout.css'

const platform = window.desktop?.platform
export function TitleArea({ children }: { children?: ReactNode }) {
  return (
    <header
      className={'ro-title ' + (platform || 'preview')}
      onDoubleClick={(e) => {
        if (!(e.target as HTMLElement).closest('button,[role=tab]')) window.desktop?.maximize()
      }}
    >
      <div className="ro-brand">
        <Logo size={24} />
        RunOrgs
      </div>
      {children}
    </header>
  )
}
export function toggleOrg(id: string) {
  update((w) => {
    const o = w.orgs.find((i) => i.id === id)
    if (!o) return
    o.paused = !o.paused
    log(o, o.paused ? 'Operations paused' : 'Operations resumed', 'Organization')
  })
}
export function newWindow(id: string) {
  void flush().then(() => {
    if (window.desktop) window.desktop.openOrg(id)
    else window.open('#org=' + encodeURIComponent(id), '_blank', 'popup,width=1440,height=900')
  })
}
function OrgTab({ o, active }: { o: Org; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])
  const settings = () => {
    switchOrg(o.id)
    go('Organization settings')
  }
  const items: MenuItem[] = [
    { label: 'Open in new window', icon: AppWindow, onSelect: () => newWindow(o.id) },
    { label: 'Rename', icon: Pencil, onSelect: () => open('orgEdit', o.id) },
    { label: 'Change icon', icon: ImageIcon, onSelect: () => open('orgEdit', o.id, 'Icon') },
    { label: 'Duplicate configuration', icon: Copy, onSelect: () => duplicateOrg(o) },
    {
      label: o.paused ? 'Resume organization' : 'Pause organization',
      icon: o.paused ? Play : Pause,
      onSelect: () => toggleOrg(o.id),
    },
    'separator',
    { label: 'Close tab', icon: X, onSelect: () => closeTab(o.id) },
    {
      label: 'Close other tabs',
      onSelect: () =>
        update((w) => {
          w.active = o.id
          w.tabs = [o.id]
        }),
    },
    { label: 'Organization settings', icon: Settings, onSelect: settings },
  ]
  const [target, setTarget] = useState(false)
  return (
    <Menu
      context
      items={items}
      trigger={
        <div
          ref={ref}
          className={'ro-tab' + (active ? ' active' : '') + (target ? ' moving' : '')}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('application/runorgs-tab', o.id)
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/runorgs-tab')) {
              e.preventDefault()
              setTarget(true)
            }
          }}
          onDragLeave={() => setTarget(false)}
          onDrop={(e) => {
            e.preventDefault()
            setTarget(false)
            const from = e.dataTransfer.getData('application/runorgs-tab')
            update((w) => {
              const i = w.tabs.indexOf(from),
                j = w.tabs.indexOf(o.id)
              if (i !== -1 && j !== -1 && i !== j) {
                w.tabs.splice(i, 1)
                w.tabs.splice(j, 0, from)
              }
            })
          }}
          onAuxClick={(e) => {
            if (e.button === 1) closeTab(o.id)
          }}
        >
          <button role="tab" aria-selected={active} title={o.name} onClick={() => switchOrg(o.id)}>
            <OrgIcon org={o} size={17} />
            <span className="truncate">{o.name}</span>
            {o.paused && <Pause size={12} />}
          </button>
          <button className="ro-tab-close" aria-label={'Close ' + o.name} onClick={() => closeTab(o.id)}>
            <X size={13} />
          </button>
        </div>
      }
    />
  )
}
import { live, useRuntimeIssue, useRuntimeConnected } from './runtime/client'
export function TopBar() {
  const w = useApp((s) => s.ws)
  const current = w.orgs.find((o) => o.id === w.active)
  const real = current && live(current)
  const issue = useRuntimeIssue()
  const connected = useRuntimeConnected()
  return (
    <TitleArea>
      <div
        className="ro-company-tabs"
        role="tablist"
        aria-label="Organizations"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {w.tabs.map((id) => {
          const o = w.orgs.find((o) => o.id === id)
          return o && <OrgTab o={o} active={o.id === w.active} key={id} />
        })}
      </div>
      <Menu
        trigger={
          <button className="ro-icon" aria-label="New company" title="New company">
            <Plus size={18} />
          </button>
        }
        items={[
          { label: 'Create organization', icon: Building2, onSelect: () => open('create') },
          { label: 'Open organization', icon: FolderOpen, onSelect: () => open('switch') },
          { label: 'Import workspace', icon: FileUp, onSelect: importWorkspace },
        ]}
      />
      <IconButton label="Open organization" onClick={() => open('switch')}>
        <ChevronDown size={15} />
      </IconButton>
      <div className="ro-drag" />
      <button
        className="ro-demo-label"
        title={real ? issue || 'Open execution service status' : 'Employee actions are simulated locally'}
        onClick={() => (real ? open('settings', undefined, 'Execution') : open('help'))}
      >
        {real
          ? current.paused
            ? 'Paused'
            : connected
              ? 'Hermes'
              : 'Offline'
          : w.prefs.stopSimulation
            ? 'Simulation paused'
            : 'Demo'}
      </button>
      <IconButton label="Search and commands" onClick={() => open('palette')}>
        <Search size={18} />
      </IconButton>
      <Notifications />
      <IconButton label="Settings" onClick={() => open('settings')}>
        <Settings size={18} />
      </IconButton>
    </TitleArea>
  )
}
export const navigation: [Page, LucideIcon][] = [
  ['Overview', LayoutGrid],
  ['Business', BriefcaseBusiness],
  ['Inbox', Inbox],
  ['Approvals', SquareCheckBig],
  ['Activity', Activity],
  ['Computers', Monitor],
  ['Files', Folder],
  ['Knowledge', BookOpen],
  ['Intelligence', BrainCircuit],
  ['Integrations', Blocks],
  ['Vault', Vault],
  ['Governance', ShieldCheck],
]
export const toggleSidebar = () =>
  update((w) => {
    w.prefs.collapsed = !(w.prefs.collapsed ?? window.innerWidth < 1072)
  })
function TeamMember({ employee: e, org: o }: { employee: Employee; org: Org }) {
  const profile = (tab: string) => () => open('employee', e.id, tab)
  const items: MenuItem[] = [
    { label: 'Message', icon: MessageSquare, onSelect: () => message(e.id) },
    { label: 'View computer', icon: Monitor, onSelect: () => viewComputer(e.id) },
    { label: 'View profile', icon: UserRound, onSelect: profile('Overview') },
    { label: 'Assign task', icon: ListTodo, onSelect: () => open('assign', e.id) },
    { label: e.paused ? 'Resume' : 'Pause', icon: e.paused ? Play : Pause, onSelect: () => pauseEmployee(e.id) },
    'separator',
    { label: 'Edit employee', icon: Pencil, onSelect: profile('Edit') },
    { label: 'Change manager', icon: Network, onSelect: profile('Manager') },
    { label: 'Manage permissions', icon: ShieldCheck, onSelect: profile('Permissions') },
    'separator',
    { label: 'Archive employee', onSelect: profile('Archive'), danger: true },
  ]
  const active = o.page === 'Chat' && o.conversations.find((c) => c.id === o.chatId)?.members[0] === e.id
  return (
    <Menu
      items={items}
      context
      trigger={
        <div className={'ro-person' + (active ? ' active' : '')}>
          <button
            title={e.name + ' · ' + e.role}
            onClick={() => message(e.id)}
            aria-current={active ? 'page' : undefined}
          >
            <Avatar person={e} status={status(o, e)} size={26} />
            <span className="grow">
              <span className="truncate">{e.name}</span>
            </span>
          </button>
          <Menu
            trigger={
              <button className="ro-icon" aria-label={e.name + ' options'}>
                <Ellipsis />
              </button>
            }
            items={items}
          />
        </div>
      }
    />
  )
}
function PeopleTree({ org }: { org: Org }) {
  const branches = useMemo(() => reportingTree(org.employees), [org.employees])
  const active = org.page === 'Chat' ? org.conversations.find((c) => c.id === org.chatId)?.members[0] : undefined
  const key = 'people-tree:' + org.id
  const [choices, setChoices] = useState(
    () => new Map<string, boolean>(JSON.parse(sessionStorage.getItem(key) || '[]')),
  )
  const compact = org.employees.filter((e) => !e.archived).length > 7
  const path = new Set<string>()
  const parents = new Map<string, string>()
  for (const [parent, team] of branches) for (const e of team) parents.set(e.id, parent)
  let id = active && parents.get(active)
  while (id && !path.has(id)) {
    path.add(id)
    id = parents.get(id)
  }
  function toggle(id: string, expanded: boolean) {
    const next = new Map(choices).set(id, !expanded)
    setChoices(next)
    sessionStorage.setItem(key, JSON.stringify([...next]))
  }
  function branch(parent: string, depth: number) {
    return (
      <ul className="ro-tree" aria-label={depth ? undefined : 'Reporting hierarchy'}>
        {branches.get(parent)?.map((person) => {
          const count = branches.get(person.id)?.length ?? 0
          const expanded = choices.get(person.id) ?? (depth === 0 || !compact || path.has(person.id))
          const reports = count + (count === 1 ? ' direct report' : ' direct reports')
          return (
            <li key={person.id} className={count ? undefined : 'ro-tree-leaf'}>
              <div className="ro-tree-line">
                {count > 0 && (
                  <button
                    className="ro-tree-toggle"
                    aria-expanded={expanded}
                    aria-label={(expanded ? 'Hide' : 'Show') + ' reports for ' + person.name}
                    title={reports}
                    onClick={() => toggle(person.id, expanded)}
                  >
                    <ChevronRight size={14} />
                  </button>
                )}
                <TeamMember employee={person} org={org} />
                {count > 0 && !expanded && (
                  <span className="ro-tree-count" aria-hidden="true">
                    {count}
                  </span>
                )}
              </div>
              {count > 0 && expanded && branch(person.id, depth + 1)}
            </li>
          )
        })}
      </ul>
    )
  }
  return branch('', 0)
}
export function Sidebar({ width, collapsed }: { width: number; collapsed: boolean }) {
  const o = useOrg(),
    owner = useApp((s) => s.ws.owner)
  const people = o.employees.filter((e) => !e.archived),
    working = people.filter((e) => status(o, e) === 'Working').length
  const settings = (tab: string) => () => open('settings', undefined, tab)
  const [showPeople, setShowPeople] = useState(() => sessionStorage.getItem('sidebar-people') !== 'false')
  const [more, setMore] = useState(() => sessionStorage.getItem('sidebar-more') === 'true')
  const extra = navigation.slice(9)
  const extraActive = extra.some(([page]) => page === o.page)
  const count = o.approvals.filter((a) => a.status === 'Pending').length
  const nav = ([p, I]: [Page, LucideIcon]) => (
    <button
      className="ro-link"
      key={p}
      title={p}
      aria-label={p}
      aria-current={o.page === p ? 'page' : undefined}
      onClick={() => go(p)}
    >
      <I size={18} />
      {!collapsed && (
        <>
          <span className="grow truncate">{p}</span>
          {p === 'Approvals' && count > 0 && <span className="ro-count">{count}</span>}
        </>
      )}
    </button>
  )
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scroll.current
    if (!el) return
    const key = 'side:' + o.id
    el.scrollTop = Number(sessionStorage.getItem(key))
    return () => sessionStorage.setItem(key, String(el.scrollTop))
  }, [o.id])
  return (
    <aside
      className={'ro-side' + (collapsed ? ' rail' : '')}
      style={{ width: collapsed ? 58 : 'var(--side-size,' + width + 'px)' }}
    >
      <div className="ro-side-heading">
        {collapsed ? (
          <IconButton label="Expand sidebar" onClick={toggleSidebar}>
            <PanelLeft size={18} />
          </IconButton>
        ) : (
          <Menu
            trigger={
              <button className="ro-company">
                <OrgIcon org={o} size={22} />
                <span className="grow">
                  <span className="row">
                    <strong className="truncate">{o.name}</strong>
                    <ChevronDown size={15} />
                  </span>
                  <small className="row">
                    <span className="ro-dot" data-state={o.paused ? 'Paused' : 'Working'} />
                    {people.length} {people.length === 1 ? 'agent' : 'agents'} ·{' '}
                    {o.paused ? 'Paused' : working + ' working'}
                  </small>
                </span>
              </button>
            }
            items={[
              { label: 'Organization overview', icon: LayoutGrid, onSelect: () => go('Overview') },
              { label: 'Organization settings', icon: Settings, onSelect: () => go('Organization settings') },
              { label: 'Manage employees', icon: Users, onSelect: () => go('Employees') },
              { label: 'Manage resources', icon: Monitor, onSelect: () => go('Computers') },
              {
                label: o.paused ? 'Resume operations' : 'Pause operations',
                icon: o.paused ? Play : Pause,
                onSelect: () => toggleOrg(o.id),
              },
              'separator',
              { label: 'Switch organization', icon: Building2, onSelect: () => open('switch') },
              { label: 'Create organization', icon: Plus, onSelect: () => open('create') },
            ]}
          />
        )}
        {!collapsed && (
          <IconButton label="Collapse sidebar" onClick={toggleSidebar}>
            <PanelLeft size={17} />
          </IconButton>
        )}
      </div>
      <button
        className="ro-new"
        aria-label="New conversation"
        title="New conversation"
        onClick={() => open('newChat')}
      >
        <Plus size={18} />
        {!collapsed && 'New conversation'}
      </button>
      <div className="ro-side-scroll" ref={scroll}>
        {navigation.slice(0, 5).map(nav)}
        {!collapsed ? (
          <>
            <div className="section-label row">
              <button
                className="ro-group-toggle"
                aria-expanded={showPeople}
                onClick={() => {
                  sessionStorage.setItem('sidebar-people', String(!showPeople))
                  setShowPeople(!showPeople)
                }}
              >
                People <ChevronRight size={14} />
              </button>
              {people.length > 0 && (
                <button
                  className="ro-all"
                  aria-current={o.page === 'Employees' ? 'page' : undefined}
                  onClick={() => go('Employees')}
                >
                  View all {people.length}
                </button>
              )}
              <IconButton label="Appoint employee" onClick={() => open('appoint')}>
                <Plus size={16} />
              </IconButton>
            </div>
            {showPeople && <PeopleTree key={o.id} org={o} />}
            <div className="section-label">Workspace</div>
          </>
        ) : (
          <button className="ro-link" title="Employees" aria-label="Employees" onClick={() => go('Employees')}>
            <Users size={18} />
          </button>
        )}
        {navigation.slice(5, usesHermes(o) ? 9 : 8).map(nav)}
        {!collapsed && (
          <button
            className="ro-link ro-more"
            aria-expanded={more}
            onClick={() => {
              sessionStorage.setItem('sidebar-more', String(!more))
              if (!more)
                requestAnimationFrame(() => {
                  const el = scroll.current
                  if (el) el.scrollTop = el.scrollHeight
                })
              setMore(!more)
            }}
          >
            <Ellipsis size={18} />
            <span className="grow">More tools</span>
            <ChevronRight size={15} />
          </button>
        )}
        {collapsed || more ? extra.map(nav) : extraActive && extra.filter(([p]) => p === o.page).map(nav)}
      </div>
      <div className="ro-side-bottom">
        <Menu
          trigger={
            <button className="ro-owner" aria-label="Owner menu">
              <Avatar person={owner} size={32} />
              {!collapsed && (
                <>
                  <span className="grow">
                    <span className="truncate">{owner.name}</span>
                    <small>Owner</small>
                  </span>
                  <ChevronsUpDown size={15} />
                </>
              )}
            </button>
          }
          items={[
            { label: 'My profile', icon: UserRound, onSelect: settings('Profile') },
            { label: 'Preferences', icon: SlidersHorizontal, onSelect: settings('General') },
            { label: 'Appearance', icon: Sun, onSelect: settings('Appearance') },
            { label: 'Notifications', icon: Bell, onSelect: settings('Notifications') },
            { label: 'Keyboard shortcuts', icon: Keyboard, onSelect: settings('Keyboard shortcuts') },
            { label: 'Help', icon: LifeBuoy, onSelect: () => open('help') },
            'separator',
            { label: 'Lock workspace', icon: LockKeyhole, onSelect: () => open('lock') },
            { label: 'Switch workspace', icon: MoreHorizontal, onSelect: () => open('switch') },
          ]}
        />
      </div>
    </aside>
  )
}
export function togglePanel() {
  const o = useApp.getState().ws
  const org = o.orgs.find((i) => i.id === o.active)
  if (!org) return
  if (org.panel && org.page === 'Chat') void closeComputerPanel()
  else if (org.computerId && org.chatId)
    edit((o) => {
      o.panel = true
      o.page = 'Chat'
    })
  else if (org.lastEmployeeId) viewComputer(org.lastEmployeeId)
  else go('Computers')
}
export function Split({ left = false, size, max }: { left?: boolean; size: number; max: number }) {
  const key = left ? 'sidebarWidth' : 'panelWidth',
    min = left ? 220 : 360
  const clamp = (n: number) => Math.max(min, Math.min(n, max))
  function resize(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const el = e.currentTarget,
      container = el.parentElement!,
      x = e.clientX
    el.setPointerCapture(e.pointerId)
    const target = left ? '--side-size' : '--panel-size'
    const move = (e: globalThis.PointerEvent) =>
      container.style.setProperty(target, clamp(size + (e.clientX - x) * (left ? 1 : -1)) + 'px')
    el.onpointermove = move
    el.onlostpointercapture = (e) => {
      el.onpointermove = null
      el.onlostpointercapture = null
      container.style.removeProperty(target)
      if (e.clientX !== x)
        update((w) => {
          w.prefs[key] = clamp(size + (e.clientX - x) * (left ? 1 : -1))
        })
    }
  }
  return (
    <div
      role="separator"
      aria-label={left ? 'Resize sidebar' : 'Resize computer'}
      aria-orientation="vertical"
      aria-valuenow={Math.round(size)}
      aria-valuemin={min}
      aria-valuemax={Math.round(max)}
      tabIndex={0}
      className="ro-split"
      onPointerDown={resize}
      onDoubleClick={() =>
        update((w) => {
          delete w.prefs[key]
        })
      }
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key))
          update((w) => {
            w.prefs[key] = clamp(size + (e.key === 'ArrowLeft' ? -10 : 10) * (left ? 1 : -1))
          })
      }}
    />
  )
}
