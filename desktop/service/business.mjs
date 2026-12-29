import { assertExportable, proposalTotals } from './quote.mjs'
import { viewCriteria } from './leadViews.mjs'

// Local records only. These commands have no provider, delivery or ledger path.
const editable = ['company', 'contact', 'brief', 'cost', 'price', 'source', 'due']
const fold = value => String(value ?? '').normalize('NFKC').trim().toLowerCase()
const unavailable = () => { throw new Error('This record is unavailable in the current company.') }
const find = (items, id, kind) => items.find(r => r.id === id && (!kind || r.kind === kind)) ?? unavailable()

function current(record, version) {
  if (record.version !== version) throw new Error('Someone changed this record. Reopen it before saving.')
  return record
}
function text(value, name, max = 120, required = true) {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || (required && !value.trim()) || value.trim().length > max || value.includes('\0')) {
    throw new Error(`Enter ${name} in ${max} characters or fewer.`)
  }
  return value.trim()
}
function money(value, optional = false) {
  if (optional && value == null) return null
  if (!Number.isSafeInteger(value) || value < 0 || value > 99999999) {
    throw new Error('Enter a USD amount between $0 and $999,999.99 with up to two decimals.')
  }
  return value
}
function day(value, optional = false) {
  if (optional && !value) return ''
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new Error('Choose a valid calendar date.')
  }
  return value
}
function leadFields(data, externalId = '') {
  const contact = text(data.contact, 'one email address', 254, !externalId)
  if (contact && !/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(contact)) {
    throw new Error('Enter one complete email address.')
  }
  if (data.currency && data.currency !== 'USD') throw new Error('Only USD lead amounts are supported.')
  if (data.price === 0) throw new Error('Enter a positive proposed price or leave the price blank.')
  return {
    company: text(data.company, 'a company name'), contact, brief: text(data.brief, 'a brief', 4000, false),
    source: text(data.source, 'a source', 500, false), cost: money(data.cost, true), price: money(data.price, true),
    currency: 'USD', due: day(data.due, true)
  }
}
function guardLead(org, id) {
  if (org.leads.some(l=>l.id===id && l.archived)) throw Error('Restore this lead before editing.')
  if (org.jobs.some(j => ['queued', 'running', 'stopping'].includes(j.status) && j.leadIds?.includes(id))) {
    throw new Error('This lead is in active work. Wait for it to finish or stop the assignment first.')
  }
  if (org.quotes.some(q => q.leadId === id && q.accepted)) {
    throw new Error('This lead has an accepted proposal. Preserve its original terms.')
  }
}
function saveLead(org, data, ctx, merging = false) {
  const existing = data.id ? current(find(org.leads, data.id), data.version) : null
  if (existing) guardLead(org, existing.id)
  const changes = leadFields(data, existing?.externalId)
  const other = merging ? current(find(org.leads, data.otherId), data.otherVersion) : null
  if (other) {
    if (!existing || other === existing) throw new Error('Choose a different lead to merge.')
    guardLead(org, other.id)
    if (other.customerId || org.drafts?.['business.lead.'+other.id] || org.employees?.some(e=>e.access?.leadIds?.includes(other.id)) ||
        org.quotes.some(q => q.leadId === other.id) || org.records.some(r => r.leadId === other.id) ||
        org.jobs.some(j => j.leadIds?.includes(other.id))) {
      throw new Error('The second lead has linked work. Keep that lead as the original or leave both separate.')
    }
  }
  if (changes.contact && org.leads.some(r => r !== existing && r !== other &&
      fold(r.company) === fold(changes.company) && fold(r.contact) === fold(changes.contact))) {
    throw new Error('A matching company and email already exist. Open the saved lead to review it.')
  }

  if (existing && !other && editable.every(k => existing[k] === changes[k])) return existing
  const target = existing || {id: ctx.id(), version: 0, externalId: '', createdAt: ctx.now, suppressed: false}
  if (existing) {
    const { history = [], ...before } = existing
    target.history = [...history, {at: ctx.now, before, merged: other || undefined}]
  }
  if (other) {
    target.suppressed = !!(target.suppressed || other.suppressed)
    target.mergedIds = [...(target.mergedIds || []), other.id, ...(other.mergedIds || [])]
    target.mergedExternalIds = [...(target.mergedExternalIds || []), other.externalId, ...(other.mergedExternalIds || [])].filter(Boolean)
    org.leads.splice(org.leads.indexOf(other), 1)
  }
  Object.assign(target, changes, {version: target.version + 1, updatedAt: ctx.now})
  if (!existing) org.leads.push(target)
  for (const q of org.quotes.filter(q => q.leadId === target.id)) {
    if (q.approved) ctx.event('quote.invalidated', 'Lead changed. Review fresh evidence before approval.', q.id)
    q.approved = false
    q.approvedAt = null
    q.approvedVersion = null
  }
  ctx.event(other ? 'lead.merged' : 'lead.saved', `${target.company} · Lead ${other ? 'merged' : 'saved'} · v${target.version}.`, target.id)
  return target
}

