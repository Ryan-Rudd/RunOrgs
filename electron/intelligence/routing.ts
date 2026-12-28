import { z } from 'zod'
import type { AssignmentInput, interpret } from './intent'

export const profiles = z.enum(['automatic', 'compact', 'reasoning', 'coding', 'research'])
const preferences = {
  compact: {
    budget: 850,
    directive:
      'Complete the most important deliverable first. Work in short, concrete steps. Check required fields and units before answering.',
  },
  reasoning: {
    budget: 650,
    directive:
      'Resolve the decision using the strongest evidence. State the trade-off and the observation that would change it.',
  },
  coding: {
    budget: 1250,
    directive:
      'Follow local conventions and preserve public interfaces. Name affected files and observable tests when known. Separate a proposed change from a tested patch.',
  },
  research: {
    budget: 1050,
    directive:
      'Prefer dated primary evidence. Match geography, period, population and units. Describe material contradictions, source limits and any verification that is still needed.',
  },
  general: { budget: 1050, directive: '' },
}
// Strategies shape the request. They cannot advertise a tool, rewrite a route
// or infer a paid provider's current price/capabilities from its model name.
export function selectRoute(input: AssignmentInput, intent: ReturnType<typeof interpret>) {
  const manual = profiles.safeParse(input.profile)
  const requested = manual.success ? manual.data : 'automatic'
  const local = input.provider?.toLowerCase() === 'ollama'
  const small = /\b[1-7](?:\.\d+)?b\b|(?:\bmini\b|\btiny\b)/i.test(input.model ?? '')
  const family =
    requested !== 'automatic'
      ? requested
      : small
        ? 'compact'
        : intent.domain === 'software'
          ? 'coding'
          : intent.domain === 'research'
            ? 'research'
            : local
              ? 'compact'
              : 'general'
  const profile = preferences[family]
  const resources: string[] = []
  if (intent.depth === 1) resources.push('Direct task. Skip strategy and professional references.')
  if (intent.site)
    resources.push(
      input.tools?.includes('files')
        ? 'Request local HTML with offline Chrome checks. No publishing.'
        : 'File access missing. Keep the request in review.',
    )
  if (intent.needsResearch && input.research !== false)
    resources.push(
      input.tools?.includes('browse')
        ? 'Public sources require a separate authorized read.'
        : 'Use supplied evidence. A browser is unavailable for this turn.',
    )
  if (intent.depth >= 3 && intent.domain === 'software' && !input.tools?.includes('desktop'))
    resources.push(
      'A written specification can be delivered here. Repository changes require a connected development environment.',
    )
  if (intent.domain === 'design' && intent.depth >= 3)
    resources.push(
      input.vision
        ? 'The connection reports vision support. Browser checks and model image review are separate.'
        : 'No verified vision route. Use measured browser checks and owner review.',
    )
  return {
    profile: family,
    selectedBy:
      requested !== 'automatic'
        ? 'Owner preference'
        : small
          ? 'Model size hint'
          : local
            ? 'Local route and task'
            : 'Task type',
    resources,
    ceiling: profile.budget,
    instruction: intent.depth > 1 ? profile.directive : '',
  }
}
