import { closeComputerPanel, usePanelReturn } from './closePanel'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ExternalLink,
  Globe2,
  Maximize,
  Minimize,
  Monitor,
  MousePointer2,
  Pause,
  Play,
  Power,
  X,
} from 'lucide-react'
import type { BrowserState, ViewerAction } from '../../electron/runtime/browserContract'
import type { Computer, Employee, Org } from '../model'
import { runtimeCall, sendLive } from '../runtime/client'
import { confirmAction, detach, toast } from '../store'
import { Avatar, IconButton, Menu } from '../ui'
import './live.css'

const idle: BrowserState = { state: 'Offline', mine: false }
const describe = (error: unknown) => (error instanceof Error ? error.message : 'Browser service unavailable.')
const isRunning = (s: BrowserState) => !['Offline', 'Disconnected', 'Starting'].includes(s.state)

function useBrowser(orgId: string, employeeId: string, thumbnail = false, statusOnly = false) {
  // The daemon verifies employee access separately from a mounted viewer's lease.
  const [viewer] = useState(() => crypto.randomUUID())
  const [state, setState] = useState<BrowserState>(idle)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState('')
  const [image, setImage] = useState('')
  const area = useRef<HTMLDivElement>(null)
  const last = useRef(0)
  const mutation = useRef(0)
  const wake = useRef(() => {})
  const controlled = useRef(false)
  const call = useCallback(
    (command: ViewerAction) => runtimeCall<BrowserState>('browser', { ...command, orgId, employeeId, viewer }),
    [orgId, employeeId, viewer],
  )

  const apply = useCallback((next: BrowserState) => {
    const { frame, ...status } = next
    controlled.current = next.mine
    if (frame && next.version) {
      last.current = next.version
      setImage('data:image/jpeg;base64,' + frame)
    } else if (!isRunning(status)) {
      last.current = 0
      setImage('')
    }
    setState((old) =>
      old.state === status.state &&
      old.mine === status.mine &&
      old.origin === status.origin &&
      old.notice === status.notice &&
      old.started === status.started
        ? old
        : status,
    )
  }, [])

  useEffect(() => {
    let disposed = false,
      visible = true,
      inFlight = false,
      timer: number
    const watch = (ms: number) => {
      clearTimeout(timer)
      if (!disposed && visible && document.visibilityState === 'visible') timer = window.setTimeout(poll, ms)
    }
    async function poll() {
      if (disposed || inFlight || !visible || document.hidden) return
      inFlight = true
      let interval = 1800
      const current = mutation.current
      try {
        const next = await call(
          statusOnly ? { action: 'status' } : { action: 'frame', version: last.current, thumbnail },
        )
        if (disposed || current !== mutation.current) return
        apply(next)
        if (isRunning(next)) interval = thumbnail ? 1750 : next.mine ? 75 : 240
      } catch (error) {
        if (!disposed && current === mutation.current) {
          apply({ state: 'Disconnected', mine: false, notice: describe(error) })
          interval = 3000
        }
      } finally {
        inFlight = false
        watch(interval)
      }
    }
    const visibility = () => watch(0)
    const observer = new IntersectionObserver((entries) => {
      visible = !!entries[0]?.isIntersecting
      visibility()
    })
    if (thumbnail && area.current) observer.observe(area.current)
    document.addEventListener('visibilitychange', visibility)
    wake.current = visibility
    watch(0)
    return () => {
      disposed = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      clearTimeout(timer)
      if (controlled.current && !thumbnail) void call({ action: 'abandon' }).catch(() => {})
    }
  }, [call, apply, thumbnail, statusOnly])

  const command = useCallback(
    async (cmd: ViewerAction) => {
      const silent = cmd.action === 'input'
      const n = ++mutation.current
      if (!silent) {
        setBusy(cmd.action)
        setIssue('')
      }
      try {
        const next = await call(cmd)
        if (n === mutation.current) {
          apply(next)
          setIssue('')
        }
        return true
      } catch (error) {
        setIssue(describe(error))
        return false
      } finally {
        if (!silent) setBusy('')
        if (cmd.action !== 'input' || cmd.event.kind !== 'move') wake.current()
      }
    },
    [call, apply],
  )
  return { state, image, issue, busy, command, area }
}

