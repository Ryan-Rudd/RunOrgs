// Use IANA wall-clock dates for daily / weekly routines. Shorter periods are elapsed minutes.
const day = 86_400_000
export function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return !!zone
  } catch {
    return false
  }
}

function wallTime(ms: number, zone: string) {
  const fields = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ms)
  const part = (unit: string) => Number(fields.find((v) => v.type === unit)?.value)
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'))
}

export function zonedInput(ms: number, zone: string) {
  return Number.isFinite(ms) && validZone(zone) ? new Date(wallTime(ms, zone)).toISOString().slice(0, 16) : ''
}

// Try offsets on both sides of a transition. Fall-back repeats fire once at the earlier instant.
// A nonexistent local time is skipped, never silently moved to the wrong hour.
function instant(wall: number, zone: string) {
  for (const reference of [wall - day, wall + day]) {
    const ts = wall - (wallTime(reference, zone) - reference)
    if (wallTime(ts, zone) === wall) return ts
  }
  return NaN
}

export function fromZonedInput(value: string, zone: string) {
  const wall = Date.parse(value + 'Z')
  if (!Number.isFinite(wall) || !validZone(zone)) return NaN
  return instant(wall, zone)
}

export function nextDue(due: number, interval: number, now: number, zone?: string) {
  if (due > now) return due
  if (!interval) throw Error('Missing interval.')
  if (!zone || interval % day) return due + interval * (1 + Math.floor((now - due) / interval))
  const start = wallTime(due, zone)
  const periods = Math.max(1, Math.floor((wallTime(now, zone) - start) / interval))
  for (let n = periods; n < periods + 4; n++) {
    const result = instant(start + n * interval, zone)
    if (result > now) return result
  }
  throw Error('Could not determine the next local start.')
}
