import { z } from 'zod'
import { profiles } from './routing'

export const inputSchema = z.object({
  text: z.string().min(1).max(16000),
  role: z.string(),
  responsibilities: z.string().optional(),
  context: z.string().optional(),
  objective: z.string().optional(),
  tools: z.array(z.string()).optional(),
  budget: z.number().finite().optional(),
  depth: z.number().finite().optional(),
  model: z.string().optional(),
  provider: z.string().optional(),
  stage: z.string().optional(),
  disabled: z.array(z.string()).optional(),
  preferred: z.array(z.string()).optional(),
  profile: profiles.optional().catch('automatic'),
  vision: z.boolean().optional(),
  examples: z.boolean().optional(),
  alternatives: z.boolean().optional(),
  specificity: z.boolean().optional(),
  conciseOperational: z.boolean().optional(),
  history: z
    .record(
      z.string(),
      z.object({ reviewed: z.number().int().nonnegative(), accepted: z.number().int().nonnegative() }),
    )
    .optional(),
  experienceContext: z
    .object({
      companySize: z.number().int().positive().optional(),
      availableBudget: z.number().nonnegative().optional(),
      customer: z.string().optional(),
      channel: z.string().optional(),
      preferences: z.array(z.string()).optional(),
    })
    .optional(),
  expertise: z.boolean().optional(),
  research: z.boolean().optional(),
  conflicts: z.array(z.string()).optional(),
  reports: z
    .array(
      z.object({
        name: z.string(),
        role: z.string(),
        load: z.number(),
        completed: z.number(),
        failed: z.number(),
        skills: z.string(),
        tools: z.array(z.string()),
      }),
    )
    .optional(),
})
export type AssignmentInput = z.input<typeof inputSchema>
export const levels = ['Auto', 'Direct', 'Professional', 'Advanced', 'Strategic'] as const
const nouns = {
  design:
    /\b(?:website|web site|webpage|landing page|homepage|logo|typography|palette|layout|typeface|mockup|wireframe|hero image|photography|illustration|usability|color contrast|accessibility|visual hierarchy|redesign|brand identity|designs?|mobile layout|color palette|visual|illustration|poster|creative direction|graphics?|mockup|ui|ux)\b/i,
  finance:
    /\b(?:profit\w*|margin\w*|earnings|payout|monthly fee|working capital|receivables?|expenses?|depreciation|fixed overhead|unit economics|markup|discount rate|yield|cash balance|income|refunds?|gross sales|net sales|contribution|break[ -]?even|runway|costs?|financial\w*|cash flow|pricing|budget\w*|cac|ltv|revenue|churn|forecast|balance sheet|income statement|valuation|invoice|ebitda|p&l)\b|\$\s*\d+.{0,35}\$\s*\d/i,
  software:
    /\b(?:software|code|database|json|html|css|javascript|python|schema|sql|query|endpoint|regex|algorithm|authentication|validation logic|backend|frontend|deploy|webhook|implement|app|application|api|repository|bug|debug|module|program|backend|frontend|infrastructure|server|developer|function|script|unit tests?|architecture|migration|android|ios)\b/i,
  research:
    /\b(?:research|investigate|verify|sources?|references?|findings|corroborate|discrepanc\w*|contradic\w*|fact.check|attribution|methodology|sample size|studies|sampling|respondents?|hypotheses|statistics|published|infer|market size|study|compare|benchmark|literature|papers|survey|interviews?|competitors?|evidence|find out|latest|citations?|analysis)\b/i,
  marketing:
    /\b(?:marketing|advertis\w*|campaigns?|social media|launch|seo|ads?|acquisition|copywriting|positioning|newsletter|retention|conversion|brand|distribution|audience|messaging|tagline)\b/i,
  sales:
    /\b(?:sales|lead[s]?|pitch|purchas\w*|discovery call|objection|follow.up|quote|buyer|bid|qualification|client meeting|pipeline|prospect\w*|outreach|proposal|pipeline|deal|negotiate|close rate|crm|objections?|qualify|cold (?:call|email)|quotation)\b/i,
  operations:
    /\b(?:operations?|capacity|workflow|suppl(?:y|ies)|staff|stock|units per|queue|lead times?|routing|batch|dispatch|safety stock|utilization|turnaround|vendor|reorder|throughput|output per|shifts?|stations?|downtime|process|procedure|sop|inventory|scheduling|shift|warehouse|delivery|staffing|onboard\w*|manufactur\w*|supplier|procurement|bottleneck|support|incident|hiring|hire|fulfillment)\b/i,
  documents:
    /\b(?:brief|memo|deck|presentation|rewrite|translate|proofread|edit|paraphrase|format|extract|paragraph|sentence|minutes|notice|bulletin|plain language|slides?|report|white paper|email|document|pdf|spreadsheet|letter|write|draft|summari[sz]e|handbook|policy|checklist|manual|article|outline)\b/i,
  business:
    /\b(?:startups?|business|strategy|strategic|business model|commercial|funding|investment|company|venture|product.market fit|franchise|business plan|product idea|opportunity|business idea)\b/i,
}
const venture =
  /\b(?:start|build|create|launch|validate|evaluate|open|grow|found|set up|test|plan)\b.{0,40}\b(?:business|company|marketplace|startup|venture|platform|agency|service)\b|\b(?:marketplace|business (?:idea|plan|model)|go.to.market|idea for|commercially viable|new venture|product.market fit)\b/i
