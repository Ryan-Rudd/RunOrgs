import { z } from 'zod'

const id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(120)
const text = z.string().trim().min(1).max(600)
const clause = text.min(5)
const category = z.enum([
  'reasoning',
  'strategy',
  'startup',
  'operations',
  'finance',
  'marketing',
  'sales',
  'product',
  'bias',
])
const references = z.array(id).max(12)
const options = z.strictObject({
  id: id.optional(),
  formula: text.optional(),
  source: text.optional(),
  complements: references.optional(),
  conflicts: references.optional(),
  requires: references.optional(),
  stages: z.array(text).optional(),
  example: clause.optional(),
  assumption: clause.optional(),
})
export type Row = [
  category: z.infer<typeof category>,
  name: string,
  triggers: string,
  avoid: string,
  input: string,
  procedure: string,
  check: string,
  options?: z.infer<typeof options>,
]
const fields = [category, text, text, clause, clause, z.string().max(1800), clause] as const
const rowSchema = z.union([z.tuple(fields), z.tuple([...fields, options])])
const terms = z.array(text).min(1)
const statements = z.array(clause).min(1)
const roles: Record<Row[0], string[]> = {
  reasoning: ['executive', 'analyst', 'research'],
  strategy: ['ceo', 'executive', 'strategy', 'business development'],
  startup: ['founder', 'entrepreneur', 'innovation', 'growth'],
  operations: ['coo', 'operations', 'engineering', 'support', 'project'],
  finance: ['cfo', 'finance', 'financial', 'accounting', 'controller'],
  marketing: ['cmo', 'marketing', 'copywriter', 'content', 'growth'],
  sales: ['sales', 'account executive', 'business development'],
  product: ['product', 'design', 'engineering', 'ux', 'cto'],
  bias: ['research', 'analyst', 'audit'],
}

export const principleSchema = z.strictObject({
  id,
  version: z.literal('1.0.0'),
  category,
  name: text,
  applicability: z.strictObject({
    triggerConditions: terms,
    exclusionConditions: terms,
    requiredInputs: statements,
    businessStages: z.array(text),
    departments: terms,
  }),
  execution: z.strictObject({
    procedure: z
      .array(clause)
      .min(3)
      .max(15)
      .refine((s) => new Set(s).size === s.length, 'Duplicate step'),
    calculations: z.array(text),
    expectedOutputs: statements,
  }),
  limitations: z.strictObject({ assumptions: z.array(clause), inappropriateUses: terms }),
  relationships: z.strictObject({
    complementaryPrinciples: references,
    conflictingPrinciples: references,
    prerequisitePrinciples: references,
  }),
  evaluation: z.strictObject({ validationChecks: statements, examples: terms, counterexamples: terms }),
  metadata: z.strictObject({
    sources: terms,
    reviewedAt: z.iso.date(),
    license: z.literal('Apache-2.0'),
    confidence: z.literal('heuristic'),
  }),
})
export type IntelligencePrinciple = z.infer<typeof principleSchema>

const parts = (s: string) => s.split('|').map((part) => part.trim())
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

// Authors supply unique operating instructions. Only the shared taxonomy and record shape are expanded.
export function register(rows: Row[]): IntelligencePrinciple[] {
  const ids = new Set<string>()
  const procedures = new Set<string>()
  const principles = rows.map((raw) => {
    const [group, name, when, skip, evidence, work, check, details = {}] = rowSchema.parse(raw)
    const key = details.id ?? slug(name)
    if (ids.has(key)) throw Error('Duplicate principle id ' + key)
    ids.add(key)
    if (procedures.has(work)) throw Error('Duplicate procedure for ' + key)
    procedures.add(work)
    const procedure = parts(work)
    const record = {
      id: key,
      version: '1.0.0',
      category: group,
      name,
      applicability: {
        triggerConditions: parts(when),
        exclusionConditions: parts(skip),
        requiredInputs: parts(evidence),
        businessStages: details.stages ?? (group === 'startup' ? ['idea', 'startup', 'prelaunch', 'early'] : []),
        departments: roles[group],
      },
      execution: {
        procedure,
        calculations: details.formula ? parts(details.formula) : [],
        expectedOutputs: [procedure.at(-1)],
      },
      limitations: {
        assumptions: details.assumption ? parts(details.assumption) : [],
        inappropriateUses: parts(skip),
      },
      relationships: {
        complementaryPrinciples: details.complements ?? [],
        conflictingPrinciples: details.conflicts ?? [],
        prerequisitePrinciples: details.requires ?? [],
      },
      evaluation: {
        validationChecks: parts(check),
        examples: details.example ? [details.example] : [parts(when)[0]],
        counterexamples: parts(skip),
      },
      metadata: {
        sources: [details.source ?? 'RunOrgs contributors, original operating guidance'],
        reviewedAt: '2026-12-28',
        license: 'Apache-2.0',
        confidence: 'heuristic',
      },
    }
    const result = principleSchema.safeParse(record)
    if (!result.success) throw Error('Invalid principle ' + key + ' ' + result.error.message)
    return result.data
  })
  for (const rule of principles) {
    const related = Object.values(rule.relationships).flat()
    for (const key of related) {
      if (key === rule.id || !ids.has(key)) throw Error('Invalid relationship from ' + rule.id + ' to ' + key)
    }
    if (new Set(related).size !== related.length) throw Error('Conflicting relationships for ' + rule.id)
  }
  return principles
}
