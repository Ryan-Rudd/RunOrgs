// Local opt-in copies. The schedule lives in the device store, outside the
// portable company snapshot. Restoring a company never restores its timers.
import {createHmac, randomUUID} from 'node:crypto'
import {constants} from 'node:fs'
import {link,lstat,mkdir,open,readdir,statfs,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {createBackup,restoreBackup,verifyBackup,backupLimit} from './backup.mjs'

const minute = 60000
const policyKey = id => 'backup-schedule:'+id
const filename = /^copy-(\d{13})\.runorgs$/
const folderName = id => {
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw Error('Choose a live company.')
  return id
}

// Walk real minutes in a fixed IANA zone. Use the first valid minute at or
// after a missing spring clock time. A repeated autumn minute fires once.
export function nextBackup(time, zone, now) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || typeof time!=='string') throw Error('Choose a valid backup time.')
  if (typeof zone!=='string'||zone.length>100||!zone) throw Error('Choose a valid time zone.')
  let clock
  try {
    clock = new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  } catch {throw Error('Choose a valid time zone.')}
  const start = clock.format(now)
  const today = start.slice(0,10)
  const tomorrow = start.slice(-5)>=time
  for (let t=now-now%minute+minute;t<=now+50*60*minute;t+=minute) {
    const at = clock.format(t)
    if (tomorrow && at.startsWith(today)) continue
    if (at.slice(-5)>=time) return t
  }
  throw Error('Choose a different backup time.')
}

async function directory(root,id,create=false) {
  let dir = root
  for (const part of ['Scheduled backups',folderName(id)]) {
    dir = join(dir,part)
    if (create) {
      try { await mkdir(dir,{mode:0o700}) }
      catch(e) {if(e.code!=='EEXIST') throw e}
    }
    let info
    try {info = await lstat(dir)}
    catch(e) {if(!create && e.code==='ENOENT')return null; throw e}
    if (!info.isDirectory() || info.isSymbolicLink()) throw Error('Use a local backup directory without links.')
  }
  return dir
}

async function readCopy(file) {
  const info = await lstat(file)
  if (!info.isFile() || info.size>backupLimit) throw Error('Choose a complete local backup file.')
  const fd = await open(file,constants.O_RDONLY | (constants.O_NOFOLLOW||0) | (constants.O_NONBLOCK||0))
  try {
    const actual = await fd.stat()
    if (!actual.isFile() || actual.ino!==info.ino || actual.dev!==info.dev || actual.size!==info.size) throw Error('The backup changed. Refresh the schedule.')
    const bytes = Buffer.alloc(info.size+1)
    let n = 0
    while(n<bytes.length) {
      const {bytesRead} = await fd.read(bytes,n,bytes.length-n,n)
      if(!bytesRead)break
      n+=bytesRead
    }
    if(n!==info.size) throw Error('The backup changed. Refresh the schedule.')
    return bytes.subarray(0,n)
  } finally {await fd.close()}
}

