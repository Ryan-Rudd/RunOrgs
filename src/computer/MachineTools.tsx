import { useState } from 'react'
import { toast, confirmAction } from '../store'
import { downloadBlob } from '../resources/documentIO'
import type { ComputerStatus, WorkstationHost } from '../runtime/computer'
import { hostSafetySchema, type HostSafety, type Allocation, type ResourceAction } from '../workstations/resources'
import type { Session } from './desktopSession'

export const bytes = (n: number) =>
  n >= 2 ** 30
    ? (n / 2 ** 30).toFixed(1) + ' GiB'
    : n >= 2 ** 20
      ? (n / 2 ** 20).toFixed(1) + ' MiB'
      : n >= 1024
        ? (n / 1024).toFixed(1) + ' KiB'
        : n + ' B'
const mib = (n: number) => bytes(n * 2 ** 20)
const allocation = (p?: Allocation) => (p ? p.cpu + ' CPU · ' + mib(p.memory) : 'Not reported')
const shortTime = (n: number) => new Date(n).toLocaleString()
export function detail(label: string, value: string | number) {
  return (
    <div className="row ro-desk-detail">
      <span className="grow muted">{label}</span>
      <span>{value}</span>
    </div>
  )
}
export function stopped(s: ComputerStatus) {
  return !s.running && ['Unprovisioned', 'Stopped', 'Error'].includes(s.state)
}
export function measures(s: ComputerStatus) {
  const reading = s.running ? (s.memory > 0 ? undefined : 'Measuring…') : 'Offline'
  return (
    <div className="wf-measures">
      <div>
        <span>CPU in use</span>
        <b>{reading ?? s.cpu.toFixed(1) + '%'}</b>
      </div>
      <div>
        <span>Memory in use</span>
        <b>{reading ?? bytes(s.memory)}</b>
      </div>
      <div>
        <span>Home storage</span>
        <b>{bytes(s.storage)}</b>
      </div>
    </div>
  )
}

