/** Owner-facing optimization summaries. Never carries training samples or holdout answers. */
export type EvaluationMetrics = {
  quality: number
  correctness: number
  usefulness: number
  reliability: number
  corrections: number
  unauthorized: number
  latencyMs: number
  tokens: number
  cost: number | null
}
export type OptimizationResult = {
  split: 'validation' | 'holdout'
  count: number
  baseline: EvaluationMetrics
  candidate: EvaluationMetrics
  reasons: string[]
}
export type PromptVersion = {
  id: string
  family: string
  version: string
  modelFamily: string
  provider: string
  taskCategory: string
  instructions: string
  examples: string[]
  compilerSettings: Record<string, string | boolean | number>
  parentVersion?: string
  changeReason: string
  evaluationResults: OptimizationResult[]
  benchmarkVersion: string
  status: 'candidate' | 'testing' | 'approved' | 'active' | 'rejected' | 'retired'
  created: number
  note?: string
}
export type OptimizationReport = {
  versions: PromptVersion[]
  deficiencies: { issue: string; count: number }[]
}
export type OptimizationRequest = { action: 'optimization' } & (
  | { operation?: 'list' }
  | { operation: 'activate' | 'rollback'; id: string }
  | { operation: 'propose'; provider: string; model: string }
)
