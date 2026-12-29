import {
  additionalMove, audienceRows, chart, check, checkJournalFields, cutoff, extraActions,
  guestList, identityLead, repairBalance, toolCommand
} from './moduleTools.mjs'

// Local records. The renderer reuses these descriptors and pure calculations for previews.
// Employee drafts go through the shared assignment runner after owner review.
function field(key, label, type = 'text', options = {}) {
  return {key, label, type, required: true, ...options}
}
const text = (key, label, max = 120, required = true) => field(key, label, 'text', {max, required})
const notes = (key, label, required = true) => field(key, label, 'notes', {max: 4000, required})
const choice = (key, label, values) => field(key, label, 'choice', {values, initial: values[0]})
const count = (key, label, min = 0, max = 99999, initial) => field(key, label, 'count', {min, max, initial})
const money = (key, label, min = 0) => field(key, label, 'money', {min, max: 999999999})
const date = (key, label) => field(key, label, 'date')
const accounts = ['Expenses', 'Cash', 'Receivables', 'Payables', 'Sales', 'Inventory']
const zones = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'UTC']

export const moduleCatalog = {
  accounting: {
    title: 'Accounting', item: 'journal', name: 'New journal',
    subtitle: 'Check both sides of a journal before you post it in your accounting system.',
    scope: 'Local worksheet only. No ledger entries or bank connections.',
    fields: [
      text('title', 'Description'), choice('entryType', 'Type', ['Journal','Expense']), text('payee', 'Payee for expense', 120, false), text('source', 'Source or receipt reference'),
      date('date', 'Transaction date'), choice('debit', 'Debit account', accounts),
      money('debitAmount', 'Debit · USD', 1), choice('credit', 'Credit account', ['Cash', ...accounts.filter(a => a !== 'Cash')]),
      money('creditAmount', 'Credit · USD', 1), notes('notes', 'Review notes', false)
    ]
  },
  stock: {
    title: 'Stock', item: 'item', name: 'Add item',
    subtitle: 'Track parts on hand, incoming units and reservations for repairs.',
    scope: 'Counts belong to this workspace. A planned receipt never sends a purchase order.',
    fields: [
      text('title', 'Item description'), text('sku', 'SKU', 48), text('location', 'Location', 80),
      text('supplier', 'Supplier', 100), money('cost', 'Unit cost · USD'), count('opening', 'Opening count', 0, 99999, 0),
      count('threshold', 'Reorder below', 0, 99999, 0), text('source', 'Count reference or stocktake date')
    ]
  },
  marketing: {
    title: 'Marketing', item: 'campaign', name: 'New campaign',
    subtitle: 'Draft a campaign and account for everyone excluded from its audience.',
    scope: 'Plan locally. Link contacts to check suppression and consent. No publishing or messages.',
    fields: [
      text('title', 'Campaign name', 100), choice('channel', 'Channel', ['Email', 'Social']),
      text('audience', 'Audience'), text('source', 'Consent evidence and date'),
      count('total', 'Candidates', 1), count('suppressed', 'Suppressed', 0, 99999, 0),
      count('unknown', 'Others without confirmed consent', 0, 99999, 0), money('cap', 'Spend cap · USD'),
      notes('brief', 'Brief'), text('asset', 'Asset version', 120, false), notes('content', 'Draft content', false)
    ]
  },
  support: {
    title: 'Support', item: 'ticket', name: 'New ticket',
    subtitle: 'Keep the question, evidence and your proposed reply together.',
    scope: 'Replies stay here. Leave private account information out of the ticket.',
    fields: [
      text('title', 'Subject'), text('source', 'Thread reference'), text('customer', 'Customer'),
      text('owner', 'Responsible person'), choice('priority', 'Priority', ['Normal', 'Urgent']),
      text('match', 'Identity check reference', 120, false), notes('message', 'Question'),
      notes('reply', 'Reply draft', false)
    ]
  },
  calendar: {
    title: 'Calendar', item: 'hold', name: 'New hold',
    subtitle: 'Check for conflicts and hold time on your local calendar.',
    scope: 'Only holds in this workspace are checked. No invitations or calendar updates go out.',
    fields: [
      text('title', 'Meeting title', 150), choice('calendar', 'Calendar', ['Company', 'Personal']),
      date('date', 'First date'), field('time', 'Start time', 'time'),
      choice('zone', 'Time zone', zones), count('minutes', 'Minutes', 5, 1440, 30),
      count('weeks', 'Weekly occurrences', 1, 12, 1),
      choice('fold', 'If clocks repeat an hour', ['Ask me', 'Use first occurrence', 'Use second occurrence']),
      field('guests','Guest emails, separated by commas','notes',{max:4000,required:false})
    ]
  },
  hr: {
    title: 'People operations', item: 'checklist', name: 'New checklist',
    subtitle: 'Plan onboarding, a role change or a departure.',
    scope: 'Use an internal reference only. Keep personal files elsewhere. No access rights change here.',
    fields: [
      text('title', 'Person reference', 64), choice('process', 'Checklist', ['Onboarding', 'Role change', 'Offboarding', 'Time away']),
      text('role', 'Role'), text('owner', 'Reviewing team'), date('date', 'Effective date'),
      notes('tasks', 'Access and handoff checklist'), text('handoff', 'Handoff owner or team', 80, false)
    ]
  },
  payroll: {
    title: 'Payroll review', item: 'period', name: 'New period',
    subtitle: 'Identify unresolved inputs before the next payroll review.',
    scope: 'Counts only. Keep bank, tax and employee details out. No pay calculations, filings or payments.',
    fields: [
      text('title', 'Period label', 80), date('date', 'From'), date('through', 'Through'),
      count('expected', 'Expected time entries', 1), count('checked', 'Checked entries', 0, 99999, 0),
      count('exceptions', 'Open exceptions', 0, 99999, 0), text('source', 'Timesheet batch reference')
    ]
  },
  knowledge: {
    title: 'Knowledge', item: 'note', name: 'New note',
    subtitle: 'Keep a source, a review date and a revision history for each answer.',
    scope: 'Private to this workspace. Notes are not automatically sent to AI employees.',
    fields: [
      text('title', 'Title', 150), text('source', 'Source and version', 300),
      date('reviewBy', 'Review by'), notes('body', 'What should we know?')
    ]
  },
  repair: {
    title: 'Repair estimates', item: 'estimate', name: 'New estimate',
    subtitle: 'Price labor and parts, record customer acceptance and reserve a part.',
    scope: 'One part per estimate. Before tax. Local invoice drafts and deposit records never charge or contact the customer.',
    fields: [
      text('title', 'Vehicle or fleet reference', 80), text('customer', 'Customer or account reference', 80),
      notes('complaint', 'Reported issue'), choice('bay', 'Service bay', ['Bay 1', 'Bay 2']),
      field('hours', 'Labor hours', 'tenths', {min: 1, max: 999}), money('rate', 'Hourly rate · USD', 1),
      text('sku', 'Part SKU', 48), money('cost', 'Part cost · USD'),
      field('markup', 'Markup on cost · %', 'percent', {min: 0, max: 99900})
    ]
  }
}

