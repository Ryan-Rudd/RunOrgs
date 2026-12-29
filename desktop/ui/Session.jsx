import React,{useState} from 'react'
import {LockKeyhole} from 'lucide-react'

export function Session({state,run,go,signOutReview=false}){
  const [passphrase,setPass]=useState(''),[confirm,setConfirm]=useState('')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [edit,setEdit]=useState(false)
  const {locked,lockEnabled,org}=state
  const [leaving,leave]=useState(()=>signOutReview && lockEnabled && org && !org.sample
    ? {model:org.settings.model||'',verifiedAt:org.settings.verifiedAt||null} : null)
  const switcher=!locked && !!go
  async function signOut(){
    setBusy(true);setError('')
    try{await run('settings.signOut',leaving)}
    catch(err){setError(err.message);leave(null)}
    finally{setBusy(false)}
  }
  const create=!locked&&!lockEnabled
  async function submit(e){
    e.preventDefault()
    if(busy)return
    setBusy(true);setError('')
    try{
      await run(locked?'device.unlock':create?'device.enable':'device.disable',{passphrase,confirm})
      setEdit(false);setPass('');setConfirm('')
    }catch(err){setError(err.message);if(!create)setPass('')}finally{setBusy(false)}
  }
  return <div className={locked?'narrow stack unlock':'pref-group stack'}>
    {locked?<><LockKeyhole size={26}/><h1>RunOrgs is locked</h1><p>Employees can keep working while this window is locked.</p></>:
      <div className="between"><h2>App lock</h2><div className="row">
        {lockEnabled&&<button onClick={()=>run('device.lock').catch(()=>{})}>Lock now</button>}
        <button disabled={busy} onClick={()=>{leave(null);setEdit(!edit);setPass('');setConfirm('');setError('')}}>{edit?'Cancel':create?'Set a passphrase':'Turn off lock'}</button>
      </div></div>}
    {!locked&&<small>Applies to every company on this device. Locks at launch, when the system locks and from the company menu. Background work continues.</small>}
    {switcher && !edit && !leaving && <div className="row">
      <button onClick={()=>go('switch')}>Switch company…</button>
      {!org.sample && lockEnabled && <button onClick={()=>{
        setError('')
        leave({model:org.settings.model||'',verifiedAt:org.settings.verifiedAt||null})
      }}>Sign out…</button>}
      {org.sample && signOutReview && <small>Choose a live company to sign out. Lock now hides the offline example.</small>}
      {!org.sample && !lockEnabled && <small>Set a passphrase to sign out securely.</small>}
    </div>}
    {leaving && <section className="notice stack">
      <strong>Sign out of {org.name} on this device?</strong>
      <p>Stop work for this company, pause its schedules, disconnect its local model and clear recent items. Reconnect the model and review schedules after unlocking.</p>
      <p>All companies will be locked. Other companies can keep working. Your files and saved views stay on this device.</p>
      <div className="row">
        <button disabled={busy} onClick={()=>leave(null)}>Cancel</button>
        <button className="danger" disabled={busy} onClick={signOut}>Sign out and lock</button>
      </div>
    </section>}
    {error && !edit && !locked && <p role="alert" className="danger">{error}</p>}
    {(edit||locked)&&<form onSubmit={submit} className="stack">
      {create&&<p className="notice">Keep this passphrase somewhere safe. There is no reset. Make a company backup before enabling the lock.</p>}
      <label className="field">{create?'New passphrase · 12 or more characters':'App passphrase'}<input autoFocus type="password" required autoComplete="off" maxLength={256} value={passphrase} onChange={e=>setPass(e.target.value)}/></label>
      {create&&<label className="field">Repeat passphrase<input type="password" autoComplete="off" maxLength={256} required value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>}
      {error&&<div role="alert" className="danger">{error}</div>}
      <button className="primary" disabled={busy}>{locked?'Unlock':create?'Enable app lock':'Remove app lock'}</button>
    </form>}
  </div>
}
