import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { businessCommand } from '../desktop/service/business.mjs'
import { defaultLeadView, filterLeads } from '../desktop/service/leadViews.mjs'
import { buildQuote } from '../desktop/service/quote.mjs'

function fixture() {
  const org = {leads:[],jobs:[],quotes:[],records:[],events:[]}
  const ctx = {now:'2026-12-29T11:30:00Z',id:randomUUID,event:(type,message,objectId)=>org.events.push({type,message,objectId})}
  const dispatch = (command,data) => structuredClone(businessCommand(org,'business.'+command,data,ctx))
  const lead = dispatch('lead',{company:'Bloom Dental',contact:'buyer@bloom.example',brief:'Welcome page',cost:120000,price:200000,source:'E-22 + E-23'})
  const quote = buildQuote({id:'Q-104',jobId:'A-51',lead,body:'Refresh the welcome page.',now:ctx.now,version:4})
  Object.assign(quote,{approved:true,approvedAt:ctx.now,approvedVersion:4})
  org.quotes.push(quote)
  const accept = {id:quote.id,version:quote.version,evidence:'Signed v4',confirmed:true,date:'2026-12-29'}
  return {org,ctx,dispatch,lead,quote,accept}
}
test('Manual leads distinguish zero and missing money, reject duplicate emails and invalidate stale approval',()=>{
  const {org,dispatch,lead,quote} = fixture()
  assert.throws(()=>dispatch('lead',{company:' bloom dental ',contact:'BUYER@BLOOM.EXAMPLE'}),/matching/)
  assert.throws(()=>dispatch('lead',{...lead,due:'2027-02-29'}),/date/)
  assert.throws(()=>dispatch('lead',{...lead,price:125.3}),/amount/)
  assert.throws(()=>dispatch('lead',{...lead,contact:'invalid'}),/email/)
  assert.equal(quote.approved,true)
  const saved = dispatch('lead',{...lead,price:null,cost:0})
  assert.equal(saved.version,2)
  assert.equal(saved.price,null)
  assert.equal(saved.cost,0)
  assert.equal(quote.approved,false)
  assert.equal(quote.approvedVersion,null)
  assert.equal(org.leads[0].history[0].before.price,200000)
  assert.throws(()=>dispatch('lead',lead),/changed/)
})
test('Preserve stronger suppression and reviewed fields during an explicit merge',()=>{
  const {org,lead,dispatch} = fixture()
  const other = dispatch('lead',{company:'Bloom Dental',contact:'other@bloom.example',price:120000,source:'Stale sheet'})
  dispatch('suppress',other)
  const args = {...lead,otherId:other.id,otherVersion:1,fields:['contact']}
  assert.throws(()=>dispatch('merge',{...args,otherVersion:2}),/changed/)
  assert.throws(()=>dispatch('merge',{...args,fields:['suppressed']}),/fields/)
  assert.throws(()=>dispatch('merge',{...other,otherId:lead.id,otherVersion:lead.version,fields:[]}),/linked work/)
  const kept = dispatch('merge',args)
  assert.equal(kept.contact,other.contact)
  assert.equal(kept.price,lead.price)
  assert.equal(kept.suppressed,true)
  assert.equal(kept.history[0].merged.id,other.id)
  assert.equal(org.leads.length,1)
})
test('Reject stale, unverified and cross-company actions before mutation',()=>{
  const {dispatch,org,lead,quote,accept} = fixture()
  const second = fixture()
  assert.throws(()=>second.dispatch('lead',lead),/unavailable/)
  assert.throws(()=>dispatch('order',accept),/acceptance/)
  assert.throws(()=>dispatch('accept',{...accept,version:3}),/changed/)
  assert.throws(()=>dispatch('accept',{...accept,date:'2027-01-01'}),/future/)
  assert.throws(()=>dispatch('accept',{...accept,confirmed:false}),/Verify/)
  assert.throws(()=>dispatch('accept',{...accept,evidence:'  '}),/evidence/)
  quote.price = 150000
  assert.throws(()=>dispatch('accept',accept),/margin/)
  quote.approved = false
  assert.throws(()=>dispatch('accept',accept),/Approve/)
  assert.equal(org.records.length,0)
  assert.equal(quote.accepted,undefined)
})
test('A single accepted revision produces one local order and one unposted invoice after retries',()=>{
  const {dispatch,org,accept,lead} = fixture()
  const receipt = dispatch('accept',accept)
  assert.equal(dispatch('accept',accept).id,receipt.id)
  assert.throws(()=>dispatch('accept',{...accept,evidence:'Different'}),/already/)
  assert.throws(()=>dispatch('lead',{...lead,price:230000}),/accepted/)
  assert.equal(dispatch('suppress',lead).suppressed,true)
  const order = dispatch('order',accept)
  assert.equal(dispatch('order',accept).id,order.id)
  const args = {id:order.id,version:order.version,due:'2027-01-12',total:1,status:'Paid'}
  const invoice = dispatch('invoice',args)
  assert.equal(dispatch('invoice',args).id,invoice.id)
  assert.throws(()=>dispatch('invoice',{...args,due:'2027-01-13'}),/already/)
  assert.equal(invoice.total,200000)
  assert.equal(invoice.status,'Draft')
  assert.deepEqual(org.records.map(r=>r.kind),['acceptance','order','invoice'])
  assert.throws(()=>dispatch('pay',args),/Unknown/)
})
test('A Won opportunity requires accepted value and has no order, invoice or payment effect',()=>{
  const {dispatch,org,lead,accept} = fixture()
  const data={leadId:lead.id,owner:'Owner',probability:60,value:200000,stage:'Qualified',reason:'Requested website refresh'}
  const open=dispatch('deal',data)
  const won={...open,stage:'Won'}
  assert.throws(()=>dispatch('deal',won),/acceptance/)
  dispatch('accept',accept)
  assert.throws(()=>dispatch('deal',{...won,value:99900}),/acceptance/)
  assert.equal(dispatch('deal',won).probability,100)
  assert.throws(()=>dispatch('deal',won),/changed/)
  assert.deepEqual(org.records.map(r=>r.kind),['deal','acceptance'])
})
test('Edit due date manually and require a note for a blocker or sign-off',()=>{
  const {dispatch,accept}=fixture()
  dispatch('accept',accept)
  const order=dispatch('order',accept)
  const item={orderId:order.id,title:'Content handoff',owner:'Owner',due:'2027-01-12',status:'Planned'}
  const milestone=dispatch('project',item)
  assert.throws(()=>dispatch('project',item),/already/)
  assert.throws(()=>dispatch('project',{...milestone,status:'Blocked'}),/note/)
  const changed=dispatch('project',{...milestone,due:'2027-01-14'})
  assert.equal(changed.version,2)
  assert.equal(changed.history[0].due,'2027-01-12')
  assert.throws(()=>dispatch('project',milestone),/changed/)
})

