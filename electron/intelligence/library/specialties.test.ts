import { expect, test } from 'vitest'
import { principles, selectPrinciples } from './index'
import { specialties } from './specialties'

test('specialists supply distinct worked examples, independent of the selector keywords', () => {
  const examples = new Set<string>()
  for (const [, name, triggers, avoid, , , , details] of specialties) {
    const example = details?.example
    expect(example, name).toBeTruthy()
    expect([...triggers.split('|'), avoid], name).not.toContain(example)
    if (example) examples.add(example)
  }
  expect(examples.size).toBe(specialties.length)
})

test('every finance method keeps a calculation, model assumptions and source-data checks after registration', () => {
  for (const p of principles.filter((entry) => entry.category === 'finance')) {
    expect(p.execution.calculations.join(' '), p.id).toContain('=')
    expect(p.limitations.assumptions.length, p.id).toBeGreaterThan(0)
    expect(p.evaluation.validationChecks, p.id).not.toEqual(p.applicability.requiredInputs)
  }
})

test.each([
  ['Calculate NRR for the opening subscriptions', 'finance', 'CFO', 'financial-retention', 'product-retention'],
  [
    'Analyze repeat product usage after signup',
    'software',
    'Product manager',
    'product-retention',
    'financial-retention',
  ],
])('separates revenue from product activity for %s', (text, domain, role, expected, irrelevant) => {
  const selected = selectPrinciples({ text, domain, role, risk: 'medium', limit: 4 }).filter(
    ({ kind }) => kind === 'primary' || kind === 'supporting',
  )
  expect(selected.map(({ id }) => id)).toContain(expected)
  expect(selected.map(({ id }) => id)).not.toContain(irrelevant)
  expect(selected.find(({ id }) => id === expected)?.procedure.join(' ')).toContain('=')
})
