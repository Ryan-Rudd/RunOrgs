import {Instruction,ComposerFiles,LeadChips} from './Instruction'
import {updates} from '../service/updates.mjs'
import React,{useState,useRef,useEffect} from 'react'
import {ArrowUpRight,ArrowRight,ChevronRight,Check,Clock3,Plus,FileText,ArrowUp,Inbox as Tray,History,FileCheck2,Pause,Paperclip,Square,CalendarClock,BookOpen} from 'lucide-react'
import {localAnswer} from '../service/answers.mjs'
import {approvalIssue,pricing,formatUSD,needsTextReview} from '../service/quote.mjs'
import {accountMatches,calculate,linuxApps,linuxBlocked,looksPrivate,privateAccountText} from '../service/linuxWork.mjs'
import './LinuxDesktop.css'

const short=c=>formatUSD(c,true)
const time=s=>new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const person=(org,id)=>org.employees.find(x=>x.id===id)
export const active=j=>['running','queued','stopping'].includes(j.status)
const declined=(org,q)=>org.decisions[q.id]?.version===q.version&&org.decisions[q.id].declined
const sleeping=(org,q)=>org.decisions[q.id]?.version===q.version&&Date.parse(org.decisions[q.id]?.until)>Date.now()
export const pending=org=>org.quotes
  .filter(q=>!q.approved&&!declined(org,q)&&approvalIssue(q,org)&&!sleeping(org,q))
  .sort((a,b)=>{
    const due=q=>org.leads.find(l=>l.id===q.leadId)?.due||'9999-12-31'
    return due(a).localeCompare(due(b))||String(a.createdAt).localeCompare(String(b.createdAt))||a.id.localeCompare(b.id)
  })
const fail=()=>{}
const plural=(n,t)=>n+' '+t+(n===1?'':'s')
const percent=q=>pricing(q).margin==null?'Unknown margin':Number((pricing(q).margin/100).toFixed(2))+'% margin'
export const websiteReview=j=>j.linux==='site'&&j.status==='running'&&!!j.interaction
const signedIn=linux=>linux==='site'||linux==='account'
function workStatus(j,org){
  if(websiteReview(j))return 'Review website step'
  if(j.status==='queued'){
    if(j.replaces&&org.jobs.some(t=>t.id===j.replaces&&(active(t)||t.journal?.pending)))return 'Waiting for the previous attempt'
    if(org.computers?.[j.employeeId]?.held)return 'Waiting for control'
    if(j.requires?.some(id=>!org.jobs.some(t=>t.id===id&&t.status==='completed')))return 'Waiting on other work'
  }
  return status(j)
}
const status=j=>j.held&&j.status==='stopped'?'Paused':({queued:'Waiting for a free employee',running:j.progress||'Working',completed:'Completed',stopping:'Stopping…',stopped:'Stopped',failed:'Needs attention'})[j.status]||j.status
function Flag({children,bad}){return <span className={'flag'+(bad?' warm':'')}>{children}</span>}
function ActivityLinks({org,go}){
  const websites=org.jobs.some(j=>j.linux==='site')
  return <div className="between quiet-line"><span className="row"><Check size={16}/>{websites?'0 proposal deliveries · Check website actions in Work':'Nothing sent · 0 delivery attempts'}</span><button className="ghost" onClick={()=>go('activity')}><History size={15}/>Activity</button></div>
}
function QuoteRow({q,org,go}){
  const issue=approvalIssue(q,org)
  return <button className="ledger-line" onClick={()=>go('quote',q.id)}><FileText size={17}/>
    <span className="leading">{q.company}<small>{q.id} · v{q.version} · {percent(q)}</small></span>
    <span>{short(q.price)}</span><Flag bad={issue}>{issue?'Review':q.approved?'Approved':'Draft'}</Flag><ChevronRight size={15}/></button>
}

function Jobs({org,go,jobs}){
  return <div>{jobs.map(j=><button key={j.id} className="ledger-line" onClick={()=>go('task',j.id)}>
    {active(j)?<Clock3 size={17}/>:<FileCheck2 size={17}/>}
    <span className="leading">{j.title}<small>{person(org,j.employeeId)?.name} · {time(j.updatedAt)}{j.quoteIds.length?' · '+plural(j.quoteIds.length,'proposal'):''}</small></span>
    <Flag bad={websiteReview(j)||j.status==='failed'||j.status==='stopped'}>{workStatus(j,org)}</Flag><ChevronRight size={16}/></button>)}</div>
}
function useInstruction(org,run,scope,unsafe=looksPrivate){
  const [value,set]=useState(org.drafts[scope]||'')
  const update=text=>{set(text);if(!unsafe(text))run('draft.save',{scope,text}).catch(fail)}
  return [value,update]
}

