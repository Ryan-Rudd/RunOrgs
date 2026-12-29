import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setImmediate as flush} from 'node:timers/promises'
import {Service} from '../desktop/service/service.mjs'
import {metadata,computerCommand,availableDocuments} from '../desktop/service/computer.mjs'

async function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'runorgs-desk-'))
  const calls=[]
  const service=new Service({root,key:randomBytes(32),journal:()=>null,model:{probe:async()=>({ok:true})},
    worker:args=>new Promise(resolve=>calls.push({...args,finish:body=>resolve([{body}])}))})
  t.after(async()=>{
    service.close()
    for(const call of calls)call.finish('Done')
    await flush()
    rmSync(root,{recursive:true,force:true})
  })
  const call=(cmd,data)=>service.call(cmd,data)
  const {id}=await call('org.create',{name:'Studio'})
  await call('model.probe',{model:'synthetic'})
  const org=()=>service.store.load(id)
  const job=key=>org().jobs.find(j=>j.id===key)
  const employeeId=org().employees[0].id
  const create=async(data={})=>(await call('job.create',{employeeId,instruction:'Prepare a brief.',...data})).id
  function act(name,data={}){
    const response=service.store.update(id,(o,ctx)=>computerCommand(o,'computer.'+name,{employeeId,version:metadata(o,employeeId).version,...data},ctx))
    service.runner.pump()
    return response
  }
  return {act,call,calls,employeeId,org,service,create,job}
}

test('control waits for exit, discards late writes and resumes only the interrupted worker once',async t=>{
  const {calls,act,create,job,org,employeeId}=await fixture(t)
  const key=await create()
  act('hold')
  assert.equal(job(key).status,'stopping')
  assert(calls[0].signal.aborted)
  assert.throws(()=>act('handback',{mode:'resume'}),/stop/)
  calls[0].finish('Obsolete response')
  await flush()
  assert.equal(job(key).status,'stopped')
  assert(!job(key).result)
  const second=await create()
  assert.equal(job(second).status,'queued')
  assert.equal(calls.length,1)
  const {version}=metadata(org(),employeeId)
  assert.equal(act('handback',{mode:'resume'}).restarted,true)
  assert.throws(()=>act('handback',{mode:'resume',version}),/session/)
  assert.equal(job(key).attempt,2)
  assert.equal(job(key).status,'running')
  calls[1].finish('New result')
  await flush()
  assert.equal(job(second).status,'running')
  assert.equal(job(key).result,'New result')
})

test('private notes require current version and a separate explicit copy and grant',async t=>{
  const {employeeId,act,service,org,call}=await fixture(t)
  assert.throws(()=>act('note',{text:'Draft'}),/control/)
  await assert.rejects(call('computer.note',{employeeId,text:'Draft'}),/desktop app/)
  act('hold')
  assert.throws(()=>act('note',{text:'password: example'}),/credentials/)
  act('note',{text:'Private passage'})
  act('snapshot')
  assert.throws(()=>act('note',{version:1,text:'Stale'}),/control/)
  assert(!JSON.stringify(service.snapshot()).includes('Private passage'))
  act('note',{text:'Final text'})
  const copy=act('publishNote',{name:'Handoff.txt'})
  assert.deepEqual(availableDocuments(org(),employeeId).map(x=>x.text),['Final text'])
  await call('files.revoke',{...copy,employeeId})
  assert.deepEqual(availableDocuments(org(),employeeId),[])
  act('recover')
  assert.equal(metadata(org(),employeeId).note,'Private passage')
  act('handback',{mode:'pause'})
  assert(org().employees[0].paused)
  act('archive')
  assert.throws(()=>act('erase',{confirm:'Wrong name'}),/confirm/)
  act('erase',{confirm:'Mia'})
  const meta=metadata(org(),employeeId)
  assert(!meta.note&&!meta.snapshot)
  assert.equal(org().files[0].text,'Final text')
})

test('handback rechecks permissions and leaves the fence in place on failure',async t=>{
  const {calls,act,create,job,org,employeeId,call}=await fixture(t)
  const doc=await call('files.add',{name:'Text.txt',text:'Draft'})
  await call('files.grant',{...doc,employeeId})
  const task=await create({documents:[doc]})
  act('hold')
  calls[0].finish('Late')
  await flush()
  await call('files.revoke',{...doc,employeeId})
  assert.throws(()=>act('handback',{mode:'resume'}),/access/i)
  assert(metadata(org(),employeeId).held)
  assert(!job(task).result)
  assert.equal(calls.length,1)
  act('handback',{mode:'pause'})
  assert(org().employees[0].paused)
})

