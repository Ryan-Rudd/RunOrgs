import { expect, it } from 'vitest'
import { produce } from 'immer'
import { demo } from '../simulation/demo'
import { validate } from '../../electron/validate'
import type { Workspace } from '../model'
import { decide } from './decision'
import { effectivePolicy, invalidateApprovals, shareMessage } from './policy'
import { revoke, suspend } from './emergency'

function change(w: Workspace, fn: (w: Workspace) => void) {
  return produce(w, (next) => {
    fn(next)
    for (const org of next.orgs)
      invalidateApprovals(
        w.orgs.find((o) => o.id === org.id)!,
        org,
      )
  })
}

it('approves selected drafts atomically, retaining outstanding work and links to the correct sheet rows', () => {
  const w = demo()
  const a = w.orgs[0].approvals[0]
  const result = change(w, (next) => {
    expect(decide(next, w.active, a, 'Approved', [0, 3, 6], '')).toBeUndefined()
  })
  const org = validate(result).orgs[0]
  expect(org.approvals.find((item) => item.id === a.id)?.selected).toEqual([0, 3, 6])
  const rest = org.approvals[0]
  expect(rest.drafts).toHaveLength(8)
  expect(org.tasks.find((t) => t.id === a.taskId)?.status).toBe('Waiting for approval')
  expect(org.notifications.find((n) => n.targetId === a.id && n.read)).toBeDefined()
  expect(org.conversations.find((c) => c.id === a.conversationId)?.messages.at(-1)?.text).toContain('3 of 11')
  const final = change(result, (next) => {
    expect(decide(next, w.active, a, 'Approved', [0], '')).toContain('changed')
    expect(
      decide(
        next,
        w.active,
        rest,
        'Approved',
        rest.drafts!.map((_, i) => i),
        '',
      ),
    ).toBeUndefined()
  })
  expect(final.orgs[0].tasks.find((t) => t.id === a.taskId)?.status).toBe('Complete')
  expect(final.orgs[0].events[0].outcome).toBe('Approved')
})

it('declines, updates task history, and never authorizes a payment above a limit', () => {
  const w = demo()
  const purchase = w.orgs[0].approvals[1]
  const result = change(w, (next) => {
    const org = next.orgs[0]
    org.settings.spendingEnabled = true
    org.settings.maxTransaction = 1
    expect(decide(next, w.active, purchase, 'Approved', [], '')).toContain('limit')
    expect(decide(next, w.active, purchase, 'Declined', [], 'Over budget')).toBeUndefined()
  })
  expect(result.orgs[0].approvals[1].decision).toContain('Over budget')
  expect(result.orgs[0].tasks.find((t) => t.id === purchase.taskId)?.status).toBe('Blocked')
  expect(result.orgs[0].events[0].outcome).toBe('Declined')
})

it('expires the reviewed snapshot when an address changes and prepares a fresh review', () => {
  const w = demo(),
    old = w.orgs[0].approvals[0]
  const result = change(w, (next) => {
    const file = next.orgs[0].files.find((f) => f.id === old.data!.fileId)!
    file.sheets!['Outreach Drafts'][1][0] = 'new@example.test'
  })
  const org = validate(result).orgs[0]
  expect(org.approvals.find((a) => a.id === old.id)?.status).toBe('Expired')
  expect(org.approvals[0].drafts?.[0].to).toBe('new@example.test')
  expect(org.approvals[0].id).not.toBe(old.id)
  expect(decide(result, w.active, old, 'Approved', [0], '')).toContain('changed')
})

it('does not invalidate outreach if a research row changes, but invalidates on employee permission changes', () => {
  const w = demo(),
    a = w.orgs[0].approvals[0]
  const result = change(w, (next) => {
    next.orgs[0].files.find((f) => f.id === a.data!.fileId)!.sheets!.Prospects[3][0] = 'Updated'
  })
  expect(result.orgs[0].approvals).toEqual(w.orgs[0].approvals)
  const updated = change(result, (next) => {
    next.orgs[0].employees.find((e) => e.id === a.employeeId)!.permissions = { communication: false }
  })
  expect(updated.orgs[0].approvals.find((item) => item.id === a.id)?.status).toBe('Expired')
  expect(decide(updated, w.active, updated.orgs[0].approvals[0], 'Approved', [0], '')).toContain('disabled')
})

it('keeps company data private by default, shares reviewed text through authorized relationships, and refuses revoked requests', () => {
  const w = demo()
  const [source, , , target] = w.orgs
  const executive = source.employees[0].id
  const result = change(w, (next) => {
    const o = next.orgs[0]
    expect(shareMessage(next, o, target.id, o.employees[3].id, 'private')).toBe('blocked')
    expect(shareMessage(next, o, target.id, executive, 'Review the website')).toBe('pending')
  })
  expect(result.orgs[3]).toEqual(target)
  const a = result.orgs[0].approvals[0]
  const shared = change(result, (next) => {
    expect(decide(next, source.id, a, 'Approved', [], '')).toBeUndefined()
  })
  const thread = validate(shared).orgs[3].conversations.find((c) => c.sourceId === source.id)!
  expect(thread.messages[0].text).toContain('Review the website')
  expect(thread.messages[0].files).toBeUndefined()
  expect(shared.orgs[3].files).toEqual(target.files)
  const revoked = change(result, (next) => {
    revoke(next.orgs[0])
  })
  expect(revoked.orgs[0].approvals.find((item) => item.id === a.id)?.status).toBe('Expired')
  expect(shareMessage(revoked, revoked.orgs[0], target.id, executive, 'private')).toBe('blocked')
})

it('never lets more permissive lower-level settings bypass emergency or policy restrictions', () => {
  const w = demo(),
    o = w.orgs[0],
    e = o.employees[0]
  o.autonomy = 'Autonomous'
  e.permissions = { communication: true }
  o.settings.approveCommunications = false
  expect(effectivePolicy(o, e, 'communication').behavior).toBe('Approval required')
  suspend(o, 'communications')
  expect(effectivePolicy(o, e, 'communication').behavior).toBe('Blocked')
})

it('rejects incomplete email drafts during typing and coalesces keystrokes while invalidating review IDs', () => {
  const w = demo()
  const old = w.orgs[0].approvals[0]
  const type = (w: Workspace, text: string) =>
    change(w, (next) => {
      next.orgs[0].files.find((f) => f.id === old.data?.fileId)!.sheets!['Outreach Drafts'][1][0] = text
    })
  const empty = type(w, '')
  const incomplete = empty.orgs[0].approvals[0]
  expect(decide(empty, w.active, incomplete, 'Approved', [0], '')).toContain('recipient')
  const filled = type(type(empty, 'draft'), 'draft@demo.test')
  expect(filled.orgs[0].approvals.length).toEqual(empty.orgs[0].approvals.length)
  expect(filled.orgs[0].notifications.length).toEqual(empty.orgs[0].notifications.length)
  const reviewed = validate(filled).orgs[0].approvals[0]
  expect(decide(filled, w.active, incomplete, 'Approved', [0], '')).toContain('changed')
  expect(reviewed.drafts?.[0].to).toBe('draft@demo.test')
  change(filled, (next) => {
    expect(decide(next, w.active, reviewed, 'Approved', [0], '')).toBeUndefined()
  })
})
