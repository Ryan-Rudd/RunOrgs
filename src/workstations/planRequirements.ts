import { z } from 'zod'
import type {
  CatalogEntry,
  DesiredWorkstation,
  Requirements,
  WorkstationContext,
  WorkstationEmployee,
} from './planTypes'

const strings = z.array(z.string().min(1).max(128)).max(256)
export const requirementsSchema = z.strictObject({
  requiredCapabilities: strings,
  optionalCapabilities: strings,
  requiredApps: strings,
  preferredApps: strings,
  formats: strings,
  operatingSystems: strings,
  osVersions: strings,
  architectures: z.array(z.enum(['amd64', 'arm64'])),
  desktop: z.enum(['required', 'headless', 'either']),
  browser: z.boolean(),
  browserAutomation: z.boolean(),
  concurrency: z.int().min(1).max(1000),
  intensity: z.enum(['light', 'regular', 'heavy']),
  storageGiB: z.int().min(0),
  network: strings,
  accounts: strings,
  integrations: strings,
  hardware: strings,
  confidence: z.number().min(0).max(1),
  missing: strings,
  evidence: z.array(
    z.strictObject({
      key: z.string(),
      strength: z.enum(['required', 'preferred']),
      source: z.string(),
      reason: z.string(),
    }),
  ),
})

const unique = (values: string[]) => [...new Set(values)]
const suggestions = /^\s*workstation suggestion:\s*(.*)$/i
function briefText(value: string) {
  return value
    .split(/\r?\n/)
    .filter((line) => !suggestions.test(line))
    .join(' ')
    .slice(0, 16000)
}
export function profileSuggestion(employee: WorkstationEmployee) {
  const profile = employee.profile
  const hints = [profile?.workstationSuggestion]
  for (const field of [profile?.responsibilities, profile?.purpose, profile?.instructions]) {
    if (typeof field === 'string')
      for (const line of field.slice(0, 16000).split(/\r?\n/)) {
        const match = suggestions.exec(line)
        if (match) hints.push(match[1])
      }
  }
  const explicit = hints.filter((h) => h !== undefined)
  if (!explicit.length) return
  const [value] = explicit
  if (explicit.length !== 1 || typeof value !== 'string' || value.length > 1024) return null
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}

