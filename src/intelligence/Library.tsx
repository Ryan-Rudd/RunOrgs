import { useState } from 'react'
import { Find } from '../people/common'
import { log, type Employee } from '../model'
import { edit, useOrg } from '../store'
import { label, stringList, useLibrary } from './data'
import { Lines } from './Assignment'

export function Library({ employee }: { employee?: Employee }) {
  const org = useOrg(),
    query = useLibrary()
  const [search, find] = useState(''),
    [kind, filter] = useState('')
  const disabled = stringList(org.settings.intelligenceDisabledModules)
  const preferred = stringList(employee?.profile?.intelligencePacks)
  const current = employee ? preferred : disabled
  const entries = query.data || []
  const kinds = [...new Set(entries.map((item) => item.kind))]
  const visible = entries.filter(
    (item) =>
      (!kind || kind === item.kind) &&
      [item.title, item.domain, ...item.applicability, ...item.steps, ...item.examples]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  function toggle(id: string) {
    edit((o) => {
      const next = current.includes(id) ? current.filter((i) => i !== id) : [...current, id]
      if (employee) {
        const e = o.employees.find((e) => e.id === employee.id)
        if (!e) return
        e.profile = { ...e.profile, intelligencePacks: next }
      } else o.settings.intelligenceDisabledModules = next
      log(o, employee ? 'Updated preferred expertise' : 'Updated Intelligence library', 'Settings', employee?.id)
    })
  }
  if (query.error)
    return (
      <p role="alert">
        {query.error.message}{' '}
        <button className="btn" onClick={() => void query.refetch()}>
          Retry
        </button>
      </p>
    )
  if (!query.data) return <p role="status">Loading library…</p>
  return (
    <div className="stack">
      <div className="row intel-tools">
        <Find value={search} set={find} placeholder="Search library" />
        <select aria-label="Module type" value={kind} onChange={(e) => filter(e.target.value)}>
          <option value="">All modules</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {label(k)}s
            </option>
          ))}
        </select>
      </div>
      {employee && (
        <small className="muted">Preferences guide selection when relevant. Company restrictions apply.</small>
      )}
      <div>
        {!visible.length && <p className="muted">No matching modules.</p>}
        {visible.map((item) => (
          <div className="intel-module" key={item.id}>
            <details>
              <summary>
                <strong>{item.title}</strong>
                <small>
                  {label(item.kind)} · {label(item.domain)}
                </small>
              </summary>
              <div className="stack">
                <Lines title="When to use" items={item.applicability} />
                <Lines title="Approach" items={item.steps} />
                <Lines title="Checks" items={item.checks} />
                <Lines title="Examples" items={item.examples} />
              </div>
            </details>
            <label className="row">
              <input
                type="checkbox"
                aria-label={(employee ? 'Prefer ' : 'Enable ') + item.title}
                checked={employee ? preferred.includes(item.id) : !disabled.includes(item.id)}
                disabled={!!employee && disabled.includes(item.id)}
                onChange={() => toggle(item.id)}
              />
              {employee ? (disabled.includes(item.id) ? 'Disabled' : 'Prefer') : 'Enabled'}
            </label>
          </div>
        ))}
      </div>
    </div>
  )
}