const direct =
  /^(?:(?:could|would|can) you |please )*(?:(?:just |only )?(?:rename|correct|fix|change|update|replace|edit|move|remove|adjust|set|switch|increase|decrease)\b.{0,45}\b(?:spelling|typo|misspelling|punctuation|label|text|heading|headline|color|colour|button|font|file name|filename|title|wording|comma|capitalization|padding)\b|rename\b|(?:what(?:'s| is)|calculate|compute)\s+[\d$,. %+\-*/()x]+[?.! ]*$|(?:hi|hello|thanks|thank you|ok|yes|no)[.! ]*$)/i
export const buildSite =
  /\b(?:build|develop|implement|create|make|design|need|want|generate|produce|redesign|redo)\b.{0,75}\b(?:website|web site|webpage|landing page|homepage)\b/i
export function buttonChange(text: string) {
  const m =
    /^(?:please )?(?:change|replace|update|rename) (?:the )?(?:button|cta)(?: (?:text|label))? from ["“']?([^"\n”']{1,60}?)["”']? (?:to|with) ["“']?([^"\n”']{1,60}?)["”']?[.!]?$/i.exec(
      text.trim(),
    )
  return m && { from: m[1].trim(), to: m[2].trim() }
}

export function interpret({ text, role, context = '', depth, conflicts = [] }: AssignmentInput) {
  const phrase = text.trim().replace(/\s+/g, ' ')
  const high =
    /\b(?:publish|production|deploy|send|sign|contract|delete|fire|terminate|payment|payroll|hire|legal|compliance|laws?|regulat\w+|medical|health\w*|patient\w*|children|kids|privacy|security|personal data|credential\w*|invest\w*|purchase|buy|spend|loans?|tax\w*|pricing|revenue|profit\w*|debt)\b/i.test(
      phrase,
    )
  const blocked =
    /\b(?:publish|deploy|send|pay|fire|terminate|delete|sign|buy|purchase|install|release to production|spend|log in)\b/i.test(
      phrase,
    )
  const domains = Object.entries(nouns)
    .filter(([, matcher]) => matcher.test(phrase))
    .map(([key]) => key)
  const site =
    buildSite.test(phrase) &&
    !/\b(?:plan only|specification only|do not build|no code|advice only|don't build)\b/i.test(phrase)
  const business = venture.test(phrase) && !(site && !/marketplace|start|launch/i.test(phrase))
  const decided =
    /\b(?:i understand|i accept|aware of|despite|already decided|we decided|i have decided|i've decided)\b.{0,140}\b(?:but|proceed|go ahead|want|decided|prefer|anyway|continue|full|complete)\b/i.test(
      phrase,
    )
  const fullDelivery =
    decided &&
    /\b(?:want|proceed|chose|decided|prefer|go ahead|build|ship|deliver)\b.{0,60}\b(?:full|complete|entire)\b/i.test(
      phrase,
    ) &&
    !/\b(?:avoid|do not|don.t|instead of|rather than)\b.{0,20}\b(?:full|complete|entire)\b/i.test(phrase)
  // Use weak context only to break a tie when the instruction itself has no
  // domain cues. A stored record cannot by itself trigger research or a tool.
  const fallback = Object.entries(nouns).filter(([, matcher]) => matcher.test(context.slice(0, 2400)))
  const hint =
    fallback.length === 1 ? fallback[0][0] : Object.entries(nouns).find(([, matcher]) => matcher.test(role))?.[0]
  const structuredReport =
    /\bjson\b/i.test(phrase) &&
    /\b(report|summary|memo|extract|summari[sz]e|summaries|digest)\b/i.test(phrase) &&
    !/\b(code|implement|script|function|schema validation|programming|debug)\b/i.test(phrase)
  const domain = structuredReport
    ? 'documents'
    : site
      ? 'design'
      : business
        ? 'business'
        : decided && /prototype|version|feature/i.test(phrase)
          ? 'software'
          : /market size|contradict|conflicting (?:data|evidence)|market research/i.test(phrase)
            ? 'research'
            : /onboarding (?:email|message)|^draft (?:an? )?(?:email|memo|document|letter)/i.test(phrase)
              ? 'documents'
              : (domains[0] ?? hint ?? 'general')
  const narrow =
    phrase.length < 220 &&
    direct.test(phrase) &&
    !blocked &&
    !/\b(?:and then|also|research|redesign|strategy|plan|launch|pricing strategy|revenue|budget|profit)\b/i.test(
      phrase,
    )
  const challenge =
    /\b(?:you(?:'re| are) wrong|your (?:advice|recommendation|approach|plan|conclusion) (?:is|was|seems) (?:wrong|bad|mistaken)|disagree|are you sure|why (?:would|did) you|surely|don't you agree|wouldn't you agree|isn.t it (?:true|obvious))\b/i.test(
      phrase,
    )
  const strategic =
    challenge ||
    /\b(?:first (?:customers?|clients?|buyers?)|acquire (?:our|more|new)|losing (?:customers?|clients?)|entire budget|start (?:selling|supplying)|competes? (?:directly )?(?:with|against)|competing (?:with|against)|enter a new market|replace (?:an |the )?incumbent)\b/i.test(
      phrase,
    ) ||
    business ||
    /\b(?:create|develop|build) (?:software|an? app|a product|a service) that (?:helps?|enables?)/i.test(phrase) ||
    /\b(?:whether|should we|should i|decision|strategy|feasibility|making less|market entry|business plan|business model|sales decline|start a|profitability|risk analysis|business case)\b/i.test(
      phrase,
    )
  const complex =
    site ||
    high ||
    conflicts.length > 0 ||
    domains.length >= 3 ||
    phrase.length > 420 ||
    /\b(?:build|develop|implement|research|analy[sz]e|forecast|market size|competitors|investigate|engineer|architect|design|feasibility|diagnose|evaluate|audit)\b/i.test(
      phrase,
    )
  const ambiguity = conflicts.length
    ? 3
    : /\b(?:better|improve|anything|help me|figure out|make it work|idea|fix it|make it happen)\b/i.test(phrase) ||
        (site && !/audience|customer|services?:/i.test(phrase + context))
      ? 2
      : phrase.length < 60 && !narrow
        ? 1
        : 0
  const auto =
    narrow || (!strategic && !complex && domain === 'general' && phrase.length < 80 && ambiguity < 2)
      ? 1
      : strategic
        ? 4
        : complex || ambiguity >= 2
          ? 3
          : 2
  const level = narrow ? 1 : depth && auto > 1 ? Math.max(high ? 2 : 1, Math.min(auto, Math.round(depth))) : auto
  const risk =
    high || blocked || conflicts.length ? ('high' as const) : level >= 3 ? ('medium' as const) : ('low' as const)
  const fresh =
    !narrow &&
    /\b(?:current|today|latest|regulatory|regulations|public sources?|competitor\w*|research|evidence|sources?|market size|official|industry|recent|vendor\w*|documentation|unfamiliar|standards|up.to.date)\b/i.test(
      phrase,
    )
  const limits = phrase
    .split(/(?<=[.!?])\s+/)
    .filter((l) =>
      /\b(?:must|only|never|without|avoid|don't|do not|cannot|no|within|before|budget|by|deadline|under|except)\b/i.test(
        l,
      ),
    )
    .slice(0, 6)
  return {
    domain,
    structuredReport,
    domains,
    site,
    decided,
    fullDelivery,
    challenge,
    business,
    blocked,
    role,
    depth: level,
    risk,
    ambiguity,
    complexity: auto,
    reversible: !blocked,
    impact: strategic ? 'strategic' : blocked ? 'external' : 'internal',
    constraints: limits,
    deadline: phrase.match(
      /\b(?:due|by|before|within) (?:\d+ [\w]+|(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|quarter)|[\d/-]+|tomorrow|today)\b/i,
    )?.[0],
    needsResearch:
      level >= 2 &&
      !/no (?:research|browsing)|offline only|provided (?:data|sources) only|do not (?:research|browse)|without (?:research|browsing)/i.test(
        phrase,
      ) &&
      (business ||
        site ||
        fresh ||
        conflicts.length > 0 ||
        (strategic && /suppl(y|ying|ier)|compete|incumbent|new market/i.test(phrase))),
    plainLanguage:
      /\b(?:non.?technical|beginner|don.t know|no experience|new to|plain English|simple terms)\b/i.test(phrase),
  }
}
