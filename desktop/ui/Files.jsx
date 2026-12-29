import React, { useState } from 'react'
import { Archive, ArrowLeft, Check, ChevronRight, FileText, FileUp, History, LockKeyhole, Pencil, Search, UserPlus } from 'lucide-react'
import './Files.css'
import {retentionInfo} from '../service/files.mjs'

const date = stamp => new Date(stamp).toLocaleString(undefined, { dateStyle:'medium', timeStyle:'short' })
const size = text => new TextEncoder().encode(text).length
const limit = 64 * 1024

function Editor({initial, revision, busy, onSave, cancel,days}) {
  const [name,setName] = useState(initial.name)
  const [text,setText] = useState(initial.text)
  const bytes = size(text)
  const [discard,setDiscard] = useState(false)
  const [reason,setReason]=useState('')
  const [reviewed,setReviewed]=useState(false)
  const dirty = text !== initial.text || name !== initial.name
  return <form className="stack" onSubmit={event=>{
    event.preventDefault()
    onSave({name,text,...(initial.correction?{reason,reviewed}:{})})
  }}>
    <header>
      <h1>{initial.correction?'Correct '+name:revision ? 'Revise '+name : 'Add a private file'}</h1>
      <p className="muted">Stored in this company on this device. Keep credentials and personal codes out of files.</p>
      {!revision && days>0 && <small>Removal is blocked for {days} {days===1?'day':'days'} after saving. No automatic deletion.</small>}
    </header>
    {!revision && <label className="field">File name
      <input autoFocus required maxLength={120} placeholder="Pricing guide.md" value={name} onChange={e=>setName(e.target.value)}/>
      <small>Use a .txt, .md or .csv extension.</small>
    </label>}
    <label className="field">File text
      <textarea autoFocus={!!revision} required rows={12} spellCheck={false} value={text} onChange={e=>{setText(e.target.value);setReviewed(false)}} placeholder="Enter the source text for future assignments."/>
    </label>
    <div className="between">
      <small className={bytes>limit?'danger':''}>{bytes.toLocaleString()} of 65,536 bytes</small>
      <small>{text.length.toLocaleString()} characters</small>
    </div>
    {bytes>limit && <p role="alert" className="danger">Shorten the file to 64 KiB before saving.</p>}
    {revision && <div className="notice">Saving v{revision+1} ends access to v{revision}. Affected work will stop. You can share the new version after review.</div>}
    {initial.correction&&<>
      <label className="field">Reason for correction<input required maxLength={400} value={reason} onChange={e=>{setReason(e.target.value);setReviewed(false)}}/></label>
      <details><summary>Original v{revision}</summary><pre className="fl-preview">{initial.text}</pre></details>
      <label className="fl-check"><input type="checkbox" required checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I checked this correction. Earlier answers will be flagged without changing their text.</label>
    </>}
    {discard ? <div className="notice stack"><strong>Discard these unsaved changes?</strong>
      <div className="row"><button type="button" onClick={()=>setDiscard(false)}>Keep editing</button><button type="button" className="danger" onClick={cancel}>Discard</button></div>
    </div> :
      <div className="row">
        <button className="primary" disabled={busy || bytes>limit}>{initial.correction?'Publish correction':revision?'Save new version':'Save privately'}</button>
        <button type="button" disabled={busy} onClick={()=>dirty ? setDiscard(true) : cancel()}>Cancel</button>
        <small>Save before leaving this page.</small>
      </div>}
  </form>
}

