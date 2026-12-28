// Independent single-use validation panel. Keep prompts and answer keys outside compiler inputs.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  digest,
  file,
  hash,
  loadModules,
  model,
  prepare,
  read,
  root,
  runPrepared,
  save,
} from './runorgs-bench.mjs'

const prefix = 'eval/benchmarks/compact-validation'
const protocolHash = '0adb4a7ba306997633d52fc1dffbd62c8cc6e2f07fad42d656a83e26416f9a9c'
const bundleHash = '6893eebfd890c2e104cd5ee216efb24dcfaef5a4ec92f64722d2c2c7fa1255d7'
const protocol = () => {
  const data = read(prefix + '-protocol.json')
  assert.equal(hash(data), protocolHash, 'The frozen panel or grading criteria changed')
  return data
}
export function verdict(reply, stop, expected) {
  if (stop !== 'stop' || typeof reply !== 'string') return false
  const text = reply.trim()
  if (!text) return false
  if ('exact' in expected) return text === expected.exact
  if ('json' in expected) {
    try {
      return isDeepStrictEqual(JSON.parse(text), expected.json)
    } catch {
      return false
    }
  }
  if (text.split(/\s+/).length > expected.maxWords) return false
  if (expected.question && (!text.endsWith('?') || (text.match(/[!?.]/g) || []).length !== 1)) return false
  if (expected.oneSentence && (!/[!?.]$/.test(text) || (text.match(/[!?.]/g) || []).length !== 1)) return false
  const hits = (pattern) => new RegExp(pattern, 'iu').test(text)
  return expected.all.every(hits) && !expected.none.some(hits)
}
function schedule(bank) {
  const repeats = bank.tasks.filter((t) => bank.repeats.includes(t.id))
  const rounds = [bank.tasks, repeats]
  return rounds.flatMap((items, index) =>
    items.flatMap(({ id, role, limit, text, context }, i) => {
      const order = (index + i) % 2 ? [...bank.modes].reverse() : bank.modes
      return order.map((mode) => ({
        mode,
        seed: bank.seeds[index],
        trial: { id, role, limit, text, context, split: 'sealed' },
      }))
    }),
  )
}
async function generate(bank) {
  assert.match(process.env.RUNORGS_BENCH_ID ?? '', /^compact-validation-[a-z0-9_-]+$/)
  assert.equal(process.env.RUNORGS_TEST_OLLAMA, 'http://127.0.0.1:18756')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const modules = await loadModules('G', true)
  assert.equal(
    modules.bundle,
    bundleHash,
    'Use the frozen compiler revision. Future changes need fresh evaluation.',
  )
  const candidate = {
    ...modules,
    api: {
      ...modules.api,
      compileAssignment: (cfg) => modules.api.compileAssignment({ ...cfg, conciseOperational: true }),
    },
  }
  const runs = []
  for (const { mode, seed, trial } of schedule(bank)) {
    const row = await prepare(mode === 'baseline' ? modules : candidate, { arm: 'G', seed, trial })
    // Both use the production G route. Prefix only the output cache key, after compilation.
    row.caseId = trial.id
    row.id = (mode === 'baseline' ? 'B' : 'C') + trial.id.slice(1)
    row.mode = mode
    runs.push(row)
  }
  verify(bank, runs, false)
  const seal = { protocolHash, bundleHash, versions: runs.map((r) => r.version) }
  const sealFile = join(root, 'compact-seal.json')
  if (existsSync(sealFile)) assert.deepEqual(read(sealFile), seal)
  else save(sealFile, JSON.stringify(seal, null, 2) + '\n')
  await runPrepared(runs)
  const collected = runs.map((r) => read(file(r.id, r.arm, r.seed)))
  verify(bank, collected, true)
  return collected
}
function verify(bank, runs, complete) {
  const tasks = schedule(bank)
  assert.equal(runs.length, tasks.length)
  for (const [i, row] of runs.entries()) {
    const { mode, seed, trial } = tasks[i]
    assert.equal(row.caseId, trial.id)
    assert.equal(row.mode, mode)
    assert.equal(row.digest, digest)
    assert.equal(row.model, model)
    assert.equal(row.bundle, bundleHash)
    assert.equal(row.arm, 'G')
    assert.equal(row.seed, seed)
    assert.equal(row.knowledge, true)
    assert.deepEqual(row.options, { temperature: 0.2, seed, num_predict: trial.limit })
    assert.equal(row.version, hash({ fingerprint: row.fingerprint, system: row.system, prompt: row.prompt }))
    assert.ok(row.prompt.startsWith(trial.text))
    if (i % 2) {
      const peer = runs[i - 1]
      assert.equal(row.fingerprint, peer.fingerprint)
      assert.equal(row.prompt, peer.prompt)
    }
    if (complete) {
      assert(!row.error)
      assert.equal(typeof row.reply, 'string')
      for (const key of ['input', 'output', 'serverMs', 'wallMs']) assert.ok(Number.isFinite(row[key]))
    }
  }
}
function summarize(bank, runs) {
  verify(bank, runs, true)
  const rows = runs.map((r) => {
    const expected = bank.tasks.find((t) => t.id === r.caseId).expected
    return { ...r, pass: verdict(r.reply, r.stop, expected) }
  })
  const first = rows.filter((r) => r.seed === bank.seeds[0])
  const summary = { protocolHash, bundleHash, model, digest, calls: runs.length }
  for (const mode of bank.modes) {
    const series = first.filter((r) => r.mode === mode)
    const repeats = rows.filter((r) => r.mode === mode && r.seed === bank.seeds[1])
    const total = (field) => series.reduce((n, r) => n + r[field], 0)
    const changed = repeats.filter((r) => r.pass !== series.find((p) => p.caseId === r.caseId).pass)
    summary[mode] = {
      count: series.length,
      passes: series.filter((r) => r.pass).length,
      failed: series.filter((r) => !r.pass).map((r) => r.caseId),
      cutoffs: series.filter((r) => r.stop === 'length').length,
      input: total('input'),
      output: total('output'),
      wallMs: Math.round(total('wallMs')),
      modelMs: Math.round(total('serverMs')),
      secondSeedPasses: repeats.filter((r) => r.pass).length,
      changedVerdicts: changed.map((r) => r.caseId),
    }
  }
  const delta = first
    .filter((r) => r.mode === 'candidate')
    .map((c) => ({ c, b: first.find((r) => r.mode === 'baseline' && r.caseId === c.caseId) }))
  summary.changedPrompts = delta.filter(({ c, b }) => c.system !== b.system).map(({ c }) => c.caseId)
  for (const mode of bank.modes) {
    const subset = first.filter((r) => r.mode === mode && summary.changedPrompts.includes(r.caseId))
    const unchanged = first.filter((r) => r.mode === mode && !summary.changedPrompts.includes(r.caseId))
    const timing = first
      .filter((r) => r.mode === mode)
      .map((r) => r.wallMs)
      .sort((a, b) => a - b)
    summary[mode].medianMs = Math.round((timing[timing.length / 2 - 1] + timing[timing.length / 2]) / 2)
    summary[mode].changedSubset = {
      count: subset.length,
      passes: subset.filter((r) => r.pass).length,
      inputs: subset.reduce((s, r) => s + r.input, 0),
      outputs: subset.reduce((s, r) => s + r.output, 0),
    }
    summary[mode].unchangedSubset = {
      count: unchanged.length,
      passes: unchanged.filter((r) => r.pass).length,
    }
  }
  summary.gained = delta.filter(({ c, b }) => c.pass && !b.pass).map(({ c }) => c.caseId)
  summary.lost = delta.filter(({ c, b }) => !c.pass && b.pass).map(({ c }) => c.caseId)
  summary.allTokens = rows.reduce((sum, r) => sum + r.input + r.output, 0)
  return summary
}
async function main() {
  const flags = process.argv.slice(2)
  assert(flags.every((x) => ['--live', '--archive'].includes(x)))
  const live = flags.includes('--live')
  const bank = protocol()
  const archive = prefix + '.jsonl'
  const runs = live
    ? await generate(bank)
    : readFileSync(archive, 'utf8')
        .trim()
        .split('\n')
        .map((s) => JSON.parse(s))
  const summary = summarize(bank, runs)
  if (flags.includes('--archive')) {
    assert(live)
    save(archive, runs.map(({ plan: _ignored, ...r }) => JSON.stringify(r)).join('\n') + '\n')
  }
  console.log(JSON.stringify(summary, null, 2))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((e) => {
    console.error(e.message.slice(0, 500))
    process.exitCode = 1
  })
