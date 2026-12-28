// Fresh, counterbalanced comparison after changes prompted by the original
// panel. Keep this dataset and raw record directory distinct.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { confirmation } from './intelligence-bench-confirm-cases.mjs'
import { benchmark } from './intelligence-bench-model.mjs'
assert.equal(
  createHash('sha256').update(JSON.stringify(confirmation)).digest('hex'),
  '18fa2ca80a85666e16ad1b71f7174ff9a8f723f4e673f6c0bb26c1b75f271a7e',
)
assert.equal(new Set(confirmation.map((t) => t.id)).size, 32)
const runName = process.env.RUNORGS_BENCH_RUN || ''
assert.match(runName, /^[a-zA-Z0-9_-]{0,50}$/)
const order = confirmation.flatMap((trial, i) =>
  [0, 3, 5, 6].includes(i % 8)
    ? [
        ['A', trial],
        ['B', trial],
      ]
    : [
        ['B', trial],
        ['A', trial],
      ],
)
await benchmark(resolve('qa/intelligence-bench-confirm', runName), order, true)
