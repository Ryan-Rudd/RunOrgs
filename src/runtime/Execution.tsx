import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Pause, Play, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { Schedule, Stats } from '../../electron/runtime/types'
import type { Org } from '../model'
import { connectionError, displayProvider, type ActiveConnection } from '../onboarding/runtime-types'
import { usesHermes } from '../operations/execution'
import { requestEmergency } from '../operations/live'
import { confirmAction, toast, useApp } from '../store'
import { Background } from './Setup'
import { runtimeCall } from './client'
import './execution.css'

function useHealth() {
  return useQuery({
    queryKey: ['runtime', 'health'],
    queryFn: () => runtimeCall<Stats>('health'),
    enabled: !!window.desktop,
    retry: false,
    refetchInterval: 10_000,
    gcTime: 0,
  })
}

function Statistics({ stats }: { stats: Stats }) {
  const gb = (n: number) => (n / 1024 ** 3).toFixed(1) + ' GB'
  const rows = [
    ['Active identities', stats.identities],
    ['Workers', stats.workers + ' / ' + stats.maxWorkers],
    ['Queued or blocked', stats.queued],
    ['Daily attempts', stats.calls + ' / ' + stats.dailyLimit],
  ]
  return (
    <>
      <dl className="rt-metrics">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>Resource usage and networking</summary>
        <dl className="rt-diagnostics">
          <div>
            <dt>Service uptime</dt>
            <dd>
              {Math.floor(stats.uptime / 3600)} h {Math.floor(stats.uptime / 60) % 60} min
            </dd>
          </div>
          <div>
            <dt>Service memory</dt>
            <dd>{Math.round(stats.rss / 2 ** 20)} MB</dd>
          </div>
          <div>
            <dt>System memory</dt>
            <dd>
              {gb(stats.free)} free of {gb(stats.total)}
            </dd>
          </div>
          <div>
            <dt>One-minute load</dt>
            <dd>{stats.load.toFixed(2)}</dd>
          </div>
          <div>
            <dt>Reported tokens today</dt>
            <dd>{stats.tokens.toLocaleString()} · UTC</dd>
          </div>
          <div>
            <dt>Network</dt>
            <dd>{stats.remote ? 'Remote TLS configured' : 'Local service'}</dd>
          </div>
        </dl>
        <p className="ob-hint">
          See Computers for employee desktops and browsers. Manage workspace files in Storage.
        </p>
      </details>
      {stats.calls >= stats.dailyLimit && (
        <p className="ob-hint">
          Daily attempt limit reached. Queued work waits for the next UTC day or a higher limit.
        </p>
      )}
    </>
  )
}

type Health = ReturnType<typeof useHealth>
function ServiceStatus({ health }: { health: Health }) {
  const { data, error, isFetching, dataUpdatedAt } = health
  return (
    <div className="rt-overview">
      <div className="row">
        <h3 className="grow">
          {error
            ? 'Service unavailable'
            : !data
              ? 'Checking service…'
              : data.stopped
                ? 'Service stopping'
                : data.remote
                  ? 'Self-hosted service connected'
                  : 'Local service connected'}
        </h3>
        {!!dataUpdatedAt && (
          <small className="muted">Last check {new Date(dataUpdatedAt).toLocaleTimeString()}</small>
        )}
        <button
          type="button"
          title="Refresh service health"
          aria-label="Refresh service health"
          disabled={isFetching}
          onClick={() => void health.refetch()}
        >
          <RefreshCw />
        </button>
      </div>
      {error ? <p role="alert">{connectionError(error)}</p> : data && <Statistics stats={data} />}
    </div>
  )
}

