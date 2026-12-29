import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {LinuxController} from '../desktop/linux/controller.mjs'
import {company} from '../desktop/service/company.mjs'
import {computerCommand,metadata,availableDocuments} from '../desktop/service/computer.mjs'
import {context} from '../desktop/service/store.mjs'
import {enqueue} from '../desktop/service/runner.mjs'

const passage='The gallery is open until five on Saturdays.'
const events=[{type:'move',x:20,y:40}]
const page={title:'Gallery',url:'https://gallery.example/',text:passage,links:[]}
const reportURL='https://gallery.org/report'
const report={url:reportURL,title:'Gallery staff',text:passage,links:[{url:'https://gallery.org/contacts',text:'Contacts'}]}
const view={snapshot:'a',text:'Search',controls:[{kind:'text',id:'c1',label:'Query'}]}
const query={snapshot:'a',controlId:'c1',text:'Saturday'}
const updated={snapshot:'b',text:passage,controls:[]}

// The host is synthetic. Exercise the real proxy handshake, request IDs and
// close paths in the controller without starting Docker or using the network.
function hostFixture(){
  const calls=[],guests=[],erased=[]
  const responses={
    ping:{ready:true},selection:{text:passage},browse:page,accountRead:report,
    siteOpen:{...view,url:reportURL},siteAct:{...updated,url:reportURL},siteObserve:{...updated,url:reportURL},
    nativeOpen:view,nativeAct:updated,nativeObserve:updated,
    frame:{jpeg:'YWJj',width:1280,height:800}
  }
  function defer(op){
    const requested=Promise.withResolvers(),response=Promise.withResolvers()
    Object.defineProperty(responses,op,{get(){requested.resolve();return response.promise}})
    return {requested:requested.promise,resolve:response.resolve}
  }
  function exec(profile,channel){
    const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough()})
    if(channel==='proxy'){
      const ready=Buffer.alloc(9)
      ready.writeUInt32BE(3128,1)
      child.stdout.write(ready)
    }else child.stdin.on('data',async line=>{
      const {id,op,url,...request}=JSON.parse(line)
      calls.push({profile,channel,op,url,...(/^(site|native|connect)/.test(op)?{request}:{})})
      const value=await responses[op]
      child.stdout.write(JSON.stringify({id,ok:true,value})+'\n')
    })
    return child
  }
  return {
    guests,calls,responses,defer,erased,
    erase(company,profile){erased.push({company,profile})},
    status:()=>({ready:true}),close(){},
    start(company,profile){
      const guest={company,profile,channels:[],stop(){guest.stopped=true},
        exec(channel){guest.channels.push(channel);return exec(profile,channel)}}
      guests.push(guest)
      return guest
    }
  }
}

function fixture(t){
  const org=company({name:'Test gallery'})
  Object.assign(org.settings,{model:'fixture',verifiedAt:new Date().toISOString()})
  const id=org.employees[0].id
  const host=hostFixture(),protection=[]
  const owner={
    s:{runner:{running:new Map()}},
    protect(active){protection.push(active)},
    scope(company){assert.equal(company,org.id);return structuredClone(org)},
    mutate(company,employeeId,action,data){
      const next=this.scope(company)
      const value=computerCommand(next,action,{...data,employeeId},context(next))
      Object.assign(org,next)
      return value
    }
  }
  const linux=new LinuxController(owner,{host})
  t.after(()=>linux.close())
  const call=(name,data={})=>linux.command('linux.'+name,{employeeId:id,...data},org.id)
  const start=()=>call('start',{network:true})
  async function account(){
    await start()
    const lease=await call('take')
    await call('app',{...lease,app:'browser',url:page.url})
    return lease
  }
  const meta=()=>metadata(org,id)
  async function connect(){
    const lease=await call('take')
    await call('app',{...lease,app:'connect',url:reportURL,confirm:true})
    return lease
  }
  async function allowPage(){
    const lease=await connect()
    await call('grant',{...lease,url:reportURL,confirm:true})
    await call('release',{...lease,mode:'resume'})
    return lease
  }
  async function read(url=reportURL,version=meta().grantVersion,signal=new AbortController().signal){
    return linux.accountRead(org.id,id,url,version,signal)
  }
  async function allowSite(autonomous){
    const lease=await call('take')
    const setup={...lease,url:reportURL,confirm:true,interactive:true}
    await call('app',{...setup,app:'connect'})
    await call('grant',{...setup,autonomous})
    await call('release',{...lease,mode:'resume'})
    return lease
  }
  const site=(run=session=>session.open(),{url=reportURL,version=meta().grantVersion,signal=new AbortController().signal}={})=>
    linux.siteWork(org.id,id,url,version,signal,run)
  const native=(run,app='editor',signal=new AbortController().signal)=>linux.nativeWork(org.id,id,app,signal,run)
  return {host,org,id,linux,call,start,account,protection,meta,connect,allowPage,read,allowSite,site,native}
}

