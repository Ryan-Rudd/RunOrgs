// The reviewer sees only panel.jsonl. Do not share the permutation key,
// first-attempt records or scores until the review is complete.
import assert from 'node:assert/strict'
import { randomInt, createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cases } from './intelligence-bench-cases.mjs'
import { confirmation } from './intelligence-bench-confirm-cases.mjs'
const confirm = process.argv.includes('--confirmation')

const runName = process.env.RUNORGS_BENCH_RUN || ''
assert.match(runName, /^[a-zA-Z0-9_-]{0,50}$/)
const dir = resolve(confirm ? 'qa/intelligence-bench-confirm' : 'qa/intelligence-bench', runName)
const read = (path) => JSON.parse(readFileSync(join(dir, path), 'utf8'))
const save = (name, body) => writeFileSync(join(dir, name), body, { flag: 'wx', mode: 0o600 })
const ids = confirm ? confirmation : cases.filter((c) => c.split === 'holdout' && Number(c.id.slice(1)) >= 76)
assert.equal(ids.length, confirm ? 32 : 25)
const key = existsSync(join(dir, 'permutation.json')) ? read('permutation.json') : {}
const panel = ids.map(({ id, text, context }) => {
  const A = read(id + '-A.json'),
    B = read(id + '-B.json')
  assert.equal(A.fingerprint, B.fingerprint)
  key[id] ??= randomInt(2) ? 'A' : 'B'
  return {
    id,
    text,
    context,
    left: key[id] === 'A' ? A.reply : B.reply,
    right: key[id] === 'A' ? B.reply : A.reply,
  }
})
const packet = panel.map((row) => JSON.stringify(row)).join('\n') + '\n'
if (!existsSync(join(dir, 'permutation.json'))) save('permutation.json', JSON.stringify(key))
if (!existsSync(join(dir, 'panel.jsonl'))) save('panel.jsonl', packet)
else assert.equal(readFileSync(join(dir, 'panel.jsonl'), 'utf8'), packet)
console.log('Packet SHA256', createHash('sha256').update(packet).digest('hex'))
// A second reviewer sees all answers in reverse order. Both reviewers use
// the same instructions and never see the other reviewer's judgments.
const other =
  panel.map(({ left, right, ...rest }) => JSON.stringify({ ...rest, left: right, right: left })).join('\n') + '\n'
if (!existsSync(join(dir, 'panel-two.jsonl'))) save('panel-two.jsonl', other)
else assert.equal(readFileSync(join(dir, 'panel-two.jsonl'), 'utf8'), other)
