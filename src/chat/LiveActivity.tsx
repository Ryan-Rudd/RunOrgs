import { useRef, useState } from 'react'
import { RotateCw, Square } from 'lucide-react'
import type { Conversation, Org } from '../model'
import { controlLive, useLiveJobs, type LiveJob } from '../runtime/client'
import { open, toast } from '../store'
import { busy, canRetry, canStop, stateLabel } from './liveTasks'

export function forThread(job: LiveJob, org: Org, thread: Conversation) {
  return job.orgId === org.id && job.conversationId === thread.id && thread.members.includes(job.employeeId)
}

export function TurnAction({
  org,
  taskId,
  state,
  compact = false,
}: {
  org: Org
  taskId: string
  state: string
  compact?: boolean
}) {
  const [pending, setPending] = useState(false)
  const [error, fail] = useState('')
  const processing = useRef(false)
  const stopping = canStop(state)
  if (!stopping && !canRetry(state)) return null
  const task = org.tasks.find((t) => t.id === taskId)
  const employee = org.employees.find((e) => e.id === task?.employeeId)
  if (!stopping && Number(task?.data?.attempt) >= 4) return <small>The retry limit has been reached.</small>
  const disabled = pending || (!stopping && (org.paused || employee?.paused || employee?.archived))
  const label = stopping ? (state === 'running' ? 'Stop generation' : 'Cancel task') : 'Retry task'
  async function run() {
    if (disabled || processing.current) return
    processing.current = true
    setPending(true)
    fail('')
    try {
      await controlLive(org.id, taskId, stopping ? 'stop' : 'retry')
      toast(stopping ? 'Stop requested. Already submitted actions may still complete.' : 'Retry requested.')
    } catch (e) {
      const message = e instanceof Error ? e.message : 'The execution service is unavailable.'
      if (compact) toast(message)
      else fail(message)
    } finally {
      processing.current = false
      setPending(false)
    }
  }
  return (
    <>
      <button
        type="button"
        className={compact ? 'ro-send' : 'btn'}
        disabled={disabled}
        title={label}
        aria-label={label}
        onClick={run}
      >
        {stopping ? <Square size={13} fill="currentColor" /> : <RotateCw size={14} />}
        {!compact && (pending ? 'Requesting…' : label)}
      </button>
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

// Only normalized assistant text is received here. Intermediate output
// belongs to the active job, never to the persisted conversation history.
export function LiveActivity({ org, thread }: { org: Org; thread: Conversation }) {
  const jobs = useLiveJobs(org.id).filter((j) => forThread(j, org, thread))
  const current = jobs.filter((j) => canStop(j.status))
  const latest = jobs.at(-1)
  if (!current.length && latest && canRetry(latest.status)) current.push(latest)
  return current.map((job) => {
    const approval = org.approvals.find((a) => a.status === 'Pending' && a.taskId === job.taskId)
    const person = org.employees.find((e) => e.id === job.employeeId)
    return (
      <section className="ro-live-job" key={job.id}>
        <div className="row">
          <button className="ro-inline-action" title="Task details" onClick={() => open('task', job.taskId)}>
            <span className="truncate">{person?.name}</span> · {stateLabel(job.status)}
          </button>
          {approval && (
            <button className="btn" onClick={() => open('approval', approval.id)}>
              Review request
            </button>
          )}
          {!busy(job.status) && <TurnAction org={org} taskId={job.taskId} state={job.status} />}
        </div>
        {job.status === 'running' && job.partial && <p className="ro-message ro-stream">{job.partial}</p>}
        {job.error && (
          <p role="alert" className="danger">
            {job.error}
          </p>
        )}
        {job.status === 'cancelled' && <small>Cancellation does not undo actions that have already run.</small>}
        {job.status === 'blocked' && job.depends && (
          <button className="btn" onClick={() => open('task', job.depends)}>
            View prerequisite
          </button>
        )}
        {job.error && (
          <button className="btn" onClick={() => open('settings', undefined, 'Execution')}>
            Execution settings
          </button>
        )}
      </section>
    )
  })
}
