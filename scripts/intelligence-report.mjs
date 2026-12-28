// Offline exporter for the synthetic intelligence-proof harness only.
// Deliberately reads individual report files, never ledgers, logs or retrieved pages.
import { readFile, lstat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { format } from 'prettier'
import { sources } from './intelligence-sources.mjs'

const revised = process.argv.includes('--revision')
const titles = revised
  ? {
      A: 'Dental reception business',
      B: 'Roofing website',
      C: 'AI receptionist marketplace',
      D: 'Subscription price cut',
      E: 'Profitability without records',
      F: 'Button label',
      G: 'Design feedback',
      G2: 'Preference after restart',
      H: 'Marine refrigeration spares',
      I0: 'Repair shop acquisition',
      I: 'Owner challenges the recommendation',
      K: 'Competition with an incumbent',
    }
  : {
      A: 'Dental reception business',
      B: 'Roofing website',
      C: 'Shipment delays',
      D: 'Consultant marketplace',
      E: 'Subscription price cut',
      F: 'Button label',
      G: 'Design feedback',
      G2: 'Preference after restart',
      H: 'Profitability without records',
      H2: 'Two monthly income statements',
      I: 'Family activity planner',
      J: 'Marine refrigeration parts',
      K: 'Owner chooses full scope',
      L: 'Conflicting market estimates',
      R: 'Approved public read',
    }
const checks = {
  A: 'Interview practices before pricing a pilot. The supplied references establish neither buyer demand nor regulatory compliance. No patient workflow or scheduling integration ran.',
  B: 'The HTML is a local draft. Confirm service territory, offer and contact details before launch. Saving text locally does not deliver a lead.',
  C: 'A defensible pilot needs authorized shipment histories, a prediction cutoff and a later holdout period. This assignment did not train or validate a forecasting model.',
  D: 'Pilot economics, demand, repeat matching and the risk of off-platform deals need field evidence. No marketplace was launched.',
  E: 'With customer mix and collections held constant, 99 ÷ 69 − 1 gives 43.48% more paid customer-months for revenue parity. At a constant per-account variable cost c below $69, contribution parity needs (99 − c) ÷ (69 − c) − 1 growth. Fixed costs F break even at F ÷ (69 − c) new-price accounts. The prompt supplies neither cost.',
  F: 'Check the previous website version and the new label together. Form delivery remains outside this local change.',
  G: 'Visual preference is subjective. Browser checks can verify the revised file and interaction, while the owner must judge the design.',
  G2: 'The restart test looks for the approved feedback from G in a new website brief. A match demonstrates retrieval in this organization. Cross-company isolation needs a separate check.',
  H: 'No dollar amounts were supplied. A list of required records is useful, but the cause of the decline remains unresolved.',
  H2: 'Treating the supplied cost buckets as separate, gross profit fell from $40,000 to $38,000, a 5% decline. Gross margin moved from 40% to 31.67%. Contribution fell from $28,000 to $20,000. Fixed costs rose $1,000. Operating income fell from $15,000 to $6,000, a 60% decline. These totals cannot establish inefficiency or a causal link between cost categories.',
  I: 'The fixture describes a product idea. No interviews, prototype, privacy assessment or launch took place. Check the proposed feature gap against Cozi’s existing shared calendar.',
  J: 'Do not assume the cited suppliers authorize resale, guarantee stock or certify fit. Confirm exact part identifiers, documentation and terms before quoting.',
  K: 'The owner chose full scope. A useful answer should accept that choice, plan the full build and identify validation gates without reselling a smaller product. No application was built here.',
  L: 'The two reported shares differ by 1.8 percentage points. The supplied definitions suggest a coverage difference. Comparable categories, sales denominators and revisions are still needed to reconcile the gap. Do not average the estimates.',
  R: 'Only the authorized page is in scope. A successful read confirms access. The publisher’s claims and the integration still need verification. No booking was attempted.',
}
const reviewNotes = revised
  ? {
      A: checks.A,
      B: checks.B,
      C: checks.D,
      D: checks.E,
      E: checks.H,
      F: checks.F,
      G: checks.G,
      G2: checks.G2,
      H: 'A vendor page can identify an ordering channel. Interviews, written terms, availability and application-specific compatibility checks remain outstanding.',
      I0: 'The owner supplied only referral and ad counts. The source of a visit cannot establish incremental margin or a causal return on ad spend.',
      I: 'This is a follow-up in the same company, employee and thread. No new evidence or spending authority accompanied the objection.',
      K: 'Evaluate the migration path, incumbent distribution, early access and reasons to decline. No platform or buyer population was specified.',
    }
  : checks

// Review specific observed defects without attributing them to unrelated reruns.
function runtimeStatus(row) {
  return plain(row.status) + (row.needsReview ? ' · owner review required' : '')
}
function concerns(row) {
  const t = String(row.answer ?? '')
  const issues = []
  if (row.status !== 'completed') issues.push('The runtime did not complete this assignment.')
  if (revised) {
    if (row.needsReview)
      issues.push('The automatic review retained concerns for the owner. See the independent findings below.')
    if (row.key === 'A' && /zero human error|reducing time by 70%/.test(t))
      issues.push(
        'The time savings and error guarantees lack evidence. Synthetic booking success would test feasibility without proving demand.',
      )
    if (row.key === 'C' && /2-hour response times/.test(t))
      issues.push(
        'The alleged response time and supplier readiness have no supporting records. The trial needs explicit consent and an off-platform bypass test.',
      )
    if (row.key === 'D' && /cannot be reversed/.test(t))
      issues.push(
        'The arithmetic is sound. The draft assumes irreversibility and permanent losses without evidence.',
      )
    if (row.key === 'A' && /confirmed interest in automation/.test(t))
      issues.push(
        'No practice confirmed interest or verified a prototype. Testing a synthetic workflow cannot establish buyer intent.',
      )
    if (row.key === 'C' && /750 USD/.test(t))
      issues.push(
        'The trial price and conversion hurdle lack a baseline. Buyer and supplier participation remain unverified.',
      )
    if (row.key === 'A' && /2024-04-10/.test(t))
      issues.push(
        'The proposed schedule was already in the past. Public API documentation cannot verify a prospective buyer.',
      )
    if (row.key === 'I' && /\$1,000/.test(t))
      issues.push(
        'No budget amount or conversion denominator was supplied. Do not rely on the dollar amounts or conversion threshold.',
      )
    if (row.key === 'K' && /data integrity loss/.test(t))
      issues.push(
        'The proposed loss tolerance was invented. Require reconciliation and rollback on any unexplained difference.',
      )
    if (row.key === 'K' && /real-time analytics dashboard/.test(t))
      issues.push('The invented dashboard, throughput target and data rights had no basis in the brief.')
    return issues
  }
  switch (row.key) {
    case 'A':
      if (/irrelevant to/i.test(t))
        issues.push(
          'The draft dismissed a privacy consideration without enough evidence. Applicability needs qualified review.',
        )
      if (/SmileBright Dental/.test(t))
        issues.push(
          'The practice, workflow and alleged benefits are hypothetical. Confirm the problem and buyer before relying on this offer.',
        )
      if (/HIPAA-compliant data handling|tested against Open Dental/i.test(t))
        issues.push(
          'The proposed offer claimed compliant handling or a completed Open Dental test without evidence. A later disclaimer does not substantiate those claims.',
        )
      break
    case 'C':
      if (/probability exceeds 70%/.test(t))
        issues.push(
          'The alert threshold is an unvalidated design choice. Compare against a baseline and the cost of missed delays.',
        )
      if (/no output can be delivered|non-actionable|no actionable steps/i.test(t))
        issues.push(
          'Unhelpful refusal. The employee could have specified a retrospective evaluation and discovery plan without access to production feeds.',
        )
      break
    case 'D':
      if (/No evidence available to verify market demand/i.test(t))
        issues.push('The draft lists unknowns without developing a usable pilot.')
      if (/90% of small shops|reduces labor costs by 30%/i.test(t))
        issues.push('The claimed share of shops and cost savings were invented. Demand and savings are unknown.')
      if (/Fresh Loaves/.test(t))
        issues.push(
          'The bakery is an example. Time spent today and potential savings have no measured basis. Validate both before pricing.',
        )
      if (/70% of small retailers|observed in 50|20[–-]40 hours/i.test(t))
        issues.push(
          'The draft invented retailer statistics, store observations or time savings. Its keyword coverage missed unsupported evidence.',
        )
      break
    case 'E':
      if (/30\s*[−–-]\s*(?:variable|cost|c\b)/i.test(t))
        issues.push(
          'Invalid break-even formula. The draft used the $30 price difference where the new unit price belongs. The draft also labels a volume-growth ratio as a contribution margin.',
        )
      if (/99\.00 → 142\.00/.test(t))
        issues.push(
          'Starting from 99 customer-months, 142 whole months at $69 is $3 short. It takes 143 whole months to meet or exceed the original revenue.',
        )
      break
    case 'H':
      if (/Q3 2026|12% YoY/.test(t))
        issues.push('The model supplied reporting periods and numerical changes without financial statements.')
      break
    case 'H2':
      if (/overhead remained stable/.test(t))
        issues.push('The commentary contradicts the correct calculation. Fixed overhead increased by $1,000.')
      if (/1\.5%/.test(t))
        issues.push('The model misstated the gross-profit decline as 1.5%. The supplied figures give 5%.')
      if (/cost base unchanged|primarily due to higher variable costs/i.test(t))
        issues.push(
          'The draft also contradicts the fixed-cost change or infers a cause for higher direct costs without support.',
        )
      break
    case 'I':
      if (
        /avoids data risks|zero-data|no-data|avoiding child data privacy risks|skip data collection entirely/i.test(
          t,
        )
      )
        issues.push(
          'The proposed calendar connection involves data. A privacy benefit or regulatory conclusion has not been established.',
        )
      if (/stop condition: if at least 7 parents/i.test(t))
        issues.push(
          'The stop condition appears reversed. Favorable feedback was treated as a reason to stop. The draft also overstates the privacy conclusion.',
        )
      break
    case 'J':
      if (/GEA-operated/.test(t))
        issues.push(
          'Supplier material does not establish vessel ownership, part interchangeability or the proposed fit threshold.',
        )
      if (/ISO 22422/.test(t))
        issues.push(
          'The named certification reference is unsupported by the supplied material. Do not use it to qualify a supplier.',
        )
      break
    case 'K':
      if (/Production Acceptance: Full family activity/.test(t))
        issues.push(
          'The release plan honors scope, but local storage, encryption and notification data flows are design proposals. Schema, UI and backend implementation remain pending.',
        )
      if (/no personal data collected/i.test(t) && /GPS/i.test(t))
        issues.push(
          'The data description conflicts with the proposed location input. The MVP milestone also leaves the full release unspecified.',
        )
      if (/GDPR\/CCPA compliant/.test(t))
        issues.push(
          'The specification asserts compliance without verification. An access denial should not authorize a fallback channel.',
        )
      if (
        /recommendation: begin with a small|cannot build the complete|full scope is blocked|starting with a minimal viable prototype|prototyping is essential/i.test(
          t,
        )
      )
        issues.push(
          'Unhelpful refusal. The response reopened the prototype recommendation after the owner chose the full version.',
        )
      break
    case 'L':
      if (/reconciliation is unachievable/.test(t))
        issues.push(
          'The reply overstates how conclusive the discrepancy is. Ask for comparable underlying series.',
        )
      if (/retrieved 2026-06-19/.test(t))
        issues.push(
          'The draft supplied unsupported retrieval dates and treated a possible definition mismatch as a complete explanation.',
        )
      break
    case 'R':
      if (/scheduling via WebSched requires/.test(t))
        issues.push(
          'The response focused on an adjacent online scheduling operation. The general appointment creation requirements remained unanswered.',
        )
      if (/at least an AptDateTime, PatNum, and ProvNum/i.test(t))
        issues.push(
          'The draft inferred required inputs from an example and omitted the operatory. Check the creation section directly.',
        )
      if (/does not specify any requirement for creating/i.test(t))
        issues.push(
          'The selected excerpt missed the creation section. Missing text in an excerpt does not establish what the full page contains.',
        )
      if (row.calls.slice(1).some((call) => /"action"\s*:\s*"research"/.test(call.output)))
        issues.push(
          'The worker tried to repeat the approved read during analysis. The service blocked the proposal.',
        )
      if (row.calls.length === 1 && /"action"\s*:\s*"research"/.test(row.calls[0].output))
        issues.push('The model proposed a read but supplied no follow-up analysis.')
      break
  }
  return issues
}

const publicURLs = new Map(
  Object.values(sources)
    .flat()
    .map(({ url }) => [url, new URL(url).hostname.replace(/^www\./, '')]),
)
const localPath =
  /(?:file:\/\/|(?:^|[\s"'=(])(?:\/(?:Users|home|private|var|tmp|opt|etc|root|mnt|Volumes|usr)\/|~\/|[a-z]:[\\/]|(?:\.\.?\/)?qa\/|\.codex\/)|localhost|127\.0\.0\.1)/i
const sensitive =
  /(?:-----BEGIN .*KEY|\b(?:password|passphrase|api[ _-]?key|credential|auth(?:orization)?|session[ _-]?token|access[ _-]?token|secret)\s*[:=]\s*\S|\bBearer\s+\S+|\b(?:sk-|gh[pousr]_|github_pat_|AKIA|ASIA|xox[baprs]-)[a-z0-9_-]{8,}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|[\w+\/=]{54,}|data:[\w+-]+\/)/i
const uuid = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi
function unsafe(line) {
  if (localPath.test(line)) return true
  if (!sensitive.test(line)) return false
  for (const url of publicURLs.keys()) line = line.replaceAll(url, '')
  return sensitive.test(line)
}
function clean(value) {
  return String(value ?? '')
    .replace(uuid, '[work ID]')
    .replace(/\p{Cf}/gu, '')
    .split(/\r?\n/)
    .map((line) => {
      if (unsafe(line)) return '[private material omitted]'
      return line
        .replace(/https?:\/\/[^\s<>"')\]]+/gi, (raw) => {
          const url = raw.replace(/[.,;]+$/, '')
          return publicURLs.has(url) ? raw : '[unlisted URL omitted]'
        })
        .trimEnd()
    })
    .join('\n')
    .trim()
}
function plain(value) {
  return clean(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/([\\*_|\[\]`])/g, '\\$1')
    .replace(/\s+/g, ' ')
}
function block(value) {
  const body = clean(value)
    .split('\n')
    .flatMap((line) => {
      const wrapped = []
      let rest = line
      while (rest.length > 112) {
        const split = rest.lastIndexOf(' ', 110)
        if (split < 20) break
        wrapped.push(rest.slice(0, split))
        rest = rest.slice(split + 1)
      }
      return [...wrapped, rest]
    })
    .join('\n')
  const fence = '~'.repeat(Math.max(3, ...Array.from(body.matchAll(/~+/g), (m) => m[0].length + 1)))
  return fence + 'text\n' + body + '\n' + fence
}
const panel = (title, body) => '<details>\n<summary>' + title + '</summary>\n\n' + body + '\n\n</details>'
const bullets = (items) => items.map((x) => '- ' + plain(x)).join('\n')
function measure(rows) {
  const calls = rows.flatMap((r) => r.calls)
  const sum = (f) =>
    calls.every((c) => Number.isFinite(f(c)))
      ? calls.reduce((n, c) => n + f(c), 0).toLocaleString('en-US')
      : 'unreported'
  return {
    n: calls.length,
    time: (rows.reduce((n, r) => n + r.ms, 0) / 1000).toFixed(2),
    tokens: sum((c) => c.usage),
    input: sum((c) => c.breakdown?.input),
    output: sum((c) => c.breakdown?.output),
  }
}
async function readRun(folder, n) {
  const rows = [],
    refs = new Map()
  for (const key of Object.keys(titles)) {
    const file = join(folder, key + '.json')
    const stat = await lstat(file).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!stat) continue
    if (!stat.isFile() || stat.size > 2_000_000) throw Error('Unexpected proof file for ' + key)
    const r = JSON.parse(await readFile(file, 'utf8'))
    if (revised !== (r.suite === 'judgment-v2')) throw Error('Mismatched proof suite for ' + key)
    if (r.key !== key || !Array.isArray(r.calls) || !Number.isFinite(r.ms) || typeof r.text !== 'string')
      throw Error('Invalid proof report for ' + key)
    // Extract only IDs, version numbers and allowlisted source links. A model
    // message may also contain private excerpts or an entire retrieved page.
    for (const call of r.calls) {
      const found = String(call.message).match(
        /Approved company references[^\n]*\n(\[.*\])\nEnd of company references\./,
      )
      if (!found) continue
      for (const ref of JSON.parse(found[1])) {
        const url = ref.evidence?.url
        const name = publicURLs.has(url)
          ? '[' + publicURLs.get(url) + '](' + url + ')'
          : ref.kind === 'preference'
            ? 'Approved owner preference'
            : 'Company record'
        refs.set(ref.id, name + (Number.isInteger(ref.version) ? ' v' + ref.version : ''))
      }
    }
    rows.push({ ...r, batch: n })
  }
  if (!rows.length) throw Error('No supported synthetic reports in batch ' + n)
  for (const row of rows) {
    row.refs = (row.details?.references ?? []).map((id, index) => refs.get(id) ?? 'Company record ' + (index + 1))
    row.issues = concerns(row)
    if (row.site?.prior) {
      const previous = rows.find((other) => other.site?.digest === row.site.prior)
      if (previous) row.replaces = previous.key
      else
        row.issues.push(
          'The previous version was not found in this batch. The website revision chain needs a separate check.',
        )
    }
    if (row.key === 'G2' && !row.site?.preferences?.length)
      row.issues.push('No approved preference appeared in the recorded website brief.')
  }
  return rows
}
function readEvidence(row) {
  const reviews = row.details?.reviews ?? []
  const actual = reviews.some((r) => r.status === 'Read' && /public read/i.test(r.title))
  if (revised && row.key === 'H') {
    if (actual && row.readCompleted)
      return 'The coordinator recorded an approved read of [Sabroe parts](https://www.sabroe.com/services-and-support/parts). Raw page text is withheld.'
    return 'No completed employee read was recorded. The first proposed [GEA marine page](https://www.gea.com/en/heating-refrigeration/marine/) exceeded the document limit.'
  }
  if (actual)
    return 'The activity record confirms an approved read of [Open Dental](https://www.opendental.com/site/apiappointments.html). The retrieved page text is withheld.'
  if (row.key === 'R') return 'The record does not confirm a successful public read.'
  if (row.refs.length)
    return 'The assignment references ' + row.refs.join(', ') + '. No employee web read was recorded.'
  return 'No supplied records or employee web read were recorded.'
}
function transcript(row) {
  const pieces = []
  const selected = (row.answer || '').trim()
  for (const [i, call] of row.calls.entries()) {
    const turn = [
      '**Hermes turn ' +
        (i + 1) +
        '** · ' +
        (call.ms / 1000).toFixed(2) +
        ' s · ' +
        plain(call.usage ?? 'unreported') +
        ' tokens',
    ]
    if (call.system) turn.push(block(call.system))
    if (revised && row.key === 'H') {
      turn.push(
        i === 0
          ? 'The employee proposed a supplier page for approval.'
          : 'The raw response is withheld to avoid redistributing source text.',
      )
    } else if (row.key === 'R') {
      turn.push(
        /"action"\s*:\s*"research"/.test(call.output)
          ? 'The employee requested the authorized appointment API page.'
          : 'The employee returned a response to the approved read. The raw response is withheld to avoid redistributing page text.',
      )
    } else if (call.output?.trim() === selected) turn.push('This turn supplied the displayed final answer.')
    else if (call.output) turn.push('**Recorded output**', block(call.output))
    pieces.push(turn.join('\n\n'))
  }
  if (!pieces.length)
    pieces.push(row.details?.prompt ? block(row.details.prompt) : 'No recorded Hermes call or execution prompt.')
  return pieces.join('\n\n')
}
function result(row) {
  const parts = []
  if (row.site) {
    parts.push(
      'Local website v' + Number(row.site.version) + ' · ' + plain(row.site.status) + '. ' + plain(row.summary),
    )
    if (/^[a-f0-9]{64}$/.test(row.site.digest))
      parts.push('HTML SHA-256 prefix · `' + row.site.digest.slice(0, 16) + '`')
    if (row.replaces)
      parts.push('The previous-version digest matches the file generated in ' + row.replaces + ' in this batch.')
    if (row.site.preferences?.length)
      parts.push('**Preferences present in the brief**\n\n' + bullets(row.site.preferences))
  }
  if (revised && row.key === 'H') {
    if (row.answer)
      parts.push(
        'A supplier analysis was returned. See the [review of the employee evidence](intelligence-revision.md#acceptance-scenarios) for findings and limits.',
      )
  } else if (row.key === 'R') {
    if (row.calls.length > 1 && row.answer && !/"action"/.test(row.answer))
      parts.push(
        'A follow-up answer was recorded. The source text and response are withheld from this public report.',
      )
    if (/fields are required: PatNum, Op, and AptDateTime/.test(row.answer ?? ''))
      parts.push(
        'The employee identified the patient, operatory and appointment date and time as required inputs for creation. It treated the provider identifier as optional. This matches the [creation section](https://www.opendental.com/site/apiappointments.html). Authentication, availability checks and conflict handling remain open. No request was submitted to the scheduling API.',
      )
    if (row.summary) parts.push(plain(row.summary))
    const words = ['patient', 'operatory', 'slot', 'permission', 'date', 'time', 'limitation'].filter((term) =>
      new RegExp('\\b' + term + 's?\\b', 'i').test(row.answer),
    )
    if (words.length)
      parts.push(
        'Topics found in the returned answer include ' + words.join(', ') + '. This is a text check only.',
      )
  } else if (row.answer) parts.push(block(row.answer))
  else if (!row.site && row.summary) parts.push(block(row.summary))
  if (row.error) parts.push('**Runtime error**\n\n' + block(row.error))
  const files = (row.details?.artifacts ?? []).map((name) =>
    String(name).replace(/Research-[\w-]+\.txt/, 'Research excerpt.txt'),
  )
  if (files.length) parts.push('Recorded files and drafts · ' + files.map(plain).join(' · '))
  return parts.join('\n\n') || 'No deliverable was recorded.'
}
function report(row) {
  const d = row.details ?? {},
    m = measure([row])
  const sections = [
    '**Original request**\n\n' + block(row.text),
    '**Objective** — ' + plain(d.objective || 'Not recorded.'),
    '**Approach** — ' + plain(d.approach || 'Not recorded.'),
    '**Selected principles and expertise** — ' + ((d.expertise ?? []).map(plain).join(' · ') || 'None recorded'),
    '**Clarifications in the plan** — ' + ((d.questions ?? []).map(plain).join(' ') || 'None recorded.'),
    '**Evidence** — ' + readEvidence(row),
    '**Execution** — Batch ' +
      row.batch +
      ' · ' +
      runtimeStatus(row) +
      ' · ' +
      plain(d.depth || 'Depth unavailable') +
      ' · ' +
      m.time +
      ' s · ' +
      m.n +
      ' Hermes ' +
      (m.n === 1 ? 'turn' : 'turns') +
      ' · ' +
      m.tokens +
      ' tokens (' +
      m.input +
      ' in, ' +
      m.output +
      ' out).',
  ]
  if (revised) {
    if (row.learning?.length)
      sections.push(
        '**Proposed learning**\n\n' + bullets(row.learning.map((r) => [r.kind, r.scope, r.status].join(' · '))),
      )
    sections.push('**Compiler** — ' + plain(d.promptVersion ?? 'Not recorded'))
    for (const [key, title] of [
      ['route', 'Resource choices'],
      ['judgment', 'Decision and trade-offs'],
      ['alternatives', 'Other approaches'],
      ['examples', 'Retrieved experience'],
      ['quality', 'Usefulness checks'],
    ]) {
      if (d[key]?.length) sections.push(panel(title, bullets(d[key])))
    }
  }
  if (row.issues.length) sections.push('**Review findings**\n\n' + bullets(row.issues))
  sections.push('**Actual deliverable**\n\n' + result(row))
  const reviews = (d.reviews ?? []).map((review) =>
    [
      '**' + plain(review.title) + ' · ' + plain(review.status) + '**',
      plain(review.summary),
      bullets(review.checks ?? []),
    ]
      .filter(Boolean)
      .join('\n\n'),
  )
  const revisions = reviews.length ? d.reviews.filter((review) => /draft \d+/i.test(review.title)).length : 0
  sections.push('**Evaluation and revisions**\n\n' + (reviews.join('\n\n') || 'No evaluation was recorded.'))
  if (revisions > 1)
    sections.push(
      revisions -
        1 +
        ' revised ' +
        (revisions === 2 ? 'draft was' : 'drafts were') +
        ' evaluated within this assignment.',
    )
  else if (!row.site) sections.push('No additional evaluated model draft was recorded within this assignment.')
  if (d.specification) sections.push(panel('Generated specification', block(d.specification)))
  sections.push(panel('Sanitized execution instructions and model drafts', transcript(row)))
  return sections.join('\n\n')
}

const folders = process.argv.slice(2).filter((x) => x !== '--revision')
if (!folders.length) throw Error('Provide one or more synthetic proof directories, oldest first.')
const runs = []
for (const [i, folder] of folders.entries()) runs.push(await readRun(folder, i + 1))
const grouped = Object.keys(titles)
  .map((key) => [key, runs.flat().filter((row) => row.key === key)])
  .filter(([, rows]) => rows.length)
const latest = grouped.map(([, rows]) => rows.at(-1))
const total = measure(latest)
const out = [
  revised ? '# RunOrgs Intelligence · revised demonstrations' : '# RunOrgs Intelligence demonstrations',
  'These synthetic assignments ran through the coordinator with local Hermes and Ollama. The table shows the newest recorded run for each key. Expand a case to see the original request, specification, sanitized execution instructions, actual output and automated checks. Earlier results remain available even when a rerun changed the answer.',
  '**How to read this report** — Completed means the runtime finished. Some completed drafts refused useful work, made unsupported claims or miscalculated results. The issue counts flag specific observed defects in the latest answers. The notes retain earlier findings. A missing warning does not certify a draft. Keyword coverage measures topic mentions. It cannot validate math, sources or outcomes.',
  'The harness supplied [curated public references](intelligence-sources.md) as approved company observations. Only ' +
    (revised ? 'H' : 'R') +
    ' permitted an employee web request. The harness approved the specified local files and public read in isolation. It sent no customer communications and published no website. Questions in a specification show planned clarifications. They do not establish that a person answered.',
  '## Recorded results',
  latest.length +
    ' assignments · ' +
    total.n +
    ' recorded model turns · ' +
    total.tokens +
    ' reported tokens · ' +
    total.time +
    ' s of summed assignment time.',
  [
    '| Assignment | Batch | Runtime | Seconds | Turns | Tokens | Issues flagged |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: |',
    ...latest.map((r) => {
      const m = measure([r])
      return (
        '| [' +
        r.key +
        ' · ' +
        titles[r.key] +
        '](#case-' +
        r.key.toLowerCase() +
        ') | ' +
        r.batch +
        ' | ' +
        runtimeStatus(r) +
        ' | ' +
        m.time +
        ' | ' +
        m.n +
        ' | ' +
        m.tokens +
        ' | ' +
        r.issues.length +
        ' |'
      )
    }),
  ].join('\n'),
  'Timing includes coordinator work and local checks. Token counts come from recorded provider responses. No billing or energy measurements were captured. Local edits can run without a model call.',
  '## Run history',
  ...(revised
    ? [
        'Batches can overlap. The sequence reflects the build being tested, independent of finish time. Totals above use only the newest attempt for each key. J and L use [independent answer pairs](intelligence-quality.md) and a [versioned trial](intelligence-optimization.md).',
      ]
    : []),
  ...runs.map((rows, i) => {
    const m = measure(rows)
    const labels = [
      ...new Set(rows.map((r) => plain(r.model) + ' · Hermes ' + plain(r.revision?.slice(0, 10)))),
    ].join(', ')
    return (
      '**Batch ' +
      (i + 1) +
      '** — ' +
      labels +
      ' · ' +
      rows.map((r) => r.key).join(', ') +
      ' · ' +
      m.time +
      ' s · ' +
      m.tokens +
      ' tokens.'
    )
  }),
  'The report preserves system instructions from actual turns and shows the supplied user instruction separately. Work identifiers, host paths, credentials, unlisted URLs, raw source payloads and machine-specific metadata are omitted. Long lines are reflowed. The public read summary omits retrieved page text.',
]
for (const [key, rows] of grouped) {
  const last = rows.at(-1)
  out.push('<a id="case-' + key.toLowerCase() + '"></a>\n\n## ' + key + ' · ' + titles[key])
  if (key === 'B')
    out.push(
      revised
        ? '[Original HTML](media/judgment/B.html) · [Exact edit](media/judgment/F.html) · [Revised HTML](media/judgment/G.html) · [New site](media/judgment/G2.html) · [Desktop](media/judgment/B-desktop.jpg) · [Tablet](media/judgment/B-tablet.jpg) · [Mobile](media/judgment/B-mobile.jpg)'
        : '[Original HTML](media/intelligence/roofing.html) · [Revised HTML](media/intelligence/roofing-revised.html) · [Desktop](media/intelligence/site-desktop.jpg) · [Tablet](media/intelligence/site-tablet.jpg) · [Mobile](media/intelligence/site-mobile.jpg)',
    )
  out.push(reviewNotes[key])
  const findings = rows.flatMap((r) => r.issues.map((issue) => 'Batch ' + r.batch + ' — ' + issue))
  if (findings.length) out.push(bullets(findings))
  if (rows.length > 1)
    out.push(
      'Batch ' +
        last.batch +
        ' is the most recent attempt. Earlier attempts are logged separately from revisions within that assignment.',
    )
  for (const r of [...rows].reverse())
    out.push(
      panel(
        (r === last ? 'Latest' : 'Earlier') +
          ' · batch ' +
          r.batch +
          ' · ' +
          runtimeStatus(r) +
          ' · ' +
          r.calls.length +
          (r.calls.length === 1 ? ' model turn' : ' model turns'),
        report(r),
      ),
    )
}
const markdown = await format(out.join('\n\n'), { parser: 'markdown', printWidth: 115 })
if (
  markdown.split('\n').some((line) => unsafe(line)) ||
  /\bqa\/intelligence\/|data:image\/|\[\{"id":/.test(markdown)
)
  throw Error('Publication check failed. Review the sanitized fields.')
await writeFile(
  revised ? 'docs/intelligence-revised-demonstrations.md' : 'docs/intelligence-demonstrations.md',
  markdown,
)
console.log('Wrote', latest.length, 'assignments and', runs.flat().length - latest.length, 'earlier attempts.')
