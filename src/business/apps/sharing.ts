import { type Org, type Item } from '../../model'
import { usesHermes } from '../../operations/execution'
import {
  excerptLimit,
  grantPayload,
  grantScope,
  maxSharedDocuments,
  privateNote,
  shareError,
} from '../../resources/knowledgeGrant'
import { authorize, cellValue, change, findTable } from './engine'
import type { AppActor, AppField, AppRow, BusinessApplication as App } from './schema'

export function shareableField(field: AppField) {
  return (
    !['employee', 'email', 'file', 'relation', 'url'].includes(field.type) &&
    !['contact', 'phone', 'review', 'decision', 'author'].includes(field.id)
  )
}
export function shareText(app: App, tableId: string, row: AppRow, fields: string[]) {
  const lines = findTable(app, tableId)
    .fields.filter((f) => shareableField(f) && fields.includes(f.id))
    .flatMap((f) => {
      const value = cellValue(app, f, row.values)
      return value ? [f.name + ' · ' + value] : []
    })
  if (!lines.length) return ''
  return lines.join('\n')
}
type Selection = { tableId: string; rowId: string; fields: string[]; employeeId: string }
function candidate(org: Org, app: App, selection: Selection, id: string, at: number): Item {
  const { tableId, rowId, employeeId, fields } = selection
  const table = findTable(app, tableId)
  const row = table.rows.find((r) => r.id === rowId)
  const allowed =
    app.permissions.some((p) => p.employeeId === employeeId) &&
    org.employees.some((e) => !e.archived && !e.paused && e.id === employeeId)
  if (
    org.id !== app.organizationId ||
    app.status !== 'active' ||
    !row ||
    !allowed ||
    !usesHermes(org) ||
    org.paused ||
    !excerptLimit(org.settings)
  )
    throw Error('Check application access, the active employee and Hermes knowledge settings.')
  if (org.knowledge.filter((n) => !n.trashed && n.data?.hermesShare).length >= maxSharedDocuments)
    throw Error('Revoke another knowledge grant before sharing.')
  const note: Item = {
    id,
    at,
    type: 'Business applications',
    name: (app.name + ' · ' + table.name + ' · ' + row.id.slice(0, 8)).slice(0, 160),
    text: shareText(app, tableId, row, fields),
    data: {
      ...privateNote({ source: 'Workspace', author: 'owner' }),
      appId: app.id,
      appTable: tableId,
      appRow: rowId,
      appFields: fields,
      appRecipient: employeeId,
      hermesScope: 'Selected employees',
      hermesAudience: [employeeId],
    },
  }
  const error = shareError(note)
  if (error || !grantScope(note.data)) throw Error(error ?? 'Invalid recipient.')
  return note
}
// Explicit owner confirmation binds exactly the visible text, field IDs and recipient to this version.
export async function prepareShare(org: Org, app: App, selection: Selection, consent: boolean) {
  if (!consent) throw Error('Review and approve the exact excerpt first.')
  const note = candidate(org, app, selection, crypto.randomUUID(), Date.now())
  const payload = grantPayload(org.id, note)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload))
  const signature = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
  return (current: Org) => {
    const active = current.apps?.items.find((a) => a.id === app.id)
    if (!active || active.revision !== app.revision) throw Error('This record changed. Review it again.')
    const verified = candidate(current, active, selection, note.id, note.at!)
    if (
      grantPayload(current.id, verified) !== payload ||
      current.knowledge.some(
        (d) =>
          d.data?.hermesShare &&
          d.data.appId === app.id &&
          d.data.appRow === selection.rowId &&
          d.data.appRecipient === selection.employeeId,
      )
    )
      throw Error('Review the current record or revoke its previous excerpt in Knowledge first.')
    current.knowledge.push({ ...verified, data: { ...verified.data!, hermesShare: signature } })
  }
}
export function revokeStale(org: Org, app: App) {
  for (const item of org.knowledge) {
    const d = item.data
    if (d?.appId !== app.id || !d.hermesShare) continue
    const table = app.tables.find((t) => t.id === d.appTable)
    const row = table?.rows.find((r) => r.id === d.appRow)
    if (
      app.status === 'active' &&
      app.permissions.some((p) => p.employeeId === d.appRecipient) &&
      row &&
      table &&
      Array.isArray(d.appFields) &&
      item.text === shareText(app, table.id, row, d.appFields)
    )
      continue
    item.data = privateNote(d)
    item.at = Math.max(Date.now(), (item.at ?? 0) + 1)
  }
}
// The owner records a decision from an existing employee message. The app never speaks as that employee.
export function reviewMessages(org: Org, app: App, row: AppRow) {
  if (org.id !== app.organizationId || app.status !== 'active') return []
  const reviewers = new Set(
    app.permissions
      .filter(
        (p) =>
          p.access === 'review' &&
          p.employeeId !== row.values.author &&
          org.employees.some((e) => !e.archived && !e.paused && e.id === p.employeeId),
      )
      .map((p) => p.employeeId),
  )
  return org.conversations
    .flatMap((c) => c.messages.filter((m) => m.at >= row.updatedAt && reviewers.has(m.sender) && m.text.trim()))
    .sort((a, b) => b.at - a.at)
    .slice(0, 50)
}
export function recordReview(
  org: Org,
  app: App,
  actor: AppActor,
  rowId: string,
  messageId: string,
  confirmed: boolean,
) {
  authorize(app, actor, 'owner')
  return change(app, actor, 'owner', 'Owner linked reviewer message · ' + messageId, (a) => {
    const row = findTable(a, 'outreach').rows.find((r) => r.id === rowId)
    const msg = row && reviewMessages(org, a, row).find((m) => m.id === messageId)
    if (!confirmed || !msg || !row || !['Draft', 'Changes requested'].includes(row.values.status))
      throw Error('Confirm a current reviewer response for this version.')
    Object.assign(row.values, {
      status: 'Reviewed',
      reviewer: msg.sender,
      review: 'Owner verified review in chat · ' + msg.id,
    })
    row.updatedAt = Date.now()
    row.updatedBy = 'owner'
  })
}
