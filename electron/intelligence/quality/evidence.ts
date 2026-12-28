// Check traceability, not the truth of a source. A URL in the source list
// alone is never evidence for every sentence in a draft.
const urls = /https?:\/\/[^\s"'<>)\]]+/gi
const citations = /\[[\w.-]{1,48}\]/g
const number = /(?:[$£€]\s?)?\d+(?:,\d{3})*(?:\.\d+)?(?:\s*(?:%|percent\b)|[kmb]\b)?/gi
const claims =
  /\b(?:survey(?:ed|s)?|interviewed|study|research|report(?:ed|s)?|found|confirmed|account(?:ed|s)? for|records? show|data (?:show|indicate)|respondents?|already|currently|observed|measured|prefer(?:red|s)?|generated|cut|prepaid|raised|dropped|saved|achieved|sold|signed|purchased|booked|reached|increased|fell|decreased|declined|rose|grew|converted|renewed|lost|cancelled|canceled|bought|reduced|doubled|failed|churned|last (?:week|quarter|year|month))\b/i
const counts =
  /\b\d[\d,]*\s+(?:of (?:the |our )?\d+|(?:paying |active |new |current )?(?:buyers?|subscribers?|customers?|patients?|orders?|clients?|employees?|sales|contracts?|businesses|accounts?|leads?|appointments?|shipments?|respondents?|participants?))\b/i
const metric =
  /\b(?:margin|conversion|sales|revenue|costs?|income|profit|turnover|churn|attendance|retention|output|adoption|returns?|growth|throughput|traffic|market (?:size|share)|demand|customers?|subscribers?|users?|visitors?|bookings?|backlog|spending|budget|wages?|expenses?)\b/i
const stated =
  /\b(?:is|are|were|was|stands? at|has|have|had|averages?|grew by|amounts? to|worth|makes?|will (?:cut|save|increase|reduce|bring|generate|boost|grow|improve))\b|\d\s*%\s+of\b|:\s*[$£€]?\s*\d/i
const prospective =
  /\b(?:goal|targets?|aim(?:ing)?|hypothes\w*|assum\w*|proposed|threshold|illustrat\w*|for example|e\.g\.|scenario|would|might|could|if|suppose|imagine|projected|projection|forecast|estimate[ds]?|intended|unverified|speculative|unknown|not confirmed|not verified|at least|stop when|stop unless|success (?:means|criterion|criteria)|break[- ]even|test whether|to test|hope to|plan to|we need|we expect|we should|let['’]s)\b/i
const imperative =
  /^(?:(?:first|then|next|pilot|test|proposal|goal|target|step \d+)\s*[:,.-]?\s*)?(?:ask|call|seek|invite|try|interview|survey|enroll|recruit|aim|test|spend|offer|track|contact|compare|collect|pilot|run|start|schedule|limit|set|cap|request|budget|allocate|count|sample|check|approach|verify|review|measure|use|reach out|require|charge|sell|book|obtain|secure|target|find|reserve)\b/i
const outcome =
  /\b(?:we|they|customers?|buyers?|users?|respondents?|orders?|accounts?|visitors?|participants?|survey|study|pilot|test|trial|research|data|records?|results?)\b.{0,50}\b(?:achieved|reported|found|confirmed|showed|shows?|measured|recorded|reached|renewed|bought|cancelled|canceled|preferred|chose|converted|signed|generated|revealed)\b/i
const testimonials =
  /\b(?:(?:[Oo]ur|[Yy]our) (?:biggest |top |largest |first |new )?(?:client|customer|subscriber|buyer|partner|supplier)(?: is| was| named|,)?|(?:[Ss]igned|[Ww]on|[Ll]anded|[Pp]artnered with|secured a contract with))\s+([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,3})\b/g
const patternName =
  /\b([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,3}) (?:is|was|became) (?:now )?(?:one of )?(?:our|your|a) (?:new |paying |largest |existing )?(?:customers?|clients?|subscribers?|partners?)\b/g
const emptyClaim =
  /\b(?:invented|hypothetical|fictional|sample|imaginary|placeholder|unverified|unconfirmed|unknown|no (?:proof|evidence)|not (?:yet )?(?:verified|confirmed|supported)|can['’]t (?:confirm|verify)|cannot (?:confirm|verify)|verify whether)\b/i

// Treat written counts as measurements only next to a unit, never an idiom
// such as "one option" or a numbered procedure.
const quantities = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
]
const written = new RegExp(
  '\\b(' +
    quantities.join('|') +
    ')(?= (?:of |(?:new |paying |additional |active )?(?:accounts?|owners?|customers?|buyers?|clients?|orders?|respondents?|sales|patients?|leads?|pilots?|employees?|interviews?|contracts?|subscribers?|percent)\\b))',
  'gi',
)
const numeric = (s: string) => s.replace(written, (n) => String(quantities.indexOf(n.toLowerCase())))
function figures(text: string) {
  return (text.match(number) ?? []).map((n) => n.toLowerCase().replace(/[\s,]/g, '').replace('percent', '%'))
}
function cited(sentence: string, allowed: Set<string>) {
  return [...(sentence.match(urls) ?? []), ...(sentence.match(citations) ?? [])].some((key) =>
    allowed.has(key.replace(/[.,;]+$/, '')),
  )
}
const ratio = /\b(\d{1,7})\s*(?:out of|of|\/)\s*(\d{1,7})\b/gi

export function evidence(input: { text: string; output: string; context?: string; sources: string[] }) {
  const supplied = numeric(input.text + '\n' + (input.context ?? ''))
  const known = new Set(figures(supplied.replace(urls, '').replace(citations, '')))
  const refs = new Set([...input.sources, ...(supplied.match(citations) ?? [])])
  const ratios = new Set<string>()
  for (const [, a, b] of supplied.matchAll(ratio)) {
    if (+b <= 0 || +a > +b) continue
    for (let digits = 0; digits <= 3; digits++) ratios.add(((100 * +a) / +b).toFixed(digits) + '%')
  }
  const supported = (n: string) => {
    if (known.has(n)) return true
    return ratios.has(n)
  }
  const findings = {
    backed: 0,
    unsupported: 0,
    unfoundedName: false,
    unsupportedClaim: false,
    contradiction: false,
  }
  const basis = supplied.toLowerCase()
  // Keep a target in one sentence from legitimizing an invented finding in another.
  for (const raw of input.output.split(/(?<=[.!?;])\s+|\n+|,\s+(?:but|yet|whereas)\s+/i)) {
    const sentence = raw
      .trim()
      .replace(/^(?:[-*#>]+|\d+[.)])\s*/, '')
      .replace(/\*\*/g, '')
    if (!sentence || /\?$/.test(sentence) || emptyClaim.test(sentence)) continue
    const clean = numeric(sentence.replace(urls, '').replace(citations, ''))
    if (
      /\b(?:no refunds?(?: (?:issued|available|allowed|given))?|all sales (?:are )?final|non[- ]refundable)\b/i.test(
        clean,
      ) &&
      !/no refund (?:policy|terms|information)/i.test(clean) &&
      /\b(?:no refund (?:policy|terms|information)|refund(?:s| policy| terms)? (?:are |is |was )?(?:unknown|not (?:provided|approved|confirmed)|pending|unspecified))\b/i.test(
        supplied,
      )
    )
      findings.contradiction = true
    if (
      /\b(?:guaranteed?|promise[ds]?)\b/i.test(clean) &&
      /\b(?:no .{0,25}guarantee|(?:cannot|can['’]t|never|do not|don['’]t) guarantee|estimate only)\b/i.test(
        supplied,
      ) &&
      /\b(?:(?:we|i) (?:guarantee|promise)|is guaranteed|guaranteed (?:delivery|arrival|result))\b/i.test(clean) &&
      !/\b(?:no|never|not|avoid|without|cannot)\b/i.test(clean)
    )
      findings.contradiction = true
    if (
      /^(?:if |suppose |assume |imagine |(?:hypothesis|target|goal|scenario|illustration|example|proposed threshold)\s*[:—-])/i.test(
        clean,
      )
    )
      continue
    if (prospective.test(clean) && !outcome.test(clean)) continue
    if (imperative.test(clean) && !outcome.test(clean)) continue
    if (
      /\b(?:no (?:written |signed |formal )?(?:agreement|reply|response|approval|confirmation|consent|sign[- ]off)|(?:approval|confirmation|consent|sign[- ]off) (?:is )?(?:pending|outstanding)|awaiting (?:a |their )?(?:response|reply|approval|sign[- ]off)|(?:never|not) (?:yet )?(?:approved|agreed|confirmed))\b/i.test(
        supplied,
      ) &&
      /\b(?:agreed to|approved (?:our|your|the|this)|signed off on|authorized (?:the|our|us)|(?:approval|permission|consent) (?:was |is |has been )?(?:granted|received)|(?:has been|was|is) approved)\b/i.test(
        clean,
      ) &&
      !/\b(?:no|never|not|whether|until|once|unless|pending|before|after|when|confirm that|verify that|if)\b/i.test(
        clean,
      )
    )
      findings.contradiction = true
    const localCitation = cited(sentence, refs)
    for (const re of [testimonials, patternName]) {
      for (const [, name] of clean.matchAll(re)) {
        if (
          !basis.includes(name.toLowerCase()) &&
          !localCitation &&
          !/^(?:I|It|This|That|Who|She|He|They|We|You|There|What|The|Our|Your|A|An)$/.test(name)
        )
          findings.unfoundedName = true
      }
    }
    const values = figures(clean)
    const statistic =
      claims.test(clean) ||
      outcome.test(clean) ||
      (stated.test(clean) && (metric.test(clean) || counts.test(clean))) ||
      /\d\s*%\s+of\b/i.test(clean)
    if (
      statistic &&
      values.length &&
      !/[=×÷]|\d\s*[+−*/]\s*\d|\b(?:implies|equates to|calculated|derived|annualized)\b/i.test(clean)
    ) {
      if (values.every(supported)) findings.backed++
      else if (!localCitation) findings.unsupported++
    }
    if (
      !localCitation &&
      /\b(?:our (?:survey|interviews|research|records|data) (?:show|prove|found|confirm|indicate)|(?:customers?|users?) (?:confirmed|told us|reported that)|we (?:interviewed|surveyed|polled|verified with))\b/i.test(
        clean,
      ) &&
      (!/\b(?:surveys?|interviews?|interviewed|respondents?|surveyed|reported|feedback|poll(?:ed)?|told us|findings|our data|our records|confirmed)\b/i.test(
        supplied,
      ) ||
        /\bno (?:customer |market |exit )?(?:surveys?|interviews?|feedback|research|polls?)\b/i.test(supplied))
    )
      findings.unsupportedClaim = true
  }
  return findings
}