// Pin each selected lead and its proposal approvals. Applying the reviewed set
// is a single store transaction. Recheck before editing even the first row.
function batchDue(org,data,ctx) {
  const due=day(data.due)
  if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length>10000 ||
      new Set(data.rows.map(r=>r.id)).size!==data.rows.length) throw Error('Select up to 10,000 distinct leads.')
  const leads=new Map(org.leads.map(l=>[l.id,l]))
  const quotes=new Map()
  for (const q of org.quotes) {
    if (!quotes.has(q.leadId)) quotes.set(q.leadId,[])
    quotes.get(q.leadId).push(q)
  }
  const unavailable=new Set(org.jobs.filter(j=>['queued','running','stopping'].includes(j.status)).flatMap(j=>j.leadIds || []))
  const eligible=[], excluded=[]
  for (const row of data.rows) {
    const lead=leads.get(row.id), related=quotes.get(row.id)||[]
    const proof=JSON.stringify([due,lead?.contextVersion,lead?.suppressed,related.map(q=>[q.id,q.version,!!q.approved,q.approvedAt])])
    const reason=!lead || row.version!==lead.version ? 'Changed or missing' :
      lead.archived ? 'Archived' : unavailable.has(row.id) ? 'Active work' :
      related.some(q=>q.accepted) ? 'Accepted proposal' :
      org.drafts?.['business.lead.'+row.id] || related.some(q=>org.drafts?.['quote.'+q.id]) ? 'Unfinished edits' :
      due===lead.due ? 'Date unchanged' : data.apply && row.proof!==proof ? 'Proposal or date changed' : ''
    const item={id:row.id,company:lead?.company || 'Unavailable'}
    if (reason) excluded.push({...item,reason})
    else eligible.push({...item,version:lead.version,due:lead.due||'',quotes:related.length,proof})
  }
  if (!data.apply) return {eligible,excluded}
  if (data.confirmed!==true || excluded.length) throw Error('Selection changed. Review the batch again. No dates changed.')
  for (const row of eligible) {
    const lead=leads.get(row.id)
    const {history=[],...before}=lead
    lead.history=[...history,{at:ctx.now,before}]
    Object.assign(lead,{due,updatedAt:ctx.now,version:lead.version+1})
    for (const q of quotes.get(row.id)||[]) {
      if (q.approved) ctx.event('quote.invalidated','Due date changed. Review fresh evidence before approval.',q.id)
      Object.assign(q,{approved:false,approvedAt:null,approvedVersion:null})
    }
    ctx.event('lead.saved',lead.company+' · Due '+due+' · v'+lead.version+'.',lead.id)
  }
  return {changed:eligible.map(({id,company,version})=>({id,company,version:version+1,due}))}
}

function leadContext(org,data,ctx) {
  const l=current(find(org.leads,data.id),data.version)
  if ((l.contextVersion || 0)!==data.contextVersion) throw Error('Lead links changed. Reopen this lead.')
  const {action}=data
  if (data.confirmed!==true) throw Error('Review this change first.')
  if (l.archived && action!=='restore') throw Error('Restore this lead first.')
  let message
  if (action==='archive') {
    guardLead(org,l.id)
    if (org.quotes.some(q=>q.leadId===l.id) || org.drafts?.['business.lead.'+l.id] ||
        org.records.some(r=>r.kind==='deal' && r.leadId===l.id && !['Lost','Won'].includes(r.status)))
      throw Error('This lead has proposals, unfinished edits or an open opportunity. Keep it active.')
    l.archived=true
    message='Lead archived. Its history stays available.'
  } else if (action==='restore' && l.archived) {
    if (org.leads.some(r=>r!==l && !r.archived && ((r.externalId && fold(l.externalId)===fold(r.externalId)) ||
        (r.contact && fold(l.company)===fold(r.company) && fold(l.contact)===fold(r.contact)))))
      throw Error('A matching active lead exists. Review it before restoring.')
    l.archived=false
    message='Lead restored. Marketing preferences unchanged.'
  } else if (action==='attach') {
    const file=current(find(org.files || [],data.fileId),data.fileVersion)
    if (file.archived || !Number.isInteger(data.line) || data.line<1 || !file.text.split(/\r\n?|\n/)[data.line-1]?.trim())
      throw Error('Choose a nonempty line in a current file.')
    l.sourceLink={id:file.id,version:file.version,line:data.line}
    message='Private source linked. Employee access unchanged.'
  } else if (action==='detach' && l.sourceLink) {
    delete l.sourceLink
    message='Private source link removed. File retained.'
  } else if (action==='createCustomer' || action==='linkCustomer') {
    if (l.customerId) throw Error('This lead already has a customer.')
    let customer
    if (action==='createCustomer') {
      if (org.records.some(r=>r.kind==='customer' && (fold(l.company)===fold(r.company) ||
          l.contact && fold(l.contact)===fold(r.contact)))) throw Error('Review and link the matching customer first.')
      customer=saveRecord(org,ctx,'customer',{leadId:l.id,company:l.company,contact:l.contact,title:l.company,status:'Local'})
    } else {
      customer=current(find(org.records,data.customerId,'customer'),data.customerVersion)
    }
    l.customerId=customer.id
    message='Linked local customer · '+customer.company+'.'
  } else throw Error('Reopen the current lead and try again.')
  l.contextVersion=(l.contextVersion || 0)+1
  ctx.event('lead.'+action,message,l.id)
  return {id:l.id,message}
}
function saveRecord(org, ctx, kind, fields, previous) {
  const record = previous || {id: ctx.id(), kind, createdAt: ctx.now, version: 0, history: []}
  if (previous) {
    const { history, times, amendments, assignments, receipts, deposits, credits, ...snapshot } = previous
    history.push(snapshot)
  }
  Object.assign(record, fields, {version: record.version + 1, updatedAt: ctx.now})
  if (!previous) org.records.push(record)
  ctx.event(`business.${kind}`, `${record.title} · ${record.status} · Local record v${record.version}.`, record.id)
  return record
}

