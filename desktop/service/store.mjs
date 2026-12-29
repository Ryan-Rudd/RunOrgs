import { DatabaseSync } from 'node:sqlite'
import { createCipheriv, createDecipheriv, randomUUID, randomBytes } from 'node:crypto'
import { mkdirSync, chmodSync } from 'node:fs'
import { join } from 'node:path'

// Only the main process holds the encryption key and the database handle.
// A company revision and its receipts commit in one SQLite transaction.
export class WorkspaceStore {
  constructor(root,key) {
    if (key?.length!==32) throw Error('Unlock your device key store to open RunOrgs.')
    mkdirSync(root,{recursive:true,mode:0o700})
    this.root=root
    this.key=key
    const path=join(root,'workspaces.sqlite')
    this.db=new DatabaseSync(path)
    chmodSync(path,0o600)
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
       CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data BLOB NOT NULL);
       CREATE TABLE IF NOT EXISTS device (id TEXT PRIMARY KEY, data BLOB NOT NULL);
       CREATE TABLE IF NOT EXISTS active (slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT);`)
  }
  seal(org){
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',this.key,iv)
    cipher.setAAD(Buffer.from(org.id))
    return Buffer.concat([iv,cipher.update(JSON.stringify(org),'utf8'),cipher.final(),cipher.getAuthTag()])
  }
  load(id){
    if (!id) return null
    const r=this.db.prepare('SELECT * FROM companies WHERE id=?').get(id)
    if (!r) throw Error('This company is unavailable. Select another workspace.')
    const org=this.open(id,r.data)
    if (org.id!==id || org.rev!==r.rev) throw Error('Workspace integrity check failed.')
    return org
  }
  open(id,blob){
    const data=Buffer.from(blob)
    const decipher=createDecipheriv('aes-256-gcm',this.key,data.subarray(0,12))
    decipher.setAAD(Buffer.from(id))
    decipher.setAuthTag(data.subarray(-16))
    return JSON.parse(Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]))
  }
  preference(id){
    const row=this.db.prepare('SELECT data FROM device WHERE id=?').get(id)
    return row?this.open(id,row.data).value:null
  }
  savePreference(id,value){
    if(value===null)this.db.prepare('DELETE FROM device WHERE id=?').run(id)
    else this.db.prepare('INSERT OR REPLACE INTO device VALUES (?,?)').run(id,this.seal({id,value}))
  }
  get current(){return this.db.prepare('SELECT id FROM active WHERE slot=1').get()?.id ?? null}
  ids(){return this.db.prepare('SELECT id FROM companies').all().map(o=>o.id)}
  select(id) {
    this.load(id)
    this.db.prepare('INSERT OR REPLACE INTO active VALUES (1, ?)').run(id)
  }
  ui(){
    const org=this.load(this.current)
    return {org,setup:this.preference('setup:'+(org?.id||'first')),orgs:this.ids().map(id=>{
      const o=id===org?.id?org:this.load(id)
      return {id,name:o.name,sample:o.sample}
    })}
  }
  atomic(fn){
    this.db.exec('BEGIN IMMEDIATE')
    try{const result=fn();this.db.exec('COMMIT');return result}
    catch(err){this.db.exec('ROLLBACK');throw err}
  }
  insert(org) {
    org.rev=1
    this.atomic(()=>{
      this.db.prepare('INSERT INTO companies VALUES (?,?,?)').run(org.id,1,this.seal(org))
      this.select(org.id)
    })
    return {id:org.id,name:org.name}
  }
  update(id,fn){
    return this.atomic(()=>{
      const o=this.load(id)
      if(!o) throw Error('Choose a company first.')
      const result=fn(o,context(o))
      if (result?.then) throw Error('Asynchronous writes must use a separate transaction.')
      o.rev++
      this.db.prepare('UPDATE companies SET data=?, rev=? WHERE id=?').run(this.seal(o),o.rev,id)
      return result
    })
  }
  close(){this.db.close()}
}

export function context(org){
  const now=new Date().toISOString()
  return {id:randomUUID,now,event(type,message,objectId='',actor='Owner',details){
    const entry={id:randomUUID(),type,message,objectId,actor,at:now,details}
    org.events.unshift(entry)
    return entry
  }}
}
