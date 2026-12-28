import { describe, expect, it } from 'vitest'
import { assessUsefulness, type UsefulnessInput } from './index'
import { runComparison } from './benchmark'
import { holdout } from './holdout'
import { comparisons } from './pairs'

function assess(output: string, opts: Partial<UsefulnessInput> = {}) {
  return assessUsefulness({
    text: 'How should we test the new lunch service?',
    output,
    depth: 3,
    domain: 'business',
    business: true,
    sources: [],
    ...opts,
  })
}

describe('scenario J · anti-generic review', () => {
  for (const [suite, pairs] of [
    ['development', comparisons],
    ['independent author, replay', holdout],
  ] as const) {
    const { rows, ...score } = runComparison(pairs)
    it(suite + ' distinguishes the labelled pairs', () => {
      console.info(suite, score)
      expect(score.falseAlarms).toEqual([])
      expect(score.missed).toEqual([])
    })
    it.each(rows)(suite + ' $id · $rationale', ({ usefulFlags, weakFlags }) => {
      expect(usefulFlags).toEqual([])
      expect(weakFlags.length).toBeGreaterThan(0)
    })
  }
  it.each([
    'Target 8 paid reservations. Count deposits on Friday.',
    'If we converted 15 leads, we would cover the cook’s wages.',
    'Survey 30 customers. Stop unless 12 place a paid order.',
    'We expect 100 customers by July.',
    'Hypothesis: 40% of customers prefer hot meals.',
    'We have no evidence that 35% of our visitors prefer soup.',
  ])('does not convert a target or caveat into an observed result · %s', (output) => {
    expect(assess(output).issues).toEqual([])
  })
  it('checks claims separately from adjacent targets', () => {
    const answer = assess('Aim for 12 orders. Customers bought 24 orders last month.')
    expect(answer.checks).toContainEqual(expect.objectContaining({ name: 'Specificity', status: 'flag' }))
    expect(answer.passed).not.toContain('Evidence')
  })
  it('checks rounded rates without treating a shared number as proof of meaning', () => {
    const answer = assess('Adoption was 67%.', { context: '4 of 6 outlets adopted the package.' })
    expect(answer.passed).toContain('Specificity')
    expect(answer.issues).toEqual([])
  })
  it('accepts a local reference but does not certify its contents', () => {
    const output = 'Revenue increased 5% [receipt].'
    expect(assess(output).issues).toHaveLength(1)
    const linked = assess(output, { sources: ['[receipt]'] })
    expect(linked.issues).toEqual([])
    expect(linked.passed).not.toContain('Evidence')
  })
  it('distinguishes a conditional instruction from an invented approval', () => {
    const context = 'The license is awaiting approval.'
    expect(assess('Wait until the permit is approved.', { context }).issues).toEqual([])
    expect(assess('The permit is approved.', { context }).issues).toHaveLength(1)
  })
  it('respects decisions and requests for options', () => {
    for (const overrides of [{ decided: true }, { text: 'Brainstorm possible choices without recommending one.' }])
      expect(
        assess('Both options have advantages.', {
          text: 'Should we choose a lunch subscription?',
          ...overrides,
        }).checks.find((c) => c.name === 'Professional judgment')?.status,
      ).toBe('skip')
  })
  it('does not require a document for instructions or verify rendering from a receipt', () => {
    const output = 'I created a workbook.'
    const text = 'Create a workbook for the menu.'
    expect(assess(output, { text }).issues.length).toBeGreaterThan(0)
    expect(
      assess('Use one tab per menu.', { text: 'How do I create a workbook?', delivered: false }).issues,
    ).toEqual([])
    expect(assess(output, { text, delivered: true }).passed).toContain('Deliverable')
  })
  it.each([
    { text: 'Fix a typo in the memo.' },
    { depth: 1 },
    { output: '```ts\nconst x = "We sold 87 meals."\n```' },
  ])('exempts narrow tasks and fenced code', (opts) => {
    expect(assess('We sold 87 meals.', opts).checks.every((c) => c.status === 'skip')).toBe(true)
  })
  it('does not echo private company text in the report', () => {
    const marker = 'PRIVATE_USEFULNESS_TEST'
    const result = assess('Our customer PrivateName bought 48 meals.', { context: marker })
    expect(result.issues.length).toBeGreaterThan(0)
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE_USEFULNESS_TEST|PrivateName|48 meals/)
  })
})
it('requires a responsible role only when requested and left open', () => {
  const text = 'Who should call the wholesale buyer?'
  expect(
    assess('Someone should call the wholesale buyer.', { text }).checks.find((c) => c.name === 'Actionability')
      ?.status,
  ).toBe('flag')
  expect(assess('The account manager should call the wholesale buyer.', { text }).issues).toEqual([])
})
it('recognizes an extended promotional preamble without banning words in a useful recommendation', () => {
  const text = 'Should we keep the industry-leading claim?'
  const output = 'Remove the industry-leading claim until buyer survey data supports it.'
  expect(assess(output, { text }).issues).toEqual([])
  const introduction =
    'Absolutely! Your industry-leading brand knows how to thrive. ' +
    'Our thinking about positioning has changed over time and continues to evolve in response to many competing demands across the business as a whole. ' +
    'This means our collaborative approach places a premium on our ability to work together on issues of importance to everyone across the entire organization and our immediate ecosystem. Looking ahead we are excited about the possibilities for meaningful collaboration over time. '
  expect(
    assess(introduction + 'I recommend removing it.', { text }).checks.find((c) => c.name === 'Communication')
      ?.status,
  ).toBe('flag')
})
