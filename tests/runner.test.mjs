// Real Service, Runner, policy checks and encrypted SQLite workspace. Worker,
// model probe and journal are injected test doubles. No model or account calls.
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as settle } from 'node:timers/promises'
import { Service } from '../desktop/service/service.mjs'

async function fixture(t, journal = null) {
  const root = mkdtempSync(join(tmpdir(), 'runorgs-runner-'))
  const key = randomBytes(32)
  const calls = []
  // Tests decide exactly when a worker acknowledges a stop or returns a
  // result. An aborted call may still return a late response.
  const worker = args => new Promise((resolve, reject) => {
    calls.push({ ...args, resolve, reject })
  })
  const model = { probe: async () => ({ ok: true }) }
  const open = () => new Service({ root, key, model, worker, journal: () => journal })
  let service = open()
  const call = (...args) => service.call(...args)
  const state = () => service.snapshot().org
  const job = id => state().jobs.find(j => j.id === id)
  const start = async (employeeId, values = {}) => (await call('job.create', {
    employeeId, instruction: 'Prepare a draft. Keep it internal.', leadIds: [], ...values,
  })).id
  const hire = async name => (await call('team.hire', {
    name, role: 'Pricing', instructions: 'Check arithmetic.',
  })).id
  const addLead = company => call('business.lead', {
    company, contact: randomUUID()+'@buyer.example', brief: 'Refresh information page.', source: 'Estimate E-22',
    cost: 120000, price: 150000,
  })
  const restart = () => {
    service.close()
    service = open()
  }
  const createCompany = async name => {
    await call('org.create', { name })
    await call('model.probe', { model: 'synthetic-local-model' })
    return state().employees[0].id
  }
  t.after(async () => {
    service.close()
    for (const c of calls) c.resolve([])
    await settle()
    rmSync(root, { recursive: true, force: true })
  })
  const mia = await createCompany('Synthetic agency')
  return { calls, call, state, job, start, hire, addLead, restart, createCompany, mia }
}

test('different employees work concurrently, one writer per employee, three live attempts maximum', async t => {
  const { calls, call, job, start, hire, mia } = await fixture(t)
  const james = await hire('James')
  const daniel = await hire('Daniel')
  const alex = await hire('Alex')
  await call('team.note', { id: mia, version: 1, operation: 'save', text: 'Mia only' })
  const first = await start(mia)
  const second = await start(mia)
  const third = await start(james)
  const fourth = await start(daniel)
  const fifth = await start(alex)
  assert.deepEqual(calls.map(c => c.employee.id), [mia, james, daniel])
  assert.equal(calls[0].employee.memory[0].text, 'Mia only')
  assert.equal(calls[1].employee.memory.length, 0)
  assert.deepEqual([first, second, third, fourth, fifth].map(id => job(id).status),
    ['running', 'queued', 'running', 'running', 'queued'])
  calls[1].resolve([{ body: 'Research returned' }])
  await settle()
  assert.equal(job(second).status, 'queued')
  assert.equal(calls[3].employee.id, alex)
  calls[0].resolve([{ body: 'Initial draft' }])
  await settle()
  assert.equal(calls[4].employee.id, mia)
  assert.equal(job(first).result, 'Initial draft')
  for (const c of calls.slice(2)) c.resolve([{ body: c.employee.name }])
  await settle()
  assert.equal(new Set(calls.map(c => c.requestId)).size, 5)
  assert.ok([first, second, third, fourth, fifth].every(id => job(id).status === 'completed'))
})

test('stop waits for acknowledgement, discards a late output and retries only the selected attempt', async t => {
  const { calls, call, job, start, mia, state } = await fixture(t)
  const id = await start(mia)
  const oldAttempt = job(id).attemptId
  const queued = await start(mia)
  await call('job.stop', { id: queued })
  assert.equal(job(queued).status, 'stopped')
  await call('job.stop', { id })
  assert.equal(job(id).status, 'stopping')
  assert.equal(calls[0].signal.aborted, true)
  await assert.rejects(call('job.retry', { id }))
  calls[0].resolve([{ body: 'obsolete' }])
  await settle()
  assert.equal(job(id).status, 'stopped')
  assert.ok(!job(id).artifacts && !job(id).result)
  assert.equal(calls.length, 1)
  await call('job.retry', { id })
  assert.notEqual(job(id).attemptId, oldAttempt)
  assert.equal(job(id).attempts[0].id, oldAttempt)
  assert.equal(job(id).attempts[0].status, 'stopped')
  calls[1].resolve([{ body: 'Reviewable answer' }])
  await settle()
  assert.equal(job(id).result, 'Reviewable answer')
  assert.equal(job(id).artifacts[0].digest, createHash('sha256').update(JSON.stringify('Reviewable answer')).digest('hex'))
  await assert.rejects(call('job.retry', { id }))
  assert.equal(state().events.filter(e => e.type === 'job.completed' && e.objectId === id).length, 1)
})