function commitBusiness(org, command, data, ctx) {
  switch (command) {
    case 'business.lead':
      return saveLead(org, data, ctx)
    case 'business.merge': {
      const first = current(find(org.leads, data.id), data.version)
      const other = current(find(org.leads, data.otherId), data.otherVersion)
      if (!Array.isArray(data.fields) || data.fields.some(k => !editable.includes(k))) {
        throw new Error('Choose the fields to keep.')
      }
      const values = Object.fromEntries(editable.map(k => [k, data.fields.includes(k) ? other[k] : first[k]]))
      return saveLead(org, {
        ...values, id: first.id, version: first.version, otherId: other.id, otherVersion: other.version
      }, ctx, true)
    }
    case 'business.suppress': {
      const lead = current(find(org.leads, data.id), data.version)
      // Suppression is monotonic and separate from the proposal's evidence version.
      if (!lead.suppressed) {
        lead.suppressed = true
        lead.suppressedAt = ctx.now
        ctx.event('lead.suppressed', `${lead.company} · Marketing outreach suppressed.`, lead.id)
      }
      return lead
    }
    case 'business.deal': {
      const previous = data.id ? current(find(org.records, data.id, 'deal'), data.version) : null
      const lead = find(org.leads, data.leadId)
      if (lead.archived) throw Error('Restore this lead before qualification.')
      if (previous && previous.leadId !== lead.id) throw new Error('An opportunity cannot change customers.')
      if (data.stage !== 'Lost' && org.records.some(r => r !== previous && r.kind === 'deal' && r.leadId === lead.id && r.status !== 'Lost')) {
        throw new Error('Open the existing opportunity for this lead.')
      }
      const status = data.stage
      if (!['Qualified', 'Proposal', 'Won', 'Lost'].includes(status) ||
          (!previous && status !== 'Qualified')) throw new Error('Start with a qualified opportunity.')
      if (previous && ['Won', 'Lost'].includes(previous.status) && status !== 'Qualified') {
        throw new Error('Reopen the opportunity before making changes.')
      }
      if (!Number.isInteger(data.probability) || data.probability < 0 || data.probability > 100) {
        throw new Error('Enter a whole percentage from 0 to 100.')
      }
      const value = money(data.value)
      const accepted = org.records.find(r => r.kind === 'acceptance' && r.leadId === lead.id && r.total === value)
      if (status === 'Won' && !accepted) throw new Error('Record acceptance of a proposal for this amount first.')
      return saveRecord(org, ctx, 'deal', {
        leadId: lead.id, company: lead.company, title: lead.company, status, owner: text(data.owner, 'a salesperson'),
        currency: 'USD', value, probability: status === 'Won' ? 100 : status === 'Lost' ? 0 : data.probability,
        reason: text(data.reason, 'a reason', 500), acceptanceId: status === 'Won' ? accepted.id : null
      }, previous)
    }
    case 'business.accept':
    case 'business.order': {
      const quote = current(find(org.quotes, data.id), data.version)
      const accepting = command === 'business.accept'
      const acceptance = org.records.find(r => r.kind === 'acceptance' && r.quoteId === quote.id && r.quoteVersion === quote.version)
      const prior = accepting ? acceptance : org.records.find(r => r.kind === 'order' && r.quoteId === quote.id && r.quoteVersion === quote.version)
      if (prior) {
        if (accepting && (prior.evidence !== data.evidence?.trim() || prior.date !== data.date)) {
          throw new Error('Acceptance already recorded. Review the saved evidence.')
        }
        return prior
      }
      if (!accepting && !acceptance) throw new Error('Record customer acceptance of this exact proposal first.')
      if (org.drafts?.['quote.' + quote.id]) throw new Error('Finish reviewing the unsaved proposal changes first.')
      assertExportable(quote, org)
      if (!quote.approved || quote.currency !== 'USD' || !quote.price) throw new Error('Review and approve a USD proposal first.')
      const lead = find(org.leads, quote.leadId)
      const totals=proposalTotals(quote)
      if (!Number.isSafeInteger(totals.total) || totals.total<=0) throw Error('Review the exact proposal total.')
      const base = {company: lead.company, leadId: lead.id, quoteId: quote.id, quoteVersion: quote.version,
        total: totals.total, totals, currency: quote.currency, description: quote.brief}
      if (accepting) {
        const date = day(data.date)
        if (date > ctx.now.slice(0, 10)) throw new Error('Acceptance cannot be in the future.')
        if (data.confirmed !== true) throw new Error('Verify the customer accepted this proposal and exact amount.')
        const record = saveRecord(org, ctx, 'acceptance', {
          ...base, title: `Acceptance · ${lead.company}`, status: 'Recorded', date, evidence: text(data.evidence, 'an evidence reference', 500)
        })
        Object.assign(quote, {accepted: true, acceptanceId: record.id, acceptedAt: ctx.now})
        return record
      }
      if (quote.acceptanceId !== acceptance.id || acceptance.total !== totals.total) {
        throw new Error('Acceptance no longer matches. Check the approved version.')
      }
      return saveRecord(org, ctx, 'order', {
        ...base, title: `Order · ${lead.company}`, status: 'Confirmed', acceptanceId: acceptance.id
      })
    }
    case 'business.invoice':
    case 'business.project': {
      const invoice = command === 'business.invoice'
      const order = find(org.records, invoice ? data.id : data.orderId, 'order')
      if (order.status !== 'Confirmed') throw new Error('Confirm the order first.')
      const kind = invoice ? 'invoice' : 'project'
      const linked = org.records.filter(r => r.kind === kind && r.orderId === order.id)
      const previous = invoice ? linked.find(r=>r.status==='Draft') : data.id ? linked.find(r=>r.id===data.id) : null
      const shared = {orderId: order.id, quoteId: order.quoteId, quoteVersion: order.quoteVersion, leadId: order.leadId, company: order.company}
      if (invoice) {
        current(order, data.version)
        if (previous) {
          if (previous.due !== data.due) throw new Error('This order already has an invoice draft. Open the saved draft.')
          return previous
        }
        if (linked.length) throw Error('Prepare a replacement from the cancelled draft.')
        return saveRecord(org, ctx, kind, {
          ...shared, title: `Invoice · ${order.company}`, total: order.total, currency: order.currency,
          status: 'Draft', description: order.description, due: day(data.due), totals:order.totals,
          receipts: [], reportedPaid: 0, reportedRemaining: order.total, reportedMatched: 0
        })
      }
      if (!data.id && linked.length && data.addTo!==linked[0].id) throw new Error('Open the project already linked to this order.')
      if (linked.some(r=>r.closedAt) || previous?.signedAt || previous?.amendment) throw Error('Review the signed, closed or pending milestone first.')
      if (data.id) current(find(org.records, data.id, 'project'), data.version)
      if (data.id && !previous) throw new Error('A project cannot change orders.')
      if (!['Planned', 'Active', 'Blocked', 'Complete'].includes(data.status)) throw new Error('Choose a project status.')
      let next=data.dependsOn
      const seen=new Set([data.id])
      while (next) {
        if (seen.has(next)) throw Error('Choose a dependency that does not create a cycle.')
        seen.add(next)
        const prerequisite=find(linked,next)
        if (data.status==='Complete' && !prerequisite.signedAt) throw Error('Get sign-off on the prerequisite first.')
        next=prerequisite.dependsOn
      }
      return saveRecord(org, ctx, kind, {
        ...shared, title: text(data.title, 'a project title'), owner: text(data.owner, 'an owner'),
        dependsOn:data.dependsOn || null,
        status: data.status, due: day(data.due), notes: text(data.notes, 'a note', 1000, ['Blocked','Complete'].includes(data.status))
      }, previous)
    }
    default: throw new Error('Unknown business action.')
  }
}

