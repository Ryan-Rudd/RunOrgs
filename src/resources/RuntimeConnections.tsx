import { useEffect, useState } from 'react'
import { Cpu, Folder, Globe, Mail, Network, Plug, RotateCw, Server } from 'lucide-react'
import type { Org } from '../model'
import type { Connection } from '../../electron/runtime/types'
import { displayProvider, type Probe } from '../onboarding/runtime-types'
import { runtimeCall } from '../runtime/client'
import { open } from '../store'
import { Avatar, Dialog } from '../ui'
import { capabilities, previewAccess, type Capability } from '../operations/capabilities'
import { displayTime, Filter } from './common'

const icons = { files: Folder, browse: Globe, delegate: Network, communication: Mail }
const summaries = {
  files: 'Store a new text document in this workspace.',
  browse: 'Ask the owner to authorize one public page.',
  delegate: 'Assign work to an employee who reports directly to the requester.',
  communication: 'Request review of an external message. Sending is disabled.',
}

export function RuntimeConnections({ org, full }: { org: Org; full: boolean }) {
  const [refresh, setRefresh] = useState(0)
  const [checking, setChecking] = useState(true)
  const [probe, setProbe] = useState<Probe>()
  const [connection, setConnection] = useState<Connection>()
  const [query, setQuery] = useState('')
  const [action, setAction] = useState<Capability>()
  useEffect(() => {
    let disposed = false
    setChecking(true)
    void Promise.allSettled([
      runtimeCall<Probe>('discover'),
      runtimeCall<Connection>('config', { orgId: org.id }),
    ]).then(([hermes, config]) => {
      if (disposed) return
      setProbe(hermes.status === 'fulfilled' ? hermes.value : undefined)
      setConnection(config.status === 'fulfilled' ? config.value : undefined)
      setChecking(false)
    })
    return () => {
      disposed = true
    }
  }, [refresh, org.id])
  const visible = (Object.keys(capabilities) as Capability[]).filter((key) =>
    (capabilities[key] + ' ' + summaries[key]).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const employees = org.employees.filter((e) => !e.archived)
  const unavailable = checking ? 'Checking…' : 'Service unavailable'
  return (
    <div className="res-integrations stack">
      <div>
        <div className="res-service res-line">
          <span className="res-brand">
            <Server />
          </span>
          <div className="grow">
            <b>Hermes Agent</b>
            <p className="res-caption">
              {checking || !probe
                ? unavailable
                : probe.ready
                  ? 'Installation verified · ' + probe.version
                  : 'Needs configuration'}
            </p>
          </div>
          <button className="btn" type="button" disabled={checking} onClick={() => setRefresh((n) => n + 1)}>
            <RotateCw />
            Check again
          </button>
        </div>
        <div className="res-service res-line">
          <span className="res-brand">
            <Cpu />
          </span>
          <div className="grow">
            <b>{!checking && connection?.provider ? displayProvider(connection.provider) : 'AI provider'}</b>
            <p className="res-caption">
              {checking || !connection
                ? unavailable
                : !connection.ready
                  ? 'Needs configuration'
                  : (connection.model || 'Model configured') +
                    (connection.verifiedAt
                      ? ' · Verified ' + displayTime(connection.verifiedAt)
                      : ' · Configured')}
            </p>
          </div>
          {full && (
            <button className="btn" type="button" onClick={() => open('settings', undefined, 'AI providers')}>
              Manage
            </button>
          )}
        </div>
      </div>
      <div>
        <h3>Company operations</h3>
        <p className="res-caption">
          The background service checks each request. Execution requires a working provider and an authorized
          employee.
        </p>
      </div>
      <Filter placeholder="Search operations" value={query} onChange={setQuery} />
      <div className="res-services">
        {visible.map((key) => {
          const Icon = icons[key]
          return (
            <div key={key} className="res-service res-line">
              <span className="res-brand">
                <Icon />
              </span>
              <div className="grow">
                <b>{capabilities[key]}</b>
                <p className="res-caption">{summaries[key]}</p>
              </div>
              <button
                type="button"
                className="btn"
                aria-label={'Review access · ' + capabilities[key]}
                onClick={() => setAction(key)}
              >
                Access
              </button>
            </div>
          )
        })}
        {!visible.length && <p className="muted">No matching operations.</p>}
      </div>
      <div className="res-service">
        <span className="res-brand">
          <Plug />
        </span>
        <div className="grow">
          <b>External tools and MCP</b>
          <p className="res-caption">
            Disabled in this execution profile. Employees cannot use authenticated accounts, third-party connectors
            or MCP servers from a personal Hermes installation.
          </p>
        </div>
      </div>
      {action && (
        <Dialog title={capabilities[action]} description={summaries[action]} onClose={() => setAction(undefined)}>
          {!employees.length && <p className="muted">No employees in this company.</p>}
          {employees.map((e) => {
            const result = previewAccess(org, e, action)
            return (
              <div key={e.id} className="res-service res-line">
                <Avatar person={e} />
                <div className="grow">
                  <b>{e.name}</b>
                  <p className="res-caption">
                    {result.behavior} · {result.reason}
                  </p>
                </div>
                {full && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setAction(undefined)
                      open('employee', e.id, 'Permissions')
                    }}
                  >
                    Permissions
                  </button>
                )}
              </div>
            )
          })}
        </Dialog>
      )}
    </div>
  )
}
