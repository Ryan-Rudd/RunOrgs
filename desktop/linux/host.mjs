// Host-only code. The renderer may select an employee, never an engine, image,
// container name, mount path, program to run, or environment variables.
import {execFile,spawn} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {constants} from 'node:fs'
import {access,lstat,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {homedir,tmpdir,userInfo} from 'node:os'
import {delimiter,dirname,isAbsolute,join} from 'node:path'

const imageTag='runorgs-desktop:1'
const imageLabel='org.runorgs.image'
const scopeLabel='org.runorgs.scope'
const pidLabel='org.runorgs.pid'
const instanceLabel='org.runorgs.instance'
const payload=['.dockerignore','Dockerfile','bridge.py','browser.py','interact.py','native.py','proxy.py','session.py','start.sh']
const windows=process.platform==='win32'
const employeeHome='/home/employee'
const install='Install Docker Desktop or a local Docker Engine to start Linux computers.'
const unavailable='Start your local Linux engine, then check the connection again.'
const colimaOffline='Start the RunOrgs Linux host with “colima start runorgs --activate=false”, then check again.'
const noColima='The existing RunOrgs Linux host could not be verified. Check the original Colima installation.'
const wakeFailed='The Linux host did not report ready. Check its status before trying again.'
const prepare='Set up the Linux desktop image before starting this computer.'
const mismatch='This computer could not be verified. Leave its data in place and check the local Linux engine.'
const occupied='Another session is using this employee’s computer. Close it and try again.'
const stopped='The computer session closed. Open the computer again.'
const failed='The local Linux engine could not complete this request. Check its status and try again.'
const ensure=(ok,message=mismatch)=>{if(!ok)throw Error(message)}
const sha=()=>createHash('sha256')
const idPattern=/^[a-f0-9]{64}$/

// Stage only shipped guest sources. Never send a checkout, secrets from a
// sibling directory or untracked diagnostics to the build context.
export async function imageDigest(stage){
  const digest=sha()
  for(const file of payload){
    const source=join(import.meta.dirname,'image',file)
    ensure((await lstat(source)).isFile(),prepare)
    const bytes=await readFile(source)
    digest.update(file+'\0'+bytes.length+'\0').update(bytes)
    if(stage)await writeFile(join(stage,file),bytes,{flag:'wx'})
  }
  return digest.digest('hex')
}

function names(companyId,employeeId){
  for(const id of [companyId,employeeId])ensure(typeof id==='string'&&id.trim()&&id.length<=256,'Choose a company and employee.')
  const scope=sha().update(JSON.stringify([companyId,employeeId])).digest('hex')
  const name='runorgs-desktop-'+scope.slice(0,32)
  return {scope,name,volume:name+'-home'}
}

function localHost(socket){
  const local='Use a local Docker socket. Remote engines are unavailable.'
  ensure(typeof socket==='string'&&!/[\r\n\0?#]/u.test(socket),local)
  if(windows){
    ensure(/^npipe:\/\/\/+\.\/pipe\/[\w.-]+$/i.test(socket),local)
    return socket
  }
  const path=socket.replace(/^unix:\/\//,'')
  ensure(isAbsolute(path)&&!path.startsWith('//'),local)
  return 'unix://'+path
}

async function dockerPath(){
  const candidates=windows
    ? [join(process.env.ProgramFiles||'C:\\Program Files','Docker','Docker','resources','bin','docker.exe')]
    : ['/Applications/Docker.app/Contents/Resources/bin/docker','/opt/homebrew/bin/docker',
      '/usr/local/bin/docker','/usr/bin/docker',join(homedir(),'.docker','bin','docker'),'/snap/bin/docker']
  for(const path of [process.env.RUNORGS_DOCKER_CLI,...candidates]){
    if(!path||!isAbsolute(path))continue
    try{await access(path,constants.X_OK);return path}catch{}
  }
}

function inspectOne(raw){
  let list
  try{list=JSON.parse(raw)}catch{}
  ensure(Array.isArray(list)&&list.length===1&&list[0])
  return list[0]
}

// Docker output is never surfaced in the renderer. In particular it may
// include a local user's paths or a registry address.
function command(exe,args,env,{timeout=8000,signal,build=false}={}){
  return new Promise((resolve,reject)=>{
    const options={env,windowsHide:true,timeout,signal,killSignal:'SIGKILL',maxBuffer:build?8*1024*1024:512*1024,encoding:'utf8'}
    const child=execFile(exe,args,options,(err,stdout,stderr)=>{
      if(!err)return resolve(stdout.trim())
      if(err.code===1&&/\bno such (?:image|container|volume|object)\b/i.test(stderr))return resolve(null)
      reject(Error(signal?.aborted ? stopped:build?'Linux setup failed. Check the network and free disk space, then try again.':failed))
    })
    child.stdin?.end()
  })
}

// The devoted Colima profile remains selected when stopped. Falling through
// to Docker Desktop would make the employee's persistent home appear empty.
export async function profileSocket(home=homedir()){
  const profile=join(home,'.colima','runorgs')
  let info
  try{info=await lstat(profile)}
  catch(err){if(err.code==='ENOENT')return null;throw Error(colimaOffline)}
  ensure(info.isDirectory()&&info.uid===process.getuid(),colimaOffline)
  return join(profile,'docker.sock')
}

// Colima's start command can also create a VM. Require the original, dedicated
// VM, its data disk and the profile, including when the socket is absent.
export async function existingColimaProfile(home=homedir()){
  const root=join(home,'.colima')
  const vm='_lima/colima-runorgs',data='_lima/_disks/colima-runorgs'
  const directories=['.', 'runorgs','_lima',vm,'_lima/_disks',data]
  const files=['runorgs/colima.yaml',vm+'/lima.yaml',vm+'/disk',data+'/datadisk']
  for(const path of [...directories,...files]){
    const info=await lstat(join(root,path)).catch(()=>null)
    ensure(info&&info.uid===process.getuid()&&!(info.mode&0o022)&&
      (directories.includes(path)?info.isDirectory():info.isFile()&&info.size>0),noColima)
  }
  const config=await readFile(join(root,'runorgs','colima.yaml'),'utf8').catch(()=>'')
  ensure(/^runtime:\s*docker\s*$/m.test(config),noColima)
}

async function wakeColima({timeout,signal}){
  const paths=['/opt/homebrew/bin/colima','/usr/local/bin/colima']
  let executable
  for(const path of paths){
    try{await access(path,constants.X_OK);executable=path;break}catch{}
  }
  ensure(executable,'Check your local Colima installation before starting this host.')
  const home=homedir(),user=userInfo().username
  const env={HOME:home,COLIMA_HOME:join(home,'.colima'),USER:user,LOGNAME:user,LANG:'en_US.UTF-8',
    PATH:[dirname(executable),'/usr/bin','/bin','/usr/sbin','/sbin'].join(delimiter)}
  await existingColimaProfile(home)
  ensure(!signal.aborted,stopped)
  const args=['start','runorgs','--activate=false','--ssh-config=false','--mount','none']
  try{
    await command(executable,args,env,{timeout,signal})
  }catch{throw Error(signal.aborted?stopped:wakeFailed)}
}

async function connection(socket){
  const exe=await dockerPath()
  if(!exe)return null
  const env={
    HOME:homedir(),LANG:'C.UTF-8',
    PATH:[dirname(exe),...(windows?[join(process.env.SystemRoot,'System32')]:['/usr/local/bin','/opt/homebrew/bin','/usr/bin','/bin'])].join(delimiter),
    ...(windows?{USERPROFILE:homedir(),SystemRoot:process.env.SystemRoot,LOCALAPPDATA:process.env.LOCALAPPDATA,APPDATA:process.env.APPDATA}:{})
  }
  // Pin all requests to a specific endpoint. A context switch in a different
  // terminal cannot silently redirect a live session or an erase operation.
  if(socket==null&&!windows)socket=await profileSocket()
  if(socket==null){
    socket=await command(exe,['context','inspect','--format','{{(index .Endpoints "docker").Host}}'],env,{timeout:3000})
    if(process.platform==='darwin'&&socket==='unix:///var/run/docker.sock'&&
        !await lstat('/var/run/docker.sock').catch(()=>null)){
      const desktop=join(homedir(),'.docker','run','docker.sock')
      if((await lstat(desktop).catch(()=>null))?.isSocket())socket=desktop
    }
  }
  const host=localHost(socket)
  // An empty runtime CLI config prevents Docker from injecting a user's
  // configured HTTP(S) proxy credentials into the guest on create or exec.
  const config=await mkdtemp(join(tmpdir(),'runorgs-engine-'))
  const cli=['--host',host,'--config',config]
  const colima=!windows&&host==='unix://'+join(homedir(),'.colima','runorgs','docker.sock')
  return {
    profile:colima?'colima':'docker',
    wake:colima?wakeColima:undefined,
    run:(args,options={})=>options.build
      ? command(exe,['--host',host,...args],{...env,BUILDX_BUILDER:'default'},options)
      : command(exe,[...cli,...args],env,options),
    exec:args=>spawn(exe,[...cli,...args],{env,windowsHide:true,stdio:['pipe','pipe','pipe']}),
    dispose:()=>rm(config,{recursive:true,force:true})
  }
}

function checkVolume(v,key){
  ensure(v.Name===key.volume&&v.Driver==='local'&&v.Scope==='local'&&
    !Object.keys(v.Options||{}).length&&v.Labels?.[scopeLabel]===key.scope)
}

function checkContainer(c,key){
  const host=c.HostConfig
  const volumes=c.Mounts?.filter(m=>m.Type!=='tmpfs')
  const labels=c.Config?.Labels
  ensure(idPattern.test(c.Id)&&c.Name==='/'+key.name&&labels?.[scopeLabel]===key.scope&&
    c.Config.User==='1000:1000'&&c.Config.Entrypoint?.[1]==='/opt/runorgs/start.sh'&&
    host?.NetworkMode==='none'&&host.Privileged===false&&host.ReadonlyRootfs===true&&
    host.CapDrop?.includes('ALL')&&!host.CapAdd?.length&&!host.Binds?.length&&
    host.SecurityOpt?.some(v=>/^no-new-privileges(?::true)?$/.test(v))&&
    volumes?.length===1&&volumes[0].Type==='volume'&&volumes[0].Name===key.volume&&volumes[0].Destination===employeeHome)
}

function alive(pid){
  try{process.kill(pid,0);return true}catch(err){return err.code!=='ESRCH'}
}

export class LinuxHost {
  constructor({socket=process.env.RUNORGS_DOCKER_SOCKET??process.env.DOCKER_HOST,testSite=false,
    connect=connection,digest=imageDigest}={}){
    this.connect=()=>connect(socket)
    this.digest=digest
    this.testSite=testSite===true
    this.instance=randomUUID()
    this.pending=new Map()
    this.handles=new Map()
    this.abort=new AbortController()
  }

  async engine(){
    if(!this.session){
      const pending=Promise.resolve().then(this.connect)
      this.session=pending
      pending.then(engine=>{if(!engine)this.session=null},()=>{this.session=null})
    }
    return this.session
  }

  async inspectImage(engine){
    const output=await engine.run(['image','inspect',imageTag])
    if(!output)return null
    const image=inspectOne(output)
    const config=image.Config
    if(!/^sha256:[0-9a-f]{64}$/.test(image.Id)||image.Os!=='linux'||config?.User!=='1000:1000'||
        config.Entrypoint?.join(' ')!=='/bin/sh /opt/runorgs/start.sh'||Object.keys(config.Volumes||{}).length||
        config.Labels?.[imageLabel]!==await this.digest())return null
    return image.Id
  }

  async status(){
    const result={installed:true,online:false,ready:false,building:!!this.building,message:unavailable}
    if(this.abort.signal.aborted)return {...result,message:stopped}
    try{
      const engine=await this.engine()
      if(!engine)return {...result,installed:false,message:install}
      result.profile=engine.profile
      if(engine.profile==='colima')result.message=colimaOffline
      if(await engine.run(['version','--format','{{.Server.Os}}'],{timeout:4000})!=='linux')
        return {...result,message:'Switch Docker to Linux containers and check again.'}
      result.online=true
      result.ready=!!await this.inspectImage(engine)
      result.message=result.building?'Setting up Linux…':result.ready?'Linux is ready.':prepare
    }catch(error){
      if(error.message===colimaOffline||error.message?.startsWith('Use a local Docker socket.'))result.message=error.message
      else if(result.online)result.message=prepare
    }
    return result
  }

  // Only an explicit owner command invokes this. Status, image builds,
  // employee jobs and application startup never wake a VM.
  wake(){
    this.waking??=this.wakeExisting().finally(()=>{this.waking=null})
    return this.waking
  }

  async wakeExisting(){
    const {signal}=this.abort
    ensure(!signal.aborted,stopped)
    const engine=await this.engine()
    ensure(engine?.profile==='colima'&&typeof engine.wake==='function',noColima)
    const before=await this.status()
    if(before.online)return before
    ensure(!signal.aborted,stopped)
    await engine.wake({timeout:120000,signal})
    const result=await this.status()
    ensure(!signal.aborted,stopped)
    ensure(result.online,wakeFailed)
    return result
  }

  async build(){
    ensure(!this.abort.signal.aborted,stopped)
    if(!this.building){
      this.building=this.prepare().finally(()=>{this.building=null})
    }
    await this.building
    return this.status()
  }

  async prepare(){
    const engine=await this.engine()
    ensure(engine,install)
    const stage=await mkdtemp(join(tmpdir(),'runorgs-linux-'))
    try{
      const digest=await this.digest(stage)
      await engine.run(['build','--label',imageLabel+'='+digest,'--tag',imageTag,stage],
        {build:true,timeout:15*60*1000,signal:this.abort.signal})
      ensure(await this.inspectImage(engine),prepare)
    }finally{
      await rm(stage,{recursive:true,force:true})
    }
  }

  // Serialize operations per home. Employee B can start while A is stopping.
  sequence(key,task){
    const prior=this.pending.get(key.scope)??Promise.resolve()
    const next=prior.catch(()=>{}).then(task).finally(()=>{
      if(this.pending.get(key.scope)===next)this.pending.delete(key.scope)
    })
    this.pending.set(key.scope,next)
    return next
  }

  async profile(engine,key,create){
    let volume=await engine.run(['volume','inspect',key.volume])
    if(!volume&&create){
      await engine.run(['volume','create','--driver','local','--label',scopeLabel+'='+key.scope,key.volume])
      volume=await engine.run(['volume','inspect',key.volume])
      ensure(volume)
    }
    if(volume)checkVolume(inspectOne(volume),key)
    return !!volume
  }

  async retire(engine,key,expected){
    const raw=await engine.run(['container','inspect',expected??key.name])
    if(!raw)return
    const info=inspectOne(raw)
    checkContainer(info,key)
    if(expected)ensure(info.Id===expected)
    const owner=info.Config.Labels
    if(info.State?.Running){
      const pid=Number(owner[pidLabel])
      ensure(Number.isSafeInteger(pid)&&pid>0)
      ensure(owner[instanceLabel]===this.instance||!alive(pid),occupied)
      await engine.run(['container','stop','--time','15',info.Id],{timeout:24000})
    }
    // No --force and no -v. Removing a stopped instance never deletes home.
    await engine.run(['container','rm',info.Id])
  }

  start(companyId,employeeId){
    const key=names(companyId,employeeId)
    return this.sequence(key,async()=>{
      ensure(!this.abort.signal.aborted,stopped)
      ensure(!this.handles.has(key.scope),occupied)
      const engine=await this.engine()
      ensure(engine,install)
      const image=await this.inspectImage(engine)
      ensure(image,prepare)
      await this.retire(engine,key)
      await this.profile(engine,key,true)
      ensure(await engine.run(['ps','-aq','--filter','volume='+key.volume])==='',occupied)
      ensure(!this.abort.signal.aborted,stopped)
      const id=await engine.run([
        'container','create','--pull','never','--name',key.name,
        '--label',scopeLabel+'='+key.scope,'--label',pidLabel+'='+process.pid,
        '--label',instanceLabel+'='+this.instance,
        '--network','none','--user','1000:1000','--init','--stop-timeout','15',
        '--log-driver','none','--security-opt','no-new-privileges','--cap-drop','ALL',
        '--read-only','--memory','2g','--cpus','2','--pids-limit','512','--shm-size','512m',
        '--tmpfs','/tmp:rw,nosuid,nodev,mode=1777,size=640m',
        '--tmpfs','/run:rw,nosuid,nodev,mode=755,uid=1000,gid=1000,size=32m',
        '--mount','type=volume,src='+key.volume+',dst='+employeeHome,image
      ],{timeout:30000})
      ensure(idPattern.test(id))
      try{
        const container=inspectOne(await engine.run(['container','inspect',id]))
        checkContainer(container,key)
        ensure(container.Id===id&&container.Image===image&&container.Config.Labels[instanceLabel]===this.instance)
        ensure(await this.profile(engine,key,false))
        ensure(!this.abort.signal.aborted,stopped)
        await engine.run(['container','start',id],{timeout:30000})
        await engine.run(['exec',id,'python3','-c',[
          'import os,time',
          'for i in range(140):',
          '    if os.path.isfile("/tmp/.runorgs-ready"): break',
          '    time.sleep(0.1)',
          'else: raise SystemExit(1)'
        ].join('\n')],{timeout:18000})
        ensure(!this.abort.signal.aborted,stopped)
        const handle=this.handle(engine,key,id)
        this.handles.set(key.scope,handle)
        return handle
      }catch(error){
        await this.retire(engine,key,id).catch(()=>{})
        throw error
      }
    })
  }

  handle(engine,key,id){
    const children=new Set()
    let ending
    const handle={
      exec:mode=>{
        ensure(!ending&&!this.abort.signal.aborted&&this.handles.get(key.scope)===handle,stopped)
        ensure(['control','browser','proxy'].includes(mode))
        const fixture=mode==='browser'&&this.testSite?['--env','RUNORGS_FIXTURE=1']:[]
        const command=mode==='proxy'?['/opt/runorgs/proxy.py']:['/opt/runorgs/bridge.py','--mode',mode]
        const child=engine.exec(['exec','-i',...fixture,id,'python3','-u',...command])
        child.stderr?.resume()
        child.stdin?.on('error',()=>{})
        children.add(child)
        child.once('close',()=>children.delete(child))
        return child
      },
      stop:()=>{
        if(!ending){
          for(const child of children)child.stdin?.end()
          ending=this.retire(engine,key,id).finally(()=>{
            for(const child of children)child.kill()
            if(this.handles.get(key.scope)===handle)this.handles.delete(key.scope)
          })
        }
        return ending
      }
    }
    return handle
  }

  stop(companyId,employeeId){
    const key=names(companyId,employeeId)
    return this.sequence(key,async()=>{
      const handle=this.handles.get(key.scope)
      if(handle)return handle.stop()
      if(!this.abort.signal.aborted){
        const engine=await this.engine()
        ensure(engine,install)
        await this.retire(engine,key)
      }
    })
  }

  // Call only from an owner-confirmed erase action. Docker also rejects a
  // volume removal if a different container has acquired it in the meantime.
  erase(companyId,employeeId){
    const key=names(companyId,employeeId)
    return this.sequence(key,async()=>{
      ensure(!this.abort.signal.aborted,stopped)
      ensure(!this.handles.has(key.scope),'Stop the Linux computer before removing its files.')
      const engine=await this.engine()
      ensure(engine,install)
      await this.retire(engine,key)
      if(!await this.profile(engine,key,false))return false
      ensure(!this.abort.signal.aborted,stopped)
      await engine.run(['volume','rm',key.volume],{timeout:22000})
      return true
    })
  }

  async close(){
    this.abort.abort()
    await Promise.allSettled([...this.pending.values(),...[...this.handles.values()].map(h=>h.stop()),this.building,this.waking])
    const engine=await this.session?.catch(()=>null)
    await engine?.dispose?.()
  }
}
