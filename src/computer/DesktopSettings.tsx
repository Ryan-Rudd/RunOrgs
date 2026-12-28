import { GuestNetwork } from './GuestNetwork'
import { CompanyComputerPolicy, ComputerPolicySummary } from './InteractivePolicy'
import { ApplicationManager } from './ApplicationManager'
import { Performance, Diagnostics, HostSettings, bytes, detail, measures } from './MachineTools'
import { Environment, describe } from './Environment'
import { TemporarySettings } from '../workstations/TemporarySettings'
import { useRemoteHost } from '../onboarding/runtime-types'
import type { Allocation } from '../workstations/resources'
import { computer, type WorkstationHost } from '../runtime/computer'
import './settings.css'
export { bytes } from './MachineTools'
import { useState, useEffect, useRef } from 'react'
import { Copy, FolderOpen, RotateCw, Trash2, Upload } from 'lucide-react'
import { Dialog, IconButton } from '../ui'
import { edit, toast, confirmAction, secondary } from '../store'
import { log, type Org, type Employee } from '../model'
import { desktopModes } from '../people/DesktopFields'
import { encode, checkUpload } from '../resources/DriveContent'
import { DrivePicker, DriveViewer } from '../resources/DrivePreview'
import type { ComputerLimits, Hardware } from '../runtime/computer'
import type { Session } from './desktopSession'

export function DesktopAccess({ org, enabled }: { org: Org; enabled: () => void }) {
  const allowed = org.settings.employeeDesktop === true
  return (
    <>
      <div className="ro-desktop-access">
        <label className="row">
          <input
            type="checkbox"
            checked={allowed}
            onChange={(e) => {
              const enable = e.target.checked
              const apply = () => {
                edit((o) => {
                  if (o.id !== org.id) return
                  o.settings.employeeDesktop = enable
                  log(o, enable ? 'Enabled Hermes desktop actions' : 'Disabled Hermes desktop actions', 'Computer')
                })
                if (enable) enabled()
              }
              if (enable)
                confirmAction(
                  'Enable desktop actions for ' + org.name + '?',
                  'Eligible employees may use a Linux container on the configured host for desktop assignments. Saved files and browser sessions can persist after shutdown. Containers share a kernel. Only use trusted workloads.',
                  apply,
                )
              else
                confirmAction(
                  'Disable employee desktops?',
                  'This stops running Linux computers. Save open files first to avoid losing unsaved changes.',
                  apply,
                )
            }}
          />
          Allow Hermes desktop actions
        </label>
        <p className="muted">
          Manage employee access in Working environment. Disabling desktop actions stops active Linux computers.
        </p>
      </div>
      <CompanyComputerPolicy org={org} />
    </>
  )
}
const tabs = [
  'Overview',
  'Environment',
  'Performance',
  'Storage',
  'Applications',
  'Network',
  'Browser',
  'Lifecycle',
  'Security',
  'Backups',
  'Temporary',
  'Activity',
  'Diagnostics',
  'Advanced',
] as const
export type SettingsPage = (typeof tabs)[number]
const numbers = [
  ['cpu', 'CPU cores', 1, 16],
  ['memory', 'RAM (MiB)', 512, 16384],
  ['storage', 'Storage (GiB)', 1, 1024],
  ['idleMinutes', 'Idle minutes', 1, 1440],
  ['priority', 'Priority', 0, 10],
] as const
const totals = [
  ['active', 'Active desktops', 1, 64],
  ['cpu', 'CPU cores', 1, 256],
  ['memory', 'RAM (MiB)', 512, 1048576],
  ['storage', 'Storage (GiB)', 1, 1024],
] as const

