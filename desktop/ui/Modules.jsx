import React, {useEffect, useRef, useState} from 'react'
import {ArrowLeft, ChevronRight, Plus, Search} from 'lucide-react'
import {moduleFields, moduleCatalog, validateFields, moduleActions, estimateTotals, stockFree, canEditRecord, localReport, holdTimes} from '../service/modules.mjs'
import {ActionFields,extraData,RecordContext,AccountingPanel} from './ModulePanels'
import {chart, audienceRows} from '../service/moduleTools.mjs'
import './Modules.css'

const currency = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'})
const money = cents => currency.format(cents / 100)
const moment = iso => new Date(iso).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'})
const scale = {money: 100, tenths: 10, percent: 100, count: 1}

function displayFields(kind, fields = {}, org) {
  return Object.fromEntries(moduleFields(kind,org).map(({key, type, initial}) => {
    const v = fields[key] ?? initial ?? ''
    return [key, v !== '' && scale[type] ? String(v / scale[type]) : v]
  }))
}
function parseFields(kind, values, org) {
  const input = {...values}
  for (const {type, key, label} of moduleCatalog[kind].fields) {
    const factor = scale[type]
    if (!factor) continue
    const value = values[key]
    const pattern = factor === 1 ? /^\d+$/ : factor === 10 ? /^\d+(\.\d)?$/ : /^\d+(\.\d{1,2})?$/
    if (!pattern.test(value)) throw new Error('Check ' + label + '.')
    input[key] = Math.round(Number(value) * factor)
  }
  return validateFields(kind, input, org)
}

function Input({spec, value, onChange}) {
  const {type, label, max, min, required, values} = spec
  const factor = scale[type]
  const attrs = {value, required, onChange: e => onChange(e.target.value)}
  return <label className={'field' + (type === 'notes' || spec.key === 'title' ? ' mod-wide' : '')}>
    <span>{label}{!required && <small className="muted"> · optional</small>}</span>
    {type === 'choice' ? <select {...attrs}>{values.map(v => <option key={v}>{v}</option>)}</select>
      : type === 'notes' ? <textarea rows={4} {...attrs} maxLength={max}/>
      : factor ? <input type="number" {...attrs} min={min/factor} max={max/factor} step={1/factor} inputMode={factor === 1 ? 'numeric' : 'decimal'}/>
      : <input type={type} {...attrs} maxLength={max}/>}
  </label>
}
function Summary({values}) {
  return <dl className="mod-summary">{values.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  )}</dl>
}

