import { localReview } from './execution'
import { services } from '../services'
import { uid, log, type Workspace, type Approval, type Org } from '../model'
import { resourceDecision } from '../resources/decisions'
import { syncStatus } from '../simulation/tasks'
import { approvalAction, deliver, effectivePolicy, expire, sheetDrafts, sameReview, monthSpend } from './policy'

export type Decision = 'Approved' | 'Declined' | 'Changes requested'
export function blockReason(o: Org, a: Approval, selected?: number[]) {
  if (!localReview(o, a)) return 'This request must be reviewed by the background service.'
  const e = o.employees.find((employee) => employee.id === a.employeeId && !employee.archived)
  if (!e) return 'Employee unavailable'
  if (
    (a.type === 'Knowledge') !== !!a.data?.knowledgeId ||
    (a.type === 'Vault') !== !!a.data?.vaultId ||
    (a.type === 'Cross-company') !== !!a.data?.targetOrgId ||
    (a.type === 'Delegation') !== !!a.data?.delegateId
  )
    return 'The request no longer matches the linked resource.'
  if (
    Array.isArray(a.data?.attachments) &&
    a.data.attachments.some((id) => !o.files.some((f) => f.id === id && !f.trashed))
  )
    return 'A linked attachment is unavailable.'
  const action = approvalAction(a)
  if (!action) return
  const rule = effectivePolicy(o, e, action, a.amount)
  if (rule.behavior === 'Blocked') return rule.reason
  if (action === 'delegate') {
    const task = o.tasks.find((item) => item.id === a.taskId)
    const delegate = o.employees.find((item) => item.id === a.data?.delegateId && !item.archived)
    if (
      !delegate ||
      !task ||
      task.instructions !== a.data?.body ||
      task.by !== a.employeeId ||
      task.employeeId !== delegate.id ||
      task.status !== 'Waiting for approval'
    )
      return 'The recipient or instructions changed. Please request a fresh delegation.'
  }
  if (action === 'spending') {
    if (!a.amount || a.amount < 0) return 'A valid transaction amount is required.'
    if (a.data?.recurring && !o.settings.allowRecurring) return 'Recurring payments disabled'
    if (
      o.settings.merchants &&
      !String(o.settings.merchants)
        .toLowerCase()
        .split(',')
        .map((s) => s.trim())
        .includes(String(a.data?.merchant).toLowerCase())
    )
      return 'Merchant outside approved list'
    if (
      o.settings.restrictedCategories &&
      String(o.settings.restrictedCategories)
        .toLowerCase()
        .split(',')
        .map((s) => s.trim())
        .includes(String(a.data?.category).toLowerCase())
    )
      return 'Restricted category'
  }
  if (action === 'communication' && a.drafts) {
    const drafts = a.drafts.filter((_, i) => !selected || selected.includes(i))
    if (drafts.some((d) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.to) || !d.subject.trim() || !d.body.trim()))
      return 'Check the recipient, subject and body of each selected draft.'
    if (o.settings.allowedDomains) {
      const allowed = String(o.settings.allowedDomains)
        .toLowerCase()
        .split(',')
        .map((d) => d.trim())
      if (drafts.some((d) => !allowed.includes(d.to.toLowerCase().split('@').pop() ?? '')))
        return 'Recipient domain outside approved list'
    }
    if (o.settings.dailyLimit != null) {
      const midnight = new Date().setHours(0, 0, 0, 0)
      const sent = o.approvals.reduce(
        (count, request) =>
          request.status === 'Approved' &&
          request.drafts &&
          Number(request.data?.decidedAt ?? request.at) >= midnight
            ? count + (request.selected?.length ?? request.drafts.length)
            : count,
        0,
      )
      if (sent + drafts.length > Number(o.settings.dailyLimit))
        return 'Daily limit reached. Select fewer drafts or review Communications.'
    }
  }
  if (action === 'accounts') {
    const services = String(o.settings.allowedServices ?? '')
      .toLowerCase()
      .split(',')
      .map((s) => s.trim())
    if (o.settings.allowedServices && !services.includes(String(a.data?.service).toLowerCase()))
      return 'Service outside approved list'
    if (
      o.settings.managedEmail !== false &&
      !o.vault.some(
        (item) =>
          item.type === 'Email accounts' && item.data?.email && item.data.email === a.data?.email && !item.trashed,
      )
    )
      return 'A managed company email is required'
  }
}

