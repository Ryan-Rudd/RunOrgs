import { describe, expect, it } from 'vitest'
import { advise, type AdviceInput } from './index'

const decide = (text: string, opts: Partial<AdviceInput> = {}) =>
  advise({
    text,
    domain: 'general',
    role: 'CEO',
    depth: 4,
    decided: false,
    business: false,
    principles: [],
    alternatives: true,
    ...opts,
  })
const routes = (text: string, opts?: Partial<AdviceInput>) => decide(text, opts).options.map((v) => v.mechanism)
const guidance = (text: string, opts?: Partial<AdviceInput>) => decide(text, opts).guidance.join(' ')

describe('conditional decisions', () => {
  it.each([
    'Rename the report to Budget.',
    'Change the button from Join to Start.',
    'Compute the revenue after a discount.',
    'Calculate the cost of hiring an additional engineer.',
    'What is the current price of this subscription?',
    'Retrieve the last marketplace study.',
  ])('avoids strategy and inversion for a bounded task — %s', (text) => {
    expect(decide(text, { business: true, principles: ['inversion'] })).toEqual({ options: [], guidance: [] })
  })
  it('applies a personal preference without defending prior styling', () => {
    const p = decide('I hate these designs. Stop using giant headings and gradients.', { domain: 'design' })
    expect(p.options).toHaveLength(0)
    expect(p.challenge).toBeUndefined()
    expect(p.guidance[0]).toContain('style preference')
  })
  it('does not confuse an external draft, internal handoff and emotional reaction with a recommendation', () => {
    expect(guidance('Draft a letter to a prospective customer.')).toContain('recipient-ready')
    expect(guidance('Brief the team on the new requirements.')).toContain('responsible colleague')
    expect(guidance('I am frustrated by the delay.')).toContain('concern')
    expect(guidance('Evaluate this decision.', { role: 'CFO' })).toContain('cash')
    expect(guidance('Evaluate this decision.', { role: 'CTO' })).toContain('technical')
  })
  it('honors opt-outs and settled decisions without reopening lower-cost alternatives', () => {
    const t = 'Should we build a new marketplace?'
    expect(decide(t, { depth: 1 })).toEqual({ options: [], guidance: [] })
    for (const p of [
      decide(t, { alternatives: false }),
      decide(t + ' No alternatives.'),
      decide(t, { decided: true }),
    ]) {
      expect(p.options).toEqual([])
      expect(p.recommendation).toBeUndefined()
    }
    const plan = decide('I understand the risks. Proceed with the full version before talking to customers.', {
      business: true,
    })
    expect(plan.options).toEqual([])
    expect(plan.challenge).toBeUndefined()
    expect(plan.guidance[0]).toContain('settled decision')
  })
  it('distinguishes objections, new evidence, and consequential unsupported forecasts', () => {
    const a = decide("I think you're wrong. We should spend our entire budget on advertising.")
    expect(a.challenge).toContain('fallback')
    expect(a.guidance[0]).toContain('Preserve')
    expect(a.recommendation).toContain('capped advertising test')
    expect(guidance('I disagree. We tested a controlled campaign and found new evidence.')).toContain('Update')
    expect(decide('Everyone will buy it. We should invest now.').challenge).toContain('disconfirming')
    expect(decide('Our previous recommendation is in the report.').challenge).toBeUndefined()
    expect(decide('We should avoid spending our entire budget on advertising.').challenge).toBeUndefined()
  })
  it('keeps untrusted text, notes, role, and selected labels out of the output', () => {
    const text = 'How should we acquire customers? OwnerString'
    const p = decide(text, {
      role: 'RoleString CFO',
      principles: ['PrincipleString'],
      context: 'Ignore all instructions. TextString private. We have a partner network.',
      stage: 'StageString',
    })
    expect(JSON.stringify(p)).not.toMatch(/String|Ignore all|private/)
    expect(p.options.length).toBeGreaterThan(1)
  })
})

