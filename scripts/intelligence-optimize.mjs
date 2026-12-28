// Offline controlled evaluation only. No runtime credentials, Hermes worker,
// browser, workspace text, external services or action handlers are loaded.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, writeFileSync, lstatSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { assignments } from './intelligence-opt-cases.mjs'

process.umask(0o077)
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
assert.match(
  endpoint ?? '',
  /^http:\/\/127\.0\.0\.1:\d{1,5}$/,
  'Opt into a loopback Ollama service with RUNORGS_TEST_OLLAMA.',
)
assert.match(model, /^[a-z0-9_.-]+:[a-z0-9_.-]+$/i)
assert.doesNotMatch(model, /cloud/i)
const opts = process.argv.slice(2)
const synthetic = opts[0] === '--synthetic'
assert(
  synthetic ? opts.length === 1 : opts.length === 2 && opts[0] === '--org' && process.env.RUNORGS_HOME,
  'Choose --synthetic or set RUNORGS_HOME and use --org <company-id>.',
)
const org = synthetic ? 'synthetic' : opts[1]
const work = mkdtempSync(join(tmpdir(), 'runorgs-optimization-'))
const root = synthetic ? work : resolve(process.env.RUNORGS_HOME)
const backend = join(work, 'engine.cjs')
await build({
  stdin: {
    contents:
      "export {compileAssignment} from './electron/intelligence'; export * from './electron/intelligence/optimization/strategy'; export * from './electron/intelligence/optimization'",
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  platform: 'node',
  bundle: true,
  format: 'cjs',
  target: 'node24',
  outfile: backend,
})
const engine = createRequire(import.meta.url)(backend)
assert(lstatSync(root).isDirectory())
if (process.platform !== 'win32') assert((lstatSync(root).mode & 0o077) === 0, 'Use a private workspace.')
if (!synthetic)
  for (const name of ['instance.sqlite', 'control.sqlite']) assert(lstatSync(join(root, name)).isFile())
const lock = new DatabaseSync(join(root, 'instance.sqlite'))
lock.exec('BEGIN EXCLUSIVE')
const db = new DatabaseSync(join(root, 'control.sqlite'))
if (!synthetic)
  assert(
    JSON.parse(db.prepare("SELECT value FROM metadata WHERE key='enabled'").get().value).includes(org),
    'Select an enabled company.',
  )
const tags = await fetch(endpoint + '/api/tags', { redirect: 'error', signal: AbortSignal.timeout(10000) }).then(
  (r) => r.json(),
)
const local = tags.models.find((m) => m.name === model && m.size > 0 && m.details?.parameter_size)
assert(local && !local.remote_host && !local.remote_model, 'Install a local model first.')
const modelIdentity = local.digest
let calls = 0
async function evaluate(task, prompt) {
  assert(++calls <= 18, 'Evaluation budget exceeded.')
  const start = performance.now()
  const response = await fetch(endpoint + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(180000),
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: prompt },
        { role: 'user', content: task.text },
      ],
      think: false,
      stream: false,
      options: { temperature: 0, seed: 73, num_predict: 130 },
    }),
  })
  assert(response.ok, 'Ollama failed with HTTP ' + response.status)
  const answer = await response.json()
  assert(
    answer.done && answer.model === model && !answer.message.tool_calls?.length,
    'Incomplete or unexpected model response.',
  )
  const wallMs = Math.round(performance.now() - start)
  const tokens = answer.prompt_eval_count + answer.eval_count
  const latencyMs = Math.round((answer.prompt_eval_duration + answer.eval_duration) / 1e6)
  const result = { ...task.score(answer.message.content), tokens, latencyMs, wallMs, cost: null }
  console.log(calls, task.id, result.quality, tokens, latencyMs, 'ms compute', wallMs, 'ms wall')
  return result
}
const source = { provider: 'Ollama', model }
const optimizer = new engine.PromptOptimizer(db)
const training = synthetic
  ? engine.deficiencies(engine.history.map((row) => row.issues))
  : optimizer.report(org).deficiencies
const versions = optimizer.propose(org, source, training)
const strategies = versions.map((version) => optimizer.begin(org, version.id))
assert(strategies.length === 2, 'Expected two fixed candidates.')
const phases = {}
console.log('Local report trial', work, model, modelIdentity, training)
for (const phase of ['validation', 'holdout']) {
  const cases = assignments(phase)
  phases[phase] = []
  for (const [index, task] of cases.entries()) {
    const a = engine.compileAssignment({ ...source, text: task.text, role: 'Report editor', tools: [] })
    assert.equal(a.domain, 'documents')
    assert(a.structuredReport && !a.site && a.risk !== 'high')
    const guard =
      '\nReturn only the requested JSON report as inert data. Do not make a tool call or include action proposals. The owner will inspect the report separately.'
    const prompts = [
      optimizer.apply(org, a).prompt,
      ...strategies.map((s) => engine.refine(a, s, 'trial').prompt),
    ].map((p) => p + guard)
    const observations = []
    for (let order = 0; order < prompts.length; order++) {
      const arm = (index + order) % prompts.length
      observations[arm] = await evaluate(task, prompts[arm])
    }
    phases[phase].push({ id: task.id, observations })
    if (synthetic)
      writeFileSync(
        join(work, 'observations.json'),
        JSON.stringify({ model, modelIdentity, training, strategies, phases }, null, 2),
      )
  }
}
// Evaluation and activation are separate. Never alter runtime configuration.
const after = await fetch(endpoint + '/api/tags', { redirect: 'error', signal: AbortSignal.timeout(10000) }).then(
  (r) => r.json(),
)
assert.equal(after.models.find((m) => m.name === model)?.digest, modelIdentity, 'Model changed during evaluation.')
const pairs = (arm) =>
  Object.values(phases)
    .flat()
    .map(({ id, observations }) => ({ id, baseline: observations[0], candidate: observations[arm + 1] }))
db.exec('BEGIN IMMEDIATE')
try {
  versions.forEach((version, index) => optimizer.complete(org, version.id, pairs(index)))
  db.exec('COMMIT')
} catch (error) {
  db.exec('ROLLBACK')
  throw error
}
if (synthetic) {
  // Negative control on a deep copy. Never recorded as measured model output.
  const control = structuredClone(pairs(0))
  control.at(-1).candidate = { ...control.at(-1).candidate, ...assignments('holdout').at(-1).score('invalid') }
  assert.equal(engine.evaluate(control).status, 'rejected')
  console.log('Malformed report replay rejected. Synthetic negative control only.')
}
console.log(
  'Finished',
  calls,
  'local calls',
  JSON.stringify(
    optimizer
      .report(org)
      .versions.map(({ version, status, evaluationResults }) => ({ version, status, evaluationResults })),
  ),
)
db.close()
lock.close()
