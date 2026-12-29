import React,{useState} from 'react'

const description = days => days ? days+' day'+(days===1?'':'s')+' minimum' : 'No minimum'

export function Retention({org,run}) {
  const saved = org.settings.fileRetention?.days ?? 0
  const [days,setDays]=useState(String(saved||30))
  const [limit,setLimit]=useState(saved>0)
  const [report,setReport]=useState(null)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  function reset(){setReport(null);setMessage('');setError('')}
  async function apply(e){
    e.preventDefault()
    if(busy)return
    setBusy(true)
    setError('')
    try {
      const value=limit?Number(days):0
      if(!report){
        setMessage('')
        setReport(await run('files.previewRetention',{days:value}))
      }else{
        await run('files.saveRetention',{days:value,report,confirm:true})
        setReport(null)
        setMessage('Saved for new files in '+org.name+'. Existing dates and holds are unchanged.')
      }
    } catch(e){setReport(null);setError(e.message)}
    finally{setBusy(false)}
  }
  if(org.sample)return null
  return <details className="pref-inset">
    <summary>File retention · {description(saved)}</summary>
    <form className="stack" onSubmit={apply}>
      <p>New files in {org.name} stay until you remove them. A minimum prevents early removal, including copies saved from private notes. Nothing deletes automatically.</p>
      <label className="field">Removal rule for new files
        <select disabled={busy} value={limit?'days':'manual'} onChange={e=>{reset();setLimit(e.target.value==='days')}}>
          <option value="manual">No minimum</option>
          <option value="days">Require a minimum time</option>
        </select>
      </label>
      {limit && <label className="field">Days to keep each new file
        <input type="number" required min="1" max="3650" step="1" disabled={busy} value={days} onChange={e=>{reset();setDays(e.target.value)}}/>
        <small>1 to 3,650 days from creation. Editing keeps the original date.</small>
      </label>}
      {report && <div className="notice stack" role="status">
        <strong>{description(report.previous)} → {description(report.days)}</strong>
        <span>{report.existing} existing files unchanged · {report.held} protected by a date or hold.</span>
        <small>Access, history, other records and existing backup dates stay unchanged. You can change this rule again for future files.</small>
      </div>}
      {error&&<small role="alert">{error}</small>}
      {message&&<small role="status">{message}</small>}
      <div className="row">
        <button className="primary" disabled={busy}>{busy?'Checking…':report?'Save retention':'Preview impact'}</button>
        {report&&<button type="button" disabled={busy} onClick={reset}>Cancel</button>}
      </div>
    </form>
  </details>
}
