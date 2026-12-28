import { z } from 'zod'
import { createHash } from 'node:crypto'
import type { ExecutionOrg } from './types'
import type { Employee, Workspace } from '../../src/model'
import { isDeepStrictEqual } from 'node:util'
import { usesHermes } from '../../src/operations/execution'
import { scheduleInput } from '../../src/business/automation/registry'
import { validZone } from '../../src/business/automation/clock'

export const routineSchema = z.strictObject({
  skillId: z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/),
  version: z.number().int().positive(),
  zone: z.string().max(80).refine(validZone),
  maxRuns: z.number().int().min(1).max(10000),
  turns: z.number().int().min(1).max(250).default(20),
  minutes: z.number().int().min(1).max(1440),
  desktop: z.boolean(),
})

export type Routine = z.infer<typeof routineSchema> & {
  runs: number
  scope: string
  paused?: boolean
}

// Bind only stable policy inputs. Activity, names and host availability must not
// change authority, and the provider/account route has its own independent check.
export function routineScope(o: ExecutionOrg, e: Employee) {
  const controls = Object.entries(o.settings)
    .filter(([k]) => /^(?:computer|employeeDesktop|workStyle|execution|desktop)/i.test(k))
    .sort(([a], [b]) => a.localeCompare(b))
  return createHash('sha256')
    .update(
      JSON.stringify([
        o.id,
        o.autonomy,
        o.policies,
        controls,
        e.id,
        e.managerId,
        e.role,
        e.permissions,
        e.autonomy,
        e.profile?.desktopMode,
        e.profile?.workStyle,
      ]),
    )
    .digest('hex')
}

// The renderer cannot replace a tested routine's text, deadline, account,
// employee or desktop preference while publishing it.
export function checkedSchedule(workspace: Workspace | undefined | null, input: unknown) {
  const candidate = z.object({ orgId: z.string(), routine: routineSchema.optional() }).parse(input)
  if (!candidate.routine) return input
  const org = workspace?.orgs.find((o) => o.id === candidate.orgId)
  const skill = org?.automation?.skills.find((s) => s.id === candidate.routine!.skillId)
  if (
    !org ||
    !usesHermes(org) ||
    !skill ||
    workspace?.prefs.locked ||
    !org.automation?.runs.some(
      (r) =>
        r.skillId === skill.id &&
        r.employeeId === skill.body.employeeId &&
        r.version === skill.version &&
        r.kind === 'Test' &&
        r.status === 'Passed',
    )
  )
    throw Error('Test and approve this version before scheduling it.')
  const approved = scheduleInput(org, skill)
  if (!isDeepStrictEqual(approved, input)) throw Error('The routine changed. Review it again.')
  return approved
}
