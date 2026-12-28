import { expect, it } from 'vitest'
import { compileAssignment } from '..'

it('keeps the decisive switching check in a bounded assignment', () => {
  const a = compileAssignment({
    text: 'I want to build software to compete with an incumbent freight platform.',
    role: 'CTO',
    budget: 600,
  })
  expect(a.judgment.options.length).toBe(3)
  expect(a.prompt).toContain('migration')
  expect(a.estimatedInputTokens).toBeLessThanOrEqual(a.budget)
})

it('allows alternative ranking to be disabled without silencing material risk', () => {
  const a = compileAssignment({
    text: 'I disagree. We should put our whole budget into advertising.',
    role: 'CEO',
    alternatives: false,
  })
  expect(a.judgment.options).toEqual([])
  expect(a.judgment.challenge).toContain('fallback')
  expect(a.prompt).toContain(a.judgment.challenge!)
})

it('does not emit alternative proposals for a chosen release scope', () => {
  const a = compileAssignment({
    text: 'I understand the risk but I want the full release. Proceed with implementation.',
    role: 'CEO',
  })
  expect(a.judgment.options).toEqual([])
  expect(a.judgment.challenge).toBeUndefined()
  expect(a.judgment.recommendation).toBeUndefined()
})