// Names are application requirements only when a task actually calls for the
// tool. An employee's title, company stack or general skill list never does so.
const names: [RegExp, string][] = [
  [/\b(?:firefox|mozilla firefox)\b/i, 'browser'],
  [/\blibreoffice writer\b/i, 'writer'],
  [/\blibreoffice calc\b/i, 'calc'],
  [/\blibreoffice impress\b/i, 'impress'],
  [/\bnode(?:\.js|js)(?:\s*\d+)?\b/i, 'node'],
  [/\bnpm\b/i, 'npm'],
  [/\bgit\b/i, 'git'],
  [/\btypescript\b/i, 'typescript'],
  [/\bpython(?:3)?\b/i, 'python'],
  [/\b(?:venv|virtualenv)\b/i, 'venv'],
  [/\b(?:psql|postgres(?:ql)?(?: client)?)\b/i, 'postgres'],
  [/\bsqlite3?\b/i, 'sqlite'],
  [/\bpandas\b/i, 'pandas'],
  [/\bnumpy\b/i, 'numpy'],
  [/\bmatplotlib\b/i, 'plot'],
  [/\binkscape\b/i, 'vector'],
  [/\bffmpeg\b/i, 'media'],
  [/\bplaywright\b/i, 'playwright'],
  [/\bchromium\b/i, 'chromium'],
  [/\bgoogle chrome\b/i, 'chrome'],
  [/\b(?:excel vba|vba|excel macros?|macro-enabled excel|xlsm)\b/i, 'excel-vba'],
  [/\b(?:adobe )?photoshop\b/i, 'photoshop'],
  [
    /\b(?:autocad|solidworks|quickbooks desktop|xcode|final cut pro|power bi desktop|jupyter|docker desktop)\b/i,
    'unsupported',
  ],
]
const capabilityRules: [RegExp, string[], string][] = [
  [
    /\b(?:research|websites?|browser|browsing|social media|online|web pages?|leads?|web forms?|web searches?|surf the web)\b/i,
    ['browser'],
    'Web work',
  ],
  [
    /\b(?:proposals?|reports?|documents?|writing|write|letters?|word processing|docx|odt|briefings?)\b/i,
    ['writer'],
    'Written deliverables',
  ],
  [/\b(?:spreadsheets?|workbooks?|forecasts?|excel|xlsx|ods|financial model\w*)\b/i, ['calc'], 'Spreadsheet work'],
  [/\b(?:presentations?|slides?|decks?|pptx|odp)\b/i, ['impress'], 'Presentation work'],
  [/\bpdfs?\b/i, ['pdf'], 'PDF review'],
  [
    /\b(?:social media|marketing campaigns?|creatives?|resize images?|image editing)\b/i,
    ['image-tools', 'browser'],
    'Visual content',
  ],
  [/\b(?:video editing|transcod\w+|video conversion|audio conversion)\b/i, ['media'], 'Media conversion'],
  [/\b(?:vector graphics?|svg editing|illustrations?)\b/i, ['vector'], 'Vector editing'],
  [
    /\b(?:typescript|javascript|node(?:js|\.js)|frontend|front-end|react(?:\.js)?|web development)\b/i,
    ['git', 'node', 'npm', 'editor'],
    'Web development',
  ],
  [/\b(?:websites?|frontend|front-end|ui tests?)\b/i, ['browser'], 'Browser checks'],
  [/\b(?:python|data scien\w+)\b/i, ['python', 'venv'], 'Python environments'],
  [
    /\b(?:compile|compilation|makefiles?|c\+\+|compiler|build software|build tools)/i,
    ['build', 'git'],
    'Compiling software',
  ],
  [
    /\b(?:data analysis|machine learning|data scien\w+|data visuali[zs]ation|numerical analysis)\b/i,
    ['python', 'pandas', 'numpy', 'plot'],
    'Numerical analysis',
  ],
  [
    /\b(?:structured data|file processing|batch processing|background scripts?|csv|jsonl?|data transformations?|api workflows?)\b/i,
    ['structured-data', 'python'],
    'Structured file processing',
  ],
]
const knownName = (value: string, catalog: readonly CatalogEntry[]) => {
  const exact = catalog.find((a) => a.id === value.toLowerCase() || a.name.toLowerCase() === value.toLowerCase())
  if (exact) return exact.id
  const alias = names.find(([r]) => r.exec(value)?.[0]?.toLowerCase() === value.toLowerCase())?.[1]
  return alias && alias !== 'unsupported' ? alias : value
}
const fieldList = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.filter((s): s is string => typeof s === 'string')
    : typeof v === 'string'
      ? v.split(/[,\n]/)
      : []
