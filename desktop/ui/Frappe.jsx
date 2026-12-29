import React, {useEffect, useRef, useState} from 'react'
import {ArrowLeft, ChevronRight, RefreshCw} from 'lucide-react'

function display(amount, currency) {
  const [whole, fraction = ''] = amount.split('.')
  const minimum = new Intl.NumberFormat('en', {style:'currency', currency}).resolvedOptions().minimumFractionDigits
  const decimals = fraction.padEnd(minimum, '0')
  return currency + ' ' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (decimals ? '.' + decimals : '')
}

function Reader({org, run, go}) {
  const latestRun = useRef(run)
  latestRun.current = run
  const generation = useRef(0)
  const [configured, setConfigured] = useState(null)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState('')
  const [message, setMessage] = useState('')
  const [data, setData] = useState(null)
  const heading = useRef(null)

  function clear(reason) {
    generation.current++
    setLoading('')
    setData(null)
    setMessage(reason)
  }

  async function request(command, payload = {}) {
    clear('')
    const ticket = generation.current
    setLoading(command === 'frappe.status' ? 'Checking setup…' : 'Reading ERPNext…')
    try {
      const result = await latestRun.current(command, payload)
      if (ticket !== generation.current) return
      if (command === 'frappe.status') setConfigured(result.configured)
      else {
        setData(result)
        if (result.rows) setPage(result.page)
      }
    } catch (err) {
      if (ticket === generation.current) setMessage(err.message)
    } finally {
      if (ticket === generation.current) setLoading('')
    }
  }
  useEffect(() => {
    request('frappe.status')
    return () => { generation.current++ }
  }, [])
  useEffect(() => {
    if (!data && loading !== 'Reading ERPNext…') return
    const expire = () => clear('Preview closed. Reload to check access again.')
    const hidden = () => { if (document.hidden) expire() }
    const timer = setTimeout(expire, 120_000)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [data, loading])
  useEffect(() => { if (data) heading.current?.focus() }, [data])
  const list = next => request('frappe.list', {page:next})
  const detail = row => request('frappe.detail', {name:row.name, version:row.version})

  return <section className="page stack" style={{overflowWrap:'anywhere'}}>
    <button className="ghost" onClick={() => go('settings')}><ArrowLeft size={16} aria-hidden/> Settings</button>
    <header className="stack">
      <div><p className="eyebrow">ERPNext · Read only</p>
        <h1 tabIndex={-1} ref={heading}>{data?.name || 'Quotations'}</h1>
      </div>
      <p className="muted">Review the source without copying it into local proposals. No edits, submissions or messages.</p>
    </header>

    {loading && <p role="status">{loading}</p>}
    {message && <div className="notice" role="status">{message}</div>}
    {!loading && configured === false && <div className="card stack">
      <h2>{org.sample ? 'The example stays offline' : 'Reader setup required'}</h2>
      <p>{org.sample ? 'Open a real company to use an ERPNext connection.' : 'Ask your operator to pair this workspace with a read-only ERPNext account, then restart RunOrgs.'}</p>
      {!org.sample && <details>
        <summary>Operator details</summary>
        <p>Workspace ID · <code>{org.id}</code></p>
        <p className="muted">Use the setup steps in docs/erp.md. Keep credentials out of the workspace.</p>
      </details>}
    </div>}
    {!loading && configured === null && <button onClick={() => request('frappe.status')}>Check setup</button>}
    {!loading && configured && !data && <button className="primary" onClick={() => list(page)}>
      {message ? 'Reload quotations' : 'Load quotations'}
    </button>}

    {data && <div className="between">
      <div><strong>{data.company}</strong><p className="muted">Read {new Date(data.checkedAt).toLocaleString()} · Preview closes after two minutes</p></div>
      <div className="row">
        {data.items && <button onClick={() => list(page)}><ArrowLeft size={15} aria-hidden/> Quotations</button>}
        <button onClick={() => data.items ? detail(data) : list(page)}><RefreshCw size={15} aria-hidden/> Refresh</button>
      </div>
    </div>}
    {data?.rows && <>
      {data.rows.length === 0 && <p className="notice">No visible quotations on this page. Check the site permissions if you expected records.</p>}
      {data.rows.map(row => <button className="card between" style={{textAlign:'start',width:'100%'}} key={row.name} onClick={() => detail(row)}>
        <span><strong>{row.name} · {row.party}</strong><br/><small>{row.state} · {row.issued}</small></span>
        <span className="row">{display(row.total, row.currency)} <ChevronRight size={16} aria-hidden/></span>
      </button>)}
      {(page > 0 || data.hasNext) && <div className="row">
        {page > 0 && <button onClick={() => list(page - 1)}>Previous page</button>}
        <span>Page {page + 1}</span>
        {data.hasNext && <button onClick={() => list(page + 1)}>Next page</button>}
      </div>}
    </>}
    {data?.items && <article className="card stack">
      <div className="between">
        <div><small>{data.partyType}</small><h2>{data.party}</h2></div><strong>{data.state}</strong>
      </div>
      <div className="between">
        <span>Issued {data.issued}</span><span>{data.validUntil ? 'Valid through ' + data.validUntil : 'No expiry supplied'}</span>
      </div>
      {data.items.map((item, i) => <div key={i} className="between" style={{borderTop:'1px solid var(--line)',paddingTop:12}}>
        <div><strong>{item.name}</strong><p className="muted">{item.quantity} {item.unit} × {display(item.rate, data.currency)}</p></div>
        <span>{display(item.amount, data.currency)}</span>
      </div>)}
      <div className="between notice"><strong>ERPNext total</strong><strong>{display(data.total, data.currency)}</strong></div>
      <small>Source revision · {data.version}. Taxes, rounding or discounts can change the total. A submitted quotation does not prove delivery or acceptance.</small>
    </article>}
  </section>
}

export function Frappe(props) {
  return <Reader key={props.org.id} {...props}/>
}
