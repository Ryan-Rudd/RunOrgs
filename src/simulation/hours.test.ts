import { it, expect } from 'vitest'
import { demo, tick, assign } from './index'
import { onShift } from './hours'
it('respects local schedules across overnight shifts', () => {
  const workspace = demo(),
    o = workspace.orgs[0],
    e = o.employees[0]
  e.schedule = 'Custom schedule'
  e.profile = { days: ['Mon'], start: '21:00', end: '05:00', timezone: 'America/New_York' }
  expect(onShift(o, e, Date.parse('2026-01-06T01:59:00Z'))).toBe(false)
  expect(onShift(o, e, Date.parse('2026-01-06T02:00:00Z'))).toBe(true)
  expect(onShift(o, e, Date.parse('2026-01-06T09:59:00Z'))).toBe(true)
  expect(onShift(o, e, Date.parse('2026-01-06T10:00:00Z'))).toBe(false)
  const task = assign(o, e.id, 'Prepare a report')
  task.data!.nextAt = 0
  tick(workspace, Date.parse('2026-01-06T01:59:00Z'))
  expect(task.progress).toBe(0)
  tick(workspace, Date.parse('2026-01-06T02:00:00Z'))
  expect(task.progress).toBe(1)
})
