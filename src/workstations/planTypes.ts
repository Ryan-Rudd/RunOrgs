import type { Employee } from '../model'
import type { ComputerLimits, Hardware } from '../runtime/computer'
import type { NetworkPolicy } from './network'
import type { ResourcePolicy } from './resources'

export const environmentIds = ['debian12', 'runorgs', 'ubuntu', 'alpine'] as const
export type EnvironmentId = (typeof environmentIds)[number]
export type Architecture = 'amd64' | 'arm64'
export type Environment = {
  id: EnvironmentId
  name: string
  os: 'debian' | 'ubuntu' | 'alpine'
  version: string
  image: string
  desktop: 'xfce' | 'none'
  architectures: readonly Architecture[]
  apps: readonly string[]
  optionalApps?: readonly string[]
  bundles: readonly string[]
  bundleImages?: Partial<Record<string, string>>
}
export type CatalogEntry = {
  id: string
  name: string
  capabilities: readonly string[]
  dependencies?: readonly string[]
  conflicts?: readonly string[]
  architectures?: readonly Architecture[]
  requiresLicense?: boolean
}
export const profileIds = ['automatic', 'fast', 'balanced', 'powerful', 'specialized', 'custom'] as const
export type WorkstationProfile = (typeof profileIds)[number]
export type ResolvedProfile = Exclude<WorkstationProfile, 'automatic'>
export type DesiredWorkstation = {
  profile: WorkstationProfile
  environment?: EnvironmentId
  desktop?: Environment['desktop']
  apps?: string[]
  bundles?: string[]
  cpu?: number
  memory?: number
  storage?: number
  idleMinutes?: number
  priority?: number
  minCpu?: number
  minMemory?: number
  maxCpu?: number
  maxMemory?: number
  burst?: boolean
  adaptive?: boolean
  maxIntensive?: number
  network?: NetworkPolicy
}
export type RequirementEvidence = {
  key: string
  strength: 'required' | 'preferred'
  source: string
  reason: string
}
export type Requirements = {
  requiredCapabilities: string[]
  optionalCapabilities: string[]
  requiredApps: string[]
  preferredApps: string[]
  formats: string[]
  operatingSystems: string[]
  osVersions: string[]
  architectures: Architecture[]
  desktop: 'required' | 'headless' | 'either'
  browser: boolean
  browserAutomation: boolean
  concurrency: number
  intensity: 'light' | 'regular' | 'heavy'
  storageGiB: number
  network: string[]
  accounts: string[]
  integrations: string[]
  hardware: string[]
  confidence: number
  missing: string[]
  evidence: RequirementEvidence[]
}
export type WorkstationContext = {
  projects?: string[]
  deliverables?: string[]
  recurring?: string[]
  software?: string[]
  websites?: string[]
  formats?: string[]
  integrations?: string[]
  industry?: string
  objective?: string
  stack?: string[]
  complexity?: Requirements['intensity']
  frequency?: 'occasionally' | 'daily' | 'continuous'
  concurrency?: number
  storageGiB?: number
}
export type PlanPolicy = {
  allowedEnvironments?: EnvironmentId[]
  allowedProfiles?: WorkstationProfile[]
  blockedApps?: string[]
  maxHourlyCost?: number
  cpuHourlyRate?: number
  memoryGiBHourlyRate?: number
  allowAdaptive?: boolean
}
export type PlanOptions = {
  desired?: DesiredWorkstation
  revision?: number
  host?: { cpu: number; memory: number; storage?: number; arch?: Architecture }
  limits?: ComputerLimits
  // Omitted means preview. An empty registry means no image is available.
  imageDigests?: Record<string, string>
  measurements?: Record<string, { startupMs: number; samples: number }>
  context?: WorkstationContext
  policy?: PlanPolicy
  network?: NetworkPolicy
  networkRules?: NetworkPolicy[]
  hints?: unknown
  environments?: readonly Environment[]
  catalog?: readonly CatalogEntry[]
  weights?: Partial<Record<'fit' | 'efficiency' | 'startup' | 'compatibility', number>>
}
export type ResolvedWorkstation = {
  version: 1
  revision: number
  profile: ResolvedProfile
  environment: EnvironmentId
  os: Environment['os']
  osVersion: string
  provider: 'docker'
  arch?: Architecture
  desktop: Environment['desktop']
  image: string
  digest?: string
  apps: string[]
  bundles: string[]
  hardware: Hardware
  resources: ResourcePolicy
  network: NetworkPolicy
  networkRules: NetworkPolicy[]
  browser: 'persistent' | 'none'
  security: 'unprivileged'
  persistence: 'private-home'
  storage: { gib: number; enforcement: 'monitored' }
  lifecycle: { mode: Hardware['mode']; idleMinutes: number }
  estimatedHourlyCost?: number
}
export type PlanAlternative = { profile: ResolvedProfile; environment: EnvironmentId; reason: string }
export type WorkstationPlan = {
  version: 1
  revision: number
  desired: DesiredWorkstation
  resolved?: ResolvedWorkstation
  requirements: Requirements
  explanation: string
  confidence: number
  limitations: string[]
  alternatives: PlanAlternative[]
  rejected: PlanAlternative[]
  blocked: string[]
  hints: 'unused' | 'accepted' | 'ignored' | 'unavailable'
}
export type WorkstationEmployee = Pick<Employee, 'name' | 'role' | 'profile' | 'department' | 'schedule'>
export type WorkstationHintInput = {
  capabilities: string[]
  applications: string[]
  profiles: ResolvedProfile[]
  intensity: Requirements['intensity']
}
export type WorkstationAdvisor = (input: WorkstationHintInput, signal: AbortSignal) => Promise<unknown>
