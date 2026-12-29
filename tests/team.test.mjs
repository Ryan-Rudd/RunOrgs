import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Service } from '../desktop/service/service.mjs'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { canRun, defaultEmployee, hasDue, runDue, teamCommand } from '../desktop/service/team.mjs'

const start = '2026-12-29T13:00:00.000Z'
function setup() {
  let n = 0
  const mia = defaultEmployee()
  const org = {employees:[mia], jobs:[], events:[], leads:[{id:'a'},{id:'b'},{id:'old',archived:true}],
    settings:{model:'local-test',verifiedAt:'2026-12-29T11:00:00Z'},routines:[]}
  const ctx = {
    id:()=>String(++n),now:'2026-12-29T12:00:00.000Z',
    event(type,message,objectId,actor='Owner') {
      org.events.unshift({id:ctx.id(),type,message,objectId,at:ctx.now,actor})
    },
    createJob(data) {
      const job = {...data,id:ctx.id(),status:'queued',updatedAt:ctx.now}
      org.jobs.push(job)
      return {id:job.id}
    }
  }
  const act = (command,data={},who=mia)=>teamCommand(org,'team.'+command,{id:who.id,version:who.version,...data},ctx)
  const hire = (name,managerId=null) => {
    const {id}=act('hire',{name,role:'Pricing',instructions:'Check arithmetic.',managerId})
    return org.employees.find(e=>e.id===id)
  }
  function activate(overrides={}) {
    const fields = {title:'Morning checklist',instruction:'Draft a checklist.',startAt:start,repeat:'daily',zone:Intl.DateTimeFormat().resolvedOptions().timeZone,...overrides}
    const {rule}=act('routine',{...fields,operation:'preview'})
    const {id}=act('routine',{...fields,operation:'activate',preview:rule,consent:true})
    return org.routines.find(r=>r.id===id)
  }
  const tick = at=> {
    ctx.now = at
    return runDue(org,ctx,ctx.createJob)
  }
  return {mia,org,ctx,act,hire,activate,tick}
}

test('employee identity is workspace-specific and authority always comes from the current profile',()=>{
  const {org,mia,act}=setup()
  const other=defaultEmployee()
  const job={employeeId:mia.id,leadIds:['a','b']}
  assert.notEqual(other.id,mia.id)
  assert.equal(canRun(mia,job,org),true)
  assert.throws(()=>canRun(other,{...job,employeeId:other.id},org),/company/)
  for (const leadIds of [['a','a'],['other'],['old'],null]) assert.throws(()=>canRun(mia,{...job,leadIds},org))
  const old=structuredClone(mia)
  act('access',{draft:true,maxLeads:1,leadIds:['a']})
  assert.throws(()=>canRun(old,job,org),/limit/)
  assert.throws(()=>canRun(old,{...job,leadIds:['b']},org),/permissions/)
  assert.equal(canRun(old,{...job,leadIds:[]},org),true)
  assert.throws(()=>act('access',{draft:true,maxLeads:4,leadIds:['nonexistent']}),/company/)
  act('access',{draft:false,maxLeads:0,leadIds:[]})
  assert.throws(()=>canRun(old,{...job,leadIds:[]},org),/disabled/)
})

test('hierarchy blocks cycles and orphan reports, including indirect loops',()=>{
  const {act,hire,mia}=setup()
  const daniel=hire('Daniel',mia.id)
  const alex=hire('Alex',daniel.id)
  assert.throws(()=>hire(' dANiel '),/already/)
  assert.throws(()=>act('manager',{managerId:alex.id}),/indirect/)
  assert.throws(()=>act('manager',{managerId:'unknown'}),/manager/)
  assert.throws(()=>act('availability',{operation:'archive'}),/direct reports/)
  act('manager',{managerId:null},daniel)
  act('availability',{operation:'archive'})
  assert.throws(()=>act('edit',{role:'Changed',instructions:'Change'}),/Reactivate/)
  act('availability',{operation:'resume'})
  assert.equal(mia.access.draft,false)
  assert.equal(mia.archived,false)
})