function Library({org,go,busy,pick,write,execute}) {
  const [search,setSearch] = useState('')
  const [results,setResults]=useState(null)
  const [archived,setArchived] = useState(false)
  const files = org.files || []
  const query = search.trim().toLowerCase()
  const matches = files.filter(f => (f.archived===archived||archived&&f.history.some(v=>v.archived)) && (!query || f.name.toLowerCase().includes(query) || f.text.toLowerCase().includes(query)))
  const find=async(start=0)=>setResults(await execute('files.search',{query,archived,start}))
  return <div className="stack">
    <header className="between">
      <div><h1>Files</h1><p className="muted">Reference material for {org.name}</p></div>
      <div className="row">
        <button disabled={busy} onClick={write}><Pencil size={15}/> Write a note</button>
        <button disabled={busy} className="primary" onClick={pick}><FileUp size={16}/> Add file…</button>
      </div>
    </header>
    {files.length>0 && <>
      <form className="fl-filters" onSubmit={e=>{e.preventDefault();if(query)find()}}>
        <label>
          <Search aria-hidden="true" size={16}/>
          <input type="search" placeholder="Find a file or phrase" aria-label="Search names and current text" maxLength={200} value={search} disabled={busy} onChange={e=>{setSearch(e.target.value);setResults(null)}}/>
        </label>
        {query&&<button disabled={busy}>Search all versions</button>}
        <div className="filters">
          <button type="button" disabled={busy} aria-pressed={!archived} onClick={()=>{setArchived(false);setResults(null)}}>Active</button>
          <button type="button" disabled={busy} aria-pressed={archived} onClick={()=>{setArchived(true);setResults(null)}}>Archived</button>
        </div>
      </form>
      {results?<div>
        <div className="between"><small>{results.total} matching versions · {archived?'Archived':'Active'}</small>
          <button onClick={()=>setResults(null)}>Current files</button></div>
        {results.hits.map(h=><button className="ledger-line" key={h.id+':'+h.version} onClick={()=>go('files',h.id,{sourceVersion:h.version,line:h.line})}>
          <FileText size={18}/><span className="leading">{h.name} · v{h.version}{h.line?' · Line '+h.line:''}
            <small className="fl-snippet">{h.snippet}</small></span><span className="flag">{h.archived?'Archived':h.current?'Current':'Earlier'}</span>
        </button>)}
        <div className="row">
          {results.start>0&&<button disabled={busy} onClick={()=>find(results.start-40)}>Previous</button>}
          {results.start+40<results.total&&<button disabled={busy} onClick={()=>find(results.start+40)}>Next</button>}
        </div>
      </div>:<div>
        {matches.map(f=>{
          const position = query && f.text.toLowerCase().indexOf(query)
          const snippet = query && position>=0 ? f.text.slice(Math.max(0,position-32),position+query.length+48) : null
          const old=archived&&!f.archived?f.history.find(v=>v.archived):null
          return <button key={f.id} className="ledger-line" onClick={()=>go('files',f.id,{sourceVersion:old?.version})}>
            <FileText size={18}/>
            <span className="leading">{f.name}
              <small>v{old?.version||f.version} · {date(old?.at||f.updatedAt)}</small>
              {snippet && <small className="fl-snippet">{snippet}</small>}
            </span>
            <span className="flag">{archived ? 'Archived' : f.grants.length ? 'Shared with '+f.grants.length : 'Private'}</span>
            <ChevronRight size={16}/>
          </button>
        })}
        {!matches.length && <p className="empty">{query ? 'No matches. Try a shorter phrase.' : archived?'No archived files.':'No active files.'}</p>}
      </div>}
    </>}
    {!files.length && <div className="fl-empty">
      <LockKeyhole size={23}/>
      <div><h2>Private until you share</h2>
        <p>Add a rate sheet, operating guide or project brief. Choose who may use it, then attach the exact version to an assignment.</p></div>
    </div>}
    <small>UTF-8 text, Markdown or CSV · 64 KiB per file. CSV stays readable as text. To create customer records, use Import leads.</small>
  </div>
}

function RoleAccess({file,org,save,busy}) {
  const [role,setRole]=useState('')
  const [preview,setPreview]=useState(null)
  const [revoke,setRevoke]=useState(null)
  const active=(file.roleReaders||[]).filter(r=>file.grants.includes(r.id))
  const roles=[...new Set(org.employees.filter(e=>!e.archived).map(e=>e.role))]
  return <details>
    <summary>Share with role · {active.length} role grants</summary>
    <div className="stack">
      <p>Only the people you confirm may use v{file.version}. New hires get no access. Leaving the role ends access. Individual grants stay separate.</p>
      {[...new Set(active.map(r=>r.role))].map(name=>{
        const ids=active.filter(r=>r.role===name).map(r=>r.id)
        return <div key={name} className="fl-reader">
          <strong>{name}</strong>
          <p>{ids.map(id=>org.employees.find(e=>e.id===id)?.name||'Former employee').join(', ')}</p>
          {revoke?.role===name?<div className="notice stack">
            <p>End access and stop affected work for {revoke.ids.length} employees?</p>
            <div className="row">
              <button className="danger" disabled={busy} onClick={async()=>{
                if(await save('revokeRole',revoke,'Role grants removed.')){setRevoke(null);setPreview(null)}
              }}>Confirm revocation</button>
              <button disabled={busy} onClick={()=>setRevoke(null)}>Cancel</button>
            </div>
          </div>:<button disabled={busy} onClick={()=>setRevoke({role:name,ids})}>Revoke role</button>}
        </div>
      })}
      <form className="stack" onSubmit={async e=>{
        e.preventDefault()
        if(!preview)return setPreview(await save('previewRole',{role}))
        await save('grantRole',preview,'Read access granted to the reviewed employees.')
        setPreview(null)
      }}>
        <label className="field">Employee role<select value={role} required disabled={busy} onChange={e=>{setRole(e.target.value);setPreview(null)}}>
          <option value="">Choose a role</option>{roles.map(r=><option key={r}>{r}</option>)}
        </select></label>
        {preview&&<div className="notice">
          <strong>{preview.readers.length?'New readers · '+preview.readers.length:'No additional eligible employees'}</strong>
          <p>{preview.readers.map(r=>r.name).join(', ')}</p>
          <small>Already authorized and unavailable employees are excluded.</small>
        </div>}
        <div className="row">
          {(!preview||preview.readers.length>0)&&<button disabled={busy}>{preview?'Confirm role access':'Preview members'}</button>}
          {preview&&<button type="button" onClick={()=>setPreview(null)}>Cancel</button>}
        </div>
      </form>
    </div>
  </details>
}