test('Unfinished work and unsaved proposal edits stay protected',()=>{
  const {org,lead,accept,dispatch}=fixture()
  org.jobs.push({leadIds:[lead.id],status:'running'})
  assert.throws(()=>dispatch('lead',{...lead,price:231000}),/active work/)
  org.drafts={'quote.Q-104':{version:4,body:'Unreviewed terms'}}
  assert.throws(()=>dispatch('accept',accept),/unsaved/)
  assert.equal(org.records.length,0)
})
test('Restart and recovery preserve an accepted order and a single invoice draft',async()=>{
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {randomBytes}=await import('node:crypto')
  const {WorkspaceStore}=await import('../desktop/service/store.mjs')
  const key=randomBytes(32), root=mkdtempSync(join(tmpdir(),'runorgs-business-'))
  let store
  try {
    store=new WorkspaceStore(root,key)
    const {org,accept}=fixture()
    org.id=randomUUID()
    store.insert(org)
    const call=(cmd,input)=>store.update(org.id,(o,ctx)=>businessCommand(o,'business.'+cmd,input,ctx))
    call('accept',{...accept,date:'2020-01-01'})
    const order=call('order',accept)
    const request={id:order.id,version:order.version,due:'2027-01-12'}
    const draft=call('invoice',request)
    const pending={type:'lead',companyId:org.id,values:{company:'Unfinished lead'}}
    const recovery=call('stash',pending)
    store.close()
    store=new WorkspaceStore(root,key)
    assert.equal(store.load(org.id).drafts[recovery.key].values.company,'Unfinished lead')
    call('discard',pending)
    assert.equal(store.load(org.id).drafts[recovery.key],undefined)
    assert.equal(call('invoice',request).id,draft.id)
    assert.equal(store.load(org.id).records.length,3)
    assert.equal(store.load(org.id).events.filter(e=>e.type==='business.invoice').length,1)
  } finally {
    store?.close()
    rmSync(root,{recursive:true,force:true})
  }
})