test('instruction edits preserve prior version and memory audits omit content',()=>{
  const {org,act,mia}=setup()
  const old=mia.instructions
  act('edit',{role:'Writer',instructions:'Give a one-line summary.'})
  assert.equal(mia.history[0].instructions,old)
  assert.throws(()=>act('edit',{version:1,role:'Reader',instructions:'Read'}),/changed/)
  assert.throws(()=>act('note',{operation:'save',text:'password: example'}),/credentials/)
  act('note',{operation:'save',text:'List labor separately.'})
  const noteId=mia.memory[0].id
  act('note',{operation:'save',noteId,text:'List labor first.'})
  assert.equal(mia.memory[0].version,2)
  assert.throws(()=>act('note',{operation:'delete',noteId}),/Stop using/)
  act('note',{operation:'disable',noteId})
  assert.equal(mia.memory[0].active,false)
  act('note',{operation:'delete',noteId})
  assert.deepEqual(mia.memory,[])
  assert.ok(!JSON.stringify(org.events).includes('List labor'))
})

test('time away holds until explicit reactivation and an active assignment blocks archive',()=>{
  const {org,act,ctx,mia}=setup()
  const job={id:'w',employeeId:mia.id,leadIds:[],status:'running'}
  org.jobs.push(job)
  assert.throws(()=>act('availability',{operation:'archive'}),/active assignments/)
  act('availability',{operation:'away',until:start})
  ctx.now='2026-12-30T13:00:00.000Z'
  assert.throws(()=>canRun(mia,job,org),/unavailable/)
  act('availability',{operation:'resume'})
  assert.equal(canRun(mia,job,org),true)
  org.paused=true
  assert.throws(()=>canRun(mia,job,org),/paused/)
})

test('handoff accepts only cleared, stopped work with matching grants and no previous result',()=>{
  const {org,act,hire,ctx,mia}=setup()
  const daniel=hire('Daniel')
  const job={id:'w',employeeId:mia.id,leadIds:['a'],status:'running',updatedAt:ctx.now}
  org.jobs.push(job)
  act('note',{operation:'save',text:'Personal note'})
  const transfer = ()=>act('handoff',{jobId:job.id,to:daniel.id,updatedAt:job.updatedAt})
  assert.throws(transfer,/stopped or failed/)
  job.status='stopped'
  job.artifacts=[{name:'saved.txt'}]
  assert.throws(transfer,/stopped or failed/)
  job.artifacts=[]
  job.journal={pending:true}
  assert.throws(transfer,/stopped or failed/)
  job.journal=null
  act('access',{draft:true,maxLeads:1,leadIds:['b']},daniel)
  assert.throws(transfer,/permissions/)
  act('access',{draft:true,maxLeads:1,leadIds:['a']},daniel)
  transfer()
  assert.equal(job.employeeId,daniel.id)
  assert.equal(job.status,'stopped')
  assert.deepEqual(daniel.memory,[])
  assert.throws(transfer)
})

test('reviewed schedule requires matching payload and excludes sample work',()=>{
  const {org,act,activate}=setup()
  org.sample=true
  assert.throws(()=>activate(),/live company/)
  org.sample=false
  const data={title:'Daily',instruction:'Checklist',repeat:'daily',startAt:start,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}
  const {rule}=act('routine',{...data,operation:'preview'})
  assert.throws(()=>act('routine',{...data,operation:'activate',preview:rule,consent:false}),/Review/)
  assert.throws(()=>act('routine',{...data,operation:'activate',preview:rule,consent:true,instruction:'Changed'}),/Review/)
  assert.throws(()=>activate({repeat:'interval',minutes:1}),/interval/)
  assert.equal(org.routines.length,0)
})

test('scheduler skips overlaps and missed starts, rejects duplicate ticks, and pauses on a changed model',()=>{
  const {org,tick,activate}=setup()
  const rule=activate({repeat:'interval',minutes:15})
  assert.equal(rule.dates.length,3)
  assert.equal(hasDue(org,start),true)
  assert.equal(tick(start),1)
  assert.equal(tick(start),0)
  assert.equal(tick('2026-12-29T13:15:00Z'),0)
  assert.match(rule.receipt,/still active/)
  org.jobs[0].status='completed'
  assert.equal(tick('2026-12-29T14:04:00Z'),0)
  assert.match(rule.receipt,/Missed/)
  org.settings.model='another'
  assert.equal(tick('2026-12-29T14:15:00Z'),0)
  assert.equal(rule.paused,true)
  assert.equal(org.jobs.length,1)
})

