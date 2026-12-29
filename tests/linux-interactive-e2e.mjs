// Run after npm run build with Docker, Hermes and a local Ollama model.
// The reserved studio.example site is served in the disposable Linux guest.
// No external account, customer data, trace or private screenshot is used.
import {_electron as electron} from 'playwright'
import {mkdirSync,mkdtempSync,realpathSync,rmSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const qa=resolve('tmp/linux-qa')
mkdirSync(qa,{recursive:true})
const root=mkdtempSync(join(qa,'interactive-'))
const env={...process.env,RUNORGS_TEST_DIR:root,RUNORGS_LINUX_FIXTURE:'1'}
for(const name of Object.keys(env))if(name.startsWith('RUNORGS_PAPERCLIP_'))delete env[name]
const url='https://studio.example/workspace'
const skipFreeform=process.env.RUNORGS_SKIP_FREEFORM==='1'
const screenshots=process.argv.includes('--screenshots')
const gallery=join(qa,'website')
if(screenshots)mkdirSync(gallery,{recursive:true})
let app,page,orgId,employeeId,stage='launch',pageErrors=0
function step(name){stage=name;console.log('Testing',stage)}
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const checkbox=name=>page.getByRole('checkbox',{name})
const automatic=()=>page.getByRole('radio',{name:/Handle routine steps automatically/})
const reviewed=()=>page.getByRole('radio',{name:/Review every step/})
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
// Opt-in README captures from the synthetic company only. Never capture
// private control, an employee screen, or a third-party account.
async function capture(name){
  if(!screenshots)return
  const org=await state()
  assert.equal(org.id,orgId)
  assert.equal(org.name,'Forma Studio')
  assert(!org.computers[employeeId]?.held)
  assert.equal(await page.locator('.linux-view img').count(),0)
  await page.evaluate(()=>document.fonts.ready)
  await page.mouse.move(1,1)
  await page.screenshot({path:join(gallery,name+'.png'),animations:'disabled'})
}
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
  const profile=await app.evaluate(({app})=>app.isPackaged?null:app.getPath('userData'))
  assert(profile&&realpathSync(profile)===realpathSync(root),'A disposable test profile is required')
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

// Check the color tile painted in Firefox, independent of the job result.
// All private pixels stay in the viewer. Only the assertion crosses to Node.
async function tile(expected){
  const colors={login:[195,71,19],empty:[32,113,71],saved:[35,88,196]}
  await page.waitForFunction(([r,g,b])=>{
    const img=document.querySelector('.linux-view img')
    if(!img?.complete||img.naturalWidth!==1280||img.naturalHeight!==800)return false
    const canvas=document.createElement('canvas')
    canvas.width=320;canvas.height=200
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,320,200)
    const data=ctx.getImageData(0,0,320,200).data
    let count=0
    for(let i=0;i<data.length;i+=4)
      if(Math.abs(r-data[i])+Math.abs(g-data[i+1])+Math.abs(b-data[i+2])<24)count++
    return count>420
  },colors[expected],{polling:400})
}
async function openSite(){
  if((await status()).phase==='asleep'){
    await checkbox(/Allow public websites/).check()
    await click('Start Linux desktop')
    assert((await phase('online')).network)
  }
  await click('Take control privately')
  await phase('private')
  await click('Connect employee account')
  await page.getByLabel('Account page',{exact:true}).fill(url)
  const interactive=checkbox(/Allow interactive website access/)
  assert(!await interactive.isChecked())
  await interactive.check()
  assert(await button('Open account page').isDisabled())
  await checkbox(/dedicated low-privilege employee account/).check()
  await click('Open account page')
}
async function giveBack(){
  await click('Return control')
  await click('Return and continue')
  await until(state,o=>!o.computers[employeeId].held,'private handback',85000)
}
async function connect(){
  step('signing in privately on the isolated Firefox fixture')
  await openSite()
  await tile('login')
  await click('Use keyboard')
  // Accepted only by the local, synthetic test endpoint in the guest.
  await page.keyboard.type('studio',{delay:45})
  await page.keyboard.press('Tab')
  await page.keyboard.type('practice',{delay:45})
  await page.keyboard.press('Enter')
  await tile('empty')
  await page.keyboard.press('Escape')
  const grant='Allow employee to use this website'
  assert(await automatic().isChecked(),'New interactive access should default to automatic steps')
  assert(!await reviewed().isChecked())
  assert(await button(grant).isDisabled())
  await checkbox(/Allow Mia and the local model to use only this website/).check()
  await click(grant)
  const org=await until(state,o=>o.computers[employeeId].siteGrant===url,'website grant')
  const c=org.computers[employeeId]
  assert(c.grantVersion&&!c.pageGrant)
  assert.equal(c.siteAutonomy,true)
  await giveBack()
  return c.grantVersion
}
// Each invocation creates and removes a run-* directory inside this
// employee's Hermes home. Check directory metadata, never model inputs.
// Probing the model alone cannot touch this employee's workspace.
function hermesRunTime(){
  const user=createHash('sha256').update(employeeId).digest('hex')
  const home=join(root,'workers',orgId,'hermes',user)
  return statSync(home,{bigint:true,throwIfNoEntry:false})?.mtimeNs??0n
}
const beforeRuns=new Map()
async function assign(label,linux,instruction){
  const prior=new Set((await state()).jobs.map(j=>j.id))
  await click(label)
  assert.equal(await page.getByLabel('Work in',{exact:true}).inputValue(),linux)
  await page.getByPlaceholder('Describe what you need…').fill(instruction)
  if(linux==='site'&&instruction.includes('Team briefing'))await capture('website-assignment')
  const stamp=hermesRunTime()
  await click('Assign to Mia')
  const {jobs}=await until(state,o=>o.jobs.some(j=>!prior.has(j.id)),'new app assignment')
  const matches=jobs.filter(j=>!prior.has(j.id))
  assert.equal(matches.length,1)
  const j=matches[0]
  assert.equal(j.instruction,instruction)
  assert.equal(j.linux,linux)
  assert.equal(j.employeeId,employeeId)
  beforeRuns.set(j.id,stamp)
  return j.id
}
const ended=j=>['failed','stopped','completed'].includes(j.status)
async function completed(id,minSteps,unattended=false){
  const j=await until(()=>job(id),j=>{
    if(unattended)assert(!j.interaction,'Automatic website task requested a step approval')
    return ended(j)
  },'Hermes result',180000,320)
  assert.equal(j.status,'completed',j.error||'No completed job')
  assert(hermesRunTime()>beforeRuns.get(id),'No new Hermes run in the employee workspace')
  assert(j.steps?.length>=minSteps,'Missing app action receipts')
  assert.equal(j.artifacts[0].content,j.result)
  assert(!j.interaction)
  const visible=page.locator('article.card.note')
  await visible.waitFor()
  assert.equal(await visible.textContent(),j.result)
  assert.equal(await page.locator('.site-history li').count(),j.steps.length)
  return j
}
async function review(id,grantVersion,expected,priorToken,decision='allow'){
  const j=await until(()=>job(id),j=>ended(j)||j.interaction&&j.interaction.token!==priorToken,
    'website review step',180000,240)
  assert.equal(j.status,'running',j.error||'Unexpected end of website assignment')
  assert.equal(j.url,url)
  assert.equal(j.grantVersion,grantVersion)
  const action=j.interaction
  assert(action.token)
  assert.equal(action.url,url)
  assert(Date.parse(action.expiresAt)>Date.now())
  // Bind the UI to the same operation we inspected in the service. A
  // response for the previous step must never approve a different action.
  const review=page.locator('.site-review')
  let allow='Allow this step'
  if(expected.fields){
    assert(Array.isArray(action.fields))
    const byLabel=(a,b)=>a.label.localeCompare(b.label)
    assert.deepEqual(action.fields.toSorted(byLabel),expected.fields.toSorted(byLabel))
    allow='Allow '+expected.fields.length+' entries'
    await review.getByRole('button',{name:allow,exact:true}).waitFor()
    const targets=review.locator('.site-target')
    const entries=review.locator('.site-entry')
    assert.equal(await targets.count(),expected.fields.length)
    assert.equal(await entries.count(),expected.fields.length)
    for(const [index,field] of action.fields.entries()){
      assert((await targets.nth(index).textContent()).includes(field.label))
      assert.equal(await entries.nth(index).textContent(),field.text)
    }
    if(screenshots){
      await review.evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}))
      await capture('website-review')
    }
  }else{
    assert(!action.fields?.length)
    assert.equal(action.kind,expected[2]||(expected[1]?'text':'button'))
    assert.equal(action.label,expected[0])
    assert.equal(action.text||'',expected[1]||'')
    await review.locator('.site-target').getByText(expected[0],{exact:true}).waitFor()
    if(expected[1])await review.locator('.site-entry').getByText(expected[1],{exact:true}).waitFor()
  }
  await review.getByText(url,{exact:true}).waitFor()
  if(priorToken)assert(!(await invoke('job.interact',{id,token:priorToken,allow:true})).ok)
  if(decision==='wait')return action.token
  assert.equal(decision,'allow')
  await review.getByRole('button',{name:allow,exact:true}).click()
  return action.token
}
async function automaticWebsite(grantVersion){
  step('restarting RunOrgs with automatic access to the signed-in employee account')
  await app.close()
  await start()
  const access=(await state()).computers[employeeId]
  assert.equal(access.siteGrant,url)
  assert.equal(access.grantVersion,grantVersion)
  assert.equal(access.siteAutonomy,true)
  await enter()
  if(screenshots){
    await button('Use signed-in website').waitFor()
    await capture('website-connected')
  }

  step('letting Hermes open, fill and save one requested draft without step approvals')
  const id=await assign('Use signed-in website','site',screenshots?
    'New draft, title “Team briefing”, message “Meet on Monday”, priority “Urgent” and save it.':
    'Create a new draft titled “Team briefing” with message “Meet on Monday”, set priority to “Urgent” and save the draft.')
  // No keyboard, pointer or approval calls until the real website responds.
  const saved=await completed(id,5,true)
  assert.equal(saved.grantVersion,grantVersion)
  assert(saved.siteActed&&!saved.journal)
  assert.match(saved.result,/Draft saved · Team briefing · Meet on Monday · Urgent · No summary/)
  assert.equal(await page.locator('.site-review').count(),0)
  assert(saved.steps.some(s=>s.includes('Save draft')),'Missing explicit Save draft receipt')
  await capture('website-result')

  step('switching the existing account to reviewed access while idle, without signing in again')
  await enter()
  await click('Change website access')
  assert(await automatic().isChecked())
  await capture('website-access')
  await reviewed().check()
  await click('Save website access')
  const org=await until(state,o=>{
    const c=o.computers[employeeId]
    return c.siteGrant===url&&c.grantVersion&&c.grantVersion!==grantVersion&&!c.siteAutonomy
  },'reviewed website grant')
  const next=org.computers[employeeId]
  assert.equal(next.connectedOrigin,access.connectedOrigin)
  assert(!next.held)
  assert(!(await invoke('job.create',{employeeId,linux:'site',instruction:'Click “New draft”',url,grantVersion})).ok,
    'The superseded automatic grant was still accepted')
  return next.grantVersion
}
async function website(){
  const grantVersion=await automaticWebsite(await connect())
  const req={employeeId,linux:'site',instruction:'Click “New draft”',url,grantVersion}
  assert(!(await invoke('job.create',{...req,url:'https://other.example/workspace'})).ok)
  assert(!(await invoke('job.create',{...req,linux:'account'})).ok)

  step('declining a website step before it can run')
  const denied=await assign('Use signed-in website','site',req.instruction)
  const declineToken=await review(denied,grantVersion,['New draft'],undefined,'wait')
  assert.match(await page.locator('.site-review .site-context').textContent(),/Team briefing · Meet on Monday · Urgent · No summary/)
  await click('Decline step')
  const rejected=await until(()=>job(denied),ended,'declined step')
  assert.equal(rejected.status,'failed')
  assert.match(rejected.error,/Step declined/i)
  assert(!rejected.interaction&&!rejected.siteActed)
  assert(!(await invoke('job.interact',{id:denied,token:declineToken,allow:true})).ok)

  if(!skipFreeform){
    step('asking Hermes to choose a control for a plain-language goal')
    await enter()
    const free=await assign('Use signed-in website','site','Start a fresh draft')
    await review(free,grantVersion,['New draft'])
    const opened=await completed(free,1)
    assert.match(opened.result,/Title/i)
    assert.match(opened.result,/Message/i)
    assert.doesNotMatch(opened.result,/Draft saved/i)

    step('creating a website draft from one natural instruction with a grouped form review')
    await enter()
    const natural=await assign('Use signed-in website','site',
      screenshots?'Draft title “Spring opening”, message “Doors open Friday”, priority “Urgent” and save it.':
      'Create a new draft titled “Spring opening” with message “Doors open Friday”, set priority to “Urgent” and save the draft.')
    const first=await review(natural,grantVersion,['New draft'])
    const fields=[
      {label:'Title',kind:'text',text:'Spring opening'},
      {label:'Message',kind:'text',text:'Doors open Friday'},
      {label:'Priority',kind:'select',text:'Urgent'}
    ]
    const entries=await review(natural,grantVersion,{fields},first)
    await review(natural,grantVersion,['Save draft'],entries)
    const saved=await completed(natural,3)
    assert.match(saved.result,/Draft saved/)
    for(const {text} of fields)assert(saved.result.includes(text),'Missing value from the saved website draft')
    assert(saved.siteActed&&!saved.journal)
  }else console.log('SKIP plain-language website assignments')

  step('opening the form, typing, selecting a priority, checking a box and saving with per-step owner review')
  await enter()
  const id=await assign('Use signed-in website','site',[
    'Click “New draft”','Type “Campaign notes” into “Title”','Type “Ready for review” into “Message”',
    'Select “Urgent” from “Priority”','Click “Include summary”',
    'Click “Save draft”','Check for “Draft saved”'
  ].join('\n'))
  let token
  for(const expected of [
    ['New draft'],['Title','Campaign notes'],['Message','Ready for review'],
    ['Priority','Urgent','select'],['Include summary','','checkbox'],['Save draft']
  ]){
    token=await review(id,grantVersion,expected,token)
  }
  const result=await completed(id,6)
  assert.match(result.result,/Draft saved/i)
  assert.match(result.result,/Campaign notes/i)
  assert.match(result.result,/Ready for review/i)
  assert.match(result.result,/Urgent/)
  assert.match(result.result,/Summary included/)
  assert(result.siteActed&&!result.journal)
  assert(!(await invoke('job.interact',{id,token,allow:true})).ok)

  step('restarting RunOrgs and verifying that a new Firefox session reads the saved server-side draft')
  await app.close()
  await start()
  assert.equal((await status()).siteGrant,url)
  await enter()
  const waiting=await assign('Use signed-in website','site',req.instruction)
  const pending=await review(waiting,grantVersion,['New draft'],undefined,'wait')
  const context=await page.locator('.site-review .site-context').textContent()
  assert.match(context,/Campaign notes · Ready for review · Urgent · Summary included/)
  step('revoking account access while a step awaits owner review')
  await enter()
  await click('Revoke access')
  await until(state,o=>!o.computers[employeeId].siteGrant,'revoke website')
  const interrupted=await until(()=>job(waiting),ended,'cancellation after revocation')
  assert.equal(interrupted.status,'stopped')
  assert(!interrupted.interaction&&!interrupted.siteActed)
  assert(!(await invoke('job.interact',{id:waiting,token:pending,allow:true})).ok)
  assert(!(await invoke('job.create',req)).ok)
  await openSite()
  await tile('saved')
  await giveBack()
  assert(!(await invoke('job.create',req)).ok)
  console.log('Confirmed a durable draft in the reopened private browser and denied the revoked grant.')
}
async function nativeApps(){
  step('typing, appending and saving an actual document in Mousepad')
  await enter()
  const edit=await assign('Control Text Editor','editApp','Type “Team notes”\nAppend “ are ready”\nSave document')
  const doc=await completed(edit,3)
  assert.match(doc.desktopFile,/^Draft-[a-f0-9]{10}\.txt$/)
  assert.equal(doc.artifacts[0].name,doc.desktopFile)
  assert.match(doc.result,/Team notes\s+are ready/)
  await capture('linux-editor-result')
  step('entering an expression, pressing Equals and verifying the galculator readback')
  await enter()
  const calc=await assign('Control Calculator','calcApp','Enter “123*4”\nClick “Equals”')
  const receipt=await completed(calc,2)
  assert.match(receipt.result,/\b492\b/)
  await capture('linux-calculator-result')
}
async function eraseDisposable(){
  if(!employeeId)return
  await click('Team')
  const org=await state()
  assert.equal(org.id,orgId)
  const active=j=>['queued','running','stopping'].includes(j.status)
  for(const j of org.jobs.filter(active))if(j.status!=='stopping')await call('job.stop',{id:j.id})
  await until(state,o=>!o.jobs.some(active),'worker shutdown')
  let s=await until(status,s=>!['starting','stopping','private'].includes(s.phase),'viewer close',65000,650)
  if(s.phase==='locked'){
    const {ticket}=await desk('take')
    await desk('release',{ticket,mode:'pause'})
    s=await phase('asleep')
  }
  if(s.phase==='online')await desk('sleep')
  if(s.enabled)await desk('disable')
  await desk('erase',{confirm:'Mia'})
}
try{
  await start()
  await call('org.create',{name:screenshots?'Forma Studio':'Synthetic interactive desktop QA'})
  const org=await state()
  orgId=org.id
  step('connecting Hermes with the local model')
  await call('model.probe',{model:process.env.RUNORGS_TEST_MODEL||'llama3.2:1b'})
  await enter()
  assert.equal(org.employees[0].name,'Mia')
  employeeId=org.employees[0].id
  const initial=await status()
  assert(initial.online,initial.message)
  if(!initial.ready){
    step('preparing the Linux desktop image')
    await click('Prepare Linux desktop')
    await until(status,s=>s.ready,'desktop image',16*60*1000,3000)
  }
  await website()
  await nativeApps()
  const serialized=JSON.stringify(await state())
  assert(!/studio_sample=|127\.0\.0\.1:8765|name=studio&pass=|"practice"/.test(serialized),'Fixture detail persisted in the company')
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
console.log('PASS real Hermes, signed-in Firefox, automatic draft save, access change without another sign-in, owner review, revocation, Mousepad and galculator. Test profile removed.')
