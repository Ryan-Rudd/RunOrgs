import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {example} from '../desktop/service/company.mjs'
import {Service} from '../desktop/service/service.mjs'
import {context} from '../desktop/service/store.mjs'
import {quoteCommand,proposalText} from '../desktop/service/quote.mjs'
import {deliveryCommand} from '../desktop/service/delivery.mjs'

const proposal={id:'Q-104',version:3}
const message=(scenario='normal')=>({
  id:'Q-104',version:4,practice:true,requestKey:randomUUID(),recipient:'buyer@bloom.example',
  sender:'quotes@forma.example',subject:'Bloom Dental proposal',body:'Please review the attached proposal.',scenario
})
const target=({id,digest,version})=>({practice:true,id,digest,version,confirm:true})
function fixture() {
  const org=example(), q=org.quotes.find(q=>q.id===proposal.id)
  const ctx=context(org)
  const quote=(c,d={})=>quoteCommand(org,'quote.'+c,{id:q.id,version:q.version,...d},ctx)
  const run=(c,d={})=>deliveryCommand(org,'delivery.'+c,d,ctx)
  quote('save',{price:200000,body:q.body})
  quote('approve',{reviewedText:true})
  return {org,q,quote,run,ctx}
}

test('approval never enqueues delivery and every transport action rejects a live company',()=>{
  const {org,run,ctx}=fixture()
  assert.equal(org.deliveries,undefined)
  ctx.actor='Mia'
  assert.throws(()=>run('preview',message()),/Only the owner/)
  delete ctx.actor
  assert.throws(()=>run('preview',{...message(),practice:false}),/External delivery is disabled/)
  org.sample=false
  for(const action of ['preview','attachment','authorize','decline','revise','check','evidence','access']) {
    assert.throws(()=>run(action,message()),/External delivery is disabled/)
  }
  assert.equal(org.deliveries,undefined)
  assert.equal(org.practiceReceipts,undefined)
})

test('practice preview restricts both addresses and requires current review and explicit confirmation',()=>{
  const {org,q,run}=fixture()
  for(const bad of [{recipient:'person@bloom.invalid'},{recipient:'a@b.example\r\nbcc:other@b.example'},
    {recipient:'a@b.example,y@c.example'},{sender:'buyer@bloom.example'},{subject:'A\r\nB'},
    {body:''},{subject:'a'.repeat(161)},{body:'a'.repeat(16001)},{version:3},{scenario:'https://example.invalid/threat'}]){
    assert.throws(()=>run('preview',{...message(),...bad}))
  }
  const request=message()
  const review=run('preview',request)
  assert.equal(review.state,'review')
  assert.deepEqual(run('preview',request),review)
  assert.throws(()=>run('preview',{...request,body:'Changed'}),/different preview/)
  assert.throws(()=>run('preview',message()),/Another review/)
  assert.equal(org.deliveries.length,1)
  assert.equal(org.practiceReceipts,undefined)
  assert.throws(()=>run('authorize',{...target(review),confirm:undefined}),/before confirming/)
  assert.throws(()=>run('authorize',{...target(review),digest:'bad'}),/Reopen/)
  for (const input of ['recipient','sender','attachment','total','body','grantVersion','when']) {
    assert.throws(()=>run('authorize',{...target(review),[input]:'changed'}),/fresh review/)
  }
  const {content}=run('attachment',target(review))
  assert.equal(content,proposalText(q,org))
  assert.doesNotMatch(content,/E-22|cost|margin/)
  assert.equal(org.deliveries[0].attachment.sha256,createHash('sha256').update(content).digest('hex'))
  const first=run('authorize',target(review))
  assert.equal(first.state,'accepted')
  assert.deepEqual(run('authorize',target(review)),first)
  assert.equal(org.practiceReceipts.length,1)
  assert.deepEqual(Object.keys(org.practiceReceipts[0]),['key','digest','at','status'])
  assert.equal(org.events.filter(e=>e.type==='delivery.attempt').length,1)
  assert.throws(()=>run('preview',message()),/already been accepted/)
  assert.throws(()=>run('decline',{...target(review),reason:'Late'}),/closed/)
})

test('changing a recipient requires a new decision, stale approvals and parallel edits fail',()=>{
  const {org,run}=fixture()
  const a=run('preview',message())
  const b=run('preview',{...message(),replaces:target(a),recipient:'office@bloom.example'})
  assert.notEqual(a.digest,b.digest)
  assert.equal(org.deliveries[1].state,'superseded')
  assert.throws(()=>run('authorize',target(a)),/closed/)
  assert.throws(()=>run('preview',{...message(),replaces:target(a)}),/Another review/)
  assert.equal(run('authorize',target(b)).state,'accepted')
  assert.equal(org.practiceReceipts.length,1)
})

