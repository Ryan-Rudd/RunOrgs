import { signals, type Signals, type AdviceInput, type Need } from './signals'
import { gates, rank, recommendation, type Option } from './strategies'

export type { AdviceInput, Option }
export type Advice = {
  guidance: string[]
  options: Option[]
  decision?: Need
  recommendation?: string
  challenge?: string
}

function communication(s: Signals): string {
  if (s.external) return 'Write a recipient-ready message with verified promises and one next step.'
  if (s.teammate)
    return 'Tell the responsible colleague the outcome, handoff input, constraint, deadline and observable completion check. Keep unknowns explicit.'
  if (s.emotional)
    return 'Acknowledge the concern briefly, separate observations from causes and give the next controllable action without mirroring frustration.'
  if (s.urgent)
    return 'Lead with the immediate decision and deadline. Identify the risk of waiting and the safest reversible action.'
  if (s.plain)
    return 'Answer first in everyday language. Explain only the trade-off that changes the decision and finish with the next useful action.'
  if (s.financeRole)
    return 'Lead with cash or contribution at stake, the decisive unknown and the next record needed. Label estimates.'
  if (s.technicalRole)
    return 'Lead with user impact, the binding technical constraint and a test that would change the decision.'
  if (s.salesRole)
    return 'Lead with buyer behavior and one route to a qualified conversation. Distinguish a buying signal from confirmed intent.'
  return 'Answer the question first. Explain the deciding trade-off in the owner’s tone. Skip praise, boilerplate and any closing offer.'
}

// Conditional language matters. A signal in a task or note is not proof of
// either the claim or its opposite. Challenges must name a specific exposure.
function concern(s: Signals): string | undefined {
  if (s.allIn)
    return 'Committing the entire budget removes the fallback if the channel fails. Compare incremental contribution with the best displaced use of funds before expanding.'
  if (s.deferLearning)
    return 'Delaying buyer feedback puts development spend at risk. Check switching intent and integration access during the first work cycle while implementation continues.'
  if (s.opposing)
    return s.directionChange
      ? 'The new evidence may change the decision. Check whether it measures the same outcome under comparable conditions before revising the recommendation.'
      : 'What changed in the evidence or constraints? Keep a supported recommendation unless the new argument changes its basis.'
  if (s.invested)
    return 'Past spending cannot establish the return on the next commitment. Compare remaining benefits and costs with stopping now.'
  if (s.need === 'replacement')
    return 'A feature advantage may not cover migration, retraining and lost data. Test one costly workflow alongside the incumbent before relying on a switch.'
  if (s.need === 'market')
    return 'Participants may prefer a direct purchase after the first introduction. Test whether repeat transactions retain enough value to cover both acquisition costs.'
  if (s.speculative && s.consequential && !s.implementation)
    return 'Treat the claim as a hypothesis until a relevant record or buyer action supports it. Seek disconfirming evidence before committing resources.'
  return undefined
}

function commercial(s: Signals): string | undefined {
  if (s.advertising && s.need === 'customers' && !s.noPaid && !s.shortCash)
    return 'Compare a capped channel test against a holdout on incremental paid customers and retained contribution after ad cost. Preserve a reserve and obtain spending approval.'
  if (s.calls && ['customers', 'market', 'venture'].includes(s.need ?? ''))
    return 'Test missed or overflow calls with the scheduling owner. Public staffing vacancies are leads only. Verify calendar access, booking accuracy, human fallback and cost per resolved call.'
  if (s.agency && s.need === 'customers' && !s.noPartner)
    return 'Trace a facility opening or contract renewal to the actual purchasing authority. Compare a scoped inspection offer with broker referrals on qualified bids per hour.'
  if (s.highService && s.need === 'price')
    return 'Include setup labor per new buyer. A lower fee must recover those hours through measured conversion or retention. Check a limited-service tier.'
  if (s.need === 'supply')
    return 'Trace one request from equipment model and exact part number to a verified substitute, buyer downtime, supplier terms and contribution after freight and returns.'
  if (s.need === 'market')
    return 'Select one purchase category and recruit the scarcer side first. Record time to match, completed trades and repeat transactions net of acquisition and support costs.'
  if (s.need === 'venture')
    return 'Name the buyer, last workaround, purchase trigger and person controlling spend. Estimate realized price less delivery, support and acquisition cost per transaction.'
  if (s.need === 'customers')
    return 'Choose one observable buying trigger, locate the budget holder and draft a low-friction first offer. Compare qualified demand per hour or dollar.'
  if (s.need === 'replacement')
    return 'Investigate incumbent bundling, distribution lock-in and renewal timing. Require an export and recovery check on representative data before scheduling migration.'
  if (s.need === 'price')
    return 'Use matched eligible cohorts. Compare contribution per prospect over a common horizon and set a stop threshold. Treat conversion and retention as separate unknowns.'
  if (s.need === 'retention' && s.activation)
    return 'Verify the setup step against cancellation timing and eligible users. Compare affected and retained cohorts before attributing losses to onboarding.'
  return undefined
}

