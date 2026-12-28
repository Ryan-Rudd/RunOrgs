export const temporaryTasks = {
  'check-csv': { label: 'Check CSV row widths', extension: 'csv' },
  'check-python': { label: 'Check Python syntax', extension: 'py' },
  'check-json': { label: 'Validate JSON structure', extension: 'json' },
} as const
export type TemporaryTask = keyof typeof temporaryTasks
export type TemporaryCommand =
  | { op: 'temporary'; action: 'run'; task: TemporaryTask; fileId: string; version: number; retain?: boolean }
  | { op: 'temporary'; action: 'list' }
  | { op: 'temporary'; action: 'release' | 'retry' | 'keep'; id: string }
export type TemporaryRecord = {
  id: string
  task: TemporaryTask
  created: number
  state: 'processing' | 'pending' | 'retained' | 'secondary' | 'released' | 'failed'
  expires?: number
  artifactId?: string
  artifactName?: string
  bytes?: number
}
export type TemporaryResult = { temporary?: TemporaryRecord; temporaryHistory?: TemporaryRecord[] }