test('current quote, evidence, policy, grant, sender, message and attachment all bind the decision',()=>{
  const mutations=[
    ({q})=>{q.price++},({q})=>{q.body+=' private'},({q})=>{q.approved=false},
    ({q})=>{q.taxRate=200},({q})=>{q.lines=[{description:'New line',quantity:1,rate:q.price}]},
    ({org})=>{org.jobs[0].minimum++},({org})=>{org.leads[1].contact='a@another.example'},
    ({org})=>{org.leads[1].suppressed=true},({org})=>{org.practiceGrant={version:2,active:true}},
    ({org})=>{org.paused=true},({org})=>{org.deliveries[0].sender='studio@forma.example'},
    ({org})=>{org.deliveries[0].subject='Updated'},({org})=>{org.deliveries[0].attachment.sha256='xyz'},
    ({org})=>{org.deliveries[0].recipient='other@bloom.example'},({org})=>{org.deliveries[0].body='New terms'},
    ({org})=>{org.deliveries[0].when='tomorrow'},({org})=>{org.deliveries[0].total++}
  ]
  for(const mutate of mutations){
    const f=fixture()
    const r=f.run('preview',message())
    mutate(f)
    assert.equal(f.run('authorize',target(r)).state,'superseded',String(mutate))
    assert.equal(f.org.practiceReceipts,undefined)
  }
})

test('saving a new proposal, expiry and reviewer refusal all close old decisions without attempts',()=>{
  for(const action of ['save','expired','decline','revise']) {
    const {org,run,quote,q,ctx}=fixture()
    const review=run('preview',message())
    if (action==='save') quote('save',{price:220000,body:q.body,reviseApproved:true})
    else if (action==='expired') {
      ctx.now=org.deliveries[0].expiresAt
      assert.equal(run('authorize',target(review)).state,'expired')
    } else {
      assert.throws(()=>run(action,{...target(review),reason:' '}),/reason/)
      run(action,{...target(review),reason:'Please adjust the subject.'})
    }
    assert.throws(()=>run('authorize',target(review)),/closed/)
    assert.equal(org.practiceReceipts,undefined)
  }
})

test('revocation cancels all pending grants and restoration never reactivates one',()=>{
  const {run,org}=fixture()
  const r=run('preview',message())
  assert.deepEqual(run('access',{practice:true,active:false,version:1}),{active:false,version:2})
  assert.equal(org.deliveries[0].state,'revoked')
  assert.throws(()=>run('preview',message()),/revoked/)
  run('access',{practice:true,active:true,version:2})
  assert.throws(()=>run('authorize',target(r)),/closed/)
  const newRequest=run('preview',message())
  assert.equal(run('authorize',target(newRequest)).state,'accepted')
  run('access',{practice:true,active:false,version:3})
  assert.equal(run('check',target(newRequest)).state,'accepted')
  assert.equal(org.practiceReceipts.length,1)
})

test('rejected transport can be reviewed again, ambiguous or conflicting receipts can never trigger a retry',()=>{
  const {org,q,quote,run}=fixture()
  const rejected=run('preview',message('rejected'))
  assert.equal(run('authorize',target(rejected)).state,'failed')
  assert.equal(run('authorize',target(rejected)).state,'failed')
  const r=run('preview',message('missing'))
  assert.equal(run('authorize',target(r)).state,'unconfirmed')
  const key=org.deliveries[0].attemptId
  assert.throws(()=>run('evidence',{...target(r),reference:'wrong'}),/matching/)
  assert.equal(run('evidence',{...target(r),reference:key}).state,'unconfirmed')
  assert.equal(run('check',target(r)).state,'unconfirmed')
  org.practiceReceipts.push({key,digest:'wrong',status:'accepted'})
  assert.equal(run('check',target(r)).state,'unconfirmed')
  org.practiceReceipts.push({key,digest:r.digest,status:'accepted'})
  assert.equal(run('check',target(r)).state,'unconfirmed')
  quote('save',{price:220000,body:q.body,reviseApproved:true})
  quote('approve',{reviewedText:true})
  assert.throws(()=>run('preview',{...message(),version:q.version}),/unknown/)
  assert.equal(run('authorize',target(r)).state,'unconfirmed')
  assert.equal(org.events.filter(e=>e.type==='delivery.attempt').length,2)
})

test('real service and SQLite survive lost acknowledgement, restart and company switch without duplicating',async()=>{
  const root=await mkdtemp(join(tmpdir(),'runorgs-practice-'))
  const key=randomBytes(32)
  let svc=new Service({root,key})
  try {
    const {id}=await svc.call('sample.open')
    const q=svc.snapshot().org.quotes[1]
    await svc.call('quote.save',{...proposal,body:q.body,price:200000})
    await svc.call('quote.approve',{id:q.id,version:4,reviewedText:true})
    const r=await svc.call('delivery.preview',message('lost'))
    const attempts=await Promise.all([svc.call('delivery.authorize',target(r)),svc.call('delivery.authorize',target(r))])
    assert.deepEqual(attempts.map(receipt=>receipt.state),['unconfirmed','unconfirmed'])
    await assert.rejects(svc.call('delivery.preview',message()),/unknown/)
    svc.close()
    svc=new Service({root,key})
    assert.equal(svc.snapshot().org.deliveries[0].state,'unconfirmed')
    await svc.call('org.create',{name:'Fictional second workspace'})
    await assert.rejects(svc.call('delivery.check',target(r),id),/active company changed/)
    await assert.rejects(svc.call('delivery.authorize',target(r)),/External delivery is disabled/)
    await svc.call('org.switch',{id})
    assert.equal((await svc.call('delivery.check',target(r))).state,'accepted')
    assert.equal((await svc.call('delivery.check',target(r))).state,'accepted')
    assert.equal(svc.snapshot().org.practiceReceipts.length,1)
    assert.equal(svc.snapshot().org.events.filter(e=>e.type==='delivery.attempt').length,1)
    assert.equal(svc.snapshot().org.records.length,0)
  } finally {svc.close();await rm(root,{recursive:true,force:true})}
})