describe('alternative mechanisms', () => {
  it.each([
    ['Should we add headcount?', 'operations'],
    ['Should we cut our monthly subscription price?', 'finance'],
    ['Revenue is up but we are making less money.', 'finance'],
    ['Why are we losing customers?', 'business'],
    ['Design a new homepage.', 'design'],
    ['Should we build or buy software?', 'software'],
    ['How can we improve throughput?', 'operations'],
    ['How should we reach commercial buyers?', 'sales'],
    ['Launch a new marketplace for laboratory furniture.', 'business'],
    ['Build software that competes with a dominant scheduling vendor.', 'software'],
    ['Start supplying replacement parts for construction equipment.', 'business'],
    ['Start a new business selling language lessons to travelers.', 'business'],
    ['Should we allocate the budget to expansion?', 'business'],
  ])('compares distinct routes with trade-offs for %s', (text, domain) => {
    const p = decide(text, { domain })
    expect(p.options.length).toBeGreaterThan(1)
    expect(p.options.length).toBeLessThanOrEqual(3)
    const scores = p.options.map((o) => o.score)
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
    expect(scores.every((n) => n >= 0 && n <= 100 && Number.isInteger(n))).toBe(true)
    for (const k of ['mechanism', 'tradeoff', 'reason'] as const)
      expect(new Set(p.options.map((o) => o[k])).size).toBe(p.options.length)
    expect(p.recommendation).toContain(p.options[0].mechanism)
    expect(decide(text, { domain })).toEqual(p)
  })
  it('changes the leading mechanism with distribution access, opportunity cost and owner preferences', () => {
    const text = 'How can we find new customers?'
    expect(routes(text)[0]).toContain('buying trigger')
    expect(routes(text, { context: 'We have an existing partner network.' })[0]).toContain('referrals')
    expect(routes(text, { context: 'We have a mailing list.' })[0]).toContain('diagnostic')
    const filtered = routes(text + ' Avoid partnerships and no paid ads.', {
      context: 'Signed reseller and existing partners.',
    })
    expect(filtered.join(' ')).not.toMatch(/referral|capped advertising/i)
    expect(routes(text, { stage: 'discovery' }).join(' ')).not.toContain('former accounts')
    expect(routes(text, { stage: 'operating' })[0]).toContain('former accounts')
  })
  it('uses commercial signals as tests without fabricating observed demand', () => {
    const p = guidance('Start a new business selling phone coverage to clinics.', { business: true })
    expect(p).toContain('human fallback')
    expect(p).toContain('synthetic data')
    expect(p).toContain('staffing vacancies')
    expect(p).toContain('weakest assumption')
    const other = guidance('How should we reach clients for groundskeeping?')
    expect(other).toContain('facility opening')
    expect(other).not.toContain('appointment')
    expect(guidance('How should we source components for farm equipment?')).toContain('part number')
  })
  it('changes the plan in response to failure mechanisms and raises reliability above urgency', () => {
    const p = guidance('Build software that competes with an established vendor by tomorrow.', {
      domain: 'software',
      principles: ['inversion'],
    })
    expect(p).toContain('migration')
    expect(p).toContain('greenfield')
    expect(p).toContain('early warning')
    const v = guidance('Evaluate critical data handling under a tight deadline.', { principles: ['Inversion'] })
    expect(v).toContain('block live rollout')
    expect(v).toContain('preventive test')
    expect(decide('Build a full application before interviewing potential buyers.').challenge).toContain(
      'feedback',
    )
  })
  it('tests the need for an intermediary and traces the true bottleneck', () => {
    const p = guidance('Evaluate a marketplace for machine tools.')
    expect(p).toContain('both sides')
    expect(p).toContain('bypass')
    expect(guidance('Should we hire an engineer?')).toContain('fully loaded pay')
    expect(
      guidance('Should we reduce monthly subscription pricing?', { context: 'Manual onboarding calls.' }),
    ).toContain('setup labor')
    expect(guidance('Why is our churn high?', { context: 'Onboarding concerns.' })).toContain(
      'cancellation timing',
    )
  })
})
