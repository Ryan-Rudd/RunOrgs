import { enablePatches, freeze, produceWithPatches } from 'immer'
import { expect, test } from 'vitest'
import { newOrg, type Workspace } from '../model'
import { initialize, tick } from '.'

enablePatches()

test('simulation scales to 500 assignments without rewriting 50,000 unrelated messages', () => {
  const now = Date.now()
  const owner = { name: 'Performance test' }
  const orgs = Array.from({ length: 10 }, (_, i) => {
    const org = newOrg('Company ' + i)
    org.employees = Array.from({ length: 10 }, (_, j) => ({
      id: i + '-employee-' + j,
      name: 'Employee ' + j,
      role: 'Research Analyst',
      status: 'Working',
    }))
    initialize(org, owner)
    org.conversations = Array.from({ length: 100 }, (_, j) => {
      const employee = org.employees[j % 10]
      return {
        id: i + '-chat-' + j,
        members: [employee.id],
        messages: Array.from({ length: 50 }, (_, k) => ({
          id: [i, j, k].join('-'),
          sender: k % 2 === 0 ? 'owner' : employee.id,
          at: now - k * 60_000,
          text: 'Compare the pilot shortlist against employee counts and prepare a brief summary of your findings for tomorrow’s weekly check-in.',
        })),
      }
    })
    org.chatId = org.conversations[0].id
    org.tasks = Array.from({ length: 50 }, (_, j) => ({
      id: i + '-task-' + j,
      employeeId: org.employees[j % 10].id,
      conversationId: org.conversations[j].id,
      title: 'Prepare report ' + j,
      status: 'Working',
      progress: 0,
      total: 3,
      data: { workflow: 'report', nextAt: now },
    }))
    return org
  })
  const start: Workspace = {
    orgs,
    active: orgs[0].id,
    tabs: orgs.map((o) => o.id),
    prefs: {},
    ready: true,
    environment: {},
    providers: [],
    owner,
  }
  let w: Workspace = freeze(start, true)
  const samples: number[] = []
  // One step per employee each tick, five tasks per employee. Measure active batches and the idle case.
  for (let i = 0; i < 16; i++) {
    const before = performance.now()
    const [next, patches] = produceWithPatches(w, (draft) => tick(draft, now + 5000 * i))
    samples.push(Math.round((performance.now() - before) * 10) / 10)
    expect(patches.some((p) => p.path.includes('messages') && p.op !== 'add')).toBe(false)
    if (i === 15) expect(patches).toHaveLength(0)
    w = next
  }
  expect(w.orgs.flatMap((o) => o.tasks).filter((t) => t.status === 'Complete')).toHaveLength(500)
  expect(w.orgs.flatMap((o) => o.conversations).flatMap((c) => c.messages)).toHaveLength(50500)
  console.info('Immer simulation ticks, ms (15 working, 1 idle)', samples)
})
