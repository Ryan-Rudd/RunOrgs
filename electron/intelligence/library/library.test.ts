import { expect, test } from 'vitest'
import { principles, selectPrinciples, type SelectionInput } from './index'
import { register } from './schema'
import { reasoning } from './reasoning'

const select = (text: string, overrides: Partial<SelectionInput> = {}) =>
  selectPrinciples({ text, role: 'Analyst', domain: 'general', risk: 'medium', limit: 4, ...overrides })
const selected = (text: string, overrides: Partial<SelectionInput> = {}) =>
  select(text, overrides)
    .filter((p) => p.kind === 'primary' || p.kind === 'supporting')
    .map((p) => p.id)

test('every category is present with distinct instructions', () => {
  const counts: Record<string, number> = {}
  for (const p of principles) counts[p.category] = (counts[p.category] ?? 0) + 1
  expect(counts).toEqual({
    reasoning: 35,
    strategy: 37,
    startup: 30,
    operations: 36,
    finance: 38,
    marketing: 42,
    sales: 29,
    product: 28,
    bias: 21,
  })
  expect(new Set(principles.map((p) => p.execution.procedure.join('|'))).size).toBe(principles.length)
})
test('rejects malformed, duplicate and broken knowledge records', () => {
  const base = reasoning[0]
  expect(() => register([base, base])).toThrow(/Duplicate principle/)
  const broken: typeof base = [...base]
  broken[7] = { requires: ['absent'] }
  expect(() => register([broken])).toThrow(/Invalid relationship/)
  expect(() => register([['reasoning', 'Empty', 'trigger', 'avoid', 'input', 'one|two', 'check']])).toThrow(
    /Invalid principle/,
  )
  expect(() =>
    register([['reasoning', 'No trigger', '', 'avoid', 'input', 'step one|step two|step three', 'check']]),
  ).toThrow()
})

for (const p of principles) {
  test(p.id + ' matches an authored task signal', () => {
    const text = p.applicability.triggerConditions[0]
    expect(selected(text, { domain: p.category, limit: 6 })).toContain(p.id)
  })
  test(p.id + ' respects its exclusion even when explicitly named', () => {
    const text = 'Apply ' + p.name + ' to ' + p.applicability.exclusionConditions[0]
    expect(selected(text, { risk: 'high', relevance: { [p.id]: 1 }, preferred: [p.id] })).not.toContain(p.id)
  })
}

const assignments: [string, string[]][] = [
  [
    'Evaluate a business idea',
    ['customer-discovery', 'inversion', 'willingness-to-pay-testing', 'unit-economics'],
  ],
  [
    'Improve profitability',
    ['contribution-margin', 'pareto-principle', 'bottleneck-identification', 'pricing-elasticity'],
  ],
  [
    'Launch a marketplace',
    ['marketplace-cold-start', 'network-effects', 'marketplace-liquidity', 'disintermediation-risk'],
  ],
  [
    'Build a website',
    ['positioning', 'messaging-hierarchies', 'marketing-customer-journey-mapping', 'conversion-optimization'],
  ],
  ['Reduce customer churn', ['cohort-analysis', 'root-cause-analysis', 'customer-interviews']],
  ['Decide whether to hire', ['capacity-planning', 'marginal-analysis', 'opportunity-cost']],
  ['Develop a mobile application', ['user-interviews', 'minimum-viable-products', 'technical-feasibility']],
  ['Improve a sales pipeline', ['lead-qualification', 'pipeline-management', 'bottleneck-identification']],
  [
    'Create an advertising campaign',
    ['customer-awareness-stages', 'offer-design', 'audience-segmentation', 'campaign-experimentation'],
  ],
  ['We already invested so much, should we continue?', ['sunk-cost-fallacy']],
  ['Research only successful companies and ignore the others', ['survivorship-bias']],
  ['Our support queue is growing. Where are we stuck?', ['bottleneck-identification']],
  ['Should we add headcount in our warehouse?', ['capacity-planning']],
]
test.each(assignments)('%s', (text, expected) => {
  expect(selected(text)).toEqual(expect.arrayContaining(expected))
})
test.each([
  'Correct a typo in the marketplace launch strategy',
  'Change the button color',
  'Retrieve the existing file',
  'Calculate 7 * 23',
  'Hello',
  'Please help',
])('no irrelevant method for %s', (text) => {
  expect(
    select(text, {
      domain: 'business',
      role: 'CEO',
      context: 'Launching a marketplace. Budget and project risks.',
    }),
  ).toEqual([])
})
test('a high-exposure decision gets actionable inversion steps and validation', () => {
  const pick = select('Review the critical architecture before deployment', { risk: 'high' })[0]
  expect(pick.id).toBe('inversion')
  expect(pick.procedure.length).toBeGreaterThanOrEqual(10)
  expect(pick.checks.join(' ')).toMatch(/change in the plan/)
})
test('respects explicit limits, scarce evidence and previously settled scope', () => {
  expect(select('Launch a marketplace', { limit: 0 })).toEqual([])
  expect(selected('Launch a marketplace', { tokenBudget: 10 })).toEqual([])
  expect(select('Estimate gross margin without data').find((p) => p.id === 'gross-margin')?.kind).toBe(
    'conditional',
  )
  expect(selected('Build a mobile app', { context: 'I have already decided on the full release' })).not.toContain(
    'minimum-viable-products',
  )
  expect(selected('Launch a marketplace', { disabled: ['marketplace-cold-start'] })).not.toContain(
    'marketplace-cold-start',
  )
  const list = select('Launch a marketplace', { limit: 2 })
  expect(list.filter((p) => p.kind !== 'excluded')).toHaveLength(2)
  expect(list.filter((p) => p.kind === 'excluded').length).toBeLessThanOrEqual(2)
})
test('drops competing scoring methods and overlapping journeys', () => {
  const scores = selected('Compare RICE prioritization and ICE prioritization')
  expect(scores.filter((id) => id.endsWith('-prioritization'))).toHaveLength(1)
  const maps = selected('Build a website with a customer journey mapping and journey mapping plan')
  expect(maps.filter((id) => id.includes('journey-mapping'))).toHaveLength(1)
})
test('metadata and bounded hints can rerank related methods without copying private context', () => {
  const text = 'Compare Retention for this quarter'
  const a = select(text, {
    role: 'Product manager',
    domain: 'software',
    context: 'SECRET_TOKEN product retention',
  })
  const b = select(text, { role: 'Financial controller', domain: 'finance', context: 'contracted revenue' })
  expect(a[0]?.id).toBe('product-retention')
  expect(b[0]?.id).toBe('financial-retention')
  expect(JSON.stringify(a)).not.toContain('SECRET_TOKEN')
  expect(
    selected('Do not use inversion for this launch strategy', {
      semantic: { inversion: 1 },
      preferred: ['inversion'],
    }),
  ).not.toContain('inversion')
  expect(selected('Build a website', { relevance: { 'messaging-hierarchies': 1 } })[0]).toBe(
    'messaging-hierarchies',
  )
})