function Metrics({record: r, org}) {
  const f = r.fields
  switch (r.kind) {
    case 'repair': {
      const totals = estimateTotals(f)
      const stock = org.records.filter(s => s.kind === 'stock' && s.status === 'Active' && s.fields.sku === f.sku)
      const available = stock.reduce((n, s) => n + stockFree(s), 0)
      return <>
        <Summary values={[
          ['Labor · ' + f.hours/10 + ' h × ' + money(f.rate), money(totals.labor)],
          ['Part · ' + money(f.cost) + ' + ' + f.markup/100 + '%', money(totals.part)],
          ['Before tax', money(totals.total)]
        ]}/>
        {!!stock.length && <details className="mod-history">
          <summary>Check parts · {f.sku} · {available} free</summary>
          {stock.map(x=><div key={x.id}><strong>{x.fields.location} · {stockFree(x)} free · {money(x.fields.cost)} each</strong>
            <p>{x.onHand} on hand · {x.reserved} reserved · {x.quarantined} quarantined · {x.planned} incoming</p>
            {x.fields.cost!==f.cost && <p>Cost changed. Request new acceptance before reserving.</p>}
          </div>)}
        </details>}
        {r.acceptance && <p>Accepted v{r.acceptance.version} · {money(r.acceptance.total)} · {r.acceptance.reference}</p>}
        {r.orderId && <p>Repair order {r.orderId.slice(0, 11)}</p>}
        {['Open','Reserved','Completed'].includes(r.status) && <p className="notice">{f.sku} · {r.status === 'Reserved' ? '1 unit reserved' : r.status === 'Completed' ? '1 unit used' : available ? available + ' available' : 'Part needed. Plan or receive it in Stock.'}</p>}
      </>
    }
    case 'stock': {
      if (r.onHand == null) return <Summary values={[['Opening units', f.opening], ['At unit cost', money(f.opening * f.cost)]]}/>
      const free = stockFree(r)
      return <>
        <Summary values={[['On hand', r.onHand], ['Reserved', r.reserved], ['Quarantined', r.quarantined], ['Incoming', r.planned], ['Available now', free]]}/>
        {free < f.threshold && <p className="notice">Below the reorder level by {f.threshold - free}. Planned receipts are not available yet.</p>}
      </>
    }
    case 'accounting':
      return <>
        <Summary values={[['Debit · ' + f.debit, money(f.debitAmount)], ['Credit · ' + f.credit, money(f.creditAmount)], ['Difference', money(f.debitAmount-f.creditAmount)]]}/>
        {r.match && <p>Matched locally to {r.match}</p>}
      </>
    case 'marketing':
      if(r.audience) {
        const rows=audienceRows(org,r)
        const excluded=rows.filter(x=>x.exclusion).length
        return <Summary values={[[ 'Linked',rows.length],['Excluded now',excluded],['Eligible today',rows.length-excluded]]}/>
      }
      return <Summary values={[['Candidates', f.total], ['Excluded', f.suppressed + f.unknown], ['Eligible by your count', f.total - f.suppressed - f.unknown]]}/>
    case 'calendar': {
      const fmt = new Intl.DateTimeFormat(undefined, {timeZone: f.zone, dateStyle: 'medium', timeStyle: 'short'})
      const times = r.times ?? holdTimes(f)
      const conflicts = org.records.filter(x => x.kind === 'calendar' && x.id !== r.id && x.status === 'Held'
        && x.times.some(a => times.some(b => a.start < b.end && b.start < a.end)))
      return <div className="mod-details">
        <strong>{times.length === 1 ? 'Local time' : 'Next ' + Math.min(times.length, 3) + ' of ' + times.length} · {f.zone}</strong>
        {times.slice(0, 3).map(t => <p key={t.start}>{fmt.format(new Date(t.start))} – {fmt.format(new Date(t.end))}</p>)}
        {conflicts.map(x => <p className="notice" key={x.id}>Conflicts with {x.title}</p>)}
      </div>
    }
    case 'payroll':
      return <Summary values={[['Missing checks', f.expected - f.checked], ['Open exceptions', f.exceptions]]}/>
    case 'knowledge':
      return <p className="notice">{f.reviewBy < new Date().toISOString().slice(0,10) ? 'Review overdue · Recheck the source before using this note.' : 'Review by ' + f.reviewBy}</p>
    default: return null
  }
}

