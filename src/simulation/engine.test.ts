import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { produce } from 'immer'
import { validate } from '../../electron/validate'
import { decide } from '../operations/decision'
import { invalidateApprovals, sheetDrafts } from '../operations/policy'
import { newOrg, type Workspace } from '../model'
import { assign, demo, initialize, progressLabel, send, tick } from '.'

const now = Date.UTC(2026, 11, 27, 17)
const step = (w: Workspace, n = 1) => {
  for (let i = 0; i < n; i++) {
    vi.advanceTimersByTime(5000)
    tick(w)
  }
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(() => vi.useRealTimers())

describe('Workspace seed', () => {
  it('round trips through workspace validation, stays deterministic, and separates fresh instances', () => {
    const w = demo(now)
    expect(validate(w)).toEqual(demo(now))
    expect(w.tabs).toEqual(['stride', 'games', 'statkin', 'srdreams'])
    expect(w.orgs.map((o) => o.name)).toEqual(['StrideACI', 'Uncle Liability Games', 'Statkin', 'SRDreams'])
    for (const o of w.orgs) {
      expect(o.approvals.length).toBeGreaterThan(0)
      expect(o.computers.every((c) => o.files.some((f) => f.id === c.fileId))).toBe(true)
      expect(o.tasks.every((t) => o.employees.some((e) => e.id === t.employeeId))).toBe(true)
    }
    w.orgs[1].files.find((f) => f.sheets)!.sheets!.Scenarios[1][0] = 'Edited'
    expect(demo(now).orgs[1].files.find((f) => f.sheets)!.sheets!.Scenarios[1][0]).not.toBe('Edited')
  })
  it('links all three delegated tasks, the pilot book and review drafts to shared records', () => {
    const w = demo()
    const o = w.orgs[0]
    expect(o.employees).toHaveLength(12)
    expect(o.employees.filter((e) => e.status === 'Working')).toHaveLength(8)
    expect(o.approvals.filter((a) => a.status === 'Pending')).toHaveLength(3)
    const messages = o.conversations.find((c) => c.id === o.chatId)!.messages
    expect(messages[1].tasks!.map((id) => progressLabel(o.tasks.find((t) => t.id === id)!))).toEqual([
      '18 of 25',
      '11 drafts',
      'Complete',
    ])
    const pc = o.computers.find((c) => c.id === o.computerId)!
    expect(pc.name).toBe('Research-01')
    expect(pc.fileId).toBe(messages.at(-1)!.files![0])
    const book = o.files.find((f) => f.id === pc.fileId)!
    expect(book.sheets!.Prospects.length).toBe(19)
    expect(book.sheets!.Prospects.filter((row) => row[4] === 'High')).toHaveLength(6)
    expect(sheetDrafts(o, o.approvals[0])).toEqual(o.approvals[0].drafts)
    expect(
      produce(w, (x) => {
        tick(x, now + 60000)
      }),
    ).toBe(w)
  })
  it('does not introduce demo resources or fictional history into an owner-created organization', () => {
    const o = newOrg('Custom')
    o.employees.push({ id: 'one', role: 'CEO', name: 'Avery King', status: 'Idle', profile: { computer: 'None' } })
    initialize(o, { name: 'Mira Rivers' })
    expect(o.computers).toHaveLength(0)
    expect(o.conversations).toHaveLength(1)
    expect(o.conversations[0].messages).toHaveLength(1)
    expect(o.conversations[0].messages[0].text).toContain('Hi Mira')
    expect(JSON.stringify(o)).not.toMatch(/Simon|StrideACI|prospects\.xlsx/)
    expect(o.approvals).toHaveLength(0)
  })
})

describe('Local scheduler and commands', () => {
  it('honors organization pause, individual pause, owner control, and task pause while preserving owner edits', () => {
    const w = demo()
    const o = w.orgs[0]
    const sheet = o.files.find((f) => f.sheets)!.sheets!.Prospects
    const task = o.tasks.find((t) => t.data?.workflow === 'pilot')!
    const pc = o.computers.find((c) => c.id === o.computerId)!
    o.paused = true
    tick(w, now + 120000)
    o.paused = false
    pc.controlled = true
    sheet[1][0] = 'Manual entry'
    tick(w, now + 130000)
    pc.controlled = false
    send(o, o.chatId!, 'Pause the research team.')
    tick(w, now + 140000)
    send(o, o.chatId!, 'Resume the research team.')
    task.status = 'Paused'
    tick(w, now + 150000)
    expect(task.progress).toBe(18)
    task.status = 'Working'
    tick(w, now + 160000)
    expect(task.progress).toBe(19)
    expect(sheet).toHaveLength(20)
    expect(sheet[1][0]).toBe('Manual entry')
    expect(sheet[19][0]).toBe('Windward Marine Services')
  })
  it('delegates to research and progressively appends ten rows without affecting any other company', () => {
    const w = demo()
    const o = w.orgs[0]
    const others = structuredClone(w.orgs.slice(1))
    send(o, o.chatId!, 'Find 10 potential customers.')
    const task = o.tasks[0]
    expect(task.employeeId).toBe('stride-james')
    expect(task.by).toBe('stride-eleanor')
    step(w)
    const sheet = o.files.find((f) => f.id === task.files![0])!.sheets!.Prospects
    expect(sheet).toHaveLength(3)
    step(w, 4)
    expect(sheet).toHaveLength(11)
    expect(task.status).toBe('Complete')
    expect(o.conversations[0].messages.at(-1)?.files).toEqual(task.files)
    expect(w.orgs.slice(1)).toEqual(others)
    expect(() => validate(w)).not.toThrow()
  })
  it.each([
    ['Prepare a weekly report.', 'Weekly report.md'],
    ['Create a project plan.', 'Project plan.md'],
    ['Have Marcus review our operating expenses.', 'Review operating expenses.md'],
    ['Create a spreadsheet.', 'Create a spreadsheet.xlsx'],
  ])('saves and links the result of %s', (prompt, name) => {
    const w = demo(),
      o = w.orgs[0]
    send(o, o.chatId!, prompt)
    const t = o.tasks[0]
    if (prompt.includes('Marcus')) expect(t.employeeId).toBe('stride-marcus')
    step(w, 3)
    expect(t.status).toBe('Complete')
    expect(o.files.find((f) => f.id === t.files![0])?.name).toBe(name)
    expect(o.conversations[0].messages.at(-1)?.files).toEqual(t.files)
  })
  it('tracks recurring briefing cadence, without duplicating work on restart', () => {
    const w = demo(),
      o = w.orgs[0]
    send(o, o.chatId!, 'Schedule a daily briefing.')
    step(w, 3)
    expect(o.tasks[0].status).toBe('Queued')
    const restored = validate(JSON.parse(JSON.stringify(w)))
    const org = restored.orgs[0]
    step(restored)
    expect(org.tasks[0].progress).toBe(0)
    vi.advanceTimersByTime(86400000)
    step(restored, 3)
    expect(org.files.filter((f) => f.name.includes('Daily briefing'))).toHaveLength(2)
  })
  it('shows another computer and returns an up-to-date team summary without switching chat', () => {
    const o = demo().orgs[0],
      id = o.chatId!
    o.panel = false
    o.computerId = undefined
    send(o, id, "Show me James's computer.")
    expect(o.panel).toBe(true)
    expect(o.computers.find((c) => c.id === o.computerId)?.employeeId).toBe('stride-james')
    send(o, id, 'Summarize what everyone is doing.')
    const summary = o.conversations[0].messages.at(-1)!.text
    expect(o.employees.every((e) => summary.includes(e.name))).toBe(true)
    expect(o.chatId).toBe(id)
  })
  it('rejects invalid assignments and hard stops when delegation is disabled', () => {
    const w = demo(),
      o = w.orgs[0]
    expect(() => assign(o, 'not-here', 'Test')).toThrow()
    o.employees[0].permissions = { delegate: false }
    const length = o.tasks.length
    send(o, o.chatId!, 'Ask Sofia to draft an email.')
    expect(o.tasks).toHaveLength(length)
    expect(o.conversations[0].messages.at(-1)!.text).toContain('can’t delegate')
  })
  it('requests a fresh review for a drafted email and reflects an owner decision in the task and thread', () => {
    const w = demo(),
      o = w.orgs[0]
    send(o, o.chatId!, 'Ask Sofia to draft an email.')
    step(w, 3)
    const request = o.approvals[0],
      t = o.tasks[0]
    expect(request.employeeId).toBe('stride-sofia')
    expect(request.taskId).toBe(t.id)
    expect(t.status).toBe('Waiting for approval')
    expect(decide(w, o.id, structuredClone(request), 'Declined', [], 'Try a different tone')).toBeUndefined()
    expect(t.status).toBe('Blocked')
    expect(o.conversations[0].messages.at(-1)!.text).toContain('Try a different tone')
  })
  it('does not permit a changed draft to reuse an old review, even after partial approval', () => {
    const w = demo(),
      o = w.orgs[0]
    expect(decide(w, o.id, structuredClone(o.approvals[0]), 'Approved', [0, 1], '')).toBeUndefined()
    const before = structuredClone(o)
    o.files.find((f) => f.sheets)!.sheets!['Outreach Drafts'][3][1] = 'Changed'
    invalidateApprovals(before, o)
    expect(o.approvals[1].status).toBe('Expired')
    expect(o.approvals[0].drafts?.[0].subject).toBe('Changed')
    expect(decide(w, o.id, before.approvals[0], 'Approved', [0], '')).toBeTruthy()
  })
  it('shares only reviewed text via an explicitly allowed relationship', () => {
    const w = demo(),
      o = w.orgs[0],
      target = w.orgs[3]
    const previous = structuredClone(target)
    const fileId = o.files.find((f) => f.sheets)!.id
    send(o, o.chatId!, '@SRDreams Can you review the website?', [fileId], w)
    expect(o.approvals[0].type).toBe('Cross-company')
    expect(target).toEqual(previous)
    expect(decide(w, o.id, structuredClone(o.approvals[0]), 'Approved', [], '')).toBeUndefined()
    const incoming = target.conversations.at(-1)!
    expect(incoming.messages[0].text).toContain('StrideACI')
    expect(incoming.messages[0].files).toBeUndefined()
    expect(target.files).toEqual(previous.files)
    o.relationships[0].revoked = true
    const n = o.approvals.length
    send(o, o.chatId!, '@SRDreams Try again', [], w)
    expect(o.approvals).toHaveLength(n)
    expect(incoming.messages).toHaveLength(1)
  })
})

it('replays a multi-part instruction with separate review, research and drafting assignments', () => {
  const w = demo(),
    o = w.orgs[0],
    thread = o.conversations[0]
  send(o, thread.id, thread.messages[0].text, [], w)
  const linked = thread.messages.at(-1)!.tasks!.map((id) => o.tasks.find((t) => t.id === id)!)
  expect(linked.map((t) => t.employeeId)).toEqual(['stride-james', 'stride-sofia', 'stride-marcus'])
  expect(linked[1].dependencies).toEqual([linked[0].id, linked[2].id])
  expect(linked[1].status).toBe('Queued')
  step(w, 5)
  const workbook = o.files.find((f) => f.id === linked[0].files?.[0])!
  expect(workbook.sheets!.Prospects).toHaveLength(26)
  const second = o.computers[0]
  second.controlled = true
  second.session = { sheetId: workbook.id }
  step(w)
  expect(linked[1].progress).toBe(0)
  second.controlled = false
  step(w, 3)
  expect(linked[1].status).toBe('Waiting for approval')
  expect(workbook.sheets!['Outreach Drafts']).toHaveLength(26)
  expect(o.approvals[0].drafts).toEqual(sheetDrafts(o, o.approvals[0]))
  expect(o.approvals[0].drafts).toHaveLength(25)
  expect(() => validate(w)).not.toThrow()
})

it('treats email addresses and longer company names as text rather than an automatic share request', () => {
  const w = demo(),
    o = w.orgs[0]
  send(o, o.chatId!, 'Write an email to owner@srdreams.example', [], w)
  send(o, o.chatId!, 'Please check @SRDreamsWest', [], w)
  expect(o.approvals.filter((a) => a.type === 'Cross-company')).toHaveLength(0)
})

it('commits a simulation workflow through the same immutable updates used by the store', () => {
  let w = demo()
  w = produce(w, (draft) => {
    send(draft.orgs[0], draft.orgs[0].chatId!, 'Find 5 customers and draft outreach.', [], draft)
  })
  for (let n = 0; n < 10; n++) {
    vi.advanceTimersByTime(5000)
    const old = w
    w = produce(w, (draft) => {
      tick(draft)
      invalidateApprovals(old.orgs[0], draft.orgs[0])
    })
    expect(() => validate(w)).not.toThrow()
  }
  expect(w.orgs[0].approvals[0].drafts).toHaveLength(5)
  expect(w.orgs[0].approvals).toHaveLength(4)
})

it('holds advisory delegation until authorized and requests a new decision when redirected', () => {
  const w = demo(),
    o = w.orgs[0]
  o.autonomy = 'Advisory'
  send(o, o.chatId!, 'Ask Sofia to draft an email.')
  const initial = o.approvals[0],
    task = o.tasks[0]
  expect(initial.type).toBe('Delegation')
  expect(initial.employeeId).toBe('stride-eleanor')
  expect(initial.data?.delegateId).toBe('stride-sofia')
  expect(task.status).toBe('Waiting for approval')
  step(w, 3)
  expect(task.progress).toBe(0)
  expect(decide(w, o.id, structuredClone(initial), 'Approved', [], '')).toBeUndefined()
  expect(task.status).toBe('Queued')
  step(w)
  expect(task.progress).toBe(1)
  task.instructions = 'Write an email about memberships'
  task.data!.originalInstructions = String(initial.data?.body)
  task.progress = 0
  task.status = 'Queued'
  step(w, 3)
  expect(task.progress).toBe(0)
  const next = o.approvals[0]
  expect(next.type).toBe('Delegation')
  expect(next.id).not.toBe(initial.id)
  expect(decide(w, o.id, structuredClone(next), 'Approved', [], '')).toBeUndefined()
  step(w, 3)
  const delivery = o.approvals[0]
  expect(delivery.type).toBe('External communication')
  expect(delivery.drafts![0].subject).toContain('memberships')
  expect(task.status).toBe('Waiting for approval')
  expect(decide(w, o.id, structuredClone(delivery), 'Approved', [0], '')).toBeUndefined()
  expect(task.status).toBe('Complete')
})

it('keeps direct instructions on the active task, preserving drafts, owner edits and previous approvals', () => {
  const w = demo(),
    o = w.orgs[0]
  const pc = o.computers.find((c) => c.id === o.computerId)!
  const thread = o.conversations.find((c) => c.members[0] === pc.employeeId)!
  const file = o.files.find((f) => f.id === pc.fileId)!
  const task = o.tasks.find((t) => t.data?.workflow === 'pilot')!
  const approvals = structuredClone(o.approvals)
  thread.draft = 'An unsent question'
  thread.attachments = [file.id]
  pc.controlled = true
  send(o, thread.id, 'Check for existing wearable technology initiatives too.')
  tick(w, now + 120000)
  expect(file.sheets?.Criteria).toBeUndefined()
  expect(thread.draft).toBe('An unsent question')
  expect(thread.attachments).toEqual([file.id])
  expect(task.instructions).toContain('wearable technology')
  pc.controlled = false
  tick(w, now + 125000)
  expect(file.sheets?.Criteria[1]).toEqual(['Owner', 'Check for existing wearable technology initiatives too.'])
  expect(task.progress).toBe(19)
  expect(o.approvals).toEqual(approvals)
})