function withInvoice() {
  const setup=fixture()
  const {org,dispatch,accept}=setup
  org.id=randomUUID()
  dispatch('accept',accept)
  const order=dispatch('order',accept)
  const invoice=dispatch('invoice',{id:order.id,version:order.version,due:'2027-01-12'})
  return {...setup,invoice}
}
test('Record and manually match $750 then $1,250 without any ledger entry',()=>{
  const {org,dispatch,invoice}=withInvoice()
  const first={id:invoice.id,version:1,amount:75000,date:'2026-12-20',reference:'r-1',confirmed:true}
  const partial=dispatch('receipt',first)
  assert.equal(partial.reportedPaid,75000)
  assert.equal(partial.reportedRemaining,125000)
  assert.equal(partial.reportedMatched,0)
  assert.equal(dispatch('receipt',{...first,reference:' R-1 '}).receipts.length,1)
  assert.throws(()=>dispatch('receipt',{...first,amount:76000}),/already/)
  const check={id:invoice.id,version:2,receiptId:partial.receipts[0].id,statement:'s-1',confirmed:true}
  const matched=dispatch('matchReceipt',check)
  assert.equal(matched.reportedMatched,75000)
  assert.equal(dispatch('matchReceipt',check).version,3)
  assert.throws(()=>dispatch('receipt',{...first,version:3,reference:'r-2',amount:125001}),/exceeds/)
  const full=dispatch('receipt',{...first,version:3,reference:'r-2',amount:125000})
  assert.equal(full.reportedPaid,200000)
  assert.equal(full.reportedRemaining,0)
  const second={...check,version:4,receiptId:full.receipts[1].id}
  assert.throws(()=>dispatch('matchReceipt',second),/already matched/)
  const complete=dispatch('matchReceipt',{...second,statement:'s-2'})
  assert.equal(complete.reportedMatched,200000)
  assert.equal(complete.reportedRemaining,0)
  assert.equal(complete.status,'Draft')
  assert.equal(org.records.length,3)
  assert.equal(org.events.filter(event=>event.type==='business.receipt').length,2)
})
test('Correct one owner-reported entry and remove its match without erasing the receipt',()=>{
  const {dispatch,invoice}=withInvoice()
  const input={id:invoice.id,version:1,amount:30000,date:'2026-12-20',reference:'r-1',confirmed:true}
  assert.throws(()=>dispatch('receipt',{...input,confirmed:false}),/Confirm/)
  assert.throws(()=>dispatch('receipt',{...input,amount:0}),/greater than zero/)
  const saved=dispatch('receipt',input)
  const match=dispatch('matchReceipt',{id:invoice.id,version:2,receiptId:saved.receipts[0].id,statement:'s-1',confirmed:true})
  const correction={id:invoice.id,version:match.version,receiptId:saved.receipts[0].id,reason:'Transposed amount',confirmed:true}
  assert.throws(()=>dispatch('correctReceipt',{...correction,reason:' '}),/correction reason/)
  const corrected=dispatch('correctReceipt',correction)
  assert.equal(corrected.reportedRemaining,200000)
  assert.equal(corrected.reportedPaid,0)
  assert.equal(corrected.reportedMatched,0)
  assert.equal(corrected.receipts[0].statement,'s-1')
  assert.ok(corrected.receipts[0].voidedAt)
  assert.throws(()=>dispatch('correctReceipt',correction),/already corrected/)
  assert.throws(()=>dispatch('receipt',input),/changed/)
  const replacement=dispatch('receipt',{...input,version:corrected.version,amount:75000})
  assert.equal(replacement.reportedPaid,75000)
  assert.equal(replacement.receipts.length,2)
})
test('Local recovery survives serialization, excludes confirmation and never crosses company scope',()=>{
  const {org,dispatch,invoice}=withInvoice()
  const stash={companyId:org.id,type:'receipt',id:invoice.id,version:invoice.version,
    values:{amount:'750',date:'2026-12-20',reference:'first',confirmed:'on',unexpected:'drop'}}
  const {key}=dispatch('stash',stash)
  assert.deepEqual(JSON.parse(JSON.stringify(org.drafts[key])).values,{amount:'750',date:'2026-12-20',reference:'first'})
  assert.equal(org.records.at(-1).reportedPaid,0)
  const other=withInvoice()
  assert.throws(()=>other.dispatch('stash',stash),/company/)
  assert.throws(()=>other.dispatch('discard',stash),/company/)
  assert.equal(other.org.drafts,undefined)
  assert.throws(()=>dispatch('receipt',{...stash,confirmed:false}),/Confirm/)
  assert.ok(org.drafts[key])
  dispatch('receipt',{id:invoice.id,version:1,amount:75000,date:'2026-12-20',reference:'first',confirmed:true})
  assert.equal(org.drafts[key],undefined)
  assert.throws(()=>dispatch('stash',stash),/changed/)
})
test('New lead draft can be discarded or committed without creating stray records',()=>{
  const {org,dispatch}=fixture()
  const fields={company:'Example Co',contact:'buyer@sample.example'}
  const draft={type:'lead',values:fields}
  const {key}=dispatch('stash',draft)
  assert.equal(org.leads.length,1)
  dispatch('discard',draft)
  assert.equal(org.drafts[key],undefined)
  dispatch('stash',draft)
  dispatch('lead',fields)
  assert.equal(org.leads.length,2)
  assert.equal(org.drafts[key],undefined)
})

