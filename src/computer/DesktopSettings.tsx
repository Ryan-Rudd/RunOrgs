import { DesktopDomains } from '../operations/DesktopDomains'
import { useState } from 'react'
import { Copy, FolderOpen, RotateCw, Trash2, Upload } from 'lucide-react'
import { Dialog, IconButton } from '../ui'
import { edit, toast, confirmAction } from '../store'
import { log, type Org, type Employee } from '../model'
import { desktopModes } from '../people/DesktopFields'
import { encode, checkUpload } from '../resources/DriveContent'
import { DrivePicker, DriveViewer } from '../resources/DrivePreview'
import type { Application, ComputerLimits, Hardware } from '../runtime/computer'
import type { Session } from './desktopSession'

export const bytes = (n: number) =>
  n >= 2 ** 30 ? (n / 2 ** 30).toFixed(1) + ' GiB' : (n / 2 ** 20).toFixed(1) + ' MiB'

export function DesktopAccess({ org, enabled }: { org: Org; enabled: () => void }) {
  const allowed = org.settings.employeeDesktop === true
  return (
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
  )
}
const tabs = [
  'Overview',
  'Hardware',
  'Operating system',
  'Applications',
  'Storage',
  'Accounts',
  'Network',
  'Permissions',
  'Snapshots',
  'Activity',
  'Advanced',
] as const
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
}: {
  org: Org
  person: Employee
  session: Session
  close: () => void
}) {
  const { status, submit, busy, issue, lease } = session
  const s = status!
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview')
  const [hardware, setHardware] = useState<Hardware>(s.hardware)
  const [limits, setLimits] = useState<ComputerLimits>(s.limits)
  const [apps, setApps] = useState<Application[]>()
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
  async function manageApp(item: Application, op: 'installApp' | 'removeApp' | 'app') {
    if (!lease || locked) return
    const result = await submit({ op, app: item.id, lease })
    if (!result) return
    if (op === 'app') {
      close()
      return
    }
    const list = await submit({ op: 'apps' })
    setApps(list?.apps)
    const updated = list?.apps?.find((a) => a.id === item.id)
    if (updated && updated.installed === (op === 'installApp') && (op === 'removeApp' || !updated.updateAvailable))
      toast(item.name + (op === 'installApp' ? ' installed.' : ' removed.'))
    else toast('Could not verify the change. Refresh the application list.')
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
  const detail = (label: string, value: string | number) => (
    <div className="row ro-desk-detail">
      <span className="grow muted">{label}</span>
      <span>{value}</span>
    </div>
  )
  return (
    <Dialog title={person.name + ' · Computer settings'} width={750} onClose={close}>
      <div className="ro-desk-config">
        <nav>
          {tabs.map((name) => (
            <button
              key={name}
              aria-current={tab === name ? 'page' : undefined}
              onClick={() => {
                setTab(name)
                if (name === 'Applications' && s.running)
                  void submit({ op: 'apps' }).then((result) => setApps(result?.apps))
              }}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="stack">
          <h3>{tab}</h3>
          {issue && (
            <p role="alert" className="ro-desk-alert">
              {issue}
            </p>
          )}
          {tab === 'Overview' && (
            <>
              {detail('Status', s.state)}
              {detail('Provider', s.provider)}
              {detail('Computer', desktopModes[s.hardware.mode])}
              {detail('CPU', s.running && !s.memory ? 'Measuring…' : s.cpu.toFixed(1) + '%')}
              {detail('Memory', s.running && !s.memory ? 'Measuring…' : bytes(s.memory))}
              {detail('Persistent storage', bytes(s.storage))}
              {s.state === 'Unprovisioned' && (
                <button className="btn" disabled={locked} onClick={() => void submit({ op: 'provision' })}>
                  Provision without starting
                </button>
              )}
              <p className="muted">
                Start Docker Desktop or Engine on the host, then build the desktop image with{' '}
                <code>npm run computer:build</code> from the RunOrgs repository.
              </p>
            </>
          )}
          {tab === 'Hardware' && (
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
          {tab === 'Operating system' && (
            <>
              {detail('Platform', s.provider)}
              <p>
                {s.provider.toLowerCase().includes('kata')
                  ? 'Linux container running with Kata. Confirm isolation requirements on the execution host.'
                  : 'Linux desktop in a Docker container. Containers share the execution host kernel. Use a dedicated host for sensitive work.'}
              </p>
              <p className="muted">
                Saved home files and profiles persist. Shutdown releases compute and does not preserve application
                memory.
              </p>
            </>
          )}
          {tab === 'Applications' && (
            <>
              {!s.running ? (
                <p className="muted">Start the desktop to inspect installed applications.</p>
              ) : apps?.length ? (
                apps.map((a) => (
                  <div className="row ro-desk-detail" key={a.id}>
                    <div className="grow">
                      <strong>
                        {a.name} · {a.version}
                      </strong>
                      <p className="muted">
                        {a.publisher} · {bytes(a.size)}
                      </p>
                      {(a.optional || a.installed === false) && (
                        <small>
                          <span>
                            {a.updateAvailable
                              ? 'Update required'
                              : a.installed === false
                                ? 'Available offline'
                                : 'Installed'}
                          </span>
                          {' · '}Employee files and display
                        </small>
                      )}
                    </div>
                    {(a.optional || a.installed === false) && lease && (
                      <>
                        {a.installed !== false && (
                          <button
                            className="btn"
                            disabled={locked || a.updateAvailable}
                            onClick={() => void manageApp(a, 'app')}
                          >
                            Open
                          </button>
                        )}
                        {(a.installed === false || a.updateAvailable) && (
                          <button
                            disabled={locked}
                            className="btn"
                            onClick={() => void manageApp(a, 'installApp')}
                          >
                            {a.updateAvailable ? 'Update' : 'Install'}
                          </button>
                        )}
                        {a.installed !== false && (
                          <button
                            className="btn"
                            disabled={locked}
                            onClick={() =>
                              confirmAction(
                                'Remove ' + a.name + '?',
                                'Close the application and save any open documents before removing this package.',
                                () => void manageApp(a, 'removeApp'),
                              )
                            }
                          >
                            Remove
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))
              ) : (
                <p className="muted">{busy ? 'Reading installed applications…' : 'No inventory available.'}</p>
              )}
              {!lease && s.running && (
                <p className="muted">Take control in focused view to manage optional applications.</p>
              )}
              <p className="muted">
                Optional applications come from the approved offline catalog. Rebuild the desktop image on the host
                to update the catalog and built-in packages.
              </p>
              {s.running && (
                <button
                  type="button"
                  className="btn"
                  disabled={locked}
                  onClick={() => void submit({ op: 'apps' }).then((result) => setApps(result?.apps))}
                >
                  Refresh applications
                </button>
              )}
            </>
          )}
          {tab === 'Storage' && (
            <>
              {detail('Home folder', bytes(s.storage))}
              {detail('Storage budget', s.hardware.storage + ' GiB')}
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
          {tab === 'Accounts' && (
            <p>
              Take control, turn on Private input and focus the login field. Sign in manually or select an approved
              Vault login on a local host. Complete MFA yourself and close any sensitive screens before returning
              control.
            </p>
          )}
          {tab === 'Network' && <DesktopDomains />}
          {tab === 'Permissions' && (
            <>
              {detail('Hermes desktop actions', org.settings.employeeDesktop === true ? 'Enabled' : 'Disabled')}
              {detail('Employee desktop preference', desktopModes[person.profile?.desktopMode || 'automatic'])}
              {detail('Managed browser', person.permissions?.browse === false ? 'Disabled' : 'Subject to policy')}
              <p className="muted">
                Manage employee permissions in the employee profile. Grant access to individual logins in Vault.
              </p>
            </>
          )}
          {tab === 'Snapshots' && (
            <>
              <p className="muted">
                Shut down before creating or restoring a snapshot. Snapshots include saved home files and may
                contain sensitive account data.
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
                  </span>
                  <IconButton
                    label="Restore snapshot"
                    disabled={locked || s.state !== 'Stopped'}
                    onClick={() =>
                      confirmAction(
                        'Restore this snapshot?',
                        'This replaces the employee’s current home folder with the selected version. Back up current files first.',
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
