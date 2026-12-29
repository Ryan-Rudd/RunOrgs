import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'
import {nextBackup, ScheduledBackups} from '../desktop/scheduled-backup.mjs'
import {company} from '../desktop/service/company.mjs'
import {WorkspaceStore} from '../desktop/service/store.mjs'

test('daily backup timing handles missing hours, repeated hours and invalid schedules',()=>{
  const next = (time, now) => new Date(nextBackup(time,'America/New_York',Date.parse(now))).toISOString()
  assert.equal(next('02:30','2026-03-08T06:45Z'),'2026-03-08T07:00:00.000Z')
  assert.equal(next('01:30','2026-11-01T05:29Z'),'2026-11-01T05:30:00.000Z')
  assert.equal(next('01:30','2026-11-01T05:30Z'),'2026-11-02T06:30:00.000Z')
  assert.throws(()=>nextBackup('24:00','UTC',Date.now()))
  assert.throws(()=>nextBackup('18:00','Bogus/Zone',Date.now()))
})

test('automatic snapshots are opt in, encrypted, scoped, deduplicated, resumable and fail closed on corruption',async()=>{
  const root=await mkdtemp(join(tmpdir(),'runorgs-scheduled-'))
  const db=new WorkspaceStore(root,randomBytes(32))
  const org=company({name:'Private synthetic fixture'})
  db.insert(org)
  let at=Date.parse('2026-03-08T17:59Z')
  let jobs=new ScheduledBackups(db,()=>{},()=>at)
  const status=()=>jobs.settings(org,{action:'status'},()=>{})
  try {
    assert.equal((await status()).enabled,false)
    await assert.rejects(jobs.settings({...org,sample:true},{action:'save',enabled:true},()=>{}))
    await jobs.settings(org,{action:'save',enabled:true,time:'18:00',zone:'UTC'},()=>{})
    assert.equal((await status()).files.length,0)
    at+=60000
    await Promise.all([jobs.tick(),jobs.tick()])
    assert.equal((await status()).files.length,1)
    const {name}=(await status()).files[0]
    const location=join(root,'Scheduled backups',org.id,name)
    const bytes=await readFile(location)
    assert.equal(bytes.includes(org.name),false)
    assert.equal((await jobs.open(org,name)).company,org.name)
    await assert.rejects(jobs.open(org,'../'+name))
    await assert.rejects(jobs.open(company({name:'Another'}),name))
    jobs.close()
    at+=86400000*5
    jobs=new ScheduledBackups(db,()=>{},()=>at)
    await jobs.tick()
    assert.equal((await status()).files.length,2)
    const restored=await jobs.open(org,name,true)
    assert.equal(restored.paused,true)
    assert.equal(restored.name,org.name)
    bytes[bytes.length-1]^=1
    await writeFile(location,bytes)
    await assert.rejects(jobs.open(org,name,true),/Cannot unlock/)
    await jobs.settings(org,{action:'save',enabled:false},()=>{})
    at+=86400000
    await jobs.tick()
    assert.equal((await status()).files.length,2)
  } finally {jobs.close();db.close();await rm(root,{recursive:true,force:true})}
})
