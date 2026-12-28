import { useRef, useState } from 'react'
import { RotateCw, Square } from 'lucide-react'
import type { Conversation, Org } from '../model'
import { controlLive, type LiveJob } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { toast } from '../store'
import { canRetry, canStop } from './liveTasks'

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
      const message =
        e instanceof Error
          ? displayText(e.message, 'The execution service did not confirm this request.')
          : 'The execution service is unavailable.'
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