const fail = message => { throw new Error(message) }
function clean(value, label, limit = 120, required = true) {
  if (typeof value !== 'string') fail('Enter ' + label.toLowerCase() + '.')
  const result = value.trim()
  if (required && !result) fail(label + ' is required.')
  if (result.length > limit) fail(label + ' must be ' + limit + ' characters or fewer.')
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result)) fail('Remove control characters from ' + label + '.')
  return result
}
function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > '9998-12-31') return false
  const day = new Date(value + 'T00:00:00Z')
  return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === value
}

export function estimateTotals({hours, rate, cost, markup}) {
  // All four inputs are integers. Round each line half up, once, to the cent.
  const labor = Math.floor((hours * rate + 5) / 10)
  const part = Math.floor((cost * (10000 + markup) + 5000) / 10000)
  return {labor, part, total: labor + part}
}

export function holdTimes({date, time, zone, weeks, minutes, fold}) {
  // The supported zones use whole-hour UTC offsets, including seasonal changes.
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  })
  const base = Date.parse(date + 'T' + time + ':00Z')
  return Array.from({length: weeks}, (_, i) => {
    const wall = base + i * 7 * 86400000
    const day = new Date(wall).toISOString().slice(0, 10)
    const hits = []
    for (let offset = 0; offset <= 8; offset++) {
      const t = wall + offset * 3600000
      const p = Object.fromEntries(formatter.formatToParts(t).map(x => [x.type, x.value]))
      if ([p.year, p.month, p.day].join('-') === day && p.hour + ':' + p.minute === time) hits.push(t)
    }
    if (!hits.length) fail('That time does not exist on ' + day + '. Choose another time.')
    if (hits.length > 1 && fold === 'Ask me') fail('That hour repeats on ' + day + '. Choose the first or second occurrence.')
    const start = fold === 'Use second occurrence' ? hits.at(-1) : hits[0]
    return {start: new Date(start).toISOString(), end: new Date(start + minutes * 60000).toISOString()}
  })
}

