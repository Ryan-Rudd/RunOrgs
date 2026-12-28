// Review the anonymized packet only. Exclude prompts, routing, time and arm keys.
// Equal replies share a label so a reviewer cannot score them inconsistently.
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { heldOut } from './runorgs-bench-cases.mjs'
import { root, arms, read, save, file, hash } from './runorgs-bench.mjs'

export const criteria = ['useful', 'specific', 'original', 'relevant', 'grounded', 'judgment', 'clear', 'accept']
export const subjects = heldOut.filter((t) => t.id === 'N11' || t.id >= 'N16')
const packetPath = join(root, 'blind.jsonl')
const keyPath = join(root, 'blind-key.json')
const resultsPath = join(root, 'ratings.jsonl')
export function blind(trial, records, conditions = arms) {
  const replies = [...new Set(records.map((r) => r.reply))]
  assert.equal(records.length, conditions.length)
  for (let i = replies.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[replies[i], replies[j]] = [replies[j], replies[i]]
  }
  const key = Object.fromEntries(records.map((r) => [r.arm, replies.indexOf(r.reply)]))
  const { id, text, context } = trial
  return { key, entry: { id, text, context, replies } }
}
export function packet(trials = subjects, conditions = arms) {
  const entries = []
  const keys = {}
  for (const trial of trials) {
    const records = [...conditions].map((a) => read(file(trial.id, a, 42)))
    const { entry, key } = blind(trial, records, conditions)
    entries.push(entry)
    keys[entry.id] = key
  }
  assert.ok(!existsSync(packetPath) && !existsSync(keyPath), 'Packet already generated')
  save(keyPath, JSON.stringify({ keys, hash: hash(entries) }))
  save(packetPath, entries.map((row) => JSON.stringify(row)).join('\n') + '\n')
  console.log(
    'Blind packet',
    packetPath,
    entries.length,
    'cases',
    entries.reduce((n, t) => n + t.replies.length, 0),
    'distinct responses',
  )
}
export function decode(score) {
  assert.match(score, /^[01]{8}$/)
  return Object.fromEntries(criteria.map((name, i) => [name, Number(score[i])]))
}
export function panel(trials = subjects, conditions = arms) {
  if (!existsSync(resultsPath)) return new Map()
  const lines = (path) =>
    readFileSync(path, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
  const { keys, hash: digest } = read(keyPath)
  const entries = lines(packetPath)
  assert.equal(hash(entries), digest, 'Packet changed')
  const ratings = lines(resultsPath)
  assert.equal(ratings.length, trials.length)
  assert.deepEqual(
    entries.map((e) => e.id),
    trials.map((t) => t.id),
  )
  const mapped = new Map()
  for (const { id, replies } of entries) {
    const rating = ratings.find((r) => r.id === id)
    assert.equal(rating.scores.length, replies.length, 'Wrong rating count ' + id)
    assert.ok(rating.reason?.trim().length)
    for (const arm of conditions) {
      const index = keys[id][arm]
      assert.equal(replies[index], read(file(id, arm, 42)).reply, 'Mismatched answer ' + id + arm)
      mapped.set(id + arm, { ...decode(rating.scores[index]), position: index + 1, caseNote: rating.reason })
    }
  }
  return mapped
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) packet()
