// Offline replay of the length-budget diagnostic. The eight-arm trial is immutable.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { file, hash, read, save, schedule } from './runorgs-bench.mjs'
import { compact, grade, replay } from './runorgs-bench-report.mjs'

const target = 'docs/intelligence-budget-results.jsonl'
const main = replay().filter((r) => r.arm === 'G')
const write = process.argv.includes('--save')
const tasks = schedule('G')
const rows = write
  ? tasks.map(({ trial, seed }) => compact(read(file(trial.id, 'G', seed))))
  : readFileSync(target, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
assert.equal(rows.length, tasks.length)
const measures = tasks.map(({ trial, seed }) => {
  const matches = (r) => r.id === trial.id && r.seed === seed
  const prior = main.find(matches)
  const after = rows.find(matches)
  assert.ok(prior && after && !after.error && after.arm === 'G')
  for (const key of ['model', 'digest', 'bundle', 'fingerprint', 'prompt', 'options'])
    assert.deepEqual(after[key], prior[key], key)
  assert.equal(after.version, hash({ fingerprint: after.fingerprint, system: after.system, prompt: after.prompt }))
  const result = (r) => ({
    strict: grade(r, trial).strict,
    cutoff: r.stop === 'length',
    tokens: r.input + r.output,
    input: r.input,
  })
  return { id: trial.id, seed, before: result(prior), after: result(after) }
})
if (write) save(target, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
for (const seed of [42, 741]) {
  const group = measures.filter((r) => r.seed === seed)
  for (const key of ['before', 'after']) {
    const sum = (property) => group.reduce((n, r) => n + Number(r[key][property]), 0)
    console.log(
      seed,
      key,
      group.length,
      'pass',
      sum('strict'),
      'cutoffs',
      sum('cutoff'),
      'tokens',
      sum('tokens'),
      'input',
      sum('input'),
    )
  }
  console.log(
    'gains',
    group.filter((r) => r.after.strict > r.before.strict).map((r) => r.id),
  )
  console.log(
    'losses',
    group.filter((r) => r.after.strict < r.before.strict).map((r) => r.id),
  )
}
