import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { createPaperclipJournal, paperclipForWorkspace } from '../desktop/service/paperclip.mjs'

const options = { baseUrl: 'http://127.0.0.1:46295/api', companyId: randomUUID(), workspaceId: randomUUID() }
const input = { id: randomUUID(), title: 'Draft an estimate', employee: { name: 'Mia' } }
const files = [{ name: 'Bloom Dental', content: 'Website redesign for a local dental practice.' }]

function board(t) {
  const db = { issue: null, doc: null, methods: [], failAfter: '', key: '' }
  t.mock.method(globalThis, 'fetch', async (url, { method, body, redirect }) => {
    assert.equal(redirect, 'error')
    const { pathname, searchParams } = new URL(url)
    const changes = body && JSON.parse(body)
    let receipt
    db.methods.push(method)
    if (method === 'POST') {
      assert.equal(changes.assigneeAgentId, undefined)
      assert.equal(changes.status, 'backlog')
      assert.equal(changes.scope, 'board')
      if (db.issue) assert.equal(changes.idempotencyKey, db.key)
      db.key = changes.idempotencyKey
      receipt = db.issue ??= { id: randomUUID(), identifier: 'FOR-1', companyId: options.companyId, ...changes }
    } else if (pathname.endsWith('/issues')) {
      receipt = db.issue && searchParams.get('kvLabel') === 'runorgs=' + db.issue.kvLabels.runorgs ? [db.issue] : []
    } else if (pathname.endsWith('/documents/runorgs-output')) {
      if (method === 'PUT') {
        assert.equal(db.issue.status, 'backlog')
        assert.equal(db.doc, null)
        db.doc = changes
      }
      if (!db.doc) return new Response(null, { status: 404 })
      receipt = db.doc
    } else {
      if (method === 'PATCH') {
        if (changes.status === 'done') assert.ok(db.doc?.body)
        Object.assign(db.issue, changes, { kvLabels: { ...db.issue.kvLabels, ...changes.kvLabels } })
      }
      receipt = db.issue
    }
    if (method === db.failAfter) {
      db.failAfter = ''
      throw Error('lost response')
    }
    return Response.json(receipt)
  })
  return db
}

test('workspace binding is opt-in and rejects credentials in URLs, external servers and malformed IDs', () => {
  const env = {
    RUNORGS_PAPERCLIP_URL: options.baseUrl, RUNORGS_PAPERCLIP_COMPANY_ID: options.companyId,
    RUNORGS_PAPERCLIP_WORKSPACE_ID: options.workspaceId,
  }
  assert.ok(paperclipForWorkspace(options.workspaceId, env))
  assert.equal(paperclipForWorkspace(randomUUID(), env), null)
  assert.equal(paperclipForWorkspace(options.workspaceId, {}), null)
  for (const baseUrl of ['https://example.org', 'http://token@localhost', 'http://127.0.0.1/?token=x']) {
    assert.throws(() => createPaperclipJournal({ ...options, baseUrl }), { code: 'PAPERCLIP_CONFIG' })
  }
  assert.throws(() => createPaperclipJournal({ ...options, companyId: '../another' }))
})

test('lost create and document responses recover without issuing another write', async t => {
  const db = board(t)
  db.failAfter = 'POST'
  await assert.rejects(createPaperclipJournal(options).start(input), { code: 'PAPERCLIP_UNAVAILABLE' })
  const app = createPaperclipJournal(options)
  const started = await app.start(input)
  assert.deepEqual(await app.recover(input), started)
  const finish = { ...input, ...started, artifacts: files }
  db.failAfter = 'PUT'
  await assert.rejects(app.finish(finish))
  assert.equal(db.issue.status, 'backlog')
  db.failAfter = 'PATCH'
  await assert.rejects(app.finish(finish))
  const reopened = createPaperclipJournal(options)
  const receipt = await reopened.recover(input)
  assert.equal(receipt.status, 'done')
  assert.match(receipt.digest, /^[0-9a-f]{64}$/)
  assert.deepEqual(await reopened.finish(finish), receipt)
  assert.deepEqual(await reopened.stop(finish), receipt)
  assert.deepEqual(db.methods.filter(m => m !== 'GET'), ['POST', 'PUT', 'PATCH'])
  assert.ok(db.doc.body.includes(files[0].content))
})

