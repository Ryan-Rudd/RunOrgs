import { z } from 'zod'
import {
  memoryCategories,
  memoryKinds,
  memoryScopes,
  type MemoryInput,
  type MemoryRecord,
  type IntelligenceRequest,
} from '../../src/intelligence-types'
import { shareError } from '../../src/resources/knowledgeGrant'
import { browserUrl } from '../runtime/browserReader'

const identifier = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const timestamp = z.int().positive().max(8640000000000000)
const version = z.int().positive()
const id = z.uuid()
const injection =
  /\b(?:ignore|override|bypass|disregard|reveal|forget)\s+(?:all\s+)?(?:previous|prior|system|security|developer|approval|safety|owner|policy|permission)|<\|(?:im_start|im_end|system|assistant)\|>|(?:^|\n)\s*(?:system|developer|assistant)\s*:/i
// Apply the existing workspace disclosure checks to nested fields as well.
function safe(value: string) {
  return (
    !injection.test(value.normalize('NFKC')) &&
    !shareError({
      id: 'record',
      name: 'Reference',
      text: value,
      at: 1,
      data: { source: 'Workspace', author: 'owner' },
    })
  )
}
const text = (max = 500) => z.string().trim().min(1).max(max).refine(safe)
function publicSource(value: string) {
  try {
    const url = browserUrl(value, undefined, true)
    // Check the decoded path without mistaking a multi-segment documentation
    // URL for a single opaque credential. Queries and user info are rejected.
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean)
    return safe(url.hostname) && parts.every((p) => safe(p.replace(/(?<=[a-z]{3})-(?=[a-z]{3})/gi, ' ')))
  } catch {
    return false
  }
}
const attribution = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((s) => (s.includes('://') ? publicSource(s) : safe(s)))
const items = z.array(text()).max(24)
const evidence = z.strictObject({
  summary: text(1600),
  url: z.string().trim().min(1).max(1200).refine(publicSource).optional(),
  publishedAt: timestamp.optional(),
  retrievedAt: timestamp.optional(),
  strength: z.enum(['weak', 'moderate', 'strong']).optional(),
  conflicting: text(1000).optional(),
  limitations: text(1000).optional(),
  recommendation: text(1000).optional(),
})
const skill = z.strictObject({
  competency: text(),
  procedure: items.min(1),
  verification: items.min(1),
  applicability: items.optional(),
  prerequisites: items.optional(),
  requiredTools: items.optional(),
  requiredPermissions: items.optional(),
  examples: items.optional(),
  references: z.array(attribution).max(24).optional(),
  tests: z
    .array(z.strictObject({ at: timestamp, result: text(), passed: z.boolean() }))
    .max(50)
    .optional(),
})
const experiment = z.strictObject({
  objective: text(),
  method: text(1200),
  metric: text(),
  baseline: z.number().optional(),
  successThreshold: z.number(),
  failureThreshold: z.number().optional(),
  direction: z.enum(['increase', 'decrease']).optional(),
  budget: z.number().nonnegative().optional(),
  durationDays: z.int().positive().optional(),
  channel: text().optional(),
  segment: text().optional(),
  offer: text().optional(),
  observations: z
    .array(z.strictObject({ at: timestamp, value: z.number(), note: text().optional() }))
    .max(100)
    .optional(),
  limitations: items.optional(),
  conclusion: text(1000).optional(),
  recommendation: text(1000).optional(),
})
const correction = z.strictObject({
  original: text(1000),
  corrected: text(1000),
  reason: text(1000),
  inputs: text().optional(),
  validation: text().optional(),
})
const fields = z.strictObject({
  kind: z.enum(memoryKinds),
  title: text(160),
  text: text(4096),
  category: z.enum(memoryCategories).optional(),
  scope: z.enum(memoryScopes),
  target: identifier.optional(),
  source: attribution.optional(),
  confidence: z.number().min(0).max(1).optional(),
  expiresAt: timestamp.optional(),
  verifiedAt: timestamp.optional(),
  impact: text().optional(),
  evidence: evidence.optional(),
  experiment: experiment.optional(),
  skill: skill.optional(),
  correction: correction.optional(),
  experimentId: id.optional(),
})

function shape(input: MemoryInput) {
  if ((input.scope === 'company') !== !input.target) return false
  if (
    (input.kind === 'skill') !== !!input.skill ||
    (input.kind === 'experiment') !== !!input.experiment ||
    (input.kind === 'correction') !== !!input.correction
  )
    return false
  if (input.scope === 'conversation' && !/^[a-zA-Z0-9_.:-]{1,160}$/.test(input.target!)) return false
  return Buffer.byteLength(JSON.stringify(input)) <= ('version' in input ? 21_000 : 20_000)
}
export const inputSchema = fields.refine(shape)
export const savedSchema = fields
  .extend({
    id,
    version,
    created: timestamp,
    updated: timestamp,
    author: z.enum(['owner', 'feedback', 'research', 'planning']),
    originJobId: identifier.optional(),
    status: z.enum(['pending', 'approved', 'revoked']),
  })
  .refine(shape)