test('one-time starts terminate and extra runs require a fresh schedule version',()=>{
  const {org,act,tick,activate}=setup()
  const rule=activate({repeat:'once'})
  assert.equal(tick(start),1)
  assert.equal(rule.paused,true)
  assert.equal(hasDue(org,'2027-01-01T12:00:00Z'),false)
  org.jobs[0].status='completed'
  const one={routineId:rule.id,routineVersion:rule.version,operation:'once'}
  act('routine',one)
  assert.throws(()=>act('routine',one),/changed/)
  assert.equal(org.jobs.length,2)
  assert.equal(rule.paused,true)
})

test('internal event triggers deduplicate a burst, do not copy event text and pause on profile change',()=>{
  const {org,ctx,act,tick,activate}=setup()
  const rule=activate({repeat:'event',trigger:'quote.approved'})
  ctx.now=start
  ctx.event('quote.approved','Confidential details','q1')
  ctx.event('quote.approved','Confidential details','q2')
  assert.equal(tick(start),1)
  assert.equal(tick(start),0)
  assert.ok(!JSON.stringify(org.jobs[0]).includes('Confidential'))
  act('edit',{role:'Changed',instructions:'Check estimates carefully.'})
  assert.equal(rule.paused,true)
})

test('wall times handle daylight saving gaps and autumn repeats',()=>{
  const old=process.env.TZ
  process.env.TZ='America/New_York'
  try {
    const daily=setup().activate({startAt:'2027-03-13T07:30:00.000Z'})
    assert.deepEqual(daily.dates,['2027-03-13T07:30:00.000Z','2027-03-15T06:30:00.000Z','2027-03-16T06:30:00.000Z'])
    const autumn=setup().activate({startAt:'2027-11-06T05:30:00.000Z'})
    assert.deepEqual(autumn.dates,['2027-11-06T05:30:00.000Z','2027-11-07T05:30:00.000Z','2027-11-08T06:30:00.000Z'])
  } finally {
    if(old==null) delete process.env.TZ
    else process.env.TZ=old
  }
})

test('workspace service cancels an in-flight assignment after revocation and preserves settings through restart', async t=>{
  const {Service}=await import('../desktop/service/service.mjs')
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {randomBytes}=await import('node:crypto')
  const root=mkdtempSync(join(tmpdir(),'runorgs-team-'))
  const key=randomBytes(32)
  const model={probe:async()=>({ok:true})}
  const runs=[]
  const worker=async ({employee,signal})=>{
    runs.push({employee,signal})
    await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
    return [{body:'This must never be published.'}]
  }
  const make=()=>new Service({root,key,model,worker,journal:()=>null})
  let app=make()
  t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
  await app.call('org.create',{name:'Synthetic team'})
  await app.call('model.probe',{model:'Local synthetic adapter'})
  const person=app.snapshot().org.employees[0]
  await app.call('team.note',{id:person.id,version:1,operation:'save',text:'Use headings.'})
  await app.call('job.create',{employeeId:person.id,instruction:'Make a list.',leadIds:[]})
  assert.equal(runs.length,1)
  assert.equal(runs[0].employee.memory[0].text,'Use headings.')
  await app.call('team.access',{id:person.id,version:2,draft:false,maxLeads:0,leadIds:[]})
  assert.equal(runs[0].signal.aborted,true)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(app.snapshot().org.jobs[0].status,'stopped')
  assert.ok(!app.snapshot().org.jobs[0].result)
  app.close()
  app=make()
  const restored=app.snapshot().org
  assert.equal(restored.employees[0].access.draft,false)
  assert.equal(restored.jobs[0].status,'stopped')
  await assert.rejects(app.call('job.retry',{id:restored.jobs[0].id}),/disabled/)
  assert.equal(runs.length,1)
})

