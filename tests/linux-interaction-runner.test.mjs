// Run through Service, Runner and the encrypted store. The browser and model
// are synthetic endpoints. No external account, Docker or inference is used.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {Service} from '../desktop/service/service.mjs'
import {computerCommand} from '../desktop/service/computer.mjs'

const url='https://studio.example/workspace'
const request='Click “New draft”'
const start={snapshot:'s1',url,text:'Example workspace',controls:[{id:'c1',kind:'button',label:'New draft'}]}
const next={snapshot:'s2',url,text:'Draft opened',controls:[{id:'c2',kind:'button',label:'Save draft'}]}
const login={sensitive:true,text:'Password: not-for-hermes',controls:[{kind:'text',id:'field',label:'Verification code: synthetic-only'}]}
const privatePattern=/not-for-hermes|synthetic-only|fake-session-value|hidden-extra-field/
const assertRedacted=value=>assert(!privatePattern.test(JSON.stringify(value)),'Private fields crossed the browser boundary')
const terminal=j=>['stopped','failed','completed'].includes(j?.status)

async function wait(read) {
  for(let n=0;n<350;n++) {
    const value=read()
    if(value)return value
    await delay(8)
  }
  throw Error('No expected state before timeout: '+read)
}

async function fixture(t,options={}) {
  const root=mkdtempSync(join(tmpdir(),'runorgs-reviewed-action-'))
  const seen={sessions:[],model:[],observations:0,actions:[],other:[],reviews:new Set()}
  const forbidden=key=>()=>{seen.other.push(key);throw Error('Unexpected fallback')}
  let service
  const linux={
    browse:forbidden('public'),accountRead:forbidden('read-only'),app:forbidden('app'),
    async siteWork(company,employee,target,version,signal,run){
      seen.sessions.push({company,employee,target,version,signal})
      let view=structuredClone(options.initial??start)
      return run({
        async open(){return structuredClone(view)},
        async observe(){
          seen.observations++
          return structuredClone(options.observe?await options.observe(view):view)
        },
        async act(action){
          seen.actions.push({...action,markedBeforeDispatch:!!stored().jobs.find(j=>j.status==='running')?.siteActed})
          view=options.act?await options.act(action):next
          return structuredClone(view)
        }
      })
    }
  }
  const settings={
    root,key:randomBytes(32),journal:forbidden('journal'),reader:forbidden('host reader'),
    // Record even transient prompts using the same ephemeral view as the UI.
    changed(){
      if(!options.siteAutonomy)return
      for(const job of service?.snapshot().org?.jobs??[]){
        if(job.interaction)seen.reviews.add(job.interaction.label??'Grouped review')
      }
    },
    computers:{attach(){},close(){},linux,showPage:forbidden('legacy browser')},
    model:{probe:async()=>({ok:true})},
    worker:async args=>{
      seen.model.push(args)
      return [{body:options.choose?await options.choose(args):'1'}]
    }
  }
  service=new Service(settings)
  if(options.ttl!==undefined)service.runner.reviews.ttl=options.ttl
  t.after(()=>{
    service.close()
    rmSync(root,{recursive:true,force:true})
    assert.deepEqual(seen.other,[])
    assertRedacted(seen.model)
  })
  const call=(cmd,data,company)=>service.call(cmd,data,company)
  const {id:company}=await call('org.create',{name:'Synthetic Studio'})
  await call('model.probe',{model:'local-synthetic'})
  const stored=()=>service.store.load(company)
  const employeeId=stored().employees[0].id
  service.store.update(company,org=>{
    org.computers={[employeeId]:{version:0,held:false,archived:false,linux:true,network:true,
      connectedOrigin:new URL(url).origin,siteGrant:url,grantVersion:'v1',
      ...(options.siteAutonomy?{siteAutonomy:true}:{})}}
  })
  const read=id=>stored().jobs.find(j=>j.id===id)
  const current=id=>service.snapshot().org?.jobs.find(j=>j.id===id)
  const create=async (patch={})=>(await call('job.create',{instruction:request,linux:'site',employeeId,url,grantVersion:'v1',...patch})).id
  const answer=(id,token,allow=true)=>call('job.interact',{id,token,allow})
  const pending=id=>wait(()=>{
    const job=current(id)
    assert(!terminal(job),job?.error||'Assignment ended without approval')
    return job.interaction
  })
  const finish=(id,allowReview=true)=>wait(()=>{
    if(!allowReview)assert.deepEqual([...seen.reviews],[],'Unexpected website approval request')
    const job=read(id)
    return !service.runner.running.size&&terminal(job)&&job
  })
  const withoutReview=id=>finish(id,false)
  const desk=(command,data={})=>service.store.update(company,(org,ctx)=>computerCommand(org,'computer.'+command,{
    employeeId,linux:true,version:org.computers[employeeId].version,...data
  },ctx))
  const restart=()=>{service.close();service=new Service(settings)}
  return {stored,current,call,company,employeeId,read,create,answer,pending,finish,withoutReview,seen,desk,restart,pump:()=>service.runner.pump()}
}

