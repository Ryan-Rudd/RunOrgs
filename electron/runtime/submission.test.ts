import { expect, it } from 'vitest'
import { submissionIssues } from './submission'
it('flags concrete outreach instructions in internal-only reports', () => {
  const text = 'No purchases, customer contact, private data or publishing.'
  for (const result of [
    'Day 1: Send synthetic call script to 3 offices (via email).',
    '- Contact potential customers.',
    'Email 3 prospects.',
  ]) {
    expect(submissionIssues({ text, result })).toHaveLength(1)
  }
  expect(submissionIssues({ text, result: 'Prepare a draft. Do not contact customers.' })).toEqual([])
  expect(submissionIssues({ text: 'List next steps', result: 'Call 3 prospects.' })).toEqual([])
})
