import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Switch } from 'radix-ui'
import {
  UserRound,
  ChevronLeft,
  SlidersHorizontal,
  Monitor,
  ShieldCheck,
  Database,
  Palette,
  Bell,
  Keyboard,
  Accessibility,
  FileLock,
  Code,
  Info,
  Cpu,
  Server,
  Activity,
  BrainCircuit,
  Plus,
  ArrowRight,
} from 'lucide-react'
import { Dialog, Logo, PageView } from './ui'
import {
  useApp,
  open,
  close,
  update,
  toast,
  go,
  confirmAction,
  exportWorkspace,
  importWorkspace,
  blank,
  installWorkspace,
  saveText,
} from './store'
import { log } from './model'
import {
  EnvironmentFields,
  ProviderFields,
  OrganizationFields,
  ProfileFields,
  profileSchema,
  orgSchema,
} from './onboarding'
import { demo } from './simulation'
import { categories } from './notifications'
import { keys, shortcuts } from './commands'
import { runtimeCall } from './runtime/client'
import type { Stats } from '../electron/runtime/types'
import { ProviderSettings, RuntimeSetup } from './runtime/Setup'
import { displayProvider, type ActiveConnection } from './onboarding/runtime-types'
import { Execution, InfrastructureOverview } from './runtime/Execution'
import { usesHermes } from './operations/execution'
import { IntelligenceSettings } from './intelligence/Settings'
import './settings.css'

const pages = {
  Profile: UserRound,
  General: SlidersHorizontal,
  Appearance: Palette,
  Infrastructure: Server,
  'AI providers': Cpu,
  Execution: Activity,
  Intelligence: BrainCircuit,
  'Computer environments': Monitor,
  Storage: Database,
  Security: ShieldCheck,
  Notifications: Bell,
  'Keyboard shortcuts': Keyboard,
  Accessibility: Accessibility,
  'Data and privacy': FileLock,
  'Developer settings': Code,
  About: Info,
}
function pref(key: string, value: string | boolean | number) {
  update((w) => {
    w.prefs[key] = value
  })
}
function Row({ label, note, children }: { label: string; note?: string; children?: ReactNode }) {
  return (
    <div className="ro-pref row">
      <div className="grow">
        {label}
        {note && <div className="muted">{note}</div>}
      </div>
      {children}
    </div>
  )
}
function Toggle({
  label,
  name,
  note,
  initial = false,
  disabled = false,
}: {
  label: string
  name: string
  note?: string
  initial?: boolean
  disabled?: boolean
}) {
  const checked = useApp((s) => s.ws.prefs[name] ?? initial)
  return (
    <Row label={label} note={note}>
      <Switch.Root
        aria-label={label}
        checked={!!checked}
        className="ro-switch"
        disabled={disabled}
        onCheckedChange={(v) => pref(name, v)}
      >
        <Switch.Thumb />
      </Switch.Root>
    </Row>
  )
}
function Choice({ label, name, options }: { label: string; name: string; options: string[] }) {
  const value = useApp((s) => s.ws.prefs[name] ?? options[0])
  return (
    <Row label={label}>
      <select aria-label={label} value={String(value)} onChange={(e) => pref(name, e.target.value)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </Row>
  )
}
function Profile() {
  const [value, set] = useState(useApp.getState().ws.owner)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const valid = profileSchema.safeParse(value)
        if (!valid.success) return toast(valid.error.issues[0].message)
        update((w) => {
          w.owner = { ...value, name: value.name.trim() }
        })
        toast('Profile saved.')
      }}
    >
      <ProfileFields value={value} onChange={(p) => set({ ...value, ...p })} />
      <div className="dialog-actions">
        <button className="primary">Save profile</button>
      </div>
    </form>
  )
}
function CompanyModel({ orgId }: { orgId: string }) {
  const { data, isError } = useQuery({
    queryKey: ['runtime', 'model', orgId],
    queryFn: () => runtimeCall<ActiveConnection>('config', { orgId }),
    retry: false,
    gcTime: 0,
  })
  const summary = data?.provider
    ? [
        displayProvider(data.provider),
        data.model,
        data.reasoningEffort,
        data.overridden ? 'Company override' : 'Shared default',
        !data.ready && 'Reconnect',
      ]
        .filter(Boolean)
        .join(' · ')
    : isError
      ? 'Service unavailable'
      : data
        ? 'Choose a model for this company.'
        : 'Checking provider…'
  return (
    <Row label="Provider and model" note={summary}>
      <button type="button" className="btn" onClick={() => open('settings', undefined, 'AI providers')}>
        Change
      </button>
    </Row>
  )
}

