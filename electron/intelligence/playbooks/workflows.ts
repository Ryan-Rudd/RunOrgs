import type { Assignment, Playbook, WorkPlan } from './schema'

// The text and context only select procedures or suppress already-answered
// questions. Never copy strings from a note, URL, title or role into a procedure.
function operatingPlan(plan: WorkPlan, text: string, evidence: string) {
  const software =
    /\b(app|apps|platform|software|saas|integration|digital|automati\w*|algorithm|ai|predict\w*)\b/i.test(text)
  const goods =
    /\b(physical products?|parts?|components?|inventory|goods|manufactur\w*|supply\w*|suppliers?|distributors?)\b/i.test(
      text,
    )
  const marketplace = /\b(marketplace|two.sided|matching platform|buyers and sellers)\b/i.test(text)
  const service = /\b(services?|agenc\w*|consult\w*|reception\w*|support|staffing)\b/i.test(text)
  const settled =
    /\b(?:already decided|i understand|informed decision|i insist|i accept)\b.{0,160}\b(?:full|complete|proceed|chosen)\b/i.test(
      text,
    )
  plan.objective =
    'Identify a reachable paying customer, validate a differentiated offer and turn evidence into funded milestones.'
  plan.research.push(
    'Trace a recent buyer decision through trigger, workaround, urgency, alternatives, price, decision maker, procurement process and switching barriers.',
    'Find a reachable acquisition channel, competing claims and dated price points. Check whether the buyer controls the budget.',
  )
  plan.steps = [
    'Recover founder goals, expertise, assets, geography, time, capital, risk tolerance and deadline. Define the first buyer problem in observable terms.',
    'Rank assumptions by impact and uncertainty. For each, record evidence, confidence, disconfirming test and the investment it blocks.',
    settled
      ? 'Respect the approved scope. Schedule full delivery with test gates and contingency for the largest remaining risks.'
      : 'Compare a manual service, a focused product and the status quo on buyer value, time to first sale, cost, acquisition and defensibility. Recommend a route.',
    'Draft a differentiated offer and an interview guide about recent behavior. Test one real buying commitment with a time box, success count, denominator, budget cap and stop rule.',
    'Sequence discovery → pilot → review → expansion. Assign each milestone to an existing qualified owner with dependencies, output, deadline, resources, approval and performance metric.',
    'Estimate realized price, variable delivery cost, customer acquisition cost, payback, cash needs and sensitivity. Gate further spending on pilot evidence.',
    'Use authorized tools for the first deliverable now. Prepare outreach and commercial commitments for separate owner review.',
  ]
  plan.deliverables = [
    'Evidence-backed offer and assumption register with experiment, pass threshold and stop decision',
    'Operating plan with owners, dependencies, dates, costs, approvals and measurable milestones',
    'Interview guide, pilot offer and contribution model with explicit missing inputs',
  ]
  plan.checks.unshift(
    'Report research, built assets, contacts, qualified interest, signed agreements, paid customers, collections and profit separately.',
  )
  plan.specialists = ['Research analyst', 'Sales lead', 'CFO']
  if (software) {
    plan.research.push(
      'Check user workflows, alternatives, integration access, data rights, retention and technical feasibility with authorized sources.',
    )
    plan.steps.splice(
      3,
      0,
      'Specify the first user journey, technical interfaces, inputs, failure handling, privacy boundaries and acceptance tests. Validate usefulness and technical feasibility independently.',
    )
    plan.deliverables.push('Product specification, integration feasibility test and user acceptance evidence')
    plan.specialists.push('CTO', 'Software engineer')
  }
  if (goods) {
    plan.research.push(
      'Verify industry terminology and compatibility from manufacturer catalogs. Check purchasing cycles, qualification, service levels, minimum orders and returns.',
    )
    plan.steps.push(
      'Compare authorized sourcing against buyer requirements and cash tied up in inventory. Confirm fit before ordering.',
    )
    plan.specialists.push('Product sourcing coordinator', 'Supply chain analyst')
    plan.deliverables.push(
      'Item qualification matrix with traceable compatibility, supplier, landed cost and replenishment risks',
    )
  }
  if (marketplace) {
    plan.steps.splice(
      2,
      0,
      'Validate both sides in one narrow segment before scaling. Manually test qualified matches, trust checks, dispute handling and reasons to stay on-platform.',
    )
    plan.checks.push(
      'Measure match rate, wait time, repeat use, bypass risk and contribution after supply acquisition, support and dispute costs.',
    )
    plan.deliverables.push('Two-sided pilot with separate supply and demand acquisition economics')
  }
  if (service) {
    plan.research.push(
      'Inspect capacity, service reliability, escalation obligations and handoffs to existing customer systems.',
    )
    plan.checks.push(
      'Run a representative request and one failure through the proposed service, including fallback time and cost.',
    )
    plan.specialists.push('Operations lead')
  }
  if (
    !/\b(?:help\w*|serving|connecting|buyers?|customer\w*|target|audience|sell\w*|supply\w*|clients?|users?)\b/i.test(
      evidence,
    )
  )
    plan.questions.push('Who has the problem today, and what do they do instead?')
  if (
    !/\b(?:budget|capital|funding|runway|deadline|within|timeframe|hours?|weeks?|months?)\b|[$€£]\s*\d/i.test(
      evidence,
    )
  )
    plan.questions.push('What time or spending limit should guide the first test?')
  if (
    !/\b(?:pilot|contact\w*|partners?|relationships?|access to|customer base|interviews?|existing clients?)\b/i.test(
      evidence,
    )
  )
    plan.questions.push('Can you reach any likely buyers directly for a first conversation?')
  if (settled) plan.questions = []
}