test('one viewer per desktop, watch is read-only and takeover replaces its ticket',async t=>{
  const {call,start,host,meta,protection}=fixture(t)
  const first=await start()
  await assert.rejects(call('watch'),/already connected/)
  await assert.rejects(call('input',{...first,events}))
  assert.equal((await call('frame',first)).jpeg,'YWJj')
  await call('leave',first)
  const second=await call('watch')
  assert.notEqual(first.ticket,second.ticket)
  await assert.rejects(call('frame',first))
  const lease=await call('take')
  assert(meta().linuxHeld&&meta().held)
  assert.equal(protection.at(-1),true)
  assert.equal(host.calls.at(-1).op,'hide')
  await call('leave',second)
  await assert.rejects(call('frame',second))
  await assert.rejects(call('watch'))
  await assert.rejects(call('take'))
  await assert.rejects(call('input',{...second,events}))
  await call('input',{...lease,events})
  assert.equal(host.calls.filter(c=>c.op==='input').length,1)
})

test('a second takeover during boot cannot replace the private controller',async t=>{
  const {start,call,host}=fixture(t)
  await start()
  await call('sleep')
  const boot=Promise.withResolvers()
  host.responses.ping=boot.promise
  const first=call('take')
  const second=assert.rejects(call('take'))
  boot.resolve({ready:true})
  const lease=await first
  await second
  await call('input',{...lease,events})
})

for(const stage of ['boot','browser shutdown']){
  test('hiding the window during '+stage+' prevents a late takeover from reopening the viewer',async t=>{
    const {start,call,host,linux,meta,protection}=fixture(t)
    const watch=await start()
    if(stage==='boot')await call('sleep')
    const pending=host.defer(stage==='boot'?'ping':'hide')
    const cancelled=assert.rejects(call('take'))
    await pending.requested
    linux.hide()
    pending.resolve({ready:true})
    await cancelled
    assert(meta().held&&meta().linuxHeld)
    assert(!protection.includes(true))
    assert.equal((await call('status')).phase,'locked')
    assert(host.guests.at(-1).stopped)
    await assert.rejects(call('watch'))
    await assert.rejects(call('frame',watch))
    await call('recover')
  })
}

test('private Firefox switches profiles, fences employee work, and closes before handback',async t=>{
  const {host,id,org,meta,call,account,linux,protection}=fixture(t)
  const lease=await account()
  assert.deepEqual(host.guests.map(g=>g.profile),[id,'private-account:'+id])
  assert(host.guests[0].stopped)
  assert.equal((await call('status')).account,true)
  const browse=()=>linux.browse(org.id,id,page.url,new AbortController().signal)
  await assert.rejects(browse(),/access changed/)
  await assert.rejects(call('release',{...lease,mode:'continue'}))
  assert(meta().held)
  await call('release',{...lease,mode:'resume'})
  assert(host.guests[1].stopped)
  assert(!meta().held&&!meta().linuxHeld)
  assert.equal(protection.at(-1),false)
  await assert.rejects(call('frame',lease))
  assert.deepEqual(await browse(),page)
  assert.equal(host.calls.at(-1).profile,id)
  assert.equal(host.calls.filter(c=>c.op==='browse').length,1)
})

