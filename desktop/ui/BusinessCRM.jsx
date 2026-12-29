import React, {useContext,useLayoutEffect,useRef,useState} from 'react'
import {Action,BusinessContext,date,money} from './BusinessActions'

const fold=value=>String(value || '').normalize('NFKC').trim().toLowerCase()
const domain=r=>fold(r.contact).split('@')[1]
const kinds={order:'orders',invoice:'invoices',deal:'pipeline',project:'projects'}
const shown=r=>[r.company,r.contact || r.externalId].filter(Boolean).join(' · ')
function ranked(rows,lead) {
  return rows.filter(r=>r.id!==lead.id&&!r.archived).map(r=>{
    const sameName=fold(lead.company)===fold(r.company)
    const sameEmail=lead.contact && fold(lead.contact)===fold(r.contact)
    const sameDomain=domain(lead) && domain(lead)===domain(r)
    return {r,reason:[sameName&&'name',sameEmail&&'email',sameDomain&&'domain'].filter(Boolean).join(' and '),
      score:(sameName?4:0)+(sameEmail?3:0)+(sameDomain?1:0)}
  }).filter(c=>c.score).sort((a,b)=>b.score-a.score)
}

function Customer({lead,open}) {
  const {org,go}=useContext(BusinessContext)
  const customers=org.records.filter(r=>r.kind==='customer')
  const customer=customers.find(r=>r.id===lead.customerId)
  const matches=ranked(org.leads,lead)
  const candidates=ranked(customers,lead)
  const deal=org.records.find(r=>r.kind==='deal'&&r.leadId===lead.id&&r.status!=='Lost')
  const action={record:lead,command:'context'}
  return <details><summary>{customer ? 'Customer · '+customer.company : 'Match company'}</summary>
    <div className="stack">
      <p>Compare the name and email before linking. A shared domain can belong to unrelated customers.</p>
      {matches.length>0 && <div><strong>Similar leads</strong>{matches.slice(0,10).map(({r,reason})=>
        <button className="biz-open" key={r.id} onClick={()=>go('leads',r.id)}><span>{shown(r)}</span><small>Same {reason}</small></button>)}</div>}
      {!customer && <>
        {candidates.map(({r,reason})=><div key={r.id} className="notice">
          <strong>Customer · Same {reason}</strong>
          <p>{shown(r)}</p>
          <Action {...action} label="Compare match" confirm="Link existing" action="linkCustomer" extra={{customerId:r.id,customerVersion:r.version}}>
            <p>Lead · {shown(lead)}</p>
            <p>Customer · {shown(r)} · v{r.version}</p>
            <label><input type="checkbox" required/> I verified both records refer to the same customer.</label>
            <small>Links their local history. Neither record is merged or sent.</small>
          </Action>
        </div>)}
        {!candidates.length && <small>No local customer matches this lead.</small>}
        {!candidates.some(({score})=>score>=3) && <div><Action {...action} label="Create customer" action="createCustomer">
          <p>{shown(lead)}</p><p>Create a local customer and link this lead. No external directory will change.</p>
        </Action></div>}
      </>}
      {customer && <p>{shown(customer)} · Local customer</p>}
      <div>{deal ? <button onClick={()=>go('modules','pipeline',{recordId:deal.id})}>Open opportunity</button> :
        <button onClick={()=>open('deal',{leadId:lead.id,company:lead.company,value:lead.price})}>Qualify lead</button>}</div>
    </div>
  </details>
}

function Evidence({lead}) {
  const {org,go}=useContext(BusinessContext)
  const files=org.files?.filter(f=>!f.archived) || []
  const [id,set]=useState('')
  const [line,choose]=useState('1')
  const file=files.find(f=>f.id===id)
  const lines=file?.text.split(/\r\n?|\n/) || []
  const link=lead.sourceLink
  const current=link && files.find(f=>f.id===link.id && f.version===link.version)
  const action={record:lead,command:'context'}
  return <details><summary>{link?'Private source · '+(current?'Line '+link.line:'Review needed'):'Attach source'}</summary>
    <div className="stack">
      {link && <div className="notice">
        {current?<><strong>{current.name} · v{current.version} · Line {link.line}</strong>
          <p>{current.text.split(/\r\n?|\n/)[link.line-1]}</p></>:<p>This source changed or is unavailable. Select a current revision.</p>}
        <Action {...action} action="detach" label="Remove link" danger><p>Remove the reference only. The original file stays in Files.</p></Action>
      </div>}
      <small>Only you can see this link. It does not replace the lead’s cost source or grant employee access.</small>
      {files.length ? <>
        <label className="field">File<select value={id} onChange={e=>{set(e.target.value);choose('1')}}>
          <option value="">Choose a private file</option>{files.map(f=><option key={f.id} value={f.id}>{f.name} · v{f.version}</option>)}
        </select></label>
        {file && <>
          <label className="field">Line number<input type="number" min={1} max={lines.length} value={line} onChange={e=>choose(e.target.value)}/></label>
          {lines[line-1]?.trim() ? <div>
            <p className="notice">{lines[line-1]}</p>
            <Action {...action} action="attach" label={link?'Replace source':'Link source'} extra={{fileId:file.id,fileVersion:file.version,line:Number(line)}}>
              <p>{file.name} · v{file.version} · Line {line}</p><p>{lines[line-1]}</p>
            </Action>
          </div>:<small>Choose a nonempty line between 1 and {lines.length}.</small>}
        </>}
      </>:<div><button onClick={()=>go('files')}>Add a file</button></div>}
    </div>
  </details>
}

