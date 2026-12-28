import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Employee, Item, Org, Options } from '../model'
import { status } from '../model'
import { usesHermes } from '../operations/execution'
import { canStop, taskState } from '../chat/liveTasks'
import { Avatar } from '../ui'

export const list = (value: Options[string] | undefined) => (Array.isArray(value) ? value : [])
export const unique = (values: (string | undefined)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort()
export const active = (o: Org) => o.employees.filter((e) => !e.archived)
export const departments = (o: Org) =>
  unique([...o.departments.map((d) => d.name), ...active(o).map((e) => e.department)])
export const currentTask = (o: Org, id: string) =>
  o.tasks.find((t) => t.employeeId === id && t.status === 'Working') ??
  o.tasks.find((t) => t.employeeId === id && (usesHermes(o) ? canStop(taskState(t)) : t.status !== 'Complete'))
export const computer = (o: Org, id: string) => o.computers.find((c) => c.employeeId === id)
export const personName = (o: Org, id?: string) => o.employees.find((p) => p.id === id)?.name ?? 'Owner'

export function Tabs({
  options,
  current,
  choose,
  side = false,
}: {
  options: string[]
  current: string
  choose: (v: string) => void
  side?: boolean
}) {
  return (
    <nav className={side ? 'pe-side' : 'pe-tabs'}>
      {options.map((option) => (
        <button type="button" key={option} aria-pressed={option === current} onClick={() => choose(option)}>
          {option}
        </button>
      ))}
    </nav>
  )
}

export function Find({
  value,
  set,
  placeholder,
}: {
  value: string
  set: (q: string) => void
  placeholder: string
}) {
  return (
    <div className="pe-search">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}

export function Identity({ person, org, size = 34 }: { person: Employee; org: Org; size?: number }) {
  return (
    <div className="row grow" title={person.name + ' · ' + person.role}>
      <Avatar person={person} status={status(org, person)} size={size} />
      <div className="pe-person grow">
        <span className="truncate">{person.name}</span>
        <small className="truncate">{person.role}</small>
      </div>
    </div>
  )
}

export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="pe-details">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value === '' || value == null ? '—' : value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Choices({
  label,
  items,
  value,
  set,
}: {
  label: string
  items: Pick<Item, 'id' | 'name'>[]
  value?: Options[string]
  set: (v: string[]) => void
}) {
  if (!items.length) return null
  const selected = list(value)
  return (
    <details className="pe-choices">
      <summary>
        {label}
        <span>{selected.length} selected</span>
      </summary>
      <div>
        {items.map((item) => (
          <label className="pe-check" key={item.id}>
            <input
              type="checkbox"
              checked={selected.includes(item.id)}
              onChange={(e) =>
                set(e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))
              }
            />
            <span className="truncate">{item.name}</span>
          </label>
        ))}
      </div>
    </details>
  )
}

export function OwnerPicker({
  org,
  value,
  set,
  label = 'Responsible employee',
}: {
  org: Org
  value?: string
  set: (value: string) => void
  label?: string
}) {
  return (
    <label className="field">
      {label}
      <select value={value || ''} onChange={(e) => set(e.target.value)}>
        <option value="">Owner</option>
        {active(org).map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
    </label>
  )
}
