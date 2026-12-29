import React, {useEffect, useMemo, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, Check, ChevronRight, Download, FileText, HardDrive, History, LockKeyhole, Monitor, RefreshCw, Search, ShieldCheck, Users} from 'lucide-react'
import {matchSearch,pageSize,queryLimit,recentItems,searchCatalog,viewNameLimit} from '../service/search.mjs'
import { Session } from './Session'
import { BackupSchedule } from './BackupSchedule.jsx'
import { Retention } from './Retention.jsx'
import './Settings.css'

const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
const date = value => new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const active = j => ['running','queued','stopping'].includes(j.status)
const titleFor = name => name === 'llama3.2:1b' ? 'Llama 3.2 · 1B' : name
const installed = 'llama3.2:1b'

// Keep one operation in flight and leave failures in context when the toast expires.
function useAction() {
  const [busy,setBusy] = useState('')
  const [error,setError] = useState('')
  const [stopped,setStopped] = useState(false)
  const alive = useRef(true)
  const lock = useRef(null)
  useEffect(() => {alive.current=true;return () => {alive.current=false;lock.current=null}},[])
  const act = async (key,task,success) => {
    if (lock.current) return
    const request={key}
    lock.current=request
    setBusy(key)
    setStopped(false)
    setError('')
    try {
      const value = await task()
      if (alive.current && lock.current===request) success?.(value)
    } catch (err) {
      if (alive.current && lock.current===request) setError(err.message || 'Try again.')
    } finally {
      if (lock.current===request) {
        lock.current=null
        if (alive.current) setBusy('')
      }
    }
  }
  // Detach the view only. Never offer this for writes or a model probe,
  // which can change the company's saved model after verification.
  function stop() {
    if (!['discover','host','diagnostics','release','appInfo'].includes(lock.current?.key)) return
    lock.current=null
    setBusy('')
    setStopped(true)
  }
  return {busy,act,error,stop,stopped,clear:()=>setError('')}
}
// These checks never write workspace data. Read the scoped response without
// applying its snapshot or global toast after the owner has stopped waiting.
async function checkLocal(org,command) {
  if (!['model.discover','settings.checkHost','file.diagnostics','file.checkUpdates','file.appInfo'].includes(command)) throw Error('Choose a supported status check.')
  const reply=await window.runorgs.call(command,{},org.id)
  if (!reply.ok) throw Error(reply.error||'The check failed. Try again.')
  if (reply.state?.org?.id!==org.id || reply.state.locked) throw Error('Reopen the company and try again.')
  return reply.value
}
function StopWaiting({stop,stopped,retry}) {
  return stopped ? <div className="notice between">
    <span role="status">Stopped waiting. The check may finish in the background. Your work continues.</span>
    <button type="button" autoFocus onClick={retry}>Reconnect</button>
  </div> : <div><button type="button" onClick={stop}>Stop waiting</button></div>
}
const Failure = ({error}) => error ? <p className="notice pref-error" role="alert">{error}</p> : null

function batchState(org,receipt) {
  if (!receipt || receipt.status !== 'committed') return {issue:'This import is no longer available.',action:'Import history',route:'import'}
  const ids = receipt.leadIds
  const byId = new Map(org.leads.map(l=>[l.id,l]))
  const leads = ids.map(id=>byId.get(id))
  const employee = org.employees.find(e => !e.archived)
  const invalid = leads.findIndex(l => !l || l.archived || !l.brief || !l.source || !Number.isSafeInteger(l.cost) || l.cost<0 ||
    !Number.isSafeInteger(l.price) || l.price<=0)
  const requestKey = 'import-drafts-'+receipt.id
  const previous = org.jobs.find(j=>j.requestKey === requestKey)
  const result = {leads,employee,requestKey}
  if (previous) return {...result,issue:'You already assigned this import. Follow the saved work here.',action:'Open assignment',route:'task',id:previous.id}
  if (!leads.length) return {...result,issue:'No leads were added or changed.',action:'Import history',route:'import'}
  if (invalid !== -1) return {...result,issue:leads[invalid] ? 'Check the brief, source, cost and price for '+leads[invalid].company+'.' : 'An imported lead is no longer available.',
    action:'Review leads',route:'leads',id:leads[invalid]?.id}
  if (org.paused) return {...result,issue:'Company work is paused. Resume to create new drafts.',action:'Review pause',route:'pause'}
  if (!employee || employee.modelBlocked || employee.paused || employee.awayUntil || !employee.access?.draft) {
    return {...result,issue:'Choose an available employee with permission to draft proposals.',action:'Review Team',route:'team'}
  }
  if (ids.length>employee.access.maxLeads || (employee.access.leadIds && ids.some(id=>!employee.access.leadIds.includes(id)))) {
    return {...result,issue:'This batch exceeds '+employee.name+'’s access. Choose a smaller set in a new assignment.',action:'New assignment',route:'assign'}
  }
  return result
}

export function Connect({org,route,go,run}) {
  const {busy,act,error,clear,stop,stopped} = useAction()
  const [discovery,setDiscovery] = useState(null)
  const [model,setModel] = useState('')
  const [tested,setTested] = useState('')
  const [lastFailure,setLastFailure] = useState(false)
  const receipt = org.imports?.find(item => item.id === route.id)
  const batch = route.id ? batchState(org,receipt) : null
  const total = batch?.leads?.length || 0
  const ready = Boolean(discovery?.hermes && discovery?.ollama && model)
  const verified = ready && !lastFailure && org.settings.model === model && org.settings.verifiedAt
  const running = org.jobs.some(active)
  function discover() {
    act('discover',()=>checkLocal(org,'model.discover'),result=>{
      setDiscovery(result)
      setModel([model,org.settings.model,installed].find(item=>result.models.includes(item)) || result.models[0] || '')
    })
  }
  useEffect(()=>{if (!org.sample) discover()},[])
  if (org.sample) return <section className="narrow stack pref">
    <h1>Offline example</h1><p>Practice with the recorded drafts. You can connect a model in your own company.</p>
    <div className="row"><button onClick={()=>go('home')}>Home</button><button className="primary" onClick={()=>go('setup')}>Use my data</button></div>
  </section>

  function test() {
    setLastFailure(true)
    setTested('')
    act('probe',()=>run('model.probe',{model}),()=>{
      setTested(model)
      setLastFailure(false)
    })
  }
  function create() {
    if (!verified || !batch || batch.issue) return
    act('create',()=>run('job.create',{
      title:'Draft '+count(total,'proposal'), minimum:4000,strict:false,employeeId:batch.employee.id,
      instruction:'Draft '+(total===1?'a proposal for this lead':'proposals for these '+total+' leads')+'. Keep at least a 40% margin. Don’t send anything.',
      leadIds:receipt.leadIds, requestKey:batch.requestKey
    }),result=>go('task',result.id))
  }
  return <section className="narrow stack pref pref-connect">
    <header><p className="eyebrow">{org.name}</p>
      <h1>{total ? 'Prepare '+count(total,'proposal') : 'Connect a local model'}</h1>
      <p className="muted">{total && batch.employee ? batch.employee.name+' will draft one proposal per lead and flag margins below 40%. Nothing will be sent to customers.' :
        'Your employees use Hermes and a model on this computer.'}</p>
    </header>
    {total>0 && <details className="pref-fold">
      <summary>{count(total,'lead')} from {receipt.name}</summary>
      <div className="pref-lines">{batch.leads.map((l,i)=><div key={i}>{l?.company || 'Lead unavailable'}</div>)}
        <small className="muted">The local model receives the company name and brief for each lead. Drafts stay in the workspace and its local Paperclip journal if configured.</small></div>
    </details>}
    {batch?.issue ? <div className="notice stack"><p>{batch.issue}</p>
      <div><button onClick={()=>go(batch.route,batch.id)}>{batch.action}</button></div></div> :
      <div className="card stack">
        <div className="between"><div className="row"><Monitor size={18}/><strong>On this computer</strong></div>
          {discovery && !stopped && <button className="ghost" disabled={!!busy} onClick={discover}><RefreshCw size={14}/> Check again</button>}</div>
        {busy==='discover' && <p role="status">Looking for installed models…</p>}
        {busy==='discover'||stopped ? <StopWaiting {...{stop,stopped}} retry={discover}/> : ready ? <>
          <label className="field">Local model
            <select value={model} disabled={!!busy} onChange={e=>{setModel(e.target.value);clear()}}>
              {discovery.models.map(m=><option key={m} value={m}>{titleFor(m)}</option>)}
            </select>
          </label>
          {verified ? <div className="pref-verified" role="status"><Check size={16}/>
            {tested===model ? 'Connection verified' : 'Last verified '+date(org.settings.verifiedAt)}</div> :
            <p className="muted">A sample request checks Hermes without sharing your leads. A successful test saves this model for {org.name}.</p>}
          {running && <p className="notice">Wait for active work to finish before testing a different model.</p>}
          <Failure error={error}/>
          <div className="row">
            {verified && <button className="primary" disabled={!!busy} onClick={batch ? create : ()=>go('assign')}>
              {batch ? (busy==='create'?'Starting…':'Create '+count(total,'draft')) : 'New assignment'} <ArrowRight size={15}/>
            </button>}
            {!running && <button className={verified ? 'ghost':'primary'} disabled={!!busy} onClick={test}>
              {busy==='probe'?'Testing Hermes…':'Test connection'}
            </button>}
            {running && <button onClick={()=>go('work')}>Open Work</button>}
          </div>
        </> : <>
          <p role="status">{discovery?.message || 'No local connection found.'}</p>
          {discovery && <SetupGuidance {...{run,discovery}}/>}
          <Failure error={error}/>
          <div className="row">
            {!discovery && <button onClick={discover}>Check again</button>}
            <button onClick={()=>go('help','connection')}>Setup help</button>
          </div>
        </>}
      </div>}
    <div className="between">
      {batch && batch.action!=='Import history' ? <button className="ghost" onClick={()=>go('import')}><History size={15}/> Import history</button> :
        <button className="ghost" onClick={()=>go('back')}><ArrowLeft size={15}/> Back</button>}
      {batch && batch.action!=='New assignment' ? <button className="ghost" onClick={()=>go('assign')}>New assignment</button> :
        <button className="ghost" onClick={()=>go('home')}>Home</button>}
    </div>
  </section>
}