test('resume restarts just the interrupted assignment once with a fresh attempt',async t=>{
  const {start,org,id,call,meta}=fixture(t)
  await start()
  const assign=()=>enqueue(org,{employeeId:id,instruction:'Prepare notes.',linux:'editor'},context(org))
  const task=assign()
  org.jobs[0].status='running'
  const first=org.jobs[0].attemptId
  const lease=await call('take')
  assert.equal(meta().interrupted,task.id)
  assert.equal(org.jobs[0].status,'stopping')
  // Simulate the runner acknowledging the stop, then another queued request.
  org.jobs[0].status='stopped'
  assign()
  const data={...lease,mode:'resume'}
  assert.deepEqual(await call('release',data),{restarted:true})
  await assert.rejects(call('release',data))
  assert.deepEqual(org.jobs.map(j=>[j.status,j.attempt]),[['queued',1],['queued',2]])
  assert.notEqual(org.jobs[1].attemptId,first)
  assert.equal(org.jobs[1].attempts[0].id,first)
})

test('leaving private control keeps work blocked and recovery pauses without browser access',async t=>{
  const {org,call,account,meta}=fixture(t)
  const lease=await account()
  await assert.rejects(call('recover'))
  await call('leave',lease)
  assert.equal((await call('status')).phase,'locked')
  assert(meta().linuxHeld)
  await assert.rejects(call('release',{...lease,mode:'resume'}))
  await call('recover')
  assert(org.employees[0].paused)
  assert(!meta().held&&!meta().network&&!meta().linux)
  await assert.rejects(call('recover'))
})

test('the reviewed passage alone goes to Files once, scoped to this employee',async t=>{
  const {org,id,call,start}=fixture(t)
  const watch=await start()
  await assert.rejects(call('selection',watch))
  const lease=await call('take')
  await assert.rejects(call('selection',lease),/private Firefox/)
  await call('app',{...lease,app:'browser'})
  const share=text=>call('share',{...lease,text})
  await assert.rejects(share(passage))
  assert.deepEqual(await call('selection',lease),{text:passage})
  assert(!JSON.stringify(org).includes(passage))
  await assert.rejects(share(passage+' Changed'))
  await assert.rejects(share(passage))
  await call('selection',lease)
  const file=await share(passage)
  await assert.rejects(share(passage))
  assert.equal(org.files.length,1)
  assert.deepEqual(org.files[0].grants,[id])
  assert.deepEqual(availableDocuments(org,id).map(d=>[d.id,d.text]),[[file.id,passage]])
  assert(!JSON.stringify(org.events).includes(passage))
})

test('invalid, credential-shaped and hidden selections never reach a preview or a file',async t=>{
  const {host,org,call,account}=fixture(t)
  const lease=await account()
  for(const text of ['',null,'x'.repeat(4001),'\ud800','a\u202eb','access_token=fixture','Your code is 987654',
    'https://gallery.example/callback?code=abc&state=123']){
    host.responses.selection={text}
    await assert.rejects(call('selection',lease),/Select a short passage/)
    await assert.rejects(call('share',{...lease,text}))
  }
  assert(!org.files?.length)
})

test('preview expires and changes in employee version require fresh review',async t=>{
  const {org,call,account}=fixture(t)
  const lease=await account()
  const share=()=>call('share',{...lease,text:passage})
  await call('selection',lease)
  org.employees[0].version++
  await assert.rejects(share(),/changed or expired/)
  await call('selection',lease)
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  // Keep viewer heartbeats alive past the separate preview lifetime.
  for(let i=0;i<13;i++){now+=10000;await call('frame',lease)}
  await assert.rejects(share(),/changed or expired/)
  assert(!org.files?.length)
})

test('a pending frame is discarded when a different viewer reconnects',async t=>{
  const {call,start,host}=fixture(t)
  const lease=await start()
  const frame=Promise.withResolvers()
  host.responses.frame=frame.promise
  const old=assert.rejects(call('frame',lease))
  await assert.rejects(call('frame',lease),/already loading/)
  await call('leave',lease)
  const current=await call('watch')
  frame.resolve({width:1280,height:800,jpeg:'YWJj'})
  await old
  assert.equal((await call('frame',current)).jpeg,'YWJj')
})

