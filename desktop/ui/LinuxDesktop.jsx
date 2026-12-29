import React,{useCallback,useEffect,useRef,useState} from 'react'
import {staticHost} from '../service/websitePolicy.mjs'
import {
  ArrowRight,Calculator,Download,Eye,FileText,Globe,Keyboard,Lock,Maximize,Minimize,
  Minus,Monitor,Play,Plus,Power,RefreshCw,ShieldCheck
} from 'lucide-react'

const names={firefox:'Firefox',editor:'Text editor',calculator:'Calculator'}
const pending={build:'Preparing desktop…',wake:'Starting Linux engine…',start:'Starting Linux…',take:'Securing private control…',
  release:'Closing private apps…',sleep:'Stopping Linux…',disable:'Disconnecting…',
  grant:'Allowing access…',autonomy:'Saving website access…',revoke:'Revoking access…',forget:'Removing employee account…',
  erase:'Removing Linux files…',leave:'Locking…',watch:'Connecting…',app:'Opening app…',recover:'Recovering control…'}
const lifecycle={asleep:'Asleep',starting:'Starting…',online:'Awake',locked:'Waiting for you',
  stopping:'Shutting down…',private:'Private control',archived:'Archived'}

export function LinuxDesktop({org,person,tabs,run,go,route}){
  const id=person.id
  const login=org.jobs.find(j=>j.id===route?.loginJob&&j.employeeId===id&&j.needsSignIn&&j.status==='failed'&&!j.archived&&!j.superseded)
  const [shared,setShared]=useState(null)
  const sharedFile=shared&&org.files?.find(f=>!f.archived&&f.id===shared.id&&f.version===shared.version&&f.grants.includes(id))
  async function share(text){
    const ref=await run('linux.share',{employeeId:id,ticket:session.current?.ticket,text})
    setShared({id:ref.id,version:ref.version})
  }
  const meta=org.computers?.[id]
  const [status,setStatus]=useState(null),[viewer,display]=useState(null)
  const [error,warn]=useState(''),[busy,setBusy]=useState(''),[message,inform]=useState('')
  const [network,setNetwork]=useState(null),[confirm,type]=useState('')
  const live=useRef(false),session=useRef(null),pendingOp=useRef(''),revision=useRef(0)
  const website=network??!!status?.network
  const working=org.jobs.find(j=>j.employeeId===id&&['running','stopping'].includes(j.status))||
    org.jobs.find(j=>j.employeeId===id&&j.status==='queued')
  const signedInWork=working?.status==='running'&&['account','site'].includes(working.linux)
  const workspace=status?.heldBy==='workspace'||(meta?.held&&!meta.linuxHeld&&!status?.heldBy)
  const locked=status?.heldBy==='linux'||meta?.linuxHeld||status?.phase==='locked'||status?.phase==='private'
  const available=status?.ready&&status?.online
  const building=busy==='build'||status?.building
  const archived=meta?.archived||status?.phase==='archived'
  const phase=status?.phase
  const grantURL=status?.siteGrant||status?.pageGrant||''
  const grantVersion=status?.grantVersion||(meta?.siteGrant===grantURL&&meta?.grantVersion)
  const automatic=!!status?.siteGrant&&status.siteAutonomy===true
  const canAutomate=!org.paused&&!person.paused&&!person.awayUntil
  const origin=status?.connectedOrigin||''
  const label=workspace?'Workspace has control':archived?'Archived':viewer?.private?'You have control':
    pending[busy]||(building?'Preparing desktop…':locked?'Waiting for you':!status?'Checking connection…':
      !status.online?'Offline':!status.ready?'Setup needed':lifecycle[phase]||'Unavailable')

  // Frames and input never enter company state, a draft or the action history.
  const call=useCallback(async(action,params={})=>{
    const response=await window.runorgs.call('linux.'+action,{employeeId:id,...params},org.id)
    if(!response.ok)throw Error(response.error||'Cannot reach the desktop. Check the connection.')
    return response.value
  },[id,org.id])
  const detach=useCallback((problem='')=>{
    const old=session.current
    session.current=null
    if(live.current){
      display(null)
      if(problem)warn(problem)
    }
    if(old)call('stop',{ticket:old.ticket}).catch(()=>{
      if(live.current&&!session.current)warn('The viewer closed. Check the connection to verify control.')
    })
  },[call])
  const check=useCallback(async()=>{
    if(pendingOp.current&&pendingOp.current!=='build')return
    const seq=++revision.current
    try{
      const state=await call('status')
      if(!live.current||revision.current!==seq)return
      if(session.current&&state.phase!==(session.current.private?'private':'online'))detach()
      setStatus(state)
    }catch(e){
      if(live.current&&revision.current===seq){
        detach('Cannot reach Linux. Check the connection.')
        setStatus(null)
      }
    }
  },[call,detach])
  useEffect(()=>{
    live.current=true
    let timer
    async function poll(){
      await check()
      if(live.current)timer=setTimeout(poll,5000)
    }
    poll()
    const hide=()=>{if(document.hidden&&session.current)detach()}
    document.addEventListener('visibilitychange',hide)
    return()=>{
      live.current=false
      ++revision.current
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',hide)
      detach()
    }
  },[check,detach])
  async function act(command,data={}){
    if(pendingOp.current)return
    const old=session.current
    ++revision.current
    pendingOp.current=command
    setBusy(command);warn('');inform('')
    try{
      if(['release','leave','sleep','disable','take'].includes(command)){
        session.current=null
        display(null)
      }
      const params={employeeId:id,...data}
      if(['app','leave','release','grant'].includes(command))params.ticket=old?.ticket
      const result=await run('linux.'+command,params)
      if(!live.current||document.hidden){
        if(result?.ticket)call('stop',{ticket:result.ticket}).catch(()=>{})
        return
      }
      if(['watch','start','take'].includes(command)){
        if(!result?.ticket)throw Error('No live view was returned. Check the connection.')
        session.current={ticket:result.ticket,private:command==='take'}
        setStatus(previous=>({...previous,account:false,connected:false,interactive:false,granted:false,url:''}))
        display(session.current)
      }
      if(command==='take'||command==='release'||command==='start')setNetwork(null)
      if(command==='app')setStatus(previous=>({...previous,account:result?.account??data.app==='browser',
        connected:!!result?.connected,url:result?.connected?result.url:'',
        interactive:!!result?.connected&&!!(result.interactive??data.interactive),
        ...(data.app==='connect'?{pageGrant:'',siteGrant:'',grantVersion:'',siteAutonomy:false}:{})}))
      if(command==='grant')setStatus(previous=>({...previous,pageGrant:data.interactive?'':data.url,siteGrant:data.interactive?data.url:'',
        granted:true,grantVersion:result?.grantVersion,siteAutonomy:!!(data.interactive&&data.autonomous)}))
      if(command==='autonomy'){
        setStatus(previous=>({...previous,grantVersion:result?.grantVersion,siteAutonomy:result?.siteAutonomy??data.autonomous}))
        inform(data.autonomous?'Routine steps will run automatically.':'You’ll review each website step in Work.')
      }
      if(command==='revoke'){
        setStatus(previous=>({...previous,pageGrant:'',siteGrant:'',grantVersion:'',siteAutonomy:false}))
        inform('Access revoked. The saved sign-in and earlier results remain.')
      }
      if(command==='forget'){
        setStatus(previous=>({...previous,connectedOrigin:''}))
        inform('Employee account removed from this device. Your private Firefox profile is unchanged.')
      }
      if(command==='release')inform(data.mode==='pause'?'Control returned. Employee paused.':'Control returned. Check Work for progress.')
      if(command==='recover')inform('Linux disconnected. Your employee is paused. Review work before resuming.')
      if(command==='leave')inform('Locked. Reopen private control when you’re ready to return it.')
      if(command==='erase')inform('Linux files and browser data removed.')
      if(command==='build')inform('Linux desktop is ready to start.')
      type('')
    }catch(e){
      if(old&&old!==session.current)call('stop',{ticket:old.ticket}).catch(()=>{})
      if(live.current)warn(e.message)
    }finally{
      pendingOp.current=''
      if(live.current){setBusy('');check()}
    }
  }
  const disabled=!!busy||phase==='starting'||phase==='stopping'||!!building
  const grantInfo=grantURL&&<div className="between linux-access">
    <div>
      <strong>{status.siteGrant?'Interactive website':'Read-only access'} · {person.name}</strong>
      <bdi dir="ltr">{grantURL}</bdi>
      {status.siteGrant&&<small>Same site only · {automatic?'Routine steps run automatically':'Review every step in Work'}</small>}
    </div>
    <div className="row">
      {!archived&&!locked&&!workspace&&!viewer?.private&&available&&status.enabled&&status.network&&
        <button disabled={disabled} onClick={()=>go('assign',id,{linux:status.siteGrant?'site':'account'})}>
          {status.siteGrant?'Use signed-in website':'Read account page'}
        </button>}
      <button disabled={!!busy} onClick={()=>act('revoke')}>Revoke access</button>
    </div>
    {status.siteGrant&&!archived&&!locked&&!workspace&&!viewer?.private&&
      (working?<small>Finish or stop this employee’s work to change how website steps are handled.</small>:
        !automatic&&!canAutomate?<small>Resume company work and reactivate the employee to enable automatic steps.</small>:
        grantVersion&&<ChangeWebsiteAccess key={grantVersion} url={grantURL} {...{automatic,act,disabled,grantVersion}}/>)}
  </div>
  const feedback=<>
    {(error||status?.error)&&<p className="notice" role="alert">{error||status.error}</p>}
    {message&&<p className="notice" role="status">{message}</p>}
  </>
  return <section className="page stack computers linux">
    <div className="between computer-view-bar">
      <button className="ghost" onClick={()=>go('employee',person.id)}>View {person.name} <ArrowRight size={15}/></button>
      {tabs}
      <button className="ghost" disabled={!!busy} onClick={()=>{warn('');check()}}><RefreshCw size={14}/>Check connection</button>
    </div>
    <div className="between">
      <div><h1>{person.name}’s computer</h1>
        <div className="machine-status" role="status">
          <span className={'pulse '+(viewer?'on':'')}/>{label}
          {available&&['online','private'].includes(phase)&&<span>· {status.network?'Public web on':'Local apps only'}</span>}
        </div>
      </div>
      {!archived&&available&&!workspace&&!viewer?.private&&<div className="row">
        {!locked&&phase==='online'&&!viewer&&<button disabled={disabled} onClick={()=>act('watch')}><Eye size={15}/>Watch live</button>}
        {(phase==='online'||locked)&&<button className="primary" disabled={disabled} onClick={()=>act('take')}>
          <Lock size={15}/>{locked?'Open private control':'Take control privately'}
        </button>}
      </div>}
    </div>
    {!viewer&&<>{feedback}{grantInfo}</>}
    {login&&!viewer?.private&&!sharedFile&&<p className="notice">{login.linux==='site'?
      'Take control privately and choose Connect employee account. Select Allow interactive website access, sign in again and check the site before granting access.':
      login.linux==='account'?
      'Take control privately and choose Connect employee account. Check the account page, sign in again and renew read access.':
      <>Take control privately, open Firefox and check the address before signing in. You can share a selection with {person.name}.</>}</p>}
    {sharedFile&&!viewer?.private&&!locked&&!busy&&<div className="notice between">
      <span>Saved to Files · {sharedFile.name}</span>
      <button className="primary" onClick={()=>go('assign',id,{attachment:shared})}>Ask {person.name} about this text <ArrowRight size={15}/></button>
    </div>}
    {viewer?<LinuxViewer key={viewer.ticket} {...{viewer,detach,call,act,busy,person,share,login,grantInfo,feedback,grantURL,origin,automatic,canAutomate}}
      account={!!status?.account} connected={!!status?.connected} interactive={!!status?.interactive} granted={!!status?.granted} url={status?.url} network={!!status?.network}/>:
      workspace?<p className="notice">Return private control in Workspace before using Linux.</p>:
      archived?<p className="notice">Restore the computer in Workspace to use Linux again.</p>:
      !status?null:
      !available||building?<Setup {...{status,building,act,disabled}} waking={busy==='wake'}/>:
      locked?<p className="notice">Work is on hold. Reopen private control to return the computer to {person.name}.</p>:
      phase==='asleep'?<div className="linux-start stack">
        <div className="row"><Monitor size={22}/><h2>{status.enabled?'Start this computer':'Start a Linux desktop'}</h2></div>
        <p>Open apps and browse with Firefox. Saved files stay on this device when the desktop sleeps.</p>
        <label className="linux-network"><input type="checkbox" checked={website} disabled={disabled} onChange={e=>setNetwork(e.target.checked)}/>
          <span>Allow public websites<small>{grantURL&&!website?'Starting offline revokes employee account access.':
            'Sites receive requests from this device. Leave this off for offline work.'}</small></span>
        </label>
        <button className="primary" disabled={disabled} onClick={()=>act('start',{network:website})}>
          <Play size={15}/>{busy==='start'?'Starting Linux…':'Start Linux desktop'}
        </button>
      </div>:
      phase==='online'&&!busy?<p className="muted">The desktop is running. Watch it live or take control to open an app.</p>:null}
    {!viewer&&locked&&!workspace&&phase==='locked'&&<details className="linux-settings">
      <summary>Can’t reopen the private desktop?</summary>
      <div className="stack">
        <p>Disconnect Linux and leave {person.name} paused. Nothing restarts. Save open files first if possible.</p>
        <button disabled={!!busy} onClick={()=>act('recover')}>Return and stay paused</button>
      </div>
    </details>}
    {signedInWork&&!viewer?.private&&<p className="muted">Signed-in work runs separately from this desktop. Follow it in Work without a live stream.</p>}
    {working&&!viewer?.private&&<button className="ledger-line" onClick={()=>go('task',working.id)}>
      <FileText size={16}/><span className="leading">{working.title}<small>{working.progress||working.status}</small></span>
      {working.status==='running'&&working.interaction?'Review website step':'Open work'} <ArrowRight size={15}/>
    </button>}
    {!archived&&!workspace&&!locked&&!viewer?.private&&status?.enabled&&available&&<div className="stack">
      <h2>Assign desktop work</h2>
      <div className="row">
        {status.network&&<button onClick={()=>go('assign',id,{linux:'firefox'})}><Globe size={15}/>Browse a website</button>}
        <button onClick={()=>go('assign',id,{linux:'editor'})}><FileText size={15}/>Write a document</button>
        <button onClick={()=>go('assign',id,{linux:'calculator'})}><Calculator size={15}/>Calculate</button>
      </div>
      <div className="row">
        <button onClick={()=>go('assign',id,{linux:'editApp'})}><FileText size={15}/>Control Text Editor</button>
        <button onClick={()=>go('assign',id,{linux:'calcApp'})}><Calculator size={15}/>Control Calculator</button>
        <small>Give a goal or walk through several steps.</small>
      </div>
      <small>{status.network?'Take control to use private Firefox or connect a dedicated employee account.':
        'To use Firefox, start Linux with public websites enabled.'}</small>
    </div>}
    {!viewer?.private&&status?.online&&!workspace&&!locked&&!building&&<details className="linux-settings">
      <summary>Desktop settings</summary>
      <div className="stack">
        {status.enabled?<><p>Sleep closes open apps and keeps saved files. Start again to change web access. Disconnect to stop using Linux for {person.name}.{grantURL&&' Disconnecting also revokes account access.'}</p>
          {working?<p className="notice">Finish or stop current work before changing the desktop.</p>:<div className="row">
            {phase==='online'&&<button disabled={disabled} onClick={()=>act('sleep')}><Power size={15}/>Sleep Linux desktop</button>}
            <button disabled={disabled} onClick={()=>act('disable')}>Disconnect Linux</button>
          </div>}</>:<details>
          <summary>Remove Linux data…</summary>
          <div className="stack">
            <p>This permanently deletes {person.name}’s Linux files and browser profiles on this device. Company work and copies saved outside Linux remain.</p>
            <label className="field">Type {person.name} to confirm<input autoComplete="off" value={confirm} onChange={e=>type(e.target.value)}/></label>
            <button className="danger" disabled={disabled||confirm!==person.name} onClick={()=>act('erase',{confirm})}>Delete Linux data</button>
          </div>
        </details>}
        {origin&&<div className="linux-profile">
          <strong>Employee account · <bdi dir="ltr">{origin}</bdi></strong>
          {grantURL?<p>Revoke access before removing this account.</p>:
            viewer||phase!=='asleep'||working?<p>Finish work and put Linux to sleep before removing this account.</p>:
            <ForgetAccount key={origin} {...{person,act,disabled}}/>}
        </div>}
      </div>
    </details>}
  </section>
}

