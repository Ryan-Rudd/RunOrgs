import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChartColumn, ChevronRight,
  CircleDollarSign, ClipboardList, ContactRound, FileText, FolderKanban, Headphones,
  Landmark, Megaphone, Package, Plus, Search, ShoppingBag, TrendingUp, Upload,
  UserRound, Wallet, Wrench
} from 'lucide-react'
import './Business.css'
import {proposalTotals} from '../service/quote.mjs'
import {BusinessContext,money,date} from './BusinessActions'
import {LeadContext} from './BusinessCRM'
import {ProjectWork} from './BusinessProjects'
import {InvoiceActions,OrderActions,Breakdown} from './BusinessBilling'
import { LeadList } from './LeadList'
import { defaultLeadView } from '../service/leadViews.mjs'

const groups = [
  ['Sales', [
    ['crm', 'Leads', ContactRound, 'Find a contact or import a list.'],
    ['pipeline', 'Pipeline', TrendingUp, 'Follow open opportunities and forecasts.'],
    ['quotes', 'Proposals', FileText, 'Review prices and record acceptance.'],
    ['orders', 'Orders', ShoppingBag, 'Start work from accepted proposals.']]],
  ['Operations', [
    ['projects', 'Projects', FolderKanban, 'Track a milestone and its owner.'],
    ['stock', 'Purchasing and stock', Package],
    ['support', 'Support', Headphones],
    ['repair', 'Repair orders', Wrench]]],
  ['Finance', [
    ['invoices', 'Invoices', CircleDollarSign, 'Local drafts. Nothing posted or sent.'],
    ['accounting', 'Accounting', Landmark],
    ['payroll', 'Payroll', Wallet],
    ['reports', 'Reports', ChartColumn]]],
  ['Company', [
    ['marketing', 'Marketing', Megaphone],
    ['calendar', 'Calendar', CalendarDays],
    ['hr', 'Personnel', UserRound],
    ['knowledge', 'Knowledge', BookOpen], ['files', 'Files', FileText]]]
]
const modules = Object.fromEntries(groups.flatMap(([, items]) => items.map(([key, ...values]) => [key, values])))
const kinds = {deal: 'pipeline', acceptance:'quotes', order:'orders', invoice:'invoices', project:'projects'}
const fields = {company:'Company', contact:'Email', brief:'Brief', cost:'Cost', price:'Proposed price', source:'Source', due:'Due date'}
const decimal = value => value == null ? '' : (value / 100).toFixed(2)
const cents = value => value === '' ? null : Math.round(Number(value) * 100)
const pair = r => ({id:r.id,version:r.version})
const display = (field,value) => ['price','cost'].includes(field) ? money(value) : value || '—'
const match = (query,...fields) => fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
const recent = (a,b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')

const draftTypes = {
  lead:['crm','Lead'], deal:['pipeline','Opportunity'], project:['projects','Milestone'],
  invoice:['orders','Invoice'], accept:['quotes','Acceptance note'],
  receipt:['invoices','Payment note'], matchReceipt:['invoices','Statement match'],
  correctReceipt:['invoices','Payment correction']
}
function draftsFor(org) {
  return Object.entries(org.drafts || {}).filter(([key,d])=>key.startsWith('business.') && d?.companyId===org.id && draftTypes[d.type])
    .map(([key,d])=>({...d,key})).sort(recent)
}
function original(org,draft) {
  if (!draft.id && draft.type === 'project') {
    const order = org.records.find(r=>r.id===draft.orderId && r.kind==='order')
    if (!order) return null
    return {orderId:order.id,company:order.company}
  }
  if (!draft.id) return {}
  const source = draft.type === 'lead' ? org.leads : draft.type === 'accept' ? org.quotes : org.records
  const item = source.find(r=>r.id===draft.id)
  if (!item || draft.version !== item.version) return null
  return draft.receiptId ? {...item,receiptId:draft.receiptId} : item
}

function Conflict({draft,org,run,resume}) {
  const lead=draft.type==='lead' && org.leads.find(l=>l.id===draft.id)
  const canEdit=lead&&!lead.archived&&!org.quotes.some(q=>q.leadId===lead.id&&q.accepted)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function reapply(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const selected=new FormData(e.currentTarget).getAll('field')
    try {
      const recovery=await run('business.rebaseLead',{...pair(lead),companyId:org.id,draftVersion:draft.version,
        updatedAt:draft.updatedAt,fields:selected})
      resume({type:'lead',item:lead,recovery})
    } catch(err) {setError(err.message);setBusy(false)}
  }
  const changed=Object.entries(draft.values).filter(([k,value])=>!lead ||
    (['price','cost'].includes(k)?decimal(lead[k]):lead[k]||'')!==value)
  return <details>
    <summary>{lead?'Compare changes · Draft from v'+draft.version+' and saved v'+lead.version:'The original record changed. Review your earlier edits.'}</summary>
    <form className="stack" onSubmit={reapply}>
      {changed.map(([key,value])=><label key={key} className="biz-compare">
        {canEdit&&<input type="checkbox" name="field" value={key}/>}
        <span><strong>{fields[key] || key}</strong>
          {lead&&<small>Current · {display(key,lead[key])}</small>}
          Draft · {value || 'Blank'}</span>
      </label>)}
      {!changed.length && <p>The saved values already match this draft.</p>}
      {canEdit && !!changed.length && <>
        <small>Checked fields replace the current values in your private draft. Save the lead separately after review.</small>
        <button disabled={busy}>Reapply selected fields</button>
      </>}
      {error && <p role="alert">{error}</p>}
    </form>
  </details>
}

export function Business(props) {
  const area = props.route.view === 'leads' ? 'crm' : props.route.view === 'modules' ? props.route.id : ''
  return <BusinessContext.Provider value={props}>
    <Workspace key={[props.org.id,area,props.route.recordId].join('/')} {...props} area={area}/>
  </BusinessContext.Provider>
}

function SearchBox({value, change, label}) {
  return <label className="biz-search"><Search aria-hidden size={16}/><input type="search" aria-label={label} placeholder={label} value={value} onChange={e => change(e.target.value)}/></label>
}

function Directory({org, go}) {
  const [query,setQuery] = useState('')
  const waiting = [...new Set(draftsFor(org).map(d=>draftTypes[d.type][0]))]
  const filtered = groups.map(([label,items]) => [label,items.filter(([id,title]) => match(query,id,title))]).filter(([,items]) => items.length)
  const records = [
    ...org.leads.filter(l=>!l.archived).map(l => ({...l,title:l.company,where:'crm'})),
    ...org.quotes.map(q => ({...q,title:q.company,where:'quotes',quote:true})),
    ...org.records.map(r => ({...r,where:kinds[r.kind] || r.kind}))
  ].filter(r => modules[r.where] && match(query,r.title,r.company,r.contact,r.externalId,r.id)).sort(recent).slice(0,5)
  const open = id => id === 'files' ? go('files') : id === 'crm' ? go('leads') : go('modules',id)
  return <div className="page biz">
    <div className="between"><h1>Business</h1><SearchBox value={query} change={setQuery} label="Find a tool or record"/></div>
    {!query && <div className="biz-top">
      <button onClick={() => open('crm')}><ContactRound size={19}/><span><strong>Leads</strong><small>{org.leads.length || 'Add your first'} {org.leads.length > 1 ? 'contacts' : 'contact'}</small></span><ChevronRight size={16}/></button>
      <button onClick={() => open('quotes')}><FileText size={19}/><span><strong>Proposals</strong><small>{org.quotes.filter(q=>!q.approved).length} awaiting review</small></span><ChevronRight size={16}/></button>
    </div>}
    {!!waiting.length && !query && <div className="biz-actions"><strong>Continue editing</strong>
      {waiting.map(id=><button key={id} onClick={()=>open(id)}>{modules[id][0]}</button>)}
    </div>}
    {records.length > 0 && <section><h2>{query ? 'Matching records' : 'Recent records'}</h2><div className="biz-list">
      {records.map(r => <button key={r.id} className="biz-open" onClick={() => r.quote ? go('quote',r.id) : r.where === 'crm' ? go('leads', r.id) : r.kind==='acceptance' ? go('quote',r.quoteId) : go('modules',r.where,{recordId:r.id})}>
        <span>{r.title}</span><small>{modules[r.where][0]}</small><ChevronRight size={15}/></button>)}
    </div></section>}
    <div className="biz-directory">
      {filtered.map(([title,items]) => <section key={title}><h2>{title}</h2>
        {items.map(([id,label,Icon]) => <button key={id} className="biz-tool" onClick={() => open(id)}><Icon size={17} aria-hidden/>{label}</button>)}
      </section>)}
    </div>
    {!records.length && !filtered.length && <p role="status">No matches in this company. Try another name.</p>}
    <p className="biz-note">Local records only. No messages, account postings or payments.</p>
  </div>
}

function Workspace({org, route, go, run, notify, area}) {
  const [leadList,setLeadList] = useState({criteria:defaultLeadView,id:''})
  const [query,setQuery] = useState('')
  const [filter,setFilter] = useState('')
  const [sort,setSort] = useState('Recent')
  const [selected,setSelected] = useState(route.view === 'leads' ? route.id : '')
  useEffect(() => { if (route.view === 'leads') setSelected(route.id || '') },[route.id,route.view])
  const [sub,section] = useState('')
  const [editor,setEditor] = useState(null)
  const [focused,focus] = useState(route.recordId || '')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const openingButton = useRef()
  const pending = useRef(false)
  const panel = useRef()
  useEffect(() => {
    if (editor) {
      const first = panel.current?.querySelector('input:not([type="hidden"]),textarea,select')
      const heading = panel.current?.querySelector('h1')
      if (first && first.type !== 'checkbox') first.focus()
      else heading?.focus()
    }
  }, [editor])
  if (!area || !modules[area]) return <Directory org={org} go={go}/>
  const [title,,summary] = modules[area]
  const records = org.records
  const linked = (kind, field, id) => records.find(r => r.kind === kind && r[field] === id)
  const lead = org.leads.find(l => l.id === selected || l.mergedIds?.includes(selected))
  const collection = area === 'crm' ? org.leads : area === 'quotes' ? org.quotes : records.filter(r => kinds[r.kind] === area)
  const all = focused ? collection.filter(r=>r.id===focused) : collection
  const unfinished = draftsFor(org).filter(d=>draftTypes[d.type][0]===area || (area==='orders' && d.type==='project' && !d.id))
  const open = (type,item = {}) => {
    const recovery = unfinished.find(d=>d.type===type && d.id===item.id &&
      (!item.orderId || type!=='project' || item.orderId===d.orderId) && d.receiptId===item.receiptId)
    if (recovery && !original(org,recovery)) {
      notify('The source changed. Review the earlier draft first.')
      return
    }
    openingButton.current = document.activeElement
    setError('')
    setEditor({type,item,recovery})
  }
  const close = () => {
    if (pending.current) return
    setEditor(null)
    setError('')
    requestAnimationFrame(() => openingButton.current?.isConnected && openingButton.current.focus())
  }
  const save = async (type, data, message) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const result = await run('business.' + type,{...data,companyId:org.id})
      if (area === 'crm' && type==='deal') {
        go('modules','pipeline',{recordId:result.id})
      } else if (area === 'crm') {
        setSelected(result.id)
        section('')
      } else if (type==='project' && (area==='orders'||focused)) go('modules','projects',{recordId:result.id})
      else if (type==='invoice') go('modules','invoices',{recordId:result.id})
      setEditor(null)
      setQuery('')
      setFilter('')
      notify(message)
    } catch (err) {
      setError(err.message || 'Could not save. Review the record and try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const status = item => area === 'quotes' ? item.accepted ? 'Accepted' : item.approved ? 'Approved' : 'Draft'
    : area === 'crm' ? item.suppressed ? 'Suppressed' : 'Active' : item.status
  const items = all.filter(r => (!filter || status(r) === filter) && match(query,r.company,r.title,r.contact,r.externalId,r.id,r.owner,r.source,r.description,r.brief))
    .sort(sort === 'Recent' ? recent : sort === 'Due' ? (a,b) => (a.due || 'z').localeCompare(b.due || 'z') : (a,b) => a.company.localeCompare(b.company))
  const choices = [...new Set(all.map(status))]
  const empty = {
    crm:['No leads yet','Add one contact or import a CSV to start a proposal.'],
    quotes:['No proposals yet','Select a lead to assign the first draft.', 'View leads','crm'],
    pipeline:['No opportunities yet','Choose a lead and record why it qualifies.', 'View leads','crm'],
    orders:['No confirmed orders','Open an approved proposal and record customer acceptance first.', 'View proposals','quotes'],
    projects:['No projects yet','Start a project from a confirmed order.', 'View orders','orders'],
    invoices:['No invoice drafts','Open a confirmed order to prepare one draft.', 'View orders','orders']
  }[area]
  const details = area === 'crm' && !!lead
  const missing = !details ? [] : [
    !lead.brief?.trim() && 'brief', !lead.source?.trim() && 'cost source',
    lead.cost == null && 'cost', !lead.price && 'proposed price'
  ].filter(Boolean)
  const locked = details && (lead.archived || org.quotes.some(q => q.leadId === lead.id && q.accepted))
  const titlebar = <div>
    <button className="ghost biz-back" onClick={() => details ? setSelected('') : go('business')}><ArrowLeft size={15}/>{details ? 'Leads' : 'Business'}</button>
    <div className="between"><h1>{details ? lead.company : title}</h1>
      {!details && area === 'crm' && <div className="row">
        {!org.sample && <button onClick={() => go('import')}><Upload size={15}/>Import CSV</button>}
        <button className="primary" onClick={() => open('lead')}><Plus size={16}/>New lead</button>
      </div>}
      {area === 'pipeline' && org.leads.length > 0 && <button className="primary" onClick={() => open('deal')}><Plus size={16}/>New opportunity</button>}
    </div>
    {!details && <p className="muted">{summary}</p>}
    {focused && <div className="row"><button className="text-link" onClick={()=>focus('')}>Show all {title.toLowerCase()}</button></div>}
    {unfinished.map(d=>{
      const item = original(org,d)
      const name = d.values.company || d.values.title || item?.company
      return <section key={d.key} className="notice">
        <div className="between">
          <span>{draftTypes[d.type][1]} draft{name ? ' · '+name : ''}</span>
          {item ? <button onClick={()=>open(d.type,item)}>Resume editing</button> :
          <button className="danger" onClick={()=>run('business.discard',d).catch(()=>{})}>Discard old draft</button>}
        </div>
        {!item && <Conflict draft={d} org={org} run={run} resume={setEditor}/>}
      </section>
    })}
  </div>
  if (editor) return <div className="narrow biz" ref={panel}>
    <Editor {...{...editor,org,busy,error,save,close,run}} />
  </div>
  if (details) return <div className="page biz">{titlebar}
    <div className="biz-actions">
      {!org.sample && !lead.archived && !missing.length && <button className="primary" onClick={() => go('assign',lead.id)}>Assign work <ArrowRight size={15}/></button>}
      {!locked && <button className={missing.length ? 'primary' : undefined} onClick={() => open('lead',lead)}>Edit lead</button>}
      <button onClick={() => go('modules','pipeline')}>Pipeline</button>
    </div>
    {org.sample ? <small>Offline example · Live assignments are unavailable.</small> :
      !!missing.length && <p className="notice">Complete these fields before assigning a proposal — {missing.join(', ')}.</p>}
    {lead.archived ? <small>Archived · Restore this lead before editing or assigning.</small> : locked && <small>This lead is locked to preserve an accepted proposal.</small>}
    <small>{lead.externalId || lead.id} · v{lead.version}</small>
    <div className="card">
      <h2>Contact and pricing</h2>
      <dl className="biz-facts">
        {Object.entries(fields).slice(1).map(([k,label]) => <div key={k}><dt>{label}</dt><dd>{display(k,lead[k])}</dd></div>)}
        {lead.origin && <div><dt>Imported from</dt><dd>{lead.origin.name} · Row {lead.origin.row}</dd></div>}
        <div><dt>Marketing</dt><dd>{lead.suppressed ? 'Suppressed' : 'No consent inferred'}</dd></div>
      </dl>
      <div className="biz-actions">
        {!lead.suppressed && !lead.archived && <button onClick={() => open('suppress', lead)}>Suppress outreach</button>}
        {!locked && org.leads.length > 1 && <button onClick={() => open('merge',lead)}>Review duplicate</button>}
      </div>
    </div>
    <LeadContext key={lead.id} {...{lead,sub,open}}/>
    <section><h2>Proposals</h2>
      {org.quotes.filter(q=>q.leadId === lead.id).map(q => <button key={q.id} className="biz-open" onClick={()=>go('quote',q.id)}>
        <span>{q.company} · v{q.version}</span><small>{money(proposalTotals(q).total)}</small><ChevronRight size={15}/></button>)}
      {!org.quotes.some(q=>q.leadId===lead.id) && <p className="muted">No proposals for this lead yet.</p>}
    </section>
    {!!lead.history?.length && <details><summary>Earlier versions ({lead.history.length})</summary>
      {[...lead.history].reverse().map(h => <p key={h.at}>v{h.before.version} · {h.before.company} · {h.before.contact} · {money(h.before.price)}{h.merged && ' · Merged ' + h.merged.company}</p>)}
    </details>}
  </div>

  if (area === 'crm' && (all.length || org.leadViews?.length)) return <div className="page biz">{titlebar}
    <LeadList {...{org,run,notify}} state={leadList} update={setLeadList}
      editLead={row=>open('lead',row)}
      open={(id,part='')=>{setSelected(id);section(part)}}/>
  </div>

  const forecast = all.filter(r=>['Qualified','Proposal'].includes(r.status)).reduce((sum,r)=>sum + r.value*r.probability,0)
  return <div className="page biz">{titlebar}
    {area === 'pipeline' && !focused && all.length > 0 && <div className="biz-metric"><span>Open forecast</span><strong>{money(Math.round(forecast/100))}</strong><small>Value × probability, before billing</small></div>}
    {!focused && all.length > 0 && <div className="biz-controls">
      <SearchBox value={query} change={setQuery} label={'Search ' + title.toLowerCase()}/>
      <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter by status">
        <option value="">All statuses</option>{choices.map(c=><option key={c}>{c}</option>)}
      </select>
      <select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort by"><option>Recent</option><option>Company</option>
        {['projects','crm','invoices'].includes(area) && <option>Due</option>}
      </select>
    </div>}
    {!all.length && focused ? <p role="alert">This record is unavailable in this company. Open the list to check the current records.</p> :
    !all.length ? <div className="biz-empty"><ClipboardList size={26}/><h2>{empty[0]}</h2><p>{empty[1]}</p>
      {empty[2] && <button onClick={() => empty[3] === 'crm' ? go('leads') : go('modules',empty[3])}>{empty[2]}</button>}
    </div> : !items.length ? <p>No matching records. <button onClick={()=>{setQuery(''); setFilter('')}}>Clear filters</button></p> :
    <div className="biz-list">{items.map(r => {
      const order = linked('order','quoteId',r.id)
      const proposal = org.quotes.find(q=>q.leadId===r.leadId && !q.accepted)
      const party = org.leads.find(l=>l.id===r.leadId)
      const acceptance = linked('acceptance','quoteId',r.id)
      return <article key={r.id} className="biz-record">
        <div className="between"><strong>{r.title || r.company}</strong><span>{status(r)} · v{r.version}</span></div>
        {area === 'quotes' && <>
          <p>{money(proposalTotals(r).total)} · {r.brief || 'Proposal draft'}</p>
          {acceptance && <p>Accepted {date(acceptance.date)} · {acceptance.evidence}</p>}
          <div className="biz-actions"><button onClick={()=>go('quote',r.id)}>Review proposal</button>
            {r.approved && !r.accepted && <button onClick={()=>open('accept',r)}>Record acceptance</button>}
            {r.accepted && !order && <button onClick={()=>open('order',r)}>Prepare order</button>}
            {order && <button onClick={()=>go('modules','orders',{recordId:order.id})}>View order</button>}
          </div></>}
        {area === 'pipeline' && <>
          <p>{money(r.value)} · {r.probability}% · {r.owner}</p><p>{r.reason}</p>
          <div className="biz-actions">
            <button onClick={()=>open('deal',r)}>{['Lost','Won'].includes(r.status) ? 'Reopen' : 'Edit opportunity'}</button>
            <button onClick={()=>go('leads',r.leadId)}>View lead</button>
            {['Qualified','Proposal'].includes(r.status) && (proposal
              ? <button onClick={()=>go('quote',proposal.id)}>Open proposal</button> :
                !org.sample && party && !party.archived && <button onClick={()=>go('assign',r.leadId)}>Prepare quote</button>)}
          </div></>}
        {area === 'orders' && <OrderActions record={r} open={open}/>}
        {area === 'invoices' && <InvoiceActions record={r} open={open}/>}
        {area === 'projects' && <ProjectWork record={r} open={open}/>}
        {!!r.history?.length && <details><summary>Previous versions</summary>{[...r.history].reverse().map(h=><p key={h.version}>v{h.version} · {h.status} · {h.owner || h.company} · {h.due || money(h.value ?? h.total)} · {h.reason || h.notes}</p>)}</details>}
      </article>
    })}</div>}
  </div>
}

function Editor({type,item,org,save,close,error,busy,run,recovery}) {
  const restored = recovery?.values || {}
  const [draftState,setDraftState] = useState(recovery ? 'Restored a local draft. Review before saving.' : '')
  const sequence = useRef(0)
  const receipt = item.receipts?.find(row=>row.id===item.receiptId)
  const scope = {companyId:org.id,type,id:item.id,version:item.version,orderId:item.orderId,receiptId:item.receiptId}
  const canRecover = !!draftTypes[type]
  const change = e => {
    setDirty(true)
    setDiscard(false)
    if (!canRecover || e.target.name==='confirmed') return
    const values = Object.fromEntries(new FormData(e.currentTarget))
    delete values.confirmed
    const n = ++sequence.current
    setDraftState('Saving local draft…')
    run('business.stash',{...scope,values}).then(()=>{
      if (sequence.current===n) setDraftState('Draft saved in this company. No action taken.')
    }).catch(()=>{
      if (sequence.current===n) setDraftState('Could not save a recovery copy. Stay here and retry.')
    })
  }
  const remove = async () => {
    try {
      if (canRecover) await run('business.discard',scope)
      close()
    } catch { setDraftState('Could not discard. Try again.') }
  }
  const [other,setOther] = useState(null)
  const [stage,setStage] = useState(restored.stage || (['Won','Lost'].includes(item.status) ? 'Qualified' : item.status || 'Qualified'))
  const [dirty,setDirty] = useState(!!recovery)
  const [receiptAmount,changeAmount] = useState(restored.amount || '')
  const orderApproval=type==='order' && org.records.find(r=>r.id===item.acceptanceId)
  const [discard,setDiscard] = useState(false)
  const action = {
    lead:[item.id ? 'Edit lead' : 'New lead','Save lead','Lead saved.'],
    suppress:['Suppress marketing outreach','Suppress outreach','Marketing outreach suppressed.'],
    merge:['Review duplicate','Merge leads','Leads merged. Earlier versions retained.'],
    deal:[item.id ? 'Update opportunity' : 'New opportunity','Save opportunity','Opportunity saved. Forecast updated.'],
    accept:['Record customer acceptance','Record acceptance','Acceptance recorded. No order created.'],
    order:['Confirm order','Confirm order','Order saved. Open Orders to start work or draft an invoice.'],
    invoice:['Prepare invoice','Save invoice draft','Invoice draft saved. Nothing posted or sent.'],
    receipt:['Record a reported payment','Save payment note','Payment note saved. No funds moved.'],
    matchReceipt:['Match a statement line','Save manual match','Manual match saved. No posting.'],
    correctReceipt:['Correct a payment note','Remove from balance','Payment note reversed. History retained.'],
    project:[item.id ? 'Edit milestone' : item.addTo||restored.addTo ? 'Add milestone':'New project','Save milestone','Milestone saved.']
  }[type]
  const submit = e => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = Object.fromEntries(form.entries())
    if (item.id) Object.assign(data, pair(item))
    if (type === 'lead') Object.assign(data,{cost:cents(data.cost), price:cents(data.price),currency:'USD'})
    if (type === 'merge') {
      if (!other) return
      Object.assign(data,{otherId:other.id,otherVersion:other.version,fields:form.getAll('fields')})
    }
    if (type === 'deal') Object.assign(data,{value:cents(data.value),probability:Number(data.probability),stage})
    if (type === 'project') data.orderId = item.orderId
    if (item.receiptId) data.receiptId = item.receiptId
    if (type === 'receipt') data.amount = cents(data.amount)
    if (['accept','receipt','matchReceipt','correctReceipt'].includes(type)) data.confirmed = form.has('confirmed')
    save(type,data,action[2])
  }
  const cancel = () => dirty ? setDiscard(true) : close()
  const input = (name,label,options={}) => <label className="field">{label}
    <input name={name} {...options} defaultValue={restored[name] ?? options.defaultValue ?? item[name] ?? ''}/></label>
  const amount = (name,label,required=false) => input(name,label,{type:'number',min:name === 'price' ? 0.01 : 0,max:999999.99,step:'0.01',inputMode:'decimal',defaultValue:decimal(item[name]),required})
  const note = (name,label,required=false,maxLength=500) => <label className="field">{label}
    <textarea name={name} rows={3} defaultValue={restored[name] ?? item[name] ?? ''} required={required} maxLength={maxLength}/></label>
  const dateField = (name,label,required=false) => input(name,label,{type:'date',required})
  const reopening = ['Won','Lost'].includes(item.status)
  return <form className="stack" onSubmit={submit} onChange={change} onKeyDown={e=>{
    if (e.key === 'Escape' && !busy) discard ? setDiscard(false) : cancel()
  }}>
    <h1 tabIndex={-1}>{action[0]}</h1>
    {type !== 'lead' && item.company && <p className="muted">{item.company}{['order','accept'].includes(type) ? ' · Proposal v' + item.version + ' · ' + money(proposalTotals(item).total) : ''}</p>}
    <fieldset className="stack" disabled={busy}>
      {type === 'lead' && <>
        {input('company','Company',{required:true,maxLength:120})}
        {input('contact',item.externalId ? 'Email (optional)' : 'Email',{type:'email',required:!item.externalId,maxLength:254})}
        {note('brief','Proposal brief',false,4000)}
        <div className="biz-two">{amount('cost','Cost (USD)')}{amount('price','Proposed price (USD)')}</div>
        {input('source','Cost source',{maxLength:500,placeholder:'Document or estimate reference'})}
        {dateField('due','Draft due date')}
        {item.id && org.quotes.some(q=>q.leadId===item.id) && <p className="notice">Changing this lead invalidates prior draft approvals. Review the updated source before approval.</p>}
      </>}
      {type === 'suppress' && <p>Keep this contact out of marketing audiences. This restriction remains after merging. No messages will be sent.</p>}
      {type === 'merge' && <>
        <label className="field">Compare with
          <select aria-label="Compare with" required defaultValue="" onChange={e=>setOther(org.leads.find(l=>l.id===e.target.value))}>
            <option value="">Choose another lead</option>{org.leads.filter(l=>l.id!==item.id&&!l.archived).map(l=><option key={l.id} value={l.id}>{l.company} · {l.contact || l.externalId}</option>)}
          </select>
        </label>
        {other && <div key={other.id} className="stack">
          <p>Keep {item.company} · {item.externalId || item.id} as the original. Check a value to replace it with the second lead’s entry.</p>
          {Object.entries(fields).filter(([k])=>item[k] !== other[k]).map(([k,label])=><label key={k} className="biz-compare">
            <input type="checkbox" name="fields" value={k}/><span><strong>{label}</strong><small>Current · {display(k,item[k])}</small>Use · {display(k,other[k])}</span>
          </label>)}
          <p className="notice">The second lead leaves the list. Suppression and history are kept. Any prior approval will expire. There is no automatic undo.</p>
        </div>}
      </>}
      {type === 'deal' && <>
        {item.id ? <input type="hidden" name="leadId" value={item.leadId}/> : <label className="field">Lead<select aria-label="Lead" required name="leadId" defaultValue={restored.leadId || item.leadId || ""}>
          <option value="">Select a lead</option>{org.leads.filter(l=>!l.archived).map(l=><option key={l.id} value={l.id}>{l.company} · {l.contact || l.externalId}</option>)}
        </select></label>}
        {input('owner','Salesperson',{required:true,maxLength:120,defaultValue:item.owner || 'Owner'})}
        <div className="biz-two">{amount('value','Value (USD)',true)}
          {input('probability','Probability (%)',{type:'number',min:0,max:100,step:1,required:true,defaultValue:item.probability ?? 50})}
        </div>
        {item.id && !reopening ? <label className="field">Stage<select aria-label="Stage" name="stage" value={stage} onChange={e=>setStage(e.target.value)}>
          {['Qualified','Proposal','Won','Lost'].map(x=><option key={x}>{x}</option>)}
        </select></label> : <p>{reopening ? 'Reopen as Qualified. This will not change signed work.' : 'Starts in Qualified.'}</p>}
        {stage === 'Won' && <p className="notice">Requires matching customer acceptance. Removes the value from the forecast without posting revenue.</p>}
        {note('reason','Reason for this stage',true)}
      </>}
      {type === 'accept' && <>
        <details><summary>Review exact proposal</summary><p className="biz-body">{item.body}</p></details>
        {dateField('date','Acceptance date',true)}
        {note('evidence','Reference to signed document or written confirmation',true)}
        <label className="biz-compare"><input type="checkbox" name="confirmed" required/><span>I verified that this customer accepted this exact version and price.</span></label>
        <p className="notice">This locks the proposal and its source lead. No email, invoice or order will be created.</p>
      </>}
      {type === 'order' && <><p>{item.brief}</p>
        <Breakdown totals={proposalTotals(item)} total={proposalTotals(item).total}/>
        <p>Acceptance · {orderApproval?.evidence} · {date(orderApproval?.date)}</p>
        <details><summary>Review accepted terms</summary><p className="biz-body">{item.body}</p></details>
        <p>Save one local order for this accepted scope. You’ll choose separately whether to start a project or prepare an invoice.</p></>}
      {type === 'invoice' && <>
        <p>{item.description}</p><Breakdown totals={item.totals} total={item.total}/>
        {dateField('due','Payment due date',true)}
        <p>One active draft per order. Only accepted totals carry over. No tax filing or posting. No invoice will be delivered.</p>
      </>}
      {['receipt','matchReceipt','correctReceipt'].includes(type) && <>
        <p className="notice">Owner report only · No bank access, posting, charge or refund. Use references without account or card numbers.</p>
        {type === 'receipt' ? <>
          <strong>Remaining on draft · {money(item.reportedRemaining ?? item.total)}</strong>
          <label className="field">Received (USD)<input name="amount" type="number" required min="0.01" step="0.01" max={decimal(item.reportedRemaining ?? item.total)}
            value={receiptAmount} onChange={e=>changeAmount(e.target.value)}/></label>
          {receiptAmount && <p role="status">Remaining after allocation · {money((item.reportedRemaining ?? item.total)-cents(receiptAmount))}</p>}
          {dateField('date','Date received',true)}
          {input('reference','Unique receipt reference',{required:true,maxLength:120})}
        </> : <strong>{receipt?.reference} · {money(receipt?.amount)} · {date(receipt?.date)}</strong>}
        {type === 'matchReceipt' && input('statement','Unique statement line reference',{required:true,maxLength:120})}
        {type === 'correctReceipt' && <>
          {note('reason','Why is this entry wrong?',true)}
          <p>Remove this amount and any manual match from the totals. The original entry stays visible. Record a replacement separately.</p>
        </>}
        <label className="biz-compare"><input type="checkbox" name="confirmed" required/><span>I checked this {type === 'correctReceipt' ? 'correction' : 'amount and reference'} against my records.</span></label>
      </>}
      {type === 'project' && <>
        <input type="hidden" name="addTo" value={item.addTo || restored.addTo || ''}/>
        <label className="field">Prerequisite<select name="dependsOn" defaultValue={restored.dependsOn ?? item.dependsOn ?? ''}>
          <option value="">None</option>
          {org.records.filter(r=>r.kind==='project'&&r.orderId===item.orderId&&r.id!==item.id).map(r=>
            <option key={r.id} value={r.id}>{r.title} · {r.signedAt?'Signed':'Awaiting sign-off'}</option>)}
        </select></label>
        {input('title','Milestone',{required:true,maxLength:120})}
        {input('owner','Owner',{required:true,maxLength:120,defaultValue:item.owner || 'Owner'})}
        {dateField('due','Due date',true)}
        <label className="field">Status<select aria-label="Status" name="status" defaultValue={restored.status || item.status || 'Planned'}>
          {['Planned','Active','Blocked','Complete'].map(x=><option key={x}>{x}</option>)}
        </select></label>
        {note('notes','Notes (required for blockers or completed work)',false,1000)}
      </>}
      {error && <p role="alert">{error}</p>}
      {draftState && <small role="status">{draftState}</small>}
      {discard ? <div className="biz-actions" role="group" aria-label="Unsaved edits">
        <p>Discard these changes?</p><button type="button" onClick={()=>setDiscard(false)}>Keep editing</button>
        {canRecover && draftState && <button type="button" onClick={close}>Leave draft</button>}
        <button type="button" className="danger" onClick={remove}>Discard</button>
      </div> : <div className="biz-actions">
        <button type="submit" className={type==='merge' ? 'danger' : 'primary'}>{busy ? 'Saving…' : action[1]}</button>
        <button type="button" className="ghost" onClick={cancel}>Cancel</button>
      </div>}
    </fieldset>
  </form>
}