test('dependency cycles fail and interruption moves waiting work to the replacement',async t=>{
  const {calls,create,job,employeeId,call}=await fixture(t)
  const first=await create()
  const next=await create({requires:[first]})
  const last=await create({requires:[next]})
  await assert.rejects(call('job.dependency',{id:next,requires:last}),/circular/)
  const data={id:first,mode:'interrupt',attemptId:job(first).attemptId,status:'running',instruction:'Write a shorter draft.',employeeId}
  await assert.rejects(call('job.amend',{...data,instruction:''}),/Enter text/)
  assert.equal(job(first).status,'running')
  const revised=await call('job.amend',data)
  assert.deepEqual(job(next).requires,[revised.id])
  await assert.rejects(call('job.amend',data),/changed/)
  calls[0].finish('Old draft')
  await flush()
  await assert.rejects(call('job.retry',{id:first}),/replaced/)
  assert.equal(calls[1].instruction,data.instruction)
  calls[1].finish('Short draft')
  await flush()
  assert.equal(job(next).status,'running')
  assert(!job(first).result)
})

test('Apply next keeps the first result and runs the new instruction on the same inputs',async t=>{
  const {call,calls,job,employeeId,create}=await fixture(t)
  const id=await create()
  const follow=await call('job.amend',{id,mode:'next',status:'running',attemptId:job(id).attemptId,employeeId,instruction:'Write a conclusion.'})
  assert.equal(job(follow.id).status,'queued')
  calls[0].finish('Original draft')
  await flush()
  assert.equal(job(id).result,'Original draft')
  assert.equal(calls[1].instruction,'Write a conclusion.')
})

test('model overrides require a verified local target, apply to new attempts and clear on disconnect',async t=>{
  const {org,service,call,employeeId,calls,job,create}=await fixture(t)
  service.model.discover=async()=>({models:['local-one']})
  const request=()=>({employeeId,version:org().employees[0].version,model:'local-one'})
  await assert.rejects(call('model.employee',{...request(),model:'not-installed'}),/compatible/)
  const initial=request()
  const first=await create()
  await call('model.employee',initial)
  await assert.rejects(call('model.employee',initial),/Reopen/)
  const second=await create()
  assert.equal(calls[0].settings.model,'synthetic')
  assert.equal(job(first).status,'running')
  assert.equal(job(second).model,'local-one')
  calls[0].finish('One')
  await flush()
  assert.equal(calls[1].settings.model,'local-one')
  await call('job.pause',{id:second})
  calls[1].finish('Stopped')
  await flush()
  await call('model.employee',{...request(),model:null})
  await call('job.resume',{id:second})
  assert.equal(calls[2].settings.model,'synthetic')
  assert.equal(job(second).attempts[0].model,'local-one')
  await call('model.employee',request())
  await call('settings.revokeModel',{model:org().settings.model,verifiedAt:org().settings.verifiedAt})
  assert(!org().employees[0].localModel)
  assert(calls[2].signal.aborted)
})
test('a late probe cannot override a different employee version or a disconnected model',async t=>{
  const {service,call,employeeId,org}=await fixture(t)
  service.model.discover=async()=>({models:['second']})
  let release
  service.model.probe=()=>new Promise(resolve=>{release=resolve})
  const pending=call('model.employee',{employeeId,version:org().employees[0].version,model:'second'})
  await flush()
  await call('settings.revokeModel',{model:org().settings.model,verifiedAt:org().settings.verifiedAt})
  release({ok:true})
  await assert.rejects(pending,/Reopen/)
  assert(!org().employees[0].localModel)
})
test('notification snooze expires after one hour and never pauses a worker',async t=>{
  const {shouldNotify}=await import('../desktop/service/preferences.mjs')
  const {org,call,create,job}=await fixture(t)
  const id=await create()
  await call('settings.notifications',{enabled:true,quiet:false,start:'09:00',end:'10:00',zone:'UTC',failuresOnly:false})
  await call('settings.snooze')
  const o=org(),at=Date.parse(o.settings.snoozeUntil)
  assert(!shouldNotify(o,{type:'job.failed'},new Date(at-1)))
  assert(shouldNotify(o,{type:'job.failed'},new Date(at)))
  assert.equal(job(id).status,'running')
})