function ForgetAccount({person,act,disabled}){
  const [name,type]=useState('')
  return <details onToggle={e=>{if(!e.currentTarget.open)type('')}}>
    <summary>Remove employee account…</summary>
    <div className="stack">
      <p>This removes the employee’s saved sign-in from this device so you can connect another site. Your private Firefox profile and previous results stay intact.</p>
      <label className="field">Type {person.name} to remove the employee account
        <input autoComplete="off" value={name} onChange={e=>type(e.target.value)}/>
      </label>
      <button className="danger" disabled={disabled||name!==person.name} onClick={()=>act('forget',{confirm:name})}>Remove employee account</button>
    </div>
  </details>
}

function Setup({status,act,building,disabled,waking}){
  const install=!status.installed
  const colima=status.profile==='colima'&&!status.online
  const heading=building?'Preparing Linux…':colima?'Linux is offline':install?'Install Docker Desktop':!status.online?'Start Docker':'Set up the desktop'
  return <div className="linux-start stack">
    <div className="row"><Monitor size={22}/><h2>{heading}</h2></div>
    {building?<p>Downloading apps and setting up Linux on this device. Keep RunOrgs and Docker open. This can take several minutes.</p>:
      colima?<><p>Start the local Linux engine to use your employee computers on this device.</p>
        <button className="primary" onClick={()=>act('wake')} disabled={disabled}><Play size={15}/>{waking?'Starting Linux engine…':'Start Linux engine'}</button>
        {status.message&&<details><summary>Manual start</summary><p>{status.message}</p></details>}</>:
      install?<><p>RunOrgs uses Docker to give each employee a separate Linux desktop. Install and open Docker Desktop, then check the connection above.</p>
        <button className="primary" onClick={()=>act('install')} disabled={disabled}><Download size={15}/>Get Docker Desktop</button></>:
      !status.online?<p>{status.message||'Open Docker Desktop or start the local Docker service, then check the connection above.'}</p>:
      <><p>Download Linux, Firefox, a text editor and a calculator. This first setup can take several minutes. Each employee gets separate files.</p>
        <button className="primary" onClick={()=>act('build')} disabled={disabled}><Download size={15}/>Prepare Linux desktop</button></>}
    {status.message&&status.online&&!building&&<small>{status.message}</small>}
  </div>
}

