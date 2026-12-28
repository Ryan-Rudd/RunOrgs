import type { Approval, Org, Employee, Item } from '../../src/model'

export type RuntimeId = 'hermes' | 'local'
export type RuntimeQuality = 'fast' | 'balanced' | 'thorough'
export type RuntimeDescription = {
  id: RuntimeId
  name: string
  version: string
  ready: boolean
  reason?: string
  platforms: string[]
  models: string
  tools: string
  streaming: boolean
  sessions: string
  cost: string
  authentication: string
  computer: string
  cancellation: string
  limitations: string
}
export type RuntimeCatalog = {
  adapters: RuntimeDescription[]
  fallback?: { model: string; endpoint: string; digest: string; company?: boolean }
}

export type LiveJob = {
  id: string
  taskId: string
  orgId: string
  employeeId: string
  conversationId: string
  text: string
  title: string
  created: number
  updated: number
  parentId?: string
  projectId?: string
  work?: {
    mode: 'analysis' | 'review' | 'revision'
    after: string[]
    batch: string
    required?: string[]
    sources?: { id: string; digest: string; characters: number }[]
  }
  deadline?: number
  scheduleId?: string
  routineScope?: string
  routineTurns?: number
  routineDesktop?: boolean
  budgetHeld?: boolean
  status: 'queued' | 'running' | 'failed' | 'cancelled' | 'completed' | 'waiting' | 'blocked'
  result?: string
  queueReason?: string
  summary?: string
  error?: string
  partial?: string
  knowledge?: string
  usage?: number
  breakdown?: { input: number; output: number; cacheRead?: number }
  attempt: number
  depends?: string
  artifact?: { name: string; text: string }
  desktop?: {
    stage:
      | 'browsing'
      | 'appControl'
      | 'signin'
      | 'resumed'
      | 'assigned'
      | 'research'
      | 'review'
      | 'returned'
      | 'shared'
      | 'opened'
      | 'document'
      | 'saved'
      | 'application'
    id?: string
    name?: string
    recipient?: string
    note?: string
    revision?: string
    interrupted?: boolean
    loginOrigin?: string
    returnDestination?: string
    // Public URL and search terms come from the original assignment. Never persist a live observation.
    publicCheckpoint?: { stamp: string; until: number; restored?: boolean }
    sheet?: string
    steps?: number
  }
  model?: string
  runtime?: RuntimeId
  runtimePolicy?: string
  runtimeOverride?: RuntimeId
  runtimeReason?: string
  runtimeQuality?: RuntimeQuality
  runtimeFallback?: 'local'
  revision?: number
  researchRead?: boolean
  siteOrigin?: string
  needsReview?: boolean
  localOnly?: boolean
  source: 'owner' | 'schedule' | 'employee'
  due: number
  priority: number
  lease?: number
  started?: number
  attemptId?: string
  route: string
}
export type ExecutionOrg = Pick<
  Org,
  'id' | 'name' | 'settings' | 'timezone' | 'policies' | 'autonomy' | 'paused' | 'objective'
> & { employees: Employee[]; knowledge?: Item[] }
export const modelIdPattern = /^[\w.\-/:@+]+$/
export const reasoningEfforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type ReasoningEffort = (typeof reasoningEfforts)[number]

export type Connection = {
  reasoningEffort?: ReasoningEffort
  /** Opaque credential binding. Never derived from an API key. */
  connectionId?: string
  provider: string
  model: string
  endpoint?: string
  ready: boolean
  vision?: boolean
  verifiedAt?: number
  localDigest?: string
}
export type EventRow = {
  seq: number
  id: string
  version: 1
  orgId: string
  taskId?: string
  employeeId?: string
  conversationId?: string
  type: string
  at: number
  detail: string
}
export type Review = Approval & { orgId: string }
export type Snapshot = {
  jobs: LiveJob[]
  reviews: Review[]
  events: EventRow[]
  cursor: number
  session: string
  full: boolean
}
export type Schedule = {
  routine?: import('./routine').Routine
  id: string
  orgId: string
  employeeId: string
  text: string
  due: number
  interval: number
  missed: 'skip' | 'once'
  enabled: boolean
  route?: string
}
export type Stats = {
  uptime: number
  rss: number
  free: number
  total: number
  load: number
  workers: number
  queued: number
  identities: number
  maxWorkers: number
  dailyLimit: number
  calls: number
  tokens: number
  stopped: boolean
  remote: boolean
}
export const methods = [
  'adapters',
  'localFallback',
  'discover',
  'install',
  'config',
  'configure',
  'models',
  'workstationHost',
  'inheritProvider',
  'disconnect',
  'oauth',
  'aws',
  'browser',
  'drive',
  'computer',
  'intelligence',
  'budget',
  'enqueue',
  'control',
  'emergency',
  'decision',
  'snapshot',
  'health',
  'limits',
  'schedule',
  'schedules',
  'pauseRoutine',
  'unschedule',
  'openDevice',
  'choose',
] as const
export type Method = (typeof methods)[number]
