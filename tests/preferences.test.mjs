import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash, randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setImmediate as settle} from 'node:timers/promises'
import {Service} from '../desktop/service/service.mjs'
import {context} from '../desktop/service/store.mjs'
import {company,example} from '../desktop/service/company.mjs'
import {preferencesCommand,shouldNotify} from '../desktop/service/preferences.mjs'

const fresh=()=>company({name:'Workspace test'})
const apply=(org,cmd,data)=>preferencesCommand(org,'settings.'+cmd,data,context(org))
const alerts={enabled:true,quiet:true,start:'20:00',end:'08:00',failuresOnly:false,zone:'America/New_York'}
const eligible=(org,instant,type='job.completed')=>shouldNotify(org,{type},new Date(instant))

test('desktop notifications respect overnight hours, DST, category and off state',()=>{
  const org=fresh()
  assert.equal(eligible(org,'2026-01-04T18:30Z'),false)
  apply(org,'notifications',alerts)
  assert.equal(eligible(org,'2026-01-04T00:59Z'),true)
  assert.equal(eligible(org,'2026-01-04T01:00Z'),false)
  assert.equal(eligible(org,'2026-01-04T12:59Z','job.failed'),false)
  assert.equal(eligible(org,'2026-01-04T13:00Z','job.interrupted'),true)
  assert.equal(eligible(org,'2026-07-04T00:59Z','job.interrupted'),false)
  assert.equal(eligible(org,'2026-07-04T13:00Z','search.save'),false)
  apply(org,'notifications',{...alerts,failuresOnly:true,start:'09:30',end:'10:30',zone:'UTC'})
  assert.equal(eligible(org,'2026-07-04T10:15Z','job.failed'),false)
  assert.equal(eligible(org,'2026-07-04T10:30Z','job.failed'),true)
  assert.equal(eligible(org,'2026-07-04T10:30Z'),false)
  apply(org,'notifications',{...alerts,enabled:false})
  assert.equal(eligible(org,'2026-07-04T13:00Z','job.interrupted'),false)
})

test('invalid settings cannot silently override alerts, limits or model access',()=>{
  const org=fresh()
  Object.assign(org.settings,{daily:20,model:'synthetic',theme:'dark',comfortable:true})
  apply(org,'notifications',alerts)
  const before=structuredClone(org.settings)
  for (const patch of [{zone:'Unknown/Here'},{quiet:1},{enabled:'false'},{end:'24:00'},{start:'08:00'},{end:'09:60'},{start:'7:00'}]) {
    assert.throws(()=>apply(org,'notifications',{...alerts,...patch}))
    assert.deepEqual(org.settings,before)
  }
  assert.throws(()=>apply(example(),'notifications',alerts),/live/)
  assert.throws(()=>preferencesCommand(org,'settings.reset',{}, {actor:'Employee'}),/owner/)
  apply(org,'reset')
  assert.deepEqual(org.settings,{daily:20,model:'synthetic',theme:'system',comfortable:false,notifications:false})
})

test('restored workspace check detects missing historical references and corrupted output',()=>{
  const org=fresh()
  assert.throws(()=>apply(org,'checkRestored'),/restored/)
  const ctx=context(org)
  ctx.event('restore.done','Restored separately.',org.id)
  org.paused=true
  org.employees[0].paused=true
  org.employees[0].access.draft=false
  org.files=[{id:'F1',version:2,history:[{version:1}],grants:[]}]
  org.jobs=[{status:'completed',documents:[{id:'F1',version:1}],artifacts:[{
    content:'Saved',digest:createHash('sha256').update(JSON.stringify('Saved')).digest('hex')
  }]}]
  const result=apply(org,'checkRestored')
  assert.equal(result.missing,0)
  assert.equal(result.damaged,0)
  assert.equal(result.isolated,true)
  org.files[0].history=[]
  org.files[0].grants.push('E1')
  org.jobs[0].artifacts[0].content='Changed'
  const changed=apply(org,'checkRestored')
  assert.equal(changed.missing,1)
  assert.equal(changed.damaged,1)
  assert.equal(changed.isolated,false)
})