export class ScheduledBackups {
  constructor(store,changed=()=>{},clock=Date.now) {
    this.store=store
    this.changed=changed
    this.clock=clock
    this.closed=false
    this.pending=new Set()
    const run = ()=>this.tick().catch(()=>console.warn('Could not check automatic backups.'))
    this.timer=setInterval(run,minute)
    this.timer.unref()
    this.start=setTimeout(run,0)
    this.start.unref()
  }
  close() {
    this.closed=true
    clearInterval(this.timer)
    clearTimeout(this.start)
  }
  policy(id) {
    return this.store.preference(policyKey(id)) || {enabled:false}
  }
  // Distinct per-company, purpose-specific input to the portable format.
  // Never serialize this value in a preference, event or renderer response.
  #pass(id) {
    return createHmac('sha256',this.store.key).update('RunOrgs/device-backup/v1/'+id).digest('base64')
  }
  async settings(org,data,guard) {
    if(!org || org.sample) throw Error('Choose a live company first.')
    const {id}=org
    if(!['save','status'].includes(data.action)) throw Error('Choose a backup action.')
    const save = data.action==='save'
    if(save && typeof data.enabled!=='boolean') throw Error('Choose a schedule.')
    let files=[], storageError
    try {
      const dir=await directory(this.store.root,id,save && data.enabled)
      if (dir) files=(await readdir(dir,{withFileTypes:true}))
        .filter(f=>f.isFile() && filename.test(f.name))
        .map(f=>({name:f.name,at:Number(f.name.match(filename)[1])}))
        .sort((a,b)=>b.at-a.at)
      if (save && data.enabled) {
        const disk=await statfs(dir)
        if(disk.bavail*disk.bsize < 2*backupLimit) throw Object.assign(Error('Low disk space.'),{code:'ENOSPC'})
      }
    } catch(e) {
      // Inaccessible storage must never prevent turning off a schedule.
      storageError=e.code==='ENOSPC'?'Free up at least 128 MiB before scheduling backups.':'Check access to Scheduled backups in the app data folder.'
      if(save && data.enabled)throw Error(storageError)
    }
    guard()
    let policy=this.policy(id)
    if(save) {
      if(this.pending.has(id))throw Error('A copy is being saved. Try again when it finishes.')
      const {enabled,time,zone}=data
      policy=enabled?{enabled,time,zone,next:nextBackup(time,zone,this.clock())}:{enabled:false}
      this.store.savePreference(policyKey(id),policy)
    }
    return {...policy,files,storageError}
  }
  async open(org,name,restore=false) {
    if(!org || org.sample || typeof name!=='string' || !filename.test(name)) throw Error('Choose a scheduled copy for this company.')
    const dir=await directory(this.store.root,org.id)
    if (!dir) throw Error('Refresh the list of scheduled copies.')
    const bytes=await readCopy(join(dir,name))
    const pass=this.#pass(org.id)
    if (!restore) return {name,...await verifyBackup(bytes,pass,org.id)}
    const copy=await restoreBackup(bytes,pass)
    if(copy.id!==org.id)throw Error('Choose a copy of this company.')
    return copy
  }
  async tick() {
    if(this.closed)return
    for(const id of this.store.ids()) {
      if(this.closed)return
      const policy=this.policy(id)
      if(!policy.enabled || this.pending.has(id) || policy.next>this.clock() || policy.retryAt>this.clock())continue
      this.pending.add(id)
      try {
        await this.#write(id,policy.next)
        if(this.closed)return
        const {time,zone}=policy
        this.store.savePreference(policyKey(id),{enabled:true,time,zone,next:nextBackup(time,zone,this.clock())})
        this.store.update(id,(_,ctx)=>ctx.event('backup.scheduled','Encrypted device backup saved and verified.',id,'RunOrgs'))
      } catch (e) {
        if(this.closed)return
        const error=e.code==='ENOSPC'?'Free space for automatic backups.':'Automatic backup failed. Check storage and backup access.'
        this.store.savePreference(policyKey(id),{...policy,error:error+' Retrying in one hour.',retryAt:this.clock()+60*minute})
        if(!policy.error)this.store.update(id,(_,ctx)=>ctx.event('backup.failed',error,id,'RunOrgs'))
      } finally {this.pending.delete(id)}
      this.changed()
    }
  }
  async #write(id,due) {
    const org=this.store.load(id)
    if(org.sample)throw Error('Examples do not run schedules.')
    const pass=this.#pass(id)
    const dir=await directory(this.store.root,id,true)
    const target=join(dir,'copy-'+due+'.runorgs')
    // Reconcile an interrupted commit without replacing an existing file.
    try {await verifyBackup(await readCopy(target),pass,id);return}
    catch(e){if(e.code!=='ENOENT')throw e}
    const disk=await statfs(dir)
    if(disk.bavail*disk.bsize < 2*backupLimit) throw Object.assign(Error('Low disk space.'),{code:'ENOSPC'})
    const bytes=await createBackup(org,pass)
    if(this.closed)return
    const temp=join(dir,'.'+randomUUID()+'.tmp')
    const fd=await open(temp,'wx',0o600)
    try {
      try {await fd.writeFile(bytes);await fd.sync()} finally {await fd.close()}
      await verifyBackup(await readCopy(temp),pass,id)
      if(!this.closed)await link(temp,target)
    } finally {await unlink(temp)}
  }
}
