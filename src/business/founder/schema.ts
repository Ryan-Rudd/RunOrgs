import { z } from 'zod'

const text = z.string().trim().max(4000)
const label = z.string().trim().min(1).max(160)
const money = z.number().nonnegative().max(1e12).multipleOf(0.01)
export const briefSchema = z.strictObject({
  idea: text.min(1),
  name: text.max(140).optional(),
  customer: text.optional(),
  market: text.optional(),
  problem: text.optional(),
  solution: text.optional(),
  resources: text.optional(),
  expertise: text.optional(),
  capital: money.optional(),
  monthlyBudget: money.optional(),
  hoursPerDay: z.number().min(0).max(24).optional(),
  goal: text.optional(),
  assets: text.optional(),
  customers: text.optional(),
  technical: text.optional(),
  risk: z.enum(['Low', 'Moderate', 'High']).optional(),
  kitId: label.optional(),
  existing: z.boolean().optional(),
})
export type Brief = z.infer<typeof briefSchema>

const semver = z.string().regex(/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/)
const slug = z.string().regex(/^[a-z][a-z0-9.-]{1,79}$/)
const publicText = label.refine(
  (s) =>
    !/[<>@\p{Cf}\p{Cc}]|:\/\/|(?:api[-_ ]?key|password|secret|bearer|private key)\s*[:= ]|\b(?:sk-|ghp_|AKIA)[\w-]{10,}|\d{8}/iu.test(
      s,
    ),
  'Use public planning text only.',
)
const types = [
  'employee',
  'department',
  'skill',
  'workflow',
  'integration',
  'application',
  'knowledge-pack',
  'computer-template',
  'industry',
  'organization',
] as const
export const manifestSchema = z.strictObject({
  id: slug,
  name: publicText,
  type: z.enum(types),
  version: semver,
  author: publicText,
  source: publicText,
  license: publicText,
  description: publicText,
  minimumRuntime: semver,
  dependencies: z.array(z.strictObject({ id: slug, version: semver })).max(12),
  permissions: z.array(z.enum(['browser', 'files', 'desktop', 'communication', 'spending'])).max(5),
  components: z
    .array(z.strictObject({ type: z.enum(types), name: publicText }))
    .min(1)
    .max(60),
  tests: z
    .array(z.strictObject({ requires: z.enum(types), minimum: z.number().int().min(1).max(60) }))
    .min(1)
    .max(10),
})
export const kitSchema = manifestSchema.extend({ integrity: z.string().regex(/^sha256:[0-9a-f]{64}$/) })
export type Manifest = z.infer<typeof manifestSchema>
export type Kit = z.infer<typeof kitSchema>
export const outcomes = [
  'unverified',
  'partially-supported',
  'supported',
  'contradicted',
  'inconclusive',
  'outdated',
] as const
export const assumptionSchema = z.strictObject({
  id: label,
  organizationId: label,
  statement: text,
  category: label,
  impact: z.enum(['low', 'medium', 'high', 'critical']),
  status: z.enum(outcomes),
  evidence: label.array(),
  contraryEvidence: label.array(),
  verificationMethod: text,
  responsibleEmployeeId: label.optional(),
  dependentObjectives: label.array(),
})
export type Assumption = z.infer<typeof assumptionSchema>
export const founderSchema = z.strictObject({
  brief: briefSchema,
  assessment: z.array(z.strictObject({ topic: label, question: text })).max(40),
  milestones: z.array(
    z.strictObject({
      id: label,
      title: label,
      phase: label,
      status: z.enum(['Planned', 'Active', 'Complete']),
      employeeId: label.optional(),
    }),
  ),
  assignments: z.array(
    z.strictObject({
      id: label,
      title: label,
      instructions: text,
      employeeId: label,
      objectiveId: label.optional(),
    }),
  ),
  assumptions: assumptionSchema.array(),
  kits: kitSchema.array().max(40),
  previous: kitSchema.array().max(40),
})
export type FounderState = z.infer<typeof founderSchema>
