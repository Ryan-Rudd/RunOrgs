import type { SiteBrief } from './brief'

export const directions = {
  architectural: {
    title: 'Architectural study',
    ink: 'Deep teal #163639, ivory #faf9f3, fired copper #9a3e1d',
    type: 'Arial or Helvetica with close-set, strong headings',
    visual: 'Axonometric study of standing seams, folded planes and fine construction lines under a copper sun',
    structure:
      'Lead with a practical question beside the construction drawing, then place project choices across the full width.',
    benefit: 'The drawing explains the kind of work without implying a completed client project.',
    tradeoff: 'Its hard lines can feel formal for a personal service.',
    subject:
      /\b(construction|roof\w*|building|interiors?|remodel\w*|property|architect\w*|installation\w*|carpentry|homes?|renovat\w*)\b/i,
    preference: /\b(architectural|structural|blueprint)\b/i,
  },
  technical: {
    title: 'Systems diagram',
    ink: 'Cobalt #1c43ab, slate #152843 and ice #eaf0f7',
    type: 'Arial with monospaced index labels',
    visual:
      'Exploded isometric plates with parallel connections, precision grid and contrasting registration marks',
    structure:
      'Use a wide text lead and a cobalt figure. Set the service index beside the brief on wider screens.',
    benefit: 'The layered diagram and adjacent index help buyers describe a system or integration.',
    tradeoff: 'Abstract diagrams need a plain-language description for less technical visitors.',
    subject:
      /\b(software|data|engineering|automation|technology|logistics|operations|systems?|integration|cloud|it support|developers?|network\w*)\b/i,
    preference: /\b(technical|precision|data.dense|scientific)\b/i,
  },
  editorial: {
    title: 'Botanical print',
    ink: 'Leaf #18362c, parchment #fffaf0 and clay #9a3e1d',
    type: 'Georgia or Times with light serif headings',
    visual: 'Botanical linocut with overlapping leaves, a clay sun and fine incised veins',
    structure:
      'Let a print open the spread on the left, follow with a serif headline, then a centered list of available work.',
    benefit: 'The tactile image and considered pacing suit craft, hospitality and occasion-led choices.',
    tradeoff: 'The slower introduction gives less prominence to immediate service selection.',
    subject:
      /\b(flor\w+|flowers?|wedding\w*|plants?|gardens?|boutique|baker\w*|pastr\w*|hospitality|handmade|ceramics?|restaurant|organic|wellness|natural|warm|landscap\w*)\b/i,
    preference: /\b(warm|editorial|luxury|handmade|quiet|botanical)\b/i,
  },
  workshop: {
    title: 'Workshop manual',
    ink: 'Graphite #262724, enamel #f8f6ef and oxide #a53013',
    type: 'Bold sans headings with monospaced labels and alignment marks',
    visual: 'Front elevation of a precision bearing with twelve rollers, enamel rings and an orange alignment tab',
    structure:
      'Open beside a ruled service index. Place the mechanical drawing alongside the work order on wider screens.',
    benefit: 'The service index lets someone identify the repair before writing up the symptoms.',
    tradeoff: 'Mechanical imagery is inappropriate for work unrelated to tools or machinery.',
    // A workshop can be a class or a business session. Require a physical
    // trade or an explicit visual preference for the mechanical drawing.
    subject:
      /\b(automotive|automobile|cars?|garage|engine|motor\w*|bicycles?|bikes?|auto|fabrication|machin\w*|metalwork|mechanic\w*|manufactur\w*)\b/i,
    preference: /\b(industrial|workshop[- ](?:manual|style|inspired)|mechanical)\b/i,
  },
  advisory: {
    title: 'Correspondence',
    ink: 'Ink #202e4a, vellum #fcfbf5 and bronze #795326',
    type: 'Bookish Georgia with terse sans labels',
    visual:
      'Layered paper folios seen obliquely, hand-ruled margins, a folded corner and small brass binding discs',
    structure:
      'Compose a letter with a small paper study, a plain-language service register and a consultation note.',
    benefit: 'A familiar reading order helps visitors frame a considered request before sharing any details.',
    tradeoff: 'Text takes priority over visual demonstrations.',
    subject:
      /\b(financ\w*|account\w*|advis\w*|planning|tax|law\w*|legal|consult\w*|education|medical|care|therapy|dent\w*|health\w*|positioning|offer reviews?|strategy|coaching|facilitation|training|seminars?|workshops?)\b/i,
    preference: /\b(advisory|traditional|formal|literary)\b/i,
  },
  studio: {
    title: 'Studio poster',
    ink: 'Aubergine #392435, pale peach #fff6ee and carmine #a12e45',
    type: 'Sans display type with closely spaced lines and contrasting small labels',
    visual: 'Abstract screen print of looping intersecting ribbons cut from red and aubergine paper',
    structure:
      'Use a graphic poster opposite a short lead, then a list of offerings without invented portfolio entries.',
    benefit: 'An abstract print introduces the business without implying a specific product, facility or client.',
    tradeoff: 'The graphic alone cannot demonstrate the quality of the work.',
    subject: /\b(creative|design|print|music|video|photo\w*|arts?|brand\w*|events?)\b/i,
    preference: /\b(posters?|playful|bold|graphic art)\b/i,
  },
} as const
export type Direction = keyof typeof directions
const keys = Object.keys(directions) as Direction[]
const alternatives: Record<Direction, Direction[]> = {
  architectural: ['technical', 'editorial'],
  workshop: ['technical', 'architectural'],
  editorial: ['studio', 'advisory'],
  studio: ['editorial', 'technical'],
  technical: ['advisory', 'workshop'],
  advisory: ['technical', 'editorial'],
}

