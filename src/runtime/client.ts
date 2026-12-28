import { displayText, replyFor } from './presentation'
import { create } from 'zustand'
import { flush, update, useApp, secondary, viewComputer, toast } from '../store'
import type { Org, Task } from '../model'
import { usesHermes as live } from '../operations/execution'
import type { LiveJob, Snapshot, Method, RuntimeId } from '../../electron/runtime/types'
export { live }
export type { LiveJob }

// A chat handoff may open a viewer or target an already mounted one.
// Keep this single-use request out of the workspace and every other window.
type Visit = { orgId: string; employeeId: string; taskId: string; signIn: boolean; expires: number }
const visits = create<{ current?: Visit }>(() => ({}))
let cancelVisit = () => {}
export function useComputerVisit(orgId: string, employeeId?: string) {
  return visits((s) => (s.current?.orgId === orgId && s.current.employeeId === employeeId ? s.current : undefined))
}
export function privateWait(reason: unknown) {
  return typeof reason === 'string' && reason.startsWith('Private control active')
}

function eligible(visit: Visit) {
  const { orgId, employeeId, taskId, signIn } = visit
  const { ws, locked } = useApp.getState()
  const org = ws.orgs.find((o) => o.id === orgId)
  const employee = org?.employees.find((e) => e.id === employeeId)
  const job = changes
    .getState()
    .jobs.find((j) => j.orgId === orgId && j.employeeId === employeeId && j.id === taskId)
  return (
    !locked &&
    ws.active === orgId &&
    org &&
    live(org) &&
    org.settings.employeeDesktop === true &&
    employee &&
    !employee.archived &&
    employee.permissions?.computer !== false &&
    employee.profile?.desktopMode !== 'none' &&
    org.computers.some((c) => c.employeeId === employeeId) &&
    job?.desktop &&
    Date.now() < visit.expires &&
    (!signIn || (!org.paused && !employee.paused && job.status === 'waiting' && job.desktop.stage === 'signin'))
  )
}
export function visitComputer(orgId: string, task: Task, signIn = false, automatic = false) {
  const current = { orgId, taskId: task.id, employeeId: task.employeeId, signIn, expires: Date.now() + 10_000 }
  if (!eligible(current))
    return automatic
      ? undefined
      : toast('This session changed. Check the latest task before opening the computer.')
  cancelVisit()
  viewComputer(current.employeeId)
  const off = useApp.subscribe(({ ws, locked }) => {
    const org = ws.orgs.find((o) => o.id === orgId)
    if (
      locked ||
      ws.active !== orgId ||
      org?.page !== 'Chat' ||
      !org.panel ||
      !org.computers.some((c) => c.id === org.computerId && c.employeeId === current.employeeId)
    )
      cancelVisit()
  })
  const timeout = window.setTimeout(() => {
    if (visits.getState().current === current) cancelVisit()
  }, 10_000)
  cancelVisit = () => {
    off()
    window.clearTimeout(timeout)
    if (visits.getState().current === current) visits.setState({ current: undefined })
    cancelVisit = () => {}
  }
  visits.setState({ current })
}
export function consumeComputerVisit(visit: Visit) {
  if (visits.getState().current !== visit) return false
  cancelVisit()
  return !!eligible(visit)
}