type BrowserHook = ReturnType<typeof useBrowser>
type EventData = Extract<ViewerAction, { action: 'input' }>['event']
const special = [
  'Tab',
  'Enter',
  'Escape',
  'ArrowDown',
  'ArrowRight',
  'ArrowLeft',
  'ArrowUp',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Backspace',
  'Delete',
] as const
function inputFor(e: KeyboardEvent): EventData | undefined {
  if (e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return
  const key = special.find((k) => k === e.key)
  if (key) return { kind: 'key', key, shift: e.shiftKey }
  if ([...e.key].length === 1) return { kind: 'text', text: e.key }
}
function point(e: MouseEvent<HTMLImageElement>) {
  const box = e.currentTarget.getBoundingClientRect()
  return {
    x: Math.min(1023, Math.max(0, Math.floor(((e.clientX - box.left) * 1024) / box.width))),
    y: Math.min(767, Math.max(0, Math.floor(((e.clientY - box.top) * 768) / box.height))),
  }
}

function LiveView({ browser, actual, blocked }: { browser: BrowserHook; actual: boolean; blocked: string }) {
  const { state, issue, image, busy, command } = browser
  const [address, setAddress] = useState<string>()
  const [headed, setHeaded] = useState(false)
  const moved = useRef(0)
  const target = useRef<HTMLImageElement>(null)
  const control = state.mine && !busy
  useEffect(() => {
    if (!state.mine) setAddress(undefined)
  }, [state.mine])
  if (!isRunning(state)) {
    const starting = busy === 'start' || state.state === 'Starting'
    return (
      <div className="ro-live-idle">
        <Globe2 size={26} />
        <h3>
          {starting
            ? 'Starting Chromium…'
            : state.state === 'Disconnected'
              ? 'Browser disconnected'
              : 'Private browser'}
        </h3>
        <p>
          {issue ||
            state.notice ||
            blocked ||
            'Open a separate Chromium profile for this employee. Site data stays on this device between sessions.'}
        </p>
        {!starting && (
          <>
            <button
              className="primary"
              disabled={!!blocked || !!busy}
              onClick={() => command({ action: 'start', headed })}
            >
              {state.state === 'Disconnected' ? 'Reconnect' : 'Start browser'}
            </button>
            <label className="row muted">
              <input type="checkbox" checked={headed} onChange={(e) => setHeaded(e.target.checked)} />
              Also open a Chrome window
            </label>
            {headed && (
              <small>Separate windows are owner-only. Stop this session before requesting an employee read.</small>
            )}
          </>
        )}
      </div>
    )
  }
  return (
    <div className="ro-virtual-site">
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!control || !address?.trim()) return
          const url = /^https?:\/\//i.test(address) ? address.trim() : 'https://' + address.trim()
          if (await command({ action: 'navigate', url })) {
            setAddress(undefined)
            target.current?.focus()
          }
        }}
      >
        <Globe2 />
        <input
          aria-label="Browser address"
          autoComplete="off"
          spellCheck={false}
          disabled={!control}
          placeholder={control ? 'Enter an HTTPS address' : 'Private browser'}
          value={address ?? state.origin ?? ''}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setAddress(e.target.value)}
        />
        {control && (
          <button aria-label="Open address" disabled={!address?.trim()}>
            <ArrowRight />
          </button>
        )}
      </form>
      <div className="ro-stream" data-actual={actual}>
        {image ? (
          <img
            ref={target}
            draggable={false}
            alt="Chromium browser stream"
            width={1024}
            height={768}
            src={image}
            tabIndex={control ? 0 : -1}
            data-mine={control}
            onClick={(e) => {
              if (control) {
                e.currentTarget.focus()
                void command({ action: 'input', event: { kind: 'click', ...point(e) } })
              }
            }}
            onMouseMove={(e) => {
              if (control && Date.now() - moved.current > 95) {
                moved.current = Date.now()
                void command({ action: 'input', event: { kind: 'move', ...point(e) } })
              }
            }}
            onWheel={(e) => {
              if (control && !actual)
                void command({
                  action: 'input',
                  event: { kind: 'scroll', ...point(e), delta: Math.max(-3000, Math.min(3000, e.deltaY)) },
                })
            }}
            onKeyDown={(e) => {
              if (!control) return
              if (e.key === 'Tab' && e.shiftKey) return
              const event = inputFor(e)
              if (event) {
                e.preventDefault()
                e.stopPropagation()
                void command({ action: 'input', event })
              }
            }}
          />
        ) : (
          <span>Connecting to browser…</span>
        )}
      </div>
      {(issue || state.notice) && <div role="alert">{issue || state.notice}</div>}
    </div>
  )
}

