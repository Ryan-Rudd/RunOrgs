import { uid, type Org } from '../../model'
import type { MemoryRecord } from '../../intelligence-types'
import { selectKit } from './catalog'
import { briefSchema, founderSchema, type Assumption, type Brief, type FounderState } from './schema'
import { suggestEmployee } from './roles'

export function interpret(input: Brief): Brief {
  const b = briefSchema.parse(input)
  const idea = b.idea
  const buyer = idea.match(
    /\b(?:for|helps?|serving|targeting)\s+([^.,!;\n]+?)(?=\s+(?:in|near|across|with|who|that|find|discover|manage|improve)\b|[.,!;\n]|$)/i,
  )
  const geo = idea.match(/\b(?:in|near|across)\s+([A-Z][\p{L}' -]{1,60}?)(?=[.,!;\n]|\s+(?:with|and|to)\b|$)/u)
  const amounts = idea.matchAll(/(?:\$|USD\s*)(\d[\d,]*(?:\.\d{1,2})?)(k)?\b/gi)
  const time = idea.match(/\b(one|two|three|four|\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\s*(?:per |a |each |\/)?day/i)
  const hours = time && (Number(time[1]) || ['zero', 'one', 'two', 'three', 'four'].indexOf(time[1].toLowerCase()))
  if (!b.customer && buyer) b.customer = buyer[1].trim()
  if (!b.market && geo) b.market = geo[1].trim()
  if (hours !== null && hours >= 0 && hours <= 24) b.hoursPerDay ??= hours
  for (const cash of amounts) {
    const amount = Math.round(Number(cash[1].replaceAll(',', '')) * (cash[2] ? 1000 : 1) * 100) / 100
    if (!Number.isFinite(amount) || amount > 1e12) continue
    const before =
      idea
        .slice(Math.max(0, cash.index - 44), cash.index)
        .split(/[.\n;,]|\band\b/i)
        .at(-1) || ''
    const after = idea
      .slice(cash.index + cash[0].length, cash.index + cash[0].length + 38)
      .split(/[.\n;,]|\band\b/i)[0]
    const nearby = before + ' ' + after
    if (!/\b(?:have|available|starting|capital|budget|invest)\b/i.test(nearby)) continue
    if (/(?:monthly|per month|a month|\/mo)/i.test(nearby)) b.monthlyBudget ??= amount
    else b.capital ??= amount
  }
  if (!b.risk && /\blow risk\b|risk tolerance\s*[:=]?\s*low/i.test(idea)) b.risk = 'Low'
  b.kitId = selectKit(idea, b.kitId).id
  return briefSchema.parse(b)
}

export function founderDraft(org: Org, input: Brief, reviewed = false): Org {
  const brief = reviewed ? briefSchema.parse(input) : interpret(input)
  const kit = selectKit(brief.idea, brief.kitId)
  const staff: Org['employees'] = []
  const buyer = brief.customer || 'the first buyer segment'
  const goal = brief.goal || 'Test whether ' + buyer.slice(0, 300) + ' will pay for a narrowly scoped pilot.'
  const duties = [
    goal,
    'Identify current alternatives, buying roles and unmet needs for ' + buyer + '.',
    kit.workflow[1] + ' for ' + buyer + '.',
  ]
  for (const [i, title] of kit.roles.slice(0, 3).entries()) {
    staff.push(suggestEmployee(duties[i].slice(0, 1400) + ' ' + brief.idea, staff, staff[0]?.id, title, kit.id))
  }
  const draft: Org = {
    ...org,
    demo: false,
    name: brief.name || org.name,
    industry: kit.id === 'custom' ? org.industry : kit.name,
    description: brief.idea,
    stage: brief.existing ? 'Established' : 'Idea',
    objective: goal,
    employees: staff,
    settings: {
      ...org.settings,
      execution: 'hermes',
      spendingEnabled: false,
      maxTransaction: 0,
      monthlyBudget: brief.monthlyBudget ?? 0,
    },
  }
  draft.founder = makePlan(draft, brief)
  return draft
}

export function makePlan(org: Org, input: Brief): FounderState {
  const b = briefSchema.parse({ ...input, name: org.name, goal: org.objective || input.goal })
  const kit = selectKit(b.idea, b.kitId)
  const buyer = (b.customer || 'a first customer segment').slice(0, 300)
  const market = b.market ? ' in ' + b.market.slice(0, 180) : ''
  const staff = org.employees.filter((e) => !e.archived)
  const lead = staff.find((e) => !e.managerId) || staff[0]
  const analyst = staff.find((e) => /research/i.test(e.role)) || lead
  const maker = staff.find((e) => e !== analyst && e !== lead) || lead
  const phases = ['Validate', 'Build', 'Acquire', 'Operate']
  const owners = [analyst, maker, lead, maker]
  const milestones: FounderState['milestones'] = kit.workflow.map((title, i) => ({
    id: uid(),
    title,
    phase: phases[i],
    status: i === 0 ? 'Active' : 'Planned',
    employeeId: owners[i]?.id,
  }))
  const assessment = [
    [
      'Customer and problem',
      'Ask ' +
        buyer +
        market +
        ' about the last time they faced ' +
        (b.problem?.slice(0, 240) || 'the proposed problem') +
        '. Record frequency, urgency and measurable loss.',
    ],
    [
      'Alternatives and competitors',
      'Compare the current workaround, doing nothing and two named alternatives. Verify pricing, switching effort and shortcomings with dated sources.',
    ],
    [
      'Access and purchasing',
      'Identify who experiences the problem, who controls budget and who can block a pilot. Compare referrals and targeted discovery before buying traffic.',
    ],
    [
      'Business model',
      'Compare a one-off pilot with recurring service. Test willingness to pay against delivery time, direct costs, support and acquisition. Break-even volume is fixed costs divided by positive contribution per sale.',
    ],
    [
      'Differentiation',
      'Test whether a narrower buyer or faster outcome matters more than additional features. Prefer a manual trial until demand is supported.',
    ],
    [
      'Feasibility and operations',
      kit.safeguard +
        ' Check dependencies and access for ' +
        (kit.integrations.join(', ') || 'delivery tools') +
        '.',
    ],
    [
      'Capital and capacity',
      'Price the smallest reversible test. Include owner time, setup, support and cancellation costs. Authorize no expenditure from planning estimates.',
    ],
    [
      'Failure and regulation',
      'Assume the pilot failed. Test for weak pain, a blocked decision maker, poor margins and unavailable approvals. Have a qualified human check relevant rules.',
    ],
    [
      'Decision',
      'Pause if direct evidence conflicts with the proposed need. Compare a different buyer, a smaller service or stopping before committing to a build.',
    ],
  ].map(([topic, question]) => ({ topic, question }))
  const assumptions: Assumption[] = [
    [
      'Demand',
      'critical',
      buyer + market + ' would pay for a narrowly scoped pilot.',
      'Ask buyers to compare a priced pilot with their current workaround. Track refusals as well as commitments.',
    ],
    [
      'Economics',
      'high',
      'An accepted price will cover direct costs, owner time, support and acquisition.',
      'Collect dated supplier terms and time one delivery. Test the downside case before investing.',
    ],
    [
      'Feasibility',
      'high',
      'Delivery can meet current technical requirements and approval constraints.',
      'Run a synthetic walkthrough and have the relevant human specialist verify requirements.',
    ],
    [
      'Distribution',
      'medium',
      'The decision maker can be reached within the available time.',
      'Compare approved introductions against direct discovery and record eligible conversations by channel.',
    ],
  ].map(([category, impact, statement, verificationMethod], i) => ({
    id: uid(),
    organizationId: org.id,
    category,
    impact: impact as Assumption['impact'],
    statement,
    verificationMethod,
    status: 'unverified',
    responsibleEmployeeId: owners[i]?.id,
    evidence: [],
    contraryEvidence: [],
    dependentObjectives: [milestones[i].id],
  }))
  const context = [
    b.idea.slice(0, 760),
    'Customer: ' + buyer + market,
    'Objective: ' + (b.goal || 'Test demand').slice(0, 400),
    'Capital: ' +
      (b.capital ?? 'unknown') +
      ' ' +
      (org.currency || 'USD') +
      '. Monthly ceiling: ' +
      (b.monthlyBudget ?? 'unknown') +
      '. Owner hours/day: ' +
      (b.hoursPerDay ?? 'unknown') +
      '. Risk tolerance: ' +
      (b.risk || 'unknown') +
      '.',
    ...(['problem', 'solution', 'resources', 'expertise', 'assets', 'customers', 'technical'] as const)
      .filter((k) => b[k])
      .map((k) => k + ': ' + b[k]?.slice(0, 90)),
    kit.safeguard,
    'Treat owner inputs as hypotheses. Cite dated sources or flag gaps, include contrary evidence and request approvals. No purchases, customer contact, private data or publishing.',
  ].join('\n')
  const assignments: FounderState['assignments'] = !lead
    ? []
    : [
        {
          employeeId: lead.id,
          title: 'Assess demand and recommend the first test',
          objectiveId: milestones[0].id,
          instructions:
            'Prepare an opportunity brief. Compare target buyer pain, two named current alternatives and their verified pricing, routes to the decision maker, a differentiated pilot, unit economics, technical constraints, regulatory review and a pre-mortem. Recommend a go, pivot or stop criterion and a measurable no-spend validation test. Separate observed facts from assumptions.\n' +
            context,
        },
        {
          employeeId: analyst.id,
          title: milestones[0].title,
          objectiveId: milestones[0].id,
          instructions:
            'Prepare a sourced comparison of competitors and current alternatives. Include dates, buyer evidence, purchase process, unresolved gaps and an interview guide.\n' +
            context,
        },
        {
          employeeId: maker.id,
          title: milestones[1].title,
          objectiveId: milestones[1].id,
          instructions:
            'Prepare a minimum deliverable specification, dependencies, estimated cost per unit and a verification checklist. Compare a manual pilot with a build.\n' +
            context,
        },
      ].map((a) => ({ ...a, id: uid() }))
  return founderSchema.parse({
    brief: b,
    assessment,
    assumptions,
    assignments,
    milestones,
    kits: [],
    previous: [],
  })
}

export function establishPlan(org: Org, input: Brief, at = Date.now()) {
  const plan = makePlan(org, input)
  org.founder = plan
  const root = org.objectives.find((o) => o.name === org.objective)
  for (const m of plan.milestones)
    org.objectives.push({
      id: m.id,
      name: m.title,
      parentId: root?.id,
      employeeId: m.employeeId,
      at,
      data: {
        founder: true,
        phase: m.phase,
        priority: m.status === 'Active' ? 'High' : 'Normal',
        status: m.status,
      },
    })
}

export function evidenceStatus(a: Assumption, records: MemoryRecord[]): Assumption['status'] {
  const valid = (id: string) =>
    records.some(
      (r) =>
        r.id + '@' + r.version === id &&
        r.scope === 'company' &&
        r.status === 'approved' &&
        ['result', 'fact', 'observation'].includes(r.kind) &&
        r.source &&
        r.evidence?.summary &&
        r.verifiedAt &&
        (!r.expiresAt || r.expiresAt > Date.now()),
    )
  if ([...a.evidence, ...a.contraryEvidence].some((id) => !valid(id))) return 'outdated'
  if (a.evidence.length && a.contraryEvidence.length) return 'inconclusive'
  if (a.contraryEvidence.length) return 'contradicted'
  if (a.evidence.length) return a.status === 'supported' ? 'supported' : 'partially-supported'
  return 'unverified'
}
