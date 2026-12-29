import {_electron as electron} from 'playwright'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const live=process.argv.includes('--live')
const base=resolve('tmp/desktop-qa')
mkdirSync(base,{recursive:true})
const root=mkdtempSync(join(base,'computer-'))
const env={...process.env,RUNORGS_TEST_DIR:root}
delete env.RUNORGS_PAPERCLIP_WORKSPACE_ID
const errors=[]
let app,page,orgId,employeeId
const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click()
const invoke=(key,payload={})=>page.evaluate(([cmd,data,id])=>window.runorgs.call(cmd,data,id),[key,payload,orgId??null])
async function call(cmd,data){
  const reply=await invoke(cmd,data)
  assert(reply.ok,cmd+' failed · '+reply.error)
  return reply.value
}
const state=async()=> (await invoke('state')).state.org
const desk=(command,data={})=>call('computer.'+command,{employeeId,...data})
async function until(read,match,duration=10000){
  const start=Date.now()
  do{
    const value=await read()
    if(match(value))return value
    await delay(130)
  }while(Date.now()-start<duration)
  throw Error('Timeout waiting for '+match)
}
async function launch(){
  app=await electron.launch({args:[process.env.RUNORGS_APP_DIR||'.'],env})
  app.on('window',w=>w.on('pageerror',err=>errors.push(err.message)))
  page=await app.firstWindow()
  page.setDefaultTimeout(7000)
  await page.locator('h1').first().waitFor()
}
async function enter(){
  await click('Team')
  await click(/^Mia/)
  await click('Computer')
  await page.getByText('Mia’s computer').waitFor()
}
async function take(name){
  const created=app.waitForEvent('window',{timeout:18000})
  await click(name)
  const guest=await created
  guest.setDefaultTimeout(6000)
  await guest.locator('#return').waitFor()
  await guest.bringToFront()
  assert(!await guest.evaluate(()=>Boolean(window.runorgs)))
  assert.equal((await desk('status')).phase,'private')
  assert(!(await invoke('computer.watch',{employeeId})).ok)
  return guest
}
async function edit(guest,note){
  await guest.bringToFront()
  if(await guest.locator('#note').evaluate(e=>e.readOnly))await guest.click('#keys')
  await guest.fill('#note',note)
  await guest.click('#save')
  await guest.getByText('Saved privately on this computer.').waitFor()
}
async function finish(guest){
  await guest.click('#return')
  await guest.click('#resume')
  await until(()=>desk('status'),d=>d.phase==='asleep')
}
async function frame(name){
  await click('Watch live')
  await page.locator('.glass img').waitFor()
  await delay(900)
  assert(await page.locator('.glass img').evaluate(i=>i.naturalWidth>600))
  await page.screenshot({path:join(base,name+'.png')})
  const img=await desk('last')
  assert(img.src.length>14000,'Frame lacks content')
}
try {
  await launch()
  await call('org.create',{name:'Studio North'})
  const org=await state()
  orgId=org.id
  employeeId=org.employees[0].id
  await enter()
  await click('Start computer')
  await frame('computer')
  await click('Zoom in')
  await click('Fit')
  await click('Stop stream')
  await click('View last image')
  await click('Close image')
  let guest=await take('Take control privately')
  await edit(guest,'The private folder name is Topaz.')
  await guest.click('#snap')
  await guest.getByText(/Snapshot saved\./).waitFor()
  await edit(guest,'The studio opens on Tuesday.')
  await guest.click('#restore')
  await guest.getByText(/Snapshot restored\./).waitFor()
  assert.match(await guest.inputValue('#note'),/Topaz/)
  assert(!JSON.stringify(await state()).includes('Topaz'))
  await guest.close()
  await until(()=>desk('status'),d=>d.phase==='locked')
  await app.close()
  console.log('Watch, frame, private note, snapshot, close and durable hold passed.')
  await launch()
  assert.equal((await desk('status')).phase,'locked')
  await enter()
  guest=await take('Open private control')
  assert.match(await guest.inputValue('#note'),/Topaz/)
  await guest.click('#restore')
  await guest.getByText(/Snapshot restored\./).waitFor()
  assert.match(await guest.inputValue('#note'),/Tuesday/)
  await guest.click('#share')
  await guest.click('#publish')
  await guest.getByText(/Shared a new file/).waitFor()
  await finish(guest)
  const file=(await state()).files[0]
  const second=await call('team.hire',{name:'James',role:'Research',instructions:'Check public sources and report what you find.'})
  assert.equal((await call('computer.status',{employeeId:second.id})).documents.length,0)
  assert(!(await invoke('computer.open',{employeeId:second.id,id:file.id})).ok)
  assert.match((await desk('open',{id:file.id})).text,/Tuesday/)
  await desk('archive')
  assert(!(await invoke('computer.start',{employeeId})).ok)
  await desk('restore')
  console.log('Reopen, snapshot recovery, explicit sharing, isolation and archive passed.')
  if(live){
    const configured=process.env.RUNORGS_TEST_MODEL||'llama3.2:1b'
    await call('model.probe',{model:configured})
    await click('View Mia')
    await click('Usage')
    await click('Compare models')
    await page.getByLabel('Model for Mia').selectOption(configured)
    await click('Use for next run')
    await until(state,o=>o.employees.find(e=>e.id===employeeId)?.localModel===configured,40000)
    await click('Computer')
    await page.getByRole('button',{name:'Take control privately'}).waitFor()
    console.log('Employee model selected and verified through Team.',configured)
    const {id}=await call('job.create',{employeeId,instruction:'What day does the studio open? Give just the day.',documents:[{id:file.id,version:file.version}]})
    const job=async()=> (await state()).jobs.find(j=>j.id===id)
    await until(job,j=>j.status==='running')
    guest=await take('Take control privately')
    assert.equal((await job()).status,'stopped')
    await finish(guest)
    const result=await until(job,j=>['completed','failed'].includes(j.status),120000)
    assert.equal(result.attempt,2)
    assert.equal(result.status,'completed',result.error)
    assert.match(result.result,/Tuesday/i)
    assert(!JSON.stringify(result).includes('Topaz'))
    console.log('Real Hermes interrupted, returned and restarted with the authorized file.',result.result.slice(0,180))
    await click('Assign work')
    await page.getByPlaceholder(/Describe what/).fill('Open the History section and tell me what year Boca Raton was incorporated.')
    await page.locator('summary').filter({hasText:'Public website'}).click()
    await page.getByLabel('Public page').fill('https://en.wikipedia.org/wiki/Boca_Raton,_Florida')
    await click(/Assign to Mia/)
    await page.getByRole('heading',{name:/Open the History/}).waitFor()
    const research=await until(async()=> (await state()).jobs.find(j=>j.url),j=>j&&['completed','failed'].includes(j.status),120000)
    assert.equal(research.status,'completed',research.error)
    assert(research.sources.some(s=>s.url.endsWith('#History')))
    console.log('Real Hermes public research',research.result.slice(0,550))
    await page.screenshot({path:join(base,'research.png')})
    await click('Open Mia’s computer')
    await frame('reader')
    const reader=app.windows().find(p=>p.url().endsWith('guest/index.html'))
    assert.match(await reader.locator('#source').innerText(),/#History/)
    assert.match(await reader.locator('#body').innerText(),/1925/)
    await click('Stop stream')
    guest=await take('Take control privately')
    await guest.locator('[data-id="page"]').click()
    if(await guest.locator('#find').evaluate(e=>e.readOnly))await guest.click('#keys')
    await guest.fill('#find','1925')
    await guest.click('#next')
    assert.equal(await guest.locator('mark').innerText(),'1925')
    await guest.locator('#links summary').click()
    const link=await guest.locator('#options option').evaluateAll(opts=>opts.find(o=>o.textContent==='Timeline')?.value)
    assert(link!=null,'Expected a Timeline link on the Wikipedia article')
    await guest.selectOption('#options',link)
    await guest.click('#follow')
    await guest.locator('#back').waitFor({timeout:30000})
    assert.match(await guest.locator('#source').innerText(),/#Timeline/)
    await guest.click('#back')
    await guest.waitForFunction(()=>document.querySelector('#source').innerText.endsWith('#History'))
    await finish(guest)
    assert(!JSON.stringify(await state()).includes('#Timeline'))
    console.log('Owner-only link navigation, search, private history and handback passed.')
  }
  await desk('restart')
  await desk('recreate',{confirm:'Mia'})
  assert.equal((await desk('status')).page??null,null)
  const control=await take('Take control privately')
  await call('files.revoke',{id:file.id,version:file.version,employeeId})
  await until(()=>desk('status'),d=>d.phase==='locked')
  assert(control.isClosed())
  assert(!(await invoke('computer.open',{employeeId,id:file.id})).ok)
  await finish(await take('Open private control'))
  const {ticket}=await desk('watch')
  assert(!(await invoke('computer.watch',{employeeId})).ok)
  await call('sample.open')
  assert(!(await invoke('computer.frame',{employeeId,ticket})).ok)
  assert.deepEqual(errors,[])
  console.log('Viewer restart, recreation, exclusive ticket and workspace isolation passed.')
}catch(e){
  console.error(errors,await page?.locator('body').innerText({timeout:2000}).catch(()=>''));throw e
}finally{await app?.close()}
