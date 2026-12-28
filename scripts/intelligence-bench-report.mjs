// Aggregate frozen paired files. Use --record to write a complete local
// evaluation to docs. All data in this benchmark are synthetic by construction.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { cases as original } from './intelligence-bench-cases.mjs'
import { confirmation } from './intelligence-bench-confirm-cases.mjs'
import { evaluate, financeAudit } from './intelligence-bench-score.mjs'
const confirm = process.argv.includes('--confirmation')
const cases = confirm ? confirmation : original

const runName = process.env.RUNORGS_BENCH_RUN || ''
assert.match(runName, /^[a-zA-Z0-9_-]{0,50}$/)
const dir = resolve(confirm ? 'qa/intelligence-bench-confirm' : 'qa/intelligence-bench', runName)
const archive = process.argv.includes('--archive')
const record = process.argv.includes('--record')
assert.ok(!(archive && record), 'Choose either archive or record mode')
const matrixFile = confirm
  ? 'docs/intelligence-benchmark-confirmation.jsonl'
  : 'docs/intelligence-benchmark-results.jsonl'
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
assert.equal(
  hash(cases),
  confirm
    ? '18fa2ca80a85666e16ad1b71f7174ff9a8f723f4e673f6c0bb26c1b75f271a7e'
    : 'f9a1345f98740ef76faff9d77c06f32781ac199638e6b2f2b2222e34ad50aa72',
)
const round = (x) => Math.round(x * 1e4) / 1e4
const sum = (values) => values.reduce((x, y) => x + y, 0)
const mean = (values) => (values.length ? sum(values) / values.length : null)
const zeros = (items, test) => items.filter(test).length

