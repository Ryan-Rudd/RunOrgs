import { useId, useState } from 'react'
import type { WorkstationHost } from '../runtime/computer'
import { environments } from './environments'
import { bundles, catalog } from './catalog'
import type { DesiredWorkstation, ResolvedWorkstation } from './planTypes'

const limits = {
  cpu: ['Preferred CPU', 0.5, 16, 0.5],
  memory: ['Preferred memory (MiB)', 512, 16384, 1],
  minCpu: ['Minimum CPU', 0.5, 16, 0.5],
  minMemory: ['Minimum memory (MiB)', 512, 16384, 1],
  maxCpu: ['Maximum CPU', 0.5, 16, 0.5],
  maxMemory: ['Maximum memory (MiB)', 512, 16384, 1],
  priority: ['Priority (0–10)', 0, 10, 1],
  storage: ['Storage budget (GiB)', 1, 1024, 1],
  idleMinutes: ['Sleep after (minutes)', 1, 1440, 1],
  maxIntensive: ['Intensive tasks at once', 1, 8, 1],
} as const
type Entry = keyof typeof limits
export type InvalidNumbers = Partial<Record<Entry, string>>

export function CustomSettings({
  desired: d,
  resolved,
  host,
  update,
  compatible,
  invalid,
  validate,
  always,
}: {
  desired: DesiredWorkstation
  resolved?: ResolvedWorkstation
  host?: WorkstationHost
  update: (d: DesiredWorkstation) => void
  compatible: (d: DesiredWorkstation) => boolean
  invalid: InvalidNumbers
  validate: (invalid: InvalidNumbers) => void
  always: boolean
}) {
  const id = useId()
  const [showApps, listApps] = useState(false)
  const adaptive = d.adaptive ?? resolved?.resources.scaling !== 'fixed'
  function number(key: Entry) {
    const [name, min, max, step] = limits[key]
    const fallback = resolved && { ...resolved.hardware, ...resolved.resources }[key]
    return (
      <label className="field" key={key}>
        {name}
        <input
          type="number"
          aria-label={name}
          aria-describedby={invalid[key] !== undefined ? id + key : undefined}
          min={min}
          max={max}
          step={step}
          aria-invalid={invalid[key] !== undefined}
          value={invalid[key] ?? d[key] ?? ''}
          placeholder={String(fallback ?? 'Automatic')}
          onChange={(e) => {
            const raw = e.currentTarget.value
            if (!e.currentTarget.validity.valid) {
              validate({ ...invalid, [key]: raw })
              return
            }
            if (invalid[key] !== undefined) {
              const errors = { ...invalid }
              delete errors[key]
              validate(errors)
            }
            update({ ...d, [key]: raw === '' ? undefined : Number(raw) })
          }}
        />
        {invalid[key] !== undefined && (
          <small className="danger" id={id + key}>
            Enter {min}–{max} in steps of {step}.
          </small>
        )}
      </label>
    )
  }
  const environment = (id?: DesiredWorkstation['environment']) => ({ ...d, environment: id, desktop: undefined })
  const toggle = (key: 'apps' | 'bundles', id: string) => {
    const ids = d[key] ?? []
    return { ...d, [key]: ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id] }
  }
  function choose(key: 'apps' | 'bundles', options: readonly { id: string; name: string }[]) {
    return options.map(({ id, name }) => {
      const checked = d[key]?.includes(id) ?? false
      const next = toggle(key, id)
      if (!checked && !compatible(next)) return null
      return (
        <label className="row" key={id}>
          <input type="checkbox" checked={checked} onChange={() => update(next)} />
          {name}
        </label>
      )
    })
  }
  return (
    <div className="ws-items">
      <label className="field">
        Operating environment
        <select
          value={d.environment ?? ''}
          onChange={(e) => update(environment((e.target.value as DesiredWorkstation['environment']) || undefined))}
        >
          <option value="">Automatic</option>
          {environments
            .filter((env) => env.id === d.environment || compatible(environment(env.id)))
            .map((env) => (
              <option key={env.id} value={env.id}>
                {env.name} · {env.desktop === 'none' ? 'Headless' : 'Xfce desktop'}
              </option>
            ))}
        </select>
      </label>
      <p>
        Changing the operating environment may require a restart or migration. Back up an existing computer before
        applying changes.
      </p>
      <details className="ws-section" onToggle={(e) => listApps(e.currentTarget.open)}>
        <summary>Applications and bundles</summary>
        <p>Choose additional requirements. Only compatible options appear. Required tools stay in the plan.</p>
        {showApps && (
          <>
            <div className="ws-grid">{choose('bundles', bundles)}</div>
            <div className="ws-grid">{choose('apps', catalog)}</div>
          </>
        )}
      </details>
      <strong>Performance</strong>
      {host && (
        <p>
          Host capacity · {host.cpu} CPU · {host.memory} MiB
          {host.storage != null ? ' · ' + host.storage + ' GiB storage' : ''}
          <br />
          Company limits · {host.limits.cpu} CPU · {host.limits.memory} MiB · {host.limits.storage} GiB storage
        </p>
      )}
      <div className="ws-grid">
        {number('cpu')}
        {number('memory')}
      </div>
      <label className="row">
        <input
          type="checkbox"
          checked={adaptive}
          onChange={(e) => {
            if (e.target.checked) update({ ...d, adaptive: true })
            else {
              const errors = { ...invalid }
              for (const key of ['maxCpu', 'minCpu', 'maxMemory', 'minMemory'] as const) delete errors[key]
              validate(errors)
              update({
                ...d,
                adaptive: false,
                burst: false,
                minCpu: undefined,
                maxCpu: undefined,
                minMemory: undefined,
                maxMemory: undefined,
              })
            }
          }}
        />
        Adaptive resources
      </label>
      {adaptive && (
        <>
          <div className="ws-grid">
            {number('minCpu')}
            {number('minMemory')}
            {number('maxCpu')}
            {number('maxMemory')}
          </div>
          <label className="row">
            <input
              type="checkbox"
              checked={!!d.burst}
              onChange={(e) => update({ ...d, burst: e.target.checked })}
            />
            Allow temporary boosts up to the maximum
          </label>
        </>
      )}
      <div className="ws-grid">
        {number('priority')}
        {number('maxIntensive')}
        {number('storage')}
        {!always && number('idleMinutes')}
      </div>
      <p>
        Blank values follow the recommendation. Storage is monitored. Each computer keeps a private home folder.
      </p>
    </div>
  )
}