const changes = create<{ jobs: LiveJob[]; issue: string; connected: boolean }>(() => ({
  jobs: [],
  issue: '',
  connected: false,
}))
export const useRuntimeIssue = () => changes((s) => s.issue)
export const useRuntimeConnected = () => changes((s) => s.connected)
export function useLiveJobs(orgId: string) {
  const jobs = changes((s) => s.jobs)
  return jobs.filter((j) => j.orgId === orgId)
}
export function useJobOutput(orgId: string, employeeId: string, messageId: string) {
  return changes((s) =>
    messageId.startsWith('answer-')
      ? s.jobs.find((j) => j.id === messageId.slice(7) && j.orgId === orgId && j.employeeId === employeeId)
          ?.desktop
      : undefined,
  )
}
let wake = () => {}
export async function runtimeCall<T = unknown>(method: Method, payload: unknown = {}): Promise<T> {
  if (!window.desktop?.runtime) throw Error('Open the desktop app to use the execution service.')
  if (
    ['enqueue', 'decision', 'schedule', 'control'].includes(method) &&
    !(method === 'control' && (payload as { action?: string })?.action === 'stop')
  ) {
    await flush()
    if (useApp.getState().saveError) throw Error('Save the workspace before submitting this request.')
  }
  try {
    const result = await window.desktop.runtime(method, payload)
    if (
      ['enqueue', 'decision', 'control', 'emergency', 'configure', 'inheritProvider', 'disconnect'].includes(
        method,
      ) ||
      (method === 'computer' && (payload as { op?: string })?.op === 'return')
    )
      wake()
    return result as T
  } catch (e) {
    throw Error(
      (e instanceof Error ? e.message : 'Execution service unavailable.').replace(
        /^Error invoking remote method [^:]+: (Error: )?/,
        '',
      ),
    )
  }
}
async function queue(
  orgId: string,
  employeeId: string,
  conversationId: string,
  text: string,
  title: string,
  parentId?: string,
  desktop = false,
  model?: string,
  runtime?: RuntimeId,
  project?: { projectId: string; deadline?: number },
) {
  const o = useApp.getState().ws.orgs.find((o) => o.id === orgId)
  if (!o || !live(o)) throw Error('Select a live organization.')
  const employee = o.employees.find((e) => e.id === employeeId && !e.archived)
  if (
    desktop &&
    (!employee ||
      o.settings.employeeDesktop !== true ||
      employee.permissions?.computer === false ||
      employee.profile?.desktopMode === 'none')
  )
    throw Error('Desktop access is disabled for this employee.')
  const thread =
    conversationId ||
    o.conversations.find((c) => c.members.length === 1 && c.members[0] === employeeId && !c.archived)?.id ||
    crypto.randomUUID()
  await runtimeCall('enqueue', {
    orgId,
    employeeId,
    conversationId: thread,
    text,
    title,
    parentId,
    ...(desktop ? { desktop: true } : {}),
    ...(model ? { model } : {}),
    ...(runtime ? { runtime } : {}),
    ...project,
    id: crypto.randomUUID(),
  })
}
export function sendLive(
  orgId: string,
  employeeId: string,
  conversationId: string,
  text: string,
  desktop = false,
) {
  return queue(orgId, employeeId, conversationId, text, text.slice(0, 100), undefined, desktop)
}
export function assignLive(
  orgId: string,
  employeeId: string,
  title: string,
  instructions: string,
  conversationId = '',
  parentId?: string,
  desktop = false,
  model?: string,
  runtime?: RuntimeId,
  project?: { projectId: string; deadline?: number },
) {
  return queue(
    orgId,
    employeeId,
    conversationId,
    [title, instructions].filter(Boolean).join('\n'),
    title,
    parentId,
    desktop,
    model,
    runtime,
    project,
  )
}
export async function controlLive(orgId: string, taskId: string, action: 'stop' | 'retry') {
  await runtimeCall('control', { orgId, taskId, action })
}

