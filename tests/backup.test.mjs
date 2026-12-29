import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID, createHash} from 'node:crypto'
import {company} from '../desktop/service/company.mjs'
import {buildQuote} from '../desktop/service/quote.mjs'
import {restoreBackup, verifyBackup, createBackup, exportData} from '../desktop/backup.mjs'

const passphrase = 'example-only backup passphrase'
function fixture() {
  const org = company({name:'Synthetic Studio'})
  org.settings = {model:'local',verifiedAt:new Date().toISOString(),apiKey:'excluded credentials',concurrency:1,daily:1000,theme:'dark'}
  const employee = org.employees[0]
  employee.memory.push({id:randomUUID(),text:'Internal note',active:true,version:1})
  const lead = {id:randomUUID(),company:'Synthetic customer',source:'Fixture',cost:120000,price:200000,version:1}
  org.leads.push(lead)
  const now = new Date().toISOString()
  const job = {id:randomUUID(),title:'Quote',instruction:'Draft only',employeeId:employee.id,leadIds:[lead.id],minimum:4000,strict:false,
    quoteIds:['Q-104'],status:'completed',journal:{pending:true},artifacts:[{
      name:'Q-104.txt',content:'Synthetic draft',digest:createHash('sha256').update(JSON.stringify('Synthetic draft')).digest('hex')
    }]}
  const q = buildQuote({id:'Q-104',jobId:job.id,body:'Synthetic draft',lead,now})
  Object.assign(q,{approved:true,approvedAt:now,approvedVersion:q.version})
  org.jobs.push(job)
  org.quotes.push(q)
  org.nextQuote = 105
  for (const status of ['running','queued','stopping']) {
    org.jobs.push({...job,id:randomUUID(),status,quoteIds:[],artifacts:[]})
  }
  org.routines.push({id:randomUUID(),employeeId:employee.id,version:1,title:'Weekly',instruction:'Internal notes',dates:[now],paused:false})
  org.drafts.home = 'Unsent instruction'
  org.drafts['quote.Q-104'] = {body:'unsaved quote text'}
  org.events.push({id:randomUUID(),type:'quote.exported',actor:'Owner',at:now,objectId:q.id,message:'Saved locally',
    details:{path:'/sensitive/folder/quote.pdf',sha256:'placeholder'}})
  return org
}

