import React, { useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, CirclePause, GitBranch, List, Monitor, Plus, Search, ShieldCheck, UserRound } from 'lucide-react'
import './Team.css'

const busyJob = j => ['queued','running','stopping'].includes(j.status)
const effectiveModel=(org,e)=>e?.localModel||org.settings?.model
const formatDate = iso => new Date(iso).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const forInput = date => new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
const latestFirst = (a,b) => b.updatedAt.localeCompare(a.updatedAt)
const status = (e,org) => {
  if (e.archived) return 'Archived'
  if (org.computers?.[e.id]?.held) return 'Private control'
  if (org.computers?.[e.id]?.archived) return 'Computer archived'
  if (e.awayUntil) return new Date(e.awayUntil) > new Date() ? 'Away' : 'Ready to return'
  if (e.paused || org.paused) return 'Paused'
  const jobs = org.jobs.filter(j => j.employeeId === e.id)
  if (jobs.some(j => j.status === 'stopping')) return 'Stopping'
  if (jobs.some(j => j.status === 'running')) return 'Working'
  if (jobs.some(j => j.status === 'queued')) return 'Queued'
  if (e.modelBlocked) return 'Model access off'
  if (!e.access?.draft) return 'Access off'
  return 'Idle'
}

function Pixel({name}) {
  const seed = Array.from(name).reduce((v,c) => (v*31+c.codePointAt(0))%1024,0)
  const palette = ['#A73813','#3A6378','#49704A','#805265','#765931','#595395']
  const pixels = ['00100','11111','10101','11111','01010']
  if (seed%2) pixels[0]='01010'
  if (seed%3) pixels[3]='11011'
  if (seed%5) pixels[4]='10001'
  return <span aria-hidden="true" className="te-avatar" style={{'--te-color':palette[seed%palette.length]}}>
    <svg viewBox="0 0 7 7" width="28" height="28" fill="currentColor">{pixels.flatMap((row,y) => Array.from(row,(pixel,x) => pixel==='1' && <rect key={x+5*y} x={x+1} y={y+1} width="1" height="1"/>))}</svg>
  </span>
}

function Field({label,children}) {
  return <label className="field"><span>{label}</span>{children}</label>
}
function Submit({children,busy}) {
  return <button className="primary" disabled={busy} type="submit">{children}</button>
}
function Manager({org,employee}) {
  return <Field label="Reports to">
    <select name="managerId" defaultValue={employee?.managerId || ''}>
      <option value="">You · Owner</option>
      {org.employees.filter(e => !e.archived && e.id!==employee?.id).map(e => <option key={e.id} value={e.id}>{e.name} · {e.role}</option>)}
    </select>
  </Field>
}

const presets = [
  ['James','Research','Compare the supplied materials. Cite each source and flag what still needs verification.'],
  ['Daniel','Pricing','Check price, cost and margin. Explain any exception and recommend a corrected draft price.'],
  ['Olivia','Coordination','Turn the assignment into an ordered plan with an owner and a checkable outcome for each step.'],
  ['Mia','Proposals','Prepare concise proposals from the provided scope and costs. Flag missing details before review.'],
  ['Sophia','Operations','Draft a checklist for the requested process. Mark any unresolved dependencies.'],
  ['Alex','Support','Draft a reply from the supplied facts. Separate unanswered questions from confirmed information.']
]
function Hire({org,go,execute,busy,cancel}) {
  const [role,setRole] = useState('')
  const [name,setName] = useState('')
  const [instructions,setInstructions] = useState('')
  const [maxLeads,setMaxLeads] = useState('25')
  const [blockModel,setBlockModel] = useState(false)
  const match = org.employees.find(e => role.trim().toLowerCase()===e.role.toLowerCase() && !e.archived)
  const submit = async e => {
    e.preventDefault()
    const managerId = e.currentTarget.elements.managerId.value || null
    const department=e.currentTarget.elements.department.value.trim()
    const result = await execute('hire',{name,role,instructions,managerId,department,maxLeads:Number(maxLeads),blockModel},'Employee added. No work started.')
    if(result) { cancel(); go('employee',result.id) }
  }
  return <form className="te-editor stack" onSubmit={submit}>
    <div><button type="button" className="ghost" onClick={cancel}><ArrowLeft size={16}/> Team</button></div>
    <header><h1>Hire AI employee</h1><p className="muted">Start with one responsibility or use a template.</p></header>
    <div className="row te-choices">{presets.map(([n,r,i]) => <button key={r} type="button" onClick={() => {setRole(r);setInstructions(i);if(!name || presets.some(p => p[0]===name)) setName(n)}}>{r}</button>)}</div>
    <Field label="Responsibility"><input required autoFocus maxLength={120} placeholder="Prepare cost estimates" value={role} onChange={e=>setRole(e.target.value)}/></Field>
    {match && <div className="notice between">{match.name} has this role.<button type="button" onClick={()=>go('employee',match.id)}>Open {match.name}</button></div>}
    <div className="te-fields">
      <Field label="Name"><input required maxLength={60} value={name} onChange={e=>setName(e.target.value)}/></Field>
      <Manager org={org}/>
    </div>
    <Field label="What should a good result include?"><textarea required rows={4} maxLength={8000} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Describe the finished draft and what to flag for review."/></Field>
    <details><summary>Advanced</summary>
      <div className="stack">
        <div className="te-fields">
          <Field label="Department · optional"><input maxLength={60} name="department" placeholder="Sales"/></Field>
          <Field label="Maximum leads per assignment"><input type="number" min="0" max="25" required value={maxLeads} onChange={e=>setMaxLeads(e.target.value)}/></Field>
        </div>
        {!org.sample && <label className="te-check"><input type="checkbox" checked={blockModel} onChange={e=>setBlockModel(e.target.checked)}/> Block model access until I enable it in Usage</label>}
        {!org.sample && <p>Company limit · {org.settings.daily??100} starts each UTC day. Cost is unknown. No file access by default.</p>}
      </div>
    </details>
    <div className="te-scope"><ShieldCheck size={19}/><div>Internal drafts only<p>{blockModel?'Model access off. ':''}Up to {maxLeads||0} assigned leads per task. No email, purchases or payments.</p></div></div>
    <div className="row"><Submit busy={busy}>Add employee</Submit><button type="button" onClick={cancel}>Cancel</button><small className="muted">No model runs until you assign work.</small></div>
  </form>
}

