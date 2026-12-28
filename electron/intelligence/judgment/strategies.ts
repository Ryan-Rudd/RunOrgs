import type { Need, Signals } from './signals'

// Ordinal priors about how a test works. They are comparison aids, never
// observed economics, confidence estimates or evidence that the buyer exists.
// Higher is better on every axis. Budget means affordability, risk means safety.
type Profile = [
  budget: number,
  access: number,
  speed: number,
  value: number,
  feasibility: number,
  distinctiveness: number,
  safety: number,
  reversibility: number,
]
const profiles = {
  records: [5, 3, 5, 2, 5, 1, 5, 5],
  controlled: [4, 3, 4, 4, 4, 3, 4, 5],
  manual: [4, 4, 5, 3, 3, 3, 4, 5],
  tooling: [2, 2, 2, 5, 3, 5, 3, 2],
  partner: [4, 2, 2, 4, 3, 4, 3, 4],
  organic: [5, 3, 2, 4, 4, 3, 5, 5],
  outreach: [5, 4, 4, 3, 4, 4, 4, 5],
  paid: [2, 4, 5, 4, 4, 2, 2, 4],
  staffed: [1, 3, 1, 5, 3, 4, 3, 1],
  hold: [5, 2, 3, 1, 5, 1, 5, 5],
} satisfies Record<string, Profile>
type Mode = keyof typeof profiles
type Route = {
  mode: Mode
  mechanism: string
  reason: string
  tradeoff: string
}
export type Option = Omit<Route, 'mode'> & { score: number }

const option = (mode: Mode, mechanism: string, reason: string, tradeoff: string): Route => ({
  mode,
  mechanism,
  reason,
  tradeoff,
})
const referral = option(
  'partner',
  'Test referrals from an adjacent provider at the point of purchase.',
  'An existing adviser may already see the problem and reach the budget holder.',
  'Shared margin and channel dependence can outweigh lower prospecting cost.',
)
const discovery = option(
  'outreach',
  'Trace recent purchases with buyers of an existing alternative.',
  'A real purchase reveals switching criteria, authority and available budget.',
  'Prior spend alone cannot establish demand for this offer.',
)
const wait = option(
  'hold',
  'Keep current commitments and set a dated decision checkpoint.',
  'Preserves cash until the next observation resolves a material uncertainty.',
  'Delay can lose a timely opportunity and produces little evidence by itself.',
)
const pilots = option(
  'controlled',
  'Test one priced outcome with a narrow buyer group and a stop date.',
  'A concrete commitment distinguishes willingness to pay from polite interest.',
  'A highly supported pilot can overstate repeatability.',
)
const historical = option(
  'records',
  'Reconstruct recent transactions by segment and compare like periods.',
  'Existing records can separate a mix shift from a change within a segment.',
  'Missing costs and inconsistent definitions can distort the result.',
)
const adjacent = option(
  'tooling',
  'Add one missing workflow to the system customers already use.',
  'An extension can create a reason to buy without a full cutover.',
  'Interface access, platform terms and incumbent bundling constrain margins.',
)
const campaign = option(
  'paid',
  'Propose a capped advertising test against an untreated comparison group.',
  'A comparison can distinguish incremental buyers from conversions that would happen anyway.',
  'Spend is at risk and a small sample may be inconclusive.',
)
const specialize = option(
  'manual',
  'Deliver a tightly scoped service manually for one buyer segment.',
  'A real transaction exposes exceptions, labor and buyer objections before automation.',
  'Founder labor can hide an uneconomic cost per outcome.',
)
const owned = option(
  'organic',
  'Publish a buyer diagnostic tied to one costly recurring problem.',
  'A useful self-assessment can attract buyers who already recognize the problem.',
  'Distribution takes time and readers may never convert.',
)
const activeBase = option(
  'records',
  'Revisit eligible stalled or former accounts by recorded loss reason.',
  'Prior conversations may reveal a newly removable purchase barrier.',
  'Past contacts may be stale and the result may not extend to new accounts.',
)

