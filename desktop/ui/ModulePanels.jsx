import React, {useState} from 'react'
import {
  accountGroups, accountBalances, assignmentText, audienceRows, chart, cutoff, depositRows,
  guestList, identityLead, journals, repairBalance, repairHistory
} from '../service/moduleTools.mjs'

const fmt = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const usd = amount=>fmt.format(amount/100)
const dt = () => new Date().toISOString().slice(0,10)
const person = (org,id) => org.records.find(x=>x.id===id && x.kind==='hr' && x.status!=='Archived')
const visible = (org,kind) => org.records.filter(r=>r.kind===kind && r.status!=='Archived')
const skills = org => org.employees.filter(x=>!x.archived && !x.paused && !x.awayUntil && !x.modelBlocked && x.access?.draft)
const when = (r,t) => new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:r.fields.zone}).format(new Date(t))
const amount = input=>Math.round(Number(input)*100)

function Select({label, name, rows, empty='Select…', optional=false}) {
  return <label className="field">{label}
    <select name={name} required={!optional} defaultValue="">
      <option value="">{empty}</option>
      {rows.map(([id,title])=><option value={id} key={id}>{title}</option>)}
    </select>
  </label>
}
function Confirm({children}) {
  return <label className="mod-ack"><input type="checkbox" required name="confirmed"/><span>{children}</span></label>
}

function Audience({org,r}) {
  const [search,setSearch]=useState('')
  const [picks,setPicks]=useState(()=>Object.fromEntries((r.audience||[]).map(a=>[a.id,a])))
  const leads=org.leads.filter(l=>!l.archived)
  const selected=leads.filter(l=>picks[l.id])
  const rows=audienceRows(org,{audience:selected.map(l=>({...picks[l.id],id:l.id}))})
  const shown=leads.filter(l=>(l.company+' '+l.contact).toLowerCase().includes(search.trim().toLowerCase()))
  function update(id,key,value) {
    const lead=leads.find(l=>l.id===id)
    setPicks(prev=>({...prev,[id]:{...prev[id],version:lead.version,contact:lead.contact,[key]:value}}))
  }
  return <>
    <p>Document consent for this channel. A suppressed contact stays excluded. Confirm any changed addresses against current evidence.</p>
    <label className="field">Find contacts<input value={search} type="search" onChange={e=>setSearch(e.target.value)}/></label>
    <div className="mod-picker stack">
      {shown.slice(0,50).map(l=><div key={l.id}>
        <label className="mod-ack"><input type="checkbox" checked={!!picks[l.id]} onChange={e=>{
          setPicks({...picks,[l.id]:e.target.checked?{proof:'',expires:'',version:l.version,contact:l.contact}:null})
        }}/>{l.company} · {l.suppressed?'Suppressed':l.contact || 'No address'}</label>
        {picks[l.id] && !l.suppressed && <div className="mod-fields">
          <label className="field">Consent reference<input value={picks[l.id].proof} maxLength={140} onChange={e=>update(l.id,'proof',e.target.value)}/></label>
          <label className="field">Valid through<input type="date" value={picks[l.id].expires} onChange={e=>update(l.id,'expires',e.target.value)}/></label>
        </div>}
      </div>)}
      {!shown.length && <p>No contacts match. Add contacts in Leads.</p>}
      {shown.length>50 && <p>Showing the first 50 matches. Refine your search to find another contact.</p>}
    </div>
    <strong>{rows.length} selected · {rows.filter(x=>!x.exclusion).length} eligible by supplied evidence</strong>
    <p>Save this selection to replace the manual counts. Review the draft again before planning.</p>
    <input type="hidden" name="audience" value={JSON.stringify(selected.map(l=>({...picks[l.id],id:l.id})))}/>
  </>
}
function StockDecision({r,action}) {
  const [quantity,setQuantity]=useState('1')
  if(action==='purchase') return <>
    <label className="field">Units<input type="number" name="units" min="1" max="99999" required value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
    <strong>{r.fields.supplier} · {usd(r.fields.cost)} each · {usd(r.fields.cost*Number(quantity))} total</strong>
    <p>A request is a local plan. Only record incoming units after confirming an order separately.</p>
  </>
  const request=r.requests.find(x=>x.status!=='Closed')
  return <>
    <input type="hidden" name="lineId" value={request.id}/>
    <p>{request.supplier} · {request.qty} units · {usd(request.total)}</p>
    <p>{request.reason}</p>
    {action!=='closeRequest' && <Confirm>Save this local {action==='approvePlan'?'review':'order draft'} only. No supplier contact, spending authority or stock change.</Confirm>}
  </>
}

