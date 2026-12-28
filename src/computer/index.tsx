import { live } from '../runtime/client'
import { LiveCard } from './Live'
import { DesktopCard } from './Desktop'
import { DesktopAccess } from './DesktopSettings'
import { canAttach } from '../resources/decisions'
import { useState } from 'react'
import { ExternalLink, LayoutGrid, List, Monitor, MoreHorizontal, Pause, Play, Plus } from 'lucide-react'
import type { Computer, Org } from '../model'
import { edit, detach, useOrg, useApp } from '../store'
import { Avatar, PageView, Menu, IconButton } from '../ui'
import { ComputerPanel, ComputerSettings, pauseSession, sessionItems, start } from './Panel'
import { activityFor, available, browserFor, currentFile, demoProvider } from './provider'
import { resolveAddress } from './history'

export { ComputerPanel }

// Thumbnails reuse record text without mounting the full DOM, timers or editors.
function Thumbnail({ pc, org }: { pc: Computer; org: Org }) {
  const state = browserFor(org, pc)
  const current = state.tabs[state.active]
  const { app } = resolveAddress(current.entries[current.index])
  const file = org.files.find((f) => f.id === pc.session?.sheetId && canAttach(f, org)) || currentFile(org, pc)
  const rows = file?.sheets?.[String(pc.session?.tab || '')] || Object.values(file?.sheets || {})[0]
  const text =
    app === 'mail'
      ? file?.sheets?.['Outreach Drafts']?.[1]?.join('\n')
      : file?.text || String(pc.session?.document || '')
  if (!available(pc))
    return (
      <div className="ro-mini ro-minioff">
        <Monitor />
        {pc.status}
      </div>
    )
  return (
    <div className="ro-mini" aria-hidden>
      <div className="ro-mini-bar">{current.entries[current.index]}</div>
      {app === 'sheet' && rows ? (
        <div className="ro-mini-sheet">
          {rows.slice(0, 14).map((data, index) => (
            <div key={index}>
              {data.slice(0, 6).map((cell, i) => (
                <span key={i}>{cell}</span>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="ro-mini-text">
          <strong>{app === 'mail' ? 'Drafts' : app === 'notes' ? file?.name || 'Notes' : org.name}</strong>
          {text || activityFor(org, pc)}
        </div>
      )}
    </div>
  )
}

const modes = [
  ['Grid', LayoutGrid],
  ['List', List],
  ['Focused', Monitor],
] as const

export function Computers() {
  const org = useOrg()
  const hermes = live(org)
  const settings = useApp((s) => s.ws.environment)
  const [mode, view] = useState<'Grid' | 'List' | 'Focused'>('Grid')
  const [desktop, setDesktop] = useState(org.settings.employeeDesktop === true)
  const [take, setTake] = useState('')
  const [config, setConfig] = useState<Computer | 'new'>()
  const [query, setQuery] = useState('')
  const visible = org.computers.filter((c) => {
    const name = org.employees.find((e) => e.id === c.employeeId)?.name || ''
    if (hermes && !org.employees.some((e) => e.id === c.employeeId && !e.archived)) return false
    return [name, c.name, hermes ? (desktop ? 'Linux desktop' : 'Chromium') : activityFor(org, c)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  })
  function focus(id: string, control = false) {
    setTake(control ? id : '')
    edit((o) => {
      o.computerId = id
    })
    view('Focused')
  }
  const actions = (
    <div className="row">
      {hermes && (
        <select
          aria-label="Computer environment"
          className="ro-environment"
          value={desktop ? 'desktop' : 'browser'}
          onChange={(e) => {
            setDesktop(e.target.value === 'desktop')
            setTake('')
          }}
        >
          <option value="desktop">Linux desktops</option>
          <option value="browser">Managed browsers</option>
        </select>
      )}
      <div className="ro-pc-modes">
        {modes.map(([name, Icon]) => (
          <IconButton
            key={name}
            label={name}
            aria-pressed={name === mode}
            onClick={() => {
              setTake('')
              view(name)
            }}
          >
            <Icon />
          </IconButton>
        ))}
      </div>
      {!hermes && (
        <button className="btn" onClick={() => setConfig('new')}>
          <Plus />
          Create computer
        </button>
      )}
    </div>
  )
  const configDialog = config && (
    <ComputerSettings
      pc={config === 'new' ? undefined : config}
      onClose={() => setConfig(undefined)}
      onSave={config === 'new' ? focus : undefined}
    />
  )
  if (mode === 'Focused')
    return (
      <div className="ro-pc-focused">
        <div className="row">
          <h2>Computers</h2>
          {actions}
        </div>
        <ComputerPanel
          focused
          browser={!desktop}
          autoTake={!!take && take === org.computerId}
          id={org.computerId || org.computers[0]?.id || ''}
          onSelect={focus}
        />
        {configDialog}
      </div>
    )

  return (
    <PageView title="Computers" actions={actions}>
      {hermes && <DesktopAccess org={org} enabled={() => setDesktop(true)} />}
      {org.computers.length ? (
        <input
          className="ro-pc-search"
          type="search"
          placeholder="Search computers or employees"
          aria-label="Search computers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      ) : null}
      {hermes && !visible.length && !query && (
        <div className="empty">
          <Monitor />
          Appoint an employee to access a computer.
        </div>
      )}
      {!visible.length && (!hermes || query) && (
        <div className="empty">
          <Monitor />
          {query ? 'No matching computers.' : 'No computer assigned.'}
          <button className="btn" onClick={() => (query ? setQuery('') : setConfig('new'))}>
            {query ? 'Clear search' : 'Assign computer'}
          </button>
        </div>
      )}
      <div className="ro-pc-machines" data-mode={mode}>
        {visible.map((pc) => {
          const employee = org.employees.find((e) => e.id === pc.employeeId && !e.archived)
          if (hermes && desktop && employee)
            return (
              <DesktopCard
                key={JSON.stringify([org.id, employee.id])}
                org={org}
                pc={pc}
                person={employee}
                grid={mode === 'Grid'}
                focus={(control) => focus(pc.id, control)}
              />
            )
          if (hermes)
            return employee ? (
              <LiveCard
                key={JSON.stringify([org.id, employee.id])}
                org={org}
                pc={pc}
                person={employee}
                grid={mode === 'Grid'}
                focus={() => focus(pc.id)}
              />
            ) : null
          const state = demoProvider.status(org, pc)
          const paused = state === 'Paused'
          const label = available(pc) ? (paused ? 'Resume' : 'Pause') : 'Start'
          const minutes = pc.started ? Math.max(0, Math.floor((Date.now() - pc.started) / 60000)) : 0
          return (
            <article key={pc.id}>
              <header>
                <button className="ro-pc-person" onClick={() => focus(pc.id)}>
                  {employee ? <Avatar person={employee} size={30} status={state} /> : <Monitor />}
                  <span>
                    <strong>{employee?.name || 'Unassigned'}</strong>
                    <small>{pc.name}</small>
                  </span>
                </button>
                <Menu
                  trigger={
                    <button className="ro-icon" aria-label={'Manage ' + pc.name} title="Computer actions">
                      <MoreHorizontal />
                    </button>
                  }
                  items={[
                    { label: 'Open in focused view', icon: Monitor, onSelect: () => focus(pc.id) },
                    { label: 'Open separately', icon: ExternalLink, onSelect: () => detach(pc.id) },
                    ...sessionItems(pc, () => setConfig(pc)),
                  ]}
                />
              </header>
              {mode === 'Grid' ? (
                <button className="ro-preview" onClick={() => focus(pc.id)} aria-label={'View ' + pc.name}>
                  <Thumbnail pc={pc} org={org} />
                </button>
              ) : (
                <div className="ro-pc-context">
                  <span className="truncate">{activityFor(org, pc)}</span>
                  <small>
                    Demo · {pc.config?.storage || settings.storage || 8} GB · {Math.floor(minutes / 60)}h{' '}
                    {minutes % 60}m
                  </small>
                </div>
              )}
              <footer>
                <span className="truncate">
                  {mode === 'Grid' && 'Demo · '}
                  {state}
                </span>
                <IconButton
                  label={label + ' ' + pc.name}
                  disabled={!!pc.controlled || org.paused}
                  onClick={() => (available(pc) ? pauseSession(pc) : start(pc))}
                >
                  {label === 'Pause' ? <Pause /> : <Play />}
                </IconButton>
              </footer>
            </article>
          )
        })}
      </div>
      {configDialog}
    </PageView>
  )
}
