import test from 'node:test'
import assert from 'node:assert/strict'
import {company} from '../desktop/service/company.mjs'
import {computerCommand,hidePrivateData,metadata} from '../desktop/service/computer.mjs'
import {context} from '../desktop/service/store.mjs'
import {teamCommand} from '../desktop/service/team.mjs'
import {accountMatches,linuxApps,linuxBlocked,validateLinux} from '../desktop/service/linuxWork.mjs'

const url='https://gallery.example/workspace'
const origin='https://gallery.example'
function fixture(){
  const org=company({name:'Gallery'})
  Object.assign(org.settings,{model:'fixture',verifiedAt:new Date().toISOString()})
  const employee=org.employees[0]
  const employeeId=employee.id
  const desk=()=>metadata(org,employeeId)
  const act=(command,params={})=>computerCommand(org,'computer.'+command,{
    employeeId,linux:true,version:desk().version,...params
  },context(org))
  const team=(command,data)=>teamCommand(org,'team.'+command,{id:employeeId,version:employee.version,...data},context(org))
  act('enableLinux',{network:true})
  const setup=(interactive=true)=>{
    act('hold')
    act('connectPage',{url,interactive,confirm:true})
  }
  const grant=(interactive=true,autonomous)=>{
    setup(interactive)
    act('grantPage',{url,interactive,autonomous,confirm:true})
    act('handback',{mode:'resume'})
    return {linux:interactive?'site':'account',employeeId,accountEmployeeId:employeeId,
      url,grantVersion:desk().grantVersion,leadIds:[],instruction:'Check the exhibit notes.'}
  }
  return {org,employee,act,team,setup,grant,desk}
}

test('interactive setup and approval require the same explicit scope, employee, page and private session',()=>{
  const {org,desk,act,setup}=fixture()
  const permission={url,confirm:true,interactive:true}
  assert.throws(()=>act('connectPage',permission))
  setup(false)
  assert.throws(()=>act('grantPage',permission))
  assert(!desk().siteGrant&&!desk().pageGrant)
  act('connectPage',permission)
  assert(!hidePrivateData({org:structuredClone(org)}).org.computers[org.employees[0].id].accountSetup)
  for(const params of [{confirm:false},{interactive:false},{interactive:undefined},{interactive:'true'},
    {url:url+'/other'},{url:'https://other.example/workspace'},{url:url+'?token=fixture'},{url:origin+'/send'}]){
    assert.throws(()=>act('grantPage',{...permission,...params}))
    assert(!desk().grantVersion)
  }
  act('handback',{mode:'resume'})
  act('hold')
  assert.throws(()=>act('grantPage',permission))
  assert.equal(desk().connectedOrigin,origin)
  assert.throws(()=>act('connectPage',{...permission,url:'https://other.example/workspace'}))
})

test('a read-only grant cannot authorize interactions or be silently upgraded, even on the exact same page',()=>{
  const {org,act,desk,grant}=fixture()
  const reader=grant(false)
  assert(accountMatches(desk(),reader))
  assert.throws(()=>validateLinux(org,{...reader,linux:'site'}))
  assert(linuxBlocked(desk(),'site'))
  act('hold')
  assert.throws(()=>act('grantPage',{url,confirm:true,interactive:true}))
  assert(accountMatches(desk(),reader))
  const site=grant()
  assert.equal(desk().siteGrant,url)
  assert.equal(desk().connectedOrigin,origin)
  assert(!desk().pageGrant)
  assert.notEqual(site.grantVersion,reader.grantVersion)
  assert(!accountMatches(desk(),reader))
  assert(!accountMatches(desk(),{...site,linux:'account'}))
  assert(linuxBlocked(desk(),'account'))
  assert.equal(linuxBlocked(desk(),'site'),'')
  assert.match(org.events.find(e=>e.type==='computer.granted').message,/interact/)
  const again=grant(false)
  assert(!desk().siteGrant&&desk().pageGrant===url)
  assert(accountMatches(desk(),again))
  assert(!accountMatches(desk(),site))
})