test('Lead views preserve visible column order and support versioned rename, replace and delete',()=>{
  const {org,dispatch}=fixture()
  org.id='studio'
  const before=structuredClone(org)
  const save=data=>dispatch('view',{companyId:org.id,...data})
  const criteria={...defaultLeadView,columns:['company','cost','price'],query:' bloom ',sort:'Price',filter:'Active'}
  const first=save({action:'save',name:'  Pricing ',criteria})
  assert.equal(first.name,'Pricing')
  assert.deepEqual(first.criteria,{...criteria,query:'bloom'})
  criteria.columns.reverse()
  assert.deepEqual(org.leadViews[0].criteria.columns,['company','cost','price'])
  const copy=structuredClone(org)
  const stored=copy.leadViews[0]
  assert.equal(filterLeads(copy.leads,stored.criteria)[0].company,'Bloom Dental')
  const next=save({...first,action:'rename',name:'Sales',criteria:defaultLeadView})
  assert.equal(next.id,first.id)
  assert.equal(next.name,'Sales')
  assert.deepEqual(next.criteria,first.criteria)
  for (const action of ['delete','rename','replace'])
    assert.throws(()=>save({...first,action}),/view changed/)
  const replaced=save({...next,action:'replace',criteria:defaultLeadView,name:'Unrequested rename'})
  assert.equal(replaced.name,'Sales')
  assert.equal(replaced.version,3)
  assert.deepEqual(replaced.criteria,defaultLeadView)
  save({...replaced,action:'delete'})
  assert.deepEqual(org,{...before,leadViews:[]})
})

test('Reject cross-company lead views, duplicate names, hidden identity and unsupported criteria',()=>{
  const {org,dispatch}=fixture()
  org.id='studio'
  const args={companyId:org.id,action:'save',name:'Pricing',criteria:defaultLeadView}
  const view=dispatch('view',args)
  for (const name of ['',' pricing ','Ｐricing','All leads','x'.repeat(61)])
    assert.throws(()=>dispatch('view',{...args,name}),/name/)
  for (const invalid of [
    {columns:[]},{columns:['price']},{columns:['company','constructor']},
    {columns:['company','due','due']},{filter:'Unknown'},{query:'a'.repeat(241)},
    {sort:'arbitrary'},{descending:'true'}
  ]) assert.throws(()=>dispatch('view',{...args,name:'Other',criteria:{...defaultLeadView,...invalid}}),/column|sort/)
  assert.throws(()=>dispatch('view',{...args,companyId:'other'}),/company/)
  assert.throws(()=>dispatch('view',{...args,companyId:undefined}),/company/)
  const second=fixture()
  second.org.id='separate'
  assert.throws(()=>second.dispatch('view',{...view,companyId:'separate',action:'delete'}),/changed/)
  assert.deepEqual(org.leadViews,[view])
  assert.equal(second.org.leadViews,undefined)
})

