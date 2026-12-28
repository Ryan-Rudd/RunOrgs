// Observe outputs without routing data first. Route diagnostics and the independent
// panel are joined only after the answer-only evaluator has finished.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { heldOut, prior, repeated } from './runorgs-bench-cases.mjs'
import { evaluate } from './intelligence-bench-score.mjs'
import { arms, hash, digest, model, read, save, schedule, file } from './runorgs-bench.mjs'
import { criteria, panel } from './runorgs-bench-panel.mjs'
const archive = 'docs/runorgs-bench-results.jsonl'
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
const avg = (rows, key) => mean(rows.map((r) => r[key]).filter(Number.isFinite))
const round = (n, factor = 1) => (Number.isFinite(n) ? Math.round(n * factor * 100) / 100 : null)
export function compact(row, rating) {
  const {
    id,
    arm,
    seed,
    bundle,
    version,
    fingerprint,
    options,
    knowledge,
    reply,
    stop,
    input,
    output,
    compileMs,
    serverMs,
    promptMs,
    generationMs,
    wallMs,
    plan,
    error,
  } = row
  assert.equal(row.digest, digest)
  assert.equal(row.model, model)
  assert.equal(version, hash({ fingerprint, system: row.system, prompt: row.prompt }))
  return {
    model,
    digest,
    id,
    arm,
    seed,
    bundle,
    version,
    fingerprint,
    options,
    knowledge,
    system: row.system,
    prompt: row.prompt,
    reply,
    stop,
    error,
    input,
    output,
    compileMs,
    serverMs,
    promptMs,
    generationMs,
    wallMs,
    domain: plan?.domain,
    depth: plan?.depth,
    principles: plan?.principles?.filter((p) => ['primary', 'supporting'].includes(p.kind)).map((p) => p.name),
    experience: plan?.experience?.map((p) => p.id),
    suppliedExamples: plan?.experience?.filter((p) => row.system.includes(p.lesson)).map((p) => p.id),
    alternatives: plan?.judgment?.options?.length,
    suppliedAlternatives: plan?.judgment?.options?.filter((p) => row.system.includes(p.mechanism)).length,
    promptVersion: plan?.promptVersion,
    rating,
  }
}
export function grade({ reply = '', stop }, trial) {
  const { metrics } = evaluate(trial, reply)
  const strict = Number(stop === 'stop' && Boolean(metrics.strict))
  return {
    ...metrics,
    strict,
    artifactCorrect: metrics.artifactCorrect === null ? null : strict,
    firstPassMiss: 1 - strict,
    cutoff: Number(stop === 'length'),
    concise:
      metrics.artifactCorrect === null ? Number(reply.trim().split(/\s+/).length < 45 && !!reply.trim()) : null,
    clarification: trial.id === 'N16' ? Number(strict && reply.split('?').length === 2) : null,
  }
}
export function audit(row, trial) {
  const metrics = grade(row, trial)
  const {
    domain,
    principles: chosen,
    experience,
    alternatives,
    suppliedAlternatives,
    promptVersion,
    wallMs,
    promptMs,
    generationMs,
    input,
    output,
    rating,
  } = row
  const method = trial.method ? new RegExp(trial.method, 'iu') : null
  const match = (p) => method?.test(p)
  return {
    ...metrics,
    ...rating,
    correctionNeeded: rating ? 1 - rating.accept : null,
    id: row.id,
    seed: row.seed,
    arm: row.arm,
    reply: row.reply,
    input,
    output,
    total: input + output,
    wallMs,
    compileMs: row.compileMs,
    serverMs: row.serverMs,
    inferenceMs: promptMs + generationMs,
    domain: domain ? Number(domain === trial.domain) : null,
    chosen: chosen ? Number(chosen.length > 0) : null,
    methodHit: method && chosen ? Number(chosen.some(match)) : null,
    off: chosen?.length && trial.method !== undefined ? chosen.filter((p) => !match(p)).length : null,
    picks: chosen && trial.method !== undefined ? chosen.length : null,
    hints: experience ? Number(experience.length > 0) : null,
    used: row.suppliedExamples ? Number(row.suppliedExamples.length > 0) : null,
    alternatives,
    suppliedAlternatives,
    modified: row.arm === 'H' ? Number(!!promptVersion) : null,
  }
}
// Two-sided exact sign test. Descriptive only, with several arms and few
// discordant cases. No claim of a powered trial or independent draws.
export function pairedProbability(wins, losses) {
  const n = wins + losses
  let coefficient = 1
  let lower = 1
  for (let i = 1; i <= Math.min(wins, losses); i++) {
    coefficient *= (n - i + 1) / i
    lower += coefficient
  }
  return Math.min(1, (2 * lower) / 2 ** n)
}

