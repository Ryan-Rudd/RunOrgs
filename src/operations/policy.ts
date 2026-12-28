import {
  levels,
  log,
  uid,
  type Approval,
  type Employee,
  type Item,
  type Org,
  type Relationship,
  type Workspace,
} from '../model'

import { previewAccess } from './capabilities'
import { usesHermes, localReview } from './execution'

export const actions = {
  communication: 'Send external messages',
  spending: 'Make a purchase',
  accounts: 'Create an external account',
  publishing: 'Publish content',
  files: 'Delete important files',
  sharing: 'Share across companies',
  permissions: 'Change permissions',
  appoint: 'Appoint employees',
  delegate: 'Delegate tasks',
  browse: 'Browse websites',
  agreements: 'Enter agreements',
  paid: 'Run paid models',
} as const
export type Action = keyof typeof actions
export const approvalSettings: Partial<Record<Action, string>> = {
  communication: 'approveCommunications',
  spending: 'approvePurchases',
  accounts: 'approveAccounts',
  publishing: 'approvePublishing',
  files: 'approveDeletion',
  permissions: 'approvePermissions',
  appoint: 'approveAppointments',
  sharing: 'approveSharing',
  agreements: 'approveAgreements',
}
export function approvalAction(a: Approval): Action | undefined {
  if (a.type === 'Delegation') return 'delegate'
  if (a.data?.targetOrgId) return 'sharing'
  if (a.amount || /financial|payment|purchase|spend|subscription/i.test(a.type)) return 'spending'
  if (a.drafts || /email|outreach|communication/i.test(a.type)) return 'communication'
  if (/account/i.test(a.type)) return 'accounts'
  if (/publish/i.test(a.type)) return 'publishing'
  if (/vault/i.test(a.type)) return 'permissions'
  return undefined
}

export function monthSpend(o: Org, employeeId?: string, department?: string, now = Date.now()) {
  const month = new Date(now)
  month.setDate(1)
  month.setHours(0, 0, 0, 0)
  return o.approvals.reduce((sum, a) => {
    if (a.status !== 'Approved' || Number(a.data?.decidedAt || a.at) < +month) return sum
    if (employeeId && employeeId !== a.employeeId) return sum
    if (department && o.employees.find((e) => e.id === a.employeeId)?.department !== department) return sum
    return sum + (a.amount || 0)
  }, 0)
}

export function ruleApplies(p: Item, o: Org, employee: Employee, action: Action, amount: number) {
  const d = p.data
  if (!d || d.enabled === false || d.action !== action) return false
  if (d.scope && d.scope !== 'all' && d.scope !== 'e:' + employee.id && d.scope !== 'd:' + employee.department)
    return false
  if (d.condition === 'above') return amount > Number(d.threshold)
  if (d.condition === 'below') return amount <= Number(d.threshold)
  if (d.condition === 'headcount') return o.employees.filter((e) => !e.archived).length >= Number(d.threshold)
  if (d.condition === 'exhausted') return monthSpend(o) >= Number(o.settings.monthlyBudget || 0)
  return true
}

type Result = { behavior: 'Blocked' | 'Approval required' | 'Permitted'; reason: string }
const blocked = (reason: string): Result => ({ behavior: 'Blocked', reason })
const review = (reason: string): Result => ({ behavior: 'Approval required', reason })
const limit = (value: unknown) => (value == null || value === '' ? Infinity : Number(value))
export function effectivePolicy(o: Org, employee: Employee, action: Action, amount = 0): Result {
  if (usesHermes(o)) return previewAccess(o, employee, action)
  const s = o.settings
  if (employee.archived) return blocked('Archived employee')
  if (employee.permissions?.[action] === false) return blocked('Employee permission disabled')
  if ((action === 'communication' || action === 'publishing' || action === 'sharing') && s.suspendCommunication)
    return blocked('Emergency hold on communications')
  if (action === 'spending') {
    if (s.suspendSpending) return blocked('Emergency spending hold')
    if (!s.spendingEnabled) return blocked('Spending is disabled in Financial controls')
    if (amount > limit(s.maxTransaction)) return blocked('Transaction limit')
    if (monthSpend(o) + amount > limit(s.monthlyBudget)) return blocked('Company budget')
    if (monthSpend(o, employee.id) + amount > limit(employee.permissions?.spendingLimit))
      return blocked('Employee spending limit')
    const dept = o.departments.find((d) => d.name === employee.department)
    if (dept && monthSpend(o, undefined, dept.name) + amount > limit(dept.data?.budget))
      return blocked('Department budget')
  }
  if (action === 'appoint' && o.employees.filter((e) => !e.archived).length >= limit(s.maxEmployees))
    return blocked('Employee limit')
  const rules = o.policies
    .filter((p) => ruleApplies(p, o, employee, action, amount))
    .sort((a, b) => Number(b.data?.priority) - Number(a.data?.priority))
  const deny = rules.find((p) => p.data?.behavior === 'Block')
  if (deny) return blocked('Policy · ' + deny.name)
  const require = rules.find((p) => p.data?.behavior === 'Require owner approval' || p.data?.approval)
  if (require) return review('Policy · ' + require.name)
  if (employee.permissions?.approval) return review('Employee approval requirement')
  const level = levels[Math.min(levels.indexOf(o.autonomy), levels.indexOf(employee.autonomy ?? o.autonomy))]
  if (level === 'Advisory') return review('Advisory autonomy')
  const key = approvalSettings[action]
  if (key && s[key] !== false) return review('Company approval requirement')
  if (action === 'spending' && amount >= limit(s.approvalThreshold)) return review('Financial controls')
  if (level === 'Supervised' && key) return review('Supervised autonomy')
  return { behavior: 'Permitted', reason: rules[0]?.name ?? level + ' autonomy' }
}

