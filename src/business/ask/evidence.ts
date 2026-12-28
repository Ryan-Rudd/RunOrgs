import { displayText } from '../../runtime/presentation'
import type { Options, Org } from '../../model'
import { refs } from '../project'

export type Citation = {
  kind: 'task' | 'objective' | 'file' | 'approval' | 'conversation' | 'finance' | 'founder' | 'apps'
  id: string
  title: string
  detail: string
}
export type Answer = { summary: string; caveat: string; citations: Citation[] }
export const missing = (caveat: string): Answer => ({
  summary: 'Insufficient evidence in this company.',
  caveat,
  citations: [],
})

// Never index the whole organization. Even titles may contain a tool payload or a pasted credential.
export function label(value: unknown) {
  if (
    typeof value !== 'string' ||
    /[\p{Cf}]|:\/\/|@|\b(?:vault|credentials?|api[-_ ]?key|password|secret|token|bearer|private key)\b|(?:sk-|ghp_|AKIA)[\w-]{10,}/iu.test(
      value,
    )
  )
    return ''
  const text = displayText(value, '').replace(/\s+/g, ' ').trim()
  return text.length > 220 ? text.slice(0, 219) + '…' : text
}
function scoped(data: Options | undefined, org: string) {
  if (!data) return false
  return (
    (data.organizationId !== undefined && data.organizationId !== org) ||
    Object.keys(data).some((k) =>
      /scope|department|vault|secret|credential|knowledge|relationId|sourceId|targetOrg|private|access|visibility|grants/i.test(
        k,
      ),
    )
  )
}
type Ref = Citation & { linked: string[] }
const key = (kind: Citation['kind'], id?: string) => (id ? kind + '/' + id : '')
export function records(o: Org) {
  const all = new Map<string, Ref>()
  const add = (kind: Citation['kind'], id: string, name: string, detail: string, linked: string[] = []) => {
    const title = label(name)
    if (title) all.set(key(kind, id), { kind, id, title, detail, linked: linked.filter(Boolean) })
  }
  const remote = new Set<string>()
  for (const c of o.conversations) {
    if (c.relationId || c.sourceId || /cross|private/i.test(c.category || '')) remote.add(c.id)
    else if (!c.archived) add('conversation', c.id, c.title || 'Linked conversation', 'Local conversation')
  }
  const files = new Map(o.files.map((f) => [f.id, f]))
  for (const file of o.files) {
    if (file.type === 'folder') continue
    const seen = new Set<string>()
    let f = file
    while (!f.trashed && !f.shared?.length && !f.employeeId && !scoped(f.data, o.id) && !seen.has(f.id)) {
      seen.add(f.id)
      if (!f.parentId) {
        add('file', file.id, file.name, 'Company document')
        break
      }
      const parent = files.get(f.parentId)
      if (!parent || parent.type !== 'folder') break
      f = parent
    }
  }
  const staff = new Map(o.employees.filter((e) => !e.archived).map((e) => [e.id, e]))
  const tasks = new Map<string, { ref: Ref; department: string; blocked: boolean }>()
  for (const t of o.tasks) {
    if (scoped(t.data, o.id) || remote.has(t.conversationId || '')) continue
    const emp = staff.get(t.employeeId)
    const department = label(emp?.department) || 'Unassigned department'
    add('task', t.id, t.title, [t.status, label(emp?.name), department].filter(Boolean).join(' · '), [
      key('conversation', t.conversationId),
      key('task', t.parentId),
      ...(t.dependencies || []).map((id) => key('task', id)),
      ...(t.files || []).map((id) => key('file', id)),
      key('objective', String(t.data?.projectId || '')),
    ])
    const ref = all.get(key('task', t.id))
    if (ref) tasks.set(t.id, { ref, department, blocked: t.status === 'Blocked' })
  }
  for (const g of o.objectives)
    if (!g.trashed && !scoped(g.data, o.id)) {
      add('objective', g.id, g.name, label(g.data?.status) || 'Objective', [
        ...refs(g.data?.tasks).map((id) => key('task', id)),
        ...refs(g.data?.files).map((id) => key('file', id)),
        ...refs(g.data?.requires).map((id) => key('objective', id)),
        key('objective', g.parentId),
      ])
    }
  const decisions = new Map<string, { ref: Ref; status: string; note: string }>()
  for (const a of o.approvals) {
    if (
      /vault|knowledge|credential|cross|private/i.test(a.type) ||
      scoped(a.data, o.id) ||
      remote.has(a.conversationId || '') ||
      (a.taskId && !tasks.has(a.taskId))
    )
      continue
    const decided = ['Declined', 'Approved', 'Changes requested'].includes(a.status)
    const note = decided
      ? label(a.decision).replace(/^(?:Declined|Approved|Changes requested)(?:\s*·\s*|$)/, '')
      : ''
    add('approval', a.id, a.title, [a.status, note].filter(Boolean).join(' · '), [
      key('task', a.taskId),
      key('conversation', a.conversationId),
    ])
    const ref = all.get(key('approval', a.id))
    if (ref && decided) decisions.set(a.id, { ref, status: a.status, note })
  }
  for (const [id, r] of all)
    for (const linked of r.linked) {
      const other = all.get(linked)
      if (other && !other.linked.includes(id)) other.linked.push(id)
    }
  function linked(rows: Ref[]) {
    const results = new Set(rows)
    for (const row of rows)
      for (const id of row.linked) {
        const target = all.get(id)
        if (target) results.add(target)
      }
    // Return only the allowed projection. Unresolved links can point at restricted records.
    return Array.from(results, ({ kind, id, title, detail }) => ({ kind, id, title, detail }))
  }
  return { all, tasks, decisions, linked }
}