const phase: Record<LiveJob['status'], Task['status']> = {
  running: 'Working',
  queued: 'Queued',
  blocked: 'Blocked',
  failed: 'Blocked',
  cancelled: 'Paused',
  waiting: 'Waiting for approval',
  completed: 'Complete',
}
function project(o: Org, j: LiveJob, all: LiveJob[]) {
  const employee = o.employees.find((e) => e.id === j.employeeId)
  if (!employee) return
  const previous = o.tasks.find((t) => t.id === j.id)
  const needsReview = j.status === 'completed' && j.needsReview === true
  const queueReason =
    j.status === 'blocked' && j.budgetHeld
      ? 'Budget on hold · Review the company budget'
      : j.status === 'blocked' || j.status === 'queued'
        ? displayText(j.queueReason || '', '')
        : ''
  if (
    previous?.data?.updated === j.updated &&
    previous.data.runtimeStatus === j.status &&
    previous.data.queueReason === queueReason &&
    previous.data.computerStage === (j.desktop?.stage || '') &&
    previous.data.computerSteps === (j.desktop?.steps || 0) &&
    (previous.data.needsReview === true) === needsReview
  )
    return
  const thread = o.conversations.find((c) => c.id === j.conversationId)
  if (!thread) o.conversations.push({ id: j.conversationId, members: [employee.id], messages: [] })
  const c = thread || o.conversations.at(-1)!
  if (!c.members.includes(j.employeeId)) return
  const task = previous
  const parent = j.parentId ? all.find((x) => x.orgId === o.id && x.id === j.parentId) : undefined
  const record: Task = {
    id: j.id,
    title: j.title,
    employeeId: j.employeeId,
    by: j.source === 'employee' ? parent?.employeeId : j.source === 'schedule' ? 'schedule' : 'owner',
    instructions: j.text,
    status: needsReview ? 'Needs review' : phase[j.status],
    at: j.created,
    conversationId: j.conversationId,
    parentId: j.parentId,
    dependencies: j.work?.after ?? (j.depends ? [j.depends] : undefined),
    data: {
      live: true,
      projectId: j.projectId || '',
      deadline: j.deadline || 0,
      report: j.work?.mode || '',
      updated: j.updated,
      runtimeStatus: j.status,
      signIn: j.desktop?.stage === 'signin' && j.status === 'waiting',
      needsReview,
      computerStage: j.desktop?.stage || '',
      computerSheet:
        j.status === 'completed' &&
        j.desktop?.stage === 'appControl' &&
        j.desktop.sheet &&
        /^Documents\/Task-[a-f0-9-]+\.ods$/.test(j.desktop.sheet)
          ? j.desktop.sheet
          : '',
      computerFile:
        j.status === 'completed' &&
        j.desktop?.stage === 'appControl' &&
        j.desktop.id &&
        /^Documents\/Task-[a-f0-9-]+\.od[st]$/.test(j.desktop.id)
          ? j.desktop.id
          : '',
      computerSteps: j.desktop?.steps || 0,
      queueReason,
      computerProgress: j.desktop && j.summary ? displayText(j.summary, '').slice(0, 240) : '',
      error: j.error ? displayText(j.error, 'The service could not complete this task.') : '',
      attempt: j.attempt,
    },
  }
  if (j.artifact) {
    const fileId = 'artifact-' + j.id
    if (!o.files.some((f) => f.id === fileId))
      o.files.push({
        id: fileId,
        name: j.artifact.name,
        text: j.artifact.text,
        mime: 'text/plain',
        type: 'document',
        at: j.updated,
        employeeId: j.employeeId,
      })
    record.files = [fileId]
  }
  if (task) Object.assign(task, record)
  else o.tasks.push(record)
  const input = 'request-' + j.id
  if (!c.messages.some((m) => m.id === input))
    c.messages.push({
      id: input,
      sender: record.by || 'owner',
      text: j.source === 'employee' ? displayText(j.text, 'See task instructions.') : j.text,
      at: j.created,
      tasks: [j.id],
    })
  if (parent) {
    const ref = o.conversations
      .find((t) => t.id === parent.conversationId)
      ?.messages.find((m) => m.id === 'request-' + parent.id)
    if (ref && !ref.tasks?.includes(j.id)) ref.tasks = [...(ref.tasks || []), j.id]
  }
  const output = 'answer-' + j.id
  const answer = c.messages.find((m) => m.id === output)
  // The live computer strip owns transient progress. Keep one final answer
  // instead of saving every action as an employee message.
  const inline = j.desktop && ['signin', 'resumed', 'browsing', 'appControl'].includes(j.desktop.stage)
  const text = inline && j.status !== 'completed' ? '' : replyFor(j)
  if (answer) {
    if (text) answer.text = text
    else if (!j.artifact) c.messages.splice(c.messages.indexOf(answer), 1)
    if (record.files) answer.files = record.files
  } else if (text || j.artifact)
    c.messages.push({
      id: output,
      sender: j.employeeId,
      text,
      at: j.updated,
      files: record.files,
    })
}
export function reconcile(snapshot: Snapshot) {
  const previous = changes.getState().jobs
  const map = new Map((snapshot.full ? [] : previous).map((j) => [j.id, j]))
  for (const job of snapshot.jobs) map.set(job.id, job)
  const all = [...map.values()].sort((a, b) => a.created - b.created)
  changes.setState({ jobs: all, issue: '', connected: true })
  if (secondary) return
  update((w) => {
    for (const o of w.orgs) {
      if (!live(o)) continue
      for (const j of snapshot.jobs) if (j.orgId === o.id) project(o, j, all)
      for (const approval of snapshot.reviews)
        if (approval.orgId === o.id) {
          const { orgId: _orgId, ...record } = approval
          const old = o.approvals.find((a) => a.id === approval.id)
          if (old) Object.assign(old, record)
          else o.approvals.unshift(record)
        }
      for (const ev of snapshot.events)
        if (ev.orgId === o.id && !o.events.some((r) => r.id === ev.id)) {
          const event = {
            id: ev.id,
            at: ev.at,
            title: ev.type === 'Computer' ? displayText(ev.detail, 'Computer activity') : ev.detail,
            type: ev.type,
            employeeId: ev.employeeId,
            targetId: ev.taskId,
          }
          o.events.unshift(event)
          if (['Approval', 'Failed', 'Completed', 'Learning'].includes(ev.type))
            o.notifications.unshift({ ...event })
        }
      for (const e of o.employees) {
        if (e.archived) continue
        const computer = o.computers.find((c) => c.employeeId === e.id)
        if (computer) computer.name = String(computer.config?.alias || e.name + ' · Computer')
        else
          o.computers.push({
            id: 'live-' + e.id,
            employeeId: e.id,
            name: e.name + ' · Computer',
            status: 'Offline',
          })
        const jobs = all.filter((j) => j.orgId === o.id && j.employeeId === e.id)
        e.status = jobs.some((j) => j.status === 'running')
          ? 'Working'
          : jobs.some((j) => j.status === 'waiting' && j.desktop?.stage === 'signin')
            ? 'Needs attention'
            : jobs.some((j) => j.status === 'waiting')
              ? 'Waiting for approval'
              : jobs.at(-1)?.status === 'failed'
                ? 'Needs attention'
                : 'Idle'
      }
    }
  })
  // Only open a newly requested handoff in the foreground conversation.
  // Repeated snapshots must never reopen a dismissed panel or reclaim a lease.
  const { ws, locked, modal, confirm } = useApp.getState()
  const org = ws.orgs.find((o) => o.id === ws.active)
  if (locked || modal || confirm || org?.page !== 'Chat' || typeof document === 'undefined' || document.hidden)
    return
  for (const job of snapshot.jobs) {
    const handoff = job.status === 'waiting' && job.desktop?.stage === 'signin'
    const held = job.source === 'owner' && job.desktop && job.status === 'queued' && privateWait(job.queueReason)
    if (
      job.orgId !== org.id ||
      job.conversationId !== org.chatId ||
      (!handoff && !held) ||
      (held && org.panel) ||
      previous.some(
        (j) =>
          j.id === job.id &&
          (handoff
            ? j.status === 'waiting' && j.desktop?.stage === 'signin'
            : j.status === 'queued' && privateWait(j.queueReason)),
      ) ||
      (org.panel && !org.computers.some((c) => c.id === org.computerId && c.employeeId === job.employeeId))
    )
      continue
    const task = org.tasks.find((t) => t.id === job.id)
    if (task) {
      visitComputer(org.id, task, handoff, true)
      break
    }
  }
}