export function advise(input: AdviceInput): Advice {
  const empty: Advice = { guidance: [], options: [] }
  if (input.depth <= 1 || !input.text.trim()) return empty
  const s = signals(input)
  if (s.narrow) return empty
  if (s.settled)
    return {
      guidance: [
        'Carry out the settled decision within current permissions. Keep risk controls and acceptance checks in scope. Reopen only if material new evidence changes the exposure.',
        ...(s.regulated
          ? ['Verify safety, consent and recovery before live use. Use synthetic data for the first test.']
          : []),
      ],
      options: [],
    }
  if (s.aesthetic)
    return {
      guidance: [
        'Apply the stated style preference within its intended scope. Inspect the result and explain the visible change briefly.',
      ],
      options: [],
    }
  if (s.external || s.teammate) return { guidance: [communication(s)], options: [] }
  const challenge = concern(s)
  const compare =
    input.alternatives &&
    !s.oneOnly &&
    !s.implementation &&
    (input.depth >= 3 || s.explicitlyMultiple || s.objective || s.allIn) &&
    !!s.need
  const options = compare ? rank(s) : []
  const suggestion = options.length ? recommendation(options[0]) : undefined
  const guidance: string[] = []
  if (s.opposing)
    guidance.push(
      s.directionChange
        ? 'Compare the new evidence with the prior basis. Update the recommendation only when a relevant fact changes the trade-off. Explain what changed.'
        : 'Evaluate the objection on its merits. Check for new facts. Preserve the prior recommendation if its basis holds and say what would change it.',
    )
  if (challenge) guidance.push(challenge)
  if (s.regulated && (s.need || s.inversion))
    guidance.push(
      'Safety and reliability constrain speed. Use synthetic data, verify permission and human escalation first, and block live rollout if recovery fails.',
    )
  const focus = commercial(s)
  if (focus && !s.implementation) guidance.push(focus)
  if (s.need && (!s.implementation || s.inversion)) guidance.push(gates[s.need])
  if (s.inversion && !s.need)
    guidance.push(
      'Identify the costliest credible failure, its cause and early warning. Move the cheapest preventive test ahead of commitment. State what to change if it fails.',
    )
  if (s.inversion && s.need)
    guidance.push(
      'Show which failure scenario changed the work sequence. Name an early warning and the condition for reevaluation.',
    )
  if (suggestion) guidance.push('Consider this provisional test. ' + options[0].mechanism)
  if (input.business && input.depth >= 3)
    guidance.push(
      'Attach evidence, status, impact, test and blocked investment to the weakest assumption. Sequence owned work by dependency. Distinguish readiness, buyer interest, signed commitments, collections, retention and profit.',
    )
  if (options.length > 1)
    guidance.push('Contrast only if useful. ' + options[1].mechanism + ' ' + options[1].tradeoff)
  if (s.need && s.objective)
    guidance.push(
      'Choose one defensible next move, tell the owner which record or experiment would reverse it and explain the cost of waiting. Separate hypotheses from measured outcomes.',
    )
  guidance.push(communication(s))
  return {
    guidance: [...new Set(guidance)].slice(0, input.depth === 2 ? 3 : 6),
    options,
    ...(options.length ? { decision: s.need } : {}),
    ...(suggestion ? { recommendation: suggestion } : {}),
    ...(challenge ? { challenge } : {}),
  }
}
