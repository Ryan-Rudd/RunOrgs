import { z } from 'zod'

export const categories = [
  'Direct costs',
  'Variable operations',
  'AI inference',
  'Model subscription',
  'Local model use',
  'Computer hours',
  'Cloud compute',
  'Storage',
  'External API',
  'Customer communication',
  'Image generation',
  'Video generation',
  'Research provider',
  'Application subscription',
  'Other operating expense',
] as const

export const financialMetrics = [
  'Revenue',
  'Refunds',
  'Payments collected',
  'Recurring revenue',
  'Outstanding invoices',
  'Gross profit',
  'Contribution margin',
  'Operating expenses',
] as const
export const countMetrics = [
  'Customers acquired',
  'Qualified opportunities',
  'Customers won',
  'Renewals due',
  'Customers retained',
  'Onboardings',
  'Projects delivered',
  'Tickets received',
  'Tickets resolved',
  'Qualified meetings',
  'Accepted outreach',
  'Pipeline progressions',
  'Completed features',
  'Passing tests',
  'Regressions',
  'Verified fixes',
  'Verified sources',
  'Accurate citations',
  'Citations checked',
  'Complete research reviews',
  'Unsupported claims',
  'Appropriate escalations',
  'Positive responses',
  'Satisfied customers',
  'Quality checks passed',
  'Quality checks',
  'Errors',
  'Accepted deliverables',
  'Revisions',
  'Owner interventions',
] as const
const ref = z.string().trim().min(1).max(200)
const stamp = z.iso.datetime()
export const maxCents = 100_000_000_000
const money = z.int().min(0).max(maxCents)
const base = {
  id: ref,
  organizationId: ref,
  segment: ref,
  sourceReference: ref,
  recordedAt: stamp,
  employeeId: ref.optional(),
  projectId: ref.optional(),
  assignmentId: ref.optional(),
  note: z.string().trim().max(600).optional(),
}

const expense = z
  .strictObject({
    ...base,
    kind: z.literal('expense'),
    category: z.enum(categories),
    provider: ref,
    occurredAt: stamp,
    amount: money.optional(),
    currency: z.literal('USD'),
    measurement: z.enum(['confirmed', 'estimated', 'unknown']),
    refundOf: ref.optional(),
    confirms: ref.optional(),
  })
  .refine(
    (x) => (x.measurement === 'unknown' ? x.amount === undefined : !!x.amount),
    'Provide an amount for priced expenses only.',
  )
const outcome = z
  .strictObject({
    ...base,
    kind: z.literal('outcome'),
    metric: z.enum([...financialMetrics, ...countMetrics]),
    observedAt: stamp,
    value: money,
    unit: z.enum(['USD cents', 'count']),
    attributionMethod: z.enum(['Linked work', 'Owner assessment', 'Source attribution']).optional(),
    attributionConfidence: z.enum(['Unassessed', 'Low', 'Medium', 'High']).optional(),
  })
  .refine((x) => x.unit === (isFinancial(x.metric) ? 'USD cents' : 'count'), 'Metric and unit do not agree.')
export type Expense = z.infer<typeof expense>
export type Outcome = z.infer<typeof outcome>
export type Entry = Expense | Outcome

export function isFinancial(metric: string) {
  return financialMetrics.some((x) => x === metric)
}
export const financeSchema = z
  .strictObject({
    entries: z.array(z.union([expense, outcome])).max(20000),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>(),
      expenses = new Map<string, Expense>(),
      confirmed = new Set<string>(),
      refunds = new Map<string, number>()
    for (const x of data.entries) {
      if (seen.has(x.id)) ctx.addIssue({ code: 'custom', message: 'Duplicate financial record.' })
      seen.add(x.id)
      if (x.kind !== 'expense') continue
      const link = x.refundOf || x.confirms
      if (link) {
        const original = expenses.get(link)
        if (
          !original ||
          (x.refundOf && x.confirms) ||
          x.measurement !== 'confirmed' ||
          original.provider !== x.provider ||
          original.organizationId !== x.organizationId ||
          original.category !== x.category ||
          original.segment !== x.segment ||
          original.projectId !== x.projectId ||
          original.employeeId !== x.employeeId ||
          original.assignmentId !== x.assignmentId ||
          (x.refundOf && x.occurredAt < original.occurredAt)
        ) {
          ctx.addIssue({ code: 'custom', message: 'Expense adjustment must match an earlier source record.' })
        }
        if (x.confirms) {
          if (original?.measurement === 'confirmed' || confirmed.has(link))
            ctx.addIssue({ code: 'custom', message: 'This expense has already been confirmed.' })
          confirmed.add(link)
        }
      }
      expenses.set(x.id, x)
      if (x.refundOf) {
        const remaining = (refunds.get(x.refundOf) ?? 0) - (x.amount ?? 0)
        if (remaining < 0 || x.measurement !== 'confirmed')
          ctx.addIssue({ code: 'custom', message: 'Refund exceeds the original confirmed expense.' })
        refunds.set(x.refundOf, remaining)
      } else if (x.measurement === 'confirmed') refunds.set(x.id, x.amount!)
    }
  })
export type FinanceData = z.infer<typeof financeSchema>

export const scopes = ['company', 'employee', 'department', 'project', 'assignment'] as const
export const periods = ['event', 'day', 'week', 'month', 'lifetime'] as const
export const policySchema = z
  .strictObject({
    strict: z.boolean(),
    localCents: money,
    rules: z
      .array(
        z
          .strictObject({
            scope: z.enum(scopes),
            target: ref.optional(),
            period: z.enum(periods),
            limitCents: money,
          })
          .refine(
            (r) => (r.scope === 'company' ? !r.target : r.scope === 'assignment' || !!r.target),
            'Choose a budget target.',
          ),
      )
      .max(100),
  })
  .refine(
    (x) => !x.strict || (x.rules.length > 0 && x.localCents > 0),
    'Strict limits require a rule and a positive local estimate.',
  )
export type BudgetPolicy = z.infer<typeof policySchema>
export type BudgetRule = BudgetPolicy['rules'][number]
