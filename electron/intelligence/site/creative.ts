import type { SiteArtifact } from './index'
import type { SiteSource } from './brief'
import type { Inspection } from './inspect'
import { directionOptions, directions, treatment, referenceLessons } from './direction'

type CreativeReview = NonNullable<SiteArtifact['creativeReview']>

export function creativePlan(source: SiteSource, evidence: Inspection) {
  const { brief: b, compact } = source
  const { key, others } = directionOptions(b)
  const chosen = directions[key]
  const { flat, palette, font, staticPage } = treatment(b)
  const single = b.services.length === 1
  const audience = b.audience || 'visitors considering ' + b.services[0]
  const offering = b.services.join(', ')
  const primary = b.services[0]
  const refs = referenceLessons(b)
  // Flag a possible business substitution for human review. A missing word
  // can be a useful synonym, so this must never reject an otherwise valid site.
  const terms = (line: string) =>
    line
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu)
      ?.map((t) => t.replace(/(?:ing|ers?|s)$/, ''))
      .filter((t) => t.length >= 3 && !['and', 'the', 'service', 'project', 'your', 'for'].includes(t)) ?? []
  const opening = new Set(terms(source.copy.headline + ' ' + source.copy.introduction))
  const vocabulary = terms(offering)
  const generic = vocabulary.length > 0 && !vocabulary.some((term) => opening.has(term))
  const paletteNote = {
    '': chosen.ink,
    mono: 'Monochrome charcoal #202020 on paper #fafafa',
    navy: 'Navy #162c50, blue action #17447b on white #f8fbff',
    forest: 'Forest green #163f32 on ivory #fbfaf0 with deep green controls',
  }[palette]
  const typography =
    font === 'serif' ? 'Georgia serif headings' : font === 'sans' ? 'Arial sans headings' : chosen.type
  const applied = [
    typography +
      '. ' +
      (compact
        ? 'Keep the primary heading at 32–46 px and section titles at 26–35 px.'
        : 'Use fluid display type and a quieter second level.'),
    paletteNote + '.',
    compact
      ? 'Use 22–48 px section spacing and a reduced illustration.'
      : 'Use 26–90 px section spacing with the main action visible before scrolling.',
    flat
      ? 'Separate sections with simple rules. Remove rounded buttons, gradients and decorative numbering on service rows.'
      : single
        ? 'Explain the process in three steps without an artificial service menu.'
        : 'List the actual services as linked rows with a single request form.',
    staticPage
      ? 'Disable decorative movement and transitions.'
      : 'Use brief hover feedback and respect reduced motion.',
  ]
  const concerns = [
    ...evidence.failures,
    ...(generic
      ? [
          'The headline and introduction share no specific terms with the service list. Ask a first-time visitor to identify “' +
            primary +
            '” from the opening.',
        ]
      : []),
    ...(!b.audience ? ['The target visitor is inferred from the service list.'] : []),
    ...(!refs.length
      ? ['No usable comparative evidence was supplied. Check relevant local alternatives before release.']
      : []),
    ...(b.assets ? ['Confirm rights and supply the original brand files before replacing the drawn mark.'] : []),
    ...(b.integrations ? ['The requested integrations remain disconnected.'] : []),
    'Confirm the proposed visual identity and factual copy with the owner.',
  ]
  const creativeReview: CreativeReview = {
    direction: chosen.title,
    rationale:
      'The page helps ' +
      audience +
      (single
        ? ' describe a request for “' + primary + '”. '
        : ' choose among ' + b.services.length + ' services, beginning with “' + primary + '”. ') +
      chosen.benefit +
      ' ' +
      chosen.tradeoff,
    applied,
    alternatives: others.map((id) => {
      const alternate = directions[id]
      const match = alternate.subject.test([offering, b.positioning, b.audience, b.needs].join(' '))
      const trial = {
        technical: 'Would an annotated diagram help visitors describe “' + primary + '” more accurately?',
        editorial:
          'Would a quieter illustrated introduction help ' + audience + ' feel comfortable starting an inquiry?',
        studio:
          'Would an abstract print distinguish ' +
          b.name +
          ' if the service description carried the full explanation?',
        architectural: 'Would a physical drawing make “' + primary + '” easier to recognize at a glance?',
        workshop: 'Would a visible service register reduce uncertainty when selecting “' + primary + '”?',
        advisory: 'Would a letter format make it easier to write down concerns about “' + primary + '”?',
      }[id]
      return (
        alternate.title +
        ' — ' +
        alternate.structure +
        ' ' +
        trial +
        ' ' +
        (match ? alternate.benefit : alternate.tradeoff)
      )
    }),
    observations: evidence.observations ?? [],
    concerns,
  }
  const caption = single ? 'how the local request works' : 'the approved services'
  const goal = b.objective || 'Help a visitor prepare a specific project request.'
  const setup =
    'Open index.html in a modern browser with JavaScript enabled. The document contains its own source, original SVG artwork, styles and behavior.'
  const specification = [
    '# ' + b.name + ' · Implementation brief',
    setup,
    '## Business and audience',
    'Represent ' + offering + (b.market ? ' in ' + b.market : '') + '. Write for ' + audience + '.',
    (b.objective ? 'Owner goal — ' : 'Assumed goal — ') + goal,
    b.secondary && 'Secondary goal — ' + b.secondary,
    b.model && 'Business model — ' + b.model,
    b.needs && 'Customer need — ' + b.needs,
    b.buying && 'Buying process — ' + b.buying,
    b.positioning && 'Positioning — ' + b.positioning,
    b.advantage && 'Owner-provided differentiation to verify before publication — ' + b.advantage,
    'Sources — ' + (b.provenance?.join(', ') || 'Supplied company brief'),
    '## Design decision',
    chosen.title + ' — ' + creativeReview.rationale,
    chosen.structure,
    ...applied,
    '## Reference analysis',
    ...(refs.length
      ? [
          'Use these lessons from supplied observations. They do not establish performance or substantiate our own claims.',
          ...refs,
        ]
      : ['No reviewed examples were available to this renderer. Avoid implying a competitor comparison.']),
    '## Navigation and conversion',
    'On index.html, link the wordmark to #top and the keyboard shortcut to #main. Introduce the offer, lead with “' +
      source.copy.headline +
      '” and support it with a short explanation. Give visitors a direct path to #inquiry and an alternate route through #services to review ' +
      caption +
      '.',
    single
      ? 'Prefill ' + b.services[0] + '. Explain how the visitor can prepare, save and share a request.'
      : 'Let each listed service select the matching option before moving focus to the request area. Use a friendly service name throughout the form and download.',
    'Use these project prompts — ' + source.copy.questions.join(' '),
    'A request starts empty. Require 4–2,500 characters after trimming. Block empty or short input with native validation. Display the resulting draft as plain text, focus the preview and offer request.txt. Clear the preview and revoke the file link on edits.',
    '## Layout and accessibility',
    'Bound content to 1280 px. Collapse at 740 px into reading order with a keyboard menu that closes on Escape. Keep controls at least 44 px high. Use visible field names, a descriptive image label, distinct focus and one main heading. Verify sampled contrast of at least 4.5 to 1.',
    'Use a descriptive document title, page summary and semantic sections. Avoid location stuffing, unverified accreditation, invented testimonials, fabricated photographs and delivery promises.',
    '## Technical constraints and release',
    b.constraints && 'Additional constraints to verify — ' + b.constraints,
    b.assets && 'Owner-reported brand materials — ' + b.assets,
    b.integrations && 'Requested integrations awaiting implementation — ' + b.integrations,
    'Keep the page below 100 KiB. Inline the artwork and use system fonts to avoid loading states. Block third-party resources and form submission. Keep notes in memory until saved by the visitor. No account, backend, analytics, publishing or contact automation is connected.',
    'Capture the rendered page at 1440, 820 and 390 px. Inspect heading scale, artwork, readable contrast, primary action placement, overflow and disabled motion. Exercise every section link, service option, menu, validation and draft reset. Retain a compact revision only if it resolves a measured problem without a new defect.',
    '## Decisions before release',
    ...new Set([...concerns, ...(b.questionsToConfirm ?? [])]),
    'Verify hosting, production forms, notification routing, consent, retention, analytics and maintenance before publishing.',
  ]
    .filter(Boolean)
    .join('\n\n')
  const tone = chosen.title + ' for ' + b.name + '. ' + paletteNote + '.'
  const assetPrompts = [
    tone +
      (key === 'workshop'
        ? ' Main illustration beside the request form for '
        : ' Main illustration beside the opening about ') +
      b.services[0] +
      '. ' +
      chosen.visual +
      '. Set a calm, clear focal point in the central 70% of a 30:23 frame. Draw precise edges on matte stock under diffuse daylight. Preserve the full viewBox on mobile. Match the header symbol. Leave text in live HTML. No watermarks, client claims, stock imagery or implied completed projects.',
    tone +
      ' Header symbol. Draw a confident 1:1 silhouette echoing the main illustration for ' +
      b.services[0] +
      '. Face the viewer directly. Use solid ink under even light and preserve negative space inside a 36 px frame. Reserve the right side for the live company name. No lettering, shadows, certification badges or existing trademarks.',
    tone +
      ' Action icon. Draw a restrained horizontal arrow in a 24:24 square using one continuous 1.8-unit ink line viewed straight on under diffuse light. Keep a four-unit horizontal safety margin. Use the current foreground color beside the live label. Align the tip with its text baseline optically. No lettering, shadow, badge or decorative texture.',
  ]
  return { creativeReview, specification, assetPrompts }
}