function Access({file,org,save,busy}) {
  const [target,setTarget] = useState('')
  const [revoking,setRevoking] = useState(null)
  const eligible = org.employees.filter(e => !e.archived && !e.paused && !e.awayUntil && e.access?.draft && !file.grants.includes(e.id))
  const selected = eligible.find(e=>e.id===target)
  const readers = file.grants.map(id=>({id,name:org.employees.find(e=>e.id===id)?.name || 'Former employee'}))
  return <section className="stack">
    <div><h2>Read access</h2><p className="muted">A grant makes this version available in the employee’s workspace. Attach it to an assignment to include its text in the model request.</p></div>
    {readers.map(({id,name})=><div className="fl-reader" key={id}>
      <div className="between"><span>{name} · v{file.version}</span>
        {revoking!==id && <button disabled={busy} onClick={()=>setRevoking(id)}>Revoke</button>}
      </div>
      {revoking===id && <div className="notice stack">
        <p>Stop affected assignments and block future use. Earlier results and data already received cannot be recalled.</p>
        <div className="row">
          <button className="danger" disabled={busy} onClick={async()=>{
            if (await save('revoke',{employeeId:id},'Read access revoked.')) setRevoking(null)
          }}>Revoke access</button>
          <button disabled={busy} onClick={()=>setRevoking(null)}>Cancel</button>
        </div>
      </div>}
    </div>)}
    {!readers.length && <small className="row"><LockKeyhole size={14}/> Only you can read this file.</small>}
    {eligible.length>0 && <form className="stack" onSubmit={async event=>{
      event.preventDefault()
      if (selected && await save('grant',{employeeId:selected.id},'Read access granted. No work started.')) setTarget('')
    }}>
      <label className="field">Give access to
        <select value={selected?.id || ''} onChange={e=>setTarget(e.target.value)} required>
          <option value="">Choose an employee</option>
          {eligible.map(e=><option key={e.id} value={e.id}>{e.name} · {e.role}</option>)}
        </select>
      </label>
      {selected && <div className="stack notice">
        <p>{selected.name} may use {file.name} v{file.version} with the configured local model. Future revisions require fresh permission.</p>
        <div className="row"><button disabled={busy} className="primary"><UserPlus size={15}/> Grant read access</button>
          <button type="button" disabled={busy} onClick={()=>setTarget('')}>Cancel</button></div>
      </div>}
    </form>}
    {!eligible.length && !readers.length && <p className="muted">Enable an employee’s draft access in Team before sharing.</p>}
    <RoleAccess {...{file,org,save,busy}}/>
  </section>
}

