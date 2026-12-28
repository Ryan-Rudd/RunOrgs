import type { PlanOptions, ResolvedProfile, Requirements, DesiredWorkstation } from './planTypes'
import { resourcePolicySchema } from './resources'
import type { Hardware } from '../runtime/computer'

const presets = {
  fast: { cpu: 1, memory: 1024, storage: 5, idle: 5, minCpu: 0.5, minMemory: 512, maxCpu: 2, maxMemory: 2048 },
  balanced: {
    cpu: 2,
    memory: 2048,
    storage: 10,
    idle: 10,
    minCpu: 1,
    minMemory: 1024,
    maxCpu: 4,
    maxMemory: 4096,
  },
  powerful: {
    cpu: 4,
    memory: 4096,
    storage: 20,
    idle: 15,
    minCpu: 2,
    minMemory: 2048,
    maxCpu: 8,
    maxMemory: 8192,
  },
}
export function preferredProfile(requirements: Requirements) {
  return requirements.intensity === 'heavy' ? 'powerful' : requirements.intensity === 'light' ? 'fast' : 'balanced'
}
const stop = (reason: string) => ({ reason })
export function allocate(
  profile: ResolvedProfile,
  d: DesiredWorkstation,
  r: Requirements,
  o: PlanOptions,
  mode: Hardware['mode'],
) {
  const policy = o.policy ?? {}
  if (policy.allowedProfiles && !policy.allowedProfiles.includes(profile))
    return stop('Company policy excludes this profile.')
  const p = presets[profile === 'custom' || profile === 'specialized' ? preferredProfile(r) : profile]
  const host = o.host
  const limits = o.limits ?? { active: 2, cpu: 4, memory: 4096, storage: 100 }
  const cores = Math.floor(Math.min(16, limits.cpu, host?.cpu ?? 16) * 2) / 2
  const ram = Math.floor(Math.min(16384, limits.memory, host?.memory ?? 16384))
  const disk = Math.floor(Math.min(1024, limits.storage, host?.storage ?? 1024))
  if (![cores, ram, disk, limits.active].every((n) => Number.isFinite(n) && n > 0))
    return stop('No usable host or company capacity.')
  const minCpu = d.minCpu ?? Math.min(d.cpu ?? p.minCpu, p.minCpu)
  const minMemory = d.minMemory ?? Math.min(d.memory ?? p.minMemory, p.minMemory)
  const maxCpu = d.maxCpu ?? Math.min(cores, Math.max(d.cpu ?? p.cpu, p.maxCpu, minCpu))
  const maxMemory = d.maxMemory ?? Math.min(ram, Math.max(d.memory ?? p.memory, p.maxMemory, minMemory))
  const cpu = d.cpu ?? Math.min(maxCpu, Math.max(minCpu, p.cpu))
  const memory = d.memory ?? Math.min(maxMemory, Math.max(minMemory, p.memory))
  const storage = d.storage ?? Math.max(r.storageGiB, Math.min(disk, p.storage))
  if (storage < r.storageGiB) return stop('Selected storage is below the required ' + r.storageGiB + ' GiB.')
  if (storage > disk) return stop('Storage exceeds the available limit of ' + disk + ' GiB.')
  if (minCpu > cores || maxCpu > cores || cpu > cores)
    return stop('Requires more CPU than the available ' + cores + ' cores.')
  if (minMemory > ram || maxMemory > ram || memory > ram)
    return stop('Requires more memory than the available ' + ram + ' MiB.')
  if (minCpu > cpu || minMemory > memory || cpu > maxCpu || memory > maxMemory)
    return stop('Preferred resources must be between the minimums and maximums.')
  if (policy.allowAdaptive === false && (d.adaptive || d.burst))
    return stop('Company policy prohibits resource scaling.')
  const adaptive = d.adaptive ?? policy.allowAdaptive !== false
  if (!adaptive && d.burst) return stop('Enable adaptive resources before allowing a burst.')
  const resources = resourcePolicySchema.safeParse({
    minCpu,
    minMemory,
    maxCpu,
    maxMemory,
    scaling: adaptive ? 'adaptive' : 'fixed',
    burst: adaptive && (d.burst ?? false),
    maxIntensive: d.maxIntensive ?? 1,
  })
  if (!resources.success) return stop('Resource settings do not fit the available capacity.')
  const { cpuHourlyRate, memoryGiBHourlyRate, maxHourlyCost } = policy
  const priced = cpuHourlyRate !== undefined && memoryGiBHourlyRate !== undefined
  if (
    [cpuHourlyRate, memoryGiBHourlyRate, maxHourlyCost].some(
      (v) => v !== undefined && (!Number.isFinite(v) || v < 0),
    )
  )
    return stop('Invalid compute pricing or budget.')
  const estimate = priced ? cpu * cpuHourlyRate + (memory / 1024) * memoryGiBHourlyRate : undefined
  if (maxHourlyCost !== undefined) {
    if (!priced) return stop('An hourly budget is set but the host rates are unknown.')
    // Validate the full approved ceiling, not just the suggested starting size.
    const peak = resources.data.burst
      ? maxCpu * cpuHourlyRate + (maxMemory / 1024) * memoryGiBHourlyRate
      : estimate!
    if (peak > maxHourlyCost) return stop('This allocation exceeds the configured hourly budget.')
  }
  const hardware: Hardware = {
    mode,
    cpu,
    memory,
    storage,
    idleMinutes: d.idleMinutes ?? p.idle,
    priority: d.priority ?? 5,
  }
  return { hardware, resources: resources.data, estimatedHourlyCost: estimate }
}
