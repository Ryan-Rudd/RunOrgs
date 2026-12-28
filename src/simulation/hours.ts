import type { Employee, Org } from '../model'

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const clocks = new Map<string, Intl.DateTimeFormat>()

/** Resolve the employee's wall clock, including overnight shifts and daylight saving transitions. */
export function onShift(org: Org, e: Employee, now: number) {
  if (!['Business hours', 'Custom schedule'].includes(e.schedule || '')) return true
  const profile = e.profile
  const zone = String(profile?.timezone || org.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  let clock = clocks.get(zone)
  if (!clock) {
    try {
      clock = new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: zone,
      })
    } catch {
      return false
    }
    if (clocks.size > 128) clocks.clear()
    clocks.set(zone, clock)
  }
  const { weekday, hour, minute } = Object.fromEntries(clock.formatToParts(now).map((p) => [p.type, p.value]))
  const time = hour + ':' + minute
  const days = Array.isArray(profile?.days) ? profile.days : weekdays.slice(1, 6)
  const start = String(profile?.start || '09:00'),
    end = String(profile?.end || '17:00')
  if (start < end) return days.includes(weekday) && time >= start && time < end
  const prior = weekdays[(weekdays.indexOf(weekday) + 6) % 7]
  return (days.includes(weekday) && time >= start) || (days.includes(prior) && time < end)
}