// Compare explicit preferences, the offering, positioning and practical use.
// Rules select a starting point. They are not a conversion or quality score.
function choices(brief: SiteBrief) {
  const pref = (brief.preferences || []).join('. ')
  const excluded = new Set<Direction>()
  let selected: Direction | undefined
  for (const phrase of pref.split(/[.!?;]|\b(?:but|instead)\b/i)) {
    for (const key of keys)
      if (directions[key].preference.test(phrase)) {
        if (/\b(?:no|avoid|stop|without|dislike|hate|don['’]t)\b/i.test(phrase)) {
          excluded.add(key)
          if (selected === key) selected = undefined
        } else {
          selected = key
          excluded.delete(key)
        }
      }
  }
  const objective = brief.objective || ''
  const audiences = [brief.audience, brief.positioning, brief.needs, brief.model, brief.buying].join(' ')
  const lead = brief.direction ?? selected
  return keys
    .map((key) => {
      const r = directions[key]
      const score =
        (key === lead ? 100 : excluded.has(key) ? -100 : 0) +
        (r.subject.test(brief.services.join(' ')) ? 10 : 0) +
        (r.subject.test(audiences) ? 5 : 0) +
        (r.subject.test(objective) ? 2 : 0) +
        (key === 'advisory' && /consultation/i.test(objective) ? 2 : 0)
      return { key, score, excluded: excluded.has(key) }
    })
    .sort((a, b) => b.score - a.score)
}
export function directionOptions(brief: SiteBrief) {
  const ranked = choices(brief)
  const winner =
    ranked[0].score > 0 ? ranked[0] : (ranked.find((x) => x.key === 'studio' && !x.excluded) ?? ranked[0])
  const ties = [...alternatives[winner.key], ...keys]
  return {
    key: winner.key,
    others: ranked
      .filter((x) => !x.excluded && x.key !== winner.key)
      .sort((a, b) => b.score - a.score || ties.indexOf(a.key) - ties.indexOf(b.key))
      .slice(0, 2)
      .map((x) => x.key),
  }
}

export function treatment(brief: SiteBrief) {
  const pref = (brief.preferences ?? [])
    .join('. ')
    .toLowerCase()
    .replace(/(?:\b(?:but|instead|and)|,)\s+(?:please )?(?:use|keep|prefer|include|choose)\s+/gi, '. ')
  const reduce =
    /\b(?:no|do not|avoid|stop|without|remove|hate|dislike|don['’]t|too|less|fewer|reduce|smaller|restrained)\b[^.!?]{0,95}/gi
  const disfavored = [...pref.matchAll(reduce)].map((match) => match[0]).join(' ')
  const preferred = pref.replace(reduce, ' ')
  const compact =
    /\b(?:compact|data.dense|minimalist|shorter hero|smaller type|small headings?)\b/.test(preferred) ||
    /\b(?:headings?|titles?|headline\w*|type|fonts?|hero|banners?)\s+(?:are|is|look|feel)\s+too\s+(?:big|large|tall|huge)\b/.test(
      pref,
    ) ||
    /\b(?:huge|giant|oversized|massive|big|larger?|smaller|shorter)\b[^.!?]{0,28}\b(?:headings?|titles?|headline\w*|type|fonts?|hero|banners?)\b/i.test(
      disfavored,
    ) ||
    /\b(?:fewer cards|no cards|less gradients?)\b/i.test(pref)
  const flat = /\b(?:flat|restrained|no decoration)\b/.test(pref) || /\b(?:cards?|gradients?)\b/.test(disfavored)
  const staticPage = /\b(?:motion|animations?|transitions?)\b/.test(disfavored) || /\breduced motion\b/.test(pref)
  const palette = /\b(monochrome|grayscale|black and white)\b/.test(preferred)
    ? 'mono'
    : /\bnavy\b/.test(preferred)
      ? 'navy'
      : /\b(forest green|dark green)\b/.test(preferred)
        ? 'forest'
        : ''
  const font =
    /\bsans[- ]serif\b/.test(preferred) || /\bserif\b/.test(disfavored)
      ? 'sans'
      : /\bserif\b/.test(preferred)
        ? 'serif'
        : ''
  return { compact, flat, staticPage, palette, font }
}

// Persist only the host and known comparison topics. Never carry untrusted
// research prose, URL fragments, query strings or credentials into revisions.
export function referenceCues(records: { url: string; summary: string }[]) {
  const cues: { url: string; summary: string }[] = []
  for (const ref of records) {
    let host: string
    try {
      const url = new URL(ref.url)
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        !/^([a-z\d-]{1,45}\.)+[a-z]{2,24}$/i.test(url.hostname)
      )
        continue
      host = url.hostname.replace(/^www\./, '')
    } catch {
      continue
    }
    const topics = [
      /\b(estimate\w*|price|pricing|quote\w*|costs?)\b/i.test(ref.summary) && 'pricing',
      /\b(labels?|accessibility|keyboard|accessible)\b/i.test(ref.summary) && 'accessibility',
      /\b(service area|cities|locality|location)\b/i.test(ref.summary) && 'location',
      /\b(services?|navigation|filters?|compare)\b/i.test(ref.summary) && 'navigation',
      /\b(reviews|badges|testimonial\w*|accreditation|testimony|trust)\b/i.test(ref.summary) && 'trust',
      /\b(photography|images?|illustration\w*|photographs?)\b/i.test(ref.summary) && 'photography',
    ].filter(Boolean)
    if (topics.length) cues.push({ url: 'https://' + host, summary: topics.join(' ') })
  }
  return cues
}
export function referenceLessons(brief: SiteBrief) {
  const lessons = new Set<string>()
  const topics: Record<string, string> = {
    pricing: 'Separate a request for pricing from any promise of price or availability.',
    accessibility: 'Keep visible field labels tied to each control and verify keyboard access.',
    location: brief.market
      ? 'Show the confirmed market near the opening.'
      : 'Wait for the owner to confirm coverage before naming a market.',
    navigation:
      brief.services.length > 1
        ? 'Let visitors choose the service before describing the job.'
        : 'Explain the process instead of presenting a one-item menu.',
    trust: 'Withhold reviews and badges until evidence and publication rights are confirmed.',
    photography: 'Use a drawn illustration until rights-cleared photographs are supplied.',
  }
  for (const ref of referenceCues(brief.references ?? [])) {
    const findings = ref.summary.split(' ').map((k) => topics[k])
    if (findings.length) lessons.add(new URL(ref.url).hostname + ' — ' + findings.slice(0, 2).join(' '))
  }
  return [...lessons].slice(0, 4)
}