async function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'runorgs-prefs-')),key=randomBytes(32)
  const calls=[]
  const worker=args=>new Promise(resolve=>calls.push({...args,resolve}))
  const model={probe:async()=>({ok:true})}
  const service=new Service({root,key,worker,model,journal:()=>null})
  const call=(...args)=>service.call(...args)
  const read=()=>service.snapshot().org
  t.after(async()=>{
    service.close()
    calls.forEach(c=>c.resolve([]))
    await settle()
    rmSync(root,{recursive:true,force:true})
  })
  await call('org.create',{name:'Offline synthetic company'})
  await call('model.probe',{model:'synthetic'})
  return {root,call,calls,read,model,service}
}

test('host check returns local capacity without paths or workspace changes',async t=>{
  const {call,read,root}=await fixture(t)
  const before=read()
  const check=await call('settings.checkHost')
  assert.equal(check.platform,process.platform)
  assert(check.memoryTotal>0 && check.memoryAvailable>=0)
  assert(check.diskAvailable>=0 && check.companyBytes>0)
  for (const word of [root,before.name,before.id,before.settings.model]) assert(!JSON.stringify(check).includes(word))
  assert.deepEqual(read(),before)
})

test('revocation stops queued and active attempts, rejects a late worker and an in-flight model probe',async t=>{
  const {call,calls,read,model,service}=await fixture(t)
  const {model:chosen,verifiedAt}=read().settings
  const employeeId=read().employees[0].id
  const pending={model:chosen,verifiedAt}
  service.store.update(read().id,o=>o.routines.push({id:'r1',employeeId,title:'Monday',version:1,dates:['2090-04-01T12:00:00.000Z'],paused:false}))
  await assert.rejects(call('settings.revokeModel',{...pending,verifiedAt:'wrong'}),/changed/)
  const first=await call('job.create',{employeeId,instruction:'Keep internal.'})
  await call('job.create',{employeeId,instruction:'Also internal.'})
  assert.equal(calls.length,1)
  let release
  model.probe=()=>new Promise(resolve=>release=resolve)
  const inFlight=call('model.probe',{model:'new'})
  await call('settings.revokeModel',pending)
  release({ok:true})
  await assert.rejects(inFlight,/permissions changed/)
  assert.equal(read().settings.model,'')
  assert.equal(read().routines[0].paused,true)
  assert.equal(calls[0].signal.aborted,true)
  assert.deepEqual(read().jobs.map(j=>j.status),['stopped','stopping'])
  calls[0].resolve([{body:'Late response'}])
  await settle()
  assert.equal(calls.length,1)
  const job=read().jobs.find(j=>j.id===first.id)
  assert.equal(job.status,'stopped')
  assert(!job.result)
  await assert.rejects(call('job.create',{employeeId,instruction:'Should fail.'}),/model/)
})

test('local sign-out needs app lock, pauses only this company, clears recent visits and preserves saved views',async t=>{
  const {call,read,service}=await fixture(t)
  const other=read().id
  const {id}=await call('org.create',{name:'Test B'})
  const data={model:'',verifiedAt:null}
  await assert.rejects(call('settings.signOut',data),/lock/)
  const passphrase=randomBytes(16).toString('hex')
  await call('device.enable',{passphrase,confirm:passphrase})
  const view=await call('search.save',{name:'Current',query:'Work'})
  await call('search.open',{kind:'employee',id:read().employees[0].id})
  await assert.rejects(call('settings.signOut',data,other),/changed/)
  await call('settings.signOut',data,id)
  assert.equal(service.snapshot().locked,true)
  assert.equal(read(),null)
  await assert.rejects(call('settings.checkHost'),/Unlock/)
  await call('device.unlock',{passphrase})
  assert.deepEqual(read().search,{recent:[],views:[view]})
  assert.equal(read().paused,true)
  await call('org.switch',{id:other})
  assert.equal(read().paused,false)
  assert.equal(read().settings.model,'synthetic')
})
