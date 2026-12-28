import { describe, it, expect, vi } from 'vitest'
import { newOrg } from '../../model'
import { generateApp } from '../apps/templates'
import {
  approve,
  saveSkill,
  record,
  exportBody,
  importBody,
  setActive,
  scheduleInput,
  queueEvent,
  observe,
  evaluateEvent,
  finishEvent,
} from './registry'
import { automationSchema, type Body } from './schema'
import { comparePrices, workflow, step, canRun, newRun, perform, safeInput, secondPrices } from './procedure'
import { startTeaching, demonstrate, saveTeaching, supervisedDesktop, teachingBody } from './teaching'

const make = () => {
  const org = newOrg('Test')
  org.employees.push({ id: 'staff', name: 'Operator', role: 'Buyer', status: 'Idle' })
  org.settings.employeeDesktop = true
  return org
}
const published = async (body: Body) => {
  const org = make()
  const skill = saveSkill(org, body)
  record(org, await perform(skill, newRun(skill, 'Test', body.sample), undefined, org))
  approve(org, skill)
  return { org, skill }
}
describe('Skill Studio', () => {
  it('branches on authorized CRM results without exposing any other fields', async () => {
    const org = make(),
      b = workflow('Whenever a customer requests a quote', 'staff')
    const s = saveSkill(org, b)
    const app = generateApp({ organizationId: org.id, actorId: 'owner', employeeIds: ['staff'] }, 'CRM')
    app.status = 'active'
    app.tables[0].rows.push({
      id: 'row',
      updatedBy: 'owner',
      updatedAt: 1,
      values: { name: 'Sample workshop', status: 'Customer', notes: 'private contact details' },
    })
    org.apps = { version: 1, items: [app] }
    const run = () => perform(s, newRun(s, 'Test', b.sample), undefined, org)
    expect((await run()).output).toContain('CRM unavailable')
    app.permissions = [{ employeeId: 'staff', access: 'read' }]
    const result = await run()
    expect(result.output).toContain('Existing account')
    expect(JSON.stringify(result)).not.toContain('private contact')
    app.organizationId = 'other'
    expect((await run()).output).toContain('CRM unavailable')
  })
  it('invalidates approval on edit and restore, stripping identity and permissions on import', async () => {
    const { org, skill } = await published(workflow('Review queue', 'staff'))
    const copy = importBody(exportBody(skill), 'second')
    expect(copy).toMatchObject({
      employeeId: 'second',
      allowDocuments: false,
      mode: 'Shadow',
      sample: '',
      expected: '',
    })
    const v2 = saveSkill(org, { ...skill.body, expected: 'absent' }, skill)
    expect(() => approve(org, v2)).toThrow(/Pass a test/)
    expect(() => approve(org, skill)).toThrow(/changed/)
    const failed = await perform(v2, newRun(v2, 'Test', v2.body.sample))
    expect(failed.status).toBe('Failed')
    const v3 = saveSkill(org, v2.revisions[0].body, v2)
    expect(v3.version).toBe(3)
    expect(v3.status).toBe('Draft')
  })
  it('rejects unsafe input and unbounded operations', async () => {
    for (const value of [
      'password=sample',
      'ＡＰＩ key example',
      'contact@example.com',
      '1234 1234 1234 1234',
      'MFA code',
    ])
      expect(() => safeInput(value)).toThrow()
    expect(() => comparePrices('A,10,11\nA,20,22', 10)).toThrow(/Duplicate/)
    expect(() => comparePrices('A,0,2', 10)).toThrow()
    expect(comparePrices('A,10,8', 20)).toContain('-20.0%')
    const { skill } = await published(workflow('Sort inputs', 'staff'))
    expect((await perform(skill, newRun(skill, 'Shadow', 'line\n'.repeat(51)))).status).toBe('Failed')
  })
  it('replays semantic actions only with a current owner lease and fresh documents', async () => {
    const org = make(),
      body = teachingBody('staff')
    const files = new Map<string, string>()
    const bridge = supervisedDesktop(
      () => org,
      org.id,
      body,
      'lease',
      async (command) => {
        if (command.op === 'write') files.set(command.path, command.content!)
        return {
          status: { employeeId: 'staff', running: true, private: false, state: 'Owner controlling' } as never,
          content: command.op === 'read' ? files.get(command.path) : undefined,
        }
      },
    )
    let lesson = startTeaching(0)
    for (const s of [
      step('Compare prices', '10'),
      step('Save document'),
      step('Open document'),
      step('Verify document'),
    ])
      lesson = await demonstrate(lesson, s, bridge)
    const s = saveTeaching(org, 'staff', lesson)
    record(org, await perform(s, newRun(s, 'Test', s.body.sample)))
    approve(org, s)
    const shadow = await perform(s, newRun(s, 'Shadow', secondPrices))
    expect(shadow.output).toContain('PART-7')
    expect(files.size).toBe(1)
    expect(
      automationSchema.parse(JSON.parse(JSON.stringify(org.automation))).skills[0].demonstrations,
    ).toHaveLength(1)
    const forbidden = vi.fn()
    await expect(demonstrate(startTeaching(0), step('Draft', 'private capture'), forbidden)).rejects.toThrow()
    await expect(bridge({ op: 'read', path: 'Documents/other.txt' })).rejects.toThrow()
    expect(forbidden).not.toHaveBeenCalled()
    org.employees[0].permissions = { files: false }
    expect(() => canRun(org, body)).toThrow()
  })
  it('blocks capture before any operation during private input', async () => {
    const org = make(),
      fn = vi.fn(async () => ({
        status: { employeeId: 'staff', running: true, private: true, state: 'Owner controlling' } as never,
      }))
    const bridge = supervisedDesktop(() => org, org.id, teachingBody('staff'), 'lease', fn)
    await expect(demonstrate(startTeaching(0), step('Save document'), bridge)).rejects.toThrow(/private input/)
    expect(fn.mock.calls).toEqual([[{ op: 'heartbeat', lease: 'lease' }]])
  })
  it('queues once per organization, persists, backs off, dead-letters and notifies on repeated rejection', async () => {
    const { org, skill } = await published({ ...workflow('On new document', 'staff'), retries: 1 })
    setActive(org, skill, true, 10)
    org.files = [{ name: 'Private name', id: 'one', at: 12, text: 'Sensitive contents' }]
    observe(org, 13)
    expect(org.automation?.runs.some((r) => r.kind === 'Event')).toBe(false)
    org.files[0].shared = ['staff']
    observe(org, 15)
    observe(org, 16)
    expect(org.automation?.runs.filter((r) => r.kind === 'Event')).toHaveLength(1)
    expect(org.automation?.runs[0].input).toEqual('New document')
    expect(() => queueEvent(make(), skill, 'two', 'Second')).toThrow()
    const db = (org.automation = automationSchema.parse(org.automation))
    org.employees[0].paused = true
    finishEvent(org, await evaluateEvent(org, db.runs[0], 50))
    expect(db.runs[0]).toMatchObject({ status: 'Queued', due: 5050 })
    finishEvent(org, await evaluateEvent(org, db.runs[0], 5050))
    expect(db.runs[0].status).toBe('Dead letter')
    expect(org.notifications.length).toBe(1)
  })
  it('enforces event filtering, cancellation and throughput limits', async () => {
    const { org, skill } = await published({
      ...workflow('When form submission arrives', 'staff'),
      filter: 'review',
    })
    setActive(org, skill, true)
    queueEvent(org, skill, 'id', 'ignored')
    expect(org.automation?.runs[0].status).toBe('Filtered')
    expect(queueEvent(org, skill, 'id', 'review')).toBe(false)
    for (let i = 1; i < 30; i++) queueEvent(org, skill, 'e' + i, 'review')
    expect(() => queueEvent(org, skill, 'other', 'review')).toThrow(/limit/)
    const run = org.automation!.runs[0]
    const complete = await evaluateEvent(org, run)
    setActive(org, skill, false)
    finishEvent(org, complete)
    expect(run.status).toBe('Cancelled')
  })
  it('uses the actual coordinator schedule payload only after explicit approval and mode selection', async () => {
    const body = workflow('Every Monday at 8 am review the queue', 'staff')
    const { org, skill } = await published({ ...body, mode: 'Supervised' })
    const payload = scheduleInput(org, skill)
    expect(payload).toMatchObject({ employeeId: 'staff', orgId: org.id, interval: 604800000, missed: 'skip' })
    expect(new Date(payload.due).getDay()).toBe(1)
    expect(new Date(payload.due).getHours()).toBe(8)
    setActive(org, skill, true, 1, 's')
    expect(() => saveSkill(org, body, skill)).toThrow(/Disable/)
    expect(() => scheduleInput(org, skill)).toThrow()
  })
})
