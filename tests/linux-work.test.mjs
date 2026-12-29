// Service + encrypted workspace integration tests. The two external boundaries
// here are test doubles. Linux/Hermes integration is exercised separately.
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { Service } from '../desktop/service/service.mjs'
import { computerCommand } from '../desktop/service/computer.mjs'
import { calculate } from '../desktop/service/linuxWork.mjs'

const url='https://gallery.example/exhibit'
const file='Draft-abc1234567.txt'
const accountPage={url,title:'Private title',text:'The exhibition opened in 1892. Museum staff notes.',links:[]}
async function until(check){
  for(let i=0;i<200;i++){
    if(check())return
    await delay(10)
  }
  throw Error('Timed out waiting for '+check)
}

async function fixture(t,options={}){
  const root=mkdtempSync(join(tmpdir(),'runorgs-linux-work-'))
  const recordings={model:[],app:[],browser:[],account:[],legacy:0}
  const linux={
    async accountRead(company,employee,target,version,signal){
      recordings.account.push({company,employee,target,version,signal})
      if(options.account)return options.account()
      return accountPage
    },
    async browse(company,employee,target,signal){
      recordings.browser.push({company,employee,target,signal})
      if(options.browse)return options.browse(target,signal)
      return target===url?
        {url,title:'Gallery',text:'Artwork on display.',links:[
          {text:'Gallery hours',url:'/hours'},{text:'Exhibition opening',url:'/opening'},
          {text:'Tickets',url:'https://tickets.example/now'}]}:
        {url:target,title:'Opening',text:'The exhibition opened in 1892.',links:[]}
    },
    async app(company,employee,action,signal){
      recordings.app.push({company,employee,action,signal})
      if(options.app)return options.app(action,signal)
      if(action.app==='editor')return {filename:file,title:'Text editor'}
      return {entered:true,title:'Calculator'}
    }
  }
  const computers={
    attach(){},close(){},linux:options.missing?null:linux,
    showPage(){recordings.legacy++}
  }
  const service=new Service({
    root,key:randomBytes(32),journal:()=>null,model:{probe:async()=>({ok:true})},
    computers,reader:async()=>{recordings.legacy++;throw Error('No fallback allowed.')},
    worker:async args=>{
      recordings.model.push(args)
      return [{body:options.model?await options.model(args):'The exhibition opened in 1892.'}]
    }
  })
  t.after(()=>{service.close();rmSync(root,{recursive:true,force:true})})
  const call=(cmd,data)=>service.call(cmd,data)
  const {id}=await call('org.create',{name:'Fictional gallery'})
  await call('model.probe',{model:'local-test-model'})
  const org=()=>service.store.load(id)
  const employeeId=org().employees[0].id
  const job=id=>org().jobs.find(j=>j.id===id)
  const patch=(data={})=>service.store.update(id,o=>{
    o.computers??={}
    Object.assign(o.computers[employeeId]??={version:0,held:false,archived:false},data)
  })
  patch({linux:true,network:true})
  const create=async(data={})=>(await call('job.create',{
    employeeId,linux:'editor',instruction:'Prepare a note for the exhibition.',...data
  })).id
  const finish=async key=>{
    await until(()=>['stopped','completed','failed'].includes(job(key)?.status)&&!service.runner.running.size)
    return job(key)
  }
  const hold=(command,mode)=>{
    const result=service.store.update(id,(o,ctx)=>computerCommand(o,'computer.'+command,{employeeId,version:o.computers[employeeId].version,mode},ctx))
    service.runner.pump()
    return result
  }
  const computer=(action,data={})=>service.store.update(id,(o,ctx)=>computerCommand(o,'computer.'+action,{
    employeeId,linux:true,version:o.computers[employeeId].version,...data
  },ctx))
  function grant(){
    computer('hold')
    computer('connectPage',{url,confirm:true})
    computer('grantPage',{url,confirm:true})
    computer('handback',{mode:'resume'})
    const {grantVersion}=org().computers[employeeId]
    return {linux:'account',url,grantVersion,instruction:'When did the exhibition open?'}
  }
  return {service,call,create,org,job,patch,employeeId,recordings,finish,hold,id,computer,grant}
}

