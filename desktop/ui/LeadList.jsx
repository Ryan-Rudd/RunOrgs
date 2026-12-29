import React, {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {ArrowDown,ArrowUp,Columns3,Ellipsis,Filter,Search,X} from 'lucide-react'
import {defaultLeadView,fieldType,filterLeads,leadColumns,leadSorts,leadStatuses,leadValue,operations,
  pageSize,ruleLimit,selectRows,selectionLimit,selectionState,validateRule} from '../service/leadViews.mjs'
import './LeadList.css'

const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const dates = new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'})
function display(key,value) {
  if (value == null || value === '') return '—'
  if (key === 'price' || key === 'cost') return currency.format(value/100)
  if (key === 'due' && Number.isFinite(Date.parse(value))) return dates.format(new Date(value+'T12:00:00'))
  return value
}

function Columns({columns,change}) {
  const [announcement,announce] = useState('')
  const ordered = [...columns,...Object.keys(leadColumns).filter(k=>!columns.includes(k))]
  const move = (i,step,button) => {
    const next = [...columns], key = next[i]
    next.splice(i,1)
    next.splice(i+step,0,key)
    change(next)
    announce(leadColumns[key]+' moved to position '+(i+step+1)+'.')
    requestAnimationFrame(()=>button.focus())
  }
  return <>
    <small role="status">{announcement || 'Company stays first so you can open each lead.'}</small>
    <div className="biz-column-options">{ordered.map((key,i)=>{
      const label=leadColumns[key], visible=columns.includes(key)
      return <div key={key}>
        <label><input type="checkbox" checked={visible} disabled={!i}
          onChange={()=>change(visible ? columns.filter(k=>k!==key) : [...columns,key])}/>{label}</label>
        {visible && i>0 && [-1,1].map(step=>{
          const Icon=step<0 ? ArrowUp : ArrowDown
          const edge=i+step<1 || i+step>=columns.length
          return <button key={step} type="button" className="icon" aria-disabled={edge}
            aria-label={'Move '+label+(step<0?' up':' down')} onClick={e=>!edge && move(i,step,e.currentTarget)}><Icon size={16}/></button>
        })}
      </div>
    })}</div>
    <button type="button" className="text-link" onClick={()=>{change(defaultLeadView.columns);announce('Default columns restored.')}}>Reset columns</button>
  </>
}

const titles = {columns:'Columns',save:'Save view',rename:'Rename view',replace:'Replace view',delete:'Delete view'}
function ViewEditor({edit,criteria,count,close,apply}) {
  const {action,view} = edit
  const [columns,setColumns] = useState(criteria.columns)
  const [name,setName] = useState(action==='rename'?view.name:'')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const panel=useRef()
  const naming=action==='save'||action==='rename'
  useLayoutEffect(()=>{
    const dialog=panel.current
    dialog.showModal()
    if (naming) dialog.querySelector('input').select()
    return ()=>dialog.close()
  },[naming])
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try { await apply({name,columns}) }
    catch(err) { setError(err.message);setBusy(false) }
  }
  return <dialog ref={panel} aria-labelledby="biz-view-title" onCancel={e=>{e.preventDefault();if (!busy) close()}}>
    <form onSubmit={submit} className="stack">
      <h2 id="biz-view-title">{titles[action]}</h2>
      {action==='columns' && <Columns columns={columns} change={setColumns}/>}
      {action==='delete' && <p>Remove “{view.name}” from saved views? All leads will stay in this company.</p>}
      {action==='replace' && <p>Replace “{view.name}” with the current list settings?</p>}
      {naming && <label className="field">View name<input required maxLength={60} value={name} onChange={e=>setName(e.target.value)}/></label>}
      {['save','replace'].includes(action) && <div className="notice">
        <strong>{count} matching · {criteria.filter || 'All statuses'}</strong>
        {criteria.query.trim() && <p>Search “{criteria.query.trim()}”</p>}
        {criteria.rules?.map((rule,index)=><p key={index}>{ruleText(rule)}</p>)}
        <p>{leadSorts[criteria.sort]} · {criteria.descending?'Descending':'Ascending'}</p>
        <small>{criteria.columns.map(k=>leadColumns[k]).join(' · ')}</small>
      </div>}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className={action==='delete'?'danger':'primary'} disabled={busy}>
          {busy?'Saving…':action==='columns'?'Apply columns':titles[action]}
        </button>
      </div>
    </form>
  </dialog>
}


