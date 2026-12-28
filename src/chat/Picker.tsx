import { useId, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'

export interface Choice {
  key: string
  name: string
  scope: string
  icon?: ReactNode
  choose: () => void
}

/** Lightweight keyboard picker shared by mentions, references and history. */
export function Picker({
  options,
  label,
  empty,
  children,
}: {
  options: Choice[]
  label: string
  empty?: ReactNode
  children?: ReactNode
}) {
  const [filter, setFilter] = useState('')
  const [index, setIndex] = useState(0)
  const id = useId()
  const matches = options
    .filter((x) => (x.name + ' ' + x.scope).toLowerCase().includes(filter.trim().toLowerCase()))
    .slice(0, 50)
  const active = Math.min(index, matches.length - 1)
  return (
    <>
      <label className="ro-filter">
        <Search size={15} />
        <input
          autoFocus
          aria-label={label}
          placeholder={label}
          type="text"
          role="combobox"
          aria-expanded
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? id + active : undefined}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || matches.length === 0) return
            if (e.key === 'Enter') {
              e.preventDefault()
              matches[active]?.choose()
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const target = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
              setIndex(target)
              document.getElementById(id + target)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
      </label>
      <div className="ro-options" role="listbox" aria-label={label} id={id}>
        {matches.length ? (
          matches.map((x, i) => (
            <button
              type="button"
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              key={x.key}
              id={id + i}
              onMouseMove={() => setIndex(i)}
              onClick={x.choose}
            >
              {x.icon}
              <span>{x.name}</span>
              <small>{x.scope}</small>
            </button>
          ))
        ) : (
          <p role="status">{filter ? 'No matches found.' : empty || 'Nothing available.'}</p>
        )}
      </div>
      {children}
    </>
  )
}
