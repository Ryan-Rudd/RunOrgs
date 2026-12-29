// Opt-in external QA test: node tests/linux-demo-site.mjs
// Needs a local Docker engine, Hermes/Ollama and tesseract (English).
// https://qa.randomly.online/login publishes these customer values for automation.
// This is intentionally fixed to that demo. Never pass live credentials here.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import sharp from 'sharp'
import {LinuxController} from '../desktop/linux/controller.mjs'
import {computerCommand} from '../desktop/service/computer.mjs'
import {generate} from '../desktop/service/hermes.mjs'
import {Service} from '../desktop/service/service.mjs'

const url='https://qa.randomly.online/wishlist'
const demo={user:'customer@example.com',password:'customer123'}
const noCredentials=value=>{
  const serialized=JSON.stringify(value)
  assert(!serialized.includes(demo.user)&&!serialized.includes(demo.password),'Demo sign-in text left private control.')
}

// Inspect only the owner's live frame, locally, in memory. Never write an
// image, print OCR output, send a screenshot to a model or access cookies.
async function screen(frame){
  const image=await sharp(Buffer.from(frame.jpeg,'base64')).resize(2560).greyscale().png().toBuffer()
  const ocr=spawnSync('tesseract',['stdin','stdout','-l','eng','--psm','11','tsv'],
    {input:image,encoding:'utf8',timeout:8000})
  assert(ocr.status===0,'Install Tesseract with English support to check the private display.')
  const words=ocr.stdout.split('\n').map(line=>line.split('\t')).filter(row=>row[0]==='5')
  return label=>{
    const row=words.find(row=>row[11]?.toLowerCase()===label)
    if(row)return {x:Math.round((2*Number(row[6])+Number(row[8]))/4),
      y:Math.round((2*Number(row[7])+Number(row[9]))/4)}
  }
}

async function signIn(desk,lease){
  const until=async (match,reason)=>{
    const end=Date.now()+35000
    do{
      const word=await screen(await desk('frame',lease))
      const result=match(word)
      if(result)return result
      await wait(500)
    }while(Date.now()<end)
    throw Error(reason)
  }
  const input=(...events)=>desk('input',{...lease,events})
  const sign=await until(word=>{
    const categories=word('categories'),products=word('products'),deals=word('deals')
    // On the fixed 1280 px Linux display the header's rightmost button
    // aligns with the three catalog links. Verify all three before clicking.
    if(categories&&products&&deals&&products.x<categories.x&&categories.x<deals.x&&
      Math.abs(products.y-categories.y)<10&&Math.abs(products.y-deals.y)<10&&products.y<250)
      return {x:1210,y:products.y}
  },'QA Store is not showing the expected navigation. No sign-in attempted.')
  await input({type:'click',...sign})
  const point=await until(word=>{
    const email=word('email'),address=word('address')
    if(word('welcome')&&word('demo')&&email&&email.x>360&&email.x<610&&address&&Math.abs(email.y-address.y)<10)
      return {x:address.x,y:address.y+34}
  },'QA Store practice login form unavailable. No sign-in attempted.')
  // Submit once, via normal private pointer and keyboard events. An extra
  // challenge, changed screen or failed sign-in must stop the test.
  await input({type:'click',...point},{type:'text',text:demo.user},{type:'key',key:'Tab'})
  await input({type:'text',text:demo.password},{type:'key',key:'Enter'})
  await wait(1200)
  await until(word=>word('products')&&word('categories')&&word('playground'),
    'The private browser did not show the demo catalog. Access was not granted.')
}

const owner={
  attach(service){this.s=service},
  scope(id){assert.equal(id,this.s.store.current);return this.s.store.load(id)},
  mutate(id,employeeId,cmd,data){
    this.scope(id)
    const result=this.s.store.update(id,(org,ctx)=>computerCommand(org,cmd,{employeeId,...data},ctx))
    this.s.changed()
    this.s.runner.pump()
    return result
  },
  command(cmd,data,id){return this.linux.command(cmd,data,id)},
  close(){}
}
const model=process.env.RUNORGS_TEST_MODEL||'llama3.2:1b'
const root=mkdtempSync(join(tmpdir(),'runorgs-https-demo-'))
const linux=owner.linux=new LinuxController(owner)
let replies=0
const service=new Service({root,key:randomBytes(32),computers:owner,journal:()=>null,
  async worker(input){
    assert(input.choosingControl&&input.employee.id===employeeId)
    noCredentials(input.instruction)
    const reply=await generate(input)
    replies++
    return reply
  }})
const call=(cmd,params={})=>service.call(cmd,params)
const state=()=>service.snapshot().org
let id,employeeId,started=false
try{
  id=(await call('org.create',{name:'Disposable HTTPS practice account'})).id
  employeeId=state().employees[0].id
  const desk=(name,data)=>call('linux.'+name,{employeeId,...data})
  const status=await desk('status')
  assert(status.online,status.message)
  if(!status.ready)await desk('build')
  assert.equal(spawnSync('tesseract',['--version']).status,0,'Install Tesseract first.')
  await call('model.probe',{model})
  started=true
  await desk('start',{network:true})
  const lease=await desk('take')
  const consent={...lease,url,interactive:true,confirm:true}
  await desk('app',{...consent,app:'connect'})
  await signIn(desk,lease)
  console.log('Verified QA Store customer homepage in private Firefox. Granting routine navigation.')
  await desk('grant',{...consent,autonomous:true})
  await desk('release',{...lease,mode:'resume'})
  await assert.rejects(desk('frame',lease))
  const {grantVersion,siteGrant,siteAutonomy,held}=state().computers[employeeId]
  assert(grantVersion&&siteGrant===url&&siteAutonomy&&!held)
  noCredentials(service.store.load(id))

  const instruction='Click “Deals”\nCheck for “% OFF”\nClick “Wishlist”\nCheck for “My Wishlist”'
  const {id:job}=await call('job.create',{instruction,linux:'site',employeeId,url,grantVersion})
  const end=Date.now()+180000
  while(true){
    assert(Date.now()<end,'Timed out waiting for the employee to complete the signed-in job.')
    const current=state().jobs.find(row=>row.id===job)
    assert(!current.interaction,'Unexpected per-step approval. No approval was sent.')
    if(['failed','stopped'].includes(current.status))throw Error(current.error)
    if(current.status==='completed'){
      assert.equal(replies,2,'Expected a real Hermes response for each control.')
      assert.equal(current.grantVersion,grantVersion)
      assert.deepEqual(current.steps,['Opened · Deals','Verified “% OFF” on screen',
        'Opened · Wishlist','Verified “My Wishlist” on screen'])
      assert(current.result.includes('My Wishlist')&&!current.result.includes('Sign In'),
        'Expected the signed-in customer wishlist.')
      assert(current.sources[0].url===url&&current.sources[0].excerpt==='')
      noCredentials(service.store.load(id))
      console.log('PASS signed-in HTTPS, fresh Firefox session, two Hermes navigation clicks, zero per-step approvals.')
      break
    }
    await wait(200)
  }
}finally{
  service.close()
  await linux.lock()
  try{
    if(started)await Promise.all([employeeId,'connected-account:'+employeeId].map(profile=>linux.host.erase(id,profile)))
  }finally{
    await linux.close()
    rmSync(root,{recursive:true,force:true})
  }
}