function Editor({expense,kind, record, org, save, cancel, busy, run, pending, version}) {
  const catalog = moduleCatalog[kind]
  const expenses=kind==='accounting'?chart(org).filter(a=>a.status==='Active'&&a.group==='Expense').map(a=>a.title):[]
  const [values, setValues] = useState(() => ({
    ...displayFields(kind, record?.fields,org),
    ...(expense && !record ? {entryType:'Expense',debit:expenses[0]||''}:{}),
    ...pending?.values
  }))
  const [discarding, setDiscarding] = useState(false)
  const [dirty, setDirty] = useState(false)
  const stored = pending && Object.entries(values).every(([key, value]) => value === pending.values[key])
  const latestRun = useRef(run)
  latestRun.current = run
  useEffect(() => {
    if (!dirty || busy || stored) return
    const timer = setTimeout(() => {
      latestRun.current('modules.checkpoint', {module: kind, id: record?.id, version, values})
        .catch(() => setError('Could not save your changes locally. Keep the editor open.'))
    }, 250)
    return () => clearTimeout(timer)
  }, [dirty, values, busy, stored, kind, record?.id, version])
  function edit(next) { setDirty(true); setDiscarding(false); setValues(next) }
  function requestCancel() {
    if (pending || dirty) setDiscarding(true)
    else cancel()
  }
  const [error, setError] = useState('')
  let preview
  try { preview = parseFields(kind, values, org) } catch { /* Validation is shown on submission. */ }
  function submit(e) {
    e.preventDefault()
    setError('')
    try {
      save(parseFields(kind, values, org))
    } catch (ex) { setError(ex.message) }
  }
  const first = useRef(null)
  useEffect(() => { first.current?.querySelector('input')?.focus() }, [])
  return <form className="card stack mod-pane" ref={first} onSubmit={submit} onKeyDown={e => {
    if (e.key === 'Escape' && !busy) { e.preventDefault(); requestCancel() }
  }}>
    <div className="between">
      <h2>{record ? 'Revise ' + catalog.item : catalog.name}</h2>
      {kind === 'repair' && org.sample && !record && <button type="button" onClick={() => edit({
        title: 'Fleet van V-12', customer: 'Example fleet', complaint: 'No crank', bay: 'Bay 1',
        hours: '2.0', rate: '135', cost: '110', sku: 'ALT-110', markup: '20'
      })}>Use sample values</button>}
    </div>
    {record && record.status !== 'Draft' && <p className="notice">Saving returns this version to Draft. You’ll need to review it again.</p>}
    <div className="mod-fields">
      {moduleFields(kind,org).filter(s=>s.key!=='payee'||values.entryType==='Expense').map(spec => <Input key={spec.key}
        spec={spec.key==='payee'?{...spec,required:true}:spec.key==='debit'&&values.entryType==='Expense'?{...spec,values:expenses}:spec}
        value={values[spec.key]} onChange={v => {
        setError('')
        edit(old => ({...old, [spec.key]: v,
          ...(spec.key==='entryType' && v==='Expense' ? {debit:expenses[0]||'',creditAmount:old.debitAmount}:{}),
          ...(spec.key==='entryType' && v==='Journal'?{payee:''}:{}),
          ...(spec.key==='debitAmount' && old.entryType==='Expense'?{creditAmount:v}:{})
        }))
      }}/>)}
    </div>
    {values.entryType==='Expense' && !expenses.length && <p className="notice">Add an expense account under Accounts &amp; period review first.</p>}
    {record?.audience && <p className="notice">Linked contacts set the counts. Changing the channel or audience name clears those links.</p>}
    {record?.schedule && <p className="notice">Saving cancels this local publication plan.</p>}
    {preview && <Metrics org={org} record={{kind, fields: preview, id: record?.id}}/>}
    {error && <p className="mod-error" role="alert">{error}</p>}
    {(dirty || pending) && <small className="muted">{stored ? 'Unfinished edit saved on this device.' : 'Saving unfinished edit…'}</small>}
    {discarding ? <div className="row">
      <strong>Discard these changes?</strong>
      <button disabled={busy} type="button" onClick={() => setDiscarding(false)}>Keep editing</button>
      <button disabled={busy} type="button" className="danger" onClick={cancel}>Discard</button>
    </div> : <div className="row">
      <button disabled={busy} className="primary">{busy ? 'Saving…' : 'Save draft'}</button>
      <button disabled={busy} type="button" onClick={requestCancel}>Cancel</button>
    </div>}
  </form>
}

