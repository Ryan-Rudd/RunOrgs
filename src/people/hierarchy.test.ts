import { describe, expect, it } from 'vitest'
import { canReportTo, reportingTree } from './hierarchy'

const people = [
  { id: 'ceo' },
  { id: 'manager', managerId: 'ceo' },
  { id: 'worker', managerId: 'manager' },
  { id: 'archived', managerId: 'ceo', archived: true },
]

describe('reporting relationships', () => {
  it('allows assignment to an ancestor and to the owner', () => {
    expect(canReportTo(people, 'worker', 'ceo')).toBe(true)
    expect(canReportTo(people, 'worker', '')).toBe(true)
  })
  it('rejects self-reporting, indirect cycles, and unavailable employees', () => {
    for (const id of ['ceo', 'worker', 'manager', 'archived', 'missing']) {
      expect(canReportTo(people, 'ceo', id)).toBe(false)
    }
    expect(canReportTo(people, 'worker', 'archived')).toBe(false)
  })
  it('omits archived people and retains orphaned reports', () => {
    const tree = reportingTree(people.filter((p) => p.id !== 'manager'))
    expect(tree.get('')?.map((p) => p.id)).toEqual(['ceo', 'worker'])
    expect(tree.get('ceo')).toBeUndefined()
  })
  it('terminates safely on a preexisting loop', () => {
    const loop = [
      { id: 'a', managerId: 'b' },
      { id: 'b', managerId: 'a' },
    ]
    expect(canReportTo(loop, 'c', 'a')).toBe(false)
    expect(reportingTree(loop).get('')).toHaveLength(2)
  })
})
