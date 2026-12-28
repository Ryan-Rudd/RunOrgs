import { build } from 'esbuild'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

// Bundle the same source used by Finance. No renderer, provider, or external records are needed.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export {statement,compare} from './analysis'
      export {exampleJournal,question} from './fixture'
      export {renderReport} from './report'
    `,
    resolveDir: new URL('../src/business/finance/', import.meta.url).pathname,
  },
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
})
const { statement, compare, exampleJournal, question, renderReport } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const entries = exampleJournal()
const march = statement(entries, '2026-03')
const april = statement(entries, '2026-04')
const result = compare(march, april)
assert.equal(entries.length, 16)
assert.equal(result.growth, 3_000_000)
assert.equal(result.delta, -1_780_000)
assert.deepEqual(
  result.bridge.map((row) => row.value),
  [1_380_000, -2_160_000, 0, -1_000_000],
)
assert.equal(
  result.bridge.reduce((sum, row) => sum + row.value, 0),
  result.delta,
)
const report = renderReport(march, april, 'Dispatch service profitability · Fictional case D', question)
for (const entry of entries) assert(report.includes(entry.sourceReference))
await writeFile(new URL('../docs/implementation/FINANCE-REPORT.md', import.meta.url), report)
console.log(
  question +
    '\n' +
    result.summary +
    '\nVerified ' +
    entries.length +
    ' fictional records and four drivers. Wrote docs/implementation/FINANCE-REPORT.md',
)