// Recovery copies are uncommitted. Never store approvals, merge choices or confirmations.
const draftFields = {
  lead: editable,
  deal: ['leadId', 'owner', 'value', 'probability', 'reason', 'stage'],
  project: ['title', 'owner', 'status', 'notes', 'due','dependsOn','addTo'],
  invoice: ['due'],
  accept: ['evidence', 'date'],
  receipt: ['amount', 'date', 'reference'],
  matchReceipt: ['statement'],
  correctReceipt: ['reason']
}

function draftKey(type, data) {
  const target = data.id || (type === 'project' ? data.orderId : '') || 'new'
  const sub = ['matchReceipt','correctReceipt'].includes(type) ? '.' + data.receiptId : ''
  return 'business.' + type + '.' + target + sub
}

function stash(org, data, ctx) {
  const {type, id, orderId, version, receiptId, values} = data
  if (!Object.hasOwn(draftFields, type) || !values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('Choose a supported form.')
  }
  let base
  if (type === 'lead') base = id ? find(org.leads, id) : null
  else if (type === 'deal') base = id ? find(org.records, id, 'deal') : null
  else if (type === 'project') {
    const order = find(org.records, orderId, 'order')
    base = id ? find(org.records, id, 'project') : null
    if (base && base.orderId !== order.id) throw new Error('Reopen this project.')
  } else if (type === 'invoice') base = find(org.records, id, 'order')
  else if (type === 'accept') base = find(org.quotes, id)
  else {
    base = find(org.records, id, 'invoice')
    if (type !== 'receipt') find(base.receipts ?? [], receiptId)
  }
  if (base) current(base, version)
  const fields = {}
  for (const key of draftFields[type]) {
    const v = values[key]
    if (v === undefined) continue
    if (typeof v !== 'string' || v.length > 4000 || v.includes('\0')) throw new Error('Shorten the draft field.')
    if (key === 'leadId' && v) find(org.leads, v)
    fields[key] = v
  }
  const drafts = org.drafts ??= {}
  const key = draftKey(type, data)
  if (drafts[key] && drafts[key].version !== version) throw new Error('Review the previous draft before editing.')
  drafts[key] = {
    type, id: base?.id, version: base?.version, orderId: type === 'project' ? orderId : undefined,
    receiptId: ['matchReceipt','correctReceipt'].includes(type) ? receiptId : undefined,
    values: fields, companyId: org.id, updatedAt: ctx.now
  }
  return {key, updatedAt:ctx.now}
}

