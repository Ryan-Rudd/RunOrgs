import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { benchmark } from './intelligence-bench-model.mjs'
import { cases } from './intelligence-bench-cases.mjs'

const arm = process.argv[2]
const group = process.argv[3]
assert.ok(
  ['A', 'B'].includes(arm) && ['development', 'holdout', 'all'].includes(group),
  'Specify A or B and development, holdout or all',
)
const trials = cases.filter((c) => group === 'all' || c.split === group)
// Collect the open-ended pairs early, so a separate reviewer can grade
// them without seeing assignments to arm or machine scores.
if (arm === 'B' && group !== 'development') trials.unshift(...trials.splice(-25))
assert.equal(trials.length, group === 'all' ? 120 : group === 'development' ? 20 : 100)
assert.equal(new Set(cases.map((c) => c.id)).size, cases.length)
const runName = process.env.RUNORGS_BENCH_RUN || ''
assert.match(runName, /^[a-zA-Z0-9_-]{0,50}$/)
const root = resolve('qa/intelligence-bench', runName)

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
assert.equal(
  hash(cases),
  'f9a1345f98740ef76faff9d77c06f32781ac199638e6b2f2b2222e34ad50aa72',
  'Evaluation set changed',
)
await benchmark(
  root,
  trials.map((trial) => [arm, trial]),
)