test('approval stays in memory, binds one exact control and is consumed before dispatch',async t=>{
  // Browser fields outside the permitted observation must never be forwarded.
  const f=await fixture(t,{initial:{...start,cookie:'fake-session-value',title:'hidden-extra-field',
    controls:[{...start.controls[0],value:'not-for-hermes'},{id:'hidden',kind:'text',label:'Password: synthetic-only'}]}})
  const id=await f.create()
  const step=await f.pending(id)
  const {token}=step
  assert(token && Date.parse(step.expiresAt)>Date.now())
  assert.deepEqual([step.kind,step.label,step.url],['button','New draft',url])
  assert.equal(f.read(id).interaction,undefined)
  assert(!JSON.stringify(f.stored()).includes(token))
  assertRedacted(step)
  assert.equal(f.seen.model.length,1)
  assert.match(f.seen.model[0].instruction,/New draft/)
  assert.equal(f.seen.model[0].employee.id,f.employeeId)
  assert.deepEqual(f.seen.sessions.map(s=>[s.company,s.employee,s.target,s.version]),[[f.company,f.employeeId,url,'v1']])
  await assert.rejects(f.answer(id,'wrong-token'))
  await assert.rejects(f.answer('wrong-job',token))
  await assert.rejects(f.answer(id,token,'yes'))
  assert.equal(f.current(id).interaction.token,token)
  assert.equal(f.seen.actions.length,0)
  const results=await Promise.allSettled([f.answer(id,token),f.answer(id,token)])
  assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected'])
  const job=await f.finish(id)
  assert.equal(job.status,'completed',job.error)
  assert(job.siteActed && job.artifacts?.length===1)
  assert.equal(f.current(id).interaction,undefined)
  assert.deepEqual(f.seen.actions.map(a=>[a.snapshot,a.controlId,a.markedBeforeDispatch]),[['s1','c1',true]])
  await assert.rejects(f.answer(id,token))
  assert(!JSON.stringify([f.stored(),f.seen.model]).includes(token))
  assertRedacted(f.stored())
})

test('a review that times out fails visibly without issuing browser input',async t=>{
  const f=await fixture(t,{ttl:20})
  const id=await f.create()
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert.match(job.error,/expired/i)
  assert(!f.current(id).interaction && !job.siteActed && !job.artifacts)
  assert.equal(f.seen.actions.length,0)
})

test('declining a step sends no browser action and invalidates the review token',async t=>{
  const f=await fixture(t)
  const id=await f.create()
  const {token}=await f.pending(id)
  await f.answer(id,token,false)
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert.match(job.error,/declin/i)
  assert(!job.siteActed && !job.result && !job.artifacts)
  await assert.rejects(f.answer(id,token))
  assert.equal(f.seen.actions.length,0)
})

