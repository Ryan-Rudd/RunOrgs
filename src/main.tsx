import './base.css'
import { startRuntime } from './runtime/client'
import { createRoot } from 'react-dom/client'
import { Component, useEffect, useState, type ReactNode, type CSSProperties } from 'react'
import { Tooltip } from 'radix-ui'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { LockKeyhole, RotateCw } from 'lucide-react'
import {
  useApp,
  useOrg,
  close,
  update,
  edit,
  open,
  load,
  listen,
  flush,
  current,
  secondary,
  detachedComputer,
  saveText,
  exportWorkspace,
  toast,
  switchOrg,
} from './store'
import { services } from './services'
import { Onboarding } from './onboarding'
import { Sidebar, Split, TitleArea, TopBar } from './layout'
import { Chat, NewConversation, ConversationHistory, TaskDetail } from './chat'
import { Overview, Employees, Appoint, EmployeeProfile, AssignTask, Objective } from './people'
import { Inbox, Activity, Governance, Approvals, ApprovalDetail } from './operations'
import { Files, Knowledge, Integrations, Vault, KnowledgeDetail, FilePreview } from './resources'
import { ComputerPanel, Computers } from './computer'
import { useShortcuts, Palette } from './commands'
import { notifyNative } from './notifications'
import { Settings, OrganizationSettings, Help } from './settings'
import { Dialog, Logo, OrgIcon } from './ui'
import { Business } from './business'
import { AutomationEvents } from './business/automation/events'
import { Intelligence } from './intelligence'