function Dialog({title,close,busy,submit,children}) {
  const panel=useRef()
  useLayoutEffect(()=>{
    const modal=panel.current
    modal.showModal()
    return ()=>modal.close()
  },[])
  return <dialog ref={panel} className="lead-dialog" aria-labelledby="lead-dialog-title"
    onCancel={e=>{e.preventDefault();if(!busy) close()}}>
    <form className="stack" onSubmit={e=>{e.preventDefault();if (!busy) submit()}}>
      <h2 id="lead-dialog-title">{title}</h2>
      {children}
    </form>
  </dialog>
}

const ruleText = ({field,op,value,end})=>[
  leadColumns[field],operations(field)[op],value,end && 'to',end
].filter(Boolean).join(' ')
const newRule = ()=>({field:'',op:'contains',value:'',end:''})
function Filters({criteria,apply,close}) {
  const [rules,setRules]=useState(criteria.rules?.length?criteria.rules:[newRule()])
  const [error,setError]=useState('')
  const list=useRef()
  const focus=i=>requestAnimationFrame(()=>{
    const root=list.current
    root?.querySelectorAll('select[data-field]')[i]?.focus()
    if (!root?.children.length) root?.nextElementSibling.focus()
  })
  const change=(i,patch)=>{
    setError('')
    setRules(rules.map((rule,j)=>j===i?{...rule,...patch}:rule))
  }
  const submit=()=>{
    const checked=[]
    for (const [i,rule] of rules.entries()) {
      try { checked.push(validateRule(rule)) }
      catch(err) {
        setError('Filter '+(i+1)+' · '+err.message)
        const row=list.current.children[i]
        const inputs=[...row.querySelectorAll('input')]
        const invalid=inputs.find(t=>!t.value.trim()) || inputs.at(-1) || row.querySelector('select')
        invalid.focus()
        return
      }
    }
    apply(checked)
  }
  return <Dialog title="Filter leads" close={close} submit={submit}>
    <small>Match every filter. Amounts are in USD. Ranges include both ends.</small>
    <div ref={list} className="stack">{rules.map(({field,op,value,end},i)=>{
      const kind=fieldType(field)
      const input=(key,label)=><label className="field">{label}
        <input type={kind} inputMode={kind==='number'?'decimal':undefined} step={kind==='number'?'0.01':undefined}
          maxLength={160} value={(key==='end'?end:value) ?? ''} onChange={e=>change(i,{[key]:e.target.value})}/>
      </label>
      return <div className="lead-rule" key={i} role="group" aria-label={'Filter '+(i+1)}>
        <label className="field">Field
          <select aria-label="Field" data-field="" value={field} onChange={e=>{
            const field=e.target.value
            change(i,{...newRule(),field,op:Object.keys(operations(field))[0]})
          }}>
            <option value="">Choose field</option>
            {Object.entries(leadColumns).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {field && <>
          <label className="field">Comparison
            <select aria-label="Comparison" value={op} onChange={e=>change(i,{op:e.target.value})}>
              {Object.entries(operations(field)).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {op!=='blank' && input('value',op==='range'?'Start':'Value')}
          {op==='range' && input('end','End')}
        </>}
        <button type="button" className="icon" aria-label="Remove filter" onClick={()=>{
          setError('');setRules(rules.filter((_,j)=>j!==i));focus(Math.min(i,rules.length-2))
        }}><X size={16}/></button>
      </div>
    })}</div>
    <button type="button" className="text-link" disabled={rules.length>=ruleLimit} onClick={()=>{
      setRules([...rules,newRule()]);focus(rules.length)
    }}>Add filter</button>
    {rules.length===ruleLimit && <small>Remove a filter before adding another.</small>}
    {error && <p role="alert">{error}</p>}
    <div className="row">
      <button className="primary">Apply filters</button>
      <button type="button" onClick={close}>Cancel</button>
      <button type="button" className="ghost" onClick={()=>apply([],true)}>Clear filters</button>
    </div>
  </Dialog>
}

function ExportPreview({snapshot,rows,run,close,notify}) {
  const {refs,columns,selection}=snapshot
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const {stale,current}=selectionState(refs,rows)
  const suppressed=current.filter(row=>row.suppressed).length
  const disabled=busy || !!stale.size
  const submit=async()=>{
    if (disabled) return
    setBusy(true)
    setError('')
    try {
      const result=await run('file.csvExport',{
        kind:'leads',ids:[...refs.keys()],columns,
        versions:Object.fromEntries([...refs].map(([id,item])=>[id,item.version]))
      })
      if (!result.cancelled) {
        notify('Saved '+result.name+'.')
        close()
        return
      }
    } catch(err) { setError(err.message) }
    setBusy(false)
  }
  return <Dialog title="Export leads" close={close} submit={submit} busy={busy}>
    <div className="notice">
      <strong>CSV · {refs.size} {selection?'selected':'matching'} {refs.size===1?'lead':'leads'}</strong>
      <p>{columns.map(k=>leadColumns[k]).join(' · ')}</p>
    </div>
    {stale.size>0 ? <p role="alert">The selected leads changed. Close this preview and review the list.</p> : <>
      <details><summary>Preview {Math.min(current.length,5)} rows</summary>
        {current.slice(0,5).map(row=><p key={row.id}>{columns.map(k=>display(k,leadValue(row,k))).join(' · ')}</p>)}
      </details>
      <p>Choose where to save this unencrypted file. No outreach permission is granted.</p>
      {suppressed>0 && <strong>{suppressed} suppressed for outreach. The CSV does not include marketing status.</strong>}
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="row">
      <button className="primary" disabled={disabled}>{busy?'Saving…':'Save export…'}</button>
      <button type="button" disabled={busy} onClick={close}>Cancel</button>
    </div>
  </Dialog>
}

function BatchReview({snapshot,companyId,run,close,finish}) {
  const [due,setDue]=useState('')
  const [preview,setPreview]=useState(null)
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const heading=useRef()
  useLayoutEffect(()=>{heading.current?.focus()},[result,preview])
  const submit=async()=>{
    if (result) return close()
    const apply=!!preview
    if (apply && !preview.eligible.length) return
    setBusy(true)
    setError('')
    try {
      const rows=apply ? preview.eligible : [...snapshot.refs.values()]
      const reply=await run('business.batch',{companyId,rows,due,apply,confirmed:apply})
      if (apply) {
        setResult(reply)
        finish()
      } else setPreview(reply)
    } catch (err) {
      setError(err.message)
      setPreview(null)
    } finally { setBusy(false) }
  }
  const count=preview?.eligible.length
  const quotes=preview?.eligible.reduce((n,r)=>n+r.quotes,0)
  return <Dialog title={result?'Due dates saved':'Change due dates'} close={close} busy={busy} submit={submit}>
    {!preview ? <>
      <p>Set a draft due date for {snapshot.refs.size} selected leads. Review affected proposals before saving.</p>
      <label className="field">New due date<input required type="date" value={due} disabled={busy} onChange={e=>setDue(e.target.value)}/></label>
    </> : <>
      <strong tabIndex={-1} ref={heading}>{result?result.changed.length+' saved':count+' eligible'} · {preview.excluded.length} excluded</strong>
      {!result && quotes>0 && <p className="notice">{quotes} linked {quotes===1?'proposal needs':'proposals need'} fresh review. Prior approvals will expire.</p>}
      <div className="lead-batch-rows" role="region" aria-label="Due date changes" tabIndex={0}>
        {(result?.changed || preview.eligible).map(row=><div key={row.id}>
          <strong>{row.company} · v{row.version}</strong>
          <small>{result ? 'Saved '+display('due',row.due) : display('due',row.due)+' → '+display('due',due)}</small>
        </div>)}
        {preview.excluded.map(row=><div key={row.id}>
          <strong>{row.company || 'Unavailable lead'} · Excluded</strong>
          <small>{row.reason}</small>
        </div>)}
      </div>
      {!result && !count && <p>No changes to apply. Choose a different date or review your selection.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="row">
      <button className="primary" disabled={busy || (!result && count===0)}>
        {busy ? (preview?'Saving…':'Checking…') : result?'Done':preview?'Apply changes':'Review changes'}
      </button>
      {preview && !result && <button type="button" disabled={busy} onClick={()=>setPreview(null)}>Change date</button>}
      {!result && <button type="button" disabled={busy} onClick={close}>Cancel</button>}
    </div>
  </Dialog>
}

function MoreMenu({menu,row,close,choose,locked}) {
  const ref=useRef()
  const trigger=menu.anchor
  useLayoutEffect(()=>{
    const panel=ref.current
    const box=trigger.getBoundingClientRect()
    const x=menu.x ?? box.right
    const y=menu.y ?? box.bottom
    const dismiss=()=>close()
    const outside=e=>{if (!panel.contains(e.target) && !trigger.contains(e.target)) close(false)}
    panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,x-24))+'px'
    panel.style.top=Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,y))+'px'
    panel.querySelector('button')?.focus({preventScroll:true})
    window.addEventListener('pointerdown',outside)
    window.addEventListener('resize',dismiss)
    // Ignore the pending scroll into view of the trigger itself on small screens.
    window.addEventListener('wheel',outside,{passive:true})
    window.addEventListener('touchmove',outside,{passive:true})
    return ()=>{
      window.removeEventListener('pointerdown',outside)
      window.removeEventListener('resize',dismiss)
      window.removeEventListener('wheel',outside)
      window.removeEventListener('touchmove',outside)
    }
  },[])
  const keys=e=>{
    const buttons=[...ref.current.querySelectorAll('button:enabled')]
    const index=buttons.indexOf(document.activeElement)
    if (e.key==='Tab') return close()
    const next={Home:0,End:buttons.length-1,ArrowDown:(index+1)%buttons.length,
      ArrowUp:(index-1+buttons.length)%buttons.length}[e.key]
    if (next!==undefined || e.key==='Escape') {
      e.preventDefault()
      if (next===undefined) close()
      else buttons[next]?.focus()
    }
  }
  const action=(label,sub,disabled=false)=><button role="menuitem" disabled={disabled} tabIndex={-1}
    onClick={()=>{close(false);choose(row,sub)}}>{label}</button>
  return createPortal(<div ref={ref} className="lead-context" role="menu" aria-label={'More · '+row.company} onKeyDown={keys}>
    <strong>{row.company} · v{row.version}</strong>
    {action('Open')}
    {action('Copy link','copy')}
    <hr/>
    {!row.archived && <>
      {action('Edit','edit',locked)}
      {locked && <small>Accepted proposal. The original terms are locked.</small>}
      {action('Ask about this','ask')}
    </>}
    {action('Related records','related')}
    {action('Activity','activity')}
    <hr/>
    {row.archived? action('Restore…','restore'):action('Archive…','archive')}
  </div>,document.body)
}

const sortBy={company:'Company',due:'Due',price:'Price'}
function LeadTable({items,columns,sorting,change,select,selection,choose,table,pageKey}) {
  const [menu,setMenu]=useState(null)
  const archived=sorting.filter==='Archived'
  const row=menu && items.find(r=>r.id===menu.id)
  const dismiss=(focus=true)=>{
    setMenu(null)
    if (focus) menu?.anchor.focus()
  }
  const show=(e,r,pointer=false)=>{
    if (pointer && window.getSelection()?.toString()) return
    e.preventDefault()
    e.stopPropagation()
    const anchor=e.currentTarget.closest('tr').querySelector('[aria-haspopup]')
    setMenu({id:r.id,anchor,x:pointer?e.clientX:null,y:pointer?e.clientY:null})
  }
  return <div className="biz-lead-table" tabIndex={0} role="region" aria-label="Lead records" ref={table}
    onKeyDown={e=>{if (!menu) pageKey(e)}}>
    <table role="table" aria-label="Leads">
      <thead role="rowgroup"><tr role="row">
        {columns.map(k=>{
          const sort=sortBy[k]
          const active=sort===sorting.sort
          const Icon=sorting.descending ? ArrowDown : ArrowUp
          return <th role="columnheader" key={k} scope="col" aria-label={leadColumns[k]} data-col={k} aria-sort={active?(sorting.descending?'descending':'ascending'):undefined}>
            <div className="lead-header">
              {sort ? <button className="ghost" onClick={()=>change({sort,descending:active?!sorting.descending:false})}>
                {leadColumns[k]}{active && <Icon size={13}/>}</button> : leadColumns[k]}
            </div>
          </th>
        })}
      </tr></thead>
      <tbody role="rowgroup">{items.map(r=><tr role="row" key={r.id} data-selected={selection.has(r.id)}
        onClick={e=>{if(!e.target.closest('label,button') && !window.getSelection()?.toString()) choose(r)}}
        onContextMenu={e=>show(e,r,true)} onKeyDown={e=>{
          if (e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) show(e,r)
        }}>
        <th role="rowheader" scope="row">
          <div className="lead-identity">
            {!archived && <label className="lead-check"><input type="checkbox" checked={selection.has(r.id)}
              aria-label={'Select '+r.company} onChange={e=>select([r],e.target.checked)}/></label>}
            <div><button className="ghost" data-lead={r.id} onClick={()=>choose(r)}>{r.company}</button>
              {r.archived && <small>Archived</small>}{r.suppressed && <small>Suppressed</small>}
            </div>
            <button className="icon" aria-haspopup="menu" aria-label={'More for '+r.company} aria-expanded={!!row && row===r}
              onClick={e=>row===r ? dismiss() : show(e,r)}><Ellipsis size={17}/></button>
          </div>
        </th>
        {columns.slice(1).map(k=><td role="cell" key={k} data-col={k}>
          <small aria-hidden="true">{leadColumns[k]}</small><span>{display(k,leadValue(r,k))}</span>
        </td>)}
      </tr>)}</tbody>
    </table>
    {row && <MoreMenu {...{menu,row,choose}} close={dismiss} locked={sorting.locked.has(row.id)}/>}
  </div>
}


export function LeadList({org,state,update,run,notify,open,editLead}) {
  const {criteria,id} = state
  const {query,filter,sort,descending,columns,rules=[]} = criteria
  const views=org.leadViews || []
  const view=views.find(v=>v.id===id)
  const [edit,setEdit]=useState(null)
  const [selection,setSelection]=useState(()=>new Map())
  const toolbar=useRef()
  const table=useRef()
  const paging=useRef(false)
  const rows=useMemo(()=>filterLeads(org.leads,criteria,org.id),[org.leads,criteria,org.id])
  const locked=useMemo(()=>new Set(org.quotes.filter(q=>q.accepted).map(q=>q.leadId)),[org.quotes])
  const pages=Math.max(1,Math.ceil(rows.length/pageSize))
  const page=Math.min(state.page || 0,pages-1)
  const first=page*pageSize
  const items=rows.slice(first,first+pageSize)
  const archived=filter==='Archived'
  const selected=items.filter(r=>selection.has(r.id)).length
  const {current,stale}=selectionState(selection,rows)
  const hasFilters=!!filter || rules.length>0
  const modified=JSON.stringify(criteria)!==JSON.stringify(view?.criteria || defaultLeadView)
  const changedPreset=!!id && (!view || view.version!==state.version)
  const clear=()=>{
    if (selection.size) setSelection(new Map())
  }
  const resetSelection=()=>{
    if (selection.size) notify('Selection cleared. Nothing changed.')
    clear()
  }
  const change=patch=>{
    const criteriaNext={...criteria,...patch}
    if (!criteriaNext.rules?.length) delete criteriaNext.rules
    resetSelection()
    update({id,version:state.version,criteria:criteriaNext})
  }
  const choose=v=>{
    resetSelection()
    update({id:v?.id || '',version:v?.version,criteria:v?.criteria || defaultLeadView})
  }
  const select=(rows,checked)=>{
    try {setSelection(selectRows(selection,rows,checked))}
    catch(err) {notify(err.message,true)}
  }
  const show=action=>{
    if (action==='export' || action==='batch') {
      if (selection.size && stale.size) return
      // Preserve the visible sort order even if the last page was selected first.
      const refs=selectRows(new Map(),selection.size ? current : rows,true)
      setEdit({action,refs,columns,selection:selection.size>0})
    } else setEdit({action,view})
  }
  const clearFilters=()=>change({query:'',filter:'',rules:[]})
  const close=()=>{
    setEdit(null)
    requestAnimationFrame(()=>{
      if (document.activeElement===document.body) toolbar.current?.querySelector('select,input')?.focus()
    })
  }
  const focusRow=target=>{
    const buttons=table.current?.querySelectorAll('[data-lead]') || []
    const button=[...buttons].find(b=>b.dataset.lead===target) || buttons[0]
    if (button) {
      button.focus({preventScroll:true})
      button.scrollIntoView({block:'nearest',inline:'nearest'})
    } else toolbar.current?.querySelector('input[type=search]')?.focus()
  }
  // Store only the return position in this route, never approval or batch intent.
  useLayoutEffect(()=>{
    if (paging.current || state.returnId) focusRow(state.returnId)
    paging.current=false
  },[page])
  const goPage=next=>{
    if (next<0 || next>=pages) return
    paging.current=true
    update({...state,page:next,returnId:null})
  }
  const pageKey=e=>{
    if (['PageDown','PageUp'].includes(e.key) && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      goPage(page+(e.key==='PageDown'?1:-1))
    }
  }
  const act=(r,sub)=>{
    update({...state,page,returnId:r.id})
    resetSelection()
    if (sub==='edit') editLead(r)
    else open(r.id,sub)
  }
  async function apply({name,columns}) {
    const {action,view}=edit
    if (action==='columns') change({columns})
    else {
      const result=await run('business.view',{companyId:org.id,action,name,id:view?.id,version:view?.version,criteria})
      if (action==='delete') choose(null)
      else if (action==='rename') update({...state,version:result.version})
      else choose(result)
      notify({save:'View saved.',delete:'View deleted. Leads unchanged.',replace:'View replaced.' ,rename:'View renamed.'}[action])
    }
    close()
  }
  const Direction=descending?ArrowDown:ArrowUp
  const exportCount=selection.size || rows.length
  return <>
    <div className="biz-lead-tools" ref={toolbar}>
      {!!views.length && <div className="biz-controls">
        <select aria-label="Lead view" value={view?.id || ''} onChange={e=>choose(views.find(v=>v.id===e.target.value))}>
          <option value="">All leads</option>
          {views.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        {view && !changedPreset && <>
          {modified && <button onClick={()=>show('replace')}>Replace</button>}
          <button className="ghost" onClick={()=>show('rename')}>Rename</button>
          <button className="ghost" onClick={()=>show('delete')}>Delete view</button>
        </>}
      </div>}
      {changedPreset && <p className="notice">This saved view changed. <button onClick={()=>choose(view)}>Reload view</button></p>}
      <div className="biz-controls">
        <label className="biz-search"><Search aria-hidden size={16}/><input aria-label="Search leads" placeholder="Search leads" type="search"
          value={query} maxLength={160} onChange={e=>change({query:e.target.value})}/></label>
        <select aria-label="Filter by status" value={filter} onChange={e=>change({filter:e.target.value})}>
          <option value="">All current</option>{leadStatuses.map(k=><option key={k}>{k}</option>)}
        </select>
        <button onClick={()=>show('filters')}><Filter size={15}/>Filter{rules.length>0?' · '+rules.length:''}</button>
        <div className="biz-actions">
          <select aria-label="Sort by" value={sort} onChange={e=>change({sort:e.target.value,descending:e.target.value==='Recent'})}>
            {Object.entries(leadSorts).map(([key,label])=><option value={key} key={key}>{label}</option>)}
          </select>
          <button className="icon" aria-label={descending?'Sort ascending':'Sort descending'} onClick={()=>change({descending:!descending})}>
            <Direction size={15}/>
          </button>
        </div>
        <button onClick={()=>show('columns')}><Columns3 size={15}/>Columns</button>
        <button onClick={()=>show('save')}>{view?'Save as new':'Save view…'}</button>
      </div>
      {(modified || hasFilters || query) && <div className="biz-actions">
        {rules.map((rule,i)=><button className="lead-rule-chip" key={i} onClick={()=>change({rules:rules.filter((_,j)=>j!==i)})}
          aria-label={'Remove filter · '+ruleText(rule)}>{ruleText(rule)} <X size={13}/></button>)}
        {query && <button className="text-link" onClick={()=>change({query:''})}>Clear search</button>}
        {hasFilters && <button className="text-link" onClick={clearFilters}>Clear filters</button>}
        {modified && <button className="text-link" onClick={()=>choose(view)}>Reset view</button>}
      </div>}
      <div className="between">
        <div className="biz-actions">
          {!archived && !!items.length && <label className="lead-check">
            <input type="checkbox" aria-label="Select page" checked={selected===items.length}
              ref={node=>{if(node) node.indeterminate=selected>0 && selected<items.length}}
              onChange={e=>select(items,e.target.checked)}/>Select page
          </label>}
          <small role="status">{rows.length?first+1+'–'+(first+items.length):0} of {rows.length} {rows.length===1?'lead':'leads'}{view && modified?' · Modified':''}</small>
        </div>
        {!archived && exportCount>0 && <button className="ghost" disabled={!!stale.size || exportCount>selectionLimit} onClick={()=>show('export')}>Export…</button>}
      </div>
      {!archived && exportCount>selectionLimit && <small>Select or filter up to 10,000 leads for export.</small>}
      {!!selection.size && <section className="notice lead-actions">
        <div className="biz-actions">
          <strong role="status">{selection.size} selected</strong>
          <button className="text-link" onClick={clear}>Clear selection</button>
          {!stale.size && selection.size<rows.length && rows.length<=selectionLimit &&
            <button className="text-link" onClick={()=>select(rows,true)}>Select all {rows.length} matching records</button>}
          <button className="lead-review" disabled={!!stale.size} onClick={()=>show('batch')}>Change due dates…</button>
        </div>
        {stale.size>0 ? <p role="alert">{stale.size} changed or missing. <button onClick={()=>select([...stale].map(id=>({id})),false)}>Remove unavailable</button></p>
          : <small>Changing the view or opening a lead clears the selection.</small>}
      </section>}
    </div>
    {edit?.action==='filters' ? <Filters criteria={criteria} close={close}
      apply={(rules,reset)=>{reset?clearFilters():change({rules});close()}}/>
      : edit?.action==='export' ? <ExportPreview snapshot={edit} {...{rows,run,close,notify}}/>
      : edit?.action==='batch' ? <BatchReview snapshot={edit} companyId={org.id} finish={clear} {...{run,close}}/>
      : edit && <ViewEditor {...{edit,criteria,close,apply}} count={rows.length}/>}
    {!rows.length ? <p>{archived?'No archived leads match.':'No matching records.'} Try another search or clear filters.</p> :
      <LeadTable {...{items,columns,change,select,selection,table,pageKey}} sorting={{sort,descending,filter,locked}} choose={act}/>}
    {pages>1 && <nav className="between" aria-label="Lead pages" onKeyDown={pageKey}>
      <button disabled={page===0} onClick={()=>goPage(page-1)}>Previous</button>
      <small>Page {page+1} of {pages}</small>
      <button disabled={page===pages-1} onClick={()=>goPage(page+1)}>Next</button>
    </nav>}
  </>
}
