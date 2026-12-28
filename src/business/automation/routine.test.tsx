// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { blank, flush, useApp } from '../../store'
import { newOrg, type Task } from '../../model'
import { SaveRoutine, repeatable, saveRoutineDraft } from './SaveRoutine'
import { Automation } from './index'
import { approve, exportBody, importBody, record, saveSkill, scheduleInput } from './registry'
import { checkedSchedule } from '../../../electron/runtime/routine'
import { newRun, perform, secondPrices } from './procedure'
import { fromZonedInput, nextDue, zonedInput } from './clock'

vi.mock('../../storage', () => ({ repo: { save: vi.fn(async () => {}) } }))
afterEach(async () => {
  cleanup()
  await flush()
})

const task: Task = {
  id: 'source',
  employeeId: 'staff',
  by: 'owner',
  title: 'Review prices',
  status: 'Complete',
  instructions: 'Compare packaging prices each Monday.',
  data: { live: true, runtimeStatus: 'completed', computerStage: 'saved', computerProgress: 'not copied' },
}
function setup() {
  const ws = blank()
  const org = newOrg('Operations')
  org.settings.execution = 'hermes'
  org.settings.employeeDesktop = true
  org.employees.push({ id: 'staff', name: 'James', role: 'Research', status: 'Idle' })
  ws.orgs = [org]
  ws.active = org.id
  org.tasks.push(task)
  return { ws, org }
}

it('offers a single draft from a completed owner instruction with no permission or history replay', () => {
  const { ws, org } = setup()
  useApp.setState({ ws, loaded: true })
  render(<SaveRoutine org={org} task={task} />)
  fireEvent.click(screen.getByRole('button', { name: 'Save as routine' }))
  const latest = useApp.getState().ws.orgs[0]
  expect(latest.settings.businessView).toBe('automation')
  const saved = latest.automation!.skills[0]
  expect(saved).toMatchObject({
    status: 'Draft',
    active: false,
    sourceTaskId: 'source',
    body: { trigger: 'Recurring', useDesktop: true },
  })
  expect(JSON.stringify(saved)).not.toContain('not copied')
  expect(() => scheduleInput(latest, saved)).toThrow()
  expect(importBody(exportBody(saved), 'other').useDesktop).toBe(false)
  cleanup()
  render(<Automation />)
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  expect(screen.getByLabelText('Maximum runs')).toBeTruthy()
  expect(screen.getByLabelText('Time zone')).toBeTruthy()
})

it('rejects non-owner, private and tokenized tasks', () => {
  for (const instructions of [
    'Sign into the supplier portal',
    'Open https://example.org/?key=value',
    'Use my password',
    'Log into Instagram',
  ]) {
    expect(repeatable({ ...task, instructions })).toBe(false)
  }
  expect(repeatable({ ...task, by: 'schedule' })).toBe(false)
  expect(repeatable({ ...task, status: 'Needs review' })).toBe(false)
})

it('binds tested steps and budget to the employee and rejects changed destinations or stale approvals', async () => {
  const { org, ws } = setup()
  const skill = saveRoutineDraft(org, task)
  expect(saveRoutineDraft(org, task).id).toBe(skill.id)
  record(org, await perform(skill, newRun(skill, 'Test', skill.body.sample), undefined, org))
  approve(org, skill)
  const run = await perform(skill, newRun(skill, 'Shadow', secondPrices), undefined, org)
  expect(run.output).toContain('PART-7')
  const input = scheduleInput(org, skill)
  expect(checkedSchedule(ws, input)).toEqual(input)
  expect(() => checkedSchedule(ws, { ...input, text: 'A different recipient' })).toThrow()
  expect(() => checkedSchedule(ws, { ...input, employeeId: 'other' })).toThrow()
  expect(() => checkedSchedule(ws, { ...input, routine: { ...input.routine, maxRuns: 500 } })).toThrow()
  org.employees[0].permissions = { computer: false }
  expect(() => checkedSchedule(ws, input)).toThrow(/desktop/)
  org.employees[0].permissions = { computer: true }
  saveSkill(org, { ...skill.body, name: 'Updated routine' }, skill)
  expect(() => checkedSchedule(ws, input)).toThrow()
})

it('preserves daily local time across DST and skips missing hours and repeated slots', () => {
  const day = 86400000,
    zone = 'America/New_York'
  const at = (value: string) => fromZonedInput(value, zone)
  const before = at('2026-03-07T09:00')
  const next = nextDue(before, day, before, zone)
  expect(next - before).toBe(23 * 3600000)
  expect(zonedInput(next, zone)).toBe('2026-03-08T09:00')
  expect(at('2026-03-08T02:30')).toBeNaN()
  expect(nextDue(at('2026-03-07T02:30'), day, before, zone)).toBe(at('2026-03-09T02:30'))
  const repeated = at('2026-11-01T01:30')
  expect(nextDue(repeated, day, repeated, zone)).toBe(at('2026-11-02T01:30'))
  expect(nextDue(before, day, at('2026-04-10T11:00'), zone)).toBe(at('2026-04-11T09:00'))
})
