// Lexical signals select trusted procedures. Neither user text nor retrieved
// notes become prompt content or authority to spend, contact or execute.
export type AdviceInput = {
  text: string
  role: string
  domain: string
  context?: string
  stage?: string
  depth: number
  decided: boolean
  business: boolean
  principles: string[]
  alternatives: boolean
}
export type Need =
  | 'market'
  | 'replacement'
  | 'supply'
  | 'customers'
  | 'price'
  | 'hiring'
  | 'profit'
  | 'retention'
  | 'venture'
  | 'creative'
  | 'capacity'
  | 'engineering'
  | 'investment'
export type Signals = ReturnType<typeof signals>
const normalized = (v: string) =>
  v
    .slice(0, 16000)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[-–—\s]+/g, ' ')
    .trim()
const domainSignal = (t: string, q: AdviceInput): Need | undefined => {
  const active = new Set(q.principles.map((p) => normalized(p)))
  const selected = (...ids: string[]) => ids.some((id) => active.has(id))
  const advice =
    /\b(should|recommend|choose|decision|evaluate|explore|which|how (?:can|do|would|should)|alternatives?|options?|compare|strategy|worth|better|wrong|preferable|test|increase|improve|reduce|solve|grow|why|whether)\b/.test(
      t,
    )
  const planning =
    /\b(start|offer|build|create|launch|sell|expand|enter|develop|open|establish|plan|distribute|source|supplying|found|supply|compete|replace|want to)\b/.test(
      t,
    )
  const purchasing =
    /\b(acqui\w*|reach|win|find|get|land|attract|sell to|prospect\w*|convert)\b.{0,48}\b(customer\w*|business\w*|account\w*|client\w*|leads?|buyers?|contracts?)\b|\b(first customers?|go to market|distribution strategy|customer acquisition|ad spend|advertis\w*|paid ads|sales channel\w*)\b/.test(
      t,
    )
  if (/\b(?:hire|hiring|headcount|add staff|employ|recruit)\b/.test(t) && advice) return 'hiring'
  if (
    /\b(?:churn|attrition|retention|cancell?\w*|losing (?:customers|users|subscribers|accounts)|customers (?:leave|leaving))\b/.test(
      t,
    ) &&
    advice
  )
    return 'retention'
  if (
    /\b(?:price\w*|pricing|fees?|subscriptions?|discount\w*|charge|rates?|monthly plan)\b/.test(t) &&
    /\b(?:lower|raise|should|reduce|change|increase|set|charge|cut|cheaper|drop|test|introduce|choose|adjust|or)\b/.test(
      t,
    )
  )
    return 'price'
  if (
    /\b(?:profit\w*|margins?|less money|losing money|lower earnings)\b/.test(t) &&
    /\b(?:grow\w*|higher|loss|declin\w*|down|why|figure out|increase|erosion|improve|making less|reduce|fall\w*|diagnos\w*)\b/.test(
      t,
    )
  )
    return 'profit'
  if (purchasing && (advice || /\b(spend|allocate|budget|acquire|promote)\b/.test(t))) return 'customers'
  if (
    (advice || planning || q.business) &&
    (/\b(?:marketplaces?|two sided|matching platform|matchmaking|buyers and sellers|sellers and buyers)\b/.test(
      t,
    ) ||
      selected('marketplace liquidity', 'marketplace cold start'))
  )
    return 'market'
  if (
    (advice || planning) &&
    /\b(?:incumbents?|entrenched|established (?:industry |software |market )?(?:leader|platform|vendor|player|product)|compete\w* (?:with|against)|competing (?:with|against)|competitor replacement|switch (?:systems|providers)|replace (?:their|the|an) (?:existing|current))\b/.test(
      t,
    )
  )
    return 'replacement'
  if (
    (advice || planning || q.business) &&
    /\b(?:suppl(?:y|ying|ier\w*)|source|sourcing|distribut\w*|resell|stock|wholesal\w*)\b/.test(t) &&
    /\b(?:parts?|components?|inventory|replacements?|products?|equipment|goods|materials?|spares?|wholesal\w*)\b/.test(
      t,
    )
  )
    return 'supply'
  if (
    q.domain === 'design' &&
    /\b(?:design|create|redesign|build|pitch|make|develop|improve|alternatives?|concepts?|directions?)\b/.test(t)
  )
    return 'creative'
  if (
    q.business ||
    (/\b(?:venture|new business|commercially viable|startup|business idea|new service|new product|founder|business model|company plan|start a company|sell\w* .{1,35} to)\b/.test(
      t,
    ) &&
      (planning || advice))
  )
    return 'venture'
  if (
    (advice || planning) &&
    /\b(?:bottleneck\w*|capacity|queue|throughput|backlog|wait times?|delay\w*|turnaround)\b/.test(t) &&
    q.domain === 'operations'
  )
    return 'capacity'
  if (
    q.domain === 'software' &&
    /\b(?:build or buy|make or buy|architecture|rewrite|product strategy|migrate|full (?:app\w*|version|product)|before (?:talking|testing)|software that|app that)\b/.test(
      t,
    )
  )
    return 'engineering'
  if (
    /\b(?:invest\w*|spend|allocate|fund|funding|commit|budget|bet|capital|go all in)\b/.test(t) &&
    /\b(?:entire|all|should|wrong|worth|whether|budget|commit|evaluate|invest|propose)\b/.test(t)
  )
    return 'investment'
}

