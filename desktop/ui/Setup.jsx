import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ChevronRight, Download, FileSpreadsheet,
  FolderOpen, History, LockKeyhole, Plus, Undo2, Upload, View,
} from 'lucide-react';
import './Setup.css';

const captions = {
  company: 'Company', contact: 'Email', externalId: 'External ID', brief: 'Brief',
  cost: 'Cost', price: 'Proposed price', currency: 'Currency', source: 'Source', due: 'Due date',
};
const labels = {new:'New', update:'Update', skipped:'Skipped', conflict:'Check match', rejected:'Rejected'};
const money = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
const count = (n, name) => n + ' ' + name + (n === 1 ? '' : 's');
const display = (key, value) => value == null || value === '' ? '—'
  : ['price','cost'].includes(key) ? money.format(value / 100) : value;
const storageWarning = 'Can’t save the setup on this device. Finish before closing this window.';

function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async callback => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await callback(); }
    catch (err) { setError(err.message || 'Something went wrong. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return {busy, act, error, setError};
}

function Welcome({org, go, run, state}) {
  const [saved, setSaved] = useState(state.setup);
  const [form, setForm] = useState(null);
  const {busy, act, error, setError} = useAction();
  const first = useRef();
  useEffect(() => { first.current?.focus(); }, [form?.path]);
  const store = data => {
    setSaved(data);
    run('setup.save',{draft:data}).catch(()=>setError(storageWarning));
  };
  const start = path => {
    setError('');
    setForm(saved?.path === path ? saved : {path,name:'',description:''});
  };
  const edit = change => {
    const next = {...form,...change};
    setForm(next);
    if (/(?:\b(?:password|access_token|api[_ -]?key|secret)\s*[:=]|\bsk-[\w-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY)/i.test(next.name + ' ' + next.description)) {
      setError('Remove credentials from this workspace description.');
      return;
    }
    setError('');
    store(next);
  };
  const create = event => {
    event.preventDefault();
    if (!form.name.trim()) return setError('Give this workspace a name.');
    if (/^Remove credentials/.test(error)) return;
    act(async () => {
      await run('org.create', {name:form.name.trim(),description:form.description.trim()});
      go(form.path === 'connect' ? 'import' : 'home');
    });
  };
  const connecting = form?.path === 'connect';
  const choices = [
    ['start',Plus,'Start a company','Set up a workspace for your idea.'],
    ['connect',FileSpreadsheet,'Connect my business','Bring your leads from a CSV and check them first.'],
    ['sample',View,'Try an example','Review a fictional proposal offline. No account needed.'],
  ];
  return <section className="setup-welcome narrow">
    {!form ? <>
      <h1 ref={first} tabIndex={-1}>Welcome to RunOrgs</h1>
      <p className="muted">How would you like to start?</p>
      {saved && <div className="notice between">
        <span>{saved.name.trim() || 'Unfinished workspace'}</span>
        <div className="row">
          <button disabled={busy} onClick={() => start(saved.path)}>Resume setup</button>
          <button disabled={busy} className="ghost" onClick={() => store(null)}>Discard setup</button>
        </div>
      </div>}
      <div className="setup-options">
        {choices.map(([id,Icon,title,detail]) =>
          <button className="setup-choice" key={id} disabled={busy} aria-label={title}
            aria-describedby={'choice-'+id} onClick={() => id === 'sample' ? act(async () => {
              await run('sample.open'); go('home');
            }) : start(id)}>
            <span className="setup-mark"><Icon aria-hidden size={21} strokeWidth={1.75}/></span>
            <span><strong>{title}</strong><small id={'choice-'+id}>{detail}</small></span>
            <ChevronRight size={17} aria-hidden/>
          </button>)}
      </div>
      <div className="between">
        {org && <button className="ghost" disabled={busy} onClick={() => go('home')}>
          <ArrowLeft size={16}/> Return to {org.name}
        </button>}
        <button className="ghost" disabled={busy} onClick={() => go('restore')}>
          <History size={16}/> Restore a backup…
        </button>
      </div>
    </> : <form className="stack" onSubmit={create}>
      <div>
        <h1>{connecting ? 'Connect my business' : 'Start a company'}</h1>
        <p className="muted">{connecting ? 'First, name the workspace for your leads. You’ll choose a file next.'
          : 'This creates a workspace. Legal registration is separate.'}</p>
      </div>
      <label className="field">Company name
        <input ref={first} value={form.name} required maxLength={80} autoComplete="off"
          onChange={e => edit({name:e.target.value})}/>
      </label>
      {!connecting && <>
        <label className="field"><span>What do you do? <span className="muted">(optional)</span></span>
          <textarea value={form.description} rows={3} maxLength={600}
            placeholder="Describe your business in one sentence." onChange={e => edit({description:e.target.value})}/>
        </label>
        <div className="setup-explain">
          <strong>Mia · Proposals</strong>
          <p>Start with one employee. Connect a model when you’re ready to draft a proposal. No work starts now.</p>
        </div>
      </>}
      <div className="between">
        <button type="button" className="ghost" disabled={busy} onClick={() => {setForm(null);setError('');}}>
          <ArrowLeft size={16}/> Back
        </button>
        <button className="primary" type="submit" disabled={busy || /^Remove credentials/.test(error)}>
          {busy ? 'Creating…' : connecting ? 'Create & import leads' : 'Create workspace'} <ArrowRight size={16}/>
        </button>
      </div>
    </form>}
    {error && <p role="alert" className="setup-error">{error}</p>}
  </section>;
}

function ImportHistory({org, run, go, busy, act, notify}) {
  const [confirm, setConfirm] = useState(null);
  if (!org.imports?.length) return null;
  const byId = new Map(org.leads.map(l => [l.id,l]));
  return <section className="stack setup-history">
    <h2><History size={18} aria-hidden/> Import history</h2>
    {org.imports.map(item => {
      const active = item.status === 'committed';
      const expired = Date.now() >= Date.parse(item.undoUntil);
      const executed = org.jobs.some(j => j.leadIds?.some(id => item.leadIds.includes(id)));
      return <details key={item.id}>
        <summary>{item.name} <span className="muted"> · {active ?
          item.added + ' added · ' + item.updated + ' updated' : 'Undone'} · {new Date(item.createdAt).toLocaleString()}</span></summary>
        <div className="stack">
          <span className="muted">{item.skipped} skipped · {item.rejected} rejected</span>
          <div className="row">
            {active && <button disabled={busy} onClick={() => go('leads')}>View leads</button>}
            {active && !executed && <button disabled={busy} onClick={() => go('connect',item.id)}>Set up drafts</button>}
            {!!item.issues?.length && <button disabled={busy} onClick={() => act(() => run('file.errors',{rows:item.issues}))}>
              <Download size={16}/> Save error report…
            </button>}
            {active && !expired && !executed &&
              <button className="ghost" disabled={busy} onClick={() => setConfirm(item.id)}><Undo2 size={16}/> Undo import…</button>}
          </div>
          {active && (expired || executed) && <span className="muted">
            {expired ? 'The seven-day undo period ended.' : 'Work refers to this import. Undo is unavailable.'}
          </span>}
          {active && confirm === item.id && <div className="notice stack">
            <strong>Remove {item.added} added leads and restore {item.updated} previous values?</strong>
            <div className="setup-affected">{item.leadIds.map(id => <div key={id}>{byId.get(id)?.company || 'Missing lead'} · {id}</div>)}</div>
            <span>Nothing changes if a lead was edited or is linked to work.</span>
            <div className="row">
              <button disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
              <button className="danger" disabled={busy} onClick={() => act(async () => {
                await run('import.undo',{id:item.id});
                setConfirm(null);
                notify('Import undone. Previous leads restored.');
              })}>Undo import</button>
            </div>
          </div>}
        </div>
      </details>;
    })}
  </section>;
}

function FileChoice({org, go, run, busy, choose, act, notify}) {
  const [drag, setDrag] = useState(false);
  return <div className="narrow stack">
    <div>
      <h1>Choose a leads file</h1>
      <p className="muted">Preview before adding anyone to {org.name}. The original file stays unchanged.</p>
    </div>
    <section className={'setup-drop' + (drag ? ' is-drag' : '')}
      onDragOver={e => {e.preventDefault();setDrag(true);}}
      onDragLeave={() => setDrag(false)}
      onDrop={e => {e.preventDefault();setDrag(false);choose(Array.from(e.dataTransfer.files));}}>
      <Upload aria-hidden size={24}/>
      <div><strong>Drop a CSV here</strong>
        <p className="muted">UTF-8 · 10 MiB · Up to 10,000 leads and 60 columns</p></div>
      <button className="primary" disabled={busy} onClick={() => choose()}>
        <FolderOpen size={16}/> {busy ? 'Opening…' : 'Choose CSV…'}
      </button>
    </section>
    <div className="setup-explain">
      <strong>Include a company and either an email or an ID.</strong>
      <p>Add a brief, cost and proposed price in USD to prepare drafts. Leave credentials out. Your file stays in this workspace until you import or discard it.</p>
    </div>
    <div className="between">
      <button className="ghost" disabled={busy} onClick={() => go('home')}><ArrowLeft size={16}/> Back to Home</button>
      <button disabled={busy} onClick={() => act(async () => {
        if (await run('file.template')) notify('Blank leads template saved.');
      })}><Download size={16}/> Get template</button>
    </div>
    <ImportHistory {...{org,run,go,busy,act,notify}}/>
  </div>;
}

function Mapping({draft, mapping, setMapping, dateFormat, setDateFormat, busy, preview, choose, discard}) {
  const used = Object.values(mapping).filter(i => i >= 0);
  const issue = mapping.company < 0 ? 'Match a column to Company.'
    : mapping.contact < 0 && mapping.externalId < 0 ? 'Match an Email or External ID to identify each lead.'
    : used.length !== new Set(used).size ? 'Use each column only once.' : '';
  return <div className="stack">
    <div className="between">
      <div><h1>Match columns</h1><p className="muted">{draft.name} · {count(draft.rowCount,'row')} · USD</p></div>
      <button disabled={busy} onClick={() => choose()}>Change file…</button>
    </div>
    <div className="setup-map">
      <div className="setup-map-head muted" aria-hidden><span>Lead field</span><span>CSV column</span><span>First lead</span></div>
      {Object.entries(captions).map(([key,title]) => <div key={key}>
        <label htmlFor={'match-'+key}>{title}</label>
        <select id={'match-'+key} value={mapping[key]} disabled={busy}
          onChange={e => setMapping({...mapping,[key]:Number(e.target.value)})}>
          <option value={-1}>Ignore</option>
          {draft.headers.map((h,i) => <option key={i} value={i}>{i+1} · {h}</option>)}
        </select>
        <span className="setup-cell">{draft.sample[mapping[key]] || '—'}</span>
      </div>)}
    </div>
    {mapping.due >= 0 && <label className="row">Date format
      <select value={dateFormat} disabled={busy} onChange={e => setDateFormat(e.target.value)}>
        {['YYYY-MM-DD','DD/MM/YYYY','MM/DD/YYYY'].map(f => <option key={f}>{f}</option>)}
      </select>
    </label>}
    <p className="muted">Only matched columns are imported. Blank cells keep saved values. Preview saves your matches for this file.</p>
    {issue && <div className="notice" role="status">{issue}</div>}
    <div className="between">
      <button className="ghost" disabled={busy} onClick={discard}>Discard file</button>
      <div className="row">
        <button disabled={busy} onClick={() => {setMapping(draft.mapping);setDateFormat(draft.dateFormat);}}>Reset matches</button>
        <button disabled={busy || !!issue} className="primary" onClick={preview}>
          {busy ? 'Checking…' : 'Preview ' + count(draft.rowCount,'row')} <ArrowRight size={16}/>
        </button>
      </div>
    </div>
  </div>;
}

function LeadRow({item, busy, resolve, selected}) {
  const {input,current,row,status,differences} = item;
  const [fields, setFields] = useState(selected || []);
  const values = item.effective || input;
  return <details className={'setup-lead setup-lead-'+status} open={status === 'conflict' || undefined}>
    <summary>
      <span className="muted">#{row}</span><span>{values?.company || 'Row issue'}</span>
      <span className="setup-prices">{values && display('price',values.price)}</span>
      <strong>{labels[status]}</strong>
    </summary>
    <div className="stack">
      {item.reason && <span>{item.reason}</span>}
      {differences && status !== 'conflict' && <div className="between">
        {status === 'update' && <strong>Replacing {Object.keys(item.patch).map(k => captions[k]).join(', ')}</strong>}
        <button disabled={busy} onClick={() => resolve(row,null)}>Change choices</button>
      </div>}
      {status === 'conflict' && <>
        <strong>Check changes to the saved lead</strong>
        <p className="muted">Check the fields you want to replace. Unchecked fields keep the saved value.</p>
        {differences.map(field => <label className="setup-check" key={field}>
          <input type="checkbox" checked={fields.includes(field)} disabled={busy}
            onChange={e => setFields(e.target.checked ? [...fields,field] : fields.filter(f => f !== field))}/>
          <span>{captions[field]} <span className="muted"> · {display(field,current[field])}</span> → {display(field,input[field])}</span>
        </label>)}
        <div className="row">
          <button disabled={busy} onClick={() => {setFields([]);resolve(row,[]);}}>Keep saved lead</button>
          <button className="primary" disabled={!fields.length || busy} onClick={() => resolve(row,fields)}>Use checked values</button>
        </div>
      </>}
      {values && <dl className="setup-data">{Object.keys(captions).map(key => <React.Fragment key={key}>
        <dt>{captions[key]}</dt><dd>{display(key,values[key])}</dd>
      </React.Fragment>)}</dl>}
    </div>
  </details>;
}

function Review({preview, draft, busy, resolve, selections, commit, back, run, act}) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const issues = preview.rows.filter(item => ['rejected','skipped'].includes(item.status))
    .map(({row,reason}) => ({row,reason}));
  const accepted = preview.added + preview.updated;
  const subset = preview.rows.filter(item => filter === 'all' || item.status === filter);
  const last = Math.max(0,Math.ceil(subset.length / 20)-1);
  const shown = Math.min(last,page);
  const disabled = busy || !accepted || !!preview.conflicts;
  return <div className="stack">
    <div>
      <h1>Check the import</h1>
      <p className="muted">{draft.name} · No leads saved yet</p>
    </div>
    <div className="setup-counts" role="status">
      {Object.entries({new:preview.added,update:preview.updated,skipped:preview.skipped,
        rejected:preview.rejected,conflict:preview.conflicts}).map(([key,n]) => n || filter === key ?
        <button key={key} aria-pressed={filter === key} disabled={busy}
          onClick={() => {setPage(0);setFilter(key === filter ? 'all' : key);}}>
          {n} {key === 'conflict' ? 'to review' : key === 'update' ? 'updates' : labels[key].toLowerCase()}
        </button> : null)}
    </div>
    <span className="muted">Matches use external ID or company and email. Expand a row to check its values.</span>
    {!!preview.conflicts && <div role="status" className="notice">Resolve {preview.conflicts} {preview.conflicts === 1 ? 'match' : 'matches'} before importing.</div>}
    <div className="setup-rows">
      {!subset.length && <button onClick={() => {setPage(0);setFilter('all');}}>Show all rows</button>}
      {subset.slice(shown*20,shown*20+20).map(item => <LeadRow key={item.row} item={item} selected={selections[item.row]} busy={busy} resolve={resolve}/>)}
    </div>
    {!!last && <div className="between">
      <button disabled={!shown} onClick={() => setPage(shown-1)}>Previous</button>
      <span>Page {shown+1} of {last+1}</span>
      <button disabled={shown === last} onClick={() => setPage(shown+1)}>Next</button>
    </div>}
    {!!issues.length && <div className="between">
      <span className="muted">{count(issues.length,'row')} excluded. The report includes row numbers and reasons only.</span>
      <button disabled={busy} onClick={() => act(() => run('file.errors',{rows:issues}))}><Download size={16}/> Save error report…</button>
    </div>}
    <div className="setup-explain">
      <strong>{accepted ? 'Next, set up proposal drafts' : 'No changes to import'}</strong>
      <p>{accepted ? 'Check the model before any lead details are shared. Choose Import only to stop after saving the leads.'
        : 'Check your matches or choose another file.'}</p>
    </div>
    <div className="between">
      <button className="ghost" disabled={busy} onClick={back}><ArrowLeft size={16}/> Edit matches</button>
      <div className="row">
        <button disabled={disabled} onClick={() => commit(false)}>Import only</button>
        <button disabled={disabled} className="primary" onClick={() => commit(true)}>
          Import {count(accepted,'lead')} <ArrowRight size={16}/>
        </button>
      </div>
    </div>
  </div>;
}

function ImportLeads({org,go,run,notify}) {
  const {act,busy,error,setError} = useAction();
  const draft = org.importDraft;
  const [mapping, setMapping] = useState(draft?.config?.mapping ?? draft?.mapping);
  const [dateFormat, setDateFormat] = useState(draft?.config?.dateFormat ?? draft?.dateFormat);
  const [selections, setSelections] = useState(draft?.config?.resolutions || {});
  const [preview, setPreview] = useState(null);
  const section = useRef();
  useEffect(() => { section.current?.focus(); }, [draft?.id,!!preview]);
  const choose = files => act(async () => {
    let source;
    if (files) {
      if (files.length !== 1 || !/\.csv$/i.test(files[0].name)) throw Error('Drop a single CSV file.');
      if (files[0].size > 10 * 1024 * 1024) throw Error('Choose a CSV under 10 MiB.');
      source = {name:files[0].name,text:await files[0].text()};
    } else source = await run('file.csv');
    if (!source) return;
    const staged = await run('import.stage', {...source,replaceId:draft?.id});
    setMapping(staged.mapping);
    setDateFormat(staged.dateFormat);
    setSelections({});
    setPreview(null);
  });
  const check = resolutions => act(async () => {
    const result = await run('import.preview',{id:draft.id,mapping,dateFormat,resolutions});
    setSelections(resolutions);
    setPreview(result);
  });
  const commit = withDrafts => act(async () => {
    const receipt = await run('import.commit',{id:draft.id,token:preview.token});
    notify(count(receipt.leadIds.length,'lead') + ' saved. No work has started.');
    if (withDrafts) go('connect',receipt.id);
    else go('leads');
  });
  const discard = () => act(async () => {
    await run('import.discard',{id:draft.id});
    setPreview(null);
    setSelections({});
  });
  return <section className="page stack setup-import" tabIndex={-1} ref={section} aria-label="Import leads" aria-busy={busy}>
    {error && <div className="notice setup-error between" role="alert">
      {error}
      {draft && <button disabled={busy} onClick={() => check({})}>Refresh preview</button>}
    </div>}
    {!draft ? <FileChoice {...{org,go,run,busy,choose,act,notify}}/> :
      preview ? <Review {...{preview,draft,busy,commit,run,act,selections}}
        back={() => {setPreview(null);setError('');}}
        resolve={(row,fields) => {
          const next = {...selections};
          if (fields === null) delete next[row];
          else next[row] = fields;
          check(next);
        }}/> :
      <Mapping {...{draft,busy,choose,discard}}
        mapping={mapping || draft.mapping} dateFormat={dateFormat || draft.dateFormat}
        setMapping={value => {setSelections({});setMapping(value);}}
        setDateFormat={value => {setSelections({});setDateFormat(value);}}
        preview={() => check(selections)}/>}
  </section>;
}

export function Setup(props) {
  const {route,org,go} = props;
  if (route.view === 'import' && org?.sample) return <section className="narrow stack">
    <LockKeyhole size={23}/><h1>Your files stay separate</h1>
    <p className="muted">The example only uses fictional leads. Start a workspace to import your own.</p>
    <div><button className="primary" onClick={() => go('setup')}>Set up my workspace</button></div>
  </section>;
  if (route.view === 'import' && org) return <ImportLeads key={org.id} {...props}/>;
  return <Welcome key={org?.id || 'fresh'} {...props}/>;
}