test('website work binds one grant and employee and cannot combine with other inputs',()=>{
  const {org,desk,grant}=fixture()
  const job=grant()
  assert.equal(linuxApps.site,'Use signed-in website')
  validateLinux(org,job)
  for(const patch of [{grantVersion:'prior'},{accountEmployeeId:'someone-else'},{employeeId:'other'},
    {url:url+'/'},{url:url+'/other'},{url:undefined},{explore:true},{linux:'firefox'},{linux:''},
    {expression:'1+2'},{instruction:'My verification code is 123456'},{leadIds:['a']},{review:{}},
    {documents:[{id:'x'}]},{milestoneId:'milestone'},{routineId:'schedule'}]){
    assert.throws(()=>validateLinux(org,{...job,...patch}))
  }
  assert(!accountMatches({...desk(),pageGrant:url},job))
  assert(!accountMatches({...desk(),connectedOrigin:'https://other.example'},job))
  assert(!accountMatches({...desk(),network:false},job))
})

test('disconnect, revoke, erase and archive invalidate website grants without restoring earlier access',()=>{
  for(const command of ['disableLinux','offline','recover','revokePage','archive','forgotPage','erasedLinux']){
    const {act,grant,desk}=fixture()
    const job=grant(true,true)
    assert.equal(desk().siteAutonomy,true)
    if(command==='recover'){
      act('hold')
      act('handback',{recover:true,mode:'pause'})
    }else if(command==='offline')act('enableLinux',{network:false})
    else act(command)
    if(command==='archive')act('restore')
    if(!desk().network)act('enableLinux',{network:true})
    assert(!desk().siteGrant&&!desk().pageGrant&&!desk().grantVersion&&!desk().siteAutonomy)
    assert(!accountMatches(desk(),job))
    assert.equal(desk().connectedOrigin,['forgotPage','erasedLinux'].includes(command)?undefined:origin)
  }
})

test('archiving employees or removing draft or model access cancels active grants and pending approvals',()=>{
  for(const [command,data] of [['availability',{operation:'archive'}],['revoke',{scope:'work'}],
    ['access',{draft:false,leadIds:[],maxLeads:0}],['model',{blocked:true}]]){
    const {team,grant,desk}=fixture()
    const job=grant(true,true)
    team(command,data)
    assert(!desk().siteGrant&&!desk().grantVersion&&!desk().siteAutonomy)
    assert(!accountMatches(desk(),job))
  }
  const {team,act,setup}=fixture()
  setup()
  team('model',{blocked:true})
  team('model',{blocked:false,model:'fixture'})
  assert.throws(()=>act('grantPage',{url,interactive:true,confirm:true}))
})

test('automatic permission requires confirmed interactive access and stays with exactly one grant',()=>{
  const {org,desk,setup,act,grant}=fixture()
  setup(false)
  assert.throws(()=>act('grantPage',{url,interactive:false,autonomous:true,confirm:true}))
  assert(!desk().grantVersion&&!desk().siteAutonomy)
  const reader=grant(false)
  assert.throws(()=>act('autonomy',{grantVersion:reader.grantVersion,autonomous:true,confirm:true}))
  setup()
  for(const autonomous of ['true',1,null,{}])
    assert.throws(()=>act('grantPage',{url,interactive:true,autonomous,confirm:true}))
  const approved=grant(true,true)
  assert.equal(desk().siteAutonomy,true)
  assert.match(org.events.find(e=>e.type==='computer.granted').message,/automatic/)
  act('hold')
  act('handback',{mode:'resume'})
  const restored=JSON.parse(JSON.stringify(desk()))
  assert(accountMatches(restored,approved))
  assert.equal(restored.siteAutonomy,true)
  const reviewed=grant()
  assert.equal(desk().siteAutonomy,false)
  assert.notEqual(reviewed.grantVersion,approved.grantVersion)
  assert(!accountMatches(desk(),approved))
})

