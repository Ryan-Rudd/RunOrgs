import { useState, useEffect } from 'react'
import { Boxes, RefreshCw } from 'lucide-react'
import { confirmAction, toast } from '../store'
import type { Application } from '../runtime/computer'
import type { Session } from './desktopSession'

export function ApplicationManager({
  session,
  close,
  browse,
}: {
  session: Session
  close: () => void
  browse: boolean
}) {
  const { submit, status, busy, lease } = session
  const s = status!
  const [apps, setApps] = useState<Application[]>()
  const [current, working] = useState('')
  const [query, search] = useState('')
  const [tab, view] = useState('All')
  const plan = s.plan?.resolved
  const desired = plan?.apps || []
  const locked = !!busy || s.private
  const headless = plan?.desktop === 'none'
  useEffect(() => {
    let valid = true
    if (s.running && !s.private)
      void submit({ op: 'apps' }).then((reply) => {
        if (valid) setApps(reply?.apps)
      })
    else setApps(undefined)
    return () => {
      valid = false
    }
  }, [submit, s.running, s.private, s.revision])
  async function manage(item: Application, op: 'installApp' | 'removeApp' | 'app') {
    if (!lease || locked) return
    working(item.id)
    try {
      const result = await submit({ op, app: item.id, lease })
      if (!result) return
      if (op === 'app') {
        close()
        return
      }
      const list = await submit({ op: 'apps' })
      setApps(list?.apps)
      const updated = list?.apps?.find((a) => a.id === item.id)
      if (
        updated &&
        updated.installed === (op === 'installApp') &&
        (op === 'removeApp' || (!updated.updateAvailable && updated.ready !== false))
      )
        toast(item.name + (op === 'installApp' ? ' installed.' : ' removed.'))
      else toast('Could not verify the change. Refresh the application list.')
    } finally {
      working('')
    }
  }
  const entries = apps?.filter(
    (a) =>
      [a.name, a.publisher, a.id].join(' ').toLowerCase().includes(query.toLowerCase().trim()) &&
      (tab === 'All' ||
        (tab === 'Installed' && a.installed !== false) ||
        (tab === 'Available' && a.installed === false) ||
        (tab === 'Updates' && a.updateAvailable) ||
        (tab === 'Recommended' && desired.includes(a.id))),
  )
  return (
    <>
      {plan && (
        <div className="wf-box">
          <strong className="row">
            <Boxes size={16} /> {plan.profile[0].toUpperCase() + plan.profile.slice(1)} setup
          </strong>
          {plan.bundles.length > 0 && <p className="muted">Bundles · {plan.bundles.join(', ')}</p>}
          <details>
            <summary>Planned applications ({desired.length})</summary>
            <p>{desired.join(', ') || 'No additional software requested.'}</p>
            <p className="muted">The live inventory confirms actual installation.</p>
          </details>
        </div>
      )}
      {!s.running ? (
        <>
          <p>Start the computer to inspect installed applications.</p>
          {s.actual?.apps && <p className="muted">Last verified · {s.actual.apps.join(', ')}</p>}
        </>
      ) : (
        <>
          <div className="row wf-app-filter">
            <input
              type="search"
              aria-label="Search applications"
              placeholder="Search applications"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="Show applications" value={tab} onChange={(e) => view(e.target.value)}>
              {['All', 'Installed', 'Recommended', 'Available', 'Updates'].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <button
              className="ro-icon"
              aria-label="Refresh applications"
              disabled={locked}
              onClick={() => void submit({ op: 'apps' }).then((r) => setApps(r?.apps))}
            >
              <RefreshCw />
            </button>
          </div>
          {!lease && !headless && (
            <p className="muted">Take control in focused view to manage optional applications.</p>
          )}
          {entries?.length ? (
            entries.map((a) => {
              const install = a.installed === false || a.updateAvailable || a.ready === false
              const optional = a.optional || a.installed === false
              const pending = current === a.id && (busy === 'installApp' || busy === 'removeApp' || busy === 'app')
              return (
                <div className="row ro-desk-detail wf-app" key={a.id}>
                  <div className="grow">
                    <strong>{a.name}</strong>
                    <p className="muted">
                      {a.publisher} · {a.version}
                      {a.size > 0 ? ' · ' + bytesLabel(a.size) : ''}
                    </p>
                    <small>
                      {pending ? (
                        <span role="status">
                          {busy === 'installApp' ? 'Installing…' : busy === 'removeApp' ? 'Removing…' : 'Opening…'}
                        </span>
                      ) : (
                        <span>
                          {a.state ||
                            (a.updateAvailable
                              ? 'Update required'
                              : a.installed === false
                                ? 'Available offline'
                                : a.ready === false
                                  ? 'Needs repair'
                                  : optional
                                    ? 'Installed'
                                    : 'Built in')}
                        </span>
                      )}
                      {desired.includes(a.id) && ' · Recommended'}
                      {s.activeApps?.includes(a.id) && ' · Active'}
                    </small>
                  </div>
                  {lease && !headless && (
                    <div className="row wf-controls">
                      {!install && a.launchable !== false && (optional || a.launchable) && (
                        <button
                          className="btn"
                          disabled={locked || (a.id === 'browser' && !browse)}
                          onClick={() => void manage(a, 'app')}
                        >
                          Open
                        </button>
                      )}
                      {optional && install && (
                        <button className="btn" disabled={locked} onClick={() => void manage(a, 'installApp')}>
                          {a.updateAvailable ? 'Update' : a.installed === false ? 'Install' : 'Repair'}
                        </button>
                      )}
                      {optional && a.installed !== false && (
                        <button
                          className="btn"
                          disabled={locked}
                          onClick={() =>
                            confirmAction(
                              'Remove ' + a.name + '?',
                              'Save your work and close this application before removing it. Some assignments may require this software.',
                              () => void manage(a, 'removeApp'),
                            )
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          ) : (
            <p className="muted">
              {busy
                ? 'Reading application inventory…'
                : apps?.length
                  ? 'No matching applications.'
                  : 'No inventory available.'}
            </p>
          )}
        </>
      )}
      <p className="muted">
        Optional applications use approved catalog packages with access to employee files and the display. Built-in
        package versions follow the selected image.
      </p>
    </>
  )
}
function bytesLabel(size: number) {
  return size < 1024
    ? size + ' B'
    : size < 2 ** 20
      ? Math.ceil(size / 1024) + ' KiB'
      : (size / 2 ** 20).toFixed(1) + ' MiB'
}
