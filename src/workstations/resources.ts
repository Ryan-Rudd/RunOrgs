import { z } from 'zod'

/** Allocation units are vCPU and MiB. Usage samples are CPU percent (100 per core) and bytes. */
export type Allocation = { cpu: number; memory: number }
const cpu = z.number().min(0.5).max(16).multipleOf(0.5)
const memory = z.int().min(512).max(16384)
export const resourcePolicySchema = z
  .strictObject({
    minCpu: cpu,
    minMemory: memory,
    maxCpu: cpu,
    maxMemory: memory,
    burst: z.boolean(),
    scaling: z.enum(['adaptive', 'fixed']),
    maxIntensive: z.int().min(1).max(8),
  })
  .refine(
    (p) => p.minCpu <= p.maxCpu && p.minMemory <= p.maxMemory,
    'Minimums must fit within the approved maximums.',
  )
export type ResourcePolicy = z.infer<typeof resourcePolicySchema>
export function fixedPolicy(h: Allocation): ResourcePolicy {
  return {
    minCpu: h.cpu,
    maxCpu: h.cpu,
    minMemory: h.memory,
    maxMemory: h.memory,
    burst: false,
    scaling: 'fixed',
    maxIntensive: 1,
  }
}
export function checkResourcePolicy(policy: unknown, h: Allocation) {
  const p = resourcePolicySchema.parse(policy)
  if (p.minCpu > h.cpu || p.minMemory > h.memory || p.maxCpu < h.cpu || p.maxMemory < h.memory)
    throw Error('Preferred resources must be between the minimum and maximum.')
  return p
}
export const hostSafetySchema = z.strictObject({
  reserveCpu: z.number().min(0).max(256).multipleOf(0.5),
  reserveMemory: z.int().min(128).max(1048576),
  minDiskMiB: z.int().min(256).max(1048576),
  maxStarting: z.int().min(1).max(8),
  maxIntensive: z.int().min(1).max(64),
})
export type HostSafety = z.infer<typeof hostSafetySchema>
export const defaultSafety: HostSafety = {
  reserveCpu: 0.5,
  reserveMemory: 512,
  minDiskMiB: 1024,
  maxStarting: 1,
  maxIntensive: 3,
}
export type ResourceHost = {
  at: number
  provider: Allocation
  physical?: Allocation
  availableMemory?: number
  availableCpu?: number
  cpuPercent?: number
  memoryPressure?: 'normal' | 'elevated' | 'critical'
  pressureSource?: string
  diskFreeMiB?: number
  diskTotalMiB?: number
  usable: Allocation
  warning?: string
}
export type Workload =
  | 'idle'
  | 'owner'
  | 'watch'
  | 'build'
  | 'browser'
  | 'app'
  | 'sheet'
  | 'document'
  | 'work'
  | 'failure'
  | 'transfer'
  | 'install'
  | 'media'
export type ResourceSample = {
  at: number
  cpu: number
  memory: number
  storage: number
  oom?: number
  workload: Workload
  limit: Allocation
}
export type ResourceAction = 'dismiss' | 'disable' | 'keep' | 'restore'
export type ResourceAdvice = {
  id: string
  title: string
  evidence: string
  benefit: string
  tradeoff: string
  restart: boolean
  migration: boolean
  expense: string
  proposed?: Allocation
}
export type PoolUsage = Allocation & {
  active: number
  starting: number
  workloads: number
  queued: number
  intensive: number
}
export type ResourceStatus = {
  host?: ResourceHost
  safety: HostSafety
  company: PoolUsage
  global: PoolUsage
  allocated: Allocation
  policy: ResourcePolicy
  waiting?: string
  recent: ResourceSample[]
  advice?: ResourceAdvice
  suppressed: string[]
  latest?: { at: number; reason: string }
  startupMs?: number
  lastActive?: number
  boosts: number
  waits: number
  launches: number
  failures: number
  workload: Workload
  adapting: boolean
  deferred?: string
  sampledAt?: number
}
