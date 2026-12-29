import {BrowserWindow,session,ipcMain} from 'electron'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {currentEmployee,metadata,availableDocuments,computerCommand} from './service/computer.mjs'
import {publicURL,readPublic} from './service/publicReader.mjs'
import {LinuxController} from './linux/controller.mjs'

const guest=join(import.meta.dirname,'guest')
const url=pathToFileURL(join(guest,'index.html')).href
const busy=j=>['running','queued','stopping'].includes(j.status)
function check(ok,message='This computer session ended. Reconnect from Team.'){if(!ok)throw Error(message)}

// A local, network-denied application window per employee. No exposed debugging
// endpoint, cookie reuse, shared web session or access to the main app bridge.
export class Computers{
  constructor(owner,options){
    this.owner=owner
    this.linux=new LinuxController(this,options)
    this.desks=new Map()
    this.opening=new Set()
    this.cleanup=setInterval(()=>this.expire(),5000)
    this.cleanup.unref()
    ipcMain.handle('desk-action',(event,action,data)=>this.guestAction(event,action,data).catch(err=>({error:err.message})))
  }
  attach(service){this.s=service}
  scope(company,id){
    check(!this.closed&&!this.s.session.locked&&this.s.store.current===company)
    const o=this.s.store.load(company)
    currentEmployee(o,id)
    return o
  }
  mutate(company,id,action,data={}){
    this.scope(company,id)
    const result=this.s.store.update(company,(o,ctx)=>computerCommand(o,action,{...data,employeeId:id},ctx))
    this.s.changed()
    this.s.runner.pump()
    return result
  }
  destroy(d){
    if(!d||d.dead)return
    d.dead=true
    if(this.desks.get(d.id)===d)this.desks.delete(d.id)
    d.reader?.abort()
    d.last=null
    d.page=null
    d.previous=null
    d.ticket=null
    if(!d.win.isDestroyed())d.win.destroy()
  }
  lock(){
    this.s?.runner?.cancelSites()
    for(const d of this.desks.values())this.destroy(d)
    this.linux.lock()
  }
  hide(){for(const d of this.desks.values())this.destroy(d);this.linux.hide()}
  protect(active){
    if(!this.owner.isDestroyed()&&process.platform!=='linux')this.owner.setContentProtection(active)
  }
  close(){
    if(this.closed)return
    this.closed=true
    this.lock()
    clearInterval(this.cleanup)
    ipcMain.removeHandler('desk-action')
    return this.linux.close()
  }
  expire(now=Date.now()){
    this.linux.expire(now)
    for(const d of this.desks.values()){
      if(d.ticket&&now-d.seen>15000)d.ticket=null
      if(now-d.seen>(d.private?300000:600000))this.destroy(d)
    }
  }
  info(company,id){
    const org=this.scope(company,id),desk=metadata(org,id),d=this.desks.get(id)
    const live=d?.company===company&&!d.dead
    const phase=desk.archived?'archived':this.opening.has(id)?'starting':desk.held?(live&&d.private?'private':'locked'):live?'online':'asleep'
    return {phase,at:live?d.last?.at:null,checked:new Date().toISOString(),
      documents:availableDocuments(org,id).map(({text,...m})=>m),
      page:live&&!d.private?d.page?.title:null}
  }
  update(state){
    this.linux.update(state)
    for(const d of this.desks.values()){
      const org=state.org
      const employee=org?.employees.find(e=>e.id===d.id&&!e.archived)
      if(!employee||org.id!==d.company||metadata(org,d.id).archived||Boolean(metadata(org,d.id).held)!==d.private){
        this.destroy(d);continue
      }
      if(!d.ready)continue
      // Discard both the old renderer and its last frame synchronously when
      // a formerly visible version is no longer readable.
      const allowed=new Set(availableDocuments(org,d.id).map(doc=>doc.id+'@'+doc.version))
      if(d.visibleDocuments?.some(key=>!allowed.has(key))){this.destroy(d);continue}
      if(!d.private)this.render(d,org)
    }
  }
  render(d,o){
    if(d.dead||!d.ready)return
    const employee=currentEmployee(o,d.id)
    const current=o.jobs.find(j=>j.employeeId===d.id&&['running','stopping'].includes(j.status))||
      o.jobs.find(j=>j.employeeId===d.id&&busy(j))
    const documents=availableDocuments(o,d.id).slice(0,60)
    d.visibleDocuments=documents.map(doc=>doc.id+'@'+doc.version)
    const desk=metadata(o,d.id)
    const key=JSON.stringify([d.page?.url,d.pageSeq,current?.id,current?.progress,current?.status,
      documents.map(x=>[x.id,x.version]),employee.name,employee.role,d.private,desk.version])
    if(d.key===key)return
    d.key=key;d.revision++;d.last=null
    const packet={name:employee.name,role:employee.role,documents,private:d.private,
      current:current?{title:current.title,status:current.progress||current.status}:null,
      page:d.page,version:desk.version,revision:d.revision}
    if(d.private)Object.assign(packet,{note:desk.note||'',snapshot:desk.snapshot?.at,interrupted:!!desk.interrupted})
    d.win.webContents.send('desk-state',packet)
  }
  async create(company,id,isPrivate=false,page=null){
    const org=this.scope(company,id)
    const member=currentEmployee(org,id)
    const meta=metadata(org,id)
    check(!meta.archived&&!!meta.held===isPrivate)
    check(!this.opening.has(id),'The computer is starting. Try again shortly.')
    check(this.desks.size<3||this.desks.has(id),'Three computers are awake. Put one to sleep first.')
    this.destroy(this.desks.get(id))
    this.opening.add(id)
    let d
    try{
      const partition=session.fromPartition('desk-'+randomUUID(),{cache:false})
      partition.setPermissionRequestHandler((_wc,_name,done)=>done(false))
      partition.setPermissionCheckHandler(()=>false)
      partition.on('will-download',e=>e.preventDefault())
      const resources=['index.html','guest.js','style.css'].map(p=>pathToFileURL(join(guest,p)).href)
      partition.webRequest.onBeforeRequest((req,next)=>next({cancel:!resources.includes(req.url)}))
      const win=new BrowserWindow({width:1152,height:720,useContentSize:true,minWidth:620,minHeight:520,
        show:false,backgroundColor:'#f7f7f4',title:member.name+' · '+(isPrivate?'Private control':'Computer'),
        webPreferences:{session:partition,preload:join(guest,'preload.cjs'),sandbox:true,contextIsolation:true,
          nodeIntegration:false,webviewTag:false,devTools:false,backgroundThrottling:false,spellcheck:false}})
      d={win,company,id,private:isPrivate,seen:Date.now(),ready:false,revision:0,page,pageSeq:0}
      this.desks.set(id,d)
      win.setMenuBarVisibility(false)
      if(isPrivate)win.setContentProtection(true)
      win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
      for(const event of ['will-navigate','will-attach-webview','will-redirect'])win.webContents.on(event,e=>e.preventDefault())
      win.webContents.on('render-process-gone',()=>this.destroy(d))
      win.on('closed',()=>this.destroy(d))
      win.webContents.on('before-input-event',(e,input)=>{
        if(!d.private)return
        d.seen=Date.now()
        if((input.meta||input.control)&&['c','x','v'].includes(input.key.toLowerCase()))e.preventDefault()
        if(input.control&&input.alt&&input.key==='Escape'){
          e.preventDefault()
          win.webContents.send('desk-release')
          this.owner.show()
          this.owner.focus()
        }
      })
      await Promise.race([win.loadURL(url),delay(12000,null,{ref:false}).then(()=>{throw Error('The computer took too long to start.')})])
      check(!d.dead)
      const fresh=this.scope(company,id)
      check(Boolean(metadata(fresh,id).held)===isPrivate)
      d.ready=true;this.render(d,fresh)
      if(isPrivate){win.show();win.focus()}
      return d
    }catch(e){this.destroy(d);throw e}
    finally{this.opening.delete(id)}
  }
  async showPage(company,id,page,signal){
    signal.throwIfAborted()
    if(this.closed||this.s.session.locked||this.s.store.current!==company)return
    const o=this.scope(company,id)
    check(!metadata(o,id).held)
    let d=this.desks.get(id)
    // Display availability never owns the worker. Reading can continue when
    // the owner is away or display capacity is already fully allocated.
    if(!d&&(this.desks.size>=3||this.opening.has(id)))return
    if(!d)d=await this.create(company,id).catch(()=>null)
    signal.throwIfAborted()
    if(!d||!d.ready||d.dead)return
    check(d.ready&&!d.dead&&!d.private&&d.company===company)
    d.page=page;d.pageSeq++;d.seen=Date.now()
    this.render(d,this.scope(company,id))
  }
  async command(command,data,company){
    if(command.startsWith('linux.'))return this.linux.command(command,data,company)
    const id=data.employeeId
    const org=this.scope(company,id)
    const desk=metadata(org,id)
    let d=this.desks.get(id)
    if(d&&d.company!==company){this.destroy(d);d=null}
    if(command==='computer.status')return this.info(company,id)
    if(command==='computer.open'){
      const doc=availableDocuments(org,id).find(x=>x.id===data.id)
      check(doc,'This document is no longer available.')
      return doc
    }
    if(command==='computer.archive'||command==='computer.erase'||command==='computer.restore'){
      this.mutate(company,id,command,data)
      this.destroy(d)
      return this.info(company,id)
    }
    if(command==='computer.take'){
      check(!desk.linuxHeld,'Return private control on the Linux desktop first.')
      if(d?.private){d.win.show();d.win.focus();return}
      check(!this.opening.has(id),'Wait for startup to finish.')
      check(d||this.desks.size<3,'Three computers are awake. Put one to sleep before taking control.')
      const page=d?.page
      this.mutate(company,id,'computer.hold')
      this.destroy(d)
      const limit=Date.now()+15000
      while(this.s.runner.running.has(company+':'+id)){
        check(Date.now()<limit,'The worker is still stopping. Open private control again shortly.')
        await delay(90)
        this.scope(company,id)
      }
      await this.create(company,id,true,page)
      return
    }
    if(command==='computer.leave'){if(d?.private)this.destroy(d);return}
    check(!desk.held&&!desk.archived,'Return control or restore the computer first.')
    switch(command){
      case 'computer.sleep': this.destroy(d);break
      case 'computer.start':
        if(!d)await this.create(company,id)
        break
      case 'computer.restart':
        await this.create(company,id,false,d?.page)
        break
      case 'computer.recreate':
        check(data.confirm===currentEmployee(org,id).name,'Type the employee name to recreate the session.')
        await this.create(company,id)
        break
      case 'computer.watch':
        if(!d)d=await this.create(company,id)
        check(d.ready&&!d.private&&!d.dead)
        check(!d.ticket||Date.now()-d.seen>15000||d.ticket===data.ticket,'Another viewer is connected. Close it first.')
        d.ticket=randomUUID();d.seen=Date.now()
        return {ticket:d.ticket}
      case 'computer.stop':
        if(d?.ticket&&d.ticket===data.ticket)d.ticket=null
        return
      case 'computer.last':
        check(d?.last&&!d.private,'There is no saved frame for this session.')
        return d.last
      case 'computer.frame':{
        check(d?.ticket&&d.ticket===data.ticket&&!d.private&&Date.now()-d.seen<15000)
        check(!d.capturing,'Another frame is still loading.')
        d.capturing=true
        const revision=d.revision
        try{
          const image=await Promise.race([d.win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:false}),
            delay(6000,null,{ref:false}).then(()=>{throw Error('The display stopped responding. Restart it and reconnect.')})])
          this.scope(company,id)
          check(!d.dead&&!d.private&&d.ticket===data.ticket&&!image.isEmpty())
          if(revision!==d.revision)return {changed:true}
          d.seen=Date.now()
          const size=image.getSize()
          d.last={at:new Date().toISOString(),src:'data:image/jpeg;base64,'+image.resize({width:Math.min(1440,size.width)}).toJPEG(88).toString('base64')}
          return d.last
        }finally{d.capturing=false}
      }
      case 'computer.cancelRead':
        d?.reader?.abort(Error('Stopped reading. The site may already have received the request.'))
        break
      case 'computer.read':{
        const address=publicURL(data.url)
        if(!d)d=await this.create(company,id)
        check(!d.private&&!d.dead&&!d.reader,'A page is already loading.')
        check(!org.jobs.some(j=>j.employeeId===id&&busy(j)),'Wait for the assignment to finish first.')
        d.reader=new AbortController()
        try{
          const page=await readPublic(address.href,{signal:d.reader.signal})
          const current=this.scope(company,id)
          check(!d.dead&&!d.private&&!current.jobs.some(j=>j.employeeId===id&&busy(j)))
          d.page=page;d.pageSeq++
          this.render(d,current)
        }finally{d.reader=null}
        break
      }
      default:throw Error('This computer command is unavailable.')
    }
    return this.info(company,id)
  }
  async guestAction(event,action,data){
    const d=[...this.desks.values()].find(row=>row.win.webContents===event.sender)
    check(d?.ready&&d.private&&!d.dead&&event.senderFrame===event.sender.mainFrame&&event.senderFrame.url===url)
    const {company,id}=d
    const org=this.scope(company,id)
    check(metadata(org,id).held)
    d.seen=Date.now()
    if(action==='touch')return {ok:true}
    if(action==='follow'){
      check(d.page&&Number.isInteger(data?.index)&&data?.revision===d.revision&&!d.reader,'Choose a link on the current page.')
      const link=d.page.links?.[data.index]
      check(link,'This link is unavailable.')
      const next=publicURL(link.url,d.page.url)
      d.reader=new AbortController()
      try{
        const page=await readPublic(next.href,{signal:d.reader.signal})
        check(!d.dead&&d.private&&metadata(this.scope(company,id),id).held)
        d.previous??=[]
        d.previous.push(d.page)
        if(d.previous.length>5)d.previous.shift()
        d.page=page;d.revision++
        return {page,revision:d.revision,back:true}
      }finally{d.reader=null}
    }
    if(action==='back'){
      check(d.previous?.length&&!d.reader&&data.revision===d.revision,'The previous page is unavailable.')
      d.page=d.previous.pop();d.revision++
      return {page:d.page,revision:d.revision,back:d.previous.length>0}
    }
    if(action==='leave'){this.destroy(d);return}
    if(action==='return'){
      const mode=data?.mode
      check(['pause','resume'].includes(mode))
      check(metadata(org,id).version===data.version)
      // No renderer survives handback. A failed policy check leaves the
      // persistent hold in place and requires a fresh private session.
      this.destroy(d)
      try{
        this.mutate(company,id,'computer.handback',{mode,version:data.version})
        this.owner.show();this.owner.focus()
      }catch(e){
        this.s.store.update(company,(_,ctx)=>ctx.event('computer.blocked',e.message,id))
        this.s.changed()
        this.owner.show();this.owner.focus()
      }
      return
    }
    check(['note','snapshot','recover','publishNote'].includes(action))
    this.mutate(company,id,'computer.'+action,data)
    const m=metadata(this.scope(company,id),id)
    return {ok:true,version:m.version,note:m.note||'',snapshot:m.snapshot?.at}
  }
}
