import React, {useEffect, useRef, useState} from 'react'
import {FileText, Mail, ShieldCheck} from 'lucide-react'
import {formatUSD, proposalTotals} from '../service/quote.mjs'

const outcomes = {
  normal:'Accept and return a receipt',
  lost:'Lose the acknowledgement',
  missing:'No matching receipt',
  rejected:'Reject the message'
}
const labels = {
  review:'Waiting for review', accepted:'Accepted by practice mailbox', failed:'Practice mailbox declined',
  unconfirmed:'Delivery unconfirmed', superseded:'Review replaced', expired:'Review expired',
  declined:'Declined', changes:'Changes requested', revoked:'Access revoked'
}
const time=at=>new Date(at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const target=row=>({id:row.id,version:row.version,digest:row.digest})

export function DeliveryHistory({rows}) {
  const attempts=rows.filter(r=>r.attemptId)
  return <details className="qr-delivery-history">
    <summary>Delivery attempts · {attempts.length} practice · 0 external</summary>
    {rows.length===0&&<p>No delivery requests recorded for this proposal.</p>}
    {rows.map(row=><section key={row.id} className="qr-ledger-entry">
      <h3>{labels[row.state]} · v{row.version}</h3>
      <small>{time(row.createdAt)} · Owner · Practice only</small>
      <p>{row.sender} → {row.recipient}</p>
      <p>{row.subject} · {row.attachment.name} · {formatUSD(row.total)}</p>
      <p>{row.attemptId?'One attempt · '+time(row.attemptedAt):'No attempt'}</p>
      {row.reason&&<p className="qr-copy">{row.reason}</p>}
      <details><summary>Message and references</summary>
        <p className="qr-copy">{row.body}</p>
        <p>Review · {row.id}</p><p>Message SHA-256 · {row.digest}</p>
        {row.attemptId&&<p>Practice reference · {row.attemptId}</p>}
        {row.evidence&&<p>Reference recorded by owner · {time(row.evidence.at)}</p>}
        {row.checkedAt&&<p>Last checked · {time(row.checkedAt)}</p>}
        {row.confirmedAt&&<p>Receipt · {time(row.confirmedAt)}</p>}
      </details>
    </section>)}
  </details>
}

function Envelope({org,q,row,submit,busy,cancel,recipientFirst}) {
  const contact=org.leads.find(l=>l.id===q.leadId)?.contact||''
  const [sender,from]=useState(row?.sender||'quotes@forma.example')
  const [recipient,to]=useState(row?.recipient||(/\.example$/i.test(contact)?contact:''))
  const [subject,title]=useState(row?.subject||q.company+' proposal')
  const [body,message]=useState(row?.body||'Please review the attached proposal.')
  const [scenario,choose]=useState(row?.scenario||'normal')
  const recipientField=useRef(null)
  const form=useRef(null)
  const key=useRef(crypto.randomUUID())
  useEffect(()=>{if(recipientFirst)recipientField.current?.focus();else form.current?.focus()},[])
  return <div className="stack">
    <h3 tabIndex={-1} ref={form}>Prepare a separate practice email</h3>
    <small>Use fictional details only. This exercise never changes the original instruction or sends an email. Unsaved message edits are local to this page.</small>
    <div className="qr-envelope">
      <label className="field">From
        <select value={sender} onChange={e=>from(e.target.value)}>
          <option>quotes@forma.example</option><option>studio@forma.example</option>
        </select>
      </label>
      <label className="field">Recipient
        <input ref={recipientField} value={recipient} placeholder="buyer@bloom.example"
          maxLength={254} onChange={e=>to(e.target.value)}/>
        <small>One address ending in .example</small>
      </label>
    </div>
    <label className="field">Subject
      <input value={subject} maxLength={160} onChange={e=>title(e.target.value)}/>
    </label>
    <label className="field">Message
      <textarea rows={4} value={body} maxLength={16000} onChange={e=>message(e.target.value)}/>
    </label>
    <div className="between">
      <span><FileText size={15}/> {q.id}-v{q.version}.txt · {formatUSD(proposalTotals(q).total)}</span>
      <span className="muted">One attachment · Now</span>
    </div>
    <label className="field">Practice outcome
      <select value={scenario} onChange={e=>choose(e.target.value)}>
        {Object.entries(outcomes).map(([value,text])=><option value={value} key={value}>{text}</option>)}
      </select>
    </label>
    {row?.state==='review'&&<p className="muted">A fresh preview will close the previous review. Cancel keeps it unchanged.</p>}
    <div className="between">
      <button disabled={busy} onClick={cancel}>Cancel</button>
      <button className="primary" disabled={busy} onClick={()=>submit({
        id:q.id,version:q.version,requestKey:key.current,sender,recipient,subject,body,scenario,
        ...(row?.state==='review'?{replaces:target(row)}:{})
      })}>Prepare send review</button>
    </div>
  </div>
}

function Confirmation({row,edit,submit,busy,invalid}) {
  const [reason,setReason]=useState('')
  const [action,setAction]=useState('')
  const [content,show]=useState('')
  const [clock,now]=useState(Date.now)
  useEffect(()=>{
    const id=setTimeout(()=>now(Date.now()),Math.max(0,Date.parse(row.expiresAt)-Date.now()+5))
    return ()=>clearTimeout(id)
  },[row.expiresAt])
  const stop=invalid||(clock>=Date.parse(row.expiresAt)?'Review expired. Prepare a fresh message.':'')
  return <div className="stack">
    <h3>Review 1 practice email</h3>
    <dl>
      <div><dt>To</dt><dd><strong>{row.recipient}</strong></dd></div>
      <div><dt>From</dt><dd>{row.sender}</dd></div>
      <div><dt>Subject</dt><dd>{row.subject}</dd></div>
      <div><dt>Message</dt><dd>{row.body}</dd></div>
      <div><dt>Attachment</dt><dd>{row.attachment.name} · {formatUSD(row.total)} USD</dd></div>
      <div><dt>When</dt><dd>Now · Requested by {row.requestedBy} · Expires {time(row.expiresAt)}</dd></div>
      <div><dt>Exercise</dt><dd>{outcomes[row.scenario]}</dd></div>
    </dl>
    {stop?<p className="notice" role="status">{stop}</p>:<>
      <div className="row">
        <button disabled={busy} onClick={()=>edit('recipient')}>Change recipient</button>
        <button disabled={busy} onClick={()=>edit('edit')}>Edit message</button>
        <button aria-expanded={!!content} disabled={busy} onClick={async()=>{
          if(content)return show('')
          const result=await submit('attachment',target(row))
          if(result?.content)show(result.content)
        }}>{content?'Hide attachment':'Preview attachment'}</button>
      </div>
      {content&&<section className="qr-attachment" aria-label="Practice attachment">
        <p className="qr-copy">{content}</p>
        <small>{row.attachment.bytes} bytes · SHA-256 {row.attachment.sha256}</small>
      </section>}
    </>}
    {action?<div className="stack">
      <label className="field">{action==='decline'?'Reason for declining':'What should change?'}
        <textarea autoFocus rows={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>
      </label>
      <small>Close this practice decision. You can prepare a fresh request later.</small>
      <div className="between">
        <button disabled={busy} onClick={()=>{setAction('');setReason('')}}>Cancel</button>
        <button disabled={busy||!reason.trim()} onClick={()=>submit(action,{...target(row),reason})}>
          {action==='decline'?'Decline review':'Save change request'}
        </button>
      </div>
    </div>:<>
      <small>Practice only. No email, customer file or credentials leave this device.</small>
      <div className="between">
        <div className="row">
          <button disabled={busy} onClick={()=>setAction('decline')}>Decline</button>
          <button disabled={busy} onClick={()=>setAction('revise')}>Request changes</button>
        </div>
        {stop?<button disabled={busy} onClick={()=>submit('attachment',target(row))}>Recheck review</button>:
          <button className="primary" disabled={busy} onClick={()=>submit('authorize',{...target(row),confirm:true})}>
            Send 1 practice email
          </button>}
      </div>
    </>}
  </div>
}

function Outcome({row,submit,busy,go}) {
  const [evidence,change]=useState('')
  const [open,set]=useState(false)
  return <div className="stack">
    <h3>{labels[row.state]} · {row.attachment.name}</h3>
    <p>{row.recipient} · {row.subject} · {formatUSD(row.total)}</p>
    {row.reason&&<p className="qr-copy">{row.reason}</p>}
    {row.state==='unconfirmed'&&<>
      <p className="notice">No acknowledgement. Another attempt is blocked until the practice mailbox confirms the outcome.</p>
      {row.checkedAt&&<p role="status">No matching receipt as of {time(row.checkedAt)}. Do not repeat.</p>}
      <small>Practice reference · {row.attemptId}</small>
      {row.evidence?<p>Reference recorded. The outcome remains unverified.</p>:
        open?<div className="stack">
          <label className="field">Practice reference
            <input autoFocus value={evidence} maxLength={128} onChange={e=>change(e.target.value)}/>
          </label>
          <small>Enter the reference above. Only a matching receipt can confirm acceptance.</small>
          <div className="row">
            <button disabled={busy} onClick={()=>set(false)}>Cancel</button>
            <button disabled={busy||!evidence.trim()} onClick={()=>submit('evidence',{...target(row),reference:evidence})}>Save evidence</button>
          </div>
        </div>:null}
      <div className="between">
        <div className="row">
          <button disabled={busy} onClick={()=>go('inbox')}>Close</button>
          {!open&&!row.evidence&&<button disabled={busy} onClick={()=>set(true)}>Record evidence</button>}
        </div>
        <button className="primary" disabled={busy} onClick={()=>submit('check',target(row))}>Check status</button>
      </div>
    </>}
    {row.state==='accepted'&&<p><ShieldCheck size={16}/> Practice receipt · {time(row.confirmedAt)}. No delivery or read confirmation. Nothing sent externally.</p>}
    {row.state==='failed'&&<p>No practice message was accepted. A new attempt needs fresh review.</p>}
  </div>
}

export function PracticeDelivery({org,q,run,go,eligible}) {
  const rows=(org.deliveries||[]).filter(row=>row.quoteId===q.id)
  const row=rows[0]
  const [editing,edit]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [manage,toggle]=useState(false)
  const title=useRef(null)
  const hold=useRef(false)
  const grant=org.practiceGrant??{active:true,version:1}
  const blocked=!grant.active?'Practice mailbox access revoked.':org.paused?'Work is paused.':
    org.leads.find(lead=>lead.id===q.leadId)?.suppressed?'The lead is marked do not contact.':
      !eligible||q.accepted?'Review the latest unaccepted proposal first.':''
  const canStart=!blocked&&!['review','unconfirmed'].includes(row?.state)&&!(row?.state==='accepted'&&row.version===q.version)
  async function submit(action,payload) {
    if(hold.current)return
    hold.current=true
    setBusy(true)
    setError('')
    try {
      const result=await run('delivery.'+action,{...payload,practice:true})
      if(action!=='attachment'||!result?.content){
        edit('')
        toggle(false)
        requestAnimationFrame(()=>title.current?.focus())
      }
      return result
    } catch(err) { setError(err.message||'Check Activity before trying again.') }
    finally { setBusy(false);hold.current=false }
  }
  if ((!eligible||q.accepted)&&!row) return null
  if (!org.sample) return <small className="muted">External delivery is off. You can export an approved proposal locally.</small>
  return <section aria-label="Practice delivery" className="card stack qr-practice" id="practice-delivery">
    <div className="between">
      <h2 ref={title} tabIndex={-1}><Mail size={17}/>Practice delivery</h2>
      <small>Offline example only</small>
    </div>
    {error&&<p role="alert" className="qr-error">{error}</p>}
    {editing&&!blocked?<Envelope org={org} q={q} row={row} busy={busy} recipientFirst={editing==='recipient'}
      cancel={()=>{edit('');setError('')}} submit={data=>submit('preview',data)}/>:
      <>
        {row?.state==='review'?<Confirmation key={row.id} row={row} edit={edit} submit={submit} busy={busy}
          invalid={blocked||(row.version!==q.version?'The proposal changed. Prepare a fresh review.':'')}/>:
          row?<Outcome key={row.id} row={row} submit={submit} busy={busy} go={go}/>:null}
        {blocked&&row?.state!=='review'&&<p className="muted">{blocked}</p>}
        {canStart&&<div className="between">
          <small>Separate from approval. No external email.</small>
          <button disabled={busy} onClick={()=>edit('compose')}>Prepare practice email</button>
        </div>}
        <div>
          <button className="ghost" disabled={busy} aria-expanded={manage} onClick={()=>toggle(!manage)}>Practice mailbox access</button>
          {manage&&<div className="between">
            <small>{grant.active?'Revoking closes every pending example review. Existing receipts stay available.':
              'Restoring access allows new reviews only.'}</small>
            <button disabled={busy} className={grant.active?'danger':''}
              onClick={()=>submit('access',{active:!grant.active,version:grant.version})}>
              {grant.active?'Revoke practice access':'Restore practice access'}
            </button>
          </div>}
        </div>
      </>}
    {busy&&<small role="status">Checking the local practice mailbox…</small>}
  </section>
}
