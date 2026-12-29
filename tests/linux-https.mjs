// Smoke-test the restricted reader over real TLS, independently of the
// isolated sign-in fixture. No production workspace, existing profile or user
// information is used. No sign-in is attempted at this public example page.
import {LinuxController} from '../desktop/linux/controller.mjs'
import {company} from '../desktop/service/company.mjs'
import {computerCommand,metadata} from '../desktop/service/computer.mjs'
import {context} from '../desktop/service/store.mjs'
import assert from 'node:assert/strict'

const org=company({name:'Disposable HTTPS check'})
const employeeId=org.employees[0].id
const owner={
  s:{runner:{running:new Map()}},
  scope(company,id){
    assert.equal(company,org.id)
    assert.equal(id,employeeId)
    return structuredClone(org)
  },
  mutate(company,id,action,data){
    this.scope(company,id)
    return computerCommand(org,action,{...data,employeeId:id},context(org))
  }
}
const desktop=new LinuxController(owner)
const url='https://example.org/'
const call=(name,data={})=>desktop.command('linux.'+name,{employeeId,...data},org.id)
try{
  const status=await call('status')
  assert(status.ready,status.message)
  await call('start',{network:true})
  const lease=await call('take')
  await call('app',{...lease,app:'connect',url,confirm:true})
  await call('grant',{...lease,url,confirm:true})
  await call('release',{...lease,mode:'resume'})
  const version=metadata(org,employeeId).grantVersion
  const read=()=>desktop.accountRead(org.id,employeeId,url,version,AbortSignal.timeout(65000))
  const result=await read()
  assert.equal(result.url,url)
  // The reader extracts main text only. The title is outside that region.
  assert.match(result.text,/documentation examples/i)
  assert.deepEqual(result.links,[])
  await call('revoke')
  await assert.rejects(read)
  console.log('PASS real HTTPS site, single-page Firefox filter, no onward links and revoked access.')
}finally{
  await desktop.lock()
  try{
    for(const id of [employeeId,'connected-account:'+employeeId])
      await desktop.host.erase(org.id,id)
  }finally{await desktop.close()}
}
