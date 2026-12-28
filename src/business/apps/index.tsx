import { useState } from 'react'
import { ChevronsUpDown, Columns3, Download, Plus, Settings2, Upload } from 'lucide-react'
import { type Org } from '../../model'
import { useOrg } from '../../store'
import { Dialog } from '../../ui'
import { downloadBlob } from '../../resources/documentIO'
import {
  activateApp,
  cellValue,
  existingApp,
  exportCsv,
  generateApp,
  queryRows,
  removeView,
  rowLabel,
  saveView,
  type AppRow,
  type AppTable,
  type AppView,
  type BusinessApplication as App,
} from './domain'
import { RecordDialog, FieldsDialog } from './forms'
import { ImportDialog, Settings } from './management'
import { applyApp, explain, ownerFor, type EditorProps } from './workspace'
import './apps.css'

export function Apps() {
  const org = useOrg()
  return <Workspace key={org.id} org={org} />
}
function Workspace({ org }: { org: Org }) {
  const apps = org.apps?.items ?? []
  const [id, choose] = useState(''),
    [creating, create] = useState(false)
  const app = apps.find((a) => a.id === id) ?? apps.find((a) => a.status === 'active') ?? apps[0]
  const open = (id: string) => {
    choose(id)
    create(false)
  }
  return (
    <section className="stack ba">
      {app && !creating ? (
        <>
          <div className="row ba-wrap">
            <h2 className="grow">{app.name}</h2>
            {apps.length > 1 && (
              <label className="row">
                <ChevronsUpDown />
                <select value={app.id} aria-label="Switch application" onChange={(e) => open(e.target.value)}>
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.status === 'active' ? '' : ' · ' + a.status}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button className="btn" onClick={() => create(true)}>
              <Plus />
              New app
            </button>
          </div>
          <Application key={app.id} app={app} org={org} />
        </>
      ) : (
        <Generator org={org} open={open} back={app ? () => create(false) : undefined} />
      )}
    </section>
  )
}
function Generator({ org, open, back }: { org: Org; open: (id: string) => void; back?: () => void }) {
  const actor = ownerFor(org)
  const [text, set] = useState(''),
    [candidate, show] = useState<App>(),
    [error, fail] = useState('')
  const context = [org.industry, org.objective, org.description].filter(Boolean).join(' ')
  const match = candidate && existingApp(org.apps, actor, candidate.description, context)
  function persist(active: boolean) {
    try {
      if (!candidate) return
      const next = active ? activateApp(candidate, actor) : candidate
      applyApp(org.id, next)
      open(next.id)
    } catch (e) {
      fail(explain(e))
    }
  }
  return (
    <div className="stack ba-generator">
      <h2>What do you need to track?</h2>
      <p className="muted">Describe a workflow to preview a local app. You decide which employees get access.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            show(generateApp(actor, text, context))
            fail('')
          } catch (err) {
            fail(explain(err))
          }
        }}
      >
        <label className="field">
          <textarea
            aria-label="Describe your app"
            maxLength={1600}
            rows={3}
            placeholder="Track customers, quotes, jobs, invoices and follow-ups…"
            value={text}
            onChange={(e) => {
              set(e.target.value)
              show(undefined)
            }}
          />
        </label>
        <div className="row ba-wrap">
          {!candidate &&
            ['Customer CRM', 'Projects and tasks', 'Inventory and suppliers', 'Support tickets'].map((x) => (
              <button key={x} className="ba-chip" type="button" onClick={() => set(x)}>
                {x}
              </button>
            ))}
          <span className="grow" />
          {back && (
            <button type="button" className="btn" onClick={back}>
              Cancel
            </button>
          )}
          {!candidate && (
            <button type="submit" disabled={!text.trim()} className="primary">
              Preview app
            </button>
          )}
        </div>
      </form>
      {candidate && (
        <div className="stack">
          {match && (
            <div className="ba-note row ba-wrap">
              <span className="grow">You already have {match.name}. Reuse its records and permissions?</span>
              <button className="btn" onClick={() => open(match.id)}>
                Open existing app
              </button>
            </div>
          )}
          <label className="field">
            App name
            <input
              maxLength={100}
              value={candidate.name}
              onChange={(e) => show({ ...candidate, name: e.target.value })}
            />
          </label>
          <p>
            {candidate.forms.length} forms · {candidate.relations.length} links · {candidate.workflows.length}{' '}
            workflows
          </p>
          <div className="ba-plan">
            {candidate.tables.map((t) => (
              <div key={t.id}>
                <strong>{t.name}</strong>
                <span className="muted">{t.fields.map((f) => f.name).join(', ')}</span>
              </div>
            ))}
          </div>
          {candidate.workflows.length > 0 && (
            <p className="muted">
              Schedules follow-ups after prospect imports and quotes marked sent. All communication stays in
              drafts.
            </p>
          )}
          <p className="muted">Activation validates a test record for every form in a temporary copy.</p>
          <div className="row ba-wrap">
            <span className="grow" />
            <button className="btn" disabled={!candidate.name.trim()} onClick={() => persist(false)}>
              Save draft
            </button>
            <button className="primary" disabled={!candidate.name.trim()} onClick={() => persist(true)}>
              Test and activate
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
    </div>
  )
}
function Application({ org, app }: { org: Org; app: App }) {
  const [tableId, pick] = useState(''),
    [settings, configure] = useState(false),
    [error, fail] = useState('')
  const table = app.tables.find((t) => t.id === tableId) ?? app.tables[0]
  const actor = ownerFor(org)
  const props = {
    org,
    app,
    actor,
    close: () => configure(false),
    save: (next: App) => {
      applyApp(org.id, next, app.revision)
      configure(false)
    },
  }
  const active = app.status === 'active'
  return (
    <>
      <div className="row ba-wrap">
        <div className="row grow ba-tabs">
          {app.tables.map((t) => (
            <button key={t.id} aria-pressed={table === t} onClick={() => pick(t.id)}>
              {t.name} <small>{t.rows.length}</small>
            </button>
          ))}
        </div>
        <button className="btn" onClick={() => configure(true)}>
          <Settings2 />
          Settings
        </button>
      </div>
      {!active && (
        <div className="ba-note row ba-wrap">
          <span className="grow">
            {app.status === 'archived'
              ? 'Archived · Records are read-only.'
              : 'Draft · Validate the forms before adding records.'}
          </span>
          <button
            className="btn"
            onClick={() => {
              try {
                props.save(activateApp(app, actor))
                fail('')
              } catch (e) {
                fail(explain(e))
              }
            }}
          >
            Test and activate
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {settings && <Settings {...props} />}
      <Records key={table.id + '-' + app.schemaVersion} {...props} table={table} />
    </>
  )
}
function Records({ org, app, actor, table, save }: EditorProps & { table: AppTable }) {
  const dateFields = table.fields.filter((f) => f.type === 'date'),
    status = table.fields.find((f) => f.id === 'status')?.options
  const empty: AppView = {
    id: '',
    name: '',
    table: table.id,
    layout: 'table',
    search: '',
    status: '',
    sort: '',
    descending: false,
    date: dateFields[0]?.id ?? '',
  }
  const [view, update] = useState(empty),
    [modal, set] = useState(''),
    [error, fail] = useState(''),
    [count, more] = useState(50)
  const [revision, mark] = useState(app.revision)
  const views = app.views.filter((v) => v.table === table.id)
  const rows = queryRows(app, actor, table.id, view)
  const active = app.status === 'active'
  const selected = table.rows.find((r) => r.id === modal)
  const change = (v: Partial<AppView>) => {
    update({ ...view, ...v })
    more(50)
  }
  const show = (id: string) => {
    set(id)
    mark(app.revision)
    fail('')
  }
  const close = () => set('')
  const props = {
    org,
    app,
    actor,
    table,
    close,
    save: (next: App) => {
      save(next)
      close()
    },
  }
  const attempt = (fn: () => void) => {
    try {
      fn()
      fail('')
    } catch (e) {
      fail(explain(e))
    }
  }
  const stale = modal && revision !== app.revision
  const renderValue = (field: AppTable['fields'][number], row: AppRow) => {
    const val = cellValue(app, field, row.values)
    if (!val) return '—'
    if (field.type === 'file') return org.files.find((f) => f.id === val)?.name ?? 'Unavailable'
    if (field.type === 'employee') return org.employees.find((e) => e.id === val)?.name ?? 'Unavailable'
    if (field.type === 'currency') return val + ' ' + (org.currency ?? '')
    return val
  }
  const calendar = view.layout === 'calendar'
  const groups = new Map<string, AppRow[]>()
  for (const row of rows) {
    const key = calendar ? row.values[view.date] || 'Unscheduled' : row.values.status || 'No status'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }
  const entries = [...groups].sort(([a], [b]) =>
    calendar ? a.localeCompare(b) : (status?.indexOf(a) ?? 0) - (status?.indexOf(b) ?? 0),
  )
  return (
    <div className="stack">
      <div className="row ba-wrap">
        <input
          type="search"
          className="grow"
          aria-label={'Search ' + table.name}
          placeholder={'Search ' + table.name.toLowerCase()}
          maxLength={200}
          value={view.search}
          onChange={(e) => change({ search: e.target.value })}
        />
        {status && (
          <select
            aria-label="Filter status"
            value={view.status}
            onChange={(e) => change({ status: e.target.value })}
          >
            <option value="">All statuses</option>
            {status.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Layout"
          value={view.layout}
          onChange={(e) => change({ layout: e.target.value as AppView['layout'] })}
        >
          <option value="table">Table</option>
          {status && <option value="board">Board</option>}
          {dateFields.length > 0 && <option value="calendar">Calendar</option>}
          {status && <option value="chart">Chart</option>}
        </select>
        {active && (
          <button className="primary" onClick={() => show('create')}>
            <Plus />
            New record
          </button>
        )}
      </div>
      <div className="row ba-wrap ba-tools">
        {views.length > 0 && (
          <select
            aria-label="Saved views"
            value={view.id}
            onChange={(e) => change(views.find((v) => v.id === e.target.value) ?? empty)}
          >
            <option value="">Default view</option>
            {views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
        {calendar && (
          <select aria-label="Calendar date" value={view.date} onChange={(e) => change({ date: e.target.value })}>
            {dateFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        {app.status !== 'archived' && (
          <>
            <button onClick={() => show('view')}>Save view</button>
            <button onClick={() => show('fields')}>
              <Columns3 />
              Fields
            </button>
          </>
        )}
        <span className="grow" />
        {active && (
          <button onClick={() => show('csv')}>
            <Upload />
            Import CSV
          </button>
        )}
        <button
          disabled={!table.rows.length}
          onClick={() =>
            attempt(() =>
              downloadBlob(
                table.id + '.csv',
                new Blob([exportCsv(app, actor, table.id)], { type: 'text/csv;charset=utf-8' }),
              ),
            )
          }
        >
          <Download />
          Export all
        </button>
      </div>
      {!modal && error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      {view.layout === 'table' ? (
        <div className="ba-table" tabIndex={0} role="region" aria-label={'Records in ' + table.name}>
          <table>
            <thead>
              <tr>
                {table.fields.map((f) => (
                  <th
                    key={f.id}
                    aria-sort={view.sort === f.id ? (view.descending ? 'descending' : 'ascending') : 'none'}
                  >
                    <button
                      onClick={() => change({ sort: f.id, descending: view.sort === f.id && !view.descending })}
                    >
                      {f.name}
                      {view.sort === f.id ? (view.descending ? ' ↓' : ' ↑') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, count).map((r) => (
                <tr key={r.id}>
                  {table.fields.map((f, i) => {
                    const value = renderValue(f, r)
                    return (
                      <td title={value} key={f.id}>
                        {!i && active ? <button onClick={() => show(r.id)}>{value}</button> : value}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : view.layout === 'chart' ? (
        <div className="stack">
          {entries.map(([name, list]) => (
            <div key={name} className="row">
              <span>{name}</span>
              <meter min="0" max={rows.length} value={list.length} aria-label={name} />
              <b>{list.length}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className={calendar ? 'ba-agenda' : 'ba-board'}>
          {entries.map(([key, list]) => (
            <section className="ba-note" key={key}>
              <h3>
                {key} · {list.length}
              </h3>
              {list.map((r) => (
                <button disabled={!active} key={r.id} onClick={() => show(r.id)}>
                  {rowLabel(table, r)}
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
      {view.layout === 'table' && rows.length > count && (
        <button className="btn" onClick={() => more(count + 50)}>
          Show more · {rows.length - count} remaining
        </button>
      )}
      {!rows.length && (
        <div className="ba-empty">
          {table.rows.length
            ? 'No matching records. Try another search or filter.'
            : active
              ? 'No records yet. Add one or import a CSV file.'
              : 'No records.'}
        </div>
      )}
      {stale ? (
        <Dialog title="App changed" onClose={close}>
          <p>Reopen this record to review its latest version.</p>
        </Dialog>
      ) : modal === 'csv' ? (
        <ImportDialog {...props} />
      ) : modal === 'fields' ? (
        <FieldsDialog {...props} />
      ) : modal === 'view' ? (
        <Dialog title="Save view" onClose={close}>
          <div className="stack">
            <label className="field">
              View name
              <input value={view.name} maxLength={100} onChange={(e) => change({ name: e.target.value })} />
            </label>
            <p className="muted">Saves the search, status filter, layout and column order for sorting.</p>
            {error && (
              <p role="alert" className="danger">
                {error}
              </p>
            )}
            <div className="row">
              {view.id && (
                <button
                  className="btn danger"
                  onClick={() =>
                    attempt(() => {
                      props.save(removeView(app, actor, view.id))
                      change(empty)
                    })
                  }
                >
                  Remove view
                </button>
              )}
              <span className="grow" />
              <button
                className="primary"
                disabled={!view.name.trim()}
                onClick={() =>
                  attempt(() => {
                    const id = view.id || crypto.randomUUID()
                    props.save(saveView(app, actor, { ...view, id }))
                    change({ id })
                  })
                }
              >
                Save
              </button>
            </div>
          </div>
        </Dialog>
      ) : (
        (modal === 'create' || selected) && <RecordDialog {...props} row={selected} />
      )}
    </div>
  )
}
