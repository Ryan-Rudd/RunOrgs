import {
  log,
  uid,
  type Computer,
  type Employee,
  type FileItem,
  type Org,
  type Task,
  type Workspace,
} from '../model'
import { onShift } from './hours'
import { advanceCampaign, advanceSheet, output, requestEmail } from './output'
import { classify, oneDay, requestDelegation, requestedCount, syncStatus, unavailable } from './tasks'
import { effectivePolicy } from '../operations/policy'

/** Work is input-driven. The application owns the clock and calls tick only in the primary window. */
function show(pc: Computer | undefined, file: FileItem | undefined, app?: string) {
  if (!pc || pc.controlled || (file && file.id === pc.fileId && !app)) return
  if (file) pc.fileId = file.id
  pc.config = { ...pc.config, app: app || (file?.sheets ? 'sheet' : 'notes') }
  if (pc.session) {
    delete pc.session.browser
    delete pc.session.sheetId
    delete pc.session.tab
  }
}

function result(o: Org, t: Task, e: Employee, at: number, text: string, file?: FileItem) {
  const c = o.conversations.find((c) => c.id === t.conversationId && !c.archived && !c.relationId)
  if (c) {
    c.messages.push({
      id: uid(),
      at,
      sender: c.members.includes(e.id) ? e.id : c.members[0],
      text: c.members.includes(e.id) ? text : '**' + e.name + '** · ' + text,
      files: file ? [file.id] : undefined,
    })
    if (o.chatId !== c.id || o.page !== 'Chat') c.unread = true
  }
  if (t.status === 'Complete') log(o, e.name + ' completed ' + t.title, 'Task completion', e.id, t.id, !c?.muted)
}

function fail(o: Org, t: Task, reason: string) {
  t.status = 'Blocked'
  log(o, t.title + ' · ' + reason, 'System issues', t.employeeId, t.id, true)
}

function advance(o: Org, t: Task, e: Employee, pc: Computer | undefined, now: number) {
  const data = (t.data ??= {})
  if (data.agentDelegation && t.by) {
    const manager = o.employees.find((employee) => employee.id === t.by)
    const policy = manager && effectivePolicy(o, manager, 'delegate')
    if (!policy || policy.behavior === 'Blocked') return fail(o, t, 'Delegation is disabled for this assignment.')
    if (data.reviewDelegation || policy.behavior === 'Approval required') {
      const review = o.approvals.find((a) => a.taskId === t.id && a.type === 'Delegation')
      if (
        review?.status !== 'Approved' ||
        review.employeeId !== t.by ||
        review.data?.delegateId !== e.id ||
        review.data?.body !== t.instructions
      )
        return requestDelegation(o, t, e)
    }
  }
  // The task editor preserves the original instructions and resets progress on redirect.
  // Never replay a seeded workflow or overwrite its existing outputs using changed instructions.
  if (data.originalInstructions && t.progress === 0 && data.executing !== t.instructions) {
    data.workflow = classify(t.instructions || t.title)
    data.executing = t.instructions || t.title
    t.total = data.workflow === 'research' ? requestedCount(String(data.executing)) : 3
    delete t.files
    delete t.unit
    delete data.approvedCount
  }
  const workflow = data.workflow
  const total = Math.max(1, Math.min(100, t.total || 3))
  t.status = 'Working'
  data.nextAt = now + (workflow === 'pilot' ? 45_000 : workflow === 'scenario' ? 120_000 : 4_000)
  if (workflow === 'campaign') {
    const research = o.tasks.find((task) => task.id === t.dependencies?.[0])
    const file = o.files.find((f) => f.id === research?.files?.[0] && !f.trashed)
    if (!file || !advanceCampaign(o, t, e, file, now)) {
      return fail(o, t, 'The prospect list changed. Review the spreadsheet before drafting outreach.')
    }
    const complete = t.progress === t.total
    show(pc, file, complete ? 'mail' : undefined)
    if (complete)
      result(o, t, e, now, 'The drafts are ready in Approvals. You can review each recipient separately.', file)
    return
  }
  if (workflow === 'pilot' || workflow === 'research') {
    const file = advanceSheet(o, t, workflow === 'pilot' ? 1 : Math.ceil(total / 5), now)
    if (!file) return fail(o, t, 'Restore the prospect spreadsheet to resume this task.')
    show(pc, file)
    if ((t.progress || 0) < total) return
    t.status = 'Complete'
    result(o, t, e, now, 'The simulated list is ready with ' + total + ' prospects. Nothing has been sent.', file)
    return
  }

  t.progress = (t.progress || 0) + 1
  if (t.progress < total) {
    data.activity = t.progress === 1 ? 'Preparing ' + t.title + '…' : 'Checking ' + t.title + '…'
    return
  }
  if (workflow === 'email' || workflow === 'draft') {
    const file = requestEmail(o, t, e, now)
    show(pc, file, 'mail')
    result(o, t, e, now, 'The email is ready for review in Approvals. No message was sent.', file)
    return
  }
  t.status = 'Complete'
  if (workflow === 'scenario') {
    // Avoid pushing dozens of low-value, simultaneous completion messages into the fixture.
    log(o, 'Completed · ' + t.title, 'Task completion', e.id, t.id)
    return
  }
  const file = output(o, t, e, now)
  show(pc, file)
  result(
    o,
    t,
    e,
    now,
    'Ready for review. I saved the ' + (file.sheets ? 'spreadsheet' : 'document') + ' in Files.',
    file,
  )
  if (workflow === 'briefing') {
    t.status = 'Queued'
    t.progress = 0
    data.nextAt = now + oneDay
  }
}

function advanceOrg(o: Org, now: number) {
  if (o.paused) return
  const busy = new Map<string, number>()
  // Owner control also locks the file if a second computer is looking at it.
  const locked = new Set(o.computers.filter((c) => c.controlled).flatMap((c) => [c.fileId, c.session?.sheetId]))
  for (const t of o.tasks) {
    if (t.status !== 'Working' && t.status !== 'Queued') continue
    if (
      Number(t.data?.nextAt) > now &&
      !(t.data?.originalInstructions && t.progress === 0 && t.data?.executing !== t.instructions)
    )
      continue
    const e = o.employees.find((e) => e.id === t.employeeId)
    if (!e || e.archived || e.paused) continue
    if (!onShift(o, e, now)) {
      if (t.status === 'Working') {
        t.status = 'Queued'
        syncStatus(o, e.id, now)
      }
      continue
    }
    if (!busy.has(e.id) && busy.size >= Number(o.settings.maxEmployees || Infinity)) continue
    const count = busy.get(e.id) ?? 0
    if (count >= Number(e.profile?.concurrency || 1)) continue
    const pc = o.computers.find((c) => c.employeeId === e.id && c.status !== 'Terminated')
    if (pc && (pc.controlled || unavailable.has(pc.status))) continue
    if (!pc && o.computers.some((c) => c.employeeId === e.id)) continue
    if (t.files?.some((id) => locked.has(id))) continue
    if (
      t.dependencies?.some((id) => {
        const dep = o.tasks.find((task) => task.id === id)
        return dep?.status !== 'Complete' || dep.files?.some((f) => locked.has(f))
      })
    )
      continue
    advance(o, t, e, pc, now)
    busy.set(e.id, count + 1)
  }
  for (const id of busy.keys()) syncStatus(o, id, now)
}

export function tick(w: Workspace, now = Date.now()) {
  if (!w.ready || w.prefs.locked) return
  for (const o of w.orgs) if (o.settings.execution !== 'hermes') advanceOrg(o, now)
}