function Unassigned({org,execute,busy,go,department}) {
  const items=(org.waitingWork||[]).filter(d=>!department||d.department===department)
  const [drop,setDrop]=useState('')
  const employees=org.employees.filter(e=>!e.archived&&!e.paused&&!e.modelBlocked&&e.access?.draft&&!org.computers?.[e.id]?.archived)
  return <div className="te-editor stack">
    <p>Internal assignments waiting for an owner. Saving here starts no work.</p>
    <details>
      <summary>Add unassigned work</summary>
      <form className="stack" onSubmit={async e=>{
        e.preventDefault()
        const form=e.currentTarget
        const r=await execute('waiting',{operation:'save',...Object.fromEntries(new FormData(form))},'Saved. No work started.')
        if(r){form.reset();form.closest('details').open=false}
      }}>
        <Field label="Work title"><input name="title" maxLength={90} required/></Field>
        <Field label="Department · optional"><input name="department" defaultValue={department} maxLength={60}/></Field>
        <Field label="Internal assignment"><textarea name="instruction" rows={3} required maxLength={4000}/></Field>
        <div><Submit busy={busy}>Save unassigned</Submit></div>
      </form>
    </details>
    {items.length===0 && <p>No work waiting{department?' in '+department:''}.</p>}
    {items.map(d=><article key={d.id} className="te-note stack">
      <div><strong>{d.title}</strong><small> · {d.department||'No department'} · {formatDate(d.createdAt)}</small><p>{d.instruction}</p></div>
      {drop===d.id ? <div className="row">
        <button disabled={busy} className="danger" onClick={()=>execute('waiting',{operation:'discard',itemId:d.id,confirm:true},'Unassigned draft removed.')}>Confirm discard</button>
        <button onClick={()=>setDrop('')}>Cancel</button>
      </div> : <form className="row" onSubmit={async e=>{
        e.preventDefault()
        const target=employees.find(p=>p.id===e.currentTarget.elements.employee.value)
        if(!target)return
        const r=await execute('waiting',{operation:'assign',itemId:d.id,employeeId:target.id,employeeVersion:target.version,model:effectiveModel(org,target)},'Assignment queued.')
        if(r)go('task',r.id)
      }}>
        {!org.settings.verifiedAt?<button type="button" onClick={()=>go('connect')}>Connect a model</button>:
          !employees.length||org.paused?<small>Enable company work and an employee’s draft access to assign.</small>:<>
            <Field label="Assign to"><select name="employee" required defaultValue=""><option value="">Choose employee</option>
              {employees.map(p=><option key={p.id} value={p.id}>{p.name} · {p.role} · {effectiveModel(org,p)}</option>)}
            </select></Field>
            <Submit busy={busy}>Assign work</Submit>
          </>}
        <button type="button" className="ghost" onClick={()=>setDrop(d.id)}>Discard</button>
        {org.settings.verifiedAt && <small>Internal text only · 1 attempt</small>}
      </form>}
    </article>)}
  </div>
}