export function Home(props){
  const {org,go,run,notify}=props
  const [value,update]=useInstruction(org,run,'home')
  const privateInput=looksPrivate(value)
  const [pendingFile,onPending]=useState(false)
  const inputs=org.drafts.homeInputs||{intent:'Assign',employeeId:org.drafts.recipient,documents:[],leadIds:[]}
  const mode=inputs.intent
  const save=patch=>run('draft.inputs',{...inputs,...patch,scope:'home'})
  const local=!inputs.documents.length&&!inputs.leadIds.length&&localAnswer(org,value)
  const [question,answer]=useState('')
  useEffect(()=>{
    if(props.route?.ask)answer(props.route.ask)
  },[props.route?.ask])
  const response=question&&localAnswer(org,question)
  const issues=pending(org), q=issues[0]
  const visible=org.jobs.filter(j=>!j.archived)
  const waiting=visible.filter(websiteReview)
  const recent=[...visible.filter(j=>active(j)&&!websiteReview(j)),...visible.filter(j=>!active(j))].slice(0,4)
  const unread=org.quotes.filter(q=>!q.approved&&!declined(org,q)&&!approvalIssue(q,org)&&!sleeping(org,q))
  const first=!org.jobs.length&&!org.leads.length
  const [busy,setBusy]=useState(false)
  async function next(){
    if(busy||pendingFile||privateInput||!value.trim())return
    setBusy(true)
    try{
      if(mode!=='Note'&&local){answer(value);update('')}
      else if(mode==='Note'){await run('note.create',{text:value});update('');notify('Note saved. No work assigned.')}
      else{
        await run('draft.inputs',{...inputs,scope:'assign'})
        await run('draft.save',{scope:'assign',text:value})
        go('assign',mode==='Ask'||!inputs.leadIds.length&&/^\s*(?:who|when|how|what|where|why|did)\b/i.test(value)?'question':'home')}
    }catch{}finally{setBusy(false)}
  }
  return <section className="page day">
    <div><div className="eyebrow">{new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</div>
      <h1>{first?'Welcome to '+org.name:org.name}</h1></div>
    {org.sample?<div className="sample-line"><BookOpen size={18}/><div><strong>Practice reviewing a proposal</strong><p>These five drafts are prerecorded. Changes stay in this example.</p></div></div>:
      <div>
        {org.paused&&<div className="notice">New work is paused. You can still edit and review drafts.</div>}
        <Instruction {...{org,run,mode,value,update,next,inputs,save,onPending}}>{mention=>
          <div className="between">
            <div className="row"><select value={mode} disabled={pendingFile} aria-label="Intent" onChange={e=>save({intent:e.target.value}).catch(fail)}>{['Assign','Ask','Note'].map(s=><option key={s} disabled={s==='Ask'&&inputs.leadIds.length>0||s==='Note'&&!!(inputs.documents.length||inputs.leadIds.length)}>{s}</option>)}</select>{mention}
            {mode==='Assign'&&<button className="ghost" onClick={()=>go('import')}>Import leads</button>}</div>
            <button className="primary" disabled={busy||pendingFile||privateInput||!value.trim()} onClick={next}>{mode==='Note'?'Save note':local?'Show answer':'Review'} <ArrowRight size={15}/></button>
          </div>
        }</Instruction>
        {privateInput&&<p className="notice" role="alert">Draft not saved. Remove credentials and sign in through private control in Team.</p>}
        <small>{mode==='Note'?'Only saved in this workspace.':'Review the employee and inputs before starting. No messages will be sent.'}</small>
        {(inputs.documents.length>1||inputs.leadIds.length>1)&&<button className="text-link" onClick={()=>save({documents:[],leadIds:[],employeeId:null}).catch(fail)}>Clear all inputs</button>}
        {mode!=='Note'&&<small>{inputs.documents.length?'Changing employees removes the attachments.':inputs.leadIds.length?'Remove selected leads to ask a question or attach files.':'Use @ to choose a person or lead. Drop a text file here to review it.'}</small>}
        {question&&!response&&<div className="card stack"><p>{question}</p>
          <small>No local answer. Review a question for your employee. Your Home draft stays here.</small>
          <div className="row"><button onClick={async()=>{
            try{
              await run('draft.inputs',{scope:'assign',intent:'Ask'})
              await run('draft.save',{scope:'assign',text:question})
              go('assign','question',{fromSearch:true})
            }catch{}
          }}>Use as question</button><button className="ghost" onClick={()=>answer('')}>Dismiss</button></div>
        </div>}
        {response&&<div className="card stack" role="status"><small>{question}</small>
          <p>{response.answer}</p><div className="row"><button onClick={()=>go(response.view,response.id)}>{response.action}</button><button className="ghost" onClick={()=>answer('')}>Dismiss</button></div></div>}
      </div>}
    {first&&<div className="stack"><h2>Start with five proposals</h2><p className="muted">Bring in your leads, check the prices, then save a PDF for each customer.</p>
      <div className="row"><button className="primary" onClick={()=>go('import')}>{org.importDraft?'Continue import':'Import a CSV'}</button>
      <button onClick={()=>run('sample.open').then(()=>go('home')).catch(fail)}>Try an example</button>
      {!org.settings.model&&<button className="ghost" onClick={()=>go('connect')}>Connect a local model</button>}</div></div>}
    {!first&&<div className="stack">
      <div className="between"><h2>{q||waiting.length?'Needs your decision':'Your review'}</h2>
        <button className="ghost" onClick={()=>go('inbox')}>Inbox <ChevronRight size={14}/></button></div>
      {!!waiting.length&&<Jobs org={org} go={go} jobs={waiting}/>}
      {q?<div className="resolve between">
        <div><strong>{q.company} · {q.id}</strong><p>{pricing(q).passes?approvalIssue(q,org):short(q.price)+' gives '+percent(q)+'. You asked for '+(q.strict?'above ':'at least ')+q.minimum/100+'%.'}</p></div>
        <button className="primary" onClick={()=>go('quote',q.id)}>{pricing(q).passes?'Review source':'Review pricing'}<ArrowUpRight size={16}/></button>
      </div>:!waiting.length&&<p>{unread.length?'No pricing or source issues.':'No decisions waiting.'}</p>}
      {!!unread.length&&<button className="text-link" onClick={()=>go('inbox','ready')}>{plural(unread.length,'draft')} ready to review <ArrowRight size={14}/></button>}
      {issues.length>1&&<button className="text-link" onClick={()=>go('inbox')}>Review {issues.length-1} more</button>}
      {(!visible.length&&!!org.leads.length&&!org.sample)&&<button className="text-link" onClick={()=>go(org.imports.length?'connect':'assign',org.imports[0]?.id)}>Prepare proposals <ArrowRight size={14}/></button>}
      <ActivityLinks {...props}/>
    </div>}
    {!!recent.length&&<div><div className="between"><h2>Recent work</h2><button className="ghost" onClick={()=>go('work')}>View all <ChevronRight size={14}/></button></div>
      <Jobs {...props} jobs={recent}/></div>}
    {!!org.notes.length&&<div className="stack"><h2>Notes</h2>{org.notes.map(n=><div key={n.id} className="note"><small>{time(n.createdAt)}</small><p>{n.text}</p></div>)}</div>}
  </section>
}

function Tabs({tabs,value,set}){
  return <div className="filters">{tabs.map(([key,label])=><button key={key} aria-pressed={value===key} onClick={()=>set(key)}>{label}</button>)}</div>
}
export function Work(props){
  const {org,go}=props,[tab,set]=useState(props.route?.id==='active'?'active':'all')
  const jobs=org.jobs.filter(j=>tab==='archived'?j.archived:!j.archived&&(tab==='all'||(tab==='active'?active(j):j.status===tab)))
    .sort((a,b)=>Number(websiteReview(b))-Number(websiteReview(a)))
  return <section className="page stack"><div className="between"><h1>Work</h1>{!org.sample&&<button className="primary" onClick={()=>go('assign')}><Plus size={16}/>New assignment</button>}</div>
    {!org.sample&&<details><summary>Schedule a routine</summary><div className="stack">
      {org.employees.filter(e=>!e.archived).map(e=><button className="ledger-line" key={e.id} onClick={()=>go('employee',e.id,{panel:'Routines'})}>
        <CalendarClock size={16}/><span className="leading">{e.name} · {e.role}</span><ChevronRight size={15}/></button>)}
    </div></details>}
    <Tabs tabs={[['all','Recent'],['active','Active'],['failed','Failed'],['stopped','Stopped'],['completed','Completed'],['archived','Archived']]} value={tab} set={set}/>
    {!jobs.length?<div className="empty">No {tab==='all'?'':tab} assignments here.</div>:<Jobs {...props} jobs={jobs}/>}
    <ActivityLinks {...props}/></section>
}
function Records({events}){
  return <ol className="events">{events.map(e=><li key={e.id}><small>{time(e.at)} · {e.actor}</small><p>{e.message}</p></li>)}</ol>
}
export function Activity({org}){
  const [query,setQuery]=useState('')
  return <section className="page stack"><h1>Activity</h1><p>{org.jobs.some(j=>j.linux==='site')?'0 proposal deliveries · Check website actions in Work.':'0 delivery attempts · Sending is disabled.'}</p>
    <input type="search" placeholder="Filter by person, record or change" aria-label="Filter activity" value={query} onChange={e=>setQuery(e.target.value)}/>
    <Records events={org.events.filter(e=>[e.actor,e.message,e.objectId,e.type].join(' ').toLowerCase().includes(query.trim().toLowerCase()))}/></section>
}

function Amend({job:j,go,run,worker,automatic}){
  const [value,edit]=useState(j.instruction),[busy,setBusy]=useState(false)
  const [intent,choose]=useState('')
  const ongoing=active(j)
  const changed=value.trim()&&value.trim()!==j.instruction
  async function submit(){
    if(busy||!changed||!intent)return
    setBusy(true)
    try{
      const result=await run('job.amend',{...intent,id:j.id,employeeId:worker.id,instruction:value})
      go('task',result.id)
    }catch{choose('')}finally{setBusy(false)}
  }
  return <details>
    <summary>{j.status==='completed'?'Request a revision':'Change instructions'}</summary>
    <div className="stack">
      <label className="field">Instructions for {worker.name}<textarea rows={4} value={value} maxLength={8000} onChange={e=>{edit(e.target.value);choose('')}}/></label>
      <p>Use the same inputs and permissions in a new assignment. Prior results stay unchanged. {j.linux==='site'?
        automatic?'Routine actions and requested draft saves run automatically on this site. Earlier changes remain.':'This reopens the approved site. Review each new step. Earlier website changes remain.':
        j.linux==='account'?'This reads the approved account page again.':j.url?'This will request the public page again.':j.linux==='editor'?'This creates another copy in the employee’s Documents folder.':j.linux==='calculator'?'This repeats the original calculation.':''}</p>
      <div className="row">
        {[[ongoing||j.status==='completed','next',ongoing?'Apply next':'Request revision'],[ongoing,'interrupt','Interrupt now'],[!ongoing&&j.status!=='completed','replace','Replace request']].map(([show,mode,label])=>show&&<button key={mode} aria-pressed={intent.mode===mode} disabled={!changed||busy} onClick={()=>choose({mode,attemptId:j.attemptId,status:j.status})}>{label}</button>)}
      </div>
      {!changed&&<small>Edit the text to choose when the new assignment starts.</small>}
      {intent&&<div className="notice stack">
        <p>{intent.mode==='next'?'Keep the original work and run the revision after it finishes. The revision uses the same supplied inputs.':intent.mode==='interrupt'?'Stop the current attempt, discard its partial output and start again. Work waiting on it will follow the replacement.':'The old request will no longer be retryable. Dependent assignments will follow the replacement.'} {j.linux==='site'?'Stopping cannot undo completed steps.':'Nothing will be sent.'}</p>
        <div className="row"><button disabled={busy} onClick={()=>choose('')}>Cancel</button><button disabled={busy} className="primary" onClick={submit}>{intent.mode==='next'?'Create follow-up':'Confirm replacement'}</button></div>
      </div>}
    </div>
  </details>
}

const stepNames={button:'Click button',link:'Follow link',text:'Enter text',select:'Select value',checkbox:'Change checkbox',radio:'Choose radio button',option:'Choose option'}

// A decision belongs to one token. Never repeat a click after an uncertain
// acknowledgement, and never carry assent over to a new proposal.
function WebsiteReview({job,worker,run,busy,blocked,automatic}){
  const {token,url,page,label,kind,text,step,expiresAt,fields}=job.interaction
  const expiry=Date.parse(expiresAt)
  const [expired,markExpired]=useState(()=>!Number.isFinite(expiry)||Date.now()>=expiry)
  const [decision,report]=useState('')
  const sent=useRef(false)
  useEffect(()=>{
    if(!Number.isFinite(expiry))return
    const timer=setTimeout(()=>markExpired(true),Math.max(0,expiry-Date.now()))
    return()=>clearTimeout(timer)
  },[expiry])
  const entries=fields||[{label,kind,text}]
  const action=entries.length&&entries.every(c=>Object.hasOwn(stepNames,c.kind))
  const disabled=busy||expired||!!decision||!token
  async function respond(allow){
    if(sent.current||disabled||allow&&(!action||blocked))return
    if(Date.now()>=expiry){markExpired(true);return}
    sent.current=true
    report(allow?'Allowing this step…':'Declining this step…')
    try{
      await run('job.interact',{id:job.id,token,allow})
      report('Decision recorded. Waiting for the next update.')
    }catch{
      report('Couldn’t confirm this decision. Check progress before continuing.')
    }
  }
  return <section className="site-review stack" aria-labelledby="website-step-title">
    <div className="between">
      <h2 id="website-step-title">{fields?'Review '+fields.length+' entries':'Review step '+step} · {worker?.name}</h2>
      <small>{expired?'Review expired':<>Expires <time dateTime={expiresAt}>{new Date(expiry).toLocaleTimeString()}</time></>}</small>
    </div>
    <div>
      <bdi className="linux-page-url" dir="ltr">{url}</bdi>
      {automatic&&<p>This step falls outside the automatic actions you allowed.</p>}
    </div>
    {entries.map((item,i)=><div key={i}>
      <p className="site-target">{stepNames[item.kind]||'Unknown step'} · <bdi>{item.label}</bdi></p>
      {typeof item.text==='string'&&<div>{!fields&&<small>Proposed entry</small>}<p className="note site-entry"><bdi>{item.text}</bdi></p></div>}
    </div>)}
    {fields&&<small>Only these entries are included. Buttons need a separate decision. If the form changes, the employee stops.</small>}
    {page&&<div><small>Text from the website</small><p className="note site-context" tabIndex={0} dir="auto">{page}</p></div>}
    <p className="linux-risk">This step can send data or change the account. Allow it once or decline to end the assignment. Declining leaves earlier actions in place.</p>
    {blocked&&<p className="danger">{blocked}</p>}
    {decision||expired?<p role="status">{decision||'This request expired. Check progress for the outcome.'}</p>:
      <div className="row">
        <button disabled={disabled} onClick={()=>respond(false)}>Decline step</button>
        <button className="primary" disabled={disabled||!action||!!blocked} onClick={e=>{if(e.detail<2)respond(true)}}>{fields?'Allow '+fields.length+' entries':'Allow this step'}</button>
      </div>}
  </section>
}

function StepHistory({steps}){
  if(!Array.isArray(steps)||!steps.length)return null
  return <section className="site-history">
    <h2>Steps</h2>
    <ol>{steps.map((step,index)=><li key={index}>
      {typeof step==='string'&&!looksPrivate(step)&&!/^\s*(?:\{|\[\s*\{)/.test(step)?step:'Step details withheld.'}
    </li>)}</ol>
  </section>
}

export function Task(props){
  const {org,route,run,go}=props,j=org.jobs.find(j=>j.id===route.id)
  const [busy,set]=useState(false)
  if(!j)return <button onClick={()=>go('work')}>Return to Work</button>
  async function action(name,extra={}){
    set(true)
    try{await run('job.'+name,{id:j.id,...extra})}catch{}finally{set(false)}
  }
  const quotes=j.quoteIds.map(id=>org.quotes.find(q=>q.id===id)).filter(Boolean)
  const worker=person(org,j.employeeId)
  const editable=!org.sample&&!j.superseded&&['queued','stopped','failed'].includes(j.status)
  const held=org.computers?.[j.employeeId]?.held
  const linux=Object.hasOwn(linuxApps,j.linux)?j.linux:''
  const computer=org.computers?.[j.employeeId]
  const review=websiteReview(j)
  const site=linux==='site'
  const dispatched=site&&j.siteActed
  const started=dispatched&&['failed','stopped'].includes(j.status)
  const blocked=signedIn(linux)&&!accountMatches(computer,j)?'Account access changed. Check the employee’s account before starting fresh work.':linux&&linuxBlocked(computer,linux)
  const automatic=site&&!blocked&&computer?.siteAutonomy===true
  return <section className="page stack">
    <div className="eyebrow">{worker?.name} · {j.sample?'Example':'Attempt '+j.attempt} · {time(j.createdAt)}{j.model?' · '+j.model:''}{linux?' · '+linuxApps[linux]:''}</div>
    <div className="between"><h1>{j.title}</h1><button className="ghost" onClick={()=>run('file.inspect',{view:'task',id:j.id}).catch(fail)}><ArrowUpRight size={14}/>Open in new window</button></div>
    {j.title!==j.instruction&&(review?<details><summary>Assignment instructions</summary><p className="note">{j.instruction}</p></details>:<p className="note">{j.instruction}</p>)}
    <div className="between task-progress">
      <span role="status" className="row">{active(j)?<Clock3 size={17}/>:j.status==='completed'?<Check size={17}/>:null}<strong>{workStatus(j,org)}</strong></span>
      <div className="row">{active(j)?<><button disabled={busy||j.status==='stopping'} onClick={()=>action('pause')}><Pause size={13}/>Pause</button><button disabled={busy||j.status==='stopping'} onClick={()=>action('stop')}><Square size={13}/>Stop</button></>:<>
        {!j.sample&&<button className="ghost" disabled={busy} onClick={()=>action('archive')}>{j.archived?'Restore':'Archive'}</button>}
        {!j.sample&&!j.superseded&&!held&&!blocked&&!started&&['failed','stopped'].includes(j.status)&&!j.journal?.pending&&<button disabled={busy} onClick={()=>action(j.held?'resume':'retry')}>{j.held?'Resume from start':'Retry assignment'}</button>}
      </>}</div>
    </div>
    {review&&<WebsiteReview key={j.interaction.token} job={j} {...{worker,run,busy,automatic}} blocked={blocked||(held?'Private control is active. Return control first.':'')}/>}
    {started&&<div className="notice between">
      <p>A step may have changed the account. Check the website before starting again.</p>
      {!blocked&&!j.archived&&!j.superseded&&<button onClick={()=>go('assign',j.employeeId,{linux:'site'})}>New website assignment</button>}
    </div>}
    {j.superseded&&<button className="text-link" onClick={()=>go('task',j.superseded)}>Replaced · Open current assignment</button>}
    {j.result&&<article className="card note">{j.result}</article>}
    {j.result&&['editor','editApp'].includes(linux)&&typeof j.desktopFile==='string'&&<small>Saved on {worker?.name}’s Linux desktop · Documents/{j.desktopFile}. Edits in Text Editor stay on that computer.</small>}
    {j.result&&linux==='calculator'&&<small>Entered in Calculator. RunOrgs calculates this result independently of the display.</small>}
    {j.error&&<div role="alert" className="notice">{j.error}</div>}
    <StepHistory steps={j.steps}/>
    {blocked&&['failed','stopped'].includes(j.status)&&<p className="notice">{blocked}</p>}
    {!org.sample&&worker&&!worker.archived&&<div className={held?'notice between':'between'}>
      <button className={j.needsSignIn?'primary':'text-link'} onClick={()=>go('computer',worker.id,{linux:!!linux,loginJob:j.needsSignIn?j.id:undefined})}>{held?'Return control':j.needsSignIn?'Open for private sign-in':'Open '+worker.name+'’s computer'} <ArrowRight size={15}/></button>
      {held&&<span>New work waits for you to return control.</span>}
    </div>}
    {signedIn(linux)?<div className="note" style={{overflowWrap:'anywhere'}}>
      <strong>Employee account · {site?'Interactive website':'Read only'}</strong><p>{j.url}</p>
      {site?<>{j.sources?.[0]?.url&&j.sources[0].url!==j.url&&<p>Last page · <bdi dir="ltr">{j.sources[0].url}</bdi></p>}
        <small>{active(j)?<>{blocked?'Account access changed. ':automatic?'Routine steps run automatically. Other clicks may pause for review. ':'Review each website step here. '}The signed-in session has no live stream.</>:
          'The result may contain private account details.'}</small></>:
        j.status==='completed'&&<small>Read using {worker?.name}’s dedicated session. This answer stays in RunOrgs.</small>}
    </div>:!!j.sources?.length?<details open><summary>Public sources · {j.sources.length}</summary>
      {j.sources.map((s,i)=><div key={i} className="stack note"><b>{s.title}</b><small style={{overflowWrap:'anywhere'}}>{s.url}</small><p>{s.excerpt}</p>
        {!org.sample&&worker&&!worker.archived&&<button className="text-link" onClick={()=>go('computer',worker.id,{source:s.url})}>Open source in reader <ArrowRight size={14}/></button>}
      </div>)}</details>:
      j.url&&<p className="note" style={{overflowWrap:'anywhere'}}>{linux==='firefox'?'Firefox':'Public reader'} · {j.url}</p>}
    {(editable||!!j.requires?.length)&&<details open={!!j.requires?.length||undefined}><summary>Prerequisites{j.requires?.length?' · '+j.requires.length:''}</summary>
      {j.requires?.map(id=>{const t=org.jobs.find(x=>x.id===id);return t&&<div className="between" key={id}>
        <button className="text-link" onClick={()=>go('task',id)}>{t.title} · {workStatus(t,org)}</button>
        {editable&&<button disabled={busy} onClick={()=>action('dependency',{remove:true,requires:id})}>Remove</button>}</div>})}
      {editable&&<select disabled={busy} value="" aria-label="Add prerequisite" onChange={e=>action('dependency',{requires:e.target.value})}><option value="" disabled>Wait for another assignment…</option>{org.jobs.filter(x=>!x.archived&&!x.superseded&&x.id!==j.id&&!j.requires?.includes(x.id)).map(x=><option value={x.id} key={x.id}>{x.title}</option>)}</select>}
    </details>}
    {j.status==='queued'&&!held&&<p className="muted">Each employee handles one assignment at a time. This company can run {org.settings.concurrency??3} at once.</p>}
    {worker&&!signedIn(linux)&&!j.superseded&&['stopped','failed'].includes(j.status)&&!held&&!j.archived&&!j.journal?.pending&&org.employees.length>1&&
      <details><summary>Hand off unfinished work</summary>
      <p>The next employee needs access to the same inputs. Review before retrying. Saved work stays in place.</p>
      {org.employees.filter(e=>e!==worker&&!e.archived&&!e.paused).map(e=><button key={e.id} disabled={busy} onClick={()=>{
        set(true);run('team.handoff',{id:worker.id,version:worker.version,jobId:j.id,updatedAt:j.updatedAt,to:e.id,toVersion:e.version,model:e.localModel||org.settings.model}).catch(fail).finally(()=>set(false))
      }}>Assign to {e.name}</button>)}</details>}
    {j.parentId&&<button className="text-link" onClick={()=>go('task',j.parentId)}>Open original assignment</button>}
    {j.documents?.map(d=><button key={d.id} className="text-link" onClick={()=>go('files',d.id)}><Paperclip size={15}/>{org.files?.find(f=>f.id===d.id)?.name||'Source'} · v{d.version}</button>)}
    {j.review&&<button className="text-link" onClick={()=>go('quote',j.review.quoteId)}>Review for {j.review.quoteId} · v{j.review.version}</button>}
    {j.excerpts?.map(item=><div className="stack" key={item.source}>
      <strong>Source excerpt · {item.source}</strong><p className="note">{item.text}</p>
    </div>)}
    {!!quotes.length&&<div className="stack"><h2>{plural(quotes.length,'proposal')} · Nothing sent</h2><p className="muted">Check the scope against each source before approving. Approval only saves your decision.</p>
      <div>{quotes.map(q=><QuoteRow key={q.id} q={q} {...props}/>)}</div></div>}
    {j.journal&&<div className="between"><span>Paperclip · {j.journal.identifier} {j.journal.pending?' · Checking receipt':' · '+j.journal.status}</span>
      {j.journal.pending&&!active(j)&&<button disabled={busy} onClick={()=>action('sync')}>Check Paperclip receipt</button>}</div>}
    {!org.sample&&worker&&!worker.archived&&!held&&!dispatched&&!(site&&blocked)&&!j.archived&&!j.review&&!j.superseded&&!j.milestoneId&&!j.routineId&&j.status!=='stopping'&&<Amend job={j} {...{go,run,worker,automatic}}/>}
    {org.jobs.some(v=>v.parentId===j.id)&&<div><h2>Follow-ups</h2><Jobs {...props} jobs={org.jobs.filter(v=>v.parentId===j.id)}/></div>}
    <details><summary>Activity</summary><Records events={org.events.filter(e=>e.objectId===j.id||j.quoteIds.includes(e.objectId))}/></details>
    {!org.sample&&<div className="row"><button onClick={()=>go('employee',j.employeeId)}>View employee</button><button onClick={()=>go('assign',j.id,{linux:site?'site':undefined})}>Assign follow-up</button>{active(j)&&<small>Stop this attempt first to replace it. A follow-up leaves current work running.</small>}</div>}
  </section>
}

export function Inbox(props){
  const {org,run,notify,go,route}=props
  const waiting=org.jobs.filter(websiteReview)
  const [tab,set]=useState(['approved','declined'].includes(route.id)?'resolved':route.id||(pending(org).length?'attention':'ready'))
  const [selected,select]=useState([]),[next,switchTo]=useState('')
  const [busy,start]=useState(false),[error,warn]=useState('')
  const [reason,changeReason]=useState(''),[panel,show]=useState(null),[date,pick]=useState('')
  const [review,preview]=useState(null),[outcome,receipt]=useState(null)
  const [,refresh]=useState(0)
  const heading=useRef(null)
  const lookup=id=>org.quotes.find(q=>q.id===id)
  const status=q=>org.decisions[q.id]?.version===q.version?org.decisions[q.id]:{}
  const resolvedAt=q=>q.approvedAt||status(q).declinedAt||q.updatedAt||q.createdAt
  const groups={attention:pending(org),ready:[],all:[],snoozed:[],resolved:[],fyi:updates(org)}
  for(const q of org.quotes){
    if(q.approved||declined(org,q))groups.resolved.push(q)
    else if(sleeping(org,q))groups.snoozed.push(q)
    else if(!approvalIssue(q,org))groups.ready.push(q)
    for(const previous of q.history||[])if(previous.approved)groups.resolved.push(previous)
  }
  groups.all=[...groups.attention,...groups.ready]
  groups.resolved.sort((a,b)=>resolvedAt(b).localeCompare(resolvedAt(a)))
  groups.snoozed.sort((a,b)=>status(a).until.localeCompare(status(b).until))
  const wake=groups.snoozed[0]&&status(groups.snoozed[0]).until
  useEffect(()=>{
    if(!wake)return
    const timer=setTimeout(()=>refresh(n=>n+1),Math.min(2147483000,Math.max(0,Date.parse(wake)-Date.now()+10)))
    return ()=>clearTimeout(timer)
  },[wake])
  const rows=groups[tab]||[]
  const canSelect=['all','ready','attention'].includes(tab)
  const focus=()=>requestAnimationFrame(()=>heading.current?.focus())
  const reset=()=>{show(null);changeReason('');warn('');switchTo('')}
  const close=()=>{preview(null);receipt(null);select([]);reset();focus()}
  function change(key){
    set(key);select([]);reset()
  }
  function open(q){
    if(!q.approved)run('decision.update',{id:q.id,version:q.version,action:'read'}).catch(fail)
    go('quote',q.id)
  }
  function localMinute(d){
    return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
  }
  function morning(days){
    const d=new Date()
    d.setDate(d.getDate()+days);d.setHours(9,0,0,0)
    return localMinute(d)
  }
  function panelFor(q,name){
    reset()
    show({name,id:q.id,version:q.version})
    if(name==='snooze')pick(morning(1))
  }
  async function decide(q,action,until){
    if(busy)return
    start(true)
    try{
      await run('decision.update',{id:q.id,version:q.version,action,until,reason})
      reset()
      select(selected.filter(x=>x.id!==q.id))
      if(action==='decline')notify('Draft declined. Nothing sent.')
      if(action==='snooze')notify('Snoozed until '+time(until)+'. No approval granted.')
      if(action==='reopen')notify('Draft reopened. No approval granted.')
    }catch(e){warn(e.message)}finally{start(false)}
  }
  function snooze(q,local){
    const date=new Date(local)
    if(!Number.isFinite(date.getTime())||date<=new Date()||localMinute(date)!==local)return warn('Choose a valid future local time.')
    decide(q,'snooze',date.toISOString())
  }
  async function batch(mode,items=selected,reviewId=review?.id){
    if(busy)return
    start(true);reset()
    try{
      const result=await run('decision.batch',{mode,items,reviewId,confirmed:mode==='approve'})
      if(mode==='review'){preview(result);select(items);receipt(null)}
      else{receipt(result);select([])}
      focus()
    }catch(e){warn(e.message)}finally{start(false)}
  }
  const last=org.events.find(e=>e.type==='decision.batch_reviewed'&&e.details?.companyId===org.id)
  const stale=review?.eligible.some(ref=>lookup(ref.id)?.version!==ref.version||lookup(ref.id)?.approved)
  if(review||outcome)return <section className="page narrow stack">
    <button className="ghost" disabled={busy} onClick={close}>Back to Inbox</button>
    <h1 tabIndex={-1} ref={heading}>{outcome?'Batch receipt':'Review selected drafts'}</h1>
    {error&&<p role="alert" className="notice">{error}</p>}
    {outcome?<div className="stack">
      <p className="notice">{outcome.approved.length} approved · {outcome.changed.length} changed · {outcome.pending.length} pending · Nothing sent</p>
      <small>{outcome.at?'Recorded '+time(outcome.at):'No approval receipt. Pending drafts still need a fresh review.'}</small>
      {[...outcome.approved,...outcome.changed,...outcome.pending].map(ref=><button key={ref.id} className="ledger-line"
        onClick={()=>go('quote',ref.id)}><span className="leading">{lookup(ref.id)?.company} · {ref.id} v{ref.version}
        <small>{ref.reason||(outcome.approved.includes(ref)?'Approved · Not sent':'Pending · Recheck this draft')}</small></span><ChevronRight size={16}/></button>)}
    </div>:<>
      <p>{selected.length} selected · {review.eligible.length} eligible · {review.excluded.length} excluded</p>
      <small>Internal draft approval only. No delivery or accounting changes. Review expires {time(review.expiresAt)}.</small>
      {stale&&<p className="notice" role="alert">The selection changed. Check unresolved drafts before reviewing again.</p>}
      {review.eligible.map(ref=>{
        const q=lookup(ref.id)
        return <article className="card stack" key={ref.id}>
          <div className="between"><b>{q?.company} · {ref.id} v{ref.version}</b>
            <button className="ghost" disabled={busy} onClick={()=>selected.length===1?close():batch('review',selected.filter(r=>r.id!==ref.id))}>Remove from selection</button></div>
          {q?.version===ref.version&&<>
            <p className="note">{q.body}</p>
            {q.lines?.map((line,i)=><p key={i}>{line.description} · {line.quantity} × {formatUSD(line.rate)}</p>)}
            <strong>{formatUSD(q.price)} · {percent(q)}</strong>
            <small>Cost {formatUSD(q.cost)} · {q.source} · {q.strict?'Above ':'At least '}{q.minimum/100}% required</small>
          </>}
        </article>
      })}
      {!!review.excluded.length&&<div><h2>Excluded from approval</h2>
        {review.excluded.map(ref=><div className="between notice" key={ref.id}>
          <span className="leading">{lookup(ref.id)?.company} · {ref.id} v{ref.version}<small>{ref.reason}</small></span>
          <button onClick={()=>go('quote',ref.id)}>Review excluded</button>
        </div>)}
      </div>}
    </>}
    <div className="between">
      <button disabled={busy} onClick={()=>batch('check',[],outcome?.id||review.id)}>Check unresolved</button>
      {!outcome&&!stale&&review.eligible.length>0&&<button className="primary" disabled={busy}
        onClick={()=>batch('approve',review.eligible)}>Approve {plural(review.eligible.length,'draft')}</button>}
    </div>
  </section>
  return <section className="page stack">
    <h1 ref={heading} tabIndex={-1}>Inbox</h1>
    {!!waiting.length&&<div><h2>Website steps to review</h2><Jobs org={org} go={go} jobs={waiting}/></div>}
    {org.sample&&org.deliveries?.filter(e=>['review','unconfirmed'].includes(e.state)).map(e=><button key={e.id} className="ledger-line" onClick={()=>go('quote',e.quoteId)}>
      <span className="leading">Practice · {e.quoteId} · {e.recipient}<small>{e.state==='unconfirmed'?'Delivery unconfirmed. Check the example receipt.':'Review a practice message'}</small></span><ChevronRight size={16}/></button>)}
    <Tabs value={tab} set={key=>{if(key!==tab)selected.length?switchTo(key):change(key)}}
      tabs={Object.entries({attention:'Needs attention',ready:'Ready',all:'All open',snoozed:'Snoozed',resolved:'Resolved',fyi:'FYI'}).map(([k,v])=>[k,v+' · '+groups[k].length])}/>
    {next&&<div className="notice between"><b>Changing filters clears this selection.</b><div className="row">
      <button onClick={()=>switchTo('')}>Keep selection</button><button onClick={()=>change(next)}>Clear and switch</button>
    </div></div>}
    {error&&<p role="alert" className="notice">{error}</p>}
    {canSelect&&rows.length>0&&<div className="between">
      <button className="ghost" disabled={busy} onClick={()=>select(selected.length?[]:rows.slice(0,25).map(({id,version})=>({id,version})))}>
        {selected.length?'Clear selection':rows.length>25?'Select first 25':'Select visible drafts'}</button>
      {selected.length?<button disabled={busy} onClick={()=>batch('review')}>Review selected · {selected.length}</button>:<small>Only eligible drafts can be approved together.</small>}
    </div>}
    {tab==='resolved'&&last&&<button onClick={()=>batch('check',[],last.objectId)} disabled={busy}>Check unresolved · Last batch</button>}
    {!rows.length&&<div className="empty"><Tray/><p>{waiting.length?'No other items here.':'Nothing here right now.'}</p></div>}
    {tab==='fyi'?rows.map(e=>{
      const job=org.jobs.find(j=>j.id===e.objectId)
      return <article className="card stack" key={e.id}>
        <div className="between"><strong>{job.title}</strong><small>{e.actor} · {time(e.at)}</small></div>
        <p>{e.message}</p>
        <div className="row"><button onClick={()=>go('task',job.id)}>View result</button>
          <button className="ghost" onClick={()=>run('update.dismiss',{id:e.id}).then(()=>notify('Update dismissed. The result stays in Work.')).catch(fail)}>Dismiss update</button>
        </div>
      </article>
    }):rows.map(q=>{
      const decision=status(q)
      const checked=selected.some(x=>x.id===q.id&&x.version===q.version)
      const menu=panel?.id===q.id&&panel.version===q.version?panel.name:null
      const resolved=tab==='resolved'
      const related=org.jobs.find(j=>j.id===q.jobId)
      const earlier=lookup(q.id)?.version!==q.version
      return <div key={q.id+'/'+q.version}>
        <div className="inbox-entry">
          {canSelect&&<input type="checkbox" aria-label={'Select '+q.company} checked={checked} onChange={()=>{
            if(!checked&&selected.length>=25)return warn('Review up to 25 drafts at once.')
            select([...selected.filter(x=>x.id!==q.id),...(checked?[]:[{id:q.id,version:q.version}])]);warn('')
          }}/>}
          <button className="ledger-line" onClick={()=>open(q)}>
            <span className="leading">{!decision.read&&!resolved&&<span className="unread" aria-label="Unread"/>}{q.company} · {q.id}
              <small>v{q.version} · {resolved?((earlier?'Previously approved':q.approved?'Approved':'Declined')+' · '+time(resolvedAt(q))):(approvalIssue(q,org)||percent(q))}
                {tab==='snoozed'?' · Until '+time(decision.until):''}</small></span>
            <b>{short(q.price)}</b><ChevronRight size={17}/>
          </button>
          {declined(org,q)?<button disabled={busy} onClick={()=>decide(q,'reopen')}>Reopen</button>:!q.approved&&
            <button className="ghost" disabled={busy} onClick={()=>tab==='snoozed'?decide(q,'wake'):panelFor(q,'snooze')}>
              <CalendarClock size={16}/>{tab==='snoozed'?'Bring back':'Snooze…'}</button>}
          <button className="ghost" aria-expanded={!!menu} onClick={()=>menu?reset():panelFor(q,'details')}>{menu?'Close':'Details'}</button>
        </div>
        {menu==='snooze'?<section className="notice stack">
          <strong>Snooze {q.company}</strong>
          <small>Work stays blocked. Reminders use your local time ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</small>
          <div className="row">
            <button disabled={busy} onClick={()=>decide(q,'snooze',new Date(Date.now()+3600000).toISOString())}>In 1 hour</button>
            <button disabled={busy} onClick={()=>snooze(q,morning(1))}>Tomorrow at 9 AM</button>
            <button disabled={busy} onClick={()=>snooze(q,morning(7))}>In a week at 9 AM</button>
          </div>
          <label className="field">Snooze until<input type="datetime-local" value={date} onChange={e=>pick(e.target.value)}/></label>
          <button disabled={busy||!date} onClick={()=>snooze(q,date)}>Snooze until selected time</button>
        </section>:menu&&<section className="notice stack">
          <b>{q.company} · {q.id} v{q.version} · {q.approved?'Approved':declined(org,q)?'Declined':'Draft'} · Nothing sent</b>
          <p className="note">{related?.instruction||q.brief}</p>
          <small>{person(org,related?.employeeId)?.name||'Owner'} · {q.strict?'Above ':'At least '}{q.minimum/100}% margin · Cost {formatUSD(q.cost)} · {q.source} · No review expiry</small>
          {!!decision.reason&&<p>Prior refusal · {decision.reason}</p>}
          {resolved&&<details><summary>View receipt</summary><p>Owner · {time(resolvedAt(q))} · {q.id} v{q.version} · {q.approved?'Draft approval only':'Declined'}</p>
            <p className="note">{q.body}</p></details>}
          <div className="row">
            <button onClick={()=>open(q)}>{earlier?'Review current draft':'Review price'}</button>
            <button onClick={()=>go('activity',q.id)}>Activity</button>
            {!resolved&&<>
              <button disabled={busy} onClick={()=>decide(q,decision.read?'unread':'read')}>{decision.read?'Mark unread':'Mark read'}</button>
              <button disabled={busy} onClick={()=>panelFor(q,'snooze')}>Snooze</button>
              <button disabled={busy} onClick={()=>panelFor(q,'decline')}>Decline…</button>
            </>}
          </div>
          {menu==='decline'&&<>
            <label className="field">Reason for declining<textarea value={reason} maxLength={500} onChange={e=>changeReason(e.target.value)}/></label>
            <div className="row">
              <button disabled={busy||!reason.trim()} className="danger" onClick={()=>decide(q,'decline')}>Decline v{q.version}</button>
              <button className="ghost" onClick={reset}>Cancel</button>
            </div>
          </>}
        </section>}
      </div>
    })}
    <ActivityLinks {...props}/>
  </section>
}

// Back from desktop setup should return to the same form. The app and
// expression stay only with this history entry. URLs and network consent
// must be supplied again after reopening or changing the selected employee.
const appDrafts=new WeakMap()
const examples={
  site:'Click “New note”\nType “Review inventory” into “Title”\nClick “Save draft”\nCheck for “Saved”',
  editApp:'Type “Project brief”\nAppend “ · July”\nSave document',
  calcApp:'Enter “135*2”\nClick “Equals”'
}
export function Assignment({org,route,go,run}){
  const employees=org.employees.filter(e=>!e.archived)
  const leads=org.leads.filter(l=>!l.archived)
  const previous=org.jobs.find(j=>j.id===route.id)
  const saved=!route.url&&(!route.id||['home','question'].includes(route.id))?org.drafts.assignInputs:null
  const ask=route.id==='question'||saved?.intent==='Ask'
  const priorApp=appDrafts.get(route.historyKey)
  const [linux,setApp]=useState(priorApp?.linux??(Object.hasOwn(linuxApps,route.linux)?route.linux:''))
  const [expression,setExpression]=useState(priorApp?.expression||'')
  const browser=linux==='firefox'
  const account=signedIn(linux)
  const site=linux==='site'
  const handsOn=linux==='editApp'||linux==='calcApp'
  const unsafe=account?privateAccountText:looksPrivate
  const [instruction,edit]=useInstruction(org,run,'assign',unsafe)
  const calculator=linux==='calculator'
  const [url,address]=useState(route.url||'')
  const [explore,setExplore]=useState(false)
  const [pendingFile,onPending]=useState(false)
  const [after,waitFor]=useState('')
  const suggested=instruction.match(/https:\/\/[^\s<>"]+/i)?.[0].replace(/[.,;!]+$/,'')
  const [documents,setDocuments]=useState(()=>route.attachment?[route.attachment]:saved?.documents||[])
  const [ids,setIds]=useState(()=>leads.some(l=>l.id===route.id)?[route.id]:previous?.leadIds||saved?.leadIds||[])
  const recipient=['home','question'].includes(route.id)&&!route.fromSearch?org.drafts.recipient:null
  const [employee,pick]=useState(priorApp?.employee||previous?.employeeId||person(org,route.id)?.id||saved?.employeeId||recipient||employees[0]?.id)
  useEffect(()=>{
    if(!route.historyKey)return
    if(linux)appDrafts.set(route.historyKey,{employee,linux,expression:calculator&&!looksPrivate(expression)?expression:''})
    else appDrafts.delete(route.historyKey)
  },[route.historyKey,linux,employee,expression])
  async function saveInputs(next={}){
    const data={scope:'assign',intent:ask?'Ask':'Assign',employeeId:employee,leadIds:ids,documents,...next}
    setDocuments(data.documents);setIds(data.leadIds);pick(data.employeeId)
    try{await run('draft.inputs',data)}
    catch(error){setDocuments(documents);setIds(ids);pick(employee);throw error}
  }
  const attach=documents=>saveInputs({documents})
  const choose=leadIds=>saveInputs({leadIds}).catch(fail)
  const [query,setQuery]=useState('')
  const matches=leads.filter(l=>[l.company,l.externalId,l.contact,l.email].some(s=>s?.toLowerCase().includes(query.trim().toLowerCase())))
  const badRefs=documents.some(d=>!org.files?.some(f=>f.id===d.id&&!f.archived&&f.version===d.version&&f.grants.includes(employee)))||ids.some(id=>!leads.some(l=>l.id===id))
  const [margin,setMargin]=useState(instruction.match(/(\d+(?:\.\d{1,2})?)\s*%/)?.[1]||'40')
  const [strict,setStrict]=useState(/\b(above|more than|over)\b/i.test(instruction))
  const [busy,setBusy]=useState(false)
  const key=useRef(crypto.randomUUID())
  const record=person(org,employee)
  const ambiguous=!linux&&!url&&!documents.length&&!ask&&!ids.length&&/\b(?:proposals?|quotes?|estimates?)\b/i.test(instruction)&&leads.length>0
  const computer=org.computers?.[employee]
  const blocked=linux&&linuxBlocked(computer,linux)
  let expressionError=''
  if(calculator)try{calculate(expression)}catch(error){expressionError=error.message}
  const privateInput=unsafe(instruction)
  const [textOnly,confirmText]=useState(false)
  if(org.sample)return <div className="page stack"><h1>This example is offline</h1><p>Start a company to assign live work.</p><button onClick={()=>go('setup')}>Use my data</button></div>
  async function submit(){
    if(busy)return
    setBusy(true)
    try{
      const request=instruction.trim()||(calculator?'Calculate '+expression.trim():'Draft proposals for these leads. Do not send anything.')
      const source=site?computer?.siteGrant:account?computer?.pageGrant:handsOn?'':url.trim()
      const result=await run('job.create',{instruction:request,title:ids.length?'Prepare '+plural(ids.length,'proposal'):request.slice(0,90),employeeId:employee,leadIds:ids,minimum:Math.round(Number(margin)*100),strict,requestKey:key.current,documents,parentId:previous?.id,url:source,grantVersion:account?computer?.grantVersion:undefined,explore:!account&&!handsOn&&!!url&&explore,requires:after?[after]:[],linux,expression:calculator?expression:undefined})
      appDrafts.delete(route.historyKey)
      await run('draft.save',{text:'',scope:'assign',clearInputs:true})
      if(!route.fromSearch&&['home','question'].includes(route.id))await run('draft.submitted',{text:org.drafts.home,recipient:org.drafts.recipient})
      go('task',result.id)
    }catch{}finally{setBusy(false)}
  }
  const unavailable=!record||record.archived||record.modelBlocked||record.paused||record.awayUntil||!record.access.draft
  return <section className="page narrow stack">
    <h1>{ask?'Ask a question':'New assignment'}</h1>
    {previous&&<div className="notice">Following up on {previous.title}. This is a new assignment. Earlier results stay unchanged. Include any context you want the employee to use.</div>}
    <label className="field">Employee<select disabled={pendingFile} aria-label="Employee" value={employee} onChange={e=>{
      address('');setExplore(false)
      saveInputs({employeeId:e.target.value,documents:[]}).catch(fail)
    }}>{(!record||record.archived)&&<option disabled value={employee}>Select a current employee</option>}{employees.map(e=><option key={e.id} value={e.id}>{e.name} · {e.role}</option>)}</select></label>
    {!pendingFile&&!ids.length&&!documents.length&&<label className="field">Work in
      <select aria-label="Work in" value={linux} disabled={busy} onChange={e=>{
        const app=e.target.value
        setApp(app);setExplore(false)
        if(app&&app!=='firefox'){address('');setExplore(false)}
        if(app!=='calculator')setExpression('')
      }}>
        <option value="">Workspace</option>
        <optgroup label="Linux desktop">{Object.entries(linuxApps).map(([key,name])=><option key={key} value={key}>{name}</option>)}</optgroup>
      </select>
    </label>}
    {blocked&&<div className="notice stack"><p>{blocked}</p>
      <button onClick={()=>go('computer',employee,{linux:true})}>Open Linux desktop <ArrowRight size={15}/></button>
    </div>}
    {site&&!blocked?<div className="notice site-assignment">
      <strong>Interactive website · {record?.name}’s account</strong>
      <bdi className="linux-page-url" dir="ltr">{computer.siteGrant}</bdi>
      <p>{computer.siteAutonomy===true?
        'Try Find “Order history” to let your employee choose where to look. Routine clicks and field entry run automatically. Ask explicitly to save a draft.':
        'Review each proposed action in Work. Declining a step ends the assignment.'}</p>
      <small>Only the local model receives page context. Website scripts can change account data as pages load.</small>
    </div>:account&&!blocked&&<div className="notice" style={{overflowWrap:'anywhere'}}>
      <strong>Read one page · {record?.name}’s account</strong>
      <p>{computer.pageGrant}</p>
      <small>Only this page can be requested. The local model receives a text excerpt. Your answer is saved in Work.</small>
    </div>}
    {calculator&&<label className="field">Calculation
      <input autoFocus aria-label="Calculation" placeholder="135 × 2" maxLength={48} value={expression} onChange={e=>setExpression(e.target.value)}/>
      <small>{expression&&expressionError?expressionError:'Use two numbers with +, −, × or ÷.'}</small>
    </label>}
    <label className="field">{calculator?'What should the employee explain? (optional)':ask?'Question':'Instructions'}<textarea rows={4} maxLength={8000} aria-invalid={privateInput} autoFocus={!calculator} value={instruction} onChange={e=>edit(e.target.value)} placeholder={ids.length?'Draft proposals for these leads. Do not send anything.':'Describe what you need…'}/></label>
    {(site||handsOn)&&<div>
      <small>Describe a goal or put each step on a new line. Keep sign-in details and codes out of the instructions.</small>
      <details><summary>Show example steps</summary>
        <p className="notice note">{examples[linux]}</p>
        <small>Use up to 12 short steps. {site?'Match the labels on your site and put exact values in quotes.':'Put exact values in quotes.'}</small>
      </details>
    </div>}
    {privateInput&&<p className="notice" role="alert">Draft not saved. Remove credentials or codes. Sign in privately on the employee’s computer.</p>}
    {badRefs&&<p className="notice" role="alert">An input changed or access ended. Remove it and review the current version. <button onClick={()=>saveInputs({documents:[],leadIds:[],employeeId:employees[0]?.id}).catch(fail)}>Clear unavailable context</button></p>}
    <LeadChips org={org} ids={ids} remove={id=>choose(ids.filter(x=>x!==id))}/>
    {!pendingFile&&!ids.length&&!documents.length&&(!linux||browser)&&<details open={!!(suggested||route.url||browser)||undefined}><summary>Public website{url?' · Included':''}</summary>
      <div className="stack">
        <label className="field">Public page<input type="url" value={url} onChange={e=>{address(e.target.value);setExplore(false)}} placeholder="https://…"/></label>
        {!!url&&<label className="row"><input type="checkbox" checked={explore} onChange={e=>setExplore(e.target.checked)}/>Let {record?.name||'the employee'} choose {browser?'up to four related links':'one related link'} on this site</label>}
        {suggested&&!url&&<button onClick={()=>address(suggested)}>Use address from instructions</button>}
        <small>{browser?'Enter a public HTTPS address without query parameters. Firefox loads scripts and page resources in a separate public session. Private sign-ins stay with you.':'Include an HTTPS address here to read it. The site receives a page request. You can ask for one section or linked page on this site. No sign-ins, forms or scripts.'}</small>
      </div>
    </details>}
    {!!org.jobs.some(t=>!t.archived&&active(t))&&<label className="field">Start<select value={after} onChange={e=>waitFor(e.target.value)}><option value="">As soon as available</option>
      {org.jobs.filter(t=>!t.archived&&(active(t)||t.id===after)).map(t=><option value={t.id} key={t.id}>After {t.title}</option>)}</select></label>}
    {!linux&&!url&&!ids.length&&<ComposerFiles key={employee} {...{org,run,employee,documents,attach,onPending}}/>}
    {!!documents.length&&<small>Changing employees removes the attachments. <button className="text-link" onClick={()=>go('files')}>Manage files and access</button></small>}
    {!pendingFile&&!linux&&!url&&!ask&&!documents.length&&<div className="stack">
      {ambiguous&&<div className="notice">Which leads should this include? Select below, or <button className="text-link" onClick={()=>confirmText(true)}>just write a reply</button>.</div>}
      <div className="between"><h2>Proposal inputs</h2>{!!leads.length&&<button className="ghost" onClick={()=>choose(ids.length===leads.length?[]:leads.map(l=>l.id))}>{ids.length===leads.length?'Clear selection':'Select all'}</button>}</div>
      {!leads.length?<button onClick={()=>go('import')}>Import leads</button>:<><input type="search" aria-label="Find a lead" placeholder="Find by name, email or ID" value={query} onChange={e=>setQuery(e.target.value)}/>
        {!matches.length&&<small>No matching leads. Try another name.</small>}
        <div className="choices">{matches.map(l=><div key={l.id}><label><input type="checkbox" checked={ids.includes(l.id)} onChange={()=>choose(ids.includes(l.id)?ids.filter(id=>id!==l.id):[...ids,l.id])}/>{l.company}<small>{short(l.price)}</small></label>
          <details><summary>Show source</summary><small>{[l.externalId||l.id,l.email||l.contact,l.source,l.origin?.name,l.origin?.row&&'Row '+l.origin.row].filter(Boolean).join(' · ')}</small></details></div>)}</div></>}
      {!!ids.length&&<div className="row"><label className="field">Margin rule<select value={String(strict)} onChange={e=>setStrict(e.target.value==='true')}><option value="false">At least</option><option value="true">Strictly above</option></select></label><label className="field">Margin (%)<input min="0" max="100" step=".01" type="number" value={margin} onChange={e=>setMargin(e.target.value)}/></label></div>}
    </div>}
    {(!linux||instruction.trim())&&<div><button className="text-link" disabled={busy||pendingFile||badRefs||privateInput} onClick={async()=>{
      try{await saveInputs();await run('draft.save',{scope:'assign',text:instruction});go('work')}catch{}
    }}>Save for later</button><small> {linux?'Only instructions and employee are saved.':'Reopen New assignment for your text, employee and selected leads or files. Website and scheduling choices reset.'}</small></div>}
    {!site&&/^(?:please )?(?:send|publish|email|pay|post|charge)\b/i.test(instruction.trim())&&<p className="notice">This action is unavailable. Assigning work here only prepares a private draft.</p>}
    {org.computers?.[employee]?.held&&<p className="notice">This employee will wait until you return control.</p>}
    {site?<p>Website actions can change this account. Public actions, messages and financial transactions are unavailable.</p>:
      handsOn?<p className="muted">Follow the steps in Work or open the Linux desktop to watch {record?.name} use {linux==='editApp'?'Text Editor':'Calculator'}.</p>:
      <p className="muted">{account?'RunOrgs will use the dedicated sign-in. If it expires, reconnect the employee account privately.':calculator?'The employee will enter your calculation in Calculator. RunOrgs also checks the arithmetic.':linux==='editor'?'The employee will save a plain text copy in Documents on the Linux desktop and open it in Text Editor.':browser||url?'Read the attached public page and save a reply with sources.':ids.length?'Save one proposal per lead. The margin rule above controls approval.':'You’ll get a written reply. This employee can use only what you provide here and its saved instructions.'} Nothing will be sent to customers.</p>}
    {record?.modelBlocked&&<p className="notice">Model access was revoked for {record.name}. Choose another employee or review permissions in Team.</p>}
    {org.paused?<button onClick={()=>go('pause')}>Resume work</button>:unavailable?<button onClick={()=>go('team')}>Choose an available employee in Team</button>:!org.settings.model?<button className="primary" onClick={()=>go('connect')}>Connect a local model</button>:
    <div className="between"><small>On this device · {record?.localModel||org.settings.model}</small><button className="primary" disabled={busy||pendingFile||badRefs||!!blocked||privateInput||!!expressionError||(browser&&!url.trim())||(ambiguous&&!textOnly)||(!calculator&&!instruction.trim()&&!ids.length)||!margin||!Number.isFinite(+margin)} onClick={submit}>{ask?'Ask ':ids.length?'Create '+plural(ids.length,'draft'):'Assign to '}{!ids.length&&record?.name}<ArrowRight size={16}/></button></div>}
  </section>
}