test('a sign-in screen and credential-bearing instructions never reach the model or durable history',async t=>{
  const f=await fixture(t,{initial:login})
  for(const instruction of ['Password: not-for-hermes','Verification code: synthetic-only','Authorization: Bearer fake-session-value']){
    await assert.rejects(f.create({instruction}),/credential|verification/i)
  }
  const job=await f.finish(await f.create())
  assert.equal(job.status,'failed')
  assert(job.needsSignIn)
  assert(!job.siteActed && !job.artifacts && !job.result)
  assert.equal(f.seen.sessions.length,1)
  assert.equal(f.seen.actions.length+f.seen.model.length,0)
  assertRedacted(f.stored())
})

test('a sign-in after an approved click stops remaining work and withholds private fields',async t=>{
  const f=await fixture(t,{act:()=>login})
  const id=await f.create({instruction:request+'\nClick “Save draft”'})
  const {token}=await f.pending(id)
  await f.answer(id,token)
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert(job.needsSignIn && job.siteActed)
  assert(!job.result && !job.artifacts && !f.current(id).interaction)
  assert.equal(f.seen.model.length,1)
  assert.equal(f.seen.actions.length,1)
  assertRedacted(f.stored())
  await assert.rejects(f.call('job.retry',{id}),/site/)
})

test('a credential in page text or an unexpected origin fails closed before selecting controls',async t=>{
  for(const extra of [{text:'Authorization: Bearer not-for-hermes'},{url:'https://other.example/workspace'}]){
    const f=await fixture(t,{initial:{...start,...extra}})
    const job=await f.finish(await f.create())
    assert.equal(job.status,'failed')
    assert.equal(f.seen.actions.length+f.seen.model.length,0)
    assertRedacted(f.stored())
  }
})

test('each website action requires a new decision, even inside one assignment',async t=>{
  const f=await fixture(t)
  const id=await f.create({instruction:request+'\nClick “Save draft”'})
  const first=await f.pending(id)
  await f.answer(id,first.token)
  const second=await f.pending(id)
  assert.equal(second.label,'Save draft')
  assert.notEqual(first.token,second.token)
  await assert.rejects(f.answer(id,first.token))
  assert.equal(f.current(id).interaction.token,second.token)
  await f.answer(id,second.token,false)
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert.equal(f.seen.actions.length,1)
  assert(job.siteActed)
  await assert.rejects(f.call('job.retry',{id}),/site/)
})

test('a changed snapshot invalidates consent even when the control ID is reused',async t=>{
  const f=await fixture(t,{observe:()=>({...start,snapshot:'changed',controls:[{id:'c1',kind:'button',label:'Delete draft'}]})})
  const id=await f.create()
  const {token}=await f.pending(id)
  await f.answer(id,token)
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert(f.seen.observations>0)
  assert(!job.siteActed && !job.artifacts)
  assert.equal(f.seen.actions.length,0)
  await assert.rejects(f.answer(id,token))
})

test('restart before approval requires a fresh decision on the new attempt',async t=>{
  const f=await fixture(t)
  const id=await f.create()
  const old=await f.pending(id)
  f.restart()
  assert.equal(f.read(id).status,'stopped')
  assert(!f.read(id).siteActed && !f.current(id).interaction)
  await assert.rejects(f.answer(id,old.token))
  await f.call('job.retry',{id})
  const fresh=await f.pending(id)
  assert.notEqual(fresh.token,old.token)
  await assert.rejects(f.answer(id,old.token))
  assert.equal(f.seen.actions.length,0)
  await f.answer(id,fresh.token)
  const job=await f.finish(id)
  assert.equal(job.status,'completed')
  assert.equal(job.attempt,2)
  assert.equal(f.seen.actions.length,1)
})

