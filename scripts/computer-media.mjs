// Convert only the reviewed test captures. Do not copy the ledger, profiles or raw model logs.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const source = process.argv[2]
assert.match(source ?? '', /^qa\/computer-acceptance-[a-f0-9]{8}\/?$/)
assert.ok(process.argv.includes('--reviewed'), 'Review the synthetic screenshots before updating documentation.')
const proof = JSON.parse(await readFile(join(source, 'evidence.json'), 'utf8'))
assert.equal(proof.passed, true)
for (const [label, file] of Object.entries({
  delegation: '01-delegation',
  reader: '03-browser',
  control: '05-owner-edit',
  review: '06-handoff',
  shared: '07-shared',
  draft: '08-draft',
  restored: '10-restored-sofia',
  grid: '10-restored',
})) {
  const image = await readFile(join(source, file + '.png'))
  const screen = proof.screens.find((entry) => entry.file === file + '.png')
  assert.equal(createHash('sha256').update(image).digest('hex'), screen.sha256)
  await sharp(image)
    .webp({ lossless: true })
    .toFile('docs/media/computer-' + label + '.webp')
}
await sharp('qa/computer-files-calc.png').webp({ lossless: true }).toFile('docs/media/computer-files.webp')