test('Reapplying a CRM view reads current leads, retains missing amounts last and respects suppression',()=>{
  const {org,lead,dispatch}=fixture()
  const view={...defaultLeadView,sort:'Price',filter:'Active',query:'bloom'}
  const list=()=>filterLeads(org.leads,view).map(l=>l.price)
  assert.deepEqual(list(),[200000])
  dispatch('lead',{company:'Other',contact:'bloom@shop.example',price:null})
  dispatch('lead',{company:'Builder',brief:'Bloom',contact:'a@example.org',price:9000})
  assert.deepEqual(list(),[200000,9000,null])
  view.descending=false
  assert.deepEqual(list(),[9000,200000,null])
  dispatch('suppress',lead)
  assert.deepEqual(list(),[9000,null])
  view.filter='Suppressed'
  assert.deepEqual(list(),[200000])
  assert.equal(org.leads[0].company,'Bloom Dental')
})

test('Batch due dates preview eligibility, detect stale approvals atomically and do not repeat',()=>{
  const {org,dispatch,lead,quote}=fixture()
  const other=dispatch('lead',{company:'Roofing',contact:'b@roof.example',source:'Rates',cost:0})
  const skip=dispatch('lead',{company:'Busy',contact:'b@busy.example'})
  org.jobs=[{id:'job',status:'queued',leadIds:[skip.id]}]
  const rows=org.leads.map(({id,version})=>({id,version}))
  const review=dispatch('batch',{due:'2027-03-10',rows})
  assert.equal(review.eligible.length,2)
  assert.equal(review.eligible[0].quotes,1)
  assert.equal(review.excluded[0].reason,'Active work')
  assert.equal(org.leads[0].version,1)
  assert.equal(quote.approved,true)
  const apply={due:'2027-03-10',rows:review.eligible,apply:true,confirmed:true}
  assert.throws(()=>dispatch('batch',{...apply,due:'2027-03-11'}),/changed/)
  assert.throws(()=>dispatch('batch',{...apply,confirmed:false}),/Review/)
  assert.throws(()=>dispatch('batch',{...apply,rows:[rows[0],rows[0]]}),/distinct/)
  assert.throws(()=>dispatch('batch',{...apply,due:'2027-02-29'}),/date/)
  quote.version++
  assert.throws(()=>dispatch('batch',apply),/changed/)
  assert.equal(org.leads[1].version,other.version)
  const fresh=dispatch('batch',{due:apply.due,rows})
  const result=dispatch('batch',{...apply,rows:fresh.eligible})
  assert.deepEqual(result.changed.map(x=>x.id),[lead.id,other.id])
  assert.equal(org.leads[0].due,apply.due)
  assert.equal(org.leads[1].cost,0)
  assert.equal(org.leads[2].due,'')
  assert.equal(quote.approved,false)
  assert.throws(()=>dispatch('batch',{...apply,rows:fresh.eligible}),/changed/)
  assert.equal(org.leads[0].history.length,1)
})
test('Owner evidence pins one private line and rejects changed records, archived files and empty lines',()=>{
  const {org,dispatch,lead,quote,ctx}=fixture()
  const f={id:randomUUID(),version:1,text:'label\nPrivate estimate\n',grants:[]}
  org.files=[f]
  const payload={action:'attach',id:lead.id,version:lead.version,contextVersion:0,fileId:f.id,fileVersion:1,line:2,confirmed:true}
  assert.throws(()=>dispatch('context',{...payload,fileId:'outside'}),/unavailable/)
  assert.throws(()=>dispatch('context',{...payload,line:3}),/nonempty/)
  assert.throws(()=>dispatch('context',{...payload,fileVersion:2}),/changed/)
  assert.throws(()=>businessCommand(org,'business.context',payload,{...ctx,actor:'Worker'}),/Owner/)
  f.archived=true
  assert.throws(()=>dispatch('context',payload),/current file/)
  f.archived=false
  dispatch('context',payload)
  assert.deepEqual(org.leads[0].sourceLink,{id:f.id,version:1,line:2})
  assert.equal(JSON.stringify(org.events).includes('Private estimate'),false)
  assert.deepEqual(f.grants,[])
  assert.equal(quote.approved,true)
  assert.throws(()=>dispatch('context',payload),/changed/)
  dispatch('context',{...payload,action:'detach',contextVersion:1})
  assert.equal(org.leads[0].sourceLink,undefined)
  assert.equal(f.text,'label\nPrivate estimate\n')
})
test('Link two leads to one local customer, preserve identity and restore archived marketing restrictions',()=>{
  const {org,dispatch,lead}=fixture()
  const link=(r,action,x={})=>dispatch('context',{id:r.id,version:r.version,contextVersion:0,action,confirmed:true,...x})
  const other=dispatch('lead',{company:lead.company,contact:'another@bloom.example'})
  link(lead,'createCustomer')
  const c=org.records[0]
  assert.equal(c.kind,'customer')
  assert.throws(()=>link(other,'createCustomer'),/matching/)
  assert.throws(()=>link(other,'linkCustomer',{customerId:c.id,customerVersion:3}),/changed/)
  link(other,'linkCustomer',{customerId:c.id,customerVersion:1})
  assert.equal(org.leads[1].customerId,c.id)
  assert.equal(org.records.length,1)
  assert.throws(()=>link(lead,'archive',{contextVersion:1}),/proposals/)
  dispatch('suppress',other)
  link(other,'archive',{contextVersion:1})
  assert.equal(org.leads[1].archived,true)
  assert.throws(()=>dispatch('lead',{...other,company:'New'}),/Restore/)
  link(other,'restore',{contextVersion:2})
  assert.equal(org.leads[1].archived,false)
  assert.equal(org.leads[1].suppressed,true)
  assert.equal(org.leads[1].customerId,c.id)
})
test('Merge keeps internal and source aliases without inheriting another lead’s employee access',()=>{
  const {org,dispatch,lead}=fixture()
  const other=dispatch('lead',{company:lead.company,contact:'other@bloom.example'})
  Object.assign(org.leads[1],{externalId:'L-123',mergedIds:['previous'],mergedExternalIds:['L-99']})
  org.employees=[{access:{leadIds:[other.id]}}]
  const args={...lead,otherId:other.id,otherVersion:1,fields:[]}
  assert.throws(()=>dispatch('merge',args),/linked/)
  org.employees=[]
  const kept=dispatch('merge',args)
  assert.deepEqual(kept.mergedIds,[other.id,'previous'])
  assert.deepEqual(kept.mergedExternalIds,['L-123','L-99'])
})