test('revoking the grant during model selection never presents a clickable approval',async t=>{
  const gate=Promise.withResolvers()
  const f=await fixture(t,{choose:()=>gate.promise})
  const id=await f.create()
  await wait(()=>f.seen.model.length)
  f.desk('revokePage')
  gate.resolve('1')
  const job=await f.finish(id)
  assert.match(job.error,/revoked/)
  assert(!job.siteActed && !f.current(id).interaction)
  assert.equal(f.seen.actions.length,0)
})

for(const action of ['stop','revoke']){
  test(action+' while waiting rejects a late approval and never clicks',async t=>{
    const f=await fixture(t)
    const id=await f.create()
    const {token}=await f.pending(id)
    if(action==='stop')await f.call('job.stop',{id})
    else {
      f.desk('revokePage')
      // Even before the runner pump can abort, the grant must be rechecked.
      await assert.rejects(f.answer(id,token),/revoked/)
      f.pump()
    }
    const job=await f.finish(id)
    assert.equal(job.status,'stopped')
    assert(f.seen.sessions[0].signal.aborted)
    assert.equal(f.seen.actions.length,0)
    assert(!f.current(id).interaction && !job.siteActed && !job.result)
    await assert.rejects(f.answer(id,token))
  })
}

test('approval cannot authorize a delayed recheck after revocation',async t=>{
  const gate=Promise.withResolvers()
  const f=await fixture(t,{observe:()=>gate.promise})
  const id=await f.create()
  const {token}=await f.pending(id)
  await f.answer(id,token)
  await wait(()=>f.seen.observations)
  f.desk('revokePage')
  gate.resolve(start)
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert.match(job.error,/revoked/)
  assert.equal(f.seen.actions.length,0)
  assert(!job.siteActed)
})

test('a missing browser acknowledgement survives restart as uncertain and blocks every replay path',async t=>{
  const f=await fixture(t,{act:()=>{throw Error('Private error: fake-session-value')}})
  const input={requestKey:'stable-attempt'}
  const id=await f.create(input)
  const {token}=await f.pending(id)
  await f.answer(id,token)
  const job=await f.finish(id)
  assert.equal(job.status,'failed')
  assert(job.siteActed && !job.artifacts && !job.result)
  assert.match(job.error,/check|confirm|inspect/i)
  assertRedacted(f.stored())
  assert(f.seen.actions[0].markedBeforeDispatch)
  f.restart()
  assert.equal(await f.create(input),id)
  await assert.rejects(f.answer(id,token))
  await assert.rejects(f.call('job.retry',{id}),/site/)
  await assert.rejects(f.call('job.resume',{id}),/site/)
  await assert.rejects(f.call('job.amend',{...job,mode:'replace'}),/site/)
  assert.equal(f.read(id).attempt,1)
  assert.equal(f.seen.sessions.length,1)
  assert.equal(f.seen.actions.length,1)
})

test('restart between dispatch and acknowledgement cannot repeat a possibly completed action',async t=>{
  const gate=Promise.withResolvers()
  const f=await fixture(t,{act:()=>gate.promise})
  const id=await f.create()
  const {token}=await f.pending(id)
  await f.answer(id,token)
  await wait(()=>f.seen.actions.length)
  assert(f.read(id).siteActed)
  assert.equal(f.read(id).status,'running')
  f.restart()
  gate.resolve(next)
  const job=f.read(id)
  assert.equal(job.status,'stopped')
  assert.match(job.error,/check the account/i)
  assert(!job.result&&!job.artifacts&&!f.current(id).interaction)
  await assert.rejects(f.answer(id,token))
  await assert.rejects(f.call('job.retry',{id}),/site/)
  f.pump()
  assert.equal(f.seen.actions.length,1)
  assert.equal(f.seen.sessions.length,1)
})

test('switching companies ends private website review even if the owner switches right back',async t=>{
  const f=await fixture(t)
  const id=await f.create()
  const {token}=await f.pending(id)
  await f.call('org.create',{name:'Other'})
  await f.call('org.switch',{id:f.company})
  const job=await f.finish(id)
  assert.equal(job.status,'stopped')
  await assert.rejects(f.answer(id,token))
  assert.equal(f.seen.actions.length,0)
})