test('revoking a lead stops affected queued and running jobs without interrupting another employee', async t => {
  const { calls, call, job, start, mia, hire, addLead, state } = await fixture(t)
  const james = await hire('James')
  const lead = await addLead('Bloom Dental')
  const payload = { leadIds: [lead.id] }
  const a = await start(mia, payload)
  const b = await start(mia, payload)
  const c = await start(james)
  await call('team.access', { id: mia, version: 1, draft: true, maxLeads: 1, leadIds: [] })
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(calls[1].signal.aborted, false)
  assert.equal(job(b).status, 'stopped')
  calls[0].resolve([{ leadId: lead.id, body: 'Old scope' }])
  calls[1].resolve([{ body: 'Unaffected' }])
  await settle()
  assert.equal(job(a).status, 'stopped')
  assert.equal(job(c).status, 'completed')
  assert.equal(state().quotes.length, 0)
  await assert.rejects(call('job.retry', { id: a }), /permissions/)
  await assert.rejects(start(mia, payload), /permissions/)
  assert.equal(calls.length, 2)
})

test('lost journal finish acknowledgement survives restart, reconciles the same artifact, never repeats the job', async t => {
  const issueId = randomUUID()
  const starts = [], finishes = []
  const board = {
    async start(request) {
      starts.push(request.id)
      return { issueId, identifier: 'FOR-1', status: 'backlog' }
    },
    async finish(request) {
      finishes.push(request)
      if (finishes.length === 1) throw Error('Acknowledgement lost after recording result')
      return { issueId, identifier: 'FOR-1', status: 'done' }
    },
  }
  const { calls, call, start, mia, job, restart, state } = await fixture(t, board)
  const id = await start(mia)
  await settle()
  calls[0].resolve([{ body: 'Persist once' }])
  await settle()
  assert.equal(job(id).status, 'completed')
  assert.equal(job(id).journal.pending, true)
  assert.ok(state().events.some(e => e.type === 'paperclip.pending'))
  restart()
  assert.equal(job(id).result, 'Persist once')
  await assert.rejects(call('job.retry', { id }))
  await call('job.sync', { id })
  assert.equal(job(id).journal.pending, false)
  assert.equal(job(id).journal.status, 'done')
  assert.deepEqual(starts, [job(id).attemptId])
  assert.equal(finishes.length, 2)
  assert.equal(finishes[0].issueId, issueId)
  assert.equal(finishes[0].id, job(id).attemptId)
  assert.deepEqual(finishes[0], finishes[1])
  await assert.rejects(call('job.sync', { id }))
  assert.equal(calls.length, 1)
})

test('a lost issue creation receipt blocks retry until reconciliation and never starts the original worker', async t => {
  const starts = [], stops = []
  const board = {
    async start({ id }) {
      starts.push(id)
      if (starts.length === 1) throw Error('Journal issue created but response lost')
      return { issueId: randomUUID(), identifier: 'FOR-2', status: 'backlog' }
    },
    async stop({ id }) {
      stops.push(id)
      if (stops.length === 1) throw Error('Journal unavailable')
      return { status: 'cancelled', issueId: randomUUID() }
    },
    async finish({ issueId }) { return { status: 'done', issueId } },
  }
  const { calls, call, start, mia, job } = await fixture(t, board)
  const id = await start(mia)
  await settle()
  assert.equal(job(id).status, 'failed')
  assert.equal(job(id).journal.pending, true)
  assert.equal(calls.length, 0)
  await assert.rejects(call('job.retry', { id }), /reconcile/i)
  await call('job.sync', { id })
  assert.deepEqual(stops, [starts[0], starts[0]])
  await call('job.retry', { id })
  await settle()
  assert.notEqual(starts[0], starts[1])
  assert.equal(calls.length, 1)
  calls[0].resolve([{ body: 'Only the new attempt ran' }])
  await settle()
  assert.equal(job(id).journal.status, 'done')
  assert.equal(job(id).attempts[0].journal.status, 'cancelled')
})

test('restart fences late writes and never replays interrupted or queued assignments', async t => {
  const { calls, call, start, job, mia, restart, state } = await fixture(t)
  const id = await start(mia)
  const other = await start(mia)
  restart()
  assert.ok(calls[0].signal.aborted)
  calls[0].resolve([{ body: 'Late from the old process' }])
  await settle()
  for (const ref of [id, other]) {
    assert.equal(job(ref).status, 'stopped')
    assert.ok(!job(ref).result)
    assert.equal(state().events.filter(e => e.type === 'job.interrupted' && e.objectId === ref).length, 1)
  }
  assert.equal(calls.length, 1)
  await call('job.retry', { id })
  calls[1].resolve([{ body: 'Fresh result' }])
  await settle()
  assert.equal(job(id).result, 'Fresh result')
  assert.equal(job(other).status, 'stopped')
})

