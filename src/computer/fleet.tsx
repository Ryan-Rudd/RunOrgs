import { useEffect, useState, type ReactNode } from 'react'
import {
  RotateCw,
  Play,
  Monitor,
  MousePointer2,
  Square,
  MoreHorizontal,
  Settings2,
  Activity,
  Boxes,
  FolderOpen,
  Archive,
  ExternalLink,
  RefreshCw,
  Power,
} from 'lucide-react'
import type { Computer, Employee, Org } from '../model'
import { Avatar, IconButton, Menu } from '../ui'
import { confirmAction, detach, toast } from '../store'
import { computer, type ComputerStatus, type ComputerCommand } from '../runtime/computer'
import { useLiveJobs } from '../runtime/client'
import { DesktopCard } from './Desktop'
import { DesktopSettings, bytes, type SettingsPage } from './DesktopSettings'
import { useDesktop } from './desktopSession'
import './fleet.css'

type Member = { person: Employee; pc: Computer }
type FleetRecord = Member & { status?: ComputerStatus; job?: string }
const unready = [
  'Planning',
  'Updating',
  'Verifying',
  'Repairing',
  'Migrating',
  'Provisioning',
  'Starting',
  'Stopping',
  'Restoring',
  'Maintenance',
  'Archived',
  'Terminated',
]
const profile = (s?: ComputerStatus) =>
  s?.plan?.resolved?.profile || s?.plan?.desired.profile || (s ? 'Existing' : '')
const last = (s?: ComputerStatus) => s?.lastActive ?? s?.resources?.lastActive ?? s?.activity[0]?.at
const label = (s?: ComputerStatus) =>
  s?.private ? 'Private input' : s?.sleeping && s.state === 'Stopped' ? 'Sleeping' : s?.state
const measured = (s?: ComputerStatus) => s?.running && s.memory > 0
const pct = (n: number) => n.toFixed(1) + '%'
const date = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const attention = (s?: ComputerStatus) =>
  !!s &&
  (!!s.error ||
    s.state === 'Error' ||
    !!s.plan?.blocked.length ||
    !!s.resources?.advice ||
    !!s.pending ||
    s.network?.status?.state === 'error')