function withOrder() {
  const setup=fixture()
  setup.org.id=randomUUID()
  setup.dispatch('accept',setup.accept)
  const order=setup.dispatch('order',setup.accept)
  const draft={id:order.id,version:order.version,due:'2027-01-29'}
  const milestone={orderId:order.id,title:'Initial design',owner:'Owner',status:'Planned',due:'2027-02-12'}
  return {...setup,order,draft,milestone}
}
const ref=r=>({id:r.id,version:r.version})
test('Carry pre-tax basis, discount and tax into the accepted order and invoice exactly once',()=>{
  const {quote,dispatch,accept}=fixture()
  quote.taxRate=725
  const signed=dispatch('accept',accept)
  const order=dispatch('order',accept)
  const draft=dispatch('invoice',{...ref(order),due:'2027-01-29'})
  for (const row of [signed,order,draft]) {
    assert.equal(row.total,214500)
    assert.equal(row.totals.tax,14500)
    assert.equal(row.totals.price,200000)
  }
  assert.equal(draft.reportedRemaining,214500)
  assert.equal(draft.status,'Draft')
})
test('Order deposits remain notes until allocated once on that same draft and cannot be double counted',()=>{
  const {org,order,dispatch,draft}=withOrder()
  const data={...ref(order),action:'deposit',date:'2026-12-26',amount:75000,reference:'Deposit ABC',confirmed:true}
  assert.throws(()=>dispatch('billing',{...data,amount:200001}),/remaining/)
  dispatch('billing',data)
  assert.throws(()=>dispatch('billing',data),/changed/)
  const latest=org.records.find(r=>r.kind==='order')
  const deposit=latest.deposits[0]
  assert.throws(()=>dispatch('billing',{...data,version:2,reference:'deposit abc'}),/already/)
  const invoice=dispatch('invoice',{...draft,version:latest.version})
  assert.equal(invoice.reportedPaid,0)
  assert.throws(()=>dispatch('receipt',{...data,...ref(invoice)}),/already/)
  const allocate={...ref(invoice),action:'applyDeposit',depositId:deposit.id,amount:75000,orderVersion:latest.version,confirmed:true}
  assert.throws(()=>dispatch('billing',{...allocate,amount:85000}),/available/)
  dispatch('billing',allocate)
  assert.throws(()=>dispatch('billing',allocate),/changed/)
  const updated=org.records.find(r=>r.kind==='invoice')
  assert.equal(updated.reportedRemaining,125000)
  assert.equal(updated.receipts[0].depositId,deposit.id)
  assert.equal(updated.status,'Draft')
  const rest=dispatch('receipt',{...ref(updated),date:data.date,amount:125000,reference:'Rest',confirmed:true})
  assert.equal(rest.reportedRemaining,0)
  assert.equal(rest.reportedPaid,200000)
  assert.equal(rest.status,'Draft')
})
test('Duplicate repair deposits block payment notes until transferred. No cancellation of repair invoices',()=>{
  const {org,invoice,dispatch}=withInvoice()
  org.records.push({id:'RO',kind:'repair',deposits:[{amount:4200,reference:'Other shop'}]})
  assert.throws(()=>dispatch('receipt',{...ref(invoice),date:'2026-11-01',reference:'Other shop',amount:4200,confirmed:true}),/already/)
  org.records.find(r=>r.kind==='invoice').repairId='RO'
  assert.throws(()=>dispatch('billing',{...ref(invoice),action:'cancel',confirmed:true,reason:'Wrong repair'}),/repair/)
})
test('Invoice correction preserves draft history and a single replacement. Credit drafts never settle balances',()=>{
  const {org,invoice,dispatch}=withInvoice()
  const current=()=>org.records.find(r=>r.id===invoice.id)
  const correction=(action,x={})=>dispatch('billing',{...ref(current()),action,reason:'Corrected date',confirmed:true,...x})
  correction('due',{due:'2027-01-22'})
  assert.equal(current().history[0].due,invoice.due)
  assert.throws(()=>correction('credit',{amount:200001}),/credit/)
  correction('credit',{amount:125000})
  assert.equal(current().reportedRemaining,200000)
  assert.throws(()=>correction('credit',{amount:100}),/credit/)
  assert.throws(()=>correction('cancel'),/Resolve/)
  assert.throws(()=>dispatch('receipt',{...ref(current()),date:'2026-11-01',amount:75001,reference:'r',confirmed:true}),/credit/)
  correction('voidCredit',{creditId:current().credits[0].id})
  correction('cancel')
  assert.equal(current().status,'Cancelled')
  assert.throws(()=>dispatch('receipt',{...ref(current()),amount:1}),/draft/)
  const replace={due:'2027-01-31',version:current().version}
  const {invoiceId}=correction('replace',replace)
  assert.equal(correction('replace',replace).invoiceId,invoiceId)
  const drafts=org.records.filter(r=>r.status==='Draft')
  assert.equal(drafts.length,1)
  assert.equal(drafts[0].replaces,invoice.id)
  assert.equal(drafts[0].reportedPaid,0)
  assert.equal(drafts[0].total,invoice.total)
})
test('Project dependencies, approval, time overlap and exact milestone sign-offs protect closeout',()=>{
  const {org,dispatch,milestone,order}=withOrder()
  const first=dispatch('project',milestone)
  const second=dispatch('project',{...milestone,addTo:first.id,title:'Publish plan',dependsOn:first.id})
  const group=()=>org.records.filter(r=>r.kind==='project')
  const action=(index,action,data={})=>dispatch('projectAction',{...ref(group()[index]),action,confirmed:true,...data})
  const complete=i=>dispatch('project',{...group()[i],status:'Complete',notes:'Files reviewed'})
  assert.throws(()=>dispatch('project',{...first,dependsOn:second.id}),/cycle/)
  assert.throws(()=>complete(1),/prerequisite/)
  const time={date:'2026-12-28',start:'09:00',end:'10:00',contributor:'Owner',note:'Planning'}
  action(0,'time',time)
  assert.equal(group()[0].times[0].minutes,60)
  assert.throws(()=>action(1,'time',{...time,start:'09:50'}),/overlapping/)
  action(1,'time',{...time,start:'10:00',end:'11:00'})
  action(0,'amend',{scope:'Add accessibility check',reason:'Requested internally'})
  assert.throws(()=>action(0,'amend',{scope:'Second request'}),/pending/)
  assert.throws(()=>action(0,'accept',{amendmentId:'wrong'}),/pending/)
  action(0,'accept',{amendmentId:group()[0].amendment.id})
  assert.equal(group()[0].internalScope,'Add accessibility check')
  assert.equal(group()[0].amendments[0].accepted,true)
  assert.throws(()=>action(0,'sign',{evidence:'Premature'}),/Complete/)
  complete(0)
  action(0,'sign',{evidence:'Delivery confirmation D1'})
  assert.throws(()=>complete(0),/signed/)
  const snapshot=group().map(ref)
  assert.throws(()=>action(0,'close',{milestones:snapshot}),/every/)
  complete(1)
  action(1,'sign',{evidence:'Delivery confirmation D2'})
  assert.throws(()=>action(0,'close',{milestones:snapshot}),/changed/)
  action(0,'close',{milestones:group().map(ref)})
  assert.ok(group().every(p=>p.closedAt&&p.status==='Closed'))
  assert.throws(()=>action(1,'time',time),/closed/)
  assert.equal(org.records.find(r=>r.id===order.id).total,order.total)
  assert.equal(org.records.some(r=>r.kind==='invoice'),false)
})
test('A linked milestone assignment uses the actual enqueue contract and sends only owner-supplied instructions',async()=>{
  const {defaultEmployee}=await import('../desktop/service/team.mjs')
  const {enqueue}=await import('../desktop/service/runner.mjs')
  const {org,dispatch,milestone,ctx}=withOrder()
  const m=dispatch('project',milestone)
  const employee=defaultEmployee()
  org.employees=[employee]
  org.settings={model:'synthetic',verifiedAt:ctx.now}
  ctx.createJob=job=>enqueue(org,job,ctx)
  const args={...ref(m),action:'assign',employeeId:employee.id,confirmed:true,instruction:'List design checks.'}
  employee.access.leadIds=[]
  assert.throws(()=>dispatch('projectAction',args),/permitted/)
  employee.access.leadIds=null
  const result=dispatch('projectAction',args)
  assert.equal(org.jobs[0].id,result.jobId)
  assert.equal(org.jobs[0].status,'queued')
  assert.equal(org.jobs[0].milestoneId,m.id)
  assert.equal(org.jobs[0].instruction,args.instruction)
  assert.deepEqual(org.jobs[0].leadIds,[])
  assert.throws(()=>dispatch('projectAction',args),/changed/)
  assert.equal(org.jobs.length,1)
})