test('a signed-in assignment reads one approved page and gives Hermes only a bounded passage',async t=>{
  const raw={...accountPage,text:accountPage.text+'\n'+'Other page content. '.repeat(120)+'Never persist me',
    links:[{url:'https://gallery.example/opening',text:'Opening'}]}
  const {service,org,id,employeeId,create,finish,recordings,grant}=await fixture(t,{account:()=>raw})
  service.runner.journal=()=>{throw Error('Account work must stay off the board.')}
  const input=grant()
  const job=await finish(await create({...input,instruction:'Follow Opening and tell me when the exhibition opened.'}))
  assert.equal(job.status,'completed',job.error)
  assert.equal(job.grantVersion,input.grantVersion)
  assert.equal(job.accountEmployeeId,employeeId)
  assert.deepEqual(recordings.account.map(r=>[r.company,r.employee,r.target,r.version]),[[id,employeeId,url,input.grantVersion]])
  assert.equal(recordings.model.length,1)
  const args=recordings.model[0]
  assert.equal(args.employee.id,employeeId)
  assert.match(args.instruction,/1892/)
  assert(args.instruction.length<1500)
  assert.doesNotMatch(args.instruction,/Never persist me|gallery\.example|Private title/)
  assert(!JSON.stringify(args).includes(input.grantVersion))
  assert.equal(job.result,'The exhibition opened in 1892.')
  assert.deepEqual(job.sources,[{title:'Account page',url,excerpt:''}])
  assert.doesNotMatch(JSON.stringify(org()),/Museum staff notes|Never persist me|Private title|gallery\.example\/opening/)
  assert.equal(recordings.legacy+recordings.browser.length+recordings.app.length,0)
})

test('signed-in grants match exact canonical address, employee and version and reject extra inputs',async t=>{
  const {create,grant,org,recordings}=await fixture(t)
  await assert.rejects(create({linux:'account',url}),/access/)
  const input=grant()
  for(const extra of [
    {url:url+'/'},{url:'https://gallery.example/other/../exhibit'},{url:url+'#open'},{url:undefined},
    {grantVersion:'older'},{grantVersion:undefined},{linux:'firefox'},{linux:''},{explore:true},
    {leadIds:['lead']},{review:{quoteId:'Q-1'}},{documents:[{id:'new',version:1}]},{expression:'2+2'},
    {instruction:'My verification code is 123456'},{instruction:'Sign in using example and some-code'}
  ])await assert.rejects(create({...input,...extra}))
  assert.equal(org().jobs.length,0)
  assert.equal(recordings.account.length+recordings.model.length+recordings.browser.length+recordings.legacy,0)
})

test('regranting the same URL cannot revive a failed read or reuse the original request key',async t=>{
  const {create,job,grant,call,finish,recordings}=await fixture(t,{account:()=>({sensitive:true})})
  const input={...grant(),requestKey:'account-same-key'}
  const id=await create(input)
  const failed=await finish(id)
  assert.equal(failed.status,'failed')
  assert(failed.needsSignIn)
  assert.match(failed.error,/sign-in/i)
  assert.equal(await create(input),id)
  const newGrant=grant()
  assert.notEqual(newGrant.grantVersion,input.grantVersion)
  await assert.rejects(create({...input,...newGrant}),/different inputs/)
  await assert.rejects(create(input),/revoked/)
  await assert.rejects(call('job.retry',{id}),/revoked/)
  await assert.rejects(call('job.amend',{...failed,mode:'replace',instruction:'Try again.'}),/revoked/)
  assert.equal(job(id).attempt,1)
  assert.equal(recordings.account.length,1)
  assert.equal(recordings.model.length+recordings.browser.length+recordings.legacy,0)
})

test('the original employee owns the grant and a stopped account assignment cannot be handed off',async t=>{
  const {create,call,grant,finish,org,employeeId,recordings}=await fixture(t,{account:()=>({sensitive:true})})
  const {id:to}=await call('team.hire',{name:'Casey',role:'Sales',instructions:'Prepare notes.'})
  const input=grant()
  await assert.rejects(create({...input,employeeId:to}),/access/)
  const failed=await finish(await create(input))
  await assert.rejects(call('team.handoff',{id:employeeId,version:org().employees[0].version,to,
    jobId:failed.id,updatedAt:failed.updatedAt}),/one employee/)
  assert.equal(recordings.account.length,1)
  assert.equal(org().jobs[0].employeeId,employeeId)
})