test('locking mid-selection drops the late response and leaves the employee held',async t=>{
  const {org,linux,call,account,host,meta}=fixture(t)
  const lease=await account()
  const pending=Promise.withResolvers()
  host.responses.selection=pending.promise
  const lost=assert.rejects(call('selection',lease))
  const locked=linux.lock()
  pending.resolve({text:passage})
  await Promise.all([lost,locked])
  assert(meta().linuxHeld)
  await assert.rejects(call('share',{...lease,text:passage}))
  assert(!JSON.stringify(org).includes(passage))
})

test('a stale release cannot resume work when the app locks during guest shutdown',async t=>{
  const {linux,call,account,host,meta}=fixture(t)
  const lease=await account()
  const shutdown=Promise.withResolvers(),started=Promise.withResolvers()
  host.guests.at(-1).stop=()=>{started.resolve();return shutdown.promise}
  const release=assert.rejects(call('release',{...lease,mode:'resume'}))
  await started.promise
  const locked=linux.lock()
  shutdown.resolve()
  await Promise.all([release,locked])
  assert(meta().held&&meta().linuxHeld)
  assert.equal((await call('status')).phase,'locked')
})

test('revoking access while Firefox reads discards the response and blocks further reads',async t=>{
  const {org,id,linux,host,start}=fixture(t)
  await start()
  const response=host.defer('browse')
  const browse=()=>linux.browse(org.id,id,page.url,new AbortController().signal)
  const stale=assert.rejects(browse(),/access changed/)
  await response.requested
  org.employees[0].access.draft=false
  response.resolve(page)
  await stale
  await assert.rejects(browse(),/access changed/)
  assert.equal(host.calls.filter(c=>c.op==='browse').length,1)
})

// A private browser, the employee's public computer and its approved account
// are three different homes. Only the last may supply a signed-in result.
test('owner-only Firefox never grants account access, including after a prior connection',async t=>{
  const {host,id,account,call,read,meta,allowPage}=fixture(t)
  const lease=await account()
  const approve=params=>call('grant',{...params,url:reportURL,confirm:true})
  await assert.rejects(approve(lease))
  assert(!meta().pageGrant)
  await call('release',{...lease,mode:'resume'})
  await assert.rejects(read())
  await allowPage()
  await call('revoke')
  const second=await call('take')
  await call('app',{...second,app:'browser',url:reportURL})
  assert.equal(host.guests.at(-1).profile,'private-account:'+id)
  await assert.rejects(approve(second))
  assert(!meta().pageGrant)
  await call('release',{...second,mode:'resume'})
  await assert.rejects(read())
  assert(!host.calls.some(c=>c.op==='accountRead'))
})

test('linking a dedicated profile and allowing the exact page require independent confirmations and a current ticket',async t=>{
  const {host,id,call,start,read,meta}=fixture(t)
  const watching=await start()
  const lease=await call('take')
  const setup={app:'connect',url:reportURL,confirm:true}
  await assert.rejects(call('app',{...watching,...setup}))
  await assert.rejects(call('app',{...lease,...setup,confirm:false}))
  assert(!meta().connectedOrigin)
  await call('app',{...lease,...setup})
  assert.equal(meta().connectedOrigin,'https://gallery.org')
  assert.equal(host.guests.at(-1).profile,'connected-account:'+id)
  assert(!meta().pageGrant)
  const approval={...lease,url:reportURL,confirm:true}
  await assert.rejects(call('grant',{...approval,confirm:false}))
  await assert.rejects(call('grant',{...approval,...watching}))
  for(const url of ['https://gallery.org/other','https://sub.gallery.org/report','https://gallery.org/report?token=placeholder'])
    await assert.rejects(call('grant',{...approval,url}))
  assert(!meta().pageGrant)
  await call('grant',approval)
  const version=meta().grantVersion
  assert(version)
  assert.equal(meta().pageGrant,reportURL)
  await assert.rejects(call('input',{...lease,events}))
  await assert.rejects(call('app',{...lease,...setup}))
  await assert.rejects(call('selection',lease))
  await assert.rejects(read())
  await assert.rejects(call('grant',approval))
  await call('release',{...lease,mode:'resume'})
  await assert.rejects(call('grant',approval))
  await assert.rejects(call('input',{...lease,events}))
  assert.equal(meta().grantVersion,version)
  assert(!host.calls.some(c=>c.op==='input'||c.op==='accountRead'))
})

