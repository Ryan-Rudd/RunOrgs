// Opt-in. Two real local Hermes processes under Service, no network beyond Ollama.
import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {Service} from '../desktop/service/service.mjs'
import {stopManagedOllama} from '../desktop/service/hermes.mjs'

const root=await mkdtemp(join(tmpdir(),'runorgs-concurrent-live-'))
const config={root,key:randomBytes(32),journal:()=>null}
const model=process.env.RUNORGS_TEST_MODEL||'llama3.2:1b'
let app=new Service(config)
const org=()=>app.snapshot().org
const job=id=>org().jobs.find(j=>j.id===id)
const call=(...args)=>app.call(...args)
const start=Date.now()
const print=(...args)=>console.log(Date.now()-start,'ms',...args)
async function until(check){
  while(Date.now()-start<90000){
    if(await check())return
    await delay(25)
  }
  throw Error('Live test timed out.')
}
try{
  const {id}=await call('org.create',{name:'Synthetic Archive'})
  await call('model.probe',{model})
  print('Connected',model)
  const a=org().employees[0].id
  const {id:b}=await call('team.hire',{name:'James',role:'Researcher',instructions:'Read the assigned file.'})
  const docs=[]
  for(const [employeeId,name,year] of [[a,'Blue',1974],[b,'Gold',1988]]){
    const doc=await call('files.add',{name:name+'.txt',text:'The '+name+' gallery opened in '+year+'.'})
    await call('files.grant',{employeeId,...doc})
    docs.push(doc)
  }
  const ask=(employeeId,index)=>call('job.create',{employeeId,instruction:'When did this gallery open? Answer with the year only.',documents:[docs[index]]})
  async function checkAccess(){
    for(const [i,employee] of [a,b].entries()){
      assert.deepEqual(org().files.find(f=>f.id===docs[i].id).grants,[employee])
      await assert.rejects(ask(employee,1-i),/access ended/)
    }
  }
  await checkAccess()
  const paths=[a,b].map(e=>join(root,'workers',id,'hermes',createHash('sha256').update(e).digest('hex')))
  async function running(i){
    const folders=await readdir(paths[i]).catch(()=>[])
    if(folders.length!==1)return false
    const text=await readFile(join(paths[i],folders[0],'.hermes','SOUL.md'),'utf8').catch(()=>'')
    return text.includes(org().employees.find(e=>e.id===[a,b][i]).name)
  }
  const first=await ask(a,0), second=await ask(b,1)
  await until(async()=>{
    for(const j of [first,second])assert.equal(job(j.id).status,'running',job(j.id).error)
    return await running(0)&&await running(1)
  })
  assert.equal(app.runner.running.size,2)
  print('Both processes wrote their assigned identity under separate active Hermes homes.')
  const overlap=Date.now()
  await delay(600)
  assert.ok(await running(0)&&await running(1))
  assert.equal(app.runner.running.size,2)
  print('Concurrent local worker lifetime at least',Date.now()-overlap,'ms')
  await call('job.stop',first)
  assert.equal(job(second.id).status,'running')
  await until(()=>job(first.id).status==='stopped')
  print('First stopped. Second:',job(second.id).status)
  await until(()=>!app.runner.running.size)
  assert.equal(job(second.id).status,'completed',job(second.id).error)
  assert.match(job(second.id).result,/1988/)
  assert.doesNotMatch(job(second.id).result,/1974/)
  assert.ok(!job(first.id).result)
  print('Second returned the correct year. Reopening encrypted workspace.')
  app.close()
  // Immediate reopen must not connect to a terminating daemon.
  app=new Service(config)
  assert.equal(job(first.id).status,'stopped')
  assert.equal(job(second.id).status,'completed')
  assert.equal(app.runner.running.size,0)
  await checkAccess()
  await call('model.probe',{model})
  await call('job.retry',first)
  await until(()=>!app.runner.running.size)
  assert.equal(job(first.id).status,'completed',job(first.id).error)
  assert.match(job(first.id).result,/1974/)
  assert.doesNotMatch(job(first.id).result,/1988/)
  assert.equal(job(second.id).attempt,1)
  assert.equal(job(first.id).attempt,2)
  for(const path of paths)assert.deepEqual(await readdir(path),[])
  print('PASS: both employees answered independently. No cross grants or automatic replay.')
}finally{
  app.close()
  stopManagedOllama()
  await rm(root,{recursive:true,force:true})
}
