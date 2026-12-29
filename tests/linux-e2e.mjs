// Run after npm run build. Requires a local Linux Docker engine, Ollama,
// installed Hermes, and HTTPS access to Wikipedia. The sign-in fixture and
// both browser profiles are confined to new, disposable employee computers.
import {_electron as electron} from 'playwright'
import sharp from 'sharp'
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const qa=resolve('tmp/linux-qa')
mkdirSync(qa,{recursive:true})
const root=mkdtempSync(join(qa,'company-'))
const env={...process.env,RUNORGS_TEST_DIR:root,RUNORGS_LINUX_FIXTURE:'1'}
for(const name of Object.keys(env))if(name.startsWith('RUNORGS_PAPERCLIP_'))delete env[name]
let app,page,orgId,employeeId,stage='launch'
const machines=new Map()
let pageErrors=0
function step(name){stage=name;console.log('Testing',stage)}
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const invoke=(name,params={})=>page.evaluate(([name,params,org])=>window.runorgs.call(name,params,org),[name,params,orgId??null])
async function call(name,params){
  const reply=await invoke(name,params)
  if(!reply.ok)throw Error(name+' failed. '+reply.error)
  return reply.value
}
const state=async()=> (await invoke('state')).state.org
const desk=(command,data={})=>call('linux.'+command,{employeeId,...data})
const status=()=>desk('status')
const job=async id=>(await state()).jobs.find(j=>j.id===id)
async function until(read,ok,reason,timeout=50000,interval=200){
  const limit=Date.now()+timeout
  do{
    const value=await read()
    if(ok(value))return value
    await delay(interval)
  }while(Date.now()<limit)
  throw Error('Timeout waiting for '+reason)
}
const phase=value=>until(status,s=>s.phase===value,'Linux '+value,70000,750)
async function start(){
  app=await electron.launch({args:[process.env.RUNORGS_APP_DIR||'.'],env})
  page=await app.firstWindow()
  page.on('pageerror',()=>pageErrors++)
  page.setDefaultTimeout(45000)
  await page.locator('h1').first().waitFor()
  await page.bringToFront()
}
async function enter(){
  await click('Team')
  await click(/^Mia/)
  await click('Computer')
  await click('Linux desktop')
}
const viewer=()=>page.locator('.linux-view img').first()
async function live(){
  await page.waitForFunction(()=>{
    const i=document.querySelector('.linux-view img')
    return i?.complete&&i.naturalWidth===1280&&i.naturalHeight===800
  })
}
// Decode what the owner's viewer displays. Do not save private images,
// forward them to a model or print any input or screen contents.
async function frame(){
  const b64=await viewer().evaluate(async i=>{
    if(!i.complete||!i.naturalWidth)return ''
    if(i.src.startsWith('data:image/jpeg;base64,'))return i.src.split(',')[1]
    const canvas=document.createElement('canvas')
    canvas.width=i.naturalWidth;canvas.height=i.naturalHeight
    canvas.getContext('2d').drawImage(i,0,0)
    return canvas.toDataURL('image/jpeg',.95).split(',')[1]
  })
  return b64?Buffer.from(b64,'base64'):null
}
async function marker(bytes){
  if(!bytes)return
  // The local fixture presents a 110px orange tile before authentication,
  // then a green tile only after server verification or a valid cookie.
  const rgb=await sharp(bytes).removeAlpha().raw().toBuffer()
  let green=0,orange=0
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
    if(Math.abs(r-32)+Math.abs(g-113)+Math.abs(b-71)<24)green++
    if(Math.abs(r-195)+Math.abs(g-71)+Math.abs(b-19)<24)orange++
  }
  if(green>6500&&orange<1500)return 'signed in'
  if(orange>6500&&green<1500)return 'form'
}
const waitMarker=expected=>until(async()=>marker(await frame()),v=>v===expected,'private form state '+expected,45000,400)
async function publicFrame(name,prior){
  await live()
  await delay(1200)
  const image=await until(frame,bytes=>bytes?.length>4000,'public frame')
  assert.equal((await status()).phase,'online')
  assert.equal(await marker(image),undefined,'Private content appeared on a public desktop')
  const small=await sharp(image).resize(160,100).greyscale().raw().toBuffer()
  if(prior)assert(small.filter((v,i)=>Math.abs(v-prior[i])>30).length>100,'Desktop did not change')
  writeFileSync(join(qa,name+'.jpg'),image)
  await page.screenshot({path:join(qa,name+'.png')})
  if(name==='calculator'){
    // The image pins the stock galculator window to the upper left of X11.
    // Check the displayed number independently of the service's receipt.
    const input=await sharp(image).extract({left:135,top:55,width:182,height:47})
      .greyscale().resize({width:600}).png().toBuffer()
    const ocr=spawnSync('tesseract',['stdin','stdout','--psm','7','-c','tessedit_char_whitelist=0123456789'],
      {input,encoding:'utf8',timeout:10000})
    if(ocr.error?.code==='ENOENT')console.log('Tesseract unavailable. Check calculator.jpg manually.')
    else{
      assert.equal(ocr.status,0,'Could not read the calculator screen')
      assert.equal(ocr.stdout.trim(),'492','Display differs from calculation. Check calculator.jpg.')
      console.log('Verified the actual galculator display via local OCR.')
    }
  }
  return small
}
async function completed(id){
  const j=await until(()=>job(id),j=>['completed','failed','stopped'].includes(j?.status),'Hermes result',160000,320)
  assert.equal(j.status,'completed',j.error||'No completed job')
  assert(j.result.trim().length>5)
  assert.equal(j.artifacts[0].content,j.result)
  assert.equal(j.employeeId,employeeId)
  return j
}
async function returnControl(){
  await click('Return control')
  await click('Return and continue')
  await until(state,o=>!o.computers[employeeId].held,'private handback',85000)
}
async function signIn(open=true){
  if(open)await click('Firefox')
  await live()
  await waitMarker('form')
  await click('Use keyboard')
  // Constants accepted only by the offline guest fixture, never a live site.
  await page.keyboard.type('studio',{delay:45})
  await page.keyboard.press('Tab')
  await page.keyboard.type('practice',{delay:45})
  await page.keyboard.press('Enter')
  await waitMarker('signed in')
  await page.keyboard.press('Escape')
  await viewer().click()
  await button('Release keyboard').waitFor()
  await page.keyboard.press('Escape')
  assert(!JSON.stringify(await state()).includes('studio_sample='))
}
async function accountTest(){
  step('connecting a dedicated read-only account through the visible Linux desktop')
  await click('Take control privately')
  await phase('private')
  await click('Connect employee account')
  const url='https://studio.example/'
  await page.getByLabel('Account page',{exact:true}).fill(url)
  assert(await button('Open account page').isDisabled())
  await page.getByRole('checkbox',{name:/using a dedicated read-only/}).check()
  await click('Open account page')
  await signIn(false)
  const allow='Allow employee to read this page'
  assert(await button(allow).isDisabled())
  await page.getByRole('checkbox',{name:/Allow Mia and the local model/}).check()
  await click(allow)
  const grant=await until(state,o=>o.computers[employeeId].pageGrant===url,'approved account page')
  const grantVersion=grant.computers[employeeId].grantVersion
  await returnControl()
  step('using the saved sign-in for an exact page through real Hermes')
  await click('Read account page')
  const instruction='On what day does the studio open? Answer in one sentence.'
  await page.getByPlaceholder('Describe what you need…').fill(instruction)
  await click('Assign to Mia')
  const assigned=await until(async()=>(await state()).jobs.find(j=>j.linux==='account'),Boolean,'account assignment')
  const result=await completed(assigned.id)
  assert.equal(result.url,url)
  assert.equal(result.grantVersion,grantVersion)
  assert.match(result.result,/Tuesday/i)
  assert.equal(result.sources[0].excerpt,'')
  assert(!result.journal)
  const req={instruction,employeeId,linux:'account',url,grantVersion}
  assert(!(await invoke('job.create',{...req,url:url+'other'})).ok)
  step('reading the same approved report again after restarting RunOrgs')
  await app.close()
  await start()
  assert.equal((await status()).pageGrant,url)
  const second=await completed((await call('job.create',req)).id)
  assert.notEqual(second.id,result.id)
  assert.match(second.result,/Tuesday/i)
  await enter()
  await click('Revoke access')
  await until(state,o=>!o.computers[employeeId].pageGrant,'revoke')
  assert(!(await invoke('job.create',req)).ok)
  console.log('Verified saved account read, denied another page and denied the revoked grant.')
  await page.getByText('Desktop settings',{exact:true}).click()
  await page.getByText('Remove employee account…',{exact:true}).click()
  await page.getByLabel('Type Mia to remove the employee account').fill('Mia')
  await click('Remove employee account')
  await until(status,s=>!s.connectedOrigin,'dedicated profile removal')
  await click('Start Linux desktop')
  await phase('online')
  await live()
}
async function eraseDisposable(){
  if(!machines.size)return
  // If a test failed during private control, stopping the viewer fences
  // access. Reacquire just this synthetic employee to release it paused.
  await click('Team')
  const org=await state()
  assert.equal(org.id,orgId)
  for(const j of org.jobs.filter(j=>['queued','running'].includes(j.status)))await call('job.stop',{id:j.id})
  await until(state,o=>!o.jobs.some(j=>['queued','running','stopping'].includes(j.status)),'worker shutdown')
  for(const [id,name] of machines){
    employeeId=id
    let s=await until(status,s=>!['starting','stopping','private'].includes(s.phase),'viewer close',65000,650)
    if(s.phase==='locked'){
      const {ticket}=await desk('take')
      await desk('release',{ticket,mode:'pause'})
      s=await phase('asleep')
    }
    if(s.phase==='online')await desk('sleep')
    if(s.enabled)await desk('disable')
    await desk('erase',{confirm:name})
  }
}
try{
  await start()
  await call('org.create',{name:'Forma Studio'})
  const org=await state()
  orgId=org.id
  employeeId=org.employees[0].id
  const james=await call('team.hire',{name:'James',role:'Research',instructions:'Verify public facts with sources.'})
  step('installed Hermes with a local text model')
  await call('model.probe',{model:process.env.RUNORGS_TEST_MODEL||'llama3.2:1b'})
  await enter()
  const initial=await status()
  assert(initial.online,initial.message)
  if(!initial.ready){
    step('preparing the desktop image')
    await click('Prepare Linux desktop')
    await until(status,s=>s.ready,'desktop image',16*60*1000,3000)
  }
  step('starting Linux and watching the actual display')
  machines.set(employeeId,org.employees[0].name)
  await page.getByRole('checkbox',{name:/Allow public websites/}).check()
  await click('Start Linux desktop')
  assert((await phase('online')).network)
  await live()
  const empty=await publicFrame('awake')
  await click('Zoom in')
  await click('Fit')
  await click('Stop stream')
  await click('Watch live')
  await live()
  assert(!(await invoke('linux.watch',{employeeId})).ok)
  assert(!(await invoke('linux.input',{employeeId,ticket:'invalid',events:[{type:'key',key:'Enter'}]})).ok)
  assert(!(await invoke('job.create',{employeeId:james.id,linux:'editor',instruction:'Draft a private note.'})).ok)
  await accountTest()
  step('taking control during a real employee assignment')
  const {id}=await call('job.create',{employeeId,linux:'firefox',url:'https://en.wikipedia.org/wiki/Boca_Raton,_Florida',
    instruction:'Open the History section and tell me what year Boca Raton was incorporated.'})
  await until(()=>job(id),j=>j.status==='running','first employee attempt',20000,50)
  await click('Take control privately')
  await phase('private')
  await live()
  assert.equal((await job(id)).status,'stopped')
  assert(!(await invoke('linux.watch',{employeeId})).ok)
  assert(!(await invoke('computer.take',{employeeId})).ok)
  step('private Firefox sign-in using only the synthetic local service')
  await signIn()
  step('locking the desktop, restarting RunOrgs and checking the saved session')
  await click('Lock and leave')
  await phase('locked')
  await app.close()
  await start()
  assert.equal((await status()).phase,'locked')
  await enter()
  await click('Open private control')
  await phase('private')
  await click('Firefox')
  await waitMarker('signed in')
  step('previewing and sharing just a selected sentence')
  const line='The studio opens on Tuesday.'
  const img=viewer()
  await img.scrollIntoViewIfNeeded()
  const rect=await img.boundingBox()
  const y=rect.y+690*rect.height/800
  await page.mouse.move(rect.x+395*rect.width/1280,y)
  await page.mouse.down()
  await page.mouse.move(rect.x+900*rect.width/1280,y,{steps:8})
  await page.mouse.up()
  await delay(500)
  await click('Share selected text')
  const dialog=page.getByRole('dialog')
  await dialog.getByText(line,{exact:true}).waitFor({timeout:10000})
  assert(await button('Share with Mia').isDisabled())
  assert(!(await state()).files?.length)
  await dialog.getByRole('checkbox').check()
  await click('Share with Mia')
  const saved=await until(state,o=>o.files?.length===1,'reviewed copy')
  const f=saved.files[0]
  assert.equal(f.text,line)
  assert.deepEqual(f.grants,[employeeId])
  step('handing back to a fresh public Firefox process and reading Wikipedia')
  await returnControl()
  const web=await completed(id)
  assert.equal(web.attempt,2)
  const history=web.sources.find(s=>s.url.endsWith('#History'))
  assert(history,'Missing History source')
  assert.match(history.excerpt,/1925/)
  assert.match(web.result,/1925/)
  await click('Watch live')
  const browser=await publicFrame('firefox',empty)
  step('answering from the reviewed file using real Hermes')
  await click('Ask Mia about this text')
  const question='What day does the studio open? Quote the supporting sentence.'
  await page.getByPlaceholder('Describe what you need…').fill(question)
  await click('Assign to Mia')
  const follow=await until(async()=>(await state()).jobs.find(j=>j.instruction===question),Boolean,'shared assignment')
  assert.deepEqual(follow.documents,[{id:f.id,version:f.version}])
  const answer=await completed(follow.id)
  assert.match(answer.result,/Tuesday/i)
  await enter()
  await click('Watch live')
  await live()
  step('saving an employee-authored document in Mousepad')
  const draft=await completed((await call('job.create',{employeeId,linux:'editor',
    instruction:'Write one short welcome note for a new customer of a print studio. Include the word welcome.'})).id)
  assert.match(draft.desktopFile,/^Draft-[a-f0-9]{10}\.txt$/)
  assert.equal(draft.artifacts[0].name,draft.desktopFile)
  assert.match(draft.result,/welcome/i)
  const editor=await publicFrame('editor',browser)
  step('entering a calculation in galculator and checking the independent receipt')
  const math=await completed((await call('job.create',{employeeId,linux:'calculator',expression:'123*4',
    instruction:'Calculate the cost of four identical sets and explain the operation.'})).id)
  assert.match(math.result,/^123\*4 = 492/)
  await publicFrame('calculator',editor)
  await click('Stop stream')
  step('working on two different Linux computers at once')
  machines.set(james.id,'James')
  const second=await call('linux.start',{employeeId:james.id,network:true})
  const concurrent=await Promise.all([employeeId,james.id].map((id,i)=>call('job.create',{employeeId:id,
    linux:'calculator',expression:i?'14*2':'16+3',instruction:'Explain the calculation in one sentence.'})))
  await until(state,o=>concurrent.every(({id})=>o.jobs.some(j=>j.id===id&&j.status==='running')),'simultaneous runs')
  const pair=await until(state,o=>concurrent.every(({id})=>o.jobs.some(j=>j.id===id&&['completed','failed','stopped'].includes(j.status))),'concurrent jobs',180000)
  const results=concurrent.map(({id})=>pair.jobs.find(j=>j.id===id))
  assert(results.every(j=>j.status==='completed'))
  assert.match(results[0].result,/^16\+3 = 19/)
  assert.match(results[1].result,/^14\*2 = 28/)
  console.log('Both employees ran concurrently and returned separate results.')
  await desk('sleep')
  await phase('asleep')
  step('checking a second employee has an independent login profile')
  const mia=employeeId
  employeeId=james.id
  const {ticket}=second
  const denied=await invoke('linux.frame',{employeeId:mia,ticket})
  assert(!denied.ok)
  const privateView=await desk('take')
  try{
    assert(!(await invoke('linux.frame',{employeeId,ticket})).ok)
    await desk('app',{app:'browser',ticket:privateView.ticket})
    await until(async()=>marker(Buffer.from((await desk('frame',{ticket:privateView.ticket})).jpeg,'base64')),
      value=>value==='form','independent login form',45000,400)
  }finally{
    await desk('release',{ticket:privateView.ticket,mode:'pause'})
  }
  const serialized=JSON.stringify(await state())
  assert(!serialized.includes('studio_sample=')&&!serialized.includes('127.0.0.1:8765')&&!serialized.includes('name=studio&pass='))
  assert.equal(pageErrors,0)
}catch(e){
  console.error('FAILED at '+stage)
  throw e
}finally{
  try{
    if(page&&!page.isClosed())await eraseDisposable()
  }finally{await app?.close()}
  rmSync(root,{recursive:true,force:true})
}
console.log('PASS Linux desktops, real Hermes, private fixture, restart, public Firefox, Mousepad, Calculator and profile isolation. Test computers removed.')
