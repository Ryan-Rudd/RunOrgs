import { useEffect, useState } from 'react'
import type { Schedule } from '../../../electron/runtime/types'
import { runtimeCall } from '../../runtime/client'
import { secondary } from '../../store'
import type { Skill } from './schema'
import { zonedInput } from './clock'

export function RoutineStatus({ orgId, skill }: { orgId: string; skill: Skill }) {
  const [schedule, setSchedule] = useState<Schedule>()
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const id = skill.scheduleId
  useEffect(() => {
    if (!id || busy) return
    let active = true
    let timer: number
    async function inspect() {
      try {
        const data = await runtimeCall<Schedule[]>('schedules', { orgId })
        if (!active) return
        const latest = data.find((row) => row.id === id)
        setSchedule(latest)
        setIssue(latest ? '' : 'Schedule removed. Disable here to edit the procedure.')
      } catch {
        if (active) setIssue('Could not check the live schedule.')
      } finally {
        if (active) timer = window.setTimeout(inspect, 15000)
      }
    }
    void inspect()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [orgId, id, busy])
  if (!id) return null
  if (!schedule || id !== schedule.id) return <p>{issue || 'Checking schedule…'}</p>
  const r = schedule.routine
  if (!r) return <p>Existing schedule · Disable before editing or restoring.</p>
  const toggle = async () => {
    setBusy(true)
    setIssue('')
    try {
      setSchedule(await runtimeCall<Schedule>('pauseRoutine', { orgId, id, paused: !r.paused }))
    } catch {
      setIssue('Unable to update this schedule. Check employee access and connection.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="row">
        <strong>
          {!schedule.enabled
            ? r.runs >= r.maxRuns
              ? 'Run limit reached'
              : 'Access changed · Review before re-enabling'
            : r.paused
              ? 'Future runs paused'
              : 'Next run · ' + zonedInput(schedule.due, r.zone).replace('T', ' ') + ' ' + r.zone}
        </strong>
        <small>
          {r.runs} of {r.maxRuns} runs started
        </small>
        {schedule.enabled && !secondary && (
          <button className="btn" disabled={busy} onClick={() => void toggle()}>
            {r.paused ? 'Resume schedule' : 'Pause schedule'}
          </button>
        )}
      </div>
      <p>Updates apply to future runs. Use Stop for tasks already submitted.</p>
      {issue && <p role="alert">{issue}</p>}
    </div>
  )
}