const remoteKeys=/^(?:Enter|Tab|Backspace|Delete|Arrow(?:Up|Down|Left|Right)|PageUp|PageDown|Home|End|F(?:[1-9]|1[012]))$/

function position(event,image){
  const rect=image.getBoundingClientRect()
  return {
    x:Math.max(0,Math.min(image.naturalWidth-1,Math.floor((event.clientX-rect.left)*image.naturalWidth/rect.width))),
    y:Math.max(0,Math.min(image.naturalHeight-1,Math.floor((event.clientY-rect.top)*image.naturalHeight/rect.height)))
  }
}

// Keep input ordered even with slow X11 key injection. Only a private lease
// receives input. Never retry events after a timeout or a change of controller.
function useInput(viewer,call,detach){
  const buffer=useRef([]),timer=useRef(null),inFlight=useRef(false),closed=useRef(false)
  const [sending,setSending]=useState(false)
  function cancel(){
    closed.current=true
    clearTimeout(timer.current)
    buffer.current.length=0
  }
  useEffect(()=>{closed.current=false;return cancel},[])
  async function flush(){
    if(closed.current||inFlight.current||!buffer.current.length)return
    inFlight.current=true
    const events=buffer.current.splice(0,64)
    try{await call('input',{ticket:viewer.ticket,events})}
    catch{
      if(!closed.current){
        cancel()
        detach('Input stopped. Reopen private control and check the desktop before typing again.')
      }
    }finally{
      events.length=0
      inFlight.current=false
      if(!closed.current){
        if(buffer.current.length)flush()
        else setSending(false)
      }
    }
  }
  function send(item){
    if(!viewer.private||closed.current)return
    const queue=buffer.current
    if(queue.length>=128){
      cancel()
      detach('The desktop couldn’t keep up. Reopen private control and check the last change.')
      return
    }
    const last=queue.at(-1)
    if(item.type==='text'&&last?.type==='text'&&last.text.length<128)last.text+=item.text
    else if(item.type==='scroll'&&last?.type==='scroll'&&Math.sign(item.delta)===Math.sign(last.delta))
      last.delta=Math.max(-500,Math.min(500,last.delta+item.delta))
    else queue.push(item)
    if(queue.length===1&&!last&&!inFlight.current){
      setSending(true)
      timer.current=setTimeout(flush,16)
    }
  }
  return {send,sending,cancel}
}