export function relationshipAvailable(rel: Relationship, employeeId?: string) {
  return (
    !rel.revoked &&
    (!rel.expires || rel.expires > Date.now()) &&
    (!employeeId || rel.employees.includes(employeeId)) &&
    (!rel.data?.channels || String(rel.data.channels).toLowerCase().includes('message'))
  )
}

export function isRelationshipActive(org: Org, targetId: string, employeeId?: string) {
  if (usesHermes(org)) return false
  return org.relationships.some(
    (r) =>
      r.targetId === targetId &&
      relationshipAvailable(r, employeeId) &&
      org.employees.some(
        (e) =>
          (!employeeId || employeeId === e.id) &&
          r.employees.includes(e.id) &&
          effectivePolicy(org, e, 'sharing').behavior !== 'Blocked',
      ),
  )
}

// Cross-company delivery copies only the reviewed text. No links into the source workspace.
export function deliver(target: Org, source: Org, rel: Relationship, employee: Employee, text: string) {
  if (usesHermes(target) || usesHermes(source)) return false
  const leader =
    target.employees.find((e) => !e.archived && !e.managerId) ?? target.employees.find((e) => !e.archived)
  if (!leader || !relationshipAvailable(rel, employee.id) || rel.targetId !== target.id || target.id === source.id)
    return false
  let thread = target.conversations.find((c) => c.relationId === rel.id && c.sourceId === source.id && !c.archived)
  if (!thread) {
    thread = {
      id: uid(),
      title: rel.name,
      members: [leader.id],
      messages: [],
      sourceId: source.id,
      relationId: rel.id,
      category: 'Cross-company messages',
    }
    target.conversations.push(thread)
  }
  thread.messages.push({
    id: uid(),
    sender: 'external',
    text: source.name + ' · ' + employee.name + '\n\n' + text,
    at: Date.now(),
  })
  thread.unread = true
  log(target, 'Message from ' + source.name, 'Cross-company requests', undefined, thread.id, !thread.muted)
  log(source, 'Shared a message with ' + target.name, 'Cross-company requests', employee.id, rel.id)
  return true
}

export function shareMessage(
  w: Workspace,
  source: Org,
  targetId: string,
  sourceAgentId: string,
  text: string,
): 'sent' | 'pending' | 'blocked' {
  const target = w.orgs.find((o) => o.id === targetId && o.id !== source.id)
  if (usesHermes(source) || (target && usesHermes(target))) return 'blocked'
  const rel = source.relationships.find((r) => r.targetId === targetId && relationshipAvailable(r, sourceAgentId))
  const employee = source.employees.find((e) => e.id === sourceAgentId)
  if (!target?.employees.some((e) => !e.archived) || !rel || !employee || !text.trim()) return 'blocked'
  const policy = effectivePolicy(source, employee, 'sharing')
  if (policy.behavior === 'Blocked') return 'blocked'
  if (rel.data?.approval !== false || policy.behavior === 'Approval required') {
    const approval: Approval = {
      id: uid(),
      title: 'Share a message with ' + target.name,
      type: 'Cross-company',
      employeeId: employee.id,
      status: 'Pending',
      at: Date.now(),
      expires: rel.expires,
      reason: rel.name,
      data: { relationId: rel.id, targetOrgId: target.id, body: text },
      conversationId: source.conversations.find(
        (c) => c.relationId === rel.id && c.members.includes(employee.id) && !c.archived,
      )?.id,
    }
    source.approvals.unshift(approval)
    log(source, 'Review message to ' + target.name, 'Approvals', employee.id, approval.id, true)
    return 'pending'
  }
  return deliver(target, source, rel, employee, text) ? 'sent' : 'blocked'
}

