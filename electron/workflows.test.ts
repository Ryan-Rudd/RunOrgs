import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { produceWithPatches } from 'immer'
import { expect, test } from 'vitest'
import { createThread } from '../src/chat/threads'
import { decide } from '../src/operations/decision'
import { invalidateApprovals } from '../src/operations/policy'
import { newEmployee, saveEmployee } from '../src/people/records'
import { demo, send, tick } from '../src/simulation'
import type { Workspace } from '../src/model'
import { WorkspaceRepository } from './repository'

test('real UI transactions preserve policy changes, approvals, conversations and delegation through SQLite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'runorgs-actions-'))
  const file = join(dir, 'workspace.sqlite')
  let repo = new WorkspaceRepository(file)
  try {
    const w = demo()
    repo.save(w)
    function roundTrip(change: (data: Workspace) => void) {
      const previous = repo.load()!
      const [next, patches] = produceWithPatches(previous, (data) => {
        change(data)
        for (const org of data.orgs) {
          const before = previous.orgs.find((o) => o.id === org.id)
          if (before) invalidateApprovals(before, org)
        }
      })
      repo.patch(
        patches,
        previous.orgs.map((o) => o.id),
      )
      repo.close()
      repo = new WorkspaceRepository(file)
      expect(repo.load()).toEqual(next)
    }
    roundTrip((data) => {
      const org = data.orgs[0]
      const request = org.approvals.find((a) => a.drafts)!
      expect(decide(data, org.id, request, 'Approved', [0, 1, 2], 'Pilot group')).toBeUndefined()
    })
    roundTrip((data) => {
      const org = data.orgs[0]
      const remaining = org.approvals.find((a) => a.status === 'Pending' && a.drafts)!
      const sheet = org.files.find((f) => f.id === remaining.data?.fileId)!.sheets!
      sheet['Outreach Drafts'][4][2] = 'Revised text for approval.'
    })
    expect(repo.load()!.orgs[0].approvals.some((a) => a.status === 'Expired')).toBe(true)
    roundTrip((data) => {
      const org = data.orgs[0]
      const request = org.approvals.find((a) => a.status === 'Pending' && a.drafts)!
      expect(decide(data, org.id, request, 'Declined', [], '')).toBeUndefined()
      const employee = newEmployee(org)
      saveEmployee(
        org,
        { ...employee, name: 'Riley Cox', role: 'Research analyst', permissions: { sharing: false } },
        true,
      )
      const convo = createThread(org, [employee.id], 'Market review')
      send(org, convo.id, 'Create a project plan', [], data)
    })
    roundTrip((data) => {
      tick(data, Date.now() + 30_000)
    })
    roundTrip((data) => {
      const org = data.orgs[0]
      org.settings.approveSharing = true
      send(
        org,
        org.conversations.find((c) => c.members.includes(org.employees[0].id))!.id,
        '@SRDreams Please review the website',
        [],
        data,
      )
    })
    expect(repo.load()!.orgs[1]).toEqual(w.orgs[1])
    expect(() =>
      repo.patch(
        [{ op: 'replace', path: ['orgs', 0, 'name'], value: 'Stale edit' }],
        w.orgs.slice(1).map((o) => o.id),
      ),
    ).toThrow(/order changed/)
    expect(repo.load()!.orgs[0].name).toBe(w.orgs[0].name)
  } finally {
    repo.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
