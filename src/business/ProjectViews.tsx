import { useState } from 'react'
import { edit, open, useOrg } from '../store'
import { log, type Item } from '../model'
import { displayText } from '../runtime/presentation'
import { deadline, refs } from './project'

export function ProjectViews({ view, choose }: { view: string; choose: (id: string) => void }) {
  const org = useOrg()
  const [filter, setFilter] = useState(''),
    [selected, setSelected] = useState<string[]>([]),
    [month, move] = useState(() => new Date())
  const items = org.objectives.filter((x) =>
    [
      x.name,
      x.data?.labels,
      x.data?.department,
      x.data?.status,
      org.employees.find((p) => p.id === x.employeeId)?.name,
    ]
      .join(' ')
      .toLowerCase()
      .includes(filter.toLowerCase()),
  )
  const linked = (item: Item) =>
    org.tasks.filter((t) => t.data?.projectId === item.id || refs(item.data?.tasks).includes(t.id))
  const button = (g: Item) => (
    <button className="biz-item" key={g.id} onClick={() => choose(g.id)}>
      <span>
        {g.name}
        <small>
          {[org.employees.find((e) => e.id === g.employeeId)?.name, g.data?.deadline].filter(Boolean).join(' · ')}
        </small>
      </span>
    </button>
  )
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const dates = Array.from(
    { length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() },
    (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1),
  )
  const ids = selected.filter((id) => items.some((x) => x.id === id))
  const entryIds = new Set(items.flatMap((g) => [g.id, ...linked(g).map((t) => t.id)]))
  return (
    <>
      <div className="row">
        <input
          type="search"
          aria-label="Filter projects"
          placeholder="Filter by project, owner, label or status"
          className="grow"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {view === 'Board' && (
          <select
            aria-label="Set priority"
            disabled={!ids.length}
            value=""
            onChange={(e) => {
              const priority = e.target.value
              if (!priority) return
              edit((o) => {
                for (const g of o.objectives)
                  if (ids.includes(g.id)) {
                    g.data = { ...g.data, priority }
                    log(o, priority + ' priority · ' + g.name, 'Objective', g.employeeId, g.id)
                  }
              })
              setSelected([])
            }}
          >
            <option value="">Set priority ({ids.length})</option>
            {['High', 'Normal', 'Low'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
      </div>
      {view === 'Board' && (
        <div className="biz-board">
          {[...new Set(items.map((i) => String(i.data?.status || 'Unsorted')))].map((status) => (
            <section key={status}>
              <h3>{status}</h3>
              {items
                .filter((x) => String(x.data?.status || 'Unsorted') === status)
                .map((g) => (
                  <div className="row" key={g.id}>
                    <input
                      type="checkbox"
                      checked={ids.includes(g.id)}
                      aria-label={'Select ' + g.name}
                      onChange={(e) =>
                        setSelected(e.target.checked ? [...ids, g.id] : ids.filter((x) => x !== g.id))
                      }
                    />
                    <div className="grow">
                      {button(g)}
                      <small>{g.data?.priority} priority</small>
                    </div>
                  </div>
                ))}
            </section>
          ))}
        </div>
      )}
      {view === 'Calendar' && (
        <>
          <header>
            <button className="btn" onClick={() => move(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
              Previous
            </button>
            <h3>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
            <button className="btn" onClick={() => move(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
              Next
            </button>
          </header>
          <div className="biz-calendar">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((n) => (
              <small key={n}>{n}</small>
            ))}
            {dates.map((d, i) => (
              <div key={i} style={{ gridColumnStart: i === 0 ? first.getDay() + 1 : undefined }}>
                <small>{d.getDate()}</small>
                {items.filter((g) => new Date(deadline(g) || 0).toDateString() === d.toDateString()).map(button)}
              </div>
            ))}
          </div>
          <h3>Unscheduled</h3>
          {items.filter((g) => !deadline(g)).map(button)}
        </>
      )}
      {view === 'Dependencies' &&
        items.map((g) => (
          <section key={g.id}>
            {button(g)}
            {refs(g.data?.requires).map((id) => (
              <button className="btn" key={id} onClick={() => choose(id)}>
                Requires {org.objectives.find((x) => x.id === id)?.name || 'missing objective'}
              </button>
            ))}
            {linked(g).map((t) => (
              <button className="biz-item" key={t.id} onClick={() => open('task', t.id)}>
                <span>
                  {displayText(t.title)}
                  <small>
                    {t.status} ·{' '}
                    {t.dependencies?.length
                      ? 'Requires ' +
                        t.dependencies
                          .map((id) =>
                            displayText(org.tasks.find((row) => row.id === id)?.title || 'missing task'),
                          )
                          .join(', ')
                      : 'Independent'}
                  </small>
                </span>
              </button>
            ))}
          </section>
        ))}
      {view === 'Deliverables' &&
        items.map((g) => {
          const tasks = linked(g),
            files = new Set([...refs(g.data?.files), ...tasks.flatMap((t) => t.files || [])])
          return (
            <section key={g.id}>
              {button(g)}
              {org.files
                .filter((f) => !f.trashed && files.has(f.id))
                .map((f) => (
                  <button className="biz-item" key={f.id} onClick={() => open('file', f.id)}>
                    {f.name}
                  </button>
                ))}
              {tasks
                .filter((t) => t.status === 'Complete' || t.status === 'Needs review')
                .map((t) => (
                  <button className="biz-item" key={t.id} onClick={() => open('task', t.id)}>
                    {t.status} · {displayText(t.title)}
                  </button>
                ))}
            </section>
          )
        })}
      {view === 'Activity' &&
        org.events
          .filter((e) => entryIds.has(e.targetId || ''))
          .slice(0, 200)
          .map((e) => (
            <div className="biz-item" key={e.id}>
              <span>
                {displayText(e.title)}
                <small>{new Date(e.at).toLocaleString()}</small>
              </span>
            </div>
          ))}
      {!items.length && <p className="muted">No matching projects.</p>}
    </>
  )
}
