import { appsSchema } from '../src/business/apps/schema'
import { founderSchema } from '../src/business/founder/schema'
import { automationSchema } from '../src/business/automation/schema'
import { financeSchema } from '../src/business/finance/schema'
import { avatarPattern } from '../src/avatar'
import { z } from 'zod'
import { levels, type Org, type Workspace } from '../src/model'

const str = z.string(),
  text = str.optional(),
  flag = z.boolean().optional(),
  num = z.number().optional()
const level = z.enum(levels)
const id = str
  .min(1)
  .max(512)
  .refine((s) => !s.includes('\x00'))
const refs = str.array().optional()
const image = str
  .refine((s) => !s || /^(data:image\/(png|jpeg|jpg|webp);base64,|(?:\.\/|\/)?avatars\/[\w.-]+$)/i.test(s))
  .optional()
const photo = z.union([image, str.regex(avatarPattern)])
// Never allow a secret-bearing property or prototype path into a dynamic record.
const field = str
  .max(512)
  .refine(
    (k) =>
      !/^(?:__proto__|prototype|constructor|password|api[_ -]?key|secret|access[_ -]?token|refresh[_ -]?token|card[_ -]?number|cvv|cvc)$/i.test(
        k,
      ),
  )
const options = z.record(field, z.union([str, z.number(), z.boolean(), str.array()]))
const data = options.optional()
const item = z.strictObject({
  id,
  name: str,
  type: text,
  data,
  text,
  at: num,
  employeeId: text,
  parentId: text,
  pinned: flag,
  trashed: flag,
  versions: z.strictObject({ at: z.number(), text: str }).array().optional(),
})
const file = item.extend({
  sheets: z.record(field, str.array().array()).optional(),
  content: text,
  mime: text,
  shared: refs,
})
const employee = z.strictObject({
  id,
  name: str,
  role: str,
  photo,
  department: text,
  managerId: text,
  status: z.enum([
    'Working',
    'Communicating',
    'Waiting for approval',
    'Idle',
    'Paused',
    'Needs attention',
    'Offline',
  ]),
  paused: flag,
  archived: flag,
  autonomy: level.optional(),
  model: text,
  schedule: text,
  profile: data,
  permissions: data,
  memory: item.array().optional(),
})
const message = z.strictObject({
  id,
  sender: str,
  text: str,
  at: z.number(),
  files: refs,
  tasks: refs,
  action: text,
  targetId: text,
  suggestions: refs,
  replyTo: text,
})
const conversation = z.strictObject({
  id,
  title: text,
  members: str.array(),
  messages: message.array(),
  draft: text,
  attachments: refs,
  pinned: flag,
  archived: flag,
  muted: flag,
  unread: flag,
  autonomy: level.optional(),
  sourceId: text,
  relationId: text,
  category: text,
})
const task = z.strictObject({
  id,
  title: str,
  employeeId: str,
  by: text,
  instructions: text,
  status: z.enum(['Working', 'Paused', 'Complete', 'Queued', 'Blocked', 'Waiting for approval', 'Needs review']),
  progress: num,
  total: num,
  unit: text,
  parentId: text,
  dependencies: refs,
  files: refs,
  conversationId: text,
  at: num,
  data,
})
const approval = z.strictObject({
  id,
  title: str,
  employeeId: str,
  type: str,
  status: z.enum(['Pending', 'Approved', 'Declined', 'Expired', 'Changes requested']),
  at: z.number(),
  expires: num,
  reason: text,
  taskId: text,
  conversationId: text,
  amount: num,
  data,
  drafts: z.strictObject({ to: str, subject: str, body: str }).array().optional(),
  decision: text,
  selected: z.number().array().optional(),
})
const computer = z.strictObject({
  id,
  name: str,
  employeeId: text,
  status: str,
  controlled: flag,
  activity: text,
  started: num,
  fileId: text,
  config: data,
  session: data,
})
const event = z.strictObject({
  id,
  title: str,
  at: z.number(),
  type: str,
  employeeId: text,
  targetId: text,
  detail: text,
  outcome: text,
  read: flag,
})
const relationship = z.strictObject({
  id,
  name: str,
  targetId: str,
  employees: str.array(),
  expires: num,
  revoked: flag,
  data,
})
export const org = z.strictObject({
  id,
  name: str,
  logo: image,
  industry: text,
  website: text,
  description: text,
  objective: text,
  timezone: text,
  currency: text,
  stage: text,
  paused: flag,
  demo: flag,
  autonomy: level,
  settings: options,
  employees: employee.array(),
  departments: item.array(),
  objectives: item.array(),
  apps: appsSchema.optional(),
  founder: founderSchema.optional(),
  finance: financeSchema.optional(),
  automation: automationSchema.optional(),
  computers: computer.array(),
  conversations: conversation.array(),
  tasks: task.array(),
  approvals: approval.array(),
  events: event.array(),
  notifications: event.array(),
  files: file.array(),
  knowledge: item.array(),
  integrations: item.array(),
  vault: item.array(),
  policies: item.array(),
  relationships: relationship.array(),
  page: z.enum([
    'Chat',
    'Overview',
    'Inbox',
    'Approvals',
    'Activity',
    'Employees',
    'Computers',
    'Files',
    'Knowledge',
    'Intelligence',
    'Business',
    'Integrations',
    'Vault',
    'Governance',
    'Organization settings',
  ]),
  chatId: text,
  panel: flag,
  computerId: text,
  lastEmployeeId: text,
})
const workspace = z.strictObject({
  owner: z.strictObject({ name: str, preferred: text, email: text, photo, timezone: text, language: text }),
  orgs: org.array(),
  active: str,
  tabs: str.array(),
  prefs: options,
  providers: item.array(),
  environment: options,
  onboarding: z.strictObject({ step: z.number().int().nonnegative().max(10), draft: org, data }).optional(),
  ready: z.boolean(),
})

