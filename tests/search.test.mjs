import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Service} from '../desktop/service/service.mjs'
import {context} from '../desktop/service/store.mjs'
import {example} from '../desktop/service/company.mjs'
import {exportData} from '../desktop/backup.mjs'
import {matchSearch,recentItems,searchCatalog,searchCommand} from '../desktop/service/search.mjs'

const call=(org,action,data={})=>searchCommand(org,'search.'+action,data,context(org))
const recent=org=>recentItems(org,searchCatalog(org))

test('saved views keep criteria only and re-evaluate current matches in the same company',()=>{
  const org=example()
  const before=structuredClone(org.events)
  const view=call(org,'save',{name:'  Dental proposals  ',query:'  Bloom  proposal ',hits:org.quotes})
  assert.equal(view.name,'Dental proposals')
  assert.equal(view.query,'Bloom proposal')
  assert.deepEqual(Object.keys(view).sort(),['id','name','query','version'])
  assert.deepEqual(matchSearch(searchCatalog(org),view.query).map(hit=>hit.ref.id),['Q-104'])
  const other=call(org,'save',{name:'Pipeline',query:'pipeline'})
  assert.throws(()=>call(org,'save',{name:'DENTAL  PROPOSALS',query:'Work'}),/already used/)
  assert.throws(()=>call(org,'rename',{...view,name:other.name}),/already used/)
  const renamed=call(org,'rename',{...view,name:'Proposal review',query:'Private finance'})
  assert.equal(renamed.query,view.query)
  assert.throws(()=>call(org,'replace',{...view,query:'Rejected'}),/changed/)
  const updated=call(org,'replace',{...renamed,name:'Override',query:'Coastline'})
  assert.equal(updated.name,renamed.name)
  assert.equal(updated.id,view.id)
  assert.equal(updated.version,3)
  assert.throws(()=>call(org,'delete',renamed),/changed/)
  assert.equal(matchSearch(searchCatalog(org),updated.query).length,2)
  org.quotes.pop()
  assert.equal(matchSearch(searchCatalog(org),updated.query).length,1)
  call(org,'delete',updated)
  assert.deepEqual(org.search.views,[other])
  assert.deepEqual(org.events,before)
})

test('invalid labels and queries, secrets and arbitrary routes cannot enter history',()=>{
  const org=example()
  for(const name of ['',{},'\nNew',null,'x'.repeat(49),'API_KEY=demo']) {
    assert.throws(()=>call(org,'save',{name,query:'draft'}))
  }
  for(const query of [' ',12,'!!!','x'.repeat(241),'a\u202eb','password: synthetic']) {
    assert.throws(()=>call(org,'save',{name:'My view',query}))
  }
  assert.throws(()=>call(org,'open',{kind:'__proto__',id:'Q-104'}),/unavailable/)
  assert.throws(()=>call(org,'open',{kind:'lead',id:'Q-104'}),/unavailable/)
  assert.throws(()=>call(org,'open',{kind:'quote',id:'missing'}),/unavailable/)
  assert.throws(()=>call(org,'unknown'),/Unknown/)
  assert.equal(org.search,undefined)
  assert.deepEqual(call(org,'open',{kind:'quote',id:'Q-104',view:'restore'}),{view:'quote',id:'Q-104'})
  assert.deepEqual(org.search.recent,[{kind:'quote',id:'Q-104'}])
})

test('recents deduplicate by type and ID, show current titles and drop missing or archived entries',()=>{
  const org=example()
  const saved=call(org,'save',{name:'My view',query:'draft'})
  for (const lead of org.leads) call(org,'open',{kind:'lead',id:lead.id})
  for (const q of org.quotes) call(org,'open',{kind:'quote',id:q.id})
  const ref={kind:'quote',id:'Q-104'}
  call(org,'open',ref)
  assert.equal(org.search.recent.length,8)
  assert.equal(recent(org)[0].label,'Bloom Dental · Q-104')
  assert.equal(recent(org).filter(r=>r.ref.id===ref.id).length,1)
  org.quotes[1].company='Updated name'
  assert.equal(recent(org)[0].label,'Updated name · Q-104')
  org.quotes.splice(1,1)
  assert.equal(recent(org).length,7)
  assert.throws(()=>call(org,'open',ref),/unavailable/)
  org.leads[4].archived=true
  assert.equal(recent(org).length,6)
  assert.throws(()=>call(org,'open',{kind:'lead',id:'L-107'}),/unavailable/)
  call(org,'open',{kind:'job',id:org.jobs[0].id})
  assert.equal(org.search.recent.length,7)
  call(org,'clear')
  assert.deepEqual(org.search,{recent:[],views:[saved]})
})