test('retry, replace and follow-up preserve the original account permission and never fall back',async t=>{
  let n=0
  const {create,grant,call,finish,recordings}=await fixture(t,{account:()=>++n<=2?{sensitive:true}:accountPage})
  const input=grant()
  const id=await create(input)
  await finish(id)
  await call('job.retry',{id})
  const retried=await finish(id)
  assert.equal(retried.attempt,2)
  const replacement=await call('job.amend',{...retried,mode:'replace',instruction:'Check the opening year again.'})
  const complete=await finish(replacement.id)
  assert.equal(complete.status,'completed',complete.error)
  assert(!complete.needsSignIn)
  const next=await call('job.amend',{...complete,mode:'next',instruction:'Summarize the opening in one line.'})
  assert.equal((await finish(next.id)).grantVersion,input.grantVersion)
  assert.deepEqual(recordings.account.map(r=>r.version),Array(4).fill(input.grantVersion))
  assert.equal(recordings.model.length,2)
  assert.equal(recordings.browser.length+recordings.legacy,0)
})

test('sensitive, redirected and unreadable account responses never reach Hermes or saved work',async t=>{
  const {create,grant,finish,org,recordings}=await fixture(t,{account:()=>page})
  const input=grant()
  let page
  for(const extra of [{sensitive:true},{url:url+'/different'},{text:''},{text:'Authorization: Bearer synthetic'}]){
    page={...accountPage,...extra}
    const failed=await finish(await create(input))
    assert.equal(failed.status,'failed')
    assert(!failed.artifacts&&!failed.result&&!failed.sources)
  }
  assert.equal(recordings.model.length+recordings.browser.length+recordings.legacy,0)
  assert.doesNotMatch(JSON.stringify(org()),/Private title|Museum staff notes|Bearer synthetic/)
})

test('no public or model fallback when the account reader is missing or the answer contains a link',async t=>{
  const {create,grant,finish,org,service,recordings}=await fixture(t,{model:()=> 'See https://gallery.example/private.'})
  const input=grant()
  assert.equal((await finish(await create(input))).status,'failed')
  delete service.runner.computers.linux.accountRead
  const failed=await finish(await create(input))
  assert.equal(failed.status,'failed')
  assert.match(failed.error,/unavailable/)
  assert.equal(recordings.model.length,1)
  assert.equal(recordings.browser.length+recordings.legacy,0)
  assert.doesNotMatch(JSON.stringify(org()),/gallery\.example\/private/)
})

test('private guest and model errors cannot echo page contents into activity or errors',async t=>{
  for(const source of ['account','model']){
    const {create,grant,finish,org}=await fixture(t,{[source]:()=>{throw Error(accountPage.text)}})
    const failed=await finish(await create(grant()))
    assert.equal(failed.status,'failed')
    assert.doesNotMatch(JSON.stringify(org()),/Museum staff notes/)
  }
})

for(const stage of ['account','model']){
  test('revocation during '+stage+' drops stale account results before the next step',async t=>{
    const deferred=Promise.withResolvers()
    const {create,grant,computer,service,call,org,recordings,finish}=await fixture(t,{[stage]:()=>deferred.promise})
    const id=await create(grant())
    await until(()=>recordings[stage].length===1)
    computer('revokePage')
    // Test both an explicit abort and a late response arriving before the pump.
    if(stage==='account'){
      service.runner.pump()
      assert(recordings.account[0].signal.aborted)
    }
    deferred.resolve(stage==='account'?accountPage:'Stale private result')
    const job=await finish(id)
    assert.equal(job.status,stage==='account'?'stopped':'failed')
    assert.match(job.error,/revoked/)
    assert(!job.artifacts&&!job.result&&!job.sources)
    assert.equal(recordings.model.length,stage==='model'?1:0)
    assert.doesNotMatch(JSON.stringify(org()),/Stale private result|Private title|Museum staff notes/)
    await assert.rejects(call('job.retry',{id}),/revoked/)
  })
}

test('Linux assignments require a current enabled desktop, narrow inputs and explicit website access',async t=>{
  const {create,patch,org,recordings}=await fixture(t)
  patch({linux:false})
  await assert.rejects(create(),/Start.*Linux/)
  patch({linux:true,network:false})
  await assert.rejects(create({linux:'firefox',url}),/website access/)
  patch({network:true})
  for(const args of [
    {linux:'firefox'},{linux:'terminal'},{linux:{}},{linux:'toString'},{url},
    {linux:'firefox',url:'https://gallery.example/login'},
    {linux:'firefox',url:'https://gallery.example/photos?token=secret'},
    {linux:'firefox',url:'https://127.0.0.1/'},
    {documents:[{id:'x',version:1}]},{leadIds:['lead']},{review:{quoteId:'Q-102'}},
    {instruction:'My password is a synthetic example.'},{title:'secret: synthetic'},
    {linux:'calculator',expression:'123-1;open()'},{linux:'editor',expression:'1+2'}
  ])await assert.rejects(create(args))
  assert.equal(org().jobs.length,0)
  assert.equal(recordings.model.length+recordings.app.length+recordings.browser.length+recordings.legacy,0)
})