test('memory provenance binds to a completed assignment of the same employee without copying its private content',()=>{
  const {org,act,mia,hire}=setup()
  const others=hire('Alex')
  org.jobs.push({id:'w1',employeeId:mia.id,status:'completed',attemptId:'a1',result:'Private result from W1'})
  org.jobs.push({id:'w2',employeeId:others.id,status:'completed',attemptId:'a2',result:'Private result from W2'})
  const add=sourceJobId=>act('note',{operation:'save',text:'Check labor',sourceJobId})
  assert.throws(()=>add('w2'),/completed work/)
  assert.throws(()=>add('foreign'),/completed work/)
  add('w1')
  const note=mia.memory[0]
  assert.equal(note.source.jobId,'w1')
  assert.equal(note.source.attemptId,'a1')
  assert.equal(note.source.actor,'Owner')
  assert.doesNotMatch(JSON.stringify(note),/Private result/)
  act('note',{operation:'disable',noteId:note.id})
  assert.equal(note.source.jobId,'w1')
  act('note',{operation:'save',noteId:note.id,text:'New owner correction'})
  assert.equal(note.source.actor,'Owner')
  assert.equal(note.source.jobId,undefined)
  assert.equal(note.active,false)
})

test('usage attributes historical reservations to original employees across two handoffs and UTC midnight',()=>{
  const {org,act,mia,ctx,hire}=setup()
  const alex=hire('Alex')
  const james=hire('James')
  org.settings.daily=3
  const job={id:'w',employeeId:mia.id,title:'Estimate',status:'stopped',attemptId:'1',leadIds:[],updatedAt:ctx.now,attempts:[]}
  org.jobs.push(job)
  ctx.event('job.created','First attempt',job.id)
  const move=(from,to,id)=>{
    act('handoff',{jobId:job.id,to:to.id,updatedAt:job.updatedAt},from)
    job.attempts.push({id:job.attemptId,status:'stopped'})
    job.attemptId=id
    ctx.event('job.retry','Retry',job.id)
  }
  move(mia,alex,'2')
  move(alex,james,'3')
  job.status='running'
  const usage=who=>act('usage',{},who)
  for (const [member,id] of [[mia,'1'],[alex,'2'],[james,'3']]) {
    const report=usage(member)
    assert.equal(report.used,3)
    assert.equal(report.remaining,0)
    assert.equal(report.reservations.length,1)
    assert.equal(report.reservations[0].attemptId,id)
    assert.equal(report.reservations[0].status,member===james?'running':'stopped')
  }
  delete job.reservationOwners
  assert.equal(usage(james).unknown,2)
  assert.equal(usage(james).reservations.length,1)
  ctx.now='2026-12-30T00:00:00.000Z'
  assert.equal(usage(james).used,0)
  assert.equal(usage(james).remaining,3)
})

test('revoke local model access blocks new and queued work, aborts running work and never silently restarts it',async t=>{
  const {Service}=await import('../desktop/service/service.mjs')
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {randomBytes}=await import('node:crypto')
  const root=mkdtempSync(join(tmpdir(),'runorgs-model-grants-'))
  const calls=[]
  const app=new Service({
    root,key:randomBytes(32),journal:()=>null,model:{probe:async()=>({ok:true})},
    worker:args=>new Promise(resolve=>calls.push({...args,resolve})),
  })
  t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
  const call=(name,data)=>app.call(name,data)
  await call('org.create',{name:'Isolated test'})
  await call('model.probe',{model:'synthetic-local'})
  await call('limits.save',{daily:3,concurrency:2})
  const {id}=app.snapshot().org.employees[0]
  const request={employeeId:id,instruction:'Draft a checklist.'}
  const first=await call('job.create',request)
  await call('job.create',request)
  assert.equal(calls.length,1)
  const report=await call('team.usage',{id,version:1})
  assert.equal(report.remaining,1)
  assert.deepEqual(report.reservations.map(x=>x.status),['queued','running'])
  await call('team.model',{id,version:1,blocked:true})
  assert.equal(calls[0].signal.aborted,true)
  calls[0].resolve([{body:'Obsolete'}])
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(app.snapshot().org.jobs.every(j=>j.status==='stopped' && !j.result))
  await assert.rejects(call('job.create',request),/Model access/)
  await assert.rejects(call('job.retry',first),/Model access/)
  await assert.rejects(call('team.model',{id,version:2,blocked:false,model:'old-model'}),/verified/)
  await call('team.model',{id,version:2,blocked:false,model:'synthetic-local'})
  assert.equal(calls.length,1)
  await call('job.retry',first)
  assert.equal(calls.length,2)
  calls[1].resolve([{body:'Ready to review'}])
  await new Promise(resolve=>setImmediate(resolve))
  await assert.rejects(call('job.create',request),/Daily assignment limit/)
  const capped=await call('team.usage',{id,version:3})
  assert.equal(capped.used,3)
  assert.equal(capped.remaining,0)
  assert.deepEqual(capped.reservations.map(x=>x.status),['completed','stopped','stopped'])
})