function Comparison({org,file,selected}) {
  const [target,setTarget]=useState('')
  const choices=org.files.flatMap(f=>[f,...f.history].filter(d=>f.id!==file.id||d.version!==selected.version).map(d=>({
    key:f.id+':'+d.version,label:f.name+' · v'+d.version+(f.archived||d.archived?' · Archived':''),text:d.text
  })))
  const other=choices.find(d=>d.key===target)
  if(!choices.length)return null
  return <details>
    <summary>Compare sources</summary>
    <div className="stack">
      <label className="field">Compare {file.name} v{selected.version} with
        <select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose a version</option>
          {choices.map(d=><option key={d.key} value={d.key}>{d.label}</option>)}
        </select>
      </label>
      {other&&<><small>Highlighted lines differ at the same position. Moving a line also counts as a change.</small>
        <div className="fl-compare">{[selected,other].map((d,i)=>{
          const opposite=(i?selected:other).text.split(/\r\n?|\n/)
          const lines=d.text.split(/\r\n?|\n/)
          return <div key={i}>
            <strong>{i?other.label:file.name+' · v'+selected.version}</strong>
            <pre className="fl-preview" tabIndex={0}>{lines.length>2000?d.text:lines.map((line,n)=>
              <span key={n} className={line===opposite[n]?'':'fl-different'}>{n+1}  {line}{'\n'}</span>)}</pre>
            {lines.length>2000&&<small>Long file · Plain view without highlighting</small>}
          </div>
        })}</div></>}
    </div>
  </details>
}

function Inspector({org,file,busy,execute,go,edit,route}) {
  const [archive,setArchive] = useState(false)
  const [earlier,setEarlier] = useState(()=>file.history.find(r=>r.version===route.sourceVersion)?.version||null)
  const [remove,setRemove]=useState(false)
  const retention=retentionInfo(file)
  const [citations,setCitations]=useState(false)
  const selected = file.history.find(r=>r.version===earlier)||file
  const save = (action,data,message) => execute('files.'+action,{id:file.id,version:file.version,...data},message)
  const related = org.jobs.filter(j => j.documents?.some(d => d.id===file.id))
  const line=route.sourceVersion===selected.version&&route.line?selected.text.split(/\r\n?|\n/)[route.line-1]:null
  const archiveAction = async()=>{
    if (await save(file.archived?'restore':'archive',{},file.archived?'Restored privately.':'Archived. All read access ended.')) setArchive(false)
  }
  return <div className="stack">
    <button className="ghost" onClick={()=>go('files')}><ArrowLeft size={15}/> All files</button>
    <header className="between">
      <div>
        <h1>{file.name}</h1>
        <small>v{selected.version} · {date(selected.at || file.updatedAt)} · {size(selected.text).toLocaleString()} bytes</small>
      </div>
      {file.archived ? <span className="flag">Archived</span> : !earlier && <div className="row">
        <button onClick={()=>edit(false)}><Pencil size={14}/> Revise</button>
        <button onClick={()=>edit(true)}>Publish correction</button>
      </div>}
    </header>
    {retention.held&&<p className="notice">{retention.until?'Removal blocked until '+date(retention.until)+'. No automatic deletion.':'This file is on hold. Removal is blocked.'}</p>}
    {file.history.length>0 && <div className="fl-versions row">
      <History size={16}/><label>Version
        <select aria-label="Version" disabled={busy} value={selected.version} onChange={async e=>{
          const version = Number(e.target.value)
          if(version===file.version) return setEarlier(null)
          const snapshot = await save('inspect',{version})
          if(snapshot) setEarlier(snapshot.version)
        }}>
          <option value={file.version}>v{file.version} · Current</option>
          {file.history.map(r=><option key={r.version} value={r.version}>v{r.version} · {date(r.at)}{r.archived?' · Archived':''}</option>)}
        </select>
      </label>
    </div>}
    {earlier && <div className="notice between">{selected.archived?'Archived':'Earlier version'} · Owner only
      <button onClick={()=>setEarlier(null)}>Return to current</button>
      {!file.archived&&!selected.archived&&<button disabled={busy} onClick={()=>save('archiveVersion',{earlier},'Earlier version archived. Citations retained.')}>Archive version</button>}
    </div>}
    {selected.reason&&<p><strong>Correction</strong> · {selected.reason}</p>}
    {line&&<div className="notice"><small>Matching line {route.line}</small><p>{line}</p></div>}
    <pre className="fl-preview" tabIndex={0} aria-label="File contents">{selected.text}</pre>
    <div className="between">
      <small>{selected.index?'Indexed v'+selected.index.version+' · '+selected.index.lines+' lines · '+date(selected.index.at):'Searchable without index'}</small>
      <button className="ghost" disabled={busy} onClick={()=>save('index',{version:selected.version},'Version indexed.')}>Index version</button>
    </div>
    <Comparison {...{org,file,selected}}/>
    {related.length>0&&<div>
      <button aria-expanded={citations} onClick={()=>setCitations(!citations)}>Show citations · {related.length}</button>
      {citations&&related.map(j=>{
        const v=j.documents.find(d=>d.id===file.id).version
        const passage=j.excerpts?.find(x=>x.source===file.name+' v'+v)
        return <article className="fl-cite" key={j.id}>
          <div className="between"><strong>{j.title} · {j.status}</strong>
            <button onClick={()=>go('task',j.id)}>Open work</button>
          </div>
          <p>{file.name} v{v} · {v!==file.version?'Superseded source · Review result':j.fileAccessRevoked?'Access ended':'Current version'}</p>
          {passage?<blockquote>{passage.text}</blockquote>:<small>File attached. No separate passage recorded.</small>}
          <div><button className="ghost" onClick={()=>setEarlier(v===file.version?null:v)}>View source v{v}</button></div>
        </article>
      })}
    </div>}
    {!earlier && <>
      {!file.archived && <Access {...{file,org,save,busy}}/>}
      {file.archived ? <div className="notice stack">
        <p>Old grants stay revoked after restoration.</p>
        <div className="row"><button disabled={busy} onClick={archiveAction}>Restore privately</button>
          {!related.length&&!remove&&!retention.held&&<button disabled={busy} className="danger" onClick={()=>setRemove(true)}>Remove file</button>}
        </div>
        {related.length>0&&<small>Assignment history still references this file. Keep it archived.</small>}
        {remove&&<form className="stack" onSubmit={async e=>{
          e.preventDefault()
          if(await save('remove',{confirm:e.currentTarget.elements.filename.value},'Removed local revisions.'))go('files')
        }}>
          <p>This immediately removes all versions from the active database. Copies in backups remain until you remove those backups.</p>
          <label className="field">Type {file.name} to confirm<input required name="filename"/></label>
          <div className="row"><button disabled={busy} className="danger">Remove all versions</button>
            <button type="button" disabled={busy} onClick={()=>setRemove(false)}>Cancel</button>
          </div>
        </form>}
      </div> : archive ?
        <div className="notice stack">
          <p>End all read access and stop affected assignments? You’ll retain previous versions and completed results.</p>
          <div className="row"><button disabled={busy} className="danger" onClick={archiveAction}>Confirm archive</button>
            <button disabled={busy} onClick={()=>setArchive(false)}>Cancel</button></div>
        </div> :
        <button className="ghost" onClick={()=>setArchive(true)}><Archive size={15}/> Archive file</button>}
    </>}
  </div>
}

