import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {frappeCommand} from '../desktop/service/frappe.mjs'

const org = {id:randomUUID(), sample:false, records:[], events:[]}
const env = {
  RUNORGS_FRAPPE_URL:'http://127.0.0.1:9876',
  RUNORGS_FRAPPE_WORKSPACE_ID:org.id,
  RUNORGS_FRAPPE_COMPANY:'Forma Studio',
  RUNORGS_FRAPPE_API_KEY:'synthetic-reader',
  RUNORGS_FRAPPE_API_SECRET:'synthetic-secret'
}
const quote = {
  name:'Q-104', doctype:'Quotation', company:'Forma Studio',
  party_name:'Bloom Dental', quotation_to:'Customer',transaction_date:'2026-12-29',valid_till:'2027-01-31',
  currency:'USD',grand_total:2000,modified:'2026-12-29 12:14:01.123456',docstatus:0,
  items:[{item_name:'Website',uom:'Service',qty:1,rate:2000,amount:2000,parent:'Q-104',parenttype:'Quotation',base_cost:1200}],
  owner:'do-not-display',private_notes:'forbidden',_comments:'omitted',source:'private'
}
const pick = {name:quote.name,version:quote.modified}
const get = (type, payload={}, settings=env) => frappeCommand(org,'frappe.'+type,payload,settings)
const response = data => Response.json({data})

test('ERPNext credential configuration is invisible and bound to one non-sample company', async t => {
  let count=0
  t.mock.method(globalThis,'fetch',async()=>{count++;throw Error('Unexpected network call')})
  assert.deepEqual(await get('status'),{configured:true})
  for (const other of [null,{...org,sample:true},{...org,id:randomUUID()}]) {
    assert.deepEqual(await frappeCommand(other,'frappe.status',{},env),{configured:false})
    await assert.rejects(frappeCommand(other,'frappe.list',{},env), /not configured/)
  }
  for (const url of ['http://erp.example','file:///tmp/site','https://u:p@erp.example','https://erp.example/path','https://erp.example?filter=1','https://erp.example/#form','http://localhost.example']) {
    assert.deepEqual(await get('status',{}, {...env,RUNORGS_FRAPPE_URL:url}),{configured:false})
  }
  assert.deepEqual(await get('status',{}, {...env,RUNORGS_FRAPPE_URL:'https://erp.example'}),{configured:true})
  assert.deepEqual(await get('status',{}, {...env,RUNORGS_FRAPPE_API_SECRET:'invalid\r\nheader'}),{configured:false})
  await assert.rejects(get('save'), /read-only/)
  for (const invalid of [{fields:['*']},{page:-1},{page:0.2},{company:'Other'},{url:'https://erp.example'}]) {
    await assert.rejects(get('list',invalid))
  }
  for (const invalid of ['../Customer', 'a?run_method=cancel', 'BAD%2Fid', 'a#b','a\\b',null]) {
    await assert.rejects(get('detail',{...pick,name:invalid}), /unavailable/)
  }
  assert.equal(count,0)
})

test('Company-scoped pagination limits the projected list and performs no implicit write', async t => {
  const rows = Array.from({length:21},(_,i)=>({...quote,name:'TEST-'+i}))
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    requests.push({url:new URL(url),opts})
    return response(rows)
  })
  const list = await get('list',{page:2})
  assert.equal(list.rows.length,20)
  assert.equal(list.hasNext,true)
  const {url,opts} = requests[0]
  assert.equal(opts.method,'GET')
  assert.equal(opts.redirect,'error')
  assert.equal(opts.body,undefined)
  assert.equal(opts.credentials,'omit')
  assert.equal(url.searchParams.get('limit_start'),'40')
  assert.equal(url.searchParams.get('limit_page_length'),'21')
  assert.deepEqual(JSON.parse(url.searchParams.get('filters')),[['company','=','Forma Studio']])
  assert(!JSON.stringify(list).includes('forbidden'))
  assert(!JSON.stringify(list).includes('synthetic-secret'))
  rows[20].company='Another company'
  await assert.rejects(get('list'),/unavailable/)
})

test('Detail read rejects stale revisions, revoked permission, mixed company data and injected children', async t => {
  let first, second
  t.mock.method(globalThis,'fetch', async url => String(url).includes('?') ? response(first) : response(second))
  first=[]
  await assert.rejects(get('detail',pick),/unavailable/)
  first=[{...quote,company:'Other'}]
  await assert.rejects(get('detail',pick),/unavailable/)
  first=[quote]
  second={...quote,modified:'2026-12-29 12:15:01'}
  await assert.rejects(get('detail',pick),/changed/)
  for (const invalid of [
    {...quote,company:'Other'}, {...quote,name:'Q-105'}, {...quote,doctype:'Invoice'},
    {...quote,items:[{...quote.items[0],parent:'Q-105'}]}, {...quote,items:undefined},
    {...quote,items:[{...quote.items[0],amount:undefined}]},
    {...quote,items:[{...quote.items[0],item_name:'synthetic-secret'}]}
  ]) {
    second=invalid
    await assert.rejects(get('detail',pick),error=>!error.message.includes('synthetic'))
  }
  first=[{...quote,grand_total:9999}]
  second=quote
  await assert.rejects(get('detail',pick),/changed/)
})