test('only an owner may inspect usage, supply memory provenance or restore model access',()=>{
  const {ctx,act,mia,activate}=setup()
  const rule=activate()
  ctx.actor='Employee'
  assert.throws(()=>act('usage'),/owner/)
  assert.throws(()=>act('note',{operation:'save',text:'Unapproved note'}),/owner/)
  ctx.actor='Owner'
  act('model',{blocked:true})
  assert.equal(rule.paused,true)
  ctx.actor='Employee'
  assert.throws(()=>act('model',{blocked:false,model:'local-test'}),/owner/)
  assert.equal(mia.modelBlocked,true)
  ctx.actor='Owner'
  act('model',{blocked:false,model:'local-test'})
  assert.equal(rule.paused,true)
  assert.equal(mia.modelBlocked,false)
  assert.equal(mia.memory.length,0)
})

test('advanced hiring and reporting preview bind department, current manager and live responsibilities',()=>{
  const {org,mia,act,hire,ctx}=setup()
  const profile={name:'Kim',instructions:'Check the scope.',role:'Review',department:'Quality',maxLeads:0,blockModel:true}
  assert.throws(()=>act('hire',{...profile,maxLeads:26}),/limit/)
  const {id}=act('hire',profile)
  const kim=org.employees.find(e=>e.id===id)
  assert.equal(kim.department,'Quality')
  assert.equal(kim.access.maxLeads,0)
  assert.equal(kim.modelBlocked,true)
  assert.throws(()=>canRun(kim,{employeeId:id,leadIds:[]},org),/revoked/)
  act('edit',{role:'Inspect',instructions:'New instruction.',department:'Operations'},kim)
  assert.equal(kim.history[0].department,'Quality')
  assert.equal(kim.history[0].editor,'Original profile')
  const move={managerId:kim.id}
  const before=act('previewMove',move)
  assert.equal(mia.managerId,null)
  hire('James',mia.id)
  assert.throws(()=>act('manager',{...move,preview:before}),/responsibilities changed/)
  const second=act('previewMove',move)
  assert.equal(second.reports.length,1)
  ctx.createJob({employeeId:mia.id,leadIds:[]})
  assert.throws(()=>act('manager',{...move,preview:second}),/responsibilities changed/)
  const preview=act('previewMove',move)
  assert.equal(preview.assignments.length,1)
  act('manager',{...move,preview})
  assert.equal(mia.managerId,kim.id)
  assert.equal(org.jobs[0].employeeId,mia.id)
  assert.throws(()=>act('previewMove',{managerId:mia.id},kim),/indirect/)
})

test('unassigned drafts consume no starts until claimed, recheck authority and reject stale or duplicate claims',()=>{
  const {org,act,mia,ctx}=setup()
  const {id}=act('waiting',{operation:'save',title:'Proofread',department:'Sales',instruction:'Check wording.'})
  assert.equal(org.jobs.length,0)
  const assign={operation:'assign',itemId:id,employeeId:mia.id,employeeVersion:1,model:org.settings.model}
  assert.throws(()=>act('waiting',{...assign,model:'other'}),/local model/)
  act('availability',{operation:'pause'})
  assert.throws(()=>act('waiting',assign),/profile/)
  assert.throws(()=>act('waiting',{...assign,employeeVersion:mia.version}),/unavailable/)
  assert.equal(org.waitingWork.length,1)
  act('availability',{operation:'resume'})
  act('waiting',{...assign,employeeVersion:mia.version})
  assert.equal(org.waitingWork.length,0)
  assert.equal(org.jobs[0].instruction,'Check wording.')
  assert.throws(()=>act('waiting',assign),/no longer waiting/)
  assert.equal(org.jobs.length,1)
  ctx.actor='Employee'
  assert.throws(()=>act('waiting',{operation:'save'}),/owner/)
})