function Review({org, r, spec, cancel, submit, busy, go}) {
  const [action, label, prompt, counted] = spec
  const [reason, setReason] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [stockId, setStockId] = useState('')
  const chooseStock = ['reserve','transfer'].includes(action)
  const options = org.records.filter(x => x.kind === 'stock' && x.status === 'Active' && x.fields.sku === r.fields.sku && x.id !== r.id)
  const stock = options.find(x => x.id === (chooseStock ? stockId : r.stockId))
  const cannotContinue = (chooseStock && !options.length) || (action==='delegate' && (org.sample || !org.settings?.verifiedAt ||
    !org.employees.some(x=>!x.archived && !x.paused && !x.awayUntil && !x.modelBlocked && x.access?.draft)))
  const help = {
    accept: 'Record an acceptance you already received for this version. No customer contact.',
    open: 'Hold this bay for the repair. The part must be reserved separately.',
    complete: 'Use one reserved part and close the order. This cannot be undone.',
    archive: 'Move this record out of the active list. You can restore it from Archived.',
    resolve: 'Close this ticket locally. No reply will be sent.',
    plan: 'Add expected units. This will not contact a supplier.',
    transfer: 'Move available units to a different location for the same SKU.',
    receive: 'Confirm the inspected units you received. They become available immediately.',
    match: 'Record an existing bank match locally. No transaction will be initiated.',
    amend: 'The old acceptance stays in history. The new version requires fresh acceptance.',
    unhold: 'Release all occurrences of this local hold.'
  }
  return <form className="mod-review stack" onSubmit={e => {
    e.preventDefault()
    const data = {action, reason, ...extraData(action,e.currentTarget,org,r)}
    if (counted) data.quantity = Number(quantity)
    if (stock) Object.assign(data, {stockId: stock.id, stockVersion: stock.version})
    submit(data)
  }} onKeyDown={e => { if (e.key === 'Escape' && !busy) { e.preventDefault(); cancel() } }}>
    <div><h3>{label} · v{r.version}</h3>
      <p>{help[action] ?? moduleCatalog[r.kind].scope}</p>
    </div>
    {chooseStock && (cannotContinue ? <div><p>No other active location for {r.fields.sku}.</p>
      <button type="button" onClick={() => go('modules', 'stock')}>Open Stock</button></div> : <label className="field">
      {action === 'reserve' ? 'Reserve from' : 'Transfer to'}
      <select required value={stockId} onChange={e => setStockId(e.target.value)}>
        <option value="">Choose location</option>
        {options.map(s => <option key={s.id} value={s.id}>{s.fields.location} · {stockFree(s)} available · {money(s.fields.cost)} each</option>)}
      </select>
    </label>)}
    {action==='delegate' && cannotContinue && !org.sample ? <div>
      {!org.settings?.verifiedAt ? <>
        <p>Connect a model to run a draft.</p>
        <button type="button" onClick={()=>go('connect')}>Connect model</button>
      </>:<>
        <p>No available employee has draft access.</p>
        <button type="button" onClick={()=>go('team')}>Review Team</button>
      </>}
    </div> : <ActionFields r={r} org={org} action={action}/>}
    {counted && <label className="field">Units<input type="number" min={1} max={99999} required value={quantity} onChange={e => setQuantity(e.target.value)}/></label>}
    {prompt && <label className="field">{prompt}<input required maxLength={240} value={reason} onChange={e => setReason(e.target.value)}/></label>}
    <div className="row">
      {!cannotContinue && <button disabled={busy} className="primary">{busy ? 'Saving…' : label}</button>}
      <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
    </div>
  </form>
}

function Details({kind, fields}) {
  return <dl className="mod-values">
    {moduleCatalog[kind].fields.map(({key, label, type}) => {
      const v = fields[key]
      if (v == null || v === '') return null
      return <div key={key}><dt>{label}</dt><dd>{type === 'money' ? money(v) : type === 'tenths' ? v / 10 : type === 'percent' ? v/100 + '%' : v}</dd></div>
    })}
  </dl>
}

function Record({r, org, go, busy, edit, transition}) {
  const [selected, setSelected] = useState(null)
  const ref = useRef(null)
  const actions = moduleActions(r,org)
  const controls=actions.map((spec,idx)=><button disabled={busy} key={spec[0]} onClick={()=>setSelected(spec)}
    className={spec[0]==='archive'?'ghost':idx===0?'primary':''}>{spec[1]}</button>)
  useEffect(() => {
    if (selected) {
      ref.current?.querySelector('.mod-review input, .mod-review select, .mod-review button')?.focus({preventScroll: true})
      ref.current?.querySelector('.mod-review')?.scrollIntoView({block: 'nearest'})
    }
  }, [selected])
  return <article className="mod-pane card stack" ref={ref}>
    <header className="between"><div>
      <span className="eyebrow">{r.status} · v{r.version}</span>
      <h2>{r.title}</h2>
    </div>
    {canEditRecord(r,org) && !selected && <button disabled={busy} onClick={edit}>Edit</button>}</header>
    <Metrics record={r} org={org}/>
    <RecordContext r={r} org={org} go={go}/>
    <Details kind={r.kind} fields={r.fields}/>
    {selected ? <Review org={org} r={r} spec={selected} busy={busy} submit={transition} cancel={() => setSelected(null)} go={go}/>
      : <div className="row mod-actions">
        {controls.length>5 ? <>
          {controls.slice(0,3)}
          <details><summary>More actions</summary><div className="row mod-inside">{controls.slice(3)}</div></details>
        </> : controls}
        {r.kind === 'repair' && <button onClick={() => go('modules', 'stock')}>Open Stock</button>}
      </div>}
    <details className="mod-history">
      <summary>History · {r.history.length}</summary>
      {[...r.history].reverse().map(h => <div key={h.version}>
        <strong>v{h.version} · {h.label}{h.quantity ? ' · ' + h.quantity + ' units' : ''}</strong>
        {h.amount && <p>{money(h.amount)}</p>}
        <p className="muted">{h.actor} · {moment(h.at)} · {h.status}</p>
        {h.reason && <p>{h.reason}{h.location ? ' · ' + h.location : ''}</p>}
        {['save','lockInputs','applySuggestion'].includes(h.action) && <details><summary>View saved fields</summary><Details kind={r.kind} fields={h.fields}/></details>}
      </div>)}
    </details>
  </article>
}