for(const allow of [true,false]){
  test(allow?'a change to the reviewed form withholds remaining fields':'declining a grouped form withholds every field',async t=>{
    const initial={snapshot:'a',form:'version',url,text:'Edit details',
      controls:[{id:'x',kind:'text',label:'Subject'},{id:'y',kind:'text',label:'Notes'}]}
    const f=await fixture(t,{initial,act:()=>({...initial,snapshot:'b',form:'changed'})})
    const id=await f.create({instruction:'Fill subject “Alpha” and notes “OK”'})
    const decision=await f.pending(id)
    assert.deepEqual(decision.fields.map(c=>c.text),['Alpha','OK'])
    await f.answer(id,decision.token,allow)
    const job=await f.finish(id)
    assert.equal(job.status,'failed')
    assert.equal(f.seen.actions.length,allow?1:0)
    assert.match(job.error,allow?/changed/:/declined/)
  })
}

for(const result of ['Draft not saved','Earlier draft saved','Draft saved']){
  test('website save waits for a new positive confirmation · '+result,async t=>{
    const initial={snapshot:'a',url,text:'Earlier draft saved',controls:[
      {id:'title',label:'Title',kind:'text'},{id:'save',label:'Save draft',kind:'button'}]}
    const f=await fixture(t,{initial,act:({controlId})=>controlId==='title'
      ? {...initial,snapshot:'b'} : {...initial,snapshot:'c',text:result==='Draft saved'?'Saving':result},
      observe:view=>view.text==='Saving'?{...view,snapshot:'d',text:'Earlier draft saved · Draft saved'}:view})
    const id=await f.create({instruction:'Give the draft title “Opening” and save it'})
    for(const label of ['Title','Save draft']){
      const decision=await f.pending(id)
      assert.equal(decision.label,label)
      await f.answer(id,decision.token)
    }
    const job=await f.finish(id)
    assert.equal(f.seen.actions.length,2)
    assert.equal(job.status,result==='Draft saved'?'completed':'failed',job.error)
    if(job.status==='failed')assert.match(job.error,/check the account/i)
  })
}

// The permission belongs to this employee's website grant. The assignment
// supplies only the ordinary request and the version of that grant.
for(const control of [
  {kind:'button',label:'New draft'},
  {kind:'link',label:'My drafts',path:'/drafts'},
  {kind:'button',role:'tab',label:'March'},
  {kind:'text',label:'Title',filled:false}
]){
  test('automatic website access · '+control.label+' needs no prompt or write permission',async t=>{
    const initial={...start,controls:[{...control,id:'c1'}]}
    const f=await fixture(t,{siteAutonomy:true,initial})
    const fill=control.kind==='text'
    const instruction=fill?'Fill “Title” with “March notes”':'Click “'+control.label+'”'
    const job=await f.withoutReview(await f.create({instruction}))
    assert.equal(job.status,'completed',job.error)
    assert.equal(f.seen.model.length,1)
    assert.equal(f.seen.actions.length,1)
    const [a]=f.seen.actions
    assert.equal(a.automatic,true)
    assert.equal(a.controlId,'c1')
    assert.equal(a.snapshot,'s1')
    assert.equal(a.text,fill?'March notes':undefined)
    assert(a.markedBeforeDispatch)
  })
}