export function extraData(action,form,org,r) {
  const fd=new FormData(form)
  const result={confirmed:fd.get('confirmed')==='on'}
  for(const key of ['employeeId','leadId','lineId','orderId','decision','targetId','managerId','from','through','start','date','time','guests','account','due']) {
    if(fd.has(key))result[key]=fd.get(key)
  }
  if(fd.has('count'))result.count=Number(fd.get('count'))
  if(fd.has('amount'))result.amount=amount(fd.get('amount'))
  if(fd.has('minutes'))result.minutes=Number(fd.get('minutes'))
  if(fd.has('units'))result.quantity=Number(fd.get('units'))
  if(fd.has('audience'))result.rows=JSON.parse(fd.get('audience'))
  if(result.leadId) result.leadVersion=org.leads.find(x=>x.id===result.leadId)?.version
  if(result.employeeId) {
    result.employeeVersion=org.employees.find(x=>x.id===result.employeeId)?.version
    result.preview=assignmentText(r)
  }
  if(result.targetId)result.targetVersion=person(org,result.targetId)?.version
  if(result.managerId)result.managerVersion=person(org,result.managerId)?.version
  if(result.orderId)result.orderVersion=org.records.find(x=>x.id===result.orderId)?.version
  return result
}

function GuestEditor({r}) {
  const [value,setValue]=useState(r.fields.guests || '')
  const previous=guestList(r.fields.guests).map(x=>x.toLowerCase())
  let error='', next=[]
  try { next=guestList(value).map(x=>x.toLowerCase()) }
  catch(ex){error=ex.message}
  const added=next.filter(x=>!previous.includes(x))
  const removed=previous.filter(x=>!next.includes(x))
  return <>
    <label className="field">Guest emails · separate with commas<textarea rows="3" maxLength={4000} name="guests" value={value} onChange={e=>setValue(e.target.value)}/></label>
    {error?<p className="mod-error">{error}</p>:<>
      {!!added.length && <p>Added · {added.join(', ')}</p>}
      {!!removed.length && <p>Removed · {removed.join(', ')}</p>}
      <p>{next.length} local guests across {r.times.length} occurrences. No emails or updates sent.</p>
    </>}
  </>
}