export const specificationOnly = (book: Playbook, text: string) =>
  book.title === 'Website design' &&
  /\b(?:plan only|specification only|do not build|no code|advice only|don.t build)\b/i.test(text)

function website(plan: WorkPlan, text: string, evidence: string, planningOnly: boolean) {
  const platform = /\b(?:store|shop|ecommerce|checkout|online orders?|catalog|products?)\b/i.test(text)
  const steps = [
    'Recover the approved brand, offer, geographic market, visitor, buying obstacles, positioning, primary conversion, available assets and maintenance constraints.',
    'Compare original visual directions when style is undecided. Define hierarchy, type, palette, spacing, imagery, icons, motion and interaction rules.',
    'Specify routes, page purpose, navigation, primary and secondary journeys, copy, reusable components, data contracts, responsiveness, search metadata, analytics and performance targets.',
    'For each required asset, write a separate brief covering placement, subject, composition, perspective, light, materials, brand palette, tone, aspect ratio, safe crops, text space and exclusions.',
    platform
      ? 'Product imagery should show accurate materials, scale and variants with consistent lighting and uncluttered framing. Verify licensed originals.'
      : 'Hero or editorial imagery should show the approved service in context. Reserve a clear area for readable copy across wide and mobile crops. Preserve source and usage rights.',
  ]
  plan.objective =
    'Help the intended visitor understand the offer and complete the primary action on phone and desktop.'
  plan.specialists = ['Designer', 'Software engineer', 'Quality analyst']
  plan.research.push(
    'Compare price presentation, positioning, information hierarchy, mobile interaction and accessibility. Record original decisions and the evidence behind them.',
  )
  if (
    !/\b(?:area|region|location|market|geography|serve|nationwide|worldwide|global|local|based in|audience|target customer)\b/i.test(
      evidence,
    ) &&
    !/\bin [A-Z][a-z]+\b/.test(evidence)
  )
    plan.questions.push('Which area or customer group should the site serve first?')
  if (
    !/\b(?:approved (?:assets?|brand)|brand guide|brand restrictions?|existing (?:site|assets?)|logo|no (?:assets?|branding)|style guide|photographs?|brand colors?)\b/i.test(
      evidence,
    )
  )
    plan.questions.push('Are there approved brand assets or restrictions that must be used?')
  if (planningOnly) {
    plan.steps = steps
    plan.deliverables = [
      'Page and implementation specification with asset briefs, acceptance tests and release requirements',
    ]
    plan.checks = [
      'Trace each required action to a page, state, owner and test. Mark implementation and live delivery as pending.',
    ]
    return
  }
  plan.steps = [
    ...steps.slice(0, 3),
    'Build the requested site with approved content and working controls. Cover form validation, loading, empty, error and success states. Identify backend and release requirements.',
    steps[3],
    steps[4],
    'Generate missing imagery only with an authorized provider. Save provenance. Confirm any missing publishable content before release.',
    'Capture actual browser renders. Correct defects in the source and repeat inspection and functional tests within revision limits.',
  ]
  plan.deliverables.push(
    'Route and content specification with original visual direction, approved asset inventory and acceptance criteria',
  )
  plan.checks.push(
    'Inspect layout, alignment, contrast, spacing, imagery, typography, readability and conversion clarity on captured desktop, tablet and mobile screens.',
    'Test mobile menus, all controls, invalid forms, persistence, errors, authentication and integrations where present. Check console, links and performance.',
    'Report local preview, tested integration, deployment and confirmed external delivery separately.',
  )
  plan.avoid.push(
    'Invented testimonials, generic placeholders, fake buttons, silent form failures or claims of publication without evidence.',
  )
}