const opened=new WeakSet()
function Workspace({org,route,run,notify,go}) {
  const [draft,setDraft] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const file = org.files?.find(f=>f.id===route.id)
  const execute = async(command,data={},message='')=>{
    if(busy) return null
    setBusy(true)
    setError('')
    try {
      const result = await run(command,data)
      if(message) notify(message)
      return result
    } catch(err) {
      setError(err.message)
      return null
    } finally {
      setBusy(false)
    }
  }
  const pick = async()=>{
    const item = await execute('file.pickText')
    if(item) setDraft({name:item.name,text:item.text})
  }
  React.useEffect(()=>{
    if(route.openPicker&&route.historyKey&&!opened.has(route.historyKey)&&!org.sample){
      opened.add(route.historyKey)
      pick()
    }
  },[route.historyKey])
  const write = ()=>setDraft({name:'',text:''})
  const onSave = async values=>{
    const result = draft.id ?
      await execute(draft.correction?'files.correct':'files.revise',{id:draft.id,version:draft.version,...values},'Revision saved. Access is private.') :
      await execute('files.add',values,'File saved privately.')
    if(result) {setDraft(null);go('files',result.id)}
  }
  const cancel = ()=>{setDraft(null);setError('')}
  return <div className="page fl-page stack">
    {error && <div role="alert" className="notice danger">{error}</div>}
    {draft ? <Editor initial={draft} revision={draft.version} days={org.settings.fileRetention?.days} {...{onSave,cancel,busy}}/> :
      !route.id ? <Library {...{org,go,busy,pick,write,execute}}/> :
      file ? <Inspector key={file.version+String(file.archived)} {...{file,org,busy,execute,go,route}} edit={correction=>setDraft({id:file.id,version:file.version,name:file.name,text:file.text,correction})}/> :
      <div className="notice between">This file is unavailable in this company.<button onClick={()=>go('files')}>All files</button></div>}
  </div>
}

export function Files(props) {
  if (!props.org || props.org.sample) return <div className="page stack"><h1>Files</h1>
    <p>Open a live company to add private documents. Example work stays separate.</p>
    <button onClick={()=>props.go('switch')}>Switch company</button></div>
  return <Workspace key={props.org.id+':'+(props.route.id || '')} {...props}/>
}