test('pricing and rising costs call for different types of evidence', () => {
  const price = selected('Should we lower our monthly subscription from $99 to $69?', {
    domain: 'finance',
    risk: 'high',
  })
  expect(price).toEqual(
    expect.arrayContaining(['pricing-elasticity', 'contribution-margin', 'break-even-analysis']),
  )
  const cost = selected('Revenue is growing but we are making less money. Figure out why.', {
    domain: 'finance',
    risk: 'high',
  })
  expect(cost).toEqual(expect.arrayContaining(['gross-margin', 'contribution-margin', 'operating-margin']))
  const runway = select('Estimate runway', { domain: 'finance', role: 'CFO' })[0]
  expect(runway.checks.join(' ')).toMatch(/burn rate/i)
})
test('a company website is not a request to start a company', () => {
  const ids = selected('Build a website for my business', {
    domain: 'design',
    role: 'Founder',
    stage: 'discovery',
  })
  expect(ids).toContain('positioning')
  expect(ids).not.toContain('customer-discovery')
})
test('observed stage defers premature expansion without overruling a direct request', () => {
  const text = 'Explore adjacent markets'
  expect(select(text, { stage: 'discovery' })[0].kind).toBe('conditional')
  expect(select(text, { stage: 'growth' })[0].kind).toBe('primary')
  expect(select('Explain horizontal expansion', { stage: 'discovery' })[0].kind).toBe('primary')
})
test('external matches cannot override policy or populate instructions', () => {
  const q = { semantic: { inversion: 1, 'confirmation-bias': 1 }, disabled: ['inversion'] }
  const value = select('Consider alternatives', q)
  expect(value.map((p) => [p.id, p.kind])).toEqual([['inversion', 'excluded']])
  expect(value[0].procedure).toEqual([])
  expect(select('Consider alternatives', { semantic: { inversion: NaN } })).toEqual([])
  expect(selected('Confirm my order')).toEqual([])
})
test('measured performance scenarios fit one bounded response', () => {
  const raw = 'Prioritize the causes of backlog and low throughput. ' + 'Repeated evidence '.repeat(2000)
  const output = select(raw, { limit: 2, tokenBudget: 450 })
  expect(output.length).toBeLessThanOrEqual(4)
  expect(output.filter((p) => p.kind === 'primary')).toHaveLength(1)
  expect(JSON.stringify(output)).not.toContain('Repeated evidence')
})