export function ActionFields({r,org,action}) {
  const f=r.fields
  switch(action) {
    case 'deposit':
      return <>
        <strong>Remaining before tax · {usd(repairBalance(org,r))}</strong>
        <label className="field">Deposit amount · USD<input name="amount" type="number" min=".01" step=".01" max={repairBalance(org,r)/100} required/></label>
        <label className="field">Received on<input name="date" type="date" required max={dt()}/></label>
        <Confirm>I’m recording funds already received. This will not collect a payment.</Confirm>
      </>
    case 'voidDeposit':
      return <>
        <Select name="lineId" label="Original deposit" rows={depositRows(org,r).map(x=>[x.id,x.reference+' · '+usd(x.amount)])}/>
        <Confirm>Mark the entry void locally. Keep its history. No refund.</Confirm>
      </>
    case 'billRepair':
      return <>
        <p>{f.customer} · {f.title} · Completed under {r.serviceReport}</p>
        <strong>{usd(r.totals.total)} before tax · {usd(repairBalance(org,r))} remaining</strong>
        <label className="field">Draft due date<input name="due" type="date" required/></label>
        <Confirm>Create one draft with these deposits. Future corrections belong in Invoices. Taxes need separate review.</Confirm>
      </>
    case 'purchase': case 'approvePlan': case 'draftOrder': case 'closeRequest':
      return <StockDecision r={r} action={action}/>
    case 'recount':
      return <>
        <label className="field">New physical count<input name="count" type="number" min={r.quarantined+r.reserved} max={99999} required/></label>
        <Confirm>I checked the count against {r.onHand} on hand. Preserve the {r.reserved+r.quarantined} reserved or quarantined units.</Confirm>
      </>
    case 'allocate':
      return <>
        <Select label="Confirmed order" name="orderId" rows={visible(org,'order').filter(x=>x.status==='Confirmed').map(x=>[x.id,x.title])}/>
        <label className="field">Units<input name="units" type="number" min="1" max={r.onHand-r.reserved-r.quarantined} required/></label>
      </>
    case 'releaseOrder':
      return <Select label="Reservation" name="orderId" rows={r.allocations.map(x=>[x.orderId,x.title+' · '+x.qty+' units'])}/>
    case 'guests': return <GuestEditor r={r}/>
    case 'unhold':
      return <>
        <p>Release {r.times.length} local {r.times.length===1?'hold':'holds'} · {f.zone}</p>
        <p>Guest list stays in the draft. No cancellation notice will be sent.</p>
      </>
    case 'cancelTime': case 'moveTime':
      return <>
        <Select name="start" label={'Occurrence · '+f.zone} rows={r.times.map(t=>[t.start,when(r,t.start)])}/>
        {action==='moveTime' && <div className="mod-fields">
          <label className="field">New date<input type="date" name="date" required/></label>
          <label className="field">Start time<input type="time" name="time" required/></label>
          <label className="field">Minutes<input type="number" name="minutes" required defaultValue={f.minutes} min="5" max="1440"/></label>
        </div>}
        <Confirm>Change just this local occurrence. No guest notifications.</Confirm>
      </>
    case 'identity':
      return <>
        <Select name="leadId" label="Match a current customer" rows={org.leads.filter(l=>!l.archived && l.contact).map(l=>[l.id,l.company+' · '+l.contact])}/>
        <Confirm>I checked this address and the source thread. Replace the customer and reset review.</Confirm>
      </>
    case 'delegate':
      return <>
        <p>Only the text below goes into the assignment. Check it for sensitive information. The configured worker also uses its role and permitted context.</p>
        <div className="mod-letter">{assignmentText(r)}</div>
        {!org.sample ? <>
          <Select name="employeeId" label="AI employee" rows={skills(org).map(e=>[e.id,e.name+' · '+e.role])}/>
          <Confirm>Start this draft through the connected model. Usage limits apply. No message will be sent to customers.</Confirm>
        </> : <p>The example is offline. Open a real company to assign a draft.</p>}
      </>
    case 'applySuggestion':
      return <>
        <div className="mod-letter">{org.jobs.find(x=>x.id===r.suggestion?.jobId)?.result || 'No available draft yet.'}</div>
        <Confirm>Replace the current draft and reset its review.</Confirm>
      </>
    case 'audience': return <Audience org={org} r={r}/>
    case 'schedule':
      return <>
        <strong>{f.channel} · {f.total-f.suppressed-f.unknown} eligible · {usd(f.cap)} cap</strong>
        <div className="mod-letter">{f.content}</div>
        <p>{f.asset?'Asset · '+f.asset:'No asset reference'}</p>
        <label className="field">Publishing account reference<input name="account" required maxLength="140"/></label>
        <div className="mod-fields">
          <label className="field">Target date · UTC<input name="date" type="date" min={dt()} required/></label>
          <label className="field">Time · UTC<input name="time" type="time" required/></label>
        </div>
        <p>A local target date only. No automated delivery, notification or charge.</p>
      </>
    case 'assignManager':
      return <Select name="managerId" label="Local manager" empty="Owner" optional rows={visible(org,'hr').filter(x=>x.id!==r.id).map(x=>[x.id,x.title])}/>
    case 'transferDuties':
      return <>
        <Select name="targetId" label="Transfer to" rows={visible(org,'hr').filter(x=>x.id!==r.id && x.fields.process!=='Offboarding').map(x=>[x.id,x.title])}/>
        <p>Move {r.duties.length} responsibilities. No accounts, files or permissions move.</p>
      </>
    case 'leave':
      return <div className="mod-fields">
        <label className="field">First day<input type="date" name="from" required/></label>
        <label className="field">Through<input type="date" name="through" required/></label>
      </div>
    case 'decideLeave':
      return <>
        <Select name="lineId" label="Time off" rows={r.requests.filter(x=>x.status==='Requested').map(x=>[x.id,x.from+' through '+x.through])}/>
        <Select name="decision" label="Recorded decision" rows={[['Accepted elsewhere','Accepted elsewhere'],['Declined','Declined']]}/>
        <Confirm>I checked the decision outside RunOrgs. No leave balance or payroll input changes.</Confirm>
      </>
    case 'lockInputs':
      return <Confirm>Freeze the current batch, dates and checked counts locally. No payroll run will start.</Confirm>
    case 'correctInputs':
      return <Confirm>Keep the original snapshot and reset checked entries to zero for review.</Confirm>
    default:return null
  }
}