test('the trusted reader uses a dedicated guest and returns only the approved URL and sanitized text',async t=>{
  const {host,id,org,start,allowPage,read}=fixture(t)
  await start()
  await allowPage()
  assert.deepEqual(await read(),{url:reportURL,title:'Account page',text:passage,links:[]})
  const reads=host.calls.filter(c=>c.op==='accountRead')
  assert.deepEqual(reads,[{profile:'connected-account:'+id,channel:'browser',op:'accountRead',url:reportURL}])
  assert(!host.calls.some(c=>['frame','input','browse'].includes(c.op)))
  assert(!JSON.stringify(org).includes(passage))
  assert.deepEqual(host.guests.at(-1).channels,['proxy','browser'])
  assert(host.guests.at(-1).stopped)
  host.responses.accountRead={...report,sensitive:true}
  assert.deepEqual(await read(),{sensitive:true})
  assert(!JSON.stringify(org).includes(passage))
})

test('invalid pages and a changed website cannot repurpose an existing account or activate a guest',async t=>{
  const {call,start,allowPage,meta,host,read}=fixture(t)
  await start()
  await allowPage()
  const count=host.guests.length
  for(const url of ['https://sub.gallery.org/report','https://gallery.org/new','https://gallery.org/reports',
    'https://gallery.org/report?status=active','http://gallery.org/report','https://gallery.org/report#anchor'])
    await assert.rejects(read(url))
  assert.equal(host.guests.length,count)
  const lease=await call('take')
  await assert.rejects(call('app',{...lease,app:'connect',confirm:true,url:'https://gallery.net/report'}))
  assert.equal(meta().connectedOrigin,'https://gallery.org')
  assert(!host.calls.some(c=>c.op==='accountRead'))
})

test('revocation denies access immediately and a later approval for the same URL cannot revive the old job',async t=>{
  const {start,allowPage,call,meta,host,read}=fixture(t)
  await start()
  await allowPage()
  const version=meta().grantVersion
  await call('revoke')
  assert(!meta().pageGrant&&!meta().grantVersion)
  await assert.rejects(read(reportURL,version))
  await allowPage()
  assert.notEqual(meta().grantVersion,version)
  await assert.rejects(read(reportURL,version))
  assert(!host.calls.some(c=>c.op==='accountRead'))
  assert.equal((await read()).text,passage)
})

test('a read in progress exposes no frame or input and revocation discards any late response',async t=>{
  const {org,call,start,allowPage,read,host,meta}=fixture(t)
  const initial=await start()
  const lease=await allowPage()
  const pending=host.defer('accountRead')
  const denied=assert.rejects(read())
  await pending.requested
  await assert.rejects(read())
  await assert.rejects(call('watch'))
  await assert.rejects(call('frame',lease))
  await assert.rejects(call('frame',initial))
  await assert.rejects(call('input',{...lease,events}))
  assert(!host.calls.some(c=>['frame','input'].includes(c.op)))
  await call('revoke')
  pending.resolve(report)
  await denied
  assert(!meta().pageGrant)
  assert(host.guests.at(-1).stopped)
  assert(!JSON.stringify(org).includes(passage))
})

test('inactive computer, organization, or employee cannot read an approved page',async t=>{
  const {start,allowPage,org,meta,host,read}=fixture(t)
  await start()
  await allowPage()
  const count=host.guests.length
  const employee=org.employees[0]
  for(const [target,key,value] of [[employee,'paused',true],[employee,'archived',true],[employee,'awayUntil','2100-01-01'],
    [employee.access,'draft',false],[employee,'modelBlocked',true],[org,'paused',true],
    [meta(),'linux',false],[meta(),'network',false],[meta(),'archived',true]]){
    const prior=target[key]
    target[key]=value
    await assert.rejects(read(),undefined,'Unexpected read after change to '+key)
    target[key]=prior
  }
  assert.equal(host.guests.length,count)
  assert(!host.calls.some(c=>c.op==='accountRead'))
})

