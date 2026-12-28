import { closeComputerPanel, usePanelReturn } from './closePanel'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Maximize,
  Minimize,
  MousePointer2,
  LockKeyhole,
  Monitor,
  ExternalLink,
  X,
  ChevronDown,
  Power,
  RotateCw,
  Settings2,
  Play,
  Pause,
  ArrowUp,
  Square,
  LayoutGrid,
  Globe2,
  FolderOpen,
  OctagonX,
} from 'lucide-react'
import { Avatar, Menu, IconButton } from '../ui'
import { confirmAction, detach, toast, secondary } from '../store'
import { useLiveJobs, sendLive, controlLive, useComputerVisit, consumeComputerVisit } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { useRemoteHost } from '../onboarding/runtime-types'
import { DrivePicker } from '../resources/DrivePreview'
import { type Employee, type Org } from '../model'
import { type Props } from './Live'
import { RemoteInput, PrivateLogin } from './RemoteInput'
import { useDesktop, type Session, type Quality } from './desktopSession'
import { DesktopSettings, bytes } from './DesktopSettings'
import { Teach } from '../business/automation/Teach'
import './desktop.css'

const apps = {
  browser: 'Firefox',
  files: 'File manager',
  editor: 'Text editor',
  calc: 'Calc',
  writer: 'Writer',
  impress: 'Impress',
  calculator: 'Calculator',
  pdf: 'PDF viewer',
  archive: 'Archive manager',
} as const
function PrivateSignIn({
  orgId,
  employeeId,
  lease,
  taskId,
  origin,
}: {
  orgId: string
  employeeId: string
  lease: string
  taskId: string
  origin: string
}) {
  const [notice, setNotice] = useState('')
  const [checking, setChecking] = useState(true)
  const sent = useRef(false)
  useEffect(() => {
    // Run once per approved sign-in task in the private, local owner view.
    // The encrypted grant and the guest both independently reject replay.
    let mounted = true
    const check = async () => {
      if (!mounted || !window.desktop?.computerVault) {
        if (mounted) setChecking(false)
        return
      }
      try {
        const result = await window.desktop.computerVault({
          action: 'connect',
          orgId,
          employeeId,
          origin,
          lease,
          taskId,
        })
        if (mounted && result.filled)
          setNotice('Vault submitted your login. Verify the account in Firefox before returning control.')
      } catch {
        if (mounted) setNotice('Check Firefox and complete sign-in privately. No automatic retry will be made.')
      } finally {
        if (mounted) setChecking(false)
      }
    }
    queueMicrotask(() => void check())
    return () => {
      mounted = false
    }
  }, [orgId, employeeId, origin, lease, taskId])
  return (
    <form
      className="ro-private-login"
      autoComplete="off"
      onSubmit={async (event) => {
        event.preventDefault()
        if (checking || notice || sent.current) return
        sent.current = true
        const form = event.currentTarget
        const fields = new FormData(form)
        form.reset()
        setNotice('Submitting privately…')
        try {
          const ok = await window.desktop?.privateLogin?.(
            orgId,
            employeeId,
            String(fields.get('password')),
            lease,
            {
              origin,
              taskId,
              username: String(fields.get('username')),
            },
          )
          setNotice(
            ok
              ? 'Submitted. Check the website before returning control.'
              : 'Check the website and finish signing in on the desktop.',
          )
        } catch {
          setNotice('Check the website and finish signing in on the desktop.')
        }
      }}
    >
      <strong>Sign in to {origin}</strong>
      {checking || notice ? (
        <span role="status">{checking ? 'Checking approved Vault access…' : notice}</span>
      ) : (
        <>
          <input
            name="username"
            aria-label="Website username"
            placeholder="Email or username"
            required
            autoComplete="off"
            maxLength={320}
          />
          <input
            name="password"
            aria-label="Website password"
            placeholder="Password"
            required
            type="password"
            autoComplete="new-password"
            maxLength={1024}
          />
          <button className="primary" type="submit">
            Sign in
          </button>
          <small>Sent directly to this website in Firefox. Kept out of chat and model prompts.</small>
        </>
      )}
    </form>
  )
}
function Instruction({ org, person, disabled }: { org: Org; person: Employee; disabled: boolean }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="ro-instruction"
      onSubmit={async (e) => {
        e.preventDefault()
        if (disabled || !text.trim() || busy) return
        setBusy(true)
        try {
          await sendLive(org.id, person.id, '', text.trim(), true)
          setText('')
          toast('Instruction submitted to ' + person.name + '.')
        } catch {
          toast('Could not submit the desktop instruction. Check the service and permissions.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <input
        aria-label={'Give ' + person.name + ' an instruction'}
        maxLength={16000}
        placeholder={'Give ' + person.name.split(' ')[0] + ' an instruction…'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled || busy}
      />
      <button aria-label="Send instruction" disabled={disabled || busy || !text.trim()}>
        <ArrowUp />
      </button>
    </form>
  )
}

function StatusDetails({ session }: { session: Session }) {
  const { status: s, busy, issue } = session
  return (
    <span role="status" aria-label="Computer status" className="ro-pc-demo">
      <span className="ro-dot" data-state={s?.running ? 'Working' : 'Offline'} />
      {busy === 'wake'
        ? 'Starting'
        : busy === 'stop'
          ? 'Stopping'
          : busy === 'restart'
            ? 'Restarting'
            : s?.sleeping && s.state === 'Stopped'
              ? 'Sleeping'
              : s?.state || (issue ? 'Disconnected' : 'Checking…')}
    </span>
  )
}
function Lifecycle({ session, blocked }: { session: Session; blocked: boolean }) {
  const { submit, status, busy } = session
  const disabled = !!busy || (status?.state === 'Owner controlling' && !session.lease)
  if (!status?.running) return null
  return (
    <>
      <IconButton
        label="Restart computer"
        disabled={disabled || blocked || status.private}
        onClick={() =>
          confirmAction(
            'Restart computer?',
            'Save open files first. The desktop will restart from persistent storage.',
            () => void submit({ op: 'restart' }),
          )
        }
      >
        <RotateCw />
      </IconButton>
      <IconButton
        label="Shut down computer"
        disabled={disabled}
        onClick={() =>
          confirmAction(
            'Shut down computer?',
            'Save your work first. Unsaved changes may be lost. The employee’s home folder will be retained.',
            () => void submit({ op: 'stop' }),
          )
        }
      >
        <Power />
      </IconButton>
      <IconButton
        label="Emergency stop computer"
        className="danger"
        disabled={!!busy}
        onClick={() =>
          confirmAction(
            'Stop this computer immediately?',
            'Force stop ends the active session without saving open files. Use it only if a normal shutdown cannot finish.',
            () => void submit({ op: 'forceStop' }),
          )
        }
      >
        <OctagonX />
      </IconButton>
    </>
  )
}
export function DesktopPanel({
  org,
  pc,
  person,
  fullscreen,
  setFullscreen,
  close,
  choose,
  detached,
  browser,
  autoTake,
}: Props & { browser: () => void; autoTake?: boolean }) {
  const session = useDesktop(org.id, person.id, 'full')
  const { status: s, frame, area, submit, busy, lease, issue } = session
  const [actual, setActual] = useState(false)
  const [settings, setSettings] = useState(false)
  const [picking, setPicking] = useState(false)
  const remote = useRemoteHost()
  const started = useRef(false)
  const waiting = !!busy
  const active = !!s?.running
  const headless = s?.plan?.resolved?.desktop === 'none'
  const blocked =
    org.settings.employeeDesktop !== true ||
    person.permissions?.computer === false ||
    !!org.paused ||
    !!person.paused ||
    person.profile?.desktopMode === 'none' ||
    s?.hardware.mode === 'none'
  const controlled = s?.state === 'Owner controlling'
  const visit = useComputerVisit(org.id, person.id)
  const jobs = useLiveJobs(org.id).filter(
    (j) => j.employeeId === person.id && ['running', 'queued', 'waiting', 'blocked'].includes(j.status),
  )
  const login = jobs.find((j) => j.status === 'waiting' && j.desktop?.stage === 'signin')
  const job = login ?? jobs.find((j) => j.status === 'running' && j.desktop) ?? jobs[0]
  const canTake =
    active &&
    !headless &&
    !waiting &&
    !blocked &&
    !controlled &&
    !!s &&
    !['Stopping', 'Restoring', 'Maintenance'].includes(s.state)
  useEffect(() => {
    if (!visit || detached) return
    if (!visit.signIn || controlled || blocked || headless || visit.taskId !== login?.id) {
      consumeComputerVisit(visit)
      return
    }
    if (canTake && consumeComputerVisit(visit)) {
      started.current = true
      void submit({ op: 'take', signInTask: visit.taskId })
    }
  }, [visit, detached, controlled, blocked, headless, login, canTake, submit])
  useEffect(() => {
    if (autoTake && !started.current && canTake) {
      started.current = true
      void submit(login ? { op: 'take', signInTask: login.id } : { op: 'take' })
    }
  }, [autoTake, canTake, submit, login])
  usePanelReturn(!!close, org.id, pc.id, async () => {
    if (busy) return false
    return !lease || !!(await submit({ op: 'return', lease }))
  })
  function transfer() {
    if (!lease) return void submit(login ? { op: 'take', signInTask: login.id } : { op: 'take' })
    const release = () => void submit({ op: 'return', lease })
    if (s?.private)
      confirmAction(
        'Return control and end private input?',
        'Close login and verification screens first. The employee will resume the assignment and may see the active desktop.',
        release,
      )
    else release()
  }
  const paused = !!s?.paused || s?.state === 'Paused'
  const appItems = Object.entries(apps)
    .filter(
      ([app]) =>
        (app !== 'browser' || person.permissions?.browse !== false) &&
        (!s?.actual?.apps?.length || s.actual.apps.includes(app)),
    )
    .map(([app, label]) => ({
      label,
      onSelect: () => void submit({ op: 'app', app, lease }),
    }))
  const description = lease
    ? s?.private
      ? 'Private input · Only you can view this desktop'
      : close
        ? 'You have control · Closing this panel returns control'
        : 'You have control · Shift + Esc leaves keyboard input'
    : controlled
      ? 'Owner controlling in another window'
      : login
        ? 'Waiting for your sign-in'
        : displayText(job?.summary || job?.title || '', 'Computer activity') ||
          (active ? 'Live desktop' : 'Persistent workspace')
  const content = (
    <section
      className="ro-pc ro-desktop"
      data-computer-full={fullscreen || undefined}
      data-computer-control={!!lease || undefined}
      aria-label={'Computer for ' + person.name}
    >
      <header className="ro-pc-head">
        <Menu
          trigger={
            <button className="ro-pc-person" aria-label="Switch computer" disabled={!!lease || waiting}>
              <Avatar person={person} size={36} />
              <span>
                <strong>{person.name}</strong>
                <small>{person.role}</small>
              </span>
              <ChevronDown />
            </button>
          }
          items={org.computers.flatMap((c) => {
            const other = org.employees.find((e) => e.id === c.employeeId && !e.archived)
            return other ? [{ label: other.name, onSelect: () => choose(c.id) }] : []
          })}
        />
        <StatusDetails session={session} />
        <IconButton label="Computer settings" disabled={!s || !!s.private} onClick={() => setSettings(true)}>
          <Settings2 />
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
      <div className="row ro-desk-info">
        <Menu
          trigger={
            <button aria-label="Display settings" className="ro-pc-id">
              <Monitor />
              <span className="truncate">
                {headless
                  ? 'Headless'
                  : s?.plan?.resolved?.environment === 'runorgs'
                    ? 'RunOrgs OS'
                    : s?.plan?.resolved?.os?.replace(/^./, (c) => c.toUpperCase()) || 'Linux'}{' '}
                · {s?.provider.replace(/\s*·\s*Linux$/i, '') || 'Desktop'}
                {!headless && ' · ' + session.quality}
              </span>
              <ChevronDown />
            </button>
          }
          items={[
            {
              label: actual ? 'Fit to window' : 'Actual size',
              disabled: headless,
              onSelect: () => setActual(!actual),
            },
            ...(['Auto', 'Low', 'High'] as Quality[]).map((quality) => ({
              label: quality + ' quality',
              disabled: headless,
              onSelect: () => session.setQuality(quality),
            })),
            { label: 'Reconnect', onSelect: session.reconnect },
          ]}
        />
        {s?.running && !s.private && (
          <span className="wf-viewer-status truncate">
            {s.activeApps?.length ? s.activeApps.join(', ') + ' · ' : ''}
            {s.memory > 0 ? s.cpu.toFixed(1) + '% CPU · ' + bytes(s.memory) : 'Measuring usage…'}
          </span>
        )}
        <span className="grow" />
        {!lease && !login && (
          <IconButton label="Open managed browser" disabled={waiting} onClick={browser}>
            <Globe2 />
          </IconButton>
        )}
        {lease && !s?.private && appItems.length > 0 && (
          <Menu
            trigger={
              <button aria-label="Open application" className="ro-icon" disabled={waiting}>
                <LayoutGrid />
              </button>
            }
            items={appItems}
          />
        )}
        {lease && !s?.private && <Teach key={lease} org={org} person={person} session={session} />}
        {lease && !s?.private && (
          <IconButton label="Open computer file" disabled={waiting} onClick={() => setPicking(true)}>
            <FolderOpen />
          </IconButton>
        )}
        <Lifecycle session={session} blocked={blocked} />
      </div>
      {s?.private && lease && (
        <div className="row ro-private-input">
          <LockKeyhole />
          <span className="grow">
            Private input · Complete MFA manually. Close sensitive screens first.{' '}
            {close ? 'Closing this panel returns control to the employee.' : 'Return control when ready.'}
          </span>
          {remote === false &&
            !secondary &&
            !detached &&
            window.desktop?.privateLogin &&
            login?.desktop?.loginOrigin && (
              <PrivateSignIn
                key={lease + login.id}
                orgId={org.id}
                employeeId={person.id}
                lease={lease}
                taskId={login.id}
                origin={login.desktop.loginOrigin}
              />
            )}
          {remote === false &&
            !secondary &&
            !detached &&
            login?.desktop?.loginOrigin &&
            login.desktop.returnDestination && (
              <button
                type="button"
                className="btn"
                disabled={waiting}
                onClick={() => {
                  const origin = login.desktop!.loginOrigin!
                  const destination = login.desktop!.returnDestination!
                  confirmAction(
                    'Return control and allow signed-in text?',
                    'Confirm you are in the correct account on ' +
                      origin +
                      ' and close sensitive screens. Allow ' +
                      destination +
                      ' to read page text, including private account data, and continue browsing this site for this task only. Desktop apps temporarily share public HTTPS.',
                    () =>
                      void submit({ op: 'return', lease, shareOnce: { taskId: login.id, origin, destination } }),
                  )
                }}
              >
                Return and share page text
              </button>
            )}
          {!login && remote === false && !secondary && !detached && window.desktop?.computerVault && (
            <PrivateLogin key={lease} orgId={org.id} employeeId={person.id} lease={lease} />
          )}
        </div>
      )}
      <div className="ro-live-window" ref={area}>
        {frame && active && !headless && (!s?.private || lease) && (!login || (s?.private && lease)) ? (
          <RemoteInput session={session} actual={actual} name={person.name} />
        ) : (
          <div className="ro-live-idle">
            <Monitor size={27} />
            <h3>
              {!s
                ? issue
                  ? 'Desktop unavailable'
                  : 'Checking desktop…'
                : login && active && !lease && !controlled
                  ? 'Take control to sign in privately'
                  : s.private && !lease
                    ? 'Private owner session'
                    : active && headless
                      ? 'Running without a desktop'
                      : active
                        ? 'Connecting to the desktop…'
                        : busy === 'wake'
                          ? 'Starting computer…'
                          : s.state === 'Unprovisioned'
                            ? 'Set up the employee desktop'
                            : s.state}
            </h3>
            {s?.private && !lease && !login && (
              <p>
                {controlled
                  ? 'Return control in the window that has it.'
                  : 'Take control to review this session. Close sensitive screens and choose Return control to let queued work start.'}
              </p>
            )}
            {headless && (
              <p>
                Background tasks run without a display. Inspect files, activity and usage in computer settings.
              </p>
            )}
            {s?.state === 'Waiting for resources' && (
              <>
                <p>{s.resources?.waiting || s.reason || 'This computer will start when capacity is available.'}</p>
                <button className="btn" disabled={waiting} onClick={() => void submit({ op: 'stop' })}>
                  Cancel startup
                </button>
              </>
            )}
            {!active &&
              !blocked &&
              s &&
              ![
                'Terminated',
                'Archived',
                'Starting',
                'Stopping',
                'Maintenance',
                'Restoring',
                'Provisioning',
                'Waiting for resources',
                'Planning',
                'Migrating',
                'Updating',
                'Verifying',
                'Repairing',
              ].includes(s.state) && (
                <>
                  <p>Start with a persistent home folder. Saved files survive shutdown.</p>
                  <button
                    type="button"
                    className="btn"
                    disabled={waiting}
                    onClick={() => void submit({ op: 'wake' })}
                  >
                    <Play />
                    Start computer
                  </button>
                </>
              )}
            {!active && blocked && (
              <p>
                {org.settings.employeeDesktop !== true
                  ? 'Allow Hermes desktop actions in Computers to enable Linux desktops.'
                  : 'Check employee access, company holds and the power policy in computer settings.'}
              </p>
            )}
            {(!s || issue) && (
              <p>
                Start Docker Desktop or Docker Engine on the execution host. From the RunOrgs repository, run{' '}
                <code>npm run computer:build</code>.
              </p>
            )}
            <button className="ob-link" onClick={session.reconnect}>
              Reconnect
            </button>
          </div>
        )}
      </div>
      {issue && (
        <p className="ro-desk-alert" role="alert">
          {issue}
        </p>
      )}
      <div className="ro-pc-toolbar">
        <span className="ro-pc-state truncate" title={description}>
          {description}
        </span>
        {lease && !login && (
          <button
            type="button"
            className="ro-control"
            aria-label="Private input mode"
            disabled={waiting}
            aria-pressed={!!s?.private}
            onClick={() => {
              const toggle = () => void submit({ op: 'private', lease, enabled: !s?.private })
              if (s?.private)
                confirmAction(
                  'End private input?',
                  'Close sensitive screens before reopening the stream to other viewers.',
                  toggle,
                )
              else toggle()
            }}
          >
            <LockKeyhole />
            <span>Private input</span>
          </button>
        )}
        <button
          className="ro-control"
          aria-pressed={!!lease}
          disabled={lease ? waiting : !canTake}
          onClick={transfer}
        >
          {login && !lease ? <LockKeyhole /> : <MousePointer2 />}
          {lease ? 'Return control' : 'Take control'}
        </button>
        {!lease && !login && (
          <IconButton
            disabled={!active || controlled || waiting || blocked}
            label={paused ? 'Continue working' : 'Pause employee'}
            onClick={() => void submit({ op: paused ? 'continue' : 'pause' })}
          >
            {paused ? <Play /> : <Pause />}
          </IconButton>
        )}
        {job && (
          <IconButton
            label="Stop task"
            onClick={() =>
              confirmAction(
                'Stop task?',
                job.title,
                () =>
                  void controlLive(org.id, job.id, 'stop').catch(() => toast('Unable to confirm cancellation.')),
              )
            }
          >
            <Square />
          </IconButton>
        )}
        {!detached && (
          <IconButton label="Open separately" disabled={!!lease} onClick={() => detach(pc.id)}>
            <ExternalLink />
          </IconButton>
        )}
      </div>
      <Instruction
        org={org}
        person={person}
        disabled={blocked || !!login || !!s?.private || !!lease || org.settings.employeeDesktop !== true}
      />
      {settings && s && (
        <DesktopSettings
          key={person.id}
          org={org}
          person={person}
          session={session}
          close={() => setSettings(false)}
        />
      )}
      {picking && lease && !s?.private && (
        <DrivePicker
          orgId={org.id}
          employeeId={person.id}
          onClose={() => setPicking(false)}
          onSelect={({ path }) => {
            setPicking(false)
            void submit({ op: 'open', path, lease })
          }}
        />
      )}
    </section>
  )
  return fullscreen ? createPortal(content, document.body) : content
}

export function DesktopCard({
  org,
  person,
  pc,
  grid,
  focus,
}: {
  org: Org
  person: Employee
  pc: Props['pc']
  grid: boolean
  focus: (control?: boolean) => void
}) {
  const session = useDesktop(org.id, person.id, grid ? 'thumbnail' : 'status')
  const { status: s, frame, area, issue } = session
  const [settings, setSettings] = useState(false)
  const job = useLiveJobs(org.id).find(
    (j) => j.employeeId === person.id && ['running', 'queued', 'waiting', 'blocked'].includes(j.status),
  )
  const status = s?.state || (issue ? 'Unavailable' : 'Checking…')
  const measured = s && (!s.running || s.memory > 0)
  const cpu = measured ? s.cpu.toFixed(1) + '%' : '—'
  const memory = measured ? bytes(s.memory) : '—'
  const storage = s ? bytes(s.storage) : '—'
  const open = () => focus(false)
  const name = 'Open computer for ' + person.name
  return (
    <article className="ro-desktop-card">
      <header>
        <button className="ro-pc-person" aria-label={name} onClick={open}>
          <Avatar person={person} size={30} status={s?.running ? 'Working' : 'Offline'} />
          <span>
            <strong>{person.name}</strong>
            <small>{job?.title || 'No current assignment'}</small>
          </span>
        </button>
        <Menu
          trigger={
            <button className="ro-icon" aria-label={'Manage computer for ' + person.name}>
              <Settings2 />
            </button>
          }
          items={[
            { label: 'Computer settings', disabled: !s || s.private, onSelect: () => setSettings(true) },
            { label: 'Open separately', onSelect: () => detach(pc.id) },
            { label: 'Open in focused view', onSelect: open },
          ]}
        />
      </header>
      <div ref={area} className="ro-pc-context">
        {grid && (
          <button className="ro-preview" aria-label={'Watch ' + person.name} onClick={open}>
            {frame && s && (s.running || s.state === 'Stopped') && !s.private ? (
              <img className="ro-mini" alt={'Desktop preview for ' + person.name} src={frame.src} />
            ) : (
              <div className="ro-mini ro-minioff">
                <Monitor />
                {s?.private ? 'Private input' : status}
              </div>
            )}
          </button>
        )}
        {frame && !s?.running && !s?.private && grid && (
          <small className="muted">Last frame · {new Date(frame.at).toLocaleString()}</small>
        )}
        <div className="ro-desk-metrics">
          {[cpu + ' CPU', memory + ' RAM', storage + ' disk', s?.provider || '—'].map((value, i) => (
            <span className="truncate" title={value} key={i}>
              {value}
            </span>
          ))}
        </div>
      </div>
      <footer>
        <span
          className="truncate"
          role="status"
          aria-label={'Computer status for ' + person.name}
          title={issue || status}
        >
          {status}
        </span>
        {s?.running && s.plan?.resolved?.desktop !== 'none' ? (
          <button
            aria-label={'Take control of ' + person.name}
            onClick={() => focus(true)}
            disabled={s.state === 'Owner controlling' || !!person.paused || !!org.paused}
          >
            Take control
          </button>
        ) : (
          <button onClick={open}>Open</button>
        )}
      </footer>
      {settings && s && (
        <DesktopSettings org={org} person={person} session={session} close={() => setSettings(false)} />
      )}
    </article>
  )
}