test('encrypted round trip retains records while freezing execution, grants and local links',async () => {
  const org = fixture()
  const bytes = await createBackup(org,passphrase)
  assert.equal(bytes.includes('Synthetic Studio'),false)
  const saved = await restoreBackup(bytes,passphrase)
  assert.equal(saved.name,org.name)
  assert.equal(saved.nextQuote,105)
  assert.deepEqual(saved.drafts,{home:'Unsent instruction'})
  assert.deepEqual(saved.leads,org.leads)
  assert.deepEqual(saved.jobs[0].artifacts,org.jobs[0].artifacts)
  assert.equal(saved.quotes[0].price,200000)
  assert.equal(saved.quotes[0].approved,false)
  assert.equal(saved.quotes[0].approvedVersion,null)
  assert.equal(saved.events.at(-1).details,undefined)
  assert.ok(saved.paused && saved.routines[0].paused)
  assert.equal(saved.employees[0].access.draft,false)
  assert.equal(saved.employees[0].memory[0].active,false)
  assert.equal(saved.jobs[0].journal,undefined)
  assert.deepEqual(saved.jobs.map(j=>j.status),['completed','stopped','stopped','stopped'])
  assert.deepEqual(saved.settings,{model:'',theme:'system',concurrency:1,daily:1000})
  assert.equal(org.jobs[1].status,'running')
  assert.equal(org.quotes[0].approved,true)
})
test('wrong phrase, changed ciphertext and invalid headers refuse restore',async () => {
  const bytes = await createBackup(fixture(),passphrase)
  await assert.rejects(restoreBackup(bytes,'another long passphrase'),/Cannot unlock/)
  bytes[bytes.length - 20] ^= 1
  await assert.rejects(restoreBackup(bytes,passphrase),/Cannot unlock/)
  await assert.rejects(restoreBackup(bytes.subarray(0,20),passphrase),/incomplete/)
  await assert.rejects(createBackup(fixture(),'short'),/12 to 256/)
})
test('verification identifies a current-company backup without applying records or exposing its contents',async () => {
  const org = fixture()
  const start = new Date().toISOString()
  const bytes = await createBackup(org,passphrase)
  const info = await verifyBackup(bytes,passphrase,org.id)
  assert.deepEqual(Object.keys(info).sort(),['company','createdAt','leads','quotes'])
  assert.equal(info.company,org.name)
  assert.equal(info.leads,1)
  assert.equal(info.quotes,1)
  assert(info.createdAt >= start && info.createdAt <= new Date().toISOString())
  assert.equal(org.jobs[1].status,'running')
  await assert.rejects(verifyBackup(bytes,passphrase,randomUUID()),/different company/)
  await assert.rejects(verifyBackup(bytes,'wrong passphrase',org.id),/Cannot unlock/)
})
test('encrypted backups validate adjusted current and prior subtotals and omit practice actions',async () => {
  const org = fixture()
  const quote = org.quotes[0]
  Object.assign(quote,{discount:20000,taxRate:725,lines:[{description:'Web design',quantity:'2',rate:110000}]})
  quote.history.push({...quote,history:[],price:180000,discount:40000})
  quote.version=2
  Object.assign(org,{deliveries:[{status:'practice'}],practiceGrant:true,practiceReceipts:['practice']})
  const copy = await restoreBackup(await createBackup(org,passphrase),passphrase)
  assert.equal(copy.quotes[0].discount,20000)
  assert.equal(copy.quotes[0].taxRate,725)
  assert.equal(copy.quotes[0].history[0].discount,40000)
  assert(!copy.deliveries && !copy.practiceGrant && !copy.practiceReceipts)
  quote.history[0].discount--
  await assert.rejects(createBackup(org,passphrase),/must match/)
})
test('team drafts stay inert in encrypted backups and private computers never leave their workspace',async()=>{
  const org=fixture()
  const person=org.employees[0], note=person.memory[0], at=new Date().toISOString()
  const waiting={id:randomUUID(),title:'Waiting work',instruction:'Owner assignment draft',department:'Sales',createdAt:at}
  const reference={id:randomUUID(),employeeId:person.id,noteId:note.id,sourceVersion:note.version,text:'Owner reference draft',at}
  org.waitingWork=[{...waiting,assigned:true,execute:true}]
  org.referenceDrafts=[{...reference,approved:true,grants:['forged']}]
  org.questionDrafts={[person.id]:'Owner question draft'}
  org.computers={[person.id]:{note:'Hidden desktop note',snapshot:{text:'Hidden snapshot'},held:true,
    page:{title:'Hidden title'},previous:[{text:'Hidden page'}]}}
  org.events.unshift({id:randomUUID(),type:'computer.blocked',message:'Hidden viewer message',actor:'Owner',objectId:person.id,at})
  const json=exportData(org).toString()
  assert.doesNotMatch(json,/Hidden|Owner (question|reference|assignment) draft|waitingWork|questionDrafts|referenceDrafts|"Internal note"/)
  const restored=await restoreBackup(await createBackup(org,passphrase),passphrase)
  assert.deepEqual(restored.waitingWork,[waiting])
  assert.deepEqual(restored.referenceDrafts,[reference])
  assert.deepEqual(restored.questionDrafts,org.questionDrafts)
  assert.equal(restored.employees[0].memory[0].active,false)
  assert.ok(restored.jobs.every(j=>!['queued','running','stopping'].includes(j.status)))
  assert.doesNotMatch(JSON.stringify(restored),/Hidden/)
  assert.equal(restored.computers,undefined)
  const {teamCommand}=await import('../desktop/service/team.mjs')
  const act=(operation)=>teamCommand(restored,'team.reference',{id:person.id,version:person.version,
    operation,draftId:reference.id,confirm:true,name:'Draft.txt'},{event:()=>{}})
  assert.throws(()=>act('approve'),/source note changed/)
  assert.equal(restored.files.length,0)
  act('discard')
  assert.equal(restored.referenceDrafts.length,0)
  org.questionDrafts[randomUUID()]='Unknown employee'
  await assert.rejects(createBackup(org,passphrase),/incompatible/)
})
test('readable export excludes settings, file links, secrets and sample data',() => {
  const org = fixture()
  const bytes = exportData(org)
  assert.doesNotMatch(bytes.toString(),/excluded credentials|sensitive|verifiedAt|Unsent instruction|unsaved quote text/)
  assert.equal(JSON.parse(bytes).company.name,org.name)
  assert.equal(JSON.parse(bytes).company.settings,undefined)
  assert.throws(()=>exportData({...org,sample:true}),/live company/)
})
test('backup refuses invalid work limits and accepts valid boundary values',async () => {
  const org = fixture()
  for (const [key,values] of [['concurrency',[0,4,1.5,'1',null]], ['daily',[-1,0,1001,2.5,'100',null]]]) {
    for (const value of values) {
      const settings = {...org.settings,[key]:value}
      await assert.rejects(createBackup({...org,settings},passphrase),/incompatible/)
    }
  }
  org.settings = {concurrency:3,daily:1}
  const copy = await restoreBackup(await createBackup(org,passphrase),passphrase)
  assert.deepEqual(copy.settings,{model:'',theme:'system',concurrency:3,daily:1})
})
test('file versions restore without grants and attached results stay out of the readable export',async () => {
  const org = fixture()
  const employeeId = org.employees[0].id
  const file = {id:randomUUID(),name:'private-source.md',version:2,text:'confidential scope',grants:[employeeId],roleReaders:[{id:employeeId,role:'Proposals'}],
    history:[{version:1,name:'private-source.md',text:'confidential first draft'}]}
  const content = 'confidential summary'
  const job = {...org.jobs[0],id:randomUUID(),title:'Review private-source.md',instruction:'Summarize the file.',
    leadIds:[],quoteIds:[],documents:[{id:file.id,version:2}],result:content,
    artifacts:[{name:'Result.txt',content,digest:createHash('sha256').update(JSON.stringify(content)).digest('hex')}]}
  org.files = [file]
  org.jobs.push(job)
  org.events.push({id:randomUUID(),type:'job.completed',message:'confidential summary generated',
    objectId:job.id,at:new Date().toISOString()})
  const readable = exportData(org).toString('utf8')
  assert.doesNotMatch(readable,/confidential|private-source/)
  assert.ok(!readable.includes(file.id) && !readable.includes(job.id))
  const saved = await restoreBackup(await createBackup(org,passphrase),passphrase)
  assert.equal(saved.files[0].text,file.text)
  assert.deepEqual(saved.files[0].history,file.history)
  assert.deepEqual(saved.files[0].grants,[])
  assert.equal(saved.files[0].roleReaders,undefined)
  assert.equal(saved.jobs.at(-1).result,content)
  assert.equal(saved.jobs.at(-1).fileAccessRevoked,true)
  assert.deepEqual(file.grants,[employeeId])
})
test('removal blocks retention holds recorded on a backup revision or applied later to a live file',async()=>{
  const org=fixture()
  const source={id:randomUUID(),name:'Draft',version:2,text:'Original',grants:[],
    history:[{name:'Draft',text:'Prior',version:1}]}
  org.files=[source]
  const unheld=await createBackup(org,passphrase)
  const review=await verifyBackup(unheld,passphrase,org.id,true)
  review.checkSources(org)
  source.history[0].legalHold=true
  assert.throws(()=>review.checkSources(org),/retention/)
  const held=await createBackup(org,passphrase)
  await assert.rejects(verifyBackup(held,passphrase,org.id,true),/retention/)
  assert.equal((await verifyBackup(held,passphrase,org.id)).company,org.name)
  source.history[0].legalHold=false
  source.retainUntil='invalid date'
  assert.throws(()=>review.checkSources(org),/retention/)
})
test('cycles, repeated IDs, unsafe paths, broken links and damaged artifacts are rejected',() => {
  const mutations = [
    o => {o.employees[0].managerId = o.employees[0].id},
    o => {o.employees[0].access.maxLeads = 26},
    o => {o.employees[0].history = [{version:1}]},
    o => o.leads.push({...o.leads[0]}),
    o => {o.employees[0].id = '../escape'},
    o => {o.jobs[0].quoteIds.push('missing')},
    o => {o.jobs[0].artifacts[0].content += 'changed'},
    o => {o.leads[0].origin = JSON.parse('{"__proto__":{}}')}
  ]
  for (const mutate of mutations) {
    const org = fixture()
    mutate(org)
    assert.throws(()=>exportData(org),/incomplete/)
  }
})

