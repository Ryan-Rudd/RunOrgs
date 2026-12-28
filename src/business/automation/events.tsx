import { useEffect } from 'react'
import { flush, secondary, update, useApp } from '../../store'
import { evaluateEvent, finishEvent, observe } from './registry'

let busy = false
export async function dispatchEvents() {
  const state = useApp.getState()
  if (
    secondary ||
    busy ||
    state.locked ||
    !state.loaded ||
    state.saveError ||
    state.ws.onboarding ||
    !state.ws.orgs.some((o) => o.automation?.skills.some((s) => s.active && !s.scheduleId))
  )
    return
  busy = true
  try {
    const now = Date.now()
    update((w) => {
      for (const org of w.orgs)
        try {
          observe(org, now)
        } catch {
          /* Retain excess source records for a later poll. */
        }
    })
    await flush()
    const latest = useApp.getState()
    if (latest.saveError || latest.locked) return
    for (const org of latest.ws.orgs) {
      if (org.paused || !org.automation) continue
      for (const r of org.automation.runs
        .filter((r) => r.status === 'Queued' && r.due <= now && r.kind === 'Event')
        .slice(-5)) {
        const result = await evaluateEvent(org, r, now)
        if (useApp.getState().locked) return
        update((w) => {
          const current = w.orgs.find((o) => o.id === org.id)
          if (current) finishEvent(current, result)
        })
      }
    }
  } finally {
    busy = false
  }
}
export function AutomationEvents() {
  useEffect(() => {
    if (secondary) return
    const timer = window.setInterval(() => void dispatchEvents(), 4000)
    return () => window.clearInterval(timer)
  }, [])
  return null
}
