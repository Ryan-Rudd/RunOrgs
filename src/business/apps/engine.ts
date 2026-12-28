import {
  appSchema,
  calculated,
  fieldSchema,
  formFor,
  relationsFor,
  snapshotSchema,
  validValue,
  valuesSchema,
  viewSchema,
  type Access,
  type AppActor,
  type AppField,
  type AppRow,
  type AppTable,
  type AppView,
  type BusinessApplication as App,
  type Values,
} from './schema'

export const findTable = (app: App, id: string) => {
  const t = app.tables.find((t) => t.id === id)
  if (!t) throw Error('This table no longer exists.')
  return t
}
export function authorize(app: App, actor: AppActor, required: Access | 'owner') {
  if (actor.organizationId !== app.organizationId) throw Error('Application belongs to a different company.')
  if (actor.actorId === 'owner') return
  const grant = app.permissions.find((g) => g.employeeId === actor.actorId)
  if (
    app.status !== 'active' ||
    !actor.employeeIds.includes(actor.actorId) ||
    !grant ||
    required === 'owner' ||
    (required !== 'read' && grant.access !== required)
  )
    throw Error('Access denied. Check employee permissions.')
}
function snapshot({ permissions: _p, history: _h, revision: _v, checkpoint: _c, ...data }: App) {
  return snapshotSchema.parse(data)
}
// Callers use public commands below. No user-supplied callbacks cross a runtime boundary.
export function change(
  app: App,
  actor: AppActor,
  access: Access | 'owner',
  detail: string,
  fn: (a: App) => void,
  checkpoint = false,
) {
  authorize(app, actor, access)
  if (access !== 'owner' && app.status !== 'active') throw Error('Activate this app before editing records.')
  const draft = appSchema.parse(app)
  if (checkpoint) draft.checkpoint = snapshot(app)
  fn(draft)
  draft.revision++
  draft.history.unshift({ at: Date.now(), actor: actor.actorId, detail, revision: draft.revision })
  draft.history = draft.history.slice(0, 150)
  const result = appSchema.safeParse(draft)
  if (!result.success) throw Error('Change declined. ' + result.error.issues[0].message)
  return result.data
}
export function grantAccess(app: App, actor: AppActor, employeeId: string, access: Access | 'none') {
  return change(
    app,
    actor,
    'owner',
    access === 'none'
      ? 'Revoked employee access · ' + employeeId
      : 'Granted ' + access + ' access · ' + employeeId,
    (a) => {
      a.permissions = a.permissions.filter((p) => p.employeeId !== employeeId)
      if (access !== 'none') {
        if (employeeId === 'owner' || !actor.employeeIds.includes(employeeId))
          throw Error('Choose an active employee.')
        a.permissions.push({ employeeId, access })
      }
      if (access !== 'review') {
        for (const r of a.tables.find((t) => t.id === 'outreach')?.rows ?? [])
          if (r.values.reviewer === employeeId && r.values.status === 'Reviewed') resetReview(r)
      }
    },
  )
}
const stamp = (actor: AppActor) => ({ updatedBy: actor.actorId, updatedAt: Date.now() })
function resetReview(r: AppRow) {
  r.values.status = 'Draft'
  r.updatedAt = Date.now()
  for (const key of ['reviewer', 'review', 'decision']) delete r.values[key]
}
export function rowLabel(t: AppTable, r: AppRow) {
  return r.values[t.fields[0].id] || r.id
}
export function cellValue(app: App, f: AppField, values: Values) {
  const s = calculated(f, values)
  if (f.target && s) {
    const t = findTable(app, f.target)
    const r = t.rows.find((r) => r.id === s)
    return r ? rowLabel(t, r) : ''
  }
  return s
}
export function queryRows(app: App, actor: AppActor, tableId: string, view: Partial<AppView> = {}): AppRow[] {
  authorize(app, actor, 'read')
  const table = findTable(app, tableId),
    needle = view.search?.trim().toLowerCase()
  const rows = table.rows.filter(
    (r) =>
      (!view.status || r.values.status === view.status) &&
      (!needle || table.fields.some((f) => cellValue(app, f, r.values).toLowerCase().includes(needle))),
  )
  const sort = table.fields.find((f) => f.id === view.sort)
  if (sort)
    rows.sort((a, b) => {
      const x = cellValue(app, sort, a.values),
        y = cellValue(app, sort, b.values)
      return (
        (view.descending ? -1 : 1) *
        (['calculated', 'currency', 'number'].includes(sort.type)
          ? Number(x) - Number(y)
          : x.localeCompare(y, undefined, { numeric: true }))
      )
    })
  return rows.map((r) => ({ ...r, values: { ...r.values } }))
}
export function saveView(app: App, actor: AppActor, view: AppView) {
  return change(app, actor, 'owner', 'Saved a view', (a) => {
    const next = viewSchema.parse(view)
    a.views = [...a.views.filter((v) => v.id !== next.id), next]
  })
}
export function removeView(app: App, actor: AppActor, id: string) {
  return change(app, actor, 'owner', 'Removed a view', (a) => {
    a.views = a.views.filter((v) => v.id !== id)
  })
}
export function setWorkflow(app: App, actor: AppActor, id: string, enabled: boolean, days: number) {
  return change(app, actor, 'owner', 'Updated follow-up schedule', (a) => {
    const w = a.workflows.find((w) => w.id === id)
    if (!w) throw Error('Missing workflow.')
    w.days = days
    w.enabled = enabled
  })
}
export function daysFromNow(days: number, now = Date.now()) {
  const date = new Date(now)
  date.setDate(date.getDate() + days)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export const managed = ['status', 'reviewer', 'review', 'decision', 'author']
export function checkFields(t: AppTable, actor: AppActor, values: Values, previous?: Values) {
  for (const key of Object.keys(values)) {
    if (!t.fields.some((f) => f.id === key && !f.formula))
      throw Error('Unknown or calculated field. Check the column headings.')
    if (t.id === 'outreach' && managed.includes(key))
      throw Error('Review fields can only change through review actions.')
  }
  for (const f of t.fields) {
    const value = values[f.id] ?? ''
    if (t.id === 'outreach' && managed.includes(f.id)) continue
    if (!validValue(f, value))
      throw Error(
        'Check ' +
          f.name +
          '. ' +
          (f.required && !value.trim() ? 'A value is required.' : 'Expected ' + f.type + '.'),
      )
    if (value && value !== previous?.[f.id]) {
      if (f.type === 'employee' && !actor.employeeIds.includes(value)) throw Error('Choose an active employee.')
      if (f.type === 'file' && !actor.fileIds?.includes(value)) throw Error('Choose a file from this company.')
    }
    if (f.formula) calculated(f, values)
  }
}
const canonical = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
export function identityKeys(v: Values) {
  const phone = v.phone?.replace(/\D/g, '')
  return [
    v.name && canonical(v.name) && 'name:' + canonical(v.name),
    v.email && 'email:' + v.email.trim().toLowerCase(),
    phone?.length >= 7 && 'phone:' + (phone.length === 11 && phone.startsWith('1') ? phone.slice(1) : phone),
    v.website && 'website:' + new URL(v.website).hostname.toLowerCase().replace(/^www\./, ''),
  ].filter((x): x is string => !!x)
}
export function writeRow(a: App, actor: AppActor, tableId: string, input: Values, rowId?: string) {
  const table = findTable(a, tableId)
  const parsed = valuesSchema.safeParse(input)
  if (!parsed.success) throw Error('Check field names and lengths. Notes may contain up to 6,000 characters.')
  const old = table.rows.find((r) => r.id === rowId)
  if (rowId !== undefined && !old) throw Error('This record no longer exists.')
  const previous = old?.values ?? {}
  const base = Object.fromEntries(
    Object.entries(previous).filter(([k]) => tableId !== 'outreach' || !managed.includes(k)),
  )
  const values: Values = {
    ...base,
    ...Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v.trim()])),
  }
  if (
    !old &&
    tableId !== 'outreach' &&
    values.status === undefined &&
    table.fields.some((f) => f.id === 'status' && f.options)
  )
    values.status = table.fields.find((f) => f.id === 'status')!.options![0]
  checkFields(table, actor, values, previous)
  if (tableId === 'customers') {
    const keys = new Set(identityKeys(values))
    if (table.rows.some((r) => r !== old && identityKeys(r.values).some((k) => keys.has(k))))
      throw Error('A customer with this identity already exists.')
  }
  if (
    ['invoices', 'quotes'].includes(tableId) &&
    table.rows.some((r) => r !== old && canonical(r.values.name) === canonical(values.name))
  )
    throw Error('This document number is already in use.')
  for (const f of table.fields)
    if (f.target && values[f.id]) {
      const target = findTable(a, f.target).rows.find((r) => r.id === values[f.id])
      if (!target) throw Error('Select an existing ' + f.name.toLowerCase() + '.')
      if (values.customer && target.values.customer && target.values.customer !== values.customer)
        throw Error('The linked record belongs to a different customer.')
    }
  const record: AppRow = { id: old?.id ?? crypto.randomUUID(), ...stamp(actor), values }
  if (tableId === 'outreach') {
    resetReview(record)
    record.values.author = actor.actorId
  }
  if (old) Object.assign(old, record)
  else table.rows.push(record)
  if (tableId === 'customers' && old) {
    for (const r of findTable(a, 'outreach').rows) if (r.values.customer === old.id) resetReview(r)
  }
  const workflow = a.workflows.find((w) => w.enabled && w.table === tableId && w.trigger === 'quote-sent')
  if (
    workflow &&
    values.status === 'Sent' &&
    previous.status !== 'Sent' &&
    !findTable(a, 'followups').rows.some((r) => r.values.quote === record.id)
  ) {
    writeRow(a, actor, 'followups', {
      name: 'Check quote ' + values.name,
      customer: values.customer,
      quote: record.id,
      due: daysFromNow(workflow.days),
    })
  }
  return record
}
export function saveRecord(app: App, actor: AppActor, tableId: string, values: Values, rowId?: string) {
  return change(app, actor, 'write', (rowId ? 'Updated' : 'Added') + ' a record in ' + tableId, (a) => {
    writeRow(a, actor, tableId, values, rowId)
  })
}
export function deleteRecord(app: App, actor: AppActor, tableId: string, rowId: string) {
  return change(
    app,
    actor,
    'owner',
    'Deleted a record from ' + tableId,
    (a) => {
      const t = findTable(a, tableId)
      if (!t.rows.some((r) => r.id === rowId)) throw Error('This record no longer exists.')
      for (const rel of a.relations.filter((rel) => rel.to === tableId)) {
        const from = findTable(a, rel.from)
        if (from.rows.some((r) => r.values[rel.field] === rowId))
          throw Error('This record is still linked from ' + from.name + '. Reassign those records first.')
      }
      t.rows = t.rows.filter((r) => r.id !== rowId)
    },
    true,
  )
}
export function reviewDraft(
  app: App,
  actor: AppActor,
  rowId: string,
  decision: 'Reviewed' | 'Approved' | 'Changes requested',
  note: string,
) {
  return change(
    app,
    actor,
    decision === 'Approved' ? 'owner' : 'review',
    decision + ' · outreach ' + rowId,
    (a) => {
      const row = findTable(a, 'outreach').rows.find((r) => r.id === rowId)
      if (a.status !== 'active' || !row || !note.trim())
        throw Error('Choose an active draft and add a review note.')
      const v = row.values
      if (decision === 'Approved') {
        if (
          v.status !== 'Reviewed' ||
          v.reviewer === 'owner' ||
          !actor.employeeIds.includes(v.reviewer) ||
          !a.permissions.some((p) => p.employeeId === v.reviewer && p.access === 'review')
        )
          throw Error('An independent employee must review this draft first.')
        v.decision = note.trim()
      } else {
        if (decision === 'Reviewed' && (actor.actorId === 'owner' || actor.actorId === v.author))
          throw Error('The reviewer must be an independent employee.')
        if (!['Draft', 'Changes requested', 'Reviewed'].includes(v.status))
          throw Error('Revise the draft before another review.')
        v.review = note.trim()
        v.reviewer = actor.actorId
      }
      v.status = decision
      Object.assign(row, stamp(actor))
    },
  )
}
export function testApp(app: App, actor: AppActor) {
  authorize(app, actor, 'owner')
  const trial = appSchema.parse(app)
  const ids = new Map<string, string>()
  let count = 0
  for (const table of trial.tables) {
    const values: Values = {}
    const testId = crypto.randomUUID()
    for (const f of table.fields) {
      if (f.formula || (table.id === 'outreach' && managed.includes(f.id))) continue
      const sample = f.target
        ? ids.get(f.target)
        : (f.options?.[0] ??
          (
            {
              email: testId + '@example.invalid',
              date: '2030-04-01',
              currency: '12.50',
              number: '2',
              url: 'https://' + testId + '.example.invalid',
              employee: actor.employeeIds[0],
              file: actor.fileIds?.[0],
            } as Record<string, string>
          )[f.type] ??
          'Test ' + testId)
      if ((f.type === 'employee' && !actor.employeeIds.length) || (f.type === 'file' && !actor.fileIds?.length))
        continue
      if (sample) values[f.id] = sample
    }
    ids.set(table.id, writeRow(trial, actor, table.id, values).id)
    count++
  }
  appSchema.parse(trial)
  return count
}
export function activateApp(app: App, actor: AppActor) {
  const n = testApp(app, actor)
  return change(
    app,
    actor,
    'owner',
    'Activated after validating ' + n + ' test records in an isolated copy',
    (a) => {
      a.status = 'active'
    },
  )
}
export function archiveApp(app: App, actor: AppActor) {
  return change(app, actor, 'owner', 'Archived application and removed grants', (a) => {
    a.status = 'archived'
    a.permissions = []
    for (const r of a.tables.find((t) => t.id === 'outreach')?.rows ?? []) resetReview(r)
  })
}
export type FieldChange = { action: 'upsert'; field: AppField } | { action: 'remove'; id: string }
export function previewField(app: App, actor: AppActor, tableId: string, edit: FieldChange) {
  authorize(app, actor, 'owner')
  const t = findTable(app, tableId)
  const id = edit.action === 'remove' ? edit.id : edit.field.id
  const current = t.fields.find((f) => f.id === id)
  const next = change(
    app,
    actor,
    'owner',
    'Updated fields in ' + tableId,
    (a) => {
      const table = findTable(a, tableId)
      if (edit.action === 'remove') {
        if (!current || current.fixed) throw Error('Core fields are used in forms and workflows.')
        table.fields = table.fields.filter((f) => f.id !== id)
        for (const r of table.rows) delete r.values[id]
        a.views = a.views.filter((v) => v.table !== tableId || (v.sort !== id && v.date !== id))
      } else {
        const f = fieldSchema.parse(edit.field)
        if (current) {
          if (current.fixed && JSON.stringify({ ...f, name: current.name }) !== JSON.stringify(current))
            throw Error('Only the label can change on a core field.')
          table.fields[table.fields.findIndex((x) => x.id === id)] = f
        } else {
          if (f.fixed) throw Error('Custom fields must remain editable.')
          table.fields.push(f)
        }
      }
      a.schemaVersion++
      a.relations = relationsFor(a.tables)
      a.forms = a.tables.map(formFor)
    },
    true,
  )
  return {
    next,
    records: t.rows.length,
    filled: t.rows.filter((r) => r.values[id]).length,
    removedViews: app.views.length - next.views.length,
  }
}
export function backupApp(app: App, actor: AppActor) {
  authorize(app, actor, 'owner')
  return JSON.stringify({ format: 'runorgs-app-v1', snapshot: snapshot(app) })
}
export function restoreApp(app: App, actor: AppActor, backup?: string) {
  return change(
    app,
    actor,
    'owner',
    'Restored records and schema. Review decisions cleared.',
    (a) => {
      let candidate = app.checkpoint
      if (backup !== undefined) {
        if (backup.length > 4 * 1024 * 1024) throw Error('Backup is too large.')
        const data = JSON.parse(backup)
        if (data?.format !== 'runorgs-app-v1') throw Error('Unsupported backup format.')
        candidate = snapshotSchema.parse(data.snapshot)
      }
      if (!candidate || candidate.id !== a.id || candidate.organizationId !== a.organizationId)
        throw Error('Choose a backup for this app and company.')
      const schemaVersion = a.schemaVersion + 1
      const status = a.status,
        createdBy = a.createdBy
      Object.assign(a, snapshotSchema.parse(candidate), { schemaVersion, status, createdBy, permissions: [] })
      for (const r of a.tables.find((t) => t.id === 'outreach')?.rows ?? []) resetReview(r)
    },
    true,
  )
}