function Backup({org,run,notify}) {
  const [pass,setPass] = useState(''), [confirm,setConfirm] = useState('')
  const {act,busy,error} = useAction()
  function save(e) {
    e.preventDefault()
    if (pass!==confirm || pass.trim().length<12) return
    act('backup',()=>run('file.backup',{passphrase:pass}),result=>{
      if (!result) return
      setPass('');setConfirm('')
      notify('Encrypted backup saved.')
    })
  }
  return <form className="stack pref-inset" onSubmit={save}>
    <h3>Back up {org.name}</h3>
    <p className="muted">Includes saved records, work, private file versions, notes and schedules. Local connections, staged imports, unsaved edits and exported files stay on this device.</p>
    <label className="field">Backup passphrase<input type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={pass} onChange={e=>setPass(e.target.value)}/></label>
    <small className="muted">Use at least 12 characters. Keep a copy somewhere safe. RunOrgs cannot recover this passphrase.</small>
    <label className="field">Repeat passphrase<input type="password" autoComplete="new-password" required maxLength={256} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
    {confirm && confirm!==pass && <small className="pref-error">The passphrases need to match.</small>}
    <Failure error={error}/>
    <div><button className="primary" disabled={!!busy || pass.trim().length<12 || pass!==confirm}>{busy?'Saving…':'Save encrypted backup…'}</button></div>
  </form>
}

export function Restore({go,run,notify}) {
  const [pass,setPass] = useState('')
  const {act,busy,error} = useAction()
  function submit(e) {
    e.preventDefault()
    act('restore',()=>run('file.restore',{passphrase:pass}),result=>{
      if (!result) return
      go('home')
      notify('Company restored separately. Work is paused.')
    })
  }
  return <section className="narrow stack pref pref-connect">
    <div><button className="ghost" disabled={!!busy} onClick={()=>go('back')}><ArrowLeft size={16}/> Back</button></div>
    <header><h1>Restore a backup</h1><p className="muted">Open an encrypted RunOrgs backup as a separate company. Your current data stays in place.</p></header>
    <form className="stack card" onSubmit={submit}>
      <label className="field">Backup passphrase
        <input type="password" autoComplete="off" autoFocus required minLength={12} maxLength={256} value={pass} onChange={e=>setPass(e.target.value)}/>
      </label>
      <p className="muted">Enter the passphrase you used to create the backup. Choose a .runorgs file to check its contents before restoring.</p>
      <Failure error={error}/>
      <div><button className="primary" disabled={!!busy || pass.trim().length<12}>{busy?'Checking backup…':'Choose backup…'}</button></div>
    </form>
    <p className="muted">Employees and schedules start paused. Review access, reconnect a model and approve drafts again before use.</p>
  </section>
}

function Identity({org,run,notify}) {
  const [name,setName] = useState(org.name)
  const [description,setDescription] = useState(org.description || '')
  const {busy,error,act} = useAction()
  const changed = name!==org.name || description!==(org.description || '')
  return <form className="stack pref-inset" onSubmit={e=>{
    e.preventDefault()
    act('edit',()=>run('org.edit',{name,description}),()=>{
      setName(name.trim());setDescription(description.trim());notify('Company details saved.')
    })
  }}>
    <label className="field">Company name
      <input value={name} maxLength={100} required onChange={e=>setName(e.target.value)}/>
    </label>
    <label className="field">Description
      <textarea value={description} rows={3} maxLength={4000} onChange={e=>setDescription(e.target.value)}/>
    </label>
    <small className="muted">Changes apply to this workspace. Legal registration is separate.</small>
    {!name.trim() && <small className="pref-error">Enter a company name.</small>}
    <Failure error={error}/>
    {changed && <div className="row"><button className="primary" disabled={!!busy || !name.trim()}>{busy?'Saving…':'Save details'}</button>
      <button type="button" disabled={!!busy} onClick={()=>{setName(org.name);setDescription(org.description || '')}}>Cancel</button>
    </div>}
  </form>
}

function Appearance({org,run,go,notify}) {
  const {theme='system',comfortable=false,notifications=false} = org.settings
  const [reset,setReset]=useState(false)
  const {busy,error,act} = useAction()
  function save(changes) {act('preferences',()=>run('preferences.save',{theme,comfortable,notifications,...changes}))}
  return <section className="pref-group stack">
    <h2>Appearance and alerts</h2>
    <label className="between">Appearance
      <select className="pref-theme" value={theme} disabled={!!busy} onChange={e=>save({theme:e.target.value})}>
        <option value="system">Use system setting</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
    <label className="pref-check"><input type="checkbox" checked={comfortable} disabled={!!busy} onChange={e=>save({comfortable:e.target.checked})}/>More room between controls</label>
    <div className="row">
      {!org.sample && <button onClick={()=>go('settings','notifications')}>Notifications <ChevronRight size={15}/></button>}
      <button className="ghost" aria-expanded={reset} onClick={()=>setReset(!reset)}>Restore defaults</button>
    </div>
    {reset && <div className="notice stack">
      <p>Use the system theme and standard spacing. Turn off desktop alerts and clear quiet hours. Your work limits, app lock and model will stay the same.</p>
      <div className="row">
        <button disabled={!!busy} onClick={()=>setReset(false)}>Cancel</button>
        <button disabled={!!busy} onClick={()=>act('reset',()=>run('settings.reset'),()=>{setReset(false);notify('Preferences reset.')})}>Apply defaults</button>
      </div>
    </div>}
    <Failure error={error}/>
  </section>
}

