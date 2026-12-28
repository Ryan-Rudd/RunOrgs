import { Repeat2 } from 'lucide-react'
import type { Org, Task } from '../../model'
import { edit, toast, useApp } from '../../store'
import { usesHermes } from '../../operations/execution'
import { openBusiness } from '../navigate'
import { safeText } from './schema'
import { saveSkill } from './registry'
import { workflow } from './procedure'

export function repeatable(task: Task) {
  const text = task.instructions?.trim()
  return !!(
    task.status === 'Complete' &&
    task.by === 'owner' &&
    !task.parentId &&
    task.data?.live === true &&
    task.data.runtimeStatus === 'completed' &&
    !task.data.needsReview &&
    !task.data.signIn &&
    text &&
    text.length <= 1200 &&
    safeText(text) &&
    !/\b(?:sign[ -]?in(?:to)?|log[ -]?in(?:to)?|credential\w*|username|2fa|captcha|verification code|passkey)\b|https?:\/\/\S*[@?#]/i.test(
      text,
    )
  )
}

// Only the owner's instruction goes into a draft. Never replay a transcript,
// the employee's answer, screenshots, browser state or previous grants.
export function saveRoutineDraft(org: Org, task: Task) {
  if (!repeatable(task) || !usesHermes(org)) throw Error('This assignment cannot be reused.')
  const existing = org.automation?.skills.find((s) => s.sourceTaskId === task.id)
  if (existing) return existing
  const skill = saveSkill(org, {
    ...workflow(task.instructions!, task.employeeId),
    trigger: 'Recurring',
    mode: 'Supervised',
    maxRuns: 10,
    runMinutes: 15,
    useDesktop: !!task.data?.computerStage,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  })
  skill.sourceTaskId = task.id
  return skill
}

export function SaveRoutine({ org, task }: { org: Org; task: Task }) {
  if (!usesHermes(org) || !repeatable(task) || org.automation?.skills.some((s) => s.sourceTaskId === task.id))
    return null
  return (
    <button
      className="work-subtle"
      type="button"
      onClick={() => {
        try {
          if (useApp.getState().locked) return
          edit((o) => {
            const current = o.tasks.find((t) => t.id === task.id)
            if (
              o.id !== org.id ||
              !current ||
              task.instructions !== current.instructions ||
              current.employeeId !== task.employeeId
            )
              throw Error('Assignment changed.')
            saveRoutineDraft(o, current)
          })
          openBusiness('automation')
          toast('Draft saved. Review and test it before enabling any runs.')
        } catch {
          toast('Could not save this routine. Check the assignment and the skill library.')
        }
      }}
    >
      <Repeat2 size={13} /> Save as routine
    </button>
  )
}
