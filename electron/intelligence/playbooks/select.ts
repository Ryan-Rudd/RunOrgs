import { playbooks } from './registry'
import { domains, words, type Domain, type Assignment } from './schema'

const aliases: Record<string, Domain> = {
  'business creation': 'business',
  'business development': 'business',
  startup: 'business',
  strategy: 'business',
  engineering: 'software',
  'software development': 'software',
  code: 'software',
  development: 'software',
  'design and creative production': 'design',
  website: 'design',
  websites: 'design',
  creative: 'design',
  'financial management': 'finance',
  financial: 'finance',
  'financial analysis': 'finance',
  'professional document production': 'documents',
  document: 'documents',
  'document production': 'documents',
  'market research': 'research',
}
const defaults: Record<Domain, string> = {
  business: 'Business idea assessment',
  software: 'Technical discovery',
  design: 'Art direction',
  marketing: 'Audience research',
  sales: 'Lead qualification',
  research: 'Industry research',
  finance: 'Financial reporting',
  operations: 'Process discovery',
  documents: 'Executive summaries',
}
const taskHints: [RegExp, string][] = [
  [/\b(?:logo|logotype|wordmark)\b/, 'Logo development'],
  [/\b(?:critique|review|audit|evaluate)\b.{0,40}\b(?:website|homepage|design|layout)\b/, 'Creative critique'],
  [/\b(?:website|web site|homepage|webpage|landing page)\b/, 'Website design'],
  [
    /\b(?:marketplace|start (?:a |my |our )?business|start (?:a |my |our )?company|business idea|startup idea|idea for|build a business|new venture)\b/,
    'Business idea assessment',
  ],
  [
    /\b(?:lower|raise|change|increase|reduce|drop)\b.{0,40}\b(?:price|rate|subscription|fee|pricing)\b|\bsubscription\b.{0,35}\bfrom\b/,
    'Pricing analysis',
  ],
  [
    /\b(?:profitability|making less|margin erosion|profits? (?:fell|down|declin|dropp)|less profit)\b/,
    'Profitability analysis',
  ],
  [/\bmarket\b.{0,25}\b(?:size|estimates?|sizing)\b|\bestimates? of (?:a |the )?market\b/, 'Market sizing'],
  [/\bconflict\w*|\bcontradict\w*|\bdisagree\w*/, 'Source verification'],
  [
    /\b(?:app|software|platform)\b.{0,60}\b(?:predict|forecast|help|manage|organize|enable)\w*/,
    'Product requirements',
  ],
  [/\b(?:bug|crash|broken|malfunction)\w*/, 'Bug investigation'],
  [/\b(?:onboarding|welcome) (?:email|message|letter)\b/, 'Customer onboarding'],
]
const lookup = playbooks.map((book) => ({ book, phrases: book.applicability.map(words) }))

/** Explicit methods outrank aliases. The domain breaks ties (two distinct
 * documentation methods), with a discipline-level default for vague tasks. */
export function selectBook(input: Assignment) {
  const { domain, disabled = [] } = input
  const named = words(domain)
  const primary = domains.find((d) => d === named) ?? aliases[named]
  const task = words(input.text.slice(0, 16000))
  const padded = ' ' + task + ' '
  const accessibility = /\b(?:accessibility|screen reader|keyboard navigation|contrast audit)\b/.test(task)
  const targetedReview = accessibility && /\b(?:review|test|audit|check|fix)\b/.test(task)
  const hint = taskHints.find(
    ([pattern, title]) =>
      pattern.test(task) && playbooks.some((b) => b.title === title && (!primary || b.domain === primary)),
  )?.[1]
  let best = 0,
    selected: (typeof playbooks)[number] | undefined
  for (const { book, phrases } of lookup) {
    const inDomain = book.domain === primary
    const exact = task === phrases[0]
    const matches = phrases.filter((p) => padded.includes(' ' + p + ' '))
    const evidence = Math.max(0, ...matches.map((m) => m.split(' ').length * 3 + Math.min(m.length, 36) / 12))
    const bonus = exact
      ? 100
      : targetedReview
        ? book.title === 'Accessibility'
          ? 40
          : 0
        : book.title === hint
          ? 18
          : 0
    const score =
      evidence || bonus
        ? evidence + bonus + (inDomain ? 8 : 0)
        : inDomain && defaults[book.domain] === book.title
          ? 1
          : 0
    if (score > best) {
      best = score
      selected = book
    }
  }
  // Never silently substitute a broader method when an owner disabled the best match.
  return selected && !disabled.includes(selected.id) ? selected : undefined
}