test('the signed-in reader does not accept redirects, empty responses, credentials or oversized text from the guest',async t=>{
  const {start,allowPage,host,read,org}=fixture(t)
  await start()
  await allowPage()
  for(const result of [{url:'https://gallery.org/staff'},{url:'https://other.org/report'},
    {text:' '},{text:'password: placeholder'},{text:'a'.repeat(42001)}]){
    host.responses.accountRead={...report,...result}
    await assert.rejects(read())
    assert(host.guests.at(-1).stopped)
  }
  assert(!JSON.stringify(org).includes('placeholder'))
})

test('revocation while the dedicated guest shuts down still discards the response',async t=>{
  const {start,allowPage,host,read,call}=fixture(t)
  await start()
  await allowPage()
  const response=host.defer('accountRead')
  const denied=assert.rejects(read())
  await response.requested
  const closing=Promise.withResolvers(),done=Promise.withResolvers()
  host.guests.at(-1).stop=()=>{closing.resolve();return done.promise}
  response.resolve(report)
  await closing.promise
  const revoking=call('revoke')
  done.resolve()
  await revoking
  await denied
})

test('forget removes only the dedicated account after revocation and an exact name check',async t=>{
  const {id,org,host,start,allowPage,call,meta}=fixture(t)
  await start()
  await allowPage()
  const confirm=org.employees[0].name
  await assert.rejects(call('forget',{confirm}))
  await call('revoke')
  await assert.rejects(call('forget',{confirm:confirm+'!'}))
  assert.deepEqual(host.erased,[])
  await call('forget',{confirm})
  assert.deepEqual(host.erased,[{company:org.id,profile:'connected-account:'+id}])
  assert(!meta().connectedOrigin&&!meta().pageGrant&&!meta().grantVersion)
})

test('an interactive grant requires its own confirmed setup and cannot reuse a read-only grant',async t=>{
  const {start,call,connect,host,site,read,meta,org}=fixture(t)
  await start()
  const readLease=await connect()
  const setup={url:reportURL,confirm:true}
  assert.equal((await call('status')).interactive,false)
  await assert.rejects(call('grant',{...readLease,...setup,interactive:true}))
  await assert.rejects(call('grant',{...readLease,...setup,autonomous:true}))
  await call('grant',{...readLease,...setup})
  await call('release',{...readLease,mode:'resume'})
  const version=meta().grantVersion
  await assert.rejects(site())
  const lease=await call('take')
  await assert.rejects(call('app',{...lease,...setup,app:'connect',interactive:'true'}))
  assert.deepEqual(await call('app',{...lease,...setup,app:'connect',interactive:true}),
    {account:true,connected:true,url:reportURL,interactive:true})
  assert.deepEqual(host.calls.at(-1).request,{interactive:true})
  assert.equal((await call('status')).interactive,true)
  assert(!meta().pageGrant&&!meta().siteGrant)
  for(const value of [undefined,false,1,'true'])
    await assert.rejects(call('grant',{...lease,...setup,interactive:value}))
  for(const autonomous of [null,1,'true'])
    await assert.rejects(call('grant',{...lease,...setup,interactive:true,autonomous}))
  await assert.rejects(call('grant',{...lease,...setup,confirm:false,interactive:true}))
  await assert.rejects(call('grant',{...lease,...setup,url:'https://gallery.org/staff',interactive:true}))
  await call('grant',{...lease,...setup,interactive:true})
  assert.equal((await call('status')).siteGrant,reportURL)
  assert.equal((await call('status')).siteAutonomy,false)
  assert(!meta().pageGrant)
  await assert.rejects(site())
  await assert.rejects(call('input',{...lease,events}))
  await call('release',{...lease,mode:'resume'})
  await assert.rejects(read())
  await assert.rejects(call('forget',{confirm:org.employees[0].name}))
  await assert.rejects(site(undefined,{version}))
  assert(!host.calls.some(c=>c.op==='siteOpen'||c.op==='accountRead'))
})