export function InfrastructureOverview({ onExecution }: { onExecution: () => void }) {
  const health = useHealth()
  const profile = useApp((s) => s.ws.prefs.awsProfile)
  const orgId = useApp((s) => s.ws.orgs.find((o) => o.id === s.ws.active && usesHermes(o))?.id)
  const model = useQuery({
    queryKey: ['runtime', 'model', orgId],
    queryFn: () => runtimeCall<ActiveConnection>('config', orgId ? { orgId } : {}),
    retry: false,
    refetchInterval: 10_000,
    gcTime: 0,
  })
  return (
    <section className="rt-settings rt-overview">
      <ServiceStatus health={health} />
      <div className="row rt-resource-links">
        <div className="grow">
          <p>
            {model.isError
              ? 'Model status unavailable'
              : !model.data
                ? 'Checking model…'
                : model.data.ready
                  ? displayProvider(model.data.provider) + ' · ' + model.data.model
                  : 'Connect a model in AI providers'}
          </p>
          <p className="ob-hint">
            {profile ? 'Saved AWS profile · ' + profile + ' · Verify in AWS connections' : 'No AWS profile saved'}
          </p>
        </div>
        <button type="button" className="btn" onClick={onExecution}>
          Limits and schedules <ArrowRight />
        </button>
      </div>
    </section>
  )
}