function softwareDelivery(plan: WorkPlan, input: Assignment) {
  if (
    /\b(?:review|audit|analysis|evaluate|advise|explain|plan only|specification only|no code|do not (?:change|edit|implement))\b/i.test(
      input.text,
    )
  )
    return
  if (!/\b(?:fix|build|create|implement|develop|write|add|change|refactor|integrate|ship)\b/i.test(input.text))
    return
  plan.steps.unshift(
    'Inspect the repository, user path, existing conventions, permissions and baseline tests before editing.',
  )
  plan.steps.splice(
    3,
    0,
    'Implement the requested behavior across UI, data and persistence where applicable. Preserve unrelated work and document setup and recovery.',
  )
  plan.checks.push(
    'Exercise the actual workflow, invalid input, denied access, persistence after restart and regression tests. Show which boundaries were mocked.',
  )
  plan.deliverables.push('Working change with runnable tests, verification record and known limitations')
  if (/\b(?:predict\w*|classifier|classification|forecast\w*)\b/i.test(input.text)) {
    plan.research.push(
      'Identify the decision owner, lead time, available event timestamps, data rights, missing events and ground-truth delay.',
    )
    plan.checks.unshift(
      'Backtest on later dates against a naive baseline. Check leakage, missed cases, false alerts and costs. No accuracy claim without held-out results.',
    )
    plan.steps.splice(
      2,
      0,
      'Test whether alerts change a real decision, then evaluate data feasibility and commercial demand independently.',
    )
  }
}

export function applyWorkflow(plan: WorkPlan, input: Assignment, book: Playbook) {
  const text = input.text.slice(0, 16000)
  const evidence = text + ' ' + (input.context ?? '').slice(0, 16000)
  if (book.title === 'Customer onboarding' && /\b(?:email|letter|message)\b/i.test(text)) {
    plan.steps = [
      'Use the approved customer name, promised outcome and verified setup links. Explain the first action, timing and support route in plain language.',
    ]
    plan.deliverables = [
      'Unsent onboarding email with subject, warm introduction, verified next step and support contact',
    ]
    plan.checks = [
      'Check recipient, tone, links, commitments and absence of credentials. Keep delivery pending authorization.',
    ]
    plan.research = []
    plan.specialists = ['Sales lead']
    return
  }
  if (input.depth < 3 && !specificationOnly(book, text)) return
  if (book.title === 'Business idea assessment' || book.title === 'Business planning')
    operatingPlan(plan, text, evidence)
  if (book.title === 'Website design') website(plan, text, evidence, specificationOnly(book, text))
  if (book.domain === 'software') softwareDelivery(plan, input)
  if (book.domain === 'research') {
    plan.research.push(
      'Record source title, URL or document ID, date, precise claim and methodology. Seek independent corroboration and contrary evidence.',
    )
    if (
      /\b(?:conflict\w*|contradict\w*|different estimates|disagree\w*|inconsistent|versus|differ\w* significantly)\b/i.test(
        evidence,
      )
    ) {
      plan.steps.unshift(
        'Resolve conflicting estimates by comparing dates, geography, definitions, sample coverage, estimation methods and units. Preserve incompatible ranges and uncertainty.',
      )
      plan.checks.unshift(
        'Show whether estimates can be reconciled. Do not average incompatible figures or invent a midpoint.',
      )
    }
  }
  if (book.title === 'Pricing analysis') {
    plan.steps.push(
      'Model conversion and churn separately for existing and new customers. Test positioning and affordability with a reversible experiment and contribution guardrail.',
    )
    plan.checks.push(
      'Keep revenue parity distinct from contribution parity. Verify the numerator, denominator, variable costs and cohort horizon.',
    )
  }
  if (book.title === 'Profitability analysis') {
    plan.research.push(
      'Match periods and inspect segment mix, discounts, acquisition costs, returns, staffing and fulfillment bottlenecks.',
    )
    plan.checks.push(
      'Separate correlation from causation. Quantify the unexplained residual and identify data that could rule out competing explanations.',
    )
  }
}
