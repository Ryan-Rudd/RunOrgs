import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { validate } from '../../electron/validate'
import { demo } from '../simulation/demo'
import { effectivePolicy, invalidateApprovals } from '../operations/policy'
import { newOrg } from '../model'
import { canReportTo } from './hierarchy'
import { newEmployee, retire, saveEmployee } from './records'

describe('employee lifecycle', () => {
  it('keeps a live identity and a single empty conversation without provisioning a demo workstation', () => {
    const org = newOrg('Research')
    org.settings.execution = 'hermes'
    org.files.push({ id: 'staff', type: 'folder', name: 'Employees' })
    const person = {
      ...newEmployee(org),
      name: 'Sam',
      role: 'Lead',
      department: 'Research',
      permissions: { browse: false },
    }
    saveEmployee(org, person, true)
    const [thread] = org.conversations
    saveEmployee(org, { ...person, name: 'Cam' })
    expect(org.employees).toMatchObject([
      {
        id: person.id,
        name: 'Cam',
        schedule: 'On demand',
        profile: { computer: 'None' },
        permissions: { browse: false },
      },
    ])
    expect(org.conversations).toEqual([{ id: thread.id, members: [person.id], messages: [] }])
    expect(org.computers).toEqual([])
    expect(org.tasks).toEqual([])
    expect(org.files.find((f) => f.employeeId === person.id)?.name).toBe('Cam')
    const copy = newEmployee(org, {
      ...person,
      profile: { provider: 'old', tools: ['tool'], files: ['file'], purpose: 'Analyze' },
      model: 'old',
      memory: [{ id: 'a', name: 'note' }],
    })
    expect(copy.id).not.toBe(person.id)
    expect(copy.model).toBeUndefined()
    expect(copy.profile).toEqual({ computer: 'None', purpose: 'Analyze' })
    expect(copy.memory).toBeUndefined()
  })
  it('requires active work and browser sessions to end before archiving a live employee', () => {
    const org = newOrg('Research')
    org.settings.execution = 'hermes'
    const person = { ...newEmployee(org), name: 'Sam', role: 'Lead' }
    saveEmployee(org, person, true)
    org.tasks.push({
      id: 'one',
      title: 'Review',
      employeeId: person.id,
      status: 'Working',
      data: { live: true, runtimeStatus: 'running' },
    })
    expect(() => retire(org, person.id)).toThrow('Stop active tasks')
    org.tasks[0].data!.runtimeStatus = 'failed'
    org.tasks[0].status = 'Blocked'
    org.computers.push({ id: 'browser', employeeId: person.id, name: 'Browser', status: 'Working' })
    expect(() => retire(org, person.id)).toThrow('browser')
    org.computers[0].status = 'Offline'
    retire(org, person.id)
    expect(org.employees[0].archived).toBe(true)
    expect(org.conversations[0].archived).toBe(true)
    expect(org.tasks[0].status).toBe('Blocked')
    expect(org.computers).toHaveLength(0)
  })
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