test('automatic access can change without opening another browser and rotates the site permission',async t=>{
  const {call,host,start,meta,site,allowSite,allowPage}=fixture(t)
  await start()
  await allowPage()
  const change=(autonomous,grantVersion=meta().grantVersion)=>call('autonomy',{autonomous,grantVersion,confirm:true})
  await assert.rejects(change(true))
  await allowSite()
  // A stored grant from before automatic actions were supported stays manual.
  delete meta().siteAutonomy
  const before=await call('status')
  assert.equal(before.siteAutonomy,false)
  assert.equal(before.grantVersion,meta().grantVersion)
  const count=host.guests.length
  await assert.rejects(call('autonomy',{autonomous:true,grantVersion:before.grantVersion}))
  await assert.rejects(change('true'))
  const enabled=await change(true)
  assert.equal(enabled.siteAutonomy,true)
  assert.notEqual(enabled.grantVersion,before.grantVersion)
  assert.equal((await call('status')).siteAutonomy,true)
  await assert.rejects(site(undefined,{version:before.grantVersion}))
  await assert.rejects(change(false,before.grantVersion))
  const disabled=await change(false)
  assert.equal(disabled.siteAutonomy,false)
  assert.notEqual(disabled.grantVersion,enabled.grantVersion)
  assert.equal(host.guests.length,count)
  assert.equal((await call('status')).connectedOrigin,new URL(reportURL).origin)
})

test('the guest receives automatic:true only for explicitly enabled website actions',async t=>{
  const {call,start,host,allowSite,site,native,meta}=fixture(t)
  await start()
  await allowSite()
  await site(async session=>{
    await session.open()
    for(const automatic of [true,'true',1,null])
      await assert.rejects(session.act({...query,automatic}))
    await assert.rejects(call('autonomy',{grantVersion:meta().grantVersion,autonomous:true,confirm:true}))
    await session.act({...query,automatic:false})
  })
  await allowSite(true)
  assert.equal((await call('status')).siteAutonomy,true)
  await site(async session=>{
    await session.open()
    await session.act({...query,automatic:true,op:'input',events,siteAutonomy:true})
  })
  await native(async session=>{
    await session.open()
    await assert.rejects(session.act({...query,automatic:true}))
  })
  assert.deepEqual(host.calls.filter(c=>c.op==='siteAct').map(c=>c.request),[query,{...query,automatic:true}])
  assert(!host.calls.some(c=>c.op==='nativeAct'))
  await call('revoke')
  assert.equal((await call('status')).siteAutonomy,false)
})

test('a pending automatic response loses authority immediately when automatic access ends',async t=>{
  const {host,start,allowSite,site,meta}=fixture(t)
  await start()
  await allowSite(true)
  const pending=host.defer('siteAct')
  const denied=assert.rejects(site(async session=>{
    await session.open()
    await session.act({...query,automatic:true})
  }))
  await pending.requested
  meta().siteAutonomy=false
  pending.resolve({...updated,url:reportURL})
  await denied
  assert(host.guests.at(-1).stopped)
})

test('interactive work opens only the approved guest and passes snapshot actions without input, frames or raw commands',async t=>{
  const {id,host,org,call,start,site,allowSite}=fixture(t)
  const first=await start(),lease=await allowSite()
  let ended
  const result=await site(async session=>{
    ended=session
    await assert.rejects(session.observe())
    assert.deepEqual(await session.open(),host.responses.siteOpen)
    await assert.rejects(session.open())
    await assert.rejects(site())
    await assert.rejects(call('watch'))
    await assert.rejects(call('frame',first))
    await assert.rejects(call('frame',lease))
    await assert.rejects(call('input',{...lease,events}))
    await session.act({...query,id:'other',op:'input',url:'https://other.org/',events})
    await assert.rejects(session.act(query))
    return session.observe()
  })
  await assert.rejects(ended.observe())
  assert.deepEqual(result,host.responses.siteObserve)
  const guest=host.guests.at(-1)
  assert.equal(guest.profile,'connected-account:'+id)
  assert.deepEqual(guest.channels,['proxy','browser'])
  assert(guest.stopped)
  assert.deepEqual(host.calls.filter(c=>c.op.startsWith('site')).map(c=>[c.op,c.channel,c.url,c.request]),[
    ['siteOpen','browser',reportURL,{}],['siteAct','browser',undefined,query],['siteObserve','browser',undefined,{}]
  ])
  assert(!host.calls.some(c=>['frame','input','accountRead','browse'].includes(c.op)))
  assert(!JSON.stringify(org).includes(passage))
})

