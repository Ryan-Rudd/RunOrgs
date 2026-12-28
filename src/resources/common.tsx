import { useState, type ReactNode } from 'react'
import { Check, Search, X, type LucideIcon } from 'lucide-react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import type { Org } from '../model'
import { toast } from '../store'
import './resources.css'

export function displayTime(value?: number) {
  return value
    ? new Date(value).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '—'
}

export function Rail({
  children,
  active,
  change,
  options,
}: {
  children?: ReactNode
  active: string
  change: (value: string) => void
  options: [string, LucideIcon, number?][]
}) {
  return (
    <nav className="res-rail" aria-label="Filter">
      {options.map(([label, Icon, count]) => (
        <button key={label} title={label} aria-pressed={active === label} onClick={() => change(label)}>
          <Icon />
          <span className="truncate grow">{label}</span>
          {count !== undefined && <span className="subtle">{count}</span>}
        </button>
      ))}
      {children}
    </nav>
  )
}

export function Filter({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <div className="res-filter grow">
      <Search />
      <input
        aria-label={placeholder}
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

export function Blank({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children?: ReactNode }) {
  return (
    <div className="res-empty">
      <Icon />
      <strong>{title}</strong>
      {children}
    </div>
  )
}

export function departmentNames(org: Org) {
  return [
    ...new Set(
      [...org.departments.map((d) => d.name), ...org.employees.map((e) => e.department || '')].filter(Boolean),
    ),
  ]
}

export function choose(values: string[], id: string) {
  return values.includes(id) ? values.filter((v) => v !== id) : [...values, id]
}

export function Picker({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: string; name: string }[]
  value: string[]
  onChange: (next: string[]) => void
  label: string
}) {
  const [query, setQuery] = useState('')
  const visible = options.filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
  return (
    <details className="res-picker">
      <summary>
        {label}
        <span className="muted">{value.length || 'None'}</span>
      </summary>
      {options.length > 8 && (
        <Filter placeholder={'Find ' + label.toLowerCase()} value={query} onChange={setQuery} />
      )}
      <div className="res-picker-list">
        {!visible.length && <small className="muted">No options available.</small>}
        {visible.map(({ name, id }) => (
          <button
            key={id}
            type="button"
            aria-pressed={value.includes(id)}
            onClick={() => onChange(choose(value, id))}
          >
            <span className="grow truncate">{name}</span>
            {value.includes(id) && <Check />}
          </button>
        ))}
      </div>
    </details>
  )
}

export function Tags({
  values,
  remove,
}: {
  values: { id: string; name: string }[]
  remove: (id: string) => void
}) {
  return (
    <div className="res-tags">
      {values.map((x) => (
        <button
          className="btn"
          type="button"
          key={x.id}
          onClick={() => remove(x.id)}
          aria-label={'Remove ' + x.name}
        >
          <span className="truncate">{x.name}</span>
          <X />
        </button>
      ))}
    </div>
  )
}

export function Markup({ value }: { value: string }) {
  return (
    <div className="res-prose">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          img: ({ alt }) => <em>{alt || 'Image omitted'}</em>,
          a: ({ href, children }) =>
            href && /^https?:\/\//.test(href) ? (
              <button
                type="button"
                className="res-link"
                title={'Copy link · ' + href}
                onClick={() =>
                  navigator.clipboard.writeText(href).then(
                    () => toast('Link copied.'),
                    () => toast('Clipboard unavailable.'),
                  )
                }
              >
                {children}
              </button>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {value}
      </Markdown>
    </div>
  )
}
