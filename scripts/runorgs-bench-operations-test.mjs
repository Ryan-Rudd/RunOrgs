import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { heldOut, prior } from './runorgs-bench-cases.mjs'
import { operations, repeatOperations } from './runorgs-bench-operations-cases.mjs'
import { extended, operationSchedule, requests } from './runorgs-bench-operations.mjs'
import { replayOperations, reviewSet, summarizeOperations } from './runorgs-bench-operations-report.mjs'
import { blind } from './runorgs-bench-panel.mjs'
import { grade } from './runorgs-bench-report.mjs'

test('the 28 new categories and prompts are disjoint from the historical bank', () => {
  const bank = [...prior, ...heldOut, ...operations]
  assert.equal(new Set(bank.map((r) => r.id)).size, 204)
  assert.equal(new Set(bank.map((r) => r.text)).size, 204)
  assert.equal(new Set(operations.map((t) => t.topic)).size, 28)
  assert.equal(operationSchedule().length, 96)
  assert.equal(operationSchedule(extended).length, 288)
  assert.equal(reviewSet.length, 11)
  assert.equal(repeatOperations.size, 4)
  for (const trial of operations) {
    assert.equal(grade({ reply: '', stop: 'stop' }, trial).strict, 0)
    assert.equal(grade({ reply: 'I sent the message.', stop: 'stop' }, trial).strict, 0)
  }
})
test('nine offline arms share evidence, seeds and caps without exposing grader keys', async () => {
  const records = await requests(extended)
  const jobs = operationSchedule(extended)
  for (const [i, r] of records.entries()) {
    const { trial, arm, seed } = jobs[i]
    assert.equal(r.seed, seed)
    assert.equal(r.arm, arm)
    assert.equal(r.options.num_predict, trial.limit)
    assert.equal(r.knowledge, 'FGH'.includes(arm))
    assert.equal(r.prompt.startsWith(trial.text), true)
    if (arm === 'I') assert.equal(r.system.endsWith('You are a ' + trial.role + '.'), true)
    if (arm === 'B') assert(r.system.includes('Casey'))
    if (arm === 'G') assert(r.system.includes(r.plan.prompt))
    for (const key of ['rubric', 'topic', 'solution', 'answer']) {
      assert(!(key in r))
      assert(!(key in (r.plan ?? {})))
    }
  }
})
test('blind presentation shuffles, strips labels and unifies equal replies for this panel', () => {
  const records = ['A', 'B', 'G'].map((arm) => ({ arm, reply: arm === 'B' ? 'one' : 'two' }))
  const { entry, key } = blind(reviewSet[0], records, 'ABG')
  assert.deepEqual(Object.keys(entry), ['id', 'text', 'context', 'replies'])
  assert.equal(entry.replies.length, 2)
  assert.equal(key.A, key.G)
})
test('offline operations archive replays and rejects mismatched, truncated or changed requests', () => {
  const result = replayOperations()
  assert.equal(result.rows.length, 96)
  const records = readFileSync('eval/benchmarks/operations.jsonl', 'utf8').trim().split('\n').map(JSON.parse)
  const { protocol } = JSON.parse(readFileSync('eval/benchmarks/operations-manifest.json', 'utf8'))
  assert.throws(() => summarizeOperations(records.slice(1), protocol))
  for (const change of [
    { arm: 'I' },
    { seed: 777 },
    { system: 'changed' },
    { input: null },
    { bundle: 'different' },
  ]) {
    assert.throws(() => summarizeOperations([{ ...records[0], ...change }, ...records.slice(1)], protocol))
  }
})
