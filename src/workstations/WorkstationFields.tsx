import { useEffect, useState } from 'react'
import { Monitor } from 'lucide-react'
import type { Employee, Org } from '../model'
import { runtimeCall } from '../runtime/client'
import type { ComputerStatus, WorkstationHost } from '../runtime/computer'
import { catalog, bundles } from './catalog'
import { environments } from './environments'
import { networkPolicies, offlineNetwork } from './network'
import { SoftwareNeeds } from './SoftwareNeeds'
import {
  planWorkstation,
  parseWorkstation,
  workstationProfiles,
  type DesiredWorkstation,
  type WorkstationPlan,
} from './plan'
import { desktopModes, replacePreferences, resourceIssue, type Profile } from './profileTemplates'
import { CompanyTemplates } from './CompanyTemplates'
import { CustomSettings, type InvalidNumbers } from './CustomSettings'
import './fields.css'

type Props = {
  person: Employee
  org: Org
  change: (profile: Profile) => void
  status?: ComputerStatus
  host?: WorkstationHost
  disabled?: boolean
  onboarding?: boolean
  onValidityChange?: (issue: string) => void
}
const profileName = (id: string) => workstationProfiles.find((p) => p.id === id)?.name
const environmentName = (id: string) => environments.find((e) => e.id === id)?.name
const list = (ids: string[], registry: readonly { id: string; name: string }[]) =>
  ids.map((id) => registry.find((a) => a.id === id)?.name ?? id).join(', ')

