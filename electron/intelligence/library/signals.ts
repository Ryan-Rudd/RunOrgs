// An intent needs both a problem and a compatible goal. These rules supply
// recall when an owner describes the problem without naming the method.
type Signal = [problem: RegExp, goal: RegExp, candidates: string, reason: string]
const plan =
  /\b(build|design|new|start|creat\w*|evaluat\w*|assess|open|idea|plan\w*|strategy|launch\w*|develop\w*|make|validat\w*|test|want|need|explor\w*|set up|go to market|viable|viability)\b/
const optimize =
  /\b(profitability|improv\w*|diagnos\w*|increas\w*|grow\w*|raise|more|declin\w*|fall\w*|drop\w*|worse|los\w*|reduce|rais\w*|shrink\w*|falling|stuck|fix|optimi[sz]\w*|stall\w*|why|slow\w*|cut|shorten|prevent|stop|low|less|high)\b/
const signals: Signal[] = [
  [
    /\b(?:incumbent|entrenched|established (?:industry )?(?:platform|vendor|software)|replace (?:a |the )?(?:market leader|existing platform)|switch (?:from|away)|compete with)\b/,
    /\b(?:replace|build|enter|switch|compete|launch|develop|win|migrate)\b/,
    'inversion switching-costs positioning',
    'A buyer can reject an improvement when migration, retraining or downtime outweigh its benefit.',
  ],
  [
    /\b(marketplace\w*|two sided|buyers and sellers|sellers and buyers|matching platform|supply and demand)\b/,
    plan,
    'marketplace-cold-start marketplace-liquidity network-effects disintermediation-risk beachhead-market',
    'Both sides need timely matches and a reason to return.',
  ],
  [
    /\b(business (?:idea|plan|model|venture)|(?:start|launch|open|found|create|build|run) (?:a |an |my |our )?(?:(?!website |page |app |software |for |report )[a-z]+ ){0,3}(?:business|company)|startup|venture|new service|new product|product idea|entrepren\w*|side hustle|idea for)\b/,
    plan,
    'customer-discovery willingness-to-pay-testing unit-economics inversion riskiest-assumption-testing market-segmentation',
    'Validate a buyer, a purchase and viable delivery before committing.',
  ],
  [
    /\b(pric\w*|subscriptions?|fees?|rates?|monthly plans?|tier\w*)\b/,
    /\b(rais\w*|drop\w*|increas\w*|decreas\w*|reduc\w*|change|lower|cut|discount|adjust\w*|cheaper)\b/,
    'contribution-margin pricing-elasticity break-even-analysis experiment-design',
    'A price change affects contribution per buyer and the volume needed to recover it.',
  ],
  [
    /\b(revenue|sales|turnover|top line)\b/,
    /\b(less money|expenses? (?:are )?(?:up|increas\w*)|losing money|profit\w* (?:is |are )?(?:down|fall\w*|shrink\w*)|erod\w* margins?)\b/,
    'gross-margin contribution-margin operating-margin customer-acquisition-cost bottleneck-identification',
    'Reconcile changes in sales, product mix, direct costs and overhead.',
  ],
  [
    /\b(profit\w*|margin\w*|losing money|profit and loss|unprofitable)\b/,
    optimize,
    'contribution-margin pareto-principle bottleneck-identification pricing-elasticity',
    'Identify the largest controllable sources of lost contribution.',
  ],
  [
    /\b(website|web site|landing page|home ?page|webpage|marketing site|storefront)\b/,
    plan,
    'positioning messaging-hierarchies marketing-customer-journey-mapping conversion-optimization accessibility',
    'A visitor needs a credible offer and a clear path to act.',
  ],
  [
    /\b(churn|cancellations|cancel\w*|retention|attrition|customers leave|lost customers|losing customers|subscribers leave)\b/,
    optimize,
    'cohort-analysis root-cause-analysis customer-interviews customer-retention',
    'Separate timing and segment effects from actual reasons for leaving.',
  ],
  [
    /\b(hir\w*|recruit staff|additional employee|add headcount|expand the team|staffing)\b/,
    /\b(should|whether|decid\w*|need|cost|compare|afford|when|justify|worth|evaluat\w*)\b/,
    'capacity-planning marginal-analysis opportunity-cost',
    'Compare unmet demand with the incremental cost and displaced alternatives.',
  ],
  [
    /\b(mobile app\w*|ios|android|application|saas|software|app|product development)\b/,
    plan,
    'user-interviews minimum-viable-products technical-feasibility prototype-testing acceptance-criteria',
    'Test the core user workflow and feasibility before expanding scope.',
  ],
  [
    /\b(sales pipeline|sales funnel|close rate|deal flow|lead conversion|prospects|stalled deals)\b/,
    optimize,
    'lead-qualification pipeline-management bottleneck-identification conversion-optimization',
    'Locate where qualified opportunities stop progressing.',
  ],
  [
    /\b(advertis\w*|ad campaign|marketing campaign|ads|paid campaign|ad creative|promotion campaign)\b/,
    plan,
    'customer-awareness-stages offer-design audience-segmentation campaign-experimentation',
    'Match an offer to the audience and measure its incremental effect.',
  ],
  [
    /\b(bottleneck\w*|backlog\w*|delay\w*|queue\w*|throughput|cycle time)\b/,
    optimize,
    'bottleneck-identification process-mapping capacity-planning queue-management',
    'Find the limiting step before adding resources.',
  ],
  [
    /\b(competitors?|market|sector|industry)\b/,
    /\b(research|analy[sz]\w*|study|assess|survey|compare|size|estimate|enter)\b/,
    'market-segmentation competitive-positioning porters-five-forces',
    'Compare the reachable market and real alternatives for one buyer group.',
  ],
  [
    /\b(conflicting|contradict\w*|disagree\w*|inconsistent|different estimates)\b/,
    /\b(evidence|data|estimates?|sources?|studies|claims?|reports?|figures)\b/,
    'map-versus-territory falsification sensitivity-analysis',
    'Check whether sources measure the same underlying outcome.',
  ],
  [
    /\b(production|critical|migration|architecture|costly|expensive|irreversible)\b/,
    /\b(review|plan|evaluat\w*|decid\w*|deploy|choose|assess|design)\b/,
    'inversion reversibility dependency-management',
    'A failure could be costly to undo.',
  ],
  [
    /\b(sunk|already spent|already invested|invested so much)\b/,
    /\b(continue|persist|stop|quit|justify|abandon|change|keep)\b/,
    'sunk-cost-fallacy opportunity-cost',
    'Past spending can obscure the value of the next commitment.',
  ],
  [
    /\b(only|just|exclude|ignore)\b/,
    /\b(successful|winners|survivors|success stories|top performers)\b/,
    'survivorship-bias base-rates',
    'The comparison may omit unsuccessful cases.',
  ],
  [
    /\b(prove|confirm|supporting|ignore contrary)\b/,
    /\b(belief|hypothesis|theory|assumption|already|we are right|i am right|evidence)\b/,
    'confirmation-bias falsification',
    'Test whether contrary observations would change the conclusion.',
  ],
]
export function classify(text: string) {
  const found = new Map<string, { score: number; reason: string }>()
  for (const [problem, goal, ids, reason] of signals) {
    if (!problem.test(text) || !goal.test(text)) continue
    for (const [position, key] of ids.split(' ').entries()) {
      if (!found.has(key)) found.set(key, { score: 60 - position * 3, reason })
    }
  }
  return found
}

export const overlap = [
  ['pre-mortem-analysis', 'inversion'],
  ['continuous-improvement', 'kaizen'],
  ['bottleneck-identification', 'theory-of-constraints'],
  ['customer-journey-mapping', 'marketing-customer-journey-mapping', 'journey-mapping'],
  ['customer-interviews', 'user-interviews'],
  ['competitive-positioning', 'positioning'],
  ['sensitivity-analysis', 'financial-sensitivity-analysis'],
  ['product-retention', 'financial-retention', 'customer-retention'],
  ['responsibility-assignment', 'raci'],
  ['anchoring', 'anchoring-bias'],
]