test('routine drafts stay inactive before verification, log occurrences and close missed work once without rescheduling',()=>{
  const {org,mia,act,ctx,tick}=setup()
  const fields={title:'Check',instruction:'Check the work.',repeat:'daily',startAt:start,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}
  org.settings.verifiedAt=null
  const {id}=act('routine',{...fields,operation:'inactive'})
  const row=org.routines[0]
  assert.equal(row.paused,true)
  assert.equal(hasDue(org,start),false)
  org.settings.verifiedAt=ctx.now
  const ref={...fields,routineId:id,routineVersion:row.version}
  assert.throws(()=>act('routine',{...ref,operation:'once'}),/profile/)
  const {rule}=act('routine',{...ref,operation:'preview'})
  act('routine',{...ref,operation:'activate',consent:true,preview:rule})
  assert.equal(tick('2026-12-29T13:04:00Z'),0)
  assert.equal(row.missed.slot,start)
  assert.equal(row.history[0].jobId,null)
  const resolve={operation:'resolve',routineId:id,routineVersion:row.version,slot:start}
  assert.throws(()=>act('routine',{...resolve,slot:'other'}),/already been closed/)
  const when=row.dates[0]
  act('routine',resolve)
  assert.equal(row.missed,null)
  assert.equal(row.dates[0],when)
  assert.throws(()=>act('routine',resolve),/changed/)
  assert.equal(org.jobs.length,0)
  assert.equal(tick(when),1)
  assert.equal(row.history[0].jobId,org.jobs[0].id)
  assert.equal(org.jobs[0].employeeId,mia.id)
  assert.match(row.history[1].message,/closed/)
  assert.match(row.history[2].message,/Missed/)
})

test('memory proposals require a current direct note and owner review, and produce an unshared file',()=>{
  const {act,org,mia}=setup()
  act('note',{operation:'save',text:'Private example.'})
  const note=mia.memory[0]
  const request={operation:'propose',noteId:note.id,confirm:true,text:'Separate owner-authored guidance.'}
  assert.throws(()=>act('reference',{...request,confirm:false}),/private information/)
  assert.throws(()=>act('reference',{...request,text:'password: test'}),/credentials/)
  const old=act('reference',request)
  assert.equal(org.files,undefined)
  act('note',{operation:'save',noteId:note.id,text:'Updated private example.'})
  assert.throws(()=>act('reference',{operation:'approve',draftId:old.id,confirm:true}),/no longer waiting/)
  const {id}=act('reference',request)
  const approve={operation:'approve',draftId:id,name:'Guidance.txt',confirm:true}
  assert.throws(()=>act('reference',{...approve,name:'../outside.txt'}),/filename/)
  act('reference',approve)
  assert.equal(org.files[0].text,request.text)
  assert.deepEqual(org.files[0].grants,[])
  assert.equal(org.referenceDrafts.length,0)
  assert.throws(()=>act('reference',approve),/no longer waiting/)
  assert.equal(org.files.length,1)
  assert.ok(!JSON.stringify(org.events).includes(request.text))
})

test('private control requires handback before employee archive',()=>{
  const {org,act,mia}=setup()
  org.computers={[mia.id]:{held:true}}
  assert.throws(()=>act('availability',{operation:'archive'}),/private control/)
  assert.equal(mia.archived,false)
  org.computers[mia.id].held=false
  act('availability',{operation:'archive'})
  assert.equal(mia.archived,true)
})

async function conversationService(t,worker) {
  const {Service}=await import('../desktop/service/service.mjs')
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {randomBytes}=await import('node:crypto')
  const root=mkdtempSync(join(tmpdir(),'runorgs-team-communication-'))
  const key=randomBytes(32)
  const create=()=>new Service({root,key,journal:()=>null,model:{probe:async()=>({ok:true})},worker})
  let service=create()
  t.after(()=>{service.close();rmSync(root,{recursive:true,force:true})})
  const org=()=>service.snapshot().org
  const call=(cmd,data)=>service.call(cmd,data)
  const restart=()=>{service.close();service=create()}
  await call('org.create',{name:'Synthetic workspace'})
  await call('model.probe',{model:'local-synthetic'})
  const {id,version}=org().employees[0]
  return {call,restart,org,profile:{id,version,model:org().settings.model}}
}

