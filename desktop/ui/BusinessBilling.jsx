import React,{useContext} from 'react'
import {Action,Amount,Area,BusinessContext,Day,date,money} from './BusinessActions'

export function Breakdown({totals,total}) {
  return <dl className="biz-facts">
    {totals && <>
      <div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
      <div><dt>Discount</dt><dd>{money(totals.discount)}</dd></div>
      <div><dt>Net before tax</dt><dd>{money(totals.price)}</dd></div>
      <div><dt>Estimate tax · {totals.taxRate/100}%</dt><dd>{money(totals.tax)}</dd></div>
    </>}
    <div><dt>Total USD</dt><dd>{money(total)}</dd></div>
    {!totals && <div><dt>Tax</dt><dd>Not calculated</dd></div>}
  </dl>
}

export function OrderActions({record,open}) {
  const {org,go}=useContext(BusinessContext)
  const children=org.records.filter(r=>r.orderId===record.id)
  const project=children.find(r=>r.kind==='project')
  const invoice=children.filter(r=>r.kind==='invoice').at(-1)
  const deposits=record.deposits || []
  const max=record.total-deposits.filter(d=>!d.voidedAt&&!d.appliedAt).reduce((s,d)=>s+d.amount,0)
  const base={record,command:'billing'}
  return <>
    <p>{money(record.total)} · Accepted proposal v{record.quoteVersion} · {record.description}</p>
    <div className="biz-actions">
      {project ? <button onClick={()=>go('modules','projects',{recordId:project.id})}>Open project</button> :
        <button onClick={()=>open('project',{orderId:record.id,company:record.company})}>Create project</button>}
      {invoice ? <button onClick={()=>go('modules','invoices',{recordId:invoice.id})}>Open invoice</button> :
        <button onClick={()=>open('invoice',record)}>Draft invoice</button>}
      {!invoice && max>0 && <Action {...base} action="deposit" label="Record deposit" confirm="Save deposit note">
        <Amount limit={max} remaining="Unallocated order amount"/>
        <Day label="Date received" name="date" max={new Date().toISOString().slice(0,10)}/>
        <label className="field">Unique receipt reference<input name="reference" required maxLength={120}/></label>
        <label><input type="checkbox" required/> I checked this receipt for this order.</label>
        <small>Owner note only. No payment taken. Apply separately to its invoice draft.</small>
      </Action>}
    </div>
    {deposits.map(d=><div className="between" key={d.id}>
      <small>{money(d.amount)} · {d.reference} · {d.voidedAt?'Corrected · '+d.reason:d.appliedAt?'Transferred to invoice notes':'Deposit available'}</small>
      {!d.voidedAt&&!d.appliedAt&&<Action {...base} action="voidDeposit" label="Correct deposit" extra={{depositId:d.id}} danger>
        <p>{money(d.amount)} · {d.reference}</p>
        <Area name="reason" label="Why is this note wrong?"/>
        <small>Removes it from available deposits. No refund or banking action.</small>
      </Action>}
    </div>)}
  </>
}