export function moduleFields(kind, org) {
  const fields = moduleCatalog[kind].fields
  if(kind!=='accounting') return fields
  const options=chart(org).filter(a=>a.status==='Active').map(a=>a.title)
  const debit=options.includes('Expenses')?'Expenses':options.find(x=>x!=='Cash')
  const credit=options.includes('Cash')?'Cash':options.find(x=>x!==debit)
  return fields.map(spec=>{
    if(!['debit','credit'].includes(spec.key)) return spec
    return {...spec,values:options,initial:spec.key==='credit'?credit:debit}
  })
}

export function validateFields(kind, input, org) {
  if (!Object.hasOwn(moduleCatalog, kind) || !input || typeof input !== 'object') fail('Select an available record type.')
  const fields = {}
  for (const spec of moduleFields(kind, org)) {
    const {key, label, type, min, max, required} = spec
    let value = input[key] ?? spec.initial ?? ''
    if (min != null) {
      if (!Number.isSafeInteger(value) || value < min || value > max) fail('Check the range for ' + label + '.')
    } else {
      value = clean(value, label, max, required)
      if (type === 'choice' && !spec.values.includes(value)) fail('Choose a listed value for ' + label + '.')
      if (type === 'date' && !validDay(value)) fail('Enter a valid date for ' + label + '.')
      if (type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail('Enter a valid start time.')
      if (key === 'sku') value = value.toUpperCase()
    }
    fields[key] = value
  }
  if (kind === 'payroll') {
    if (fields.through < fields.date) fail('The period must end on or after its start.')
    if (fields.checked > fields.expected) fail('Checked entries exceed the expected count.')
  }
  if (kind === 'marketing' && fields.unknown + fields.suppressed > fields.total) fail('Exclusions exceed the audience. Count each person once.')
  if (kind === 'calendar') {
    holdTimes(fields)
    guestList(fields.guests)
  }
  if (kind === 'accounting') checkJournalFields(org, fields)
  return fields
}

export function stockFree(r) {
  return r.onHand - r.reserved - r.quarantined
}

function reason(data) { return clean(data.reason, 'Reference or reason', 240) }
const isActive = record => record.status !== 'Archived'
const same = (a, b) => a.toLowerCase() === b.toLowerCase()

function checkUnique(records, record) {
  const f = record.fields
  for (const other of records) {
    if (record.id === other.id || record.kind !== other.kind || !isActive(other)) continue
    const g = other.fields
    switch (record.kind) {
      case 'accounting':
      case 'support':
        if (same(f.source, g.source)) fail('This reference is already in use. Open the existing record.')
        break
      case 'stock':
        if (f.sku === g.sku && same(f.location, g.location)) fail('This SKU already exists at this location.')
        break
      case 'payroll':
        if (f.date <= g.through && g.date <= f.through) fail('This period overlaps ' + other.title + '.')
        break
      case 'calendar':
        if (other.status !== 'Held') break
        if (record.times.some(a => other.times.some(b => a.start < b.end && b.start < a.end))) {
          fail('This conflicts with “' + other.title + '”. Choose another time or release the existing hold.')
        }
        break
      case 'hr':
        if (same(f.title,g.title)) fail('This person reference already exists. Open the existing checklist.')
        break
      case 'knowledge':
        if (same(f.title, g.title)) fail('This title exists. Revise the existing note or choose a clearer title.')
    }
  }
}

export function canEditRecord(r, org) {
  if (['Archived','Locked','Held'].includes(r.status)) return false
  if (r.kind==='accounting' && r.fields.date<=cutoff(org)) return false
  if (r.kind === 'stock') return r.status === 'Draft'
  if (r.kind === 'repair') return ['Draft', 'Accepted'].includes(r.status)
  if (r.kind === 'support') return r.status !== 'Resolved'
  return r.status !== 'Matched'
}

// Single action registry used both for rendering available buttons and checking transitions.
export function moduleActions(r, org) {
  const {kind, status} = r
  if (kind==='accounting' && r.fields.date<=cutoff(org)) return []
  if (status === 'Archived') return [['restore', 'Restore record']]
  const items = []
  if (status === 'Draft') {
    const review = {
      accounting: 'Review journal', stock: 'Confirm opening count', marketing: 'Review campaign',
      support: 'Review reply', calendar: 'Hold time', hr: 'Review checklist', payroll: 'Check readiness',
      knowledge: 'Mark reviewed'
    }
    if (kind === 'repair') items.push(['accept', 'Record acceptance', 'Signed acceptance reference'])
    else items.push(['review', review[kind]])
  }
  if (kind === 'accounting' && status === 'Reviewed') items.push(['match', 'Record match', 'Bank line reference'])
  if (status === 'Matched') items.push(['unmatch', 'Remove match', 'Reason'])
  if (kind === 'stock' && status === 'Active') items.push(
    ['plan', 'Plan receipt', 'Purchase reference', true], ['receive', 'Receive units', 'Packing reference', true],
    ['quarantine', 'Quarantine receipt', 'Packing reference', true], ['release', 'Release quarantine', 'Inspection reference', true],
    ['return', 'Return units', 'Return reference', true], ['cancelPlan', 'Reduce plan', 'Reason', true],
    ['transfer', 'Transfer', 'Transfer reference', true])
  if (kind === 'support') {
    if (status === 'Resolved') items.push(['reopen', 'Reopen ticket', 'Follow-up reason'])
    else {
      if (status !== 'Escalated') items.push(['escalate', 'Escalate locally', 'Team and reason'])
      items.push(['resolve', 'Resolve ticket', 'Resolution evidence'])
    }
  }
  if (status === 'Held') items.push(['unhold', 'Release time'])
  if (kind === 'repair') {
    if (status === 'Accepted') items.push(['open', 'Open repair order'])
    if (status === 'Open') items.push(['reserve', 'Reserve part'])
    if (status === 'Reserved') items.push(['unreserve', 'Release part'], ['complete', 'Finish repair', 'Service report reference'])
    if (['Open', 'Accepted'].includes(status)) items.push(['amend', 'Return to draft', 'Reason for new acceptance'])
  }
  items.push(...extraActions(r))
  if (status === 'Reviewed') items.push(['revise', 'Return to draft'])
  const blocked = ['Held', 'Matched', 'Open', 'Reserved', 'Accepted', 'Locked'].includes(status)
    || Boolean(r.schedule)
    || (kind==='hr' && (r.duties?.length || r.requests?.some(x=>x.status==='Requested')
      || org?.records.some(x=>x.kind==='hr' && x.status!=='Archived' && x.managerId===r.id)))
    || (kind==='repair' && !r.invoiceId && r.deposits?.some(x=>!x.voidedAt))
    || (kind==='stock' && r.requests?.some(q=>q.status!=='Closed'))
    || (kind === 'stock' && (r.reserved || r.planned || r.quarantined || r.onHand))
  if (!blocked) items.push(['archive', 'Archive'])
  return items
}

function markReviewed(r, now, org) {
  const records=org.records
  const f = r.fields
  switch (r.kind) {
    case 'accounting':
      checkJournalFields(org,f)
      if (f.credit === f.debit) fail('Choose different debit and credit accounts.')
      if (f.creditAmount !== f.debitAmount) fail('The journal does not balance. Correct the difference first.')
      break
    case 'marketing':
      if (r.audience && audienceRows(org,r,now.slice(0,10)).filter(x=>!x.exclusion).length!==f.total-f.suppressed-f.unknown) fail('The audience changed. Review your exclusions first.')
      if (f.suppressed + f.unknown >= f.total) fail('Nobody is eligible. Check the consent evidence.')
      if (!f.content) fail('Add draft content before review.')
      break
    case 'support':
      if (r.verifiedParty && !identityLead(org,r)) fail('Customer details changed. Confirm identity again.')
      if (!f.match || !f.reply) fail('Add identity evidence and a reply before review.')
      break
    case 'payroll':
      if (f.checked !== f.expected || f.exceptions) fail('Check all entries and resolve every exception first.')
      break
    case 'knowledge':
      if (f.reviewBy < now.slice(0, 10)) fail('The review date has passed. Check the source and choose a new date.')
      break
    case 'hr':
      if (['Offboarding', 'Time away'].includes(f.process) && !f.handoff) fail('Add a handoff owner or team.')
      break
    case 'stock':
      Object.assign(r, {onHand: f.opening, reserved: 0, quarantined: 0, planned: 0, status: 'Active'})
      return
    case 'calendar':
      checkUnique(records, r)
      r.status = 'Held'
      return
  }
  r.status = 'Reviewed'
}

function moveStock(record, action, quantity, reference, target) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99999) fail('Enter a whole quantity from 1 to 99,999.')
  if (record.history.some(h => ['receive','quarantine'].includes(action) && ['receive','quarantine'].includes(h.action)
        && same(h.reason, reference))) fail('That packing reference was already counted for this item.')
  switch (action) {
    case 'plan':
      if (!record.fields.supplier) fail('A supplier is required for planned receipts.')
      record.planned += quantity
      break
    case 'cancelPlan':
      if (quantity > record.planned) fail('Reduce only units still planned.')
      record.planned -= quantity
      break
    case 'receive':
    case 'quarantine':
      if (quantity > record.planned) fail('This exceeds the open quantity. Plan the receipt first.')
      record.planned -= quantity
      record.onHand += quantity
      if (action === 'quarantine') record.quarantined += quantity
      break
    case 'release':
      if (quantity > record.quarantined) fail('There are fewer units in quarantine.')
      record.quarantined -= quantity
      break
    case 'transfer':
    case 'return':
      if (quantity > stockFree(record)) fail('Only available units can leave this location.')
      record.onHand -= quantity
      if (action === 'transfer') target.onHand += quantity
      break
    default: fail('Choose a stock movement.')
  }
  if (Math.max(record.planned, record.onHand, target?.onHand || 0) > 99999) fail('A stock count cannot exceed 99,999 units.')
}

