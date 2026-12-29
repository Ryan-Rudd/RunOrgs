import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Service} from '../desktop/service/service.mjs'

async function composer(t){
  const root=mkdtempSync(join(tmpdir(),'runorgs-composer-'))
  const key=randomBytes(32)
  let s=new Service({root,key})
  t.after(()=>{s.close();rmSync(root,{recursive:true,force:true})})
  const call=(command,data)=>s.call(command,data)
  const org=()=>s.snapshot().org
  const restart=()=>{s.close();s=new Service({root,key})}
  await call('org.create',{name:'Synthetic company'})
  return {call,org,restart}
}
test('staging never grants read access, switched companies cannot use previous inputs, restart preserves chips',async t=>{
  const {call,org,restart}=await composer(t)
  const id=org().id,employeeId=org().employees[0].id
  const file=await call('files.add',{name:'Brief.txt',text:'Synthetic lead brief'})
  const input={scope:'home',employeeId,documents:[file],intent:'Ask'}
  await assert.rejects(call('draft.inputs',input),/grant/)
  assert.deepEqual(org().files[0].grants,[])
  await call('files.grant',{...file,employeeId})
  await call('draft.inputs',input)
  await call('draft.save',{scope:'home',text:'What is in this brief?'})
  await call('org.create',{name:'Other synthetic company'})
  assert.deepEqual(org().drafts,{})
  await assert.rejects(call('draft.inputs',input))
  await call('org.switch',{id})
  restart()
  assert.deepEqual(org().drafts.homeInputs.documents,[file])
  assert.equal(org().drafts.recipient,employeeId)
  await call('files.revoke',{...file,employeeId})
  await assert.rejects(call('draft.inputs',{...input,scope:'assign'}))
  await call('draft.inputs',{...input,documents:[]})
  await call('draft.submitted',{text:'An older draft',recipient:employeeId})
  assert.ok(org().drafts.homeInputs)
  await call('draft.submitted',{text:org().drafts.home,recipient:employeeId})
  assert.equal(org().drafts.homeInputs,undefined)
})
test('draft attachments reject mixed, unavailable and repeated records and stale file versions',async t=>{
  const {call,org}=await composer(t)
  const {id}=await call('business.lead',{company:'Sample customer',contact:'test@invalid.example'})
  const employeeId=org().employees[0].id
  const file=await call('files.add',{name:'Brief.md',text:'A local test'})
  await call('files.grant',{...file,employeeId})
  const input={scope:'assign',employeeId,leadIds:[id],intent:'Assign'}
  await call('draft.inputs',input)
  for(const patch of [{intent:'Ask'},{leadIds:[id,id]},{leadIds:['missing']},{documents:[file]},{leadIds:[],documents:[file,file]}]){
    await assert.rejects(call('draft.inputs',{...input,...patch}))
  }
  assert.deepEqual(org().drafts.assignInputs.leadIds,[id])
  await call('files.revise',{...file,text:'Updated test'})
  await assert.rejects(call('draft.inputs',{...input,leadIds:[],documents:[file]}))
  await call('draft.save',{scope:'assign',text:'',clearInputs:true})
  assert.equal(org().drafts.assignInputs,undefined)
})