test('credential-shaped chat inputs cannot replace saved drafts or become assignments',async t=>{
  const {call,org,create,recordings}=await fixture(t)
  for(const scope of ['home','assign']){
    await call('draft.save',{scope,text:'Check the opening times.'})
    for(const text of ['Sign into the site using example and sample-code', 'One-time code: synthetic', 'passcode is synthetic',
      'Authorization: Bearer synthetic','My verification code is 123456','https://gallery.example/callback?code=fixture']){
      await assert.rejects(call('draft.save',{scope,text}),/not saved/)
      await assert.rejects(create({linux:'',instruction:text}),/credentials/)
      assert.equal(org().drafts[scope],'Check the opening times.')
    }
  }
  assert.equal(recordings.model.length,0)
})

test('public Linux research uses Firefox for both pages, with real selection protocol and cited evidence',async t=>{
  const {create,finish,recordings,employeeId,id}=await fixture(t,{model:async args=>args.requestId.endsWith('-link')?'2':'The exhibition opened in 1892.'})
  const key=await create({linux:'firefox',url,explore:true,instruction:'When did the exhibition open?'})
  const job=await finish(key)
  assert.equal(job.status,'completed',job.error)
  assert.deepEqual(recordings.browser.map(x=>[x.company,x.employee,x.target]),[[id,employeeId,url],[id,employeeId,'https://gallery.example/opening']])
  assert.equal(recordings.legacy,0)
  assert.equal(recordings.model.length,2)
  assert.equal(recordings.model[1].employee.id,employeeId)
  assert.match(recordings.model[1].instruction,/1892/)
  assert.equal(job.sources.length,2)
  assert.equal(job.sources[1].url,'https://gallery.example/opening')
  assert.match(job.result,/1892/)
})

test('an unavailable broker cannot silently switch Linux tasks to the text reader or a model-only result',async t=>{
  const {create,finish,recordings}=await fixture(t,{missing:true})
  for(const opts of [{linux:'firefox',url},{linux:'calculator',expression:'9/3'},{linux:'editor'}]){
    const job=await finish(await create(opts))
    assert.equal(job.status,'failed')
    assert.match(job.error,/Linux desktop/)
  }
  assert.equal(recordings.legacy+recordings.model.length,0)
})

test('sensitive content and redirects off the allowed site never reach model, artifacts or activity',async t=>{
  for(const page of [{url,sensitive:true},{url:'https://another.example/details'},{url:'https://gallery.example/login'}]){
    const {create,finish,recordings,org}=await fixture(t,{browse:()=>({...page,title:'Private entry',text:'Hidden fixture'})})
    const job=await finish(await create({linux:'firefox',url}))
    assert.equal(job.status,'failed')
    assert(!job.result&&!job.artifacts)
    assert.equal(recordings.legacy+recordings.model.length,0)
    assert.doesNotMatch(JSON.stringify(org()),/Hidden fixture|Private entry/)
  }
})

test('a repeated job key reuses the exact editor assignment and cannot switch application',async t=>{
  const {create,call,finish,recordings,employeeId,id}=await fixture(t)
  const requestKey='request-one'
  const key=await create({requestKey})
  const job=await finish(key)
  assert.equal(await create({requestKey}),key)
  await assert.rejects(create({requestKey,linux:'firefox',url}),/different inputs/)
  assert.equal(recordings.model.length,1)
  assert.deepEqual(recordings.app.map(x=>[x.company,x.employee,x.action]),[[id,employeeId,{app:'editor',text:job.result}]])
  assert.equal(job.desktopFile,file)
  assert.equal(job.artifacts[0].name,file)
  assert.equal(job.artifacts[0].content,job.result)
  const revision=await call('job.amend',{mode:'next',id:key,status:job.status,employeeId,attemptId:job.attemptId,instruction:'Prepare a shorter note.'})
  const next=await finish(revision.id)
  assert.equal(next.linux,'editor')
  assert.equal(recordings.app.length,2)
})

