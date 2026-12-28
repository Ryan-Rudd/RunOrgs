import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { validate } from '../../electron/validate'
import { demo } from '../simulation/demo'
import { effectivePolicy, invalidateApprovals } from '../operations/policy'
import { canReportTo } from './hierarchy'
import { newEmployee, retire, saveEmployee } from './records'

describe('employee lifecycle', () => {
  it('appoints, initializes, renames and persists a team member in a single organization', () => {
    const first = demo()
    const draft = newEmployee(first.orgs[0])
    draft.name = 'Sam Green'
    draft.role = 'Analyst'
    draft.department = 'Research'
    draft.permissions = { publishing: false }
    const second = produce(first, (w) => {
      saveEmployee(w.orgs[0], draft, true)
    })
    const final = produce(second, (w) => {
      saveEmployee(w.orgs[0], { ...draft, name: 'Sam Grey' })
    })
    const [org, other] = validate(JSON.parse(JSON.stringify(final))).orgs
    expect(other).toEqual(JSON.parse(JSON.stringify(first.orgs[1])))
    const e = org.employees.find((row) => row.id === draft.id)!
    expect(e.name).toBe('Sam Grey')
    expect(org.files.find((row) => row.employeeId === draft.id)?.name).toBe(e.name)
    expect(org.computers.filter((row) => row.employeeId === draft.id)).toHaveLength(1)
    expect(org.conversations.filter((row) => row.members.includes(draft.id))).toHaveLength(1)
    expect(effectivePolicy(org, e, 'publishing').behavior).toBe('Blocked')
    expect(canReportTo(org.employees, e.managerId!, e.id)).toBe(false)
  })
  it('rejects a reporting cycle at the transaction boundary', () => {
    const org = demo().orgs[0]
    expect(() => saveEmployee(org, { ...org.employees[0], managerId: org.employees[5].id })).toThrow('manager')
    expect(org.employees[0].managerId).toBeUndefined()
  })
  it('does not allocate a second computer for shared or unassigned roles', () => {
    const org = demo().orgs[0]
    const before = org.computers.length
    for (const computer of ['None', 'Shared']) {
      const e = newEmployee(org)
      e.name = 'Ada ' + computer
      e.role = 'Assistant'
      e.profile = { computer, sharedComputer: org.computers[0].id }
      saveEmployee(org, e, true)
    }
    expect(org.computers).toHaveLength(before)
  })
  it('reassigns reports, retires approvals and preserves historical references on removal', () => {
    const original = demo().orgs[0]
    const [ceo, manager] = original.employees
    const request = original.approvals[0]
    const after = produce(original, (org) => {
      retire(org, manager.id)
      retire(org, request.employeeId, true)
      invalidateApprovals(original, org)
    })
    expect(after.employees[5].managerId).toBe(ceo.id)
    expect(after.employees.find((e) => e.id === request.employeeId)?.profile?.removed).toBe(true)
    expect(after.approvals.find((a) => a.id === request.id)?.status).toBe('Expired')
    expect(after.approvals.some((a) => a.employeeId === request.employeeId && a.status === 'Pending')).toBe(false)
    expect(after.computers.some((c) => c.employeeId === manager.id)).toBe(false)
    expect(original.employees[1].archived).toBeUndefined()
  })
})
