import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Service} from '../desktop/service/service.mjs'
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'runorgs-session-')),key=randomBytes(32)
  let service
  const open=()=>{service?.close();service=new Service({root,key});return service}
  t.after(()=>{service.close();rmSync(root,{force:true,recursive:true})})
  return {open,root}
}
test('unfinished setup is encrypted, resumable and scoped to its origin',async t=>{
  const {open,root}=fixture(t)
  let app=open()
  const draft={path:'start',name:'Unpublished Workshop',description:'Planning'}
  await app.call('setup.save',{draft})
  app=open()
  assert.deepEqual(app.snapshot().setup,draft)
  for(const file of readdirSync(root))assert(!readFileSync(join(root,file)).includes(draft.name))
  const {id}=await app.call('org.create',draft)
  assert.equal(app.snapshot().setup,null)
  await app.call('setup.save',{draft})
  await app.call('sample.open')
  assert.equal(app.snapshot().setup,null)
  await assert.rejects(app.call('setup.save',{draft:null},id),/changed/)
  await app.call('org.switch',{id})
  assert.deepEqual(app.snapshot().setup,draft)
})
test('app lock blocks state, mutation and competing requests, and survives restart',async t=>{
  const {open}=fixture(t)
  let app=open()
  await app.call('org.create',{name:'QA'})
  const passphrase=randomBytes(20).toString('hex')
  await assert.rejects(app.call('device.enable',{passphrase,confirm:'mismatch'}))
  await app.call('device.enable',{passphrase,confirm:passphrase})
  await app.call('device.lock')
  assert.deepEqual(await app.call('state'),{org:null,orgs:[],locked:true})
  await assert.rejects(app.call('org.create',{name:'Injected'}),/Unlock/)
  await assert.rejects(app.call('device.disable',{passphrase}),/Unlock/)
  await assert.rejects(app.call('device.unlock',{passphrase:'wrong'}),/Incorrect/)
  app=open()
  assert.equal(app.snapshot().locked,true)
  await app.call('device.unlock',{passphrase},null)
  assert.equal(app.snapshot().org.name,'QA')
  await app.call('device.disable',{passphrase})
  assert.equal(open().snapshot().lockEnabled,false)
})