test('questions persist in one profile, reach the selected worker once and never inherit previous turns or company records',async t=>{
  const calls=[]
  const {org,call,profile,restart}=await conversationService(t,async args=>{calls.push(args);return [{body:'Reviewed.'}]})
  const text='How would you structure the estimate?'
  await call('team.saveQuestion',{...profile,text})
  restart()
  assert.equal(org().questionDrafts[profile.id],text)
  const ask={...profile,question:text,requestKey:'sample-1',leadIds:['unknown'],documents:[{id:'unknown'}]}
  const {id}=await call('team.ask',ask)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal((await call('team.ask',ask)).id,id)
  assert.equal(calls.length,1)
  assert.deepEqual(calls[0].leads,[])
  assert.equal(calls[0].instruction,text)
  assert.equal(org().jobs[0].result,'Reviewed.')
  assert.equal(org().jobs[0].teamMessage.recipient,profile.id)
  assert.equal(org().questionDrafts[profile.id],undefined)
  await assert.rejects(call('team.ask',{...ask,question:'Other'}),/different inputs/)
  await call('team.ask',{...ask,requestKey:'sample-2',question:'New prompt only'})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(calls[1].instruction,'New prompt only')
  await call('team.trial',{...profile,requestKey:'synthetic-trial'})
  await new Promise(resolve=>setImmediate(resolve))
  assert.match(calls[2].instruction,/fictional website/)
  assert.equal((await call('team.usage',profile)).used,3)
  const orgId=org().id
  await call('org.create',{name:'Different company'})
  assert.notEqual(org().id,orgId)
  await assert.rejects(call('team.ask',ask),/this company/)
  assert.equal(org().jobs.length,0)
})

test('disabling memory requests a pause and discards output from a worker already running',async t=>{
  const requests=[]
  const {org,call,profile}=await conversationService(t,args=>new Promise(resolve=>requests.push({args,resolve})))
  await call('team.note',{...profile,operation:'save',text:'Include current terms.'})
  const current={...profile,version:2}
  await call('team.ask',{...current,question:'Summarize.',requestKey:'pending'})
  await call('team.note',{...current,operation:'disable',noteId:org().employees[0].memory[0].id})
  assert.equal(requests[0].args.signal.aborted,true)
  requests[0].resolve([{body:'Outdated result.'}])
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(org().jobs[0].held,true)
  assert.equal(org().jobs[0].status,'stopped')
  assert.equal(org().jobs[0].result,undefined)
  await call('job.resume',{id:org().jobs[0].id})
  assert.equal(requests[1].args.employee.memory[0].active,false)
  requests[1].resolve([{body:'Revised.'}])
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(org().jobs[0].result,'Revised.')
})

test('collaboration starts a separate scoped assignment and never inherits the source result or grants',async t=>{
  const requests=[]
  const {org,call,profile}=await conversationService(t,async args=>{requests.push(args);return [{body:'Unshared employee output'}]})
  const {id:recipient}=await call('team.hire',{name:'Alex',role:'Review',instructions:'Provide a checklist.'})
  await call('team.ask',{...profile,question:'Original private question.',requestKey:'first'})
  await new Promise(resolve=>setImmediate(resolve))
  const parent=org().jobs[0]
  const file=await call('files.add',{name:'Checklist.md',text:'Check scope and duration.'})
  const req={...profile,recipient,recipientVersion:1,jobId:parent.id,updatedAt:parent.updatedAt,
    requestKey:'second',documents:[file],instruction:'Identify missing checks.'}
  await assert.rejects(call('team.collaborate',{...req,recipient:profile.id}),/second employee/)
  await assert.rejects(call('team.collaborate',req),/file changed/)
  await call('files.grant',{...file,employeeId:recipient})
  await call('team.collaborate',req)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.length,2)
  assert.equal(requests[1].employee.id,recipient)
  assert.match(requests[1].instruction,/Check scope and duration/)
  assert.doesNotMatch(requests[1].instruction,/Original private|Unshared employee/)
  assert.equal(org().jobs[0].parentId,parent.id)
  assert.deepEqual(org().jobs[0].documents,[file])
  await call('files.revoke',{...file,employeeId:recipient})
  await assert.rejects(call('team.collaborate',{...req,requestKey:'third'}),/file changed/)
  assert.equal(requests.length,2)
})

