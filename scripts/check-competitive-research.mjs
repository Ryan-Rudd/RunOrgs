import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format } from 'prettier'
import { z } from 'zod'

const base = fileURLToPath(new URL('../docs/competitive-research/', import.meta.url))
const root = resolve(base, '../..')
const text = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)
const list = z.array(text).min(1)
const rating = z.number().int().min(1).max(5)
const categories = [
  'architecture',
  'agents',
  'organization',
  'execution',
  'development',
  'business',
  'governance',
  'experience',
]
const stamp = '2026-12-28'
const versions = {
  paperclip: 'v2026.1221.0',
  openCompany: 'e025647389ebaaba5cbc0117d2c0a4cc7fc41720',
  runOrgs: '8f4b2260c66e7698bb04d45f47bdddff4c4b8b9f',
}
const compatible = {
  verified: ['component-test', 'workflow-test'],
  documented: ['source', 'documentation'],
  experimental: ['source', 'documentation'],
  partial: ['source', 'documentation', 'static-check'],
  'not-found': ['inventory'],
  unknown: ['unconfirmed'],
}
const evidence = z
  .strictObject({
    status: z.enum(Object.keys(compatible)),
    method: text,
    sources: list,
    version: text,
    observedAt: z.literal(stamp),
    limitations: list,
  })
  .refine((item) => compatible[item.status].includes(item.method), 'Mismatched evidence method')
const capability = z.strictObject({
  id,
  name: text,
  category: z.enum(categories),
  description: text,
  paperclip: evidence,
  openCompany: evidence,
  runOrgs: evidence,
  businessValue: rating,
  implementationComplexity: rating,
  strategicImportance: rating,
  dependencies: z.array(id),
  implementationPlan: list,
  acceptanceCriteria: list,
  priority: z.enum(['P0', 'P1', 'P2', 'P3']),
  status: z.enum(['missing', 'partial', 'implemented', 'verified', 'blocked', 'intentionally-excluded']),
})

function validate(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]))
  assert.equal(byId.size, rows.length, 'Duplicate capability ID')
  for (const category of categories)
    assert(
      rows.some((row) => row.category === category),
      'Missing ' + category,
    )
  const seen = new Set()
  const pending = new Set()
  function visit(key) {
    if (seen.has(key)) return
    assert(!pending.has(key), 'Circular dependency at ' + key)
    const record = byId.get(key)
    assert(record, 'Unknown dependency ' + key)
    pending.add(key)
    for (const dep of record.dependencies) visit(dep)
    pending.delete(key)
    seen.add(key)
  }
  for (const item of rows) {
    assert.equal(new Set(item.dependencies).size, item.dependencies.length, item.id)
    visit(item.id)
    assert.equal(item.status === 'verified', item.runOrgs.status === 'verified', item.id)
    for (const [product, version] of Object.entries(versions)) {
      const record = item[product]
      assert.equal(record.version, version, item.id + ' baseline')
      for (const source of record.sources) {
        const [path, anchor] = source.split('#')
        const file = resolve(base, path)
        assert(file.startsWith(root + sep), 'Expect a repository evidence path')
        const content = readFileSync(file, 'utf8')
        assert(content.trim(), 'Empty evidence file ' + source)
        if (anchor) {
          const headings = [...content.matchAll(/^## (.+)$/gm)].map((m) => m[1].toLowerCase().replaceAll(' ', '-'))
          assert(headings.includes(anchor), 'Missing evidence section ' + source)
        }
      }
    }
  }
}

function render(rows) {
  const out = [
    '# Competitive capability matrix',
    '',
    'Observed ' +
      stamp +
      ' · RunOrgs baseline `8f4b226` · [Current implementation](../implementation/COMPETITIVE-PARITY.md)',
    '',
    'Read [the method](methodology.md) for the evidence scale. The links identify the basis for each finding. A source review can establish that code exists. A workflow test applies only within its recorded limits. [The full records](capabilities.json) include limitations, dependencies, implementation steps and acceptance criteria.',
    '',
    'The three scores give owner value, implementation complexity and strategic importance on a 1–5 scale. Priority is a sequencing recommendation.',
    '',
  ]
  const link = (info) => {
    const label = info.status === 'documented' || info.status === 'verified' ? info.method : info.status
    return '[' + label + '](' + info.sources[0] + ')'
  }
  for (const category of categories) {
    out.push(
      '## ' + category[0].toUpperCase() + category.slice(1),
      '',
      '| Capability | Paperclip | OpenCompany | RunOrgs evidence | Baseline status | Scores | Priority |',
      '| --- | --- | --- | --- | --- | --- | --- |',
    )
    for (const r of rows.filter((row) => row.category === category)) {
      const scores = [r.businessValue, r.implementationComplexity, r.strategicImportance].join('/')
      out.push(
        '| ' +
          [r.name, link(r.paperclip), link(r.openCompany), link(r.runOrgs), r.status, scores, r.priority].join(
            ' | ',
          ) +
          ' |',
      )
    }
    out.push('')
  }
  return out.join('\n')
}

const options = process.argv.slice(2)
assert(options.length === 0 || (options.length === 1 && options[0] === '--write'), 'Only --write is supported')
const rows = z
  .array(capability)
  .min(1)
  .parse(JSON.parse(readFileSync(resolve(base, 'capabilities.json'), 'utf8')))
validate(rows)
const expected = await format(render(rows), { parser: 'markdown', printWidth: 115 })
const output = resolve(base, 'capability-matrix.md')
if (options[0] === '--write') writeFileSync(output, expected)
assert.equal(readFileSync(output, 'utf8') === expected, true, 'Refresh the matrix with --write')
console.log(rows.length, 'capabilities checked, including evidence, dependencies and rendered matrix')