export function fleetSummary(list: (ComputerStatus | undefined)[]) {
  const statuses = list.filter((s): s is ComputerStatus => !!s)
  const active = statuses.filter((s) => s.running)
  const complete = statuses.length === list.length
  const ready = complete && active.every(measured)
  return {
    total: list.length,
    unknown: list.length - statuses.length,
    running: active.length,
    waiting: statuses.filter((s) => s.state === 'Waiting for resources').length,
    sleeping: statuses.filter((s) => s.sleeping && s.state === 'Stopped').length,
    attention: statuses.filter(attention).length,
    pending: statuses.filter((s) => s.pending).length,
    cpu: ready ? active.reduce((total, s) => total + s.cpu, 0) : undefined,
    memory: ready ? active.reduce((total, s) => total + s.memory, 0) : undefined,
    storage: complete ? statuses.reduce((total, s) => total + s.storage, 0) : undefined,
  }
}
const blank = { state: '', department: '', profile: '', provider: '' }
type Stats = ReturnType<typeof fleetSummary>
function Summary({
  stats,
  s,
  providers,
  waiting,
  children,
}: {
  stats: Stats
  s?: ComputerStatus
  providers: string[]
  waiting: number
  children: ReactNode
}) {
  const host = s?.resources?.host,
    global = s?.resources?.global
  const available = host && global ? Math.max(0, host.usable.memory - global.memory) : undefined
  const cpu = host && global ? Math.max(0, host.usable.cpu - global.cpu) : undefined
  return (
    <section className="wf-summary" aria-label="Computer overview">
      <div className="row">
        <strong>
          {stats.total} {stats.total === 1 ? 'computer' : 'computers'}
        </strong>
        <span className="muted truncate grow">{providers.join(' · ')}</span>
        {children}
      </div>
      {stats.unknown === stats.total && stats.total > 0 ? (
        <p className="muted">No status reports yet.</p>
      ) : (
        <div className="wf-counts">
          <span>
            <i data-state="on" />
            {stats.running} running
          </span>
          <span>{stats.sleeping} sleeping</span>
          <span>{stats.waiting} waiting for resources</span>
          <span data-attention={stats.attention > 0}>{stats.attention} need attention</span>
          {stats.pending > 0 && <span>{stats.pending} pending changes</span>}
          {waiting > 0 && <span>{waiting} awaiting approval</span>}
          {!!stats.unknown && <span>{stats.unknown} unreported</span>}
        </div>
      )}
      <dl className="wf-totals">
        <div>
          <dt>Active CPU</dt>
          <dd title="100% is one fully used core">{stats.cpu == null ? '—' : pct(stats.cpu)}</dd>
        </div>
        <div>
          <dt>Memory in use</dt>
          <dd>{stats.memory == null ? '—' : bytes(stats.memory)}</dd>
        </div>
        <div>
          <dt>Home storage</dt>
          <dd>{stats.storage == null ? '—' : bytes(stats.storage)}</dd>
        </div>
        <div>
          <dt>Runtime capacity remaining</dt>
          <dd title="Available scheduling budget across the host after reservations">
            {available == null ? '—' : Number(cpu?.toFixed(2)) + ' CPU · ' + bytes(available * 2 ** 20)}
          </dd>
        </div>
      </dl>
      {host?.warning && <p className="ro-desk-alert">{host.warning}</p>}
    </section>
  )
}
function Settings({
  org,
  person,
  initial,
  close,
}: {
  org: Org
  person: Employee
  initial: SettingsPage
  close: () => void
}) {
  const session = useDesktop(org.id, person.id, 'status')
  if (!session.status)
    return (
      <div className="row">
        <p className="muted" role="status">
          {session.issue || 'Reading computer settings…'}
        </p>
        <button className="btn" onClick={close}>
          Cancel
        </button>
      </div>
    )
  return <DesktopSettings org={org} person={person} session={session} close={close} initial={initial} />
}
type Actions = {
  org: Org
  record: FleetRecord
  focus: (id: string, take?: boolean) => void
  config: (initial: SettingsPage) => void
  refresh: () => void
}
function Row({ org, record, focus, config, refresh }: Actions) {
  const { person, pc, status: s, job } = record
  const [busy, setBusy] = useState('')
  const privateSession = s?.private || s?.state === 'Owner controlling'
  const frozen = !!busy || !s || unready.includes(s.state) || privateSession
  const blocked =
    !!org.paused ||
    !!person.paused ||
    person.permissions?.computer === false ||
    person.profile?.desktopMode === 'none' ||
    s?.hardware.mode === 'none' ||
    org.settings.employeeDesktop !== true
  const running = s?.running
  const queued = s?.state === 'Waiting for resources'
  const title = label(s) ?? 'Unavailable'
  const launch = () => focus(pc.id)
  const open = running || queued || frozen || blocked
  const invoke = async (command: ComputerCommand) => {
    if (busy) return
    setBusy(command.op)
    try {
      const result = await computer(org.id, person.id, command)
      if (result.status.employeeId !== person.id) throw Error('Computer selection changed. Reload the list.')
      if (result.status.error) throw Error(result.status.error)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not confirm the computer action.')
    } finally {
      refresh()
      setBusy('')
    }
  }
  const power = (op: 'stop' | 'restart') => {
    if (queued) return void invoke({ op: 'stop' })
    confirmAction(
      (op === 'stop' ? 'Shut down ' : 'Restart ') + person.name + '’s computer?',
      'Save work first. Unsaved changes may be lost. The employee’s home folder will be retained.',
      () => void invoke({ op }),
    )
  }
  const lastAt = last(s)
  const activity = s?.private
    ? 'Private input'
    : s?.resources?.waiting || job || s?.activeApps?.join(', ') || s?.error || s?.reason || person.role
  return (
    <div className="wf-row" role="row">
      <div role="cell">
        <button aria-label={'Open computer for ' + person.name} className="ro-pc-person" onClick={launch}>
          <Avatar person={person} size={31} />
          <span>
            <strong>{person.name}</strong>
            <small title={pc.name}>{pc.name}</small>
          </span>
        </button>
      </div>
      <div role="cell" className="wf-state">
        <span
          role="status"
          aria-label={'Computer status for ' + person.name}
          title={s?.private ? title : s?.error || title}
        >
          <i data-state={attention(s) ? 'attention' : running ? 'on' : 'off'} />
          {title}
        </span>
        <small>
          {profile(s)}
          {s?.pending ? ' · changes pending' : ''}
        </small>
      </div>
      <div role="cell" className="wf-usage">
        <span>{measured(s) ? pct(s!.cpu) : '—'}</span>
        <small>{measured(s) ? bytes(s!.memory) : '—'}</small>
      </div>
      <div role="cell" className="wf-disk">
        {s ? bytes(s.storage) : '—'}
      </div>
      <div role="cell" className="wf-activity">
        <span className="truncate" title={activity}>
          {activity}
        </span>
        <small title={lastAt ? new Date(lastAt).toLocaleString() : undefined}>
          {lastAt
            ? new Date(lastAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })
            : 'No activity reported'}
        </small>
      </div>
      <div role="cell" className="row wf-actions">
        <IconButton
          label={(open ? 'Watch ' : 'Start computer for ') + person.name}
          disabled={!!busy}
          onClick={open ? launch : () => void invoke({ op: 'wake' })}
        >
          {open ? <Monitor /> : <Play />}
        </IconButton>
        <IconButton
          label={'Configure computer for ' + person.name}
          disabled={!s || s.private || !!busy}
          onClick={() => config('Overview')}
        >
          <Settings2 />
        </IconButton>
        <Menu
          trigger={
            <button disabled={!!busy} aria-label={'Manage computer for ' + person.name} className="ro-icon">
              <MoreHorizontal />
            </button>
          }
          items={[
            { label: 'Open in focused view', icon: Monitor, onSelect: launch },
            { label: 'Open separately', icon: ExternalLink, onSelect: () => detach(pc.id) },
            {
              label: 'Take control',
              icon: MousePointer2,
              onSelect: () => focus(pc.id, true),
              disabled: frozen || !running || blocked || s?.plan?.resolved?.desktop === 'none',
            },
            'separator',
            {
              label: queued ? 'Cancel startup' : running ? 'Shut down' : 'Start computer',
              icon: running || queued ? Power : Play,
              disabled: frozen || (!running && !queued && blocked),
              onSelect: () => (running || queued ? power('stop') : void invoke({ op: 'wake' })),
            },
            {
              label: 'Restart computer',
              icon: RotateCw,
              onSelect: () => power('restart'),
              disabled: frozen || !running || blocked,
            },
            ...(running
              ? [
                  {
                    label: s.paused ? 'Resume employee' : 'Pause employee',
                    icon: Square,
                    onSelect: () => void invoke({ op: s.paused ? 'continue' : 'pause' }),
                    disabled: frozen || blocked,
                  },
                ]
              : []),
            'separator',
            ...(
              [
                ['Applications', Boxes],
                ['Storage', FolderOpen],
                ['Activity', Activity],
                ['Backups', Archive],
                ['Diagnostics', Settings2],
              ] as const
            ).map(([tab, icon]) => ({
              label: tab === 'Storage' ? 'View files' : tab === 'Diagnostics' ? 'Diagnostics and repair' : tab,
              icon,
              disabled: !s || s.private,
              onSelect: () => config(tab),
            })),
          ]}
        />
      </div>
    </div>
  )
}
function members(org: Org) {
  return org.computers.flatMap((pc) => {
    const person = org.employees.find((e) => e.id === pc.employeeId && !e.archived)
    return person ? [{ person, pc }] : []
  })
}
export function Fleet({ org, grid, focus }: { org: Org; grid: boolean; focus: Actions['focus'] }) {
  const people = members(org),
    owner = people[0]?.person.id
  const [filter, change] = useState(blank)
  const [query, search] = useState('')
  const [settings, select] = useState<{ id: string; tab: SettingsPage }>()
  const [snapshot, save] = useState<{ at: number; list: ComputerStatus[] }>()
  const [error, fail] = useState('')
  const [version, increment] = useState(0)
  const refresh = () => increment((n) => n + 1)
  useEffect(() => {
    if (!owner) return
    let timer = 0,
      loading = false,
      alive = true
    async function read() {
      if (!alive || document.hidden || loading) return
      clearTimeout(timer)
      loading = true
      try {
        const result = await computer(org.id, owner!, { op: 'fleet' })
        if (!result.fleet) throw Error('This host needs an update to report company usage.')
        if (alive) {
          save({ at: Date.now(), list: result.fleet })
          fail('')
        }
      } catch (e) {
        if (alive) {
          fail(e instanceof Error ? e.message : 'Computer status unavailable.')
          save(undefined)
        }
      } finally {
        loading = false
        if (alive) timer = window.setTimeout(read, 5000)
      }
    }
    document.addEventListener('visibilitychange', read)
    void read()
    return () => {
      alive = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [org.id, owner, version])
  const jobs = useLiveJobs(org.id)
  const records = people.map(({ pc, person }): FleetRecord => ({
    pc,
    person,
    status: snapshot?.list.find((s) => s.employeeId === person.id),
    job: jobs.find(
      (j) => j.employeeId === person.id && ['running', 'queued', 'waiting', 'blocked'].includes(j.status),
    )?.title,
  }))
  const field = (row: FleetRecord) => ({
    department: row.person.department,
    profile: profile(row.status),
    provider: row.status?.provider,
    state: label(row.status),
  })
  const options = (id: keyof typeof blank) =>
    Array.from(
      new Set([...records.map((row) => field(row)[id]), filter[id]].filter((x): x is string => !!x)),
    ).sort()
  const visible = records.filter((row) => {
    const info = field(row)
    return (
      (Object.keys(filter) as (keyof typeof blank)[]).every((key) => !filter[key] || info[key] === filter[key]) &&
      [row.person.name, row.pc.name, row.person.role, row.status?.private ? '' : row.job, ...Object.values(info)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
  })
  const current = settings && people.find((m) => m.person.id === settings.id)
  const waiting = org.approvals.filter(
    (a) =>
      a.status === 'Pending' && /desktop|computer|spreadsheet|application/i.test(String(a.data?.kind || a.type)),
  ).length
  if (!records.length)
    return (
      <div className="empty">
        <Monitor />
        Appoint an employee to access a computer.
      </div>
    )
  return (
    <div className="wf-fleet">
      <Summary
        stats={fleetSummary(records.map((item) => item.status))}
        s={snapshot?.list.find((s) => s.resources?.host)}
        providers={options('provider')}
        waiting={waiting}
      >
        <small>{snapshot ? 'Updated ' + date(snapshot.at) : error ? 'Unavailable' : 'Checking…'}</small>
        <IconButton label="Refresh computer status" onClick={refresh}>
          <RefreshCw />
        </IconButton>
      </Summary>
      {error && (
        <p role="alert" className="ro-desk-alert">
          {error}
        </p>
      )}
      {current && (
        <Settings
          key={current.person.id}
          org={org}
          person={current.person}
          initial={settings.tab}
          close={() => {
            select(undefined)
            refresh()
          }}
        />
      )}
      <div className="wf-filter">
        <input
          value={query}
          type="search"
          aria-label="Search computers"
          placeholder="Search computers or employees"
          onChange={(e) => search(e.target.value)}
        />
        {(['department', 'profile', 'provider', 'state'] as const).map((id) => (
          <select
            key={id}
            aria-label={'Filter by ' + id}
            value={filter[id]}
            onChange={(e) => change({ ...filter, [id]: e.target.value })}
          >
            <option value="">All {id === 'state' ? 'states' : id + 's'}</option>
            {options(id).map((value) => (
              <option value={value} key={value}>
                {value[0].toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        ))}
      </div>
      {!visible.length ? (
        <div className="empty">
          No matching computers.
          <button
            className="btn"
            onClick={() => {
              change(blank)
              search('')
            }}
          >
            Clear filters
          </button>
        </div>
      ) : grid ? (
        <div className="ro-pc-machines" data-mode="Grid">
          {visible.map(({ person, pc }) => (
            <DesktopCard
              key={person.id}
              org={org}
              pc={pc}
              person={person}
              grid
              focus={(take) => focus(pc.id, take)}
            />
          ))}
        </div>
      ) : (
        <div role="table" aria-label="Employee computers" className="wf-list">
          <div role="row" className="wf-row wf-head">
            {[
              'Employee · Computer',
              'Status · Profile',
              'CPU · Memory',
              'Storage',
              'Activity · Last active',
              'Actions',
            ].map((name) => (
              <div key={name} role="columnheader">
                {name}
              </div>
            ))}
          </div>
          {visible.map((record) => (
            <Row
              key={record.person.id}
              org={org}
              record={record}
              focus={focus}
              refresh={refresh}
              config={(tab) => select({ id: record.person.id, tab })}
            />
          ))}
        </div>
      )}
    </div>
  )
}
