import {moduleCatalog} from './modules.mjs'

// Imported by both the renderer and the main process. The renderer filters
// locally. The service re-resolves the reference in the unlocked company.
export const viewNameLimit = 48
export const queryLimit = 240
export const pageSize = 50
const recentLimit = 8
const moduleNames = {pipeline:'Pipeline',quotes:'Proposals',orders:'Orders',invoices:'Invoices',projects:'Projects',reports:'Reports'}
const recordKinds = {deal:'pipeline',acceptance:'quotes',order:'orders',invoice:'invoices',project:'projects'}
const plain = value => String(value ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()

// Accept one typo in longer names. IDs, dates and numbers require an exact fragment.
function near(a,b) {
  if (b.length<5 || Math.abs(a.length-b.length)>1 || /\p{N}/u.test(a+b)) return false
  if (a.length>b.length) [a,b]=[b,a]
  let i=0
  while(i<a.length && a[i]===b[i]) i++
  if (a.length<b.length) return a.slice(i)===b.slice(i+1)
  return a.slice(i+1)===b.slice(i+1) || (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))
}

function target(kind, row, org) {
  if (!row?.id || row.archived || row.status==='Archived') return
  switch (kind) {
    case 'lead': return {view:'leads',id:row.id}
    case 'quote': return {view:'quote',id:row.id}
    case 'job': return {view:'task',id:row.id}
    case 'employee': return {view:'employee',id:row.id}
    case 'file': return org.sample ? undefined : {view:'files',id:row.id}
    case 'record':
      // People and pay details stay in their dedicated tools.
      if (['hr','payroll'].includes(row.kind)) return
      if (row.kind==='acceptance') return target('quote',org.quotes.find(q=>q.id===row.quoteId),org)
      if (row.kind==='savedReport' && row.status==='Active') return {view:'modules',id:'reports',reportId:row.id}
      if (Object.hasOwn(recordKinds,row.kind)) return {view:'modules',id:recordKinds[row.kind],recordId:row.id}
      if (Object.hasOwn(moduleCatalog,row.kind)) return {view:'modules',id:row.kind,recordId:row.id}
  }
}

const lists = {lead:'leads',quote:'quotes',job:'jobs',employee:'employees',file:'files',record:'records'}
function resolve(org,{kind,id}) {
  if (!Object.hasOwn(lists,kind) || typeof id!=='string') return
  const row=org[lists[kind]]?.find(r=>r.id===id)
  return target(kind,row,org)
}

export function searchCatalog(org) {
  const all = []
  const add = (label,sub,view,id,ref,extra='') => all.push({label,sub,view,id,ref,key:plain(label),
    identifier:plain(ref?.id),search:plain([label,sub,ref?.id,extra].join(' '))})
  for (const item of [
    ['Home','Company overview','home'],['Inbox','Waiting decisions','inbox'],['Work','Assignments and results','work'],
    ['Team','Employees and permissions','team'],['Business','All tools','business'],['Leads','Contacts and CRM','leads'],
    ['Activity','Workspace receipts','activity'],['Settings','Workspace preferences','settings'],
    ['Diagnostics','Preview a local support report','settings','diagnostics'],
    ['Appearance','Theme and alerts','settings','appearance'],['Help','Keyboard shortcuts and support','help']
  ]) add(...item)
  add('App lock','Passphrase and company switching','settings','session')
  if (!org.sample) {
    add('Notifications','Quiet hours and daily briefing','settings','notifications')
    add('Execution host','Check this computer and local services','settings','host')
    add('Install and updates','Check for updates and repair setup','settings','updates')
    add('Repair','Check local components and restore defaults','settings','repair')
    add('Remove app','Uninstall RunOrgs from this computer','settings','uninstall')
    add('Verify backup','Check an encrypted company backup','settings','verify')
    add('Automatic backups','Set a daily backup schedule on this computer','settings','schedule')
    add('Remove backup','Move a verified backup to the trash','settings','remove')
    add('Sign out','Stop company work and lock this device','settings','signout')
    if (org.events?.some(e=>e.type==='restore.done')) add('Check restored data','Confirm file links and saved results','settings','restored')
    add('New assignment','Delegate work','assign')
    add('Import leads','CSV and import history','import')
    add('Local model','Connect Hermes and Ollama','connect')
    add('ERPNext','Read-only connection','erp')
    add('Files','Read access and version history','files')
    add('Usage','Company limits, costs and daily attempts','settings','usage')
    add('Company details','Name, description and workspace ID','settings','identity')
    add('Employee access','Draft limits and permissions','settings','access')
    add('Backups','Encrypted company copy','settings','backup')
    add('Restore a backup','Open a separate company','restore')
    add('Export data','Unencrypted JSON','settings','export')
  }
  for (const [id,title] of Object.entries(moduleNames)) add(title,'Business','modules',id)
  for (const [id,app] of Object.entries(moduleCatalog)) add(app.title,'Business','modules',id)
  for (const [kind,list] of Object.entries(lists)) {
    for (const row of org[list] || []) {
      const route=target(kind,row,org)
      if (!route) continue
      const record=(label,sub,extra)=>add(label,sub,route.view,route.id,{kind,id:row.id},extra)
      switch (kind) {
        case 'lead':
          record(row.company,'Lead'+(row.contact?' · '+row.contact:''),row.externalId)
          all.at(-1).links=[row.id,...(row.mergedIds || [])].map(id=>'runorgs://'+org.id+'/leads/'+encodeURIComponent(id))
          break
        case 'quote': record(row.company+' · '+row.id,'Proposal · '+(row.accepted?'Accepted':row.approved?'Approved':'Draft')+' · v'+row.version); break
        case 'job': record(row.title,'Assignment · '+row.status); break
        case 'employee': record(row.name,'Employee · '+row.role); break
        case 'file': record(row.name,'File · v'+row.version); break
        case 'record': record(row.title,(row.kind==='acceptance'?'Proposal':moduleCatalog[route.id]?.title || moduleNames[route.id])+' · '+row.status); break
      }
    }
  }
  return all
}

