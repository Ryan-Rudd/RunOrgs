import { evidence } from './evidence'

export interface UsefulnessInput {
  text: string
  output: string
  domain: string
  depth: number
  business: boolean
  context?: string
  sources: string[]
  /** Set only from an artifact receipt, never from the author's own statement. */
  delivered?: boolean
  /** The owner has already settled the decision and expects execution. */
  decided?: boolean
}
export type QualityCheck = { name: string; status: 'pass' | 'flag' | 'skip'; detail: string }
export type Usefulness = { passed: string[]; issues: string[]; checks: QualityCheck[] }

const routine =
  /^(?:please )?(?:(?:correct|fix|change|update|edit|rename|replace)\b.{0,70}\b(?:spelling|typo|label|punctuation|button colou?r|font|filename|capitalization)|(?:retrieve|find|open|list|copy) (?:the |my |an? )?(?:existing |saved )?(?:document|invoice|file|report)s?\b|(?:calculate|compute|what is) [\d£$€., ()+%/*−-]+[?.!]?$)/i
const recommendation =
  /\b(?:should|recommend\w*|choose|prioriti[sz]e|decide|strategy|next step|how (?:might|can|should|do) (?:we|i)|what (?:should|would)|why (?:do|are|is|have)|improve|diagnose|increase|grow|reduce|evaluate|launch|validate|test demand|fix our)\b/i
const decision =
  /\b(?:should (?:we|i|our)|which (?:one|option|offer|segment|alternative|vendor|contract)|decide|choose|pick|recommend whether|prioriti[sz]e|what (?:should|would) (?:we|you) do)\b/i
const giveOptions =
  /\b(?:brainstorm|options only|list (?:possible|the|some)|pros and cons|without (?:choosing|recommending)|do not (?:choose|recommend|decide)|no recommendation)\b/i
const forReader =
  /\b(?:write|draft|compose|prepare|reply|send|respond|announce|produce)\b.{0,90}\b(?:customer|client|buyer|volunteer|visitor|public|prospect|staff|announcement|notice|email|letter|reply|message|reminder|response)\b/i
const artifact =
  /\b(?:build|make|create|generate|produce|export|deliver|implement|attach|save|develop|deploy|redesign)\b.{0,90}\b(?:website|web page|landing page|homepage|application|mobile app|dashboard|spreadsheet|workbook|file|pdf|xlsx|csv|pptx|docx|slide deck|presentation|poster|image|graphic|logo|prototype)\b/i
const adviceOnly =
  /\b(?:how (?:do|can|should|would)|steps to|ideas? for|help me plan|advise|outline|plan (?:for|to|only)|proposal for|strategy for|specification|brief for|draft (?:a |the )?prompt|write (?:a |the )?prompt|advice only|no code|do not (?:build|implement|create)|without (?:building|implementing|creating))\b/i
const blockage =
  /\b(?:blocked|missing|waiting for|pending|cannot|unable to|can['’]t|need (?:the|your|approval|access)|requires? (?:approval|access|permission)|no access|unavailable|not (?:yet )?(?:approved|authorized|available|created|delivered|built))\b/i
const completed =
  /\b(?:i|we)(?:['’]ve| have)? (?:successfully |already )?(?:created|delivered|published|deployed|built|generated|attached|saved|uploaded|implemented)|\b(?:is (?:now )?(?:ready|live|attached|complete)|has been (?:created|saved|deployed)|download (?:the|your))\b/i
const vague =
  /\b(?:(?:improve|optimi[sz]e|enhance|boost|drive|strengthen|increase|focus on|prioriti[sz]e|understand|engage|identify|analy[sz]e|monitor|measure|track|review|define|implement|streamline|build|develop) (?:your |the |our |a |key |existing |clear |target |strong |comprehensive )*(?:brand|sales|marketing|customer|customers|audience|goals|processes|metrics|kpis|performance|progress|operations|efficiency|engagement|retention|strategy|experience|satisfaction|visibility|results|research|competition|productivity|awareness|feedback|channels|objectives|needs|growth|trends|market|users|data|communication)|conduct market research|gather feedback|set (?:clear )?goals|listen to customers|leverage (?:social media|technology|data)|invest in marketing|provide (?:great|excellent) (?:service|support)|adapt (?:as needed|accordingly)|continuously improve|iterate (?:and improve|as needed)|monitor and adjust|optimi[sz]e (?:your |the )?website|use social media|deliver value|stay competitive|create content|test and (?:learn|iterate)|improve (?:pricing|quality)|expand (?:your )?reach|reduce costs|increase revenue|identify (?:your )?target market)\b/gi
const decorative =
  /\b(?:fast[- ]paced (?:digital |business )?(?:world|landscape)|unlock (?:the |your )?(?:full )?potential|leverage (?:cutting[- ]edge|innovative)|take .{1,35} to the next level|comprehensive and holistic|game[- ]changing|seamlessly streamline|revolutioni[sz]e the way|best[- ]in[- ]class|world[- ]class|cutting[- ]edge|drive sustainable growth|customer[- ]centric approach|synerg\w+|unparalleled|transformative solution|paradigm shift|industry[- ]leading)\b/gi
const stockIntro =
  /^(?:absolutely|certainly|amazing|fantastic|great (?:idea|question)|what a (?:great|fantastic)|you['’]re absolutely right|of course|in today['’]s|it is important to note|i['’]d be (?:happy|delighted) to|let['’]s dive into)\b/i
const undecided =
  /\b(?:it (?:all )?depends|both (?:options |choices |approaches )?(?:have|are|can|could|offer)|each (?:choice|option|approach) (?:has|offers)|consider (?:all|both|your)|weigh (?:your|the)|ultimately.{0,28}(?:your|you)|the choice (?:is yours|depends)|choose (?:what|whichever)|no one[- ]size[- ]fits[- ]all)\b/i
const chosen =
  /\b(?:recommend(?:ation)?|prioriti[sz]e|choose|pick|start (?:by|with)|go with|prefer|i['’]d|we should|hold off|defer|wait (?:for|until)|do not|don['’]t|avoid|pause|keep|reject|decline|proceed|first (?:verify|check|test)|better (?:choice|option|fit)|is (?:cheaper|stronger|safer|preferable|better))\b|^(?:yes|no|not yet)\b/i
const uncertainty =
  /\b(?:unknown|can['’]t|cannot|lack|unclear|not enough|insufficient|missing|unavailable|unverified|without (?:the|a|any|more)|no (?:data|records|evidence|baseline)|need (?:the|a|an|more))\b/i
const reason =
  /\b(?:because|given|since|unless|until|otherwise|rather than|would (?:cost|require)|before (?:we|you|changing|adding|spending|buying|hiring)|enough to|so (?:we|you|that|the)|instead of|compared (?:to|with)|outweighs?|explains?|accounts? for|suggests?|concentrated|driven by|risk of|than|if .{2,60} then)\b/i
const concrete =
  /\b(?:call|email|ask|compare|interview|invite|schedule|check|audit|inspect|separate|split|group|count|reconcile|sample|reserve|verify|measure|record|offer|collect|contact|calculate|send|test|observe|move|pilot|pause|stop|replace|remove|assign|run|track|limit|freeze|restore|disable|block|delay|match|quote|buy|choose|cancel|defer|require|save|map|trace|review|route|hire|use|book|order|hold|focus|publish|start|confirm|log|retain|keep)\b(?:\s+[\w'’-]+){1,5}/i
const result =
  /\b(?:compare|count|track|record|measure|threshold|success|failure|stop (?:if|when|unless)|until|if|pass|outcome|result|observe|rate|paid|deposits?|bookings?|orders?|sign[- ]?ups?|conversions?|commitments?|profit|sales|cost per|time to|accepted|approved)\b/i
const stop = new Set(
  'the and for that this ours their they them have with from your should would could will what where when which these those how why our you about more must into than need help want tell give plan create make propose write explain determine decide recommend choose improve increase reduce next business company companies customer customers strategy product service products services using advice please best team market sales marketing option options actionable growth launch work better improve focus start based specific only first some many other within real general practical steps identify effective solution approach'.split(
    ' ',
  ),
)
function words(s: string) {
  return new Set(
    (s.toLowerCase().match(/[\p{L}]{3,}/gu) ?? [])
      .filter((w) => !stop.has(w))
      .map((w) => w.replace(/(?:ing|ed|s)$/, '')),
  )
}
function shared(a: Set<string>, b: Set<string>) {
  let matches = 0
  for (const word of a) if (b.has(word)) matches++
  return matches
}
function contradicts(brief: string, output: string) {
  const limits: [RegExp, RegExp][] = [
    [
      /\b(?:no|zero|without (?:a|any)) (?:ad|advertising|marketing|paid media) (?:spend|budget)|\bno paid ads?\b/i,
      /\b(?:buy|purchase|run|launch|fund|use) (?:a |an |some )?(?:paid ads?|paid advertising|ad campaign|ads? on)|\bspend \$[\d,.]+ on ads?\b/i,
    ],
    [
      /\b(?:hiring freeze|without hiring|cannot hire|can['’]t hire|no (?:additional |new )?hires?)\b/i,
      /\b(?:hire|recruit|bring on) (?:an? |another |more |additional |new |\d+ )/i,
    ],
    [
      /\b(?:no (?:emails?|outreach)|do not (?:contact|email|send)|nothing may be sent|without contacting)\b/i,
      /\b(?:email|contact) (?:all |the |each |your |every )|\bsend (?:the |an? |this )?(?:email|message|proposal)\b/i,
    ],
  ]
  return limits.some(
    ([limit, violation]) =>
      limit.test(brief) &&
      output
        .split(/(?<=[.!?;])\s+|\n+/)
        .some(
          (line) =>
            violation.test(line) &&
            !/\b(?:no|not|never|avoid|don['’]t|cannot|can['’]t|without|rather than|instead of|if|until|after approval|once approved|unless|requires? approval|pending|only with|before)\b/i.test(
              line,
            ),
        ),
  )
}
function repeatedLines(output: string) {
  const lines = output
    .toLowerCase()
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[\s\d.*#)-]+/, '').trim())
    .filter((s) => s.length > 35)
  return lines.length - new Set(lines).size >= 2
}

export function assessUsefulness(input: UsefulnessInput): Usefulness {
  const checks: QualityCheck[] = []
  const review = (name: string, status: QualityCheck['status'], detail: string) =>
    checks.push({ name, status, detail })
  const assess = (
    name: string,
    applies: boolean,
    problem: boolean,
    issue: string,
    ok: string,
    skip = 'No applicable signal in this assignment.',
  ) => {
    if (!applies) review(name, 'skip', skip)
    else if (problem) review(name, 'flag', issue)
    else review(name, 'pass', ok)
  }
  const bounded = (s: string) =>
    s
      .slice(0, 64000)
      .replace(/[ \t]+/g, ' ')
      .trim()
  const text = bounded(input.text),
    context = bounded(input.context ?? '')
  const output = bounded(input.output)
    .replace(/^```[\s\S]*?```/gm, '')
    .trim()
  const direct = input.depth < 2 || routine.test(text) || !output
  const proposed =
    adviceOnly.test(text) ||
    /\b(?:should (?:we|i)|whether to|would it (?:help|make sense)|how (?:could|might) (?:we|i))\b/i.test(text)
  const needsArtifact = !proposed && artifact.test(text)
  const draft = forReader.test(text)
  const brief = text + '\n' + context
  const explain = !direct && !draft && !needsArtifact && (recommendation.test(text) || input.business)
  const choose = explain && !input.decided && !giveOptions.test(text) && decision.test(text)
  const authoring =
    !direct &&
    !/\b(?:translate|quote verbatim|proofread|transcribe|copy exactly|identify clich[eé]s|rewrite this phrase)\b/i.test(
      text,
    )
  const evidenceSignals = authoring ? evidence({ text, context, output, sources: input.sources }) : undefined
  const facts = !!evidenceSignals?.backed
  const ungrounded = !!evidenceSignals?.unsupported || !!evidenceSignals?.unfoundedName
  const original = words(text),
    supplied = words(context),
    answer = words(output)
  const domainMatch = shared(original, answer),
    contextMatch = shared(supplied, answer)
  const contextual = original.size >= 2 || supplied.size >= 2
  const grounded = facts || contextMatch > 0 || domainMatch > 0
  const constraints = contradicts(brief, output)
  const generic = new Set((output.match(vague) ?? []).map((s) => s.toLowerCase())).size
  const jargon = new Set((output.match(decorative) ?? []).map((s) => s.toLowerCase())).size
  const mechanistic =
    concrete.test(output) && (reason.test(output) || result.test(output) || uncertainty.test(output))
  // A checklist can repeat the business name and still provide no operation.
  // Require multiple planning activities and abstract objects, with no
  // observable outcome, causal link, timing or admission of missing evidence.
  const processOnly =
    explain &&
    contextual &&
    !giveOptions.test(text) &&
    !facts &&
    !reason.test(output) &&
    !uncertainty.test(output) &&
    !/\d|\b(?:paid|approval|deadline|signed|deposits?|confirmed|before|after|tomorrow|today|unless|if|until|per|each)\b/i.test(
      output,
    ) &&
    (
      output.match(
        /\b(?:align|review|assess|gather|monitor|evaluate|consider|identify|develop|establish|defin(?:e|ing)|clarif(?:y|ying)|reviewing|segment|track|build|map|model|set|benchmark|compare|plan|optimi[sz]e|analy[sz]e|implement)\b/gi,
      ) ?? []
    ).length >= 3 &&
    new Set(
      output
        .toLowerCase()
        .match(
          /\b(?:audience|objectives?|channels?|feedback|capacity|performance|strategies|process|options?|priorities|goals?|kpis?|scenarios?|position|requirements?|milestones?|plan|campaign|trends|processes)\b/g,
        ) ?? [],
    ).size >= 2
  const justified = facts || (grounded && mechanistic && !processOnly)
  const missingBasis =
    explain &&
    /\b(?:break[- ]even|afford|profitable|profitability|cover (?:the |our )?costs?|net profit|contribution margin)\b/i.test(
      text,
    ) &&
    (brief.match(/[$£€]\s*\d/g) ?? []).length >= 2 &&
    !/\d|\b(?:exceeds?|less|more|loss|below|above|higher|lower|shortfall|insufficient|depends)\b/i.test(output) &&
    !uncertainty.test(output) &&
    !reason.test(output) &&
    !giveOptions.test(text)
  // A list of possible causes plus a broad prescription is not a
  // diagnosis. A proposal to check a concrete hypothesis is useful even
  // without records, as are routine remedies backed by the situation.
  const catchAll =
    /\b(?:reasons|factors|causes|possibilities|challenges)\b/i.test(output) &&
    /\b(?:including|include|such as|can (?:occur|arise|result|stem)|may (?:include|arise|result|stem))\b/i.test(
      output,
    ) &&
    (output.match(/,/g)?.length ?? 0) >= 2 &&
    !mechanistic &&
    !facts
  const abstractUpside =
    choose &&
    /\b(?:can|could|will|may|helps? to) (?:increase|improve|boost|drive|accelerate|support|enhance|promote|foster|facilitate) (?:organizational |overall |business |operational |your )?(?:innovation|growth|efficiency|performance|productivity|competitiveness|scalability|success|collaboration|satisfaction|revenue)\b/i.test(
      output,
    ) &&
    !contextMatch &&
    !reason.test(output) &&
    !chosen.test(output) &&
    !facts
  const interchangeable =
    !justified &&
    (processOnly ||
      catchAll ||
      abstractUpside ||
      (generic >= 2 && !contextMatch) ||
      (!grounded && generic + jargon >= 2) ||
      (generic >= 3 && !reason.test(output) && !concrete.test(output)))
  const echo =
    original.size >= 3 &&
    domainMatch >= original.size * 0.8 &&
    answer.size - domainMatch <= 2 &&
    !facts &&
    !reason.test(output) &&
    !uncertainty.test(output)
  const needsTest =
    /\b(?:validation (?:step|plan)|design (?:a |an )?(?:pilot|test|experiment)|test (?:whether|if|demand)|measurable (?:outcome|result)|stop condition)\b/i.test(
      text,
    )
  // Only request an owner when the user wants responsibility assigned and
  // the draft explicitly leaves it open. A named role is enough.
  const ownerMissing =
    explain &&
    /\b(?:who (?:owns|should|will)|assign (?:a |an |the )?(?:responsibility|owner|lead)|name (?:a |an |the )?(?:owner|lead)|responsible party)\b/i.test(
      text,
    ) &&
    /\b(?:(?:owner|lead|responsible party)\s*[:—-]?\s*(?:tbd|open|unassigned|to be decided)|someone (?:should|needs to|has to|must))\b/i.test(
      output,
    ) &&
    !uncertainty.test(output)
  const wantsAction =
    explain &&
    (needsTest ||
      /\b(?:what (?:should|can) (?:we|i) do|one thing to do|next (?:step|action)|action plan|how (?:can|should|do) (?:we|i)|where to start|what (?:to do|to try) first)\b/i.test(
        text,
      ))
  const openDecision =
    undecided.test(output) &&
    !chosen.test(output.replace(/choose (?:what|whichever)/gi, '')) &&
    !(uncertainty.test(output) && concrete.test(output))
  const genericChoice = abstractUpside || (generic > 0 && !justified && !chosen.test(output) && !grounded)
  assess(
    'Business substitution',
    explain && contextual && (interchangeable || grounded),
    interchangeable,
    'Tie the recommendation to a specific buyer, resource or constraint and explain how it changes the advice.',
    'The answer references assignment or company details.',
  )
  assess(
    'Missing insight',
    explain && (echo || justified || catchAll || (generic > 1 && !mechanistic)),
    echo || catchAll || (!justified && generic > 1 && !mechanistic),
    'Add a consequence, trade-off or diagnostic step beyond restating the goal.',
    'The draft adds a reason, observation or way to test the recommendation.',
  )
  assess(
    'Actionability',
    ownerMissing || (wantsAction && (needsTest || interchangeable || mechanistic || generic > 0)),
    ownerMissing || (needsTest && !result.test(output)) || (interchangeable && (!mechanistic || processOnly)),
    ownerMissing
      ? 'Assign the first action to a suitable role, or identify the missing authority to do so.'
      : needsTest
        ? 'Specify the observable result that would change the next decision.'
        : 'Identify a concrete first action and how to tell whether it worked.',
    'The response identifies a practical action or an observable result.',
  )
  assess(
    'Specificity',
    !!evidenceSignals && (ungrounded || facts),
    ungrounded,
    evidenceSignals?.unfoundedName
      ? 'Remove the unsupported named customer or provide a verified account record.'
      : 'Verify the reported figure against the supplied records or identify it as an assumption. Remove it if unknown.',
    'Reported figures appear in the supplied material or follow a stated ratio. This does not verify interpretation.',
  )
  assess(
    'Professional judgment',
    missingBasis || (choose && (openDecision || genericChoice || chosen.test(output))),
    missingBasis || openDecision || genericChoice,
    missingBasis
      ? 'Use the given costs and revenue to explain the financial decision, or identify the missing input.'
      : 'Choose a course and explain the decisive trade-off, or identify what must be verified before choosing.',
    'The response states a preference or conditional decision.',
  )
  assess(
    'Business relevance',
    authoring && (constraints || (explain && justified)),
    constraints,
    'Revise the proposed action to respect the stated spending, staffing or contact restriction.',
    'The recommendation uses relevant context or evidence.',
  )
  const overbuilt =
    /\b(?:one|single|just the first) (?:next )?(?:action|step|recommendation|experiment|change)\b/i.test(text) &&
    (output.match(/^\s*\d+[.)]\s+/gm) ?? []).length >= 4
  assess(
    'Unnecessary complexity',
    explain && (overbuilt || /\b(?:one|single) (?:step|action|recommendation)\b/i.test(text)),
    overbuilt,
    'Reduce the plan to the single requested next action and its decision criterion.',
    'No extended numbered plan competes with the requested action.',
  )
  const unsupported = !!evidenceSignals?.unsupportedClaim || !!evidenceSignals?.contradiction
  assess(
    'Evidence',
    authoring && (unsupported || facts),
    unsupported,
    evidenceSignals?.contradiction
      ? 'Remove the unsupported policy, agreement, approval or guarantee. Use the supplied terms and preserve uncertainty.'
      : 'Remove the unsupported research or customer attribution. Identify the evidence needed to make that claim.',
    'The review located a matching numerical reference, not independent factual confirmation.',
  )
  const differentiation =
    explain &&
    /\b(?:differentiat\w*|distinctive|original|creative|stand out|unique|competitive advantage|positioning)\b/i.test(
      text,
    )
  assess(
    'Originality',
    differentiation && (justified || jargon >= 2),
    jargon >= 2 && !justified,
    'Replace broad superiority claims with a demonstrable customer difference or explain why a standard approach fits.',
    'A concrete rationale supports the approach. Novelty is not required.',
  )
  const promised = completed.test(output)
  const metaDraft =
    draft &&
    /^(?:\*{0,2}(?:decision memo|recommendation|suggested approach|steps? to|how to)|(?:you|we) should (?:say|tell|write|respond|explain)|here (?:is|are) (?:a |some )?(?:plan|steps|tips))\b/i.test(
      output,
    ) &&
    !/\b(?:dear|hi|hello|subject|draft|thank you|we appreciate|please|sorry|your order)\b/i.test(output)
  const missing =
    needsArtifact &&
    input.delivered !== true &&
    (promised || (input.delivered === false && !blockage.test(output)))
  assess(
    'Deliverable',
    missing || (needsArtifact && input.delivered === true) || (!direct && metaDraft),
    missing || metaDraft,
    metaDraft
      ? 'Write the requested reader-facing message instead of instructions for the sender.'
      : 'Produce the requested artifact and verify its receipt, or name the blocker without implying completion.',
    'An artifact receipt was supplied. Content, rendering and functionality require separate checks.',
    needsArtifact ? 'No artifact receipt was provided for inspection.' : 'No separate artifact is required.',
  )
  const opening = output.split(/\s+/).slice(0, 65).join(' ')
  const buried =
    choose &&
    stockIntro.test(opening) &&
    !chosen.test(opening) &&
    chosen.test(output) &&
    !reason.test(opening) &&
    !uncertainty.test(opening) &&
    !/\d/.test(opening) &&
    !!opening.match(decorative)
  const excess =
    authoring &&
    !draft &&
    (buried || (stockIntro.test(output) && jargon + generic >= 2 && !justified) || repeatedLines(output))
  assess(
    'Communication',
    excess || (authoring && explain && justified),
    excess,
    'Lead with the answer. Remove repeated sentences and general promotional language that obscures the decision.',
    'No repeated boilerplate or empty promotional introduction was detected.',
  )
  return {
    checks,
    passed: checks.filter((c) => c.status === 'pass').map((c) => c.name),
    issues: [...new Set(checks.filter((c) => c.status === 'flag').map((c) => c.detail))],
  }
}