const safeLabel = z
  .string()
  .trim()
  .regex(/^[\p{L}\p{N}. +()#_-]{1,64}$/u)
  .refine((s) => !/(?:password|secret|api key|bearer |sk-|[a-z0-9]{32})/i.test(s))
const soft =
  /\b(?:optional|if available|if possible|prefer(?:red|ably)?|nice to have|familiar with|experience with|consider|might use)\b/i
const negative =
  /\b(?:without|no|does not (?:need|use|require)|do not (?:need|use|require)|never (?:use|install)|avoid|exclude|unnecessary|skip)\b/i
const formatCodes =
  /\b(?:docx?|pptx?|xlsx?|xlsm|ods|odt|odp|csv|tsv|jsonl?|pdf|svg|png|jpe?g|zip|html|xml|txt)\b/gi

export function extractRequirements(
  employee: WorkstationEmployee,
  desired: DesiredWorkstation,
  catalog: readonly CatalogEntry[],
  context: WorkstationContext = {},
): Requirements {
  const p = employee.profile ?? {}
  const fields = [
    ['responsibilities', p.responsibilities],
    ['instructions', p.instructions],
    ['description', p.description ?? p.jobDescription],
    ['purpose', p.purpose],
    ['success', p.success],
    ['projects', context.projects ?? p.projects],
    ['deliverables', context.deliverables ?? p.deliverables],
    ['recurring', context.recurring ?? p.recurring],
    ['formats', context.formats ?? p.fileFormats],
  ] as const
  const parts = fields.map(
    ([key, v]) => [key, briefText(Array.isArray(v) ? v.join('. ') : typeof v === 'string' ? v : '')] as const,
  )
  const statements = parts.flatMap(([source, v]) =>
    v
      .split(
        /[;!?]|\.\s+|,\s*(?=but|without|no |optional|prefer)|\s+(?=without |but |and (?:needs?|requires?|must|prefer))/i,
      )
      .map((text) => ({ source, text })),
  )
  const duties = statements.filter(({ text }) => !negative.test(text))
  const text = duties.map((s) => s.text).join(' ')
  const mandatoryText = duties
    .filter((s) => !soft.test(s.text))
    .map((s) => s.text)
    .join(' ')
  const full = parts.map(([, v]) => v).join(' ')
  const evidence: Requirements['evidence'] = []
  const requirements = new Set<string>()
  const preferences = new Set<string>()
  const record = (key: string, required: boolean, source: string, reason: string) => {
    if (
      !evidence.some(
        (e) => e.key === key && e.strength === (required ? 'required' : 'preferred') && e.reason === reason,
      )
    )
      evidence.push({ key, source, strength: required ? 'required' : 'preferred', reason })
  }
  const app = (id: string, required: boolean, source: string, reason: string) => {
    if (!id) return
    if (required) requirements.add(id)
    else preferences.add(id)
    record(id, required, source, reason)
  }
  for (const id of desired.apps ?? []) app(id, true, 'settings', 'Selected application')
  for (const id of desired.bundles ?? []) record(id, true, 'settings', 'Selected bundle')
  for (const v of [...fieldList(p.requiredSoftware), ...fieldList(context.software)]) {
    const value = v.trim()
    if (value) app(knownName(safeLabel.parse(value), catalog), true, 'software', 'Required software')
  }
  for (const { source, text: t } of duties) {
    for (const [matcher, id] of names) {
      const match = matcher.exec(t)
      if (!match) continue
      const required =
        !soft.test(t) && !/\b(?:write|review|report|research|document|compare)\b.*\b(?:about|on|for)\b/i.test(t)
      app(
        id === 'unsupported' ? match[0] : id,
        required,
        source,
        required ? 'Named software' : 'Optional software',
      )
    }
    if (
      /\b(?:requires?|needs?|must (?:use|run|open)) (?:an? |the )?(?:desktop )?browser\b/i.test(t) &&
      !soft.test(t)
    )
      app('browser', true, source, 'Interactive browsing required')
    // Explicit software field in an owner-authored brief. An unrecognized
    // product is a blocker rather than a reason to install an arbitrary package.
    const named = /\b(?:required software|application required|must install)\s*:?\s+([\w.+ -]{1,64})\.?$/i.exec(t)
    if (named && !soft.test(t))
      app(
        knownName(safeLabel.parse(named[1].trim().replace(/\.$/, '')), catalog),
        true,
        source,
        'Required software',
      )
    if (
      /\b(?:must (?:run|use)|requires?|needs?) (?:the )?(?:installed |desktop |licensed )?(?:microsoft )?excel\b|\bmicrosoft excel\b/i.test(
        t,
      ) &&
      !soft.test(t)
    )
      app('microsoft-excel', true, source, 'Microsoft Excel specifically requested')
    for (const [matcher, ids, reason] of capabilityRules)
      if (matcher.test(t)) for (const id of ids) app(id, false, source, reason)
  }
  const skills = fieldList(p.skills)
    .concat(context.stack ?? [])
    .join(' ')
  for (const [matcher, id] of names)
    if (matcher.test(skills) && id !== 'unsupported' && catalog.some((a) => a.id === id))
      app(id, false, 'skills', 'Familiar software')
  // Weak contextual hints break ties only when the brief is silent.
  if (!requirements.size && !preferences.size) {
    const hint = [employee.role, employee.department, context.industry, context.objective].join(' ')
    if (/sales|finance|accounts|operations|analyst/i.test(hint))
      app('calc', false, 'role', 'Possible spreadsheet use')
    if (/research|marketing|support/i.test(hint)) app('browser', false, 'role', 'Possible web work')
    if (/writer|assistant|manager/i.test(hint)) app('writer', false, 'role', 'Possible document work')
  }
  const operatingSystems: string[] = []
  const osVersions: string[] = []
  const architectures: Requirements['architectures'] = []
  const hardware: string[] = []
  for (const { source, text: t } of duties) {
    if (soft.test(t)) continue
    for (const [matcher, os] of [
      [/\bwindows(?:-only| desktop| 1[01])?\b/i, 'windows'],
      [/\b(?:macos|mac[- ]only|os x)\b/i, 'macos'],
      [/\bubuntu\b/i, 'ubuntu'],
      [/\balpine(?: linux)?\b/i, 'alpine'],
      [/\bdebian\b/i, 'debian'],
    ] as const) {
      if (
        matcher.test(t) &&
        !/\b(?:write|review|report|research|document|compare)\b.*\b(?:about|on|for)\b/i.test(t)
      ) {
        operatingSystems.push(os)
        record(os, true, source, 'Named operating system')
        const version = /\b(debian|ubuntu|alpine)(?: linux)?\s+(\d{1,2}(?:\.\d{1,2})?)\b/i.exec(t)
        if (version?.[1].toLowerCase() === os) {
          osVersions.push(version[2])
          record(os + ' ' + version[2], true, source, 'Operating system version')
        }
      }
    }
    for (const [matcher, arch] of [
      [/\b(?:x86[-_]64|amd64)\b/i, 'amd64'],
      [/\b(?:arm64|aarch64)\b/i, 'arm64'],
    ] as const) {
      if (matcher.test(t)) {
        architectures.push(arch)
        record(arch, true, source, 'CPU architecture')
      }
    }
    for (const [matcher, hardwareId] of [
      [/\b(?:gpu|cuda|nvidia)\b/i, 'GPU'],
      [/\b(?:dedicated hardware|physical usb|bare metal)\b/i, 'Dedicated hardware'],
      [/\b(?:remote workstation|remote computer|remote windows|remote vm)\b/i, 'Remote computer'],
    ] as const) {
      if (matcher.test(t)) {
        hardware.push(hardwareId)
        record(hardwareId, true, source, 'Hardware or provider dependency')
      }
    }
  }
  const requiredCapabilities: string[] = []
  const requireCapability = (key: string, reason: string) => {
    requiredCapabilities.push(key)
    record(key, true, 'brief', reason)
  }
  const browserAutomation =
    /\b(?:browser automation|automated browser tests?|automate (?:the |a )?browser|playwright|selenium|puppeteer)\b/i.test(
      mandatoryText,
    )
  if (browserAutomation) requireCapability('browser-automation', 'Browser automation')
  if (/\bglibc\b/i.test(mandatoryText)) requireCapability('glibc', 'Requires a glibc-based system')
  const headless =
    /\b(?:headless(?: only)?|without (?:a )?(?:desktop|gui|graphical\b)|no (?:desktop|gui|graphical\b)|command.line only)\b/i.test(
      full,
    )
  const graphical =
    /\b(?:graphical desktop|interactive desktop|(?:requires?|needs?) (?:a )?(?:browser|desktop|gui)|must (?:use|run) (?:a )?(?:browser|desktop|gui))\b/i.test(
      mandatoryText,
    )
  if (headless || desired.desktop === 'none') requireCapability('headless', 'Headless execution requested')
  if (graphical || desired.desktop === 'xfce') requireCapability('desktop', 'Graphical operation requested')
  if (context.websites?.length || fieldList(p.requiredWebsites).length)
    app('browser', false, 'websites', 'Website access')
  const network: string[] = []
  const accounts: string[] = []
  const integrations = unique(
    [...(context.integrations ?? []), ...fieldList(p.requiredIntegrations)].map((v) => safeLabel.parse(v)),
  )
  for (const [matcher, name] of [
    [/\b(?:social media|social accounts?)\b/i, 'Social media'],
    [/\b(?:email|inbox|gmail)\b/i, 'Email'],
    [/\b(?:crm|salesforce|hubspot)\b/i, 'CRM'],
    [/\b(?:github|gitlab)\b/i, 'Source repository'],
    [/\b(?:quickbooks|xero)\b/i, 'Accounting'],
  ] as const) {
    if (matcher.test(text)) {
      accounts.push(name)
      record(name, false, 'brief', 'Possible account connection')
    }
  }
  if (
    context.websites?.length ||
    fieldList(p.requiredWebsites).length ||
    accounts.length ||
    /\b(?:web research|online|public web|browsing|websites?|api requests?|https?)\b/i.test(text)
  ) {
    network.push('Public HTTPS')
    record('https', false, 'brief', 'May need approved websites')
  }
  const heavy =
    /\b(?:builds?|compil\w+|data analysis|large spreadsheets?|large data\w*|machine learning|data science|video editing|development|intensive|parallel)\b/i.test(
      text,
    )
  const light =
    /\b(?:research|data entry|simple|browsing|lightweight|processing|batch|automation|scripts?|triage|lookups?)\b/i.test(
      text,
    )
  const concurrency =
    context.concurrency ??
    (/\b(?:multitask\w*|concurrent|simultaneous\w*|multiple tabs|parallel)\b/i.test(text) ? 2 : 1)
  const demanding =
    heavy ||
    [...requirements].some((id) =>
      ['node', 'typescript', 'build', 'numpy', 'pandas', 'media', 'plot', 'postgres'].includes(id),
    )
  const multiOffice =
    preferences.has('impress') ||
    preferences.has('calc') ||
    preferences.has('image-tools') ||
    /\b(?:proposals?|social media|multitask\w*)\b/i.test(text)
  const intensity =
    context.complexity ??
    (demanding || concurrency >= 4
      ? 'heavy'
      : !multiOffice && concurrency === 1 && (light || headless || preferences.has('structured-data'))
        ? 'light'
        : 'regular')
  const storageGiB =
    context.storageGiB ?? Number(/\b(\d{1,6})\s*(?:gb|gib)\s+(?:of )?(?:disk|storage)\b/i.exec(text)?.[1] ?? 0)
  if (storageGiB) record('storage', true, 'brief', 'Required disk capacity')
  const missing: string[] = []
  if (!full.trim() || !evidence.some((e) => e.source !== 'role' && e.source !== 'skills'))
    missing.push('Specific tasks and applications')
  if (
    !preferences.size &&
    !requirements.size &&
    !headless &&
    desired.desktop !== 'none' &&
    desired.environment !== 'alpine'
  ) {
    app('writer', false, 'default', 'Everyday documents')
    app('browser', false, 'default', 'Everyday browsing')
  }
  const preferredApps = [...preferences].filter((id) => !requirements.has(id))
  const browser = requirements.has('browser') || preferences.has('browser') || browserAutomation
  const capabilities = (id: string) => catalog.find((a) => a.id === id)?.capabilities ?? []
  const formats = unique([
    ...(text.match(formatCodes) ?? []).map((s) => s.toLowerCase()),
    ...(context.formats ?? []).map((v) => safeLabel.parse(v).toLowerCase()),
  ])
  const required = unique([...requiredCapabilities, ...[...requirements].flatMap(capabilities)])
  return requirementsSchema.parse({
    requiredApps: [...requirements],
    preferredApps,
    requiredCapabilities: required,
    optionalCapabilities: unique(preferredApps.flatMap(capabilities)).filter((c) => !required.includes(c)),
    formats,
    operatingSystems: unique(operatingSystems),
    osVersions: unique(osVersions),
    architectures: unique(architectures),
    desktop:
      graphical || desired.desktop === 'xfce'
        ? 'required'
        : headless || desired.desktop === 'none'
          ? 'headless'
          : 'either',
    browser,
    browserAutomation,
    concurrency,
    intensity,
    storageGiB,
    network,
    accounts,
    integrations: unique(integrations),
    hardware: unique(hardware),
    confidence: missing.length ? 0.35 : requirements.size ? 0.9 : 0.75,
    missing,
    evidence,
  })
}