const measures = [
  ['pipeline', 'Open pipeline', 'Qualified and Proposal opportunities at their full value.', 'pipeline'],
  ['forecast', 'Weighted forecast', 'Multiply each open opportunity by its probability, then round the sum to cents. This is an estimate.', 'pipeline'],
  ['quotes', 'Proposal value', 'Current prices for all local proposals, including unapproved versions.', 'quotes'],
  ['orders', 'Confirmed orders', 'Order values linked to accepted proposals.', 'orders'],
  ['invoices', 'Invoice drafts', 'Only local drafts. These amounts have not been posted.', 'invoices'],
  ['ownerPaid', 'Reported payments', 'Owner-entered amounts allocated to these invoice drafts. Excludes voided receipts. No bank confirmation.', 'invoices'],
  ['ownerRemaining', 'Reported remainder', 'Draft total less active owner-reported payments. This is a local calculation only.', 'invoices'],
  ['ownerMatched', 'Reported matches', 'Only payments on drafts with an owner-entered statement line. No bank confirmation.', 'invoices'],
  ['campaigns', 'Campaign caps', 'Sum of planning caps, including draft campaigns. Actual spending and channel outcomes are unavailable.', 'marketing'],
  ['journals', 'Reviewed debits', 'One side of balanced journals you have reviewed or matched locally.', 'accounting']
]
function Back({go}) {
  return <button className="ghost mod-back" onClick={() => go('business')}><ArrowLeft size={16} aria-hidden/> Business</button>
}