export function startRuntime() {
  if (!window.desktop?.runtime) return () => {}
  let cursor = 0,
    session = '',
    timer: number,
    disposed = false,
    busy = false
  let ids = ''
  const schedule = (ms: number) => {
    clearTimeout(timer)
    if (!disposed) timer = window.setTimeout(poll, ms)
  }
  async function poll() {
    if (disposed || busy) return
    const state = useApp.getState()
    const keys = JSON.stringify(
      state.ws.orgs.filter(live).map((o) => [o.id, o.employees.map((e) => [e.id, e.name, e.archived])]),
    )
    if (!state.loaded || state.locked || keys === '[]') {
      if (keys === '[]') {
        ids = ''
        changes.setState({ jobs: [], connected: false })
      }
      return schedule(1200)
    }
    busy = true
    let interval = 1600
    try {
      if (keys !== ids) {
        ids = keys
        cursor = 0
        session = ''
      }
      const response = await runtimeCall<Snapshot>('snapshot', { cursor, session })
      if (disposed) return
      if (response.full || response.jobs.length || response.events.length || response.reviews.length)
        reconcile(response)
      else changes.setState({ issue: '', connected: true })
      cursor = response.cursor
      session = response.session
      if (changes.getState().jobs.some((j) => ['queued', 'running'].includes(j.status))) interval = 220
    } catch (e) {
      changes.setState({ issue: e instanceof Error ? e.message : 'Service offline', connected: false })
      interval = 3000
    } finally {
      busy = false
      schedule(interval)
    }
  }
  wake = () => schedule(5)
  const off = useApp.subscribe((s, p) => {
    if (s.loaded !== p.loaded || s.ws.orgs.length !== p.ws.orgs.length || s.locked !== p.locked) wake()
  })
  wake()
  return () => {
    disposed = true
    clearTimeout(timer)
    off()
    wake = () => {}
  }
}
