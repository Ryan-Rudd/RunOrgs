import { z } from 'zod'
import type {
  MemoryInput,
  MemorySkill,
  MemoryKind,
  MemoryScope,
  MemoryCategory,
  MemoryEvidence,
} from '../intelligence-types'

export const skillLists = {
  procedure: 'Procedure',
  verification: 'Verification checks',
  applicability: 'When to use',
  prerequisites: 'Prerequisites',
  requiredTools: 'Required applications',
  requiredPermissions: 'Required permissions',
  examples: 'Examples',
  references: 'References',
} as const

// Transfer the custom procedure only. Scope, tests and approval never transfer.
const lines = z.array(z.string().trim().min(1).max(500)).max(24)
const imported = z.strictObject({
  title: z.string().trim().min(1).max(160),
  text: z.string().trim().min(1).max(4096),
  skill: z.strictObject({
    competency: z.string().trim().min(1).max(500),
    procedure: lines.min(1),
    verification: lines.min(1),
    applicability: lines.optional(),
    prerequisites: lines.optional(),
    requiredTools: lines.optional(),
    requiredPermissions: lines.optional(),
    examples: lines.optional(),
    references: lines.optional(),
  }),
})
export function loadProcedure(raw: string): MemoryInput {
  const value = imported.parse(JSON.parse(raw))
  return { ...value, kind: 'skill', scope: 'company', source: 'Imported procedure' }
}
export function exportProcedure(record: MemoryInput) {
  return JSON.stringify(
    imported.parse({
      title: record.title,
      text: record.text,
      skill: Object.fromEntries(Object.entries(record.skill ?? {}).filter(([key]) => key !== 'tests')),
    }),
    null,
    2,
  )
}

export function localDate(n?: number) {
  if (!n) return ''
  const d = new Date(n)
  return new Date(n - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export function formValue(data: FormData, kind: MemoryKind, scope: MemoryScope, prior?: MemoryInput): MemoryInput {
  const text = (key: string) => String(data.get(key) ?? '').trim()
  const optional = (key: string) => text(key) || undefined
  const list = (key: string) =>
    text(key)
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
  const number = (key: string) => (text(key) !== '' ? Number(text(key)) : undefined)
  function date(key: string, old?: number) {
    if (!text(key)) return
    if (localDate(old) === text(key)) return old
    return new Date(text(key) + (key === 'expiresAt' ? 'T23:59:59' : 'T00:00:00')).getTime()
  }
  const input: MemoryInput = {
    title: text('title'),
    kind,
    text: text('text'),
    scope,
    target: scope === 'company' ? undefined : optional('target'),
    category: optional('category') as MemoryCategory | undefined,
    source: optional('source'),
    impact: optional('impact'),
    confidence: number('confidence'),
    expiresAt: date('expiresAt', prior?.expiresAt),
    verifiedAt: date('verifiedAt', prior?.verifiedAt),
    experimentId: optional('experimentId') || prior?.experimentId,
  }
  const evidence: MemoryEvidence = {
    summary: text('summary'),
    url: optional('url'),
    strength: optional('strength') as MemoryEvidence['strength'],
    publishedAt: date('publishedAt', prior?.evidence?.publishedAt),
    retrievedAt: date('retrievedAt', prior?.evidence?.retrievedAt),
    conflicting: optional('conflicting'),
    limitations: optional('limitations'),
    recommendation: optional('recommendation'),
  }
  if (Object.values(evidence).some(Boolean)) input.evidence = evidence
  if (kind === 'correction')
    input.correction = {
      original: text('original'),
      corrected: text('corrected'),
      reason: text('reason'),
      inputs: optional('inputs'),
      validation: optional('validation'),
    }
  if (kind === 'experiment') {
    const observations = [...(prior?.experiment?.observations ?? [])]
    if (number('reading') !== undefined)
      observations.push({ at: Date.now(), value: Number(text('reading')), note: optional('readingNote') })
    input.experiment = {
      objective: text('objective'),
      method: text('method'),
      metric: text('metric'),
      baseline: number('baseline'),
      successThreshold: Number(text('successThreshold')),
      failureThreshold: number('failureThreshold'),
      direction: text('direction') === 'decrease' ? 'decrease' : 'increase',
      budget: number('budget'),
      durationDays: number('durationDays'),
      channel: optional('channel'),
      segment: optional('segment'),
      offer: optional('offer'),
      observations,
      limitations: list('experimentLimitations'),
      conclusion: optional('conclusion'),
      recommendation: optional('next'),
    }
  }
  if (kind === 'skill') {
    const skill: MemorySkill = {
      competency: text('competency'),
      procedure: list('procedure'),
      verification: list('verification'),
    }
    for (const key of Object.keys(skillLists) as (keyof typeof skillLists)[]) if (text(key)) skill[key] = list(key)
    const tests = [...(prior?.skill?.tests ?? [])]
    if (text('testResult'))
      tests.push({ at: Date.now(), result: text('testResult'), passed: text('testOutcome') === 'passed' })
    if (tests.length && !text('resetTests')) skill.tests = tests
    input.skill = skill
  }
  return input
}
