import { z } from 'zod'
import { validZone } from './clock'

export const triggers = [
  'Manual',
  'Recurring',
  'Quote requested',
  'Incoming email',
  'New customer',
  'CRM record',
  'Form submission',
  'Calendar event',
  'New invoice',
  'Payment received',
  'Subscription cancelled',
  'Support ticket',
  'New document',
  'Spreadsheet update',
  'Database record',
  'Inventory change',
  'Deployment failure',
  'Website change',
  'Public opportunity',
  'Project milestone',
  'Employee submission',
  'Approval decision',
  'Deadline approaching',
  'Inactivity',
  'Threshold violation',
  'Webhook',
  'Custom event',
] as const
export const operations = [
  'Require input',
  'Require text',
  'Only if',
  'Check CRM',
  'Branch',
  'Clean lines',
  'Sort lines',
  'Format each row',
  'Compare prices',
  'Draft',
  'Check output',
  'Save document',
  'Open document',
  'Verify document',
  'Owner review',
  'Notify owner',
] as const
export const categories = [
  'Organization',
  'Department',
  'Employee',
  'Project',
  'Industry',
  'Community',
  'Built-in',
] as const
export const modes = ['Observe', 'Shadow', 'Assisted', 'Supervised', 'Delegated'] as const
export const sensitive =
  /\b(?:pass(?:word|phrase|code|wd)|api[ _-]?key|client[ _-]?secret|auth(?:orization|entication)?|token|secret|bearer|cvv|cvc|otp|mfa|private[ _-]?key|session[ _-]?id)\b|(?:sk[-_]|gh[pousr]_|xox[baprs]-|AKIA|AIza)[\w-]{8,}|(?:\d[ -]?){13,19}|[\w+/-]{40,}|[\w.%+-]+@[\w.-]+\.[a-z]{2,}|\p{Cf}|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/iu
export function safeText(text: string) {
  return !sensitive.test(text.normalize('NFKC'))
}
const line = (max: number) => z.string().max(max).refine(safeText, 'Use non-sensitive training data only.')
const id = z.string().min(1).max(512)
const timestamp = z.number().int().nonnegative()
export const stepSchema = z.strictObject({ kind: z.enum(operations), value: line(600) })
export type Step = z.infer<typeof stepSchema>
export const bodySchema = z.strictObject({
  name: line(96),
  description: line(1200),
  category: z.enum(categories),
  employeeId: id,
  mode: z.enum(modes),
  trigger: z.enum(triggers),
  filter: line(160),
  delayMinutes: z.number().int().min(0).max(1440),
  zone: z.string().max(80).refine(validZone).optional(),
  maxRuns: z.number().int().min(1).max(10000).optional(),
  runTurns: z.number().int().min(1).max(250).optional(),
  runMinutes: z.number().int().min(1).max(1440).optional(),
  useDesktop: z.boolean().optional(),
  intervalMinutes: z.number().int().min(1).max(525600),
  due: timestamp,
  missed: z.enum(['skip', 'once']),
  procedure: z.array(stepSchema).min(1).max(24),
  sample: line(2000),
  expected: line(2000),
  acceptance: line(300),
  applicability: line(200),
  exclusions: line(200),
  prerequisites: z.array(id).max(12),
  examples: line(1200),
  retries: z.number().int().min(0).max(3),
  allowDocuments: z.boolean(),
})
export type Body = z.infer<typeof bodySchema>
export type Trigger = Body['trigger']
export const demoSchema = z.strictObject({
  employeeId: id,
  at: timestamp,
  application: z.literal('Mousepad'),
  procedure: z.array(stepSchema).max(24),
  verified: z.boolean(),
})
export type Demonstration = z.infer<typeof demoSchema>
const revision = z.strictObject({ version: timestamp, body: bodySchema, at: timestamp })
export const skillSchema = revision.extend({
  id,
  ownerId: z.literal('owner'),
  status: z.enum(['Draft', 'Verified', 'Approved', 'Deprecated']),
  active: z.boolean(),
  enabledAt: timestamp,
  scheduleId: id.optional(),
  sourceTaskId: id.optional(),
  revisions: z.array(revision).max(20),
  demonstrations: z.array(demoSchema).max(12),
})
export type Skill = z.infer<typeof skillSchema>
const trace = z.strictObject({ kind: z.enum(operations), before: line(250), after: line(250), detail: line(260) })
export type Trace = z.infer<typeof trace>
export const runSchema = z.strictObject({
  id,
  skillId: id,
  version: timestamp,
  employeeId: id,
  at: timestamp,
  kind: z.enum(['Test', 'Shadow', 'Demonstration', 'Replay', 'Event']),
  status: z.enum(['Queued', 'Passed', 'Failed', 'Cancelled', 'Filtered', 'Dead letter']),
  decision: z.enum(['Accepted', 'Needs changes']).optional(),
  input: line(2000),
  output: line(4000),
  expected: line(2000),
  error: line(400),
  trace: z.array(trace).max(24),
  durationMs: timestamp,
  attempt: timestamp,
  due: timestamp,
  eventId: z.string().max(1100).optional(),
  file: z
    .string()
    .regex(/^Documents\/Teaching-[a-f0-9-]{36}\.txt$/)
    .optional(),
})
export type Run = z.infer<typeof runSchema>
export const automationSchema = z
  .strictObject({
    skills: z.array(skillSchema).max(100),
    runs: z.array(runSchema).max(200),
    selected: id.optional(),
    seen: z.array(z.string().max(1200)).max(1000),
  })
  .refine((s) => new Set(s.skills.map((skill) => skill.id)).size === s.skills.length, 'Skill IDs must be unique')
export type AutomationState = z.infer<typeof automationSchema>
export const emptyAutomation = (): AutomationState => ({ skills: [], runs: [], seen: [] })