function Configuration({ plan, host }: { plan: WorkstationPlan; host?: WorkstationHost }) {
  const s = plan.resolved
  const requirements = plan.requirements
  const reasons = [...new Set(requirements.evidence.map((e) => e.reason))]
  const provider = host?.capabilities
  const otherOptions = plan.alternatives.filter((a) => a.profile !== s?.profile)
  return (
    <div className="ws-items ws-readout">
      {s && (
        <dl>
          {reasons.length > 0 && (
            <>
              <dt>Based on</dt>
              <dd>{reasons.join(', ')}</dd>
            </>
          )}
          <dt>Environment</dt>
          <dd>
            {environmentName(s.environment)} · {s.desktop === 'none' ? 'Headless' : 'Xfce desktop'}
            {s.arch ? ' · ' + s.arch : ''}
          </dd>
          {provider && (
            <>
              <dt>Provider</dt>
              <dd>
                {provider.id === 'docker' ? 'Docker' : 'Kata'} · {provider.location}
              </dd>
            </>
          )}
          {!!s.apps.length && (
            <>
              <dt>Applications</dt>
              <dd>{list(s.apps, catalog)}</dd>
            </>
          )}
          {!!s.bundles.length && (
            <>
              <dt>Bundles</dt>
              <dd>{list(s.bundles, bundles)}</dd>
            </>
          )}
          <dt>Performance</dt>
          <dd>
            {s.hardware.cpu} CPU · {s.hardware.memory} MiB · {s.resources.scaling}
          </dd>
          <dt>Network</dt>
          <dd>{s.network.mode === 'offline' ? 'Offline' : 'Subject to approved company and employee rules'}</dd>
          <dt>Storage</dt>
          <dd>{s.hardware.storage} GiB monitored · private home folder</dd>
          <dt>Startup</dt>
          <dd>
            {desktopModes[s.hardware.mode]}
            {s.hardware.mode === 'automatic' ? ' · Sleep after ' + s.hardware.idleMinutes + ' min' : ''}
          </dd>
          <dt>Image</dt>
          <dd>
            {s.image}
            {s.digest ? (provider?.location === 'remote' ? ' · verified on host' : ' · verified locally') : ''}
          </dd>
        </dl>
      )}
      {plan.limitations.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {plan.blocked.slice(1).map((note) => (
        <p key={note}>{note}</p>
      ))}
      {plan.hints === 'ignored' && <p>Ignored an unsupported computer suggestion.</p>}
      {(plan.alternatives.length > 0 || plan.rejected.length > 0) && (
        <details>
          <summary>Alternatives and constraints</summary>
          {(otherOptions.length ? otherOptions : plan.alternatives).slice(0, 4).map((a) => (
            <p key={a.reason}>{a.reason}</p>
          ))}
          {[...new Set(plan.rejected.map((a) => environmentName(a.environment) + ' · ' + a.reason))].map(
            (reason) => (
              <p key={reason}>{reason}</p>
            ),
          )}
        </details>
      )}
    </div>
  )
}

function hostRequest(orgId?: string) {
  return runtimeCall<WorkstationHost>('workstationHost', orgId ? { orgId } : {}).then((host) => {
    if (!host?.limits || !host.imageDigests || !Number.isFinite(host.cpu) || !Number.isFinite(host.memory))
      throw Error('Host details unavailable.')
    return host
  })
}

export function WorkstationFields(props: Props) {
  if (props.status && !props.status.plan && props.status.revision == null)
    return <p className="pe-hint">Update the execution service to review computer profiles.</p>
  return <Fields key={props.org.id + '-' + props.person.id} {...props} />
}

function Fields({ org, person, change, status, host: provided, disabled, onboarding, onValidityChange }: Props) {
  const [discovery, setDiscovery] = useState<WorkstationHost | null>()
  const [refresh, retry] = useState(0)
  const [details, inspect] = useState(false)
  const [invalid, validate] = useState<InvalidNumbers>({})
  const parsed = parseWorkstation(person.profile)
  const d: DesiredWorkstation = parsed.success ? parsed.data : { profile: 'automatic' }
  const mode = person.profile?.desktopMode ?? 'automatic'
  const [advanced, expand] = useState(mode === 'none' || d.profile === 'specialized' || d.profile === 'custom')
  const off = mode === 'none'
  const host = provided ?? discovery ?? undefined
  const existing = !onboarding && !status && org.employees.some((e) => e.id === person.id)
  useEffect(() => {
    if (provided || off) return
    let current = true
    hostRequest(onboarding ? undefined : org.id).then(
      (result) => {
        if (current) setDiscovery(result)
      },
      () => {
        if (current) setDiscovery(null)
      },
    )
    return () => {
      current = false
    }
  }, [org.id, onboarding, provided, refresh, off])
  const opts = {
    host,
    limits: host?.limits ?? status?.limits,
    imageDigests: host?.imageDigests,
    networkRules: networkPolicies(
      status?.network?.company ?? host?.companyNetwork,
      status?.network?.employee,
      person.permissions?.browse !== false,
    ),
    context: { objective: org.objective },
  }
  const plan = planWorkstation(person, opts)
  // A missing host image may block startup even when the work is otherwise
  // supported. Keep that constraint visible on the business-facing review.
  const resolved = plan.resolved
  const loading = !host && discovery === undefined
  const issue = off
    ? ''
    : Object.keys(invalid).length
      ? 'Correct the highlighted computer settings.'
      : resourceIssue(d)
  const block =
    issue ||
    (!off && status
      ? loading
        ? 'Checking capacity.'
        : !host
          ? 'Check the execution host before applying changes.'
          : plan.blocked[0]
      : '') ||
    ''
  useEffect(() => {
    onValidityChange?.(block)
  }, [onValidityChange, block])
  const custom = d.profile === 'custom' || d.profile === 'specialized'
  const update = (next: DesiredWorkstation, startup = mode) => {
    change({ ...replacePreferences(person.profile, next), desktopMode: startup })
  }
  function select(profile: DesiredWorkstation['profile']) {
    const manual = profile === 'custom' || profile === 'specialized'
    const next: DesiredWorkstation = manual ? { ...d, profile } : { profile, network: d.network }
    if (profile === 'custom' && !custom && resolved) {
      const { cpu, memory, storage, idleMinutes, priority } = resolved.hardware
      const { minCpu, minMemory, maxCpu, maxMemory, burst, scaling, maxIntensive } = resolved.resources
      Object.assign(next, {
        cpu,
        memory,
        storage,
        idleMinutes,
        priority,
        maxIntensive,
        adaptive: scaling === 'adaptive',
        burst,
        ...(scaling === 'adaptive' ? { minCpu, minMemory, maxCpu, maxMemory } : {}),
        environment: resolved.environment,
        apps: resolved.apps,
        bundles: resolved.bundles,
      })
    }
    validate({})
    inspect(false)
    expand(manual)
    update(next)
  }
  const startup = (
    <label className="field">
      Startup
      <select
        value={mode}
        onChange={(e) => {
          const startup = e.target.value as keyof typeof desktopModes
          validate({})
          update(d, startup)
        }}
      >
        {Object.entries(desktopModes).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
  if (!parsed.success)
    return (
      <div className="ws-fields">
        <p className="danger" role="alert">
          This employee’s computer settings could not be read. Reset preferences to Automatic with network access
          off, then review access in Computers.
        </p>
        <button
          type="button"
          className="btn"
          disabled={disabled}
          onClick={() => update({ profile: 'automatic', network: offlineNetwork })}
        >
          Reset computer preferences
        </button>
      </div>
    )
  return (
    <fieldset className="ws-fields" disabled={disabled} aria-label="Computer preferences">
      <div className="ws-bar">
        <strong>
          <Monitor size={16} />
          Computer
        </strong>
        {!off && (
          <select
            aria-label="Computer profile"
            value={d.profile}
            onChange={(event) => select(event.target.value as DesiredWorkstation['profile'])}
          >
            {workstationProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.id === 'automatic' ? ' · Recommended' : ''}
              </option>
            ))}
          </select>
        )}
      </div>
      {off ? (
        <>
          {startup}
          <p>This employee cannot use a workstation. Separate browser permissions still apply.</p>
        </>
      ) : (
        <>
          {d.profile !== 'automatic' && <p>{workstationProfiles.find((p) => p.id === d.profile)?.description}</p>}
          <div className="ws-summary" aria-live="polite">
            {loading ? (
              <p>Checking host capacity and software…</p>
            ) : resolved ? (
              <>
                <strong>
                  {profileName(resolved.profile)} computer{!host ? ' · Preview' : ''}
                </strong>
                <p>{plan.explanation}</p>
              </>
            ) : (
              <>
                <strong>Setup needs review</strong>
                <p>{plan.blocked[0]}</p>
                {!status && <p>You can save these preferences. Resolve the issue before starting the computer.</p>}
              </>
            )}
            {!host && !loading && (
              <p>
                Host check unavailable.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setDiscovery(undefined)
                    retry(refresh + 1)
                  }}
                >
                  Try again
                </button>
              </p>
            )}
            <div className="row">
              <button type="button" aria-expanded={details} onClick={() => inspect(!details)}>
                {details ? 'Hide configuration' : 'View configuration'}
              </button>
              {d.profile !== 'custom' && (
                <button type="button" onClick={() => select('custom')}>
                  Customize
                </button>
              )}
            </div>
            {details && <Configuration plan={plan} host={host} />}
          </div>
          {!status && org.settings.employeeDesktop !== true && (
            <p>Computer access is off for this company. Enable it in Computers before assigning desktop work.</p>
          )}
          {person.permissions?.computer === false && <p>This employee’s permissions prevent computer use.</p>}
          {existing && (
            <p>Manage an existing computer in Computers. Changes here only update the employee’s preferences.</p>
          )}
          {status && !status.plan && (
            <p>Legacy setup · Review your backups before migrating to a managed profile.</p>
          )}
          {status?.plan?.resolved && (
            <p>
              Saved setup · {profileName(status.plan.resolved.profile)} ·{' '}
              {environmentName(status.plan.resolved.environment)}
            </p>
          )}
          {issue && (
            <p role="alert" className="danger">
              {issue}
            </p>
          )}
          {!status && !onboarding && <SoftwareNeeds profile={person.profile ?? {}} change={change} />}
          <details className="ws-section" open={advanced} onToggle={(e) => expand(e.currentTarget.open)}>
            <summary>Advanced settings</summary>
            <div className="ws-items">
              <div className="ws-grid">
                {startup}
                {!status && (
                  <label className="field">
                    Network access
                    <select
                      value={d.network?.mode ?? 'inherit'}
                      onChange={(e) =>
                        update({ ...d, network: e.target.value === 'offline' ? offlineNetwork : undefined })
                      }
                    >
                      <option value="inherit">Follow company policy</option>
                      <option value="offline">Offline</option>
                      {d.network && d.network.mode !== 'offline' && (
                        <option value={d.network.mode}>Keep current restrictions</option>
                      )}
                    </select>
                  </label>
                )}
              </div>
              <p>
                {mode === 'always'
                  ? 'Keeping this computer running uses host capacity between assignments.'
                  : 'Starts when needed. Sleep releases resources and preserves work.'}
              </p>
              {custom ? (
                <CustomSettings
                  desired={d}
                  resolved={resolved}
                  host={host}
                  always={mode === 'always'}
                  invalid={invalid}
                  validate={validate}
                  update={update}
                  compatible={(desired) => !!planWorkstation(person, { ...opts, desired }).resolved}
                />
              ) : (
                <p>Choose Customize to edit the operating environment, software and performance.</p>
              )}
            </div>
          </details>
          {!onboarding && (
            <CompanyTemplates
              org={org}
              profile={person.profile ?? {}}
              invalid={!!issue}
              change={(profile) => {
                validate({})
                change(profile)
                expand(true)
              }}
            />
          )}
        </>
      )}
    </fieldset>
  )
}