// The service validates the complete destination before any browser launch.
// Catch common mistakes here so a typo never closes the current desktop.
function pageIssue(address,origin){
  if(!address)return ''
  try{
    const page=new URL(address)
    if(!/^https:\/\/[^/]/i.test(address)||page.port||page.username||page.password||
      /[?#\\\s]/.test(address)||!page.hostname.includes('.')||page.href.length>512)
      return 'Use an HTTPS page without credentials, a port, query or fragment.'
    if(origin&&page.origin!==origin)return 'Use a page on '+origin+'. To change sites, remove the employee account in Desktop settings.'
    if(/(?:^|[./_-])(?:log[-_]?(?:in|out)|sign[-_]?(?:in|out|up)|oauth2?|auth|password|checkout|delete|verify|token)(?:$|[./_-])/i.test(page.hostname+decodeURIComponent(page.pathname)))
      return 'Enter the page to open after sign-in. Avoid sign-in or action links.'
    return ''
  }catch{return 'Enter a full HTTPS address.'}
}

function ConnectAccount({origin,grantURL,disabled,act,close}){
  const [address,type]=useState(grantURL)
  const [interactive,setInteractive]=useState(false)
  const [checked,confirm]=useState(false)
  const url=address.trim()
  const issue=pageIssue(url,origin)
  return <form className="linux-connect stack" onSubmit={event=>{
    event.preventDefault()
    if(checked&&url&&!issue&&!disabled)act('app',{app:'connect',url,confirm:true,...(interactive?{interactive:true}:{})})
  }} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close()}}}>
    <label className="field">Account page
      <input autoFocus type="url" dir="ltr" autoComplete="off" spellCheck={false} required maxLength={512}
        placeholder={(origin||'https://studio.example')+'/reports'} value={address} aria-describedby="linux-page-help"
        aria-invalid={!!issue} disabled={disabled} onChange={e=>{type(e.target.value);confirm(false)}}/>
    </label>
    <small id="linux-page-help" className={issue?'danger':''}>{issue||
      'Enter the page to open after sign-in. Leave out passwords, codes and query parameters.'}</small>
    <label className="linux-network"><input type="checkbox" checked={interactive} disabled={disabled}
      onChange={e=>{setInteractive(e.target.checked);confirm(false)}}/>Allow interactive website access</label>
    {interactive?<p className="linux-risk">JavaScript can send data or change the account as pages load. Limit this account’s permissions on the site. The local model receives page text. Choose automatic steps or review after signing in.</p>:
      <small>Read one static page. No scripts or website interactions.</small>}
    <label className="linux-network"><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>confirm(e.target.checked)}/>
      {interactive?'I’m using a dedicated low-privilege employee account':'I’m using a dedicated read-only employee account'}</label>
    <div className="between">
      <small>Save files first. This closes open apps and opens a separate browser from your private Firefox.
        {grantURL&&' Reconnecting revokes current access until you allow it again.'}</small>
      <div className="row">
        <button type="button" className="ghost" disabled={disabled} onClick={close}>Cancel</button>
        <button className="primary" disabled={disabled||!url||!!issue||!checked}>Open account page</button>
      </div>
    </div>
  </form>
}