test('Lead conflicts reapply only selected private fields after two independent version checks',()=>{
  const {dispatch,org,lead}=fixture()
  org.id=randomUUID()
  const draft=dispatch('stash',{type:'lead',...ref(lead),values:{company:'Older company',price:'2150.00',due:'2027-02-11'}})
  const second=dispatch('lead',{company:'Current company',contact:'team@current.example',price:180000,due:'2027-03-15'})
  const current=dispatch('merge',{...ref(lead),otherId:second.id,otherVersion:second.version,fields:['company','price','due']})
  const payload={...ref(current),draftVersion:lead.version,updatedAt:draft.updatedAt,fields:['price']}
  assert.throws(()=>dispatch('rebaseLead',{...payload,version:1}),/changed/)
  assert.throws(()=>dispatch('rebaseLead',{...payload,fields:['status']}),/Choose/)
  assert.throws(()=>dispatch('rebaseLead',{...payload,updatedAt:'stale'}),/recovery/)
  const recovered=dispatch('rebaseLead',payload)
  assert.equal(recovered.version,current.version)
  assert.deepEqual(recovered.values,{price:'2150.00'})
  assert.deepEqual(org.leads[0],current)
  assert.throws(()=>dispatch('rebaseLead',payload),/recovery/)
  assert.throws(()=>dispatch('discard',{type:'lead',id:current.id,updatedAt:'older'}),/draft changed/)
  const saved=dispatch('lead',{...current,price:215000})
  assert.equal(saved.company,'Current company')
  assert.equal(saved.due,'2027-03-15')
  assert.equal(org.drafts[draft.key],undefined)
})