function validateTarget(org, id, version, source) {
  const target = org.records.find(r => r.id === id && r.kind === 'stock' && r.status === 'Active')
  if (!target || target.id === source.id || target.fields.sku !== source.fields.sku) fail('Choose another active location for this SKU.')
  if (target.version !== version) fail('Stock changed. Recheck availability before continuing.')
  return {...target}
}

function commit(org, ctx, record, entry) {
  record.version++
  record.updatedAt = ctx.now
  const {history, ...snapshot} = record
  record.history = [...history, {
    ...entry, at: ctx.now, actor: 'Owner', version: record.version,
    status: record.status, fields: snapshot.fields
  }]
  const index = org.records.findIndex(r => r.id === record.id)
  if (index < 0) org.records.push(record)
  else org.records[index] = record
  const title = ['hr', 'payroll'].includes(record.kind) ? moduleCatalog[record.kind].title : record.title
  ctx.event('modules.' + entry.action, title + ' · ' + entry.label + ' · ' + record.status, record.id)
}

export function modulesCommand(org, command, data, ctx) {
  if (!org || !Array.isArray(org.records) || !data || typeof data !== 'object') fail('Open a company first.')
  if (['modules.account','modules.cutoff','modules.report'].includes(command)) return toolCommand(org,command,data,ctx)
  if (!['modules.save', 'modules.transition', 'modules.checkpoint', 'modules.discard'].includes(command)) fail('That local operation is unavailable.')
  const {id, version} = data
  const old = org.records.find(r => r.id === id)
  if (id != null && (!old || !Object.hasOwn(moduleCatalog, old.kind))) fail('This record is unavailable in this company.')
  if (old && old.version !== version) fail('This record changed. Open the latest version before saving.')
  const record = old ? {...old} : {id: ctx.id(), kind: data.module, version: 0, history: [], createdAt: ctx.now}
  const {kind} = record
  if (typeof kind !== 'string' || !Object.hasOwn(moduleCatalog, kind)
      || (command !== 'modules.transition' && data.module !== kind)) fail('Select the correct module.')
  const key = 'modules.' + kind
  const prior = org.drafts?.[key]
  const owns = prior && prior.id === (id ?? null)
  if (command === 'modules.discard') {
    if (owns) delete org.drafts[key]
    return {id: id ?? null}
  }
  if (command !== 'modules.transition' && prior && !owns) fail('Resume your unfinished edit before starting another.')
  if (command === 'modules.checkpoint') {
    if (old && !canEditRecord(old, org)) fail('This record cannot be edited in its current state.')
    // Preserve even incomplete or invalid numbers as strings. Interpret only on explicit save.
    const values = {}
    for (const spec of moduleCatalog[kind].fields) {
      const value = data.values?.[spec.key] ?? ''
      if (typeof value !== 'string' || value.length > (spec.min != null ? 48 : spec.max ?? 120)) fail('Shorten the ' + spec.label + ' field.')
      values[spec.key] = value
    }
    org.drafts ??= {}
    org.drafts[key] = {id: id ?? null, version: version ?? null, values, at: ctx.now}
    return {id: id ?? null, version: version ?? null}
  }
  if (command === 'modules.save') {
    if (old && !canEditRecord(old, org)) fail('This record cannot be edited in its current state.')
    const fields = validateFields(kind, data.fields, org)
    Object.assign(record, {title: fields.title, fields, status: 'Draft'})
    if(kind==='hr' && old && old.title!==fields.title && (old.duties?.length || old.requests?.length || old.managerId || org.records.some(x=>x.managerId===old.id))) fail('This person reference has linked records and cannot be replaced.')
    if(kind==='marketing') {
      delete record.schedule
      if(old?.fields.channel!==fields.channel || old?.fields.audience!==fields.audience) delete record.audience
      if(record.audience) {
        const rows=audienceRows(org,record,ctx.now.slice(0,10))
        fields.total=rows.length
        fields.suppressed=rows.filter(x=>x.exclusion==='Suppressed').length
        fields.unknown=rows.filter(x=>x.exclusion && x.exclusion!=='Suppressed').length
      }
    }
    if(kind==='support' && old?.verifiedParty && (fields.customer!==old.fields.customer || fields.match!==old.fields.match)) delete record.verifiedParty
    if (kind === 'calendar') {
      record.times=holdTimes(fields)
      delete record.exceptions
    }
    if (kind === 'repair') {
      record.totals = estimateTotals(fields)
      if (old && old.deposits?.some(x=>!x.voidedAt)) {
        check(old.title===fields.title && old.fields.customer===fields.customer,'Correct the existing deposit before changing vehicle or customer.')
        check(repairBalance(org,record)>=0,'The revised amount cannot fall below the active deposit.')
      }
      delete record.acceptance
    }
    checkUnique(org.records, record)
    if (owns) delete org.drafts[key]
    commit(org, ctx, record, {action: 'save', label: old ? 'Revised draft' : 'Saved draft'})
  } else {
    if (!old) fail('Open the record before continuing.')
    if (owns) fail('Finish or discard the unfinished edit before continuing.')
    const {action} = data
    const spec = moduleActions(old,org).find(([name]) => name === action)
    if (!spec) fail('This action is unavailable for the current version.')
    const entry = {action, label: spec[1]}
    if (spec[2]) entry.reason = reason(data)
    const f = old.fields
    let stock, movement
    switch (action) {
      case 'review':
        markReviewed(record, ctx.now, org)
        break
      case 'archive':
        record.beforeArchive = old.status
        record.status = 'Archived'
        break
      case 'restore':
        if(kind==='hr' && record.managerId && !org.records.some(x=>x.kind==='hr' && x.id===record.managerId && isActive(x))) {
          record.managerId=null
          entry.reason='Previous manager unavailable. Reporting to owner.'
        }
        record.status = old.beforeArchive
        delete record.beforeArchive
        checkUnique(org.records, record)
        break
      case 'match':
        if (org.records.some(r => r.kind === kind && r.match && same(r.match, entry.reason))) fail('That bank line is already matched.')
        record.status = 'Matched'
        record.match = entry.reason
        break
      case 'unmatch':
        record.status = 'Reviewed'
        delete record.match
        break
      case 'escalate':
        record.status = 'Escalated'
        record.escalation=entry.reason
        break
      case 'resolve': record.status = 'Resolved'; break
      case 'accept':
        record.status = 'Accepted'
        record.acceptance = {reference: entry.reason, total: old.totals.total, version: old.version, at: ctx.now}
        break
      case 'open':
        if (!old.acceptance || old.acceptance.total !== old.totals.total) fail('Record the accepted estimate first.')
        if (org.records.some(r => r.kind === kind && r.fields.bay === f.bay && ['Open', 'Reserved'].includes(r.status))) {
          fail('This bay has an open repair order. Finish it or choose another bay.')
        }
        record.status = 'Open'
        record.orderId = 'RO-' + record.id
        break
      case 'reserve':
      case 'unreserve':
      case 'complete':
        if (action !== 'reserve' && old.stockId !== data.stockId) fail('The reserved location changed. Refresh your record.')
        stock = validateTarget(org, data.stockId, data.stockVersion, old)
        if (action === 'reserve') {
          if (stockFree(stock) < 1) fail('No available part. Check incoming units in Stock.')
          if (stock.fields.cost !== f.cost) fail('The unit cost changed. Amend the estimate and request acceptance again.')
          record.status = 'Reserved'
          record.stockId = stock.id
          stock.reserved++
        } else {
          if (!stock.reserved) fail('No reserved part found. Review the stock count.')
          stock.reserved--
          if (action === 'complete') {
            stock.onHand--
            record.serviceReport=entry.reason
          }
          record.status = action === 'complete' ? 'Completed' : 'Open'
          delete record.stockId
        }
        movement = {action, label: spec[1], quantity: 1, reason: record.orderId}
        entry.location = stock.fields.location
        break
      case 'amend':
        delete record.acceptance
        delete record.orderId
        record.status = 'Draft'
        break
      case 'revise':
        delete record.schedule
        record.status = 'Draft'
        break
      case 'reopen':
      case 'unhold':
        record.status = 'Draft'
        break
      default:
        if (extraActions(old).some(([name])=>name===action)) {
          const {related,relatedEntry}=additionalMove(record,org,data,ctx,entry,holdTimes)
          if(related) commit(org,ctx,related,relatedEntry)
          break
        }
        if (kind !== 'stock' || !spec[3]) fail('Unknown operation.')
        if (action === 'transfer') {
          stock = validateTarget(org, data.stockId, data.stockVersion, old)
          movement = {action: 'receivedTransfer', label: 'Transfer in', reason: entry.reason, quantity: data.quantity, location: f.location}
          entry.location = stock.fields.location
        }
        entry.quantity = data.quantity
        moveStock(record, action, entry.quantity, entry.reason, stock)
    }
    if (stock) commit(org, ctx, stock, movement)
    commit(org, ctx, record, entry)
  }
  return {id: record.id, version: record.version}
}