// Keep filters only for the lifetime of this navigation entry. A fresh visit,
// lock, or company switch reopens the view from its explicit route parameters.
const lastView=new WeakMap()
function priorView(route,org) {
  const prior=lastView.get(route.historyKey)
  return prior && prior.orgId===org.id && prior.id===route.id ? prior : null
}
function Reports({org, go,run,notify,route}) {
  const prior=priorView(route,org)
  const saved=org.records.filter(r=>r.kind==='savedReport' && r.status==='Active')
  const initial=saved.find(x=>x.id===route.reportId)
  const [start, setStart] = useState(prior?.start??initial?.from??'')
  const [end, setEnd] = useState(prior?.end??initial?.through??'')
  const [active, setActive] = useState(prior?.active || initial?.metric || measures.find(m=>m[0]===route.metric)?.[0] || 'invoices')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [title,setTitle] = useState('')
  useEffect(()=>{
    if(route.historyKey)lastView.set(route.historyKey,{orgId:org.id,id:route.id,start,end,active})
  },[route.historyKey,route.id,org.id,start,end,active])
  function openView(row) {
    setActive(row.metric)
    setStart(row.from)
    setEnd(row.through)
    setError('')
  }
  async function change(payload) {
    setBusy(true)
    setError('')
    try {
      await run('modules.report',payload)
      if(payload.action==='save')setTitle('')
      notify(({save:'Report saved.',remove:'Report removed. Source records retained.',schedule:'Local briefing scheduled.',stop:'Briefing stopped.'})[payload.action])
    } catch(ex){setError(ex.message)}
    finally{setBusy(false)}
  }
  const report = localReport(org, start, end)
  const [id, label, formula, destination] = measures.find(([key]) => key === active)
  const metric = report[id]
  const invalid = start && end && start > end
  return <section className="page stack mod-page">
    <Back go={go}/>
    <header><h1>Reports</h1>
      <p>Current values for records created in the selected period. USD · UTC dates</p>
    </header>
    <details className="card mod-pane" open={initial ? true : undefined}>
      <summary>Saved reports · {saved.length}</summary>
      <p className="muted">Save the measure and date filter. Opening a saved view recalculates the result from current records.</p>
      <ul className="mod-sources">
        {saved.map(row=><li key={row.id}>
          <div>
            <button onClick={()=>openView(row)}>{row.title}</button>
            <p>{measures.find(m=>m[0]===row.metric)?.[1]} · {row.from||'Start'} – {row.through||'Now'}</p>
          </div>
          <button className="ghost" disabled={busy} onClick={()=>change({action:'remove',id:row.id,version:row.version})}>Remove view</button>
          {!org.sample && <details className="mod-brief">
            <summary>{row.briefing?.companyId===org.id?'Daily briefing · '+row.briefing.time+' UTC':'Schedule briefing'}</summary>
            <p>Updates in Reports on the first check after the UTC time while this company is selected, active and the app is running. Missed days are skipped. Keep up to 30 results locally.</p>
            {row.briefing?.companyId===org.id ?
              <button disabled={busy} onClick={()=>change({action:'stop',id:row.id,version:row.version})}>Stop briefing</button> :
              org.paused?<p>Resume this company to schedule a briefing.</p>:
              <form className="row mod-dates" onSubmit={e=>{
                e.preventDefault()
                change({action:'schedule',id:row.id,version:row.version,time:e.currentTarget.elements.time.value})
              }}>
                <label className="field">Daily · UTC<input type="time" name="time" required/></label>
                <button disabled={busy}>Schedule locally</button>
              </form>}
            {row.snapshots?.map(x=><p key={x.at}>{moment(x.at)} · {x.error || ((x.total==null?'—':money(x.total))+' · '+x.rows+' included · '+x.missing+' missing')}</p>)}
          </details>}
        </li>)}
      </ul>
      <form className="row mod-inside mod-dates" onSubmit={e=>{
        e.preventDefault()
        change({action:'save',title,metric:id,from:start,through:end})
      }}>
        <label className="field">Save current view · {label}<input required maxLength="80" placeholder="Report name" value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <button disabled={busy||!!invalid}>Save report</button>
      </form>
      {error && <p className="mod-error" role="alert">{error}</p>}
    </details>
    <div className="row mod-dates">
      <label className="field">From<input type="date" value={start} onChange={e => setStart(e.target.value)}/></label>
      <label className="field">Through<input type="date" value={end} onChange={e => setEnd(e.target.value)}/></label>
      {(start || end) && <button onClick={() => {setStart(''); setEnd('')}}>All dates</button>}
    </div>
    {invalid ? <p role="alert" className="mod-error">Choose an end date on or after the start.</p> : <>
      <div className="mod-measures">
        {measures.map(([key, name]) => <button key={key} aria-pressed={key === id} onClick={() => setActive(key)}>
          {name}
          <strong>{report[key].rows.length ? money(report[key].total) : '—'}</strong>
        </button>)}
      </div>
      <article className="card stack mod-pane">
        <div className="between"><h2>{label} · {metric.rows.length} included</h2>
          <button onClick={() => go('modules', destination)}>Open records <ChevronRight size={14} aria-hidden/></button>
        </div>
        <p className="muted">{formula}</p>
        {metric.missing > 0 && <p className="notice">{metric.missing} excluded for missing or inconsistent inputs, or a different currency.</p>}
        {['invoices','ownerPaid','ownerRemaining','ownerMatched'].includes(id) && report.invoices.rows.length>0 && <div className="notice">
          {report.invoices.missing||report.ownerPaid.missing||report.ownerRemaining.missing||report.ownerMatched.missing?
            'Some draft totals or receipt references are missing or inconsistent. Check the source before comparing totals.':
            money(report.ownerPaid.total)+' reported + '+money(report.ownerRemaining.total)+' remaining = '+money(report.invoices.total)+' in drafts. '+money(report.ownerPaid.total-report.ownerMatched.total)+' without a recorded statement match.'}
        </div>}
        {metric.rows.length ? <ul className="mod-sources">{metric.rows.map(r =>
          <li key={r.id}><details><summary>{r.title || r.company}</summary>
            <p>{r.createdAt.slice(0,10)} · {r.status || (r.approved ? 'Approved' : 'Draft')} · v{r.version}</p>
            {r.kind==='invoice' && <p>{r.company} · Due {r.due} · {money(r.total)} before payment records</p>}
            {r.kind==='invoice' && r.receipts?.filter(p=>!p.voidedAt).map(p=><p key={p.id}>{p.date} · {p.reference} · {money(p.amount)} · {p.statement||'No match'}</p>)}
            {r.kind==='marketing' && <p>{r.fields.channel} · {r.fields.total} candidates · {r.audience?audienceRows(org,r).filter(x=>x.exclusion).length:r.fields.suppressed+r.fields.unknown} excluded</p>}
            {r.kind==='accounting' && <p>{r.fields.date} · {r.fields.debit} / {r.fields.credit} · {r.fields.source}</p>}
            {r.kind==='deal' && <p>Probability · {r.probability}%</p>}
            <button className="ghost" onClick={()=>destination==='quotes'?go('quote',r.id):go('modules',destination,{recordId:r.id})}>Open source <ChevronRight size={14} aria-hidden/></button>
          </details>
          <span>{money(id === 'ownerPaid' ? r.reportedPaid : id === 'ownerRemaining' ? r.reportedRemaining : id === 'ownerMatched' ? r.reportedMatched : r.cap ?? r.value ?? r.price ?? r.total ?? r.fields?.debitAmount)}{id === 'forecast' && ' × ' + r.probability + '%'}</span></li>
        )}</ul> : <p>No matching records. A dash means there’s no data.</p>}
      </article>
    </>}
    <p className="notice">Each measure stands alone. Adding them would count the same work more than once. Verified billing, collections and balances are unknown without a connected ledger.</p>
  </section>
}

