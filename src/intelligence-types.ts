// Owner-facing intelligence records, shared by the renderer and execution service.
export const memoryKinds = [
  'fact',
  'observation',
  'hypothesis',
  'assumption',
  'estimate',
  'result',
  'preference',
  'standard',
  'skill',
  'example',
  'failure',
  'experiment',
  'decision',
  'correction',
] as const
export const memoryCategories = [
  'identity',
  'customers',
  'strategy',
  'brand',
  'operations',
  'economics',
  'preferences',
  'industry',
  'tools',
] as const
export const memoryScopes = ['company', 'department', 'employee', 'conversation'] as const
export type MemoryKind = (typeof memoryKinds)[number]
export type MemoryCategory = (typeof memoryCategories)[number]
export type MemoryScope = (typeof memoryScopes)[number]
export type MemoryEvidence = {
  summary: string
  url?: string
  publishedAt?: number
  retrievedAt?: number
  strength?: 'weak' | 'moderate' | 'strong'
  conflicting?: string
  limitations?: string
  recommendation?: string
}
export type MemorySkill = {
  competency: string
  procedure: string[]
  verification: string[]
  applicability?: string[]
  prerequisites?: string[]
  requiredTools?: string[]
  requiredPermissions?: string[]
  examples?: string[]
  references?: string[]
  tests?: { at: number; result: string; passed: boolean }[]
}
export type MemoryExperiment = {
  objective: string
  method: string
  metric: string
  baseline?: number
  successThreshold: number
  failureThreshold?: number
  direction?: 'increase' | 'decrease'
  budget?: number
  durationDays?: number
  channel?: string
  segment?: string
  offer?: string
  observations?: { at: number; value: number; note?: string }[]
  limitations?: string[]
  conclusion?: string
  recommendation?: string
}
export type MemoryCorrection = {
  original: string
  corrected: string
  reason: string
  inputs?: string
  validation?: string
}
export type MemoryInput = {
  kind: MemoryKind
  title: string
  text: string
  category?: MemoryCategory
  scope: MemoryScope
  target?: string
  source?: string
  confidence?: number
  expiresAt?: number
  verifiedAt?: number
  impact?: string
  evidence?: MemoryEvidence
  skill?: MemorySkill
  experiment?: MemoryExperiment
  correction?: MemoryCorrection
  experimentId?: string
}
export type MemoryRecord = MemoryInput & {
  id: string
  version: number
  author: 'owner' | 'feedback' | 'research' | 'planning'
  created: number
  updated: number
  status: 'pending' | 'approved' | 'revoked' | 'expired'
  conflicts: string[]
  originJobId?: string
  experimentOutcome?: 'planned' | 'met' | 'missed' | 'inconclusive'
  skillStatus?: 'draft' | 'testing' | 'verified' | 'approved' | 'deprecated'
}
export type IntelligenceRequest =
  | { action: 'list' }
  | { action: 'save'; input: MemoryInput; id?: string; expectedVersion?: number }
  | { action: 'approve' | 'revoke' | 'delete'; id: string; expectedVersion: number }
  | { action: 'history'; id: string }
  | { action: 'rollback'; id: string; expectedVersion: number; version: number }
export type IntelligenceResult = { records: MemoryRecord[]; record?: MemoryRecord; history?: MemoryRecord[] }