function opportunity(s: Signals) {
  if (s.calls)
    return option(
      'outreach',
      'Look for public staffing vacancies or limited coverage hours and test overflow demand.',
      'A coverage gap suggests a specific question for the person responsible for scheduling.',
      'A vacancy can mean a preference for human staff. Verify actual missed demand.',
    )
  if (s.agency)
    return option(
      'outreach',
      'Check facility opening notices and approaching service renewals for a buying window.',
      'A new premises or expiring agreement can put vendor selection on the calendar.',
      'A site may already be under a portfolio-wide contract.',
    )
  return option(
    'outreach',
    'Find a dated buying trigger such as an expansion, vacancy or supplier renewal.',
    'A timing signal gives an account owner a concrete reason to consider a new offer.',
    'The event may be unrelated to budget. Confirm the purchasing process first.',
  )
}

function routes(s: Signals): Route[] {
  switch (s.need) {
    case 'market':
      return [
        option(
          'manual',
          'Broker one narrow type of transaction by hand before automating matches.',
          'Manual matches reveal which side is scarce and why transactions fail.',
          'Concierge effort can conceal weak liquidity at scale.',
        ),
        option(
          'organic',
          'Start with a vetted supplier directory funded by qualified introductions.',
          'A directory tests buyer search demand without operating checkout.',
          'Bypass is easy and supplier-paid placement can undermine trust.',
        ),
        option(
          'partner',
          'Aggregate verified buyer requests through an existing trade network.',
          'Concentrated demand gives suppliers a reason to respond.',
          'The network may own the customer relationship.',
        ),
        option(
          'tooling',
          'Test a single-sided purchasing workflow instead of a transaction marketplace.',
          'Buyers may pay to compare offers even when repeat transactions move off-platform.',
          'Software adoption and data access become the main risks.',
        ),
      ]
    case 'replacement':
      return [
        option(
          'manual',
          'Reproduce one costly incumbent workaround alongside the current system.',
          'Side-by-side work tests measurable benefits before asking anyone to migrate.',
          'Manual work can fail to reveal integration costs at scale.',
        ),
        adjacent,
        option(
          'outreach',
          'Test a standalone offer with new operators before they adopt an incumbent.',
          'Greenfield buyers avoid migration and contractual lock-in.',
          'They may be harder to reach or have smaller budgets.',
        ),
        option(
          'partner',
          'Offer migration support through a specialist implementation partner.',
          'An implementer can surface real export constraints and renewal windows.',
          'Partner incentives and project fees can erase the switching benefit.',
        ),
      ]
    case 'supply':
      return [
        option(
          'outreach',
          'Collect exact part requests from service teams and quote confirmed matches before stocking.',
          'Demand records can show repeat needs and the cost of waiting.',
          'Order-by-order supply may miss urgent repairs.',
        ),
        option(
          'partner',
          'Arrange authorized distributor fulfillment against confirmed orders.',
          'A distributor can provide traceability and stock without a warehouse investment.',
          'Delivery control, availability and gross margin depend on supplier terms.',
        ),
        option(
          'controlled',
          'Reserve a limited replenishment batch for repeat buyers against written commitments.',
          'Restricted stock can shorten downtime on recurring items.',
          'Compatibility mistakes or revised parts can strand inventory.',
        ),
        option(
          'organic',
          'Offer a compatibility and sourcing service for difficult requests.',
          'Buyer time saved could support a fee even with irregular replacement demand.',
          'Technical verification requires qualified help and clear liability boundaries.',
        ),
      ]
    case 'customers':
      return [opportunity(s), referral, owned, ...(s.operating || s.audience ? [activeBase] : []), campaign]
    case 'price':
      return [
        option(
          'controlled',
          'Compare new offers with the current price on comparable eligible cohorts.',
          'This tests conversion and contribution without migrating the installed base.',
          'A short observation window can miss churn and support costs.',
        ),
        option(
          'manual',
          'Offer a limited entry tier with explicit service boundaries.',
          'Lower delivery cost could make a lower entry price sustainable.',
          'Tier complexity and downgrades can reduce contribution.',
        ),
        option(
          'records',
          'Keep the current price and investigate losses by buyer segment and setup burden.',
          'This separates affordability objections from fulfillment or onboarding friction.',
          'Loss reasons may be incomplete and stated preferences can mislead.',
        ),
        option(
          'partner',
          'Test a prepaid commitment with a channel partner.',
          'Committed volume could fund discounts while reducing acquisition expense.',
          'A single large account may demand costly support and special terms.',
        ),
      ]
    case 'hiring':
      return [
        option(
          'records',
          'Measure queue age, lost work and time spent waiting on other teams.',
          'Separates a capacity shortage from weak demand or blocked handoffs.',
          'Poor time records can hide the true constraint.',
        ),
        option(
          'controlled',
          'Reassign capacity for one delivery cycle and measure completed outcomes.',
          'A reversible transfer tests whether extra staffing changes throughput.',
          'The displaced work also has an opportunity cost.',
        ),
        option(
          'partner',
          'Contract one bounded specialist deliverable with acceptance criteria.',
          'A fixed output can absorb temporary demand without a permanent payroll commitment.',
          'Knowledge transfer and coordination take staff time.',
        ),
        option(
          'staffed',
          'Consider permanent hiring against demonstrated recurring demand.',
          'A dedicated role can protect continuity when the constraint persists.',
          'Recruiting, ramp time and recurring payroll limit reversibility.',
        ),
      ]
    case 'profit':
      return [
        historical,
        option(
          'manual',
          'Time representative orders through fulfillment, rework and support.',
          'Unrecorded labor may consume the apparent margin.',
          'An atypical sample can overstate the operational impact.',
        ),
        option(
          'controlled',
          'Compare contribution from matched acquisition cohorts by channel.',
          'Separates rising acquisition expense from changes in customer mix.',
          'Attribution and payback windows can obscure long-term returns.',
        ),
      ]
    case 'retention':
      return [
        option(
          'records',
          'Split cancellations before first value from departures after repeated use.',
          'Timing can distinguish setup failure from weak ongoing value.',
          'Timing alone does not establish cause.',
        ),
        option(
          'controlled',
          'Compare assisted activation with normal onboarding in an eligible cohort.',
          'A controlled intervention tests whether removing setup friction changes retention.',
          'Support cost can exceed the saved contribution.',
        ),
        option(
          'outreach',
          'Reconstruct the last useful task with former and retained customers.',
          'Contrasting actual histories can reveal substitution or unresolved failures.',
          'Response bias limits conclusions from interviews.',
        ),
        option(
          'tooling',
          'Test payment recovery separately from voluntary departures.',
          'A recoverable payment failure calls for a different intervention.',
          'Billing changes require permission and can annoy customers.',
        ),
      ]
    case 'capacity':
      return [
        option(
          'records',
          'Trace wait and processing times from arrival to completion.',
          'Identifies the constraint before resources move.',
          'Incomplete event history can hide rework.',
        ),
        option(
          'controlled',
          'Limit work in progress at the upstream handoff for one cycle.',
          'A reversible release change can reduce queueing without hiring.',
          'Overly tight limits may starve the constrained station.',
        ),
        option(
          'partner',
          'Reserve external overflow capacity for the peak period.',
          'A partner can absorb variable demand without fixed expansion.',
          'Handoffs can increase defects and confidentiality risk.',
        ),
      ]
    case 'engineering':
      return [
        option(
          'controlled',
          'Compare a representative end-to-end workflow using existing infrastructure.',
          'A realistic test can expose interface and data constraints early.',
          'A limited trial can miss maintenance and scale costs.',
        ),
        option(
          'tooling',
          'Build the differentiated component behind a replaceable interface.',
          'Direct control can protect a workflow that standard solutions cannot satisfy.',
          'Maintenance and implementation time become internal commitments.',
        ),
        option(
          'partner',
          'Evaluate an existing product against the hard requirements and an exit test.',
          'Buying can remove routine implementation effort.',
          'Licensing, interoperability and switching costs can compound.',
        ),
      ]
    case 'creative':
      return [
        option(
          'organic',
          'Lead with an editorial sequence showing the customer problem and outcome.',
          'A narrative can establish relevance before asking for action.',
          'Long copy can bury the primary action on a phone.',
        ),
        option(
          'manual',
          'Lead with documentary evidence of actual work and annotated details.',
          'Visible process evidence may answer a credibility objection.',
          'This depends on authorized assets and verifiable claims.',
        ),
        option(
          'controlled',
          'Make the first interaction a guided comparison or service selector.',
          'A useful decision tool can reduce choice overload.',
          'Interactive choices need accurate data, keyboard support and a clear fallback.',
        ),
      ]
    case 'venture':
      return [specialize, pilots, referral, ...(s.digital ? [adjacent] : [opportunity(s)]), discovery]
    case 'investment':
      return [pilots, wait, referral]
    default:
      return []
  }
}

