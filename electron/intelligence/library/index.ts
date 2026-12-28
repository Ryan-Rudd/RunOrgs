import { register, type IntelligencePrinciple } from './schema'
import { reasoning } from './reasoning'
import { strategy } from './strategy'
import { startup } from './startup'
import { operations } from './operations'
import { specialties } from './specialties'
import { classify, overlap } from './signals'

export { principleSchema, type IntelligencePrinciple } from './schema'
export const principles = register([...reasoning, ...strategy, ...startup, ...operations, ...specialties])

export type SelectionInput = {
  text: string
  role: string
  domain: string
  stage?: string
  context?: string
  risk: 'low' | 'medium' | 'high'
  limit: number
  disabled?: string[]
  preferred?: string[]
  // Optional bounded scores from an authorized retriever or model. No text is accepted as guidance.
  semantic?: Readonly<Record<string, number>>
  relevance?: Readonly<Record<string, number>>
  tokenBudget?: number
}
export type PrincipleChoice = {
  id: string
  name: string
  kind: 'primary' | 'supporting' | 'conditional' | 'excluded'
  reason: string
  procedure: string[]
  checks: string[]
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const contains = (text: string, phrase: string) => text.includes(' ' + phrase + ' ')
const stop = new Set([
  'with',
  'this',
  'have',
  'your',
  'from',
  'about',
  'what',
  'when',
  'that',
  'into',
  'make',
  'should',
  'will',
  'more',
  'than',
  'work',
  'their',
  'each',
  'them',
])
const words = (s: string) =>
  normalize(s)
    .split(' ')
    .filter((w) => w.length > 3 && !stop.has(w))
    .map((w) => w.replace(/s$/, ''))
const byId = new Map(principles.map((p) => [p.id, p]))
const indexed = principles.map((p) => {
  const a = p.applicability
  const name = normalize(p.name)
  const terms = a.triggerConditions.map(normalize)
  const topical = [name, ...terms].map(words).filter((t) => t.length >= 2)
  return {
    p,
    name,
    terms,
    topical,
    avoid: a.exclusionConditions.map(normalize),
    evidence: new Set(words(a.requiredInputs.join(' '))),
  }
})
const related: Record<string, string[]> = {
  business: ['startup', 'strategy'],
  design: ['product', 'marketing'],
  software: ['product', 'operations'],
  finance: ['finance'],
  operations: ['operations'],
  sales: ['sales'],
  marketing: ['marketing'],
  research: ['reasoning', 'bias'],
}
const direct =
  /\b(?:typos?|misspell\w*|spelling|punctuation|capitalization|grammar only|file name|font size|button colou?r|button label|button text|hex code)\b|^(?:please )?(?:retrieve|open|rename|copy|fetch|find|show) (?:the |my |an? )?(?:existing |saved )?(?:document|spreadsheet|invoice|file|pdf|report)\b|^(?:what is |calculate |compute )?[\d.,+*/%$\s-]+[?!.]*$/i
const intent = /\b(?:apply|use|explain|compare|assess|evaluate|analy[sz]e|calculate|compute|model|review|audit)\b/
const exclusions =
  /\b(no (data|numbers|records|evidence|history|cohorts?|sales|revenue|customers?)|missing (data|records|inputs)|without (data|evidence|records)|unknown costs?)\b/
const clamp = (v: number | undefined) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0
const redundant = (a: IntelligencePrinciple, b: IntelligencePrinciple) =>
  a.relationships.conflictingPrinciples.includes(b.id) ||
  b.relationships.conflictingPrinciples.includes(a.id) ||
  overlap.some((group) => group.includes(a.id) && group.includes(b.id))

export function selectPrinciples(q: SelectionInput): PrincipleChoice[] {
  const limit = Number.isFinite(q.limit) ? Math.min(12, Math.floor(q.limit)) : 0
  const raw = q.text.slice(0, 16000).trim()
  if (limit < 1 || !raw || direct.test(raw)) return []
  const phrase = normalize(raw)
  const text = ' ' + phrase + ' '
  const tokens = new Set(words(phrase))
  const context = ' ' + normalize((q.context ?? '').slice(0, 12000)) + ' '
  const observed = new Set(words(context + text))
  const role = ' ' + normalize(q.role) + ' '
  const stage = normalize(q.stage ?? '')
  const early = /\b(early|idea|startup|discovery|prelaunch|pre launch|pre revenue)\b/.test(stage)
  const settled =
    /\b(already decided|informed decision|settled decision|no prototype|skip the mvp|no mvp|i understand.*(?:proceed|full|complete version|anyway))\b/.test(
      phrase + context,
    )
  const signals = classify(phrase)
  const candidates = []
  for (const item of indexed) {
    const { p, name, terms, topical, avoid, evidence } = item
    const method = signals.get(p.id)
    const named = contains(text, name)
    const trigger = terms.find((t) => contains(text, t))
    const requested = named && (phrase === name || intent.test(phrase))
    const fuzzy = topical.some((t) => t.length >= 2 && t.every((w) => tokens.has(w)))
    const risk =
      q.risk === 'high' &&
      p.id === 'inversion' &&
      /\b(decid\w*|choos\w*|plan\w*|assess\w*|evaluat\w*|launch\w*|commit\w*|invest\w*|introduc\w*|releas\w*)\b/.test(
        phrase,
      )
    const semantic = clamp(q.semantic?.[p.id])
    if (!method && !named && !trigger && !fuzzy && !risk && semantic < 0.85) continue
    if (p.category === 'bias' && !method && !named && !trigger && !fuzzy) continue
    const avoidTask = avoid.some((t) => contains(text, t))
    const negative = [name, ...terms].some((t) =>
      ['skip ', 'without ', 'avoid ', 'exclude ', 'do not use ', 'dont use '].some((prefix) =>
        contains(text, prefix + t),
      ),
    )
    const blocked =
      avoidTask ||
      negative ||
      q.disabled?.includes(p.id) ||
      (settled &&
        ['prototype-testing', 'minimum-viable-products', 'concierge-mvps', 'pivot-versus-persevere'].includes(
          p.id,
        ))
    const matchesEvidence = [...evidence].filter((w) => observed.has(w)).length
    const employee = p.applicability.departments.some((d) => contains(role, d))
    const fitsDomain = related[q.domain]?.includes(p.category)
    const business = terms.some((t) => contains(context, t)) || contains(context, name)
    const stageMatch = p.applicability.businessStages.some(
      (s) => normalize(s) === stage || (early && ['early', 'idea', 'prelaunch', 'startup'].includes(s)),
    )
    const preference = q.preferred?.includes(p.id)
    const cue = trigger ?? name
    const score =
      (requested
        ? 90
        : trigger === phrase
          ? 72
          : method
            ? method.score
            : trigger
              ? 43
              : named
                ? 36
                : risk
                  ? 35
                  : fuzzy
                    ? 24
                    : 15) +
      (method && trigger ? 4 : 0) +
      (employee ? 5 : 0) +
      (fitsDomain ? 4 : 0) +
      (business ? 4 : 0) +
      (stageMatch ? 4 : 0) +
      (risk ? 9 : 0) +
      Math.min(3, matchesEvidence) +
      (preference ? 8 : 0) +
      5 * semantic +
      6 * clamp(q.relevance?.[p.id]) -
      Math.min(3, p.execution.procedure.length / 5)
    const needsData = p.execution.calculations.length && exclusions.test(text + context)
    const premature = early && p.applicability.businessStages.length && !stageMatch && !requested
    const deferred = needsData
      ? 'First obtain ' + p.applicability.requiredInputs[0]
      : premature
        ? 'Revisit once the business reaches ' + p.applicability.businessStages[0] + ' stage.'
        : ''
    const reason = requested
      ? 'The assignment asks for this method.'
      : (method?.reason ??
        (risk
          ? 'Check exposure before a consequential commitment.'
          : trigger || named || fuzzy
            ? 'The task concerns ' + cue + '.'
            : 'Related task retrieved by the semantic index.'))
    candidates.push({
      p,
      score,
      blocked,
      deferred,
      reason: reason + (employee ? ' Relevant to this role.' : stageMatch ? ' Fits the business stage.' : ''),
    })
  }
  const chosen: IntelligencePrinciple[] = []
  const active: PrincipleChoice[] = []
  const excluded: PrincipleChoice[] = []
  let remaining = Number.isFinite(q.tokenBudget) ? Math.max(0, Number(q.tokenBudget)) * 3 : Infinity
  for (const candidate of candidates.sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id))) {
    const { p, blocked, reason, deferred } = candidate
    const duplicate = chosen.find((other) => redundant(p, other))
    const procedure = [...p.execution.procedure, ...p.execution.calculations]
    const checks = [...p.evaluation.validationChecks]
    for (const id of p.relationships.prerequisitePrinciples) {
      const prerequisite = byId.get(id)
      if (prerequisite)
        checks.push(
          'Verify ' +
            prerequisite.name.toLowerCase() +
            ' using ' +
            prerequisite.applicability.requiredInputs[0] +
            '.',
        )
    }
    const cost = Buffer.byteLength([p.name, ...procedure, ...checks].join('\n'))
    const why = blocked
      ? 'Outside the requested scope or excluded by policy.'
      : duplicate
        ? 'Overlaps with ' + duplicate.name + '.'
        : active.length >= limit || cost > remaining
          ? 'Lower priority within the available budget.'
          : ''
    if (why) {
      if (excluded.length < 2)
        excluded.push({ id: p.id, name: p.name, kind: 'excluded', reason: why, procedure: [], checks: [] })
      continue
    }
    const kind = deferred ? 'conditional' : chosen.length ? 'supporting' : 'primary'
    active.push({ id: p.id, name: p.name, kind, reason: deferred || reason, procedure, checks })
    if (!deferred) chosen.push(p)
    remaining -= cost
  }
  return [...active, ...excluded]
}
