import { uid, type Org, type Item, type ModalName } from '../model'
import { displayText } from '../runtime/presentation'
export const refs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
export function ancestors(items: Item[], item: Item) {
  const map = new Map(items.map((i) => [i.id, i]))
  const seen = new Set([item.id])
  let parent = item.parentId
  while (parent && map.has(parent) && !seen.has(parent)) {
    seen.add(parent)
    parent = map.get(parent)?.parentId
  }
  return seen
}
export function canLink(items: Item[], key: string, id: string) {
  const seen = new Set<string>(),
    next = [id]
  while (next.length) {
    const k = next.pop()!
    if (k === key) return false
    if (seen.has(k)) continue
    seen.add(k)
    const t = items.find((i) => i.id === k)
    if (t) next.push(...refs(t.data?.requires), ...(t.parentId ? [t.parentId] : []))
  }
  return true
}
export function metric(item: Item) {
  const d = item.data
  if (!d?.metric || d.actual === '' || d.actual === undefined || !String(d.source || '').trim())
    return 'No measurement yet'
  const baseline = Number(d.baseline || 0),
    target = Number(d.target),
    actual = Number(d.actual)
  const progress =
    d.target !== '' && Number.isFinite(target) && target !== baseline
      ? Math.round((100 * (actual - baseline)) / (target - baseline))
      : null
  return [
    String(d.metric) + ' ' + actual,
    progress === null ? '' : progress + '% toward ' + target,
    'Owner record · ' + d.source,
  ]
    .filter(Boolean)
    .join(' · ')
}
export function deadline(t: Item) {
  const d = String(t.data?.deadline || '')
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T23:59:59').getTime() : undefined
}
export function briefing(o: Org, now: number) {
  const actions: { name: string; reason: string; type: ModalName; id: string; priority: number }[] = []
  for (const a of o.approvals)
    if (a.status === 'Pending')
      actions.push({ name: a.title, reason: 'Approval', type: 'approval', id: a.id, priority: 0 })
  for (const t of o.tasks) {
    const late = Number(t.data?.deadline || Infinity) < now
    if (t.status === 'Needs review' || t.status === 'Blocked' || (late && t.status !== 'Complete'))
      actions.push({ name: t.title, reason: late ? 'Past due' : t.status, type: 'task', id: t.id, priority: 1 })
  }
  for (const g of o.objectives) {
    const due = deadline(g)
    if (['Complete', 'Cancelled'].includes(String(g.data?.status))) continue
    if (due && due < now + 3 * 86400000)
      actions.push({
        name: g.name,
        reason: due < now ? 'Overdue' : 'Due soon',
        type: 'objective',
        id: g.id,
        priority: due < now ? 1 : 2,
      })
    else if (['At risk', 'Blocked'].includes(String(g.data?.status)))
      actions.push({ name: g.name, reason: String(g.data?.status), type: 'objective', id: g.id, priority: 1 })
  }
  return actions.sort((a, b) => a.priority - b.priority)
}
export type Step = {
  id: string
  employeeId: string
  text: string
  title: string
  after: string[]
  required?: string[]
  mode: 'analysis' | 'review' | 'revision'
}
export function advisory(question: string, reviewers: string[], lead: string): Step[] {
  const topic = question.match(/^[^?\n]+\??/)?.[0] || question
  const subject = topic.length > 92 ? topic.slice(0, 88).replace(/\s+\S*$/, '') + '…' : topic
  const panel = reviewers.map((employeeId): Step => ({
    id: uid(),
    employeeId,
    mode: 'analysis',
    title: 'Independent view · ' + subject,
    after: [],
    text:
      question +
      '\nFrom your professional perspective give one recommendation, one contrary observation and one fact needed to decide. Cite supplied evidence. Limit 180 words.',
  }))
  return [
    ...panel,
    {
      id: uid(),
      employeeId: lead,
      mode: 'review',
      title: 'Board recommendation · ' + subject,
      after: panel.map((t) => t.id),
      text:
        question +
        '\nCompare all submissions. Identify conflicts, options, strongest objection, decisive uncertainty, recommendation, a cheap next test and a stop condition. Cite the evidence you used. Do not invent agreement.',
    },
  ]
}

export type Node = {
  kind: ModalName
  id: string
  title: string
  description: string
  links: string[]
  at?: number
}
export function graph(o: Org) {
  const rows: Node[] = []
  for (const e of o.employees)
    if (!e.archived)
      rows.push({
        kind: 'employee',
        id: e.id,
        title: e.name,
        description: e.role,
        links: e.managerId ? [e.managerId] : [],
      })
  for (const g of o.objectives)
    rows.push({
      kind: 'objective',
      id: g.id,
      title: g.name,
      description: [g.data?.status, g.text, g.data?.risks, metric(g)].filter(Boolean).join(' · '),
      links: [
        g.employeeId || '',
        g.parentId || '',
        ...refs(g.data?.tasks),
        ...refs(g.data?.files),
        ...refs(g.data?.requires),
      ],
      at: g.at,
    })
  for (const t of o.tasks)
    rows.push({
      kind: 'task',
      id: t.id,
      title: displayText(t.title),
      description: [t.status, t.data?.report].filter(Boolean).join(' · '),
      links: [
        t.employeeId,
        t.parentId || '',
        String(t.data?.projectId || ''),
        ...(t.dependencies || []),
        ...(t.files || []),
      ],
      at: t.at,
    })
  for (const f of o.files)
    if (!f.trashed && f.type !== 'folder')
      rows.push({
        kind: 'file',
        id: f.id,
        title: f.name,
        description: f.type || 'Document',
        links: [f.employeeId || ''],
        at: f.at,
      })
  for (const f of o.knowledge)
    if (!f.trashed)
      rows.push({
        kind: 'knowledge',
        id: f.id,
        title: f.name,
        description: f.type || 'Knowledge',
        links: [f.employeeId || ''],
        at: f.at,
      })
  for (const a of o.approvals)
    rows.push({
      kind: 'approval',
      id: a.id,
      title: a.title,
      description: a.status,
      links: [a.taskId || '', a.employeeId],
      at: a.at,
    })
  const index = new Map(rows.map((r) => [r.id, r]))
  for (const row of rows)
    for (const ref of row.links) {
      const to = index.get(ref)
      if (to && !to.links.includes(row.id)) to.links.push(row.id)
    }
  return { rows, index }
}
export function matches(rows: Node[], query: string) {
  const terms =
    query
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter(
        (t) =>
          ![
            'how',
            'any',
            'is',
            'what',
            'are',
            'the',
            'for',
            'who',
            'on',
            'my',
            'our',
            'why',
            'about',
            'show',
            'me',
            'has',
            'do',
            'we',
            'have',
            'did',
            'when',
            'was',
            'which',
            'with',
            'where',
          ].includes(t),
      ) || []
  if (!terms.length) return query.trim() ? [] : rows
  return rows.filter((row) => {
    const words = (row.kind + ' ' + row.title + ' ' + row.description).toLowerCase()
    return terms.every((t) => words.includes(t.replace(/s$/, '')))
  })
}