export function localReport(org, start = '', end = '') {
  const within = r => {
    const day = r.createdAt?.slice(0, 10)
    return (!start || day >= start) && (!end || day <= end)
  }
  const records = org.records.filter(r => isActive(r) && within(r))
  const deals = records.filter(r => r.kind === 'deal' && ['Qualified', 'Proposal'].includes(r.status))
  const invoices = records.filter(r => r.kind === 'invoice' && r.status === 'Draft')
  const orders = records.filter(r => r.kind === 'order' && r.status === 'Confirmed')
  const quotes = org.quotes.filter(within)
  const journals = records.filter(r => r.kind === 'accounting' && ['Reviewed', 'Matched'].includes(r.status))
  const source = (rows, key) => {
    const eligible = rows.filter(r => r.currency === 'USD' && Number.isSafeInteger(r[key]))
    return {total: eligible.reduce((sum, r) => sum + r[key], 0), rows: eligible, missing: rows.length - eligible.length}
  }
  // This is an allocation check on local drafts. Absence of receipt records is unknown.
  const allocations = invoices.map(invoice => {
    const {total, receipts, reportedPaid, reportedRemaining} = invoice
    if (!Number.isSafeInteger(total) || !Array.isArray(receipts)) return {}
    const live = receipts.filter(r => !r.voidedAt)
    if (live.some(r => !Number.isSafeInteger(r.amount) || r.amount <= 0)) return {}
    const amount = live.reduce((sum, r) => sum + r.amount, 0)
    if (amount > total || amount !== reportedPaid || total - amount !== reportedRemaining) return {}
    const reportedMatched=live.filter(r=>r.statement).reduce((sum,r)=>sum+r.amount,0)
    return reportedMatched===invoice.reportedMatched?invoice:{...invoice,reportedMatched:null}
  })
  const pipeline = source(deals, 'value')
  const weighted = pipeline.rows.filter(r => Number.isSafeInteger(r.probability) && r.probability >= 0 && r.probability <= 100)
  return {
    campaigns: source(records.filter(r=>r.kind==='marketing').map(r=>({...r,currency:'USD',cap:r.fields.cap})),'cap'),
    ownerMatched: source(allocations,'reportedMatched'),
    ownerPaid: source(allocations, 'reportedPaid'), ownerRemaining: source(allocations, 'reportedRemaining'),
    pipeline, invoices: source(invoices, 'total'), orders: source(orders, 'total'), quotes: source(quotes, 'price'),
    forecast: {total: Math.round(weighted.reduce((sum, r) => sum + r.value * r.probability, 0) / 100), rows: weighted, missing: deals.length - weighted.length},
    journals: {total: journals.reduce((sum, r) => sum + r.fields.debitAmount, 0), rows: journals, missing: 0}
  }
}

