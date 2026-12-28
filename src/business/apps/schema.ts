import { z } from 'zod'

export const limits = {
  apps: 12,
  tables: 16,
  columns: 32,
  rows: 2000,
  imports: 500,
  appBytes: 4 * 1024 * 1024,
  orgBytes: 12 * 1024 * 1024,
}
const id = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[\w.:-]+$/)
const key = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,47}$/)
  .refine(
    (s) =>
      !/^(?:prototype|constructor|password|api_?key|secret|access_?token|refresh_?token|card_?number|cvv|cvc)$/.test(
        s,
      ),
  )
const name = z.string().trim().min(1).max(100)
const text = z
  .string()
  .max(6000)
  .refine((s) => !s.includes('\x00'))
const time = z.number().int().nonnegative().safe()
const revision = z.number().int().positive().safe()
const unique = (values: string[]) => values.length === new Set(values).size
const uniqueNames = (list: { name: string }[]) => unique(list.map((i) => i.name.toLowerCase()))
const formula = z.strictObject({ left: key, operation: z.enum(['+', '-', '*', '/']), right: key })
export const columnTypes = [
  'text',
  'rich',
  'email',
  'url',
  'number',
  'currency',
  'date',
  'status',
  'employee',
  'file',
  'relation',
  'calculated',
] as const
export const fieldSchema = z
  .strictObject({
    id: key,
    name,
    type: z.enum(columnTypes),
    required: z.boolean().optional(),
    options: z.array(name).min(2).max(24).refine(unique).optional(),
    target: key.optional(),
    formula: formula.optional(),
    fixed: z.boolean().optional(),
  })
  .refine(
    (f) =>
      (f.type === 'relation') === !!f.target &&
      (f.type === 'status') === !!f.options &&
      (f.type === 'calculated') === !!f.formula &&
      !(f.formula && f.required),
    'Check field configuration.',
  )
export const valuesSchema = z.record(key, text).refine((v) => Object.keys(v).length <= limits.columns)
const row = z.strictObject({ id, values: valuesSchema, updatedBy: id, updatedAt: time })
const table = z.strictObject({
  id: key,
  name,
  fields: z.array(fieldSchema).min(1).max(limits.columns),
  rows: z.array(row).max(limits.rows),
})
const relation = z.strictObject({ from: key, field: key, to: key })
const form = z.strictObject({ table: key, fields: z.array(key).min(1).max(limits.columns) })
export const viewSchema = z.strictObject({
  id,
  table: key,
  name,
  layout: z.enum(['table', 'board', 'calendar', 'chart']),
  search: z.string().max(200),
  status: z.string().max(100),
  sort: z.string().max(48),
  descending: z.boolean(),
  date: z.string().max(48),
})
const workflow = z.strictObject({
  id: key,
  table: key,
  trigger: z.enum(['lead-import', 'quote-sent']),
  action: z.literal('schedule-follow-up'),
  days: z.number().int().min(1).max(365),
  enabled: z.boolean(),
})
const permission = z.strictObject({ employeeId: id, access: z.enum(['read', 'write', 'review']) })
const event = z.strictObject({ at: time, actor: id, detail: z.string().min(1).max(350), revision })
export type AppField = z.infer<typeof fieldSchema>
export type AppRow = z.infer<typeof row>
export type AppTable = z.infer<typeof table>
export type AppView = z.infer<typeof viewSchema>
export type Access = z.infer<typeof permission>['access']
export type Values = AppRow['values']
export type AppActor = { organizationId: string; actorId: string; employeeIds: string[]; fileIds?: string[] }
export const validSource = (s: string) => {
  try {
    const url = new URL(s)
    return /^https?:\/\//i.test(s) && !!url.hostname && !url.username && !url.password && !/\s/.test(s)
  } catch {
    return false
  }
}
export function validValue(f: AppField, s: string) {
  if (!s.trim()) return !f.required
  switch (f.type) {
    case 'number':
    case 'currency':
      return (
        /^-?\d{1,11}(?:\.\d{1,6})?$/.test(s) &&
        Math.abs(Number(s)) <= 1e10 &&
        (f.type !== 'currency' || (s.split('.')[1]?.length ?? 0) <= 2)
      )
    case 'status':
      return f.options!.includes(s)
    case 'date':
      return (
        /^\d{4}-\d\d-\d\d$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().slice(0, 10) === s
      )
    case 'email':
      return s.length <= 254 && z.email().safeParse(s).success
    case 'url':
      return s.length <= 2048 && validSource(s)
    case 'employee':
    case 'file':
    case 'relation':
      return id.safeParse(s).success
    case 'calculated':
      return false
    case 'rich':
      return true
    default:
      return s.length <= 500
  }
}
export function calculated(f: AppField, values: Values): string {
  if (!f.formula) return values[f.id] ?? ''
  const { left, right, operation } = f.formula
  if (!values[left] || !values[right]) return ''
  // Keep quote arithmetic in fixed point until the final two-decimal rounding.
  const scale = 1_000_000n
  const amount = (s: string) => {
    if (!/^-?\d{1,11}(?:\.\d{1,6})?$/.test(s)) throw Error('Check the numeric input for ' + f.name + '.')
    const [whole, part = ''] = s.split('.')
    return BigInt(whole + part.padEnd(6, '0'))
  }
  const a = amount(values[left]),
    b = amount(values[right])
  const n = operation === '+' ? a + b : operation === '-' ? a - b : operation === '*' ? a * b : a
  const d = operation === '*' ? scale * scale : operation === '/' ? b : scale
  if (!d) throw Error('Check the divisor for ' + f.name + '.')
  const abs = (x: bigint) => (x < 0n ? -x : x)
  const cents = (abs(n) * 100n + abs(d) / 2n) / abs(d)
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('The result is too large for ' + f.name + '.')
  return (
    (cents && n < 0n !== d < 0n ? '-' : '') + String(cents / 100n) + '.' + String(cents % 100n).padStart(2, '0')
  )
}
const core = z.strictObject({
  id,
  organizationId: id,
  name,
  description: text,
  schemaVersion: revision,
  createdBy: id,
  status: z.enum(['draft', 'testing', 'active', 'archived']),
  tables: z.array(table).min(1).max(limits.tables),
  relations: z.array(relation).max(64),
  views: z.array(viewSchema).max(50),
  forms: z.array(form).min(1).max(limits.tables),
  workflows: z.array(workflow).max(8),
})
type Core = z.infer<typeof core>
export const formFor = (t: AppTable) => ({
  table: t.id,
  fields: t.fields.filter((f) => !f.formula).map((f) => f.id),
})
export const relationsFor = (tables: AppTable[]) =>
  tables.flatMap((t) => t.fields.flatMap((f) => (f.target ? [{ from: t.id, field: f.id, to: f.target }] : [])))