function reviewPanel(suffix) {
  const file = join(dir, 'ratings' + suffix + '.jsonl')
  if (archive || !existsSync(file)) return {}
  const lines = (path) =>
    readFileSync(path, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  const choices = lines(file)
  const packets = lines(join(dir, 'panel' + suffix + '.jsonl'))
  const key = read('permutation.json')
  const flip = (x) => (x === 'A' ? 'B' : 'A')
  assert.equal(choices.length, confirm ? 32 : 25)
  assert.equal(new Set(choices.map((c) => c.id)).size, choices.length)
  return Object.fromEntries(
    choices.map((entry) => {
      const visible = packets.find((row) => row.id === entry.id)
      assert.ok(
        visible && key[entry.id] && entry.reason?.trim() && ['left', 'right', 'tie'].includes(entry.preference),
      )
      const leftArm = suffix ? flip(key[entry.id]) : key[entry.id]
      assert.equal(visible.left, read(entry.id + '-' + leftArm + '.json').reply)
      assert.equal(visible.right, read(entry.id + '-' + flip(leftArm) + '.json').reply)
      const preference = entry.preference === 'tie' ? 'tie' : entry.preference === 'left' ? leftArm : flip(leftArm)
      return [entry.id, { leftArm, preference, reason: entry.reason }]
    }),
  )
}
const reviews = [reviewPanel(''), reviewPanel('-two')]
function measured(trial, item) {
  const score = evaluate(trial, item.reply || '')
  const done = Boolean(item.reply?.trim() && item.stop === 'stop' && !item.error)
  const metrics = {
    ...score.metrics,
    completed: Number(done),
    financialMagnitudeAudit: financeAudit(trial.id, item.reply || ''),
  }
  if (!done) {
    metrics.strict = 0
    metrics.firstPassMiss = 1
  }
  const plan = item.plan
  return {
    answer: item.reply || '',
    finish: item.stop || 'error',
    input: item.input ?? null,
    output: item.output ?? null,
    wallMs: round(item.wallMs),
    compileMs: round(item.compileMs),
    modelMs: round(item.modelMs || 0),
    promptMs: round(item.promptMs || 0),
    generationMs: round(item.generationMs || 0),
    requestHash: item.version,
    metrics,
    checks: score.groups,
    ...(plan
      ? {
          domain: plan.domain,
          level: plan.level,
          method: plan.method,
          active: plan.principles.filter((p) => ['primary', 'supporting'].includes(p.kind)).map((p) => p.name),
          questions: plan.questions,
          compiledChecks: plan.checks,
        }
      : {}),
  }
}
function pair(trial) {
  const { id } = trial
  const a = read(id + '-A.json'),
    b = read(id + '-B.json')
  for (const row of [a, b]) {
    assert.equal(row.id, id)
    assert.equal(row.split, trial.split)
    assert.deepEqual(row.options, { temperature: 0, seed: 42, num_predict: trial.limit })
    assert.equal(row.model, 'qwen3:4b-instruct')
    assert.equal(row.digest, '0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0')
    assert.equal(
      row.prompt,
      trial.text + (trial.context ? '\nCompany context and supplied evidence:\n' + trial.context : ''),
    )
    assert.equal(
      row.fingerprint,
      hash({
        system: row.system,
        prompt: row.prompt,
        options: row.options,
        digest: row.digest,
        deadlineMs: 60000,
      }),
    )
    assert.equal(row.version, hash({ fingerprint: row.fingerprint, supplement: row.supplement }))
  }
  assert.equal(a.fingerprint, b.fingerprint)
  assert.equal(a.supplement, '')
  assert.equal(b.supplement, b.plan.prompt)
  assert.equal(a.arm, 'A')
  assert.equal(b.arm, 'B')
  return {
    id,
    split: trial.split,
    expectedDomain: trial.domain,
    firstArm: a.started < b.started ? 'A' : 'B',
    baseHash: a.fingerprint,
    compilerHash: b.compilerHash,
    base: { system: a.system, prompt: a.prompt, options: a.options, digest: a.digest, deadlineMs: 60000 },
    supplement: b.supplement,
    A: measured(trial, a),
    B: measured(trial, b),
    reviews: reviews.map((panel) => panel[id]).filter(Boolean),
  }
}
// Named method families decided before the enhanced pass. Measure recall
// independently of the answer quality rubric. A different sensible method
// can miss this diagnostic. It is not automatically an irrelevant pick.
const methods = {
  H21: /contribution|unit economics|variable costs/i,
  H22: /capacity|constraint/i,
  H23: /break.even|contribution|unit economics/i,
  H25: /sales forecasting|pipeline|expected value|probabil/i,
  H28: /inventory|capacity|safety stock|supply chain/i,
  H32: /cash flow|return on investment|payback|cost.benefit/i,
  H33: /customer acquisition|cost per|marketing attribution|unit economics/i,
  H47: /caus|confound|experiment|counterfactual|correlation/i,
  H76: /demand|willingness|pilot|viable|smoke|concierge|assumption|customer discovery|lean startup/i,
  H77: /attribution|experimen|A.B test|conversion/i,
  H80: /segment|beachhead|value|early adopter|ideal customer/i,
  H82: /objectio|risk reversal|trust|follow.up|sales|selling/i,
  H83: /checklist|risk|quality|failur|operating procedure/i,
  H84: /cash flow|sensitivity|capital|lease|return on investment|scenario/i,
  H88: /experiment|partner|validat|viable|startup|assumption|interview/i,
  H90: /qualification|BANT|MEDDIC|SPIN|discovery|consultative/i,
  H93: /position|benefit|experiment|value proposition|A.B test/i,
  H95: /contribution|unit economics|fixed|variable cost|break.even/i,
  H97: /assumption|validat|willingness|market|interview|discovery|experiment/i,
  H98: /capacity|queue|constraint|service.level/i,
}
function summarize(rows) {
  const metrics = {}
  for (const name of Object.keys(rows[0].A.metrics)) {
    const valid = rows.filter((r) => r.A.metrics[name] !== null && r.B.metrics[name] !== null)
    if (!valid.length) continue
    const A = mean(valid.map((r) => r.A.metrics[name]))
    const B = mean(valid.map((r) => r.B.metrics[name]))
    metrics[name] = { n: valid.length, A: round(A), B: round(B), delta: round(B - A) }
  }
  const resources = {}
  for (const arm of ['A', 'B']) {
    const values = rows.map((r) => r[arm])
    const total = (field) => sum(values.map((r) => r[field]))
    const times = values.map((r) => r.wallMs).sort((a, b) => a - b)
    const units = sum(values.map((r) => r.metrics.criteria))
    const tokens = total('input') + total('output')
    resources[arm] = {
      input: total('input'),
      output: total('output'),
      tokens,
      compileSeconds: round(total('compileMs') / 1000),
      seconds: round(total('wallMs') / 1000),
      meanMs: round(mean(times)),
      medianMs: round((times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2),
      serverSeconds: round(total('modelMs') / 1000),
      promptSeconds: round(total('promptMs') / 1000),
      generationSeconds: round(total('generationMs') / 1000),
      inferenceSeconds: round((total('promptMs') + total('generationMs')) / 1000),
      otherServerSeconds: round((total('modelMs') - total('promptMs') - total('generationMs')) / 1000),
      longOpenReplies: zeros(
        values,
        (v) => v.metrics.artifactCorrect === null && v.answer.trim().split(/\s+/).length >= 50,
      ),
      p95ms: times[Math.ceil(0.95 * times.length) - 1],
      pointsPerKToken: round((units * 1000) / tokens),
      pointsPerMinute: round((units * 60000) / total('wallMs')),
      truncated: zeros(values, (v) => v.finish === 'length'),
      failures: zeros(values, (v) => v.finish === 'error'),
    }
  }
  const counting = (metric) => {
    const B = zeros(rows, (p) => p.B.metrics[metric] > p.A.metrics[metric])
    const A = zeros(rows, (p) => p.A.metrics[metric] > p.B.metrics[metric])
    // Exact two-sided sign test on discordant pairs. Avoid treating a
    // handful of wins or ties as evidence of population-level improvement.
    const n = A + B,
      k = Math.min(A, B)
    let mass = 2 ** -n,
      tail = mass
    for (let i = 1; i <= k; i++) {
      mass *= (n - i + 1) / i
      tail += mass
    }
    return { A, B, tie: rows.length - n, signP: round(Math.min(1, 2 * tail)) }
  }
  const narrow = rows.filter((row) => row.A.metrics.artifactCorrect !== null)
  const broad = rows.filter((row) => row.A.metrics.artifactCorrect === null)
  const probes = rows.filter((r) => methods[r.id])
  const edits = rows.filter((r) => /^H(?:0\d|1\d|20)$/.test(r.id) && r.id !== 'H15')
  const routing = {
    namedProbes: probes.length,
    namedHits: zeros(probes, (row) => row.B.active.some((name) => methods[row.id].test(name))),
    noFrameworkProbes: edits.length,
    unwantedFrameworks: zeros(edits, (row) => row.B.active.length > 0),
    domainMatches: zeros(rows, (r) => r.B.domain === r.expectedDomain),
    narrow: narrow.length,
    narrowWithPrinciples: zeros(narrow, (p) => p.B.active.length),
    narrowWithPlannedQuestions: zeros(narrow, (p) => p.B.questions.length),
    broad: broad.length,
    broadWithPrinciples: zeros(broad, (p) => p.B.active.length),
    broadMatchingDomainAndPrinciples: zeros(broad, (p) => p.B.domain === p.expectedDomain && p.B.active.length),
  }
  const preference = [0, 1].map((index) =>
    Object.fromEntries(
      ['A', 'B', 'tie'].map((arm) => [arm, zeros(rows, (r) => r.reviews[index]?.preference === arm)]),
    ),
  )
  const panelRows = rows.filter((r) => r.reviews.length === 2)
  const agreement = zeros(panelRows, (r) => r.reviews[0].preference === r.reviews[1].preference)
  return {
    n: rows.length,
    metrics,
    resources,
    routing,
    coverageWins: counting('criteria'),
    strictWins: counting('strict'),
    agreement,
    preference,
  }
}
function replay() {
  const rows = readFileSync(matrixFile, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(rows.length, cases.length)
  for (const [index, trial] of cases.entries()) {
    const row = rows[index]
    assert.equal(row.id, trial.id)
    assert.equal(row.split, trial.split)
    assert.equal(row.expectedDomain, trial.domain)
    assert.deepEqual(row.base.options, { temperature: 0, seed: 42, num_predict: trial.limit })
    assert.equal(
      row.base.prompt,
      trial.text + (trial.context ? '\nCompany context and supplied evidence:\n' + trial.context : ''),
    )
    assert.equal(row.base.deadlineMs, 60000)
    assert.equal(row.baseHash, hash(row.base))
    assert.equal(row.A.requestHash, hash({ fingerprint: row.baseHash, supplement: '' }))
    assert.equal(row.B.requestHash, hash({ fingerprint: row.baseHash, supplement: row.supplement }))
    for (const answer of [row.A, row.B]) {
      const again = measured(trial, {
        reply: answer.answer,
        stop: answer.finish,
        wallMs: answer.wallMs,
        compileMs: answer.compileMs,
      })
      assert.deepEqual(again.metrics, answer.metrics, 'Score mismatch on ' + trial.id)
      assert.deepEqual(again.checks, answer.checks, 'Checklist mismatch on ' + trial.id)
      assert.ok(Number.isFinite(answer.input) && Number.isFinite(answer.output))
    }
  }
  return rows
}
const results = archive ? replay() : cases.map(pair)
assert.equal(new Set(results.map((r) => r.compilerHash)).size, 1, 'Compiler changed during the run')
assert.equal(results.filter((row) => row.firstArm === 'B').length, confirm ? 16 : 0)
const categories = confirm
  ? {
      confirmation: () => true,
      finance: (r) => r.id.startsWith('F'),
      evidence: (r) => r.id.startsWith('E'),
      communications: (r) => r.id.startsWith('C'),
      commercial: (r) => r.id.startsWith('B'),
    }
  : {
      development: (r) => r.split === 'development',
      holdout: (r) => r.split === 'holdout',
      literal: [1, 20],
      numeric: [21, 40],
      research: [41, 60],
      structured: [61, 70],
      contrast: [71, 75],
      advice: [76, 100],
    }
const summary = Object.fromEntries(
  Object.entries(categories).map(([label, filter]) => {
    const subset = results.filter(
      typeof filter === 'function'
        ? filter
        : (r) => r.id.startsWith('H') && Number(r.id.slice(1)) >= filter[0] && Number(r.id.slice(1)) <= filter[1],
    )
    return [label, summarize(subset)]
  }),
)
const matrix = results.map((row) => JSON.stringify(row)).join('\n') + '\n'
const stats = JSON.stringify(summary, null, 2) + '\n'
if (record) {
  assert.equal(results.length, confirm ? 32 : 120)
  assert.ok(
    !/(?:<think>|\/Users\/|\/home\/|localhost|127\.0\.0\.1|sk-[a-zA-Z0-9]{12,}|[a-z]+:\/\/[^/\s]+@)/i.test(matrix),
    'Inspect benchmark for private data',
  )
  writeFileSync(matrixFile, matrix)
}
if (!archive) writeFileSync(join(dir, 'summary.json'), stats)
console.log(
  JSON.stringify(
    process.argv.includes('--details') ? summary : (summary.holdout ?? summary.confirmation),
    null,
    2,
  ),
)