function AskLead({lead,quotes,records}) {
  const [topic,select]=useState('')
  const invoices=records.filter(r=>r.kind==='invoice' && r.status==='Draft' && r.leadId===lead.id)
  const count=quotes.filter(q=>q.approved).length
  const prompts={
    'What still needs approval?':quotes.length?(quotes.length-count)+' of '+quotes.length+' local proposals need review. No customer deliveries.':'No local proposals yet.',
    'What is the proposed price?':money(lead.price)+' · Cost '+money(lead.cost)+' · '+(lead.source || 'Missing cost source'),
    'What is the draft balance?':invoices.length?money(invoices.reduce((sum,i)=>sum+(i.reportedRemaining??i.total),0))+' after owner-reported payments. No ledger or bank verification.':'No active invoice drafts.',
    'When is the draft due?':date(lead.due)
  }
  return <>
    <label className="field">Question about {lead.company}<select value={topic} onChange={e=>select(e.target.value)}>
      <option value="">Choose a question</option>{Object.keys(prompts).map(q=><option key={q}>{q}</option>)}
    </select></label>
    {topic && <p role="status">{prompts[topic]}</p>}
    <small>Read from this lead’s current records. No employee or model receives a request.</small>
  </>
}

export function LeadContext({lead,sub,open}) {
  const {org,go}=useContext(BusinessContext)
  const panel=useRef()
  const [copied,set]=useState('')
  const url='runorgs://'+org.id+'/leads/'+lead.id
  async function copy() {
    try {await navigator.clipboard.writeText(url);set('Link copied. Paste into Search in this company.')}
    catch {set('Copy this link manually. Paste it into Search in this company.')}
  }
  useLayoutEffect(()=>{
    const node=panel.current.querySelector('[data-sub="'+sub+'"]')
    if (!node) return
    node.open=true
    node.querySelector('summary').focus()
    if (sub==='copy') copy()
  },[sub,lead.id])
  const family=org.leads.filter(l=>l.id===lead.id||lead.customerId && lead.customerId===l.customerId)
  const ids=new Set(family.flatMap(l=>[l.id,...(l.mergedIds || [])]))
  const quotes=org.quotes.filter(q=>ids.has(q.leadId))
  const records=org.records.filter(r=>ids.has(r.leadId))
  const assigned=new Set(records.flatMap(r=>r.assignments || []))
  const jobs=org.jobs.filter(j=>assigned.has(j.id)||j.leadIds?.some(id=>ids.has(id)))
  const allIds=new Set([...ids,...quotes.map(q=>q.id),...records.map(r=>r.id),...jobs.map(j=>j.id),lead.customerId].filter(Boolean))
  const events=org.events.filter(e=>allIds.has(e.objectId)).sort((a,b)=>b.at.localeCompare(a.at))
  const excluded=lead.archived?[]:[
    org.drafts?.['business.lead.'+lead.id] && 'Unfinished edits',
    quotes.some(q=>q.leadId===lead.id) && 'Linked proposals',
    records.some(r=>r.leadId===lead.id&&r.kind==='deal'&&!['Lost','Won'].includes(r.status)) && 'Open opportunity',
    jobs.some(j=>j.leadIds?.includes(lead.id)&&['queued','running','stopping'].includes(j.status)) && 'Active work'
  ].filter(Boolean)
  return <section className="biz-context" ref={panel}>
    {!lead.archived && <Customer lead={lead} open={open}/>}
    {!lead.archived && !org.sample && <Evidence lead={lead}/>}
    <details data-sub="related"><summary>Related records</summary><div className="stack">
      {family.filter(l=>l.id!==lead.id).map(l=><button key={l.id} onClick={()=>go('leads',l.id)}>{shown(l)}</button>)}
      {quotes.map(q=><button key={q.id} onClick={()=>go('quote',q.id)}>{q.id} · {q.company}</button>)}
      {records.filter(r=>kinds[r.kind]).map(r=><button key={r.id} onClick={()=>go('modules',kinds[r.kind],{recordId:r.id})}>{r.title} · {r.status}</button>)}
      {jobs.map(j=><button key={j.id} onClick={()=>go('task',j.id)}>{j.title} · {j.status}</button>)}
      {!quotes.length&&!records.length&&!jobs.length&&family.length===1&&<small>No related records.</small>}
    </div></details>
    <details data-sub="activity"><summary>Activity · {events.length} changes</summary>
      <p>Lead {lead.externalId || lead.id} · v{lead.version}</p>
      {lead.mergedIds?.length>0 && <small>Earlier lead references · {lead.mergedIds.join(', ')}</small>}
      {events.map(e=><div className="biz-event" key={e.id}><small>{new Date(e.at).toLocaleString()} · {e.actor}</small>{e.message}</div>)}
    </details>
    <details data-sub="ask"><summary>Ask about this</summary>
      <AskLead lead={lead} quotes={quotes.filter(q=>q.leadId===lead.id)} records={records}/>
    </details>
    <details data-sub="copy"><summary>Copy link</summary>
      <div className="row"><input readOnly value={url} aria-label="Company link" onFocus={e=>e.target.select()}/>
        <button onClick={copy}>Copy link</button><small role="status">{copied||'Only opens in this company. No access granted.'}</small>
      </div>
    </details>
    <details data-sub={lead.archived?'restore':'archive'}><summary>{lead.archived?'Restore lead':'Archive lead'}</summary>
      {excluded.length ? <p>Keep this lead active · {excluded.join(', ')}.</p> :
        <Action command="context" record={lead} action={lead.archived?'restore':'archive'} label={lead.archived?'Restore':'Archive'} danger={!lead.archived}>
          <p>{lead.archived?'Return this lead to the active list.':'Move this lead out of active lists. Find it under Archived to restore it.'}</p>
          <small>History and marketing suppression stay in place.</small>
        </Action>}
    </details>
  </section>
}