function WebsiteMode({url,automatic,setAutomatic,disabled}){
  const id=React.useId()
  const assets=automatic&&URL.canParse(url)&&staticHost(new URL(url).origin)
  return <fieldset className="linux-mode" disabled={disabled} aria-describedby={id}>
    <legend>Website steps</legend>
    <div className="row">
      <label><input type="radio" name={id} checked={automatic} onChange={()=>setAutomatic(true)}/>Handle routine steps automatically</label>
      <label><input type="radio" name={id} checked={!automatic} onChange={()=>setAutomatic(false)}/>Review every step</label>
    </div>
    <p id={id} aria-live="polite">{automatic?
      'On this site, the employee can navigate, click routine controls, fill fields with your quoted values and save drafts you explicitly request without asking again. Other clicks may pause for review.':
      'Review each proposed action in Work. You can approve several exact field values together. Buttons need a separate decision.'}
      {assets&&<> Instagram can load assets from <bdi dir="ltr">{assets}</bdi>.</>}</p>
    <small>Public actions, messages and financial transactions are unavailable. Website scripts can still change account data.</small>
  </fieldset>
}

function ChangeWebsiteAccess({url,automatic,act,disabled,grantVersion}){
  const [open,show]=useState(false)
  const [mode,choose]=useState(automatic)
  const toggle=useRef()
  function close(){
    show(false)
    choose(automatic)
    toggle.current?.focus()
  }
  return <div className="linux-edit-access">
    <button className="text-link" ref={toggle} aria-expanded={open} disabled={disabled}
      onClick={()=>open?close():show(true)}>Change website access</button>
    {open&&<div onKeyDown={e=>{if(e.key==='Escape'&&!disabled){e.stopPropagation();close()}}}>
      <WebsiteMode {...{url,disabled}} automatic={mode} setAutomatic={choose}/>
      <div className="between">
        <small>Saving replaces the existing permission. Start fresh assignments for this site.</small>
        <div className="row">
          <button className="ghost" disabled={disabled} onClick={close}>Cancel</button>
          <button className="primary" disabled={disabled||mode===automatic}
            onClick={()=>act('autonomy',{grantVersion,autonomous:mode,confirm:true})}>Save website access</button>
        </div>
      </div>
    </div>}
  </div>
}