// Daily local reports only. Recompute from the current workspace at the actual
// check time. A missed day never generates a retrospective snapshot or job.
function readyForBriefing(org, r, now) {
  const schedule=r.briefing
  return r.kind==='savedReport' && r.status==='Active' && schedule?.companyId===org.id &&
    schedule.time<=now.slice(11,16) && schedule.first<=now.slice(0,10) && schedule.last!==now.slice(0,10)
}
export function hasReportDue(org,now) {
  return !org.paused && !org.sample && !!org.records?.some(r=>readyForBriefing(org,r,now))
}
export function runReportDue(org,ctx) {
  if(!hasReportDue(org,ctx.now))return 0
  let count=0
  for(const r of org.records.filter(r=>readyForBriefing(org,r,ctx.now))) {
    const at=ctx.now
    const date=at.slice(0,10)
    let snapshot
    try {
      const metric=localReport(org,r.from,r.through)[r.metric]
      check(metric && Number.isSafeInteger(metric.total),'Review local records.')
      snapshot={at,total:metric.rows.length?metric.total:null,rows:metric.rows.length,missing:metric.missing}
    }catch {
      snapshot={at,error:'Could not reconcile this view. Check the current records.'}
    }
    r.briefing.last=date
    r.snapshots=[snapshot,...(r.snapshots||[])].slice(0,30)
    r.updatedAt=at
    ctx.event('modules.briefing',snapshot.error?'Local report needs attention.':'Local briefing ready in Reports.',r.id,'RunOrgs')
    count++
  }
  return count
}
