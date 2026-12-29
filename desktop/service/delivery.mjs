// Offline, owner-initiated teaching exercise. Never import an email client or
// accept a transport URL here. The loopback inbox accepts an operation digest,
// not a message. A live deployment needs a separately authorized integration.
import { createHash } from 'node:crypto'
import { assertExportable, proposalText, proposalTotals } from './quote.mjs'

const senders = ['quotes@forma.example', 'studio@forma.example']
const scenarios = ['normal', 'lost', 'missing', 'rejected']
const hash = value => createHash('sha256').update(value, 'utf8').digest('hex')
const reference = row => ({id:row.id, quoteId:row.quoteId, version:row.version, digest:row.digest, state:row.state, reason:row.reason})
const audit = (ctx,row,action,message) => ctx.event('delivery.'+action,
  row.quoteId+' v'+row.version+' · Practice only · '+message+' · Nothing sent externally.',
  row.quoteId, 'Owner', {deliveryId:row.id, digest:row.digest, state:row.state, attemptId:row.attemptId})
const currentGrant = org => org.practiceGrant ?? {active:true, version:1}
const keyFormat = /^[a-zA-Z0-9_-]{8,80}$/
const singleLine = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u
function field(value, limit, label, multiline = false) {
  if (typeof value !== 'string' || value.length > limit || !value.trim() ||
      singleLine.test(multiline ? value.replace(/[\r\n\t]/g,'') : value)) {
    throw Error('Enter '+label+' in up to '+limit+' characters.')
  }
  return value.trim()
}

function attachment(org,q) {
  const content = proposalText(q,org)
  return {name:q.id+'-v'+q.version+'.txt', bytes:Buffer.byteLength(content), sha256:hash(content)}
}

function checkQuote(org,q,version) {
  if (!q || q.version !== version || q.accepted) throw Error('Reopen the latest unaccepted proposal.')
  if (org.paused || !currentGrant(org).active) throw Error('Practice mailbox access is paused or revoked.')
  assertExportable(q,org)
  const lead = org.leads.find(l=>l.id===q.leadId)
  if (lead.suppressed) throw Error('This lead is marked do not contact.')
  if (!org.jobs.some(job=>job.id===q.jobId && job.sample)) throw Error('Choose an example proposal.')
  return lead
}

