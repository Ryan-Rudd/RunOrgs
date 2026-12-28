import { business } from './business'
import { software } from './software'
import { design } from './design'
import { marketing } from './marketing'
import { sales } from './sales'
import { research } from './research'
import { finance } from './finance'
import { operations } from './operations'
import { documents } from './documents'
import { bookSchema, domains, slug, validateRegistry, type Method, type Domain, type Playbook } from './schema'

type Practice = {
  methods: Method[]
  optional: string[]
  principles: string[]
  specialists: string[]
  tools: string[]
  standard: string
  failure: string
  revision: string
  completion: string
  avoid: string
}

const practices: Record<Domain, Practice> = {
  business: {
    methods: business,
    optional: ['Founder experience', 'Existing distribution', 'Capital and runway'],
    principles: ['Opportunity cost', 'Customer jobs', 'Testable assumptions'],
    specialists: ['CEO', 'Research analyst', 'CFO'],
    tools: ['Authorized public reader', 'Decision log', 'Spreadsheet'],
    standard: 'Explain who buys, what changes their behavior and how the next commitment earns its cost.',
    failure: 'When demand is uncertain, isolate the cheapest experiment that could disprove the offer.',
    revision: 'Update the assumption register and resequence dependent work after the experiment.',
    completion: 'Record a decision, accountable next step and explicit stop condition.',
    avoid: 'Treating research, interest or a working product as proof of revenue.',
  },
  software: {
    methods: software,
    optional: ['Service objectives', 'Supported versions', 'Release calendar'],
    principles: ['Reversibility', 'Least privilege', 'Failure containment'],
    specialists: ['Software engineer', 'CTO', 'Quality analyst'],
    tools: ['Authorized repository', 'Test runner', 'Application preview'],
    standard: 'Preserve compatibility, data integrity, access boundaries and maintainability.',
    failure: 'Capture reproducible failures, preserve existing changes and stop unsafe rollout.',
    revision: 'Repair the root cause and rerun affected tests plus the original user path.',
    completion: 'Provide the change, exact checks, environment and remaining risks.',
    avoid: 'Calling unexecuted tests successful or claiming deployment from a local build.',
  },
  design: {
    methods: design,
    optional: ['Approved assets', 'Brand references', 'Production specifications'],
    principles: ['Visual hierarchy', 'Audience fit', 'Accessible communication'],
    specialists: ['Designer', 'Quality analyst'],
    tools: ['Authorized design tools', 'Asset library', 'Rendered preview'],
    standard: 'The intended action and information hierarchy must remain clear at real viewing sizes.',
    failure: 'If assets or permission are missing, identify the gap and withhold release.',
    revision: 'Correct visible defects in the source and compare the new render at the same sizes.',
    completion: 'Supply editable sources, intended exports, rights information and visual review evidence.',
    avoid: 'Copying protected work, inventing proof or approving an unseen render.',
  },
  marketing: {
    methods: marketing,
    optional: ['Prior campaign results', 'Brand tone', 'Channel constraints'],
    principles: ['Positioning', 'Audience segmentation', 'Incremental impact'],
    specialists: ['CMO', 'Designer', 'Research analyst'],
    tools: ['Authorized analytics', 'Content editor', 'Preview'],
    standard: 'Connect a specific audience problem to a supported benefit and measurable action.',
    failure: 'If a claim lacks support, remove it or narrow it to verifiable wording.',
    revision: 'Change one material variable and compare against the same audience and measurement window.',
    completion: 'Provide channel-ready work and a measurement plan. Report actual publication status.',
    avoid: 'Attributing all observed conversions to the campaign or publishing without approval.',
  },
  sales: {
    methods: sales,
    optional: ['Prior correspondence', 'Commercial limits', 'Decision timeline'],
    principles: ['Buyer qualification', 'Mutual commitment', 'Value-based selling'],
    specialists: ['Sales lead', 'Research analyst'],
    tools: ['Approved CRM records', 'Document editor', 'Quote calculator'],
    standard: 'Tie claims, pricing and next steps to verified buyer needs and decision authority.',
    failure: 'Flag missing qualification or terms and prepare a clarification instead of making commitments.',
    revision: 'Update the draft after verifying objections and recheck recipients and terms.',
    completion: 'Deliver reviewable materials, decision status and follow-up ownership.',
    avoid: 'Invented familiarity, unapproved concessions or treating a draft as sent.',
  },
  research: {
    methods: research,
    optional: ['Prior findings', 'Excluded sources', 'Regional definitions'],
    principles: ['Triangulation', 'Falsifiability', 'Base rates'],
    specialists: ['Research analyst', 'Technical writer'],
    tools: ['Authorized public reader', 'Source ledger', 'Spreadsheet'],
    standard: 'Tie each material claim to a dated source, scope, method and confidence limit.',
    failure: 'Record inaccessible sources and conflicting evidence without filling gaps by inference.',
    revision: 'Seek independent primary evidence and rerun disputed comparisons on aligned definitions.',
    completion: 'Provide traceable findings, unresolved disagreements and their decision impact.',
    avoid: 'False precision, unsupported citations and counting repeated claims as independent evidence.',
  },
  finance: {
    methods: finance,
    optional: ['Comparable periods', 'Historical variances', 'Cost allocation rules'],
    principles: ['Contribution margin', 'Sensitivity analysis', 'Cash timing'],
    specialists: ['CFO', 'Operations lead'],
    tools: ['Authorized financial records', 'Spreadsheet', 'Calculator'],
    standard: 'Label units, period, currency and assumptions. Separate observed actuals from scenarios.',
    failure: 'If figures are missing, show the equation and missing inputs rather than fabricated amounts.',
    revision: 'Correct the inputs or formula and recalculate dependent totals and sensitivity cases.',
    completion: 'Deliver reproducible workings, reconciliation, decision thresholds and unresolved inputs.',
    avoid: 'Unsupported point estimates, moving funds or changing prices without authorization.',
  },
  operations: {
    methods: operations,
    optional: ['Observed cycle times', 'Escalation paths', 'Known exceptions'],
    principles: ['Theory of constraints', 'Queueing', 'Error prevention'],
    specialists: ['Operations lead', 'Quality analyst'],
    tools: ['Process records', 'Checklist', 'Spreadsheet'],
    standard: 'Each handoff needs a trigger, responsible role, expected outcome and safe fallback.',
    failure: 'Contain exceptions, preserve the prior state and identify who can resume work.',
    revision: 'Correct the limiting step and recheck cycle time, quality and downstream effects.',
    completion: 'Provide operator-ready instructions and evidence from a representative walkthrough.',
    avoid: 'Automating an unverified process or bypassing approval controls.',
  },
  documents: {
    methods: documents,
    optional: ['Approved template', 'House style', 'Output format'],
    principles: ['Reader intent', 'Information hierarchy', 'Evidence traceability'],
    specialists: ['Technical writer', 'Quality analyst'],
    tools: ['Document editor', 'Spreadsheet', 'Export viewer'],
    standard: 'Lead with the reader’s decision and keep claims, terminology and visual structure consistent.',
    failure: 'If export fails, preserve the editable source and state which format remains unverified.',
    revision: 'Correct the source, export again and inspect the final artifact in the intended viewer.',
    completion: 'Return the requested file or finished text with supporting references and limitations.',
    avoid: 'Unresolved placeholders, hidden sensitive material or claiming a file exists before saving it.',
  },
}

export function compileMethod(domain: Domain, method: Method): Playbook {
  const [title, aliases, required, research, execute, deliverable, verify] = method
  const practice = practices[domain]
  return bookSchema.parse({
    id: domain + '-' + slug(title),
    title,
    domain,
    applicability: [title.toLowerCase(), ...aliases.split('|')],
    required: [required],
    optional: practice.optional,
    research: [research],
    principles: practice.principles,
    tools: practice.tools,
    specialists: practice.specialists,
    steps: [
      'Confirm ' + required + ' from authorized records.',
      execute,
      'Produce the requested work in the available authorized tools. Inspect it before delivery.',
    ],
    deliverables: [deliverable],
    checks: [verify],
    standards: [practice.standard],
    failure: [practice.failure],
    revision: [practice.revision],
    completion: [practice.completion],
    avoid: [practice.avoid],
  })
}
export const playbooks = validateRegistry(
  domains.flatMap((d) => practices[d].methods.map((m) => compileMethod(d, m))),
)