export function decide(
  w: Workspace,
  orgId: string,
  snapshot: Approval,
  decision: Decision,
  selected: number[],
  note: string,
): string | undefined {
  const o = w.orgs.find((org) => org.id === orgId)
  const a = o?.approvals.find((item) => item.id === snapshot.id)
  if (!o || !a || !localReview(o, a) || a.status !== 'Pending' || !sameReview(a, snapshot))
    return 'Request changed. Reopen it to review.'
  const stale = () => {
    expire(o, a, 'Request expired or changed. A fresh request is required.')
    return a.decision
  }
  if ((a.expires && a.expires <= Date.now()) || !sameReview(sheetDrafts(o, a), a.drafts)) return stale()
  const approved = decision === 'Approved'
  const agent = o.employees.find((e) => e.id === a.employeeId)
  const task = o.tasks.find((t) => t.id === a.taskId)
  const picked = a.drafts?.map((_, i) => i).filter((i) => selected.includes(i)) ?? []
  if (approved) {
    if (a.drafts && !picked.length) return 'Select at least one draft.'
    const reason = blockReason(o, a, picked)
    if (reason) return reason
    if (a.type === 'Cross-company') {
      const target = w.orgs.find((org) => org.id === a.data?.targetOrgId)
      const rel = o.relationships.find((r) => r.id === a.data?.relationId)
      const text = a.data?.body
      if (!target || !rel || !agent || typeof text !== 'string' || !deliver(target, o, rel, agent, text))
        return stale()
    }
  }
  if (!resourceDecision(o, a, approved)) return stale()
  const at = Date.now()
  const action = approvalAction(a)
  const policyAtDecision =
    agent && action ? effectivePolicy(o, agent, action, a.amount).reason : 'Owner approval required'
  const balance = Math.max(0, Number(o.settings.monthlyBudget ?? 0) - monthSpend(o))
  const remaining = approved && a.drafts && a.drafts.length > picked.length
  const summary =
    (approved && a.drafts
      ? services.email.authorize(a, picked).outcome
      : approved && action === 'spending'
        ? services.payment.authorize(a).outcome
        : decision) + (note.trim() ? ' · ' + note.trim() : '')
  a.status = decision
  a.decision = summary
  a.data = { ...a.data, decidedAt: at }
  if (approved && a.drafts) a.selected = picked
  if (remaining && a.drafts) {
    const rest = a.drafts.map((_, i) => i).filter((i) => !picked.includes(i))
    const rows = Array.isArray(a.data.draftRows) ? a.data.draftRows : a.drafts.map((_, i) => String(i + 1))
    const next: Approval = {
      ...a,
      id: uid(),
      status: 'Pending',
      at,
      title: 'Review ' + rest.length + ' remaining outreach ' + (rest.length === 1 ? 'draft' : 'drafts'),
      drafts: rest.map((i) => a.drafts![i]),
      selected: undefined,
      decision: undefined,
      data: { ...a.data, draftRows: rest.map((i) => rows[i]) },
    }
    delete next.data!.decidedAt
    delete next.data!.editing
    o.approvals.unshift(next)
    log(o, next.title, 'Approvals', a.employeeId, next.id, true)
  }
  a.data.policyAtDecision = policyAtDecision
  if (action === 'spending') {
    a.data.budgetAtReview = balance
    a.data.currencyAtReview = o.currency ?? 'USD'
  }
  if (task) {
    if (!approved) task.status = 'Blocked'
    else if (a.type === 'Delegation') task.status = 'Queued'
    else if (task.status !== 'Working') task.status = remaining ? 'Waiting for approval' : 'Complete'
    task.data = {
      ...task.data,
      lastDecision: decision,
      approvedCount: Number(task.data?.approvedCount || 0) + (approved ? picked.length : 0),
    }
  }
  let thread =
    o.conversations.find((c) => c.id === a.conversationId && !c.sourceId) ??
    o.conversations.find(
      (c) =>
        !c.sourceId && !c.relationId && !c.archived && c.members.length === 1 && c.members.includes(a.employeeId),
    )
  if (!thread && agent) {
    thread = { id: uid(), members: [agent.id], messages: [] }
    o.conversations.push(thread)
  }
  if (thread) {
    thread.messages.push({
      id: uid(),
      sender: 'owner',
      text: summary + ' · ' + a.title,
      at,
      tasks: task ? [task.id] : undefined,
    })
    a.conversationId = thread.id
  }
  for (const n of o.notifications) if (n.targetId === a.id) n.read = true
  log(o, decision + ' · ' + a.title, 'Approvals', a.employeeId, a.id, true)
  o.events[0].outcome = decision
  if (agent) syncStatus(o, agent.id)
  if (task && task.employeeId !== a.employeeId) syncStatus(o, task.employeeId)
}
