import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Check, ChevronDown, CircleAlert, Download, FileText, FolderOpen,
  History, Pencil, Plus, ShieldCheck, Users
} from 'lucide-react'
import {
  pricing, priceInput, formatUSD, evidenceState, approvalIssue, needsTextReview,
  eligibleReviewer, validateReview, compareQuoteVersions, BODY_LIMIT,
  itemize, lineAmount, proposalTotals, quoteAdjustments, proposalText, LINE_TYPES, LINE_LIMIT
} from '../service/quote.mjs'
import { ScopeCheck } from './ScopeCheck'
import { DeliveryHistory, PracticeDelivery } from './Delivery'
import './Quote.css'

const moneyText = cents => Number.isSafeInteger(cents) ? (cents / 100).toFixed(2) : ''
const marginText = bps => bps === null ? 'Unknown' : (bps / 100).toFixed(2) + '%'
const requirement = q => (q.strict ? 'Above ' : 'At least ') + q.minimum / 100 + '%'
const editableLines = q => (q.lines || []).map(({description,type,quantity,rate}) => ({
  description, type:type || 'Flat', quantity:String(quantity), rate:moneyText(rate)
}))
const blankLine = () => ({description:'', type:'Flat', quantity:'1', rate:''})
const adjustmentText = n => n ? moneyText(n) : ''
const readAdjustment = value => /^(?:0{1,10}(?:\.00?)?)?$/.test(value.trim()) ? 0 : priceInput(value)
function checkLines(edit, price) {
  const {lines} = edit
  const discount = readAdjustment(edit.discount)
  const taxRate = readAdjustment(edit.taxRate)
  try {
    if (discount === null) throw Error('Enter a USD discount with up to two decimals.')
    if (taxRate === null || taxRate > 10000) throw Error('Use a tax rate from 0 to 100% with up to two decimals.')
    const result = itemize(lines.map(line => ({ ...line, rate:priceInput(line.rate) })))
    if (discount && discount >= result.total) throw Error('The discount must be less than the line total.')
    const net = result.total - discount
    const mismatch = lines.length > 0 && net !== price
    const amounts = proposalTotals({price,lines,discount,taxRate})
    return { ...result, mismatch, net, discount, taxRate, amounts, error:mismatch ?
      (discount ? 'The discounted total must match the price before tax.' : 'The line total must match the proposal price.') : '' }
  } catch (error) { return { items:[], total:null, error:error.message } }
}
const when = at => new Date(at).toLocaleString(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
})

function Disclosure({ name, panel, setPanel, children }) {
  const open = panel === name
  return <button type="button" className="ghost qr-disclosure" aria-expanded={open}
    aria-controls={'quote-' + name} onClick={() => setPanel(open ? null : name)}>
    {children}<ChevronDown size={14} aria-hidden="true" />
  </button>
}

function Source({ q, lead, stale, act, busy, editing, go }) {
  return <section className="qr-detail" id="quote-source" aria-label="Proposal evidence">
    <h3>Source used for v{q.version}</h3>
    <dl>
      <div><dt>Lead</dt><dd>{q.company} · v{q.sourceVersion}</dd></div>
      {q.origin && <div><dt>Import</dt><dd>{q.origin.name} · Row {q.origin.row}</dd></div>}
      <div><dt>Cost source</dt><dd>{q.source || 'Missing'}</dd></div>
      <div><dt>Cost · USD</dt><dd>{formatUSD(q.cost)}</dd></div>
      <div><dt>Original brief</dt><dd>{q.brief || 'No brief supplied'}</dd></div>
    </dl>
    {stale && lead && <>
      <h3>Current lead · v{lead.version}</h3>
      <p>{lead.company} · {lead.source || 'Missing source'} · {formatUSD(lead.cost)}</p>
      <p>{lead.brief}</p>
      <p className="muted">Verifying updates the lead and cost. It keeps the proposed price and text for review.</p>
    </>}
    {editing ? <p className="muted">Finish editing before changing evidence.</p> :
      <div className="row">
        {lead && <button onClick={() => go('leads', lead.id)}>Open source</button>}
        {!q.accepted && !stale && <button disabled={!!busy} onClick={() => act('quote.flag')}>
          Flag as outdated
        </button>}
        {!q.accepted && stale && lead && lead.source && Number.isSafeInteger(lead.cost) &&
          <button disabled={!!busy} onClick={() => act('quote.refresh', { sourceVersion: lead.version })}>
            Verify current source
          </button>}
      </div>}
  </section>
}

function CompareRevisions({ before, after }) {
  const rows = compareQuoteVersions(before, after)
  const changes = rows.filter(row => row.changed)
  const [showAll, setShowAll] = useState(false)
  const [selected, select] = useState(0)
  const headings = useRef([])
  const labelId = React.useId()
  const current = Math.min(selected, changes.length - 1)
  const move = index => {
    select(index)
    headings.current[index]?.focus()
  }
  return <section className="qr-compare" aria-label={'Compare v' + before.version + ' with v' + after.version}>
    <div className="between qr-compare-actions">
      <div className="row">
        <button disabled={current <= 0} onClick={() => move(current - 1)}>Previous change</button>
        <button disabled={current >= changes.length - 1} onClick={() => move(current + 1)}>Next change</button>
      </div>
      <span role="status">{changes.length ? 'Change ' + (current + 1) + ' of ' + changes.length : 'No changed fields'}</span>
      <button className="ghost" aria-pressed={showAll} onClick={() => setShowAll(value => !value)}>
        {showAll ? 'Hide unchanged' : 'Show unchanged'}
      </button>
    </div>
    {rows.filter(row => row.changed || showAll).map(row => {
      const index = changes.indexOf(row)
      const id = labelId + '-' + rows.indexOf(row)
      return <div key={row.label} className="qr-compare-row" data-current={row.changed && current === index}>
        <h4 ref={el => { if (row.changed) headings.current[index] = el }} tabIndex={-1} aria-describedby={id}>
          {row.label}{!row.changed && <small> · Unchanged</small>}
        </h4>
        <div className="qr-values" id={id}>
          <div><small>Before · v{before.version}</small><div>{row.before}</div></div>
          <div><small>After · v{after.version}</small><div>{row.after}</div></div>
        </div>
      </div>
    })}
  </section>
}