function projectAction(org,data,ctx) {
  const project=current(find(org.records,data.id,'project'),data.version)
  const group=org.records.filter(r=>r.kind==='project' && r.orderId===project.orderId)
  const {action}=data
  if (project.closedAt) throw Error('This project is closed.')
  if (data.confirmed!==true) throw Error('Check the current milestone before saving.')
  const inProgress = p => p.assignments?.some(id=>{
    const job=org.jobs.find(j=>j.id===id)
    return !job || ['queued','running','stopping'].includes(job.status) || job.journal?.pending
  })
  if (action==='close') {
    if (!Array.isArray(data.milestones) || data.milestones.length!==group.length ||
        group.some(r=>!data.milestones.some(m=>m.id===r.id && m.version===r.version)))
      throw Error('The milestone list changed. Review closeout again.')
    if (group.some(r=>!r.signedAt || r.status!=='Complete' || r.amendment || inProgress(r)))
      throw Error('Complete and sign every milestone, resolve amendments and stop active work before closeout.')
    for (const row of group) saveRecord(org,ctx,'project',{closedAt:ctx.now,status:'Closed'},row)
    ctx.event('project.closed','Project closed. No invoice or payment changed.',project.id)
    return {message:'Project closed. Billing unchanged.'}
  }
  if (project.signedAt) throw Error('Signed milestones are locked. Add a new milestone for additional work.')
  if (project.amendment && !['accept','decline'].includes(action)) throw Error('Resolve the pending amendment first.')
  const update=(patch,message)=>{
    saveRecord(org,ctx,'project',patch,project)
    ctx.event('project.'+action,message,project.id)
    return {message,id:project.id}
  }
  if (action==='time') {
    const date=day(data.date)
    const stamp=clock=>{
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) throw Error('Use a start and end time in UTC.')
      return date+'T'+clock+':00.000Z'
    }
    const start=stamp(data.start), end=stamp(data.end)
    if (start>=end || Date.parse(end)>Date.parse(ctx.now)) throw Error('Enter a past interval ending after its start on the same UTC day.')
    const person=text(data.contributor,'a contributor')
    if (org.records.some(p=>p.kind==='project' && p.times?.some(t=>fold(t.person)===fold(person) && start<t.end && end>t.start)))
      throw Error('This contributor has overlapping time. Check their entries.')
    const entry={id:ctx.id(),start,end,person,minutes:(Date.parse(end)-Date.parse(start))/60000,note:text(data.note,'a work summary',500)}
    return update({times:[...(project.times||[]),entry]},entry.minutes+' minutes logged. Nothing billed.')
  }
  if (action==='amend') {
    if (inProgress(project)) throw Error('Resolve active assignments before changing the scope.')
    const amendment={id:ctx.id(),at:ctx.now,baseVersion:project.version,scope:text(data.scope,'a proposed change',1000),reason:text(data.reason,'a reason',500)}
    return update({amendment},'Internal scope change ready to review. Signed order unchanged.')
  }
  if (action==='accept'||action==='decline') {
    if (!project.amendment || project.amendment.id!==data.amendmentId) throw Error('Review the pending amendment.')
    const accepted=action==='accept'
    const receipt={...project.amendment,accepted,decidedAt:ctx.now}
    return update({amendment:null,amendments:[...(project.amendments || []),receipt],
      ...(accepted ? {internalScope:receipt.scope,status:'Planned'} : {})},accepted?'Internal plan updated. Customer terms unchanged.':'Amendment declined. Plan unchanged.')
  }
  if (action==='sign') {
    if (project.status!=='Complete'||inProgress(project)) throw Error('Complete the milestone and finish its work before sign-off.')
    if (project.dependsOn && !find(group,project.dependsOn).signedAt) throw Error('Check the prerequisite sign-off.')
    return update({signedAt:ctx.now,signedVersion:project.version,evidence:text(data.evidence,'a sign-off reference',500)},
      'Owner recorded sign-off for milestone v'+project.version+'.')
  }
  if (action==='assign') {
    if (project.status==='Complete' || project.dependsOn && !find(group,project.dependsOn).signedAt) throw Error('Review milestone status and prerequisites.')
    const employee=find(org.employees,data.employeeId)
    if (employee.access?.leadIds!==null && !employee.access?.leadIds?.includes(project.leadId))
      throw Error('Choose an employee permitted to work with this customer.')
    const {id}=ctx.createJob({employeeId:employee.id,instruction:text(data.instruction,'instructions',4000),
      requestKey:'milestone:'+project.id+':'+project.version,title:'Milestone · '+project.title,leadIds:[]})
    const job=find(org.jobs,id)
    Object.assign(job,{milestoneId:project.id,milestoneVersion:project.version})
    const result=update({assignments:[...(project.assignments||[]),job.id]},'Written assignment queued. No order terms changed.')
    return {...result,jobId:id}
  }
  throw Error('Choose a project action.')
}

