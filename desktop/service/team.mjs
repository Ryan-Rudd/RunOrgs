import { createHash, randomUUID } from 'node:crypto'
import { clearRoleGrants, fileContext, filesCommand } from './files.mjs'
import { clearAccountAccess, resetSiteAutonomy } from './linuxWork.mjs'
import { validateReview } from './quote.mjs'

const requireThat = (ok, message) => { if (!ok) throw new Error(message) }
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const active = job => ['queued','running','stopping'].includes(job.status)
const department = value => value == null || value === '' ? '' : clean(value,'a department',60)
const clean = (value, field, max) => {
  requireThat(typeof value === 'string' && value.trim() && value.trim().length <= max, `Enter ${field} (up to ${max} characters).`)
  requireThat(!/(?:\b(?:password|access[_ -]?token|api[_ -]?key|secret)\s*[:=]|\bsk-[\w-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY|authorization\s*:\s*bearer\s+\S+)/i.test(value), 'Remove credentials before saving.')
  requireThat(!/[\u0000\u202a-\u202e\u2066-\u2069]/u.test(value), 'Remove hidden control characters.')
  return value.trim()
}

function employee(id, name, role, instructions, managerId = null) {
  return { id, name, role, instructions, managerId, version:1, paused:false, archived:false, awayUntil:null,
    memory:[], history:[], access:{draft:true, leadIds:null, maxLeads:25} }
}

export function defaultEmployee() {
  return employee(randomUUID(), 'Mia', 'Proposals', 'Prepare clear proposals from the provided scope and costs. Identify missing information. Keep drafts internal.')
}

function checkLeads(org, ids) {
  requireThat(Array.isArray(ids) && ids.length === new Set(ids).size && ids.every(id => typeof id === 'string' && org.leads.some(l => l.id === id && !l.archived)), 'Select distinct leads from this company.')
}

export function canRun(member, job, org) {
  requireThat(!org.paused, 'Company work is paused.')
  const person = org.employees.find(e => e.id === member?.id)
  requireThat(person && job?.employeeId === person.id, 'Choose an employee in this company.')
  requireThat(!person.archived && !person.paused && !person.awayUntil, `${person.name} is unavailable. Review Availability in Team.`)
  requireThat(person.modelBlocked !== true, 'Model access is revoked. Review Usage in Team.')
  const access = person.access
  requireThat(access?.draft === true, 'Draft work is disabled for this employee.')
  checkLeads(org, job.leadIds)
  requireThat(Number.isInteger(access.maxLeads) && job.leadIds.length <= access.maxLeads, 'This assignment exceeds the employee’s lead limit.')
  requireThat(access.leadIds === null || (Array.isArray(access.leadIds) && job.leadIds.every(id => access.leadIds.includes(id))), 'One or more leads are outside this employee’s permissions.')
  return true
}

function manager(org, id, self) {
  const visited = new Set([self])
  let current = id
  while (current !== null) {
    requireThat(!visited.has(current), 'A manager cannot report to themselves or a direct or indirect report.')
    visited.add(current)
    const person = org.employees.find(e => e.id === current && !e.archived)
    requireThat(person, 'Select an active manager in this company.')
    current = person.managerId
  }
  return id
}

function profile(org, data) {
  const name = clean(data.name,'a name',60)
  requireThat(!org.employees.some(e => e.name.toLowerCase() === name.toLowerCase()), 'That name is already in Team. Use a different name.')
  return {name,role:clean(data.role,'a responsibility',120),instructions:clean(data.instructions,'instructions',8000)}
}

function changeMemory(org, person, data, ctx) {
  requireThat(ctx.actor == null || ctx.actor === 'Owner', 'Only the owner can change this memory.')
  const existing = data.noteId && person.memory.find(m => m.id === data.noteId)
  if (data.noteId) requireThat(existing, 'This memory is no longer available.')
  if (data.operation === 'delete') {
    requireThat(existing && !existing.active, 'Stop using this note before deleting it.')
    person.memory = person.memory.filter(m => m !== existing)
    return 'Removed a disabled note'
  }
  if (data.operation === 'disable' || data.operation === 'enable') {
    requireThat(existing, 'Choose a saved note.')
    existing.active = data.operation === 'enable'
    existing.version++
    existing.at = ctx.now
    if (!existing.active) {
      // In-flight prompts cannot be recalled. Reject their results and make
      // any restart explicit. Queued work reads only the updated profile.
      for (const job of org.jobs.filter(j=>j.employeeId===person.id && j.status==='running')) {
        job.status='stopping'
        job.held=true
        job.updatedAt=ctx.now
        ctx.event('job.pause','Note disabled. Stopping the current run before any further use.',job.id)
      }
    }
    return existing.active ? 'Restored a note for future work' : 'Disabled a note for future work'
  }
  requireThat(data.operation === 'save', 'Choose an action for this note.')
  const text = clean(data.text,'a note',800)
  // An owner may cite a finished assignment. We never copy its contents into
  // memory, and only the text the owner entered is sent to the model.
  const source = {actor:'Owner',at:ctx.now}
  if (data.sourceJobId) {
    const work = org.jobs.find(j => j.id === data.sourceJobId && j.employeeId === person.id)
    requireThat(work?.status === 'completed' && !work.archived && !work.fileAccessRevoked, 'Select completed work for this employee or use an owner note.')
    source.jobId = work.id
    source.attemptId = work.attemptId ?? null
  }
  if (existing) Object.assign(existing, {text, source, version:existing.version + 1, at:ctx.now})
  else {
    requireThat(person.memory.length < 10, 'Remove a note before adding another. Each employee can keep 10.')
    person.memory.push({id:ctx.id(), text, source, version:1, active:true, at:ctx.now})
  }
  return existing ? 'Corrected an employee note' : 'Saved a note for future work'
}

// A proposed team reference is a new, owner-authored draft. A private note
// never grants access. Files has its own explicit per-version permissions.
function sharedNote(org, person, data, ctx) {
  requireThat(!org.sample, 'Shared references need a live workspace.')
  const drafts = org.referenceDrafts ??= []
  if (data.operation === 'propose') {
    const source = person.memory.find(m=>m.id===data.noteId && m.active)
    requireThat(source && !source.source?.jobId, 'Choose an active, direct owner note.')
    requireThat(!drafts.some(d=>d.noteId===source.id), 'Review the existing draft first.')
    const text = clean(data.text,'a team reference',800)
    requireThat(data.confirm===true, 'Confirm the reference contains no private information.')
    const item = {id:ctx.id(),employeeId:person.id,noteId:source.id,sourceVersion:source.version,text,at:ctx.now}
    drafts.unshift(item)
    ctx.event('team.reference.proposed','Owner review requested. The note remains private.',person.id)
    return {id:item.id}
  }
  const index = drafts.findIndex(d=>d.id===data.draftId && d.employeeId===person.id)
  requireThat(index>=0,'This draft is no longer waiting for review.')
  const draft = drafts[index]
  if (data.operation === 'discard') {
    drafts.splice(index,1)
    ctx.event('team.reference.discarded','Discarded a proposed reference.',person.id)
    return {id:draft.id}
  }
  requireThat(data.operation==='approve' && data.confirm===true, 'Review the proposed text first.')
  requireThat(person.memory.some(m=>m.active && m.id===draft.noteId && m.version===draft.sourceVersion),
    'The source note changed. Discard the draft and review the latest note.')
  const result = filesCommand(org,'files.add',{name:data.name,text:draft.text},ctx)
  drafts.splice(index,1)
  ctx.event('team.reference.approved','Reference saved in Files. No employee has access.',person.id)
  return result
}

function changeAvailability(org, person, data, ctx) {
  if (data.operation === 'archive') {
    requireThat(!org.computers?.[person.id]?.held,'Return private control before archiving this employee.')
    requireThat(!org.employees.some(e => !e.archived && e.managerId === person.id), 'Move this employee’s direct reports first.')
    requireThat(!org.jobs.some(j => j.employeeId === person.id && active(j)), 'Stop active assignments before archiving.')
    person.archived = true
    clearRoleGrants(org,person.id,ctx)
    org.referenceDrafts = (org.referenceDrafts||[]).filter(d=>d.employeeId!==person.id)
    for(const file of org.files||[])file.grants=file.grants.filter(id=>id!==person.id)
    for(const j of org.jobs)if(j.employeeId===person.id&&j.documents?.length)j.fileAccessRevoked=true
    person.managerId = null
    person.access = {draft:false, leadIds:[], maxLeads:0}
  } else if (data.operation === 'resume') {
    person.archived = false
  } else requireThat(['pause','away'].includes(data.operation), 'Choose a valid availability change.')
  if (data.operation === 'away') {
    requireThat(typeof data.until === 'string' && Date.parse(data.until) > Date.parse(ctx.now), 'Choose a future return date.')
    person.awayUntil = new Date(data.until).toISOString()
  } else person.awayUntil = null
  person.paused = data.operation !== 'resume'
  return {archive:'Archived and removed draft access',resume:'Reactivated',pause:'Paused',away:'Away until '+person.awayUntil}[data.operation]
}

function handoff(org, person, data, ctx) {
  const job = org.jobs.find(j => j.id === data.jobId && j.employeeId === person.id)
  requireThat(job?.linux!=='account'&&job?.linux!=='site','Account access belongs to one employee. Create a separate request.')
  requireThat(job && !job.superseded && ['stopped','failed'].includes(job.status) && !job.result && !job.quoteIds?.length && !job.artifacts?.length && !job.journal?.pending && !job.archived, 'Only stopped or failed work without saved results can be reassigned.')
  requireThat(job.updatedAt === data.updatedAt && data.to !== person.id, 'Check the current assignment and choose a different employee.')
  const next = org.employees.find(e => e.id === data.to)
  if(next?.localModel||data.toVersion!==undefined) {
    requireThat(next&&data.toVersion===next.version,'Review the receiving employee’s latest permissions and model.')
    requireModel(org,data,next)
  }
  requireThat(!org.computers?.[next?.id]?.archived, 'Restore the receiving employee’s computer first.')
  const proposed = {...job,employeeId:data.to}
  canRun(next, proposed, org)
  if (proposed.review) validateReview(org, proposed)
  if (proposed.documents?.length) fileContext(org,proposed)
  // Reservation events predate the reassignment. Preserve their original
  // owner even after this job is retried under a different employee.
  job.reservationOwners ??= []
  const attributed = new Set(job.reservationOwners.map(item=>item.eventId))
  for (const event of org.events) {
    if (event.objectId !== job.id) continue
    if (event.type === 'team.handoff') break
    if (reservationEvent(event) && event.id && !attributed.has(event.id)) {
      job.reservationOwners.push({eventId:event.id,employeeId:person.id})
    }
  }
  job.employeeId = next.id
  job.updatedAt = ctx.now
  ctx.event('team.handoff', `${person.name} handed unfinished work to ${next.name}. Review the assignment before retrying.`, job.id)
  return {id:job.id}
}

// A link in Work is not authority to read the parent. Collaboration starts
// with a new question and only the recipient's already-granted file versions.
function collaborate(org, person, data, ctx) {
  const source=org.jobs.find(j=>j.id===data.jobId && j.employeeId===person.id)
  requireThat(source?.status==='completed' && source.updatedAt===data.updatedAt && !source.archived && !source.fileAccessRevoked,
    'Choose a current completed assignment with access intact.')
  const member=org.employees.find(e=>e.id===data.recipient && e.id!==person.id)
  requireThat(member && member.version===data.recipientVersion, 'Review the second employee and their permissions.')
  requireModel(org,data,member)
  const key=clean(data.requestKey,'a request reference',64)
  requireThat(/^[a-zA-Z0-9-]+$/.test(key), 'Reopen the collaboration request.')
  const payload={employeeId:member.id,leadIds:[],title:'Follow-up for '+member.name,
    instruction:clean(data.instruction,'a separate assignment',4000),documents:data.documents??[],
    parentId:source.id,requestKey:'collaboration/'+key}
  canRun(member,payload,org)
  fileContext(org,payload)
  const result = ctx.createJob(payload)
  const child=org.jobs.find(j=>j.id===result.id)
  requireThat(child?.employeeId===member.id,'Reopen the current work and review its owner.')
  if (!child.collaboration) {
    child.collaboration={sourceEmployeeId:person.id,recipientId:member.id,at:ctx.now}
    ctx.event('team.collaboration',member.name+' received a separate assignment with '+payload.documents.length+' selected files.',source.id)
  }
  return result
}

const reservationEvent = e => e.type === 'job.created' || e.type === 'job.retry'

const effectiveModel=(org,person)=>person?.localModel||org.settings?.model
function requireModel(org,data,person) {
  requireThat(!org.sample && org.settings?.model && org.settings.verifiedAt && effectiveModel(org,person)===data.model,
    'Review the verified local model and selected destination first.')
}

// Waiting work is a draft with no worker, grants or attempt reservation.
// Claim and enqueue share the same workspace transaction.
function waiting(org,data,ctx) {
  requireThat(!org.sample,'Use a live company to prepare unassigned work.')
  const queue = org.waitingWork ??= []
  if (data.operation==='save') {
    const item = {id:ctx.id(),title:clean(data.title,'a title',90),instruction:clean(data.instruction,'the assignment',4000),
      department:department(data.department),createdAt:ctx.now}
    queue.unshift(item)
    ctx.event('team.waiting.saved','Unassigned work saved. No employee has received it.',item.id)
    return {id:item.id}
  }
  const index = queue.findIndex(d=>d.id===data.itemId)
  requireThat(index>=0,'This item is no longer waiting for an owner.')
  const draft = queue[index]
  if (data.operation==='discard') {
    requireThat(data.confirm===true,'Confirm removal of this unassigned draft.')
    queue.splice(index,1)
    ctx.event('team.waiting.discarded','Discarded unassigned work.',draft.id)
    return {id:draft.id}
  }
  requireThat(data.operation==='assign','Choose an unassigned item.')
  const target = org.employees.find(e=>e.id===data.employeeId)
  requireThat(target && target.version===data.employeeVersion,'Review the current employee profile first.')
  requireModel(org,data,target)
  const payload={employeeId:target.id,title:draft.title,instruction:draft.instruction,leadIds:[],requestKey:'waiting/'+draft.id}
  canRun(target,payload,org)
  const result=ctx.createJob(payload)
  queue.splice(index,1)
  ctx.event('team.waiting.assigned','Previously unassigned work given to '+target.name+'.',result.id)
  return result
}

function ask(org, person, data, ctx, trial) {
  requireModel(org,data,person)
  const key=clean(data.requestKey,'a request reference',64)
  requireThat(/^[a-zA-Z0-9-]+$/.test(key),'Reopen this conversation.')
  const title=trial ? 'Trial · '+person.name : 'Question for '+person.name
  const instruction=trial
    ? 'Draft one internal example. List three questions you would ask before starting a fictional website project. Keep it under 100 words.'
    : clean(data.question,'a question',4000)
  const payload={employeeId:person.id,leadIds:[],title,instruction,requestKey:(trial?'trial/':'ask/')+key}
  canRun(person,payload,org)
  const result = ctx.createJob(payload)
  const job = org.jobs.find(j=>j.id===result.id)
  requireThat(job && job.employeeId===person.id,'This request belongs to another employee.')
  if (!job.teamMessage) {
    job.teamMessage={kind:trial?'trial':'question',recipient:person.id,version:person.version}
    ctx.event(trial?'team.trial':'team.ask',title+' · Internal response only.',job.id)
  }
  if(!trial && org.questionDrafts?.[person.id]?.trim()===instruction)delete org.questionDrafts[person.id]
  return result
}

function reportingPreview(org,person,id) {
  manager(org,id,person.id)
  const target=org.employees.find(e=>e.id===id)
  return {managerId:id,managerVersion:target?.version??null,name:target?.name||'You',
    reports:org.employees.filter(e=>e.managerId===person.id && !e.archived).map(e=>e.id),
    assignments:org.jobs.filter(j=>j.employeeId===person.id && active(j)).map(j=>j.id),
    routines:(org.routines||[]).filter(r=>r.employeeId===person.id && !r.paused).map(r=>r.id)}
}

// Mirror Runner.checkCapacity. Submitted work consumes one company attempt
// immediately, including stopped attempts. This is not a monetary hold.
function usage(org, person, now) {
  const day = now.slice(0,10)
  const limit = org.settings?.daily ?? 100
  const jobs = new Map(org.jobs.map(j=>[j.id,j]))
  const transferred = new Set()
  const indices = new Map()
  const reservations = []
  let used = 0
  let unknown = 0
  for (const event of org.events) {
    const job = jobs.get(event.objectId)
    if (event.type === 'team.handoff') transferred.add(event.objectId)
    if (!reservationEvent(event) || event.at.slice(0,10) !== day) continue
    used++
    if (!job) { unknown++; continue }
    const offset = indices.get(job.id) || 0
    indices.set(job.id,offset+1)
    const attempt = offset ? job.attempts?.at(-offset) : job
    const owner = transferred.has(job.id)
      ? job.reservationOwners?.find(item=>item.eventId===event.id)?.employeeId
      : job.employeeId
    if (!owner) { unknown++; continue }
    if (owner !== person.id) continue
    reservations.push({
      id:event.id, jobId:job.id, title:job.title, at:event.at, model:attempt?.model||job.model,
      attemptId:offset ? attempt?.id : job.attemptId,
      kind:event.type === 'job.retry' ? 'Retry or resume' : 'Assignment',
      status:attempt?.status || 'unknown'
    })
  }
  return {day,limit,used,remaining:Math.max(0,limit-used),unknown,reservations}
}

export function teamCommand(org, command, data, ctx) {
  requireThat(object(data), 'Reopen Team and try again.')
  requireThat(ctx.actor==null || ctx.actor==='Owner','Only the owner can manage Team.')
  if (command==='team.waiting') return waiting(org,data,ctx)
  if (command === 'team.hire') {
    const {name,role,instructions} = profile(org, data)
    const person = employee(ctx.id(), name, role, instructions, manager(org,data.managerId ?? null))
    person.createdAt = ctx.now
    person.department=department(data.department)
    if (data.maxLeads!==undefined) {
      requireThat(Number.isInteger(data.maxLeads) && data.maxLeads>=0 && data.maxLeads<=25,'Choose a lead limit from 0 to 25.')
      person.access.maxLeads=data.maxLeads
    }
    if(data.blockModel===true) person.modelBlocked=true
    org.employees.push(person)
    ctx.event(command,`Added ${name} · ${role}. No assignment started.`,person.id)
    return {id:person.id}
  }
  const person = org.employees.find(e => e.id === data.id)
  requireThat(person, 'Select an employee in this company.')
  requireThat(data.version === person.version, 'This profile changed. Reopen it before saving.')
  if (command === 'team.usage') {
    requireThat(!org.sample,'The example has no live usage.')
    requireThat(ctx.actor == null || ctx.actor === 'Owner','Only the owner can inspect usage.')
    return usage(org, person, ctx.now)
  }
  const restoring = command === 'team.availability' && data.operation === 'resume'
  requireThat(!person.archived || restoring || command === 'team.handoff', 'Reactivate this employee before making changes.')
  let message
  switch (command) {
    case 'team.saveQuestion': {
      requireThat(!org.sample,'Use a live company to save questions.')
      requireThat(typeof data.text==='string' && data.text.length<=4000,'Keep your question under 4,000 characters.')
      if(data.text.trim()) clean(data.text,'a question',4000)
      org.questionDrafts ??= {}
      if(data.text.trim())org.questionDrafts[person.id]=data.text
      else delete org.questionDrafts[person.id]
      return {id:person.id}
    }
    case 'team.ask': return ask(org,person,data,ctx,false)
    case 'team.trial': return ask(org,person,data,ctx,true)
    case 'team.reference': return sharedNote(org,person,data,ctx)
    case 'team.collaborate': return collaborate(org,person,data,ctx)
    case 'team.previewMove': return reportingPreview(org,person,data.managerId)
    case 'team.report': {
      const rule=org.routines?.find(r=>r.id===data.routineId && r.employeeId===person.id)
      const work=org.jobs.find(j=>j.id===data.jobId && j.status==='completed' && j.employeeId===person.id)
      const artifact=work?.artifacts?.find(a=>a.name==='Result.txt')
      requireThat(rule?.history?.some(h=>h.jobId===work?.id) && artifact && work.result===artifact.content &&
        artifact.digest===createHash('sha256').update(JSON.stringify(work.result)).digest('hex'),
        'The saved report cannot be verified. Check Work before trusting the result.')
      return {id:work.id}
    }
    case 'team.edit': {
      const role = clean(data.role,'a responsibility',120)
      const instructions = clean(data.instructions,'instructions',8000)
      const unit = department(data.department??person.department)
      if(role!==person.role)clearRoleGrants(org,person.id,ctx)
      ;(person.history ??= []).push({version:person.version,role:person.role,department:person.department||'',instructions:person.instructions,until:ctx.now,editor:person.editor||'Original profile'})
      Object.assign(person, {role,instructions,department:unit,editor:'Owner'})
      message = 'Revised responsibility and instructions for future assignments'
      break
    }
    case 'team.manager': {
      if (data.preview!==undefined) requireThat(JSON.stringify(data.preview)===JSON.stringify(reportingPreview(org,person,data.managerId)),
        'Reporting line or responsibilities changed. Review the move again.')
      person.managerId = manager(org,data.managerId,person.id)
      const target = org.employees.find(e => e.id === person.managerId)
      message = `Now reports to ${target?.name || 'Owner'}. Access unchanged`
      break
    }
    case 'team.access': {
      const {draft,leadIds,maxLeads} = data
      requireThat(typeof draft === 'boolean' && Number.isInteger(maxLeads) && maxLeads >= 0 && maxLeads <= 25, 'Choose a lead limit from 0 to 25.')
      if (leadIds !== null) checkLeads(org,leadIds)
      person.access = {draft,leadIds,maxLeads}
      message = `Draft access ${draft ? 'enabled' : 'disabled'} · ${leadIds === null ? 'Assigned leads' : leadIds.length+' permitted leads'} · Limit ${maxLeads}`
      break
    }
    case 'team.revoke': {
      requireThat(data.scope==='leads'||data.scope==='work','Choose lead access or all internal work.')
      person.access={draft:data.scope==='leads'&&person.access.draft,leadIds:[],maxLeads:0}
      message=data.scope==='leads'?'Lead access revoked. Affected work must stop':'Internal work and lead access revoked. Active work must stop'
      break
    }
    case 'team.model': {
      requireThat(!org.sample && (ctx.actor == null || ctx.actor === 'Owner'), 'Only the owner can change live model access.')
      requireThat(typeof data.blocked === 'boolean' && data.blocked !== !!person.modelBlocked, 'Review current model access first.')
      if (!data.blocked) {
        requireModel(org,data,person)
      }
      person.modelBlocked = data.blocked
      message = data.blocked ? 'Revoked model access. Active work must stop' : 'Allowed company model access. Earlier work stays stopped'
      break
    }
    case 'team.note': {
      message=changeMemory(org,person,data,ctx)
      if (data.noteId && org.referenceDrafts) org.referenceDrafts=org.referenceDrafts.filter(d=>d.noteId!==data.noteId)
      break
    }
    case 'team.availability': message = changeAvailability(org,person,data,ctx); break
    case 'team.routine': return schedule(org,person,data,ctx)
    case 'team.handoff': return handoff(org,person,data,ctx)
    default: throw new Error('Unknown team action.')
  }
  for (const rule of org.routines || []) {
    if (rule.employeeId !== person.id || rule.paused) continue
    rule.paused = true
    rule.receipt = 'Profile changed. Review the schedule before resuming.'
    rule.version++
    ctx.event('team.routine.paused',rule.title + ' · ' + rule.receipt,rule.id)
  }
  const desktop=org.computers?.[person.id]
  if((person.archived||!person.access?.draft||person.modelBlocked)&&clearAccountAccess(desktop)){
    desktop.version++
    ctx.event('computer.revoked','Removed access to the connected employee account.',person.id)
  }else if((person.paused||person.awayUntil)&&resetSiteAutonomy(desktop,ctx)){
    desktop.version++
    desktop.updatedAt=ctx.now
    ctx.event('computer.autonomy','Employee unavailable. Automatic website actions turned off.',person.id)
  }
  person.version++
  person.updatedAt = ctx.now
  ctx.event(command,`${person.name} · ${message} · v${person.version}`, person.id)
  return {id:person.id}
}

// Civil-time schedules use this device's local zone. A device zone change
// invalidates the old preview, requiring a fresh owner review.
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const grace = 120_000
const minute = 60_000
const localDate = dt => [dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('-')

function nextSlot(rule, instant) {
  if (rule.repeat === 'once') return null
  const start = new Date(rule.startAt)
  if (rule.repeat === 'interval') {
    const period = rule.minutes * minute
    return new Date(+start + (Math.floor((instant - start) / period) + 1) * period).toISOString()
  }
  const today = new Date(instant)
  // Construct each local wall time independently. Date chooses the first
  // occurrence of a repeated wall time. Ignore spring-forward gaps.
  for (let day=0; day<=15; day++) {
    const proposal = new Date(today.getFullYear(),today.getMonth(),today.getDate()+day,start.getHours(),start.getMinutes())
    if (+proposal <= instant || proposal.getHours() !== start.getHours() || proposal.getMinutes() !== start.getMinutes()) continue
    if (rule.repeat === 'daily' || proposal.getDay() === start.getDay()) return proposal.toISOString()
  }
  return null
}
function upcoming(rule, first) {
  const result = []
  let at = first
  while (at && result.length < 3 && (!rule.end || localDate(new Date(at)) <= rule.end)) {
    result.push(at)
    at = nextSlot(rule,Date.parse(at))
  }
  return result
}
function routineJob(rule) {
  return {employeeId:rule.employeeId,title:rule.title,instruction:rule.instruction,leadIds:[],minimum:4000,strict:false}
}
function logOccurrence(rule,ctx,message,jobId=null,slot=ctx.now) {
  rule.history ??= []
  rule.history.unshift({at:ctx.now,slot,message,jobId,version:rule.version})
  rule.history.length=Math.min(rule.history.length,50)
}
function schedule(org, person, data, ctx) {
  requireThat(!org.sample, 'Switch to a live company to schedule work.')
  const prior = data.routineId && org.routines?.find(r => r.employeeId === person.id && r.id === data.routineId)
  if (data.routineId) requireThat(prior && prior.version === data.routineVersion, 'Schedule changed. Check its latest dates.')
  if (data.operation === 'pause') {
    requireThat(prior && !prior.paused, 'This schedule is already paused.')
    prior.paused = true
    prior.version++
    ctx.event('team.routine.paused',`${prior.title} paused. Existing assignments are unchanged.`,prior.id)
    return {id:prior.id}
  }
  if (data.operation==='resolve') {
    requireThat(prior?.missed && prior.missed.slot===data.slot,'Check history. The missed run changed or has already been closed.')
    const message='Missed occurrence closed. No work started.'
    logOccurrence(prior,ctx,message,null,prior.missed.slot)
    prior.missed=null
    prior.receipt=message
    prior.version++
    ctx.event('team.routine.resolved',prior.title+' · '+message,prior.id)
    return {id:prior.id}
  }
  const inactive=data.operation==='inactive'
  if (!inactive) requireThat(org.settings?.model && org.settings.verifiedAt, 'Connect and verify a model before scheduling work.')
  if (data.operation === 'once') {
    requireThat(prior && !prior.draft && prior.employeeVersion === person.version && prior.model === effectiveModel(org,person), 'Check the current profile and model before running.')
    requireThat(!org.jobs.some(j => j.id === prior.lastJobId && active(j)), 'The previous run is still active.')
    canRun(person,routineJob(prior),org)
    const result = ctx.createJob({...routineJob(prior),requestKey:prior.id + '/manual/' + prior.version})
    prior.lastJobId = result.id
    logOccurrence(prior,ctx,'Owner started one run.',result.id)
    prior.version++
    ctx.event('team.routine.once',prior.title + ' queued once. Schedule unchanged.',prior.id)
    return result
  }
  const title = clean(data.title,'a routine name',80)
  const instruction = clean(data.instruction,'an internal assignment',2000)
  const startAt = data.startAt
  requireThat(typeof startAt === 'string' && Date.parse(startAt) > Date.parse(ctx.now) && new Date(startAt).getFullYear() <= 2100, 'Choose a future start through 2100.')
  requireThat(data.zone === zone(), 'The device time zone changed. Check the dates again.')
  const repeat = data.repeat
  requireThat(['once','daily','weekly','interval','event'].includes(repeat), 'Choose when this work should repeat.')
  const minutes = repeat === 'interval' ? data.minutes : null
  if (repeat === 'interval') requireThat(Number.isInteger(minutes) && minutes >= 15 && minutes <= 43200, 'Choose an interval of 15 to 43,200 minutes.')
  const end = data.end || null
  if (end) requireThat(typeof end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(end) && localDate(new Date(end+'T12:00')) === end && localDate(new Date(startAt)) <= end, 'Choose a valid end date on or after the first run.')
  const trigger = repeat === 'event' ? data.trigger : null
  if (repeat === 'event') requireThat(['import.committed','quote.approved'].includes(trigger), 'Choose a supported business event.')
  const rule = {trigger,employeeId:person.id,title,instruction,startAt:new Date(startAt).toISOString(),repeat,minutes,zone:data.zone,end,model:effectiveModel(org,person)||''}
  const dates = repeat === 'event' ? [] : upcoming(rule,rule.startAt)
  if(!inactive) canRun(person,routineJob(rule),org)
  if (data.operation === 'preview') return {dates,rule}
  if (!inactive) {
    requireThat(data.operation === 'activate' && data.consent === true && JSON.stringify(data.preview) === JSON.stringify(rule), 'Review the start dates and confirm the schedule.')
    requireThat(!(org.routines || []).some(r => r !== prior && r.employeeId === person.id && !r.paused && r.title.toLowerCase() === title.toLowerCase()), 'An active routine already uses this name.')
  }
  org.routines ??= []
  const row = prior || {id:ctx.id(),version:0}
  Object.assign(row,rule,{dates,receipt:'',version:row.version+1,paused:inactive,draft:inactive,updatedAt:ctx.now,employeeVersion:person.version})
  if (!prior) org.routines.push(row)
  if (inactive) ctx.event('team.routine.inactive',title+' · Saved inactive. No scheduled work.',row.id)
  else ctx.event('team.routine.active',`${title} · Next run ${dates[0] || 'on '+trigger} · ${person.name}`,row.id)
  return {id:row.id}
}

// The service serializes a company's mutation, event cursor and job in a
// single transaction. A burst of matching business events wakes one task.
function dueSlot(rule, at, org) {
  if (rule.paused) return null
  if (rule.repeat !== 'event') return Date.parse(rule.dates[0]) <= at ? rule.dates[0] : null
  if (Date.parse(rule.startAt) > at) return null
  for (const event of org.events) {
    if (event.id === rule.cursor) break
    if (event.type === rule.trigger && Date.parse(event.at) >= Date.parse(rule.startAt) &&
        Date.parse(event.at) <= at && (!rule.end || localDate(new Date(event.at)) <= rule.end)) return event.at
  }
  return null
}

export function hasDue(org, now) {
  return !org.sample && !!org.routines?.some(r => dueSlot(r,+new Date(now),org))
}

export function runDue(org, ctx, createJob) {
  if (!hasDue(org,ctx.now)) return 0
  const now = Date.parse(ctx.now)
  let count = 0
  for (const rule of org.routines) {
    const slot = dueSlot(rule,now,org)
    if (!slot) continue
    if (rule.repeat === 'event') rule.cursor = org.events[0].id
    const person = org.employees.find(e => e.id === rule.employeeId)
    let message,jobId=null
    try {
      requireThat(org.settings?.verifiedAt && org.settings.model && effectiveModel(org,person)===rule.model,'The model connection changed. Check its destination.')
      requireThat(rule.zone === zone(), 'The device time zone changed. Check the next dates.')
      requireThat(person?.version === rule.employeeVersion, 'The employee profile changed. Review the schedule.')
      const payload = routineJob(rule)
      canRun(person,payload,org)
      const previous = org.jobs.find(j => j.id === rule.lastJobId)
      if (now - Date.parse(slot) > grace) {
        message = 'Missed start skipped. No catch-up work created.'
        rule.missed={slot}
      }
      else if (previous && active(previous)) message = 'Skipped because the previous run is still active.'
      else {
        const result = createJob({...payload,requestKey:rule.id+'/slot/'+(rule.repeat === 'event'?rule.cursor:slot)})
        rule.lastJobId = result.id
        jobId=result.id
        count++
        message = 'Assignment queued.'
      }
      if (rule.repeat !== 'event') {
        rule.dates = upcoming(rule,nextSlot(rule,now))
        if (!rule.dates.length) rule.paused = true
      }
    } catch (error) {
      rule.paused = true
      message = 'Paused. '+error.message
    }
    rule.lastAt = slot
    rule.receipt = message
    logOccurrence(rule,ctx,message,jobId,slot)
    rule.version++
    ctx.event('team.routine.trigger',`${rule.title} · ${slot} · ${message}`,rule.id,'RunOrgs')
  }
  return count
}