function Directory(props) {
  const {org,go} = props
  const [query,setQuery] = useState('')
  const [chart,setChart] = useState(false)
  const [hire,setHire] = useState(false)
  const [past,setPast] = useState(false)
  const [waiting,setWaiting] = useState(false)
  const [department,setDepartment] = useState('')
  if (hire) return <Hire {...props} cancel={()=>setHire(false)}/>
  const people = org.employees.filter(e => Boolean(e.archived)===past)
  const tree = chart && !past
  const departments=[...new Set([...org.employees,...(org.waitingWork||[])].map(p=>p.department).filter(Boolean))].sort()
  const visible = people.filter(e => (!department||e.department===department)&&[e.name,e.role,e.department].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
  const ancestors=new Set(visible.map(e=>e.id))
  const directory=new Map(people.map(e=>[e.id,e]))
  if(tree) for(const e of visible) {
    let p=directory.get(e.managerId)
    while(p&&!ancestors.has(p.id)){ancestors.add(p.id);p=directory.get(p.managerId)}
  }
  const managerName = id => org.employees.find(e=>e.id===id)?.name || 'You'
  function rows(list) {
    return <ul className="te-list">{list.map(e => {
      const children = tree ? people.filter(c => c.managerId===e.id && ancestors.has(c.id)) : []
      const jobs = org.jobs.filter(j=>j.employeeId===e.id && busyJob(j))
      return <li key={e.id}>
        <button type="button" className="te-member" onClick={()=>go('employee',e.id)}>
          <Pixel name={e.name}/>
          <span className="te-name"><strong>{e.name}</strong><small>{e.role}{e.department?' · '+e.department:''}{tree&&!visible.includes(e)?' · Manager':''}</small></span>
          <span className="te-line">{jobs.length ? jobs.length+' active' : tree ? (children.length ? children.length+' direct reports' : '') : past ? '' : 'Reports to '+managerName(e.managerId)}</span>
          <span className="te-status">{status(e,org)}</span>
          <ChevronRight size={17} aria-hidden="true"/>
        </button>
        {children.length>0 && rows(children)}
      </li>
    })}</ul>
  }
  return <div className="stack">
    <header className="between"><div><h1>Team</h1><p className="muted">{org.employees.filter(e => !e.archived).length} AI {org.employees.filter(e => !e.archived).length===1?'employee':'employees'} · 1 owner</p></div>
      <button className="primary" onClick={()=>setHire(true)}><Plus size={16}/> Hire AI employee</button>
    </header>
    <div className="between te-tools">
      {!waiting && <label><Search aria-hidden="true" size={16}/><input type="search" maxLength={100} aria-label="Find in team" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name, role or department"/></label>}
      {departments.length>0 && <select aria-label="Filter department" value={department} onChange={e=>setDepartment(e.target.value)}><option value="">All departments</option>{departments.map(x=><option key={x}>{x}</option>)}</select>}
      <div className="row">
        <button aria-pressed={!past && !chart && !waiting} onClick={()=>{setWaiting(false);setChart(false);setPast(false)}}><List size={16}/> List</button>
        <button aria-pressed={chart} onClick={()=>{setWaiting(false);setPast(false);setChart(true)}}><GitBranch size={16}/> Reporting lines</button>
        {!org.sample && <button aria-pressed={waiting} onClick={()=>{setWaiting(true);setPast(false);setChart(false)}}>Unassigned work</button>}
        {org.employees.some(e=>e.archived) && <button aria-pressed={past} onClick={()=>{setWaiting(false);setPast(true);setChart(false)}}>Archived</button>}
      </div>
    </div>
    {waiting ? <Unassigned {...props} department={department}/> : <section className="te-members">
      {!past && !query && <div className="te-owner"><span className="te-avatar"><UserRound size={20}/></span><strong>You</strong><span className="muted">Owner</span></div>}
      {rows(tree ? people.filter(e => !e.managerId&&ancestors.has(e.id)) : visible)}
      {!visible.length && <p className="muted te-empty">{query||department ? 'No matches. Clear the search or department filter.' : past ? 'No archived employees.' : 'Add an employee to start assigning work.'}</p>}
    </section>}
  </div>
}

function Handoff({org,employee,work,save,busy,go}) {
  const [selected,setSelected] = useState('')
  const candidates = org.employees.filter(e => e.id!==employee.id && !e.paused && !e.archived && !e.modelBlocked && e.access?.draft&&!org.computers?.[e.id]?.archived)
  if (!candidates.length || !['stopped','failed'].includes(work.status) || work.result || work.quoteIds?.length || work.journal?.pending || work.archived || work.artifacts?.length) return null
  return <details>
    <summary>Hand off unfinished work</summary>
    <form className="stack" onSubmit={async event => {
      event.preventDefault()
      const target=candidates.find(p=>p.id===selected)
      if(!target)return
      const result = await save('handoff',{jobId:work.id,updatedAt:work.updatedAt,to:selected,toVersion:target.version,model:effectiveModel(org,target)},'Reassigned. Review before retrying.')
      if(result) go('task',work.id)
    }}>
      <p>The selected employee receives the original request and {work.review ? 'the reviewed proposal and its evidence' : work.documents?.length ? 'the selected file versions if granted' : work.leadIds.length+' assigned leads'}. Memory stays private. You choose when to retry.</p>
      <blockquote>{work.instruction}</blockquote>
      {work.url&&<p>Public source · {work.url}</p>}
      <Field label="Next employee"><select required value={selected} onChange={e=>setSelected(e.target.value)}>
        <option value="">Choose an employee</option>
        {candidates.map(e => <option key={e.id} value={e.id}>{e.name} · {e.role} · {effectiveModel(org,e)}</option>)}
      </select></Field>
      <div><Submit busy={busy}>Reassign</Submit></div>
    </form>
  </details>
}

function Collaborate({org,employee,work,go,save,busy}) {
  const [target,setTarget]=useState('')
  const [key,setKey]=useState(()=>crypto.randomUUID())
  const recipients=org.employees.filter(e=>e.id!==employee.id&&!e.archived&&!e.paused&&!e.modelBlocked&&e.access?.draft&&!org.computers?.[e.id]?.archived)
  if(org.sample||employee.archived||work.archived||work.fileAccessRevoked||!recipients.length||work.status!=='completed')return null
  const selected=recipients.find(e=>e.id===target)
  const files=(org.files||[]).filter(f=>!f.archived&&f.grants.includes(target))
  const children=org.jobs.filter(j=>j.parentId===work.id&&j.collaboration)
  return <details>
    <summary>Ask a collaborator{children.length?' · '+children.length+' linked':''}</summary>
    {children.map(j=><button key={j.id} onClick={()=>go('task',j.id)}>{j.title} · {j.status}</button>)}
    {!org.settings.verifiedAt?<button onClick={()=>go('connect')}>Connect a model</button>:<form className="stack"
      onChange={()=>setKey(crypto.randomUUID())} onSubmit={async e=>{
        e.preventDefault()
        if(!selected)return
        const form=new FormData(e.currentTarget)
        const documents=form.getAll('reference').map(value=>JSON.parse(value))
        const result=await save('collaborate',{
          jobId:work.id,updatedAt:work.updatedAt,recipient:target,recipientVersion:selected.version,model:effectiveModel(org,selected),
          requestKey:key,instruction:form.get('assignment'),documents
        },'Linked assignment queued.')
        if(result)go('task',result.id)
      }}>
      <p>Request a separate result. The second employee receives your instructions and selected files. The earlier work and private memory stay separate.</p>
      <Field label="Collaborator">
        <select required value={selected?.id||''} onChange={e=>setTarget(e.target.value)}>
          <option value="">Choose an employee</option>
          {recipients.map(e=><option key={e.id} value={e.id}>{e.name} · {e.role}</option>)}
        </select>
      </Field>
      {selected&&<>
        <Field label="Expected result"><textarea required maxLength={4000} rows={3} name="assignment"/></Field>
        {files.length>0?<fieldset key={target} className="te-permitted">
          <legend>Files already shared with {selected.name} · optional</legend>
          {files.map(f=><label key={f.id+':'+f.version} className="te-check"><input type="checkbox" name="reference" value={JSON.stringify({id:f.id,version:f.version})}/>{f.name} · v{f.version}</label>)}
        </fieldset>:<small>No files shared with {selected.name}. Use Files to grant access first.</small>}
        <div className="row"><Submit busy={busy}>Assign follow-up</Submit><small>{effectiveModel(org,selected)} · 1 attempt</small></div>
      </>}
    </form>}
  </details>
}

function Conversation({employee,org,go,jobs,save,busy,run,canAssign}) {
  const [text,setText]=useState(org.questionDrafts?.[employee.id]||'')
  const [key,setKey]=useState(()=>crypto.randomUUID())
  const [stopping,setStopping]=useState('')
  const messages=jobs.filter(j=>!j.archived && j.teamMessage?.recipient===employee.id)
  const change=value=>{setText(value);setKey(crypto.randomUUID())}
  const submit=async event=>{
    event.preventDefault()
    const result=await save('ask',{model:effectiveModel(org,employee),question:text,requestKey:key},'Question queued.')
    if(result) change('')
  }
  return <div className="te-editor stack">
    <h2>To {employee.name} · {employee.role}</h2>
    {!canAssign ? <p>Work is unavailable. Check Availability, Permissions and Usage or choose another employee.</p> :
      !org.settings.verifiedAt ? <div><button onClick={()=>go('connect')}>Connect a model</button></div> :
      <form onSubmit={submit} className="stack">
        <textarea aria-label={'Ask '+employee.name} autoFocus maxLength={4000} required rows={3} disabled={busy}
          placeholder={'Ask '+employee.name+' a question…'} value={text} onChange={e=>change(e.target.value)}
          onKeyDown={e=>{
            if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form.requestSubmit()
            }
          }}/>
        <div className="between">
          <div className="row">
            <Submit busy={busy}>Ask {employee.name}</Submit>
            <button type="button" disabled={busy} onClick={()=>save('saveQuestion',{text},text.trim()?'Draft saved.':'Draft cleared.')}>{!text&&org.questionDrafts?.[employee.id]?'Clear saved draft':'Save draft'}</button>
          </div>
          <small>{effectiveModel(org,employee)} · 1 attempt</small>
        </div>
        <small>This question and active notes go to the model. Earlier turns stay here. Use Assign work to add sources.</small>
      </form>}
    <section aria-label="Conversation history" aria-live="polite">
      {messages.map(j=><article className="te-turn" key={j.id}>
        <strong>{j.teamMessage.kind==='trial'?'Trial':'You'}</strong>
        <p>{j.instruction}</p>
        <strong>{employee.name}</strong>
        <p>{j.status==='completed'?j.result:j.error||j.progress||j.status}</p>
        <div className="row"><small>{formatDate(j.updatedAt)} · {j.status}</small>
          <button className="ghost" onClick={()=>go('task',j.id)}>Open work <ChevronRight size={14}/></button>
          {['queued','running'].includes(j.status) && <button disabled={!!stopping} onClick={async()=>{
            setStopping(j.id)
            try{await run('job.stop',{id:j.id})}catch{/* Service displays the reason. */}finally{setStopping('')}
          }}>Stop</button>}
        </div>
      </article>)}
      {!messages.length&&<p>No questions yet. Saved responses also appear in Work.</p>}
    </section>
  </div>
}

function Trial({employee,org,save,go,busy,run,canAssign}) {
  const [checking,setChecking]=useState(false)
  const [key,setKey]=useState(()=>crypto.randomUUID())
  const [error,setError]=useState('')
  if(org.sample||employee.archived)return null
  return <details>
    <summary>Check connection and run a trial</summary>
    {org.settings.verifiedAt ? <>
      <p>Company model · {org.settings.model} · Last verified {formatDate(org.settings.verifiedAt)}. Checking again tests the company connection.</p>
      <div className="row">
        <button disabled={checking||busy} onClick={async()=>{
          setChecking(true);setError('')
          try{await run('model.probe',{model:org.settings.model})}
          catch(err){setError(err.message)}
          finally{setChecking(false)}
        }}>{checking?'Checking…':'Check connection'}</button>
        <button className="ghost" onClick={()=>go('connect')}>Model settings</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p>Ask {employee.name} for three questions to start a fictional website project. One internal assignment on {effectiveModel(org,employee)} using this profile and its active notes. Cost unknown.</p>
      {!canAssign?<p>Enable company work, draft access and model access to start a trial.</p>:
      <button disabled={busy||checking} onClick={async()=>{
        const result=await save('trial',{model:effectiveModel(org,employee),requestKey:key},'Trial queued.')
        if(result){setKey(crypto.randomUUID());go('task',result.id)}
      }}>Run trial</button>}
    </> : <><p>Set up a model before the first trial. The employee profile is saved.</p><button onClick={()=>go('connect')}>Connect model</button></>}
  </details>
}

function Work({employee,org,go,jobs,...props}) {
  const current = jobs.filter(busyJob)
  const latest=jobs.find(j=>j.status==='completed'&&!j.archived)
  const reports=org.employees.filter(e=>!e.archived&&e.managerId===employee.id)
  const reporting=new Set([employee.id])
  const pending=[employee]
  while(pending.length) {
    const id=pending.pop().id
    for(const e of org.employees) if(!e.archived&&e.managerId===id&&!reporting.has(e.id)){reporting.add(e.id);pending.push(e)}
  }
  return <div className="stack">
    <div className="te-summary"><div><h2>Work</h2><p className="muted">{current.length ? current.length+' active assignments' : 'No active assignments'}</p></div>
      <div><span className="muted">Reports to</span><strong>{org.employees.find(e => e.id===employee.managerId)?.name || 'You · Owner'}</strong></div>
    </div>
    {latest&&<div className="te-latest between"><div>
      <small>Latest result · {formatDate(latest.updatedAt)}</small>
      <h3>{latest.title}</h3>
      <p>{latest.quoteIds?.length?latest.quoteIds.length+' drafts · Nothing sent':'Internal response · Nothing sent'}</p>
    </div><button onClick={()=>go('task',latest.id)}>Latest result <ArrowRight size={15}/></button></div>}
    {reports.length>0 && <details><summary>{reports.length} direct · {reporting.size-1-reports.length} indirect reports</summary>
      <div className="row">{reports.map(e=><button key={e.id} onClick={()=>go('employee',e.id)}>{e.name} · {e.role}</button>)}</div>
    </details>}
    <div>{jobs.map(job => <div key={job.id} className="te-work">
      <button onClick={()=>go('task',job.id)}><span><strong>{job.title}</strong><small>{formatDate(job.updatedAt)} · {job.quoteIds?.length || 0} drafts</small></span>
      <span className="te-status">{job.status}</span><ChevronRight size={16}/></button>
      <Handoff {...props} employee={employee} org={org} go={go} work={job}/>
      <Collaborate {...props} employee={employee} org={org} go={go} work={job}/>
    </div>)}</div>
    <Trial {...props} {...{employee,org,go}}/>
    <details><summary>Profile activity</summary>
      {org.events.filter(e => e.objectId===employee.id).map(e => <p key={e.id}>{e.message}<br/><small>{formatDate(e.at)} · {e.actor}</small></p>)}
      {!org.events.some(e => e.objectId===employee.id) && <p>No profile changes yet.</p>}
    </details>
  </div>
}

function Role({employee,org,save,busy,setTab}) {
  const [role,setRole] = useState(employee.role)
  const [instructions,setInstructions] = useState(employee.instructions)
  const [department,setDepartment] = useState(employee.department||'')
  const [version,setVersion] = useState(null)
  const earlier = employee.history?.find(x=>x.version===version)||employee.history?.at(-1)
  const changed = role!==employee.role || instructions!==employee.instructions || department!==(employee.department||'')
  const [pending,setPending] = useState(null)
  return <div className="te-editor stack">
    <form className="stack" onSubmit={e=>{e.preventDefault();save('edit',{role,instructions,department:department.trim()},'Instructions saved for future runs.')}}>
      <Field label="Responsibility"><input required maxLength={120} value={role} onChange={e=>setRole(e.target.value)}/></Field>
      <Field label="Department · optional"><input maxLength={60} value={department} onChange={e=>setDepartment(e.target.value)}/></Field>
      <Field label="Instructions"><textarea required rows={6} maxLength={8000} value={instructions} onChange={e=>setInstructions(e.target.value)}/></Field>
      <div className="row"><Submit busy={busy}>Save for next run</Submit><small>{changed?'Unsaved changes · ':''}Running work keeps its instructions.</small></div>
    </form>
    {earlier && <details><summary>Compare versions</summary>
      <Field label="Earlier profile"><select value={earlier.version} onChange={e=>setVersion(Number(e.target.value))}>
        {employee.history.slice().reverse().map(x=><option key={x.version} value={x.version}>v{x.version} · Replaced {formatDate(x.until)}</option>)}
      </select></Field>
      <div className="te-compare te-fields">{[earlier,employee].map(x=><div key={x.version}>
        <small>{x===earlier?'Earlier':'Current'} · v{x.version} · {x.editor||'Original profile'}</small>
        <h3>{x.role}{x.department?' · '+x.department:''}</h3>
        <p>{x.instructions}</p>
      </div>)}</div>
      <p>{['role','department','instructions'].filter(k=>(earlier[k]||'')!==(employee[k]||'')).join(', ')||'No differences'} · Compared with the saved profile</p>
      <button onClick={()=>{setRole(earlier.role);setInstructions(earlier.instructions);setDepartment(earlier.department||'')}}>Restore as draft</button>
    </details>}
    <form className="stack" onChange={()=>setPending(null)} onSubmit={e=>{
      e.preventDefault()
      const value = e.currentTarget.elements.managerId.value || null
      if(pending) save('manager',{managerId:value,preview:pending},'Reporting line updated.').then(r=>{if(!r)setPending(null)})
      else save('previewMove',{managerId:value},'').then(setPending)
    }}>
      <Manager org={org} employee={employee}/>
      {pending && <div className="notice">
        <strong>{employee.name} will report to {pending.name}.</strong>
        <p>{pending.assignments.length} active assignments · {pending.reports.length} direct reports · {pending.routines.length} routines will pause.</p>
        <p>Access, work and approvals stay with their owners.</p>
        <button type="button" onClick={()=>setTab('Availability')}>Review responsibilities</button>
      </div>}
      <div className="row"><Submit busy={busy||changed}>{pending ? 'Confirm move' : 'Review move'}</Submit>
        {changed&&<small>Save the role before moving this employee.</small>}
        {pending&&<button type="reset" onClick={()=>setPending(null)}>Cancel</button>}
      </div>
    </form>
    <div className="row">
      <button onClick={()=>setTab('Permissions')}>Restrict access now</button>
      <button onClick={()=>setTab('Routines')}>Schedules</button>
    </div>
  </div>
}

function MemorySource({note,jobs,go}) {
  const source = note.source
  if (!source || source.actor!=='Owner') return <small>Earlier note · Source unavailable</small>
  const job = source.jobId && jobs.find(j=>j.id===source.jobId && !j.fileAccessRevoked && j.status==='completed' &&
    (!source.attemptId || j.attemptId===source.attemptId))
  return <details className="te-source">
    <summary>Show source</summary>
    <p>Entered by the owner · {formatDate(source.at)}</p>
    {job ? <button onClick={()=>go('task',job.id)}>Open {job.title} <ArrowRight size={14}/></button> :
      <small>{source.jobId?'Original assignment unavailable.':'Direct note · No assignment linked.'}</small>}
  </details>
}

function SharedNote({org,note,employee,busy,save,go}) {
  const draft=org.referenceDrafts?.find(d=>d.noteId===note.id&&d.employeeId===employee.id)
  if(draft && !note.active && !org.sample)return <section className="notice stack">
    <strong>Restored reference draft · Private</strong>
    <blockquote>{draft.text}</blockquote>
    <p>The original note is disabled. Copy any text you want to keep before editing, reactivating or deleting the note. Each change discards this draft.</p>
    <div><button type="button" disabled={busy} onClick={()=>save('reference',{operation:'discard',draftId:draft.id},'Discarded the draft. The note stays disabled.')}>Discard draft</button></div>
  </section>
  if(!note.active || org.sample || note.source?.jobId)return null
  if(draft)return <section className="notice stack">
    <strong>Shared note draft · Waiting for your review</strong>
    <blockquote>{draft.text}</blockquote>
    <p>Save this text to a new private file. Choose recipients separately in Files.</p>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault()
      const name=e.currentTarget.elements.filename.value
      const result=await save('reference',{operation:'approve',draftId:draft.id,confirm:true,name},'Saved privately. No one else has access.')
      if(result)go('files',result.id)
    }}>
      <Field label="File name"><input name="filename" maxLength={120} required placeholder="Estimating guide.md"/></Field>
      <div className="row">
        <Submit busy={busy}>Save to Files</Submit>
        <button type="button" disabled={busy} onClick={()=>save('reference',{operation:'discard',draftId:draft.id},'Draft discarded.')}>Discard draft</button>
      </div>
    </form>
  </section>
  return <details>
    <summary>Propose shared note</summary>
    <form className="stack" onSubmit={e=>{
      e.preventDefault()
      save('reference',{operation:'propose',noteId:note.id,text:e.currentTarget.elements.reference.value,confirm:true},'Shared draft ready for your review.')
    }}>
      <Field label="Write a version suitable for others"><textarea name="reference" maxLength={800} rows={3} required/></Field>
      <label className="te-check"><input type="checkbox" required/> I removed private details and credentials.</label>
      <p>Editing or disabling the original note discards the pending version.</p>
      <div><Submit busy={busy}>Save for review</Submit></div>
    </form>
  </details>
}