// Compare the same dimensions for each route. Signals are provisional hints.
// A preference changes fit, never authority or factual status.
function assess(route: Route, s: Signals): Option {
  const { mode, mechanism, reason, tradeoff } = route
  const [budget, access, speed, value, feasibility, distinct, safety, reverse] = profiles[mode]
  const weights = [
    s.shortCash ? 5 : 2,
    3,
    s.urgent || s.early ? 4 : 2,
    s.operating || s.financeRole ? 4 : 2,
    3,
    s.competition ? 4 : 1,
    s.regulated ? 5 : 2,
    s.early || s.allIn ? 4 : 2,
  ]
  const factor = profiles[mode].reduce((sum, v, i) => sum + v * weights[i], 0) / weights.reduce((n, v) => n + v, 0)
  let score = factor * 15
  const reasons: [number, string][] = []
  const fit = (condition: boolean, n: number, note: string) => {
    if (condition) {
      score += n
      reasons.push([n, note])
    }
  }
  fit(s.partner && mode === 'partner', 30, 'Verify the potential partner’s access and commercial terms.')
  fit(s.advertising && mode === 'paid', 28, 'Require evidence of incremental contribution before expansion.')
  fit(s.audience && mode === 'organic', 18, 'Check reach against the available audience.')
  fit(s.preferOrganic && mode === 'organic', 26, 'Fits an inbound preference.')
  fit(s.technical && mode === 'tooling', 18, 'Confirm available engineering capacity.')
  fit(s.thinTeam && (mode === 'manual' || mode === 'staffed'), -13, 'Check limited team capacity.')
  fit(s.highService && mode === 'manual', -10, 'Validate the labor burden.')
  fit(s.selfServe && mode === 'tooling', 12, 'Confirm self-service demand.')
  fit(s.calls && mode === 'manual' && s.need === 'venture', 10, 'Test coverage exceptions before automating.')
  fit(s.early && mode === 'records', -20, 'An early venture may lack comparable history.')
  fit(s.need === 'market' && mode === 'manual', 13, 'Tests both sides before investing.')
  fit(s.need === 'replacement' && mode === 'manual', 11, 'Avoid forced migration at entry.')
  fit(s.need === 'price' && mode === 'controlled', 10, 'Protect existing commitments.')
  fit(s.operating && mode === 'records', 11, 'Check the existing customer base first.')
  fit(s.need === 'retention' && s.activation && mode === 'controlled', 15, 'Test the activation hypothesis.')
  fit(s.need === 'hiring' && s.queue && mode === 'controlled', 13, 'Check whether capacity relieves the queue.')
  fit(
    (s.need === 'hiring' || s.need === 'profit' || s.need === 'retention' || s.need === 'capacity') &&
      mode === 'records',
    9,
    'Locate the affected segment first.',
  )
  fit(s.need === 'venture' && mode === 'manual', 10, 'Tests fulfillment before scaling.')
  fit(s.evidence && mode === 'controlled', 7, 'Verify the available evidence against a control.')
  fit(!s.evidence && ['paid', 'staffed', 'tooling'].includes(mode), -8, 'Demand evidence still needs checking.')
  fit(s.competition && distinct < 3, -5, 'Crowded channels make differentiation harder.')
  fit(s.regulated && safety < 4, -10, 'Require separate risk clearance.')
  fit(s.shortCash && budget < 4, -13, 'Check affordability before committing.')
  fit(s.urgent && speed < 3, -9, 'May miss the decision window.')
  fit(s.thinTeam && feasibility < 4, -5, 'Verify delivery capacity.')
  fit(s.salesRole && access >= 4, 3, 'Prioritize reachable buyers.')
  fit(s.technicalRole && mode === 'controlled', 3, 'Tests feasibility directly.')
  fit(s.financeRole && value > 3 && reverse > 3, 4, 'Protect the option to reverse.')
  const note = reasons.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0]?.[1]
  return {
    mechanism,
    tradeoff,
    reason: note ? reason + ' ' + note : reason,
    score: Math.max(0, Math.min(100, Math.round(score))),
  }
}

