import { briefSchema, design, reviewCopy, siteAction, type SiteBrief, type SiteSource } from './brief'
import { inspect, type Inspection } from './inspect'
import { digest, renderSite } from './render'
import { creativePlan } from './creative'

export {
  deriveBrief,
  siteAction,
  siteContext,
  siteInstructions,
  type SiteBrief,
  type SiteContent,
  type SiteSource,
} from './brief'

export type SiteArtifact = {
  name: 'index.html'
  text: string
  version: number
  digest: string
  previousDigest?: string
  specification: string
  assetPrompts: string[]
  checks: string[]
  limitations: string[]
  revisions: string[]
  screenshots: Inspection['screenshots']
  source: SiteSource
  creativeReview?: {
    direction: string
    rationale: string
    alternatives: string[]
    applied: string[]
    observations: string[]
    concerns: string[]
  }
  status: 'verified' | 'needs-review' | 'unverified'
}

function deliver(
  source: SiteSource,
  evidence: Inspection,
  revisions: string[],
  version = 1,
  previousDigest?: string,
): SiteArtifact {
  const text = renderSite(source)
  const { checks, failures, screenshots } = evidence
  const size = Buffer.byteLength(text)
  if (size > 102400) throw Error('The generated website exceeded the local file limit.')
  return {
    name: 'index.html',
    text,
    version,
    digest: digest(text),
    previousDigest,
    source,
    ...creativePlan(source, evidence),
    checks: [
      'Self-contained HTML · ' + size + ' bytes. Inline script and style restricted by content hashes.',
      ...checks,
    ],
    revisions,
    screenshots,
    limitations: [
      ...failures,
      'This local draft saves a request as text. Nothing is sent, published or collected.',
      'Copy and creative direction need owner review. Automated browser checks do not establish factual accuracy, aesthetic quality or full accessibility.',
      ...(source.brief.questionsToConfirm || []),
    ],
    status: !screenshots.length ? 'unverified' : failures.length ? 'needs-review' : 'verified',
  }
}

export async function createSite(
  input: SiteBrief,
  modelOutput: string,
  signal: AbortSignal,
): Promise<SiteArtifact> {
  signal.throwIfAborted()
  const brief = briefSchema.parse(input)
  const { copy, revisions } = reviewCopy(brief, modelOutput)
  const source = { brief, copy, compact: design(brief).compact }
  const test = (candidate: SiteSource) => inspect(renderSite(candidate), brief.button || 'Submit', signal)
  const first = await test(source)
  if (first.compactSuggested && !source.compact) {
    const compact = { ...source, compact: true }
    const next = await test(compact)
    if (
      next.screenshots.length === first.screenshots.length &&
      next.failures.length < first.failures.length &&
      next.failures.every((f) => first.failures.includes(f))
    ) {
      revisions.push(
        'Reduced heading size and spacing after a viewport check. Rechecked all sizes. Resolved ' +
          first.failures.filter((f) => !next.failures.includes(f)).join(' '),
      )
      return deliver(compact, next, revisions)
    }
    revisions.push(
      'Retained the initial layout. A compact revision did not measurably improve the viewport checks.',
    )
  }
  return deliver(source, first, revisions)
}

export async function editButton(
  previous: Omit<SiteArtifact, 'screenshots'> & { screenshots?: SiteArtifact['screenshots'] },
  from: string,
  to: string,
  signal: AbortSignal,
): Promise<SiteArtifact> {
  signal.throwIfAborted()
  const { text, version } = previous
  const source: SiteSource = {
    brief: briefSchema.parse(previous.source.brief),
    copy: siteAction.parse(previous.source.copy),
    compact: previous.source.compact,
  }
  if (
    !Number.isSafeInteger(version) ||
    version < 1 ||
    typeof source.compact !== 'boolean' ||
    digest(text) !== previous.digest ||
    renderSite(source) !== text
  )
    throw Error('The source does not match the saved website. Choose a verified version before editing.')
  if (from !== (source.brief.button || 'Submit'))
    throw Error('The current form button does not match the requested text.')
  const updated = { ...source, brief: briefSchema.parse({ ...source.brief, button: to }) }
  if (!updated.brief.button || updated.brief.button === from) throw Error('Enter a different button label.')
  const next = renderSite(updated)
  const isolate = (s: string) =>
    s.replace(/(<button type="submit" id="action" class="cta"><span>)[^<]*(<\/span>)/, '$1$2')
  if (isolate(text) !== isolate(next) || text === next) throw Error('The change affects more than one button.')
  const evidence = await inspect(next, updated.brief.button, signal, true)
  return deliver(
    updated,
    evidence,
    ['Changed only the form button from “' + from + '” to “' + updated.brief.button + '”.'],
    version + 1,
    previous.digest,
  )
}