function Memory({employee,busy,save,jobs,go,org}) {
  const [edit,setEdit] = useState(null)
  const sources = jobs.filter(j=>j.status==='completed' && !j.archived && !j.fileAccessRevoked)
  return <div className="te-editor stack">
    <div><h2>Memory</h2><p>Notes for {employee.name}’s future work. Active notes go to the configured model with the next request. Leave out passwords and codes.</p></div>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      save('note',{operation:'save',noteId:edit?.id,text:e.currentTarget.elements.text.value,sourceJobId:e.currentTarget.elements.source?.value || null},'Note saved.')
    }}>
      <Field label={edit ? 'Correct this note' : 'New note'}><textarea key={edit?.id || 'new'} name="text" required maxLength={800} rows={3} defaultValue={edit?.text} placeholder="Show labor and materials separately."/></Field>
      {sources.length>0 && <Field label="Source">
        <select name="source" key={edit?.id || 'new'} defaultValue={edit?.source?.jobId || ''}>
          <option value="">Direct owner note</option>
          {sources.map(j=><option key={j.id} value={j.id}>{j.title} · {formatDate(j.updatedAt)}</option>)}
        </select>
        <small>Link completed work for your reference. Only the note text goes to the model.</small>
      </Field>}
      <div className="row"><Submit busy={busy}>{edit ? 'Save correction' : 'Add note'}</Submit>{edit && <button type="button" onClick={()=>setEdit(null)}>Cancel</button>}</div>
    </form>
    {employee.memory.map(note=><article className="te-note" key={note.id}>
      <small>{note.active?'Active':'Disabled'} · v{note.version} · {formatDate(note.at)}</small>
      <p>{note.text}</p>
      <MemorySource {...{note,jobs,go}}/>
      {note.active&&jobs.some(j=>j.status==='running')&&<p>Stop using pauses active work. The model may have already read this note.</p>}
      <div className="row">
        <button disabled={busy} onClick={()=>setEdit(note)}>Edit</button>
        <button disabled={busy} onClick={()=>save('note',{operation:note.active?'disable':'enable',noteId:note.id},'Future notes updated.')}>{note.active?'Stop using':'Use again'}</button>
        {!note.active && <button className="danger" disabled={busy} onClick={()=>save('note',{operation:'delete',noteId:note.id},'Removed from this profile.')}>Delete note</button>}
      </div>
      <SharedNote {...{note,employee,busy,save,go,org}}/>
    </article>)}
  </div>
}