export function matchSearch(all,query) {
  if (/^runorgs:/i.test(query.trim())) return all.filter(item=>item.links?.includes(query.trim()))
  const words=plain(query)
  if (!words) return query.trim() ? [] : all.filter(r=>!r.ref).slice(0,10)
  const tokens=words.split(' ')
  const ranks=[[],[],[],[],[],[]]
  for (const item of all) {
    if (item.identifier===words) ranks[0].push(item)
    else if (item.key===words) ranks[1].push(item)
    else if (item.key.startsWith(words)) ranks[2].push(item)
    else if (item.key.includes(words)) ranks[3].push(item)
    else if (tokens.every(t=>item.search.includes(t))) ranks[4].push(item)
    else if (tokens.every(t=>item.search.includes(t)||item.key.split(' ').some(w=>near(t,w)))) ranks[5].push(item)
  }
  return ranks.flat()
}

const same = (a,b) => a?.kind===b.kind && a.id===b.id

export function recentItems(org,all) {
  return (org.search?.recent || []).slice(0,recentLimit)
    .map(ref=>all.find(item=>same(item.ref,ref))).filter(Boolean)
}

function validate(value,limit) {
  if (typeof value!=='string' || value.length>limit || !value.isWellFormed() || !plain(value) ||
      /[\p{Cc}\u2028-\u202e\u2066-\u2069]/u.test(value)) {
    throw Error(limit===queryLimit ? 'Enter search terms up to 240 characters.' : 'Name this view in up to 48 characters.')
  }
  if (/(?:\b(?:password|passphrase|access[_ -]?token|api[_ -]?key|secret)\s*[:=]|\bsk-[\w-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY|\bbearer\s+\S+)/i.test(value)) {
    throw Error('Remove credentials before saving a view.')
  }
  return value.trim().replace(/\s+/gu,' ').normalize('NFC')
}

// Single-owner, device-local preferences. Neither terms nor visits belong in
// the company activity feed. The portable backup also skips org.search.
export function searchCommand(org,command,data,ctx) {
  const {recent=[],views=[]}=org.search || {}
  if (command==='search.open') {
    const ref={kind:data.kind,id:data.id}
    const route=resolve(org,ref)
    if (!route) throw Error('This item is unavailable. Search again in this company.')
    const rest=recent.filter(r=>!same(r,ref) && resolve(org,r))
    org.search={views,recent:[ref,...rest].slice(0,recentLimit)}
    return route
  }
  if (command==='search.clear') {
    org.search={views,recent:[]}
    return
  }
  if (!['search.save','search.rename','search.replace','search.delete'].includes(command)) throw Error('Unknown search action.')
  const create=command==='search.save'
  const old=create ? null : views.find(v=>v.id===data.id)
  if (!create && (!old || old.version!==data.version)) throw Error('This view changed or was removed. Reopen it in Search.')
  const rest=views.filter(v=>v!==old)
  if (command==='search.delete') {
    org.search={recent,views:rest}
    return
  }
  const name=command==='search.replace' ? old.name : validate(data.name,viewNameLimit)
  const key=s=>s.normalize('NFKC').toLowerCase()
  if (rest.some(v=>key(v.name)===key(name))) throw Error('That view name is already used. Choose a different name.')
  const query=command==='search.rename' ? old.query : validate(data.query,queryLimit)
  const view={id:old?.id || ctx.id(),version:(old?.version || 0)+1,name,query}
  org.search={recent,views:[view,...rest]}
  return view
}