function theme() {
  const p = useApp.getState().ws.prefs
  const html = document.documentElement
  html.dataset.theme =
    p.theme === 'Light' || (p.theme === 'System' && matchMedia('(prefers-color-scheme:light)').matches)
      ? 'light'
      : 'dark'
  html.dataset.motion = p.reduceMotion ? 'reduce' : 'auto'
  html.dataset.density = String(p.density || 'Comfortable')
  html.style.fontSize = p.fontSize === 'Large' ? '15px' : p.fontSize === 'Small' ? '12.5px' : '13.5px'
  html.dataset.contrast = p.contrast ? 'high' : 'normal'
}
function useLifecycle() {
  useShortcuts()
  useEffect(startRuntime, [])
  useEffect(() => {
    const unlisten = listen(),
      mq = matchMedia('(prefers-color-scheme:light)')
    mq.addEventListener('change', theme)
    const unsub = useApp.subscribe((next, prev) => {
      if (prev.ws.prefs !== next.ws.prefs) theme()
      if (
        !secondary &&
        prev.loaded &&
        next.loaded &&
        !next.locked &&
        next.ws.orgs.length === prev.ws.orgs.length
      ) {
        next.ws.orgs.forEach((o, i) => {
          const old = prev.ws.orgs[i]
          if (
            o.id !== old?.id ||
            o.notifications === old.notifications ||
            o.notifications.length <= old.notifications.length
          )
            return
          notifyNative(
            o,
            next.ws.prefs,
            o.notifications.slice(0, o.notifications.length - old.notifications.length),
          )
        })
      }
    })
    let last = Date.now()
    const reset = () => {
      last = Date.now()
    }
    window.addEventListener('pointermove', reset)
    window.addEventListener('keydown', reset)
    window.addEventListener('pagehide', flush)
    const clock = window.setInterval(() => {
      const { ws, loaded, locked } = useApp.getState()
      if (!loaded || locked || !ws.ready || secondary) return
      if (ws.prefs.lockAfter && Date.now() - last > Number(ws.prefs.lockAfter) * 60000) {
        open('lock')
        reset()
        return
      }
      if (!secondary && !ws.prefs.stopSimulation)
        update((w) => {
          services.work.tick(w)
        })
    }, 5000)
    void load()
    return () => {
      clearInterval(clock)
      unlisten()
      unsub()
      mq.removeEventListener('change', theme)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('pointermove', reset)
      window.removeEventListener('keydown', reset)
    }
  }, [])
}
function Content({ emergency }: { emergency: boolean }) {
  const org = useOrg()
  switch (org.page) {
    case 'Chat':
      return <Chat />
    case 'Business':
      return <Business key={org.id} />
    case 'Overview':
      return <Overview />
    case 'Employees':
      return <Employees />
    case 'Inbox':
      return <Inbox />
    case 'Activity':
      return <Activity />
    case 'Approvals':
      return <Approvals />
    case 'Computers':
      return <Computers />
    case 'Files':
      return <Files />
    case 'Knowledge':
      return <Knowledge />
    case 'Intelligence':
      return <Intelligence key={org.id} />
    case 'Integrations':
      return <Integrations />
    case 'Vault':
      return <Vault />
    case 'Governance':
      return <Governance key={String(emergency)} tab={emergency ? 'Emergency controls' : undefined} />
    case 'Organization settings':
      return <OrganizationSettings />
  }
}
function Shell() {
  const o = useOrg(),
    p = useApp((s) => s.ws.prefs)
  const [width, setWidth] = useState(window.innerWidth),
    [emergency, setEmergency] = useState(false)
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth),
      emergency = () => setEmergency(true)
    window.addEventListener('resize', resize)
    window.addEventListener('emergency', emergency)
    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('emergency', emergency)
    }
  }, [])
  useEffect(() => {
    if (o.page !== 'Governance') setEmergency(false)
  }, [o.page])
  const collapsed = !!(p.collapsed ?? (width < 1072 && o.panel && o.page === 'Chat')) || width < 850
  const left = collapsed ? 58 : Math.max(220, Math.min(340, Number(p.sidebarWidth) || 250))
  const space = width - left - 2,
    overlay = space < 820 || p.viewer === 'Overlay'
  const max = overlay ? width - 60 : Math.min(space - 460, space * 0.65)
  const right = Math.min(max, Math.max(360, Number(p.panelWidth) || Math.round(width * 0.39)))
  const panel = o.page === 'Chat' && o.panel && o.computerId
  return (
    <div className="ro-shell" style={{ '--panel-default': right + 'px' } as CSSProperties}>
      <Sidebar width={left} collapsed={collapsed} />
      {!collapsed ? <Split left size={left} max={340} /> : <div className="ro-split" />}
      <Content emergency={emergency} />
      {panel && (
        <>
          {!overlay && <Split size={right} max={max} />}
          <section className={'ro-panel' + (overlay ? ' ro-panel-overlay' : '')} aria-label="Computer viewer">
            <ComputerPanel id={panel} />
          </section>
        </>
      )}
    </div>
  )
}
function Overlays() {
  const m = useApp((s) => s.modal)
  if (!m) return null
  switch (m.name) {
    case 'switch':
      return <Palette switcher />
    case 'palette':
      return <Palette />
    case 'help':
    case 'privacy':
      return <Help privacy={m.name === 'privacy'} />
    case 'file':
      return <FilePreview id={m.id!} />
    case 'knowledge':
      return <KnowledgeDetail id={m.id!} />
    case 'approval':
      return <ApprovalDetail id={m.id!} />
    case 'employee':
      return <EmployeeProfile key={m.id + m.name + (m.tab || '')} id={m.id!} tab={m.tab} />
    case 'appoint':
      return <Appoint />
    case 'objective':
      return <Objective id={m.id} />
    case 'assign':
      return <AssignTask id={m.id!} />
    case 'newChat':
      return <NewConversation />
    case 'task':
      return <TaskDetail id={m.id!} />
    case 'history':
      return <ConversationHistory />
    case 'orgEdit':
      return <OrganizationSettings id={m.id!} />
  }
}
function Empty() {
  const orgs = useApp((s) => s.ws.orgs)
  return (
    <div className="ro-cover" style={{ height: 'calc(100% - 46px)' }}>
      <Logo size={40} />
      <h1>{orgs.length ? 'Open an organization.' : 'Create your first organization.'}</h1>
      {orgs.slice(0, 6).map((o) => (
        <button className="btn" style={{ maxWidth: 420 }} key={o.id} onClick={() => switchOrg(o.id)}>
          <OrgIcon org={o} />
          <span className="truncate">{o.name}</span>
        </button>
      ))}
      {orgs.length > 6 && (
        <button className="btn" onClick={() => open('switch')}>
          View all
        </button>
      )}
      <button className="primary" onClick={() => open('create')}>
        Create organization
      </button>
    </div>
  )
}
function Lock() {
  const biometric = useApp((s) => s.ws.prefs.biometric)
  async function unlock() {
    if (biometric && window.desktop) {
      const ok = await window.desktop.authenticate().catch(() => false)
      if (!ok) {
        toast('Device authentication was not completed.')
        return
      }
    }
    update((w) => {
      w.prefs.locked = false
    })
    useApp.setState({ locked: false })
  }
  return (
    <div className="ro-cover">
      <LockKeyhole size={36} />
      <h2>Workspace locked</h2>
      <button className="primary" onClick={unlock}>
        {biometric ? 'Authenticate' : 'Resume workspace'}
      </button>
      {!biometric && <p>This privacy screen hides your workspace. It does not require a password.</p>}
    </div>
  )
}
function Recovery({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="ro-cover">
      <Logo size={42} />
      <h2>Couldn’t open your workspace</h2>
      <p>{error}</p>
      <button className="primary" onClick={retry}>
        <RotateCw />
        Retry
      </button>
      <button
        className="btn"
        onClick={() =>
          saveText('RunOrgs-diagnostic.txt', [new Date().toISOString(), navigator.userAgent, error].join('\n'))
        }
      >
        Save diagnostic
      </button>
    </div>
  )
}
class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' }
  static getDerivedStateFromError(error: Error) {
    return { error: error.message || 'An unexpected error occurred.' }
  }
  render() {
    return this.state.error ? (
      <Recovery
        error={this.state.error}
        retry={() => {
          close()
          edit((o) => {
            o.page = 'Overview'
          })
          this.setState({ error: '' })
        }}
      />
    ) : (
      this.props.children
    )
  }
}
function App() {
  useLifecycle()
  const { ws, loaded, modal: m, locked, notice, confirm: dialog, error, saveError } = useApp()
  if (error) return <Recovery error={error} retry={load} />
  if (!loaded)
    return (
      <div id="boot">
        <Logo size={48} />
        <span>Preparing your workspace…</span>
      </div>
    )
  const o = current(ws)
  const dismiss = () => useApp.setState({ confirm: undefined })
  return (
    <MotionConfig reducedMotion={ws.prefs.reduceMotion ? 'always' : 'user'}>
      {locked ? (
        <Lock />
      ) : m?.name === 'settings' ? (
        <>
          <TitleArea />
          <Settings tab={m.tab || m.id} />
        </>
      ) : detachedComputer ? (
        <>
          <TitleArea />
          <div style={{ height: 'calc(100% - 46px)' }}>
            {o && <ComputerPanel id={detachedComputer} detached />}
          </div>
        </>
      ) : !ws.ready || ws.onboarding ? (
        <Onboarding />
      ) : (
        <>
          <TopBar />
          <AutomationEvents />
          {o ? <Shell key={o.id} /> : <Empty />}
        </>
      )}
      {!locked && <Overlays />}
      {!locked && dialog && (
        <Dialog title={dialog.title} description={dialog.detail} onClose={dismiss} width={440}>
          <div className="dialog-actions">
            <button className="btn" onClick={dismiss}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                dismiss()
                dialog.action()
              }}
            >
              Confirm
            </button>
          </div>
        </Dialog>
      )}
      {!locked && saveError ? (
        <div className="row ro-notice" role="alert">
          Changes haven’t been saved. {saveError}
          <button className="btn" onClick={exportWorkspace}>
            Export
          </button>
          <button className="btn" onClick={() => void flush()}>
            Retry
          </button>
        </div>
      ) : (
        notice &&
        (!locked || notice.text.startsWith('Device authentication')) && (
          <div className="row ro-notice" role="status">
            {notice.text}
            {notice.undo && (
              <button
                className="btn"
                onClick={() => {
                  notice.undo?.()
                  useApp.setState({ notice: undefined })
                }}
              >
                Undo
              </button>
            )}
          </div>
        )
      )}
    </MotionConfig>
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <Tooltip.Provider delayDuration={440}>
      <Boundary>
        <App />
      </Boundary>
    </Tooltip.Provider>
  </QueryClientProvider>,
)