function EmployeeModel({employee,org,go,run,busy}) {
  const [discovery,setDiscovery]=useState(null)
  const [proposed,setProposed]=useState(employee.localModel||'')
  const [pending,setPending]=useState('')
  const [error,setError]=useState('')
  const current=effectiveModel(org,employee)
  const candidate=proposed||org.settings.model
  const different=proposed!==(employee.localModel||'')
  const available=discovery?.models||[]
  const selectedAvailable=available.includes(candidate)&&discovery.hermes&&discovery.ollama
  const schedules=(org.routines||[]).filter(r=>r.employeeId===employee.id&&!r.paused)
  const locked=busy||Boolean(pending)
  const check=async()=>{
    if(locked)return
    setError('')
    setPending('Checking for installed models…')
    try {
      const found=await run('model.discover')
      setDiscovery(found)
      if(!found.models.includes(proposed))setProposed('')
    }catch(e){setDiscovery(null);setError(e.message)}
    finally{setPending('')}
  }
  const submit=async e=>{
    e.preventDefault()
    if(locked||!different||!selectedAvailable)return
    setError('')
    setPending('Checking model before saving…')
    try {
      await run('model.employee',{employeeId:employee.id,version:employee.version,model:proposed||null})
      setDiscovery(null)
    }catch(err){setError(err.message)}
    finally{setPending('')}
  }
  if(!org.settings.verifiedAt||!org.settings.model)return <button onClick={()=>go('connect')}>Verify the company model</button>
  if(!employee.access?.draft||employee.paused||org.paused)return <p>Enable company work and this employee’s draft access and availability before selecting a model.</p>
  return <div className="stack">
    <small>{employee.localModel?'Employee override':'Company default'} · Verified {formatDate(employee.localVerifiedAt||org.settings.verifiedAt)}</small>
    <div className="row">
      <button disabled={locked} onClick={check}>{discovery?'Refresh models':'Compare models'}</button>
      <small>Checks installed text models. May start Ollama on this device.</small>
    </div>
    {pending&&<p role="status">{pending}</p>}
    {error&&<p role="alert" className="notice">{error}</p>}
    {discovery&&(!discovery.hermes||!discovery.ollama||!available.length ?
      <div><p>{discovery.message}</p><button onClick={()=>go('connect')}>Check connection</button></div>:
      <form className="stack" onSubmit={submit}>
        <Field label={'Model for '+employee.name}>
          <select value={proposed} onChange={e=>{setProposed(e.target.value);setError('')}} disabled={locked}>
            <option value="">Company default · {org.settings.model}</option>
            {available.map(name=><option key={name} value={name}>{name} · Employee only</option>)}
          </select>
        </Field>
        <div className="notice">
          <strong>{current} → {candidate}</strong>
          <p>{proposed?'Follows this model even when the company changes its default.':'Follows the company default.'}</p>
          <p>Local Ollama · Text drafting · At least 64K context. No images or model-controlled tools. Access to records and files stays the same.</p>
          <p>Starts with the next assignment or retry for {employee.name}. Existing attempts keep their model. No automatic fallback.</p>
          {schedules.length>0&&<p>{schedules.length} active routines will pause for review.</p>}
          {!available.includes(current)&&<p>Current model missing. Choose an installed model before starting work.</p>}
        </div>
        {!selectedAvailable&&<p>That model is unavailable. Choose another installed model or reconnect the company default.</p>}
        <div className="row">
          {different&&selectedAvailable&&<Submit busy={locked}>Use for next run</Submit>}
          <button type="button" disabled={locked} onClick={()=>{setDiscovery(null);setProposed(employee.localModel||'');setError('')}}>Cancel</button>
        </div>
      </form>)}
  </div>
}

