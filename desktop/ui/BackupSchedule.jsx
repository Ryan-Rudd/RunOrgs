import React, {useEffect, useRef, useState} from 'react'

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const zones = [...new Set([zone,'UTC',...Intl.supportedValuesOf('timeZone')])]
const when = (at, timeZone) => new Date(at).toLocaleString(undefined,{timeZone,dateStyle:'medium',timeStyle:'short'})

export function BackupSchedule({run,org}) {
  const [status,setStatus] = useState(null)
  const [choice,setChoice] = useState(null)
  const [file,setFile] = useState('')
  const [busy,setBusy] = useState(false)
  const [note,setNote] = useState('')
  const [error,setError] = useState('')
  const latest = org.events.find(e=>['backup.scheduled','backup.failed','backup.schedule'].includes(e.type))
  const request = useRef(0)
  const change = item => {setChoice({...choice,...item}); setNote('')}
  async function command(action) {
    const seq = ++request.current
    setBusy(true)
    setError('')
    setNote('')
    try {
      if (action==='restore') {
        await run('file.restore',{scheduled:file})
        return
      }
      if (action==='verify') {
        const result = await run('file.verifyBackup',{scheduled:file})
        if (seq === request.current) setNote('Verified '+result.company+' · Created '+when(result.createdAt,zone)+' · '+zone+' · '+result.leads+' leads · '+result.quotes+' proposals. No records restored.')
        return
      }
      const next = await run('file.backupSchedule',{action,...(action==='save'?choice:{})})
      if (seq !== request.current) return
      setStatus(next)
      setFile(prev => next.files.some(f=>f.name===prev) ? prev : next.files[0]?.name || '')
      setChoice({enabled:next.enabled,time:next.time || '18:00',zone:next.zone || zone})
      if(action==='save')setNote(next.enabled?'Schedule saved.':'Automatic backups off. Existing copies kept.')
    } catch(err) {
      if (seq===request.current) setError(err.message)
    } finally {
      if (seq===request.current) setBusy(false)
    }
  }
  useEffect(()=>()=>{request.current++},[org.id])
  if(org.sample)return null
  return <details className="pref-inset" onToggle={e=>{if (e.currentTarget.open && !busy) command('status')}}>
    <summary>Automatic backups · {latest?.type==='backup.failed'?'Check storage':status?.enabled?'Daily at '+status.time+' · '+status.zone:status?'Off':busy?'Checking…':latest?.type==='backup.scheduled'?'Verified '+when(latest.at,zone):'Check schedule'}</summary>
    <div className="stack">
      {choice && <>
        <p>Encrypted copies stay in RunOrgs app data on this device. They need its original key. Keep a separate passphrase backup off this device for recovery.</p>
        <form className="stack" onSubmit={e=>{e.preventDefault();command('save')}}>
          <label className="field">Schedule
            <select disabled={busy} value={choice.enabled?'daily':'off'} onChange={e=>change({enabled:e.target.value==='daily'})}>
              <option value="off">Manual only</option><option value="daily">Daily</option>
            </select>
          </label>
          {choice.enabled && <>
            <label className="field">Backup time<input disabled={busy} type="time" required value={choice.time} onChange={e=>change({time:e.target.value})}/></label>
            <label className="field">Time zone<select disabled={busy} value={choice.zone} onChange={e=>change({zone:e.target.value})}>{zones.map(z=><option key={z}>{z}</option>)}</select></label>
            <small>Runs while the app is open, even when locked. After sleep or quit, one catch-up copy runs when available. Copies are kept until removed.</small>
          </>}
          <div className="row"><button disabled={busy} className="primary">Save schedule</button></div>
        </form>
        {status.enabled && <small>{status.retryAt?'Next retry':'Next backup'} · {when(status.retryAt||status.next,status.zone)} · {status.zone}</small>}
        {(status.storageError || status.error) && <p role="alert" className="notice pref-error">{status.storageError || status.error}</p>}
        {status.files.length>0 && <>
          <label className="field">Device copies by scheduled time
            <select value={file} disabled={busy} onChange={e=>{setFile(e.target.value);setNote('');setError('')}}>
              {status.files.map(f=><option key={f.name} value={f.name}>{when(f.at,zone)} · {zone}</option>)}
            </select>
          </label>
          <div className="row" style={{flexWrap:'wrap'}}>
            <button disabled={busy} onClick={()=>command('verify')}>Verify copy</button>
            <button disabled={busy} onClick={()=>command('restore')}>Restore separately…</button>
          </div>
        </>}
      </>}
      {note && <small role="status">{note}</small>}
      {error && <p className="notice pref-error" role="alert">{error}</p>}
      <div className="row"><button disabled={busy} onClick={()=>command('status')}>{busy?'Checking…':'Refresh schedule'}</button></div>
    </div>
  </details>
}
