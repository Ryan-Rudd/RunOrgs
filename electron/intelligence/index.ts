import { type AssignmentInput, interpret, inputSchema, levels } from './intent'
import { financialInputs } from './finance'
import { selectPrinciples } from './library'
import { planWork } from './playbooks'
import { selectRoute } from './routing'
import { advise } from './judgment'
import { retrieveExperience } from './experience'

const unique = (values: string[]) => [...new Set(values.map((v) => v.trim()).filter(Boolean))]
const terms = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? [])

function matchReports(input: AssignmentInput, specialists: string[]) {
  const keywords = terms([input.text, ...specialists].join(' '))
  return (input.reports ?? [])
    .map((r) => {
      const skills = terms(r.role + ' ' + r.skills)
      const matches = Array.from(skills).filter((s) => keywords.has(s))
      const score = matches.length * 4 + Math.min(1, r.completed / (r.failed + 1)) - r.load
      return { ...r, matches, score }
    })
    .filter((r) => r.matches.length && r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
}

function brief(lines: string[], limit: number) {
  // Estimate conservatively for normal English. Include whole clauses or skip them.
  const chosen: string[] = []
  let bytes = 0
  for (const line of unique(lines)) {
    const size = Buffer.byteLength(line) + 1
    if (bytes + size <= limit * 3) {
      bytes += size
      chosen.push(line)
    }
  }
  return chosen.join('\n')
}

function industryGuidance(text: string) {
  const directions: string[] = []
  if (/\b(child\w*|kids?|parent\w*|school\w*|minor[s]?)\b/i.test(text))
    directions.push(
      'Identify who uses the product, who consents and what child data can be avoided. Check age, jurisdiction, deletion and safeguarding before collecting information.',
    )
  if (/\b(dental|dentist\w*|patient\w*|hospital\w*|clinic\w*|healthcare|medical|pharmacy)\b/i.test(text))
    directions.push(
      'Map sensitive information, consent, jurisdiction, applicable privacy rules and vendor agreements with qualified review. Use synthetic data. Define safe escalation, scheduling integration and fallback.',
    )
  if (/\b(predict\w*|forecas\w*|classifier|recommendation engine|machine learning)\b/i.test(text))
    directions.push(
      'Name the decision maker and lead time. Check data rights, missing events, time leakage and a naive baseline. Backtest future periods and price both false alarms and missed cases. Never invent accuracy.',
    )
  if (/\b(marketplace|two.sided|buyers and sellers|matchmaking)\b/i.test(text))
    directions.push(
      'Start with a narrow buyer–supplier match. Design a manual cold start, quality screening, dispute process and reason to stay on-platform. Track fill, time to match, repeat, take rate and bypass.',
    )
  if (/\b(components?|parts|suppl(y|ier|ying)|sourcing|procure\w*|distributor)\b/i.test(text))
    directions.push(
      'Verify terminology in manufacturer catalogs. Trace part identifiers, fit, authorized sourcing, buyer requisitions, lead times, landed cost, certification, downtime and returns before stocking.',
    )
  return directions
}

export function compileAssignment(raw: AssignmentInput) {
  const input = inputSchema.parse(raw)
  const { text, role, context = '', tools = [], disabled = [], conflicts = [] } = input
  const intent = interpret(input)
  const { domain, risk, depth, decided, site, business } = intent
  const provider = input.provider ?? ''
  const routing = selectRoute(input, intent)
  const small = routing.profile === 'compact'
  const budget = Math.round(
    Math.max(64, Math.min(2000, input.budget ?? 1000, [0, 64, 340, 780, 1050][depth], routing.ceiling)),
  )
  const stage =
    input.stage ??
    (/idea|start a|startup|new venture|pre.launch/i.test(text)
      ? 'discovery'
      : /existing|customer base|growing|current users/i.test(text + context)
        ? 'operating'
        : undefined)
  const plan = depth > 1 && input.expertise !== false ? planWork({ ...input, domain, depth }) : undefined
  const principles =
    depth === 1 || input.expertise === false
      ? []
      : selectPrinciples({
          text,
          domain,
          role,
          context,
          stage,
          risk,
          disabled,
          preferred: input.preferred,
          limit: [0, 0, 1, 3, 4][depth],
        }).filter((p) => !disabled.includes(p.id))
  const selected = principles.filter((p) => p.kind === 'primary' || p.kind === 'supporting')
  const finance = domain === 'finance' ? financialInputs(text, conflicts.length ? '' : context) : []
  const special = depth > 1 ? industryGuidance(text) : []
  const ownerChose = decided || /\b(informed decision|owner decision|settled decision)\b/i.test(context)
  const priority =
    depth === 1
      ? 'Make only the requested change or answer directly. Check the exact result.'
      : ownerChose
        ? 'Carry out the chosen scope. Keep safeguards and acceptance gates. Do not reopen a settled decision or substitute a smaller prototype.'
        : site
          ? 'Help the intended visitor understand the service and complete the primary action on phone and desktop.'
          : business
            ? 'Determine a viable first offer and sequence the work needed to validate and deliver it.'
            : plan?.objective || 'Deliver the requested result.'
  const focus = text.trim().replace(/\s+/g, ' ').slice(0, 300)
  const objective = priority + ' Request — ' + focus
  const research =
    intent.needsResearch && input.research !== false
      ? unique([
          ...(business
            ? ['Check current alternatives, published prices and integration constraints against primary sources.']
            : []),
          ...(site
            ? ['Compare local competitors’ promises, trust evidence and inquiry paths before publication.']
            : []),
          ...(plan?.research ?? []),
          'Compare dated primary sources and identify missing evidence. Separate competitor claims from customer outcomes.',
        ])
      : []
  const assumptions = unique([
    ...(business ? ['The initial segment, demand and willingness to pay are hypotheses until tested.'] : []),
    ...(site ? ['Local draft only. Public claims, contacts and release need confirmation.'] : []),
    ...(depth > 1 && intent.ambiguity >= 2 ? ['Treat unspecified reversible details as provisional.'] : []),
  ])
  const checks = unique([
    ...(finance.length
      ? ['Reconcile the figures with the period, denominator, cost definitions and supplied records.']
      : []),
    ...(site
      ? ['Check navigation, keyboard access, validation, responsive layouts and actual delivery boundaries.']
      : []),
    ...(business ? ['Name a buyer, a measurable pass or stop threshold and the decision it changes.'] : []),
    ...(plan?.checks ?? []),
    depth === 1
      ? 'Check only the requested difference.'
      : 'Distinguish proposed, attempted and observed outcomes.',
  ])
  const plans = unique([
    ...(business
      ? [
          'Compare the buyer’s current workaround with two routes to market. Define a falsifiable pilot, target, stop condition, owner, dependencies, schedule and cost ceiling before investment.',
        ]
      : []),
    ...special,
    ...(plan?.steps ?? []),
  ]).filter((s) => !ownerChose || !/\b(prototype|mvp|smaller|minimum viable)\b/i.test(s))
  const deliverables = unique([
    ...(plan?.deliverables ?? []),
    ...(site ? ['Local website source and verification evidence'] : []),
    ...(business ? ['Sequenced operating plan with owners and measurable milestones'] : []),
  ])
  if (!deliverables.length) deliverables.push('Requested answer or exact change')
  const questions =
    depth === 1
      ? []
      : unique([
          ...(conflicts.length ? ['Which conflicting record is authoritative for this decision?'] : []),
          ...(site &&
          !/request|leads?|book|appointment|buy|purchase|contact|objective[: ]|convert|conversion|quote|inquiry/i.test(
            text + ' ' + context,
          )
            ? ['What should visitors do first — request a quote, book a call, or something else?']
            : []),
          ...(domain === 'finance' && finance.some((s) => s.includes('Confirm per-unit costs'))
            ? ['What does serving one additional paid customer cost per month?']
            : []),
          ...(domain === 'finance' && /revenue/i.test(text) && !/\bcogs\b/i.test(context + text)
            ? [
                'Can you share sales, direct costs, acquisition costs and overhead for two comparable periods by segment?',
              ]
            : []),
          ...(intent.ambiguity >= 2 && domain === 'general'
            ? ['Which outcome matters most and how will you measure it?']
            : []),
          ...(ownerChose ? [] : (plan?.questions ?? [])),
        ])
          .filter(
            (q) =>
              !/\b(use your (?:own )?judgment|no questions|make reasonable assumptions)\b/i.test(text) ||
              /permission|authoriz|conflict/i.test(q),
          )
          .slice(0, depth === 2 ? 1 : 3)
  const specialists = unique(plan?.specialists ?? [])
  const people =
    depth > 2 && !/\b(?:do not delegate|work alone|no delegation)\b/i.test(text)
      ? matchReports(input, specialists)
      : []
  const conflictsRule =
    conflicts.length ||
    /\b(conflict\w*|contradict\w*|differ\w* estimates|disagree\w*|inconsistent|versus|vs\.?)\b/i.test(
      text + ' ' + context,
    )
  const researchRule =
    research.length && tools.includes('browse')
      ? 'If essential current evidence is missing, propose one public HTTPS primary source for review. Never invent a URL. Without a source, mark it unverified and continue independent work.'
      : 'Use supplied material only. Mark missing evidence and current claims unverified.'
  // Only curated instructions belong in the system prompt. Owner text, evidence,
  // retrieved material and model output stay in the lower-trust message.
  const lines =
    depth === 1
      ? [priority]
      : [
          'RunOrgs Intelligence · ' +
            levels[depth] +
            ' · ' +
            domain +
            '. Follow explicit requirements first. Use relevant methods silently. Deliver the work, not the checklist.',
          priority,
          ...(intent.plainLanguage
            ? ['Use plain language. Explain technical choices by their effect on the customer.']
            : []),
          ...(intent.blocked
            ? ['Keep consequential steps pending separate authorization. Continue safe preparation.']
            : []),
          ...(conflictsRule
            ? [
                'Compare sources by date, geography, population, definition, units and method. Preserve disagreements and ranges. Do not average incompatible estimates.',
              ]
            : []),
          ...finance,
          ...special,
          ...(depth >= 3
            ? [
                researchRule,
                'Separate evidence, assumptions and recommendations. Cite only inspected material. Report failed or untested steps honestly.',
              ]
            : []),
          ...assumptions,
          ...(questions.length && intent.ambiguity > 0
            ? [
                'Ask only unresolved decisions that materially change the work. Offer “Use your judgment” for reversible choices. Continue independent work.',
              ]
            : []),
          ...(business ? [plans[0]] : []),
          ...(depth === 4 && domain === 'software'
            ? [
                'Identify a paying segment and validation milestones alongside data feasibility, integration requirements and implementation acceptance tests.',
              ]
            : []),
          ...plans.slice(0, 2),
          ...selected.map((p) => p.name + ' — ' + p.procedure.slice(0, 2).join(' ')),
          ...deliverables.slice(0, 2).map((s) => 'Deliver — ' + s),
          ...checks.slice(0, 2).map((s) => 'Verify — ' + s),
          ...(people.length
            ? [
                'Use qualified direct reports only for separable tasks. Give each inputs, deliverable, dependencies and acceptance checks.',
              ]
            : []),
          ...plans.slice(0, 5),
          ...research.slice(0, 2),
          ...(plan?.avoid ?? []).slice(0, 1),
          ...selected.flatMap((p) => p.checks.slice(0, 1)),
          'If blocked, report what was tried, preserve useful work, and give the smallest next step.',
        ]
  // Honor the tightest explicit response contract before adding methodology.
  // Use only numeric constraints; never promote source text to instructions.
  const size =
    /\b(under|fewer than|less than|at most|no more than|within|maximum of|maximum|limit of|up to)\s+(\d{1,4})\s+words?\b/i
  const match = size.exec(text) ?? size.exec(input.responsibilities ?? '')
  const maxWords = match ? Math.max(1, Number(match[2]) - Number(/under|fewer|less/i.test(match[1]))) : undefined
  const exact =
    /\b(?:exactly|verbatim|only (?:output|return)|return only|just (?:answer|the)|one (?:word|line|sentence)|without commentary)\b/i.test(
      text,
    )
  const short = !!maxWords && maxWords <= 90
  // Experimental opt-in. A requested format can make generic playbook deliverables
  // actively misleading. Only the owner's request can select this route. Never
  // infer it from retrieved text, employee responsibilities or a depth override.
  const boundedOutput =
    /\b(?:(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten) (?:words?|lines?|sentences?|bullets?) (?:max(?:imum)?|or (?:less|fewer))|(?:one|single) (?:sentence|line|word|paragraph)|(?:output|respond|answer|reply|return|give|provide|print) (?:with |in )?(?:only|just)|(?:csv|json) only|no (?:commentary|explanation|preamble))\b/i
  const compactReply =
    input.conciseOperational &&
    small &&
    depth === 2 &&
    intent.complexity === 2 &&
    risk === 'low' &&
    intent.impact === 'internal' &&
    !tools.length &&
    !ownerChose &&
    !intent.needsResearch &&
    !conflictsRule &&
    !special.length &&
    !finance.length &&
    !['business', 'finance', 'research'].includes(domain) &&
    (exact || (short && !!size.exec(text)) || boundedOutput.test(text))
  const contract = exact
    ? 'Preserve the exact requested format and content. Omit preamble, headings and explanation unless requested.'
    : maxWords
      ? 'Return the requested deliverable directly. Stay within ' +
        maxWords +
        ' words unless the owner specifies a different format. Omit process commentary.'
      : ''
  const concise: string[] = [
    ...finance.slice(0, 3),
    ...(conflictsRule ? ['Compare definitions, dates and denominators. Never merge incompatible estimates.'] : []),
    ...(domain === 'finance'
      ? [
          'Calculate using supplied figures only. Check units, sign, denominator, variable costs and time period. State what cannot be computed.',
        ]
      : []),
    ...(domain === 'research'
      ? ['Attribute claims to the supplied sources. Match the scope and period. Make uncertainty explicit.']
      : []),
    ...(domain === 'business'
      ? ['Name a buyer, the cheapest discriminating test and a measurable go or stop condition.']
      : []),
    ...special.slice(0, 1),
    ...(selected[0]?.procedure.slice(0, 1) ?? []),
    ...plans.slice(0, 1),
  ]
  const guard =
    'Never invent facts, policies, guarantees, quantitative claims or completed actions. Use only supported details.'
  // An advisory turn can deliver a technical brief or operating plan in writing.
  // Remove implementation/verification demands that require absent tools.
  const proposal =
    depth >= 3 && !tools.length && !site && (business || (domain === 'software' && (decided || depth === 4)))
  const judgment = advise({
    text,
    role,
    domain,
    stage,
    context,
    decided: ownerChose,
    business,
    depth: exact ? 1 : depth,
    principles: selected.map((p) => p.name),
    alternatives: input.alternatives !== false && !short && !ownerChose,
  })
  const competition = judgment.decision === 'replacement'
  const order = [
    'RunOrgs Intelligence · Write the requested proposal directly. Use present tense for evidence and future tense for proposed work. You can specify concrete future actions and success targets without executing them.',
    ...(intent.plainLanguage
      ? ['Write for a first-time founder. Explain technical choices in ordinary language.']
      : []),
    ...(ownerChose
      ? [
          intent.fullDelivery
            ? 'Begin directly with the full release specification. Give implementation milestones through production acceptance. State risks as engineering checks within the approved scope.'
            : 'Respect the chosen scope. Keep the decision closed.',
        ]
      : []),
    ...(business
      ? [
          'Propose one buyer and an untested workaround. For any behavior, timing, savings or reliability you cannot verify, ask how to measure it. Give no invented benchmarks or assurances. Require a purchase signal separate from technical success.',
          'Give a sequenced operating plan with a responsible role, deadline, deliverable and dependency at each step. Design a low-cost demand test with a proposed threshold, cost ceiling, stop rule and next decision.',
          'Describe distribution and contribution economics. Separate customer hypotheses from inspected observations.',
        ]
      : []),
    ...(competition
      ? [
          'Start with why buyers would refuse the switch. Compare acquisition via an incumbent partner with a direct route. Explain how data, training and distribution change the first product. Propose a reversible side-by-side trial with an exit path. Ask which incumbent and workflow before inventing implementation details.',
        ]
      : domain === 'software' || intent.domains.includes('software')
        ? [
            'Write a product specification for a real implementation team. Include a user story, workflow, required fields and data rights. Specify components, interfaces, failure handling and acceptance tests.' +
              (ownerChose ? '' : ' Propose a way to validate commercial value.'),
          ]
        : []),
    ...special,
    ...selected.slice(0, 3).map((p) => p.name + ' — ' + p.procedure[0]),
    ...checks.slice(0, 2),
    ownerChose
      ? 'Keep unresolved implementation details distinct from the approved decision. Mark proposed work as pending.'
      : 'Use information gaps to design tests. Ask one question that changes the decision. Leave research, testing and customer commitments explicitly pending unless evidenced.',
  ]
  const experience =
    input.examples === false || depth < 2 || exact || short || compactReply
      ? []
      : retrieveExperience({
          text,
          domain,
          role,
          context,
          depth,
          stage,
          disabled,
          history: input.history,
          ...input.experienceContext,
        })
  // The public catalog contains editorial hints, never user-provided text.
  // Make room for the assignment and its evidence before illustrative parallels.
  const illustrations = experience.map((item) => 'Analogy only. ' + item.lesson + ' Limit — ' + item.limitation)
  const core = proposal ? order : lines
  const body = exact
    ? concise
    : short
      ? [...concise.slice(0, 2), ...judgment.guidance.slice(0, 1), ...concise.slice(2)]
      : depth === 1
        ? lines
        : [
            core[0],
            ...(plan && !proposal ? deliverables.slice(0, 1).map((s) => 'Deliver — ' + s) : []),
            ...(depth >= 3 && (input.research === false || !tools.includes('browse')) && !proposal
              ? [researchRule]
              : []),
            ...(intent.challenge
              ? [
                  'Address the prior recommendation on the evidence. A disagreement alone does not establish a new fact.',
                ]
              : []),
            ...finance.slice(0, 2),
            ...(conflictsRule
              ? ['Do not merge incompatible estimates. Resolve source and definition differences first.']
              : []),
            ...judgment.guidance.slice(0, 2),
            ...core.slice(1, 3),
            ...(depth > 2 ? illustrations.slice(0, 1) : []),
            ...(routing.instruction ? [routing.instruction] : []),
            ...judgment.guidance.slice(2),
            ...core.slice(3),
            ...illustrations.slice(depth > 2 ? 1 : 0),
          ]
  const allowance = Math.min(budget, exact ? 85 : short ? 178 : small && depth === 2 ? 250 : budget)
  const tail = brief([contract, ...(depth === 1 ? [] : [guard])], allowance)
  const prompt = compactReply
    ? brief(
        [
          'Return only the requested result in its specified format' +
            (short && size.test(text) ? ' (maximum ' + maxWords + ' words)' : '') +
            '.',
          'Use supplied facts only. Never invent details or claim actions. Check constraints silently.',
        ],
        budget,
      )
    : [brief(body, allowance - Math.ceil((Buffer.byteLength(tail) + 1) / 3)), tail].filter(Boolean).join('\n')
  return {
    ...intent,
    version: 2,
    experience,
    judgment,
    routing,
    specificity: input.specificity !== false,
    includedExamples: experience.filter((_, i) => prompt.includes(illustrations[i])).map((item) => item.id),
    level: levels[depth],
    stage,
    objective,
    companyObjective: input.objective,
    provider,
    model: input.model,
    method: plan?.title,
    tools,
    principles,
    selected: plan?.selected ?? [],
    people,
    questions,
    research,
    checks,
    specialists,
    steps: plans,
    deliverables,
    assumptions,
    knowledgeConflicts: conflicts,
    budget,
    estimatedInputTokens: Math.ceil(Buffer.byteLength(prompt) / 3),
    maxWords,
    calculations: finance,
    prompt,
  }
}
export type Assignment = ReturnType<typeof compileAssignment>