export function InvoiceActions({record:r,open}) {
  const {org,go}=useContext(BusinessContext)
  const repair=r.source==='repair'||!!r.repairId
  const remaining=r.reportedRemaining??r.total
  const order=org.records.find(o=>o.kind==='order'&&o.id===r.orderId)
  const deposits=order?.deposits?.filter(d=>!d.voidedAt&&!d.appliedAt) || []
  const activeCredit=r.credits?.find(c=>!c.voidedAt)
  const base={record:r,command:'billing'}
  const reason=<Area name="reason" label="Reason for correction"/>
  const receiptActive=r.receipts?.some(t=>!t.voidedAt)
  return <>
    <p>{money(r.total)} · Due {date(r.due)} · {r.description}</p>
    {r.status==='Draft' ? <>
      <div className="notice">
        <strong>Owner-reported payments</strong>
        <p>Recorded {money(r.reportedPaid??0)} · Remaining {money(remaining)} · Manually matched {money(r.reportedMatched??0)}</p>
        <p>For reference only. No bank sync, account posting or money movement.</p>
      </div>
      {deposits.map(d=><div className="between" key={d.id}>
        <strong>Deposit · {money(d.amount)} · {d.reference}</strong>
        {d.amount>remaining?<small>Check the order. This deposit exceeds the remaining draft amount.</small>:
          <Action {...base} action="applyDeposit" label="Apply deposit" extra={{orderVersion:order.version,depositId:d.id,amount:d.amount}}>
            <p>Apply {money(d.amount)} from deposit {d.reference} to this order’s draft.</p>
            <strong>Reported balance · {money(remaining)} → {money(remaining-d.amount)}</strong>
            <small>No payment or account posting.</small>
          </Action>}
      </div>)}
      {r.receipts?.map(entry=><div key={entry.id} className="stack">
        <div><strong>{entry.deposit && 'Deposit · '}{money(entry.amount)} · {entry.reference}</strong><small>{date(entry.date)} · {entry.voidedAt ? 'Corrected · '+entry.reason : entry.statement ? 'Matched manually · '+entry.statement : 'Awaiting statement match'}</small></div>
        {!entry.voidedAt && <div className="biz-actions">
          {!entry.statement && <button onClick={()=>open('matchReceipt',{...r,receiptId:entry.id})}>Match statement</button>}
          <button className="ghost" onClick={()=>open('correctReceipt',{...r,receiptId:entry.id})}>Correct entry</button>
        </div>}
      </div>)}
      {remaining>0 && <button onClick={()=>open('receipt',r)}>Record payment</button>}
      {!repair && <details><summary>Correct invoice</summary>
        <div className="stack">
          <small>Only this unposted local draft can change. No reversal, bank transfer or refund is available.</small>
          <div className="biz-actions">
            <Action {...base} action="due" label="Change due date" confirm="Save corrected date">
              <Day name="due" label="Payment due date" initial={r.due}/>{reason}
            </Action>
            {remaining>0&&!activeCredit && <Action {...base} action="credit" label="Prepare credit" confirm="Save credit draft">
              <Amount limit={remaining} remaining="If applied later"/>{reason}
              <small>The credit draft will leave the balance unchanged.</small>
            </Action>}
            {!receiptActive && !activeCredit && <Action {...base} action="cancel" label="Cancel draft" danger>
              <p>Remove {money(r.total)} from active invoice drafts. Keep the order and draft history.</p>{reason}
            </Action>}
          </div>
          {(receiptActive || activeCredit) && <small>Check payment notes and credit drafts before cancellation.</small>}
        </div>
      </details>}
      {r.credits?.map(c=><div className="between" key={c.id}>
        <p>Credit draft · {money(c.amount)} · {c.reason} · {c.voidedAt?'Discarded · '+c.voidReason:'Unposted'}</p>
        {!c.voidedAt && <Action {...base} action="voidCredit" label="Discard credit" extra={{creditId:c.id}} danger>
          <p>{money(c.amount)} · No accounts affected.</p>{reason}
        </Action>}
      </div>)}
    </>:<>
      <p>Cancelled draft · {r.reason} · No posting reversed.</p>
      {r.replacementId ? <button onClick={()=>go('modules','invoices',{recordId:r.replacementId})}>Open replacement</button> :
        !repair&&<Action {...base} action="replace" label="Prepare replacement" confirm="Save replacement draft">
          <Breakdown total={r.total} totals={r.totals}/>
          <Day label="Payment due date" name="due" initial={r.due}/>
          <small>Use the same confirmed order. Preserve the cancelled draft and its history.</small>
        </Action>}
    </>}
    <details><summary>Invoice detail</summary>
      <p>{r.company} · {repair?'Repair v'+r.repairVersion:'Accepted proposal v'+r.quoteVersion}</p>
      <Breakdown total={r.total} totals={r.totals}/>
      <div className="biz-actions">
        {repair ? <button onClick={()=>go('modules','repair',{recordId:r.repairId})}>View repair</button> : <>
          <button onClick={()=>go('quote',r.quoteId)}>View proposal</button>
          <button onClick={()=>go('modules','orders',{recordId:r.orderId})}>View order</button>
        </>}
        {r.replaces && <button onClick={()=>go('modules','invoices',{recordId:r.replaces})}>Cancelled original</button>}
      </div>
    </details>
    {r.status==='Draft' && <details><summary>Review posting</summary>
      <p>Illustration only · Due {date(r.due)}. No chart of accounts or period check is connected.</p>
      <p>Debit receivable · {money(r.total)}</p>
      <p>Credit sales · {money(r.totals?.price??r.total)}</p>
      {r.totals?.tax>0 && <p>Credit tax liability · {money(r.totals.tax)}</p>}
      <small>Posting and delivery are unavailable. A qualified reviewer must check timing, tax and accounts.</small>
    </details>}
  </>
}