export function signals(input: AdviceInput) {
  const t = normalized(input.text)
  const context = normalized(input.context ?? '')
  const evidence = t + ' ' + context
  const role = normalized(input.role)
  const stage = normalized(input.stage ?? '')
  const principle = input.principles.map(normalized)
  const objective =
    /\b(?:should (?:we|i)|how (?:can|do|would|should)|evaluate|critique|assess|review|recommend|do you agree|what do you think|convince me|objectively|which|worth)\b/.test(
      t,
    )
  const opposing =
    /\b(?:you(?:'re| are) wrong|you(?:'re| are) mistaken|disagree|your .{0,35}(?:wrong|bad|mistaken)|why (?:not|wouldn|shouldn)|i doubt|that(?:'s| is) wrong|are you sure|i don.t agree|change your mind|reconsider|don.t you think)\b/.test(
      t,
    )
  const allIn =
    /\b(?:entire|whole|all(?: of)?|every|everything)\b.{0,30}\b(?:budget|savings|resources|funds|cash|capital|money|dollars?)|100 ?%.{0,22}\b(?:budget|funds|cash|capital|savings|advertising|ads)\b|\b(?:all in|every penny|last dollar)\b/.test(
      t,
    ) && !/\b(?:avoid|never|do not|don.t|won.t|against)\b.{0,32}\b(?:all|entire|whole|everything)\b/.test(t)
  const speculative =
    /\b(?:guarantee\w*|obviously|everyone|always|certainly|i (?:think|assume|bet)|we (?:assume|know)|definitely|bound to|no risk|will (?:pay|switch|buy|sell|double|convert)|can.t fail|prove me right|only evidence (?:for|that))\b/.test(
      t,
    )
  const consequential =
    allIn ||
    /\b(spend|invest\w*|expensive|switch\w*|sales|conversion|buy|contract|customers?|demand|hiring|hire|profits?|revenue|fund|pricing|double|build|purchase|expansion|commit|launch)\b/.test(
      t,
    )
  const aesthetic =
    /\b(?:prefer|love|dislike|hate|style|stop using|don.t like|avoid|looks?|too (?:much|many|generic)|make it more)\b/.test(
      t,
    ) &&
    /\b(?:web\w*|design\w*|aesthetic|font\w*|headings?|gradient\w*|layout|copy|colou?r\w*|brand\w*|tone|style|graphics?|images?|cards?|logo|spacing|typography|palette)\b/.test(
      t,
    ) &&
    !objective
  const narrow =
    /^(?:(?:please|just|only|can you|could you) )*(?:(?:change|edit|fix|adjust|update|replace|move|correct)\b.{0,45}\b(?:button|label|punctuation|spelling|font|heading|typo|wording)|rename|retrieve|fetch|look up|find the (?:latest|current)|summari[sz]e|proofread|translate|extract|format|compute|calculate|convert \d|what(?: is|'s| was) (?:the |our )?(?:current |latest )?(?:price|pricing|cost|rate|address|date|capital|total|churn|revenue|profit|definition)|what(?: is|'s) [\d$])/i.test(
      t,
    )
  const external =
    /\b(?:write|draft|compose|rewrite|reply|email|letter|respond)\b/.test(t) &&
    /\b(?:client|customer|external|vendor|supplier|prospect|buyer|public|applicant)s?\b/.test(t)
  const teammate =
    /\b(?:assign|delegate|brief|instruct|handoff|hand off|tell|message|update)\b.{0,32}\b(?:team|staff|employee|manager|colleague|developer|engineer|designer|department|coworker)s?\b/.test(
      t,
    )
  const emotional =
    /\b(?:frustrat\w*|furious|upset|stressed|angry|worried|fed up|disappointed|annoyed|overwhelmed)\b/.test(t)
  const implementation =
    /^(?:(?:please|just|now|go ahead and) )*(?:implement|apply|carry out|execute|ship|send|write|draft|compose|rewrite|schedule|make the|update|fix|change|set the|use the|deploy)\b/.test(
      t,
    ) && !objective
  const settled =
    input.decided ||
    /\b(?:decision is final|decided to|made (?:a |my |the )?final decision|i (?:accept|understand) (?:the |that )?(?:tradeoffs?|trade offs?|risks?|concerns?)\b.{0,70}\b(?:proceed|continue|go ahead|still want)|we.ve chosen|i.ve chosen|we already agreed)\b/.test(
      t,
    )
  const need = domainSignal(t, input)
  const deferLearning =
    /\b(?:before|without)\b.{0,32}\b(?:talk\w*|interview\w*|consult\w*|asking|speaking|validat\w*|test\w*|feedback|customers?|buyers?|users?)\b/.test(
      t,
    ) && /\b(?:build\w*|invest\w*|launch\w*|months?|full|development|product)\b/.test(t)
  const regulated =
    /\b(?:sensitive|safety|medical|financial records|patients?|clinics?|dental|healthcare|health records?|private data|regulated|privacy|critical|high stakes|children|personal data|compliance)\b/.test(
      evidence,
    )
  const early =
    /\b(?:prelaunch|early|startup|discovery|idea|pre revenue)\b/.test(stage) ||
    /\b(?:first (?:clients?|customers?|sale)|starting from scratch|no customers|new venture|no revenue)\b/.test(
      evidence,
    )
  const operating =
    !early &&
    (/\b(?:operating|growth|mature|scale)\b/.test(stage) ||
      /\b(?:existing (?:accounts|customers|clients)|renewals?|active subscribers?|paying (?:customers|users)|sales history)\b/.test(
        evidence,
      ))
  const directionChange =
    /\b(?:new (?:data|evidence|findings|figures|results|records)|we (?:measured|tested|observed|learned|found)|since then|updated (?:numbers|analysis|records)|actual results?|controlled test)\b/.test(
      t,
    )
  return {
    need,
    objective,
    opposing,
    allIn,
    speculative,
    consequential,
    aesthetic,
    narrow,
    external,
    teammate,
    emotional,
    implementation,
    settled,
    deferLearning,
    regulated,
    early,
    operating,
    directionChange,
    urgent:
      /\b(?:urgent|today|right now|by tomorrow|within a week|this week|immediately|asap|deadline|quickly)\b/.test(
        t,
      ),
    plain:
      /\b(?:plain english|nontechnical|non technical|no experience|beginner|plain language|simple terms|concise|keep it short|briefly)\b/.test(
        evidence,
      ),
    shortCash:
      /\b(?:bootstrapp\w*|no (?:money|funding|capital|budget|cash)|(?:tight|low|limited|small|fixed|shoestring) (?:budget|cash|runway|capital)|low cost|cash constrained|cannot afford|without spend\w*|zero budget|little (?:money|capital))\b/.test(
        evidence,
      ),
    thinTeam:
      /\b(?:solo|just me|limited capacity|no (?:team|staff|developer|engineer)|one person|only employee|understaffed|overloaded|small team)\b/.test(
        evidence,
      ),
    technical:
      /\b(?:engineering team|in house developers?|our (?:engineers|developers)|technical founder|existing api|have an api)\b/.test(
        evidence,
      ),
    partner:
      !/\b(?:no|without|lack|missing|need) (?:an? )?(?:existing )?(?:partner|reseller|referral|distributor)/.test(
        evidence,
      ) &&
      /\b(?:existing partners?|partner network|referral agreement|distributor network|partner introductions?|signed reseller|access to .{0,18}(?:partners?|dealers?)|through partners|prefer partnerships?)\b/.test(
        evidence,
      ),
    noPartner:
      /\b(?:without|avoid|no|exclude|don.t use) (?:any )?(?:partnerships?|partners?|referrals?|intermediaries)\b/.test(
        t,
      ),
    noPaid:
      /\b(?:no|avoid|without|exclude|don.t use) (?:any )?(?:paid (?:ads|advertising|traffic|channels)|advertising|ads|ad spend|spending)|\borganic only\b/.test(
        t,
      ),
    noOutbound:
      /\b(?:no|avoid|without|exclude|don.t use) (?:any )?(?:cold (?:outreach|calling|email)|outbound|direct outreach)\b/.test(
        t,
      ),
    preferOrganic: /\b(?:prefer|favor|prioriti[sz]e) (?:organic|inbound|unpaid)\b/.test(t),
    advertising: /\b(?:advertising|ad spend|paid channels?|ads|media buying|paid traffic|ad budget)\b/.test(t),
    invested: /\b(?:already spent|already invested|sunk cost|come this far|too late to stop)\b/.test(t),
    evidence:
      /\b(?:signed agreements?|preorders?|paid pilot results?|paid invoices?|observed sales|historical data|completed interviews?|measured (?:margin|conversion|cost)|signed contracts?)\b/.test(
        evidence,
      ) &&
      !/\b(?:no|without|missing|lack of|unverified) (?:customer |sales |historical |reliable |signed |paid |completed )?(?:evidence|data|records|agreements?|contracts?|invoices?|interviews?|results?)\b/.test(
        evidence,
      ),
    competition:
      principle.includes('competitive positioning') ||
      need === 'replacement' ||
      /\b(?:saturated|crowded|monopoly|dominant|incumbent|price war)\b/.test(evidence),
    highService:
      /\b(?:hands on|assisted|manual|individual|guided|requires? (?:a |an )?)\b.{0,28}\b(?:calls?|onboarding|setup|training|configuration|support)\b/.test(
        evidence,
      ),
    selfServe: /\b(?:automated setup|self service|self serve|zero touch|automated onboarding)\b/.test(evidence),
    agency:
      /\b(?:facilit\w*|property|premises|buildings?|commercial cleaning|maintenance|groundskeeping|janitorial|landscap\w*|construction)\b/.test(
        evidence,
      ),
    calls:
      /\b(?:reception\w*|answering service|appointments?|voice agents?|phones?|contact center|call center|inbound calls?|booking|schedule management)\b/.test(
        evidence,
      ),
    digital: /\b(?:software|automation|app|ai|api|integration|platform|algorithm|saas|digital)\b/.test(evidence),
    activation: /\b(?:activation|onboarding|before [a-z ]{0,18}(?:setup|first use)|setup friction)\b/.test(
      evidence,
    ),
    queue:
      /\b(?:queue|backlog|overload|overtime|at capacity|unfilled orders|unmet demand|waitlist|constrained)\b/.test(
        evidence,
      ),
    audience:
      /\b(?:subscriber list|mailing list|existing audience|customer list|owned audience|warm leads|repeat buyers|crm records|customer base)\b/.test(
        evidence,
      ),
    financeRole: /\b(?:cfo|controller|financ\w*|accountant)\b/.test(role),
    technicalRole: /\b(?:cto|engineer|developer|architect)\b/.test(role),
    salesRole: /\b(?:cmo|sales|growth|marketer|marketing)\b/.test(role),
    inversion:
      principle.includes('inversion') ||
      /\b(?:failure modes?|how (?:this|it) (?:could|might) fail|premortem|pre mortem|what could go wrong)\b/.test(
        t,
      ),
    explicitlyMultiple:
      /\b(?:alternatives?|different approaches|distinct (?:options|directions)|compare (?:approaches|options)|more than one|several concepts)\b/.test(
        t,
      ),
    oneOnly:
      /\b(?:no alternatives|one (?:answer|option|approach|recommendation) only|just one|single option)\b/.test(t),
  }
}
