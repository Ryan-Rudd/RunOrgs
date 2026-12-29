import React,{useState,useRef,useEffect} from 'react'
import {AtSign,X} from 'lucide-react'

// A mention changes only the suggested recipient on the next review screen.
export function Instruction({org,run,mode,value,update,next,children,inputs,save,onPending}){
  const input=useRef(null)
  const [match,setMatch]=useState(null),[index,setIndex]=useState(0)
  const active=mode!=='Note'
  const people=org.employees.filter(e=>!e.archived)
  const recipient=people.find(e=>e.id===org.drafts.recipient)
  const leads=mode==='Assign'&&!inputs.documents.length?org.leads.filter(l=>!l.archived&&!inputs.leadIds.includes(l.id)):[]
  const suggestions=match&&active?[...people,...leads].filter(e=>(e.company||e.name+' '+e.role).toLocaleLowerCase().includes(match.term)).slice(0,9):[]
  function edit(e){
    const {value,selectionStart}=e.target
    update(value)
    const token=active&&value.slice(0,selectionStart).match(/(?:^|\s)@([^@\s]*)$/u)
    setIndex(0)
    setMatch(token?{start:selectionStart-token[1].length-1,end:selectionStart,term:token[1].toLocaleLowerCase()}:null)
  }
  function pick(person){
    if(person?.company)save({leadIds:[...inputs.leadIds,person.id]}).catch(()=>{})
    else save({employeeId:person?.id??null,documents:person?.id===recipient?.id?inputs.documents:[]}).catch(()=>{})
    if(person&&match)update((value.slice(0,match.start)+value.slice(match.end)).trimStart())
    setMatch(null)
    input.current.focus()
  }
  function key(e){
    if(e.nativeEvent.isComposing)return
    if(e.key==='Escape'&&match){e.preventDefault();setMatch(null);return}
    if(suggestions.length&&['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      setIndex((index+(e.key==='ArrowDown'?1:-1)+suggestions.length)%suggestions.length)
    }else if(e.key==='Enter'&&!e.shiftKey){
      e.preventDefault()
      if(suggestions[index])pick(suggestions[index])
      else next()
    }else if(['ArrowLeft','ArrowRight','Home','End','Tab'].includes(e.key))setMatch(null)
  }
  const render=(add,area)=><div className="compose">
    {active&&<LeadChips org={org} ids={inputs.leadIds} remove={id=>save({leadIds:inputs.leadIds.filter(x=>x!==id)}).catch(()=>{})}/>}
    {area}
    {active&&org.drafts.recipient&&<button className="recipient" onClick={()=>pick(null)} aria-label={'Remove target '+(recipient?.name||'unavailable employee')}>
      {recipient?recipient.name+' · '+recipient.role:'Unavailable employee'}<X size={14}/></button>}
    <textarea ref={input} aria-label="Instruction" maxLength={8000} rows={3} placeholder={mode==='Note'?'Write a private note…':mode==='Ask'?'Ask your employee a question…':'What would you like your team to do?'}
      value={value} onChange={edit} onKeyDown={key} onClick={()=>setMatch(null)} onBlur={()=>setMatch(null)}
      aria-autocomplete="list" aria-controls={suggestions.length?'mentions':undefined}
      aria-activedescendant={suggestions[index]?'suggestion-'+index:undefined}/>
    {!!suggestions.length&&<div id="mentions" role="listbox" aria-label="Choose an employee">
      {suggestions.map((e,i)=><button id={'suggestion-'+i} key={e.id} tabIndex={-1} role="option" aria-selected={i===index}
        onMouseDown={event=>event.preventDefault()} onClick={()=>pick(e)}>
        {e.company||e.name}<small>{e.company?'Lead · '+(e.externalId||e.email||e.id):e.role}</small>
      </button>)}
    </div>}
    {children(active&&<><button className="ghost" aria-label="Mention an employee" title="Mention an employee" onClick={()=>{
      input.current.focus()
      setMatch({start:value.length,end:value.length,term:''})
      setIndex(0)
    }}><AtSign size={16}/></button>{add}</>)}
  </div>
  return active&&!inputs.leadIds.length?<ComposerFiles org={org} run={run} employee={recipient?.id||people[0]?.id} documents={inputs.documents} onPending={onPending}
    attach={documents=>save({documents,employeeId:recipient?.id||people[0]?.id})}>{render}</ComposerFiles>:render()
}

// References remain local to the draft. Access is granted only by a separate,
// explicitly labelled command bound to the displayed employee and revision.
export function ComposerFiles({org,run,employee,documents,attach,children,onPending}){
  const [stage,setStage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const generation=useRef(0)
  useEffect(()=>{
    onPending?.(!!stage||busy)
    return ()=>onPending?.(false)
  },[stage,busy,onPending])
  const person=org.employees.find(e=>e.id===employee&&!e.archived)
  const files=(org.files||[]).filter(f=>!f.archived)
  const current=stage?.id?files.find(f=>f.id===stage.id&&f.version===stage.version):null
  const granted=current?.grants.includes(employee)
  function cancel(){generation.current++;setStage(null);setBusy(false);setError('')}
  async function load(list){
    const token=++generation.current
    setError('');setStage(null);setBusy(true)
    try{
      if(list&&(list.length!==1||!/[.](txt|md|csv)$/i.test(list[0].name)||list[0].size>65536))throw Error('Drop one TXT, MD or CSV up to 64 KiB.')
      const file=list?{name:list[0].name,text:new TextDecoder('utf-8',{fatal:true}).decode(await list[0].arrayBuffer())}:await run('file.pickText')
      if(token===generation.current)setStage(file)
    }catch(e){if(token===generation.current)setError(e instanceof TypeError?'Use plain UTF-8 text.':e.message)}
    finally{if(token===generation.current)setBusy(false)}
  }
  async function confirm(){
    if(busy)return
    setBusy(true);setError('')
    try{
      if(!stage.id){
        const ref=await run('files.add',{name:stage.name,text:stage.text})
        setStage({...stage,...ref})
      }else{
        const ref={id:stage.id,version:stage.version}
        if(!granted)await run('files.grant',{...ref,employeeId:employee})
        await attach([...documents,ref])
        cancel()
      }
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const add=<button className="ghost" type="button" onClick={()=>load()} disabled={busy||!!stage||documents.length>=5}>Attach file…</button>
  const area=<>
    {documents.length>0&&<div className="row">{documents.map(d=>{
      const f=files.find(f=>f.id===d.id),valid=f?.version===d.version&&f.grants.includes(employee)
      return <button type="button" style={{maxWidth:'100%',overflowWrap:'anywhere',whiteSpace:'normal'}} key={d.id} className="recipient" aria-label={'Remove file '+(f?.name||'unavailable')} onClick={()=>attach(documents.filter(x=>x.id!==d.id)).catch(()=>{})}>
        {f?.name||'Missing file'} · v{d.version}{!valid?' · Remove to continue':''}<X size={14}/></button>
    })}</div>}
    {error&&<p role="alert" className="notice">{error}</p>}
    {busy&&!stage&&<div role="status">Reading locally… <button onClick={cancel}>Cancel upload</button></div>}
    {stage&&<section className="card stack" aria-label="Review file">
      <strong>{stage.name} · {new TextEncoder().encode(stage.text).length} bytes{stage.id?' · v'+stage.version:''}</strong>
      <div tabIndex={0} style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:160,overflow:'auto'}}>{stage.text}</div>
      <small>{!stage.id?'Review before saving privately in Files. Remove any credentials.':!current?'This version changed. Choose the latest file.':!person?'Choose an employee before attaching.':granted?person.name+' can already read this version.':'Only '+person.name+' will gain read access to this revision. Removing the attachment does not revoke access. Revoke it in Files.'}</small>
      <div className="row"><button disabled={busy||!!stage.id&&(!current||!person||documents.length>=5)} onClick={confirm}>{!stage.id?'Save privately':granted?'Attach this version':'Grant '+(person?.name||'employee')+' read access and attach'}</button>
        <button disabled={busy} onClick={cancel}>{stage.id?'Close':'Cancel upload'}</button></div>
    </section>}
  </>
  return <div onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}} onDrop={e=>{
    if(!e.dataTransfer.types.includes('Files'))return
    e.preventDefault()
    if(!busy&&!stage&&documents.length<5)load(e.dataTransfer.files)
  }}>
    {children?children(add,area):<>
      {area}
      <details><summary>Reference files</summary><div className="choices">{files.map(f=>
        f.grants.includes(employee)?<label key={f.id}><input type="checkbox" disabled={busy||!!stage||documents.length>=5&&!documents.some(d=>d.id===f.id)} onChange={e=>attach(e.target.checked?[...documents,{id:f.id,version:f.version}]:documents.filter(d=>d.id!==f.id)).catch(()=>{})} checked={documents.some(d=>d.id===f.id&&d.version===f.version)}/>{f.name} · v{f.version}</label>:
        <button key={f.id} className="text-link" disabled={busy||!!stage||documents.length>=5} onClick={()=>{setError('');setStage(f)}}>Review access · {f.name}</button>)}</div>
        <small>Up to five short files. Selected excerpts go to the local model. Manage permissions in Files.</small>
      </details>
      <div className="row">{add}<small>Or drop TXT, MD or CSV here.</small></div>
    </>}
  </div>
}

export function LeadChips({org,ids,remove}){
  return ids.length>0&&<div className="row">{ids.map(id=>{
    const lead=org.leads.find(l=>l.id===id&&!l.archived)
    const title=lead?.company||'Unavailable lead'
    return <button key={id} type="button" className="recipient" aria-label={'Remove target '+title} onClick={()=>remove(id)}>{title}<X size={14}/></button>
  })}</div>
}