function Usage({org,go,run,notify}) {
  const {busy,error,act,clear} = useAction()
  const savedConcurrency = org.settings.concurrency ?? 3
  const savedDaily = org.settings.daily ?? 100
  const [slots,setSlots] = useState(String(savedConcurrency))
  const [limit,setLimit] = useState(String(savedDaily))
  const [today,setToday] = useState(()=>new Date().toISOString().slice(0,10))
  useEffect(()=>{
    const update = ()=>setToday(new Date().toISOString().slice(0,10))
    const timer = setTimeout(update,Math.max(1000,Date.parse(today)+86400000-Date.now()+50))
    window.addEventListener('focus',update)
    return ()=>{clearTimeout(timer);window.removeEventListener('focus',update)}
  },[today])
  const inUse = new Set(org.jobs.filter(j=>['running','stopping'].includes(j.status)).map(j=>j.employeeId)).size
  const waiting = org.jobs.filter(j=>j.status==='queued').length
  const attempts = org.events.filter(e=>['job.created','job.retry'].includes(e.type) && e.at.startsWith(today)).length
  const valid = /^\d+$/.test(limit) && Number(limit)>=1 && Number(limit)<=1000
  const changed = Number(slots)!==savedConcurrency || Number(limit)!==savedDaily
  function submit(e) {
    e.preventDefault()
    if (!valid || !changed) return
    act('save',()=>run('limits.save',{concurrency:Number(slots),daily:Number(limit)}),()=>notify('Company limits saved.'))
  }
  return <section className="narrow stack pref">
    <header><p className="eyebrow">{org.name}</p><h1>Usage</h1>
      <p className="muted">One assignment at a time per employee. Up to three employees share this computer across companies.</p>
    </header>
    <div className="pref-capacity">
      <div><strong>{inUse} of {savedConcurrency}</strong>Employees working<small>{count(waiting,'assignment')} waiting</small></div>
      <div><strong>{attempts} of {savedDaily}</strong>Attempts today<small>Resets at midnight UTC</small></div>
    </div>
    {org.paused && <div className="notice between">Company work is paused.<button onClick={()=>go('pause')}>Review pause</button></div>}
    {attempts>=savedDaily && <p className="notice">Daily limit reached. Wait for the UTC reset or increase the limit below.</p>}
    <form onSubmit={submit} className="card stack">
      <h2>Company limits</h2>
      <div className="pref-limit-fields">
        <label className="field">Concurrent employees
          <select value={slots} disabled={!!busy} onChange={e=>{clear();setSlots(e.target.value)}}>
            {[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="field">Daily assignment attempts
          <input type="number" inputMode="numeric" min={1} max={1000} step={1} required value={limit} disabled={!!busy}
            aria-invalid={!valid} aria-describedby="pref-daily" onChange={e=>{clear();setLimit(e.target.value)}}/>
        </label>
      </div>
      <p className={valid?'muted':'pref-error'} id="pref-daily">{valid ?
        'Each assignment and each retry counts once, even if stopped. A batch of five drafts is one assignment.' :
        'Enter a whole number from 1 to 1,000.'}</p>
      <Failure error={error}/>
      {changed && <div className="row">
        <button className="primary" disabled={!!busy || !valid}>{busy?'Saving…':'Save limits'}</button>
        <button type="button" disabled={!!busy} onClick={()=>{clear();setSlots(String(savedConcurrency));setLimit(String(savedDaily))}}>Cancel</button>
      </div>}
    </form>
    <div className="pref-inset stack">
      <h2>Costs</h2>
      <div className="between"><span>Model tokens</span><span className="muted">Unknown</span></div>
      <div className="between"><span>Amount billed</span><span className="muted">Unknown</span></div>
      <small className="muted">RunOrgs counts assignments locally. It has no token meter or billing records. These limits control work volume only.</small>
    </div>
    <details className="pref-fold">
      <summary>Review reservations and permissions</summary>
      <div className="stack">
        <p>Each accepted assignment or retry reserves one daily attempt. Stopping it leaves that attempt in today’s total. No money is reserved.</p>
        {org.jobs.filter(active).map(job=><button key={job.id} onClick={()=>go('task',job.id)}>{job.title} · {job.status}</button>)}
        <div className="row">
          <button onClick={()=>go('team')}>Review access</button>
          <button onClick={()=>go('pause')}>{org.paused?'Review pause':'Pause new work'}</button>
        </div>
      </div>
    </details>
    <div className="row"><button onClick={()=>go('work')}>Open Work</button><button className="ghost" onClick={()=>go('settings')}>All settings</button></div>
  </section>
}

function Diagnostics({go,run,notify,org}) {
  const [report,setReport] = useState('')
  const {busy,error,act,stop,stopped} = useAction()
  function refresh() {
    setReport('')
    act('diagnostics',()=>checkLocal(org,'file.diagnostics'),result=>setReport(result.preview))
  }
  useEffect(refresh,[])
  function save() {
    act('save',()=>run('file.diagnostics',{preview:report}),result=>{
      if (result) {
        notify('Diagnostics saved locally.')
        setReport('')
      }
    })
  }
  return <section className="narrow stack pref">
    <header><h1>Diagnostics</h1>
      <p className="muted">Review the exact text before saving. This report excludes names, file paths, identifiers, account details and record contents.</p>
    </header>
    {!org.sample && <ConnectionCheck {...{org,run,go}} compact/>}
    {(busy==='diagnostics'||stopped) && <StopWaiting {...{stop,stopped}} retry={refresh}/>}
    {report && <pre className="pref-preview" aria-label="Diagnostics preview" tabIndex={0}>{report}</pre>}
    <Failure error={error}/>
    <div className="row">
      {report && <button className="primary" disabled={!!busy} onClick={save}><Download size={15}/>{busy==='save'?'Saving…':'Save report…'}</button>}
      {!stopped && <button disabled={!!busy} onClick={refresh}><RefreshCw size={15}/>{busy==='diagnostics'?'Checking…':'Refresh preview'}</button>}
      <button className="ghost" disabled={!!busy} onClick={()=>go('settings')}>All settings</button>
    </div>
    <button className="text-link" onClick={()=>go('settings','host')}>Open host status <ArrowRight size={15}/></button>
    <small className="muted">Saved as a UTF-8 text file on this device. Nothing is sent to support.</small>
  </section>
}

export function Preferences({org,route,go,run,notify,state}) {
  const [panel,setPanel] = useState(route.id || '')
  const {act,busy,error,clear} = useAction()
  const {model,verifiedAt} = org.settings
  const [disconnect,setDisconnect]=useState(null)
  const lastBackup = org.events.find(e=>e.type==='backup.saved')
  const automatic = org.events.find(e=>['backup.scheduled','backup.failed'].includes(e.type))
  const removal = org.events.find(e=>e.type==='backup.trashed')
  const verified = org.events.find(e=>e.type==='backup.verified')
  const restored = org.events.find(e=>e.type==='restore.done')
  const focus = useRef()
  useEffect(()=>{
    if (route.id && focus.current) {
      const section=['signout','session'].includes(route.id)?'session':['verify','remove'].includes(route.id)?'backup':route.id
      if (!['identity','appearance','backup','access','export','session','schedule'].includes(section)) return
      const item = focus.current.querySelector('[data-pref="'+section+'"]')
      if (section==='schedule' && item) item.querySelector('details').open=true
      item?.scrollIntoView({block:'start'})
      item?.querySelector('summary,input,button,select')?.focus({preventScroll:true})
    }
  },[route.id])
  function toggle(key) {clear();setPanel(current=>current===key?'':key)}
  if (route.id==='usage' && !org.sample) return <Usage {...{org,go,run,notify}}/>
  if (route.id==='diagnostics') return <Diagnostics {...{go,run,notify,org}}/>
  if (route.id==='host') return <HostStatus {...{org,run,go}}/>
  if (route.id==='updates') return <Updates {...{org,run,go}}/>
  if (['repair','uninstall'].includes(route.id) && !org.sample) return <Maintenance {...{org,run,go}} removal={route.id==='uninstall'}/>
  if (route.id==='notifications' && !org.sample) return <NotificationSettings {...{org,run,go,notify}}/>
  if (route.id==='restored' && !org.sample) return <Restored {...{org,run,go}}/>
  return <div className="page pref pref-settings" ref={focus}>
    <header><h1>Settings</h1><p className="muted">{org.name} · {org.sample?'Offline example':'This company on this device'}</p></header>
    {org.sample ? <section className="pref-group stack">
      <h2>Practice workspace</h2>
      <p className="muted">The example uses fictional records and recorded drafts. Connect a model and import real leads in your own company.</p>
      <div className="row">
        <button className="primary" onClick={()=>go('setup')}>Use my data</button>
        <button onClick={()=>toggle('reset')} aria-expanded={panel==='reset'}>Reset example…</button>
      </div>
      {panel==='reset' && <div className="notice stack">
        <p>Discard all practice changes and return to the five original proposals?</p>
        <div className="row">
          <button disabled={!!busy} onClick={()=>toggle('reset')}>Cancel</button>
          <button className="danger" disabled={!!busy} onClick={()=>act('reset',()=>run('sample.reset'),()=>{
            notify('Example restored.');go('home')
          })}>Discard practice changes</button>
        </div>
      </div>}
      <Failure error={error}/>
    </section> : <>
      <section className="pref-group stack">
        <h2>Connections</h2>
        <div className="between">
          <div className="pref-item"><Monitor size={18}/><div>
            <strong>{model ? titleFor(model) : 'Local model'}</strong>
            <small className="muted">{model && verifiedAt ? 'Last verified '+date(verifiedAt) : 'Choose a model before starting live work.'}</small>
          </div></div>
          <div className="row">
            {model && <button className="ghost" aria-expanded={!!disconnect} onClick={()=>{clear();setDisconnect(disconnect?null:{model,verifiedAt:verifiedAt||null})}}>Disconnect…</button>}
            <button className={model?'':'primary'} onClick={()=>go('connect')}>{model?'Change model':'Choose model'} <ChevronRight size={15}/></button>
          </div>
        </div>
        {disconnect && <div className="notice stack">
          <strong>Disconnect {titleFor(disconnect.model)} for {org.name}?</strong>
          <p>This cancels queued work, stops active attempts and pauses schedules. A request already received by Ollama may finish locally. Reconnect before assigning more work. Other companies keep their settings.</p>
          <div className="row">
            <button disabled={!!busy} onClick={()=>{clear();setDisconnect(null)}}>Cancel</button>
            <button className="danger" disabled={!!busy} onClick={()=>act('disconnect',()=>run('settings.revokeModel',disconnect),()=>{
              setDisconnect(null);notify('Model disconnected for this company.')
            })}>Disconnect model</button>
          </div>
          <Failure error={error}/>
        </div>}
        <div className="between">
          <div className="pref-item"><HardDrive size={18}/><div><strong>Execution host</strong>
            <small className="muted">This computer · {org.paused?'Work paused':count(org.jobs.filter(active).length,'active assignment')}</small></div></div>
          <button onClick={()=>go('settings','host')}>Host status <ChevronRight size={15}/></button>
        </div>
        <div className="between">
          <div className="pref-item"><FileText size={18}/><div><strong>ERPNext</strong>
            <small className="muted">Read-only access to business records.</small></div></div>
          <button onClick={()=>go('erp')}>Open ERPNext <ChevronRight size={15}/></button>
        </div>
      </section>
      <section className="pref-group stack">
        <h2>Employees</h2>
        <div className="between" data-pref="access">
          <div className="pref-item"><Users size={18}/><div><strong>Employee access</strong>
            <small className="muted">Open an employee’s Permissions tab to change lead access and draft limits.</small></div></div>
          <button onClick={()=>go('team')}>Review Team <ChevronRight size={15}/></button>
        </div>
        <div className="between">
          <div className="pref-item"><ShieldCheck size={18}/><div><strong>Work limits</strong>
            <small className="muted">{count(org.settings.concurrency ?? 3,'employee')} at once · Up to {count(org.settings.daily ?? 100,'attempt')} per day</small></div></div>
          <button onClick={()=>go('settings','usage')}>Usage <ChevronRight size={15}/></button>
        </div>
      </section>
      <section className="pref-group stack" data-pref="identity">
        <div className="between"><h2>Company details</h2>
          <button aria-expanded={panel==='identity'} onClick={()=>toggle('identity')}>{panel==='identity'?'Close editor':'Edit details'}</button>
        </div>
        <div hidden={panel!=='identity'}>
          <Identity {...{org,run,notify}}/>
          <button className="text-link" onClick={()=>go('settings','export')}>Export and retention <ArrowRight size={15}/></button>
        </div>
        <details className="pref-id"><summary>Workspace ID</summary><code>{org.id}</code></details>
      </section>
    </>}
    <div data-pref="session"><Session {...{state,run,go}} signOutReview={route.id==='signout'}/></div>
    <div data-pref="appearance"><Appearance {...{org,run,go,notify}}/></div>
    {!org.sample && <section className="pref-group stack" data-pref="backup">
      <h2>Backups and data</h2>
      <div className="pref-item"><HardDrive size={18}/><div>
        <strong>{lastBackup?'Last portable backup saved '+date(lastBackup.at):'No portable backup recorded'}</strong>
        <small className="muted">Make a separate, encrypted copy before changing devices.</small>
        {verified && <small>Last verification {date(verified.at)}</small>}
        {removal && <small>A backup moved to the trash {date(removal.at)}. Check which copies remain.</small>}
      </div></div>
      <div className="row">
        <button aria-expanded={panel==='backup'} onClick={()=>toggle('backup')}><LockKeyhole size={15}/>{panel==='backup'?'Cancel backup':'Create backup…'}</button>
        <button aria-expanded={panel==='verify'} onClick={()=>toggle('verify')}>Verify backup</button>
        <button onClick={()=>go('restore')}><History size={15}/>Restore a backup…</button>
        <button className="ghost" aria-expanded={panel==='remove'} onClick={()=>toggle('remove')}>Remove backup…</button>
        {restored && <button onClick={()=>go('settings','restored')}>Check restored data</button>}
      </div>
      {['remove','verify'].includes(panel) && <BackupCheck key={panel} remove={panel==='remove'} {...{run,go}}/>}
      {panel==='backup' && <Backup org={org} run={run} notify={message=>{notify(message);setPanel('')}}/>}
      <div data-pref="schedule">
        <BackupSchedule key={org.id} run={run} org={org}/>
        {automatic && <small className={automatic.type==='backup.failed'?'pref-error':'muted'}>
          {automatic.type==='backup.failed'?'Automatic backup failed. Check the schedule.':'Last automatic backup saved'} {date(automatic.at)}
        </small>}
      </div>
      <div className="between pref-export" data-pref="export">
        <div><strong>Readable data export</strong><small className="muted">A JSON file for use outside RunOrgs.</small></div>
        <button aria-expanded={panel==='export'} onClick={()=>toggle('export')}><Download size={15}/>Export data…</button>
      </div>
      {panel==='export' && <ExportPreview {...{run,notify}} close={()=>setPanel('')}/>}
      <Retention key={org.id} org={org} run={run}/>
      <details><summary>Where is my data kept?</summary>
        <p>Company records and activity stay in the encrypted workspace on this device. There’s no automatic deletion. Restoring a backup creates a separate copy.</p>
        <p>PDFs, data exports and backups remain where you saved them. Changes here won’t update those copies. Remove unneeded copies in the folder where you saved them.</p>
      </details>
    </section>}
    <section className="pref-group between">
      <div><strong>Local report</strong><small className="muted">Preview device details and activity counts.</small></div>
      <div className="row">
        <button onClick={()=>go('settings','diagnostics')}>Diagnostics <ChevronRight size={15}/></button>
        {!org.sample && <button onClick={()=>go('settings','updates')}>Install and updates <ChevronRight size={15}/></button>}
      </div>
    </section>
  </div>
}

// Store transient searches only while their navigation entry exists. Back
// restores the query and page size. Switch, lock and fresh Search clear them.
const previousSearch = new WeakMap()
export function Lookup({org,go,run,notify,route}) {
  const key = route?.historyKey || org
  const previous = previousSearch.get(key)
  const initial = previous?.orgId===org.id ? previous : null
  const [query,setQuery] = useState(initial?.query || '')
  const [limit,setLimit] = useState(initial?.limit || pageSize)
  const [selected,select] = useState(initial?.selected || '')
  const [edit,setEdit] = useState(null)
  const {busy,act,error,clear}=useAction()
  const input=useRef()
  const all = useMemo(()=>searchCatalog(org),[org])
  const results = useMemo(()=>matchSearch(all,query),[all,query])
  const recent = useMemo(()=>recentItems(org,all),[org,all])
  const views=org.search?.views || []
  const view=views.find(v=>v.id===selected)
  const terms=query.trim()

  useEffect(()=>{
    previousSearch.set(key,{orgId:org.id,query,limit,selected})
  },[key,org.id,query,limit,selected])
  function change(value,id) {
    setQuery(value)
    select(id || '')
    setLimit(pageSize)
    setEdit(null)
    clear()
  }
  function show(saved) {
    change(saved?.query || '',saved?.id)
    input.current.focus()
    input.current.select()
  }
  function open(r) {
    if (busy) return
    if (!r.ref) return go(r.view,r.id)
    act('open',()=>run('search.open',r.ref),({view,id,recordId,reportId})=>go(view,id,{recordId,reportId}))
  }
  function start(action) {
    clear()
    setEdit({action,id:view?.id,version:view?.version,name:action==='save' ? terms.slice(0,viewNameLimit) : view.name})
  }
  function cancel() {
    clear()
    setEdit(null)
    input.current.focus()
  }
  function submit(event) {
    event.preventDefault()
    const {action,id,version,name}=edit
    const data=action==='save' ? {name,query:terms} : {id,version}
    if (action==='rename') data.name=name
    if (action==='replace') data.query=terms
    act(action,()=>run('search.'+action,data),saved=>{
      notify({save:'View saved.',rename:'View renamed.',replace:'View updated.',delete:'View deleted.'}[action])
      if (action==='rename') cancel()
      else show(saved)
    })
  }
  const rows=items=><div className="pref-results">
    {items.map((r,i)=><button key={i} className="ghost" disabled={!!busy} onClick={()=>open(r)}>
      <span><strong>{r.label}</strong><small>{r.sub}</small></span><ChevronRight size={16} aria-hidden/>
    </button>)}
  </div>
  return <section className="narrow stack pref">
    <header><h1>Search</h1><p className="muted">Records, work and tools in {org.name}</p></header>
    <div className="pref-search">
      <Search size={19} aria-hidden/>
      <input ref={input} type="search" autoFocus aria-label="Search this company" maxLength={queryLimit} value={query}
        placeholder="Name, proposal number or setting" readOnly={!!busy}
        onChange={e=>change(e.target.value,e.target.value.trim()?selected:'')}
        onKeyDown={e=>{
          if (e.nativeEvent.isComposing || busy) return
          if (e.key==='Enter' && terms && results[0] && !edit) {
            // Consume Enter before focus moves. Otherwise the destination's
            // first button or disclosure can activate on the same keystroke.
            e.preventDefault()
            open(results[0])
          }
          if (e.key==='Escape') {
            e.preventDefault()
            if (edit) cancel()
            else if (query) show()
            else go('back')
          }
        }}/>
    </div>
    {!terms && !!views.length && <section>
      <h2 className="eyebrow">Saved views</h2>
      <div className="row">{views.map(v=><button key={v.id} disabled={!!busy} title={v.query} onClick={()=>show(v)}>{v.name}</button>)}</div>
    </section>}
    {!terms && !!recent.length && <section>
      <div className="between"><h2>Recent items</h2>
        <button className="ghost" disabled={!!busy} onClick={()=>act('clear',()=>run('search.clear'),()=>{
          input.current.focus()
          notify('Recent items cleared.')
        })}>Clear recent</button>
      </div>
      {rows(recent)}
    </section>}
    {view && !edit && <div className="between pref-inset">
      <div><small>Saved view</small><strong>{view.name}</strong>{view.query!==terms && <small>Saved search · {view.query}</small>}</div>
      <div className="row">
        {view.query!==terms && <button disabled={!!busy} onClick={()=>start('replace')}>Replace view</button>}
        <button disabled={!!busy} onClick={()=>start('rename')}>Rename</button>
        <button className="danger" disabled={!!busy} onClick={()=>start('delete')}>Delete</button>
      </div>
    </div>}
    {edit && <form className="pref-inset stack" onSubmit={submit} onKeyDown={e=>{
      if (e.key==='Escape' && !busy && !e.nativeEvent.isComposing) cancel()
    }}>
      {['save','rename'].includes(edit.action) ? <>
        <label className="field">View name
          <input autoFocus required maxLength={viewNameLimit} value={edit.name} readOnly={!!busy}
            onFocus={e=>e.target.select()} onChange={e=>{clear();setEdit({...edit,name:e.target.value})}}/>
        </label>
        <small>Search terms stay in this company on this device. Results update as records change.</small>
      </> : edit.action==='delete' ? <>
        <strong>Delete “{edit.name}”?</strong>
        <small>Only this saved search will be removed. All records stay in place.</small>
      </> : <>
        <strong>Replace the search in “{edit.name}”?</strong>
        <span>From “{view?.query}” to “{terms}”</span>
      </>}
      <div className="row">
        <button className={edit.action==='delete'?'danger':'primary'} disabled={!!busy}>
          {{save:'Save view',rename:'Save name',replace:'Confirm replacement',delete:'Delete view'}[edit.action]}
        </button>
        <button type="button" autoFocus={['delete','replace'].includes(edit.action)} disabled={!!busy} onClick={cancel}>Cancel</button>
      </div>
    </form>}
    <Failure error={error}/>
    <div className="between">
      <strong role="status">{terms ? count(results.length,'result') : 'Quick links'}</strong>
      {terms && !edit && <div className="row">
        <button className="ghost" disabled={!!busy} onClick={()=>show()}>Clear search</button>
        {(!view || view.query!==terms) && <button disabled={!!busy} onClick={()=>start('save')}>{view?'Save as new':'Save view'}</button>}
      </div>}
    </div>
    {!results.length && <p className="muted">Try a shorter name or a proposal number. Check the company in the sidebar.</p>}
    {terms && !edit && !org.sample && !/^runorgs:/i.test(terms) && <button className="text-link" onClick={()=>go('home',undefined,{ask:terms})}>Ask a question <ArrowRight size={14}/></button>}
    {rows(results.slice(0,limit))}
    {results.length>limit && <div><button onClick={()=>setLimit(limit+pageSize)}>Show more results</button></div>}
  </section>
}

export function Help({org,go,route,run}) {
  const mod = window.runorgs.mac?'⌘':'Ctrl+'
  return <section className="narrow stack pref">
    {!org && <div><button className="ghost" onClick={()=>go('setup')}><ArrowLeft size={15}/> Back to setup</button></div>}
    <header><h1>Help</h1><p className="muted">Work locally, review each result and keep control of what leaves.</p></header>
    {org && <div className="row">
      <button onClick={()=>go('settings','host')}>Check connection</button>
      <button onClick={()=>go('settings','diagnostics')}>Preview diagnostics</button>
    </div>}
    <div className="pref-help">
      <details open={route.id==='connection'}>
        <summary>Connect a local model</summary>
        <div className="stack">
          <p>RunOrgs uses Hermes Agent to draft with a local Ollama model. The offline example works without either one.</p>
          <ol>
            <li>Install Hermes Agent and Ollama on this computer if either is missing.</li>
            <li>Start Ollama. Download a local text model with at least 64K context, such as Llama 3.2 1B.</li>
            <li>In Settings, open Connections and choose the model. Select the installed model and choose Test connection.</li>
          </ol>
          <p>The test saves a successful connection for this company. If a new test fails, the earlier selection stays in place. Check that the model still runs before assigning work.</p>
          {org && !org.sample && <><SetupGuidance run={run}/><div className="row">
            <button onClick={()=>go('connect')}>Open model settings</button>
            <button onClick={()=>go('back')}>Back</button>
          </div></>}
        </div>
      </details>
      <details><summary>Review proposals from a spreadsheet</summary>
        <div className="stack">
          <p>In Business → Leads, choose Import CSV. Check the column matches and duplicates before importing. Include a company, contact email or external ID, brief, cost and price for each proposal.</p>
          <p>After connecting a model, choose Create drafts. Check Work for progress and Inbox for prices below the required margin. Open a draft to compare its evidence and price.</p>
          <p>Approval applies only to that draft version. Save PDF creates a local copy. Nothing is emailed to customers.</p>
          {org && !org.sample && <div><button onClick={()=>go('import')}>Import leads</button></div>}
        </div>
      </details>
      <details><summary>What happens when I close the app?</summary>
        <div className="stack">
          <p>{window.runorgs.mac?'Closing the window hides it. RunOrgs can keep working until you quit.':'Closing the last window quits RunOrgs.'} Local work needs the app open and the computer awake.</p>
          <p>After an interruption, check Work for saved drafts and stopped attempts. Review results before retrying. A paused company needs to be resumed before new work starts.</p>
          {org && <div><button onClick={()=>go('work')}>Open Work</button></div>}
        </div>
      </details>
      <details><summary>Protect and restore your company</summary>
        <div className="stack">
          <p>Settings → Create backup saves an encrypted copy. Keep its passphrase in a safe place. The readable JSON export cannot restore a workspace.</p>
          <p>File → Restore a backup creates a separate company. Check the restored records, employee permissions, notes and schedules before resuming work.</p>
          {org && !org.sample && <div><button onClick={()=>go('settings','backup')}>Open backups</button></div>}
        </div>
      </details>
      <details open={route.id==='shortcuts'}><summary>Keyboard shortcuts</summary>
        <dl className="pref-keys">
          {[[mod+'1–5','Home, Inbox, Work, Team and Business'],[mod+'K','Search'],[mod+'N','New assignment'],[mod+',','Settings'],
            [mod+'Shift+K','Switch company'],[mod+'Shift+P','Review company pause'],[window.runorgs.mac?'⌘[':'Alt+Left','Back'],
            ['F6','Move between navigation and content'],['F1','Help']].map(([key,label])=><div key={key}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}
        </dl>
      </details>
    </div>
    {org && <div className="row">
      <button onClick={()=>go('business')}><FileText size={15}/>Business</button>
      <button onClick={()=>go('settings')}><ShieldCheck size={15}/>Settings</button>
    </div>}
  </section>
}

const byteSize = bytes => bytes==null ? 'Unknown' : bytes>=1024**3
  ? (bytes/1024**3).toFixed(1)+' GiB'
  : bytes>=1024**2 ? (bytes/1024**2).toFixed(1)+' MiB' : Math.ceil(bytes/1024)+' KiB'

function SetupGuidance({run,discovery}) {
  const {act,busy,error}=useAction()
  const open=tool=>act(tool,()=>run('file.installHelp',{tool}))
  return <div className="stack pref-setup">
    {!discovery?.hermes && <div>
      <strong>Install Hermes Agent</strong>
      <p>Follow the installation guide for the local agent on this computer. RunOrgs needs access to the agent’s Python environment.</p>
      <button disabled={!!busy} onClick={()=>open('hermes')}>Hermes installation guide ↗</button>
    </div>}
    {!discovery?.ollama && <div>
      <strong>Start Ollama</strong>
      <p>Open Ollama if it’s already installed. Otherwise choose the download for your system and install it first.</p>
      <button disabled={!!busy} onClick={()=>open('ollama')}>Download Ollama ↗</button>
    </div>}
    {(!discovery || (discovery.ollama && !discovery.models?.length)) && <div>
      <strong>Add a local text model</strong>
      <p>Choose a model in Ollama that supports at least 64,000 tokens, such as Llama 3.2 1B. Review its terms before downloading.</p>
      <button disabled={!!busy} onClick={()=>open('llama')}>View Llama 3.2 1B ↗</button>
      <details><summary>Terminal option</summary>
        <code>ollama pull llama3.2:1b</code>
      </details>
    </div>}
    <small>Links open official sites in your browser. Return to the model settings after setup and check again.</small>
    <Failure error={error}/>
  </div>
}

function BackupCheck({run,remove=false,go}) {
  const [pass,setPass]=useState('')
  const [report,setReport]=useState(null)
  const {busy,act,error,clear}=useAction()
  function submit(e) {
    e.preventDefault()
    if (pass.trim().length<12) return
    setReport(null)
    act('verify',()=>run(remove?'file.removeBackup':'file.verifyBackup',{passphrase:pass}),result=>{
      setPass('')
      setReport(result)
    })
  }
  return <form className="stack pref-inset" onSubmit={submit}>
    <h3>{remove?'Remove a backup':'Verify a backup'}</h3>
    <p>{remove?'Verify a different backup first in this session. Choose the copy to remove and confirm it is not under a retention requirement or hold. Only that file moves to the system trash.':
      'Check an encrypted backup for this company without restoring it or changing your records.'}</p>
    <label className="field">Backup passphrase
      <input type="password" autoComplete="off" required minLength={12} maxLength={256} value={pass} readOnly={!!busy}
        onChange={e=>{setPass(e.target.value);clear();setReport(null)}}/>
    </label>
    <small>Use the passphrase of 12 or more characters that protected this backup.</small>
    <div><button className={remove?'danger':'primary'} disabled={!!busy || pass.trim().length<12}>{busy?'Checking backup…':remove?'Choose backup to remove…':'Choose backup to verify…'}</button></div>
    <Failure error={error}/>
    {report && <div className="notice stack" role="status">
      <strong>{report.name} · {remove?'Moved to trash':'Integrity checks passed'}</strong>
      {!remove && <>
        <p>{report.company} · {count(report.leads,'lead')} · {count(report.quotes,'proposal')}</p>
        <small>{report.createdAt?'Saved '+date(report.createdAt):'Save time unavailable'}. Restore separately to test recovery.</small>
        <button type="button" onClick={()=>go('restore')}>Restore separately…</button>
      </>}
    </div>}
  </form>
}

function Restored({go,run,org}) {
  const [report,setReport]=useState(null)
  const {busy,error,act}=useAction()
  const check=()=>act('check',()=>run('settings.checkRestored'),setReport)
  useEffect(()=>{check()},[])
  return <section className="narrow stack pref">
    <header><h1>Check restored data</h1><p className="muted">{org.name}</p></header>
    {report && <>
      <strong>Restored {date(report.restoredAt)}</strong>
      <div className="pref-facts">
        <div>Business records <strong>{report.records}</strong></div>
        <div>Leads <strong>{report.leads}</strong></div>
        <div>Proposals <strong>{report.quotes}</strong></div>
        <div>Private files <strong>{report.files}</strong></div>
        <div>File versions linked to work <strong>{report.references-report.missing} of {report.references}</strong></div>
        <div>Saved outputs verified <strong>{report.outputs-report.damaged} of {report.outputs}</strong></div>
      </div>
      {(report.missing+report.damaged)>0 ? <p role="alert" className="notice danger">Some files or saved results failed verification. Keep work paused and try a different backup.</p> :
        <p role="status">No missing references or damaged results found. Compare the totals with your original records.</p>}
      <p className="notice">{report.isolated ? 'Work and schedules are paused. The model is disconnected and file grants have been removed.' : 'Work, model or employee access has changed since restore. Review permissions before assigning work.'}</p>
      <small>Checked {date(report.checkedAt)}. These checks use the local copy.</small>
    </>}
    <Failure error={error}/>
    <div className="row">
      <button disabled={!!busy} onClick={check}>{busy?'Checking…':'Check again'}</button>
      <button onClick={()=>go('business')}>Review records</button>
      <button onClick={()=>go('team')}>Review Team</button>
      <button onClick={()=>go('restore')}>Try another copy</button>
    </div>
  </section>
}

// Keep large archives out of the DOM until requested. Page by complete
// lines so a multibyte character cannot split across two pages.
function ExportText({value}) {
  const [open,setOpen]=useState(false)
  const [index,setIndex]=useState(0)
  const chunks=useMemo(()=>{
    if (!open) return []
    const result=[]
    let pos=0
    while (pos<value.length) {
      const end=value.indexOf('\n',pos+32768)
      const next=end<0 ? value.length : end+1
      result.push(value.slice(pos,next))
      pos=next
    }
    return result
  },[value,open])
  return <details onToggle={e=>setOpen(e.target.open)}><summary>Review complete JSON</summary>
    {open && <>
      {chunks.length>1 && <div className="between">
        <button disabled={!index} onClick={()=>setIndex(index-1)}>Previous</button>
        <small role="status">Page {index+1} of {chunks.length}</small>
        <button disabled={index>=chunks.length-1} onClick={()=>setIndex(index+1)}>Next</button>
      </div>}
      <pre key={index} tabIndex={0} className="pref-preview" aria-label="Company export preview">{chunks[index]}</pre>
    </>}
  </details>
}

function ExportPreview({run,notify,close}) {
  const {busy,error,act}=useAction()
  const [report,setReport]=useState(null)
  function preview() {
    setReport(null)
    act('preview',()=>run('file.data',{preview:true}),result=>{
      const {company,exportedAt}=JSON.parse(result.preview)
      setReport({company,exportedAt,preview:result.preview,bytes:new TextEncoder().encode(result.preview).length})
    })
  }
  useEffect(()=>{preview()},[])
  function save() {
    act('save',()=>run('file.data',{preview:report.preview}),result=>{
      if(result) {notify('Company data exported.');close()}
    })
  }
  return <section className="pref-inset stack">
    <h3>Preview export</h3>
    <p className="notice">This copy is unencrypted. Anyone with the file can read it. Save it in a private folder.</p>
    {busy==='preview' && <span role="status">Preparing a local preview…</span>}
    {report && <>
      <p><strong>{report.company.name}</strong> · JSON · {byteSize(report.bytes)} · {date(report.exportedAt)}</p>
      <div className="pref-facts">{[['Leads','leads'],['Proposals','quotes'],['Business records','records'],['Employee profiles and memory','employees'],
        ['Assignments','jobs'],['Notes','notes'],['Schedules','routines'],['Activity entries','events']].map(([label,key])=>
          <div key={key}>{label}<strong>{report.company[key].length}</strong></div>)}</div>
      <small>Private files, assignments with attachments, unsaved drafts, preferences and model credentials are excluded. This file cannot restore a company.</small>
      <ExportText value={report.preview}/>
    </>}
    <Failure error={error}/>
    <div className="row">
      <button disabled={!!busy} onClick={close}>Cancel</button>
      <button disabled={!!busy} onClick={preview}>Refresh preview</button>
      {report && <button disabled={!!busy} onClick={save}>{busy==='save'?'Saving…':'Save unencrypted JSON…'}</button>}
    </div>
  </section>
}

function NotificationSettings({org,run,go,notify}) {
  const localZone=Intl.DateTimeFormat().resolvedOptions().timeZone
  const current={enabled:!!org.settings.notifications,quiet:false,start:'20:00',end:'08:00',zone:localZone,failuresOnly:false,...org.settings.alerts}
  const zones=[...new Set([localZone,current.zone,'UTC',...Intl.supportedValuesOf('timeZone')])]
  const [prefs,setPrefs]=useState(current)
  const {busy,act,error,clear}=useAction()
  const change=patch=>{clear();setPrefs({...prefs,...patch})}
  const dirty=Object.keys(current).some(key=>current[key]!==prefs[key])
  const invalid=prefs.quiet && (!prefs.start || !prefs.end || prefs.start===prefs.end)
  const day=org.events.filter(e=>Date.parse(e.at)>=Date.now()-86400000)
  const finished=day.filter(e=>e.type==='job.completed').length
  const blocked=day.filter(e=>['job.failed','job.interrupted'].includes(e.type)).length
  return <section className="narrow stack pref">
    <header><h1>Notifications</h1><p className="muted">{org.name} · On this device</p></header>
    {org.settings.notifications&&<div className="between">
      {Date.parse(org.settings.snoozeUntil)>Date.now()?<>
        <span>Alerts snoozed until {date(org.settings.snoozeUntil)}</span>
        <button disabled={!!busy} onClick={()=>act('wake',()=>run('settings.wake'),()=>notify('Alerts resumed.'))}>Resume alerts</button>
      </>:<button disabled={!!busy} onClick={()=>act('snooze',()=>run('settings.snooze'),()=>notify('Desktop alerts snoozed. Work continues.'))}>Snooze 1 hour</button>}
    </div>}
    <form className="card stack" onSubmit={e=>{
      e.preventDefault()
      if(!invalid) act('save',()=>run('settings.notifications',prefs),()=>notify('Notification preferences saved.'))
    }}>
      <label className="pref-check"><input type="checkbox" checked={prefs.enabled} onChange={e=>change({enabled:e.target.checked})}/>
        <span>Desktop notifications<small>Show a generic alert for completed or interrupted work when this company is open in the background. Your system may block alerts.</small></span>
      </label>
      <label className="pref-check"><input type="checkbox" checked={prefs.failuresOnly} onChange={e=>change({failuresOnly:e.target.checked})}/>Only alert me about failed or interrupted work</label>
      <label className="pref-check"><input type="checkbox" checked={prefs.quiet} onChange={e=>change({quiet:e.target.checked,start:prefs.start||'20:00',end:prefs.end||'08:00'})}/>Quiet hours</label>
      {prefs.quiet && <>
        <div className="pref-limit-fields">
          <label className="field">Start time<input required type="time" value={prefs.start} onChange={e=>change({start:e.target.value})}/></label>
          <label className="field">End time<input required type="time" value={prefs.end} onChange={e=>change({end:e.target.value})}/></label>
        </div>
        <label className="field">Time zone<select value={prefs.zone} onChange={e=>change({zone:e.target.value})}>
          {zones.map(zone=><option key={zone}>{zone}</option>)}
        </select></label>
        {invalid ? <p role="alert" className="danger">Enter different start and end times.</p> :
          <small>Muted {prefs.start} to {prefs.end}{prefs.start>prefs.end?' the next day':''}. Check the briefing below for missed updates.</small>}
      </>}
      <details><summary>Preview alert</summary><div className="notice">
        <strong>RunOrgs</strong><p>An assignment has an update.</p><small>Preview only. Names and task details stay hidden.</small>
      </div></details>
      <Failure error={error}/>
      {dirty && <div className="row">
        <button className="primary" disabled={!!busy||invalid}>Save preferences</button>
        <button type="button" disabled={!!busy} onClick={()=>change(current)}>Cancel</button>
      </div>}
    </form>
    <div className="pref-inset stack">
      <div><h2>Daily briefing</h2><small>Last 24 hours · Activity on this device</small></div>
      <div className="pref-facts">
        <div>Completed assignments<strong>{finished}</strong></div>
        <div>Failed or interrupted attempts<strong>{blocked}</strong></div>
        <div>Active now<strong>{org.jobs.filter(active).length}</strong></div>
      </div>
      <div className="row"><button onClick={()=>go('inbox')}>Open Inbox</button><button onClick={()=>go('activity')}>Activity</button></div>
    </div>
    <button className="ghost" onClick={()=>go('settings')}>All settings</button>
  </section>
}

function ConnectionCheck({org,run,go,compact=false}) {
  const {busy,error,act,stop,stopped}=useAction()
  const [result,setResult]=useState(null)
  const model=org.settings.model
  function check() {
    setResult(null)
    act('discover',()=>checkLocal(org,'model.discover'),value=>setResult({...value,at:new Date().toISOString()}))
  }
  const ready=result?.ollama && result?.hermes && result.models.length
  return <section className="pref-inset stack">
    <div className="between">
      <h2>Local model health</h2>
      {!stopped && <button onClick={check} disabled={!!busy}><RefreshCw size={15}/>{busy?'Checking…':result?'Check again':compact?'Run checks':'Check connection'}</button>}
    </div>
    {(busy || stopped) && <StopWaiting {...{stop,stopped}} retry={check}/>}
    {!result && <p className="muted">Check for Hermes, Ollama and available models. This can start Ollama on your computer. No records are shared.</p>}
    {result && <>
      <div className="pref-facts" role="status">
        <div>Hermes environment<strong>{result.hermes?'Found':'Missing'}</strong></div>
        <div>Ollama<strong>{result.ollama?'Responding':'Unavailable'}</strong></div>
        <div>Compatible models<strong>{result.ollama?result.models.length:'Unknown'}</strong></div>
        {model && <div>{titleFor(model)}<strong>{result.models.includes(model)?'Installed':'Unavailable'}</strong></div>}
      </div>
      <small>Checked {date(result.at)}. Use Test connection to verify a model response.</small>
      {!!ready ? <button onClick={()=>go('connect')}>Open model settings</button> : <>
        <p>{result.message}</p><SetupGuidance {...{run,discovery:result}}/>
      </>}
    </>}
    <Failure error={error}/>
  </section>
}

function HostStatus({org,run,go}) {
  const [host,setHost]=useState(null)
  const [at,setAt]=useState(Date.now)
  const {busy,act,error,stop,stopped}=useAction()
  function probe() {
    act('host',()=>checkLocal(org,'settings.checkHost'),value=>{
      setHost(value)
      setAt(Date.now())
    })
  }
  useEffect(()=>{probe()},[])
  useEffect(()=>{
    if(stopped)return
    const tick=setInterval(()=>{
      setAt(Date.now())
      if (!document.hidden) probe()
    },15000)
    return ()=>clearInterval(tick)
  },[stopped])
  const age=host ? at-Date.parse(host.checkedAt) : Infinity
  const stale=age>=45000 || !!error
  const running=org.jobs.filter(j=>j.status==='running'||j.status==='stopping')
  const upcoming=(org.routines || []).filter(r=>!r.paused && r.dates?.[0]).sort((a,b)=>a.dates[0].localeCompare(b.dates[0]))[0]
  const eventRules=(org.routines || []).filter(r=>!r.paused && r.repeat==='event').length
  return <section className="narrow pref stack">
    <header><p className="eyebrow">{org.name}</p><h1>Execution host</h1><p className="muted">This computer runs your employees. Keep it awake and RunOrgs open for scheduled work.</p></header>
    <div className="card stack">
      <div className="between">
        <strong>{stopped?'Status refresh paused':!host && !error?'Checking this computer…':age>=90000?'Local service unavailable':stale?'Last known status':org.paused?'Company work paused':'Local service responding'}</strong>
        {!stopped && <button className="ghost" disabled={!!busy} onClick={probe}><RefreshCw size={15}/>Check again</button>}
      </div>
      {(busy || stopped) && <StopWaiting {...{stop,stopped}} retry={probe}/>}
      {host && <>
        <div className="pref-facts">
          <div>Last service check<strong>{date(host.checkedAt)}</strong></div>
          <div>Device<strong>{{darwin:'macOS',win32:'Windows',linux:'Linux'}[host.platform]||host.platform} · {host.arch}</strong></div>
          <div>Employees working<strong>{running.length} of {org.settings.concurrency??3}</strong></div>
          <div>Waiting assignments<strong>{org.jobs.filter(j=>j.status==='queued').length}</strong></div>
          <div>Next scheduled time<strong>{upcoming?date(upcoming.dates[0]):'None'}</strong></div>
          {!!eventRules && <div>Event routines enabled<strong>{eventRules}</strong></div>}
          <div>Company data size<strong>{byteSize(host.companyBytes)}</strong></div>
          <div>Disk space available<strong>{byteSize(host.diskAvailable)}</strong></div>
          <div>Free memory<strong>{byteSize(host.memoryAvailable)} of {byteSize(host.memoryTotal)}</strong></div>
        </div>
        <small>Data size counts the current workspace before encryption. Backups, exports and other companies use additional space.</small>
      </>}
      <Failure error={error}/>
      {running.map(job=><button key={job.id} onClick={()=>go('computer',job.employeeId)}>
        <Monitor size={15}/>{org.employees.find(e=>e.id===job.employeeId)?.name} · Computer
      </button>)}
      {!org.sample && <div className="row">
        <button onClick={()=>go('pause')}>{org.paused?'Review pause':'Pause new work'}</button>
        <button onClick={()=>go('settings','usage')}>Usage</button>
      </div>}
    </div>
    {!org.sample && <ConnectionCheck {...{org,go,run}}/>}
    <div className="row">
      <button onClick={()=>go('settings','diagnostics')}>Diagnostics</button>
      <button className="ghost" onClick={()=>go('settings')}>All settings</button>
    </div>
  </section>
}

function Updates({org,go,run}) {
  const [release,setRelease]=useState(null)
  const {busy,act,error,stop,stopped}=useAction()
  const check=()=>{
    setRelease(null)
    act('release',()=>checkLocal(org,'file.checkUpdates'),setRelease)
  }
  return <section className="narrow stack pref">
    <header><h1>Install and updates</h1><p className="muted">Check this desktop app against the latest public release.</p></header>
    {org.sample ? <div className="notice">Open a live company before checking GitHub. The example stays offline.</div> : <section className="card stack">
      <p>Checking contacts GitHub for the published RunOrgs version. No company records are sent. Installation is manual.</p>
      {!stopped && <button className="primary" onClick={check} disabled={!!busy}>{busy==='release'?'Checking GitHub…':'Check for updates'}</button>}
      {(busy==='release' || stopped) && <StopWaiting {...{stop,stopped}} retry={check}/>}
      {release && <div role="status" className="pref-facts">
        <div>Installed version<strong>{release.installed}</strong></div>
        <div>Latest stable release<strong>{release.latest || 'Unavailable'}</strong></div>
        <p>{release.available===null?'Could not verify a published version.':release.available?'A newer version is listed.':'No newer stable version is listed.'}</p>
        <small>Checked {date(release.checkedAt)}. This comparison does not verify package signatures.</small>
      </div>}
      <Failure error={error}/>
      <button className="text-link" disabled={!!busy} onClick={()=>act('open',()=>run('file.installHelp',{tool:'releases'}))}>View releases on GitHub ↗</button>
    </section>}
    <section className="stack">
      <h2>Before updating or removing the app</h2>
      <p>Finish or stop work and verify a separate backup for each company. Quit RunOrgs before replacing the app. Only install a package you trust.</p>
      <p>Removing the app and deleting company data are separate operations. Use your operating system to remove the app. Keep your backup and device key safe.</p>
      <div className="row">
        {!org.sample && <button onClick={()=>go('settings','backup')}>Open backups</button>}
        {!org.sample && <button onClick={()=>go('settings','repair')}>Repair…</button>}
        {!org.sample && <button onClick={()=>go('settings','uninstall')}>Remove app…</button>}
        <button onClick={()=>go('settings','host')}>Check this computer</button>
        <button className="ghost" onClick={()=>go('settings')}>All settings</button>
      </div>
    </section>
  </section>
}

function Maintenance({org,go,run,removal}) {
  const {act,busy,error,stop,stopped}=useAction()
  const [info,setInfo]=useState(null)
  const [reset,setReset]=useState(false)
  const [receipt,setReceipt]=useState('')
  function load(){act('appInfo',()=>checkLocal(org,'file.appInfo'),setInfo)}
  useEffect(load,[])
  const manager={darwin:'Finder',win32:'File Explorer',linux:'your file manager'}[info?.platform]
  return <section className="narrow stack pref">
    <header>
      <div className="eyebrow">{org.name} · This device</div>
      <h1>{removal?'Remove RunOrgs':'Repair RunOrgs'}</h1>
      {info && <p className="muted">RunOrgs {info.version} · {info.packaged?'Installed app':'Development build'}</p>}
    </header>
    {(busy==='appInfo'||stopped) && <StopWaiting {...{stop,stopped}} retry={load}/>}
    {removal ? <>
      <div className="notice">Removing the app stops local work on this device. It leaves company records, keys and backup files in place.</div>
      <section className="stack">
        <h2>Before you quit</h2>
        <p>Review unfinished work in every company and verify a portable backup for each. Scheduled device copies need the original device key.</p>
        <div className="row">
          <button onClick={()=>go('work','active')}>Review active work</button>
          <button onClick={()=>go('settings','verify')}>Verify backup</button>
        </div>
      </section>
      {info && <div className="card stack">
        <h2>Remove the app manually</h2>
        {!info.packaged?<p>This copy runs from source. Quit the development process. There is no installed RunOrgs app to reveal or remove here.</p>:<>
          {info.platform==='darwin'?<p>Reveal RunOrgs in Finder. Quit RunOrgs, then move the selected RunOrgs app to the Trash. Keep the separate workspace data.</p>:
            info.platform==='win32'?<p>Reveal RunOrgs in File Explorer and exit the app. Use Settings → Apps → Installed apps for an installed copy. For a portable copy, remove only the extracted app folder.</p>:
              <p>Locate RunOrgs and quit. Use the package manager that installed it or remove only the extracted portable app folder.</p>}
          <p className="muted">Reveal opens {manager || 'the file manager'}. It does not remove any files.</p>
          <button disabled={!!busy} onClick={()=>act('reveal',()=>run('file.revealApp'),()=>setReceipt('Requested the app location. Nothing was removed.'))}>Reveal app…</button>
        </>}
      </div>}
    </>:<>
      <p>Choose the problem you see. Changes to preferences apply to this company only.</p>
      <ConnectionCheck {...{org,run,go}}/>
      <section className="card stack">
        <h2>Display or alerts look wrong</h2>
        {reset ? <>
          <p>Use the system theme and standard spacing. Disable desktop alerts and clear quiet hours. Keep your work, models, limits and app lock.</p>
          <div className="row">
            <button autoFocus disabled={!!busy} onClick={()=>setReset(false)}>Cancel</button>
            <button disabled={!!busy} onClick={()=>act('reset',()=>run('settings.reset'),()=>{
              setReset(false);setReceipt('Display and alert defaults restored. Company records unchanged.')
            })}>Apply defaults</button>
          </div>
        </>:<div><button disabled={!!busy} onClick={()=>setReset(true)}>Restore defaults…</button></div>}
      </section>
      <div className="stack">
        <h2>Still having trouble?</h2>
        <p>Check the local service and available storage, or preview a redacted report. Save a separate backup before replacing the app.</p>
        <div className="row">
          <button onClick={()=>go('settings','host')}>Host status</button>
          <button onClick={()=>go('settings','diagnostics')}>Preview diagnostics</button>
          <button onClick={()=>go('settings','backup')}>Open backups</button>
        </div>
      </div>
    </>}
    <Failure error={error}/>
    {error && !info && <button onClick={load}>Check again</button>}
    {receipt && <p role="status" className="notice">{receipt}</p>}
    <button className="ghost" onClick={()=>go('settings','updates')}>Back to install and updates</button>
  </section>
}
