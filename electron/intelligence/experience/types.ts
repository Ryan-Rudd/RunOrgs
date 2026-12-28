export type ProfessionalExample = {
  id: string
  title: string
  domain: string
  matches: string[]
  good: string
  poor: string
  why: string
  defect: string
  lesson: string
  limitation: string
}

export type SourceReference = { publisher: string; url: string }
export type BusinessCaseStudy = {
  id: string
  title: string
  domain: string
  matches: string[]
  industry: string
  businessStage: string
  resourceProfile: string
  situation: string
  originalProblem: string
  constraints: string[]
  decisions: string[]
  alternatives: string[]
  observedResults: string[]
  possibleExplanations: string[]
  confoundingFactors: string[]
  applicableLessons: string[]
  inappropriateApplications: string[]
  evidence: SourceReference[]
  confidence: string
}

export type IndustryPack = {
  id: string
  title: string
  domain: string
  matches: string[]
  buyer: string
  terminology: string[]
  steps: string[]
  checks: string[]
  lesson: string
  limitation: string
  evidence: SourceReference[]
}

export type ExperienceInput = {
  text: string
  domain: string
  role: string
  context?: string
  stage?: string
  depth: number
  disabled?: string[]
  // Optional, supplied only after authorization for the current company.
  availableBudget?: number
  companySize?: number
  channel?: string
  customer?: string
  preferences?: string[]
  standard?: string
  history?: Record<string, { reviewed: number; accepted: number }>
}
export type ExperienceHint = {
  id: string
  kind: 'case' | 'example' | 'industry'
  title: string
  reason: string
  lesson: string
  limitation: string
  source?: string
}