function DirectInstruction({ org, person }: { org: Org; person: Employee }) {
  const [value, set] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <form
      className="ro-instruction"
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending || !value.trim()) return
        setPending(true)
        try {
          await sendLive(org.id, person.id, '', value.trim())
          set('')
          toast('Instruction queued for ' + person.name + '.')
        } catch (error) {
          toast(describe(error))
        } finally {
          setPending(false)
        }
      }}
    >
      <input
        aria-label={'Give ' + person.name + ' an instruction'}
        placeholder={'Give ' + person.name.split(' ')[0] + ' an instruction…'}
        disabled={pending}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      <button aria-label="Send instruction" disabled={pending || !value.trim() || org.paused || person.paused}>
        <ArrowUp />
      </button>
    </form>
  )
}

export type Props = {
  org: Org
  pc: Computer
  person: Employee
  fullscreen: boolean
  setFullscreen: (next: boolean) => void
  close?: () => void
  choose: (id: string) => void
  detached?: boolean
  desktop?: () => void
}
export function LivePanel({
  org,
  pc,
  person,
  fullscreen,
  setFullscreen,
  close,
  choose,
  detached,
  desktop,
}: Props) {
  const browser = useBrowser(org.id, person.id)
  const { state, image, command, busy } = browser
  const [actual, setActual] = useState(false)
  const running = isRunning(state)
  const controlled = state.state === 'Owner controlling'
  const paused = state.state === 'Paused'
  const blocked =
    org.paused || person.paused
      ? 'Resume the organization or employee first.'
      : person.permissions?.browse === false
        ? 'Browser access is disabled for this employee.'
        : ''
  const toggle = () => command({ action: paused ? 'resume' : 'pause' })
  usePanelReturn(!!close, org.id, pc.id, async () => {
    if (busy) return false
    return !state.mine || command({ action: 'release' })
  })
  const text = state.mine
    ? close
      ? 'Closing this panel returns control'
      : "You're controlling this computer."
    : controlled
      ? 'Controlled in another window'
      : state.state === 'Reading'
        ? 'Reading the approved page…'
        : state.state
  const canPause = running && !controlled && !busy && !blocked
  const panel = (
    <section
      className="ro-pc"
      data-computer-full={fullscreen || undefined}
      data-computer-control={state.mine || undefined}
      aria-label="Managed Chromium"
    >
      <header className="ro-pc-head">
        <Menu
          trigger={
            <button className="ro-pc-person" aria-label="Switch computer">
              <Avatar person={person} size={38} />
              <span>
                <strong>{person.name}</strong>
                <small>{person.role}</small>
              </span>
              <ChevronDown />
            </button>
          }
          items={org.computers.flatMap((c) => {
            const agent = org.employees.find((e) => e.id === c.employeeId && !e.archived)
            return agent ? [{ label: agent.name, onSelect: () => choose(c.id) }] : []
          })}
        />
        <span className="ro-pc-demo">
          <span className="ro-dot" data-state={running && image ? 'Working' : 'Offline'} />
          {running && image ? 'Live' : running ? 'Connecting' : 'Offline'}
        </span>
        {desktop && (
          <IconButton label="Open Linux desktop" disabled={state.mine} onClick={desktop}>
            <Monitor />
          </IconButton>
        )}
        <IconButton
          label={paused ? 'Resume automation' : 'Pause automation'}
          disabled={!canPause}
          onClick={toggle}
        >
          {paused ? <Play /> : <Pause />}
        </IconButton>
        <IconButton
          label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          onClick={() => setFullscreen(!fullscreen)}
        >
          {fullscreen ? <Minimize /> : <Maximize />}
        </IconButton>
        {close && !fullscreen && (
          <IconButton label="Close computer" disabled={!!busy} onClick={closeComputerPanel}>
            <X />
          </IconButton>
        )}
      </header>
      <Menu
        trigger={
          <button className="ro-pc-id" title="Display and session settings">
            <Monitor />
            <span className="truncate">Chromium · Private profile</span>
            <ChevronDown />
          </button>
        }
        items={[
          { label: actual ? 'Fit to window' : 'Actual size', icon: Monitor, onSelect: () => setActual(!actual) },
          {
            label: 'Stop browser',
            icon: Power,
            disabled: !running,
            danger: true,
            onSelect: () =>
              confirmAction(
                'Stop browser?',
                'The page will close. Unsaved changes may be lost. Site data stays in this employee’s profile.',
                () => void command({ action: 'stop' }),
              ),
          },
        ]}
      />
      <div ref={browser.area} className="ro-live-window">
        <LiveView browser={browser} actual={actual} blocked={blocked} />
      </div>
      <div className="ro-pc-toolbar">
        <span className="ro-pc-state truncate" title={text}>
          {text}
        </span>
        <button
          className="ro-control"
          disabled={!running || !!busy || ((!!blocked || controlled) && !state.mine)}
          aria-pressed={state.mine}
          onClick={() => command({ action: state.mine ? 'release' : 'take' })}
        >
          <MousePointer2 />
          {state.mine ? 'Return control' : 'Take control'}
        </button>
        <button
          disabled={!canPause}
          title={paused ? 'Resume' : 'Pause'}
          aria-label={paused ? 'Resume' : 'Pause'}
          onClick={toggle}
        >
          {paused ? <Play /> : <Pause />}
          <span>{paused ? 'Resume' : 'Pause'}</span>
        </button>
        {!detached && (
          <IconButton label="Open separately" onClick={() => detach(pc.id)}>
            <ExternalLink />
          </IconButton>
        )}
      </div>
      <DirectInstruction org={org} person={person} />
    </section>
  )
  return fullscreen ? createPortal(panel, document.body) : panel
}

