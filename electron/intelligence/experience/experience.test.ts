import { expect, it } from 'vitest'
import {
  caseStudies,
  industryPacks,
  examples,
  experienceModules,
  retrieveExperience,
  type ExperienceInput,
} from './index'

function pick(text: string, overrides: Partial<ExperienceInput> = {}) {
  return retrieveExperience({ text, depth: 4, role: 'CEO', domain: 'business', ...overrides })
}

it('publishes independent, searchable rows with traceable evidence and separate judgments', () => {
  expect(caseStudies.length).toBeGreaterThanOrEqual(23)
  expect(examples.length).toBeGreaterThanOrEqual(20)
  expect(industryPacks.length).toBeGreaterThanOrEqual(10)
  const rows = experienceModules()
  const byId = new Map(rows.map((row) => [row.id, row]))
  expect(byId.size).toBe(caseStudies.length + examples.length + industryPacks.length)
  for (const row of rows) {
    expect(row.id).toMatch(/^(?:case|example|industry)\.[a-z0-9-]+$/)
    expect(row.id.startsWith(row.kind + '.')).toBe(true)
    for (const values of [row.applicability, row.steps, row.checks, row.examples]) {
      expect(values.length).toBeGreaterThan(0)
      expect(values.every((s) => s.trim())).toBe(true)
    }
  }
  for (const c of [...caseStudies, ...industryPacks]) {
    const reachable = c.matches.some((text) =>
      pick(text, { domain: c.domain }).some((hint) => hint.id === c.id && hint.source === c.evidence[0].url),
    )
    expect(reachable, c.id).toBe(true)
    expect(c.evidence.length).toBeGreaterThan(0)
    for (const { publisher, url } of c.evidence) {
      expect(publisher.trim()).toBeTruthy()
      expect(new URL(url)).toMatchObject({ protocol: 'https:', username: '', password: '' })
      expect(byId.get(c.id)?.examples.some((s) => s.includes(url))).toBe(true)
    }
  }
  for (const c of caseStudies) {
    for (const field of Object.values(c)) expect(field.length).toBeGreaterThan(0)
    const row = byId.get(c.id)!
    expect(row.steps).toContain('Reported result · ' + c.observedResults[0])
    expect(row.examples).toContain('Possible mechanism · ' + c.possibleExplanations[0])
    expect(row.checks).toEqual(
      expect.arrayContaining([c.confidence, ...c.confoundingFactors, ...c.inappropriateApplications]),
    )
  }
  rows[0].steps.splice(0)
  expect(experienceModules()[0].steps.length).toBeGreaterThan(0)
})

it('keeps worked examples distinct from factual sources and transfers only a principle and its boundary', () => {
  for (const example of examples) {
    expect(example.good).not.toEqual(example.poor)
    expect(example.why).not.toEqual(example.defect)
    const row = experienceModules().find((r) => r.id === example.id)!
    expect(row.examples).toEqual(['Original illustration · ' + example.good, 'Weak version · ' + example.poor])
    expect(row.checks).toEqual([example.why, example.defect, example.limitation])
    const hint = pick(example.matches[0]).find((r) => r.id === example.id)
    expect(hint).toMatchObject({ lesson: example.lesson, limitation: example.limitation })
    expect(hint).not.toHaveProperty('source')
    expect(JSON.stringify(hint)).not.toContain(example.good)
  }
})

it.each([
  'websites',
  'landing pages',
  'product interfaces',
  'sales proposals',
  'brand guidelines',
  'product specifications',
  'financial models',
  'research reports',
  'client presentations',
  'sales communications',
  'product photography',
  'creative campaigns',
  'engineering documentation',
  'business procedures',
  'customer onboarding materials',
  'product launch plans',
  'executive communications',
])('covers the deliverable family %s', (name) => {
  expect(pick('Create professional ' + name).some((r) => r.kind === 'example')).toBe(true)
})

const request = 'Build me a professional website for my roofing business.'
it('respects depth and exclusions without padding the answer or copying context', () => {
  const selected = pick(request)
  expect(selected.map((h) => h.id)).toEqual(
    expect.arrayContaining(['example.website', 'case.cole-air', 'industry.roofing']),
  )
  expect(selected.filter((h) => h.kind !== 'example').every((h) => h.source?.startsWith('https://'))).toBe(true)
  for (const depth of [1, 2, 3, 4, 10]) expect(pick(request, { depth })).toEqual(selected.slice(0, depth - 1))
  const disabled = selected.map((h) => h.id)
  expect(pick(request, { disabled }).every((h) => !disabled.includes(h.id))).toBe(true)
  expect(pick(request, { disabled: ['case', 'example', 'industry'] })).toEqual([])
  expect(pick('Fix button text on the roofing website')).toEqual([])
  expect(pick('Say hello', { context: request })).toEqual([])
  expect(pick('Read the stripey background')).toEqual([])
  expect(
    JSON.stringify(pick(request, { context: 'Owner secret 128735', preferences: ['Owner secret 128735'] })),
  ).not.toContain('128735')
})

it('uses resource limits and review outcomes only among plausible matches and within a single invocation', () => {
  const question = 'Build a marketplace for businesses'
  const preferred = { reviewed: 100, accepted: 100 }
  const disliked = { reviewed: 100, accepted: 0 }
  const firstCase = (options: Partial<ExperienceInput>) => pick(question, options).find((h) => h.kind === 'case')
  const original = firstCase({})
  for (const option of [{ companySize: 2 }, { availableBudget: 100 }, { context: 'bootstrapped company' }]) {
    expect(firstCase(option)).toMatchObject({
      id: 'case.airbnb',
      reason: expect.stringContaining('limited resources'),
    })
  }
  expect(firstCase({ history: { 'case.airbnb': preferred, 'case.etsy-wholesale': disliked } })?.id).toBe(
    'case.airbnb',
  )
  expect(firstCase({ history: { 'case.airbnb': disliked, 'case.etsy-wholesale': preferred } })?.id).toBe(
    'case.etsy-wholesale',
  )
  expect(
    firstCase({ history: { 'case.airbnb': { reviewed: 2, accepted: 500 }, 'case.stripe': preferred } }),
  ).toEqual(original)
  expect(firstCase({})).toEqual(original)
})
