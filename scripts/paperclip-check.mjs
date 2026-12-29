/**
 * Exercise a disposable, local-only Paperclip 2026.1221.0 board. Creates one
 * synthetic company. No model, agent registration or external action.
 */
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { createPaperclipJournal } from '../desktop/service/paperclip.mjs'

const [mode, origin] = process.argv.slice(2)
if (!['--create-synthetic-company', '--prepare-live-test'].includes(mode) ||
    !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin)) {
  throw Error('Use --create-synthetic-company or --prepare-live-test with http://127.0.0.1:PORT on a disposable board.')
}

async function api(path, data) {
  const result = await fetch(origin + '/api' + path, {
    method: data ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined,
  })
  assert.ok(result.ok, 'Board responded with HTTP ' + result.status)
  return result.json()
}

const { id: companyId } = await api('/companies', { name: 'Forma Studio · disposable journal check' })
assert.match(companyId, /^[a-f0-9-]{36}$/i)
if (mode === '--prepare-live-test') {
  console.log('Created an empty test board. Run this command from the repository root with local Hermes and Ollama available.')
  console.log('RUNORGS_PAPERCLIP_URL=' + origin + ' RUNORGS_PAPERCLIP_COMPANY_ID=' + companyId + ' node tests/live.mjs')
  process.exit(0)
}
const settings = { companyId, workspaceId: randomUUID(), baseUrl: origin }
const journal = createPaperclipJournal(settings)
const task = { id: randomUUID(), title: 'Draft an estimate', employee: { name: 'Mia' } }
const record = await journal.start(task)
assert.equal(record.status, 'backlog')
assert.deepEqual(await journal.start(task), record)
const reopened = createPaperclipJournal(settings)
assert.deepEqual(await reopened.recover(task), record)
const job = { ...task, issueId: record.issueId }
await assert.rejects(journal.finish({ ...job, artifacts: [] }))
assert.equal((await reopened.recover(task)).status, 'backlog')
job.artifacts = [
  { name: 'Q-104.txt', content: 'Bloom Dental\nWebsite refresh\n\nDraft only · USD 2,000.00' },
  { name: 'Source.txt', content: 'Synthetic scope from the acceptance fixture.' },
]
const done = await journal.finish(job)
assert.equal(done.status, 'done')
assert.deepEqual(await reopened.finish(job), done)
assert.deepEqual(await reopened.recover(task), done)
const path = '/issues/' + done.issueId + '/documents/' + done.documentKey
const doc = await api(path)
assert.equal(createHash('sha256').update(doc.body).digest('hex'), done.digest)
assert.match(doc.body, /Bloom Dental/)
assert.match(doc.body, /Source\.txt/)
assert.equal((await api(path + '/revisions')).length, 1)
const cancel = { ...task, id: randomUUID() }
const second = await journal.start(cancel)
assert.notEqual(second.issueId, done.issueId)
assert.equal((await reopened.stop(cancel)).status, 'cancelled')
await assert.rejects(journal.finish({ ...cancel, issueId: second.issueId, artifacts: job.artifacts }))
assert.equal((await api('/companies/' + companyId + '/issues')).length, 2)
assert.equal((await api('/companies/' + companyId + '/heartbeat-runs')).length, 0)
console.log('Verified one draft snapshot, one cancellation and zero board runs.')
console.log('Synthetic company', companyId, '· document', path, '· SHA-256', done.digest)
