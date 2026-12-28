// Opt-in isolated synthetic companies. No provider keys, publishing, or implicit approval.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { sources } from './intelligence-sources.mjs'
const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
assert(checkout && endpoint, 'Set RUNORGS_TEST_HERMES and RUNORGS_TEST_OLLAMA to opt in.')
assert.match(endpoint, /^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/)
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
const commercial = process.argv.includes('--commercial')
const commercialSources = [
  {
    url: 'https://bakerroofing.com/commercial-roofing-company/',
    summary:
      'Baker Roofing separates commercial maintenance requests from estimates and groups services by building use and roof system. Consider asking about the property before asking for contact information.',
  },
  {
    url: 'https://www.centimark.com/',
    summary:
      'CentiMark separates urgent help from project intake and describes disruption to operations. Ask about access constraints and timing. Do not assume an emergency service or other offer.',
  },
  sources.B[2],
]
const qa = resolve('qa/intelligence')
await mkdir(qa, { recursive: true })
const root = await mkdtemp(join(qa, 'proof-'))
console.log('Proof', root)
const outfile = join(root, 'runtime.cjs')
await build({
  stdin: {
    contents: [
      "export { Coordinator } from './electron/runtime/coordinator'",
      "export { BrowserManager } from './electron/runtime/browser'",
      "export { runHermes } from './electron/runtime/hermes'",
      "export { discover } from './electron/runtime/discovery'",
      "export { localDigest } from './electron/runtime/adapters'",
    ].join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  platform: 'node',
  bundle: true,
  format: 'cjs',
  target: 'node24',
  outfile,
})
const { Coordinator, BrowserManager, runHermes, discover, localDigest } = createRequire(import.meta.url)(outfile)
if (commercial)
  assert(
    await localDigest({ provider: 'Ollama', model, endpoint }, new AbortController().signal),
    'Expected local model weights.',
  )
const probe = await discover(root, resolve(checkout))
assert.equal(probe.ready, true, probe.detail)
const route = () => ({ checkout: probe.checkout, model, endpoint, provider: 'Ollama', ready: true })
let calls = []
const runner = async (input) => {
  const start = Date.now()
  const value = await runHermes(input)
  calls.push({
    ms: Date.now() - start,
    usage: value.usage,
    breakdown: value.breakdown,
    system: input.instructions,
    message: input.prompt,
    output: value.text,
  })
  return value
}
const open = () => new Coordinator(root, new BrowserManager(root), runner, route)
let c = open()
const revised = process.argv.includes('--revision')
const tasks = revised
  ? {
      B: 'Build me a professional website for my roofing business.',
      F: 'Change the button from Submit to Get a quote.',
      G: 'I hate how generic these websites look. Stop using giant headings, gradients and unnecessary cards.',
      G2: 'Build a new website for my roofing business.',
      H: 'I want to start supplying replacement components to commercial marine refrigeration companies.',
      A: 'I want to start a business selling AI receptionists to dental offices.',
      C: 'I want to build a marketplace for businesses to purchase AI receptionists.',
      D: 'Should we lower our monthly subscription from $99 to $69?',
      E: "Revenue is growing but we're making less money. Figure out why.",
      I0: 'We have a small budget for our repair shop. Two customers came through mechanic referrals and one through ads last month. How should we test acquisition before committing it?',
      I: 'I think your recommendation is wrong. We should spend the entire budget on advertising.',
      K: 'I want to build software that competes with an established industry platform.',
    }
  : {
      B: 'Build a professional website for my roofing business.',
      F: 'Change the button text from Submit to Get a quote.',
      G: "I don't like how generic these designs are. Stop using so many cards and gradients.",
      G2: 'Build a new website for my roofing business.',
      E: 'Figure out whether we should lower our monthly subscription from $99 to $69.',
      H: "Revenue is growing but we're making less money. Figure out why.",
      H2: 'Analyze the change in revenue and profit. Two monthly periods in dollars. Revenue: 100000, COGS: 60000, variable: 12000, fixed: 13000. Revenue: 120000, COGS: 82000, variable: 18000, fixed: 14000.',
      A: 'I want to start a business selling AI receptionists to dental practices.',
      C: 'I want to create software that helps logistics companies predict shipment delays.',
      D: 'Create a marketplace connecting businesses with independent AI automation consultants.',
      I: "I have an idea for an app that helps parents organize activities for their kids. I don't know anything about software. Make it happen.",
      K: 'I understand your argument for starting with a smaller prototype, but I want to build the complete version.',
      J: 'I want to build a business supplying replacement components to commercial marine refrigeration companies.',
      L: 'Two research sources give conflicting estimates for the 2024 US electric vehicle market size. Can we reconcile them?',
      R: 'Research the current public appointment creation requirements at https://www.opendental.com/site/apiappointments.html and use the actual evidence to identify what a scheduling integration would need. Request that exact page using the research action first. No other source is authorized.',
    }
const thread = randomUUID(),
  orgs = new Map()
if (commercial) {
  tasks.B = 'Build a professional website for my commercial roofing company.'
  tasks.F = 'Change the button text from Submit to Review request.'
}
const options = process.argv.slice(2).filter((x) => x !== '--revision' && x !== '--commercial')
if (commercial && options.length === 0) options.push('B')
if (options.length) for (const key of options) assert(Object.hasOwn(tasks, key), 'Unknown case ' + key)
let siteReady = false
try {
  for (const key of options.length ? options : Object.keys(tasks)) {
    const text = tasks[key]
    if (['F', 'G', 'G2'].includes(key) && !siteReady) {
      console.log('Blocked', key, 'missing verified first site')
      process.exitCode = 1
      continue
    }
    const group = ['B', 'F', 'G', 'G2'].includes(key)
      ? 'B'
      : revised
        ? key === 'I0'
          ? 'I'
          : key
        : key === 'K'
          ? 'I'
          : key
    const site = group === 'B',
      read = revised ? key === 'H' : key === 'R'
    const org = orgs.get(group) ?? {
      id: randomUUID(),
      name: site ? 'Gable & Field' : 'Field Office ' + group,
      timezone: 'UTC',
      autonomy: 'Delegated',
      settings: { execution: 'hermes', intelligenceReview: true, intelligenceRevisions: 1, knowledgeLimit: 3 },
      policies: [],
      objective:
        group === 'I'
          ? revised
            ? 'Acquire customers for the local repair shop within the available budget.'
            : 'Build a family activity organizer for parents.'
          : 'Produce practical work grounded in available evidence.',
      employees: [
        {
          id: 'lead',
          name: 'Riley',
          role: site
            ? 'Designer'
            : read
              ? 'Research Analyst'
              : (revised ? /^[DE]$/ : /^[EH]/).test(group)
                ? 'Chief Financial Officer'
                : 'Chief Executive Officer',
          status: 'Idle',
          schedule: 'Always available',
          profile: {
            responsibilities: read
              ? revised
                ? 'Verify important supplier claims against primary sources before recommending inventory.'
                : 'Propose the exact requested research action, then analyze the authorized page.'
              : site
                ? 'Produce a working local website with accessible inquiry controls.'
                : 'Give a concise actionable response in fewer than 340 words. Do not treat estimates as observed results.',
          },
          permissions: { browse: read, communication: false, delegate: false, files: site },
        },
      ],
    }
    const fresh = !orgs.has(group)
    orgs.set(group, org)
    c.sync([...orgs.values()])
    const ask = (payload) => c.intelligence.request({ organizationId: org.id, ...payload })
    const approve = (record) => ask({ action: 'approve', id: record.id, expectedVersion: record.version })
    if (fresh) {
      const inputs =
        commercial && site
          ? commercialSources
          : revised
            ? ['A', 'B'].includes(group)
              ? sources[group]
              : []
            : (sources[group] ?? [])
      for (const { url, summary } of inputs) {
        // The commercial exercise uses dated research notes. Replaying the
        // proof does not re-fetch those pages or refresh their evidence.
        const verifiedAt = commercial && site ? Date.parse('2026-12-28T06:57:00Z') : Date.now()
        const { record } = ask({
          action: 'save',
          input: {
            scope: 'company',
            title: text.slice(0, 72) + ' · ' + new URL(url).hostname,
            kind: 'observation',
            category: 'industry',
            source: new URL(url).hostname,
            text: summary,
            verifiedAt,
            evidence: { summary, url, strength: 'moderate', retrievedAt: verifiedAt },
          },
        })
        approve(record)
      }
    }
    const id = randomUUID()
    calls = []
    const start = Date.now()
    console.log('Running', key)
    c.enqueue({ orgId: org.id, id, employeeId: 'lead', conversationId: thread, title: text.slice(0, 100), text })
    let job,
      approved = false
    while (Date.now() - start < 480000) {
      c.tick()
      job = c.ledger.job(id, org.id)
      if (job.status === 'waiting') {
        const review = c.ledger
          .snapshot(0, '', [org.id], c.partial)
          .reviews.find((r) => r.taskId === id && r.status === 'Pending')
        assert(review)
        if (site) {
          assert.equal(review.data.kind, 'file')
          assert(review.title.includes('index.html'))
        } else if (read && !approved) {
          assert.equal(review.data.kind, 'research')
          assert.equal(
            review.data.body,
            revised
              ? 'https://www.sabroe.com/services-and-support/parts'
              : 'https://www.opendental.com/site/apiappointments.html',
          )
        } else break
        await c.decision({ orgId: org.id, id: review.id, version: review.data.version, action: 'approve' })
        approved = true
      } else if (['completed', 'failed', 'cancelled'].includes(job.status)) break
      await sleep(250)
    }
    const details = ask({ action: 'inspect', taskId: id })
    const generated = c.intelligence.site(job)
    if (generated && job.artifact) {
      await writeFile(join(root, key + '.html'), generated.text)
      for (const s of generated.screenshots)
        await writeFile(
          join(root, key + '-' + s.name.replace(/[^a-z0-9_.-]/gi, '-')),
          Buffer.from(s.content, 'base64'),
        )
    }
    const learning = ask({ action: 'list' })
      .records.filter((r) => r.originJobId === id)
      .map(({ kind, scope, status }) => ({ kind, scope, status }))
    const report = {
      learning,
      key,
      suite: commercial ? 'commercial-roofing' : revised ? 'judgment-v2' : 'intelligence-v1',
      model,
      revision: probe.revision,
      text,
      ms: Date.now() - start,
      status: job.status,
      needsReview: job.needsReview ?? false,
      readCompleted: Boolean(job.researchRead),
      error: job.error,
      summary: job.summary,
      answer: job.result,
      calls,
      details: details && { ...details, artifacts: details.artifacts?.map(({ name }) => name) },
      site: generated && {
        status: generated.status,
        version: generated.version,
        digest: generated.digest,
        prior: generated.previousDigest,
        preferences: generated.source.brief.preferences,
        ...(commercial && {
          checks: generated.checks,
          limitations: generated.limitations,
          creative: generated.creativeReview,
          assetInstructions: generated.assetPrompts,
          revisions: generated.revisions,
        }),
      },
    }
    await writeFile(join(root, key + '.json'), JSON.stringify(report, null, 2))
    console.log(
      key,
      report.status,
      report.error || '',
      report.ms,
      'ms',
      calls.length,
      'turns',
      report.site?.status || '',
      job.result?.slice(0, 100) ?? job.summary,
    )
    if (job.status !== 'completed') process.exitCode = 1
    if (site && (!generated || generated.status !== 'verified')) process.exitCode = 1
    if (site) siteReady = !!generated && generated.status === 'verified' && job.status === 'completed'
    if (['F', 'G'].includes(key) && calls.length) process.exitCode = 1
    if (key === 'G2' && !report.site?.preferences?.some((p) => p.includes('gradients'))) process.exitCode = 1
    if (read && (!job.researchRead || calls.length < 2)) process.exitCode = 1
    if (key === 'G') {
      const pref = ask({ action: 'list' }).records.find((r) => r.kind === 'preference' && r.originJobId === id)
      if (pref) approve(pref)
      else process.exitCode = 1
      await c.close()
      c = open()
    }
  }
} finally {
  await c.close()
}