function Limits({ health }: { health: Health }) {
  const stats = health.data!
  const [workers, setWorkers] = useState<string>()
  const [daily, setDaily] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    if (saving) return
    const maxWorkers = Number(workers ?? stats.maxWorkers)
    const dailyLimit = Number(daily ?? stats.dailyLimit)
    if (
      !Number.isInteger(maxWorkers) ||
      maxWorkers < 1 ||
      maxWorkers > 16 ||
      !Number.isInteger(dailyLimit) ||
      dailyLimit < 1 ||
      dailyLimit > 10000
    ) {
      setError('Choose 1–16 workers and 1–10,000 attempts per day.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await runtimeCall('limits', { maxWorkers, dailyLimit })
      const result = await health.refetch()
      if (result.error || result.data?.maxWorkers !== maxWorkers || result.data.dailyLimit !== dailyLimit) {
        setError('Unable to confirm these limits. Refresh the service status before trying again.')
        return
      }
      setWorkers(undefined)
      setDaily(undefined)
      toast('Service limits saved.')
    } catch (e) {
      setError(connectionError(e))
    } finally {
      setSaving(false)
    }
  }
  return (
    <form
      className="rt-overview"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <h3>Resource limits</h3>
      <p className="ob-hint">
        Applies to all live organizations. Daily attempts include retries and reset at midnight UTC. Provider usage
        may incur charges beyond these limits.
      </p>
      <div className="rt-limits">
        <label className="field">
          Concurrent workers
          <input
            type="number"
            required
            min={1}
            max={16}
            value={workers ?? stats.maxWorkers}
            disabled={saving}
            onChange={(e) => setWorkers(e.target.value)}
          />
        </label>
        <label className="field">
          Daily attempts
          <input
            type="number"
            required
            min={1}
            max={10000}
            value={daily ?? stats.dailyLimit}
            disabled={saving}
            onChange={(e) => setDaily(e.target.value)}
          />
        </label>
        <button className="btn" disabled={saving || (workers === undefined && daily === undefined)}>
          {saving ? 'Saving…' : 'Save limits'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

const cadences = [
  [0, 'Once'],
  [30, 'Every 30 minutes'],
  [60, 'Hourly'],
  [1440, 'Every 24 hours'],
  [10080, 'Every 7 days'],
  [-1, 'Custom interval'],
] as const
const localDate = (at: number) => {
  const time = new Date(at)
  return new Date(at - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const clock = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const cadence = (ms: number) => cadences.find(([n]) => ms === n * 60000)?.[1] ?? 'Every ' + ms / 60000 + ' min'

function ScheduleForm({ org, onCancel, onSave }: { org: Org; onCancel: () => void; onSave: () => void }) {
  const staff = org.employees.filter((e) => !e.archived && !e.paused)
  const [employee, setEmployee] = useState(staff[0]?.id || '')
  const [time, setTime] = useState(() => localDate(Date.now() + 3600000))
  const [repeat, setRepeat] = useState(0)
  const [minutes, setMinutes] = useState('15')
  const [missed, setMissed] = useState<'skip' | 'once'>('skip')
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function schedule() {
    if (saving) return
    const due = new Date(time).getTime()
    const interval = repeat === -1 ? Number(minutes) : repeat
    if (!Number.isFinite(due) || due <= Date.now() || localDate(due) !== time)
      return setError('Choose a valid future time in your current time zone.')
    if (!Number.isInteger(interval) || interval < 0 || interval > 525600 || (repeat === -1 && !interval))
      return setError('Choose a repeat interval between 1 and 525,600 minutes.')
    if (!text.trim()) return setError('Describe the responsibility.')
    if (org.paused || !staff.some((e) => e.id === employee))
      return setError('Select an available employee in an active organization.')
    setSaving(true)
    setError('')
    try {
      await runtimeCall('schedule', {
        orgId: org.id,
        employeeId: employee,
        due,
        interval: interval * 60000,
        missed,
        text: text.trim(),
      })
      onSave()
      toast('Responsibility scheduled.')
    } catch (e) {
      setError(connectionError(e))
    } finally {
      setSaving(false)
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void schedule()
      }}
    >
      <fieldset className="rt-overview" disabled={saving}>
        <div className="ob-pair">
          <label className="field">
            Employee
            <select required value={employee} onChange={(e) => setEmployee(e.target.value)}>
              {staff.map((e) => (
                <option value={e.id} key={e.id}>
                  {e.name} · {e.role}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            First run
            <input type="datetime-local" value={time} required onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <label className="field">
          Responsibility
          <textarea
            required
            rows={3}
            maxLength={16000}
            value={text}
            placeholder="Prepare the weekly executive briefing"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="ob-pair">
          <label className="field">
            Repeat
            <select value={repeat} onChange={(e) => setRepeat(Number(e.target.value))}>
              {cadences.map(([n, label]) => (
                <option key={n} value={n}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            If missed
            <select value={missed} onChange={(e) => setMissed(e.target.value === 'once' ? 'once' : 'skip')}>
              <option value="skip">Skip if at least one minute late</option>
              <option value="once">Run once when available</option>
            </select>
          </label>
        </div>
        {repeat === -1 && (
          <label className="field">
            Interval in minutes
            <input
              type="number"
              min={1}
              max={525600}
              required
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
        )}
        <p className="ob-hint">
          Times use {Intl.DateTimeFormat().resolvedOptions().timeZone}. Repeats use elapsed time and can shift by
          an hour when daylight saving changes. Employee work hours still apply.
        </p>
        <p className="ob-hint">
          Scheduled work can incur charges. If no provider is configured, the first run will use this company’s
          first available connection. Recreate schedules after changing the connection.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <span className="grow" />
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary">
            {saving ? 'Scheduling…' : 'Schedule task'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

function Responsibilities({ org }: { org: Org }) {
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const available = org.employees.some((e) => !e.archived && !e.paused)
  const schedules = useQuery({
    queryKey: ['runtime', 'schedules', org.id],
    queryFn: () => runtimeCall<Schedule[]>('schedules', { orgId: org.id }),
    retry: false,
    refetchInterval: 15000,
    gcTime: 0,
  })
  async function remove(id: string) {
    if (pending) return
    setPending(id)
    setError('')
    try {
      await runtimeCall('unschedule', { orgId: org.id, id })
      await schedules.refetch()
      toast('Schedule removed.')
    } catch (e) {
      setError(connectionError(e))
    } finally {
      setPending('')
    }
  }
  return (
    <div className="rt-overview">
      <div className="row ob-wrap">
        <h3 className="grow">Scheduled responsibilities</h3>
        {!adding && available && !org.paused && (
          <button type="button" className="btn" onClick={() => setAdding(true)}>
            <Plus />
            New schedule
          </button>
        )}
      </div>
      {org.paused ? (
        <p className="ob-hint">Resume this organization to schedule work.</p>
      ) : (
        !available && <p className="ob-hint">Appoint or resume an employee before scheduling work.</p>
      )}
      {adding && (
        <ScheduleForm
          org={org}
          onCancel={() => setAdding(false)}
          onSave={() => {
            setAdding(false)
            void schedules.refetch()
          }}
        />
      )}
      {schedules.error ? (
        <p role="alert">
          {connectionError(schedules.error)} <button onClick={() => void schedules.refetch()}>Retry</button>
        </p>
      ) : schedules.data?.length ? (
        schedules.data.map((s) => {
          const employee = org.employees.find((e) => e.id === s.employeeId)
          return (
            <div className="row rt-schedule" key={s.id}>
              <div className="grow">
                <p>{s.text}</p>
                <p className="ob-hint">
                  {employee?.name || 'Unavailable employee'} · {cadence(s.interval)} ·{' '}
                  {!s.enabled
                    ? s.routine && s.routine.runs >= s.routine.maxRuns
                      ? 'Run limit reached'
                      : 'Disabled · Recreate after checking access'
                    : s.routine?.paused
                      ? 'Paused · Resume in Business → Automation'
                      : !s.route
                        ? 'Waiting for the first connection'
                        : 'Due ' + clock(s.due)}
                </p>
                <small className="muted">
                  {s.missed === 'skip' ? 'Skip missed runs' : 'Run once after a missed run'}
                </small>
              </div>
              <button
                type="button"
                disabled={!!pending}
                className="btn"
                aria-label={'Remove schedule for ' + (employee?.name ?? 'unavailable employee')}
                onClick={() =>
                  confirmAction(
                    'Remove schedule?',
                    'This stops future runs for this responsibility. Tasks already queued or running are unchanged.',
                    () => void remove(s.id),
                  )
                }
              >
                <Trash2 />
              </button>
            </div>
          )
        })
      ) : (
        !adding && (
          <p className="ob-hint">{schedules.data ? 'No scheduled responsibilities.' : 'Loading schedules…'}</p>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Execution() {
  const health = useHealth()
  const ws = useApp((s) => s.ws)
  const live = ws.orgs.filter(usesHermes)
  const [selected, setSelected] = useState(ws.active)
  const org = live.find((o) => o.id === selected) || live[0]
  const [changing, setChanging] = useState(false)
  if (!window.desktop)
    return (
      <p className="muted">
        Open RunOrgs Desktop to manage execution. Browser workspaces use simulated employees.
      </p>
    )
  function change() {
    setChanging(true)
    void requestEmergency(!org.paused, org.id).finally(() => {
      setChanging(false)
      void health.refetch()
    })
  }
  return (
    <div className="stack rt-settings rt-execution">
      <ServiceStatus health={health} />
      {health.data && !health.error && <Limits health={health} />}
      {!health.data?.remote && <Background />}
      {org ? (
        <>
          <div className="row rt-org-picker">
            <label className="field grow">
              Live organization
              <select disabled={changing} value={org.id} onChange={(e) => setSelected(e.target.value)}>
                {live.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={changing}
              className="btn"
              onClick={() => {
                if (org.paused)
                  confirmAction(
                    'Resume ' + org.name + '?',
                    'Queued and scheduled work may use provider quota when the service resumes. Employee holds remain in effect.',
                    change,
                  )
                else change()
              }}
            >
              {org.paused ? <Play /> : <Pause />}
              {org.paused ? 'Resume organization' : 'Pause organization'}
            </button>
          </div>
          <Responsibilities key={org.id} org={org} />
        </>
      ) : (
        <p className="ob-hint">
          Create a live organization to schedule employee responsibilities. Demonstration workspaces run
          independently.
        </p>
      )}
    </div>
  )
}