function envelope(org,q,data) {
  const lead=checkQuote(org,q,data.version)
  if (!senders.includes(data.sender)) throw Error('Choose an example sender.')
  if (!scenarios.includes(data.scenario)) throw Error('Select a practice outcome.')
  const recipient=field(data.recipient,254,'one example address').toLowerCase()
  if (!/^[a-z0-9][a-z0-9+_-]{0,62}(?:\.[a-z0-9_-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.example$/.test(recipient) ||
      recipient.split('@')[0].length>64) throw Error('Use one fictional address ending in .example.')
  const subject=field(data.subject,160,'a subject')
  const body=field(data.body,16000,'a message',true)
  if (/(?:\b(?:password|api[_ -]?key|secret|access_token)\s*[:=]|sk-[\w-]{16,})/i.test(subject+' '+body)) {
    throw Error('Keep credentials out of the practice message.')
  }
  return {orgId:org.id,quoteId:q.id,version:q.version,sourceVersion:q.sourceVersion,approvedAt:q.approvedAt,
    sourceContact:hash(String(lead.contact ?? '')), issuer:org.name, total:proposalTotals(q).total, currency:'USD',
    grantVersion:currentGrant(org).version, minimum:q.minimum, strict:q.strict,
    sender:data.sender,recipient,subject,body,when:'now',attachment:attachment(org,q),scenario:data.scenario}
}

function signature(id,createdAt,expiresAt,fields) {
  return hash(JSON.stringify(['runorgs-practice-v1',id,createdAt,expiresAt,fields]))
}

function issue(org,row,ctx) {
  const at=Date.parse(ctx.now)
  if (!Number.isFinite(at) || !(at>=Date.parse(row.createdAt) && at<Date.parse(row.expiresAt))) return 'This review has expired.'
  const q=org.quotes.find(item=>item.id===row.quoteId)
  try {
    const fields=envelope(org,q,row)
    if (signature(row.id,row.createdAt,row.expiresAt,fields)!==row.digest ||
        Object.entries(fields).some(([k,v])=>JSON.stringify(row[k])!==JSON.stringify(v))) {
      return 'The message, attachment, policy or destination changed.'
    }
  } catch(err) { return err.message }
  return ''
}

function close(row,ctx,state,reason) {
  row.state=state
  row.reason=reason
  row.closedAt=ctx.now
  audit(ctx,row,state,reason)
  return reference(row)
}

// Independent local evidence, scoped to the encrypted example workspace. This
// transport has no socket, provider credential, attachment or customer data.
function loopback(store,key,digest,scenario,at) {
  if (store.some(receipt=>receipt.key===key)) throw Error('An attempt already exists. Check its status.')
  const result={key,digest,at,status:scenario==='rejected'?'failed':'accepted'}
  if (scenario!=='missing') store.push(result)
  return scenario==='lost' || scenario==='missing' ? 'unconfirmed' : result.status
}

function preview(org,rows,data,ctx) {
  if (typeof data.requestKey!=='string'||!keyFormat.test(data.requestKey)) throw Error('Open a new practice request.')
  const q=org.quotes.find(item=>item.id===data.id)
  const fields=envelope(org,q,data)
  const prior=rows.find(r=>r.requestKey===data.requestKey)
  if (prior) {
    if (signature(prior.id,prior.createdAt,prior.expiresAt,fields)!==prior.digest) throw Error('This request was already used for a different preview.')
    return reference(prior)
  }
  const same=rows.filter(r=>r.quoteId===q.id)
  if (same.some(r=>r.state==='unconfirmed')) throw Error('The earlier outcome is unknown. Check status before any new request.')
  if (same.some(r=>r.state==='accepted'&&r.version===q.version)) throw Error('This version has already been accepted in practice.')
  const pending=same.find(r=>r.state==='review')
  if (pending) {
    if (data.replaces?.id!==pending.id || data.replaces?.digest!==pending.digest) throw Error('Another review is open. Review the latest message.')
    close(pending,ctx,'superseded','A new review replaced this request.')
  } else if (data.replaces) throw Error('The previous review was already decided. Open the current record.')
  const id=ctx.id()
  const expiresAt=new Date(Date.parse(ctx.now)+15*60_000).toISOString()
  const row={...fields, id, requestKey:data.requestKey,createdAt:ctx.now,expiresAt,
    digest:signature(id,ctx.now,expiresAt,fields),state:'review',requestedBy:'Owner'}
  rows.unshift(row)
  audit(ctx,row,'prepared','Review requested for one practice email')
  return reference(row)
}

export function deliveryCommand(org,command,data,ctx) {
  if (ctx.actor != null && ctx.actor !== 'Owner') throw Error('Only the owner can review a practice delivery.')
  if (org.sample!==true || data.practice!==true) throw Error('External delivery is disabled. Practice is available only in the offline example.')
  const rows=org.deliveries??=[]
  if (command==='delivery.preview') return preview(org,rows,data,ctx)
  if (command==='delivery.access') {
    const grant=currentGrant(org)
    if (data.version!==grant.version || typeof data.active!=='boolean' || data.active===grant.active) throw Error('Recheck the current mailbox setting.')
    org.practiceGrant={active:data.active,version:grant.version+1}
    if (!data.active) for (const row of rows.filter(r=>r.state==='review')) {
      close(row,ctx,'revoked','Practice access revoked. This review was cancelled.')
    }
    ctx.event('delivery.access',data.active?'Practice mailbox restored. Earlier reviews stay closed.':'Practice mailbox revoked. Earlier attempts are unchanged.',org.id)
    return org.practiceGrant
  }
  const row=rows.find(r=>r.id===data.id)
  if (!row || row.orgId!==org.id || row.digest!==data.digest || row.version!==data.version) throw Error('Reopen this practice review in the original workspace.')
  // Authorization references a persisted envelope. An IPC payload cannot
  // replace even one field without a fresh, visible preview.
  if (command==='delivery.authorize' &&
      Object.keys(data).some(k=>!['practice','id','digest','version','confirm'].includes(k))) {
    throw Error('Prepare a fresh review before changing any delivery details.')
  }
  if (command==='delivery.check') {
    if (!row.attemptId) throw Error('There is no practice attempt to check.')
    if (row.state!=='unconfirmed') return reference(row)
    const matches=(org.practiceReceipts??[]).filter(r=>r.key===row.attemptId)
    const receipt=matches[0]
    row.checkedAt=ctx.now
    if (matches.length===1 && receipt.digest===row.digest && ['accepted','failed'].includes(receipt.status)) {
      row.closedAt=ctx.now
      row.state=receipt.status
      row.confirmedAt=receipt.at
    }
    audit(ctx,row,'checked',row.state==='unconfirmed'?'No matching receipt. Do not repeat.':'Receipt matched · '+row.state)
    return reference(row)
  }
  if (command==='delivery.evidence') {
    if (row.state!=='unconfirmed' || !row.attemptId) throw Error('Only unresolved attempts can receive evidence.')
    const evidence=field(data.reference,128,'the practice reference')
    if (evidence!==row.attemptId) throw Error('Supply the matching practice reference.')
    if (!row.evidence) {
      row.evidence={reference:evidence,at:ctx.now,actor:'Owner'}
      audit(ctx,row,'evidence','Evidence attached. Await a verified receipt.')
    }
    return reference(row)
  }
  if (command==='delivery.authorize' && row.attemptId) return reference(row)
  if (row.state!=='review') throw Error('This review is closed. Reopen the current decision.')
  if (command==='delivery.decline'||command==='delivery.revise') {
    const reason=field(data.reason,500,'the reason',true)
    return close(row,ctx,command==='delivery.decline'?'declined':'changes',
      (command==='delivery.decline'?'Declined · ':'Changes requested · ')+reason)
  }
  if (!['delivery.authorize','delivery.attachment'].includes(command)) throw Error('Unknown practice delivery action.')
  const invalid=issue(org,row,ctx)
  if (invalid) return close(row,ctx,Date.parse(ctx.now)>=Date.parse(row.expiresAt)?'expired':'superseded',invalid)
  if (command==='delivery.attachment') {
    return {...reference(row),content:proposalText(org.quotes.find(q=>q.id===row.quoteId),org)}
  }
  if (data.confirm!==true) throw Error('Review one practice message before confirming.')
  const receipts=org.practiceReceipts??=[]
  row.attemptId=ctx.id()
  row.attemptedAt=ctx.now
  row.authorizedBy='Owner'
  row.state=loopback(receipts,row.attemptId,row.digest,row.scenario,ctx.now)
  if (row.state!=='unconfirmed') row.confirmedAt=row.closedAt=ctx.now
  audit(ctx,row,'attempt',row.state==='unconfirmed'?'Acknowledgement missing. Check status before continuing.':
    row.state==='failed'?'Practice mailbox rejected the attempt.':'Practice mailbox accepted one request. Delivery and reading are unverified.')
  return reference(row)
}