function blurb(r) {
  switch (r.kind) {
    case 'stock': return r.fields.sku + ' · ' + r.fields.location + (r.onHand == null ? '' : ' · ' + stockFree(r) + ' free')
    case 'repair': return r.fields.bay + ' · ' + money(r.totals.total)
    case 'accounting': return r.fields.date + ' · ' + money(r.fields.debitAmount)
    case 'calendar': return r.exceptions ? new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:r.fields.zone}).format(new Date(r.times[0].start)) : r.fields.date + ' · ' + r.fields.time
    case 'knowledge': return r.fields.source
    case 'hr': return r.fields.process
    case 'payroll': return r.fields.date + ' – ' + r.fields.through
    case 'support': return r.fields.priority + ' · ' + r.fields.customer
    case 'marketing': return r.fields.channel + ' · ' + r.fields.audience
    default: return r.updatedAt.slice(0, 10)
  }
}
function Workspace({kind, org, go, run, notify,route}) {
  const model = moduleCatalog[kind]
  const prior=priorView(route,org)
  const [query, setQuery] = useState(prior?.query||'')
  const [archive, setArchive] = useState(()=>prior?.archive??org.records.some(r=>r.id===route.recordId && r.kind===kind && r.status==='Archived'))
  const [expense,setExpense]=useState(false)
  const [selected, setSelected] = useState(prior?.selected??route.recordId??'')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sort, setSort] = useState(prior?.sort||'updated')
  useEffect(()=>{
    if(route.historyKey)lastView.set(route.historyKey,{orgId:org.id,id:route.id,query,selected,archive,sort})
  },[route.historyKey,route.id,org.id,query,selected,archive,sort])
  const records = org.records.filter(r => r.kind === kind && (r.status === 'Archived') === archive)
  const visible = records.filter(r => [r.status, ...Object.values(r.fields)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  visible.sort((a,b) => sort === 'name' ? a.title.localeCompare(b.title) :
    sort === 'start' ? a.times[0].start.localeCompare(b.times[0].start) : b.updatedAt.localeCompare(a.updatedAt))
  const record = records.find(r => r.id === selected)
  const detail = !!record || editing
  const pending = org.drafts?.['modules.' + kind]
  const locked = useRef(false)
  const submittedVersion = useRef(null)

  function select(id = '', edit = false, asExpense=false) {
    if (edit && pending && (pending.id || '') !== id) {
      setError('Resume your unfinished edit before starting another.')
      return
    }
    setSelected(id)
    setExpense(asExpense)
    setEditing(edit)
    setError('')
    submittedVersion.current = edit ? pending?.version ?? records.find(r => r.id === id)?.version : null
  }

  async function persist(command, data) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      const result = await run(command, data)
      setQuery('')
      setArchive(data.action === 'archive')
      select(result.id || '')
      if (command !== 'modules.discard') notify(command === 'modules.save' ? 'Draft saved locally.' : 'Local record updated.')
    } catch (ex) {
      setError(ex.message || 'The local change could not be saved. Try again.')
    } finally {
      setBusy(false)
      locked.current = false
    }
  }

  return <section className="page stack mod-page">
    <Back go={go}/>
    <header className="between mod-title">
      <div><h1>{model.title}</h1><p>{model.subtitle}</p></div>
      {!editing && !pending && <button className="primary" disabled={busy} onClick={() => { setArchive(false); select('', true) }}>
        <Plus size={16} aria-hidden/> {model.name}
      </button>}
    </header>
    <p className="muted">{model.scope}</p>
    {kind==='accounting' && !detail && <>
      {!pending && <div><button disabled={busy} onClick={()=>{setArchive(false);select('',true,true)}}>Add expense</button></div>}
      <AccountingPanel org={org} run={run} notify={notify}/>
    </>}
    {error && <p role="alert" className="mod-error">{error}</p>}
    {!editing && pending && <div className="between notice">
      <span>Unfinished edit · {pending.values.title || model.item} · {moment(pending.at)}</span>
      <button disabled={busy} onClick={() => {setArchive(false); select(pending.id || '', true)}}>Resume editing</button>
    </div>}
    <div className={'mod-layout' + (detail ? ' mod-has-detail' : '')}>
      <aside className="card stack mod-list" aria-label={model.title + ' records'}>
        <div className="between">
          <div className="row">
            <button disabled={editing || busy} aria-pressed={!archive} onClick={() => {setArchive(false); select()}}>Active</button>
            <button disabled={editing || busy} aria-pressed={archive} onClick={() => {setArchive(true); select()}}>Archived</button>
          </div>
          {records.length > 1 && <select value={sort} aria-label="Sort records" onChange={e => setSort(e.target.value)}>
            <option value="updated">Recent</option>
            <option value="name">A–Z</option>
            {kind === 'calendar' && <option value="start">Start time</option>}
          </select>}
        </div>
        {(records.length > 0 || query) && <label className="mod-filter">
          <Search size={16} aria-hidden/><input aria-label={'Search ' + model.title} type="search" placeholder="Search records" value={query} onChange={e => setQuery(e.target.value)}/>
        </label>}
        {visible.length === 0 ? <div className="mod-empty">
          <h3>{query ? 'No matches' : archive ? 'Nothing archived' : 'No records yet'}</h3>
          <p>{query ? 'Try another name, status or reference.' : archive ? 'Archived records will appear here.' :
            editing ? 'Save your draft to add it to this list.' : 'Choose “' + model.name + '” to get started.'}</p>
        </div> : <ul>{visible.map(r => <li key={r.id}>
          <button aria-pressed={selected === r.id} disabled={editing || busy} onClick={() => select(r.id)}>
            <span><strong>{r.title}</strong><small>{blurb(r)}</small></span>
            <span className="muted">{r.status}</span>
          </button>
        </li>)}</ul>}
      </aside>
      {detail && <div className="stack mod-panel">
        {!editing && <button className="ghost mod-return" disabled={busy} onClick={() => select()}><ArrowLeft size={16} aria-hidden/> All records</button>}
        {editing ? <Editor expense={expense} key={selected || 'new'} kind={kind} org={org} record={record} busy={busy}
          pending={pending} run={run} version={submittedVersion.current}
          cancel={() => persist('modules.discard', {module: kind, id: record?.id, version: submittedVersion.current})}
          save={fields => persist('modules.save', {module: kind, fields, ...(record ? {id: record.id, version: submittedVersion.current} : {})})}/> :
          <Record key={record.id + '-' + record.version} r={record} org={org} go={go} busy={busy} edit={() => select(record.id, true)}
            transition={data => persist('modules.transition', {id: record.id, version: record.version, ...data})}/>}
      </div>}
    </div>
  </section>
}

export function Modules(props) {
  const kind = props.route.id
  if (kind === 'reports') return <Reports key={props.org.id + (props.route.reportId || props.route.metric || '')} {...props}/>
  if (!Object.hasOwn(moduleCatalog, kind)) return <div className="page stack">
    <Back go={props.go}/><h1>This view is unavailable</h1><p>Open Business to choose a record type.</p>
  </div>
  return <Workspace key={props.org.id + kind + (props.route.recordId||'')} kind={kind} {...props}/>
}
