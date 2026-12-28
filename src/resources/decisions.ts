import { localReview, usesHermes } from '../operations/execution'
import type { Approval, Employee, FileItem, Item, Options, Org } from '../model'
import { log, uid } from '../model'

export function list(value?: Options[string]): string[] {
  return Array.isArray(value) ? value : []
}

export function canRead(doc: Item, employee: Employee) {
  if (employee.archived || doc.trashed) return false
  switch (doc.data?.scope) {
    case 'Every employee':
      return true
    case 'Selected employees':
      return list(doc.data?.employees).includes(employee.id)
    case 'Selected departments':
      return !!employee.department && list(doc.data?.departments).includes(employee.department)
    case 'Executives only':
      return employee.department === 'Executive' || /^(Chief |C[A-Z]+O\b)/.test(employee.role)
    default:
      return false
  }
}

export function ancestry(file: FileItem, org: Org) {
  const ancestors: FileItem[] = []
  let parent = file.parentId
  while (parent) {
    const folder = org.files.find((f) => f.id === parent)
    if (!folder || ancestors.includes(folder)) break
    ancestors.push(folder)
    parent = folder.parentId
  }
  return ancestors.reverse()
}

export function canAttach(file: FileItem, org: Org) {
  return !file.trashed && !ancestry(file, org).some((parent) => parent.trashed)
}

export function updateDocument(item: Item, text: string) {
  item.versions = [...(item.versions ?? []), { at: item.at ?? Date.now(), text: item.text ?? '' }]
  item.text = text
  item.at = Date.now()
}

export function requestRevision(org: Org, doc: Item, employeeId: string, text: string) {
  if (usesHermes(org)) return
  const id = uid()
  org.approvals.unshift({
    id,
    at: Date.now(),
    title: 'Revise ' + doc.name,
    type: 'Knowledge',
    employeeId,
    status: 'Pending',
    reason: 'Replace the current knowledge document with this proposed revision.',
    data: { knowledgeId: doc.id, revision: doc.at ?? 0, proposedText: text },
  })
  log(org, 'Knowledge revision requested', 'Approvals', employeeId, id, true)
}

export function requestUse(org: Org, item: Item, employeeId: string) {
  if (usesHermes(org)) return
  const id = uid()
  org.approvals.unshift({
    id,
    at: Date.now(),
    title: 'Request demo access to ' + item.name,
    type: 'Vault',
    employeeId,
    status: 'Pending',
    reason: 'Simulate one authorized use. No secret will be revealed and no transaction will take place.',
    data: { vaultId: item.id, revision: item.at ?? 0 },
  })
  log(org, 'Vault access requested', 'Approvals', employeeId, id, true)
}

export function invalidateRequests(org: Org, id: string) {
  if (usesHermes(org)) return
  for (const approval of org.approvals) {
    if (
      localReview(org, approval) &&
      approval.status === 'Pending' &&
      (approval.data?.knowledgeId === id || approval.data?.vaultId === id)
    ) {
      approval.status = 'Expired'
      approval.decision = 'The item or its access rules changed. A new request is required.'
      org.notifications
        .filter((n) => n.targetId === approval.id)
        .forEach((n) => {
          n.read = true
        })
    }
  }
}

/** Called inside the same update as the owner's decision. Never returns secret material. */
export function resourceDecision(org: Org, approval: Approval, approved: boolean): boolean {
  if (!localReview(org, approval)) return false
  if (!approved) return true
  const { knowledgeId, vaultId, revision, proposedText } = approval.data ?? {}
  const employee = org.employees.find((e) => e.id === approval.employeeId && !e.archived)
  if (knowledgeId) {
    const doc = org.knowledge.find((d) => d.id === knowledgeId)
    if (
      !employee ||
      !doc ||
      !canRead(doc, employee) ||
      (doc.at ?? 0) !== revision ||
      typeof proposedText !== 'string'
    )
      return false
    updateDocument(doc, proposedText)
    log(org, 'Knowledge revision accepted', 'Knowledge', employee.id, doc.id)
  } else if (vaultId) {
    const item = org.vault.find((i) => i.id === vaultId)
    if (
      !employee ||
      !item ||
      item.trashed ||
      (item.at ?? 0) !== revision ||
      !list(item.data?.employees).includes(employee.id)
    )
      return false
    item.data = { ...item.data, lastUsed: Date.now() }
    log(org, 'Demo access authorized', 'Vault', employee.id, item.id)
  }
  return true
}

export function revokeAllResources(org: Org) {
  if (usesHermes(org)) return
  for (const connection of org.integrations) {
    connection.data = { ...connection.data, status: 'Disconnected', employees: [], departments: [] }
    connection.at = Date.now()
  }
  for (const item of org.vault) {
    invalidateRequests(org, item.id)
    item.data = { ...item.data, employees: [] }
    item.at = Date.now()
  }
  for (const file of org.files) file.shared = []
}
