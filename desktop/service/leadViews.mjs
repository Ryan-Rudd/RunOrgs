// The list and its persisted presets share one closed set of field identifiers.
export const leadColumns = {
  company:'Company', contact:'Email', due:'Due date', price:'Proposed price',
  cost:'Cost', externalId:'Lead ID', brief:'Brief', source:'Source'
}
export const leadSorts = {Recent:'Recently updated', Company:'Company', Due:'Due date', Price:'Proposed price'}
export const leadStatuses = ['Active','Suppressed','Archived']
export const defaultLeadView = {
  query:'', filter:'', sort:'Recent', descending:true, columns:['company','contact','due','price']
}
export const pageSize=25
export const ruleLimit=20
export const selectionLimit=10000
export const leadValue = (lead,key)=>key==='externalId' ? lead.externalId || lead.id : lead[key]
export const fieldType = field=>field==='due' ? 'date' : ['price','cost'].includes(field) ? 'number' : 'text'
const comparisons = {
  text:{contains:'contains',equals:'equals',blank:'is blank'},
  date:{equals:'is on',less:'before',greater:'after',range:'between',blank:'is blank'},
  number:{equals:'equals',less:'less than',greater:'more than',range:'between',blank:'is blank'}
}
export const operations = field=>comparisons[fieldType(field)]
const missing = v=>v == null || v === ''
const fold = s=>s.normalize('NFKC').trim().toLowerCase()
const textOK = s=>typeof s==='string' && s.length<=160 && !/[\x00-\x1f]/.test(s)
function typedValue(field,input) {
  if (!textOK(input) || !input.trim()) throw Error('Enter a value or choose “is blank”.')
  const value=input.trim()
  if (fieldType(field)==='date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0,10)!==value) throw Error('Choose a valid calendar date.')
    return value
  }
  if (fieldType(field)==='number') {
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) throw Error('Enter a USD amount between 0 and 999,999.99.')
    const [whole,fraction='']=value.split('.')
    return Number(whole)*100+Number(fraction.padEnd(2,'0'))
  }
  return fold(value)
}

// Save only display values, never candidate records, code or computed expressions.
export function validateRule(rule) {
  const {field,op,value,end}=rule || {}
  if (typeof field!=='string' || !Object.hasOwn(leadColumns,field)) throw Error('Choose a field.')
  if (typeof op!=='string' || !Object.hasOwn(operations(field),op)) throw Error('Choose a comparison.')
  if (op==='blank') return {field,op}
  const start=typedValue(field,value)
  if (op!=='range') return {field,op,value:value.trim()}
  if (typedValue(field,end)<start) throw Error('Start must precede end.')
  return {field,op,value:value.trim(),end:end.trim()}
}

export function viewCriteria({query,filter,sort,descending,columns,rules=[]}) {
  if (!textOK(query) || (filter !== '' && !leadStatuses.includes(filter)) ||
      typeof sort !== 'string' || !Object.hasOwn(leadSorts,sort) || typeof descending !== 'boolean')
    throw Error('Check the search, status and sort order before saving.')
  if (!Array.isArray(columns) || columns[0] !== 'company' || columns.length > Object.keys(leadColumns).length ||
      new Set(columns).size !== columns.length ||
      !columns.every(k=>typeof k === 'string' && Object.hasOwn(leadColumns,k)))
    throw Error('Keep Company first and choose each column only once.')
  if (!Array.isArray(rules) || rules.length>ruleLimit) throw Error('Choose up to 20 filters.')
  const criteria={query:query.trim(),filter,sort,descending,columns:[...columns]}
  if (rules.length) criteria.rules=Array.from(rules,validateRule)
  return criteria
}

function predicate({field,op,value,end}) {
  if (op==='blank') return lead=>missing(leadValue(lead,field))
  const start=typedValue(field,value)
  const stop=op==='range' && typedValue(field,end)
  return lead=>{
    const raw=leadValue(lead,field)
    if (missing(raw)) return false
    const actual=fieldType(field)==='text' ? fold(String(raw)) : raw
    switch (op) {
      case 'contains': return actual.includes(start)
      case 'equals': return actual===start
      case 'less': return actual<start
      case 'greater': return actual>start
      case 'range': return actual>=start && actual<=stop
      default: return false
    }
  }
}

// Always resolve against the current company. A saved view holds no customer snapshots.
export function filterLeads(leads,{query,filter,sort,descending,rules=[]},companyId) {
  const term=fold(query)
  // A pasted link only locates a row. It never changes company or runs a command.
  const link=/^runorgs:\/\/([\w:-]+)\/leads\/([\w:-]+)$/.exec(query.trim())
  if (term.startsWith('runorgs:') && (!link || link[1]!==companyId)) return []
  const matches=l=>link ? l.id===link[2] || l.mergedIds?.includes(link[2])
    : !term || fold([l.company,l.contact,l.externalId,l.id,l.source,l.brief,...(l.mergedIds || []),
        ...(l.mergedExternalIds || [])].join(' ')).includes(term)
  const tests=rules.map(predicate)
  const value = {
    Recent:l=>l.updatedAt || l.createdAt, Company:l=>l.company, Due:l=>l.due, Price:l=>l.price
  }[sort]
  return leads.filter(l=>
    (filter==='Archived' ? l.archived : !l.archived && (!filter || (l.suppressed ? 'Suppressed' : 'Active')===filter)) &&
    matches(l) && tests.every(test=>test(l))
  ).sort((a,b)=>{
    const x = value(a), y = value(b)
    const order=missing(x) || missing(y) ? Number(missing(x))-Number(missing(y))
      : (descending ? -1 : 1) * (sort === 'Price' ? x-y : x.localeCompare(y))
    return order || a.id.localeCompare(b.id)
  })
}

// Keep an earlier version frozen, including when “Select page” adds other rows.
export function selectRows(selection,rows,checked) {
  const next=new Map(selection)
  for (const row of rows) {
    if (!checked) next.delete(row.id)
    else if (!next.has(row.id)) next.set(row.id,{id:row.id,version:row.version})
  }
  if (next.size>selectionLimit) throw Error('Narrow the list to 10,000 leads or fewer.')
  return next
}

export function selectionState(selection,rows) {
  const current=[], stale=new Set(selection.keys())
  for (const row of rows) {
    if (!selection.has(row.id) || selection.get(row.id).version!==row.version) continue
    current.push(row)
    stale.delete(row.id)
  }
  return {current,stale}
}
