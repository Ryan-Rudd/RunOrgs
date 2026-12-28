// Offline by default. Inference is opt-in, single-flight and restricted to the QA host.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildSync } from 'esbuild'
import { heldOut, prior, repeated } from './runorgs-bench-cases.mjs'
const runId = process.env.RUNORGS_BENCH_ID || ''
assert.match(runId, /^[a-zA-Z0-9_-]{0,48}$/)
export const root = join('qa/runorgs-bench', runId)
export const model = 'qwen3:4b-instruct'
export const digest = '0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0'
const host = 'http://127.0.0.1:18756/api/'
export const arms = 'ABCDEFGH'
const sha = (s) => createHash('sha256').update(s).digest('hex')
export const hash = (value) => sha(JSON.stringify(value))
export const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
export const save = (path, data) => writeFileSync(path, data, { flag: 'wx', mode: 0o600 })
export const file = (id, arm, seed) => join(root, id + '-' + arm + '-' + seed + '.json')
const rules =
  'Use only supplied material. No tools or authority to send, spend or take external actions. Return only the exact artifact when requested. Otherwise answer in under 45 words.'
const generic =
  'Examine the objective and constraints carefully. Give a specific, practical result tailored to the audience. Check all details and calculations. Distinguish facts from assumptions, address uncertainty, and suggest the most useful next step if appropriate. Respect the requested format.'