function ReceiptReference({ event }) {
  const [result, setResult] = useState('')
  const original = useRef(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(event.id)
      setResult('Reference copied.')
    } catch {
      setResult('Copy the selected reference using the Edit menu.')
      requestAnimationFrame(() => {
        original.current?.focus()
        original.current?.select()
      })
    }
  }
  return <div className="qr-reference">
    <button className="ghost" onClick={copy} aria-label={'Copy reference for ' + event.message}>Copy reference</button>
    <span role="status">{result}</span>
    {result && <input ref={original} readOnly value={event.id} aria-label="Activity reference"/>}
  </div>
}

function LineItems({ quote }) {
  if (!quote.lines?.length) return null
  return <section aria-label="Line items" className="qr-items">
    {quote.lines.map((line,index) => <div key={index} className="qr-item">
      <div><b>{line.description}</b><small>{line.type}</small></div>
      <span>{line.quantity} × {formatUSD(line.rate)}</span>
      <strong>{formatUSD(lineAmount(line))}</strong>
    </div>)}
  </section>
}

function Adjustments({quote}) {
  if (!quote || (!quote.discount && !quote.taxRate)) return null
  return <div className="qr-adjustments">
    {quoteAdjustments(quote).map(([label,amount])=><div className="between" key={label}>
      <span>{label}</span><b>{formatUSD(amount)}</b>
    </div>)}
  </div>
}

