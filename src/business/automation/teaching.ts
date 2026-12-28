import type { ComputerCommand, ComputerResult } from '../../runtime/computer'
import type { Org } from '../../model'
import {
  canRun,
  executeStep,
  newRun,
  samplePrices,
  secondPrices,
  step,
  workflow,
  type Cursor,
  type DesktopAccess,
} from './procedure'
import { currentSkill, record, saveSkill } from './registry'
import { type Body, type Skill, type Step } from './schema'

// The recorder accepts semantic commands only. RemoteInput and frame data
// are deliberately outside this interface.
export const teachingSteps = [
  'Compare prices',
  'Clean lines',
  'Sort lines',
  'Save document',
  'Open document',
  'Verify document',
] as const
export const trainingInputs = [samplePrices, secondPrices, 'Crates\nPacking paper\nCrates\nBoxes'] as const
export function supervisedDesktop(
  current: () => Org | undefined,
  orgId: string,
  body: Body,
  lease: string,
  request: (command: ComputerCommand) => Promise<ComputerResult | undefined>,
  approved?: Skill,
): DesktopAccess {
  const allowed = () => {
    const org = current()
    if (
      !org ||
      org.id !== orgId ||
      org.paused ||
      org.settings.employeeDesktop !== true ||
      !lease ||
      !body.allowDocuments
    )
      throw Error('Start a desktop and take control before teaching.')
    const employee = canRun(org, body, approved?.id)
    if (
      employee.permissions?.computer === false ||
      employee.permissions?.files === false ||
      employee.profile?.desktopMode === 'none'
    )
      throw Error('Computer and file access are required.')
    if (approved && currentSkill(org, approved).status !== 'Approved')
      throw Error('This procedure is no longer approved.')
  }
  const check = (result?: ComputerResult) => {
    if (
      !result ||
      result.status.private ||
      !result.status.running ||
      result.status.employeeId !== body.employeeId ||
      result.status.state !== 'Owner controlling'
    )
      throw Error('Teaching stopped. Check owner control and leave private input first.')
    return result
  }
  let created = ''
  return async (command) => {
    allowed()
    check(await request({ op: 'heartbeat', lease }))
    allowed()
    if (!/^Documents\/Teaching-[a-f0-9-]{36}\.txt$/.test(command.path))
      throw Error('Choose a new training document.')
    if (command.op === 'write' ? created !== '' : command.path !== created)
      throw Error('Only this session’s new file is available.')
    const result = check(await request({ ...command, lease }))
    if (command.op === 'write') created = command.path
    return command.op === 'read' ? { content: result.content } : {}
  }
}
export type Lesson = { sample: string; actions: Step[]; cursor: Cursor; start: number }
export const startTeaching = (index: number): Lesson => {
  const sample = trainingInputs[index]
  if (!sample) throw Error('Choose an approved sample.')
  return { sample, actions: [], cursor: { text: sample, trace: [] }, start: Date.now() }
}
export async function demonstrate(lesson: Lesson, action: Step, access: DesktopAccess): Promise<Lesson> {
  if (
    !(teachingSteps as readonly string[]).includes(action.kind) ||
    lesson.actions.length >= 21 ||
    lesson.cursor.verified
  )
    throw Error('This action cannot be recorded. Start a new demonstration.')
  if (lesson.cursor.file && !['Open document', 'Verify document'].includes(action.kind))
    throw Error('Open or verify the saved document first.')
  const safe = step(action.kind, action.kind === 'Compare prices' ? action.value : '')
  const cursor = await executeStep(lesson.cursor, safe, lesson.sample, access)
  return { ...lesson, cursor, actions: [...lesson.actions, safe] }
}
export function teachingBody(employeeId: string) {
  return {
    ...workflow('Prepare a reviewed document', employeeId),
    allowDocuments: true,
    mode: 'Assisted' as const,
    procedure: [step('Save document'), step('Verify document')],
  }
}
export function saveTeaching(org: Org, employeeId: string, lesson: Lesson, existing?: Skill) {
  if (!lesson.cursor.verified || !lesson.cursor.file || !lesson.actions.some((a) => a.kind === 'Open document'))
    throw Error('Save, open and verify the new training document first.')
  const compares = lesson.actions.some((s) => s.kind === 'Compare prices')
  const body = {
    ...teachingBody(employeeId),
    name: existing?.body.name || (compares ? 'Supplier price comparison' : 'Prepare a clean list'),
    description: compares
      ? 'Compare inventory rows in item, previous price, current price format. Save significant changes for review.'
      : 'Prepare a plain text list and verify the saved copy.',
    category: 'Employee' as const,
    procedure: [step('Require input'), ...lesson.actions, step('Owner review')],
    sample: lesson.sample,
    expected: lesson.cursor.text,
  }
  canRun(org, body)
  if (existing && existing.body.employeeId !== employeeId) throw Error('Choose a skill assigned to this employee.')
  const skill = saveSkill(org, body, existing)
  skill.demonstrations.unshift({
    application: 'Mousepad',
    at: Date.now(),
    procedure: lesson.actions,
    verified: true,
    employeeId,
  })
  skill.demonstrations.length = Math.min(12, skill.demonstrations.length)
  const run = newRun(skill, 'Demonstration', lesson.sample)
  record(org, {
    ...run,
    status: 'Passed',
    durationMs: Math.max(0, Date.now() - lesson.start),
    attempt: 1,
    file: lesson.cursor.file,
    output: lesson.cursor.text,
    trace: lesson.cursor.trace,
  })
  return skill
}
