import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUp,
  ChevronDown,
  ExternalLink,
  Maximize,
  Minimize,
  Monitor,
  MousePointer2,
  Pause,
  Play,
  Power,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react'
import { type Computer, type Employee, type Org, log, uid } from '../model'
import { edit, useApp, useOrg, confirmAction, detach, pauseEmployee, toast } from '../store'
import { Avatar, Dialog, IconButton, Menu, type MenuItem } from '../ui'
import { services } from '../services'
import { Browser } from './Browser'
import { live, useComputerVisit } from '../runtime/client'
import { LivePanel } from './Live'
import { DesktopPanel } from './Desktop'

import { activityFor, available, opening } from './provider'
import './computer.css'

export function sessionCommand(id: string, command: (org: Org, pc: Computer) => void) {
  edit((o) => {
    const target = o.computers.find((c) => c.id === id)
    if (target) command(o, target)
  })
}

export function start(pc: Computer) {
  sessionCommand(pc.id, services.computer.start)
  // Resolve simulated startup even if its viewer has closed during the transition.
  queueMicrotask(() =>
    sessionCommand(pc.id, (o, target) => {
      if (!opening.includes(target.status)) return
      target.status = o.employees.find((e) => e.id === target.employeeId)?.status ?? 'Idle'
    }),
  )
}

export function pauseSession(pc: Computer) {
  if (pc.employeeId) return pauseEmployee(pc.employeeId)
  sessionCommand(pc.id, (o, target) => {
    target.status = target.status === 'Paused' ? 'Idle' : 'Paused'
    log(
      o,
      target.status === 'Paused' ? 'Computer paused' : 'Computer resumed',
      'Computer',
      target.employeeId,
      target.id,
    )
  })
}

export function sessionItems(pc: Computer, configure: () => void): MenuItem[] {
  return [
    {
      label: pc.config?.actual ? 'Fit to window' : 'Actual size',
      icon: Monitor,
      onSelect: () => {
        sessionCommand(pc.id, (_o, target) => {
          target.config = { ...target.config, actual: !target.config?.actual }
        })
      },
    },
    { label: 'Configure computer', icon: Settings2, onSelect: configure },
    { label: available(pc) ? 'Restart' : 'Start', icon: RotateCw, onSelect: () => start(pc) },
    'separator',
    {
      label: 'Terminate session',
      icon: Power,
      disabled: pc.status === 'Terminated',
      danger: true,
      onSelect: () => {
        confirmAction(
          'Terminate ' + pc.name + '?',
          'This stops the simulated desktop and releases owner control. Files and saved drafts stay in the workspace.',
          () => {
            sessionCommand(pc.id, services.computer.terminate)
            toast('Computer session terminated.')
          },
        )
      },
    },
  ]
}

function Instruction({ person, pc }: { person: Employee; pc: Computer }) {
  const [instruction, set] = useState('')
  const first = person.name.split(' ')[0]
  return (
    <form
      className="ro-instruction"
      onSubmit={(e) => {
        e.preventDefault()
        const text = instruction.trim()
        if (!text) return
        let reply = ''
        sessionCommand(pc.id, (o, target) => {
          if (!available(target) || person.id !== target.employeeId) return
          let thread = o.conversations.find(
            (c) =>
              c.members.length === 1 &&
              c.members.includes(person.id) &&
              !c.archived &&
              !c.relationId &&
              !c.sourceId,
          )
          if (!thread) {
            thread = { id: uid(), members: [person.id], messages: [] }
            o.conversations.push(thread)
          }
          services.work.send(o, thread.id, text)
          reply = thread.messages.at(-1)?.text || ''
        })
        set('')
        toast(
          first +
            ' · ' +
            (reply.length > 115 ? reply.slice(0, 112) + '…' : reply || 'Instruction added to the conversation.'),
        )
      }}
    >
      <input
        placeholder={'Give ' + first + ' an instruction…'}
        aria-label={'Give ' + first + ' an instruction'}
        value={instruction}
        onChange={(e) => set(e.target.value)}
      />
      <button title="Send instruction" aria-label="Send instruction" disabled={!instruction.trim()}>
        <ArrowUp />
      </button>
    </form>
  )
}

