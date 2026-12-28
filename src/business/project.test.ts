import { it, expect } from 'vitest'
import { newOrg, type Item } from '../model'
import { advisory, ancestors, briefing, canLink, metric, graph, matches } from './project'
const items: Item[] = [
  { id: 'mission', name: 'Reliable support', data: { priority: 'High' } },
  { id: 'project', name: 'Return calls', parentId: 'mission', data: { requires: ['staff'] } },
  { id: 'staff', name: 'Hire staff' },
]
it('checks parent links and explicit requirements together, even on imported loops', () => {
  expect(canLink(items, 'mission', 'project')).toBe(false)
  expect(canLink(items, 'staff', 'project')).toBe(false)
  expect(canLink(items, 'project', 'mission')).toBe(true)
  const bad = [{ ...items[0], parentId: 'project' }, ...items.slice(1)]
  expect(ancestors(bad, bad[0]).size).toEqual(2)
  expect(canLink(bad, 'other', 'mission')).toBe(true)
})
it('never derives measured performance from task completion or an unsourced value', () => {
  const data = { metric: 'Wait time', baseline: 50, actual: 30, target: 10 }
  const sample = { ...items[1], data }
  expect(metric(sample)).toContain('No measurement')
  expect(metric({ ...sample, data: { ...data, source: 'Phone report' } })).toContain('50%')
  expect(metric({ ...sample, data: { ...data, source: 'Logs', actual: 0 } })).toContain('125%')
})
it('tracks one task ID in the objective graph and briefing without exposing vault records', () => {
  const o = newOrg()
  o.objectives = items
  o.tasks = [
    { id: 'a', employeeId: 'j', title: 'Callback', status: 'Needs review', data: { projectId: 'project' } },
  ]
  o.approvals = [
    { id: 'gate', employeeId: 'j', title: 'Publish', status: 'Pending', type: 'File', at: 1, taskId: 'a' },
  ]
  o.vault = [{ id: 'private', name: 'NeverVisible' }]
  const { rows, index } = graph(o)
  expect(index.get('project')?.links).toContain('a')
  expect(index.get('a')?.links).toContain('gate')
  expect(matches(rows, 'What tasks need review?').map((x) => x.id)).toEqual(['a'])
  expect(matches(rows, 'NeverVisible')).toHaveLength(0)
  expect(briefing(o, 1).map((t) => t.id)).toEqual(['gate', 'a'])
})
it('requires a full independent panel before synthesis and keeps the question intact', () => {
  const text = 'Change our price? ' + 'Evidence '.repeat(30)
  const [a, b, c] = advisory(text, ['a', 'b'], 'manager')
  expect([a.after, b.after]).toEqual([[], []])
  expect(c.after).toEqual([a.id, b.id])
  expect(c.title).toEqual('Board recommendation · Change our price?')
  expect(c.text).toContain(text)
})
