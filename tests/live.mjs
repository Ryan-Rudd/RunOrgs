// Opt-in. Set RUNORGS_PAPERCLIP_URL and RUNORGS_PAPERCLIP_COMPANY_ID to an
// empty, disposable local board. This creates an unassigned issue on that board.
// No renderer mocks, no imported production workspaces and no provider credentials.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { Service } from '../desktop/service/service.mjs'
import { pricing, renderProposal } from '../desktop/service/quote.mjs'
import { paperclipForWorkspace } from '../desktop/service/paperclip.mjs'

const { RUNORGS_PAPERCLIP_URL: base, RUNORGS_PAPERCLIP_COMPANY_ID: board } = process.env
assert.match(base ?? '', /^http:\/\/127\.0\.0\.1:\d+$/, 'Supply a disposable local Paperclip URL.')
assert.match(board ?? '', /^[a-f\d-]{36}$/i, 'Supply its company ID.')
assert.ok(!process.env.RUNORGS_PAPERCLIP_TOKEN, 'Use an isolated local test instance without a token.')
const get = async path => {
  const res = await fetch(base + '/api/' + path, { redirect:'error', signal:AbortSignal.timeout(12000) })
  if (!res.ok) throw Error('Paperclip returned ' + res.status + ' while reading ' + path)
  return res.json()
}
const list = path => get('companies/' + board + '/' + path)
const baseline = await list('issues')
assert.ok(Array.isArray(baseline))
assert.deepEqual(await list('heartbeat-runs'), [])
if (baseline.length) assert.ok(baseline.every(x => /^Forma Studio · (Five proposals|Second review) \(integration fixture\)$/.test(x.title) && x.kvLabels?.runorgs), 'Use a disposable test board only.')
const config = { root:await mkdtemp(join(tmpdir(),'runorgs-live-')), key:randomBytes(32) }
const model='llama3.2:1b'
const start = Date.now()
let service = new Service(config)
const org = () => service.snapshot().org
const print = (...items) => console.log(((Date.now()-start)/1000).toFixed(1)+' s', ...items)
try {
  const {id} = await service.call('org.create',{name:'Forma Studio'})
  process.env.RUNORGS_PAPERCLIP_WORKSPACE_ID = id
  assert.ok(paperclipForWorkspace(id))
  const name = 'Forma Studio.csv'
  const text = await readFile(new URL('../specification/fixtures/' + name,import.meta.url),'utf8')
  const csv = await service.call('import.stage',{name,text})
  const preview = await service.call('import.preview',{id:csv.id})
  assert.deepEqual([preview.added,preview.skipped,preview.rejected],[5,1,0])
  const {leadIds} = await service.call('import.commit',{id:csv.id,token:preview.token})
  assert.equal(new Set(leadIds).size,5)
  print('5 leads · 1 duplicate skipped')
  assert.ok((await service.call('model.probe',{model})).ok)
  print('Hermes connected to',model)
  const request={ requestKey:randomUUID(), title:'Forma Studio · Five proposals (integration fixture)',
    instruction:'Draft proposals for these five leads. Keep at least a 40% margin. Do not send anything.',
    leadIds,employeeId:org().employees[0].id,minimum:4000,strict:false }
  const job = await service.call('job.create',request)
  assert.deepEqual(await service.call('job.create',request),job)
  let status=''
  while (Date.now()-start<900000) {
    const j=org().jobs[0]
    const label=[j.status,j.progress,j.error].filter(Boolean).join(' · ')
    if (label!==status) { print(label);status=label }
    if (!service.runner.running.size && !['queued','running','stopping'].includes(j.status)) break
    await wait(300)
  }
  const {jobs,quotes}=org()
  assert.equal(jobs.length,1)
  const j=jobs[0]
  assert.equal(j.status,'completed',j.error)
  assert.equal(j.journal.pending,false)
  assert.equal(j.journal.status,'done')
  assert.equal(j.artifacts.length,5)
  assert.equal(quotes.length,5)
  assert.equal(new Set(quotes.map(q=>q.body)).size,5)
  assert.deepEqual(new Set(quotes.map(q=>q.leadId)), new Set(leadIds))
  for(const q of quotes) {
    print(q.company, q.price, pricing(q).margin, q.body)
    assert.notEqual(q.body,q.brief)
    assert.equal(q.approved,false)
    assert.ok(j.artifacts.some(f=>f.name===q.id+'.txt' && f.content.includes(q.body)))
  }
  const issues=quotes.filter(q=>!pricing(q).passes)
  assert.equal(issues.length,1)
  const q=issues[0]
  assert.equal(q.company,'Bloom Dental')
  const {id:reviewer}=await service.call('team.hire',{name:'Daniel',role:'Pricing review',
    instructions:'Compare assigned proposals with supplied lead scope and exact margin policy. Give clear, brief feedback only.'})
  await service.call('team.access',{id:reviewer,version:1,draft:true,leadIds:[q.leadId],maxLeads:1})
  const reviewRequest={requestKey:randomUUID(),title:'Forma Studio · Second review (integration fixture)',
    instruction:'Review this proposal for scope and pricing. Do not send anything.',
    review:{quoteId:q.id,version:q.version,sourceVersion:q.sourceVersion},leadIds:[],employeeId:reviewer}
  const reviewJob=await service.call('job.create',reviewRequest)
  assert.deepEqual(await service.call('job.create',reviewRequest),reviewJob)
  while(service.runner.running.size && Date.now()-start<900000) await wait(250)
  const second=org().jobs.find(job=>job.id===reviewJob.id)
  assert.equal(second.status,'completed',second.error)
  assert.equal(second.journal.pending,false)
  assert.equal(second.journal.status,'done')
  assert.equal(second.quoteIds.length,0)
  assert.equal(org().quotes.length,5)
  assert.equal(org().quotes.find(x=>x.id===q.id).approved,false)
  assert.ok(second.result?.trim())
  print('Daniel’s review',second.result)
  const ref = {id:q.id,version:q.version}
  await assert.rejects(service.call('quote.approve',ref), /minimum margin/)
  const saved=await service.call('quote.save',{...ref,price:pricing(q).minimumPrice,body:q.body})
  await service.call('quote.approve',{...saved,reviewedText:true})
  service.close()
  service = new Service(config)
  const reopened = org().quotes.find(x=>x.id===q.id)
  assert.equal(reopened.price,200000)
  assert.equal(reopened.approved,true)
  assert.match(renderProposal(reopened,org()),/\$2,000\.00/)
  assert.deepEqual(await service.call('job.create',request),job)
  assert.equal(org().jobs.length,2)
  await assert.rejects(service.call('job.create',{...reviewRequest,requestKey:randomUUID()}),/latest saved version/)
  assert.equal(org().jobs.find(x=>x.id===second.id).result,second.result)
  const {pending,...receipt}=j.journal
  assert.deepEqual(await paperclipForWorkspace(id).recover({id:j.attemptId}),receipt)
  const doc=await get('issues/'+receipt.issueId+'/documents/runorgs-output')
  assert.equal(createHash('sha256').update(doc.body).digest('hex'),receipt.digest)
  for (const artifact of j.artifacts) assert.ok(doc.body.includes(artifact.name))
  const {pending:reviewPending,...reviewReceipt}=second.journal
  assert.deepEqual(await paperclipForWorkspace(id).recover({id:second.attemptId}),reviewReceipt)
  assert.equal((await list('issues')).length,baseline.length+2)
  assert.deepEqual(await list('heartbeat-runs'),[])
  print('PASS · 5 drafts · separate review · one exception corrected and approved · reopened · 2 journal issues · 0 board wakeups',receipt.identifier,reviewReceipt.identifier)
} finally {
  service.close()
  await rm(config.root,{recursive:true,force:true})
}