function Usage({employee,org,go,save,busy,jobs,run}) {
  const [usage,setUsage] = useState(null)
  const [loadError,setLoadError] = useState('')
  const [refresh,reload] = useState(0)
  const [confirm,setConfirm] = useState(false)
  const model = effectiveModel(org,employee)
  const blocked = !!employee.modelBlocked
  React.useEffect(()=>setConfirm(false),[model])
  const open = jobs.filter(busyJob).length
  const latest = org.events[0]?.id
  React.useEffect(()=>{
    let cancelled = false
    const now = new Date()
    const nextDay = Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1)
    const timer = setTimeout(()=>reload(n=>n+1),nextDay - now.getTime() + 100)
    setLoadError('')
    run('team.usage',{id:employee.id,version:employee.version}).then(data=>{
      if(!cancelled) setUsage(data)
    }).catch(err=>{if(!cancelled) setLoadError(err.message)})
    return ()=>{cancelled=true;clearTimeout(timer)}
  },[employee.id,employee.version,latest,refresh])
  return <div className="stack te-editor">
    <div className="between">
      <h2>Usage today</h2>
      <button className="ghost" onClick={()=>reload(n=>n+1)}>Refresh</button>
    </div>
    {loadError ? <p role="alert">{loadError}</p> : !usage ? <p role="status">Loading reservations…</p> :
    <>
      <div className="te-counts">
        <div><strong>{usage.reservations.length}</strong>For {employee.name}</div>
        <div><strong>{usage.used} of {usage.limit}</strong>Company attempts</div>
        <div><strong>{usage.remaining}</strong>Remaining today</div>
      </div>
      <p>{usage.day} · Each assignment, retry or resume reserves one attempt when queued. Stopping work does not return it. The limit resets at midnight UTC.</p>
      {usage.unknown>0 && <p className="notice">{usage.unknown} attempts count toward the company total only because employee attribution is missing.</p>}
      {usage.remaining===0 && <p className="notice">Company limit reached. Wait until midnight UTC or change the limit.</p>}
      <button onClick={()=>go('settings','usage')}>Company limits <ArrowRight size={15}/></button>
      {usage.reservations.length>0 ? <section>
        <h3>Attempt reservations</h3>
        {usage.reservations.map(r=><details className="te-reservation" key={r.id}>
          <summary>{r.at.slice(11,16)} UTC · {r.title} · {r.status}</summary>
          <p>{r.kind} · 1 attempt · {r.model || 'Model unknown'}</p>
          <p>Attempt ID · {r.attemptId || 'Unavailable'}</p>
          <button onClick={()=>go('task',r.jobId)}>Open assignment <ArrowRight size={15}/></button>
        </details>)}
      </section> : <p>No attempts reserved for {employee.name} today.</p>}
    </>}
    <section className="stack">
      <div><h3>Local model access</h3>
        <p>{model || 'No model selected'} · {blocked?'Revoked':'Allowed by employee policy'}</p>
        <p>Token use and cost are unknown. The daily limit counts attempts only.</p>
      </div>
      {!employee.archived&&!blocked&&<EmployeeModel key={org.settings.model} {...{employee,org,go,run,busy}}/>}
      {!employee.archived && (blocked && (!model || !org.settings.verifiedAt) ?
        <button onClick={()=>go('connect')}>Verify the company model</button> :
        confirm ? <div className="notice stack">
          <p>{blocked ? employee.name+' may use '+model+(employee.localModel?' as an employee override.':' and future company models.')+' Existing permissions still apply. Stopped work stays stopped.' :
            'Block model requests for '+employee.name+' and pause routines. '+(open ? 'Request a stop for active assignments ('+open+'). ' : '')+'Previous output stays saved. Other employees keep their access.'}</p>
          <div className="row">
            <button className={blocked?'primary':'danger'} disabled={busy} onClick={()=>save('model',{blocked:!blocked,model},blocked?'Model access restored.':'Model access revoked. Check Work for stop confirmation.')}>
              {blocked?'Confirm access':'Confirm revocation'}
            </button>
            <button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
          </div>
        </div> :
        <button onClick={()=>setConfirm(true)}>{blocked?'Restore model access':'Revoke model access'}</button>)}
    </section>
  </div>
}

function Permissions({employee,org,jobs,save,busy,setTab,go}) {
  const [draft,setDraft] = useState(employee.access?.draft ?? false)
  const [ids,setIds] = useState(employee.access?.leadIds ?? (employee.access ? null : []))
  const [max,setMax] = useState(String(employee.access?.maxLeads ?? 0))
  const [review,setReview] = useState(false)
  const permitted = ids?.filter(id=>org.leads.some(l=>!l.archived && l.id===id)) ?? null
  const affected = jobs.filter(j=>busyJob(j) && (!draft || j.leadIds.length>Number(max) || j.leadIds.some(id=>permitted && !permitted.includes(id))))
  const files=(org.files||[]).filter(f=>!f.archived&&f.grants.includes(employee.id))
  return <form className="stack te-editor" onChange={()=>setReview(false)} onSubmit={e=>{
    e.preventDefault()
    if(!review) return setReview(true)
    save('access',{draft,maxLeads:Number(max),leadIds:permitted},'Permissions updated.')
  }}>
    <div><h2>Permissions</h2><p>Allow only what {employee.name} needs. Reporting lines never grant access.</p></div>
    <label className="te-check"><input type="checkbox" checked={draft} onChange={e=>setDraft(e.target.checked)}/> Allow internal assignments and drafts</label>
    {draft && <>
      <Field label="Lead records">
        <select value={ids === null ? 'assigned' : 'selected'} onChange={e=>setIds(e.target.value==='assigned'?null:[])}>
          <option value="assigned">Any lead you assign</option>
          <option value="selected">Only selected leads</option>
        </select>
      </Field>
      {ids && <fieldset className="te-permitted">
        <legend>{permitted.length} allowed</legend>
        {org.leads.filter(l=>!l.archived).map(lead=><label key={lead.id} className="te-check">
          <input type="checkbox" checked={ids.includes(lead.id)} onChange={e=>setIds(e.target.checked ? [...ids,lead.id] : ids.filter(id=>id!==lead.id))}/>{lead.company}
        </label>)}
        {!org.leads.length && <p>No leads yet. Access stays closed.</p>}
      </fieldset>}
      <Field label="Maximum leads per assignment"><input required type="number" min="0" max="25" value={max} onChange={e=>setMax(e.target.value)}/></Field>
      <p className="muted">A limit of 0 blocks lead records. Typed text and attached files still reach the model.</p>
    </>}
    <div className="te-scope"><ShieldCheck size={18}/><div>Always blocked<p>Sending messages, purchasing, making payments and changing these permissions.</p></div></div>
    {review && <section className="notice" role="status"><strong>{draft ? 'Internal work allowed' : 'New work blocked'}</strong>
      {draft && <p>{permitted===null ? 'Any assigned lead' : permitted.length+' eligible leads'} · Maximum {max} per assignment.</p>}
      <p>{affected.length} active assignments affected. Stopping a worker cannot recall data it already received.</p>
    </section>}
    <div className="row"><Submit busy={busy}>{review ? 'Apply permissions' : 'Review changes'}</Submit>{review && <button type="button" onClick={()=>setReview(false)}>Cancel</button>}</div>
    {!org.sample&&<section>
      <details>
        <summary>Revoke access immediately</summary>
        <p>Revoke the selected permission, pause routines and stop affected runs. Check Work for confirmation. This does not undo completed work.</p>
        <div className="row">
          {employee.access?.draft&&<button type="button" disabled={busy} className="danger" onClick={()=>save('revoke',{scope:'work'},'Assignments blocked. Check Work for stop confirmation.')}>Revoke all internal work</button>}
          {employee.access?.maxLeads>0&&<button type="button" disabled={busy} onClick={()=>save('revoke',{scope:'leads'},'Lead access removed. Check Work for stop confirmation.')}>Revoke lead records</button>}
          {!employee.access?.draft&&!employee.access?.maxLeads&&<small>Already revoked.</small>}
        </div>
      </details>
      <h3>Other access</h3>
      <p>Check the model or revoke a file separately. This form only changes internal assignments and lead access.</p>
      <div className="row">
        <button type="button" onClick={()=>setTab('Usage')}>Budget and model</button>
        {files.map(f=><button type="button" key={f.id} onClick={()=>go('files',f.id)}>{f.name} · v{f.version}</button>)}
      </div>
    </section>}
  </form>
}

