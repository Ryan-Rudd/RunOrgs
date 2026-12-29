import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Service} from '../desktop/service/service.mjs'

async function sample(t) {
  const root=await mkdtemp(join(tmpdir(),'runorgs-inbox-'))
  const key=randomBytes(32)
  let svc=new Service({root,key})
  t.after(async()=>{svc.close();await rm(root,{recursive:true,force:true})})
  const call=(action,data)=>svc.call(action,data)
  await call('sample.open')
  const org=()=>svc.snapshot().org
  const refs=org().quotes.map(({id,version})=>({id,version}))
  const batch=(mode,review,items=review?.eligible)=>call('decision.batch',{mode,reviewId:review?.id,items,confirmed:mode==='approve'})
  return {call,org,refs,batch,restart(){svc.close();svc=new Service({root,key})}}
}

test('review five, exclude the price exception, commit exactly four internal approvals once and recover their receipt',async t=>{
  const {org,batch,refs,restart}=await sample(t)
  const review=await batch('review',null,refs)
  assert.equal(review.eligible.length,4)
  assert.equal(review.excluded.length,1)
  assert.equal(review.excluded[0].id,'Q-104')
  assert.match(review.excluded[0].reason,/minimum margin/)
  assert.equal(org().quotes.filter(q=>q.approved).length,0)
  assert.equal((await batch('check',review)).pending.length,4)
  await assert.rejects(batch('approve',review,refs),/exact list/)
  const result=await batch('approve',review)
  assert.equal(result.approved.length,4)
  assert.equal(result.changed.length,0)
  restart()
  assert.deepEqual(await batch('check',review),result)
  assert.deepEqual(await batch('approve',review),result)
  assert.equal(org().events.filter(e=>e.type==='quote.approved').length,4)
  assert.equal(org().events.filter(e=>e.type==='decision.batch_result').length,1)
  assert.equal(org().deliveries,undefined)
})

test('selection enforces limits, exact scope, fresh versions and per-draft eligibility',async t=>{
  const {org,batch,call,refs}=await sample(t)
  await assert.rejects(batch('review',null,[refs[0],refs[0]]),/25 different/)
  await assert.rejects(batch('review',null,Array.from({length:26},(_,i)=>({id:String(i),version:1}))),/25 different/)
  await assert.rejects(batch('approve',{id:'bogus',eligible:refs}),/draft changed/)
  const review=await batch('review',null,refs)
  await call('quote.save',{...refs[0],price:190000,body:org().quotes[0].body})
  await call('decision.update',{...refs[2],action:'snooze'})
  await call('decision.update',{...refs[3],action:'decline',reason:'Wrong offer.'})
  const receipt=await batch('approve',review)
  assert.deepEqual(receipt.approved,[refs[4]])
  assert.equal(receipt.changed.length,3)
  assert.match(receipt.changed[0].reason,/changed/)
  assert.match(receipt.changed[1].reason,/Snoozed/)
  assert.match(receipt.changed[2].reason,/Declined/)
  await call('org.create',{name:'Other synthetic workspace'})
  await assert.rejects(batch('check',review),/draft changed/)
})

test('custom reminders survive restart and revisions supersede them without granting approval',async t=>{
  const {org,call,refs,restart}=await sample(t)
  const ref=refs[1]
  for(const until of ['later',null,Date.now(),new Date(Date.now()-1000).toISOString()]) {
    await assert.rejects(call('decision.update',{...ref,action:'snooze',until}),/future time/)
  }
  const until=new Date(Date.now()+3*24*3600000).toISOString()
  await call('decision.update',{...ref,action:'snooze',until})
  restart()
  assert.equal(org().decisions[ref.id].until,until)
  assert.equal(org().quotes[1].approved,false)
  await call('decision.update',{...ref,action:'wake'})
  assert.equal(org().decisions[ref.id].until,null)
  await call('decision.update',{...ref,action:'snooze',until})
  await call('quote.save',{...ref,price:200000,body:org().quotes[1].body})
  await assert.rejects(call('decision.update',{...ref,action:'wake'}),/updated proposal/)
  assert.notEqual(org().decisions[ref.id].version,org().quotes[1].version)
})

test('reopening a declined draft does not revive earlier batch authority',async t=>{
  const {org,batch,call,refs}=await sample(t)
  const review=await batch('review',null,[refs[0]])
  await call('decision.update',{...refs[0],action:'decline',reason:'Check the terms again.'})
  await call('decision.update',{...refs[0],action:'reopen'})
  const result=await batch('approve',review)
  assert.deepEqual(result.approved,[])
  assert.match(result.changed[0].reason,/Decision changed/)
  assert.equal(org().quotes[0].approved,false)
})
