import React,{useState,useEffect,useRef,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/inter'
import './app.css'
import {Home as HomeIcon,Inbox as InboxIcon,SquareCheckBig,Users,BriefcaseBusiness,Search,Settings,CircleHelp,ChevronDown,Menu,Check,Pause,Play,ArrowLeft,ChevronRight,X,Plus,Monitor} from 'lucide-react'
import {Computer} from './Computer'
import {FindBar} from './FindBar'
import {Session} from './Session'
import {Setup} from './Setup'
import {Business} from './Business'
import {Frappe} from './Frappe'
import {Files} from './Files'
import {Modules} from './Modules'
import {Quote} from './Quote'
import {Team} from './Team'
import {Home,Work,Task,Inbox,Assignment,Activity,active,pending,websiteReview} from './Work'
import {Connect,Preferences,Restore,Lookup,Help} from './Settings'

const top=[['home','Home',HomeIcon],['inbox','Inbox',InboxIcon],['work','Work',SquareCheckBig],['team','Team',Users],['business','Business',BriefcaseBusiness]]
const bottom=[['search','Search',Search],['settings','Settings',Settings],['help','Help',CircleHelp]]
const pages={computer:Computer,files:Files,erp:Frappe,home:Home,work:Work,inbox:Inbox,task:Task,assign:Assignment,activity:Activity,team:Team,employee:Team,
 business:Business,leads:Business,quote:Quote,setup:Setup,import:Setup,settings:Preferences,restore:Restore,help:Help,connect:Connect,search:Lookup}
const parent={computer:'team',files:'business',erp:'settings',quote:'inbox',task:'work',assign:'work',activity:'work',employee:'team',leads:'business',modules:'business',import:'business',connect:'settings'}
class Boundary extends React.Component{
  state={}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<div className="page stack"><h1>Couldn’t display this view</h1><p>Your workspace is saved. Reopen the app or return Home.</p><button onClick={()=>this.props.go('home')}>Home</button></div>:this.props.children}
}
function Dialog({title,close,children}){
  const ref=useRef()
  useEffect(()=>{const d=ref.current;d.showModal();return()=>d.close()},[])
  return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="stack"><div className="between"><h2>{title}</h2><button className="ghost icon" aria-label="Close" onClick={close}><X size={18}/></button></div>{children}</div>
  </dialog>
}