export function OrganizationSettings({ id }: { id?: string }) {
  const org = useApp((s) => s.ws.orgs.find((o) => o.id === (id || s.ws.active)))!
  const [value, set] = useState(org)
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const check = orgSchema.safeParse(value)
        if (!check.success) return toast(check.error.issues[0].message)
        update((w) => {
          const o = w.orgs.find((x) => x.id === org.id)!
          const { name, industry, logo, description, objective, timezone, currency, stage, website } = value
          Object.assign(o, {
            name: name.trim(),
            industry,
            logo,
            description,
            objective,
            timezone,
            currency,
            stage,
            website,
          })
          log(o, 'Organization settings updated', 'Organization')
        })
        toast('Organization saved.')
        if (id) close()
      }}
    >
      <OrganizationFields value={value} onChange={(p) => set({ ...value, ...p })} />
      <div className="dialog-actions">
        {id && (
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        )}
        <button className="primary">Save changes</button>
      </div>
    </form>
  )
  if (id)
    return (
      <Dialog title="Organization identity" width={620}>
        {form}
      </Dialog>
    )
  return (
    <PageView title="Organization settings">
      <div className="ro-settings-body">
        {window.desktop && usesHermes(org) && <CompanyModel orgId={org.id} />}
        {form}
        <Row label="Operating permissions" note={org.autonomy}>
          <button className="btn" onClick={() => go('Governance')}>
            Governance
            <ArrowRight />
          </button>
        </Row>
        <Row label="Delete organization" note="Permanently removes its records from this workspace.">
          <button
            className="btn danger"
            onClick={() =>
              confirmAction(
                'Delete ' + org.name + '?',
                'This removes its files, employees and conversations from the desktop workspace and revokes inbound relationships. Export first to keep a copy.' +
                  (usesHermes(org)
                    ? ' Execution history and schedules remain in the service. Remove schedules before deleting this company.'
                    : ''),
                () => {
                  update((w) => {
                    w.orgs = w.orgs.filter((o) => o.id !== org.id)
                    w.tabs = w.tabs.filter((t) => t !== org.id)
                    w.active = w.tabs[0] || ''
                    for (const o of w.orgs)
                      for (const r of o.relationships) if (r.targetId === org.id) r.revoked = true
                  })
                  toast('Organization removed.')
                },
              )
            }
          >
            Delete
          </button>
        </Row>
      </div>
    </PageView>
  )
}
export function resetDemo() {
  const seeded = demo()
  const w = structuredClone(useApp.getState().ws)
  const custom = w.orgs.filter((o) => !o.demo)
  if (custom.some((o) => seeded.orgs.some((s) => s.id === o.id)))
    throw Error('Conflicting organization identifier')
  w.orgs = [...seeded.orgs, ...custom]
  w.tabs = [...seeded.tabs, ...w.tabs.filter((t) => custom.some((o) => o.id === t))]
  w.active = seeded.active
  w.ready = true
  delete w.onboarding
  if (!w.owner.name) w.owner = seeded.owner
  void installWorkspace(w)
    .then(() => toast('Demo organizations restored.'))
    .catch(() => toast('Unable to restore the demo. Check storage.'))
}
export function Settings({ tab }: { tab?: string }) {
  const ws = useApp((s) => s.ws),
    p = ws.prefs
  const [page, set] = useState(tab || 'General'),
    desktop = window.desktop
  const { data: info, refetch } = useQuery({
    queryKey: ['native-info', page],
    queryFn: () => desktop!.info(),
    enabled: !!desktop,
    retry: false,
  })
  const defaultOrg = ws.orgs.find((o) => o.id === p.defaultOrg) || ws.orgs[0]
  const active = ws.orgs.find((o) => o.id === ws.active)
  const live = !!active && usesHermes(active)
  const loginEnabled = info?.packaged && desktop?.platform !== 'linux'
  const diagnostics = async () => {
    const stats = window.desktop?.runtime ? await runtimeCall<Stats>('health').catch(() => null) : undefined
    saveText(
      'RunOrgs-diagnostics.json',
      JSON.stringify(
        {
          version: info?.version || '0.1.0',
          runtime: navigator.userAgent,
          windows: info?.windows,
          secureStorage: info?.secure,
          bytes: info?.bytes,
          organizations: ws.orgs.length,
          execution: stats
            ? {
                uptime: stats.uptime,
                rss: stats.rss,
                free: stats.free,
                total: stats.total,
                workers: stats.workers,
                queued: stats.queued,
                identities: stats.identities,
                maxWorkers: stats.maxWorkers,
                dailyLimit: stats.dailyLimit,
                attempts: stats.calls,
                tokens: stats.tokens,
                remote: stats.remote,
              }
            : stats === null
              ? 'unreachable'
              : undefined,
        },
        null,
        2,
      ),
    )
  }
  const storage = (
    <>
      <Row
        label="Workspace location"
        note={info?.path || (desktop ? 'Reading storage information…' : 'This browser profile · IndexedDB')}
      >
        {info && <span>{(info.bytes / 1048576).toFixed(2)} MB</span>}
      </Row>
      <Row
        label="Local backup"
        note="Includes desktop conversations and files. Credentials and the execution service database are excluded. Keep the export private."
      >
        <button className="btn" onClick={exportWorkspace}>
          Export workspace
        </button>
      </Row>
      <Row label="Restore from a workspace export">
        <button className="btn" onClick={importWorkspace}>
          Import workspace
        </button>
      </Row>
    </>
  )
  function content() {
    switch (page) {
      case 'Profile':
        return <Profile />
      case 'General':
        return (
          <>
            <Row
              label="Launch at login"
              note={!loginEnabled ? 'Available in the installed macOS or Windows application.' : undefined}
            >
              <Switch.Root
                className="ro-switch"
                aria-label="Launch at login"
                checked={!!info?.login}
                disabled={!loginEnabled}
                onCheckedChange={async (v) => {
                  await desktop?.launchAtLogin(v)
                  await refetch()
                }}
              >
                <Switch.Thumb />
              </Switch.Root>
            </Row>
            <Toggle label="Restore previous session" name="restore" initial />
            {p.restore === false && (
              <>
                {defaultOrg && (
                  <Row label="Default organization">
                    <select
                      aria-label="Default organization"
                      value={defaultOrg.id}
                      onChange={(e) => pref('defaultOrg', e.target.value)}
                    >
                      {ws.orgs.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </Row>
                )}
                <Choice label="Startup screen" name="startup" options={['Chat', 'Overview']} />
              </>
            )}
            {desktop ? (
              <Choice label="When closing the window" name="closeBehavior" options={['Quit', 'Background']} />
            ) : (
              <Row label="Window behavior" note="The desktop app can stay open in the background." />
            )}
            <Choice label="Time format" name="timeFormat" options={['12h', '24h']} />
            <Choice label="Date format" name="dateFormat" options={['Local', 'ISO']} />
            <Row
              label="Preferred language"
              note="English interface. Your language preference is stored in your profile."
            >
              <button className="btn" onClick={() => set('Profile')}>
                {ws.owner.language || 'English'}
              </button>
            </Row>
            <Toggle name="enterToSend" label="Enter to send" initial note="Turn off to send with Shift + Enter." />
          </>
        )
      case 'Appearance':
        return (
          <>
            <Choice label="Theme" name="theme" options={['Dark', 'Light', 'System']} />
            <Choice label="Interface density" name="density" options={['Comfortable', 'Compact']} />
            <Choice label="Font size" name="fontSize" options={['Default', 'Small', 'Large']} />
            <Toggle label="Reduce motion" name="reduceMotion" />
            <Toggle label="Collapse sidebar" name="collapsed" />
            <Choice label="Computer viewer" name="viewer" options={['Dock when possible', 'Overlay']} />
            <Row label="Panel sizes">
              <button
                className="btn"
                onClick={() => {
                  update((w) => {
                    delete w.prefs.panelWidth
                    delete w.prefs.sidebarWidth
                  })
                  toast('Default widths restored.')
                }}
              >
                Reset to defaults
              </button>
            </Row>
          </>
        )
      case 'Infrastructure':
        return (
          <>
            {desktop && <InfrastructureOverview onExecution={() => set('Execution')} />}
            <RuntimeSetup />
          </>
        )
      case 'Execution':
        return <Execution />
      case 'Intelligence':
        return live ? (
          <IntelligenceSettings key={active.id} />
        ) : (
          <p>Select a live organization to manage Intelligence.</p>
        )
      case 'AI providers':
        return (
          <>
            {desktop && <ProviderSettings key={active?.id} />}
            <details className="rt-demo" open={!desktop}>
              <summary>Demonstration providers</summary>
              <p className="muted">
                Demo connections support model discovery on desktop. Employee replies and usage in demonstration
                organizations are simulated. These preferences do not change any live company’s model.
              </p>
              <ProviderFields />
            </details>
          </>
        )
      case 'Computer environments':
        return (
          <>
            {desktop && (
              <Row
                label="Hermes employees"
                note="Manage Linux desktops in Computers and the execution host in Infrastructure."
              >
                <button className="btn" onClick={() => set('Infrastructure')}>
                  Manage
                </button>
              </Row>
            )}
            <details className="rt-demo" open={!live}>
              <summary>Demonstration environments</summary>
              <EnvironmentFields />
            </details>
          </>
        )
      case 'Storage':
        return (
          <>
            {storage}
            {desktop && (
              <Row label="Local cache" note="Leaves files, conversations and settings intact.">
                <button
                  className="btn"
                  onClick={async () => {
                    await desktop.clearCache()
                    toast('Cache cleared.')
                  }}
                >
                  Clear cache
                </button>
              </Row>
            )}
            {ws.active && (
              <Row label="Company files">
                <button className="btn" onClick={() => go('Files')}>
                  Manage files
                </button>
              </Row>
            )}
          </>
        )
      case 'Security':
        return (
          <>
            <Row
              label="Credential storage"
              note={
                info?.secure
                  ? 'Device-protected storage available.'
                  : desktop
                    ? 'Session-only when secure storage is unavailable.'
                    : 'Credentials require the desktop app.'
              }
            />
            <Row label="Open windows">{info?.windows || 1}</Row>
            <Row
              label="Workspace lock"
              note="Hides this interface. Local workspace records are not encrypted by the app."
            >
              <button className="btn" onClick={() => open('lock')}>
                Lock now
              </button>
            </Row>
            <Toggle
              name="biometric"
              label="Require Touch ID to resume"
              disabled={!info?.biometrics}
              note={!info?.biometrics ? 'Requires a Mac with Touch ID configured.' : undefined}
            />
            <Row label="Lock after inactivity">
              <select
                aria-label="Lock after inactivity"
                value={Number(p.lockAfter || 0)}
                onChange={(e) => pref('lockAfter', Number(e.target.value))}
              >
                {[0, 1, 5, 15, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + ' minutes' : 'Never'}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Sensitive actions" note="Destructive workspace changes always require confirmation." />
          </>
        )
      case 'Notifications':
        return (
          <>
            <Toggle
              label="Desktop notifications"
              disabled={!desktop}
              note={!desktop ? 'Install RunOrgs for operating system notifications.' : undefined}
              name="nativeNotifications"
            />
            <Toggle label="Group related notifications" name="group" initial />
            <Toggle label="Quiet hours" note="Silence desktop notifications during this period." name="quiet" />
            {p.quiet && (
              <Row label="From and until">
                <input
                  type="time"
                  aria-label="From"
                  value={String(p.quietStart || '22:00')}
                  onChange={(e) => pref('quietStart', e.target.value)}
                />
                <input
                  type="time"
                  aria-label="Until"
                  value={String(p.quietEnd || '08:00')}
                  onChange={(e) => pref('quietEnd', e.target.value)}
                />
              </Row>
            )}
            {categories.map((c) => (
              <Toggle name={c} label={c} key={c} initial />
            ))}
          </>
        )
      case 'Keyboard shortcuts':
        return (
          <>
            {Object.entries(shortcuts).map(([k, v]) => (
              <Row label={v} key={k}>
                <kbd>{keys(k)}</kbd>
              </Row>
            ))}
            <Row label="Send message">
              <kbd>{p.enterToSend === false ? 'Shift + Enter' : 'Enter'}</kbd>
            </Row>
            <Row label="Dismiss">
              <kbd>Esc</kbd>
            </Row>
          </>
        )
      case 'Accessibility':
        return (
          <>
            <Toggle label="Reduce motion" name="reduceMotion" />
            <Toggle label="Higher contrast" name="contrast" />
            <Choice label="Font size" name="fontSize" options={['Default', 'Small', 'Large']} />
          </>
        )
      case 'Data and privacy':
        return (
          <>
            {storage}
            <Row
              label="Local retention"
              note="Records stay on this device until removed. Automatic telemetry and remote diagnostic logging are off."
            />
            <Row
              label="Conversation retention"
              note="Permanently clear archived conversations in all organizations."
            >
              <button
                className="btn"
                onClick={() =>
                  confirmAction('Clear archived conversations?', 'This cannot be undone.', () => {
                    update((w) => {
                      for (const o of w.orgs) {
                        o.conversations = o.conversations.filter((c) => !c.archived)
                        if (!o.conversations.some((c) => c.id === o.chatId)) o.chatId = o.conversations[0]?.id
                      }
                    })
                    toast('Archived conversations cleared.')
                  })
                }
              >
                Clear archived
              </button>
            </Row>
            <Row
              label="Reset desktop workspace"
              note="Removes local organizations, preferences and desktop vault secrets. Service credentials, schedules and execution records are managed separately."
            >
              <button
                className="btn danger"
                onClick={() =>
                  confirmAction(
                    'Reset the desktop workspace?',
                    'Export your workspace first if you want a copy. Execution service data and provider connections will remain. This cannot be undone.',
                    () => {
                      void installWorkspace(blank())
                        .then(() => desktop?.clearSecrets())
                        .catch(() => toast('Could not complete the reset. Check storage.'))
                    },
                  )
                }
              >
                Delete data
              </button>
            </Row>
          </>
        )
      case 'Developer settings':
        return (
          <>
            <Toggle
              name="stopSimulation"
              label="Suspend simulation clock"
              note="Stop scheduled progress and keep the current snapshot."
            />
            <Row
              label="Demonstration workspace"
              note="Replaces only the four demo companies. Your own organizations and profile are preserved."
            >
              <button
                className="btn"
                onClick={() =>
                  confirmAction(
                    'Restore demo companies?',
                    'Changes inside the demo companies will be lost.',
                    resetDemo,
                  )
                }
              >
                Reset demo
              </button>
            </Row>
            <Row label="Diagnostics" note="Runtime and storage information only.">
              <button className="btn" onClick={diagnostics}>
                Save diagnostics
              </button>
            </Row>
          </>
        )
      default:
        return (
          <>
            <div className="row">
              <Logo size={38} />
              <h1>RunOrgs</h1>
            </div>
            <p>Run companies. Not just agents.</p>
            <Row
              label={'Version ' + (info?.version || '0.1.0')}
              note={info?.packaged ? 'Desktop build' : desktop ? 'Development build' : 'Browser preview'}
            />
            <Row label="Updates" note="Automatic updates are not configured." />
            <Row label="License" note="Apache License 2.0. Third-party components retain their own licenses." />
            <Row
              label="Open-source acknowledgements"
              note="Electron, React, Vite, Zustand, Immer, TanStack Query, Tailwind CSS, Radix UI, Motion, Lucide, Zod, React Hook Form, Inter, PDF.js, ExcelJS and SQLite."
            />
            <button className="btn" onClick={diagnostics}>
              Save diagnostics
            </button>
          </>
        )
    }
  }
  return (
    <div className="ro-settings">
      <nav>
        <button className="ro-back" onClick={close}>
          <ChevronLeft />
          Back
        </button>
        {Object.entries(pages)
          .filter(([name]) => live || name !== 'Intelligence')
          .map(([name, Icon]) => (
            <button key={name} aria-current={page === name ? 'page' : undefined} onClick={() => set(name)}>
              <Icon />
              {name}
            </button>
          ))}
      </nav>
      <main key={page}>
        <div className="ro-settings-body">
          <h1>{page}</h1>
          {content()}
        </div>
      </main>
    </div>
  )
}
export function Help({ privacy }: { privacy?: boolean }) {
  const live = useApp((s) => s.ws.orgs.some((o) => o.id === s.ws.active && usesHermes(o)))
  return (
    <Dialog title={privacy ? 'Your information' : 'Getting started'}>
      <div className="stack">
        {privacy ? (
          <>
            <p>
              RunOrgs stores your profile, messages, files and settings locally. Workspace exports include business
              records. Keep them private.
            </p>
            <p>
              Demo workflows are simulated. In live organizations, requests and task context can be sent to the
              company’s model provider. Approved browsing can contact external sites. Credentials are managed
              separately from workspace exports.
            </p>
          </>
        ) : (
          <>
            <h3>Start with a conversation</h3>
            <p>
              Choose an employee and try “Prepare a weekly report” or “Find 10 potential customers.” Expand
              delegated work to inspect each assignment.
            </p>
            <h3>Watch a computer</h3>
            <p>
              {live
                ? 'Open Computers to inspect Linux desktops and separate browser sessions. Take control to intervene. Switch to Private input before signing in, then return control.'
                : 'Use the monitor in a conversation to see a simulated desktop. Take control to edit the spreadsheet, then return control to let work continue.'}
            </p>
            <h3>Review decisions</h3>
            <p>
              {live
                ? 'Review proposed actions in Approvals. Set worker limits and manage scheduled tasks in Settings → Execution.'
                : 'Approvals and messages in demonstration companies are simulated.'}{' '}
              Switch companies with the tabs or search with {keys('k')}.
            </p>
            <div className="row">
              <button className="btn" onClick={() => open('settings', undefined, 'Keyboard shortcuts')}>
                Keyboard shortcuts
              </button>
              <button className="primary" onClick={() => open('create')}>
                <Plus />
                Create organization
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
