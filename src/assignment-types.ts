// Owner-facing projections. All redaction and access checks happen in the service.
export type LibraryItem = {
  id: string
  kind: string
  title: string
  domain: string
  applicability: string[]
  steps: string[]
  checks: string[]
  examples: string[]
}

export type AssignmentDetails = {
  objective: string
  approach: string
  expertise: string[]
  deliverables: string[]
  verification: string[]
  specification: string
  prompt: string
  judgment?: string[]
  examples?: string[]
  alternatives?: string[]
  quality?: string[]
  route?: string[]
  promptVersion?: string
  structured?: boolean
  selectedAt?: number
  depth?: string
  questions?: string[]
  references?: string[]
  reviews?: {
    title: string
    summary: string
    status: string
    checks?: string[]
    at?: number
  }[]
  artifacts?: {
    name: string
    fileId?: string
    path?: string
    driveId?: string
    employeeId?: string
    at?: number
    text?: string
    mime?: string
  }[]
  feedback?: { at: number; text: string }[]
}