export function LiveCard({
  org,
  person,
  pc,
  grid,
  focus,
}: {
  org: Org
  person: Employee
  pc: Computer
  grid: boolean
  focus: () => void
}) {
  const { state, image, area } = useBrowser(org.id, person.id, true, !grid)
  const text = state.notice || state.origin || state.state
  return (
    <article>
      <header>
        <button className="ro-pc-person" onClick={focus}>
          <Avatar person={person} size={30} status={isRunning(state) ? 'Working' : 'Offline'} />
          <span>
            <strong>{person.name}</strong>
            <small>Chromium · Private profile</small>
          </span>
        </button>
        <IconButton label={'Open ' + person.name + ' separately'} onClick={() => detach(pc.id)}>
          <ExternalLink />
        </IconButton>
      </header>
      <div ref={area} className="ro-pc-context">
        {grid ? (
          <button className="ro-preview" aria-label={'View ' + person.name + '’s browser'} onClick={focus}>
            {image ? (
              <img className="ro-mini" alt="Chromium stream" src={image} />
            ) : (
              <div className="ro-mini ro-minioff">
                <Monitor />
                {state.state}
              </div>
            )}
          </button>
        ) : (
          <span className="truncate" title={text}>
            {text}
          </span>
        )}
      </div>
      <footer>
        <span className="truncate">
          {image && grid ? 'Live · ' : ''}
          {state.state}
        </span>
        <button onClick={focus}>Open browser</button>
      </footer>
    </article>
  )
}
