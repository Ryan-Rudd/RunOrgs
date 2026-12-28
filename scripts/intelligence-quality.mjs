// Offline measurement only. Candidate labels and explanations stay outside the checker.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const reviewFiles = ['index.ts', 'evidence.ts'].map(
  (path) => new URL('../electron/intelligence/quality/' + path, import.meta.url),
)
const corpus = await readFile(new URL('./intelligence-quality-independent.jsonl', import.meta.url), 'utf8')
const digest = (data) => createHash('sha256').update(data).digest('hex')
const source = Buffer.concat(await Promise.all(reviewFiles.map((url) => readFile(url))))
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(reviewFiles[0])],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
})
const { assessUsefulness } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const pairs = corpus
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line))
assert.equal(pairs.length, 16, 'The frozen holdout must include all 16 pairs')
assert.equal(new Set(pairs.map(({ id }) => id)).size, pairs.length, 'Duplicate pair ID')
const stats = {
  pairs: pairs.length,
  distinguished: 0,
  falseAlarms: 0,
  missed: 0,
  bothFlagged: 0,
  neitherFlagged: 0,
  reversed: 0,
  allChecksSkipped: 0,
}
console.log('Checker SHA-256 (index.ts + evidence.ts)', digest(source))
console.log('Corpus SHA-256', digest(corpus))
for (const { id, text, domain, depth, context, business, better, worse, reason } of pairs) {
  for (const field of [id, text, domain, context, better, worse, reason])
    assert(typeof field === 'string' && field.trim(), 'Missing case field')
  assert(Number.isInteger(depth) && typeof business === 'boolean' && better !== worse, id)
  const review = (output) => assessUsefulness({ text, domain, depth, context, business, output, sources: [] })
  const a = review(better),
    b = review(worse)
  const allSkipped = [...a.checks, ...b.checks].every(({ status }) => status === 'skip')
  const alarm = a.issues.length > 0,
    miss = b.issues.length === 0
  const outcome = alarm ? (miss ? 'reversed' : 'bothFlagged') : miss ? 'neitherFlagged' : 'distinguished'
  stats[outcome]++
  if (alarm) stats.falseAlarms++
  if (miss) stats.missed++
  if (allSkipped) stats.allChecksSkipped++
  console.log('\n' + id, outcome, allSkipped ? '(all checks skipped)' : '')
  if (alarm || miss) console.log('Expected distinction:', reason)
  console.log('Better:', a.issues.join(' ') || 'No flags')
  console.log('Worse:', b.issues.join(' ') || 'No flags')
}
console.log('\nResults', JSON.stringify(stats, null, 2))