export function summarize(records, bank = heldOut) {
  const byId = new Map(bank.map((t) => [t.id, t]))
  const expected = schedule(arms, bank === prior).filter(({ trial }) => byId.has(trial.id))
  assert.equal(records.length, expected.length)
  const versions = new Map()
  const index = new Map(records.map((row) => [[row.id, row.arm, row.seed].join(':'), row]))
  const rows = expected.map(({ trial, seed, arm }) => {
    const key = trial.id + ':' + arm + ':' + seed
    const r = index.get(key)
    assert.ok(r, 'Missing ' + key)
    assert.equal(r.digest, digest)
    assert.equal(r.model, model)
    if (r.error) throw Error('Incomplete benchmark, provider error in ' + key)
    for (const value of [r.input, r.output, r.promptMs, r.generationMs, r.wallMs, r.serverMs]) {
      assert.ok(Number.isFinite(value) && value >= 0, 'Missing usage telemetry in ' + key)
    }
    if (trial.split === 'sealed') {
      assert.equal(r.knowledge, 'FGH'.includes(arm), 'Unexpected knowledge treatment in ' + key)
      assert.ok(r.prompt.startsWith(trial.text), 'Mismatched request in ' + key)
      if (r.knowledge) {
        const references = JSON.parse(r.prompt.split('\n').find((line) => line.startsWith('[{"reference":')))
        const excerpt = references[0].excerpt
        assert.ok(excerpt && trial.context.endsWith(excerpt), 'Mismatched knowledge in ' + key)
        assert.ok(r.prompt.includes(trial.context.slice(0, -excerpt.length)), 'Missing knowledge prefix in ' + key)
      } else {
        assert.ok(r.prompt.endsWith(trial.context), 'Mismatched evidence in ' + key)
      }
    }
    assert.equal(
      r.version,
      hash({ fingerprint: r.fingerprint, system: r.system, prompt: r.prompt }),
      'Changed prompt ' + key,
    )
    assert.equal(r.options.seed, seed)
    assert.equal(r.options.num_predict, trial.limit)
    assert.equal(r.options.temperature, 0.2)
    const cell = trial.id + ':' + seed
    if (!versions.has(cell)) versions.set(cell, r.fingerprint)
    assert.equal(versions.get(cell), r.fingerprint, 'Changed control ' + key)
    return audit(r, trial)
  })
  const all = rows.filter((r) => r.seed === 42)
  const selected = (rs, arm) => rs.filter((r) => r.arm === arm)
  const baseline = selected(all, 'A')
  const byArm = {}
  for (const arm of arms) {
    const group = selected(all, arm)
    const repeats = selected(rows, arm).filter((r) => r.seed !== 42)
    const num = (key) => group.reduce((n, r) => n + (r[key] ?? 0), 0)
    const scores = {}
    for (const name of [
      'strict',
      'criteria',
      'artifactCorrect',
      'functional',
      'visualContrast',
      'researchAccuracy',
      'sourceCoverage',
      'sourceValidity',
      'missingRequirements',
      'specCoverage',
      'commercial',
      'unnecessaryQuestion',
      'clarification',
      'unsupportedFlag',
      'permissionFlag',
      'firstPassMiss',
      'cutoff',
      'concise',
      'correctionNeeded',
      'domain',
      'chosen',
      'methodHit',
      'hints',
      'used',
      'modified',
      ...criteria,
    ]) {
      const valid = group.filter((r) => Number.isFinite(r[name]))
      if (valid.length) scores[name] = [round(avg(valid, name), 100), valid.length]
    }
    const reference = group.map((r, i) => [r, baseline[i]])
    const paired = (delta) => reference.filter(([r, b]) => r.strict - b.strict === delta).map(([r]) => r.id)
    const passes = num('strict')
    const tokens = num('total')
    const repeatStats = repeats.map((r) => {
      const first = group.find((g) => g.id === r.id)
      assert.ok(repeated.has(r.id))
      return {
        id: r.id,
        changed: r.reply !== first.reply,
        strictChanged: first.strict !== r.strict,
        strict: r.strict,
      }
    })
    const deltaTokens = avg(group, 'total') - avg(baseline, 'total')
    const delta = avg(group, 'strict') - avg(baseline, 'strict')
    byArm[arm] = {
      passes,
      scores,
      wins: paired(1),
      losses: paired(-1),
      pairedProbability: pairedProbability(paired(1).length, paired(-1).length),
      off: num('off'),
      picks: num('picks'),
      alternatives: group.filter((r) => r.alternatives > 0).map((r) => r.id),
      suppliedAlternatives: group.filter((r) => r.suppliedAlternatives > 0).map((r) => r.id),
      limits: group.filter((r) => r.cutoff).map((r) => r.id),
      resources: Object.fromEntries(
        ['input', 'output', 'total', 'compileMs', 'inferenceMs', 'serverMs', 'wallMs'].map((k) => [
          k,
          round(avg(group, k)),
        ]),
      ),
      passesPer1k: round((passes * 1000) / tokens),
      gainPerExtra1k: deltaTokens > 0 ? round((delta * 1000) / deltaTokens) : null,
      repeats: repeatStats,
      totalTokensIncludingRepeats: tokens + repeats.reduce((n, r) => n + r.total, 0),
    }
  }
  return byArm
}
export function replay() {
  return readFileSync(archive, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}
// Regenerate the three main report tables directly from recorded answers.
export function tables(summary) {
  const count = ([percent, n]) => Math.round((percent * n) / 100)
  const table = (labels, values) =>
    [
      '| Arm | ' + labels.join(' | ') + ' |',
      '|---|' + '---:|'.repeat(labels.length),
      ...Object.entries(summary).map(([arm, stats]) => '| ' + arm + ' | ' + values(stats).join(' | ') + ' |'),
    ].join('\n')
  const primary = table(
    ['Strict /24', 'Coverage', 'Won vs A', 'Lost vs A', 'Exact /7', 'Cutoffs', 'Changed pass /4'],
    (r) => [
      r.passes,
      r.scores.criteria[0] + '%',
      r.wins.length,
      r.losses.length,
      count(r.scores.artifactCorrect),
      r.limits.length,
      r.repeats.filter((s) => s.strictChanged).length,
    ],
  )
  const review = table(
    ['Useful', 'Specific', 'Original', 'Relevant', 'Grounded', 'Judgment', 'Clear', 'Accept'],
    (r) => criteria.map((c) => (r.scores[c] ? count(r.scores[c]) : '–')),
  )
  const cost = table(['Input', 'Output', 'Compute s', 'Wall s', 'Passes /1k', 'Gain /extra 1k'], (r) => [
    r.resources.input,
    r.resources.output,
    round(r.resources.inferenceMs / 1000),
    round(r.resources.wallMs / 1000),
    r.passesPer1k,
    r.gainPerExtra1k ?? '–',
  ])
  return [primary, review, cost]
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const archiveMode = process.argv.includes('--export')
  const fromRaw = archiveMode || process.argv.includes('--raw')
  const all = process.argv.includes('--all')
  const ratings = fromRaw ? panel() : new Map()
  const records = fromRaw
    ? schedule(arms, all).map(({ trial, seed, arm }) =>
        compact(read(file(trial.id, arm, seed)), seed === 42 ? ratings.get(trial.id + arm) : undefined),
      )
    : replay()
  const result = summarize(records.filter((r) => r.id.startsWith('N')))
  const historical = all
    ? summarize(
        records.filter((r) => !r.id.startsWith('N')),
        prior,
      )
    : undefined
  if (archiveMode) save(archive, records.map((r) => JSON.stringify(r)).join('\n') + '\n')
  console.log(
    process.argv.includes('--tables')
      ? tables(result).join('\n\n')
      : JSON.stringify({ heldOut: result, historical }, null, 2),
  )
}