type PanelProps = {
  id: string
  browser?: boolean
  autoTake?: boolean
  detached?: boolean
  focused?: boolean
  onSelect?: (id: string) => void
}

export function ComputerPanel({ id, detached, focused, onSelect, browser, autoTake }: PanelProps) {
  const org = useOrg()
  const [choice, setChoice] = useState<{ id: string; browser: boolean }>()
  const [fullscreen, setFullscreen] = useState(false)
  const [configure, setConfigure] = useState(false)
  const [selected, setSelected] = useState('')
  const pc = org.computers.find((c) => c.id === ((detached && selected) || id))
  const person = org.employees.find((e) => e.id === pc?.employeeId && !e.archived)
  const visit = useComputerVisit(org.id, person?.id)
  useEffect(() => {
    if (visit && !detached && !focused) setChoice(undefined)
  }, [visit, detached, focused])
  const [showDetails, setShowDetails] = useState(false)
  const simulationStopped = useApp((s) => !!s.ws.prefs.stopSimulation)
  const defaultAgent = org.employees.find((e) => e.id === org.lastEmployeeId && !e.archived)
  const settings = useApp((s) => s.ws.environment)

  useEffect(() => {
    if (!fullscreen) return
    const root = document.getElementById('root')
    if (root) root.inert = true
    function dismiss(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !(e.target as HTMLElement)?.closest?.('[data-computer-control] img') &&
        !document.querySelector('.ro-dialog,.ro-menu,.ro-sheet-row input:focus')
      ) {
        e.stopPropagation()
        setFullscreen(false)
      }
    }
    document.addEventListener('keydown', dismiss, true)
    return () => {
      if (root) root.inert = false
      document.removeEventListener('keydown', dismiss, true)
    }
  }, [fullscreen])

  function choose(next: string) {
    if (onSelect) onSelect(next)
    else if (detached) setSelected(next)
    else
      edit((o) => {
        o.computerId = next
      })
  }
  const close = () =>
    edit((o) => {
      o.panel = false
    })
  if (live(org)) {
    if (pc && person) {
      const props = {
        org,
        pc,
        person,
        fullscreen,
        setFullscreen,
        choose,
        close: !focused && !detached ? close : undefined,
        detached,
      }
      const key = JSON.stringify([org.id, person.id])
      const useBrowser = choice?.id === pc.id ? choice.browser : (browser ?? org.settings.employeeDesktop !== true)
      return useBrowser ? (
        <LivePanel key={key} {...props} desktop={() => setChoice({ id: pc.id, browser: false })} />
      ) : (
        <DesktopPanel
          key={key}
          {...props}
          autoTake={autoTake && pc.id === id && !choice}
          browser={() => setChoice({ id: pc.id, browser: true })}
        />
      )
    }
    const surface = (
      <div className="ro-pc">
        {!focused && !detached && (
          <IconButton label="Close computer" onClick={close}>
            <X />
          </IconButton>
        )}
        <div className="empty">
          <Monitor />
          No computer available. Select an active employee.
        </div>
      </div>
    )
    return surface
  }
  if (!pc)
    return (
      <div className="ro-pc">
        {!focused && !detached && (
          <IconButton label="Close computer" onClick={close}>
            <X />
          </IconButton>
        )}
        <div className="empty">
          <Monitor />
          No computer assigned.
          <button className="btn" onClick={() => setConfigure(true)}>
            Assign computer
          </button>
        </div>
        {configure && (
          <ComputerSettings
            initialEmployee={defaultAgent?.id}
            onSave={choose}
            onClose={() => setConfigure(false)}
          />
        )}
      </div>
    )

  const stopped = simulationStopped && available(pc) && !pc.controlled
  const state = stopped ? 'Paused' : services.computer.status(org, pc)
  const paused = state === 'Paused' || !!person?.paused
  const text = stopped ? 'Simulation paused in Settings' : activityFor(org, pc)
  const running = available(pc)
  const pauseLabel = paused ? 'Resume' : 'Pause'
  const disabled = stopped || org.paused || !running || !!pc.controlled
  const panel = (
    <section
      className="ro-pc"
      aria-label="Simulated desktop"
      data-computer-full={fullscreen || undefined}
      data-computer-control={pc.controlled || undefined}
    >
      <header className="ro-pc-head">
        <Menu
          trigger={
            <button className="ro-pc-person" aria-label="Switch computer">
              {person ? <Avatar person={person} size={38} /> : <Monitor />}
              <span>
                <strong>{person?.name || pc.name}</strong>
                <small>{person?.role || 'Unassigned'}</small>
              </span>
              <ChevronDown />
            </button>
          }
          items={org.computers.map((c) => ({
            label: (org.employees.find((e) => e.id === c.employeeId)?.name || 'Unassigned') + ' · ' + c.name,
            onSelect: () => choose(c.id),
          }))}
        />
        <span className="ro-pc-demo" title="Simulated computer · No external connection">
          <span className="ro-dot" data-state={state} />
          Demo
        </span>
        <IconButton disabled={disabled} label={pauseLabel + ' computer'} onClick={() => pauseSession(pc)}>
          {paused ? <Play /> : <Pause />}
        </IconButton>
        <IconButton
          label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          onClick={() => setFullscreen(!fullscreen)}
        >
          {fullscreen ? <Minimize /> : <Maximize />}
        </IconButton>
        {!fullscreen && !focused && !detached && (
          <IconButton label="Close computer" onClick={close}>
            <X />
          </IconButton>
        )}
      </header>
      <Menu
        trigger={
          <button className="ro-pc-id" title="Display and session settings">
            <Monitor />
            <span className="truncate">
              {pc.name} · {pc.config?.access === 'Shared' ? 'Shared' : 'Private'} workspace
            </span>
            <ChevronDown />
          </button>
        }
        items={sessionItems(pc, () => setConfigure(true))}
      />
      {running ? (
        <Browser key={pc.id} pc={pc} org={org} />
      ) : (
        <div className="empty ro-pc-unavailable">
          <Monitor />
          <h3>{pc.status}</h3>
          <p>
            {pc.status === 'Terminated'
              ? 'Start another session to continue.'
              : opening.includes(pc.status)
                ? 'Opening the simulated desktop…'
                : 'The session is unavailable. Your workspace files are saved.'}
          </p>
          <button className="btn" onClick={() => start(pc)}>
            {pc.status === 'Terminated' ? 'Start' : 'Reconnect'}
          </button>
        </div>
      )}
      <div className="ro-pc-toolbar">
        <button className="ro-pc-state" title={text} onClick={() => setShowDetails(true)}>
          <span className="ro-dot" data-state={state} />
          <span className="truncate">{text}</span>
        </button>
        <button
          type="button"
          className="ro-control"
          aria-pressed={!!pc.controlled}
          disabled={!running}
          onClick={() => {
            sessionCommand(pc.id, (o, target) => services.computer.setControl(o, target, !target.controlled))
          }}
        >
          <MousePointer2 />
          {pc.controlled ? 'Return control' : 'Take control'}
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-label={pauseLabel}
          title={pauseLabel}
          onClick={() => pauseSession(pc)}
        >
          {paused ? <Play /> : <Pause />}
          <span>{pauseLabel}</span>
        </button>
        {!detached && (
          <IconButton label="Open separately" onClick={() => detach(pc.id)}>
            <ExternalLink />
          </IconButton>
        )}
      </div>
      {running && person && <Instruction key={pc.id + person.id} pc={pc} person={person} />}
      {running && !person && (
        <button className="btn" onClick={() => setConfigure(true)}>
          Assign employee
        </button>
      )}
      {showDetails && (
        <Dialog title={pc.name} onClose={() => setShowDetails(false)}>
          <div className="stack">
            <strong>{state}</strong>
            <p>{text}</p>
            <span className="muted">
              Demo environment · {pc.config?.resolution || settings.resolution || '1440 × 900'} ·{' '}
              {pc.config?.storage || settings.storage || 8} GB simulated
            </span>
            <p className="muted">
              Take control to edit. Computer interaction pauses until you return control to the employee.
            </p>
            <button
              className="btn"
              onClick={() => {
                setShowDetails(false)
                setConfigure(true)
              }}
            >
              Configure computer
            </button>
          </div>
        </Dialog>
      )}
      {configure && <ComputerSettings pc={pc} onClose={() => setConfigure(false)} />}
    </section>
  )
  return fullscreen ? createPortal(panel, document.body) : panel
}