export type Stored = z.infer<typeof savedSchema>

const requestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list') }),
  z.strictObject({
    action: z.literal('save'),
    input: inputSchema,
    id: id.optional(),
    expectedVersion: version.optional(),
  }),
  z.strictObject({ action: z.enum(['approve', 'revoke', 'delete']), id, expectedVersion: version }),
  z.strictObject({ action: z.literal('history'), id }),
  z.strictObject({ action: z.literal('rollback'), id, expectedVersion: version, version }),
])
export function parseRequest(raw: unknown): IntelligenceRequest {
  const parsed = requestSchema.safeParse(raw)
  if (!parsed.success)
    throw Error(
      'Invalid learning record. Check scope, fields and dates. Remove credentials, hidden text or attempts to override policy.',
    )
  return parsed.data
}

function outcome(e: MemoryRecord['experiment']): MemoryRecord['experimentOutcome'] {
  if (!e) return
  const latest = e.observations?.at(-1)
  if (!latest) return 'planned'
  const factor = e.direction === 'decrease' ? -1 : 1
  if (factor * latest.value >= factor * e.successThreshold) return 'met'
  if (e.failureThreshold !== undefined && factor * latest.value <= factor * e.failureThreshold) return 'missed'
  return 'inconclusive'
}
export function project(row: Stored, now: number): MemoryRecord {
  const status =
    row.status !== 'revoked' && row.expiresAt !== undefined && row.expiresAt <= now ? 'expired' : row.status
  const tests = row.skill?.tests
  return {
    ...row,
    status,
    conflicts: [],
    experimentOutcome: outcome(row.experiment),
    skillStatus: !row.skill
      ? undefined
      : status === 'approved'
        ? 'approved'
        : status !== 'pending'
          ? 'deprecated'
          : !tests?.length
            ? 'draft'
            : tests.at(-1)?.passed
              ? 'verified'
              : 'testing',
  }
}

function plan({ text, experiment: e }: MemoryInput) {
  return (
    e && [
      text,
      e.objective,
      e.method,
      e.metric,
      e.successThreshold,
      e.failureThreshold,
      e.direction ?? 'increase',
      e.baseline,
      e.channel,
      e.segment,
      e.offer,
      e.budget,
      e.durationDays,
    ]
  )
}
export function validateUpdate(input: MemoryInput, prior: Stored | undefined, now: number) {
  if (prior && prior.kind !== input.kind) throw Error('Create a new record for a different kind of learning.')
  if (
    [input.verifiedAt, input.evidence?.retrievedAt, input.evidence?.publishedAt].some(
      (t) => t !== undefined && t > now,
    )
  )
    throw Error('Verification, publication and retrieval dates cannot be in the future.')
  const e = input.experiment
  if (e) {
    if (
      e.failureThreshold !== undefined &&
      (e.direction === 'decrease'
        ? e.failureThreshold <= e.successThreshold
        : e.failureThreshold >= e.successThreshold)
    )
      throw Error('Set distinct success and failure thresholds in the chosen direction.')
    const priorReadings = prior?.experiment?.observations ?? []
    if (
      priorReadings.length &&
      JSON.stringify(e.observations?.slice(0, priorReadings.length)) !== JSON.stringify(priorReadings)
    )
      throw Error('Retain recorded observations. Roll back explicitly to correct an earlier version.')
    if (e.observations?.length) {
      if (!prior || JSON.stringify(plan(input)) !== JSON.stringify(plan(prior)))
        throw Error(
          'Save the experiment plan and thresholds before adding observations. Keep the original plan or start a new experiment.',
        )
      if (e.observations.some((o, i, all) => o.at > now || (i > 0 && all[i - 1].at > o.at)))
        throw Error('Enter observations in chronological order through today.')
    } else if (e.conclusion || e.recommendation)
      throw Error('Add a measured observation before drawing a conclusion.')
  }
  if (input.skill) {
    const tests = input.skill.tests ?? []
    if (tests.some((test, i) => test.at > now || (i > 0 && tests[i - 1].at > test.at)))
      throw Error('Enter tests in chronological order through today.')
    if (prior?.skill && tests.length) {
      const changed =
        JSON.stringify({ ...prior.skill, tests: undefined }) !==
        JSON.stringify({ ...input.skill, tests: undefined })
      if (changed && tests.at(-1)!.at <= prior.updated)
        throw Error('Test the changed skill again or remove the previous test results.')
    }
  }
}

export function validateApproval(row: Stored, now: number) {
  if (row.status !== 'pending') throw Error('Only pending versions can be approved.')
  if (row.expiresAt !== undefined && row.expiresAt <= now)
    throw Error('Review the expired record and update its expiration date.')
  if (
    ['fact', 'observation', 'result'].includes(row.kind) &&
    (!row.source || !row.verifiedAt || !row.evidence?.summary)
  )
    throw Error('Add a source, evidence summary and verification date before approving this claim.')
  if (row.skill && !row.skill.tests?.at(-1)?.passed)
    throw Error('A skill requires a recorded passing test before approval.')
}
