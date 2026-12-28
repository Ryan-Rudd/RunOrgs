import { expect, it } from 'vitest'
import type { Task } from '../../model'
import { investigate, previousMonth } from './performance'
import { exampleJournal } from './fixture'
const day = Date.UTC(2026, 0, 10)
const jobs: Task[] = [
  {
    title: 'Review source',
    id: '1',
    employeeId: 'sam',
    at: day,
    status: 'Needs review',
    data: { live: true, runtimeStatus: 'completed', updated: day + 900, deadline: day + 300, needsReview: true },
  },
  {
    title: 'Finding',
    id: '2',
    employeeId: 'sam',
    at: day,
    status: 'Blocked',
    data: { live: true, runtimeStatus: 'failed', error: 'No authority' },
  },
  {
    title: 'Check sources',
    id: '3',
    employeeId: 'sam',
    at: day,
    status: 'Blocked',
    data: { live: true, runtimeStatus: 'failed', error: 'No authority' },
  },
  {
    title: 'Other',
    id: '4',
    employeeId: 'other',
    at: day,
    status: 'Complete',
    data: { live: true, runtimeStatus: 'completed' },
  },
  { title: 'Rehearsal', id: '5', employeeId: 'sam', at: day, status: 'Complete' },
]
const fee = {
  organizationId: 'test',
  employeeId: 'sam',
  taskId: '1',
  attemptId: 'dispatch',
  measurement: 'confirmed' as const,
  amountCents: 70,
  boundCents: 100,
  occurredAt: day,
  provider: 'Fixture',
  sourceReference: 'invoice 12',
}
it('matches same-scope costs, deadlines and linked evidence without double counting an attempt or treating a review as accepted', () => {
  const observed = { ...exampleJournal()[2], employeeId: 'sam', organizationId: 'test', assignmentId: '1' }
  const profile = investigate(
    'test',
    jobs,
    'sam',
    '2026-01',
    [observed, { ...observed, employeeId: 'other' }],
    [
      fee,
      fee,
      { ...fee, attemptId: 'bad', organizationId: 'b' },
      { ...fee, attemptId: 'external', employeeId: 'other' },
      { ...fee, attemptId: 'estimate', measurement: 'estimated', amountCents: 20 },
      { ...fee, attemptId: 'unpriced', taskId: '2', measurement: 'unknown', amountCents: null },
    ],
  )
  expect(profile.cost).toEqual({ confirmed: 70, estimated: 20, reserved: 0, unknown: 1, dispatches: 3 })
  expect(profile.completion).toBe('33.3%')
  expect(profile.repeated).toEqual([['No authority', 2]])
  expect(profile.review).toHaveLength(1)
  expect(profile.review[0].records).toEqual([observed])
  expect(profile.onTimeRate).toBe('0.0%')
  expect(previousMonth('2026-01')).toBe('2025-12')
  expect(investigate('test', jobs, 'sam', '2025-12', [], []).completion).toBe('—')
})
