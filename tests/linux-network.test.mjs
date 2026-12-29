import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import tls from 'node:tls'
import { fileURLToPath } from 'node:url'
import { connectProxy } from '../desktop/linux/network.mjs'

const guest = fileURLToPath(new URL('../desktop/linux/image/proxy.py',import.meta.url))
const site = 'research.example.org'
const pinned = {address:'93.184.216.34',family:4}
const local = {address:'127.0.0.1',family:4}
// These tests use the real Linux guest's POSIX pipe transport and loopback
// listener. The dialer below is injected from this test process only.
const options = {skip:process.platform === 'win32', timeout:20_000}

async function start(t,policy={}) {
  const child = spawn('python3',['-u',guest,'--ephemeral'])
  const exited = once(child,'close')
  const log = []
  child.stderr.on('data',bytes=>log.push(bytes))
  const dialed = [], resolved = []
  const network = connectProxy(child,{
    lookup:async name=>{resolved.push(name); return [pinned]},
    connect:opts=>{dialed.push(opts); throw Error('Denied in tests')},
    ...policy
  })
  t.after(async()=>{
    network.close()
    const [code] = await exited
    assert.equal(code,0)
    assert.equal(log.length,0,'No guest diagnostics should be printed')
  })
  const port = await network.ready
  async function tunnel(authority,method='CONNECT') {
    const socket = net.connect({host:'127.0.0.1',port})
    t.after(()=>socket.destroy())
    socket.write(method+' '+authority+' HTTP/1.1\r\nHost: '+authority+'\r\n\r\n')
    const [buf] = await once(socket,'data')
    return {socket,code:Number(buf.toString().split(' ')[1])}
  }
  return {network,tunnel,resolved,dialed}
}

test('Linux desktop starts offline and rejects ambiguous or private authorities before DNS',options,async t=>{
  const {network,tunnel,resolved,dialed} = await start(t)
  assert.equal((await tunnel(site+':443')).code,403)
  network.setPolicy({enabled:true})
  for (const target of [
    'localhost:443','169.254.169.254:443','[::1]:443','foo.local:443','host.docker.internal:443',
    'metadata.google.internal:443','127.1:443','2130706433:443','0x7f.0.0.1:443','site.org.:443',
    's.0x01020304:443','user@site.org:443',site+':80',site+':444',site+':443/path',site
  ]) assert.equal((await tunnel(target)).code,403,target)
  assert.equal((await tunnel('http://'+site,'GET')).code,403)
  network.setPolicy({enabled:true,allowHosts:[site]})
  assert.equal((await tunnel('other.'+site+':443')).code,403)
  assert.equal((await tunnel(site+'.other.org:443')).code,403)
  assert.throws(()=>network.setPolicy({enabled:true,allowHosts:['*']}))
  assert.equal((await tunnel(site+':443')).code,403)
  assert.deepEqual(resolved,[])
  assert.deepEqual(dialed,[])
})

test('Linux network resolves each tunnel again, denies mixed answers and verifies the actual peer',options,async t=>{
  const answers = [[local],[pinned,local],[{address:'fd00::1',family:6}],[{...pinned,family:6}],[pinned]]
  const dials = []
  const {tunnel} = await start(t,{
    enabled:true, lookup:async()=>answers.shift(), connect:opts=>{
      dials.push(opts)
      const socket = new net.Socket()
      Object.defineProperties(socket,{remoteAddress:{value:'127.0.0.1'},remotePort:{value:443}})
      queueMicrotask(()=>socket.emit('connect'))
      return socket
    }
  })
  for(let i=0; i<5; i++) assert.equal((await tunnel(site+':443')).code,403)
  assert.deepEqual(dials,[{host:pinned.address,family:4,port:443}])
  assert.deepEqual(answers,[])
})

test('Replacing network permission fences a lookup still in flight',options,async t=>{
  const waiting = Promise.withResolvers(), entered = Promise.withResolvers()
  const {network,tunnel,dialed} = await start(t,{
    enabled:true,lookup:()=>{entered.resolve();return waiting.promise}
  })
  const result = tunnel(site+':443')
  await entered.promise
  network.setPolicy({enabled:false})
  waiting.resolve([pinned])
  assert.equal((await result).code,403)
  assert.deepEqual(dialed,[])
})

test('Multiple real TLS sessions relay through the guest pipe, stay separate and close on revocation',options,async t=>{
  const folder = mkdtempSync(join(tmpdir(),'runorgs-linux-network-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const keyfile=join(folder,'site.key'), certfile=join(folder,'site.crt')
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-keyout',keyfile,'-out',certfile,'-subj','/CN='+site],{stdio:'ignore'})
  const cert = readFileSync(certfile)
  const server = tls.createServer({cert,key:readFileSync(keyfile)},socket=>{
    socket.on('error',()=>{})
    socket.pipe(socket)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const {network,tunnel} = await start(t,{
    enabled:true,allowHosts:[site],connect:opts=>{
      assert.equal(opts.host,pinned.address)
      const socket = net.connect({host:'127.0.0.1',port:server.address().port})
      // Simulate a public peer on a local test listener. No exception exists
      // in the production broker for private network addresses.
      Object.defineProperties(socket,{remoteAddress:{value:opts.host},remotePort:{value:opts.port}})
      return socket
    }
  })
  const sessions = await Promise.all([7,29,156].map(async marker=>{
    const {socket,code} = await tunnel(site+':443')
    assert.equal(code,200)
    const session = tls.connect({socket,servername:site,ca:cert})
    await once(session,'secureConnect')
    assert.equal(session.authorized,true)
    const original = Buffer.alloc(135_000,marker)
    const echoed = []
    await new Promise((resolve,reject)=>{
      let size = 0
      session.once('error',reject)
      session.on('data',chunk=>{
        echoed.push(chunk)
        size += chunk.length
        if(size >= original.length)resolve()
      })
      session.write(original)
    })
    assert.deepEqual(Buffer.concat(echoed),original)
    return session
  }))
  for (const wrong of ['plaintext','other.example.org']) {
    const {socket} = await tunnel(site+':443')
    const closed = once(socket,'close')
    if (wrong==='plaintext') socket.write('plain request\r\n')
    else {
      const attempt = tls.connect({socket,servername:wrong,ca:cert})
      attempt.on('error',()=>{})
    }
    await closed
  }
  const closed = sessions.map(s=>once(s,'close'))
  network.setPolicy({enabled:false})
  await Promise.all(closed)
  assert.equal((await tunnel(site+':443')).code,403)
})
