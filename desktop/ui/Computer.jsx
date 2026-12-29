import React,{useRef,useState,useEffect} from 'react'
import {Monitor,Lock,RefreshCw,FileText,Plus,Minus,Maximize2,ArrowRight,Globe,Play,Folder,Power,Eye} from 'lucide-react'
import {LinuxDesktop} from './LinuxDesktop'
import './Computer.css'
import './LinuxDesktop.css'
const states={asleep:'Asleep',online:'Awake',private:'You have control',locked:'Waiting for you',starting:'Starting',archived:'Archived',unavailable:'Unavailable'}
const date=v=>new Date(v).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit'})
const views=new WeakMap()
export function Computer(props){
  const {route,org}=props
  return <ComputerViews key={org.id+'/'+route.id+'/'+(route.linux?'linux':'reader')} {...props}/>
}
function ComputerViews(props){
  const {route,org}=props
  const [linux,select]=useState(()=>views.get(route.historyKey)??!!(route.linux||org.computers?.[route.id]?.linuxHeld))
  function choose(value){
    if(route.historyKey)views.set(route.historyKey,value)
    select(value)
  }
  const tabs=<div className="computer-views" role="group" aria-label="Computer view">
    <button aria-pressed={!linux} onClick={()=>choose(false)}>Workspace</button>
    <button aria-pressed={linux} onClick={()=>choose(true)}>Linux desktop</button>
  </div>
  const person=org.employees.find(e=>e.id===route.id&&!e.archived)
  if(linux&&person&&!org.sample)return <LinuxDesktop {...props} person={person} tabs={tabs}/>
  return <Workspace {...props} tabs={tabs} openLinux={()=>choose(true)}/>
}
function Workspace({org,route,go,run,tabs,openLinux}){
  const employeeId=route.id
  const person=org.employees.find(e=>e.id===employeeId&&!e.archived)
  const meta=org.computers?.[employeeId]||{}
  const [status,setStatus]=useState(null),[busy,start]=useState(''),[error,fail]=useState('')
  const [ticket,connect]=useState(''),[image,display]=useState(null),[zoom,resize]=useState(0)
  const [preview,inspect]=useState(null),[url,address]=useState(route.source||''),[confirm,type]=useState('')
  const [now,tick]=useState(Date.now())
  const alive=useRef(false),watch=useRef(''),docs=useRef(),serial=useRef(0)
  const active=org.jobs.find(j=>j.employeeId===employeeId&&['running','stopping'].includes(j.status))||
    org.jobs.find(j=>j.employeeId===employeeId&&j.status==='queued')
  const phase=status?.phase
  const controlled=meta.held||phase==='locked'||phase==='private'
  const send=(action,data={})=>run('computer.'+action,{employeeId,...data})
  function reset(){
    const old=watch.current
    watch.current=''
    connect('');display(null);resize(0)
    if(old)send('stop',{ticket:old}).catch(()=>{})
  }
  async function poll(){
    const seq=++serial.current
    try{
      const status=await send('status')
      if(!alive.current||seq!==serial.current)return
      setStatus(status)
      tick(Date.now())
      if(status.phase!=='online'||!status.at&&!watch.current)reset()
      inspect(old=>old&&status.documents.some(x=>x.id===old.id&&x.version===old.version)?old:null)
    }catch(e){
      if(alive.current){setStatus({phase:'unavailable'});fail(e.message);reset()}
    }
  }
  useEffect(()=>{
    if(org.sample||!person)return
    alive.current=true
    poll()
    const timer=setInterval(poll,2200)
    return()=>{
      clearInterval(timer)
      alive.current=false
      const old=watch.current
      watch.current=''
      if(old)window.runorgs.call('computer.stop',{employeeId,ticket:old},org.id).catch(()=>{})
    }
  },[org.id,employeeId,!!person])
  useEffect(()=>{
    if(!person||org.sample)return
    if(meta.held)reset()
    poll()
  },[org.rev])
  useEffect(()=>{
    if(!ticket)return
    let ended=false,timer
    async function next(){
      try{
        const result=await window.runorgs.call('computer.frame',{employeeId,ticket},org.id)
        if(ended||ticket!==watch.current)return
        if(!result.ok)throw Error(result.error)
        if(!result.value.changed){display(result.value);tick(Date.now())}
        timer=setTimeout(next,700)
      }catch(e){if(!ended){reset();fail('Viewer disconnected. '+e.message)}}
    }
    next()
    return()=>{ended=true;clearTimeout(timer)}
  },[ticket])
  async function act(action,data={}){
    if(busy)return
    start(action);fail('')
    try{
      if(['take','restart','recreate','sleep','archive'].includes(action))reset()
      const response=await send(action,{...data,ticket:watch.current})
      if(!alive.current){
        if(response?.ticket)window.runorgs.call('computer.stop',{employeeId,ticket:response.ticket},org.id)
        return
      }
      if(action==='watch'){watch.current=response.ticket;connect(response.ticket);display(null)}
      if(action==='last')display(response)
      if(action==='open')inspect(response)
      if(action==='read'&&!watch.current){
        const result=await send('watch')
        if(alive.current){watch.current=result.ticket;connect(result.ticket)}
      }
      type('')
    }catch(e){fail(e.message)}
    finally{start('');if(alive.current)poll()}
  }
  if(!person||org.sample)return <section className="page stack"><h1>Computer unavailable</h1><p>Open an active employee in a live company.</p><button onClick={()=>go('team')}>Team</button></section>
  const latest=org.events.find(e=>e.objectId===employeeId&&e.type.startsWith('computer.'))
  const live=ticket&&image&&now-Date.parse(image.at)<4500
  const view=!phase?'Checking connection…':busy==='take'?'Pausing employee…':['start','watch','restart','recreate'].includes(busy)?'Starting…':controlled?(phase==='private'?'You have control':'Waiting for you'):live?'Live · View only':states[phase]
  return <section className="page stack computers">
    <div className="between computer-view-bar"><button className="ghost" onClick={()=>go('employee',person.id)}>View {person.name} <ArrowRight size={15}/></button>
      {tabs}
      <button className="ghost" disabled={!!busy} onClick={()=>{fail('');poll()}}><RefreshCw size={14}/>Check connection</button></div>
    <div className="between"><div><h1>{person.name}’s computer</h1>
      <div className="machine-status" role="status"><span className={'pulse '+(live?'on':'')}/>{view}</div></div>
      <div className="row">
        {!meta.linuxHeld&&phase==='asleep'&&<button className="primary" disabled={!!busy} onClick={()=>act('start')}><Play size={15}/>Start computer</button>}
        {phase==='online'&&!ticket&&<button className="primary" disabled={!!busy} onClick={()=>act('watch')}><Eye size={16}/>{error?'Reconnect':'Watch live'}</button>}
        {meta.linuxHeld?<button className="primary" onClick={openLinux}><Lock size={15}/>Open Linux desktop</button>:
          phase==='archived'?<button disabled={!!busy} onClick={()=>act('restore')}>Restore computer</button>:
          <button disabled={!status||!!busy} onClick={()=>act('take')}><Lock size={15}/>{controlled?'Open private control':'Take control privately'}</button>}
      </div>
    </div>
    {error&&<p className="notice" role="alert">{error}</p>}
    {active&&<button className="ledger-line" onClick={()=>go('task',active.id)}><FileText size={16}/><span className="leading">{active.title}<small>{active.progress||active.status}</small></span>Open work <ArrowRight size={15}/></button>}
    {controlled?<div className="notice stack">
      <strong>Employee input is blocked</strong>
      {meta.linuxHeld?<p>Open Linux desktop to return control or keep {person.name} paused.</p>:
        <p>Use the private window to inspect files, browse an open public page or edit a note. Choose Return control there to restart the interrupted assignment or leave the employee paused. Closing the window locks it.</p>}
      {latest?.type==='computer.blocked'&&<p role="alert">{latest.message}</p>}
      {phase==='private'&&<button onClick={()=>act('leave')}>Lock and leave</button>}
    </div>:<>
      {(ticket||image)&&<div className="screen">
        <div className="between">
          <div className="row"><button aria-label="Fit" onClick={()=>resize(0)}><Maximize2 size={15}/>Fit</button>
            <button aria-label="Zoom out" disabled={zoom===50} onClick={()=>resize(Math.max(50,(zoom||100)-25))}><Minus size={16}/></button>
            <small>{zoom?zoom+'%':'Auto'}</small>
            <button aria-label="Zoom in" disabled={zoom===300} onClick={()=>resize(Math.min(300,(zoom||100)+25))}><Plus size={16}/></button></div>
          <button className="ghost" onClick={reset}>{ticket?'Stop stream':'Close image'}</button>
        </div>
        <div className="glass" tabIndex={0}>{image?<img src={image.src} style={{width:zoom?1152*zoom/100+'px':'100%',maxHeight:zoom?'none':'min(55vh, 660px)',objectFit:'contain'}} alt={'Employee workspace for '+person.name}/>:<p>Connecting to the window…</p>}</div>
        <div className="between"><small>{image?(live?'Frame · ':'Last image · ')+date(image.at):'Waiting for a frame'} · No input or recording</small>
          <button className="ghost" onClick={()=>docs.current?.focus()}>Downloads</button></div>
      </div>}
      {phase!=='archived'&&<div className="stack">
        {!ticket&&!image&&<div className="card between"><div className="row"><Monitor size={24}/><div><b>Local workspace</b><p className="muted">Documents and a public reader. Work stays saved while the display sleeps.</p></div></div>
          {status?.at&&<button disabled={!!busy} onClick={()=>act('last')}>View last image</button>}</div>}
        <div className="row"><button onClick={()=>go('assign',person.id)}><Plus size={15}/>Assign work</button>
          <button onClick={()=>go('files')}><Folder size={15}/>Files</button>
          <button onClick={()=>go('settings','host')}>Connection</button></div>
        <details className="card" open={!!route.source||undefined}>
          <summary>Open a public website</summary>
          <form className="stack" onSubmit={e=>{e.preventDefault();act('read',{url})}}>
            <label className="field">Public page<input type="url" value={url} onChange={e=>address(e.target.value)} placeholder="https://…" required/></label>
            <p className="muted">The reader retrieves text over HTTPS. Scripts, accounts, forms and downloads are blocked. The site receives a page request. No browser cookies are used.</p>
            <div className="row"><button disabled={!!busy||!url.trim()||!!active}><Globe size={15}/>{busy==='read'?'Opening…':'Open in reader'}</button>
              {busy==='read'&&<button type="button" onClick={()=>send('cancelRead').catch(e=>fail(e.message))}>Stop waiting</button>}
              <button type="button" disabled={!url.trim()||!!busy} onClick={()=>go('assign',person.id,{url})}>Ask {person.name} to read it</button></div>
          </form>
        </details>
      </div>}
    </>}
    {!meta.archived&&<div className="stack">
      <div className="between"><h2 tabIndex={-1} ref={docs}>Documents and downloads</h2><button disabled={!!busy} onClick={()=>go('files',undefined,{openPicker:true})}>Upload file…</button></div>
      {!status?.documents?.length&&<p className="muted">No finished work or shared files yet. Upload a text file and grant access to this employee.</p>}
      {status?.documents?.map(m=><button className="ledger-line" key={m.id} onClick={()=>act('open',{id:m.id})}>
        <FileText size={15}/><span className="leading">{m.name}<small>{m.kind}{m.version?' · v'+m.version:''}</small></span>Preview <ArrowRight size={14}/></button>)}
      {preview&&<div className="card stack"><div className="between"><h2>{preview.name}</h2><button onClick={()=>inspect(null)}>Close preview</button></div>
        <p className="note">{preview.text}</p><button onClick={()=>preview.jobId?go('task',preview.jobId):go('files',preview.id)}>{preview.jobId?'Open work':'Manage access'}</button></div>}
    </div>}
    <details className="card"><summary>Maintenance</summary>
      <div className="stack">
        <p className="muted">Last check · {status?.checked?date(status.checked):'Unavailable'}. The reader and scratchpad use separate sessions. Clipboard and external sign-in are disabled.</p>
        {controlled?<p>Return control before maintenance.</p>:phase==='archived'?<>
          <p>Deleting removes the private scratchpad and snapshot on this device. Work, shared files, backups and receipts remain.</p>
          <input placeholder={'Type '+person.name} aria-label="Confirm name" value={confirm} onChange={e=>type(e.target.value)}/>
          <button disabled={!!busy||confirm!==person.name} className="danger" onClick={()=>act('erase',{confirm,version:meta.version})}>Delete private files</button>
        </>:<>
          <div className="row">
            <button disabled={!!busy||phase!=='online'} onClick={()=>act('sleep')}><Power size={15}/>Sleep display</button>
            <button disabled={!!busy} onClick={()=>act('restart')}>Restart display</button>
            <button disabled={!!busy||!!active} onClick={()=>act('archive')}>Archive computer</button>
          </div>
          <p>Restarting the display keeps the public page. Recreating it clears the page. Neither removes documents or restarts tasks. Archiving blocks new assignments.</p>
          <input placeholder={'Type '+person.name} aria-label="Confirm name" value={confirm} onChange={e=>type(e.target.value)}/>
          <button disabled={!!busy||confirm!==person.name} onClick={()=>act('recreate',{confirm})}>Recreate computer</button>
        </>}
        <button onClick={()=>go('settings','diagnostics')}>View diagnostics</button>
      </div>
    </details>
  </section>
}