export function sameReview(a: unknown, b: unknown) {
  function canonical(value: unknown) {
    return JSON.stringify(value, (_key, item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
        : item,
    )
  }
  return canonical(a) === canonical(b)
}

export function sheetDrafts(org: Org, a: Approval) {
  if (!a.data?.fileId || !a.drafts) return a.drafts
  const file = org.files.find((f) => f.id === a.data?.fileId && !f.trashed)
  const rows = file?.sheets?.[String(a.data.sheet ?? 'Outreach Drafts')]
  const indices = Array.isArray(a.data.draftRows) ? a.data.draftRows.map(Number) : a.drafts.map((_, i) => i + 1)
  return (
    rows &&
    indices.map((i) => {
      const [to = '', subject = '', body = ''] = rows[i] ?? []
      return { to, subject, body }
    })
  )
}

function material(org: Org, a: Approval) {
  const e = org.employees.find((employee) => employee.id === a.employeeId)
  const action = approvalAction(a)
  const delegate = a.data?.delegateId && org.employees.find((item) => item.id === a.data?.delegateId)
  const task = org.tasks.find((item) => item.id === a.taskId)
  const rel = org.relationships.find((r) => r.id === a.data?.relationId)
  return JSON.stringify([
    a.title,
    a.type,
    a.reason,
    a.amount,
    a.data,
    a.drafts,
    a.expires,
    a.taskId,
    a.employeeId,
    org.currency,
    e?.permissions,
    e?.archived,
    e?.department,
    e?.autonomy,
    org.autonomy,
    rel,
    action && org.settings[approvalSettings[action] ?? ''],
    action && org.policies.filter((p) => p.data?.action === action),
    action === 'spending' && [
      org.departments.find((d) => d.name === e?.department)?.data?.budget,
      org.settings.spendingEnabled,
      org.settings.maxTransaction,
      org.settings.monthlyBudget,
      org.settings.allowRecurring,
      org.settings.merchants,
      org.settings.restrictedCategories,
      org.settings.approvalThreshold,
    ],
    action === 'communication' && [org.settings.allowedDomains, org.settings.dailyLimit, e?.profile?.email],
    action === 'accounts' && [org.settings.allowedServices, org.settings.managedEmail],
    action === 'delegate' && [
      delegate && [delegate.permissions, delegate.archived, delegate.autonomy, delegate.department],
      task?.employeeId,
      task?.instructions,
      task?.by,
    ],
    a.data?.fileId && sheetDrafts(org, a),
    Array.isArray(a.data?.attachments) &&
      a.data.attachments.length > 0 &&
      org.files.filter((f) => Array.isArray(a.data?.attachments) && a.data.attachments.includes(f.id)),
  ])
}

export function expire(org: Org, a: Approval, reason: string, notify = true) {
  if (!localReview(org, a)) return
  a.status = 'Expired'
  a.decision = reason
  for (const n of org.notifications) if (n.targetId === a.id) n.read = true
  const task = org.tasks.find((t) => t.id === a.taskId)
  if (task && task.status === 'Waiting for approval') task.status = 'Blocked'
  log(org, 'Approval expired · ' + a.title, 'Approvals', a.employeeId, a.id, notify)
}

// Runs inside the store's write transaction. Never mutate the historical snapshot to match a new action.
export function invalidateApprovals(before: Org, after: Org) {
  if (usesHermes(before) || usesHermes(after)) return
  for (const a of after.approvals.slice()) {
    if (!localReview(after, a) || a.status !== 'Pending') continue
    if (a.expires && a.expires <= Date.now()) {
      expire(after, a, 'The review window closed.')
      continue
    }
    const original = before.approvals.find((b) => b.id === a.id)
    if (!original || original.status !== 'Pending' || material(before, original) === material(after, a)) continue
    const replacement: Approval = { ...a, id: uid(), at: Date.now(), drafts: sheetDrafts(after, a) }
    // A computer editor commits every keystroke. Keep one pending revision during
    // continuous typing while rotating the ID to invalidate any open review.
    if (
      replacement.data?.fileId &&
      replacement.drafts?.length &&
      !sameReview(replacement.drafts, original.drafts)
    ) {
      replacement.data = { ...a.data, editing: true }
      if (original.data?.editing && replacement.at - original.at < 60_000) {
        after.approvals[after.approvals.findIndex((item) => item.id === a.id)] = replacement
        for (const event of [...after.events, ...after.notifications]) {
          if (event.targetId === a.id) event.targetId = replacement.id
        }
        continue
      }
    }
    const historic = { ...original }
    after.approvals[after.approvals.findIndex((item) => item.id === a.id)] = historic
    expire(after, historic, 'The request or its permissions changed. A fresh review is required.', false)
    const employee = after.employees.find((e) => e.id === a.employeeId && !e.archived)
    if (
      !employee ||
      (a.data?.relationId &&
        !after.relationships.some((r) => r.id === a.data?.relationId && relationshipAvailable(r, a.employeeId)))
    )
      continue
    if (a.drafts && !replacement.drafts?.length) continue
    const task = after.tasks.find((t) => t.id === a.taskId)
    if (
      a.type === 'Delegation' &&
      (!task ||
        task.employeeId !== a.data?.delegateId ||
        task.instructions !== a.data?.body ||
        task.by !== a.employeeId ||
        !after.employees.some((e) => e.id === task.employeeId && !e.archived))
    )
      continue
    if (task && task.status === 'Blocked') task.status = 'Waiting for approval'
    after.approvals.unshift(replacement)
    log(after, 'Updated request · ' + replacement.title, 'Approvals', a.employeeId, replacement.id, true)
  }
}