test('changed sites, revoked grants and sensitive screens terminate interactive work',async t=>{
  const {host,call,start,meta,site,allowSite}=fixture(t)
  await start()
  await allowSite()
  const version=meta().grantVersion,count=host.guests.length
  for(const url of ['https://gallery.org/news','https://news.gallery.org/report','https://other.org/report',reportURL+'?session=fixture'])
    await assert.rejects(site(undefined,{url}))
  assert.equal(host.guests.length,count)
  host.responses.siteOpen={...view,sensitive:true}
  await site(async session=>{
    assert.deepEqual(await session.open(),{sensitive:true})
    await assert.rejects(session.observe())
    await assert.rejects(session.act(query))
  })
  assert(host.guests.at(-1).stopped)
  assert(!host.calls.some(c=>c.op==='siteAct'||c.op==='siteObserve'))
  await call('revoke')
  assert(!meta().grantVersion&&!meta().siteGrant)
  await assert.rejects(site(undefined,{version}))
  await allowSite()
  await assert.rejects(site(undefined,{version}))
})

for(const reason of ['revoke','abort','pause','change grant','take control']){
  test('an in-flight site action drops late results after '+reason,async t=>{
    const {linux,host,org,start,call,meta,site,allowSite}=fixture(t)
    await start()
    await allowSite()
    const pending=host.defer('siteAct'),abort=new AbortController()
    const denied=assert.rejects(site(async session=>{
      await session.open()
      return session.act(query)
    },{signal:abort.signal}))
    await pending.requested
    const guest=host.guests.at(-1)
    if(reason==='revoke')await call('revoke')
    if(reason==='abort')abort.abort()
    if(reason==='pause'){org.employees[0].paused=true;linux.update({org})}
    if(reason==='change grant'){meta().siteGrant='https://gallery.org/new-page';linux.update({org})}
    if(reason==='take control')await call('take')
    pending.resolve(host.responses.siteObserve)
    await denied
    assert(guest.stopped)
    assert.equal(host.calls.filter(c=>c.op==='siteAct').length,1)
  })
}

test('native sessions are confined to their app, expire on return and never pass extra fields to the guest',async t=>{
  const {id,host,call,start,native}=fixture(t)
  await start()
  await assert.rejects(native(session=>session.open(),'shell'))
  for(const app of ['editor','calculator']){
    let ended
    const result=await native(async session=>{
      ended=session
      assert.deepEqual(await session.open(),view)
      await assert.rejects(native(s=>s.open()))
      await session.act({...query,app:'shell',op:'input',events})
      await assert.rejects(session.act(query))
      return session.observe()
    },app)
    assert.deepEqual(result,updated)
    await assert.rejects(ended.observe())
    assert.deepEqual(host.calls.slice(-3).map(c=>[c.profile,c.channel,c.op,c.request]),[
      [id,'control','nativeOpen',{app}],[id,'control','nativeAct',query],[id,'control','nativeObserve',{}]
    ])
  }
  await call('take')
  await assert.rejects(native(s=>s.open()))
})

test('a paused employee cannot issue another native action even without a UI update',async t=>{
  const {org,start,host,native}=fixture(t)
  await start()
  await assert.rejects(native(async session=>{
    await session.open()
    org.employees[0].paused=true
    return session.act(query)
  }))
  assert(!host.calls.some(c=>c.op==='nativeAct'))
})

test('a running native action cannot overlap a second input, return a late success or leak its session after cancellation',async t=>{
  const {start,host,native,call}=fixture(t)
  const lease=await start(),abort=new AbortController(),pending=host.defer('nativeAct')
  let ended
  const interrupted=assert.rejects(native(async session=>{
    ended=session
    await session.open()
    return session.act(query)
  },'editor',abort.signal))
  await pending.requested
  await assert.rejects(ended.act(query))
  abort.abort()
  pending.resolve(updated)
  await interrupted
  assert(host.guests.at(-1).stopped)
  await assert.rejects(call('frame',lease))
  await assert.rejects(ended.observe())
  assert.equal(host.calls.filter(c=>c.op==='nativeAct').length,1)
})
