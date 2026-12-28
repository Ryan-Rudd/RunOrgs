import type { LibraryItem } from '../../../src/assignment-types'
import { caseStudies } from './cases'
import { examples } from './examples'
import { industryPacks } from './industries'
import type { ExperienceInput, ExperienceHint, SourceReference } from './types'
export { caseStudies, examples, industryPacks }
export type {
  ExperienceHint,
  ExperienceInput,
  BusinessCaseStudy,
  ProfessionalExample,
  IndustryPack,
} from './types'

const citations = (refs: SourceReference[]) => refs.map((r) => 'Source · ' + r.publisher + ' · ' + r.url)
export function experienceModules(): LibraryItem[] {
  return [
    ...caseStudies.map((c) => ({
      id: c.id,
      kind: 'case',
      title: c.title,
      domain: c.domain,
      applicability: [c.industry, c.businessStage, c.resourceProfile, ...c.matches],
      steps: [
        c.situation,
        c.originalProblem,
        ...c.constraints.map((s) => 'Constraint · ' + s),
        ...c.decisions,
        ...c.observedResults.map((s) => 'Reported result · ' + s),
      ],
      checks: [...c.confoundingFactors, ...c.inappropriateApplications, c.confidence],
      examples: [
        ...c.applicableLessons,
        ...c.alternatives.map((s) => 'Alternative to test · ' + s),
        ...c.possibleExplanations.map((s) => 'Possible mechanism · ' + s),
        ...citations(c.evidence),
      ],
    })),
    ...examples.map((e) => ({
      id: e.id,
      kind: 'example',
      title: e.title,
      domain: e.domain,
      applicability: [...e.matches],
      steps: [e.lesson],
      checks: [e.why, e.defect, e.limitation],
      examples: ['Original illustration · ' + e.good, 'Weak version · ' + e.poor],
    })),
    ...industryPacks.map((p) => ({
      id: p.id,
      kind: 'industry',
      title: p.title,
      domain: p.domain,
      applicability: [p.buyer, ...p.matches],
      steps: [...p.steps],
      checks: [...p.checks, p.limitation],
      examples: [...p.terminology, p.lesson, ...citations(p.evidence)],
    })),
  ]
}

const normalize = (s: string) =>
  ' ' +
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim() +
  ' '
const contains = (s: string, phrase: string) =>
  s.includes(normalize(phrase)) || s.includes(normalize(phrase).trimEnd() + 's ')
const narrow =
  /^\s*(?:please )?(?:rename|replace|correct|edit|change|fix|move|adjust)\b.{0,45}\b(?:typo|spelling|button|label|heading|punctuation|color|text|link|padding)\b/i
const limited =
  /\b(?:bootstrap\w*|low cost|limited (?:cash|staff|budget)|solo|small (?:business|team|company)|no funding|self funded|tight budget)\b/
const signals = [
  /\b(?:saas|api|software|developer|engineer|technical)\b/,
  /\b(?:founder|startup|early|discovery|pilot|launch|idea)\b/,
  /\b(?:expand|growth|scale|scaling|hire|operations)\b/,
  /\b(?:consumer|household|parent|homeowner|local|residential)\b/,
  /\b(?:businesses|procurement|enterprise|b2b|wholesale|buyer)\b/,
  /\b(?:conversion|email|outbound|inbound|website|landing page|advertising|marketing)\b/,
  /\b(?:design|designer|creative|brand|visual|typography|photography)\b/,
  /\b(?:finance|pricing|profit|cash|cost|economics|cfo)\b/,
  /\b(?:accessibility|accessible|compliance|evidence|audit|verified|professional)\b/,
]
type Candidate = Omit<ExperienceHint, 'reason'> & {
  domain: string
  matches: string[]
  profile: string
  lean?: boolean
}
const candidates: Candidate[] = [
  ...caseStudies.map((c) => ({
    id: c.id,
    kind: 'case' as const,
    title: c.title,
    domain: c.domain,
    matches: c.matches,
    profile: normalize(
      [c.industry, c.businessStage, c.resourceProfile, c.originalProblem, ...c.matches].join(' '),
    ),
    lean: limited.test(normalize(c.resourceProfile)),
    lesson: c.applicableLessons[0],
    limitation: c.inappropriateApplications[0],
    source: c.evidence[0].url,
  })),
  ...industryPacks.map((p) => ({
    id: p.id,
    kind: 'industry' as const,
    title: p.title,
    domain: p.domain,
    matches: p.matches,
    profile: normalize([p.title, p.buyer, ...p.matches].join(' ')),
    lesson: p.lesson,
    limitation: p.limitation,
    source: p.evidence[0].url,
  })),
  ...examples.map((e) => ({
    id: e.id,
    kind: 'example' as const,
    title: e.title,
    domain: e.domain,
    matches: e.matches,
    profile: normalize([e.title, e.why, e.good, ...e.matches].join(' ')),
    lesson: e.lesson,
    limitation: e.limitation,
  })),
]

// The request must supply a concrete match. Profile hints can reorder a match
// but cannot inject unrelated examples, private context or permissions.
export function retrieveExperience(input: ExperienceInput): ExperienceHint[] {
  const { text, domain, depth } = input
  if (!Number.isFinite(depth) || depth < 2 || !text.trim() || (text.length < 160 && narrow.test(text))) return []
  const disabled = new Set(input.disabled)
  const query = normalize(text.slice(0, 16000))
  const context = normalize(
    [
      input.context?.slice(0, 4000),
      input.role,
      input.stage,
      input.customer,
      input.channel,
      input.standard,
      ...(input.preferences ?? []),
    ].join(' '),
  )
  const lean =
    limited.test(query + context) ||
    (input.availableBudget !== undefined && input.availableBudget < 5000) ||
    (input.companySize !== undefined && input.companySize < 10)
  const ranked = candidates
    .flatMap(({ domain: area, matches, profile, lean: small, ...hint }) => {
      if (disabled.has(hint.id) || disabled.has(hint.kind)) return []
      const hits = matches.filter((m) => contains(query, m)).sort((a, b) => b.length - a.length)
      if (!hits.length) return []
      const reasons = [hits[0]]
      let score = Math.min(4, hits.length) * 3 + Math.min(3, hits[0].split(' ').length)
      if (area === domain) score += 2
      if (hint.kind === 'example') score += 2
      if (lean && small) {
        score += 4
        reasons.push('limited resources')
      }
      if (input.stage && contains(profile, input.stage)) {
        score += 2
        reasons.push('similar stage')
      }
      score += Math.min(3, signals.filter((s) => s.test(query + context) && s.test(profile)).length)
      if (matches.some((m) => contains(context, m))) score++
      // Optional, company-scoped human outcomes only. A few votes have little influence.
      const outcome = input.history?.[hint.id]
      if (
        outcome &&
        Number.isSafeInteger(outcome.reviewed) &&
        Number.isSafeInteger(outcome.accepted) &&
        outcome.reviewed > 0 &&
        outcome.accepted >= 0 &&
        outcome.accepted <= outcome.reviewed
      )
        score += ((outcome.accepted * 2 - outcome.reviewed) * 3) / (outcome.reviewed + 5)
      return [{ score, hint: { ...hint, reason: 'Matched ' + reasons.join(' · ') } }]
    })
    .sort((a, b) => b.score - a.score || a.hint.id.localeCompare(b.hint.id))
  const selected: ExperienceHint[] = []
  for (const { hint } of ranked) {
    if (selected.some((r) => r.kind === hint.kind)) continue
    selected.push(hint)
    if (selected.length >= Math.min(3, Math.floor(depth) - 1)) break
  }
  return selected
}
