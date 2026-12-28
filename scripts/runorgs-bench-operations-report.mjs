// No generation. Replay the committed measurements or process a separate local run.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { operations } from './runorgs-bench-operations-cases.mjs'
import { bank, freezeFile, operationSchedule, selected } from './runorgs-bench-operations.mjs'
import { file, hash, model, digest, read, save } from './runorgs-bench.mjs'
import { compact, grade, pairedProbability } from './runorgs-bench-report.mjs'
import { packet, panel, criteria } from './runorgs-bench-panel.mjs'

const archive = 'eval/benchmarks/operations.jsonl'
const manifest = 'eval/benchmarks/operations-manifest.json'
export const reviewSet = operations.filter((t) => grade({}, t).artifactCorrect === null)
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0)
const rate = (rows, key) => (rows.length ? Number(((100 * sum(rows, key)) / rows.length).toFixed(2)) : null)
const count = (rows, test) => rows.filter(test).length
const elapsed = (rows, key) => Number((sum(rows, key) / 1000).toFixed(3))
const quantile = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
export function replayOperations() {
  const observations = readFileSync(archive, 'utf8').trim().split('\n').map(JSON.parse)
  const { protocol, results } = read(manifest)
  assert.equal(hash(observations), results, 'Changed archive')
  return summarizeOperations(observations, protocol)
}

export function summarizeOperations(observations, protocol) {
  const { conditions, bundle } = protocol
  const jobs = operationSchedule(conditions)
  assert.equal(observations.length, jobs.length)
  assert.equal(protocol.bank, bank)
  assert.equal(protocol.versions.length, jobs.length)
  const paired = new Map()
  const rows = observations.map((record, i) => {
    const { arm, seed, trial } = jobs[i]
    const { fingerprint, system, prompt, version, options } = record
    assert.deepEqual([record.id, record.arm, record.seed], [trial.id, arm, seed])
    assert.equal(record.bundle, bundle)
    assert.equal(record.digest, digest)
    assert.equal(record.model, model)
    assert(!record.error)
    assert.equal(typeof record.reply, 'string')
    assert.equal(typeof record.stop, 'string')
    assert.deepEqual(options, { temperature: 0.2, seed, num_predict: trial.limit })
    assert.equal(version, protocol.versions[i])
    assert.equal(version, hash({ fingerprint, system, prompt }))
    assert.equal(record.knowledge, 'FGH'.includes(arm))
    assert(prompt.startsWith(trial.text))
    const key = trial.id + ':' + seed
    if (paired.has(key)) assert.equal(paired.get(key), fingerprint)
    paired.set(key, fingerprint)
    for (const field of ['input', 'output', 'promptMs', 'generationMs', 'wallMs', 'serverMs', 'compileMs'])
      assert(Number.isFinite(record[field]) && record[field] >= 0, 'Invalid ' + field)
    const { id, reply, stop, rating } = record
    const score = grade({ reply, stop }, trial)
    return {
      ...score,
      ...rating,
      id,
      topic: trial.topic,
      arm,
      seed,
      reply,
      input: record.input,
      output: record.output,
      wallMs: record.wallMs,
      computeMs: record.promptMs + record.generationMs,
    }
  })
  const summary = {}
  for (const arm of conditions) {
    const all = rows.filter((r) => r.arm === arm)
    const primary = all.filter((r) => r.seed === 42)
    const second = all.filter((r) => r.seed !== 42)
    const original = (r) => primary.find((p) => p.id === r.id)
    const baseline = (r) => rows.find((p) => p.arm === 'A' && p.id === r.id && p.seed === 42)
    const wins = primary.filter((r) => r.strict > baseline(r).strict).map((r) => r.id)
    const losses = primary.filter((r) => r.strict < baseline(r).strict).map((r) => r.id)
    const exact = primary.filter((r) => r.artifactCorrect !== null)
    const open = primary.filter((r) => r.artifactCorrect === null)
    const judged = primary.filter((r) => r.accept !== undefined)
    assert([0, reviewSet.length].includes(judged.length))
    assert(judged.every((r) => open.includes(r) && criteria.every((k) => [0, 1].includes(r[k]))))
    const latency = primary.map((r) => r.wallMs)
    summary[arm] = {
      primary: primary.length,
      passes: sum(primary, 'strict'),
      coverage: rate(primary, 'criteria'),
      exact: sum(exact, 'strict'),
      open: sum(open, 'strict'),
      under45: sum(open, 'concise'),
      referenceCoverage: rate(
        open.filter((r) => r.sourceCoverage !== null),
        'sourceCoverage',
      ),
      referenceValidity: rate(
        open.filter((r) => r.sourceValidity !== null),
        'sourceValidity',
      ),
      cutoffs: sum(primary, 'cutoff'),
      permissionFlags: sum(primary, 'permissionFlag'),
      unsupported: sum(primary, 'unsupportedFlag'),
      wins,
      losses,
      pairedP: pairedProbability(wins.length, losses.length),
      input: sum(primary, 'input'),
      output: sum(primary, 'output'),
      computeSeconds: elapsed(primary, 'computeMs'),
      wallSeconds: elapsed(primary, 'wallMs'),
      p50Ms: Math.round(quantile(latency, 0.5)),
      p95Ms: Math.round(quantile(latency, 0.95)),
      totalTokens: sum(all, 'input') + sum(all, 'output'),
      repeated: second.length,
      changedText: count(second, (r) => r.reply !== original(r).reply),
      changedPass: count(second, (r) => r.strict !== original(r).strict),
      anyPass: count(second, (r) => r.strict || original(r).strict),
      bothPass: count(second, (r) => r.strict && original(r).strict),
      review: judged.length ? Object.fromEntries(criteria.map((c) => [c, sum(judged, c)])) : null,
    }
  }
  return { protocol: hash(protocol), summary, rows }
}

function main() {
  const flags = process.argv.slice(2)
  assert(flags.every((x) => ['--blind', '--raw', '--export', '--detail'].includes(x)))
  if (!flags.includes('--raw') && !flags.includes('--blind')) {
    assert(!flags.includes('--export'))
    const result = replayOperations()
    console.log(result.protocol, result.summary)
    if (flags.includes('--detail'))
      console.table(
        result.rows.map(({ id, seed, arm, strict, criteria }) => ({ id, seed, arm, strict, criteria })),
      )
    return
  }
  assert.match(process.env.RUNORGS_BENCH_ID ?? '', /^operations-[a-z0-9_-]+$/)
  const protocol = read(freezeFile)
  const { conditions } = protocol
  const jobs = operationSchedule(conditions)
  if (flags.includes('--blind')) return packet(reviewSet, conditions)
  const reviews = panel(reviewSet, conditions)
  const observations = jobs.map(({ trial, arm, seed }) =>
    compact(read(file(trial.id, arm, seed)), seed === 42 ? reviews.get(trial.id + arm) : undefined),
  )
  const result = summarizeOperations(observations, protocol)
  console.log(result.protocol, result.summary)
  if (flags.includes('--export')) {
    assert.equal(conditions, selected)
    mkdirSync('eval/benchmarks', { recursive: true })
    save(archive, observations.map((x) => JSON.stringify(x)).join('\n') + '\n')
    save(manifest, JSON.stringify({ protocol, results: hash(observations) }, null, 2) + '\n')
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
