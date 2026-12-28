import { uid, type Employee } from '../../model'
import { presetAvatar } from '../../avatar'
import { selectKit } from './catalog'

const professions: [RegExp, string, string, string, string, string][] = [
  [
    /qualif|prospect|outreach|business development|sales|identify .*companies/i,
    'Business Development Analyst',
    'Sales',
    'sales-lead',
    'Source public buying signals, verify current alternatives and prepare personalized outreach drafts',
    'Verified qualified accounts, accurate sources and accepted drafts',
  ],
  [
    /research analyst|researcher|market intelligence/i,
    'Research Analyst',
    'Research',
    'research-analyst',
    'Compare dated primary sources, identify gaps and test competing explanations',
    'Traceable findings, independent sources and reported contradictions',
  ],
  [
    /construction|site estimat/i,
    'Construction Estimator',
    'Estimating',
    'construction-estimator',
    'Trace quantities to plan revisions and separate labor, equipment and waste',
    'Reconciled quantities and cost variance against reviewed estimates',
  ],
  [
    /procurement|government contract/i,
    'Procurement Specialist',
    'Procurement',
    'procurement-specialist',
    'Track eligibility, amendments and required evidence for each solicitation',
    'Complete compliance matrix and deadlines checked against source',
  ],
  [
    /real estate|acquisition/i,
    'Real Estate Acquisitions Analyst',
    'Acquisitions',
    'real-estate-acquisitions-analyst',
    'Reconcile rent rolls, comparable transactions and downside assumptions',
    'Verified comparables and reviewed sensitivity analysis',
  ],
  [
    /automotive|service advisor/i,
    'Automotive Service Advisor',
    'Service',
    'automotive-service-advisor',
    'Separate reported symptoms from technician findings, proposed work and approvals',
    'Traceable estimates and complete authorization records',
  ],
  [
    /logistics|supply chain/i,
    'Logistics Coordinator',
    'Operations',
    'supply-chain-analyst',
    'Compare lead time, capacity, landed cost and contingency routes',
    'Documented delivery risks and verified quoted lead times',
  ],
  [
    /sourc(?:e|ing)|merchandising/i,
    'Product Sourcing Coordinator',
    'Procurement',
    'product-sourcing-coordinator',
    'Verify specifications, substitutions, minimum orders and supplier quotes',
    'Requirements matched to current data sheets and dated offers',
  ],
  [
    /embedded|firmware/i,
    'Embedded Systems Engineer',
    'Engineering',
    'embedded-systems-engineer',
    'Document interface constraints and a bench validation plan before implementation',
    'Reproducible test cases, safety review and measured margins',
  ],
  [
    /software|engineer|developer|call flow|technical/i,
    'Software Engineer',
    'Engineering',
    'software-engineer',
    'Specify one working path, test failure cases and document dependencies',
    'Reproducible tests, reviewed handoffs and unresolved defects',
  ],
  [
    /design/i,
    'Product Designer',
    'Design',
    'designer',
    'Compare alternatives against user tasks and test a prototype',
    'Task completion, accessibility checks and design revisions',
  ],
  [
    /retention|customer support/i,
    'Customer Retention Specialist',
    'Customer Success',
    'operations-lead',
    'Separate churn cohorts and verify reasons behind cancellations',
    'Documented churn reasons and measured repeat use',
  ],
  [
    /insurance/i,
    'Commercial Insurance Analyst',
    'Risk',
    'research-analyst',
    'Summarize stated exposure and compare exclusions for licensed human review',
    'Cited policy clauses, missing details and reviewer signoff',
  ],
  [
    /chief executive|\bceo\b/i,
    'Chief Executive Officer',
    'Executive',
    'ceo',
    'Prioritize the riskiest assumption, coordinate discovery and present a stop or go recommendation',
    'Evidence-backed decisions, unresolved blockers and budget variance',
  ],
  [
    /campaign|marketing/i,
    'Campaign Strategist',
    'Marketing',
    'cmo',
    'Set a baseline, propose a narrow audience and define a conversion event',
    'Incremental qualified responses and verified conversion tracking',
  ],
]
const names = [
  'Eleanor Hayes',
  'James Foster',
  'Sofia Bennett',
  'Marcus Chen',
  'Natalie Brooks',
  'Daniel Park',
  'Charlotte Kim',
  'Lucas Reed',
  'Noah Ellis',
]
const roleNoun =
  /\b(?:analyst|specialist|estimator|manager|engineer|advisor|designer|coordinator|writer|lead|strategist|researcher|consultant|planner|scientist|architect|director|representative|officer)\b/i

