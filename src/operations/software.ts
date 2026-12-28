import { z } from 'zod'

// The model can select only these typed operations. The guest and the broker
// independently validate all filenames and arguments. Never accept a command,
// dependency, URL, destination directory or executable from a worker.
const csvName = z.string().regex(/^Documents\/[A-Za-z0-9][A-Za-z0-9 _.-]{0,89}\.csv$/)
const column = z
  .string()
  .trim()
  .min(1)
  .max(96)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const source = z
  .string()
  .min(1)
  .max(12000)
  .refine((s) => !!s.trim() && !s.includes('\0'))
const build = z.strictObject({
  op: z.literal('buildTypeScript'),
  project: z.string().regex(/^[a-z][a-z0-9-]{0,47}$/),
  source,
  html: source.optional(),
})
const transform = z
  .strictObject({
    op: z.literal('transformCsv'),
    input: csvName,
    output: csvName,
    group: column,
    column,
  })
  .refine((q) => q.input !== q.output && q.group !== q.column)
export const softwareRequest = z.strictObject({
  action: z.literal('application'),
  app: z.string().regex(/^[a-z0-9-]{1,30}$/),
  capability: z.enum([
    'image-edit',
    'text-compare',
    'text-view',
    'text-edit',
    'typescript-build',
    'csv-transform',
  ]),
  reason: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u),
  work: z.discriminatedUnion('op', [z.strictObject({ op: z.literal('launch') }), build, transform]),
})
export type SoftwareRequest = z.infer<typeof softwareRequest>
export type SoftwareWork = Exclude<SoftwareRequest['work'], { op: 'launch' }>

export const softwareOption = z.strictObject({
  id: softwareRequest.shape.app,
  name: z.string().min(1).max(120),
  version: z.string().min(1).max(128),
  size: z.number().int().nonnegative(),
  change: z.enum(['Install', 'Repair', 'Use']),
})
export type SoftwareOption = z.infer<typeof softwareOption>
export const softwareReview = z.strictObject({
  request: softwareRequest,
  choices: z.array(softwareOption).min(1).max(8),
})
export type SoftwareReview = z.infer<typeof softwareReview>
export const softwareDecision = z.strictObject({
  app: softwareRequest.shape.app,
  remember: z.boolean(),
})
export type SoftwareDecision = z.infer<typeof softwareDecision>
export const grantDays = 7
export function parseSoftwareReview(body: unknown): SoftwareReview | undefined {
  try {
    if (typeof body === 'string') return softwareReview.parse(JSON.parse(body))
  } catch {
    // A malformed or old record is never enough to authorize installation.
  }
}
