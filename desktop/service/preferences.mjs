import {createHash} from 'node:crypto'
import {statfsSync} from 'node:fs'
import {freemem,totalmem} from 'node:os'

const clock = value => typeof value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
function localTime(zone,at) {
  const fields = new Intl.DateTimeFormat('en-GB',{
    timeZone:zone,
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).formatToParts(at)
  const parts=Object.fromEntries(fields.map(p=>[p.type,p.value]))
  return parts.hour+':'+parts.minute
}

function quiet(prefs,time) {
  const {start,end}=prefs
  if (!prefs.quiet) return false
  return start<end ? start<=time && time<end : start<=time || time<end
}

function alerts(data) {
  const {enabled,quiet:quietEnabled,start,end,zone,failuresOnly}=data
  if (![enabled,quietEnabled,failuresOnly].every(v=>typeof v==='boolean')) throw Error('Choose the alerts to receive.')
  if (!clock(start) || !clock(end) || (quietEnabled && start===end)) throw Error('Enter different start and end times for quiet hours.')
  if (typeof zone!=='string' || !zone || zone.length>100) throw Error('Choose a time zone.')
  try {localTime(zone,new Date())} catch {throw Error('Choose a valid time zone.')}
  const prefs={quiet:quietEnabled,start,end,zone,failuresOnly}
  return prefs
}

// The shell also checks the foreground window, notification capability and
// lock state. Evaluate the wall clock in the selected zone at delivery time.
export function shouldNotify(org,event,at=new Date()) {
  if (org?.sample || !org?.settings?.notifications || !['job.completed','job.failed','job.interrupted'].includes(event?.type)) return false
  if(Date.parse(org.settings.snoozeUntil)>at.getTime())return false
  const prefs=org.settings.alerts
  if (!prefs) return true
  if (prefs.failuresOnly && event.type==='job.completed') return false
  try {return !quiet(prefs,localTime(prefs.zone,at))} catch {return false}
}

function disconnect(org,data,ctx,signOut) {
  const {model,verifiedAt}=org.settings
  if ((!model && !signOut) || (model||'')!==data.model || (verifiedAt||null)!==data.verifiedAt) {
    throw Error('The model selection changed. Review the current connection.')
  }
  for(const person of org.employees||[])if(person.localModel){
    delete person.localModel;delete person.localVerifiedAt;person.version++
  }
  org.settings.model=''
  delete org.settings.verifiedAt
  org.settings.modelEpoch=ctx.id()
  for (const job of org.jobs) {
    if (job.status!=='running' && job.status!=='queued') continue
    job.status=job.status==='queued' ? 'stopped' : 'stopping'
    job.updatedAt=ctx.now
    job.error='Model access removed.'
    ctx.event('job.stop',job.status==='stopped'?'Cancelled before starting.':'Model access removed. Waiting for the worker to stop.',job.id)
  }
  for (const rule of org.routines || []) {
    if (rule.paused) continue
    rule.paused=true
    rule.version++
    rule.receipt='Model disconnected. Review the schedule before resuming.'
    ctx.event('team.routine.paused',rule.receipt,rule.id)
  }
  if (signOut) {
    org.paused=true
    if (org.search) org.search.recent=[]
    ctx.event('session.signedOut','Owner signed out locally. Company work paused and model disconnected.',org.id)
  } else ctx.event('model.revoked','Model access removed for the company. Schedules paused.',org.id)
}

// The native archive reader already authenticated and validated the source.
// Check the persisted target independently after the company has been reopened.
function checkRestored(org,ctx) {
  const restored=org.events.find(e=>e.type==='restore.done')
  if (!restored) throw Error('Open a restored company to check the copy.')
  let outputs=0, references=0, missing=0, damaged=0
  const files=org.files || []
  const versions=new Map(files.map(f=>[f.id,new Set([f.version,...f.history.map(h=>h.version)])]))
  for (const job of org.jobs) {
    for (const row of job.artifacts || []) {
      outputs++
      if (createHash('sha256').update(JSON.stringify(row.content)).digest('hex')!==row.digest) damaged++
    }
    for (const ref of job.documents || []) {
      references++
      if (!versions.get(ref.id)?.has(ref.version)) missing++
    }
  }
  const isolated=org.paused && !org.settings.model && !org.routines?.some(r=>!r.paused) &&
    org.employees.every(e=>e.paused && !e.access.draft) && files.every(f=>!f.grants.length) &&
    !org.jobs.some(j=>['queued','running','stopping'].includes(j.status))
  return {restoredAt:restored.at,checkedAt:ctx.now,leads:org.leads.length,quotes:org.quotes.length,
    records:org.records.length,files:files.length,outputs,references,missing,damaged,isolated}
}

function hostCheck(org,ctx) {
  let diskAvailable=null
  try {
    if (ctx.root) {
      const {bavail,bsize}=statfsSync(ctx.root)
      if (Number.isSafeInteger(bavail*bsize) && bavail>=0) diskAvailable=bavail*bsize
    }
  } catch { /* A filesystem may not expose volume statistics. */ }
  return {
    checkedAt:ctx.now,platform:process.platform,arch:process.arch,
    memoryAvailable:freemem(),memoryTotal:totalmem(),diskAvailable,
    companyBytes:Buffer.byteLength(JSON.stringify(org)),uptime:Math.floor(process.uptime())
  }
}

export function preferencesCommand(org,command,data,ctx) {
  if (ctx.actor!=null && ctx.actor!=='Owner') throw Error('Only the owner can change these settings.')
  if (command==='settings.checkHost') return hostCheck(org,ctx)
  if (command==='settings.reset') {
    Object.assign(org.settings,{theme:'system',comfortable:false,notifications:false})
    delete org.settings.alerts
    delete org.settings.snoozeUntil
    return
  }
  if (org.sample) throw Error('Choose a live company to change these settings.')
  switch (command) {
    case 'settings.checkRestored': return checkRestored(org,ctx)
    case 'settings.wake':
      delete org.settings.snoozeUntil
      return
    case 'settings.snooze':
      if(!org.settings.notifications)throw Error('Notifications are off.')
      org.settings.snoozeUntil=new Date(Date.parse(ctx.now)+3600000).toISOString()
      ctx.event('notifications.snoozed','Desktop notifications snoozed for one hour. Work and Inbox remain active.',org.id)
      return
    case 'settings.notifications':
      delete org.settings.snoozeUntil
      org.settings.alerts=alerts(data)
      org.settings.notifications=data.enabled
      return
    case 'settings.revokeModel':
    case 'settings.signOut':
      return disconnect(org,data,ctx,command==='settings.signOut')
    default: throw Error('Unknown settings action.')
  }
}