test('company switching denies stale requests, foreign people, jobs and leads while an earlier run finishes', async t => {
  const { calls, call, start, job, mia, addLead, createCompany, state } = await fixture(t)
  const firstCompany = state().id
  const lead = await addLead('Example Dental')
  const id = await start(mia, { leadIds: [lead.id] })
  const secondEmployee = await createCompany('Separate company')
  await assert.rejects(call('job.stop', { id }, firstCompany), /company changed/)
  await assert.rejects(call('job.stop', { id }))
  await assert.rejects(start(mia))
  await assert.rejects(start(secondEmployee, { leadIds: [lead.id] }))
  await assert.rejects(call('team.note', { id: mia, operation: 'save', text: 'Wrong organization', version: 1 }))
  calls[0].resolve([{ leadId: lead.id, body: 'Only in the first company.' }])
  await settle()
  assert.equal(state().quotes.length, 0)
  assert.equal(state().jobs.length, 0)
  assert.equal(calls.length, 1)
  await call('org.switch', { id: firstCompany })
  assert.equal(job(id).status, 'completed')
  assert.equal(state().quotes[0].body, 'Only in the first company.')
  assert.deepEqual(state().employees[0].memory, [])
})

test('invalid output rolls back the entire draft set and a corrected retry saves each quote once', async t => {
  const { calls, call, start, job, mia, addLead, state } = await fixture(t)
  const [a, b] = [await addLead('Bloom Dental'), await addLead('Northline Roofing')]
  const key = randomUUID()
  const payload = { leadIds: [a.id, b.id], requestKey: key }
  const id = await start(mia, payload)
  assert.equal(await start(mia, payload), id)
  await assert.rejects(start(mia, { ...payload, instruction: 'Different content' }))
  const first = { leadId: a.id, body: 'A saved draft' }
  const second = { leadId: b.id, body: 'B saved draft' }
  const malformed = [null, [], [first], [first, first], [first, { ...second, body: '' }], [first, { ...second, body: 'x'.repeat(16001) }]]
  const counter = state().nextQuote
  for (const invalid of malformed) {
    calls.at(-1).resolve(invalid)
    await settle()
    assert.equal(job(id).status, 'failed')
    assert.equal(state().quotes.length, 0)
    assert.equal(state().nextQuote, counter)
    assert.deepEqual(job(id).quoteIds, [])
    assert.ok(!job(id).artifacts)
    await call('job.retry', { id })
  }
  calls.at(-1).resolve([second, first])
  await settle()
  assert.equal(job(id).status, 'completed')
  assert.equal(job(id).quoteIds.length, 2)
  assert.equal(new Set(job(id).quoteIds).size, 2)
  assert.equal(state().quotes.find(q => q.leadId === a.id).body, first.body)
  assert.ok(state().quotes.every(q => !q.approved && q.minimum === 4000))
  assert.equal(await start(mia, payload), id)
  assert.equal(state().quotes.length, 2)
  assert.equal(calls.length, malformed.length + 1)
})

test('handoff of a stopped review rejects its author, missing grant and stale version before changing ownership', async () => {
  const { company } = await import('../desktop/service/company.mjs')
  const { context } = await import('../desktop/service/store.mjs')
  const { teamCommand } = await import('../desktop/service/team.mjs')
  const { buildQuote } = await import('../desktop/service/quote.mjs')
  const org = company({ name: 'Synthetic review workspace' })
  const ctx = context(org)
  const [author] = org.employees
  for (const name of ['Daniel', 'Alex']) {
    teamCommand(org, 'team.hire', { name, role:'Reviewer', instructions:'Check scope.' }, ctx)
  }
  const [,first,second] = org.employees
  const lead = {id: 'L1', company:'Bloom Dental', version:1, brief:'Website', source:'E22', cost:120000, price:200000, currency:'USD'}
  org.leads.push(lead)
  org.jobs.push({ id:'original', employeeId:author.id, status:'completed' })
  const quote = buildQuote({id:'Q1', jobId:'original', lead, body:'Revise site.', now:ctx.now})
  org.quotes.push(quote)
  const review = {quoteId:quote.id,version:1,sourceVersion:1}
  const job = {id:'review', employeeId:first.id, leadIds:[], quoteIds:[], status:'stopped', review, updatedAt:ctx.now}
  org.jobs.push(job)
  const transfer = to => teamCommand(org,'team.handoff',{id:first.id,version:first.version,jobId:job.id,updatedAt:ctx.now,to},ctx)
  assert.throws(()=>transfer(author.id), /different active employee/)
  second.access.leadIds = []
  assert.throws(()=>transfer(second.id), /permission/)
  second.access.leadIds = [lead.id]
  quote.version++
  assert.throws(()=>transfer(second.id), /proposal changed/)
  assert.equal(job.employeeId,first.id)
  review.version = quote.version
  transfer(second.id)
  assert.equal(job.employeeId,second.id)
  assert.equal(job.status,'stopped')
})