test('only supported, accessible items appear in the catalog and resolve on open',()=>{
  const org=example()
  org.files=[{id:'F1',name:'Handbook.txt',version:1,text:'hidden passage'}]
  org.records=['hr','payroll','unknown','support','deal'].map(kind=>({id:kind,kind,title:'Synthetic record',status:'Draft'}))
  for (const id of ['hr','payroll','unknown']) assert.throws(()=>call(org,'open',{kind:'record',id}),/unavailable/)
  assert.throws(()=>call(org,'open',{kind:'file',id:'F1'}),/unavailable/)
  assert.equal(matchSearch(searchCatalog(org),'Synthetic record').length,2)
  assert.deepEqual(call(org,'open',{kind:'record',id:'support'}),{view:'modules',id:'support',recordId:'support'})
  assert.deepEqual(call(org,'open',{kind:'record',id:'deal'}),{view:'modules',id:'pipeline',recordId:'deal'})
  org.sample=false
  const file=matchSearch(searchCatalog(org),'Handbook')[0]
  assert.deepEqual(call(org,'open',file.ref),{view:'files',id:'F1'})
  assert.equal(matchSearch(searchCatalog(org),'hidden passage').length,0)
  org.files[0].archived=true
  assert.throws(()=>call(org,'open',file.ref),/unavailable/)
  assert.equal(matchSearch(searchCatalog(org),'Handbook').length,0)
  assert.equal(recent(org).some(r=>r.ref.kind==='file'),false)
  assert.deepEqual(call(org,'open',{kind:'employee',id:org.employees[0].id}),{view:'employee',id:org.employees[0].id})
})

test('exact identifiers rank before title matches, one-edit names work and numeric typos do not',()=>{
  const org=example()
  org.leads[0].company='Q-104'
  const all=searchCatalog(org)
  assert.equal(matchSearch(all,'Q-104')[0].view,'quote')
  assert.equal(matchSearch(all,'L-104')[0].view,'leads')
  assert.equal(matchSearch(all,'A-51')[0].view,'task')
  assert.equal(matchSearch(all,'Q-1059').length,0)
  assert.equal(matchSearch(all,'Blom Dentla').length,2)
  assert.equal(matchSearch(all,'???').length,0)
  assert.equal(matchSearch(all,'').every(hit=>!hit.ref),true)
})

test('owner search state persists locally, rechecks company, clears on example reset and stays out of export',async t=>{
  const root=mkdtempSync(join(tmpdir(),'runorgs-search-'))
  const key=randomBytes(32)
  let service=new Service({root,key})
  t.after(()=>{service.close();rmSync(root,{recursive:true,force:true})})
  const {id}=await service.call('sample.open')
  const expected={name:'Unpublished sample filters',query:'Lead search sample'}
  const view=await service.call('search.save',expected)
  await service.call('search.open',{kind:'quote',id:'Q-104'})
  service.close()
  service=new Service({root,key})
  assert.deepEqual(service.snapshot().org.search.views,[view])
  assert.equal(service.snapshot().org.search.recent[0].id,'Q-104')
  for(const file of readdirSync(root))assert(!readFileSync(join(root,file)).includes(expected.query))
  const other=await service.call('org.create',{name:'Live studio'})
  assert.equal(service.snapshot().org.search,undefined)
  await assert.rejects(service.call('search.open',{kind:'quote',id:'Q-104'}),/unavailable/)
  await assert.rejects(service.call('search.delete',view),/changed/)
  await assert.rejects(service.call('search.clear',{},id),/changed/)
  await service.call('search.save',expected,other.id)
  assert(!exportData(service.snapshot().org).includes(expected.query))
  await service.call('org.switch',{id})
  assert.deepEqual(service.snapshot().org.search.views,[view])
  await service.call('sample.reset')
  assert.equal(service.snapshot().org.search,undefined)
})

test('CRM links stay in the current company, follow merges and hide archived leads',()=>{
  const org=example()
  const lead=org.leads[0]
  lead.mergedIds=['L-42']
  const link='runorgs://'+org.id+'/leads/'
  const all=searchCatalog(org)
  assert.equal(matchSearch(all,link+'L-42')[0].ref.id,lead.id)
  assert.deepEqual(matchSearch(all,link+lead.id).map(r=>r.ref.id),[lead.id])
  assert.equal(matchSearch(all,'runorgs://other/leads/'+lead.id).length,0)
  assert.equal(matchSearch(all,link+'L-42?query=x').length,0)
  lead.archived=true
  assert.equal(matchSearch(searchCatalog(org),link+'L-42').length,0)
})

test('acceptance and report results resolve their own current records',()=>{
  const org=example()
  org.records=[{kind:'acceptance',id:'A1',quoteId:'Q-104',title:'Accepted Work'},{kind:'savedReport',id:'R1',title:'Report',status:'Active'}]
  assert.deepEqual(call(org,'open',{kind:'record',id:'A1'}),{view:'quote',id:'Q-104'})
  assert.deepEqual(call(org,'open',{kind:'record',id:'R1'}),{view:'modules',id:'reports',reportId:'R1'})
  org.quotes=[]
  assert.throws(()=>call(org,'open',{kind:'record',id:'A1'}),/unavailable/)
})