function GrantPage({person,url,interactive,act,disabled,canAutomate}){
  const [checked,confirm]=useState(false)
  const [automatic,setAutomatic]=useState(canAutomate)
  return <div className="linux-connect stack">
    <div><strong>Sign in below and check the page before allowing access.</strong>
      <bdi dir="ltr">{url}</bdi>
    </div>
    {interactive&&(canAutomate?
      <WebsiteMode {...{url,automatic,disabled}} setAutomatic={mode=>{setAutomatic(mode);confirm(false)}}/>:
      <p>Review every step in Work. Automatic steps require an active employee and company.</p>)}
    <div className="between">
      <label className="linux-network"><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>confirm(e.target.checked)}/>
        Allow {person.name} and the local model to {interactive?'use only this website':'read only this page without asking again'}</label>
      <button className="primary" disabled={disabled||!checked||!url} onClick={()=>{
        confirm(false)
        act('grant',{url,confirm:true,...(interactive?{interactive:true,autonomous:automatic}:{})})
      }}>{interactive?'Allow employee to use this website':'Allow employee to read this page'}</button>
    </div>
  </div>
}

function LinuxViewer({viewer,network,account,connected,interactive,granted,url,person,detach,call,act,busy,share,login,origin,grantURL,grantInfo,feedback,automatic,canAutomate}){
  const root=useRef(),picture=useRef(),keys=useRef(),returnReview=useRef(),fetching=useRef()
  const pointer=useRef(null)
  const [frame,show]=useState(null),[zoom,scale]=useState(0),[capture,listen]=useState(false)
  const [expanded,expand]=useState(false),[hint,hintUser]=useState('')
  const [connect,setConnect]=useState(false)
  const [grantedHere,rememberGrant]=useState(false)
  const owner=viewer.private
  const {send,sending,cancel}=useInput(viewer,call,detach)
  const frozen=connected&&(grantedHere||granted||!!grantURL)
  const active=!!frame&&!busy&&!frozen
  const keyboard=active&&owner&&capture
  useEffect(()=>{
    if(!frozen)return
    // The grant binds the identity signed in at review. Even revocation
    // cannot turn this viewer back into an editable account session.
    rememberGrant(true)
    listen(false)
    pointer.current=null
    hintUser('')
  },[frozen])
  useEffect(()=>{
    if(busy==='app'){
      show(null)
      listen(false)
      pointer.current=null
      return
    }
    let ended=false,timer,timeout
    function fail(){
      if(ended)return
      ended=true
      cancel()
      detach(owner?'Private view disconnected. Reopen private control to continue.':'Stream disconnected. Watch live to reconnect.')
    }
    async function next(){
      try{
        timeout=setTimeout(fail,8000)
        // The bridge allows only one frame at a time, including the final
        // capture from an app that was just closed.
        if(fetching.current)await fetching.current.catch(()=>{})
        if(ended)return
        fetching.current=call('frame',{ticket:viewer.ticket})
        const value=await fetching.current
        clearTimeout(timeout)
        if(ended)return
        if(!value?.jpeg||!value.width||!value.height||Date.now()-Date.parse(value.at)>8000)return fail()
        show(value)
        timer=setTimeout(next,owner?115:400)
      }catch{fail()}
    }
    next()
    return()=>{ended=true;clearTimeout(timer);clearTimeout(timeout)}
  },[viewer,call,detach,owner,busy])
  useEffect(()=>{
    const sync=()=>expand(document.fullscreenElement===root.current)
    document.addEventListener('fullscreenchange',sync)
    return()=>document.removeEventListener('fullscreenchange',sync)
  },[])
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await root.current.requestFullscreen()
    }catch{hintUser('Full screen is unavailable. Try Fit or use the zoom controls.')}
  }
  function resize(delta){
    const figure=picture.current
    if(!figure||!frame)return
    if(!delta){
      figure.parentElement.scrollTo(0,0)
      scale(0)
    }else{
      const current=zoom||Math.round(figure.getBoundingClientRect().width/frame.width*100)
      scale(Math.max(10,Math.min(300,current+delta)))
    }
  }
  function releaseKeys(){
    listen(false)
    keys.current?.focus({preventScroll:true})
  }
  function useKeys(){
    if(!active||!owner)return
    hintUser('')
    listen(true)
    picture.current.focus({preventScroll:true})
  }
  function press(e){
    if(!owner||!active||e.button>2||!e.isPrimary||!picture.current?.naturalWidth)return
    e.preventDefault()
    useKeys()
    e.currentTarget.setPointerCapture(e.pointerId)
    pointer.current={id:e.pointerId,start:position(e,picture.current),button:e.button+1}
  }
  function lift(e){
    const drag=pointer.current
    if(!drag||drag.id!==e.pointerId||!owner||!active||!picture.current?.naturalWidth)return
    pointer.current=null
    const {x,y}=position(e,picture.current)
    if(drag.button===1&&Math.hypot(x-drag.start.x,y-drag.start.y)>4)
      send({type:'drag',...drag.start,toX:x,toY:y,button:1})
    else send({type:'click',...drag.start,button:drag.button})
  }
  function key(e){
    if(!keyboard)return
    e.preventDefault()
    e.stopPropagation()
    if(e.key==='Escape'){releaseKeys();return}
    if(e.metaKey||['Control','Alt','Shift','Meta','CapsLock'].includes(e.key))return
    if(e.ctrlKey&&/^[cvx]$/i.test(e.key)){
      hintUser('Clipboard sharing is off. Type directly in Linux.')
      return
    }
    if(e.key.length===1&&!e.ctrlKey&&!e.altKey)send({type:'text',text:e.key})
    else if(remoteKeys.test(e.key)||/^[a-zA-Z0-9 .+=,/-]$/.test(e.key))
      send({type:'key',key:e.key,ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey})
    else hintUser('This key is unavailable. Use the Linux app menus instead.')
  }
  useEffect(()=>{
    const img=picture.current
    if(!img||!keyboard)return
    const wheel=e=>{
      if(e.ctrlKey||!e.deltaY)return
      e.preventDefault()
      send({type:'scroll',...position(e,img),delta:Math.sign(e.deltaY)*Math.min(Math.ceil(Math.abs(e.deltaY)),500)})
    }
    img.addEventListener('wheel',wheel,{passive:false})
    return()=>img.removeEventListener('wheel',wheel)
  },[keyboard])
  function leave(command,mode){
    cancel()
    act(command,{mode})
  }
  return <div ref={root} className="linux-view">
    <div className="between linux-tools">
      {owner?<div className="row">
        {connected?<><ShieldCheck size={16}/>Employee account · Private control</>:Object.entries(names).map(([app,name])=>{
          const Icon=app==='firefox'?Globe:app==='editor'?FileText:Calculator
          return <button key={app} disabled={!active||sending||(app==='firefox'&&!network)}
            onClick={()=>act('app',{app:app==='firefox'?'browser':app,...(app==='firefox'&&!account&&login&&!['site','account'].includes(login.linux)?{url:login.url}:{})})}><Icon size={15}/>{name}</button>
        })}
        {account&&!connected&&<ShareText {...{viewer,person,call,share,hintUser}} disabled={!active||sending}/>}
        {!account&&!connected&&network&&<button aria-expanded={connect} disabled={!active||sending}
          onClick={()=>setConnect(!connect)}>Connect employee account</button>}
      </div>:<div className="row"><Eye size={15}/>{frame?'Live · View only':'Connecting…'}</div>}
      {owner?<div className="row">
        <button className="ghost" disabled={!!busy} onClick={()=>leave('leave')}><Lock size={14}/>Lock and leave</button>
        <button className="primary" disabled={!!busy||sending} onClick={()=>returnReview.current.showModal()}>Return control</button>
      </div>:<button className="ghost" onClick={()=>detach()}>Stop stream</button>}
    </div>
    {feedback}
    {grantInfo}
    {owner&&frozen&&<div className="linux-private" role="status"><Lock size={15}/>{grantURL?
      'Access granted. This view is locked. Return control to assign work.':
      'This view stays locked. To grant access again, reopen private control and choose Connect employee account.'}</div>}
    {owner&&connected&&!frozen&&(url?<GrantPage key={url+'/'+interactive+'/'+canAutomate} {...{person,url,interactive,act,canAutomate}} disabled={!active||sending}/>:
      <p className="notice">Couldn’t confirm the account page. Return control and reconnect before allowing access.</p>)}
    {owner&&!account&&!connected&&network&&connect&&<ConnectAccount {...{origin,grantURL,act}}
      disabled={!active||sending} close={()=>setConnect(false)}/>}
    {owner&&!connected&&(!connect||account||!network)&&<div className="linux-private"><ShieldCheck size={16}/><span>
      {busy==='app'?'Opening app…':!network?'Local apps only. To browse, return control and restart Linux with public websites enabled.':
        account?'Private desktop. Select text in Firefox to share a copy. Your sign-in stays private.':
        login?.linux==='site'?'Choose Connect employee account and select Allow interactive website access to sign in again.':
        login?.linux==='account'?'Choose Connect employee account to sign in again. Save open files before reconnecting.':
        login?'Save files first. Firefox will close these apps and open a private desktop at '+login.url:
        'Save files first. For sign-in, choose Firefox above. This closes open apps and switches to a separate private desktop.'}
    </span></div>}
    <div className={'linux-viewport'+(keyboard?' keyboard-on':'')} tabIndex={zoom&&(!owner||frozen)?0:undefined}>
      {frame?<img ref={picture} src={'data:image/jpeg;base64,'+frame.jpeg} draggable={false}
        alt={person.name+'’s Linux desktop'} onError={()=>detach('The frame could not be displayed. Reconnect to the desktop.')}
        tabIndex={owner&&!frozen?-1:undefined} aria-describedby={owner&&!frozen?'linux-keys':undefined}
        onPointerDown={press} onPointerUp={lift} onPointerCancel={()=>{pointer.current=null}}
        onContextMenu={e=>e.preventDefault()} onKeyDown={key}
        onBlur={()=>listen(false)} onPaste={e=>e.preventDefault()}
        style={zoom?{width:Math.round(frame.width*zoom/100)+'px',maxWidth:'none'}:{}}/>:
      <div className="linux-wait" role="status">{busy==='app'?'Opening app…':'Connecting to the desktop…'}</div>}
    </div>
    <div className="between linux-tools">
      <div className="row">
        <button disabled={!frame} onClick={()=>resize(0)}>Fit</button>
        <button aria-label="Zoom out" disabled={!frame||zoom===10} onClick={()=>resize(-25)}><Minus size={15}/></button>
        <small>{zoom?zoom+'%':'Auto'}</small>
        <button aria-label="Zoom in" disabled={!frame||zoom===300} onClick={()=>resize(25)}><Plus size={15}/></button>
        <button aria-label={expanded?'Exit full screen':'Full screen'} onClick={fullscreen}>
          {expanded?<Minimize size={15}/>:<Maximize size={15}/>}
        </button>
      </div>
      {owner&&!frozen?<div className="row">
        <small id="linux-keys">{keyboard?'Esc releases keys · Tab moves inside Linux':'Click inside to type · Clipboard off'}</small>
        <button ref={keys} disabled={!active} onMouseDown={e=>e.preventDefault()}
          onClick={keyboard?releaseKeys:useKeys}><Keyboard size={15}/>{keyboard?'Release keyboard':'Use keyboard'}</button>
      </div>:frame&&<small>Frame · {new Date(frame.at).toLocaleTimeString()}</small>}
    </div>
    {hint&&<p role="status" className="notice">{hint}</p>}
    {owner&&<dialog ref={returnReview} aria-labelledby="linux-return-title">
      <div className="stack">
        <h2 id="linux-return-title">Return control to {person.name}?</h2>
        <p>Save your files first. Returning closes open apps.{account&&!connected&&' Your private Firefox profile stays on this device. Sign out first if you don’t want to stay signed in.'}</p>
        {connected&&<p>{grantURL?<>{person.name} {automatic?'can perform routine steps and save drafts you request automatically. Other clicks may pause for review.':interactive?'can use this website with your review of each step.':'can read the approved page on future assignments.'}<bdi dir="ltr" className="linux-page-url">{grantURL}</bdi></>:
          'The employee account stays on this device. No access has been granted.'}</p>}
        <p>Continuing restarts eligible work from saved inputs. Website actions already attempted won’t repeat. Your private Firefox stays separate.</p>
        {automatic&&<p>Returning paused turns off automatic website steps. You can enable them again after reactivating {person.name}.</p>}
        <div className="row">
          <button className="primary" onClick={()=>leave('release','resume')}>Return and continue</button>
          <button onClick={()=>leave('release','pause')}>Return and stay paused</button>
          <button className="ghost" onClick={()=>returnReview.current.close()}>Keep private</button>
        </div>
      </div>
    </dialog>}
  </div>
}