export function RecordContext({r,org,go}) {
  switch (r.kind) {
    case 'accounting':
      return r.fields.date<=cutoff(org) ? <p className="notice">Locked through {cutoff(org)}. Return to all records to review the local lock.</p> : null
    case 'repair': {
      const invoice=org.records.find(i=>i.kind==='invoice' && i.id===r.invoiceId)
      const deposits=depositRows(org,r)
      const records=repairHistory(org,r)
      return <>
        {r.serviceReport && <p>Service report · {r.serviceReport}</p>}
        {!!deposits.length && <div className="mod-details">
          {deposits.map(d=><p key={d.id}>{d.date} · {d.reference} · {usd(d.amount)} deposit</p>)}
          {!invoice && <strong>After deposits · {usd(repairBalance(org,r))} before tax</strong>}
        </div>}
        {invoice && <div className="mod-review stack">
          <strong>{usd(invoice.reportedRemaining)} remaining · {usd(invoice.reportedPaid)} reported</strong>
          <p>Local invoice draft. No tax included. Review or correct payments in Invoices.</p>
          <button onClick={()=>go('modules','invoices',{recordId:invoice.id})}>Open invoice draft</button>
        </div>}
        {records.length>1 && <details className="mod-history"><summary>Vehicle history · {records.length} estimates</summary>
          <p>Same customer and vehicle reference</p>
          {records.map(row=><div key={row.id}>
            <strong>{row.createdAt.slice(0,10)} · {row.status} · {usd(row.totals.total)}</strong>
            <p>{row.fields.complaint} · {row.serviceReport||'No service report'}</p>
            {row.id!==r.id && <button onClick={()=>go('modules','repair',{recordId:row.id})}>View estimate</button>}
          </div>)}
        </details>}
      </>
    }
    case 'stock':
      return <>
        {r.requests?.filter(x=>x.status!=='Closed').map(x=><div className="mod-review" key={x.id}>
          <strong>{x.status} · {x.qty} units · {usd(x.total)}</strong>
          <p>{x.supplier} · {x.reason}</p>
          {x.orderId && <p>{x.orderId} · Nothing sent. Use Plan receipt for an actual order.</p>}
        </div>)}
        {r.allocations?.map(x=><p key={x.orderId}>{x.qty} reserved · {x.title}</p>)}
      </>
    case 'calendar':
      return <>
        {r.fields.guests && <details className="mod-history">
          <summary>Review invitations · {guestList(r.fields.guests).length} guests</summary>
          <p>Preview only · No calendar connected</p>
          <div><strong>{r.fields.calendar} · {r.title}</strong>
            <p>To · {guestList(r.fields.guests).join(', ')}</p>
            {r.times.map(t=><p key={t.start}>{when(r,t.start)} – {when(r,t.end)} · {r.fields.zone}</p>)}
          </div>
        </details>}
        {r.exceptions && <p className="notice">Occurrences differ from the original series below. Saving a new series replaces these changes.</p>}
        {r.times.length>3 && <details className="mod-history"><summary>All {r.times.length} times · {r.fields.zone}</summary>
          {r.times.map(t=><div key={t.start}>{when(r,t.start)} – {when(r,t.end)}</div>)}
        </details>}
      </>
    case 'hr': {
      const reports=visible(org,'hr').filter(x=>x.managerId===r.id)
      return <>
        <p>Manager · {person(org,r.managerId)?.title || 'Owner'}</p>
        {!!reports.length && <p>Direct reports · {reports.map(x=>x.title).join(', ')}</p>}
        {!!r.duties?.length && <div><strong>Responsibilities</strong>{r.duties.map(item=><p key={item}>{item}</p>)}</div>}
        {!!r.requests?.length && <div><strong>Time off</strong>{r.requests.map(x=><p key={x.id}>{x.from} – {x.through} · {x.status} · {x.reference}</p>)}</div>}
        {(reports.length>0 || r.duties?.length>0 || r.requests?.some(x=>x.status==='Requested')) &&
          <p className="notice">Before archiving, transfer responsibilities, change reporting lines and close pending leave requests.</p>}
      </>
    }
    case 'payroll':
      return r.lockedAt ? <p className="notice">Local counts frozen on {r.lockedAt.slice(0,10)}. Corrections keep the prior review in History.</p> : null
    case 'support':
    case 'marketing': {
      const rows=audienceRows(org,r)
      const eligible=rows.filter(x=>!x.exclusion)
      const party=identityLead(org,r)
      const job=r.suggestion && org.jobs.find(j=>j.id===r.suggestion.jobId)
      return <>
        {r.kind==='support' && party && r.fields.reply && <details className="mod-history">
          <summary>Reply preview · {party.contact}</summary>
          <p>Local draft · No mailbox connected</p>
          <div><strong>{r.title} · {r.fields.source}</strong>
            <p>To · {party.contact}</p>
            <div className="mod-letter">{r.fields.reply}</div>
          </div>
        </details>}
        {r.verifiedParty && <p className="notice">{party?'Checked address · '+party.contact:'Contact changed or unavailable. Confirm identity again.'}</p>}
        {r.status==='Escalated' && <p className="notice">Local escalation · {r.escalation}</p>}
        {!!rows.length && <details className="mod-history">
          <summary>Audience today · {eligible.length} eligible · {rows.length-eligible.length} excluded</summary>
          {rows.map(x=><div key={x.id}>
            <strong>{x.name} · {x.exclusion || 'Eligible by your evidence'}</strong>
            {!x.exclusion && <p>{x.contact} · {x.proof} · Through {x.expires}</p>}
          </div>)}
        </details>}
        {r.schedule && <div className="mod-review">
          <strong>{r.schedule.account} · {r.schedule.at.replace('T',' ').slice(0,16)} UTC</strong>
          <p>Plan only · No publication scheduled with a provider.</p>
          {eligible.length!==r.schedule.count && <p role="alert" className="mod-error">Audience changed. Recheck consent before proceeding.</p>}
        </div>}
        {job && <div className="between">
          <span>{r.suggestion.employee} · {r.suggestion.applied?'Draft copied':job.status}</span>
          <button onClick={()=>go('task',job.id)}>Open work</button>
        </div>}
      </>
    }
    default: return null
  }
}

