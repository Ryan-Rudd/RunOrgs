import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID, randomBytes} from 'node:crypto'
import {mkdtempSync, rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {modulesCommand, estimateTotals, stockFree, localReport, holdTimes} from '../desktop/service/modules.mjs'
import {chart,journalRows,accountBalances,assignmentText,audienceRows,depositRows,repairHistory} from '../desktop/service/moduleTools.mjs'
import {WorkspaceStore} from '../desktop/service/store.mjs'

function fixture() {
  const org = {id: randomUUID(), records: [], quotes: [], events: []}
  const ctx = {now: '2026-12-29T10:00:00Z', id: randomUUID, event: (...args) => org.events.push(args)}
  const record = ref => org.records.find(r => r.id === ref.id)
  const apply = (command, data) => record(modulesCommand(org, 'modules.' + command, data, ctx))
  const save = (module, fields, r) => apply('save', {module, fields, id:r?.id, version:r?.version})
  const act = (r, action, extra = {}) => apply('transition', {id:r.id, version:r.version, action, ...extra})
  return {org, save, act, record,apply}
}
const repair = {title:'Van V-12', customer:'Fleet', complaint:'No crank', hours:20, rate:13500, sku:'ALT-110', cost:11000, markup:2000}
const item = {title:'Alternator', sku:'alt-110', cost:11000, opening:1, supplier:'Parts', location:'Main', source:'Count 12/29'}
const move = (quantity, reason) => ({quantity, reason})
const stock = r => ({stockId:r.id, stockVersion:r.version})

test('Repair estimate rounds in cents, requires signed evidence and reserves an actual unit', () => {
  const {save, act, record, org} = fixture()
  const estimate = save('repair', repair)
  assert.deepEqual(estimate.totals, {labor:27000, part:13200, total:40200})
  assert.equal(estimateTotals({...repair, hours:1,rate:105,cost:1,markup:5000}).total, 13)
  assert.throws(() => act(estimate, 'open'), /unavailable/)
  assert.throws(() => act(estimate, 'accept'), /reference/i)
  const accepted = act(estimate, 'accept', {reason:'Signed 402'})
  assert.throws(() => act(estimate, 'accept', {reason:'Again'}), /changed/)
  const changed = save('repair', {...repair, rate:14000}, accepted)
  assert.equal(changed.acceptance, undefined)
  assert.equal(changed.history[0].fields.rate, 13500)
  const open = act(act(changed, 'accept', {reason:'Signed 412'}), 'open')
  const other = act(save('repair', repair), 'accept', {reason:'Signed 402'})
  assert.throws(() => act(other, 'open'), /bay/)
  let part = act(save('stock', item), 'review')
  const reservation = act(open, 'reserve', stock(part))
  assert.equal(stockFree(record(part)), 0)
  assert.throws(() => act(reservation, 'complete', {...stock(part),reason:'Report 1'}), /changed/)
  part = record(part)
  assert.throws(() => act(part, 'return', move(1,'Return 1')), /available/)
  const finished = act(reservation, 'complete', {...stock(part),reason:'Report 1'})
  assert.equal(finished.status, 'Completed')
  assert.equal(record(part).onHand, 0)
  assert.equal(record(part).reserved, 0)
  assert.equal(org.records.some(r => r.kind === 'invoice'), false)
  assert.throws(() => act(finished, 'complete', {...stock(record(part)),reason:'Retry'}), /unavailable/)
})

test('Incoming, partial and quarantined units cannot be overspent or duplicated', () => {
  const {save, act, record} = fixture()
  let p = act(save('stock', {...item, opening:0}), 'review')
  p = act(p, 'plan', move(3,'PO-1'))
  assert.equal(stockFree(p), 0)
  p = act(p, 'quarantine', move(2,'Packing-1'))
  assert.equal(stockFree(p), 0)
  assert.equal(p.planned, 1)
  assert.throws(() => act(p, 'receive', move(1,'packing-1')), /already/)
  assert.throws(() => act(p, 'receive', move(2,'Packing-2')), /open quantity/)
  assert.throws(() => act(p, 'release', move(-1,'Inspection')), /whole/)
  p = act(p, 'release', move(1,'Inspection'))
  const target = act(save('stock', {...item, location:'Side', opening: 0}), 'review')
  p = act(p, 'transfer', {...move(1,'T-1'), ...stock(target)})
  assert.equal(stockFree(record(target)), 1)
  assert.equal(stockFree(p), 0)
  assert.equal(p.quarantined, 1)
  assert.equal(p.planned, 1)
  assert.throws(() => act(p,'archive'), /unavailable/)
})

test('Local holds handle DST gaps, repeated hours, weekly conflicts and release', () => {
  const {save,act} = fixture()
  const meeting = {title:'Review', date:'2027-03-14', time:'02:30', zone:'America/New_York', weeks:2, minutes:30}
  assert.throws(() => save('calendar', meeting), /does not exist/)
  assert.throws(() => save('calendar', {...meeting, date:'2027-11-07',time:'01:10'}), /repeats/)
  const times = holdTimes({...meeting, date:'2027-03-07',time:'09:30'})
  assert.deepEqual(times.map(t=>t.start), ['2027-03-07T14:30:00.000Z','2027-03-14T13:30:00.000Z'])
  const first = act(save('calendar', {...meeting, time:'09:00'}),'review')
  assert.throws(() => save('calendar', {...meeting, date:'2027-03-21',time:'13:29', zone:'UTC'}), /conflicts/)
  const released = act(first,'unhold')
  assert.equal(released.status,'Draft')
  const next = act(save('calendar', {...meeting, date:'2027-03-21',time:'13:29', zone:'UTC'}),'review')
  assert.equal(next.status,'Held')
  assert.throws(() => act(released,'review'), /conflicts/)
})

test('Review requires balanced journals. A local match cannot be reused or treated as revenue', () => {
  const {save,act,org} = fixture()
  const entry = {title:'Expense',date:'2027-01-01',source:'Receipt A',debitAmount:500,creditAmount:501}
  const draft = save('accounting',entry)
  assert.throws(() => act(draft,'review'), /balance/)
  const corrected = save('accounting',{...entry, creditAmount:500},draft)
  const matched = act(act(corrected,'review'),'match',{reason:'Line 1'})
  const second = act(save('accounting',{...corrected.fields,source:'Receipt B'}),'review')
  assert.throws(() => act(second,'match',{reason:'Line 1'}), /already/)
  act(matched,'unmatch',{reason:'Correction'})
  assert.equal(act(second,'match',{reason:'Line 1'}).status,'Matched')
  assert.equal(localReport(org).journals.total,1000)
  assert.equal(localReport(org).invoices.total,0)
})

test('Draft reports exclude unknown currencies and separate deals, estimates and orders', () => {
  const {org} = fixture()
  const base = {currency:'USD',createdAt:'2026-01-01T12:00:00Z'}
  org.records.push(
    {...base,kind:'deal',status:'Qualified',value:200000,probability:60},
    {...base,kind:'deal',status:'Won',value:200000,probability:100},
    {...base,kind:'invoice',status:'Draft',total:200000},
    {...base,kind:'invoice',status:'Draft',total:200000,currency:'EUR'},
    {...base,kind:'order',status:'Confirmed',total:200000}
  )
  org.quotes.push({...base, price:200000})
  const report = localReport(org)
  assert.equal(report.forecast.total,120000)
  for (const key of ['pipeline','invoices','orders','quotes']) assert.equal(report[key].total,200000)
  assert.equal(report.invoices.missing,1)
  assert.equal(localReport(org,'2026-01-02').invoices.rows.length,0)
  assert.deepEqual(report.invoices.rows.map(r=>r.status),['Draft'])
})

test('Campaign suppressions and reply drafts have no send or publish path', () => {
  const {save,act} = fixture()
  const campaign = {title:'Spring', brief:'Website', source:'Consent log', audience:'Leads', total:5, suppressed:2, unknown:3, cap:0, content:'Update'}
  const saved = save('marketing',campaign)
  assert.throws(() => act(saved,'review'), /eligible/)
  const eligible = act(save('marketing',{...campaign, unknown:1},saved),'review')
  assert.throws(() => act(eligible,'publish'), /unavailable/)
  const ticket = save('support',{title:'Question',source:'thread-1',customer:'Bloom',owner:'Owner',message:'When?'})
  assert.throws(() => act(ticket,'review'), /identity/)
  const escalation = act(ticket,'escalate',{reason:'Owner · Verify date'})
  const resolved = act(escalation,'resolve',{reason:'Existing reply confirmed'})
  assert.equal(act(resolved,'reopen',{reason:'New question'}).status,'Draft')
  assert.throws(() => act(eligible,'send'), /unavailable/)
})

test('People checklists and period readiness enforce local review, no payroll filing', () => {
  const {save,act,org} = fixture()
  const departure = save('hr',{title:'H-1',role:'Sales',owner:'Operations',process:'Offboarding', date:'2027-01-01',tasks:'Handoff'})
  assert.throws(() => act(departure,'review'), /handoff/)
  const period = {title:'P-1',date:'2027-02-01',through:'2027-02-15',expected:3,checked:2,source:'TS-1'}
  const first = save('payroll',period)
  assert.throws(() => act(first,'review'), /entries/)
  assert.throws(() => save('payroll',{...period,date:'2027-02-15'}), /overlaps/)
  const reviewed = act(save('payroll',{...period,checked:3},first),'review')
  assert.throws(() => act(reviewed,'file'), /unavailable/)
  assert(!JSON.stringify(org.events).includes('P-1'))
})

test('Versioned knowledge survives a real store restart and rejects a cross-company update', t => {
  const root = mkdtempSync(join(tmpdir(), 'runorgs-record-'))
  const key = randomBytes(32)
  let store = new WorkspaceStore(root, key)
  t.after(() => {store.close();rmSync(root, {recursive:true,force:true})})
  const a = fixture().org, b = fixture().org
  store.insert(a);store.insert(b)
  const apply = (id,command,data) => store.update(id,(org,ctx)=>modulesCommand(org,'modules.' + command,data,ctx))
  const fields = {title:'Policy',body:'First',source:'Handbook v1',reviewBy:'2099-01-01'}
  const note = apply(a.id,'save',{module:'knowledge',fields})
  const next = apply(a.id,'save',{...note,module:'knowledge',fields:{...fields,body:'Second'}})
  assert.throws(() => apply(b.id,'transition',{...next,action:'archive'}), /unavailable/)
  assert.throws(() => apply(a.id,'save',{...note,module:'knowledge',fields}), /changed/)
  const archived = apply(a.id,'transition',{...next,action:'archive'})
  store.close()
  store = new WorkspaceStore(root,key)
  apply(a.id,'transition',{...archived,action:'restore'})
  const r = store.load(a.id).records[0]
  assert.equal(r.fields.body,'Second')
  assert.equal(r.history[0].fields.body,'First')
  assert.equal(r.status,'Draft')
  assert.equal(store.load(b.id).records.length,0)
})

test('Unfinished input is scoped, uncommitted, resumable and discarded on explicit save', () => {
  const {org, save, act} = fixture()
  const draft = save('repair',repair)
  const ctx = {now: '2026-12-29T10:00:00Z', id: randomUUID}
  const data = {id:draft.id,version:draft.version,module:'repair',values:{title:'Edit',rate:'10.'}}
  modulesCommand(org,'modules.checkpoint',data,ctx)
  assert.equal(org.drafts['modules.repair'].values.rate,'10.')
  assert.equal(org.records[0].fields.rate,13500)
  assert.throws(() => act(draft,'accept',{reason:'Signed'}), /unfinished/)
  assert.throws(() => save('repair',repair), /unfinished/)
  const saved = save('repair',{...repair,rate:14000},draft)
  assert.equal(org.drafts['modules.repair'],undefined)
  assert.equal(saved.totals.total,41200)
  assert.throws(() => modulesCommand(org,'modules.checkpoint',data,ctx), /changed/)
})

test('Service snapshot reconciles Q-104 v4, its one order and invoice without posting revenue', async t => {
  const {Service} = await import('../desktop/service/service.mjs')
  const root = mkdtempSync(join(tmpdir(), 'runorgs-sales-report-'))
  const app = new Service({root, key:randomBytes(32)})
  t.after(() => {app.close();rmSync(root,{recursive:true,force:true})})
  await app.call('sample.open')
  const original = app.snapshot().org
  const quote = original.quotes.find(q => q.id==='Q-104')
  assert.equal(localReport(original).quotes.total,1100000)
  await app.call('quote.save',{id:quote.id,version:3,body:quote.body,price:200000})
  const selected = {id:quote.id,version:4}
  await app.call('quote.approve',{...selected, reviewedText:true})
  await app.call('business.accept',{...selected,confirmed:true,date:'2025-01-01',evidence:'Sample signed quote'})
  const order = await app.call('business.order',selected)
  const command = {id:order.id,version:order.version,due:'2027-01-15'}
  await app.call('business.invoice',command)
  await app.call('business.invoice',command)
  const report = localReport(app.snapshot().org)
  assert.equal(report.quotes.total,1150000)
  assert.equal(report.invoices.rows.length,1)
  assert.equal(report.invoices.total,200000)
  assert.equal(report.orders.total,200000)
  assert.equal(report.journals.rows.length,0)
  const invoice=report.invoices.rows[0]
  const payment={id:invoice.id,version:invoice.version,confirmed:true,date:'2025-01-02',reference:'Sample deposit',amount:75000}
  const partial=await app.call('business.receipt',payment)
  await app.call('business.receipt',payment)
  assert.equal(localReport(app.snapshot().org).ownerPaid.total,75000)
  assert.equal(localReport(app.snapshot().org).ownerRemaining.total,125000)
  const paid=await app.call('business.receipt',{...payment,version:partial.version,reference:'Sample balance',amount:125000})
  await app.call('business.matchReceipt',{id:paid.id,version:paid.version,receiptId:paid.receipts[1].id,confirmed:true,statement:'Line 42'})
  const final=localReport(app.snapshot().org)
  assert.equal(final.ownerPaid.total,200000)
  assert.equal(final.ownerRemaining.total,0)
  assert.equal(final.ownerPaid.rows[0].reportedMatched,125000)
  assert.equal(final.journals.rows.length,0)
  const estimate = await app.call('modules.save',{module:'repair',fields:repair})
  await app.call('org.create',{name:'Another shop'})
  await assert.rejects(app.call('modules.transition',{...estimate,action:'archive'}),/unavailable/)
  assert.equal(app.snapshot().org.records.length,0)
})

test('Reported allocations exclude voids, reconcile against drafts and omit inconsistent evidence', () => {
  const {org} = fixture()
  const invoice = {kind:'invoice',currency:'USD',status:'Draft',total:200000,reportedPaid:75000,reportedRemaining:125000,
    receipts:[{id:'P1',amount:75000},{id:'P2',amount:125000,voidedAt:'2027-01-05T14:30:00Z'}]}
  org.records.push(invoice)
  assert.equal(localReport(org).ownerPaid.total,75000)
  assert.equal(localReport(org).ownerRemaining.total,125000)
  delete invoice.receipts[1].voidedAt
  assert.equal(localReport(org).ownerPaid.missing,1)
  invoice.reportedPaid=200000
  invoice.reportedRemaining=0
  assert.equal(localReport(org).ownerPaid.total,200000)
  assert.equal(localReport(org).ownerRemaining.total,0)
  assert.equal(localReport(org).journals.rows.length,0)
})

test('Expense accounts, reviewed journal CSV, earlier lock and unlock, saved reports remain local',()=>{
  const {apply,save,act,org}=fixture()
  const account=apply('account',{action:'add',title:'Parts cost',group:'Expense'})
  assert.throws(()=>apply('account',{action:'add',title:'Parts  cost',group:'Liability'}),/already/)
  const f={title:'Supplier bill',date:'2026-06-05',entryType:'Expense',payee:'Bay',source:'RC-71',debit:'Parts cost',credit:'Cash',debitAmount:7200,creditAmount:7200}
  assert.throws(()=>save('accounting',{...f,payee:''}),/payee/)
  assert.throws(()=>save('accounting',{...f,creditAmount:1}),/expense/)
  const expense=save('accounting',f)
  const disable={title:account.title,version:1,action:'disable'}
  assert.throws(()=>apply('account',disable),/Move/)
  assert.throws(()=>journalRows(org),/no reviewed/)
  const reviewed=act(expense,'review')
  const lock={action:'lock',through:'2026-06-30',reason:'Owner checked',confirmed:true,version:0}
  assert.throws(()=>apply('cutoff',lock),/unmatched/)
  const matched=act(reviewed,'match',{reason:'Line 11'})
  const localLock=apply('cutoff',lock)
  assert.throws(()=>act(matched,'unmatch',{reason:'Changed'}),/unavailable/)
  assert.throws(()=>save('accounting',{...f,source:'RC-72'}),/locked/)
  const rows=journalRows(org,'2026-06-01','2026-06-30')
  assert.equal(rows.length,3)
  assert.deepEqual(rows[1].slice(-3),['Parts cost','72.00','0.00'])
  assert.deepEqual(rows[2].slice(-3),['Cash','0.00','72.00'])
  assert.throws(()=>journalRows(org,'2026-06-10'),/no reviewed/)
  assert.equal(accountBalances(org).find(x=>x.title==='Cash').credits,7200)
  apply('account',disable)
  assert.equal(chart(org).filter(x=>x.title===account.title && x.status==='Active').length,0)
  assert.equal(journalRows(org).length,3)
  assert.throws(()=>apply('cutoff',{...lock,action:'unlock'}),/changed/)
  apply('cutoff',{...lock,action:'unlock',version:localLock.version})
  assert.equal(act(matched,'unmatch',{reason:'Correction'}).status,'Reviewed')
  const payload={action:'save',title:'Debits',metric:'journals',from:'2026-01-01'}
  const report=apply('report',payload)
  assert.throws(()=>apply('report',payload),/name/)
  assert.throws(()=>apply('report',{...payload,metric:'confirmed payment'}),/supported/)
  apply('report',{id:report.id,version:report.version,action:'remove'})
  assert.equal(localReport(org).journals.total,7200)
})

test('Inventory separates local purchase plans, open orders, reservations and physical corrections',()=>{
  const {act,save,org}=fixture()
  const order={id:'O1',title:'Work O1',kind:'order',status:'Confirmed',version:1}
  org.records.push(order)
  let part=act(save('stock',item),'review')
  part=act(part,'purchase',move(2,'Shortage'))
  assert.equal(part.requests[0].total,22000)
  assert.throws(()=>act(part,'purchase',move(2,'Again')),/existing/)
  const line={lineId:part.requests[0].id,confirmed:true}
  assert.throws(()=>act(part,'draftOrder',line),/unavailable/)
  part=act(act(part,'approvePlan',line),'draftOrder',line)
  assert.equal(part.planned,0)
  assert.equal(part.requests[0].status,'Order draft')
  part=act(part,'closeRequest',{...line,reason:'Bought externally'})
  part=act(part,'plan',move(2,'Order 03'))
  part=act(part,'receive',move(1,'Delivery 03b'))
  part=act(part,'allocate',{orderId:order.id,orderVersion:1,quantity:2})
  assert.equal(stockFree(part),0)
  const recount={reason:'Shelf check',confirmed:true,count:1}
  assert.throws(()=>act(part,'recount',recount),/reserved/)
  part=act(part,'releaseOrder',{orderId:order.id})
  part=act(part,'recount',recount)
  assert.equal(part.reserved,0)
  assert.equal(stockFree(part),1)
  assert.equal(part.planned,1)
})

test('Deposits survive amendment, only one linked invoice is prepared and owner-reported settlement reconciles',async t=>{
  const {Service}=await import('../desktop/service/service.mjs')
  const root=mkdtempSync(join(tmpdir(),'runorgs-repairs-'))
  const app=new Service({root,key:randomBytes(32)})
  t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
  const org=()=>app.snapshot().org
  const save=(module,fields,ref={})=>app.call('modules.save',{...ref,module,fields})
  const act=(ref,action,data={})=>app.call('modules.transition',{id:ref.id,version:ref.version,action,...data})
  await app.call('sample.open')
  let order=await act(await save('repair',repair),'accept',{reason:'Signed 402'})
  order=await act(order,'open')
  const deposit={amount:10000,confirmed:true,date:'2025-09-19',reason:'Cash RC-9'}
  order=await act(order,'deposit',deposit)
  await assert.rejects(act(order,'deposit',deposit),/already/)
  order=await act(order,'amend',{reason:'Scope'})
  await assert.rejects(save('repair',{...repair,customer:'Other'},order),/existing deposit/)
  await assert.rejects(save('repair',{...repair,rate:100,cost:0},order),/below/)
  order=await save('repair',{...repair,complaint:'No crank, new cables'},order)
  order=await act(await act(order,'accept',{reason:'New signature 402'}),'open')
  const part=await act(await save('stock',item),'review')
  order=await act(order,'reserve',stock(part))
  const active=org().records.find(x=>x.id===part.id)
  order=await act(order,'complete',{...stock(active),reason:'SR1'})
  const payload={due:'2027-02-01',confirmed:true}
  const updated=await act(order,'billRepair',payload)
  await assert.rejects(act(order,'billRepair',payload),/changed/)
  await assert.rejects(act(updated,'billRepair',payload),/unavailable/)
  const invoice=org().records.find(x=>x.repairId===order.id)
  assert.equal(invoice.total,40200)
  assert.equal(invoice.reportedRemaining,30200)
  assert.equal(invoice.receipts.length,1)
  const r=org().records.find(x=>x.id===order.id)
  assert.equal(depositRows(org(),r)[0].amount,10000)
  assert.equal(repairHistory(org(),r)[0].serviceReport,'SR1')
  await app.call('business.receipt',{id:invoice.id,version:invoice.version,confirmed:true,reference:'Cash RC-10',amount:30200,date:'2025-09-20'})
  assert.equal(localReport(org()).ownerRemaining.total,0)
  assert.equal(localReport(org()).journals.total,0)
})

test('Occurrence changes keep the other local times, check overlap, validate guests and cancel a single hold',()=>{
  const {act,save}=fixture()
  const f={title:'Review',date:'2027-03-02',time:'10:00',weeks:3,guests:'owner@example.invalid'}
  assert.throws(()=>save('calendar',{...f,guests:'typo'}),/addresses/)
  let hold=act(save('calendar',f),'review')
  const original=hold.times
  act(save('calendar',{...f,title:'Other',time:'11:00'}),'review')
  const move={confirmed:true,start:original[0].start,date:f.date,time:'11:00',minutes:30}
  assert.throws(()=>act(hold,'moveTime',move),/conflicts/)
  hold=act(hold,'moveTime',{...move,time:'09:00'})
  assert.deepEqual(hold.times.slice(1),original.slice(1))
  hold=act(hold,'cancelTime',{confirmed:true,start:original[1].start,reason:'Outside office'})
  assert.equal(hold.times.length,2)
  assert.throws(()=>act(hold,'guests',{guests:'owner@example.invalid, OWNER@example.invalid'}),/duplicate/)
  hold=act(hold,'guests',{guests:'office@example.invalid'})
  assert.equal(hold.fields.guests,'office@example.invalid')
  assert.throws(()=>act(hold,'invite'),/unavailable/)
})

test('Management changes reject cycles, pending leave overlaps and orphaned responsibilities',()=>{
  const {act,save,record}=fixture()
  const f={role:'Designer',owner:'Staff',date:'2027-01-01',tasks:'Check training'}
  let a=save('hr',{...f,title:'REF-A'})
  let b=save('hr',{...f,title:'REF-B'})
  a=act(a,'assignManager',{managerId:b.id,managerVersion:b.version})
  assert.throws(()=>act(b,'assignManager',{managerId:a.id,managerVersion:a.version}),/cycle/)
  assert.throws(()=>act(b,'archive'),/unavailable/)
  a=act(a,'duties',{reason:'Closeout'})
  const days={from:'2027-01-01',through:'2027-01-04',reason:'Ref'}
  a=act(a,'leave',days)
  assert.throws(()=>act(a,'leave',days),/overlap/)
  a=act(a,'decideLeave',{lineId:a.requests[0].id,reason:'Ref 2',decision:'Declined',confirmed:true})
  a=act(a,'transferDuties',{targetId:b.id,targetVersion:b.version,reason:'Handover'})
  assert.deepEqual(record(b).duties,['Closeout'])
  assert.equal(act(a,'archive').status,'Archived')
})

test('A payroll correction retains the previous counts and reopens review without processing money',()=>{
  const {act,save}=fixture()
  const f={title:'P-02',date:'2027-01-01',through:'2027-01-14',expected:3,checked:3,source:'Sheet 2'}
  const reviewed=act(save('payroll',f),'review')
  const locked=act(reviewed,'lockInputs',{reason:'Local check',confirmed:true})
  assert.throws(()=>save('payroll',f,locked),/cannot/)
  const corrected=act(locked,'correctInputs',{reason:'Sheet changed',confirmed:true})
  assert.equal(corrected.fields.checked,0)
  assert.equal(corrected.history.at(-2).fields.checked,3)
  assert.throws(()=>act(corrected,'review'),/Check all/)
})

test('Audience proof expires, follows current suppression and only supports local targets',()=>{
  const {act,save,org}=fixture()
  org.leads=[{id:'L1',version:3,company:'Coast',contact:'first@example.invalid'},{id:'L2',version:1,suppressed:true}]
  const campaign=save('marketing',{title:'Fall',brief:'Draft',content:'News',audience:'Contacts',source:'Log',total:2,cap:1000})
  const audience=act(campaign,'audience',{rows:[{id:'L1',version:3,proof:'Ref',expires:'2027-02-15'},{id:'L2',version:1}]})
  assert.equal(audience.fields.suppressed,1)
  const reviewed=act(audience,'review')
  const target={account:'Studio',date:'2027-02-12',time:'09:00'}
  assert.throws(()=>act(reviewed,'schedule',{...target,date:'2027-02-16'}),/consent/)
  const plan=act(reviewed,'schedule',target)
  assert.equal(plan.schedule.count,1)
  assert.equal(localReport(org).campaigns.total,1000)
  org.leads[0].suppressed=true
  assert.equal(audienceRows(org,plan).filter(x=>!x.exclusion).length,0)
  const cancelled=act(plan,'unschedule')
  assert.throws(()=>act(cancelled,'schedule',target),/audience/)
  assert.throws(()=>act(cancelled,'publish'),/unavailable/)
})

test('Employee draft runs through Service and Runner with synthetic model, without sending CRM details or applying a stale reply',async t=>{
  const {Service}=await import('../desktop/service/service.mjs')
  const root=mkdtempSync(join(tmpdir(),'runorgs-delegate-'))
  const calls=[]
  const app=new Service({root,key:randomBytes(32),model:{probe:async()=>({ok:true})},journal:()=>null,
    worker:async args=>{calls.push(args);return [{body:'Local copy for review.'}]}})
  t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
  const org=()=>app.snapshot().org
  await app.call('org.create',{name:'Synthetic local business'})
  await app.call('model.probe',{model:'offline-test'})
  const e=org().employees[0]
  const act=(r,action,data={})=>app.call('modules.transition',{id:r.id,version:r.version,action,...data})
  for(const kind of ['marketing','support']) {
    const fields=kind==='marketing'?{title:'Spring',brief:'Write a short note.',source:'Evidence 44',audience:'Owners',total:2,cap:0}:
      {title:'Question',source:'Thread 11',customer:'Customer A',owner:'Owner',message:'What time?'}
    const ref=await app.call('modules.save',{module:kind,fields})
    const record=()=>org().records.find(x=>x.id===ref.id)
    const consent={employeeId:e.id,employeeVersion:e.version,preview:assignmentText(record()),confirmed:true}
    await assert.rejects(act(ref,'delegate',{...consent,confirmed:false}),/confirm/)
    const result=await act(ref,'delegate',consent)
    await new Promise(resolve=>setImmediate(resolve))
    const job=org().jobs.find(j=>j.id===record().suggestion.jobId)
    assert.equal(job.status,'completed')
    assert.deepEqual(job.leadIds,[])
    assert(!job.instruction.includes(fields.source))
    if(kind==='marketing') {
      await act(result,'applySuggestion',{confirmed:true})
      assert.equal(record().fields.content,'Local copy for review.')
    }else{
      const revised=await app.call('modules.save',{module:kind,...result,fields:{...fields,message:'Revised message'}})
      await assert.rejects(act(revised,'applySuggestion',{confirmed:true}),/source changed/)
    }
  }
  assert.equal(calls.length,2)
})

test('Daily reports retain one snapshot per active UTC day and never run for a restored company',async()=>{
  const {hasReportDue,runReportDue}=await import('../desktop/service/modules.mjs')
  const {apply,org}=fixture()
  const report=apply('report',{action:'save',title:'Daily totals',metric:'invoices'})
  const setup={action:'schedule',id:report.id,version:report.version,time:'10:05'}
  const ctx={now:'2026-12-29T10:00:00Z',event:()=>{}}
  apply('report',setup)
  assert.equal(hasReportDue(org,ctx.now),false)
  ctx.now='2026-12-29T10:05:00Z'
  assert.equal(hasReportDue(org,ctx.now),true)
  assert.equal(runReportDue({...org,id:randomUUID()},ctx),0)
  assert.equal(runReportDue({...org,paused:true},ctx),0)
  assert.equal(runReportDue({...org,sample:true},ctx),0)
  assert.equal(runReportDue(org,ctx),1)
  assert.equal(runReportDue(org,ctx),0)
  assert.equal(report.snapshots[0].total,null)
  ctx.now='2027-01-02T10:10:00Z'
  org.records.push({id:'U1',kind:'invoice',createdAt:ctx.now,total:100,currency:'USD',status:'Draft'})
  assert.equal(runReportDue(org,ctx),1)
  assert.equal(report.snapshots.length,2)
  assert.equal(report.snapshots[0].total,100)
  apply('report',{id:report.id,action:'stop',version:report.version})
  assert.equal(hasReportDue(org,'2027-01-03T13:00:00Z'),false)
})

test('Runner checks daily local report on startup, skips duplicates and never creates an employee job',async t=>{
  const {Service}=await import('../desktop/service/service.mjs')
  const root=mkdtempSync(join(tmpdir(),'runorgs-reports-'))
  const key=randomBytes(32)
  let app=new Service({root,key})
  t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
  const {id}=await app.call('org.create',{name:'Synthetic local reports'})
  const ref=await app.call('modules.report',{action:'save',title:'Drafts',metric:'invoices'})
  app.store.update(id,(org,ctx)=>modulesCommand(org,'modules.report',
    {...ref,action:'schedule',time:'00:00'}, {...ctx,now:'2020-01-01T14:00:00Z'}))
  app.close()
  app=new Service({root,key})
  app.runner.tick()
  const org=app.snapshot().org
  assert.equal(org.records.find(r=>r.id===ref.id).snapshots.length,1)
  assert.equal(org.jobs.length,0)
})

test('A confirmed support identity is rechecked for changes and recipient access before delegation',()=>{
  const {org,act,save}=fixture()
  org.leads=[{id:'lead',company:'Example',version:1,contact:'owner@example.invalid'}]
  org.employees=[{id:'member',version:1,access:{leadIds:[]}}]
  let r=save('support',{title:'Question',source:'Thread',owner:'Team',customer:'Check',message:'When?',reply:'Today.'})
  r=act(r,'identity',{reason:'Owner verified',leadId:'lead',leadVersion:1,confirmed:true})
  const payload={id:r.id,version:r.version,action:'delegate',employeeId:'member',employeeVersion:1,confirmed:true,preview:assignmentText(r)}
  assert.throws(()=>modulesCommand(org,'modules.transition',payload,{createJob:()=>assert.fail('Unexpected delegation')}),/employee access/)
  org.leads[0].version++
  assert.throws(()=>act(r,'review'),/Confirm identity/)
})