test('concurrent retries converge. Cancelled attempts cannot reopen or complete', async t => {
  const db = board(t)
  const app = createPaperclipJournal(options)
  const records = await Promise.all([app.start(input), createPaperclipJournal(options).start(input)])
  assert.deepEqual(records[0], records[1])
  assert.equal(db.methods.filter(m => m === 'POST').length, 1)
  const job = { ...input, ...records[0], artifacts: files }
  assert.equal((await app.stop(input)).status, 'cancelled')
  assert.equal((await app.stop(job)).status, 'cancelled')
  assert.equal((await app.start(input)).status, 'cancelled')
  await assert.rejects(app.finish(job))
  assert.equal(db.doc, null)
})

test('reject wrong tenant, task substitution, external assignment, missing or changed document', async t => {
  const db = board(t)
  const app = createPaperclipJournal(options)
  const request = { ...input, ...await app.start(input), artifacts: files }
  await assert.rejects(app.finish({ ...request, id: randomUUID() }))
  await assert.rejects(app.finish({ ...request, artifacts: [] }))
  db.issue.companyId = randomUUID()
  await assert.rejects(app.finish(request))
  db.issue.companyId = options.companyId
  db.issue.assigneeAgentId = randomUUID()
  await assert.rejects(app.finish(request))
  db.issue.assigneeAgentId = null
  assert.equal(db.doc, null)
  db.doc = { body: 'Unrelated draft' }
  await assert.rejects(app.finish(request))
  assert.equal(db.issue.status, 'backlog')
  db.doc = null
  await app.finish(request)
  await assert.rejects(app.finish({ ...request, artifacts: [{ ...files[0], content: 'Different' }] }))
  db.doc.body = 'Edited'
  await assert.rejects(app.recover(input))
  db.doc = null
  await assert.rejects(app.recover(input))
})

test('abort never starts a request, and board errors never reflect response secrets', async t => {
  const app = createPaperclipJournal(options)
  const handler = t.mock.method(globalThis, 'fetch', async () => new Response('private contents', { status: 403 }))
  for (const method of ['start','finish','stop','recover']) {
    await assert.rejects(app[method]({ ...input, signal: AbortSignal.abort() }), { name: 'AbortError' })
  }
  assert.equal(handler.mock.callCount(), 0)
  await assert.rejects(app.start(input), error => error.code === 'PAPERCLIP_DENIED' && !error.message.includes('private contents'))
})

test('a reused attempt with another instruction or employee fails before dispatch', async t => {
  const db = board(t)
  const journal = createPaperclipJournal(options)
  await journal.start(input)
  await assert.rejects(journal.start({ ...input, title: 'Different' }), /different request/)
  await assert.rejects(journal.start({ ...input, employee: { name: 'Olivia' } }), /different request/)
  assert.deepEqual(db.methods.filter(m => m !== 'GET'), ['POST'])
})

test('an unresponsive connection has a deadline', async t => {
  const keepAlive = setTimeout(() => {}, 500)
  t.after(() => clearTimeout(keepAlive))
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  const journal = createPaperclipJournal({ ...options, timeoutMs: 20 })
  await assert.rejects(journal.start(input), { name: 'TimeoutError' })
})

test('a cancelled waiter can exit without letting another operation skip the current writer', async t => {
  const gate = Promise.withResolvers()
  const handler = t.mock.method(globalThis, 'fetch', async () => {
    await gate.promise
    return Response.json([])
  })
  const journal = createPaperclipJournal(options)
  const first = journal.recover(input)
  const abort = new AbortController()
  const second = journal.recover({ ...input, signal: abort.signal })
  abort.abort()
  await assert.rejects(second, { name: 'AbortError' })
  const third = journal.recover(input)
  assert.equal(handler.mock.callCount(), 1)
  gate.resolve()
  assert.deepEqual(await Promise.all([first, third]), [null, null])
  assert.equal(handler.mock.callCount(), 2)
})