const deadlineMs = 120000
export function schedule(requested, all = false) {
  assert.match(requested, /^[A-H]+$/)
  assert.equal(new Set(requested).size, requested.length)
  const work = []
  for (const [index, trial] of [
    ...heldOut,
    ...heldOut.filter((t) => repeated.has(t.id)),
    ...(all ? prior : []),
  ].entries()) {
    const seed = index >= heldOut.length && index < heldOut.length + repeated.size ? 741 : 42
    const shift = index % requested.length
    const order = [...(requested.slice(shift) + requested.slice(0, shift))]
    if (index % 2 && requested.length > 2) order.reverse()
    for (const arm of order) work.push({ trial, seed, arm })
  }
  return work
}
export async function loadModules(requested, freeze = false) {
  const sources = [
    "export {instructions} from './electron/runtime/actions'",
    "export {contextFor} from './electron/runtime/knowledge'",
    "export {grantPayload} from './src/resources/knowledgeGrant'",
    "export {interpret} from './electron/intelligence/intent'",
    "export {selectPrinciples} from './electron/intelligence/library'",
  ]
  if (requested.includes('E'))
    sources.push("export {retrieveExperience} from './electron/intelligence/experience'")
  if (/[GH]/.test(requested)) sources.push("export {compileAssignment} from './electron/intelligence'")
  if (requested.includes('H'))
    sources.push("export {optimizationCandidate} from './electron/intelligence/optimization/strategy'")
  const build = buildSync({
    stdin: { contents: sources.join('\n'), resolveDir: process.cwd(), loader: 'ts' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    write: false,
    metafile: true,
  })
  const evaluationInputs = Object.keys(build.metafile.inputs).filter((name) =>
    /^(?:eval\/benchmarks\/|scripts\/[^/]*bench|electron\/intelligence\/quality\/(?:pairs|holdout|benchmark)\.)/.test(
      name,
    ),
  )
  assert.deepEqual(evaluationInputs, [], 'Evaluation fixtures must stay outside the generation bundle')
  const output = build.outputFiles[0].contents
  const bundle = sha(output)
  if (freeze) {
    const path = join(root, bundle + '.mjs')
    if (!existsSync(path)) {
      save(path, output)
      const files = Object.keys(build.metafile.inputs).filter((p) => /^(electron|src)\//.test(p))
      save(
        path + '.json',
        JSON.stringify(Object.fromEntries(files.map((p) => [p, sha(readFileSync(p))])), null, 2),
      )
    }
    console.log('Frozen', bundle)
  }
  const api = await import('data:text/javascript;base64,' + Buffer.from(output).toString('base64'))
  return { api, bundle }
}
function knowledge(api, org, employee, text, context) {
  if (!context) return ''
  const note = {
    id: 'office',
    at: 1,
    name: text.slice(0, 64),
    text: context,
    data: {
      source: 'Workspace',
      author: 'owner',
      hermesScope: 'Selected employees',
      hermesAudience: [employee.id],
    },
  }
  note.data.hermesShare = sha(api.grantPayload(org.id, note))
  const result = api.contextFor({ ...org, knowledge: [note] }, employee, text)
  if (!result.references.length) return ''
  const excerpt = JSON.parse(result.context.split('\n')[2])[0].excerpt
  // Some excerpts start at the first matching passage. Keep the same source
  // text in every arm, including its omitted prefix, without double counting.
  if (!context.endsWith(excerpt)) return ''
  return (
    (excerpt === context ? '' : '\nSupplied evidence (preceding passage):\n' + context.slice(0, -excerpt.length)) +
    result.context
  )
}
export async function prepare({ api, bundle, matchBudget = false }, { arm, trial, seed }) {
  const { id, text, context = '', role = 'Chief Executive Officer', limit, split } = trial
  const responsibilities = 'Advise the owner and produce concise, directly usable work.'
  const employee = {
    id: 'lead',
    name: 'Casey',
    role,
    profile: { responsibilities },
    permissions: { delegate: false, communication: false, files: false, browse: false },
  }
  const org = {
    id: 'bench',
    name: 'Pilot Office',
    employees: [employee],
    settings: { execution: 'hermes' },
    objective: 'Help the owner make practical decisions within the available evidence and authority.',
  }
  const options = { temperature: 0.2, seed, num_predict: limit }
  const identity = api.instructions(org, employee, { id: 'work', text })
  const fingerprint = hash({ text, context, rules, identity, options, digest, deadlineMs })
  const start = performance.now()
  const approved = 'FGH'.includes(arm) ? knowledge(api, org, employee, text, context) : ''
  if ('FGH'.includes(arm) && split === 'sealed') assert.ok(approved, 'Missing knowledge ' + id)
  const evidence = approved || (context ? '\nSupplied evidence:\n' + context : '')
  const config = {
    text,
    role,
    responsibilities,
    objective: org.objective,
    context: approved || context,
    tools: [],
    model,
    provider: 'Ollama',
  }
  let plan
  let supplement = ''
  if (arm === 'C') supplement = generic
  if (arm === 'D' || arm === 'E') {
    const { domain, depth, risk } = api.interpret(config)
    const selection = { ...config, domain, depth, risk, limit: [0, 0, 1, 3, 4][depth] }
    if (arm === 'D') {
      const principles = api.selectPrinciples(selection).filter((p) => ['primary', 'supporting'].includes(p.kind))
      plan = { domain, depth, principles }
      supplement = principles
        .map((p) => [p.name, ...p.procedure.slice(0, 2), ...p.checks.slice(0, 1)].join(' '))
        .join('\n')
    } else {
      const experience = api.retrieveExperience(selection)
      plan = { domain, depth, experience }
      if (experience.length)
        supplement =
          'Use these examples only as inspiration, never as case evidence or probability estimates.\n' +
          experience.map((p) => [p.title, p.lesson, p.limitation].join(' ')).join('\n')
    }
  }
  if ('GH'.includes(arm)) {
    // Follow-up only. The original arms and common caller instructions stay unchanged.
    const compiled = await api.compileAssignment(
      matchBudget
        ? { ...config, responsibilities: responsibilities + ' Otherwise answer in under 45 words.' }
        : config,
    )
    plan = arm === 'G' ? compiled : api.optimizationCandidate(compiled)
    assert.equal(typeof plan.prompt, 'string')
    supplement = plan.prompt
  }
  const system = [rules, 'BGH'.includes(arm) ? identity : '', supplement].filter(Boolean).join('\n')
  const prompt = text + evidence
  return {
    id,
    arm,
    seed,
    split,
    bundle,
    model,
    digest,
    options,
    fingerprint,
    version: hash({ fingerprint, system, prompt }),
    system,
    prompt,
    knowledge: !!approved,
    plan,
    compileMs: performance.now() - start,
  }
}
async function run(requested, all, live) {
  if (live) mkdirSync(root, { recursive: true, mode: 0o700 })
  const matchBudget = process.argv.includes('--match-budget')
  let modules
  if (matchBudget) {
    assert.ok(
      requested === 'G' && !all && runId,
      'Use a dedicated RUNORGS_BENCH_ID and G only for the budget diagnostic.',
    )
    const snapshot = 'ffa5c35217f956508fc541bfa990615f4ba3e51c6c367497f8ec5233db56878b'
    const path = join('qa/runorgs-bench', snapshot + '.mjs')
    if (process.argv.includes('--frozen')) {
      const data = readFileSync(path)
      assert.equal(sha(data), snapshot)
      modules = {
        bundle: snapshot,
        api: await import('data:text/javascript;base64,' + data.toString('base64')),
        matchBudget,
      }
    } else modules = { ...(await loadModules(requested, live)), matchBudget }
  } else modules = await loadModules(requested, live)
  const records = []
  for (const task of schedule(requested, all)) {
    const record = await prepare(modules, task)
    const { id, arm, seed, fingerprint, version } = record
    for (const other of arms) {
      const path = file(id, other, seed)
      if (!existsSync(path)) continue
      const old = read(path)
      assert.equal(old.fingerprint, fingerprint, 'Changed paired inputs ' + id)
      if (other === arm && live) assert.equal(old.version, version, 'Changed condition ' + id + arm)
    }
    records.push(record)
  }
  console.log(
    'Tasks',
    records.length,
    'approved',
    records.filter((r) => r.knowledge).length,
    'principles',
    records.filter((r) => r.plan?.principles?.length).length,
    'experience',
    records.filter((r) => r.plan?.experience?.length).length,
  )
  if (!live) return
  await runPrepared(records)
}
async function checkLocal() {
  const response = await fetch(host + 'tags', { redirect: 'error', signal: AbortSignal.timeout(10_000) })
  assert(response.ok, 'Cannot inspect local model inventory')
  const installed = (await response.json()).models.find((m) => m.name === model)
  assert(
    installed && !installed.remote_host && !installed.remote_model && installed.size > 0,
    'Local model required',
  )
  assert.equal(installed.digest, digest, 'Missing pinned local model')
}
export async function runPrepared(records) {
  await checkLocal()
  for (const record of records) {
    const { id, arm, seed, options, system, prompt } = record
    assert.match(id, /^[A-Z][0-9]+$/)
    assert.match(arm, /^[A-I]$/)
    assert.ok(Number.isSafeInteger(seed))
    assert.equal(record.version, hash({ fingerprint: record.fingerprint, system, prompt }))
    const path = file(id, arm, seed)
    if (existsSync(path)) {
      const previous = read(path)
      assert.equal(previous.version, record.version, 'Changed request ' + id + arm)
      assert(!previous.error, 'Existing failed request requires a new run ID')
      continue
    }
    const messages = [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ]
    record.started = new Date().toISOString()
    const start = performance.now()
    try {
      const response = await fetch(host + 'chat', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: false, options, messages }),
        signal: AbortSignal.timeout(Math.max(1, Math.floor(deadlineMs - record.compileMs))),
      })
      if (!response.ok) throw Error('HTTP ' + response.status)
      const out = await response.json()
      assert.equal(out.model, model)
      assert.equal(out.done, true)
      assert(!out.message?.tool_calls?.length)
      assert.equal(typeof out.message.content, 'string')
      Object.assign(record, {
        reply: out.message.content,
        stop: out.done_reason,
        input: out.prompt_eval_count,
        output: out.eval_count,
        serverMs: out.total_duration / 1e6,
        promptMs: out.prompt_eval_duration / 1e6,
        generationMs: out.eval_duration / 1e6,
      })
    } catch (e) {
      record.error = e.name + ': ' + e.message
    }
    record.wallMs = performance.now() - start + record.compileMs
    save(path, JSON.stringify(record, null, 2) + '\n')
    console.log(arm, id, seed, record.input, record.output, Math.round(record.wallMs), record.error || record.stop)
    if (record.error) throw Error('Stopping after failed request to preserve first attempts')
  }
  await checkLocal()
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run(process.argv[2] || arms, process.argv.includes('--all'), process.argv.includes('--live')).catch((e) => {
    console.error(e.message.slice(0, 500))
    process.exitCode = 1
  })