function checkIdentity(rows: { id: string }[]) {
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw Error('Duplicate record identifier in workspace.')
}

function checkOrganization(o: Org) {
  for (const rows of Object.values(o)) if (Array.isArray(rows)) checkIdentity(rows)
  if (o.apps?.items.some((app) => app.organizationId !== o.id))
    throw Error('Application belongs to another company.')
  checkIdentity(o.conversations.flatMap((c) => c.messages))
  checkIdentity(o.employees.flatMap((e) => e.memory ?? []))
  for (const rows of [o.employees, o.files, o.tasks]) {
    const parents = new Map<string, string | undefined>()
    for (const row of rows) parents.set(row.id, 'role' in row ? row.managerId : row.parentId)
    const verified = new Set<string>()
    for (const id of parents.keys()) {
      let cursor: string | undefined = id
      const seen = new Set<string>()
      while (cursor && !verified.has(cursor)) {
        if (seen.has(cursor)) throw Error('Circular hierarchy in workspace.')
        seen.add(cursor)
        cursor = parents.get(cursor)
      }
      for (const key of seen) verified.add(key)
    }
  }
}

export function validate(candidate: unknown): Workspace {
  const parsed = workspace.safeParse(candidate)
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path.map(String).join('.')
    throw Error('Invalid RunOrgs workspace' + (path ? ' at ' + path : '') + '.')
  }
  const w = parsed.data
  checkIdentity(w.orgs)
  checkIdentity(w.providers)
  w.orgs.forEach(checkOrganization)
  return w
}

// Immer structurally shares unchanged arrays with the last validated snapshot.
// Skip already-checked histories, including the message list when only a draft
// changed. A new or imported workspace always passes through full validation.
export function validateEdit(previous: Workspace, next: Workspace) {
  if (!Array.isArray(next.orgs)) return validate(next)
  const changed = next.orgs.map((o, index) => {
    const old = previous.orgs[index]
    if (!old || !o || !Array.isArray(o.conversations)) return o
    const conversations = o.conversations.map((c, i) =>
      c && c.messages === old.conversations[i]?.messages && old.conversations[i] ? { ...c, messages: [] } : c,
    )
    return { ...o, conversations }
  })
  return validate({ ...next, orgs: changed })
}