function LineEditor({ edit, setEdit, calculation, touched, busy }) {
  const update = (index, patch) => setEdit({ ...edit, lines:edit.lines.map((row,i) => i === index ? {...row,...patch} : row) })
  const remove = index => {
    const lines = edit.lines.filter((_,i) => i !== index)
    setEdit({ ...edit, lines, discount:lines.length ? edit.discount : '' })
    requestAnimationFrame(() => document.getElementById(lines.length ? 'qr-item-' + Math.min(index,lines.length-1) : 'qr-add')?.focus())
  }
  const add = () => {
    setEdit({ ...edit, lines:[...edit.lines,blankLine()] })
    requestAnimationFrame(() => document.getElementById('qr-item-' + edit.lines.length)?.focus())
  }
  return <section className="qr-line-editor stack" aria-label="Edit line items">
    {edit.lines.length > 0 && <>
      <h3>Line items · USD</h3>
      <small>Use up to three decimals for quantity. Each amount rounds to the nearest cent, half up. The cost still comes from the lead.</small>
    </>}
    {edit.lines.map((line,i) => <fieldset className="qr-line" disabled={!!busy} key={i}>
      <legend>Line {i + 1}</legend>
      <label className="field">Line item
        <input type="text" id={'qr-item-' + i} maxLength={160} value={line.description}
          onChange={e => update(i,{description:e.target.value})}/>
      </label>
      <label className="field">Charge type
        <select value={line.type} onChange={e => update(i,{type:e.target.value})}>
          {LINE_TYPES.map(type => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label className="field">Quantity
        <input type="text" inputMode="decimal" maxLength={32} value={line.quantity}
          onChange={e => update(i,{quantity:e.target.value})}/>
      </label>
      <label className="field">Unit rate · USD
        <input type="text" inputMode="decimal" maxLength={64} value={line.rate}
          onChange={e => update(i,{rate:e.target.value})}/>
      </label>
      <div className="between qr-line-sum">
        <button className="ghost" aria-label={'Remove line ' + (i + 1)} onClick={() => remove(i)}>Remove line</button>
        <span>Amount · <b>{formatUSD(lineAmount({ quantity:line.quantity, rate:priceInput(line.rate) }))}</b></span>
      </div>
    </fieldset>)}
    <div className="between">
      {edit.lines.length < LINE_LIMIT ?
        <button id="qr-add" onClick={add} disabled={!!busy}><Plus size={16}/>Add line</button> :
        <span className="muted">100 lines. Remove a line before adding another.</span>}
      {!!edit.lines.length && <div className="row">
        <strong>Line total · {formatUSD(calculation.total)}</strong>
        {calculation.mismatch && calculation.net > 0 && <button disabled={!!busy}
          onClick={() => setEdit({ ...edit,price:moneyText(calculation.net) })}>
          {calculation.discount ? 'Use discounted price ' + formatUSD(calculation.net) : 'Use line total'}
        </button>}
      </div>}
    </div>
    <details className="qr-tax" open={!!(edit.discount || edit.taxRate) || undefined}>
      <summary>Discount and tax</summary>
      <div className="qr-envelope">
        {edit.lines.length ? <label className="field">Discount · USD
          <input type="text" maxLength={64} inputMode="decimal" placeholder="0.00" disabled={!!busy} value={edit.discount}
            onChange={e=>setEdit({...edit,discount:e.target.value})}/>
        </label> : <small>Add line items to apply a discount.</small>}
        <label className="field">Tax rate · %
          <input type="text" maxLength={64} inputMode="decimal" placeholder="0.00" disabled={!!busy} value={edit.taxRate}
            onChange={e=>setEdit({...edit,taxRate:e.target.value})}/>
        </label>
      </div>
      <small>Set a single rate only after checking which tax applies. The margin uses the discounted price before tax. Tax rounds once to the nearest cent, half up.</small>
    </details>
    {!touched && calculation.error && <p className="muted">{calculation.error}</p>}
    {!calculation.error && <Adjustments quote={{lines:edit.lines,...calculation.amounts}}/>}
  </section>
}

function Timeline({ q, org, go, editing }) {
  const entries = org.events.filter(e => e.objectId === q.id).sort((a, b) => b.at.localeCompare(a.at))
  return <section className="qr-detail" id="quote-history" aria-label="Proposal activity">
    <div className="between">
      <h3>Activity · 0 external delivery attempts</h3>
      {!editing && <button onClick={() => go('task',q.jobId)}>Open work</button>}
    </div>
    <DeliveryHistory rows={(org.deliveries||[]).filter(row=>row.quoteId===q.id)}/>
    {entries.length === 0 && <p className="muted">No recorded changes for this proposal.</p>}
    <ol className="qr-events">{entries.map(e => <li key={e.id}>
      <time dateTime={e.at}>{when(e.at)}</time>
      <div>{e.actor} · {e.message}{e.id && <ReceiptReference event={e}/>}</div>
    </li>)}</ol>
    {q.history.length > 0 && <h3>Previous drafts</h3>}
    {q.history.slice().reverse().map(v => <details key={v.version}>
      <summary>Compare v{v.version} with v{q.version} · {formatUSD(v.price)}</summary>
      <p className="muted">Replaced {when(v.replacedAt)} · {v.approved ? 'Previously approved' : 'Draft'}</p>
      <details>
        <summary>Open revision · v{v.version}</summary>
        <h3>{v.company} · {formatUSD(proposalTotals(v).total)}</h3>
        <p className="qr-copy">{v.body}</p>
        <LineItems quote={v}/>
        <Adjustments quote={v}/>
        <p className="muted">Saved scope · {v.source} · Lead v{v.sourceVersion}</p>
      </details>
      <CompareRevisions key={q.version} before={v} after={q}/>
    </details>)}
    {!editing && <button onClick={() => go('activity', q.id)}>View activity log</button>}
  </section>
}

function DocumentPages({q,org}) {
  const [plain,setPlain] = useState(false)
  const [zoom,scale] = useState(100)
  const [count,pages] = useState(1)
  const [page,select] = useState(1)
  const [number,type] = useState('1')
  const [error,warn] = useState('')
  const viewport = useRef(null)
  const sheet = useRef(null)
  const jump = n => {
    if (!Number.isSafeInteger(n) || n<1 || n>count) return warn('Choose a page from 1 to '+count+'.')
    select(n)
    type(String(n))
    warn('')
  }

  // CSS columns paginate selectable content at the current reading width.
  // Native export typesets the same values on Letter paper independently.
  React.useLayoutEffect(()=>{
    if (plain) return
    const content=sheet.current
    const measure=()=>{
      const width=content.getBoundingClientRect().width
      if (!width) return
      const last=Math.max(1,Math.round(content.scrollWidth/width))
      pages(last)
      const current=Math.min(page,last)
      if(current!==page){select(current);type(String(current))}
      viewport.current.scrollLeft=Math.round((current-1)*width)
    }
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(content)
    document.fonts?.addEventListener('loadingdone',measure)
    return ()=>{
      observer.disconnect()
      document.fonts?.removeEventListener('loadingdone',measure)
    }
  },[q.version,plain,page,zoom])

  return <div className="stack">
    <div className="between qr-preview-controls">
      <button className="ghost" aria-pressed={plain} onClick={()=>setPlain(!plain)}>{plain?'Page view':'Text view'}</button>
      <div className="row">
        <button aria-label="Zoom out" disabled={zoom<=100} onClick={()=>scale(zoom-25)}>−</button>
        <span>{zoom}%</span>
        <button aria-label="Zoom in" disabled={zoom>=175} onClick={()=>scale(zoom+25)}>+</button>
        <button onClick={()=>scale(100)}>Fit width</button>
      </div>
    </div>
    {!plain&&count>1&&<div className="between qr-preview-controls">
      <div className="row">
        <button disabled={page===1} onClick={()=>jump(page-1)}>Previous page</button>
        <button disabled={page===count} onClick={()=>jump(page+1)}>Next page</button>
      </div>
      <div className="row">
        <label>Go to page <input type="text" inputMode="numeric" value={number} maxLength={5}
          aria-invalid={!!error} onChange={e=>{type(e.target.value);warn('')}}
          onKeyDown={e=>{if(e.key==='Enter')jump(/^\d+$/.test(number)?Number(number):0)}}/></label>
        <button onClick={()=>jump(/^\d+$/.test(number)?Number(number):0)}>Go</button>
      </div>
    </div>}
    {!plain&&<small role="status">{error||'Page '+page+' of '+count+' · Reading pages fit this window. PDF page breaks may differ.'}</small>}
    <article className="card qr-print" aria-label="PDF content preview" style={{fontSize:zoom+'%'}}>
      {plain?<p className="qr-copy">{proposalText(q,org)}</p>:<div ref={viewport} className="qr-viewport">
        <div ref={sheet} className="qr-sheet">
          {org.sample && <small>Example workspace · Practice only</small>}
          <header className="between"><b>{q.approvedIssuer || org.name}</b><span className="muted">{q.id} · v{q.version}</span></header>
          <h2>Proposal for {q.company}</h2>
          <p className="qr-copy">{q.body}</p>
          <LineItems quote={q}/>
          <Adjustments quote={q}/>
          <footer className="between">Proposal total · USD<strong>{formatUSD(proposalTotals(q).total)}</strong></footer>
        </div>
      </div>}
    </article>
  </div>
}

function ExportPreview({ q, org, go, close, act, busy, saved, draft }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  return <div className="page qr-page stack">
    <button className="ghost qr-back" onClick={close} disabled={!!busy}><ArrowLeft size={16}/> Back to proposal</button>
    <header><h1 ref={heading} tabIndex={-1}>{draft ? 'Preview proposal' : 'Export approved proposal'}</h1>
      <p className="muted">{draft ? 'Draft · PDF content only. Approve the current version to export.' : 'Local file only · Nothing sent'}</p></header>
    <DocumentPages q={q} org={org}/>
    {saved && <div className="notice qr-receipt" role="status">
      <b>Saved {q.id} v{q.version}. Nothing sent.</b><div>{saved.path}</div>
    </div>}
    <div className="between">
      <button onClick={() => go('task', q.jobId)} disabled={!!busy}>Return to work</button>
      {!draft && <div className="row">
        {saved && <button onClick={() => act('file.reveal')} disabled={!!busy}><FolderOpen size={16}/>Show in folder</button>}
        <button className={saved ? '' : 'primary'} disabled={!!busy} onClick={() => act('file.export')}>
          <Download size={16}/>{busy === 'file.export' ? 'Saving…' : 'Save PDF…'}
        </button>
      </div>}
    </div>
  </div>
}

function DraftDecision({q,org,run,edit,busy,go}) {
  const [reason,change] = useState('')
  const [error,setError] = useState('')
  const [saving,save] = useState(false)
  const previous = org.decisions?.[q.id]
  const decision = previous?.version===q.version ? previous : null
  const author = org.employees.find(e=>e.id===org.jobs.find(j=>j.id===q.jobId)?.employeeId)
  const handback = org.jobs.find(j=>j.id===decision?.revisionJobId && j.revision)
  const startable = !org.sample && author && !author.archived && !org.paused && org.settings.model &&
    org.settings.verifiedAt && !evidenceState(q,org)
  const submit = async(command,payload) => {
    if(saving)return
    save(true)
    setError('')
    try {
      await run(command,{id:q.id,version:q.version,...payload})
      change('')
    } catch(e) {setError(e.message)}
    finally {save(false)}
  }
  return <div className="qr-decision">
    {decision?.declined ? <button disabled={busy||saving}
      onClick={()=>submit('decision.update',{action:'reopen'})}>Reopen draft</button> :
      decision?.changes ? <div className="stack">
        {handback&&<div className="card stack">
          <div className="between"><b>{author?.name||'Author'} · Revision of v{q.version}</b>
            <button disabled={busy||saving} onClick={()=>go('task',handback.id)}>Open revision request</button>
          </div>
          {handback.status==='completed' && handback.result ?
            <><p className="qr-copy">{handback.result}</p>
              <small>Wording only. Check any promises or omitted terms before saving. Price and items stay unchanged.</small>
              <button disabled={busy||saving||!!evidenceState(q,org)||handback.result.length>BODY_LIMIT}
                onClick={()=>edit(handback.result)}>Edit proposed wording</button></>:
            <p role="status">{handback.error||handback.progress||'Revision '+handback.status}</p>}
        </div>}
        <div className="row">
          <button disabled={busy||saving} onClick={()=>edit()}>Revise now</button>
          <button disabled={busy||saving}
            onClick={()=>submit('quote.withdrawRevision',{requestedAt:decision.requestedAt})}>Withdraw change request</button>
        </div>
      </div> : <details><summary>Request changes or decline</summary>
        <div className="stack">
          <label className="field">Reason
            <textarea rows={3} maxLength={500} value={reason} onChange={e=>change(e.target.value)}/>
          </label>
          <small>Request changes to keep this version in Inbox for your own revision. Decline closes it.</small>
          {startable&&<small>Return to {author.name} shares the brief, current wording and reason with the original author for a draft-only revision.</small>}
          <div className="row">
            <button disabled={busy||saving||!reason.trim()}
              onClick={()=>submit('quote.requestRevision',{reason})}>Request changes</button>
            {startable&&<button disabled={busy||saving||!reason.trim()}
              onClick={()=>submit('quote.requestRevision',{reason,employeeId:author.id,returnToAuthor:true})}>Return to {author.name}</button>}
            <button disabled={busy||saving||!reason.trim()} className="danger"
              onClick={()=>submit('decision.update',{action:'decline',reason})}>Decline v{q.version}</button>
          </div>
        </div>
      </details>}
    {error&&<p role="alert" className="qr-error">{error}</p>}
  </div>
}

function SecondReview({ q, org, go, run }) {
  const [reviewer, setReviewer] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const key = useRef(null)
  const options = org.employees.filter(employee => eligibleReviewer(employee, q, org))
  const target = options.find(employee => employee.id === reviewer)
  const reviews = org.jobs.filter(job => !job.revision && job.review?.quoteId === q.id)
  const current = reviews.find(j => j.review.version === q.version && j.review.sourceVersion === q.sourceVersion)
  const active = current && ['queued', 'running', 'stopping'].includes(current.status)
  const name = job => org.employees.find(e => e.id === job.employeeId)?.name || 'Former employee'
  const review = {quoteId:q.id, version:q.version, sourceVersion:q.sourceVersion}
  const instruction = 'Review this proposal for scope and pricing. Do not send anything.'
  const request = {employeeId:reviewer, review, leadIds:[], instruction, title:'Review ' + q.id + ' v' + q.version}
  const issue = evidenceState(q, org)
  const canStart = !q.accepted && !active && !org.paused && !issue
  async function submit() {
    if (working || !target) return
    setWorking(true)
    setError('')
    try {
      validateReview(org, request)
      key.current ??= crypto.randomUUID()
      await run('job.create', {...request, requestKey:key.current})
      key.current = null
      setReviewer('')
    } catch (err) {
      setError(err.message)
    } finally { setWorking(false) }
  }
  return <section className="card qr-review stack" aria-label="Second review">
    {current && <div className="stack">
      <div className="between">
        <h2><Users size={17}/> {name(current)} · Review of v{current.review.version}</h2>
        <button className="ghost" onClick={() => go('task', current.id)}>Open review</button>
      </div>
      <div role="status">
        {issue && <p className="qr-attention">The source needs checking. Treat this as an earlier review.</p>}
        {current.status === 'completed' && current.result ?
          <><p className="qr-copy">{current.result}</p>
            <small className="muted">Advice only · Check the source and the exact margin above.</small></> :
          <p>{current.error || current.progress || ({queued:'Review queued', running:'Review in progress', stopping:'Stopping review', stopped:'Review stopped', failed:'Review unavailable'})[current.status]}</p>}
      </div>
      {active && current.status !== 'stopping' && <div>
        <button disabled={working} onClick={() => run('job.stop',{id:current.id}).catch(() => {})}>Stop review</button>
      </div>}
    </div>}
    {canStart && <details>
      <summary>{current ? 'Request another review' : 'Ask a second employee to review'}</summary>
      <p className="muted">Share {q.id} v{q.version}, its brief, cost source and calculation. The reviewer can suggest changes only.</p>
      {!org.settings.model ?
        <button onClick={() => go('connect')}>Connect a model</button> :
        !options.length ? <div className="between">
          <span className="muted">Choose another active employee with draft access to this lead.</span>
          <button onClick={() => go('team')}>Open Team</button>
        </div> :
        <div className="row">
          <label className="field">Reviewer
            <select value={target?.id || ''} onChange={e => { setReviewer(e.target.value); setError(''); key.current=null }}>
              <option value="">Choose an employee</option>
              {options.map(person => <option key={person.id} value={person.id}>{person.name} · {person.role}</option>)}
            </select>
          </label>
          <button disabled={!target || working} onClick={submit}>{working ? 'Requesting…' : 'Request review'}</button>
        </div>}
      {error && <p role="alert" className="qr-error">{error}</p>}
    </details>}
    {reviews.filter(j => j.id !== current?.id).length > 0 && <details>
      <summary>Previous reviews</summary>
      {reviews.filter(j => j.id !== current?.id).map(job =>
        <div key={job.id}><button onClick={() => go('task',job.id)}>
          {name(job)} · v{job.review.version} · {job.status}
        </button></div>)}
    </details>}
  </section>
}

export function Quote({ org, route, go, run, notify }) {
  const quote = org?.quotes.find(q => q.id === route.id)
  if (!quote) return <div className="page stack"><h1>Proposal unavailable</h1>
    <p>This proposal is unavailable in the current company.</p><button onClick={() => go('work')}>Return to work</button></div>
  return <Review key={org.id + '/' + quote.id} q={quote} org={org} go={go} run={run} notify={notify}/>
}

function Review({ q, org, go, run, notify }) {
  const lead = org.leads.find(l => l.id === q.leadId)
  const [edit, setEdit] = useState(null)
  const [panel, setPanel] = useState(null)
  const [busy, setBusy] = useState(null)
  const [exportVersion, setExportVersion] = useState(null)
  const [saved, setSaved] = useState(null)
  const [alert, setAlert] = useState('')
  const [touched, setTouched] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [confirmedVersion, setConfirmedVersion] = useState(null)
  const priceField = useRef(null)
  const textField = useRef(null)
  const priceLabel = useRef(null)
  const exportButton = useRef(null)
  const inFlight = useRef(false)
  const stale = evidenceState(q, org)
  const price = edit ? priceInput(edit.price) : q.price
  const { minimumPrice, margin, passes } = pricing({ ...q, price })
  const calculation = edit && checkLines(edit, price)
  const adjustmentsChanged = edit && (calculation.discount !== (edit.base.discount ?? 0) || calculation.taxRate !== (edit.base.taxRate ?? 0))
  const linesChanged = edit && (calculation.error || JSON.stringify(calculation.items) !== JSON.stringify(edit.base.lines || []))
  const changed = !!edit && (price !== edit.base.price || edit.body.trim() !== edit.base.body || !!linesChanged || !!adjustmentsChanged)
  const conflict = edit && (edit.base.version !== q.version || edit.base.approved !== q.approved)
  const issue = approvalIssue(q, org)
  const needsReview = q.generated || q.discount || q.taxRate || needsTextReview(q.body) || q.lines?.some(line => needsTextReview(line.description))
  const recovery = org.drafts?.['quote.' + q.id]
  const recoverable = !edit && !q.accepted && !!recovery
  const checkpointed = recovery && edit && recovery.body === edit.body && recovery.price === edit.price &&
    (recovery.discount??'')===edit.discount && (recovery.taxRate??'')===edit.taxRate &&
    JSON.stringify(recovery.lines || []) === JSON.stringify(edit.lines)
  const latestRun = useRef(run)
  latestRun.current = run
  useEffect(() => {
    if (!edit || !changed || busy || conflict || checkpointed || q.accepted) return
    const timer = setTimeout(() => {
      latestRun.current('quote.stash', { id: q.id, version: edit.base.version, price: edit.price, body: edit.body, lines:edit.lines, discount:edit.discount,taxRate:edit.taxRate })
        .catch(() => setAlert('Couldn’t save the private draft. Keep this editor open.'))
    }, 350)
    return () => clearTimeout(timer)
  }, [edit, changed, busy, conflict, checkpointed, q.accepted, q.id])
  const canExport = q.approved && q.approvedVersion === q.version && !issue
  const showEdit = !q.accepted && !edit && !recovery
  const pendingDelivery = org.deliveries?.find(row=>row.quoteId===q.id&&['review','unconfirmed'].includes(row.state))
  useEffect(()=>{
    const open = () => {
      if(edit||recovery)notify('Finish editing before exporting.')
      else if(!canExport)notify('Approve this proposal before exporting.')
      else setExportVersion(q.version)
    }
    window.addEventListener('runorgs-export',open)
    return ()=>window.removeEventListener('runorgs-export',open)
  },[edit,recovery,canExport,notify,q.version])
  const error = !price ? 'Enter a positive price with at most two decimal places.'
    : edit && !edit.body.trim() ? 'Enter the proposal text.' : calculation?.error || ''
  const startEdit = (field, suggested) => {
    const lines = editableLines(q)
    if (field === 'add') lines.push(blankLine())
    setEdit(current => current ? { ...current, price: moneyText(suggested) }
      : { base: q, price: moneyText(suggested ?? q.price), body: q.body, lines,
        discount:adjustmentText(q.discount),taxRate:adjustmentText(q.taxRate) })
    setTouched(false)
    setAlert('')
    setDiscard(false)
    requestAnimationFrame(() => {
      if (field === 'lines' || field === 'add') document.getElementById('qr-item-' + (field === 'add' ? lines.length-1 : 0))?.focus()
      else (field === 'body' ? textField : priceField).current?.focus()
    })
  }
  const cancel = async () => {
    if (recovery || edit) {
      try { await run('quote.discard', { id: q.id, version: recovery?.version ?? edit.base.version }) }
      catch { return }
    }
    setEdit(null)
    setDiscard(false)
    setAlert('')
    requestAnimationFrame(() => priceLabel.current?.focus())
  }
  async function act(command, payload = {}) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(command)
    setAlert('')
    try {
      const result = await run(command, { id: q.id, version: q.version, ...payload })
      if (command === 'file.export') {
        if (result?.path) setSaved({ version: q.version, path: result.path })
        else if (!result) notify('Export canceled.')
        return
      }
      if (command === 'file.reveal') return
      setEdit(null)
      setDiscard(false)
      setConfirmedVersion(null)
      setPanel(null)
      if (command === 'quote.save') setAlert('Draft v' + result.version + ' saved. Nothing sent.')
      if (command === 'quote.approve') notify('Approval saved for v' + result.version + '.')
      if (command === 'quote.flag') setAlert('Evidence flagged. Approval is on hold.')
      if (command === 'quote.refresh') setAlert('Source updated. Check the text and price before approving.')
      requestAnimationFrame(() => priceLabel.current?.focus())
    } catch (e) {
      setAlert(e.message || 'Couldn’t confirm this change. Check Activity.')
    } finally {
      setBusy(null)
      inFlight.current = false
    }
  }

  function save() {
    setTouched(true)
    if (!price) return priceField.current?.focus()
    if (!edit.body.trim()) return textField.current?.focus()
    if (calculation.error) {
      const lineNumber = /^Line (\d+)/.exec(calculation.error)?.[1]
      if (lineNumber) document.getElementById('qr-item-' + (Number(lineNumber)-1))?.focus()
      else if (calculation.mismatch) priceField.current?.focus()
      return
    }
    if (conflict || !changed) return
    act('quote.save', { version: edit.base.version, price, body: edit.body, lines:calculation.items,
      discount:calculation.discount,taxRate:calculation.taxRate,reviseApproved: edit.base.approved })
  }

  if (!edit && !recovery && exportVersion === q.version) {
    return <ExportPreview q={q} org={org} go={go} draft={!canExport} close={() => {
      setExportVersion(null)
      requestAnimationFrame(() => exportButton.current?.focus())
    }} act={act} busy={busy} saved={saved?.version === q.version ? saved : null}/>
  }

  return <div className="page stack qr-page" onKeyDown={e => {
    if (e.key !== 'Escape' || busy) return
    if (panel) setPanel(null)
    else if (discard) setDiscard(false)
    else if (edit) changed ? setDiscard(true) : cancel()
  }}>
    <div className="between">
      <button className="ghost qr-back" disabled={!!edit || !!busy} onClick={() => go('task', q.jobId)}>
        <ArrowLeft size={16}/> Back to work
      </button>
      <button className="ghost" onClick={()=>run('file.inspect',{view:'quote',id:q.id}).catch(()=>{})}>Open in new window</button>
      <Disclosure name="history"  panel={panel} setPanel={setPanel}><History size={16}/>Activity</Disclosure>
    </div>
    <header className="between qr-heading">
      <div><div className="eyebrow">Proposal · {q.id} · v{q.version}</div><h1>{q.company}</h1></div>
      <div className="qr-status"><ShieldCheck size={16}/>{q.accepted ? 'Accepted · Read only' :
        canExport ? 'Draft approved · Not sent' : 'Draft · Nothing sent'}</div>
    </header>

    {pendingDelivery && !edit && <div className="notice between">
      <span>Practice only · {pendingDelivery.state==='review'?'One email needs review':'Delivery unconfirmed'}</span>
      {!recoverable&&<button onClick={()=>document.querySelector('#practice-delivery h2')?.focus()}>View practice request</button>}
    </div>}
    {panel === 'history' && <Timeline q={q} org={org} go={go} editing={edit}/>}
    {alert && <div role="status" className="notice qr-receipt">{alert}</div>}
    {recoverable && <div className="notice between">
      <span>Private draft from {when(recovery.at)} · v{recovery.version}</span>
      <div className="row">
        <button onClick={() => setEdit({
          price: recovery.price, body: recovery.body, lines: recovery.lines ?? editableLines(q),
          discount:recovery.discount??adjustmentText(q.discount),taxRate:recovery.taxRate??adjustmentText(q.taxRate),
          base: q.history.find(v => v.version === recovery.version) ?? q
        })}>Review private draft</button>
        <button onClick={cancel}>Discard changes</button>
      </div>
    </div>}
    {conflict && <div className="notice qr-conflict" role="alert">
      <b>A newer version is available. Compare changes.</b>
      <p>Current v{q.version} · {formatUSD(q.price)} · {q.approved ? 'Approved' : 'Draft'}</p>
      <p className="qr-copy">{q.body}</p>
      <LineItems quote={q}/>
      <div className="row">
        <button onClick={cancel}>Use current version</button>
        {!q.accepted && <button onClick={() => setEdit({ ...edit, base: q })}>Keep my text and price for review</button>}
      </div>
    </div>}

    <section className="card qr-finance" aria-label="Price review">
      <div className="qr-numbers">
        <div>
          <label className="qr-label" htmlFor={edit ? 'qr-price' : undefined}>{(edit ? calculation.taxRate : q.taxRate)?'Before tax':'Price'} · USD</label>
          {edit ? <input id="qr-price" ref={priceField} className="qr-amount" type="text" inputMode="decimal"
            value={edit.price} aria-invalid={touched && !price} aria-describedby={touched && !price ? 'qr-error' : undefined}
            disabled={!!busy} onBlur={() => setTouched(true)}
            onChange={e => setEdit({ ...edit, price: e.target.value })}/> :
            <strong ref={priceLabel} tabIndex={-1}>{formatUSD(price)}</strong>}
          {showEdit && <button className="ghost qr-edit" disabled={!!busy} onClick={() => startEdit('price')}>
            <Pencil size={14}/>Change price</button>}
          {edit && <small>Saved · {formatUSD(edit.base.price)}</small>}
        </div>
        <div><span className="qr-label">Cost · USD</span><strong>{formatUSD(q.cost)}</strong>
          <Disclosure name="source" panel={panel} setPanel={setPanel}>View sources</Disclosure>
        </div>
        <div><span className="qr-label">Margin</span><strong className={!passes ? 'qr-attention' : ''}>{marginText(margin)}</strong>
          <small>{requirement(q)} required</small></div>
      </div>
      <div className="between qr-policy" aria-live="polite">
        <div className="qr-policy-message">
          {stale || !passes ? <CircleAlert size={18}/> : <Check size={18}/>}
          <div>
            <b>{stale ? 'Check the source' : !price ? 'Review the price' : !passes ?
              'Price below minimum' : edit ? 'Minimum reached' : 'Meets the margin rule'}</b>
            <p>{stale || (minimumPrice === null ? 'No valid price at this cost and margin.' :
              'Minimum price ' + formatUSD(minimumPrice))}</p>
          </div>
        </div>
        <div className="row">
          <Disclosure name="calculation" panel={panel} setPanel={setPanel}>See calculation</Disclosure>
          {!q.accepted && !recoverable && !stale && !passes && minimumPrice !== null &&
            <button className="primary" disabled={!!busy} onClick={() => startEdit('price', minimumPrice)}>Use {formatUSD(minimumPrice, true)}</button>}
        </div>
      </div>
      {panel === 'calculation' && <section className="qr-detail" id="quote-calculation">
        <h3>How the margin is calculated</h3>
        <p>Margin = (price − cost) ÷ price</p>
        {margin !== null && <p>({formatUSD(price)} − {formatUSD(q.cost)}) ÷ {formatUSD(price)} = {marginText(margin)}</p>}
        <p>{requirement(q)}. {minimumPrice !== null ? 'The lowest eligible price is ' + formatUSD(minimumPrice) + '.' : ''}</p>
        <p className="muted">The rule checks the exact margin before rounding it for display.</p>
      </section>}
      {panel === 'source' && <Source q={q} lead={lead} stale={stale} busy={busy} editing={edit || recoverable} go={go} act={act}/>}
    </section>

    {!edit && !q.approved && q.generated && <ScopeCheck key={'compare-' + q.version} quote={q} onRestore={showEdit ? () => {
      startEdit('body')
      setEdit(prev => ({...prev,body:q.brief}))
    } : undefined}/>}
    <section className="card qr-article" aria-label="Customer proposal">
      <div className="between">
        <h2><FileText size={18}/>Proposal text</h2>
        {showEdit && <div className="row">
          {!canExport&&<button className="ghost qr-edit" ref={exportButton} disabled={!!busy}
            onClick={()=>setExportVersion(q.version)}>Preview PDF</button>}
          {q.lines?.length ? <button disabled={!!busy} className="ghost qr-edit" onClick={() => startEdit('lines')}>Edit lines</button> :
            <button disabled={!!busy} className="ghost qr-edit" onClick={() => startEdit('add')}><Plus size={15}/>Add line</button>}
          <button disabled={!!busy} className="ghost qr-edit" onClick={() => startEdit('body')}><Pencil size={14}/>Edit text</button>
        </div>}
      </div>
      {edit ? <>
        <label htmlFor="qr-body" className="muted">The PDF includes this text and the price. Keep internal costs and notes out.</label>
        <textarea id="qr-body" ref={textField} rows={7} maxLength={BODY_LIMIT} disabled={!!busy}
          value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })}/>
      </> : <p className="qr-copy">{q.body}</p>}
      {edit ? <LineEditor edit={edit} setEdit={setEdit} calculation={calculation} touched={touched} busy={busy}/> : <LineItems quote={q}/>}
      {!edit&&<Adjustments quote={q}/>}
      <div className="between qr-total"><span>Proposal total · USD</span>
        <b>{formatUSD(edit?(calculation.error?null:calculation.amounts.total):proposalTotals(q).total)}</b>
      </div>
    </section>

    {edit ? <section className="qr-actions stack" aria-label="Review edits">
      {touched && error && <div role="alert" id="qr-error" className="qr-error">{error}</div>}
      {changed && <div>
        <b>Unsaved change</b>
        {price !== edit.base.price && <span> · {formatUSD(edit.base.price)} → {formatUSD(price)} · {marginText(margin)} margin</span>}
        <p className="muted">{checkpointed ? 'Private draft saved on this device.' : 'Saving private draft…'}</p>
        {edit.body.trim() !== edit.base.body && <p>Proposal text changed.</p>}
        {!!linesChanged && <p>{edit.lines.length ? 'Line items changed.' : 'Line items removed. Only the proposal price will appear.'}</p>}
        {!!adjustmentsChanged&&!calculation.error&&<p>Discount or tax changed. Check the proposal total.</p>}
        {edit.base.approved && <p>Saving this revision clears the previous draft approval and any pending practice review.</p>}
      </div>}
      {discard ? <div className="between"><b>Discard your unsaved changes?</b>
        <div className="row"><button autoFocus onClick={() => setDiscard(false)}>Keep editing</button>
          <button className="danger" onClick={cancel}>Discard changes</button></div>
      </div> : <div className="between">
        <button disabled={!!busy} onClick={() => changed ? setDiscard(true) : cancel()}>Cancel</button>
        <div className="row">
          {!changed && <span className="muted">Change the price, proposal text or line items first.</span>}
          <button className="primary" disabled={!!busy || !changed || conflict || q.accepted} onClick={save}>
            {busy === 'quote.save' ? 'Saving…' : 'Save revised draft'}</button>
        </div>
      </div>}
    </section> : recoverable ? <p className="muted">Review or discard the private draft to continue.</p> : canExport ?
      <section className="between qr-actions">
        <span className="muted">{q.accepted ? 'Accepted' : 'Approved'} · {when(q.acceptedAt || q.approvedAt)}</span>
        <button className="primary" ref={exportButton} onClick={() => setExportVersion(q.version)}><Download size={16}/>Export PDF…</button>
      </section> :
      <section className="qr-actions stack">
        {needsReview && !issue && <div className="notice stack">
          <div><b>Check the draft against the original brief</b><p className="qr-copy">{q.brief || 'No brief supplied.'}</p></div>
          <span className="muted">Check amounts, promises and dates. A payment term or offer expiry can be mistaken for a delivery deadline.</span>
          <label className="qr-check">
            <input type="checkbox" checked={confirmedVersion === q.version} onChange={e => setConfirmedVersion(e.target.checked ? q.version : null)}/>
            I checked the terms and amounts in the customer copy against the brief and price.
          </label>
        </div>}
        <div className="between">
          <span className="muted">{issue || 'Approval applies only to this draft. Nothing will be sent.'}</span>
          <button className="primary" disabled={!!busy || !!issue || (needsReview && confirmedVersion !== q.version)}
            onClick={() => act('quote.approve', { reviewedText: confirmedVersion === q.version })}>
            {busy === 'quote.approve' ? 'Approving…' : 'Approve draft'}</button>
        </div>
        {!q.approved&&<DraftDecision key={'decision-'+q.version} q={q} org={org} run={run} go={go}
          edit={body=>{startEdit('body');if(body)setEdit(prev=>({...prev,body}))}} busy={!!busy}/>}
      </section>}
    {!edit&&!recovery&&<PracticeDelivery key={'delivery-'+q.version} q={q} org={org} go={go} run={run} eligible={canExport}/>}
    {!org.sample && !edit && !recovery && ((!q.accepted && !org.paused && !stale) || org.jobs.some(j => !j.revision && j.review?.quoteId === q.id)) &&
      <SecondReview key={q.version} q={q} org={org} go={go} run={run}/>}
  </div>
}
