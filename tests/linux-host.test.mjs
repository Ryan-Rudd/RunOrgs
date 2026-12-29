import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {randomBytes} from 'node:crypto'
import {mkdir,mkdtemp,readdir,rm,symlink,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {LinuxHost,existingColimaProfile,imageDigest,profileSocket} from '../desktop/linux/host.mjs'

const hash=()=>randomBytes(32).toString('hex')
const digest=async()=>'fixture'
const flag=(args,key)=>args[args.indexOf(key)+1]
const labels=args=>Object.fromEntries(args.flatMap((v,i)=>v==='--label'?[args[i+1].split('=')]:[]))
const inspect=value=>value?JSON.stringify([value]):null

test('Linux image setup stages only guest sources, excluding developer files and screenshots',async t=>{
  const stage=await mkdtemp(join(tmpdir(),'runorgs-image-test-'))
  t.after(()=>rm(stage,{recursive:true,force:true}))
  const digest=await imageDigest(stage)
  assert.match(digest,/^[a-f0-9]{64}$/)
  assert.equal(await imageDigest(),digest)
  assert.deepEqual((await readdir(stage)).sort(),[
    '.dockerignore','Dockerfile','bridge.py','browser.py','interact.py','native.py','proxy.py','session.py','start.sh'
  ])
})

// A small in-memory Docker command boundary. Never needs an actual daemon.
function fixture(t,options={}){
  const db={
    image:{Id:'sha256:'+hash(),Os:'linux',Config:{User:'1000:1000',
      Entrypoint:['/bin/sh','/opt/runorgs/start.sh'],Labels:{'org.runorgs.image':'fixture'}}},
    log:[],containers:new Map(),volumes:new Map(),disposed:0
  }
  const engine={
    async run(args){
      db.log.push(args)
      const [a,b,c]=args
      if(a==='version')return 'linux'
      if(a==='build'){
        if(db.build)await db.build()
        db.image.Config.Labels=labels(args)
        return ''
      }
      if(a==='image')return inspect(db.image)
      if(a==='volume'){
        if(b==='inspect')return inspect(db.volumes.get(c))
        if(b==='create'){
          const name=args.at(-1)
          db.volumes.set(name,{Name:name,Driver:flag(args,'--driver'),Scope:'local',Options:null,Labels:labels(args)})
          return name
        }
        if(b==='rm'){db.volumes.delete(c);return c}
      }
      if(a==='ps')return db.occupied?'other-instance':''
      if(a==='container'){
        if(b==='create'){
          const id=hash()
          const mount=Object.fromEntries(flag(args,'--mount').split(',').map(row=>row.split('=')))
          const container={
            Id:id,Name:'/'+flag(args,'--name'),Image:args.at(-1),State:{Running:false},
            Config:{...db.image.Config,User:flag(args,'--user'),Labels:labels(args)},
            HostConfig:{NetworkMode:flag(args,'--network'),ReadonlyRootfs:args.includes('--read-only'),
              CapDrop:[flag(args,'--cap-drop')],Privileged:args.includes('--privileged'),
              SecurityOpt:[flag(args,'--security-opt')]},
            Mounts:[{Type:mount.type,Name:mount.src,Destination:mount.dst}]
          }
          db.mutate?.(container)
          db.containers.set(id,container)
          return id
        }
        const item=db.containers.get(args.at(-1))
        if(b==='inspect')return inspect(item??[...db.containers.values()].find(v=>v.Name==='/'+c))
        if(b==='start'){item.State.Running=true;return c}
        if(b==='stop'){item.State.Running=false;return c}
        if(b==='rm'){assert.equal(item.State.Running,false);db.containers.delete(c);return c}
      }
      if(a==='exec'){
        if(db.wait)await db.wait()
        assert.ok(db.containers.get(b).State.Running)
        return ''
      }
      assert.fail('unexpected host operation')
    },
    exec(args){
      db.log.push(args)
      const child=new EventEmitter()
      child.stdin=new PassThrough()
      child.kill=()=>{child.killed=true}
      return child
    },
    dispose(){db.disposed++}
  }
  db.create=(opts={})=>new LinuxHost({connect:async()=>engine,digest,...options,...opts})
  db.host=db.create()
  t.after(()=>db.host.close())
  return db
}

test('setup is explicit, deduplicated, and checked against the shipped Linux image',async t=>{
  const db=fixture(t)
  const {host}=db
  db.image.Config.Labels={}
  assert.equal((await host.status()).ready,false)
  await assert.rejects(host.start('a','b'),/Set up/)
  assert(!db.log.some(([name])=>name==='build'))
  const wait=Promise.withResolvers()
  db.build=()=>wait.promise
  const first=host.build(),second=host.build()
  assert.equal((await host.status()).building,true)
  wait.resolve()
  assert.equal((await first).ready,true)
  assert.equal((await second).building,false)
  assert.equal(db.log.filter(([name])=>name==='build').length,1)
  db.image.Config.Entrypoint=['/other']
  assert.equal((await host.status()).ready,false)
  await assert.rejects(host.start('a','b'),/Set up/)
  db.image=null
  assert.equal((await host.status()).ready,false)
  const missing=new LinuxHost({connect:async()=>null})
  assert.equal((await missing.status()).installed,false)
  await assert.rejects(missing.start('a','b'),/Install Docker/)
})

test('public sockets are rejected before any daemon call',async()=>{
  // A missing CLI also fails closed on machines without Docker.
  const host=new LinuxHost({socket:'tcp://192.0.2.11:2375'})
  const status=await host.status()
  assert.equal(status.online,false)
  assert.equal(status.ready,false)
  if(status.installed)assert.match(status.message,/local Docker socket/)
  await host.close()
})

test('Colima keeps the dedicated employee home selected even when its VM is stopped',
  {skip:process.platform==='win32'},async t=>{
    const home=await mkdtemp(join(tmpdir(),'runorgs-host-test-'))
    t.after(()=>rm(home,{recursive:true,force:true}))
    assert.equal(await profileSocket(home),null)
    await mkdir(join(home,'.colima','runorgs'),{recursive:true})
    assert.equal(await profileSocket(home),join(home,'.colima','runorgs','docker.sock'))
    const host=new LinuxHost({connect:()=>({profile:'colima',run:async()=>{throw Error('offline')}})})
    const result=await host.status()
    assert.equal(result.ready,false)
    assert.equal(result.profile,'colima')
    assert.match(result.message,/colima start runorgs --activate=false/)
    await host.close()
  })

test('wake preflight requires owned original Colima config, system disk and data disk',
  {skip:process.platform==='win32'},async t=>{
    const home=await mkdtemp(join(tmpdir(),'runorgs-colima-test-'))
    t.after(()=>rm(home,{recursive:true,force:true}))
    const root=join(home,'.colima')
    const vm=join(root,'_lima','colima-runorgs')
    const data=join(root,'_lima','_disks','colima-runorgs')
    await assert.rejects(existingColimaProfile(home),/verified/)
    assert.deepEqual(await readdir(home),[])
    for(const dir of [join(root,'runorgs'),vm,data])await mkdir(dir,{recursive:true,mode:0o700})
    const config=join(root,'runorgs','colima.yaml')
    await writeFile(config,'runtime: docker\n',{mode:0o600})
    for(const name of ['disk','lima.yaml'])await writeFile(join(vm,name),'fixture',{mode:0o600})
    await assert.rejects(existingColimaProfile(home),/verified/)
    await symlink(join(vm,'disk'),join(data,'datadisk'))
    await assert.rejects(existingColimaProfile(home),/verified/)
    await rm(join(data,'datadisk'))
    await writeFile(join(data,'datadisk'),'fixture',{mode:0o600})
    await existingColimaProfile(home)
    await writeFile(config,'runtime: containerd\n')
    await assert.rejects(existingColimaProfile(home),/verified/)
  })

test('wake is explicit, deduplicated and health checked on the selected Colima endpoint',async t=>{
  let attempts=0,online=false
  const wait=Promise.withResolvers()
  const engine={
    profile:'colima',
    run:async args=>{
      if(!online)throw Error('offline')
      return args[0]==='version'?'linux':null
    },
    wake:async ({signal,timeout})=>{
      attempts++
      assert.equal(signal.aborted,false)
      assert.equal(timeout,120000)
      await wait.promise
      online=true
    }
  }
  const host=new LinuxHost({connect:()=>engine})
  t.after(()=>host.close())
  assert.equal((await host.status()).online,false)
  await assert.rejects(host.start('a','b'),/offline/)
  assert.equal(attempts,0)
  const first=host.wake()
  assert.equal(first,host.wake())
  wait.resolve()
  assert.equal((await first).online,true)
  assert.equal((await host.wake()).ready,false)
  assert.equal(attempts,1)
  online=false
  engine.wake=async()=>{attempts++}
  await assert.rejects(host.wake(),/did not report ready/)
  engine.profile='docker'
  await assert.rejects(host.wake(),/verified/)
  assert.equal(attempts,2)
  await host.close()
  await assert.rejects(host.wake(),/closed/)
})

test('company and employee bind the volume, native entrypoint and tightly bounded resources',async t=>{
  const {host,log,containers,volumes,image}=fixture(t)
  const one=await host.start('Company A','A; echo hi')
  const two=await host.start('Company B','A; echo hi')
  await host.start('Company A','second')
  assert.equal(containers.size,3)
  assert.equal(volumes.size,3)
  assert(!JSON.stringify(log).includes('echo hi'))
  await assert.rejects(host.start('Company A','A; echo hi'),/Another session/)
  const args=log.find(([a,b])=>a==='container'&&b==='create')
  assert.equal(args.at(-1),image.Id)
  for(const [option,value] of Object.entries({
    '--cap-drop':'ALL','--network':'none','--user':'1000:1000','--pull':'never',
    '--log-driver':'none','--security-opt':'no-new-privileges','--memory':'2g','--pids-limit':'512'
  }))assert.equal(flag(args,option),value)
  assert(args.includes('--read-only'))
  assert(!args.includes('--privileged'))
  assert.match(flag(args,'--mount'),/^type=volume,src=runorgs-desktop-[a-f0-9]+-home,dst=\/home\/employee$/)
  const child=one.exec('control')
  one.exec('browser')
  two.exec('proxy')
  assert(!JSON.stringify(log).includes('RUNORGS_FIXTURE'))
  assert.throws(()=>one.exec('shell'))
  await assert.rejects(host.erase('Company A','A; echo hi'),/Stop/)
  await one.stop()
  assert.equal(child.killed,true)
  assert(child.stdin.writableEnded)
  assert.throws(()=>one.exec('control'),/closed/)
  assert.equal(containers.size,2)
  const replacement=await host.start('Company A','A; echo hi')
  assert.equal(volumes.size,3)
  await one.stop()
  assert.equal(containers.size,3)
  await replacement.stop()
  assert.equal(await host.erase('Company A','A; echo hi'),true)
  assert.equal(await host.erase('Company A','A; echo hi'),false)
  await host.close()
  assert.equal(containers.size,0)
  assert.equal(volumes.size,2)
})

test('the synthetic sign-in switch is scoped to test browser bridges',async t=>{
  const {host,log}=fixture(t,{testSite:true})
  const desk=await host.start('test','test')
  for(const mode of ['proxy','control','browser'])desk.exec(mode)
  const flagged=log.filter(args=>args.includes('RUNORGS_FIXTURE=1'))
  assert.equal(flagged.length,1)
  assert.equal(flagged[0].at(-1),'browser')
})

test('an unverified image mount, unrelated volume, or concurrent user fails closed',async t=>{
  const db=fixture(t)
  const {host,containers,volumes}=db
  db.mutate=c=>{c.Mounts.push({Type:'bind',Destination:'/var/run/docker.sock'})}
  await assert.rejects(host.start('a','b'),/verified/)
  assert(!db.log.some(([a,b])=>a==='container'&&b==='start'))
  assert.equal(containers.size,1)
  await assert.rejects(host.erase('a','b'),/verified/)
  containers.clear()
  const v=[...volumes.values()][0]
  v.Options={type:'none',o:'bind',device:'/home'}
  await assert.rejects(host.start('a','b'),/verified/)
  await assert.rejects(host.erase('a','b'),/verified/)
  v.Options=null
  db.occupied=true
  await assert.rejects(host.start('a','b'),/Another session/)
  v.Labels={}
  await assert.rejects(host.erase('a','b'),/verified/)
  assert.equal(volumes.size,1)
})

test('reopening recovers exited containers but never attaches to another active session',async t=>{
  const db=fixture(t)
  const other=db.create()
  t.after(()=>other.close())
  const handle=await db.host.start('a','b')
  await assert.rejects(other.start('a','b'),/Another session/)
  await assert.rejects(other.erase('a','b'),/Another session/)
  assert.equal(db.containers.size,1)
  const [old]=db.containers.values()
  old.State.Running=false
  await other.start('a','b')
  await handle.stop()
  assert.equal(db.containers.size,1)
  assert(!db.containers.has(old.Id))
  assert.equal(db.volumes.size,1)
})

test('failed display startup and close during provisioning preserve the volume and release the container',async t=>{
  const db=fixture(t)
  db.wait=async()=>{throw Error('Display failed')}
  await assert.rejects(db.host.start('a','b'),/Display failed/)
  assert.equal(db.containers.size,0)
  const began=Promise.withResolvers(),end=Promise.withResolvers()
  db.wait=()=>{began.resolve();return end.promise}
  const starting=db.host.start('a','b')
  await began.promise
  const closing=db.host.close()
  end.resolve()
  await assert.rejects(starting,/closed/)
  await closing
  assert.equal(db.containers.size,0)
  assert.equal(db.volumes.size,1)
  assert.equal(db.disposed,1)
})