export function Performance({ session, edit }: { session: Session; edit: (proposal?: Allocation) => void }) {
  const s = session.status!,
    r = s.resources,
    host = r?.host
  const busy = !!session.busy || s.private
  const advice = r?.advice
  const report = (action: ResourceAction, id: string) =>
    void session.submit({ op: 'feedback', id, action }).then((res) => {
      if (res) toast('Recommendation preference saved.')
    })
  return (
    <>
      {measures(s)}
      <p className="muted">
        A fully used CPU core reads 100%. Capacity limits describe what may be used.{' '}
        {r?.sampledAt ? 'Last measured ' + shortTime(r.sampledAt) + '.' : ''}
      </p>
      {s.running && r && detail('Current limits', allocation(r.allocated))}
      {detail('Preferred', allocation(s.hardware))}
      {r && (
        <>
          {detail(
            'Approved range',
            r.policy.minCpu +
              '–' +
              r.policy.maxCpu +
              ' CPU · ' +
              mib(r.policy.minMemory) +
              '–' +
              mib(r.policy.maxMemory),
          )}
          {detail('Scaling', r.policy.scaling + (r.policy.burst ? ' · bursts allowed' : ''))}
          {detail('Scheduling priority', s.hardware.priority)}
          {detail('Intensive work limit', r.policy.maxIntensive)}
          {r.waiting && <p className="ro-desk-alert">{r.waiting}</p>}
          {r.deferred && <p className="ro-desk-alert">{r.deferred}</p>}
          {r.latest && (
            <p className="muted">
              {shortTime(r.latest.at)} · {r.latest.reason}
            </p>
          )}
        </>
      )}
      <div className="row wf-controls">
        <button className="btn" onClick={() => edit()}>
          Edit performance settings
        </button>
        {r?.policy.burst && s.running && (
          <button
            disabled={busy}
            className="btn"
            onClick={() =>
              void session.submit({ op: 'boost' }).then((result) => {
                if (result) toast(result.status.resources?.latest?.reason || 'Boost requested.')
              })
            }
          >
            Request temporary boost
          </button>
        )}
      </div>
      {advice && (
        <section className="stack wf-box" aria-label="Computer recommendation">
          <h4>{advice.title}</h4>
          <p>{advice.evidence}</p>
          <p>Benefit · {advice.benefit}</p>
          <p>Tradeoff · {advice.tradeoff}</p>
          <p>{advice.expense}</p>
          {detail('Requires restart', advice.restart ? 'Yes' : 'No')}
          {detail('Requires migration', advice.migration ? 'Yes' : 'No')}
          {advice.proposed && detail('Suggested size', allocation(advice.proposed))}
          <div className="row wf-controls">
            <button className="btn" disabled={busy} onClick={() => edit(advice.proposed)}>
              Review changes
            </button>
            <button className="btn" disabled={busy} onClick={() => report('keep', advice.id)}>
              Keep current
            </button>
            <button className="btn" disabled={busy} onClick={() => report('dismiss', advice.id)}>
              Dismiss
            </button>
            <button className="btn" disabled={busy} onClick={() => report('disable', advice.id)}>
              Disable similar suggestions
            </button>
          </div>
        </section>
      )}
      {r?.suppressed.map((id) => (
        <button key={id} disabled={busy} className="btn" onClick={() => report('restore', id)}>
          Restore {id} suggestions
        </button>
      ))}
      {host ? (
        <>
          <h4>Execution host</h4>
          {host.physical && detail('Physical host', allocation(host.physical))}
          {detail(s.provider + ' capacity', allocation(host.provider))}
          {detail('Scheduling budget', allocation(host.usable))}
          {detail('Reserved across host', allocation(r.global))}
          {detail('Reserved for this company', allocation(r.company))}
          {host.availableMemory != null && detail('Available memory', mib(host.availableMemory))}
          {host.memoryPressure && detail('Memory pressure', host.memoryPressure)}
          {host.diskFreeMiB != null && detail('Available disk', mib(host.diskFreeMiB))}
          {host.warning && <p className="ro-desk-alert">{host.warning}</p>}
          <p className="muted">Checked {shortTime(host.at)}</p>
        </>
      ) : (
        <p className="muted">Host capacity is unavailable.</p>
      )}
      {r && r.recent.length > 0 && (
        <details>
          <summary>Recent measurements</summary>
          <table className="wf-samples">
            <thead>
              <tr>
                <th>Time</th>
                <th>Work</th>
                <th>CPU</th>
                <th>Memory</th>
                <th>Storage</th>
              </tr>
            </thead>
            <tbody>
              {r.recent
                .slice(-16)
                .reverse()
                .map((x, i) => (
                  <tr key={i}>
                    <td>{new Date(x.at).toLocaleTimeString()}</td>
                    <td>{x.workload}</td>
                    <td>{x.cpu.toFixed(1)}%</td>
                    <td>{bytes(x.memory)}</td>
                    <td>{bytes(x.storage)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  )
}

const protections: [keyof HostSafety, string, number, number, number][] = [
  ['reserveCpu', 'Reserved CPU cores', 0, 256, 0.5],
  ['reserveMemory', 'Reserved memory (MiB)', 128, 1048576, 1],
  ['minDiskMiB', 'Minimum free disk (MiB)', 256, 1048576, 1],
  ['maxStarting', 'Concurrent starts', 1, 8, 1],
  ['maxIntensive', 'Intensive work limit', 1, 64, 1],
]
export function HostSettings({ session }: { session: Session }) {
  const r = session.status!.resources!
  const [safety, setSafety] = useState<HostSafety>(r.safety)
  const host = r.host
  const invalid =
    !!host && (safety.reserveCpu >= host.provider.cpu || safety.reserveMemory >= host.provider.memory)
  const apply = () => {
    if (!hostSafetySchema.safeParse(safety).success || invalid) return
    confirmAction(
      'Update host safety margins?',
      'These controls affect available capacity across companies on this host. Waiting work may be delayed.',
      async () => {
        const result = await session.submit({ op: 'safety', safety })
        if (result?.status.resources) {
          setSafety(result.status.resources.safety)
          toast('Host safety settings saved.')
        }
      },
    )
  }
  return (
    <details>
      <summary>Host safety margins</summary>
      <p>Leave room for the operating system and other applications. These limits affect more than one company.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          apply()
        }}
      >
        <fieldset disabled={!!session.busy || session.status?.private} className="ob-pair">
          {protections.map(([key, name, min, max, step]) => (
            <label key={key} className="field">
              {name}
              <input
                type="number"
                min={min}
                max={max}
                step={step}
                required
                value={Number.isFinite(safety[key]) ? safety[key] : ''}
                onChange={(e) => setSafety({ ...safety, [key]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </fieldset>
        {invalid && (
          <p className="ro-desk-alert" role="alert">
            Reserve less than the runtime’s full capacity.
          </p>
        )}
        <button className="btn" disabled={!!session.busy || session.status?.private || invalid}>
          Save host limits
        </button>
      </form>
    </details>
  )
}

// Explicit allowlist. Free-form errors, event text, hostnames, IDs, digests,
// employee data, account information, traffic and frame data are excluded from this export.
export function diagnosticReport(s: ComputerStatus) {
  const r = s.resources,
    a = s.actual
  return JSON.stringify(
    {
      state: s.state,
      hasError: !!s.error,
      running: s.running,
      paused: s.paused,
      revision: s.revision,
      cpuPercent: s.running && s.memory ? s.cpu : undefined,
      memoryBytes: s.running && s.memory ? s.memory : undefined,
      storageBytes: s.storage,
      limitCpu: s.hardware.cpu,
      limitMemoryMiB: s.hardware.memory,
      startupMs: a?.startupMs ?? r?.startupMs,
      activeCount: r?.company.active,
      waitCount: r?.waits,
      failures: r?.failures,
      boostCount: r?.boosts,
      launchCount: r?.launches,
      snapshots: s.snapshots.length,
      availableDiskMiB: r?.host?.diskFreeMiB,
      samples: r?.recent
        .slice(-12)
        .map((x) => ({ cpuPercent: x.cpu, memoryBytes: x.memory, storageBytes: x.storage, oom: x.oom })),
    },
    null,
    2,
  )
}

export function Diagnostics({ session, host }: { session: Session; host?: WorkstationHost }) {
  const s = session.status!,
    r = s.resources
  const ms = s.actual?.startupMs ?? r?.startupMs
  const locked = !!session.busy || s.private
  return (
    <>
      {detail('Status', s.state)}
      {detail('Host connection', s.provider)}
      {s.actual?.startedAt && detail('Last startup', shortTime(s.actual.startedAt))}
      {ms != null && detail('Startup duration', (ms / 1000).toFixed(2) + ' s')}
      {r?.host?.memoryPressure && detail('Memory pressure', r.host.memoryPressure)}
      {r?.host?.diskFreeMiB != null && detail('Available disk', mib(r.host.diskFreeMiB))}
      {r && detail('Workload', r.workload)}
      {r && detail('Boosts · waits · failures', [r.boosts, r.waits, r.failures].join(' · '))}
      {r?.latest && (
        <p>
          {shortTime(r.latest.at)} · {r.latest.reason}
        </p>
      )}
      {s.network?.status && detail('Guest network', s.network.status.state)}
      {s.actual?.apps && detail('Verified applications', s.actual.apps.length)}
      {host?.capabilities &&
        detail('Live CPU changes', host.capabilities.liveCpu ? 'Supported' : 'Restart required')}
      {host?.capabilities &&
        detail('Live memory increases', host.capabilities.liveMemoryIncrease ? 'Supported' : 'Restart required')}
      {s.reason && <p>{s.reason}</p>}
      <div className="row wf-controls">
        <button className="btn" disabled={locked} onClick={session.reconnect}>
          Check status
        </button>
        <button
          disabled={locked || !stopped(s)}
          className="btn"
          onClick={() =>
            confirmAction(
              'Check and repair this computer?',
              'The host will verify the stopped environment and attempt recovery. Save a backup first when one is available.',
              async () => {
                const reply = await session.submit({ op: 'repair' })
                if (reply) toast('Repair check finished. Review the current status.')
              },
            )
          }
        >
          Repair computer
        </button>
        <button
          className="btn"
          disabled={locked}
          onClick={() =>
            downloadBlob('RunOrgs-computer.json', new Blob([diagnosticReport(s)], { type: 'application/json' }))
          }
        >
          Export diagnostics
        </button>
      </div>
      <p className="muted">
        Shut down before repair. The diagnostic export includes counters and measurements without account details,
        files, images or event descriptions.
      </p>
      <details>
        <summary>Host setup</summary>
        <p>
          Start Docker Desktop or Docker Engine on the execution host. From the RunOrgs repository, use{' '}
          <code>npm run computer:build</code> to prepare the default image.
        </p>
      </details>
    </>
  )
}
