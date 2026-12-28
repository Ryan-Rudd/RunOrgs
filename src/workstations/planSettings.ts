import { z } from 'zod'
import type { Employee } from '../model'
import { networkPolicySchema } from './network'
import { environmentIds, profileIds, type DesiredWorkstation, type WorkstationProfile } from './planTypes'

export const workstationProfiles: { id: WorkstationProfile; name: string; description: string }[] = [
  { id: 'automatic', name: 'Automatic', description: 'Choose a computer for this employee’s responsibilities.' },
  { id: 'fast', name: 'Fast', description: 'Lightweight browsing, research and background tasks.' },
  { id: 'balanced', name: 'Balanced', description: 'A business desktop for documents and multitasking.' },
  { id: 'powerful', name: 'Powerful', description: 'Extra capacity for development and demanding analysis.' },
  {
    id: 'specialized',
    name: 'Specialized',
    description: 'Check a specific software, hardware or operating system requirement.',
  },
  { id: 'custom', name: 'Custom', description: 'Choose applications, resources and an operating environment.' },
]

const cpu = z.number().min(0.5).max(16).multipleOf(0.5)
const memory = z.int().min(512).max(16384)
const ids = z.array(z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)).max(64)
export const desiredWorkstationSchema = z.strictObject({
  profile: z.enum(profileIds),
  environment: z.enum(environmentIds).optional(),
  desktop: z.enum(['xfce', 'none']).optional(),
  apps: ids.optional(),
  bundles: ids.optional(),
  cpu: cpu.optional(),
  memory: memory.optional(),
  storage: z.int().min(1).max(1024).optional(),
  idleMinutes: z.int().min(1).max(1440).optional(),
  priority: z.int().min(0).max(10).optional(),
  adaptive: z.boolean().optional(),
  minCpu: cpu.optional(),
  minMemory: memory.optional(),
  maxCpu: cpu.optional(),
  maxMemory: memory.optional(),
  burst: z.boolean().optional(),
  maxIntensive: z.int().min(1).max(8).optional(),
  network: networkPolicySchema.optional(),
})
const fields = Object.keys(desiredWorkstationSchema.shape) as (keyof DesiredWorkstation)[]
export const workstationKeys = fields.map((k) => 'workstation' + k.charAt(0).toUpperCase() + k.slice(1))
type Profile = Employee['profile']

// The flat profile is also stored in older orgs. Read the legacy presets without
// writing back, changing permissions, or treating existing volumes as new ones.
const legacy: Record<NonNullable<NonNullable<Profile>['desktopPreset']>, DesiredWorkstation> = {
  micro: { profile: 'fast', cpu: 1, memory: 1024 },
  standard: { profile: 'balanced', cpu: 2, memory: 2048 },
  professional: { profile: 'powerful', cpu: 2, memory: 4096 },
  developer: { profile: 'powerful', cpu: 4, memory: 8192 },
}
export function parseWorkstation(profile: Profile) {
  const raw: Record<string, unknown> = { profile: 'automatic' }
  if (profile) {
    if (
      !workstationKeys.some((k) => Object.hasOwn(profile, k)) &&
      profile.desktopPreset &&
      Object.hasOwn(legacy, profile.desktopPreset)
    )
      return desiredWorkstationSchema.safeParse({
        ...legacy[profile.desktopPreset],
        storage: 10,
        idleMinutes: 10,
        adaptive: false,
      })
    for (const [i, k] of workstationKeys.entries()) {
      if (!Object.hasOwn(profile, k)) continue
      const value = profile[k]
      raw[fields[i]] = value
      if (fields[i] === 'network' && typeof value === 'string' && value.length <= 32768) {
        try {
          raw.network = JSON.parse(value)
        } catch {
          /* Schema rejects malformed policy text. */
        }
      }
    }
  }
  return desiredWorkstationSchema.safeParse(raw)
}

// The editor needs a safe starting point for invalid imports. The planner uses
// the strict parser above and blocks dispatch until the owner repairs them.
export function readWorkstation(profile?: Profile): DesiredWorkstation {
  const result = parseWorkstation(profile)
  return result.success ? result.data : { profile: 'automatic' }
}

export function applyWorkstation(profile: Profile, desired: DesiredWorkstation): NonNullable<Profile> {
  const parsed = desiredWorkstationSchema.parse(desired)
  const next: NonNullable<Profile> = { ...profile }
  for (const [i, k] of workstationKeys.entries()) {
    const value = parsed[fields[i]]
    if (value === undefined) delete next[k]
    else if (Array.isArray(value)) next[k] = [...new Set(value)]
    else next[k] = typeof value === 'object' ? JSON.stringify(value) : value
  }
  return next
}
