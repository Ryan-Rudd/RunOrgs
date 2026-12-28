import { useEffect, useState } from 'react'
import { runtimeCall, useLiveJobs, useRuntimeConnected } from '../runtime/client'
import { open } from '../store'
import { Details } from './common'

type Configuration = { ready: boolean; model?: string; provider?: string }

export function RuntimeUsage({ orgId, employeeId }: { orgId: string; employeeId?: string }) {
  const jobs = useLiveJobs(orgId).filter((j) => !employeeId || j.employeeId === employeeId)
  const connected = useRuntimeConnected()
  const measured = jobs.filter((j) => j.usage !== undefined)
  if (!connected && !jobs.length) return <p className="pe-hint">Connect to the execution service to view usage.</p>
  return (
    <>
      <Details
        rows={[
          ['Tasks completed', jobs.filter((j) => j.status === 'completed' && !j.needsReview).length],
          ['Needs review', jobs.filter((j) => j.status === 'completed' && j.needsReview).length],
          ['Tasks running', jobs.filter((j) => j.status === 'running').length],
          [
            'Reported tokens',
            measured.length
              ? measured.reduce((sum, j) => sum + (j.usage ?? 0), 0).toLocaleString()
              : 'Unavailable',
          ],
        ]}
      />
      <p className="pe-hint">
        {!connected && 'Showing the last known values. '}Token counts include only tasks with usage reported by
        Hermes. Check your provider for charges.
      </p>
    </>
  )
}

/** Ask for public connection metadata only. Never request keys or profile files. */
export function RuntimeModel({ settings = false }: { settings?: boolean }) {
  const [configuration, setConfiguration] = useState<Configuration>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    setError('')
    void runtimeCall<Configuration>('config', {})
      .then((config) => {
        if (current) setConfiguration(config)
      })
      .catch((error) => {
        if (current)
          setError(error instanceof Error ? error.message : 'Unable to read the execution configuration.')
      })
    return () => {
      current = false
    }
  }, [attempt])
  return (
    <div className="stack">
      {configuration ? (
        <Details
          rows={[
            ['Provider', configuration.provider || 'Not configured'],
            ['Model', configuration.model || 'Not configured'],
            ['Configuration', configuration.ready ? 'Configured' : 'Needs configuration'],
          ]}
        />
      ) : error ? (
        <div className="row">
          <p role="alert" className="danger grow">
            {error}
          </p>
          <button type="button" className="btn" onClick={() => retry((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status" className="muted">
          Checking Hermes configuration…
        </p>
      )}
      <p className="pe-hint">
        Hermes uses the shared connection in Infrastructure settings. Provider charges may apply. This employee has
        a separate identity and conversation history.
      </p>
      {settings && (
        <button className="btn" type="button" onClick={() => open('settings', undefined, 'Infrastructure')}>
          Provider settings
        </button>
      )}
    </div>
  )
}