function Responsibilities({employee,org,jobs,busy,save,go,setTab}) {
  const reports=org.employees.filter(e=>!e.archived&&e.managerId===employee.id)
  const unfinished=jobs.filter(j=>!j.archived&&j.status!=='completed')
  const schedules=org.routines?.filter(r=>r.employeeId===employee.id)||[]
  const files=(org.files||[]).filter(f=>!f.archived&&f.grants.includes(employee.id))
  const drafts=(org.quotes||[]).filter(q=>!q.approved&&jobs.some(j=>j.id===q.jobId)&&!org.decisions?.[q.id]?.declined)
  return <details className="te-responsibilities">
    <summary>Review responsibilities</summary>
    <h3>Unfinished work · {unfinished.length}</h3>
    <p>Stop an active assignment and wait for confirmation before handing it off.</p>
    {unfinished.map(work=><div className="te-note" key={work.id}>
      <button onClick={()=>go('task',work.id)}>{work.title} · {work.status}</button>
      <Handoff {...{employee,org,work,busy,save,go}}/>
    </div>)}
    <h3>Drafts for owner review · {drafts.length}</h3>
    <div className="row">{drafts.map(q=><button key={q.id} onClick={()=>go('quote',q.id)}>{q.id} · {q.company}</button>)}</div>
    <h3>Files · {files.length}</h3>
    <div className="row">{files.map(f=><button key={f.id} onClick={()=>go('files',f.id)}>{f.name} · v{f.version}</button>)}</div>
    <h3>Direct reports · {reports.length}</h3>
    <div className="row">{reports.map(e=><button key={e.id} onClick={()=>go('employee',e.id)}>{e.name}</button>)}</div>
    {schedules.length>0 && !employee.archived && <button onClick={()=>setTab('Routines')}>Routines · {schedules.length}</button>}
  </details>
}

function Availability({employee:e,org,jobs,busy,save,go,setTab}) {
  const [confirm,setConfirm] = useState(false)
  const reports = org.employees.filter(x => !x.archived && x.managerId===e.id)
  const open = jobs.filter(busyJob)
  const change = (operation,message) => save('availability',{operation},message)
  return <div className="te-editor stack">
    <div><h2>{status(e,org)}</h2>
      {e.awayUntil && <p>Away until {formatDate(e.awayUntil)}. Reactivate when ready.</p>}
      <p>{open.length} active assignments · {reports.length} direct reports</p>
    </div>
    <Responsibilities {...{employee:e,org,jobs,busy,save,go,setTab}}/>
    {org.computers?.[e.id]?.siteAutonomy===true&&<p className="notice">Pausing or setting time away turns off automatic website steps. After reactivating {e.name}, use Change website access on the Linux desktop to allow them again.</p>}
    {e.paused || e.archived ?
      <div>{e.archived && <p>Reactivation restores the profile. Review permissions to enable new work.</p>}
        <button className="primary" disabled={busy} onClick={()=>change('resume','Employee reactivated. Schedules remain paused.')}>Reactivate</button>
      </div>
      : <>
        <div><button disabled={busy} onClick={()=>change('pause','New work blocked. Check Work for stop confirmation.')}><CirclePause size={16}/> Pause employee</button></div>
        <form className="stack" onSubmit={ev=>{
          ev.preventDefault()
          const until = new Date(ev.currentTarget.elements.until.value).toISOString()
          save('availability',{operation:'away',until},'Time away recorded. Reactivate when ready.')
        }}>
          <Field label="Away until · local time"><input name="until" type="datetime-local" required min={forInput(new Date())}/></Field>
          <p>Pausing or going away blocks new assignments, pauses routines and requests a stop for active work. No one takes over automatically.</p>
          <div><Submit busy={busy}>Set time away</Submit></div>
        </form>
      </>}
    {!e.archived && <section>
      <h3>Archive employee</h3><p>Revokes draft and file access, pauses routines and discards pending shared notes. You keep work history, files and memory. Reviews remain yours.</p>
      {org.computers?.[e.id]?.held?<p className="notice">Return private control before archiving.</p>:
      reports.length || open.length ? <p className="notice">First {reports.length ? 'move direct reports to another manager' : 'stop active assignments'}.</p> :
      confirm ? <div className="row"><button className="danger" disabled={busy} onClick={()=>change('archive','Archived. Work history retained.')}>Confirm archive</button><button onClick={()=>setConfirm(false)}>Cancel</button></div>
      : <button onClick={()=>setConfirm(true)}>Archive employee</button>}
    </section>}
  </div>
}

function ScheduleForm({selected,save,busy,close,ready}) {
  const [repeat,setRepeat] = useState(selected?.repeat || 'daily')
  const [preview,setPreview] = useState(null)
  const [error,setError] = useState('')
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const submit = async event => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    const inactive=event.nativeEvent.submitter?.name==='inactive'
    const when = new Date(data.start)
    if (Number.isNaN(+when) || data.start !== forInput(when)) return setError('That local time does not exist. Choose another.')
    const payload = {
      routineId:selected?.id,routineVersion:selected?.version,
      operation:inactive?'inactive':preview?'activate':'preview',title:data.title,instruction:data.instruction,
      startAt:when.toISOString(),repeat,minutes:Number(data.minutes),trigger:data.trigger,zone,end:data.end || null,
      preview:preview?.rule,consent:data.consent==='on'
    }
    const result = await save('routine',payload,inactive?'Saved inactive. No work scheduled.':preview?'Routine activated.':'')
    if (result) {
      if (preview||inactive) close()
      else setPreview(result)
    }
  }
  const first = selected?.dates?.[0]||selected?.startAt
  const start = first && new Date(first)>new Date() ? new Date(first) : new Date(Date.now()+3600000)
  return <form className="te-editor stack" onSubmit={submit} onChange={e=>{
    if(e.target.name !== 'consent') {setPreview(null);setError('')}
  }}>
    <Field label="Routine name"><input autoFocus name="title" required maxLength={80} defaultValue={selected?.title} placeholder="Morning checklist"/></Field>
    <Field label="Assignment"><textarea rows={4} name="instruction" required maxLength={2000} defaultValue={selected?.instruction} placeholder="Draft a short checklist for reviewing new estimates."/></Field>
    <div className="te-fields">
      <Field label={'Start · '+zone}><input type="datetime-local" required name="start" defaultValue={forInput(start)}/></Field>
      <Field label="Repeat"><select value={repeat} onChange={e=>setRepeat(e.target.value)}>
        <option value="once">Once</option>
        <option value="daily">Daily</option>
        <option value="weekly">Weekly on this day</option>
        <option value="interval">Custom interval</option>
        <option value="event">On a business event</option>
      </select></Field>
      {repeat==='event' && <Field label="Event"><select name="trigger" defaultValue={selected?.trigger || 'import.committed'}>
        <option value="import.committed">Lead import saved</option>
        <option value="quote.approved">Draft approved</option>
      </select></Field>}
      {repeat==='interval' && <Field label="Minutes between starts"><input type="number" name="minutes" min={15} max={43200} required defaultValue={selected?.minutes || 60}/></Field>}
      {repeat!=='once' && <Field label="Last day · optional"><input type="date" name="end" defaultValue={selected?.end || ''}/></Field>}
    </div>
    {error && <p role="alert">{error}</p>}
    {preview && <div className="notice">
      {repeat==='event' ? <p>Matching changes within one check trigger a single assignment. No customer data is attached.</p> : <strong>Upcoming starts</strong>}
      <ol>{preview.dates.map(d=><li key={d}>{formatDate(d)}</li>)}</ol>
      <label className="te-check"><input type="checkbox" name="consent" required/> Allow these internal model runs on {preview.rule.model}. Cost is unknown.</label>
    </div>}
    {selected?.id&&!selected.paused&&<small>Saving inactive pauses future work. The current assignment is unchanged.</small>}
    <div className="row">
      {ready&&<Submit busy={busy}>{preview?'Activate routine':'Preview dates'}</Submit>}
      <button disabled={busy} type="submit" name="inactive" formNoValidate={!!preview}>Save inactive</button>
      <button type="button" onClick={close}>Cancel</button>
    </div>
  </form>
}

