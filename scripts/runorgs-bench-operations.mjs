// RunOrgs Bench extension. Only fixed synthetic rows enter this loopback-only experiment.
import assert from 'node:assert/strict'
import { mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { operations, repeatOperations } from './runorgs-bench-operations-cases.mjs'
import { arms, hash, loadModules, prepare, read, root, runPrepared, save } from './runorgs-bench.mjs'

export const bank = '11a982a085c4338049d3bc9ee33dba15ce5ab3a22d6b4119bc5c581ebb5636b7'
export const selected = 'ABG'
export const extended = arms + 'I'
export const freezeFile = join(root, 'operations-protocol.json')
export function operationSchedule(conditions = selected) {
  assert([selected, extended].includes(conditions))
  assert.equal(hash({ operations, repeats: [...repeatOperations] }), bank, 'Changed task bank')
  return [...operations, ...operations.filter((t) => repeatOperations.has(t.id))].flatMap((trial, index) => {
    const shift = index % conditions.length
    const order = [...(conditions.slice(shift) + conditions.slice(0, shift))]
    if (Math.floor(index / conditions.length) % 2) order.reverse()
    const seed = index < operations.length ? 42 : 741
    return order.map((arm) => ({ trial, arm, seed }))
  })
}

export async function requests(conditions = selected, live = false) {
  const tasks = operationSchedule(conditions)
  const modules = await loadModules(conditions, live)
  const records = []
  const paired = new Map()
  for (const {
    trial: { id, role, split, text, context, limit },
    seed,
    arm,
  } of tasks) {
    const trial = { id, role, split, text, context, limit }
    const record = await prepare(modules, { trial, arm, seed })
    if (arm === 'I') {
      record.system += '\nYou are a ' + role + '.'
      const { fingerprint, system, prompt } = record
      record.version = hash({ fingerprint, system, prompt })
    }
    const key = id + ':' + seed
    if (paired.has(key)) assert.equal(record.fingerprint, paired.get(key))
    paired.set(key, record.fingerprint)
    assert(record.prompt.startsWith(text))
    if (!record.knowledge) assert(record.prompt.endsWith(context))
    else {
      const excerpt = JSON.parse(record.prompt.split('\n').find((line) => line.startsWith('[{"reference":')))[0]
        .excerpt
      assert.ok(excerpt && context.endsWith(excerpt))
      assert.ok(record.prompt.includes(context.slice(0, -excerpt.length)))
    }
    records.push(record)
  }
  return records
}
async function main() {
  const flags = process.argv.slice(2)
  assert(flags.every((x) => ['--live', '--all-arms'].includes(x)))
  const live = flags.includes('--live')
  const conditions = flags.includes('--all-arms') ? extended : selected
  if (live) {
    assert.equal(process.env.RUNORGS_TEST_OLLAMA, 'http://127.0.0.1:18756')
    assert.match(process.env.RUNORGS_BENCH_ID ?? '', /^operations-[a-z0-9_-]+$/)
    mkdirSync(root, { recursive: true, mode: 0o700 })
  }
  const records = await requests(conditions, live)
  const protocol = { bank, conditions, bundle: records[0].bundle, versions: records.map((r) => r.version) }
  console.log(records.length, 'requests', conditions, 'protocol', hash(protocol))
  if (!live) return
  if (existsSync(freezeFile)) assert.deepEqual(read(freezeFile), protocol, 'Compiler changed, use a new run ID')
  else save(freezeFile, JSON.stringify(protocol, null, 2))
  await runPrepared(records)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((e) => {
    console.error(e.message.slice(0, 500))
    process.exitCode = 1
  })
