import { ChevronDown, ListFilter, Search, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Switch } from 'radix-ui'
import type { Options } from '../model'

export function SearchBox({
  label,
  query,
  onChange,
}: {
  label: string
  query: string
  onChange: (value: string) => void
}) {
  return (
    <div className="ops-search">
      <Search size={16} aria-hidden />
      <input
        type="text"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => onChange(event.target.value)}
      />
      {query && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={15} />
        </button>
      )}
    </div>
  )
}

export function Select({
  label,
  value,
  items,
  onChange,
  bare,
  required,
}: {
  label: string
  value: string
  items: (string | [string, string])[]
  onChange: (value: string) => void
  bare?: boolean
  required?: boolean
}) {
  return (
    <label className={'ops-select' + (bare ? ' is-bare' : '')}>
      {!bare && label}
      <span>
        <select
          aria-label={label}
          required={required}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {items.map((item) => {
            const [id, title] = typeof item === 'string' ? [item, item] : item
            return (
              <option key={id} value={id}>
                {title}
              </option>
            )
          })}
        </select>
        <ChevronDown size={14} aria-hidden />
      </span>
    </label>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
  help,
  disabled,
}: {
  label: string
  checked: boolean
  onChange: (enabled: boolean) => void
  help?: string
  disabled?: boolean
}) {
  return (
    <label className="ops-toggle">
      <span>
        {label}
        {help && <small>{help}</small>}
      </span>
      <Switch.Root
        aria-label={label}
        className="ops-switch"
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
      >
        <Switch.Thumb />
      </Switch.Root>
    </label>
  )
}

export function FilterButton({
  open,
  onChange,
  count,
}: {
  open: boolean
  onChange: (open: boolean) => void
  count: number
}) {
  return (
    <button className="ops-btn" aria-expanded={open} onClick={() => onChange(!open)}>
      <ListFilter size={16} />
      Filters{count > 0 && <b>{count}</b>}
    </button>
  )
}

export function Empty({
  icon,
  title,
  help,
  children,
}: {
  icon: ReactNode
  title: string
  help?: string
  children?: ReactNode
}) {
  return (
    <div className="ops-empty" role="status">
      {icon}
      <h3>{title}</h3>
      {help && <p>{help}</p>}
      {children}
    </div>
  )
}

export function DateField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
}) {
  return (
    <label className="ops-field">
      {label}
      <input type="date" min={min} max={max} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

export function Tabs({
  options,
  current,
  onChange,
}: {
  options: string[]
  current: string
  onChange: (name: string) => void
}) {
  return (
    <div className="ops-tabs">
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={current === option} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </div>
  )
}

export function dayKey(date = Date.now()) {
  const d = new Date(date)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function timeOfDay(date: number, prefs: Options) {
  return new Date(date).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: prefs.timeFormat !== '24h',
  })
}
export function shortDate(date: number, prefs: Options) {
  if (dayKey(date) === dayKey()) return timeOfDay(date, prefs)
  return prefs.dateFormat === 'ISO'
    ? dayKey(date)
    : new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
export function longDate(date: number, prefs: Options) {
  return (
    (prefs.dateFormat === 'ISO' ? dayKey(date) : new Date(date).toLocaleDateString()) +
    ' · ' +
    timeOfDay(date, prefs)
  )
}
export const contains = (query: string, ...parts: (string | undefined)[]) =>
  parts.join(' ').toLowerCase().includes(query.trim().toLowerCase())
export const unique = (items: (string | undefined)[]) =>
  Array.from(new Set(items.filter((item): item is string => !!item))).sort()