export function suggestEmployee(
  request: string,
  team: Employee[],
  managerId?: string,
  title?: string,
  kitId?: string,
): Employee {
  const goal = request.trim().slice(0, 1600)
  const phrase = goal
    .replace(/^(?:i (?:need|want)|create|hire|appoint|find)\s+(?:an?\s+)?/i, '')
    .split(/\s+(?:who|to|that|with)\s+|[,.;\n]/i)[0]
  const profession =
    title ||
    (phrase.length <= 80 &&
    (roleNoun.test(phrase) ||
      (!/^(?:someone|help|prepare|identify|find|research|build|track|manage|compare|audit|design|develop|verify|maintain)\b/i.test(
        phrase,
      ) &&
        phrase.split(' ').length <= 5))
      ? phrase
      : '')
  const match = professions.find(([pattern]) => pattern.test(profession || goal))
  const role = (profession || match?.[1] || 'Operations Specialist').replace(/\b[a-z]/g, (c) => c.toUpperCase())
  const [, , department, pack, method, kpi] = match || [
    null,
    null,
    'Operations',
    'operations-lead',
    'Map inputs, check the applicable professional standard and verify a sample deliverable with a subject expert',
    'Acceptance against written criteria, defect count and evidence coverage',
  ]
  const kit = selectKit(goal, kitId)
  const name = names.find((n) => !team.some((e) => e.name === n)) || 'Team member ' + (team.length + 1)
  const compliance =
    /health|medic|dental|insurance|legal|financial|construction|tax|engineer|safety|patient|lawyer|attorney/i.test(
      role + ' ' + goal,
    )
  const oversight = compliance
    ? 'Require a qualified human to verify current rules and sign off on regulated work. No licensed advice or binding decisions.'
    : 'Escalate sensitive data, unclear authority and regulated work to a qualified human.'
  const systems = [
    ...new Set([
      'Chromium',
      'Spreadsheet',
      ...(pack === 'sales-lead' ? ['CRM', 'Email'] : []),
      ...kit.applications,
    ]),
  ]
  return {
    id: uid(),
    name,
    photo: presetAvatar(team.length + 1),
    role,
    department,
    managerId,
    status: 'Idle',
    schedule: 'On demand',
    autonomy: 'Supervised',
    permissions: { spending: false, accounts: false, publishing: false, sharing: false, appoint: false },
    profile: {
      computer: 'None',
      desktopMode: 'automatic',
      desktopPreset: pack === 'software-engineer' ? 'developer' : 'standard',
      intelligencePacks: [pack],
      purpose: goal,
      responsibilities: [method + '.', goal, kit.safeguard, oversight].join(' '),
      success: kpi + '.',
      routine: 'On each review, update evidence, outstanding decisions and blockers.',
      escalation: oversight,
      communication: 'Report sources and exceptions. Prepare external messages for owner approval only.',
      expertise: role + ' · ' + kit.skills.join(' · '),
      knowledge: 'Owner brief, current primary sources, approved procedures and jurisdiction requirements',
      applications: systems.join(', '),
      credentials: 'No credentials assigned. Request scoped access if a source requires it.',
      approvals: 'Owner review before external action. No purchasing authority.',
      standards: 'Cite sources and dates, flag unknowns, test the work against an explicit acceptance criterion.',
      spendingLimit: 0,
      initialAssignment:
        'Prepare a first ' +
        role.toLowerCase() +
        ' work plan for this outcome. ' +
        goal +
        '\n' +
        method +
        '. Identify current requirements from primary sources where accessible, specify missing tools and list checks requiring a human. Separate verified findings from unknowns. Do not spend, contact anyone or publish.',
    },
  }
}