for(const outcome of ['saved','unconfirmed']){
  test('automatic website access · explicit draft save after filling an empty field · '+outcome,async t=>{
    const initial={...start,form:'form-1',controls:[
      {id:'c1',kind:'text',label:'Title',filled:false},
      {id:'c2',kind:'button',label:'Save draft'}
    ]}
    const filled={...initial,snapshot:'s2',controls:[{...initial.controls[0],filled:true},initial.controls[1]]}
    const f=await fixture(t,{siteAutonomy:true,initial,act:({controlId})=>{
      if(controlId==='c1')return filled
      if(outcome==='unconfirmed')throw Error('Lost acknowledgement')
      return {snapshot:'s3',url,text:'Draft saved',controls:[]}
    }})
    const id=await f.create({instruction:'Give the draft title “March notes” and save it'})
    const job=await f.withoutReview(id)
    if(outcome==='unconfirmed'){
      assert.equal(job.status,'failed')
      assert.match(job.error,/check the account/i)
      await assert.rejects(f.call('job.retry',{id}),/site/)
    }else assert.equal(job.status,'completed',job.error)
    assert.deepEqual(f.seen.actions.map(a=>[a.controlId,a.snapshot,a.text,a.automatic===true]),[
      ['c1','s1','March notes',true],['c2','s2',undefined,false]
    ])
    assert(f.seen.actions.every(a=>a.markedBeforeDispatch))
  })
}

for(const control of [
  {kind:'button',label:'Proceed'},
  {kind:'button',label:'Save draft'},
  {kind:'text',label:'Title',filled:true},
  {kind:'link',label:'My drafts'}
]){
  const {label}=control
  test('automatic website access · still review “'+label+'” without a matching automatic permission',async t=>{
    const initial={...start,controls:[{...control,id:'c1'}]}
    const f=await fixture(t,{siteAutonomy:true,initial})
    const instruction=control.kind==='text'?'Fill “Title” with “March notes”':'Click “'+label+'”'
    const id=await f.create({instruction})
    const decision=await f.pending(id)
    assert.equal(decision.label,label)
    assert.deepEqual([...f.seen.reviews],[label])
    assert.equal(f.seen.actions.length,0)
    await f.answer(id,decision.token,false)
    const job=await f.finish(id)
    assert.match(job.error,/declin/i)
    assert.equal(f.seen.actions.length,0)
  })
}

test('automatic website access · a changed link path blocks dispatch even if the snapshot and label are reused',async t=>{
  const link={id:'c1',kind:'link',label:'My drafts',path:'/drafts'}
  const initial={...start,controls:[link]}
  const f=await fixture(t,{siteAutonomy:true,initial,observe:()=>({...initial,controls:[{...link,path:'/team'}]})})
  const job=await f.withoutReview(await f.create({instruction:'Click “My drafts”'}))
  assert.equal(job.status,'failed')
  assert.match(job.error,/changed/)
  assert(!job.siteActed)
  assert.equal(f.seen.actions.length,0)
})

for(const label of ['Like','Follow','Publish','Delete']){
  test('automatic website access · “'+label+'” cannot be used even with an explicit request',async t=>{
    const initial={...start,controls:[{id:'c1',kind:'button',label}]}
    const f=await fixture(t,{siteAutonomy:true,initial})
    const job=await f.withoutReview(await f.create({instruction:'Click “'+label+'”'}))
    assert.equal(job.status,'failed')
    assert(!job.siteActed && !job.result)
    assert.equal(f.seen.model.length,0)
    assert.equal(f.seen.actions.length,0)
  })
}

for(const change of ['revoke','switch company','stop']){
  test('automatic website access · '+change+' during inference prevents a late model choice from clicking',async t=>{
    const gate=Promise.withResolvers()
    const f=await fixture(t,{siteAutonomy:true,choose:()=>gate.promise})
    const id=await f.create()
    await wait(()=>f.seen.model.length)
    if(change==='revoke')f.desk('revokePage')
    else if(change==='stop')await f.call('job.stop',{id})
    else{
      await f.call('org.create',{name:'Other'})
      await f.call('org.switch',{id:f.company})
    }
    gate.resolve('1')
    const job=await f.withoutReview(id)
    if(change==='revoke')assert.match(job.error,/revoked/)
    else assert.equal(job.status,'stopped')
    assert(!job.siteActed && !job.artifacts && !job.result)
    assert.equal(f.seen.actions.length,0)
  })
}