type ConfigProps = { pc?: Computer; onClose: () => void; onSave?: (id: string) => void; initialEmployee?: string }
export function ComputerSettings({ pc, onClose, onSave, initialEmployee }: ConfigProps) {
  const org = useOrg()
  const settings = useApp((s) => s.ws.environment)
  const [name, setName] = useState(pc?.name ?? 'Work-' + String(org.computers.length + 1).padStart(2, '0'))
  const employees = org.employees.filter(
    (e) => !e.archived && !org.computers.some((c) => c.id !== pc?.id && c.employeeId === e.id),
  )
  const [person, setPerson] = useState(
    pc?.employeeId ?? employees.find((e) => e.id === initialEmployee)?.id ?? employees[0]?.id ?? '',
  )
  const [resolution, setResolution] = useState(
    String(pc?.config?.resolution || settings.resolution || '1440 × 900'),
  )
  const [storage, setStorage] = useState(String(pc?.config?.storage || settings.storage || 8))
  const reassigned = pc && person !== (pc.employeeId || '') && !!pc.session
  const duplicate = org.computers.some(
    (c) => c.id !== pc?.id && c.name.toLowerCase() === name.trim().toLowerCase(),
  )
  return (
    <Dialog
      title={pc ? 'Configure computer' : 'Create computer'}
      description="The demo environment uses simulated resources. No infrastructure will be provisioned."
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || duplicate) return
          const id = pc?.id ?? uid()
          edit((o) => {
            let target = o.computers.find((c) => c.id === id)
            if (!target) {
              target = { id, name: name.trim(), status: 'Idle', started: Date.now() }
              o.computers.push(target)
            }
            if (person !== (target.employeeId || '')) {
              const previous = o.employees.find((e) => e.id === target?.employeeId)
              if (previous) previous.profile = { ...previous.profile, computer: 'None' }
              const next = o.employees.find((e) => e.id === person)
              const shared = next?.profile?.sharedComputer === id
              if (next) {
                next.profile = { ...next.profile, computer: 'Dedicated' }
                delete next.profile.sharedComputer
              }
              target.employeeId = next?.id
              target.fileId = undefined
              target.controlled = false
              target.status = next?.status || 'Idle'
              target.activity = undefined
              target.session = {}
              target.config = { access: shared ? 'Shared' : 'Dedicated' }
            }
            target.name = name.trim()
            target.config = { ...target.config, storage: Number(storage), resolution }
            log(o, (pc ? 'Configured ' : 'Created ') + name.trim(), 'Computer', target.employeeId, id)
          })
          onSave?.(id)
          onClose()
          toast(pc ? 'Computer updated.' : 'Computer created.')
        }}
      >
        <div className="stack">
          <label className="field">
            Computer name
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
          </label>
          {duplicate && (
            <span className="danger" role="alert">
              Choose a unique name.
            </span>
          )}
          <label className="field">
            Assigned employee
            <select value={person} onChange={(e) => setPerson(e.target.value)}>
              <option value="">Unassigned</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          {reassigned && (
            <label className="row muted">
              <input type="checkbox" required />
              Clear private browsing history, notes and drafts for reassignment. Workspace files will stay in
              Files.
            </label>
          )}
          {!employees.length && (
            <span className="muted">Only employees without an assigned computer can be selected.</span>
          )}
          <label className="field">
            Screen resolution
            <select value={resolution} onChange={(e) => setResolution(e.target.value)}>
              {['1280 × 800', '1440 × 900', '1920 × 1080', '2560 × 1600'].map((res) => (
                <option key={res}>{res}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Storage (GB)
            <input
              required
              min={1}
              max={1024}
              type="number"
              value={storage}
              onChange={(e) => setStorage(e.target.value)}
            />
          </label>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={duplicate || !name.trim()}>
            {pc ? 'Save changes' : 'Create computer'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
