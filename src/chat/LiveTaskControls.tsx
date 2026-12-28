import { useState } from 'react'
import type { Org, Task } from '../model'
import { assignLive, useLiveJobs } from '../runtime/client'
import { open, showChat, toast } from '../store'
import { TurnAction } from './LiveActivity'
import { ComputerProgress } from './Work'
import { displayText } from '../runtime/presentation'
import { canRetry, canStop, stateLabel, taskState } from './liveTasks'

export function LiveTaskControls({ org, task }: { org: Org; task: Task }) {
  const [developer, setDeveloper] = useState(false)
  const [revising, setRevising] = useState(false)
  const [text, setText] = useState((task.instructions ?? '').replace(task.title + '\n', ''))
  const [working, setWorking] = useState(false)
  const [failure, setFailure] = useState('')
  const job = useLiveJobs(org.id).find(
    (j) => j.orgId === org.id && j.taskId === task.id && j.employeeId === task.employeeId,
  )
  const state = job?.status === 'completed' && job.needsReview ? 'needs_review' : (job?.status ?? taskState(task))
  const canRevise = canRetry(state) || state === 'needs_review'
  const thread = org.conversations.find((c) => c.id === task.conversationId && c.members.includes(task.employeeId))
  const issue = job?.error || task.data?.error
  const employee = org.employees.find((e) => e.id === task.employeeId)
  const manager = org.employees.find((e) => e.id === employee?.managerId)
  const metadata = [
    ['Organization', org.name],
    ['Runtime selection', job?.localOnly ? 'Local operation' : job?.runtimeReason],
    ['Quality', !job?.localOnly ? job?.runtimeQuality : undefined],
    ['Responsible manager', manager?.name || 'Owner'],
    ['Source', job && stateLabel(job.source)],
    ['Priority', job?.priority],
    ['Scheduled', job?.due && new Date(job.due).toLocaleString()],
    ['Started', job?.started && new Date(job.started).toLocaleString()],
    ['Last update', job && new Date(job.updated).toLocaleString()],
    ['Attempt', job?.attempt],

    ['Reported tokens', job?.usage?.toLocaleString()],
    ['Input tokens', job?.breakdown?.input.toLocaleString()],
    ['Cached input', job?.breakdown?.cacheRead?.toLocaleString()],
    ['Output tokens', job?.breakdown?.output.toLocaleString()],
  ]

  return (
    <section className="stack">
      <div>
        <ComputerProgress org={org} task={task} />
        <h4>
          {job?.localOnly ? 'Local operation' : job?.runtime === 'local' ? 'RunOrgs Local' : 'Hermes'} ·{' '}
          {stateLabel(state)}
        </h4>
        {issue && (
          <p className="danger" role="alert">
            {displayText(String(issue), 'The service could not complete this request.')}
          </p>
        )}
        <details>
          <summary>Usage and timing</summary>
          <p className="muted">Provider charges are unavailable.</p>
          <dl className="ro-run-details">
            {metadata.map(
              ([name, value]) =>
                value != null && (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ),
            )}
          </dl>
        </details>
        <details onToggle={(e) => setDeveloper(e.currentTarget.open)}>
          <summary>Developer details</summary>
          {developer && (
            <div className="ro-stream">
              <p>Task ID · {task.id}</p>
              {job?.attemptId && <p>Attempt ID · {job.attemptId}</p>}
              {job?.lease && <p>Lease expires · {new Date(job.lease).toLocaleString()}</p>}
              {job && (
                <>
                  <h4>Model output</h4>
                  <pre>
                    {displayText(
                      job.result || 'No final output recorded.',
                      'Structured action handled by the service.',
                    )}
                  </pre>
                </>
              )}
              <h4>Execution log</h4>
              {org.events
                .filter((e) => e.targetId === task.id)
                .reverse()
                .map((e) => (
                  <p key={e.id}>
                    {new Date(e.at).toLocaleTimeString()} · {e.type} · {displayText(e.title, 'Activity recorded')}
                  </p>
                ))}
            </div>
          )}
        </details>
      </div>
      {canStop(state) && (
        <p className="muted">
          Stop this turn before revising it. A stop request cannot reverse actions already submitted.
        </p>
      )}
      {canRetry(state) && (
        <p className="muted">Check for any completed actions before starting another attempt.</p>
      )}
      <div className="row">
        <TurnAction org={org} taskId={task.id} state={state} />
        {canRevise && (
          <button className="btn" onClick={() => setRevising(!revising)}>
            {revising ? 'Cancel' : 'Revise instructions'}
          </button>
        )}
        {thread && (
          <button className="btn" onClick={() => showChat(thread.id)}>
            Open conversation
          </button>
        )}
        {issue && (
          <button className="btn" onClick={() => open('settings', undefined, 'AI providers')}>
            Provider settings
          </button>
        )}
      </div>
      {canRevise && revising && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (working || !text.trim() || !employee || employee.paused || org.paused) return
            setWorking(true)
            setFailure('')
            try {
              await assignLive(
                org.id,
                employee.id,
                task.title,
                text.trim() === task.title ? '' : text.trim(),
                thread?.id,
                task.parentId,
                !!job?.desktop,
                job?.model,
                job?.runtimeOverride,
              )
              setRevising(false)
              toast('Revised task submitted.')
            } catch (error) {
              setFailure(error instanceof Error ? error.message : 'The execution service is unavailable.')
            } finally {
              setWorking(false)
            }
          }}
        >
          <label className="field">
            Revised instructions
            <textarea value={text} onChange={(e) => setText(e.target.value)} required autoFocus />
          </label>
          <small>A separate task preserves the original execution record.</small>
          {failure && (
            <p className="danger" role="alert">
              {failure}
            </p>
          )}
          <button className="primary" disabled={working || !text.trim() || org.paused || employee?.paused}>
            Submit revised task
          </button>
        </form>
      )}
    </section>
  )
}