export function rank(s: Signals): Option[] {
  const allowed = routes(s).filter(
    ({ mode }) =>
      !(mode === 'paid' && (s.noPaid || s.shortCash)) &&
      !(mode === 'partner' && s.noPartner) &&
      !(mode === 'outreach' && s.noOutbound),
  )
  const sorted = allowed
    .map((route) => ({ mode: route.mode, option: assess(route, s) }))
    .sort((a, b) => b.option.score - a.option.score)
  const modes = new Set<Mode>()
  const result: Option[] = []
  for (const { mode, option } of sorted) {
    if (modes.has(mode)) continue
    modes.add(mode)
    result.push(option)
    if (result.length === 3) break
  }
  return result.length < 2 ? [] : result
}
export function recommendation(best: Option) {
  return best.mechanism + ' ' + best.reason
}
export const gates: Record<Need, string> = {
  customers:
    'Track qualified conversations and contribution after channel cost. Change course if buying authority, conversion or payback fails the agreed threshold.',
  market:
    'Validate both sides, fill time, bypass risk and net take after acquisition and disputes. If matches move off-platform, test a buyer tool before building checkout.',
  supply:
    'Verify item fit, supplier authorization, landed cost, lead time and return terms against an actual request. Defer inventory until repeat demand covers carrying risk.',
  replacement:
    'Compare export, retraining and downtime against the benefit. If switching fails, validate an add-on or target greenfield buyers before a full migration.',
  price:
    'Keep existing terms while comparing contribution per eligible prospect after conversion, churn and support costs. Reverse the proposal if retained contribution falls.',
  hiring:
    'Compare incremental throughput and contribution against fully loaded pay and displaced work. Defer hiring if adoption or sales is the constraint.',
  profit:
    'Reconcile price, volume, mix, direct costs, acquisition and overhead. Trace the largest residual to records before attributing cause.',
  retention:
    'Compare cancellation rates per exposed cohort before and after activation. Verify causes with usage history or exit evidence before choosing a fix.',
  capacity:
    'Move resources only if the limiting queue persists. Measure end-to-end completion time and defects after the change.',
  engineering:
    'Check integration, data access, failure recovery and operating cost before committing. Stop rollout if the representative workflow cannot recover safely.',
  creative:
    'Compare rendered directions at real viewing sizes. Reject a treatment if the intended action becomes hard to find, read or complete.',
  venture:
    'Put the weakest buyer or delivery assumption before the first irreversible cost. Set a dated test, owner, cost ceiling and measurable go or stop condition.',
  investment:
    'Compare incremental contribution against the best displaced use of cash. Delay expansion if the expected return depends on an unverified assumption.',
}