// Optional on-device smoke test: electron tests/backup.test.mjs
// OS choosers, external URLs, trash and release metadata are stubbed. Rendering,
// file IO, receipt checks, encrypted backup and restoration use native handlers.
if (process.versions.electron) {
  const {app, BrowserWindow, dialog, Menu, shell} = await import('electron')
  const {nativeCommand, installMenu} = await import('../desktop/native.mjs')
  const {mkdtemp, readFile, writeFile, rm, symlink} = await import('node:fs/promises')
  const {tmpdir} = await import('node:os')
  const {join} = await import('node:path')
  const root = await mkdtemp(join(tmpdir(),'runorgs-backup-test-'))
  app.setPath('userData',root)
  async function smoke() {
    let result = 1
    try {
      const timeout = setTimeout(() => { console.error('Native test timed out'); app.exit(1) }, 35000)
      timeout.unref()
      await app.whenReady()
      const window = new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}})
      let unlocked = true
      installMenu(window,()=>unlocked)
      const commands = Menu.getApplicationMenu().items.flatMap(i => i.submenu?.items ?? [])
      const get = label => {
        const command = commands.find(i=>i.label===label)
        assert(command,'Expected menu action: '+label)
        return command
      }
      const sent = []
      const send = window.webContents.send
      window.webContents.send = (...values)=>sent.push(values)
      for (const [label,view,id] of [
        ['Open recent','search','recent'],['Save draft','saveDraft'],['Export PDF…','exportPdf'],
        ['Sign out…','settings','signout'],['Next pane','nextPane'],['Previous pane','previousPane'],
        ['Keyboard shortcuts','help','shortcuts'],['Check connection','settings','host'],
        ['Preview diagnostics','settings','diagnostics'],['Check for updates…','settings','updates']
      ]) {
        const command = get(label)
        command.click(command,window)
        assert.deepEqual(sent.pop(),['nav',view,id])
        unlocked = false
        command.click(command,window)
        assert.equal(sent.length,0)
        unlocked = true
      }
      const sidebar = get('Show sidebar')
      assert.equal(sidebar.accelerator,'CmdOrCtrl+Shift+B')
      assert.equal(sidebar.checked,true)
      sidebar.click(sidebar,window)
      assert.equal(sidebar.checked,false)
      assert.deepEqual(sent.pop(),['nav','sidebar',false])
      unlocked=false
      sidebar.click(sidebar,window)
      assert.equal(sidebar.checked,false)
      assert.equal(sent.length,0)
      unlocked=true
      window.webContents.send=send
      let path
      const org = fixture()
      const current = {id:'Q-104',version:1}
      let revealed = null
      dialog.showSaveDialog = async () => ({filePath:path,canceled:!path})
      dialog.showOpenDialog = async () => ({filePaths:[path],canceled:!path})
      dialog.showMessageBox = async () => ({response:1})
      shell.showItemInFolder = selected => { revealed = selected }
      const ctx = {window,org,check:() => org,
        event:(type,message,objectId,details) => org.events.unshift({type,message,objectId,details,id:randomUUID(),at:new Date().toISOString()}),
        restore:restored => restored}
      const run = (cmd,data = {}) => nativeCommand(cmd,data,ctx)
      let url
      shell.openExternal = async value => { url=value }
      await assert.rejects(run('file.installHelp',{tool:'file:///tmp'}),/supported/)
      assert.equal(url,undefined)
      await run('file.installHelp',{tool:'hermes',url:'https://example.invalid/'})
      assert.equal(url,'https://hermesagent.com/docs/getting-started/installation')
      await assert.rejects(nativeCommand('file.installHelp',{tool:'ollama'},{...ctx,check:()=>({...org,sample:true})}),/live company/)
      const originalFetch = globalThis.fetch
      try {
        globalThis.fetch = async (url,init) => {
          assert.equal(url,'https://api.github.com/repos/Ryan-Rudd/RunOrgs/releases/latest')
          assert.equal(init.credentials,'omit')
          assert.equal(init.redirect,'error')
          assert(!JSON.stringify(init).includes(org.id))
          return Response.json({tag_name:'v99999.0.0',draft:false,prerelease:false})
        }
        const release = await run('file.checkUpdates')
        assert.equal(release.installed,app.getVersion())
        assert.equal(release.latest,'99999.0.0')
        assert.equal(release.available,true)
        globalThis.fetch = async () => new Response('',{status:404})
        assert.equal((await run('file.checkUpdates')).available,null)
        globalThis.fetch = async () => new Response('',{status:429})
        await assert.rejects(run('file.checkUpdates'),/limited/)
        globalThis.fetch = async () => Response.json({tag_name:'latest',draft:false,prerelease:true})
        await assert.rejects(run('file.checkUpdates'),/stable/)
      } finally { globalThis.fetch = originalFetch }
      await assert.rejects(run('file.export',current),/private draft/)
      delete org.drafts['quote.Q-104']
      assert.equal(await run('file.export',current),null)
      await assert.rejects(run('file.export',{...current,version:2}),/current proposal/)
      path = join(root,'proposal.pdf')
      assert.deepEqual(await run('file.export',current),{path})
      assert.ok((await readFile(path)).subarray(0,5).equals(Buffer.from('%PDF-')))
      await run('file.reveal',current)
      assert.equal(revealed,path)
      await writeFile(path,'different')
      await assert.rejects(run('file.reveal',current),/changed/)
      await assert.rejects(run('file.export',current),/taken/)
      assert.equal(await readFile(path,'utf8'),'different')
      path = join(root,'leads.csv')
      await run('file.template')
      assert.match((await run('file.csv')).text,/^company,contact,brief/)
      await writeFile(path,Buffer.from([0xff]))
      await assert.rejects(run('file.csv'),/UTF-8/)
      path = join(root,'issues.csv')
      await run('file.errors',{rows:[{row:3,reason:' =1+2'}]})
      assert.match(await readFile(path,'utf8'),/'=1\+2/)
      const lead = org.leads[0]
      const selected = {kind:'leads',ids:[lead.id],versions:{[lead.id]:lead.version},
        columns:['company','cost','price','contact','brief','source','externalId']}
      await assert.rejects(run('file.csvExport',{...selected,columns:['settings']}),/columns/)
      await assert.rejects(run('file.csvExport',{...selected,columns:['constructor']}),/columns/)
      await assert.rejects(run('file.csvExport',{...selected,ids:['missing']}),/changed/)
      await assert.rejects(run('file.csvExport',{...selected,versions:{[lead.id]:2}}),/changed/)
      await assert.rejects(run('file.csvExport',{...selected,kind:'payroll'}),/leads or a local journal/)
      path = null
      assert.deepEqual(await run('file.csvExport',selected),{cancelled:true,name:''})
      const picker = dialog.showSaveDialog
      path = join(root,'scoped.csv')
      dialog.showSaveDialog = async () => {lead.version++;return {filePath:path}}
      await assert.rejects(run('file.csvExport',selected),/changed/)
      await assert.rejects(readFile(path),{code:'ENOENT'})
      dialog.showSaveDialog = picker
      lead.version--
      const unsafe = {...lead,company:'=1+1',contact:'\u200b＠example',brief:'He said "yes",\nthen left',source:'\t+42'}
      org.leads = [unsafe]
      assert.deepEqual(await run('file.csvExport',selected),{cancelled:false,name:'scoped.csv'})
      const csv = await readFile(path,'utf8')
      assert.equal(csv.split('\r\n')[0],'"Company","Cost (USD)","Proposed price (USD)","Email","Brief","Source","Lead ID"')
      assert(csv.endsWith('"\u0027=1+1","1200.00","2000.00","\u0027\u200b＠example","He said ""yes"",\nthen left","\u0027\t+42","'+lead.id+'"\r\n'))
      await assert.rejects(run('file.csvExport',selected),/taken/)
      org.leads = [lead]
      path = join(root,'journal.csv')
      org.records = [{id:'J-01',kind:'accounting',title:'Service',version:1,status:'Reviewed',history:[],
        fields:{debitAmount:125000,creditAmount:125000,date:'2026-12-01',source:'−35',debit:'Bank',credit:'Income'}}]
      const period={kind:'journal',from:'2026-12-01',through:'2026-12-01'}
      await assert.rejects(run('file.csvExport',{...period,from:'2026-12-02'}),/dates/)
      await assert.rejects(run('file.csvExport',{...period,through:'2026-11-01',from:''}),/no reviewed/i)
      dialog.showSaveDialog = async () => {org.records[0].title='Edited';return {filePath:path}}
      await assert.rejects(run('file.csvExport',period),/records changed/)
      dialog.showSaveDialog = picker
      await run('file.csvExport',period)
      const journal = await readFile(path,'utf8')
      assert.equal(journal.split('\r\n').length,4)
      assert(journal.includes('"Bank","1250.00","0.00"') && journal.includes('"Income","0.00","1250.00"'))
      org.records=[]
      path = join(root,'notes.MD')
      await writeFile(path,'Résumé')
      assert.deepEqual(await run('file.pickText'),{name:'notes.MD',text:'Résumé'})
      await writeFile(path,'x'.repeat(65537))
      await assert.rejects(run('file.pickText'),/64 KiB/)
      await writeFile(path,Buffer.from([0xc0,0xaf]))
      await assert.rejects(run('file.pickText'),/UTF-8/)
      await writeFile(path,'hidden\0bytes')
      await assert.rejects(run('file.pickText'),/binary/)
      path = join(root,'shortcut.txt')
      await symlink(join(root,'leads.csv'),path)
      await assert.rejects(run('file.pickText'),/without a link/)
      path = join(root,'report.pdf')
      await assert.rejects(run('file.pickText'),/Choose a .txt/)
      path = join(root,'report.txt')
      const privateValue = 'test-fixture-sensitive-value'
      org.computers={[org.employees[0].id]:{note:privateValue,snapshot:{text:privateValue},page:{title:privateValue},previous:[{text:privateValue}]}}
      org.events.unshift({type:privateValue,at:new Date().toISOString(),actor:privateValue,message:privateValue,id:randomUUID()})
      const {preview} = await run('file.diagnostics')
      assert.ok(preview.includes('App version') && preview.includes('Latest activity other'))
      assert.doesNotMatch(preview,/Synthetic|sensitive|credentials|Q-104|Mia/)
      assert.ok(!preview.includes(org.id) && !preview.includes(root))
      await assert.rejects(run('file.diagnostics',{preview:preview + privateValue}),/Refresh/)
      org.events.shift()
      await assert.rejects(run('file.diagnostics',{preview}),/Refresh/)
      const fresh = await run('file.diagnostics')
      assert.match(fresh.preview,/Latest activity csv.exported/)
      assert.match(fresh.preview,/Worker state\s+stopping/)
      await run('file.diagnostics',fresh)
      assert.deepEqual(await readFile(path),Buffer.from(fresh.preview,'utf8'))
      await assert.rejects(run('file.diagnostics',fresh),/Refresh/)
      path = join(root,'data.json')
      await run('file.data')
      assert.equal(JSON.parse(await readFile(path,'utf8')).company.name,org.name)
      path = join(root,'preview.json')
      const data = await run('file.data',{preview:true})
      await assert.rejects(run('file.data',{preview:data.preview+' '}),/changed/)
      dialog.showSaveDialog = async () => {lead.price++;return {filePath:path}}
      await assert.rejects(run('file.data',data),/changed/)
      await assert.rejects(readFile(path),{code:'ENOENT'})
      lead.price--
      dialog.showSaveDialog = picker
      await run('file.data',data)
      assert.equal(await readFile(path,'utf8'),data.preview)
      await assert.rejects(run('file.data',data),/changed/)
      path = join(root,'backup.runorgs')
      await run('file.backup',{passphrase})
      const verified = await run('file.verifyBackup',{passphrase})
      assert.equal(verified.name,'backup.runorgs')
      assert.equal(verified.company,org.name)
      let trashed
      const backup = await readFile(path)
      const target=path
      const spare=join(root,'spare.runorgs')
      const confirm = async () => ({response:1,checkboxChecked:true})
      const verifySpare=async()=>{
        path=spare
        await writeFile(path,backup)
        await run('file.verifyBackup',{passphrase})
        path=target
      }
      shell.trashItem = async file => {trashed=file}
      await assert.rejects(run('file.removeBackup',{passphrase}),/different backup/)
      await verifySpare()
      dialog.showMessageBox = async (_,request)=>{
        assert.equal(request.defaultId,0)
        assert.equal(request.cancelId,0)
        assert.equal(request.checkboxChecked,false)
        assert(request.detail.includes('spare.runorgs'))
        assert(request.detail.includes('backup.runorgs') && request.detail.includes(org.name))
        return {response:0}
      }
      assert.equal(await run('file.removeBackup',{passphrase}),null)
      assert.equal(trashed,undefined)
      dialog.showMessageBox = async () => ({response:1,checkboxChecked:false})
      await assert.rejects(run('file.removeBackup',{passphrase}),/retention requirement/)
      await assert.rejects(run('file.removeBackup',{passphrase:'incorrect phrase'}),/Cannot unlock/)
      const foreign = {...org,id:randomUUID()}
      await assert.rejects(nativeCommand('file.removeBackup',{passphrase},{...ctx,org:foreign,check:()=>foreign}),/different company/)
      dialog.showMessageBox = async () => {await writeFile(spare,'replacement');return confirm()}
      await assert.rejects(run('file.removeBackup',{passphrase}),/different backup/)
      await verifySpare()
      dialog.showMessageBox = async () => {await writeFile(path,'replacement');return confirm()}
      await assert.rejects(run('file.removeBackup',{passphrase}),/changed/)
      assert.equal(trashed,undefined)
      await writeFile(path,backup)
      dialog.showMessageBox = confirm
      shell.trashItem = async () => {throw Error('unsupported')}
      await assert.rejects(run('file.removeBackup',{passphrase}),/No permanent removal/)
      assert.deepEqual(await readFile(path),backup)
      shell.trashItem = async file => {trashed=file}
      assert.deepEqual(await run('file.removeBackup',{passphrase}),{name:'backup.runorgs'})
      assert.ok(trashed.endsWith('backup.runorgs'))
      assert.equal(org.events[0].type,'backup.trashed')
      ctx.org = null
      ctx.check = () => null
      const restored = await run('file.restore',{passphrase})
      assert.equal(restored.name,org.name)
      assert.equal(restored.paused,true)
      assert.equal(restored.quotes[0].approved,false)
      const {Service} = await import('../desktop/service/service.mjs')
      const {randomBytes} = await import('node:crypto')
      const config={root:join(root,'scheduled'),key:randomBytes(32),model:{},
        native:(name,data,context)=>nativeCommand(name,data,{...context,window})}
      let service=new Service(config)
      try {
        let now=Date.parse('2026-11-12T17:59Z')
        service.backups.clock=()=>now
        const original=await service.call('org.create',{name:'Automatic test'})
        await service.call('note.create',{text:'Kept across restore'})
        const schedule=await service.call('file.backupSchedule',{action:'save',enabled:true,time:'18:00',zone:'UTC'})
        assert.equal(schedule.next,now+60000)
        now+=60000
        await service.backups.tick()
        const versions=await service.call('file.backupSchedule',{action:'status'})
        assert.equal(versions.files.length,1)
        const params={scheduled:versions.files[0].name}
        const report=await service.call('file.verifyBackup',params)
        assert.equal(report.company,original.name)
        dialog.showMessageBox=async()=>({response:0})
        assert.equal(await service.call('file.restore',params),null)
        assert.equal(service.snapshot().orgs.length,1)
        dialog.showMessageBox=async()=>({response:1})
        const result=await service.call('file.restore',params)
        assert.notEqual(result.id,original.id)
        service.close()
        service=new Service(config)
        service.backups.clock=()=>now
        assert.equal(service.snapshot().org.paused,true)
        assert.equal(service.snapshot().org.notes[0].text,'Kept across restore')
        assert.equal((await service.call('file.backupSchedule',{action:'status'})).enabled,false)
        await service.call('org.switch',{id:original.id})
        assert.equal((await service.call('file.backupSchedule',{action:'status'})).enabled,true)
        assert.equal(service.snapshot().org.paused,false)
      } finally {service.close()}
      console.log('Scheduled encrypted snapshot, verification, restore cancellation and paused restore passed')
      console.log('Electron native smoke passed')
      result = 0
    } catch (error) { console.error(error) }
    finally {
      await rm(root,{recursive:true,force:true})
      app.exit(result)
    }
  }
  void smoke()
}