test('company capacity applies to concurrent slots, idempotent retries and the daily cap',async t=>{
  const {calls,call,job,start,mia,hire}=await fixture(t)
  const second=await hire('Daniel')
  await assert.rejects(call('limits.save',{concurrency:4,daily:1}),/active employees/)
  await call('limits.save',{concurrency:1,daily:2})
  const requestKey=randomUUID()
  const id=await start(mia,{requestKey})
  assert.equal(await start(mia,{requestKey}),id)
  const next=await start(second)
  assert.equal(calls.length,1)
  assert.equal(job(next).status,'queued')
  await assert.rejects(start(second),/Daily assignment/)
  calls[0].resolve([{body:'Work complete.'}])
  await settle()
  assert.equal(calls.length,2)
  await call('job.stop',{id:next})
  calls[1].resolve([])
  await settle()
  await assert.rejects(call('job.retry',{id:next}),/Daily assignment/)
})
test('every generated draft requires review and an exact saved version',async t=>{
  const {calls,call,job,start,mia,addLead}=await fixture(t)
  const l=await addLead('Green')
  const id=await start(mia,{leadIds:[l.id]})
  calls[0].resolve([{leadId:l.id,body:'Rewrite your welcome page for the launch.'}])
  await settle()
  const ref={id:job(id).quoteIds[0],version:1}
  await assert.rejects(call('quote.approve',ref),/margin/)
  await call('quote.save',{...ref,body:'Review the welcome page for new clients.',price:200000})
  ref.version++
  await assert.rejects(call('quote.approve',ref),/Check the terms/)
  await assert.rejects(call('decision.batch',{items:[ref]}),/draft changed/)
  await call('quote.approve',{...ref,reviewedText:true})
})

test('pause waits for acknowledgement and resumes with a new attempt, retaining the request',async t=>{
  const {start,call,calls,mia,job}=await fixture(t)
  const id=await start(mia)
  const before=job(id)
  await call('job.pause',{id})
  assert.equal(job(id).status,'stopping')
  assert(calls[0].signal.aborted)
  calls[0].resolve([{body:'obsolete answer'}])
  await settle()
  assert.equal(job(id).status,'stopped')
  assert.equal(job(id).held,true)
  await assert.rejects(call('job.retry',{id}))
  await call('job.resume',{id})
  assert.notEqual(job(id).attemptId,before.attemptId)
  assert.equal(calls[1].instruction,calls[0].instruction)
  calls[1].resolve([{body:'current answer'}])
  await settle()
  assert.equal(job(id).result,'current answer')
  assert.equal(job(id).attempts.length,1)
})
test('snooze, read and decline never approve or send. Only reopening or editing clears a refusal',async t=>{
  const {call,state}=await fixture(t)
  await call('sample.open')
  const q=state().quotes[0],ref={id:q.id,version:q.version}
  for(const action of ['read','unread','snooze','wake','decline'])
    await call('decision.update',{...ref,action,reason:'Scope incomplete'})
  assert.equal(state().decisions[q.id].declined,true)
  assert(!state().quotes[0].approved)
  await assert.rejects(call('quote.approve',ref),/Declined/)
  await assert.rejects(call('decision.batch',{items:[ref]}))
  await call('decision.update',{...ref,action:'reopen'})
  await call('quote.approve',ref)
  assert(state().quotes[0].approved)
  assert(!state().events.some(e=>e.type.startsWith('send')))
})

test('dismissing completed work affects only the company FYI queue and survives restart',async t=>{
  const {updates}=await import('../desktop/service/updates.mjs')
  const {call,state,restart,createCompany}=await fixture(t)
  await call('sample.open')
  const sample=state()
  const [item]=updates(sample)
  assert(item)
  const refs=sample.quotes.map(q=>[q.id,q.version,q.approved])
  const sensitive=sample.events.find(e=>e.type!=='job.completed')
  await assert.rejects(call('update.dismiss',{id:sensitive.id}),/unavailable/)
  await call('update.dismiss',{id:item.id})
  await call('update.dismiss',{id:item.id})
  restart()
  assert.equal(updates(state()).length,0)
  assert.deepEqual(state().quotes.map(q=>[q.id,q.version,q.approved]),refs)
  assert.equal(state().events.filter(e=>e.type==='update.dismissed').length,1)
  assert(state().events.some(e=>e.id===item.id))
  await createCompany('Unrelated workspace')
  await assert.rejects(call('update.dismiss',{id:item.id}),/unavailable/)
})