test('changing automatic permissions checks owner, version, active jobs and private control on commit',()=>{
  const {org,employee,desk,act,grant}=fixture()
  const job=grant()
  const change={grantVersion:job.grantVersion,autonomous:true,confirm:true}
  for(const bad of [{confirm:false},{grantVersion:'obsolete'},{autonomous:1},{autonomous:undefined}])
    assert.throws(()=>act('autonomy',{...change,...bad}))
  assert.throws(()=>computerCommand(org,'computer.autonomy',{employeeId:employee.id,...change},
    {...context(org),actor:'Employee'}),/owner/)
  for(const status of ['queued','running','stopping']){
    org.jobs.push({...job,status})
    assert.throws(()=>act('autonomy',change))
    org.jobs.pop()
  }
  act('hold')
  assert.throws(()=>act('autonomy',change))
  act('handback',{mode:'resume'})
  assert(accountMatches(desk(),job))
  const active=act('autonomy',change)
  assert.equal(active.siteAutonomy,true)
  assert.notEqual(active.grantVersion,job.grantVersion)
  assert(!accountMatches(desk(),job))
  assert.throws(()=>act('autonomy',{...change,autonomous:false}))
  const reviewed=act('autonomy',{grantVersion:active.grantVersion,autonomous:false,confirm:true})
  assert.equal(reviewed.siteAutonomy,false)
  assert.notEqual(active.grantVersion,reviewed.grantVersion)
  assert.equal(desk().connectedOrigin,origin)
  assert.equal(desk().siteGrant,url)
})

test('employee pause, time away and paused handback keep the profile but cancel automatic actions',()=>{
  for(const reason of ['pause','away','handback']){
    const {desk,act,team,grant}=fixture()
    const job=grant(true,true)
    if(reason==='handback'){
      act('hold')
      act('handback',{mode:'pause'})
    }else team('availability',{operation:reason,until:new Date(Date.now()+86400000).toISOString()})
    assert(!desk().siteAutonomy)
    assert(!accountMatches(desk(),job))
    assert.equal(desk().siteGrant,url)
    assert.equal(desk().connectedOrigin,origin)
    const grantVersion=desk().grantVersion
    assert.throws(()=>act('autonomy',{grantVersion,autonomous:true,confirm:true}))
    team('availability',{operation:'resume'})
    assert(!desk().siteAutonomy)
    assert.equal(desk().grantVersion,grantVersion)
  }
})

test('a website assignment cannot move to another employee or receive a fresh grant through reassignment',()=>{
  const {org,team,grant}=fixture()
  const {id:to}=team('hire',{name:'Casey',role:'Research',instructions:'Research exhibits.'})
  const job={...grant(),id:'job1',status:'stopped',updatedAt:context(org).now}
  org.jobs.push(job)
  assert.throws(()=>team('handoff',{to,jobId:job.id,updatedAt:job.updatedAt}),/one employee/)
  assert.equal(job.employeeId,job.accountEmployeeId)
})

test('returning private control cannot replay an attempted website action or revive revoked work',()=>{
  for(const mode of ['acted','revoked','reconnected','unchanged']){
    const {org,act,grant,desk}=fixture()
    const job={...grant(),id:'job1',status:'running',attempt:1,attemptId:'first',quoteIds:[],
      model:'fixture',siteActed:mode==='acted'}
    org.jobs.push(job)
    act('hold')
    assert.equal(job.status,'stopping')
    assert.equal(desk().interrupted,job.id)
    job.status='stopped' // runner acknowledgement
    if(mode==='revoked')act('revokePage')
    if(mode==='reconnected'){
      act('connectPage',{url,interactive:true,confirm:true})
      act('grantPage',{url,interactive:true,confirm:true})
    }
    const {restarted}=act('handback',{mode:'resume'})
    assert(!desk().held&&!desk().linuxHeld&&!desk().interrupted)
    assert.equal(restarted,mode==='unchanged')
    assert.equal(job.status,restarted?'queued':'stopped')
    assert.equal(job.attempt,restarted?2:1)
    if(!restarted){
      assert.match(job.error,mode==='acted'?/Check the account/:/revoked/)
      assert(!org.events.some(e=>e.type==='job.retry'))
    }
  }
})

test('native control jobs work offline and reject website grants, separate expressions, records and credentials',()=>{
  const {org,employee,act}=fixture()
  act('enableLinux',{network:false})
  for(const [linux,label] of [['calcApp','Control Calculator'],['editApp','Control Text Editor']]){
    const job={linux,employeeId:employee.id,leadIds:[],instruction:'Prepare a short calculation.'}
    assert.equal(linuxApps[linux],label)
    validateLinux(org,job)
    for(const patch of [{url},{explore:true},{grantVersion:'site'},{expression:'2+3'},{leadIds:['x']},
      {documents:[{}]},{review:{}},{routineId:'routine'},{milestoneId:'milestone'},{instruction:'Password: fixture'}]){
      assert.throws(()=>validateLinux(org,{...job,...patch}))
    }
  }
})
