import type { Assignment } from '../index'
import type { OptimizationReport } from '../../../src/optimization-types'

// The only values a proposal adapter can select. No user, model, database or
// benchmark text is ever interpolated into the execution prompt.
const refinements = {
  format: {
    instruction:
      'For structured output return the requested fields only, matching spelling, types and missing-value rules. For JSON use one parseable object without Markdown unless another shape is requested.',
    short: 'For JSON, emit raw valid JSON only. Check exact keys, types and missing values.',
    example: 'For example, an absent optional date in a nullable field is null, never a guessed date.',
    rubric: 'Check the output against the requested format before returning it.',
  },
  evidence: {
    instruction:
      'Keep each quantity with its unit and source period. Calculate requested ratios from the supplied figures. Mark unknowns explicitly and separate observations from hypotheses.',
    short: 'Retain units and period. Check derived ratios. Leave missing facts unknown.',
    example: 'For example, an observed delay alone does not establish its cause.',
    rubric: 'Trace each assertion to the input and remove unsupported conclusions.',
  },
  ownership: {
    instruction:
      'Lead with the decision. Retain any named responsible person and deadline with the specific next step. Keep proposed checks distinct from completed work.',
    short: 'Pair the next step with any supplied owner and deadline.',
    example: 'For example, a named reviewer is accountable for a check, not proof it passed.',
    rubric: 'Check who will act, what is pending and when the decision is due.',
  },
  brevity: {
    instruction:
      'Give the requested deliverable directly. Cut repeated background, general advice and process commentary. Keep every requested field and qualification.',
    short: 'Cut filler. Check the length and preserve required fields.',
    example: 'For example, a direct answer can omit a recap of the question.',
    rubric: 'Check length, scope and completeness.',
  },
} as const
export type Issue = keyof typeof refinements
export type Counts = OptimizationReport['deficiencies']
export const benchmarkVersion = 'report-checks-1'
export const catalogVersion = 'reports-1'
export type Strategy = { issue: Issue; style: 'compact' | 'example' }
export function validStrategy(s: unknown): s is Strategy {
  if (!s || typeof s !== 'object') return false
  const { issue, style } = s as Strategy
  return (
    Object.keys(s).length === 2 &&
    typeof issue === 'string' &&
    Object.hasOwn(refinements, issue) &&
    ['compact', 'example'].includes(style)
  )
}
const patterns: Record<Issue, RegExp> = {
  format: /\b(?:format|formatting|pars(?:e|ing|able)|json|schema|fields?|keys?|types?|structured output)\b/i,
  evidence:
    /\b(?:conflicting|observations?|unsupported|source|unobserved|evidence|facts?|assumptions?|units?|hypotheses|accuracy|invented|calculations?|figures?)\b/i,
  ownership:
    /\b(?:ownership|owners?|deadlines?|timelines?|next steps?|accountability|timing|milestones?|responsib\w*|acceptance tests?)\b/i,
  brevity: /\b(?:length|verbose|wordy|words?|concise|long|irrelevant|preamble)\b/i,
}
export function deficiencies(history: readonly (readonly string[])[]): Counts {
  return Object.entries(patterns)
    .map(([issue, pattern]) => ({
      issue,
      count: history.filter((findings) => findings.some((f) => pattern.test(f))).length,
    }))
    .filter((r) => r.count >= 2)
    .sort((a, b) => b.count - a.count)
}
export interface ProposalAdapter {
  propose(counts: Readonly<Counts>, model: string): readonly Strategy[]
}
export const guided: ProposalAdapter = {
  propose(counts, model) {
    const issue = counts[0]?.issue as Issue
    if (!issue || !Object.hasOwn(refinements, issue)) return []
    const compact = /\b(?:[1-7](?:\.\d+)?b|mini|small)\b/i.test(model)
    return [
      { issue, style: compact ? 'compact' : 'example' },
      { issue, style: compact ? 'example' : 'compact' },
    ]
  },
}
export function describe(strategy: Strategy) {
  const item = refinements[strategy.issue]
  const compact = strategy.style === 'compact'
  return {
    instructions: compact ? item.short : item.instruction,
    examples: compact ? [] : [item.example],
    compilerSettings: {
      catalog: catalogVersion,
      style: strategy.style,
      issue: strategy.issue,
      order: compact ? 'last' : 'first',
      rubric: item.rubric,
    },
  }
}
export type Compiled = Assignment & { promptVersion?: string }
export function refine(a: Assignment, s: Strategy, id: string): Compiled {
  if (a.depth < 2 || a.site || !validStrategy(s)) return a
  const { instructions, examples, compilerSettings } = describe(s)
  const rows = a.prompt.split('\n')
  // Prune only redundant, optional method hints. Never trim or replace the
  // guard, format contract, permission instructions, facts or user context.
  const removable = (line: string) =>
    /^(?:Deliver — |Verify — )/.test(line) &&
    !/\b(?:never|only|require|must|avoid|approval|permission|owner|do not|authorized)\b/i.test(line)
  const compact = s.style === 'compact'
  const next = compact ? rows.filter((line) => !removable(line)) : rows.slice()
  // Allocate space for the core instruction first, the illustration next
  // and the additional self-check last. In example mode the self-check
  // precedes the guidance, leaving the original contract at the end.
  const additions = [instructions, ...examples, compilerSettings.rubric]
  for (const [index, line] of additions.entries()) {
    const fits = () => Buffer.byteLength([...next, line].join('\n')) <= a.budget * 3
    if (!fits() && line === instructions) {
      while (!fits() && next.some(removable)) next.splice(next.findLastIndex(removable), 1)
    }
    if (!fits()) {
      if (line === instructions) return a
      continue
    }
    if (compact) next.push(line)
    else next.splice(index === additions.length - 1 ? 0 : index + 1, 0, line)
  }
  const prompt = next.join('\n')
  return { ...a, prompt, estimatedInputTokens: Math.ceil(Buffer.byteLength(prompt) / 3), promptVersion: id }
}

// Public, synthetic training records. No benchmark tasks or answers are
// consumed here. A blank real organization never inherits these findings.
export const history = [
  {
    draft: 'Here is the result. The intake should improve with practice.',
    issues: ['Missing structured fields', 'No evidence for the claim'],
  },
  {
    draft: '```json\n{"amount":"many",}\n```',
    issues: ['Invalid JSON and wrong field types', 'Unsupported quantity'],
  },
  { draft: 'A summary will follow after review.', issues: ['Missing required keys', 'Omitted deadline'] },
]
export function optimizationCandidate(a: Assignment): Compiled {
  const [s] = guided.propose(deficiencies(history.map((x) => x.issues)), a.model ?? '')
  return refine(a, s, catalogVersion + '-' + s.issue + '-' + s.style + '-candidate')
}
