import { z } from 'zod'

export const domains = [
  'business',
  'software',
  'design',
  'marketing',
  'sales',
  'research',
  'finance',
  'operations',
  'documents',
] as const
export type Domain = (typeof domains)[number]

// Each method is the task-specific part of a playbook. Cross-cutting controls
// live in its domain. Keep aliases literal so custom records cannot inject regexes.
export type Method = [
  title: string,
  phrases: string,
  required: string,
  research: string,
  execute: string,
  deliverable: string,
  verify: string,
]

const text = z.string().trim().min(1).max(720)
const list = z.array(text).min(1).max(64)
const identity = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: text,
  domain: z.enum(domains),
}
export const packSchema = z.strictObject({
  ...identity,
  aliases: list,
  competencies: list,
  steps: list,
  checks: list,
})
export type SpecialistPack = z.infer<typeof packSchema>
export const bookSchema = z.strictObject({
  ...identity,
  applicability: list,
  required: list,
  optional: list,
  research: list,
  principles: list,
  specialists: list,
  tools: list,
  steps: list,
  deliverables: list,
  checks: list,
  standards: list,
  failure: list,
  revision: list,
  completion: list,
  avoid: list,
})
export type Playbook = z.infer<typeof bookSchema>
export type Assignment = {
  text: string
  role: string
  domain: string
  context?: string
  depth: number
  disabled?: string[]
  preferred?: string[]
  expertise?: boolean
}
export type WorkPlan = {
  title: string
  objective: string
  steps: string[]
  deliverables: string[]
  checks: string[]
  questions: string[]
  research: string[]
  specialists: string[]
  avoid: string[]
  selected: string[]
}

export function validateRegistry<T extends { id: string }>(entries: T[]): T[] {
  const seen = new Set<string>()
  for (const { id } of entries) {
    if (seen.has(id)) throw Error('Duplicate professional knowledge record ' + id)
    seen.add(id)
  }
  return entries
}
export const words = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
export const slug = (value: string) => words(value).replaceAll(' ', '-')
