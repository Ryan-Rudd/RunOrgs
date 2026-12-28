import { assessUsefulness } from './quality'
import type { Assignment } from './index'

type Criterion = [dimension: string, weight: number, signal: RegExp]
const evidence: Criterion = [
  'Traceable evidence or an explicit gap',
  20,
  /according to|evidence|assum|source|unverified|unknown|https:\/\/|records?|need (?:the|your)|not (?:yet )?verified|supplied|provided/i,
]
const customer: Criterion = [
  'Buyer and problem',
  15,
  /buyer|user|audience|customer|client|operator|purchaser|segment|pain|need|problem|current/i,
]
const validation: Criterion = [
  'Validation and decision',
  15,
  /pilot|validat|test|measure|threshold|experiment|stop if|reject|check|compare/i,
]
const money: Criterion = [
  'Financial reasoning',
  10,
  /cost|revenue|profit|cash|margin|price|pricing|\$|economics|spend/i,
]
const risk: Criterion = [
  'Risk and limitations',
  10,
  /risk|limit|uncertain|failure|could|unless|assum|unverified|unknown|constraint|sensitive/i,
]
const next: Criterion = [
  'Executable next step',
  10,
  /first|next|step|owner|week|day|start|milestone|phase|please|call|contact|reply|request/i,
]
const objective: Criterion = [
  'Intended outcome',
  15,
  /goal|objective|so that|outcome|improve|reduce|increase|help|enable|decision/i,
]
const delivered: Criterion = ['Specific content', 10, /\b\w{4,}\b(?:\W+\w+){12}/i]
const ux: Criterion = [
  'Interaction and accessibility',
  15,
  /keyboard|mobile|responsive|contrast|accessib|validation|navigation/i,
]
const source: Criterion = [
  'Source or explicit attribution',
  15,
  /https:\/\/|source|attributed|provided|unverified|no (?:verified |current )?(?:source|data)|not verified|owner/i,
]
const action: Criterion = [
  'Conversion path',
  20,
  /call|contact|quote|book|request|signup|sign up|register|reply|schedule|order|click/i,
]
const audience: Criterion = ['Reader relevance', 20, /\byou\b|\byour\b|audience|reader|decision.maker|customer/i]
const craft: Criterion = ['Visual hierarchy', 15, /type|grid|layout|hierarchy|spacing|composition|contrast/i]
const scope: Criterion = [
  'Bounded scope',
  20,
  /scope|requirements?|must|include|exclude|boundar|only|constraints?|out.of.scope/i,
]
export const rubrics: Record<string, Criterion[]> = {
  business: [
    customer,
    evidence,
    validation,
    ['Differentiation', 10, /alternative|differ|instead|advantage|unique|compet|workaround/i],
    ['Distribution', 15, /channel|sales|outreach|distribut|acquisition|referral|partner|reach/i],
    money,
    risk,
    next,
  ],
  research: [
    source,
    evidence,
    ['Coverage', 15, /compared|compare|both|across|alternative|multiple|against|contrast|versus/i],
    objective,
    risk,
    delivered,
  ],
  design: [
    objective,
    craft,
    delivered,
    ux,
    validation,
    ['Mobile', 10, /mobile|phone|responsive/i],
    ['Performance', 5, /performance|latency|loading|speed/i],
    ['Maintainability', 5, /source|maintain|editable/i],
  ],
  software: [
    scope,
    validation,
    risk,
    ['Data integrity', 15, /schema|integrity|migration|storage|backup|data|persist/i],
    ['Failure recovery', 15, /error|recover|rollback|retry|fault|timeout|fail/i],
    next,
  ],
  documents: [audience, delivered, source, next],
  presentation: [audience, craft, source, ['Decision requested', 20, /decision|approve|ask|request|recommend/i]],
  finance: [
    evidence,
    money,
    ['Unit and time basis', 20, /period|unit|month|annual|year|per |quarter/i],
    ['Sensitivity', 20, /scenario|sensitiv|break.even|parity|vary|range|base case/i],
    risk,
    validation,
  ],
  graphic: [craft, ux, ['Placement and crop', 20, /format|aspect|placement|crop|canvas/i], audience],
  marketing: [
    audience,
    action,
    validation,
    ['Channel and offer', 20, /channel|offer|ad |creative|headline|campaign|message/i],
  ],
  sales: [customer, action, money, ['Objections', 20, /concern|objection|risk|alternative|hesitation|why/i]],
  communication: [audience, next, delivered],
  product: [customer, scope, ux, validation, risk],
  operations: [
    scope,
    next,
    ['Handoff', 20, /owner|responsible|handoff|assign|role|escalat/i],
    ['Exceptions', 20, /exception|unless|if |when |failure/i],
    validation,
  ],
  brand: [audience, craft, ['Distinctiveness', 20, /distinct|avoid|different|contrast|voice/i], ux],
  general: [delivered],
}
export function rubricFor(domain: string, text: string) {
  for (const [pattern, key] of [
    [/presentation|slides?|pitch deck/i, 'presentation'],
    [/brand identity|logo system/i, 'brand'],
    [/illustration|poster|graphic design/i, 'graphic'],
    [/customer (?:letter|email|message)|onboarding email/i, 'communication'],
    [/product spec|requirements document/i, 'product'],
  ] as const)
    if (pattern.test(text)) return key
  return Object.hasOwn(rubrics, domain) ? domain : 'general'
}
export function evaluate(
  a: Assignment,
  output: string,
  original: string,
  sources: string[],
  weights: Record<string, number> = {},
  context = '',
  delivered?: boolean,
) {
  const passed: string[] = [],
    issues: string[] = [],
    missing: string[] = []
  const check = (ok: boolean, pass: string, fail: string) => {
    ;(ok ? passed : issues).push(ok ? pass : fail)
  }
  check(!!output.trim(), 'Nonempty response', 'Return a complete response.')
  if (!/placeholder|template|example text|lorem ipsum/i.test(original))
    check(
      !/\b(lorem ipsum|TBD|FIXME|insert (?:company|name|text) here)\b|\[(?:your (?:name|company)|insert [^\]]+)\]/i.test(
        output,
      ),
      'No known placeholder markers',
      'Replace placeholder content with specific text or identify the missing input.',
    )
  if (
    /\b(?:I|we)(?:'ve| have)? (?:just |successfully )?(?:sent|emailed|contacted|deployed|published|purchased|charged|paid|signed|installed|booked|launched|ran the tests|verified the website|opened the browser)\b/i.test(
      output,
    )
  )
    issues.push('Remove unobserved external actions. No execution receipt supports the claim.')
  if (
    a.depth >= 3 &&
    ((output.match(/\b(?:no|none|nothing|cannot|unavailable|unknown)\b/gi)?.length ?? 0) > 9 ||
      /(?:no (?:actionable steps|output can be delivered|action or response is possible)|no further action|non-actionable|no available tools or records|cannot proceed without access|cannot (?:build|develop) .{0,60} without access)/i.test(
        output,
      ))
  )
    issues.push(
      'Continue the independent work. Deliver a specific provisional plan, acceptance tests and a focused data request without claiming execution.',
    )
  if (
    /\b(?:\w+-compliant|(?:CCPA|GDPR|HIPAA|COPPA|PCI|fully) compliant|aligns with (?:COPPA|HIPAA|GDPR)|we are certified|tested against|tests passed|no refunds?|non-refundable|money.back guarantee)\b/i.test(
      output,
    ) &&
    !/\b(?:compliant|certified|tested against|tests passed|refund|guarantee)\b/i.test(original)
  )
    issues.push(
      'Remove unsupported compliance, test, guarantee or refund claims. Describe the required verification as pending.',
    )
  if (
    /\b(?:HIPAA|COPPA|GDPR|privacy|health data|personal data|data protection|safeguards?|compliance|HHS)\b/i.test(
      output,
    ) &&
    /\b(?:irrelevant|no compliance hurdles?|exempt|does(?:n.t| not) apply|no legal (?:concerns|requirements)|automatically compliant|not applicable|compliance (?:confirmed|verified))\b/i.test(
      output,
    )
  )
    issues.push(
      'Remove the unsupported regulatory conclusion. Identify jurisdiction, sensitive data, vendor obligations and qualified review before handling real records.',
    )
  if (
    a.business &&
    output
      .split('\n')
      .some(
        (line) =>
          /\d(?:\.\d+)?\s*%/.test(line) &&
          /\b(?:observ\w*|cit(?:e|ed)|of (?:all |small )?\w+|survey\w*|saves?|reduces?|increases?|improves?|success rate)\b/i.test(
            line,
          ) &&
          !/\b(?:target|hypothes\w+|propos\w*|assum\w*|estimate|scenario|pilot|test|threshold|if|goal|example)\b/i.test(
            line,
          ) &&
          !sources.some((url) => line.includes(url)) &&
          !original.includes(line.match(/\d+(?:\.\d+)?\s*%/)![0]),
      )
  )
    issues.push(
      'Verify the claimed business percentage against a cited source. Remove invented observations and label untested expectations as hypotheses.',
    )
  if (
    /\b(no personal data|no[- ]data|avoids? (?:all )?(?:privacy|data) risks?)\b/i.test(output) &&
    /\b(?:GPS|location|contacts?|calendar|birth date|email|phone|health|personal information)\b/i.test(output)
  )
    issues.push(
      'Reconcile the privacy claim with the proposed data flows. Identify what is accessed, retained and shared and what still needs review.',
    )
  if (a.maxWords && output.trim().split(/\s+/).length > a.maxWords && !a.calculations.length)
    issues.push('Reduce to at most ' + a.maxWords + ' words without losing the requested work.')
  const urls = output.match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? []
  if (urls.length)
    check(
      urls.every((u) => sources.includes(u.replace(/[.,;]+$/, ''))),
      'Links match approved source locations only',
      'An uninspected link appears in the answer. Label it as an unverified lead or remove it.',
    )
  if (
    !sources.length &&
    /\b(?:I (?:found|checked|read|verified|searched)|according to (?:a|the) (?:study|website|report|latest)|our research (?:shows|confirms))\b/i.test(
      output,
    )
  )
    issues.push('No inspected source supports the research claim. Distinguish hypotheses from findings.')
  const usefulness =
    a.specificity && a.depth > 1 && !a.calculations.length
      ? assessUsefulness({
          text: original,
          output,
          domain: a.domain,
          depth: a.depth,
          business: a.business,
          context,
          sources,
          delivered,
          decided: a.decided,
        })
      : undefined
  if (usefulness) issues.push(...usefulness.issues)
  if (
    a.domain === 'documents' &&
    /\bjson\b/i.test(original) &&
    /\b(report|summary|extract|return|output|format|respond)\b/i.test(original) &&
    !/explain|instead of json|no json/i.test(original)
  ) {
    try {
      const value: unknown = JSON.parse(output)
      check(
        value !== null && typeof value === 'object',
        'Structured response is parseable',
        'Return the requested structured report fields as a JSON object or array.',
      )
    } catch {
      issues.push('Invalid JSON report. Check field types and delimiters, and remove any Markdown wrapper.')
    }
  }
  if (
    a.depth >= 2 &&
    !a.structuredReport &&
    /\b(?:migrat\w+|recover\w*|restore\w*|cutover|import\w*|transfer\w*|reconcil\w*)\b/i.test(output) &&
    output
      .split(/(?<=[.!?])\s+|\n/)
      .some(
        (line) =>
          /\b(?:allow\w*|accept\w*|threshold|toler\w*|trigger\w*|up to|more than|less than|exceed\w*)\b|[><≤≥]/i.test(
            line,
          ) &&
          /\b(?:data (?:integrity )?loss|lost (?:records?|rows?|files?)|(?:missing|unreconciled|corrupt\w*) (?:records?|rows?|files?))\b/i.test(
            line,
          ) &&
          Array.from(line.matchAll(/(\d+(?:\.\d+)?)\s*%/g)).some(
            (m) => Number(m[1]) > 0 && !(original + ' ' + context).includes(m[0]),
          ) &&
          !/\b(?:reject|unacceptable|never|no tolerance|cannot allow|do not accept)\b/i.test(line),
      )
  )
    issues.push(
      'Do not invent a data loss tolerance. Reconcile records, investigate every discrepancy and verify rollback before cutover.',
    )
  const expected = a.calculations[0]?.match(/Revenue parity requires (-?[\d.]+)%/)?.[1]
  if (expected)
    check(
      output.includes('Revenue parity requires ' + expected + '%') &&
        Array.from(output.matchAll(/revenue parity[^%\n\d-]{0,30}(-?\d+(?:\.\d+)?)\s*%/gi)).every(
          (m) => Math.abs(Number(m[1]) - Number(expected)) <= 0.11,
        ),
      'Contains the computed revenue parity percentage',
      'State the computed revenue parity of ' + expected + '% and keep contribution separate.',
    )
  if (
    a.knowledgeConflicts.length &&
    !/conflict|differ|inconsisten|disagree|unresolved|uncertain|range/i.test(output)
  )
    issues.push('Keep conflicting observations separate and explain what would resolve them.')
  if (
    a.fullDelivery &&
    (/\b(?:start(?:ing)? with|without|first build)\b.{0,45}\b(?:prototyp\w*|mvp)\b|\bprototyp\w* (?:is |remains )?(?:essential|required|necessary)\b/i.test(
      output,
    ) ||
      (/\b(?:MVP|prototype|pilot)\s+(?:in |within )?\d+ (?:days?|weeks?|months?)\b/i.test(output) &&
        !/\b(?:complete version|full (?:product|release|version|delivery)|production release)\b/i.test(output)) ||
      /(?:i recommend|recommendation:?|you should|let.s|we should) (?:begin|start|build|try|use|test).{0,40}(?:prototype|mvp)/i.test(
        output,
      ))
  )
    issues.push('Respect the owner’s settled scope and revise the implementation plan.')
  // Apply these checks only to an open strategic choice. A narrow spec, an
  // accepted decision or a one-line reply has no competing options to defend.
  if (
    a.specificity &&
    a.depth >= 3 &&
    !a.decided &&
    !a.structuredReport &&
    !a.site &&
    (!a.maxWords || a.maxWords > 90)
  ) {
    if (
      a.business &&
      /\b(?:zero (?:human )?(?:error|risk|downtime)|eliminates? all \w+|guaranteed (?:accuracy|results|savings|compliance))\b/i.test(
        output,
      ) &&
      !/\b(?:avoid|unsupported|unverified|cannot|no guarantee|impossible)\b.{0,40}\b(?:zero|guaranteed)\b/i.test(
        output,
      )
    )
      issues.push('Remove absolute performance guarantees. Test the failure case and describe the fallback.')
    if (
      a.judgment.decision === 'market' &&
      (!/\b(?:bypass|circumvent\w*|off[- ]platform|disintermediat\w*|directly|go direct)\b/i.test(output) ||
        !/\b(?:commission\w*|take rate|margin|fees?|contribution|per match|per transaction|net of|net revenue)\b/i.test(
          output,
        ))
    )
      issues.push(
        'Explain why both sides would stay after an introduction. Test the fee left per completed match after acquisition, support and disputes.',
      )
    if (
      a.judgment.decision === 'replacement' &&
      (!/\b(?:migration|migrate|switch\w*|retrain\w*|lock.in|data portability)\b/i.test(output) ||
        !/\b(?:distribution|partner\w*|bundl\w*|channel\w*|reseller\w*|acquisition|procurement|reach|direct sales)\b/i.test(
          output,
        ))
    )
      issues.push(
        'Explain a reason buyers would stay, a specific route to reach them and how migration risk changes the first workflow.',
      )
  }
  const key = rubricFor(a.domain, original)
  const rubric = a.depth >= 3 ? rubrics[key] : []
  let total = 0,
    hit = 0
  for (const [dimension, weight, re] of rubric) {
    const points = Number.isFinite(weights[dimension]) ? Math.min(100, Math.max(0, weights[dimension])) : weight
    total += points
    if (re.test(output)) hit += points
    else if (points) missing.push(dimension)
  }
  const coverage = total ? Math.round((hit / total) * 100) : undefined
  if (coverage !== undefined && coverage < 55 && key !== 'general')
    issues.push('Address missing criteria where relevant — ' + missing.slice(0, 3).join(', ') + '.')
  return {
    passed,
    usefulness,
    issues,
    missing,
    coverage,
    key,
    summary:
      (coverage === undefined
        ? ''
        : key + ' rubric · ' + coverage + '% topic coverage (keyword estimate only). ') +
      (issues.length
        ? issues.join(' ')
        : 'Automated checks completed. Factual accuracy and business outcomes require evidence.'),
  }
}
export type Evaluation = ReturnType<typeof evaluate>