function App(){
  const [state,setState]=useState(null),[stack,setStack]=useState([{view:'home',historyKey:{}}])
  const [popup,setPopup]=useState(''),[toast,setToast]=useState(null),[mobile,setMobile]=useState(false),[fatal,setFatal]=useState('')
  const viewport=useRef(null), timer=useRef(),route=stack.at(-1),latest=useRef(),nav=useRef()
  const [sidebar,setSidebar]=useState(true)
  useEffect(()=>{window.runorgs.syncSidebar?.(sidebar)},[sidebar])
  const future=useRef([])
  const org=state?.org
  function notify(message,isError=false){
    clearTimeout(timer.current);setToast({message,isError})
    timer.current=setTimeout(()=>setToast(null),isError?9000:4200)
  }
  function accept(next){
    const old=latest.current
    if(old?.org?.id===next.org?.id && old?.org?.rev>next.org?.rev)return
    latest.current=next
    setState(next)
    if(old&&old.org?.id!==next.org?.id){
      future.current=[]
      setPopup('');setStack([{view:'home',historyKey:{}}]);setMobile(false);setToast(null)
    }
  }
  async function run(command,data={}){
    const scope=org?.id??null
    const reply=await window.runorgs.call(command,data,scope)
    if(!reply.ok){
      const message=reply.error||'Unable to save. Try again.'
      if(scope===(latest.current?.org?.id??null))notify(message,true)
      throw Error(message)
    }
    if(!['org.switch','org.create','sample.open','file.restore','device.lock','device.unlock','settings.signOut'].includes(command)&&scope!==(latest.current?.org?.id??null))throw Error('Company changed.')
    if(reply.state)accept(reply.state)
    return reply.value
  }
  function go(view,id,context={}){
    if(view==='sidebar'){setSidebar(Boolean(id));return}
    if(view==='nextPane'||view==='previousPane'){
      const navButton=document.querySelector('.side button')
      if(!navButton?.getClientRects().length){document.querySelector('.mobile-toggle')?.focus();return}
      if(viewport.current?.contains(document.activeElement))navButton.focus()
      else viewport.current?.focus()
      return
    }
    if(view==='saveDraft'){
      const from=route.view==='assign'?'assign':route.view==='home'?'home':null
      const field=from&&viewport.current?.querySelector('textarea')
      if(!field){notify('Use the save controls on this form.');return}
      if(field.getAttribute('aria-invalid')==='true'){notify('Remove private details before saving.',true);return}
      run('draft.save',{scope:from,text:field.value}).then(()=>notify('Private draft saved.')).catch(()=>{})
      return
    }
    if(view==='exportPdf'){
      if(route.view==='quote'&&org?.quotes.some(q=>q.id===route.id&&q.approved))window.dispatchEvent(new Event('runorgs-export'))
      else notify('Open an approved proposal to export a PDF.')
      return
    }
    if(view==='refresh'){
      if(!latest.current?.locked)run('state').then(()=>notify('Workspace refreshed.')).catch(()=>{})
      return
    }
    setMobile(false)
    if(view==='lock'){
      if(latest.current?.locked)return
      if(latest.current?.lockEnabled){run('device.lock').catch(()=>{});return}
      notify('Set a passphrase to lock RunOrgs.')
      view='settings'
    }
    if(view==='switch'||view==='pause'){if(org)setPopup(view);return}
    setPopup('')
    if(!latest.current?.org&&!['setup','restore','help'].includes(view))view='setup'
    const scroll=viewport.current?.scrollTop||0
    if(view==='forward'){
      const next=future.current.pop()
      if(!next){notify('No more views ahead.');return}
      setStack(prev=>[...prev.slice(0,-1),{...prev.at(-1),scroll},next])
      return
    }
    if(view==='back'&&stack.length>1)future.current.push({...route,scroll})
    else if(view!=='back')future.current=[]
    setStack(prev=>{
      if(view==='back')return prev.length>1?prev.slice(0,-1):[{view:'home',historyKey:{}}]
      if(view==='home')return [{...context,view,historyKey:{}}]
      if(prev.at(-1).view===view&&prev.at(-1).id===id&&!Object.keys(context).length)return prev
      return [...prev.slice(-39,-1),{...prev.at(-1),scroll},{...context,view,id,historyKey:{}}]
    })
  }
  nav.current=go
  useEffect(()=>{
    const off=window.runorgs.onUpdate(accept)
    const tick=setInterval(()=>setState(old=>old?.org?{...old}:old),30000)
    const unnav=window.runorgs.onNavigate((view,id)=>nav.current(view,id))
    window.runorgs.call('state',{},null).then(reply=>{if(!reply.ok)throw Error(reply.error);accept(reply.state)}).catch(e=>setFatal(e.message))
    return()=>{off();unnav();clearInterval(tick);clearTimeout(timer.current)}
  },[])
  useLayoutEffect(()=>{
    if(viewport.current){
      viewport.current.scrollTop=route.scroll||0
      if(!viewport.current.contains(document.activeElement))viewport.current.focus({preventScroll:true})
    }
  },[route,org?.id])
  useEffect(()=>{
    const key=e=>{
      if(e.key==='Escape')setMobile(false)
      if(e.key==='F6'){
        e.preventDefault()
        if(viewport.current?.contains(document.activeElement))document.querySelector('.side button')?.focus()
        else viewport.current?.focus()
      }
    }
    window.addEventListener('keydown',key)
    return()=>window.removeEventListener('keydown',key)
  },[])
  useEffect(()=>{
    document.documentElement.dataset.theme=org?.settings.theme||'system'
    document.documentElement.dataset.density=org?.settings.comfortable?'roomy':'normal'
  },[org?.settings.theme,org?.settings.comfortable])
  if(fatal)return <div role="alert" className="notice">{fatal}</div>
  if(!state)return <p className="loading" role="status">Opening your workspace…</p>
  if(state.locked)return <Session {...{state,run}}/>
  const view=!org&&!['restore','help'].includes(route.view)?'setup':route.view
  const Page=view==='modules'?(['crm','pipeline','quotes','orders','invoices','projects'].includes(route.id)?Business:Modules):pages[view]||Home
  const fresh=view==='setup'||!org, selected=parent[view]||view
  const waiting=org?pending(org).length+org.jobs.filter(websiteReview).length:0
  const work=org?.jobs.filter(job=>active(job)&&!websiteReview(job)).length
  const links=items=>items.map(([key,label,Icon])=><button key={key} aria-current={key===selected?'page':undefined} onClick={()=>go(key)}>
    <Icon size={17}/>{label}{key==='inbox'&&!!waiting&&<span className="count">{waiting}</span>}
    {key==='work'&&!!work&&<span className="count">{work}</span>}
    {key==='search'&&<kbd>{window.runorgs.mac?'⌘':'Ctrl+'}K</kbd>}
  </button>)
  return <div className={'frame '+(fresh?'frame-setup':'')+(mobile?' show-side':'')+(!sidebar?' side-hidden':'')}>
    <a className="skip" href="#content" onClick={e=>{e.preventDefault();viewport.current?.focus()}}>Skip to content</a>
    {!fresh&&<>
      {mobile&&<button className="shade" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
      <nav aria-label="Workspace" className="side">
        <button className="company" onClick={()=>go('switch')} aria-label={'Switch company · '+org.name}>
          <span className="monogram">{org.name.slice(0,1).toUpperCase()}</span><strong>{org.name}</strong><ChevronDown size={15}/>
        </button>
        {links(top)}
        <div className="side-bottom">{links(bottom)}</div>
      </nav>
    </>}
    <div className="canvas">
      {!fresh&&<header className="toolbar">
        <div className="row"><button aria-label="Navigation" className="ghost icon mobile-toggle" onClick={()=>{setSidebar(true);setMobile(matchMedia('(max-width: 900px)').matches && !mobile)}}><Menu size={19}/></button>
          {stack.length>1&&<button aria-label="Back" className="ghost icon" onClick={()=>go('back')}><ArrowLeft size={17}/></button>}
          <strong>{[...top,...bottom].find(i=>i[0]===selected)?.[1]||'Workspace'}</strong>
        </div>
        <div className="row">
          {org.sample?<><span className="example-tag">Offline example</span><button className="ghost" onClick={()=>go('setup')}>Use my data</button></>:<>
          <span className="muted hardware"><Monitor size={14}/>{org.paused?'Work paused':work?work+' active':org.settings.model?'Local model selected':'On this device'}</span>
          <button onClick={()=>go('pause')}>{org.paused?<Play size={14}/>:<Pause size={14}/>}{org.paused?'Resume work':'Pause work'}</button></>}
        </div>
      </header>}
      <FindBar key={[org?.id,view,route.id].join(':')}/>
      <main ref={viewport} id="content" tabIndex={-1}>
        <Boundary key={[org?.id,view,route.id].join('-')} go={go}>
          <Page {...{state,org,route:{...route,view},go,run,notify}}/>
        </Boundary>
      </main>
    </div>
    {popup==='switch'&&<Dialog title="Switch company" close={()=>setPopup('')}>
      {state.lockEnabled&&<button onClick={()=>run('device.lock').catch(()=>{})}>Lock RunOrgs</button>}
      {state.orgs.map(o=><button key={o.id} className="between switch-row" onClick={()=>run('org.switch',{id:o.id}).then(()=>go('home')).catch(()=>{})}>
        <span>{o.name}{o.sample?' · Example':''}</span>{o.id===org.id?<Check size={17}/>:<ChevronRight size={17}/>}</button>)}
      {!org.sample&&<button onClick={()=>run('sample.open').then(()=>go('home')).catch(()=>{})}>Try an example</button>}
      <button className="ghost" onClick={()=>go('setup')}><Plus size={16}/>Add a company</button>
    </Dialog>}
    {popup==='pause'&&<Dialog title={org.paused?'Resume work?':'Pause company work?'} close={()=>setPopup('')}>
      <button className="text-link" onClick={()=>go('work','active')}>View active work</button>
      <p>{org.paused?'Allow new work. Earlier attempts stay stopped until you retry them.':'Stop active and queued assignments for '+org.name+'. New work will wait for you to resume. Saved drafts stay available.'}</p>
      <div className="row end"><button onClick={()=>setPopup('')}>Cancel</button>
        <button className="primary" onClick={()=>run('org.pause',{paused:!org.paused}).then(()=>setPopup('')).catch(()=>{})}>{org.paused?'Resume company work':'Pause company work'}</button></div>
    </Dialog>}
    {toast&&<div className={'toast '+(toast.isError?'bad':'')} role={toast.isError?'alert':'status'}>{toast.message}<button className="ghost icon" onClick={()=>setToast(null)} aria-label="Dismiss"><X size={16}/></button></div>}
  </div>
}
createRoot(document.getElementById('root')).render(<App/>)
