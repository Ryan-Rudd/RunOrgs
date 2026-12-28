import { briefSchema, design, reviewCopy, siteAction, type SiteBrief, type SiteSource } from './brief'
import { inspect, type Inspection } from './inspect'
import { artDirection, digest, renderSite } from './render'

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
  status: 'verified' | 'needs-review' | 'unverified'
}

const directions = {
  architectural:
    'Architectural. Angular roof planes, fine lines and squared controls in deep teal, ivory and copper. A strong sans headline leads a balanced split layout.',
  technical:
    'Technical. Compact registration marks and overlapping layers in cobalt, slate and ice. A wide sans text column leads into a numbered service register.',
  editorial:
    'Editorial. A botanical print in leaf green, clay and cream leads into a light serif headline and generous service rows.',
}
function specification({ brief: b, compact }: SiteSource) {
  const { direction, flat } = design(b)
  return [
    '# ' + b.name + ' · Private inquiry page',
    'Open index.html in a modern browser with JavaScript enabled. All source, styles and original SVG artwork are included in that file.',
    '## Business and audience',
    [b.services.join(', '), b.audience, b.market].filter(Boolean).join(' · '),
    b.objective
      ? 'Owner goal — ' + b.objective
      : 'Assumed goal — Help a visitor describe a project and save a request for later use.',
    'Source record — ' + (b.provenance?.join(', ') || 'Provided business brief'),
    '## Creative direction',
    directions[direction],
    (compact ? 'Compact rhythm, 22–48 px section spacing.' : 'Open rhythm, 26–90 px section spacing.') +
      (flat ? ' Use plain ruled rows with square controls.' : ' Emphasize the service choices on a tinted band.'),
    'Other directions for owner review',
    ...Object.entries(directions)
      .filter(([key]) => key !== direction)
      .map(([, description]) => '- ' + description),
    '## Visitor journey',
    (b.services.length === 1
      ? 'Explain how to save a local request and prefill the confirmed service. '
      : 'Use the primary link to start a request immediately or select a service to fill the form. ') +
      'Describe the project in 4–2,500 characters. An empty or short response shows a validation error. Save a text file locally. Subsequent changes clear the draft preview.',
    'Use a single page with a descriptive title and search description, one main heading, a service or process section and a request section. At 740 px and below use one column and a collapsible keyboard-accessible menu.',
    '## Acceptance and release',
    'Require working section links, labeled fields, visible focus, readable contrast, reduced motion support, a working local draft and no horizontal overflow. Keep the self-contained page under 100 KiB with no third-party requests or loading dependencies.',
    'Before a public launch, confirm factual claims, brand rights, positioning, competitors and public contacts. Agree on delivery, consent, hosting, analytics and ongoing maintenance. This local page includes no server or tracking.',
    ...(b.questionsToConfirm ?? []).map((q) => '- ' + q),
  ].join('\n\n')
}
function assetPrompts(b: SiteBrief) {
  const { direction } = design(b)
  const mood = directions[direction].split('.')[1].trim()
  return [
    'For ' +
      b.name +
      ' and its ' +
      b.services.join(', ') +
      ' offering. Draw the main illustration at 30:23. ' +
      artDirection[direction] +
      '. ' +
      mood +
      '. Use precise ink edges, a matte paper surface and diffuse daylight for a calm, confident tone. Keep the focal point in the central 70% for narrow crops. Place text in a separate column. No words, stock imagery, project claims or third-party marks.',
    'For the ' +
      b.name +
      ' header, draw a distinctive 1:1 geometric symbol readable at 36 px. Echo the angle and negative space of the main illustration. ' +
      mood +
      '. Front view, solid flat ink, even light, no shadows. Leave a clear margin around the silhouette and space on the right for live text. Avoid lettering, seals, existing logos and certification symbols.',
  ]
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
    specification: specification(source),
    assetPrompts: assetPrompts(source.brief),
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