export function AccountingPanel({org,run,notify}) {
  const [start,setStart]=useState('')
  const [end,setEnd]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [title,setTitle]=useState('')
  const lock=org.records.find(x=>x.kind==='journalLock')
  const through=cutoff(org)
  let balances=[],entries=[],invalid=''
  try {
    entries=journals(org,start,end)
    balances=accountBalances(org,start,end)
  } catch(ex){invalid=ex.message}
  const sum=key=>balances.reduce((n,a)=>n+a[key],0)
  async function apply(command,data,message) {
    if(busy) return
    setBusy(true)
    setError('')
    try {
      const result=await run(command,data)
      if(command==='file.csvExport') {
        if(!result.cancelled)notify('Saved '+result.name)
      } else {
        if(data.action==='add')setTitle('')
        notify(message)
      }
    } catch(ex){setError(ex.message)}
    finally{setBusy(false)}
  }
  return <details className="card mod-pane">
    <summary>Accounts &amp; period review · {through?'Locked through '+through:'No lock'}</summary>
    <div className="stack mod-inside">
      <p>Reviewed or matched worksheets by transaction date. These totals are local checks only.</p>
      <div className="row mod-dates">
        <label className="field">From<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label className="field">Through<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>
        {(start||end) && <button onClick={()=>{setStart('');setEnd('')}}>All dates</button>}
        {!!entries.length && <button disabled={busy} onClick={()=>apply('file.csvExport',{kind:'journal',from:start,through:end})}>Export journal CSV…</button>}
      </div>
      {invalid ? <p className="mod-error" role="alert">{invalid}</p> : <>
        <div className="mod-chart">
          <div><strong>Account</strong><strong>Debits</strong><strong>Credits</strong></div>
          {balances.map(a=><div key={a.title}>
            <span>{a.title}<small className="muted">{a.group}{a.status==='Archived'?' · Disabled':''}</small></span>
            <span>{usd(a.debits)}</span><span>{usd(a.credits)}</span>
            <button className="ghost" disabled={busy} onClick={()=>apply('modules.account',{title:a.title,version:a.version,action:a.status==='Active'?'disable':'enable'},'Local chart updated.')}>
              {a.status==='Active'?'Disable':'Enable'}<span className="mod-sr"> {a.title}</span>
            </button>
          </div>)}
          <div><strong>{entries.length} {entries.length===1?'journal':'journals'}</strong><strong>{usd(sum('debits'))}</strong><strong>{usd(sum('credits'))}</strong></div>
        </div>
        <form className="row mod-dates" onSubmit={e=>{
          e.preventDefault()
          apply('modules.account',{action:'add',title,group:e.currentTarget.elements.group.value},'Local account added.')
        }}>
          <label className="field">Account name<input name="title" maxLength="80" required value={title} onChange={e=>setTitle(e.target.value)}/></label>
          <Select label="Group" name="group" rows={accountGroups.map(v=>[v,v])}/>
          <button disabled={busy}>Add account</button>
        </form>
      </>}
      <details className="mod-history">
        <summary>{through?'Review lock through '+through:'Lock local worksheets'}</summary>
        <form key={lock?.version} className="stack mod-inside" onSubmit={e=>{
          e.preventDefault()
          const fd=new FormData(e.currentTarget)
          apply('modules.cutoff',{action:through?'unlock':'lock',through:fd.get('limit')||through,reason:fd.get('reason'),confirmed:fd.has('confirmed'),version:lock?.version||0},through?'Lock released.':'Local period locked.')
        }}>
          {through?<p>{lock.entries.length} matched {lock.entries.length===1?'worksheet':'worksheets'} · {lock.reason}</p>:
            <label className="field">Lock through<input type="date" name="limit" required max={dt()}/></label>}
          <label className="field">Reason<input name="reason" required maxLength="240"/></label>
          <Confirm>{through?'Allow changes to all locked local worksheets.':'Prevent changes and new worksheets through this date. Resolve unmatched entries first.'}</Confirm>
          <div><button disabled={busy}>{through?'Release lock':'Lock period'}</button></div>
          {lock && <p>{lock.updatedAt.slice(0,10)} · Last change · {lock.reason}</p>}
        </form>
      </details>
      {error && <p role="alert" className="mod-error">{error}</p>}
    </div>
  </details>
}