for(const [instruction,chosen] of [
  ['Open the second “Clip” link','c2'],
  ['Open the third “Clip” link',null],
  ['Open “Clip”',null]
]){
  test('matching repeated website links · '+instruction,async t=>{
    const initial={...start,controls:[1,2].map(n=>({kind:'link',id:'c'+n,label:'Clip',path:'/clips/'+n}))}
    const f=await fixture(t,{siteAutonomy:true,initial})
    const job=await f.withoutReview(await f.create({instruction}))
    assert.equal(job.status,chosen?'completed':'failed',job.error)
    assert.deepEqual(f.seen.actions.map(a=>a.controlId),chosen?[chosen]:[])
  })
}

for(const form of ['changed',undefined]){
  test('automatic website access · do not grant a draft save on a '+(form?'changed':'missing')+' form',async t=>{
    const initial={...start,form:form?'original':undefined,controls:[
      {id:'c1',kind:'text',label:'Title',filled:false},
      {id:'c2',kind:'button',label:'Save draft'}
    ]}
    const f=await fixture(t,{initial,siteAutonomy:true,act:()=>({...initial,form,snapshot:'s2',
      controls:[{...initial.controls[0],filled:true},initial.controls[1]]})})
    const id=await f.create({instruction:'Give the draft title “Heading” and save it'})
    const review=await f.pending(id)
    assert.equal(review.label,'Save draft')
    await f.answer(id,review.token,false)
    assert.equal((await f.finish(id)).status,'failed')
    assert.equal(f.seen.actions.length,1)
  })
}

test('automatic lookup · the employee chooses a path and verifies real text with no step approvals',async t=>{
  const initial={...start,controls:[{kind:'button',label:'Open menu',id:'c1'},...start.controls.map(c=>({...c,id:'c2'})),
    {id:'c3',label:'Private notes',kind:'text'},{id:'c4',kind:'button',label:'Approve'}]}
  const menu={...start,snapshot:'menu',controls:[{kind:'link',id:'c5',label:'Shipments',path:'/shipments'}]}
  const f=await fixture(t,{initial,siteAutonomy:true,act:({controlId})=>controlId==='c1'?menu:
    {...next,url:'https://studio.example/shipments',openedPath:true,text:'Shipping\nDispatch cut-off     5 PM'}})
  const job=await f.withoutReview(await f.create({instruction:'Find “dispatch cut-off 5 pm”'}))
  assert.equal(job.status,'completed',job.error)
  assert.deepEqual(f.seen.actions.map(a=>[a.controlId,a.automatic]),[['c1',true],['c5',true]])
  assert.equal(f.seen.model.length,2)
  assert(!f.seen.model[0].instruction.match(/Private notes|New draft|Approve/))
  assert.match(job.result,/Dispatch cut-off 5 PM/)
  assert(job.steps.at(-1).includes('Verified'))
})

test('automatic lookup · never repeat an attempted navigation or claim unverified content',async t=>{
  const initial={...start,controls:[{kind:'button',label:'Next',id:'c1'}]}
  const f=await fixture(t,{initial,siteAutonomy:true,act:()=>({...initial,snapshot:'next'})})
  const job=await f.withoutReview(await f.create({instruction:'Find “The missing detail”'}))
  assert.equal(job.status,'failed')
  assert(!job.result)
  assert.equal(f.seen.actions.length,1)
})

for(const changed of [{unchanged:true},{openedPath:true,url:'https://studio.example/other'}]){
  test('automatic navigation · require evidence even with a new token · '+Object.keys(changed)[0],async t=>{
    const initial={...start,controls:[{kind:'link',label:'Products',id:'c1',path:'/products'}]}
    const f=await fixture(t,{initial,siteAutonomy:true,act:()=>({...next,...changed})})
    const job=await f.withoutReview(await f.create({instruction:'Open “Products”'}))
    assert.equal(job.status,'failed')
    assert.equal(f.seen.actions.length,1)
    assert(!job.result)
  })
}
