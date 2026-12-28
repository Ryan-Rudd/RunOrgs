// Exercise the provider's production transport with generated local documents.
// This check is independent of model quality or network availability.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const temp = await mkdtemp(join(tmpdir(), 'ro-guest-'))
const outfile = join(temp, 'docker.mjs')
await build({
  entryPoints: ['electron/runtime/dockerComputer.ts'],
  bundle: true,
  outfile,
  platform: 'node',
  format: 'esm',
})
const { DockerComputer } = await import(pathToFileURL(outfile))
const pc = new DockerComputer('runorgs-recovery-' + randomUUID())
const sheet = 'Documents/Data.ods'
const text = 'Documents/Notes.odt'
const request = (op, p = {}) => pc.request({ op, ...p })
const read = async (path) => (await request('read', { path })).content
const marker = randomUUID()
const checkpoint = randomUUID()
try {
  await pc.provision()
  await pc.start(1, 1024)
  const rows = [
    ['Review', 'Value'],
    ['Approved', marker],
  ]
  await request('spreadsheet', { name: sheet, rows })
  const writing = request('document', { name: text, text: marker })
  assert.ok((await request('frame', { width: 480 })).image.startsWith('/9j/'))
  await writing
  const draft = await read(text)
  assert.ok(draft.length > 1000)
  await pc.stop()
  await pc.snapshot(checkpoint)
  await pc.start(1, 1024)
  await request('open', { path: sheet })
  assert.deepEqual((await request('readSheet', { name: sheet })).rows, rows)
  await request('open', { path: text })
  assert.equal(await read(text), draft)
  console.log('PASS  Reopened real Calc and Writer documents after clean logout')
  await pc.stop(true)
  await pc.start(1, 1024)
  await request('open', { path: text })
  await request('open', { path: sheet })
  assert.deepEqual((await request('readSheet', { name: sheet })).rows, rows)
  console.log('PASS  Recovered after abrupt termination without a stale profile dialog')
  await request('write', { path: 'Documents/after.txt', content: Buffer.from(marker).toString('base64') })
  await pc.stop()
  await pc.restore(checkpoint)
  await pc.start(1, 1024)
  assert.equal(await read(text), draft)
  assert.ok(!(await request('list', { path: 'Documents' })).files.some((f) => f.path.endsWith('/after.txt')))
  await request('open', { path: sheet })
  assert.deepEqual((await request('readSheet', { name: sheet })).rows, rows)
  console.log('PASS  Restored the offline checkpoint and opened its real spreadsheet')
} finally {
  await pc.stop(true)
  await pc.remove([checkpoint])
  await rm(temp, { recursive: true, force: true })
}