if (!process.versions.electron) test('restore creates a paused copy and preserves the original over a SQLite restart', async () => {
  const {Service} = await import('../desktop/service/service.mjs')
  const {mkdtemp,rm} = await import('node:fs/promises')
  const {join} = await import('node:path')
  const {tmpdir} = await import('node:os')
  const {randomBytes} = await import('node:crypto')
  const root = await mkdtemp(join(tmpdir(),'runorgs-restore-'))
  let bytes, service
  const config = {
    root,key:randomBytes(32),model:{},journal:() => null,
    worker:async () => {throw new Error('No worker expected')},
    async native(command,data,{backup,restore}) {
      if (command === 'file.backup') bytes = await createBackup(backup(),data.passphrase)
      if (command === 'file.restore') return restore(await restoreBackup(bytes,data.passphrase))
    }
  }
  try {
    service = new Service(config)
    const original = await service.call('org.create',{name:'Local lab'})
    await service.call('draft.save',{scope:'home',text:'Staged text'})
    await service.call('note.create',{text:'Synthetic note'})
    await service.call('file.backup',{passphrase})
    const copy = await service.call('file.restore',{passphrase})
    assert.notEqual(original.id,copy.id)
    service.close()
    service = undefined
    service = new Service(config)
    const state = service.snapshot()
    assert.equal(state.org.id,copy.id)
    assert.equal(state.org.notes[0].text,'Synthetic note')
    assert.equal(state.org.drafts.home,'Staged text')
    assert.equal(state.org.paused,true)
    assert.equal(state.orgs.length,2)
    await service.call('org.switch',{id:original.id})
    assert.equal(service.snapshot().org.paused,false)
  } finally {
    service?.close()
    await rm(root,{recursive:true,force:true})
  }
})
