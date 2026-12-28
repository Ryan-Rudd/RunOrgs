import { onShift } from './hours'
import { uid, log, type Employee, type Org, type Task } from '../model'

export const oneDay = 24 * 60 * 60 * 1000

export function progressLabel(task: Task) {
  if (task.status === 'Waiting for approval' && task.unit === 'drafts') {
    const pending = Math.max(0, (task.progress ?? 0) - Number(task.data?.approvedCount ?? 0))
    return pending + (pending === 1 ? ' draft' : ' drafts')
  }
  if (task.status !== 'Working') return task.status
  if (task.total && task.progress != null) return task.progress + ' of ' + task.total
  return 'In progress'
}

export const unavailable = new Set([
  'Starting',
  'Connecting',
  'Disconnected',
  'Reconnecting',
  'Failed',
  'Terminated',
  'Offline',
  'Paused',
])

export function syncStatus(o: Org, employeeId: string, now = Date.now()) {
  const e = o.employees.find((e) => e.id === employeeId)
  if (!e || e.archived) return
  const tasks = o.tasks.filter((t) => t.employeeId === e.id)
  const active = tasks.find((t) => t.status === 'Working')
  const waiting = tasks.find((t) => t.status === 'Waiting for approval')
  const next = onShift(o, e, now)
    ? tasks.find((t) => t.status === 'Queued' && Number(t.data?.nextAt || 0) <= now)
    : undefined
  e.status = active || next ? 'Working' : waiting ? 'Waiting for approval' : 'Idle'
  const pc = o.computers.find((c) => c.employeeId === e.id && !unavailable.has(c.status))
  if (!pc || pc.controlled) return
  pc.status = e.status
  pc.activity = active?.data?.activity ? String(active.data.activity) : ((active || next)?.title ?? waiting?.title)
}

const kinds = [
  ['briefing', /daily (?:brief|summary|update)|(?:brief|report).*every (?:day|morning)/i, 'Daily briefing'],
  [
    'email',
    /(?:draft|write|prepare|compose|send)\b.*(?:e-?mail|outreach|message|invitation)|outreach draft/i,
    'Draft an email',
  ],
  [
    'research',
    /(?:potential|prospective|enterprise) customers|\b(?:leads?|prospects?|customers?|clients?|businesses)\b/i,
    'Research prospects',
  ],
  ['report', /weekly|report|briefing/i, 'Weekly report'],
  ['expenses', /expenses?|spending|costs?|budget/i, 'Review operating expenses'],
  ['plan', /\bplan\b|roadmap|strategy|milestones/i, 'Project plan'],
  ['spreadsheet', /spreadsheet|workbook|sheet\b/i, 'Create a spreadsheet'],
  ['document', /document|draft|memo|write|notes?\b/i, 'Working document'],
] as const

export function classify(text: string) {
  return kinds.find(([, pattern]) => pattern.test(text))?.[0] ?? 'assignment'
}

export function titleFor(text: string) {
  const workflow = classify(text)
  const count = requestedCount(text)
  if (workflow === 'research') return 'Research ' + count + ' potential customers'
  if (workflow === 'plan' && /30[ -]day/i.test(text)) return '30-day operating plan'
  return kinds.find(([kind]) => kind === workflow)?.[2] || text.slice(0, 100)
}

export function requestedCount(text: string) {
  return Math.max(1, Math.min(100, Number(text.match(/\b(\d+)\b/)?.[1] || 10)))
}

export function taskThread(o: Org, e: Employee) {
  const current = o.conversations.find((c) => c.id === o.chatId)
  const direct = o.conversations.find(
    (c) => !c.archived && c.members.length === 1 && c.members[0] === e.id && !c.relationId,
  )
  return current?.members.includes(e.id) && !current.archived && !current.relationId ? current : direct
}

export function requestDelegation(o: Org, task: Task, candidate: Employee) {
  if (!task.by) return
  task.status = 'Waiting for approval'
  task.data = { ...task.data, reviewDelegation: true }
  const approvalId = uid()
  o.approvals.unshift({
    id: approvalId,
    title: 'Delegate to ' + candidate.name,
    type: 'Delegation',
    employeeId: task.by,
    taskId: task.id,
    conversationId: task.conversationId,
    status: 'Pending',
    at: Date.now(),
    reason:
      'Authorize this assignment to ' + candidate.name + '. External actions remain subject to separate review.',
    data: { delegateId: candidate.id, body: task.instructions || task.title },
  })
  syncStatus(o, candidate.id)
  log(o, 'Review delegation to ' + candidate.name, 'Approvals', task.by, approvalId, true)
}

export function assign(
  o: Org,
  employeeId: string,
  title: string,
  instructions = title,
  conversationId?: string,
  by?: string,
  review = false,
): Task {
  const e = o.employees.find((e) => e.id === employeeId && !e.archived)
  if (!e || !title.trim()) throw Error('Select an employee and enter a task.')
  const at = Date.now()
  const workflow = classify(instructions)
  const total = workflow === 'research' ? requestedCount(instructions) : 3
  const computer = o.computers.find((c) => c.employeeId === e.id && c.status !== 'Terminated')
  const blocked =
    !onShift(o, e, at) ||
    o.paused ||
    e.paused ||
    computer?.controlled ||
    (computer && unavailable.has(computer.status))
  const task: Task = {
    id: uid(),
    at,
    employeeId,
    title,
    instructions,
    by,
    status: blocked ? 'Queued' : 'Working',
    progress: 0,
    total,
    conversationId: conversationId || taskThread(o, e)?.id,
    data: { workflow, nextAt: at + 1000, agentDelegation: !!by },
  }
  o.tasks.unshift(task)
  if (by && review) {
    requestDelegation(o, task, e)
    return task
  }
  syncStatus(o, employeeId)
  log(o, (by ? 'Delegated · ' : 'Assigned · ') + title, 'Tasks', employeeId, task.id)
  return task
}

export function teamSummary(o: Org) {
  return o.employees
    .filter((e) => !e.archived)
    .map((e) => {
      const tasks = o.tasks.filter((t) => t.employeeId === e.id)
      const task =
        tasks.find((t) => t.status === 'Working') || tasks.find((t) => t.status === 'Waiting for approval')
      const state = o.paused || e.paused ? 'Paused' : task ? task.title + ' · ' + progressLabel(task) : e.status
      return '- **' + e.name + '** — ' + state
    })
    .join('\n')
}