export const numeric = (f: AppField) => f.type === 'number' || f.type === 'currency'
function coherent(data: Core): boolean {
  const ids = new Map(data.tables.map((t) => [t.id, new Map(t.rows.map((r) => [r.id, r.values]))]))
  if (
    ids.size !== data.tables.length ||
    !uniqueNames(data.tables) ||
    !unique(data.views.map((v) => v.id)) ||
    !unique(data.workflows.map((w) => w.id)) ||
    data.tables.reduce((sum, t) => sum + t.rows.length, 0) > limits.rows ||
    JSON.stringify(data.relations) !== JSON.stringify(relationsFor(data.tables)) ||
    JSON.stringify(data.forms) !== JSON.stringify(data.tables.map(formFor))
  )
    return false
  for (const t of data.tables) {
    const fields = new Map(t.fields.map((f) => [f.id, f]))
    if (fields.size !== t.fields.length || !uniqueNames(t.fields) || ids.get(t.id)?.size !== t.rows.length)
      return false
    for (const f of t.fields) {
      if (f.target && (!ids.has(f.target) || f.target === t.id)) return false
      if (f.formula && ![f.formula.left, f.formula.right].every((k) => fields.has(k) && numeric(fields.get(k)!)))
        return false
    }
    for (const { values } of t.rows) {
      if (Object.keys(values).some((k) => !fields.has(k) || fields.get(k)!.formula)) return false
      for (const f of t.fields) {
        const s = values[f.id] ?? ''
        if (!validValue(f, s) || (f.target && s && !ids.get(f.target)?.has(s))) return false
        const linkedCustomer = f.target && s && ids.get(f.target)?.get(s)?.customer
        if (linkedCustomer && values.customer && linkedCustomer !== values.customer) return false
        if (f.formula)
          try {
            calculated(f, values)
          } catch {
            return false
          }
      }
    }
  }
  return (
    data.workflows.every((w) => ids.has(w.table) && ids.has('followups')) &&
    data.views.every((v) => {
      const t = data.tables.find((t) => t.id === v.table)
      return (
        !!t &&
        (!v.sort || t.fields.some((f) => f.id === v.sort)) &&
        (!v.date || t.fields.some((f) => f.id === v.date && f.type === 'date'))
      )
    })
  )
}
export const byteSize = (data: unknown) => new TextEncoder().encode(JSON.stringify(data)).length
export const snapshotSchema = core.refine(coherent, 'Check references, forms, formulas and row values.')
export const appSchema = core
  .extend({
    revision,
    permissions: z.array(permission).max(250),
    history: z.array(event).max(150),
    checkpoint: snapshotSchema.optional(),
  })
  .refine(
    (a) =>
      coherent(a) &&
      unique(a.permissions.map((p) => p.employeeId)) &&
      !a.permissions.some((p) => p.employeeId === 'owner') &&
      (!a.checkpoint || (a.checkpoint.id === a.id && a.checkpoint.organizationId === a.organizationId)),
    'Invalid app references or permissions.',
  )
  .refine(
    (a) => byteSize(a) <= limits.appBytes && byteSize({ ...a, checkpoint: undefined }) <= limits.appBytes / 2,
    'Application exceeds 2 MiB of live data. Additional space is reserved for recovery.',
  )
export const appsSchema = z
  .strictObject({ version: z.literal(1), items: z.array(appSchema).max(limits.apps) })
  .refine(
    (s) =>
      unique(s.items.map((a) => a.id)) && s.items.every((a) => a.organizationId === s.items[0].organizationId),
  )
  .refine(
    (s) =>
      byteSize(s) <= limits.orgBytes &&
      byteSize(s.items.map((a) => ({ ...a, checkpoint: undefined }))) <= limits.orgBytes / 2,
    'Company applications exceed 6 MiB of live data.',
  )
export type BusinessApplication = z.infer<typeof appSchema>
export type AppsState = z.infer<typeof appsSchema>
