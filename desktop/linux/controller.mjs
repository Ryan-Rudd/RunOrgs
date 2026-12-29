import {createHash,randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {LinuxHost} from './host.mjs'
import {connectProxy} from './network.mjs'
import {bridge} from './pipe.mjs'
import {accountPage,currentEmployee,metadata} from '../service/computer.mjs'
import {publicURL} from '../service/publicReader.mjs'
import {accountMatches,looksPrivate} from '../service/linuxWork.mjs'
import {staticHost} from '../service/websitePolicy.mjs'

const active = (o,id) => o.jobs.some(j=>j.employeeId===id&&['queued','running','stopping'].includes(j.status))
const keyOf = (company,id) => JSON.stringify([company,id])
const accountId = id => 'private-account:'+id
const connectedId = id => 'connected-account:'+id
const digest = text => createHash('sha256').update(text).digest('hex')
function checkSelection(text){
  requireState(typeof text==='string'&&text.trim()&&text.length<=4000&&text.isWellFormed()&&
    !looksPrivate(text)&&!/(?:[?#&]|\b)(?:code|state|access_token|refresh_token|id_token|session|key|signature)=|https?:\/\/\S*[?#]|\b(?:password|passcode|token|cookie|authorization|security code|one.time code|private key|api key|verification code)\b|\b\d{6,8}\b|[a-zA-Z0-9_=-]{36,}|[\u0000-\u0008\u000e-\u001f\u202a-\u202e\u2066-\u2069]/iu.test(text),
    'Select a short passage without passwords, codes or private links in Firefox.')
}
const expired = 'This desktop session ended. Open the computer again.'
function requireState(condition,reason=expired) {
  if(!condition)throw Error(reason)
}

function canWork(org,employee,meta){
  return !org.sample&&!org.paused&&employee&&!employee.archived&&!employee.paused&&!employee.awayUntil&&
    !employee.modelBlocked&&employee.access?.draft&&meta.linux&&!meta.archived&&!meta.held
}

function canUseAccount(org,employee,meta,d){
  return canWork(org,employee,meta)&&accountMatches(meta,d.grant)
}

// The runner gets a short-lived, sequential interface. Neither an action nor
// a response can select the transport, open a different app or inject keys.
async function controlledSession(pipe,prefix,target,check,run){
  let active=true,busy=false,opened=false,snapshot
  const step=async (operation,data)=>{
    const authorize=()=>{
      const meta=check()
      if(operation==='Act'&&data.automatic===true)
        requireState(prefix==='site'&&meta?.siteAutonomy===true,'Automatic website actions need permission for this employee and site.')
    }
    authorize()
    requireState(active&&!busy&&(operation==='Open'?!opened:opened))
    if(operation==='Act'){
      requireState(snapshot!=null&&data.snapshot===snapshot&&typeof data.controlId==='string'&&data.controlId&&
        (data.automatic===undefined||typeof data.automatic==='boolean')&&
        (data.text===undefined||typeof data.text==='string'),'The controls changed. Check the current view.')
      if(!data.automatic)delete data.automatic
    }
    busy=true
    try{
      const view=await pipe.send(prefix+operation,data,prefix==='site'?50000:15000)
      authorize()
      requireState(active)
      if(view?.sensitive){active=false;return {sensitive:true}}
      opened=true
      snapshot=view?.snapshot
      return view
    }catch(error){
      active=false
      throw error
    }finally{busy=false}
  }
  try{
    return await run({
      open:()=>step('Open',target),
      observe:()=>step('Observe',{}),
      act:({snapshot,controlId,text,automatic})=>step('Act',{snapshot,controlId,text,automatic})
    })
  }finally{active=false}
}

// The private Firefox profile never hosts employee work. A separate connected
// profile is only accessible through the explicitly granted account operations.
export class LinuxController {
  constructor(owner,{host,install,testSite=false}={}){
    this.owner=owner
    this.testSite=testSite
    this.host=host??new LinuxHost({testSite})
    this.install=install
    this.sessions=new Map()
    this.readers=new Map()
    this.operations=new Set()
    this.takeovers=new Set()
    this.viewerEpoch=0
    this.epoch=0
  }

  scope(company,id){
    const org=this.owner.scope(company,id)
    const employee=currentEmployee(org,id)
    return {org,employee,meta:metadata(org,id)}
  }

  change(company,id,action,data={}){
    return this.owner.mutate(company,id,'computer.'+action,data)
  }

  async exclusive(company,id,fn){
    const key=keyOf(company,id)
    requireState(!this.operations.has(key),'This computer is changing. Wait for it to finish.')
    this.operations.add(key)
    try{return await fn()}finally{this.operations.delete(key)}
  }

  assert(d){
    requireState(d && !d.dead && this.sessions.get(d.key)===d && d.epoch===this.epoch)
    const {meta}=this.scope(d.company,d.id)
    requireState(!meta.archived && (!meta.held||meta.linuxHeld))
    return meta
  }

  async status(company,id){
    const engine=await this.host.status()
    const {meta}=this.scope(company,id)
    const d=this.sessions.get(keyOf(company,id))
    return {...engine,enabled:!!meta.linux,network:!!meta.network,account:!!d?.live?.account,
      connected:!!d?.live?.connected,interactive:!!d?.live?.interactive,granted:!!d?.granted,url:d?.live?.url||'',
      pageGrant:meta.pageGrant||'',siteGrant:meta.siteGrant||'',connectedOrigin:meta.connectedOrigin||'',
      grantVersion:meta.grantVersion||'',siteAutonomy:!!meta.siteGrant&&!meta.pageGrant&&!!meta.grantVersion&&meta.siteAutonomy===true,
      heldBy:meta.held?(meta.linuxHeld?'linux':'workspace'):null,
      phase:meta.archived?'archived':d?.dead?'stopping':d?.pending&&!d.switching?'starting':
        meta.held?(d?.private&&d.ticket?'private':'locked'):d?.live?'online':'asleep'}
  }

  ticket(d){
    this.assert(d)
    requireState(!d.ticket||Date.now()-d.seen>20000,'Another viewer is already connected.')
    d.ticket=randomUUID()
    d.touched=d.seen=Date.now()
    return {ticket:d.ticket}
  }

  verify(d,ticket,privateOnly=false){
    const meta=this.assert(d)
    requireState(d.ticket && ticket===d.ticket && (d.app||Date.now()-d.seen<20000) &&
      d.private===!!meta.linuxHeld && (!privateOnly||d.private))
  }

  async startChannels(d,account,connected=false){
    const io=await this.host.start(d.company,connected?connectedId(d.id):account?accountId(d.id):d.id)
    const live=d.live={io,account,connected}
    const broken=()=>{
      if(d.live===live&&!d.dead)this.stop(d).catch(()=>{})
    }
    this.assert(d)
    const proxy=io.exec('proxy')
    proxy.on('error',broken)
    proxy.on('close',broken)
    live.network=connectProxy(proxy,{enabled:d.network})
    await live.network.ready
    this.assert(d)
    live.control=bridge(io.exec('control'),broken)
    live.browser=bridge(io.exec('browser'),broken)
    const replies=await Promise.all([live.control.send('ping'),live.browser.send('ping')])
    requireState(replies.every(r=>r?.ready),'The Linux desktop did not start. Check the engine.')
    this.assert(d)
    d.seen=d.touched=Date.now()
  }

  async closeChannels(d){
    const live=d.live
    if(!live)return
    d.live=null
    live.network?.close()
    if(live.account)await live.browser?.send('hide',{},12000).catch(()=>{})
    live.control?.close()
    live.browser?.close()
    await live.io.stop()
  }

  stop(d){
    if(!d)return Promise.resolve()
    if(d.stopping)return d.stopping
    d.dead=true
    d.ticket=null
    d.live?.network?.close()
    this.protect()
    d.stopping=(async()=>{
      await d.pending?.catch(()=>{})
      await this.closeChannels(d)
    })().finally(()=>{
      if(this.sessions.get(d.key)===d)this.sessions.delete(d.key)
      if(this.readers.get(d.key)===d)this.readers.delete(d.key)
    })
    return d.stopping
  }

  protect(){
    this.owner.protect?.([...this.sessions.values()].some(d=>!d.dead&&d.private))
  }

  hide(){
    this.viewerEpoch++
    for(const d of this.sessions.values()){
      d.ticket=null
      if(d.private||d.taking)this.stop(d).catch(()=>{})
    }
  }

  async boot(company,id,network){
    const key=keyOf(company,id)
    requireState(!this.sessions.has(key),'Wait for the previous desktop to close.')
    requireState(this.sessions.size+this.readers.size<3,'Three Linux computers are awake. Put one to sleep first.')
    const d={key,company,id,epoch:this.epoch,private:false,network,seen:Date.now()}
    this.sessions.set(key,d)
    d.pending=this.startChannels(d,false)
    try{
      await d.pending
      this.assert(d)
      return d
    }catch(e){
      await this.stop(d).catch(()=>{})
      throw e
    }finally{d.pending=null}
  }

  async switchToAccount(d,connected=false){
    if(d.live.account){
      requireState(d.live.connected===connected,'Return control first to switch accounts.')
      return
    }
    // Invalidate in-flight frames. Input is rejected during the transition.
    d.switching=(async()=>{
      await this.closeChannels(d)
      this.assert(d)
      await this.startChannels(d,true,connected)
    })()
    d.pending=d.switching
    try{await d.switching}
    catch(error){await this.stop(d).catch(()=>{});throw error}
    finally{d.switching=null;d.pending=null}
  }

  lock(){
    this.epoch++
    return Promise.allSettled([...this.sessions.values(),...this.readers.values()].map(d=>this.stop(d)))
  }

  async close(){
    await this.lock()
    await this.host.close()
  }

  update(state){
    for(const d of this.readers.values()){
      const o=state?.org
      if(!o||o.id!==d.company||!canUseAccount(o,o.employees?.find(e=>e.id===d.id),metadata(o,d.id),d))
        this.stop(d).catch(()=>{})
    }
    for(const d of this.sessions.values()){
      const o=state?.org,employee=o?.employees?.find(e=>e.id===d.id),meta=o&&metadata(o,d.id)
      if(!o||o.id!==d.company||!employee||employee.archived||meta.archived||meta.held&&!meta.linuxHeld||
        d.working&&!d.taking&&!canWork(o,employee,meta))
        this.stop(d).catch(()=>{})
    }
  }

  expire(now){
    for(const d of this.sessions.values()){
      if(d.dead||d.pending||this.operations.has(d.key))continue
      if(d.private&&(now-d.touched>=300000||now-d.seen>=20000)){
        this.stop(d).catch(()=>{})
      }else if(!d.private){
        if(now-d.seen>=20000)d.ticket=null
        if(now-d.seen>=600000&&!d.working)this.stop(d).catch(()=>{})
      }
    }
  }

  // Only the trusted runner uses these operations. No account capability,
  // keystroke, executable path, selector or script is accepted from the model.
  async work(company,id,signal,browser,act){
    signal.throwIfAborted()
    const check=()=>{
      signal.throwIfAborted()
      const {meta,employee,org}=this.scope(company,id)
      requireState(canWork(org,employee,meta)&&(!browser||meta.network),
        'Linux access changed. Check the employee and desktop permissions.')
      return meta
    }
    const d=await this.exclusive(company,id,async()=>{
      const meta=check()
      const desk=this.sessions.get(keyOf(company,id))??await this.boot(company,id,!!meta.network)
      this.assert(desk)
      check()
      requireState(!desk.working&&!desk.private&&desk.live&&!desk.live.account)
      desk.working=true
      return desk
    })
    const cancel=()=>{if(!d.taking)this.stop(d).catch(()=>{})}
    signal.addEventListener('abort',cancel,{once:true})
    const live=d.live
    const guard=()=>{
      check()
      this.assert(d)
      requireState(d.working&&!d.private&&!d.taking&&d.live===live)
    }
    try{
      guard()
      const value=await act(live,guard)
      guard()
      return value
    }finally{
      signal.removeEventListener('abort',cancel)
      d.working=false
      d.seen=Date.now()
    }
  }

  browse(company,id,url,signal){
    const address=publicURL(url)
    return this.work(company,id,signal,true,async live=>{
      const page=await live.browser.send('browse',{url:address.href},50000)
      if(page?.sensitive)return {sensitive:true}
      const current=publicURL(page?.url,address)
      requireState(typeof page.title==='string'&&typeof page.text==='string'&&page.text.trim()&&
        Array.isArray(page.links),'Firefox could not read this page. Check the website.')
      const links=[]
      for(const entry of page.links.slice(0,256)){
        if(typeof entry?.text!=='string')continue
        try{links.push({text:entry.text.slice(0,140),url:publicURL(entry.url,current).href})}catch{}
      }
      return {title:page.title.slice(0,180),text:page.text.slice(0,42000),url:current.href,links}
    })
  }

  app(company,id,data,signal){
    requireState(data.app==='editor'||data.app==='calculator','This app is unavailable.')
    return this.work(company,id,signal,false,live=>live.control.send('app',data))
  }

  async nativeWork(company,id,app,signal,run){
    requireState(app==='editor'||app==='calculator','This app is unavailable.')
    return this.work(company,id,signal,false,(live,check)=>
      controlledSession(live.control,'native',{app},check,run))
  }

  accountRead(company,id,url,version,signal){
    return this.#accountSession(company,id,url,version,signal,false,async pipe=>{
      const page=await pipe.send('accountRead',{url},50000)
      if(page?.sensitive)return {sensitive:true}
      requireState(page?.url===url&&typeof page?.text==='string'&&page.text.trim()&&
        page.text.length<=42000&&!looksPrivate(page.text),'The connected page is unavailable. Check it privately.')
      return {url,title:'Account page',text:page.text,links:[]}
    })
  }

  siteWork(company,id,url,version,signal,run){
    return this.#accountSession(company,id,url,version,signal,true,(pipe,check,assets)=>
      controlledSession(pipe,'site',assets?{url,assets}:{url},check,run))
  }

  // No display ticket, keystrokes or control pipe. Only the pinned site and
  // any explicitly supported static asset server can use the relay.
  async #accountSession(company,id,url,version,signal,interactive,perform){
    const address=accountPage(url),key=keyOf(company,id)
    const grant={linux:interactive?'site':'account',employeeId:id,accountEmployeeId:id,url,grantVersion:version}
    const d={company,id,key,epoch:this.epoch,grant}
    const check=(closed=false)=>{
      signal.throwIfAborted()
      const {meta,employee,org}=this.scope(company,id)
      requireState((closed||!d.dead)&&d.epoch===this.epoch&&url===address.href&&canUseAccount(org,employee,meta,d),
        'Check the employee’s account access.')
      return meta
    }
    const meta=check()
    const assets=interactive&&meta.siteAutonomy===true?staticHost(address.origin):''
    requireState(!this.operations.has(key)&&!this.readers.has(key)&&!this.sessions.get(key)?.private)
    requireState(this.sessions.size+this.readers.size<3,'Three Linux computers are awake. Put one to sleep first.')
    this.readers.set(key,d)
    const end=()=>{this.stop(d).catch(()=>{})}
    signal.addEventListener('abort',end,{once:true})
    let result
    try{
      d.pending=(async()=>{
        const io=await this.host.start(company,connectedId(id))
        const live=d.live={io}
        check()
        const proxy=io.exec('proxy')
        proxy.on('error',end)
        proxy.on('close',end)
        live.network=connectProxy(proxy,this.testSite&&address.hostname==='studio.example'
          ?{enabled:false}:{enabled:true,allowHosts:assets?[address.hostname,assets]:[address.hostname]})
        await live.network.ready
        check()
        live.browser=bridge(io.exec('browser'),end)
      })()
      await d.pending
      check()
      result=await perform(d.live.browser,check,assets)
      check()
    }finally{
      signal.removeEventListener('abort',end)
      await this.stop(d)
    }
    check(true)
    return result
  }

  async command(command,data,company){
    const id=data.employeeId
    const key=keyOf(company,id)
    const current=()=>this.scope(company,id)
    const {meta,employee,org}=current()
    const d=this.sessions.get(key)
    if(command==='linux.status')return this.status(company,id)
    if(command==='linux.wake')return this.host.wake()
    if(command==='linux.install')return this.install()
    if(command==='linux.build')return this.host.build()
    if(command==='linux.revoke'){
      this.change(company,id,'revokePage')
      await this.stop(this.readers.get(key))
      return
    }
    if(command==='linux.stop'||command==='linux.leave'){
      if(d?.ticket&&data.ticket===d.ticket){
        d.ticket=null
        if(d.private)await this.stop(d)
      }
      return
    }
    if(command==='linux.frame'){
      this.verify(d,data.ticket)
      requireState(!d.capturing,'A frame is already loading.')
      d.capturing=true
      try{
        for(let attempt=0;attempt<2;attempt++){
          if(d.switching)await d.switching
          this.verify(d,data.ticket)
          const live=d.live
          let image
          try{image=await live.control.send('frame')}
          catch(error){if(d.live!==live)continue;throw error}
          if(d.live!==live)continue
          this.verify(d,data.ticket)
          requireState(image?.width===1280&&image.height===800&&typeof image.jpeg==='string'&&
            image.jpeg.length<4_500_000&&/^[a-zA-Z0-9+/]+=*$/.test(image.jpeg))
          d.seen=Date.now()
          return {jpeg:image.jpeg,width:1280,height:800,at:new Date().toISOString()}
        }
        throw Error(expired)
      }finally{d.capturing=false}
    }
    if(command==='linux.input'){
      this.verify(d,data.ticket,true)
      requireState(!d.granted,'Return control before changing this account.')
      requireState(!d.switching&&!d.app&&!d.taking&&!d.dead,'Wait for the app to open.')
      const events=data.events
      requireState(Array.isArray(events)&&events.length>=1&&events.length<=64&&
        Buffer.byteLength(JSON.stringify(events))<=8192,'Use a shorter keyboard or pointer input.')
      d.touched=Date.now()
      await d.live.control.send('input',{events})
      this.verify(d,data.ticket,true)
      return
    }
    requireState(!meta.archived,'Restore the computer first.')
    requireState(!meta.held||meta.linuxHeld,'Return control in Workspace first.')
    if(command==='linux.watch'){
      requireState(!meta.held&&d?.live&&!d.taking&&!d.private)
      return this.ticket(d)
    }
    if(command==='linux.take'){
      requireState(meta.linux,'Set up Linux first.')
      requireState(!d?.private&&!d?.taking&&!this.takeovers.has(key),'Private control is already active.')
      const epoch=this.epoch,viewerEpoch=this.viewerEpoch
      const stillHere=()=>requireState(this.epoch===epoch&&this.viewerEpoch===viewerEpoch&&current().meta.linuxHeld)
      this.takeovers.add(key)
      // Stop work before waiting for any queued boot or browser call. A late
      // model response can no longer call tools or publish an old result.
      if(d)d.taking=true
      try{
        this.change(company,id,'hold',{linux:true})
        await this.stop(this.readers.get(key))
        stillHere()
        const end=Date.now()+60000
        while(this.owner.s.runner.running.has(company+':'+id)||this.operations.has(key)||this.sessions.get(key)?.dead||this.readers.has(key)){
          await delay(100)
          requireState(Date.now()<end,'Still stopping. Reopen private control shortly.')
          stillHere()
        }
        return await this.exclusive(company,id,async()=>{
          stillHere()
          const desk=this.sessions.get(key)??await this.boot(company,id,!!meta.network)
          requireState(this.assert(desk).linuxHeld&&!desk.working&&!desk.private)
          desk.taking=true
          try{
            stillHere()
            // End automation before delivering the first private key.
            await desk.live.browser.send('hide',{},15000)
            stillHere()
            requireState(this.assert(desk).linuxHeld)
            desk.private=true
            desk.ticket=null
            this.protect()
            return this.ticket(desk)
          }catch(error){
            await this.stop(desk).catch(()=>{})
            throw error
          }finally{desk.taking=false}
        })
      }finally{this.takeovers.delete(key);if(d)d.taking=false}
    }
    return this.exclusive(company,id,async()=>{
      const epoch=this.epoch
      const fresh=()=>{requireState(epoch===this.epoch);return current()}
      if(command==='linux.grant'){
        this.verify(d,data.ticket,true)
        requireState(!d.granted&&d.live?.connected&&d.live.url&&d.live.url===data.url&&data.confirm===true&&
          (data.interactive===undefined?false:data.interactive)===d.live.interactive,
          'Open the exact page with the same access and a dedicated employee account first.')
        this.change(company,id,'grantPage',{url:d.live.url,confirm:true,interactive:d.live.interactive,
          autonomous:data.autonomous})
        d.granted=true
        d.live.network.setPolicy({enabled:false})
        d.touched=Date.now()
        return
      }
      if(command==='linux.selection'||command==='linux.share'){
        this.verify(d,data.ticket,true)
        requireState(d.live.account&&!d.live.connected,'Open private Firefox to select text.')
        d.touched=Date.now()
        const previous=d.preview
        d.preview=null
        if(command==='linux.selection'){
          const response=await d.live.control.send('selection').catch(()=>null)
          this.verify(d,data.ticket,true)
          const text=response?.text
          checkSelection(text)
          d.preview={hash:digest(text),version:employee.version,expires:Date.now()+120000}
          return {text}
        }
        checkSelection(data.text)
        requireState(previous?.expires>Date.now()&&previous.hash===digest(data.text)&&
          previous.version===employee.version,'The preview changed or expired. Review your selection again.')
        return this.change(company,id,'publishSelection',{text:data.text})
      }
      if(command==='linux.app'){
        this.verify(d,data.ticket,true)
        requireState(!d.granted&&!d.live.connected&&['editor','calculator','browser','connect'].includes(data.app),'Choose an installed application.')
        d.touched=Date.now()
        d.app=true
        try{
          if(data.app==='connect'){
            const url=accountPage(data.url).href,interactive=data.interactive===true
            requireState((data.interactive===undefined||typeof data.interactive==='boolean')&&
              data.confirm===true&&d.network&&!d.live.account&&!this.readers.has(key),
              'Confirm a dedicated employee account and enable websites.')
            this.change(company,id,'connectPage',{url,confirm:true,interactive})
            await this.switchToAccount(d,true)
            this.verify(d,data.ticket,true)
            await d.live.browser.send('connect',{url,interactive},40000)
            this.verify(d,data.ticket,true)
            d.live.url=url
            d.live.interactive=interactive
            return {account:true,connected:true,url,interactive}
          }else if(data.app==='browser'){
            requireState(d.network,'Enable public websites when starting Linux.')
            let url=data.url||''
            if(this.testSite&&!url)url='http://127.0.0.1:8765/'
            if(url&&!(this.testSite&&url==='http://127.0.0.1:8765/'))url=publicURL(url).href
            await this.switchToAccount(d)
            this.verify(d,data.ticket,true)
            await d.live.browser.send('show',{url},40000)
          }else await d.live.control.send('app',{app:data.app})
          this.verify(d,data.ticket,true)
          return {account:d.live.account}
        }finally{d.app=false;d.seen=Date.now()}
      }
      if(command==='linux.release'||command==='linux.recover'){
        const recover=command==='linux.recover'
        if(!recover)this.verify(d,data.ticket,true)
        else requireState(!d&&meta.linuxHeld,'Lock and leave the private desktop before recovering.')
        const mode=recover?'pause':data.mode
        requireState(mode==='resume'||mode==='pause','Choose whether the employee should continue.')
        await this.stop(d)
        const m=fresh().meta
        requireState(m.linuxHeld&&m.version===meta.version)
        return this.change(company,id,'handback',{mode,version:m.version,linux:true,recover})
      }
      requireState(!meta.held,'Return private control first.')
      if(command==='linux.start'){
        requireState(!d&&typeof data.network==='boolean','Check the current computer status.')
        requireState(!active(org,id)||meta.linux&&meta.network===data.network,'Wait for work to finish before changing desktop access.')
        const desktop=await this.boot(company,id,data.network)
        try{
          const m=fresh().meta
          requireState(!m.held&&!m.archived)
          this.change(company,id,'enableLinux',{network:data.network})
          return this.ticket(desktop)
        }catch(error){await this.stop(desktop);throw error}
      }
      requireState(!active(org,id),'Finish or stop the current assignment first.')
      if(command==='linux.autonomy'){
        requireState(!this.readers.has(key)&&!this.takeovers.has(key)&&!d?.working&&!d?.private&&
          !this.owner.s.runner.running.has(company+':'+id),'Wait for the employee to finish before changing website access.')
        return this.change(company,id,'autonomy',{grantVersion:data.grantVersion,
          autonomous:data.autonomous,confirm:data.confirm})
      }
      if(command==='linux.forget'){
        requireState(!d&&!this.readers.has(key)&&!meta.pageGrant&&!meta.siteGrant&&meta.connectedOrigin&&data.confirm===employee.name,
          'Revoke access, put Linux to sleep and confirm the employee name.')
        await this.host.erase(company,connectedId(id))
        fresh()
        this.change(company,id,'forgotPage')
        return
      }
      if(command==='linux.sleep'||command==='linux.disable'){
        await this.stop(d)
        fresh()
        if(command==='linux.disable')this.change(company,id,'disableLinux')
        return
      }
      if(command==='linux.erase'){
        requireState(!meta.linux&&!d&&data.confirm===employee.name,'Disconnect Linux, then type the employee name to delete its Linux data.')
        await this.host.erase(company,connectedId(id))
        fresh()
        await this.host.erase(company,accountId(id))
        fresh()
        await this.host.erase(company,id)
        fresh()
        this.change(company,id,'erasedLinux')
        return
      }
      throw Error('This desktop action is unavailable.')
    })
  }
}
