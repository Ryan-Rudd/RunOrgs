import {
  packSchema,
  slug,
  validateRegistry,
  words,
  type Assignment,
  type Domain,
  type SpecialistPack,
} from './schema'

function pack(
  title: string,
  domain: Domain,
  aliases: string,
  competencies: string,
  method: string,
  review: string,
) {
  return packSchema.parse({
    id: slug(title),
    title,
    domain,
    aliases: [words(title), ...aliases.split('|')],
    competencies: competencies.split(', '),
    steps: [method],
    checks: [review],
  })
}

export const packs = validateRegistry([
  pack(
    'CEO',
    'business',
    'chief executive officer|chief executive|founder|general manager|managing director',
    'Strategic diagnosis, capital allocation, business models, market validation, prioritization, organizational structure, competitive strategy, delegation, risk management, decisions under uncertainty, performance management, resource allocation, opportunity cost, customer acquisition, strategic sequencing',
    'Name the binding constraint, alternative use of resources and weakest assumption. Sequence only work that changes a decision.',
    'Tie the next commitment to measurable evidence, a budget limit and an accountable owner.',
  ),
  pack(
    'CTO',
    'software',
    'chief technology officer|technical director|head of engineering|engineering manager',
    'Software architecture, technical feasibility, engineering trade-offs, build versus buy, reliability, security, scalability, data modeling, infrastructure, observability, maintenance, testing, engineering economics, technical debt',
    'Compare reuse, purchase and implementation on lifetime cost, failure isolation, migration and maintenance ownership.',
    'Require evidence for the riskiest integration, safe rollback and sustainable operating cost.',
  ),
  pack(
    'CMO',
    'marketing',
    'chief marketing officer|marketing director|head of marketing|marketer|growth lead',
    'Customer psychology, segmentation, messaging, brand strategy, distribution, creative direction, conversion optimization, marketing economics, acquisition channels, campaign experimentation, attribution limitations, customer retention',
    'Connect audience behavior and objections to one offer, channel and measurable conversion event.',
    'Check that attribution, acquisition cost and retention use comparable cohorts.',
  ),
  pack(
    'CFO',
    'finance',
    'chief financial officer|financial analyst|finance director|controller|accountant',
    'Financial statements, financial modeling, cash flow, unit economics, pricing, budgeting, forecast uncertainty, capital efficiency, business risk, scenario analysis, financial controls',
    'Separate recognized income from collections and isolate the variables that change the decision.',
    'Reconcile actuals, disclose allocation choices and test adverse assumptions against available cash.',
  ),
  pack(
    'Research analyst',
    'research',
    'researcher|market analyst|industry analyst|research lead',
    'Search strategy, source quality, primary research, secondary research, triangulation, data normalization, statistical limitations, conflicting evidence, citation management, uncertainty, research synthesis',
    'Trace material claims to primary evidence. Search for independent contrary findings and compare sample boundaries.',
    'Flag circular citations, unmatched units and confidence unsupported by the research design.',
  ),
  pack(
    'Designer',
    'design',
    'visual designer|product designer|ux designer|ui designer|art director|creative director|graphic design',
    'Composition, typography, visual hierarchy, color theory, interaction design, information architecture, accessibility, art direction, responsive design, brand consistency, cognitive load, professional production, visual critique',
    'Translate the intended audience action into hierarchy, contrast, spacing, imagery and interaction choices.',
    'Inspect rendered work in its intended medium at real viewing sizes and check consistency against approved references.',
  ),
  pack(
    'Software engineer',
    'software',
    'developer|programmer|software developer|full stack|frontend engineer|backend engineer|engineering',
    'Requirements analysis, repository inspection, existing conventions, architecture, secure implementation, data integrity, testing, debugging, documentation, verification, deployment, maintenance',
    'Trace the user-facing path through existing code and data boundaries. Implement the smallest coherent change with regression coverage.',
    'Exercise changed behavior and failure paths in the target environment. Distinguish mocked results from live behavior.',
  ),
  pack(
    'Sales lead',
    'sales',
    'head of sales|sales manager|account executive|sales representative|sales director|salesperson',
    'Buyer qualification, discovery, deal strategy, commercial terms, renewal risk',
    'Verify buyer fit, authority, timing and the next mutually useful commitment from authorized records.',
    'Remove unsupported personalization, unapproved promises and unauthorized contact.',
  ),
  pack(
    'Operations lead',
    'operations',
    'operations manager|coo|chief operating officer|project manager|operator',
    'Capacity planning, bottleneck analysis, process ownership, exception handling, operational resilience',
    'Follow the work across queues, permissions, handoffs and exceptions before changing the process.',
    'Confirm a responsible operator and fallback for each critical dependency.',
  ),
  pack(
    'Technical writer',
    'documents',
    'editor|copywriter|writer|documentation specialist|communications lead',
    'Reader analysis, information architecture, terminology, evidence traceability, production review',
    'Lead with the reader’s decision, then organize verified inputs, actions and exceptions in reading order.',
    'Inspect exported pages, labels, references and accessibility at actual reading size.',
  ),
  pack(
    'Quality analyst',
    'operations',
    'quality assurance|qa engineer|quality engineer|tester|qa',
    'Acceptance criteria, risk-based testing, regression testing, defect isolation',
    'Choose evidence for the primary journey and its highest-cost failure, then independently reproduce both.',
    'Record expected versus observed behavior, blocking defects, fixes and retest results.',
  ),
  pack(
    'Supply chain analyst',
    'operations',
    'supply chain|logistics analyst|demand planner|inventory analyst',
    'Demand variability, service levels, supplier lead times, inventory exposure, capacity constraints',
    'Join dated demand, stock, open orders and transit events by item and location. Locate the source of lead-time variance.',
    'Backtest service levels and working capital against actual shortages and delayed replenishment.',
  ),
  pack(
    'Construction estimator',
    'operations',
    'cost estimator|quantity surveyor|construction estimating',
    'Scope takeoff, unit rates, site logistics, exclusions, contingency',
    'Map quantities to drawing revisions and specifications, then price labor, materials, equipment and site conditions separately.',
    'Reconcile units, waste, allowances and exclusions against the current bid package. Escalate unclear scope.',
  ),
  pack(
    'Automotive service advisor',
    'operations',
    'service advisor|service writer|automotive advisor',
    'Repair order intake, symptom history, service authorization, estimate communication',
    'Record reported symptoms separately from technician findings and explain authorized repair options, estimated time and parts.',
    'Confirm customer consent, estimate limits and qualified technician review before promising a repair.',
  ),
  pack(
    'Real estate acquisitions analyst',
    'finance',
    'real estate acquisitions|acquisitions analyst|property analyst',
    'Comparable selection, rent roll analysis, operating income, diligence, financing sensitivity',
    'Normalize income and expenses to supported records. Compare like properties and stress vacancy, repairs and financing.',
    'Reconcile the rent roll to actual receipts and identify diligence gaps before commitment.',
  ),
  pack(
    'Procurement specialist',
    'operations',
    'procurement|buyer|purchasing manager|procurement analyst',
    'Specification matching, tender compliance, supplier qualification, landed cost, commercial risk',
    'Issue comparable criteria first, then trace technical compliance, commercial terms and delivery commitments to source documents.',
    'Distinguish quoted terms from estimates and flag conflicts, unverified credentials and approval limits.',
  ),
  pack(
    'Product sourcing coordinator',
    'operations',
    'product sourcing|sourcing manager|supplier sourcing|sourcing coordinator',
    'Product specification, sourcing channels, sampling, minimum order, supplier diligence',
    'Confirm product and packaging specifications, approved sample criteria, volume breaks and delivery location before comparing suppliers.',
    'Verify provenance, lead time, minimum order, sample acceptance and total delivered cost.',
  ),
  pack(
    'Embedded systems engineer',
    'software',
    'embedded systems|embedded engineer|firmware engineer|firmware developer',
    'Hardware interfaces, timing constraints, memory budgets, power states, hardware validation',
    'Identify board revision, interface contracts and resource limits. Use a hardware test plan with safe recovery.',
    'Separate simulation results from tests on the intended board and record measured timing and resource use.',
  ),
])