export function DesktopSettings({
  org,
  person,
  session,
  close,
  initial = 'Overview',
}: {
  org: Org
  person: Employee
  session: Session
  initial?: SettingsPage
  close: () => void
}) {
  const { status, submit, busy, issue, lease } = session
  const s = status!
  const [tab, setTab] = useState<SettingsPage>(initial)
  const remote = useRemoteHost()
  const pc = org.computers.find((c) => c.employeeId === person.id)
  const [name, rename] = useState(pc?.name || '')
  const [proposal, propose] = useState<Allocation>()
  const [host, setHost] = useState<WorkstationHost>()
  const pane = useRef<HTMLDivElement>(null)
  const plan = s.plan?.resolved
  useEffect(() => {
    let alive = true
    if (s.revision != null)
      void computer(org.id, person.id, { op: 'fleet' }).then(
        (reply) => {
          if (alive) setHost(reply.host)
        },
        () => {},
      )
    return () => {
      alive = false
    }
  }, [org.id, person.id, s.revision])
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = 0
  }, [tab])
  const advance = (suggestion?: Allocation) => {
    propose(suggestion)
    setTab('Environment')
  }
  const saveName = () => {
    if (!name.trim() || name.length > 72 || secondary || !pc) return
    edit((o) => {
      if (o.id !== org.id) return
      const record = o.computers.find((c) => c.id === pc.id && c.employeeId === person.id)
      if (record) {
        record.name = name.trim()
        record.config = { ...record.config, alias: record.name }
        log(o, 'Renamed computer', 'Computer', person.id)
      }
    })
    rename(name.trim())
  }

  const [hardware, setHardware] = useState<Hardware>(s.hardware)
  const [limits, setLimits] = useState<ComputerLimits>(s.limits)

  const [target, setTarget] = useState('')
  const [confirm, setConfirm] = useState('')
  const [file, setFile] = useState('')
  const stopped = !s.running && ['Unprovisioned', 'Stopped', 'Error'].includes(s.state)
  const locked = !!busy || s.private
  const submitLimits = async (type: 'configure' | 'limits') => {
    const result = await submit(type === 'limits' ? { op: 'limits', limits } : { op: 'configure', hardware })
    if (!result) return
    if (type === 'limits') setLimits(result.status.limits)
    else setHardware(result.status.hardware)
    toast('Computer settings saved.')
  }
  function upload(f: File) {
    try {
      checkUpload(f.name)
    } catch {
      toast('Choose a visible file name without slashes or control characters.')
      return
    }
    confirmAction(
      'Copy ' + f.name + ' to ' + person.name + '?',
      'This adds a copy to Documents on the employee desktop. Only upload approved material. Existing files cannot be overwritten.',
      () => {
        void encode(f).then(
          async (content) => {
            if (await submit({ op: 'write', path: 'Documents/' + f.name, content, lease }))
              toast('File copied to Documents.')
          },
          () => toast('Choose a readable file up to 4 MiB.'),
        )
      },
    )
  }
  return (
    <Dialog title={person.name + ' · Computer settings'} width={850} onClose={close}>
      <div className="ro-desk-config">
        <nav aria-label="Computer settings sections">
          {tabs.map((name) => (
            <button
              key={name}
              aria-current={tab === name ? 'page' : undefined}
              onClick={() => {
                propose(undefined)
                setTab(name)
              }}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="stack" ref={pane}>
          <h3>{tab}</h3>
          {issue && (
            <p role="alert" className="ro-desk-alert">
              {issue}
            </p>
          )}

          {tab === 'Overview' && (
            <>
              {measures(s)}
              {pc && !secondary && (
                <div className="row wf-name">
                  <label className="field grow">
                    Computer name
                    <input maxLength={72} value={name} onChange={(e) => rename(e.target.value)} />
                  </label>
                  <button
                    className="btn"
                    disabled={locked || !name.trim() || name.trim() === pc.name}
                    onClick={saveName}
                  >
                    Rename
                  </button>
                </div>
              )}
              {detail('Assigned to', person.name + ' · ' + person.role)}
              {detail('Status', s.sleeping && s.state === 'Stopped' ? 'Sleeping' : s.state)}
              {detail(
                'Provider',
                s.provider + (remote == null ? '' : remote ? ' · Remote host' : ' · Local host'),
              )}
              {detail('Operating environment', describe(s))}
              {detail(
                'Computer profile',
                plan
                  ? (s.plan?.desired.profile === 'automatic' ? 'Automatic · ' : '') + plan.profile
                  : 'Existing configuration',
              )}
              {detail('Lifecycle', desktopModes[s.hardware.mode])}
              {plan?.estimatedHourlyCost != null &&
                detail('Configured hourly estimate', String(plan.estimatedHourlyCost))}
              {s.activeApps?.length ? detail('Active applications', s.activeApps.join(', ')) : null}
              {s.pending && (
                <p className="ro-desk-alert">
                  This employee’s preferences differ from the current computer. Review them in Environment.
                </p>
              )}
              {s.reason && <p>{s.reason}</p>}
              {s.resources?.advice && (
                <button className="btn" onClick={() => setTab('Performance')}>
                  Review suggestion · {s.resources.advice.title}
                </button>
              )}
              {s.plan?.blocked.map((reason, i) => (
                <p key={i} role="alert" className="ro-desk-alert">
                  {reason}
                </p>
              ))}
              {s.plan?.explanation && (
                <details>
                  <summary>Why this setup?</summary>
                  <p>{s.plan.explanation}</p>
                  {s.plan.limitations.map((item, i) => (
                    <p key={i} className="muted">
                      {item}
                    </p>
                  ))}
                </details>
              )}
              {s.state === 'Unprovisioned' && (
                <button
                  className="btn"
                  disabled={locked || !!s.plan?.blocked.length || org.settings.employeeDesktop !== true}
                  onClick={() => void submit({ op: 'provision' })}
                >
                  Provision without starting
                </button>
              )}
            </>
          )}
          {tab === 'Performance' && <Performance session={session} edit={advance} />}
          {tab === 'Environment' && s.revision != null && (
            <Environment
              key={s.revision}
              org={org}
              person={person}
              session={session}
              proposal={proposal}
              host={host}
            />
          )}
          {tab === 'Environment' && s.revision == null && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                void submitLimits('configure')
              }}
            >
              {!stopped && <p className="muted">Shut down this computer before changing hardware.</p>}
              <fieldset disabled={locked || !stopped} className="ob-pair">
                <label className="field">
                  Power policy
                  <select
                    value={hardware.mode}
                    onChange={(e) => setHardware({ ...hardware, mode: e.target.value as Hardware['mode'] })}
                  >
                    {Object.entries(desktopModes).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {numbers.map(([key, label, min, max]) => (
                  <label className="field" key={key}>
                    {label}
                    <input
                      type="number"
                      min={min}
                      max={max}
                      required
                      value={Number.isNaN(hardware[key]) ? '' : hardware[key]}
                      onChange={(e) => setHardware({ ...hardware, [key]: e.target.valueAsNumber })}
                    />
                  </label>
                ))}
              </fieldset>
              <p className="muted">
                These values override employee provisioning defaults. Disk capacity is a scheduling budget. Monitor
                actual usage in Storage.
              </p>
              <button className="btn" disabled={locked || !stopped}>
                Apply hardware
              </button>
            </form>
          )}

          {tab === 'Applications' && (
            <ApplicationManager session={session} close={close} browse={person.permissions?.browse !== false} />
          )}
          {tab === 'Temporary' && (
            <TemporarySettings key={org.id + '-' + person.id} org={org} person={person} session={session} />
          )}
          {tab === 'Diagnostics' && <Diagnostics session={session} host={host} />}
          {tab === 'Lifecycle' && (
            <>
              {detail('Start behavior', desktopModes[s.hardware.mode])}
              {detail(
                'Idle timeout',
                s.hardware.mode === 'automatic' ? s.hardware.idleMinutes + ' min' : 'Not active',
              )}
              {s.lastActive && detail('Last activity', new Date(s.lastActive).toLocaleString())}
              <p>
                On demand starts the computer for approved work. An idle shutdown releases CPU and memory. Saved
                files remain in the employee’s home folder. Open applications and unsaved work do not survive
                shutdown.
              </p>
              <p className="muted">
                Always running uses host capacity between assignments. Availability still depends on host limits
                and company policy.
              </p>
              <button className="btn" onClick={() => advance()}>
                Edit startup and idle settings
              </button>
            </>
          )}
          {tab === 'Storage' && (
            <>
              {detail('Home folder', bytes(s.storage))}
              {detail('Storage budget', s.hardware.storage + ' GiB')}
              {detail('Enforcement', host?.capabilities?.hardStorageQuota ? 'Hard quota' : 'Monitored budget')}
              {s.resources?.host?.diskFreeMiB != null &&
                detail('Free host disk', bytes(s.resources.host.diskFreeMiB * 2 ** 20))}
              <p className="muted">
                This employee’s private home persists after shutdown. Shared copies appear in Shared. Review access
                to Company Drive separately in Files.
              </p>
              <button className="btn" onClick={() => setTab('Backups')}>
                Manage backups
              </button>

              {s.running ? (
                <button className="btn" onClick={() => setFile('picker')} disabled={locked}>
                  <FolderOpen />
                  Browse computer files
                </button>
              ) : (
                <p className="muted">Start the computer to browse its files.</p>
              )}
              {lease ? (
                <label className="field">
                  <span className="row">
                    <Upload />
                    Upload to Documents
                  </span>
                  <input
                    type="file"
                    disabled={locked}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) upload(file)
                      e.target.value = ''
                    }}
                  />
                </label>
              ) : (
                <p className="muted">Take control to upload an approved file.</p>
              )}
            </>
          )}
          {tab === 'Browser' && (
            <>
              {detail(
                'Browser profile',
                plan?.browser === 'none' ? 'No browser in this setup' : 'Private employee home',
              )}
              {detail(
                'Browser access',
                person.permissions?.browse === false ? 'Blocked' : 'Subject to network policy',
              )}
              {plan?.browser !== 'none' && (
                <>
                  <p>
                    Firefox keeps supported sessions and preferences with this computer. Downloads may contain
                    sensitive information. Check the active account directly in Firefox and use its settings to
                    manage cookies, history and downloads.
                  </p>
                  {lease && (
                    <button
                      className="btn"
                      disabled={locked || person.permissions?.browse === false}
                      onClick={async () => {
                        const privateResult = await submit({ op: 'private', enabled: true, lease })
                        if (privateResult?.status.private) {
                          close()
                          await submit({ op: 'app', app: 'browser', lease })
                        }
                      }}
                    >
                      Open Firefox in private input
                    </button>
                  )}

                  <p>
                    Take control, turn on Private input and focus the login field. Sign in manually or select an
                    approved Vault login on a local host. Complete MFA yourself and close any sensitive screens
                    before returning control.
                  </p>
                </>
              )}
            </>
          )}
          {tab === 'Network' && <GuestNetwork org={org} person={person} session={session} />}

          {tab === 'Security' && (
            <>
              {detail('Hermes desktop actions', org.settings.employeeDesktop === true ? 'Enabled' : 'Disabled')}
              {detail('Employee desktop preference', desktopModes[person.profile?.desktopMode || 'automatic'])}
              {detail('Computer access', person.permissions?.computer === false ? 'Blocked' : 'Subject to policy')}
              {detail('File access', person.permissions?.files === false ? 'Blocked' : 'Subject to policy')}
              {detail('Guest connection', s.network?.status?.state || 'Not reported')}
              {detail(
                'Desktop control',
                lease
                  ? 'This window'
                  : s.state === 'Owner controlling'
                    ? 'Another window'
                    : 'Exclusive owner lease required',
              )}
              <p>
                Computer images share the runtime kernel. Use trusted software on an isolated host. The application
                manager uses approved packages only. Private input hides frames from other viewers until you return
                control.
              </p>
              {detail('Managed browser', person.permissions?.browse === false ? 'Disabled' : 'Subject to policy')}
              <ComputerPolicySummary org={org} person={person} />
              <p className="muted">
                Manage employee permissions in the employee profile. Grant access to individual logins in Vault.
              </p>
            </>
          )}
          {tab === 'Backups' && (
            <>
              <p className="muted">
                Shut down before creating or restoring a snapshot. Snapshots include saved home files and may
                contain sensitive account data. A restore replaces current files and restores the saved
                configuration if available. RunOrgs creates a rollback point first.
              </p>
              <button
                className="btn"
                disabled={locked || s.state !== 'Stopped'}
                onClick={() => void submit({ op: 'snapshot' })}
              >
                Create snapshot
              </button>
              {!s.snapshots.length && <p className="muted">No snapshots yet.</p>}
              {s.snapshots.map((p) => (
                <div className="row" key={p.id}>
                  <span className="grow">
                    {new Date(p.at).toLocaleString()} · {p.auto ? 'Auto' : 'Manual'}
                    {p.verified ? ' · Verified' : ''}
                    {p.revision != null ? ' · Revision ' + p.revision : ''}
                    {p.bytes != null ? ' · ' + bytes(p.bytes) : ''}
                  </span>
                  <IconButton
                    label="Restore snapshot"
                    disabled={locked || s.state !== 'Stopped'}
                    onClick={() =>
                      confirmAction(
                        'Restore this snapshot?',
                        'This replaces the employee’s saved home files and restores the saved computer configuration when available. RunOrgs creates a rollback point first.',
                        () => void submit({ op: 'restore', id: p.id }),
                      )
                    }
                  >
                    <RotateCw />
                  </IconButton>
                  <IconButton
                    label="Delete snapshot"
                    disabled={locked || s.state !== 'Stopped'}
                    onClick={() =>
                      confirmAction(
                        'Delete snapshot?',
                        'This recovery point will no longer be available.',
                        () => void submit({ op: 'deleteSnapshot', id: p.id }),
                      )
                    }
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              ))}
            </>
          )}
          {tab === 'Activity' && (
            <>
              {s.usage && (
                <>
                  <h4>Allocated resources</h4>
                  {detail('Total time online', Math.floor(s.usage.seconds).toLocaleString() + ' s')}
                  {detail('CPU allocation', Math.floor(s.usage.cpuSeconds).toLocaleString() + ' core-seconds')}
                  {detail(
                    'Memory allocation',
                    Math.floor(s.usage.memoryMiBSeconds).toLocaleString() + ' MiB-seconds',
                  )}
                  <h4>Recent events</h4>
                </>
              )}
              {s.activity.map((a, i) => (
                <div key={i} className="ro-desk-detail">
                  <small className="muted">{new Date(a.at).toLocaleString()}</small>
                  <p>{a.detail}</p>
                </div>
              ))}
              {!s.activity.length && <p className="muted">No recorded activity.</p>}
            </>
          )}
          {tab === 'Advanced' && (
            <>
              {s.resources && <HostSettings session={session} />}
              <div className="row">
                <label className="field grow">
                  Container ID
                  <input readOnly value={s.container} onFocus={(e) => e.currentTarget.select()} />
                </label>
                <IconButton
                  label="Copy container ID"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(s.container)
                      toast('Container ID copied.')
                    } catch {
                      toast('Select the container ID to copy it manually.')
                    }
                  }}
                >
                  <Copy />
                </IconButton>
              </div>
              <p className="muted">
                Shut down the computer before taking an offline backup on the execution host.
              </p>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitLimits('limits')
                }}
              >
                <p>Resource limits for {org.name}</p>
                <fieldset disabled={locked} className="ob-pair">
                  {totals.map(([key, label, min, max]) => (
                    <label className="field" key={key}>
                      {label}
                      <input
                        type="number"
                        min={min}
                        max={max}
                        required
                        value={Number.isNaN(limits[key]) ? '' : limits[key]}
                        onChange={(e) => setLimits({ ...limits, [key]: e.target.valueAsNumber })}
                      />
                    </label>
                  ))}
                </fieldset>
                <button className="btn" disabled={locked}>
                  Save organization limits
                </button>
              </form>
              <button
                className="btn danger"
                disabled={!!busy || !s.running}
                onClick={() =>
                  confirmAction(
                    'Force stop?',
                    'Unsaved changes will be lost. Use this only if graceful shutdown failed.',
                    () => void submit({ op: 'forceStop' }),
                  )
                }
              >
                Force stop
              </button>
              <details>
                <summary>Copy hardware to another employee</summary>
                <p className="muted">
                  Choose a teammate without a provisioned computer. Their new home is empty. Files, accounts and
                  browser sessions stay separate.
                </p>
                <label className="field">
                  Recipient
                  <select value={target} onChange={(e) => setTarget(e.target.value)}>
                    <option value="">Choose employee</option>
                    {org.employees
                      .filter(
                        (e) =>
                          e.id !== person.id &&
                          !e.archived &&
                          !e.paused &&
                          e.profile?.desktopMode !== 'none' &&
                          e.permissions?.computer !== false,
                      )
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  className="btn"
                  disabled={locked || !target || org.settings.employeeDesktop !== true}
                  onClick={() =>
                    confirmAction(
                      'Provision a clean computer?',
                      'Copy the current hardware settings and create an empty home folder for the selected employee.',
                      () =>
                        void submit({ op: 'duplicate', target }).then((r) => {
                          if (r) toast('Computer provisioned.')
                        }),
                    )
                  }
                >
                  Copy hardware
                </button>
              </details>
              <details>
                <summary>Terminate computer</summary>
                <p className="muted">
                  The employee’s computer, private files and recovery points may be permanently lost. Type{' '}
                  {person.name} to confirm.
                </p>
                <input
                  aria-label="Confirm employee name"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
                <button
                  className="btn danger"
                  disabled={locked || s.state !== 'Stopped' || confirm !== person.name}
                  onClick={() =>
                    confirmAction(
                      'Terminate computer?',
                      'This action is permanent.',
                      () => void submit({ op: 'terminate', confirm }),
                    )
                  }
                >
                  Terminate
                </button>
              </details>
            </>
          )}
        </div>
      </div>
      {file === 'picker' && (
        <DrivePicker
          orgId={org.id}
          employeeId={person.id}
          onClose={() => setFile('')}
          onSelect={(item) => setFile(item.path)}
        />
      )}
      {file && file !== 'picker' && (
        <DriveViewer orgId={org.id} employeeId={person.id} path={file} onClose={() => setFile('')} />
      )}
    </Dialog>
  )
}