test('Bounded errors do not expose credentials or service messages', async t => {
  let reply
  t.mock.method(globalThis,'fetch',async()=>reply)
  for (reply of [
    new Response('synthetic-secret',{status:403}), new Response('synthetic-secret',{status:429}),
    new Response('synthetic-secret',{status:500}),Response.json({exc:'synthetic-secret'}),
    Response.json({data:[quote],hidden:'a'.repeat(1048576)}),
    Response.json({data:[{...quote,party_name:'synthetic-secret'}]}),
    new Response('synthetic-secret')
  ]) {
    await assert.rejects(get('list'),error=>!error.message.includes('synthetic'))
  }
})

test('Isolated loopback Frappe fixture serves filtered list and named read, refuses redirects', async t => {
  const requests=[]
  let redirect=false
  const server = createServer((req,res)=>{
    const url = new URL(req.url,'http://127.0.0.1')
    requests.push({url,auth:req.headers.authorization,method:req.method})
    if (redirect) return res.writeHead(302,{location:'/outside'}).end()
    const data = url.pathname.endsWith('/Q-104') ? quote : [quote]
    res.writeHead(200,{'content-type':'application/json; charset=utf-8'})
    res.end(JSON.stringify({data}))
  })
  try {
    await new Promise((resolve,reject)=>{
      server.once('error',reject)
      server.listen(0,'127.0.0.1',resolve)
    })
  } catch(err) {
    if (err.code==='EPERM' || err.code==='EACCES') return t.skip('This sandbox denied loopback binding.')
    throw err
  }
  t.after(()=>{server.closeAllConnections();server.close()})
  const settings={...env,RUNORGS_FRAPPE_URL:'http://127.0.0.1:'+server.address().port}
  const list=await get('list',{},settings)
  assert.equal(list.rows[0].party,'Bloom Dental')
  const detail=await get('detail',pick,settings)
  assert.equal(detail.total,'2000')
  assert.equal(detail.state,'Draft')
  assert.deepEqual(detail.items,[{name:'Website',unit:'Service',quantity:'1',rate:'2000',amount:'2000'}])
  assert.doesNotMatch(JSON.stringify(detail),/forbidden|base_cost|synthetic|do-not-display/)
  assert.deepEqual(requests.map(r=>r.url.pathname),['/api/resource/Quotation','/api/resource/Quotation','/api/resource/Quotation/Q-104'])
  assert.deepEqual(JSON.parse(requests[1].url.searchParams.get('filters')),[['company','=','Forma Studio'],['name','=','Q-104']])
  assert(requests.every(r=>r.auth==='token synthetic-reader:synthetic-secret' && r.method==='GET' && !r.url.href.includes('synthetic')))
  redirect=true
  await assert.rejects(get('list',{},settings),/Cannot reach/)
  assert.equal(requests.length,4)
  assert.deepEqual(org.records,[])
  assert.deepEqual(org.events,[])
})

test('Switching workspace during a pending response discards the result before IPC', async t => {
  const {Service} = await import('../desktop/service/service.mjs')
  const {mkdtempSync,rmSync} = await import('node:fs')
  const {tmpdir} = await import('node:os')
  const {join} = await import('node:path')
  const {randomBytes} = await import('node:crypto')
  const dir = mkdtempSync(join(tmpdir(),'runorgs-reader-'))
  const app = new Service({root:dir,key:randomBytes(32)})
  const old = Object.fromEntries(Object.keys(env).map(k => [k,process.env[k]]))
  t.after(()=>{
    for (const [k,v] of Object.entries(old)) {
      if (v == null) delete process.env[k]
      else process.env[k]=v
    }
    app.close()
    rmSync(dir,{recursive:true,force:true})
  })
  const owner=await app.call('org.create',{name:'Local reader'})
  Object.assign(process.env,env,{RUNORGS_FRAPPE_WORKSPACE_ID:owner.id})
  const snapshot = app.snapshot()
  assert.deepEqual(await app.call('frappe.status'),{configured:true})
  const pending = Promise.withResolvers()
  t.mock.method(globalThis,'fetch',async()=>(await pending.promise).clone())
  const read=app.call('frappe.list')
  await app.call('org.create',{name:'Separate company'})
  pending.resolve(response([quote]))
  await assert.rejects(read,/company changed/)
  assert.deepEqual(await app.call('frappe.status'),{configured:false})
  await app.call('org.switch',{id:owner.id})
  assert.equal((await app.call('frappe.list')).rows[0].name,quote.name)
  assert.deepEqual(app.snapshot().org,snapshot.org)
})