const normalizeRef = ref => fold(ref).replace(/\s+/g,' ')
function activeReceipts(org) {
  return org.records.flatMap(r=>r.kind==='invoice' ? r.receipts || [] :
    r.kind==='order' || (r.kind==='repair' && !r.invoiceId) ? (r.deposits || []).filter(d=>!d.appliedAt) : []
  ).filter(r=>!r.voidedAt)
}
function billingAction(org,data,ctx) {
  const {action}=data
  if (data.confirmed!==true) throw Error('Review the amount and source first.')
  if (['deposit','voidDeposit'].includes(action)) {
    const order=current(find(org.records,data.id,'order'),data.version)
    if (order.status!=='Confirmed'||order.currency!=='USD' || org.records.some(i=>i.kind==='invoice' && i.orderId===order.id && i.status==='Draft') && action==='deposit')
      throw Error('Use deposits only before creating the USD invoice draft.')
    const rows=order.deposits||[]
    if (action==='voidDeposit') {
      const existing=find(rows,data.depositId)
      if (existing.appliedAt || existing.voidedAt) throw Error('Check the linked invoice first.')
      const reason=text(data.reason,'a correction reason',500)
      saveRecord(org,ctx,'order',{deposits:rows.map(d=>d===existing?{...d,voidedAt:ctx.now,reason}:d)},order)
      return {message:'Deposit note removed from allocation. No refund issued.'}
    }
    const amount=money(data.amount), date=day(data.date), reference=text(data.reference,'a receipt reference')
    const reported=rows.filter(r=>!r.voidedAt && !r.appliedAt).reduce((sum,d)=>sum+d.amount,0)
    if (date>ctx.now.slice(0,10)||!amount||amount+reported>order.total) throw Error('Use an existing receipt up to the remaining order amount.')
    if (activeReceipts(org).some(r=>normalizeRef(r.reference)===normalizeRef(reference))) throw Error('This reference is already recorded.')
    const entry={id:ctx.id(),amount,date,reference,deposit:true,recordedAt:ctx.now}
    saveRecord(org,ctx,'order',{deposits:[...rows,entry]},order)
    return {message:'Deposit noted for this order. No payment taken.'}
  }
  const invoice=find(org.records,data.id,'invoice')
  if (action==='replace' && invoice.replacementId) {
    const existing=find(org.records,invoice.replacementId,'invoice')
    if (existing.due!==data.due) throw Error('Open the existing replacement draft.')
    return {message:'Replacement already exists.',invoiceId:existing.id}
  }
  current(invoice,data.version)
  if (invoice.source==='repair' || invoice.repairId) throw Error('Manage repair scope in Repair orders.')
  const order=find(org.records,invoice.orderId,'order')
  if (invoice.currency!=='USD'||order.status!=='Confirmed'||order.total!==invoice.total ||
      order.leadId!==invoice.leadId||order.quoteId!==invoice.quoteId) throw Error('Check the order and draft amount.')
  if (action==='replace' && invoice.status==='Cancelled') {
    if (org.records.some(r=>r.kind==='invoice'&&r.status==='Draft'&&r.orderId===order.id)) throw Error('Review the existing draft first.')
    const due=day(data.due)
    const successor=saveRecord(org,ctx,'invoice',{leadId:order.leadId,orderId:order.id,company:order.company,quoteId:order.quoteId,quoteVersion:order.quoteVersion,
      title:'Invoice · '+order.company,status:'Draft',currency:'USD',total:order.total,totals:order.totals,description:order.description,due,replaces:invoice.id,
      reportedPaid:0,reportedRemaining:order.total,reportedMatched:0,receipts:[]})
    saveRecord(org,ctx,'invoice',{replacementId:successor.id},invoice)
    return {message:'Linked replacement saved. Nothing posted.',invoiceId:successor.id}
  }
  if (invoice.status!=='Draft') throw Error('Open an active draft first.')
  const credit=invoice.credits?.find(r=>!r.voidedAt)
  if (action==='applyDeposit') {
    current(order,data.orderVersion)
    const d=find(order.deposits || [],data.depositId)
    if (d.appliedAt || d.voidedAt || d.amount!==data.amount) throw Error('Check the available deposit first.')
    const result=recordReceipt(org,'receipt',{id:invoice.id,version:invoice.version,amount:d.amount,date:d.date,reference:d.reference,confirmed:true},ctx,d)
    saveRecord(org,ctx,'order',{deposits:order.deposits.map(row=>row===d ? {...d,appliedAt:ctx.now,invoiceId:result.id} : row)},order)
    return {message:'Applied the owner-reported deposit once. No cash moved.'}
  }
  const reason=text(data.reason,'a correction reason',500)
  let patch
  if (action==='credit') {
    const amount=money(data.amount)
    if (credit || !amount || amount>(invoice.reportedRemaining??invoice.total)) throw Error('Review existing credit drafts and the remaining basis.')
    patch={credits:[...(invoice.credits||[]),{id:ctx.id(),amount,reason,at:ctx.now,version:invoice.version}]}
  } else if (action==='voidCredit' && credit?.id===data.creditId && credit) {
    patch={credits:invoice.credits.map(c=>c===credit ? {...c,voidedAt:ctx.now,voidReason:reason}:c)}
  } else if (action==='cancel') {
    if (credit || invoice.receipts?.some(r=>!r.voidedAt)) throw Error('Resolve payment notes and any credit draft before cancellation.')
    patch={status:'Cancelled',cancelledAt:ctx.now}
  } else if (action==='due') {
    if (data.due===invoice.due) throw Error('Choose a new due date.')
    patch={due:day(data.due)}
  } else throw Error('Choose an available draft correction.')
  saveRecord(org,ctx,'invoice',{...patch,reason},invoice)
  ctx.event('invoice.'+action,'Draft change · '+reason+'. No posting or refund.',invoice.id)
  return {message:'Local draft updated. No posting, refund or delivery.'}
}