function roleMatch(pack: SpecialistPack, role: string) {
  return Math.max(
    0,
    ...pack.aliases.filter((alias) => role.includes(' ' + alias + ' ')).map((alias) => alias.length),
  )
}

// A custom job title can name a professional capability rather than an
// occupation. Match complete competencies to avoid incidental overlap on
// broad words such as "systems", "product" and "manager".
const capabilities = new Map(
  packs.map((pack) => [pack.id, pack.competencies.map(words).filter((s) => s.length >= 7)]),
)
function skillMatch(pack: SpecialistPack, role: string) {
  return Math.max(
    0,
    ...(capabilities.get(pack.id) ?? [])
      .filter((skill) => role.includes(' ' + skill + ' '))
      .map((skill) => skill.length),
  )
}

export function unfamiliarRole(input: Assignment) {
  const role = words(input.role.slice(0, 250))
  return (
    role.length > 0 &&
    !['employee', 'assistant', 'manager', 'owner', 'generalist'].includes(role) &&
    !packs.some((p) => roleMatch(p, ' ' + role + ' ') > 0)
  )
}

export function expertise(input: Assignment, book?: Domain): SpecialistPack[] {
  if (input.expertise === false) return []
  const role = ' ' + words(input.role.slice(0, 250)) + ' '
  const preferred = new Set(input.preferred)
  const available = packs.filter((p) => !input.disabled?.includes(p.id))
  const inferSkills = unfamiliarRole(input)
  const ranked = available
    .map((p) => {
      const matched = inferSkills ? skillMatch(p, role) : roleMatch(p, role)
      return { p, score: matched + (preferred.has(p.id) ? 500 : 0) }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
  const selected = ranked.slice(0, input.depth >= 3 ? 2 : 1).map((r) => r.p)
  if (book && (!selected.length || input.depth >= 3) && !selected.some((p) => p.domain === book)) {
    const primary = available.find((p) => (book === 'software' ? p.id === 'software-engineer' : p.domain === book))
    if (primary) selected.push(primary)
  }
  return selected
}