function Routines({employee,org,save,busy,go}) {
  const [edit,setEdit] = useState(null)
  const routines = (org.routines||[]).filter(r=>r.employeeId===employee.id)
  const ready = !org.paused && !employee.paused && !employee.modelBlocked && employee.access?.draft && org.settings?.verifiedAt
  return <div className="stack">
    <div className="between"><h2>Routines</h2>
      {!edit && !org.sample && <button onClick={()=>setEdit({})}><Plus size={16}/> Schedule a routine</button>}
    </div>
    {org.sample ? <p>This offline example never runs scheduled work.</p> :
    <><p>Text assignments only. Keep this company open and the computer awake. Starts missed by more than two minutes and overlapping runs are skipped.</p>
      {!ready && (!org.settings?.verifiedAt ? <div><button onClick={()=>go('connect')}>Connect a model</button> <small>You can still save an inactive routine.</small></div> : <div className="notice">Enable company work, employee draft permission and model access before activating a schedule.</div>)}
      {edit && <ScheduleForm selected={edit} save={save} busy={busy} ready={ready} close={()=>setEdit(null)}/>}
      {!edit && !routines.length && <p className="muted">No routines scheduled.</p>}
      {!edit && routines.map(r=><div className="te-note stack" key={r.id}>
        <div><strong>{r.title}</strong><p>{r.draft?'Saved inactive':r.paused ? (!r.dates.length && r.repeat!=='event' ? 'Ended' : 'Paused') : r.repeat==='event' ? (r.trigger==='quote.approved'?'After draft approval':'After lead import') : 'Next · '+formatDate(r.dates[0])} · {r.repeat} · {r.zone}</p>
          {r.receipt && <p>{r.receipt}</p>}
        </div>
        {r.missed&&<div className="notice">
          <p>Missed {formatDate(r.missed.slot)}. Close this occurrence without running it.</p>
          <button disabled={busy} onClick={()=>save('routine',{operation:'resolve',routineId:r.id,routineVersion:r.version,slot:r.missed.slot},'Missed occurrence closed. No work started.')}>Resolve missed run</button>
        </div>}
        <div className="row">
          {ready && !r.draft && r.employeeVersion===employee.version && r.model===effectiveModel(org,employee) && <button disabled={busy} onClick={async()=>{
            const result = await save('routine',{operation:'once',routineId:r.id,routineVersion:r.version},'Queued once. Schedule unchanged.')
            if(result) go('task',result.id)
          }}>Run once</button>}
          {r.lastJobId && <button onClick={()=>go('task',r.lastJobId)}>Last assignment</button>}
          <button onClick={()=>setEdit(r)}>{r.paused&&!r.draft?'Review and resume':'Edit schedule'}</button>
          {!r.paused && <button disabled={busy} onClick={()=>save('routine',{operation:'pause',routineId:r.id,routineVersion:r.version},'Schedule paused. Current work is unchanged.')}>Pause schedule</button>}
        </div>
        <details><summary>History</summary>
          <p>Recent occurrences · Up to 50</p>
          {!!r.history?.length&&r.history.map((h,i)=>{
            const work=org.jobs.find(j=>j.id===h.jobId)
            return <div className="te-log" key={i}>
              <div><small>{formatDate(h.slot)} · v{h.version}</small><p>{h.message}{work?' · '+work.status:''}</p></div>
              {work&&<button disabled={busy} onClick={async()=>{
                if(work.status!=='completed'||await save('report',{routineId:r.id,jobId:work.id},''))go('task',work.id)
              }}>{work.status==='completed'?'Open report':'Open work'}</button>}
            </div>
          })}
          {!r.history?.length && <p>No occurrence details recorded.</p>}
          <h3>Schedule changes</h3>
          {org.events.filter(e=>e.objectId===r.id&&e.type!=='team.routine.trigger').map(e=><p key={e.id}>{formatDate(e.at)} · {e.message}</p>)}
        </details>
      </div>)}
    </>}
  </div>
}

function Profile({org,employee,execute,go,busy,run,route}) {
  const [tab,setTab] = useState(route?.panel||'Work')
  const jobs = org.jobs.filter(j=>j.employeeId===employee.id).sort(latestFirst)
  const save = (cmd,values,message) => execute(cmd,{...values,id:employee.id,version:employee.version},message)
  const localUsage = org.sample ? {} : {Usage}
  const conversation = org.sample ? {} : {Conversation}
  const panels = employee.archived ? {Work,...localUsage,Availability} : {Work,...conversation,Role,Memory,Permissions,...localUsage,Routines,Availability}
  const Panel = panels[tab] || Work
  const computer=org.computers?.[employee.id]
  const canAssign = !org.sample && !org.paused && !employee.paused && !employee.archived && !employee.modelBlocked && employee.access?.draft && !computer?.archived
  const affected = (org.routines||[]).filter(r=>r.employeeId===employee.id && !r.paused)
  return <div className="stack">
    <div><button className="ghost" onClick={()=>go('team')}><ArrowLeft size={16}/> Team</button></div>
    <header className="between">
      <div className="row">
        <Pixel name={employee.name}/>
        <div><h1>{employee.name}</h1><p className="muted">{employee.role}{employee.department?' · '+employee.department:''} · {status(employee,org)}</p></div>
      </div>
      {!org.sample&&!employee.archived&&<div className="row">
        <button onClick={()=>go('computer',employee.id)}><Monitor size={16}/> Computer</button>
        {canAssign && <button className="primary" onClick={()=>go('assign',employee.id)}>Assign work <ArrowRight size={15}/></button>}
      </div>}
    </header>
    {computer?.held&&<p className="notice">Private control is active. New work waits until you return control in Computer.</p>}
    {computer?.archived&&<p className="notice">Restore this employee’s computer before assigning work.</p>}
    <nav className="te-tabs" aria-label="Employee details">{Object.keys(panels).map(name=>
      <button key={name} aria-current={Panel===panels[name]?'page':undefined} onClick={()=>setTab(name)}>{name}</button>)}</nav>
    {affected.length>0 && ![Work,Conversation,Routines,Usage].includes(Panel) && <div className="notice">Changing this profile pauses {affected.length} active routines for review.</div>}
    <Panel key={employee.version} {...{go,save,busy,org,employee,jobs,run,setTab,canAssign}}/>
  </div>
}

function TeamView(props) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const {run,org,route,notify,go} = props
  const execute = async (command,data,message) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await run('team.'+command,data)
      if(message) notify(message)
      return result
    } catch(err) {
      setError(err.message)
      return null
    } finally {setBusy(false)}
  }
  const employee = org.employees.find(e=>e.id===route.id)
  const shared = {...props,execute,busy}
  return <div className="page te-page">
    {error && <div className="notice between" role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}
    {route.view!=='employee' ? <Directory {...shared}/> :
      employee ? <Profile {...shared} employee={employee}/> :
      <div className="stack"><h1>Employee unavailable</h1><button onClick={()=>go('team')}>Return to Team</button></div>}
  </div>
}

export function Team(props) {
  if (!props.org) return null
  return <TeamView key={props.org.id+props.route.view+props.route.id} {...props}/>
}