// These are annotations against draft amounts. No bank access, settlement or posting.
function recordReceipt(org, type, data, ctx, deposit) {
  const invoice = find(org.records, data.id, 'invoice')
  if (invoice.status !== 'Draft' || invoice.currency !== 'USD') throw new Error('Select a local USD invoice draft.')
  if (data.confirmed !== true) throw new Error('Confirm the reference and amount before recording this note.')
  const rows = invoice.receipts || []
  const active = activeReceipts(org).filter(r=>r!==deposit)
  const normalize=normalizeRef
  let next
  if (type === 'receipt') {
    const reference = text(data.reference, 'a receipt reference')
    const date = day(data.date)
    if (date > ctx.now.slice(0,10)) throw new Error('Receipt date cannot be in the future.')
    const amount = money(data.amount)
    if (!amount) throw new Error('Enter an amount greater than zero.')
    const duplicate = active.find(r=>normalize(r.reference) === normalize(reference))
    if (duplicate) {
      if (rows.includes(duplicate) && duplicate.date === date && duplicate.amount === amount) return invoice
      throw new Error('That receipt reference has already been used. Check the existing entry.')
    }
    current(invoice,data.version)
    next = [...rows, {id:ctx.id(),reference,date,amount,recordedAt:ctx.now,...(deposit?{deposit:true,depositId:deposit.id}:{})}]
  } else {
    const row = find(rows,data.receiptId)
    if (row.voidedAt) throw new Error('This receipt was already corrected.')
    let patch
    if (type === 'matchReceipt') {
      const statement = text(data.statement, 'a statement line reference')
      if (normalize(row.statement) === normalize(statement)) return invoice
      if (row.statement) throw new Error('This receipt already has a match. Correct the entry first.')
      if (active.some(r=>normalize(r.statement) === normalize(statement))) {
        throw new Error('That statement line is already matched to another receipt.')
      }
      patch = {statement,matchedAt:ctx.now}
    } else {
      patch = {voidedAt:ctx.now,reason:text(data.reason,'a correction reason',500)}
    }
    current(invoice,data.version)
    next = rows.map(r=>r.id === row.id ? {...r,...patch} : r)
  }
  const applied = next.filter(r=>!r.voidedAt)
  const reportedPaid = applied.reduce((sum,r)=>sum+r.amount,0)
  const reportedMatched = applied.filter(r=>r.statement).reduce((sum,r)=>sum+r.amount,0)
  const reportedRemaining = invoice.total - reportedPaid
  if (reportedRemaining < 0) throw new Error('Reported amount exceeds the remaining draft balance.')
  if (invoice.credits?.some(c=>!c.voidedAt && c.amount>reportedRemaining)) throw Error('Review the pending credit draft before reducing the remaining amount.')
  // Retain the correction, reference and original values in one append-only sequence.
  // Receipt rows already have their own timestamps, so never copy them into version history.
  invoice.receipts = next
  Object.assign(invoice,{reportedPaid,reportedMatched,reportedRemaining,updatedAt:ctx.now,version:invoice.version+1})
  const label = {receipt:'Receipt recorded',matchReceipt:'Statement match recorded',correctReceipt:'Receipt corrected'}[type]
  ctx.event('business.'+type, label+' · Owner report only. No posting or transfer.', invoice.id)
  return invoice
}

