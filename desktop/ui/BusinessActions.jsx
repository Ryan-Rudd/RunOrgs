import React, {createContext,useContext,useLayoutEffect,useRef,useState} from 'react'

export const BusinessContext=createContext(null)
export const money = cents => cents == null ? 'Unknown' : (cents / 100).toLocaleString('en-US',{style:'currency',currency:'USD'})
export const date = iso => iso ? new Date(iso.slice(0,10) + 'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'No date'
export const versionOf = r => ({id:r.id, version:r.version})
export const Area = ({name,label,limit=500,initial=''})=><label className="field">{label}
  <textarea rows={3} name={name} maxLength={limit} defaultValue={initial} required/>
</label>
export const Day = ({name,label,initial,max})=><label className="field">{label}
  <input type="date" name={name} defaultValue={initial} required max={max}/>
</label>
export const Amount = ({label='Amount (USD)',limit,remaining})=>{
  const [value,set]=useState('')
  const amount=Math.round(Number(value)*100)
  return <>
    <label className="field">{label}<input type="number" name="amount" value={value} onChange={e=>set(e.target.value)}
      min="0.01" max={(limit/100).toFixed(2)} step="0.01" required/></label>
    {remaining && <small role="status">{amount>limit?'Exceeds the remaining basis.':remaining+' · '+money(limit-amount)}</small>}
  </>
}

// Capture the record and any referenced versions when review starts. A refresh in
// the background must not authorize the operation against a different version.
function Review({snapshot,close}) {
  const {org,run,notify,go}=useContext(BusinessContext)
  const {record,command,action,label,confirm=label,detail,danger,extra}=snapshot
  const ref=useRef()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [changes,dirty]=useState(false)
  const [discard,ask]=useState(false)
  useLayoutEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const leave=()=>{ if(!busy) changes ? ask(true) : close() }
  async function save(e) {
    e.preventDefault()
    if(busy || discard)return
    setBusy(true)
    const values=Object.fromEntries(new FormData(e.currentTarget))
    if ('amount' in values) values.amount=Math.round(Number(values.amount)*100)
    if ('line' in values) values.line=Number(values.line)
    try {
      const result=await run('business.'+command,{...values,...extra,...versionOf(record),action,
        contextVersion:record.contextVersion || 0,companyId:org.id,confirmed:true})
      close()
      notify(result.message)
      if(result.jobId)go('task',result.jobId)
      if(result.invoiceId)go('modules','invoices',{recordId:result.invoiceId})
    } catch(err) {setError(err.message);setBusy(false)}
  }
  return <dialog ref={ref} aria-labelledby="business-action" onCancel={e=>{e.preventDefault();leave()}}>
    <form className="stack" onSubmit={save} onChange={()=>{dirty(true);setError('')}}>
      <header><h2 id="business-action">{label}</h2><small>{record.title || record.company} · v{record.version}</small></header>
      <fieldset disabled={busy || discard} className="stack">{detail}</fieldset>
      {error && <p role="alert">{error}</p>}
      {discard ? <>
        <p role="alert">Discard these unsaved changes?</p>
        <div className="row">
          <button type="button" onClick={()=>ask(false)}>Keep editing</button>
          <button type="button" className="danger" onClick={close}>Discard</button>
        </div>
      </> : <div className="row">
        <button type="button" disabled={busy} onClick={leave}>Cancel</button>
        <button type="submit" disabled={busy} className={danger?'danger':'primary'}>{busy?'Saving…':confirm}</button>
      </div>}
    </form>
  </dialog>
}

export function Action({children,...options}) {
  const [snapshot,set]=useState()
  return <>
    <button type="button" className={options.danger?'danger':options.className} onClick={()=>set({...options,detail:children})}>{options.label}</button>
    {snapshot&&<Review snapshot={snapshot} close={()=>set(null)}/>}
  </>
}
