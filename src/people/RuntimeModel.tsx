import { useEffect, useState } from 'react'
import { runtimeCall, useLiveJobs, useRuntimeConnected } from '../runtime/client'
import { open, toast, update, useApp, useOrg } from '../store'
import { log, type Employee, type Options } from '../model'
import {
  runtimeDepartment,
  runtimeLabel,
  runtimeLayers,
  runtimeNames,
} from '../../electron/runtime/adapters/preferences'
import type { Connection, RuntimeCatalog, RuntimeId } from '../../electron/runtime/types'
import { Details } from './common'
import { openBusiness } from '../business/navigate'

type Configuration = Pick<Connection, 'ready' | 'model' | 'provider' | 'vision'>

export function RuntimeUsage({ orgId, employeeId }: { orgId: string; employeeId?: string }) {
  const jobs = useLiveJobs(orgId).filter((j) => !employeeId || j.employeeId === employeeId)
  const connected = useRuntimeConnected()
  const latest = jobs.at(-1)
  const measured = jobs.filter((j) => j.usage !== undefined)
  if (!connected && !jobs.length) return <p className="pe-hint">Connect to the execution service to view usage.</p>
  return (
    <>
      <Details
        rows={[
          [
            'Latest runtime',
            latest ? (latest.localOnly ? 'Deterministic' : runtimeLabel(latest.runtime || 'hermes')) : 'No tasks',
          ],
          ['Selection', latest?.localOnly ? 'Local operation' : latest?.runtimeReason || '—'],
          ['Tasks completed', jobs.filter((j) => j.status === 'completed' && !j.needsReview).length],
          ['Needs review', jobs.filter((j) => j.status === 'completed' && j.needsReview).length],
          ['Tasks running', jobs.filter((j) => j.status === 'running').length],
          [
            'Reported tokens',
            measured.length
              ? measured.reduce((sum, j) => sum + (j.usage ?? 0), 0).toLocaleString()
              : 'Unavailable',
          ],
        ]}
      />
      <p className="pe-hint">
        {!connected && 'Showing the last known values. '}Token counts include only tasks with usage reported by the
        worker. Check your provider for charges.
      </p>
    </>
  )
}