test('revoking leads leaves text permission intact and report access verifies the scheduled file',async()=>{
  const {createHash}=await import('node:crypto')
  const {act,mia,org,activate,tick}=setup()
  const row=activate()
  tick(start)
  const job=org.jobs[0]
  const result='Verified report.'
  const digest=createHash('sha256').update(JSON.stringify(result)).digest('hex')
  Object.assign(job,{result,status:'completed',artifacts:[{name:'Result.txt',content:result,digest}]})
  const report=()=>act('report',{routineId:row.id,jobId:job.id})
  assert.equal(report().id,job.id)
  job.artifacts[0].content='Changed.'
  assert.throws(report,/cannot be verified/)
  act('revoke',{scope:'leads'})
  assert.equal(canRun(mia,job,org),true)
  assert.throws(()=>canRun(mia,{...job,leadIds:['a']},org),/limit/)
  assert.equal(row.paused,true)
  act('revoke',{scope:'work'})
  assert.throws(()=>canRun(mia,job,org),/disabled/)
})

test('routing previews bind questions, unassigned work, follow-ups and routines to the intended employee model',()=>{
  const {org,mia,act,hire,activate,tick}=setup()
  const alex=hire('Alex')
  alex.localModel='second-local'
  const question={model:org.settings.model,question:'Draft a plan',requestKey:'one'}
  assert.throws(()=>act('ask',question,alex),/verified/)
  act('ask',{...question,model:alex.localModel},alex)
  const itemId=act('waiting',{operation:'save',title:'Review',instruction:'Review the terms.'}).id
  const claim={operation:'assign',employeeId:alex.id,employeeVersion:alex.version,itemId}
  assert.throws(()=>act('waiting',{...claim,model:org.settings.model}),/verified/)
  act('waiting',{...claim,model:alex.localModel})
  const job={id:'parent',updatedAt:start,status:'stopped',employeeId:mia.id,leadIds:[]}
  org.jobs.push(job)
  const transfer={jobId:job.id,to:alex.id,toVersion:alex.version,updatedAt:start,model:org.settings.model}
  assert.throws(()=>act('handoff',transfer),/verified/)
  job.status='completed'
  const follow={jobId:job.id,recipient:alex.id,recipientVersion:alex.version,updatedAt:start,model:org.settings.model,instruction:'Check.',requestKey:'two'}
  assert.throws(()=>act('collaborate',follow),/verified/)
  act('collaborate',{...follow,model:alex.localModel})
  mia.localModel='third-local'
  const rule=activate()
  assert.equal(rule.model,mia.localModel)
  mia.localModel='changed'
  assert.equal(tick(start),0)
  assert.equal(rule.paused,true)
})

test('employee model selection rejects missing, failed and obsolete probes and preserves an active assignment',async t=>{
  const root=mkdtempSync(join(tmpdir(),'runorgs-model-selection-'))
  const calls=[]
  const service=new Service({
    root,key:randomBytes(32),journal:()=>null,
    model:{probe:async({model})=>({ok:model!=='bad'}),discover:async()=>({models:['first','second','bad']})},
    worker:args=>new Promise(resolve=>calls.push({args,resolve})),
  })
  t.after(()=>{service.close();rmSync(root,{recursive:true,force:true})})
  const call=(verb,payload)=>service.call(verb,payload)
  await call('org.create',{name:'Employee model tests'})
  await call('model.probe',{model:'first'})
  const org=()=>service.snapshot().org
  const employeeId=org().employees[0].id
  const select=(model,version=1)=>call('model.employee',{employeeId,version,model})
  await assert.rejects(select('absent'),/compatible/)
  await assert.rejects(select('bad'),/failed/)
  await call('job.create',{employeeId,instruction:'Initial assignment'})
  await select('second')
  await assert.rejects(select('first'),/current employee/)
  assert.equal(calls[0].args.settings.model,'first')
  assert.equal(calls[0].args.signal.aborted,false)
  calls[0].resolve([{body:'Done'}])
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(org().jobs[0].status,'completed')
  await call('team.ask',{id:employeeId,version:2,model:'second',question:'New request.',requestKey:'known'})
  assert.equal(calls[1].args.settings.model,'second')
  calls[1].resolve([{body:'Result'}])
  await new Promise(resolve=>setImmediate(resolve))
  await select(null,2)
  assert.equal(org().settings.model,'first')
  assert.equal(org().employees[0].localModel,undefined)
  await call('team.model',{id:employeeId,version:3,blocked:true})
  await assert.rejects(select('second',4),/permissions/)
})
