import type { BudgetStatus } from '../../../electron/runtime/budget'
import type { Task } from '../../model'
import type { Entry } from './schema'
import { pct } from './analysis'

type Dispatch = Pick<
  BudgetStatus['rows'][number],
  | 'organizationId'
  | 'employeeId'
  | 'taskId'
  | 'attemptId'
  | 'measurement'
  | 'amountCents'
  | 'boundCents'
  | 'occurredAt'
  | 'provider'
  | 'sourceReference'
>
export const taskMonth = (t: Task) =>
  t.at && Number.isFinite(new Date(t.at).getTime()) ? new Date(t.at).toISOString().slice(0, 7) : ''
export function previousMonth(period: string) {
  const date = new Date(period + '-01T00:00:00.000Z')
  date.setUTCMonth(date.getUTCMonth() - 1)
  return date.toISOString().slice(0, 7)
}
const costs = (charges: Dispatch[]) => {
  let confirmed = 0,
    estimated = 0,
    reserved = 0,
    unknown = 0
  for (const d of charges) {
    if (d.measurement === 'confirmed' && d.amountCents != null) confirmed += d.amountCents
    if (d.measurement === 'estimated' && d.amountCents != null) estimated += d.amountCents
    if (d.measurement === 'reserved' && d.boundCents != null) reserved += d.boundCents
    if (d.measurement === 'unknown' || (d.measurement === 'reserved' && d.boundCents == null)) unknown++
  }
  return { confirmed, estimated, reserved, unknown, dispatches: charges.length }
}
export function investigate(
  orgId: string,
  tasks: Task[],
  person: string,
  period: string,
  observations: Entry[],
  dispatches: Dispatch[],
) {
  const selected = tasks.filter(
    (t) => t.data?.live === true && taskMonth(t) === period && (!person || t.employeeId === person),
  )
  const people = new Map(selected.map((t) => [t.id, t.employeeId]))
  const attempts = new Set<string>(),
    fees = new Map<string, Dispatch[]>(),
    evidence = new Map<string, Entry[]>()
  for (const d of dispatches) {
    if (d.organizationId !== orgId || people.get(d.taskId) !== d.employeeId || attempts.has(d.attemptId)) continue
    attempts.add(d.attemptId)
    const list = fees.get(d.taskId) || []
    list.push(d)
    fees.set(d.taskId, list)
  }
  for (const e of observations) {
    if (
      e.organizationId !== orgId ||
      !e.assignmentId ||
      !people.has(e.assignmentId) ||
      (e.employeeId && e.employeeId !== people.get(e.assignmentId))
    )
      continue
    const list = evidence.get(e.assignmentId) || []
    list.push(e)
    evidence.set(e.assignmentId, list)
  }
  const issues = new Map<string, number>()
  const items = selected.map((t) => {
    const status = String(t.data?.runtimeStatus || t.status)
    const completed = status === 'completed'
    const review = completed && t.data?.needsReview === true
    const failed = status === 'failed'
    const updated = Number(t.data?.updated || 0),
      deadline = Number(t.data?.deadline || 0)
    const onTime = completed && updated > 0 && deadline > 0 ? updated <= deadline : undefined
    const error = typeof t.data?.error === 'string' ? t.data.error.trim() : ''
    if (failed && error) issues.set(error, (issues.get(error) ?? 0) + 1)
    const charges = fees.get(t.id) || []
    return {
      task: t,
      status,
      failed,
      completed,
      review,
      onTime,
      error,
      charges,
      cost: costs(charges),
      records: evidence.get(t.id) || [],
    }
  })
  const finished = items.filter((x) => x.completed)
  const dated = finished.filter((x) => x.onTime !== undefined)
  const onTime = dated.filter((x) => x.onTime)
  const failures = items.filter((x) => x.failed)
  const review = finished.filter((x) => x.review)
  const repeated = [...issues].filter(([, count]) => count > 1)
  return {
    items,
    finished,
    dated,
    onTime,
    failures,
    review,
    repeated,
    cost: costs([...fees.values()].flat()),
    completion: pct(finished.length, items.length),
    onTimeRate: pct(onTime.length, dated.length),
  }
}