/** Ask for public connection metadata only. Never request keys or profile files. */
export function RuntimeModel({
  employeeId,
  settings = false,
  person,
  set,
}: {
  employeeId?: string
  settings?: boolean
  person?: Employee
  set?: (person: Employee) => void
}) {
  const orgId = useOrg().id
  const chatEmployee = employeeId ?? (settings ? person?.id : undefined)
  const [configuration, setConfiguration] = useState<Configuration>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const dirty = useApp(
    (s) =>
      !!person &&
      settings &&
      person !== s.ws.orgs.find((o) => o.id === s.ws.active)?.employees.find((e) => e.id === person.id),
  )
  useEffect(() => {
    let current = true
    setError('')
    void runtimeCall<Configuration>('config', chatEmployee ? { orgId, employeeId: chatEmployee } : { orgId })
      .then((config) => {
        if (current) setConfiguration(config)
      })
      .catch((error) => {
        if (current)
          setError(error instanceof Error ? error.message : 'Unable to read the execution configuration.')
      })
    return () => {
      current = false
    }
  }, [attempt, orgId, chatEmployee])
  return (
    <div className="stack">
      {configuration ? (
        <Details
          rows={[
            ['Provider', configuration.provider || 'Not configured'],
            ['Model', configuration.model || 'Not configured'],
            ['Configuration', configuration.ready ? 'Configured' : 'Needs configuration'],
          ]}
        />
      ) : error ? (
        <div className="row">
          <p role="alert" className="danger grow">
            {error}
          </p>
          <button type="button" className="btn" onClick={() => retry((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status" className="muted">
          Checking the approved connection…
        </p>
      )}
      {person && set && <EmployeeRuntime person={person} set={set} config={configuration} defaults={settings} />}
      <p className="pe-hint">
        Change individual models in chat and company defaults in AI providers. Provider charges may apply. Employee
        records and files stay in this workspace when you change providers.
      </p>
      {settings && (
        <div className="stack">
          <p className="pe-hint">
            Set employee and assignment limits in Finance under Model budgets.
            {dirty && ' Save or discard this employee edit before leaving.'}
          </p>
          <div className="row">
            <button
              className="btn"
              type="button"
              disabled={dirty}
              onClick={() => open('settings', undefined, 'AI providers')}
            >
              Provider settings
            </button>
            <button className="btn" type="button" disabled={dirty} onClick={() => openBusiness('finance')}>
              Model budgets
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function usePreferences(person: Employee) {
  const org = useOrg()
  const prefs = useApp((s) => s.ws.prefs)
  const department = runtimeDepartment(org.departments, person)
  const inherited = runtimeLayers(prefs, org.settings, department).find((entry) => entry.value)!
  return { org, department, inherited: runtimeLabel(inherited.value) + ' · ' + inherited.scope }
}

function useCatalog() {
  const orgId = useOrg().id
  const [catalog, set] = useState<RuntimeCatalog>()
  const [issue, fail] = useState('')
  const [revision, reload] = useState(0)
  useEffect(() => {
    let mounted = true
    void runtimeCall<RuntimeCatalog>('adapters', { orgId })
      .then((data) => {
        if (mounted && Array.isArray(data?.adapters)) set(data)
      })
      .catch(() => {
        if (mounted) fail('Runtime availability could not be checked.')
      })
    return () => {
      mounted = false
    }
  }, [revision, orgId])
  return { catalog, issue, refresh: () => reload((v) => v + 1) }
}

function RuntimeSelect({
  label,
  value,
  onChange,
  inherit,
  automatic = true,
  local = true,
}: {
  label: string
  value: unknown
  onChange: (id: string) => void
  inherit: string
  automatic?: boolean
  local?: boolean
}) {
  return (
    <label className="field">
      {label}
      <select value={String(value || '')} onChange={(event) => onChange(event.target.value)}>
        <option value="">Inherit · {inherit}</option>
        <option value="hermes">{runtimeNames.hermes}</option>
        <option value="local" disabled={!local}>
          {runtimeNames.local}
          {!local && ' · unavailable'}
        </option>
        {automatic && <option value="auto">{runtimeNames.auto}</option>}
      </select>
    </label>
  )
}

function Defaults({ person }: { person: Employee }) {
  const { org, department } = usePreferences(person)
  const [scope, choose] = useState('Company')
  const prefs = useApp((s) => s.ws.prefs)
  const [selected, set] = useState<string>()
  const stored = (scope === 'Global' ? prefs : scope === 'Company' ? org.settings : department?.data)?.runtime
  const inherit =
    scope === 'Department' && org.settings.runtime
      ? runtimeLabel(org.settings.runtime) + ' · Company'
      : scope !== 'Global' && prefs.runtime
        ? runtimeLabel(prefs.runtime) + ' · Global'
        : 'Hermes Agent · Default'
  function save() {
    if (selected === undefined) return
    update((w) => {
      const company = w.orgs.find((o) => o.id === org.id)
      if (!company) return
      const unit = company.departments.find((entry) => entry.id === department?.id)
      const options =
        scope === 'Global' ? w.prefs : scope === 'Company' ? company.settings : unit && (unit.data ??= {})
      if (!options) return
      if (selected) options.runtime = selected
      else delete options.runtime
      log(company, scope + ' runtime default updated', 'Employee', person.id)
    })
    set(undefined)
    toast(scope + ' runtime default updated.')
  }
  return (
    <details>
      <summary>Shared defaults</summary>
      <div className="stack">
        <label className="field">
          Applies to
          <select
            value={scope}
            onChange={(e) => {
              choose(e.target.value)
              set(undefined)
            }}
          >
            <option value="Company">{org.name}</option>
            {department && <option value="Department">Department · {department.name}</option>}
            <option value="Global">Global · All live companies</option>
          </select>
        </label>
        <RuntimeSelect label="Default runtime" value={selected ?? stored} onChange={set} inherit={inherit} />
        <p className="pe-hint">
          Affected employees inherit this choice unless they have a more specific setting. Existing assignments may
          need to be submitted again.
        </p>
        <button
          type="button"
          className="btn"
          disabled={selected === undefined || selected === (stored || '')}
          onClick={save}
        >
          Apply {scope.toLowerCase()} default
        </button>
      </div>
    </details>
  )
}

function EmployeeRuntime({
  person,
  set,
  config,
  defaults,
}: {
  person: Employee
  set: (p: Employee) => void
  config?: Configuration
  defaults: boolean
}) {
  const { inherited, org } = usePreferences(person)
  const { catalog, issue } = useCatalog()
  const profile = person.profile || {}
  function change(key: string, value: Options[string]) {
    const next = { ...profile }
    if (!value) delete next[key]
    else next[key] = value
    set({ ...person, profile: next })
  }
  const local = catalog?.adapters.find((adapter) => adapter.id === 'local')
  const pin = (key: string, label: string) => {
    const value = String(profile[key] || '')
    const locked = key === 'runtimeVision' && !config?.vision
    return (
      <label className="field">
        {label}
        <select value={value} onChange={(e) => change(key, e.target.value)}>
          <option value="">
            Inherit ·{' '}
            {String(
              (key !== 'runtimeModel' && profile.runtimeModel) ||
                org.settings.intelligenceModel ||
                'Approved model',
            )}
          </option>
          {value && value !== config?.model && <option value={value}>Required · {value} · unavailable</option>}
          {config?.model && (
            <option value={config.model} disabled={locked || !config.ready}>
              Require · {config.model}
              {locked ? ' · vision unverified' : ''}
            </option>
          )}
        </select>
      </label>
    )
  }
  return (
    <>
      <RuntimeSelect
        label="Employee runtime"
        value={profile.runtime}
        onChange={(v) => change('runtime', v)}
        inherit={inherited}
      />
      <p className="pe-hint">
        Automatic can use the local worker for short requests on an approved Ollama connection. Both workers use
        the same permissions.
      </p>
      {issue && (
        <p role="status" className="pe-hint">
          {issue}
        </p>
      )}
      {local && !local.ready && <p className="pe-hint">RunOrgs Local is unavailable. {local.reason}</p>}
      {pin('runtimeModel', 'Primary model')}
      <details>
        <summary>Specialized work and privacy</summary>
        <div className="stack">
          <RuntimeSelect
            label="Coding runtime"
            value={profile.runtimeCoding}
            onChange={(v) => change('runtimeCoding', v)}
            inherit="Employee runtime"
          />
          {pin('runtimeResearch', 'Research model')}
          {pin('runtimeVision', 'Vision model')}
          <p className="pe-hint">
            Model requirements block mismatched connections. The company model lock always applies. Image input
            depends on the employee desktop.
          </p>
          <label className="field">
            Execution quality
            <select
              value={String(profile.runtimeQuality || 'balanced')}
              onChange={(e) => change('runtimeQuality', e.target.value)}
            >
              <option value="fast">Fast</option>
              <option value="balanced">Balanced</option>
              <option value="thorough">Thorough</option>
            </select>
          </label>
          <p className="pe-hint">
            Thorough favors Hermes in Automatic mode. On RunOrgs Local, this setting controls the maximum response
            length.
          </p>
          <label className="row">
            <input
              type="checkbox"
              checked={profile.runtimePrivate === true}
              onChange={(e) => change('runtimePrivate', e.target.checked)}
            />
            Require RunOrgs Local for model inference
          </label>
          <p className="pe-hint">
            Choose RunOrgs Local or Automatic to use this restriction. Local means the machine running the
            execution service.
          </p>
          <label className="row">
            <input
              type="checkbox"
              checked={profile.runtimeFallback === 'local'}
              onChange={(e) => change('runtimeFallback', e.target.checked ? 'local' : '')}
            />
            Offer a local fallback when assigning work
          </label>
          <p className="pe-hint">
            First verify local Ollama in AI providers. You must confirm a provider switch before use. Failed tasks
            are never replayed automatically.
          </p>
        </div>
      </details>
      {defaults && <Defaults person={person} />}
      {catalog && (
        <details>
          <summary>Runtime capabilities</summary>
          {catalog.adapters.map((adapter) => (
            <div key={adapter.id} className="stack">
              <h4>
                {adapter.name} · {adapter.ready ? 'Available' : 'Unavailable'}
              </h4>
              <p className="pe-hint">
                {adapter.models} {adapter.sessions} {adapter.tools} {adapter.computer} {adapter.limitations}
              </p>
            </div>
          ))}
        </details>
      )}
    </>
  )
}

function RuntimeOverride({
  person,
  value,
  set,
}: {
  person: Employee
  value?: RuntimeId
  set: (runtime?: RuntimeId) => void
}) {
  const { org, inherited } = usePreferences(person)
  const { catalog, issue, refresh } = useCatalog()
  const [pending, busy] = useState(false)
  const [error, fail] = useState('')
  const fallback = person.profile?.runtimeFallback === 'local' && catalog?.fallback
  async function switchProvider() {
    if (!fallback || pending) return
    busy(true)
    fail('')
    try {
      await runtimeCall('localFallback', { orgId: org.id, employeeId: person.id, ...fallback })
      refresh()
      toast(
        (fallback.company ? 'Company' : 'Shared') +
          ' provider switched to local Ollama. Review the runtime and task before submitting.',
      )
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not switch the provider.')
    } finally {
      busy(false)
    }
  }
  return (
    <div className="stack">
      <RuntimeSelect
        label="Assignment runtime"
        inherit={person.profile?.runtime ? runtimeLabel(person.profile.runtime) + ' · Employee' : inherited}
        onChange={(v) => set(v === 'local' || v === 'hermes' ? v : undefined)}
        value={value}
        automatic={false}
        local={!!catalog?.adapters.some((a) => a.id === 'local' && a.ready)}
      />
      {person.profile?.runtimeCoding && (
        <p className="pe-hint">Coding assignments inherit {runtimeLabel(person.profile.runtimeCoding)}.</p>
      )}
      {issue && (
        <p role="status" className="pe-hint">
          {issue}
        </p>
      )}
      {fallback && (
        <>
          <p className="pe-hint">
            Local fallback · {fallback.model}.{' '}
            {fallback.company
              ? 'Only this company will switch.'
              : 'This changes the shared default for companies using it.'}{' '}
            Affected queues must be idle.
          </p>
          <button className="btn" type="button" disabled={pending} onClick={switchProvider}>
            {pending ? 'Verifying…' : 'Switch provider to local Ollama'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
    </div>
  )
}

export function AssignmentRuntime(props: {
  person: Employee
  value?: RuntimeId
  set: (runtime?: RuntimeId) => void
}) {
  const [show, toggle] = useState(false)
  return (
    <details open={show} onToggle={(event) => toggle(event.currentTarget.open)}>
      <summary>Runtime · {props.value ? runtimeLabel(props.value) : 'Inherit employee settings'}</summary>
      {show && <RuntimeOverride {...props} />}
    </details>
  )
}
