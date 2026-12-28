import type { Org, Task } from '../model'
import { usesHermes } from '../operations/execution'

// Runtime tasks retain the daemon state even when the shared desktop model
// groups several states under one filter, such as Blocked.
export const taskState = (t: Task) =>
  t.data?.needsReview === true ? 'needs_review' : String(t.data?.runtimeStatus || t.status).toLowerCase()

export const busy = (state: string) => ['queued', 'running', 'working', 'claimed', 'starting'].includes(state)
export const canStop = (state: string) => busy(state) || state === 'waiting' || state === 'blocked'
export const canRetry = (state: string) => state === 'failed' || state === 'cancelled'

export function stateLabel(state: string) {
  const label = state.replaceAll('_', ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function hasWork(org: Org, employeeId: string) {
  return (
    usesHermes(org) &&
    org.tasks.some(
      (t) => t.employeeId === employeeId && (canStop(taskState(t)) || t.status === 'Waiting for approval'),
    )
  )
}

export function liveThreadProblem(org: Org, threadId: string): string {
  const thread = org.conversations.find((t) => t.id === threadId)
  if (!thread || thread.archived) return 'Restore this conversation before sending.'
  const employee = org.employees.find((e) => e.id === thread.members[0])
  if (!employee || employee.archived) return 'This conversation has no active employee.'
  if (thread.members.length !== 1 || thread.relationId || thread.sourceId)
    return 'Hermes requires a direct conversation with one employee.'
  if (org.paused || employee.paused)
    return 'Resume ' + (org.paused ? org.name : employee.name) + ' to send messages.'
  if (thread.attachments?.length)
    return 'Remove the attachments to continue. This Hermes connection accepts text only.'
  if ((thread.draft?.trim().length ?? 0) > 16000) return 'Shorten this message to 16,000 characters or fewer.'
  return ''
}
