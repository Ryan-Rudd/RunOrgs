// No login. Exercise the same production interactive origin grant and
// JS event path on public HTTPS, then tear down both temporary volumes.
import {LinuxController} from '../desktop/linux/controller.mjs'
import {Service} from '../desktop/service/service.mjs'
import {computerCommand} from '../desktop/service/computer.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

const root=mkdtempSync(join(tmpdir(),'runorgs-tabs-'))
const owner={
  attach(service){this.s=service},
  scope(id){assert.equal(id,this.s.store.current);return this.s.store.load(id)},
  mutate(id,employeeId,cmd,data){
    this.scope(id)
    const result=this.s.store.update(id,(org,ctx)=>computerCommand(org,cmd,{employeeId,...data},ctx))
    this.s.runner.pump()
    return result
  },
  command(cmd,data,id){return this.linux.command(cmd,data,id)},
  close(){}
}
const linux=owner.linux=new LinuxController(owner)
const service=new Service({root,key:randomBytes(32),computers:owner,journal:()=>null})
const mode=process.argv[2]||'tabs'
const sites={
  find:['https://www.w3.org/WAI/ARIA/apg/patterns/tabs/examples/tabs-manual/','Find “Carl Joachim Andersen”'],
  tabs:['https://www.w3.org/WAI/ARIA/apg/patterns/tabs/examples/tabs-manual/','Click “Carl Andersen”\nCheck for “Carl Joachim Andersen”'],
  instagram:['https://www.instagram.com/instagram/','Click “Reels”'],
  clip:['https://www.instagram.com/instagram/','Open the first “Clip” link'],
  about:['https://about.instagram.com/','Click “Instagram navigation menu”\nClick “Our story”\nCheck for “Where everyday moments bring friends together”'],
  reels:['https://about.instagram.com/','Click “Reels”']
}
assert(Object.hasOwn(sites,mode))
const [url,instruction]=sites[mode]
// Observe only a disposable public session. Never enter a login or accept
// review prompts on behalf of the operator. Keep only test assertions.
let initial,latest,clicks=0
const siteWork=linux.siteWork.bind(linux)
linux.siteWork=(company,id,url,version,signal,perform)=>siteWork(company,id,url,version,signal,session=>perform({
  ...session,
  async open(){
    initial=await session.open()
    return initial
  },
  async act(input){
    assert.equal(input.automatic,true)
    clicks++
    latest=await session.act(input)
    return latest
  }
}))
const call=(cmd,params={})=>service.call(cmd,params)
const {id}=await call('org.create',{name:'Temporary public website check'})
const state=()=>service.snapshot().org
const employeeId=state().employees[0].id
const desk=(name,data)=>call('linux.'+name,{employeeId,...data})
try{
  const status=await desk('status')
  assert(status.online,status.message)
  if(!status.ready)await desk('build')
  await call('model.probe',{model:process.env.RUNORGS_TEST_MODEL||'llama3.2:1b'})
  await desk('start',{network:true})
  const lease=await desk('take')
  const consent={...lease,url,interactive:true,confirm:true}
  await desk('app',{...consent,app:'connect'})
  await desk('grant',{...consent,autonomous:true})
  await desk('release',{...lease,mode:'resume'})
  const {grantVersion}=state().computers[employeeId]
  const {id:job}=await call('job.create',{instruction,
    linux:'site',employeeId,url,grantVersion})
  const end=Date.now()+150000
  while(true){
    assert(Date.now()<end,'No result before timeout.')
    const current=state().jobs.find(row=>row.id===job)
    if(['failed','stopped'].includes(current.status)){
      if((mode==='instagram'||mode==='clip')&&current.needsSignIn&&initial?.sensitive&&clicks===0){
        console.log('BLOCKED Instagram public profile required private inspection. No input or approval.')
        process.exitCode=2
        break
      }
      throw Error(current.error)
    }
    if(current.status==='completed'){
      if(mode==='find')assert(clicks>=1&&clicks<=5)
      else assert.equal(clicks,mode==='about'?2:1)
      assert.notEqual(initial.snapshot,latest.snapshot)
      if(mode==='tabs'||mode==='find'){
        assert(!initial.text.includes('Carl Joachim Andersen'))
        assert(latest.text.includes('Carl Joachim Andersen'))
        assert(current.steps.some(step=>step.includes('Verified')))
      }else{
        assert.notEqual(initial.text,latest.text)
        assert.equal(new URL(latest.url).origin,new URL(url).origin)
        if(mode==='about'){
          assert.equal(new URL(latest.url).pathname,'/about-us')
          assert.deepEqual(current.steps.slice(0,2),['Clicked · Instagram navigation menu','Opened · Our story'])
          assert(current.steps[2].startsWith('Verified'))
        }
        if(mode==='reels')assert.equal(new URL(latest.url).pathname,'/features/reels')
        if(mode==='instagram')assert.match(new URL(latest.url).pathname,/\/reels\//)
        if(mode==='clip')assert.match(new URL(latest.url).pathname,/\/reel\//)
      }
      console.log('PASS',mode,'public HTTPS click through real Hermes. Page changed and no approvals were required.')
      break
    }
    assert(!current.interaction,'Unexpected owner intervention')
    await wait(200)
  }
}finally{
  service.close()
  await linux.lock()
  try{
    for(const profile of [employeeId,'connected-account:'+employeeId])await linux.host.erase(id,profile)
  }finally{
    await linux.close()
    rmSync(root,{recursive:true,force:true})
  }
}