// Private to this desktop company. Keep search terms out of shared events and exports.
function saveView(org, data, ctx) {
  const {action,id,version} = data
  if (!org.id || data.companyId !== org.id) throw Error('Choose a company first.')
  if (!['save','rename','replace','delete'].includes(action)) throw Error('Choose a view action.')
  const views = org.leadViews ?? []
  const previous = action === 'save' ? null : views.find(v=>v.id===id)
  if (action !== 'save' && (!previous || previous.version !== version))
    throw Error('This view changed. Cancel and reopen it before saving.')
  if (action === 'delete') {
    org.leadViews = views.filter(v=>v!==previous)
    return {id}
  }
  const name = action === 'replace' ? previous.name : text(data.name,'a view name',60)
  if (/[\x00-\x1f]/.test(name) || fold(name)==='all leads' || views.some(v=>v!==previous && fold(v.name)===fold(name)))
    throw Error('Choose a different view name.')
  const criteria = action === 'rename' ? previous.criteria : viewCriteria(data.criteria || {})
  const view = {name,criteria,id:previous?.id ?? ctx.id(),version:(previous?.version ?? 0)+1}
  org.leadViews = previous ? views.map(v=>v===previous ? view : v) : [...views,view]
  return view
}

// Reapply only the chosen stale form fields to a private recovery copy. The
// current lead, linked proposals and approvals change only on a later Save.
function rebaseLead(org,data,ctx) {
  const lead=current(find(org.leads,data.id),data.version)
  const key=draftKey('lead',data)
  const draft=org.drafts?.[key]
  if (!draft || draft.type!=='lead' || draft.id!==lead.id || draft.companyId!==org.id ||
      draft.version!==data.draftVersion || draft.version>=lead.version || draft.updatedAt!==data.updatedAt)
    throw Error('Review the latest recovery copy before choosing fields.')
  guardLead(org,lead.id)
  if (!Array.isArray(data.fields) || !data.fields.length ||
      data.fields.some(k=>!editable.includes(k) || !Object.hasOwn(draft.values,k)))
    throw Error('Choose saved fields from the recovery copy.')
  const values=Object.fromEntries(data.fields.map(k=>[k,draft.values[k]]))
  return org.drafts[key]={...draft,version:lead.version,values,updatedAt:ctx.now}
}

export function businessCommand(org, command, data, ctx) {
  if (ctx.actor!=null && ctx.actor!=='Owner') throw Error('Owner access required.')
  if (data.companyId !== undefined && data.companyId !== org.id) throw new Error('The active company changed.')
  if (command === 'business.batch') return batchDue(org,data,ctx)
  if (command === 'business.context') return leadContext(org,data,ctx)
  if (command === 'business.projectAction') return projectAction(org,data,ctx)
  if (command === 'business.billing') return billingAction(org,data,ctx)
  if (command === 'business.view') return saveView(org, data, ctx)
  if (command === 'business.rebaseLead') return rebaseLead(org,data,ctx)
  if (command === 'business.stash') return stash(org, data, ctx)
  if (command === 'business.discard') {
    if (!Object.hasOwn(draftFields, data.type)) throw new Error('Choose a supported form.')
    const key = draftKey(data.type, data)
    if (data.updatedAt && org.drafts?.[key]?.updatedAt!==data.updatedAt)
      throw Error('The draft changed. Check the latest copy before discarding.')
    if (org.drafts?.[key]) delete org.drafts[key]
    return {key}
  }
  const type = command.slice('business.'.length)
  const result = ['receipt','matchReceipt','correctReceipt'].includes(type)
    ? recordReceipt(org, type, data, ctx) : commitBusiness(org, command, data, ctx)
  if (org.drafts && Object.hasOwn(draftFields,type)) delete org.drafts[draftKey(type,data)]
  return result
}