// A private selection is read only on request. Cancel or lease loss unmounts
// the preview. Only a second explicit, reviewed action creates a shared file.
function ShareText({viewer,person,call,share,hintUser,disabled}){
  const [opened,open]=useState(false)
  return <>
    <button disabled={disabled} onClick={()=>{hintUser('');open(true)}}>Share selected text</button>
    {opened&&<SelectionReview {...{viewer,person,call,share}} close={message=>{
      open(false)
      if(message)hintUser(message)
    }}/>}
  </>
}

function SelectionReview({viewer,person,call,share,close}){
  const modal=useRef(),sending=useRef(false)
  const [text,setText]=useState(''),[checked,allow]=useState(false)
  const [error,fail]=useState(''),[pending,wait]=useState(false)
  useEffect(()=>{
    const dialog=modal.current
    let active=true
    const expiry=setTimeout(()=>{
      if(!sending.current){
        active=false
        setText('')
        allow(false)
        fail('The preview expired. Select the text and check it again.')
      }
    },120000)
    dialog.showModal()
    call('selection',{ticket:viewer.ticket}).then(result=>{
      if(!active)return
      if(typeof result?.text!=='string'||result.text.length>4000||!result.text.trim())throw Error()
      setText(result.text)
    }).catch(()=>{
      if(active)fail('Select up to 4,000 characters in Firefox. Leave out private details, passwords and codes.')
    })
    return()=>{active=false;clearTimeout(expiry);dialog.close()}
  },[call,viewer.ticket])
  async function publish(){
    if(!text||!checked||sending.current)return
    sending.current=true
    wait(true)
    try{
      await share(text)
      close('Saved to Files. Return control to ask about this text.')
    }catch{
      setText('')
      allow(false)
      wait(false)
      fail('Couldn’t confirm sharing. Check Files before trying again.')
    }
  }
  return <dialog ref={modal} aria-labelledby="linux-share-title" className="linux-selection"
    onCancel={e=>{e.preventDefault();if(!pending)close()}}>
    <div className="stack">
      <h2 id="linux-share-title">Share this text with {person.name}?</h2>
      {error?<p className="notice" role="alert">{error}</p>:text?<>
        <p>Check for private details, passwords and codes. This saves a copy in company Files and gives {person.name} access. Nothing goes to the model until you attach the file to work.</p>
        <div className="linux-excerpt note" role="region" aria-label="Selected text" tabIndex={0}>{text}</div>
        <label className="linux-network"><input type="checkbox" checked={checked} disabled={pending} onChange={e=>allow(e.target.checked)}/>I checked this text and it’s safe to share</label>
      </>:<p role="status">Reading your selection…</p>}
      <div className="row">
        <button disabled={pending} onClick={()=>close()}>Cancel</button>
        {text&&<button className="primary" disabled={!checked||pending} onClick={publish}>{pending?'Saving…':'Share with '+person.name}</button>}
      </div>
    </div>
  </dialog>
}