test('no invented editor success when opening is ambiguous or when output looks private',async t=>{
  const first=await fixture(t,{app:()=>({title:'Text editor'})})
  const pending=await first.finish(await first.create())
  assert(!pending.result&&!pending.artifacts&&pending.editorPending)
  assert.match(pending.error,/Check Documents/)
  const second=await fixture(t,{model:()=> 'Password: synthetic test marker'})
  const denied=await second.finish(await second.create())
  assert.equal(denied.status,'failed')
  assert(!denied.result&&!denied.artifacts)
  assert.equal(second.recordings.app.length,0)
})

test('private takeover while generating fences stale editor output and explicit handback starts a fresh attempt',async t=>{
  const first=Promise.withResolvers()
  let attempt=0
  const {create,finish,hold,job,recordings}=await fixture(t,{model:()=>++attempt===1?first.promise:'Reviewed note'})
  const key=await create()
  await until(()=>recordings.model.length===1)
  hold('hold')
  assert.equal(job(key).status,'stopping')
  assert(recordings.model[0].signal.aborted)
  first.resolve('Stale note')
  assert.equal((await finish(key)).status,'stopped')
  assert.equal(recordings.app.length,0)
  assert(hold('handback','resume').restarted)
  const result=await finish(key)
  assert.equal(result.attempt,2)
  assert.equal(result.result,'Reviewed note')
  assert.deepEqual(recordings.app.map(x=>x.action),[{app:'editor',text:'Reviewed note'}])
})

test('work queued in private control waits for handback to release its desktop lease',async t=>{
  let locked=true
  const {create,hold,job,finish}=await fixture(t,{app:()=>({title:'Calculator',entered:!locked})})
  hold('hold')
  const key=await create({linux:'calculator',expression:'100-25'})
  assert.equal(job(key).status,'queued')
  hold('handback','resume')
  locked=false
  const result=await finish(key)
  assert.equal(result.status,'completed',result.error)
  assert.match(result.result,/^100-25 = 75/)
})

test('revocation stops an in-progress Firefox navigation before an answer is created',async t=>{
  const waiting=Promise.withResolvers()
  const {create,finish,service,patch,recordings,call}=await fixture(t,{browse:()=>waiting.promise})
  const key=await create({linux:'firefox',url})
  await until(()=>recordings.browser.length>0)
  patch({network:false})
  service.runner.pump()
  assert(recordings.browser[0].signal.aborted)
  waiting.resolve({url,title:'News',text:'Stale response'})
  const job=await finish(key)
  assert.equal(job.status,'stopped')
  assert.equal(recordings.model.length,0)
  assert(!job.result&&!job.artifacts)
  await assert.rejects(call('job.retry',{id:key}),/website access/)
})

test('only exact, bounded calculator keys are submitted and a positive input receipt is mandatory',async t=>{
  const {create,finish,recordings}=await fixture(t,{model:()=> 'The answer is 127.'})
  const job=await finish(await create({requestKey:'math1',linux:'calculator',expression:'123 × 4'}))
  assert.equal(job.status,'completed')
  assert.equal(job.result,'123*4 = 492')
  assert.equal(recordings.model.length,1)
  assert.deepEqual(recordings.app.map(x=>x.action),[{app:'calculator',expression:'123*4'}])
  await assert.rejects(create({requestKey:'math1',linux:'calculator',expression:'123 × 5'}),/different inputs/)
  const noAck=await fixture(t,{app:()=>({title:'Calculator',entered:false})})
  const denied=await noAck.finish(await noAck.create({linux:'calculator',expression:'9/2'}))
  assert.equal(denied.status,'failed')
  assert(!denied.result&&!denied.artifacts)
  assert.equal(noAck.recordings.model.length,0)
})

test('arithmetic uses decimal operands and explicitly labels rounded answers',()=>{
  for(const [expression,result,rounded=false] of [['0.1+0.2','0.3'],['1.1-1.23','-0.13'],['0.003*0.123','0.000369'],['2/3','0.666667',true],['6÷4','1.5'],['100−17','83']]){
    const answer=calculate(expression)
    assert.equal(answer.result,result)
    assert.equal(answer.rounded,rounded)
  }
  for(const input of [null,'1/0','1 ÷ 0.000','99 90 + 1','+1+2','1+2+3','1+3;','1e7+2','1.0123*2','1//2','(3*3)','2*12345678'])assert.throws(()=>calculate(input))
})
