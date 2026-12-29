import {filesCommand} from './files.mjs'
import {jobCommand} from './runner.mjs'
import {publicURL} from './publicReader.mjs'
import {accountChanged,accountMatches,clearAccountAccess,resetSiteAutonomy} from './linuxWork.mjs'
import {interruptedSite} from './interaction.mjs'

// Both grant types start at a safe, non-secret HTTPS page. A read-only
// account must also be restricted at the provider, including on GET.
export function accountPage(value){
  const url=publicURL(value)
  if(url.href.length>512||url.href.includes('#')||!/^\/[a-z0-9_./~-]*$/i.test(url.pathname)||
    /[a-z0-9_-]{32,}|(?:^|[./_-])(?:add|update|post|submit|buy|confirm|new|purchase|remove|join|charge|pay|send|publish|activate|invite|accept|revoke|change|approve|api|credentials|secrets?|keys?|authentication|download|payments?)(?:$|[./_-])/i.test(url.pathname))
    throw Error('Choose a read-only HTTPS page without actions, private links or parameters.')
  return url
}

const busy=j=>['running','queued','stopping'].includes(j.status)
export function currentEmployee(o,id){
  const e=o?.employees?.find(x=>x.id===id&&!x.archived)
  if(!e||o.sample)throw Error('Open an active employee in a live company.')
  return e
}
export function metadata(o,id){return Object.hasOwn(o.computers??{},id)?o.computers[id]:{}}
export function availableDocuments(o,id){
  const member=currentEmployee(o,id)
  const granted=new Set(member.access?.leadIds||[])
  const allowed=l=>!member.access?.leadIds||granted.has(l)
  const jobs=o.jobs.filter(j=>j.employeeId===id&&!j.fileAccessRevoked&&!j.archived&&j.status==='completed'&&
    (j.leadIds||[]).every(allowed)&&(!j.milestoneId||allowed(o.records.find(m=>m.id===j.milestoneId)?.leadId))&&
    (!j.review||allowed(o.quotes.find(q=>q.id===j.review.quoteId)?.leadId)))
  const docs=jobs.flatMap(j=>(j.artifacts||[]).map((a,i)=>({id:j.id+'/'+i,jobId:j.id,
    name:a.name==='Result.txt'?j.title:a.name,kind:'Work',text:a.content,at:j.updatedAt})))
  const shared=(o.files||[]).filter(f=>!f.archived&&f.grants.includes(id)).map(f=>({
    name:f.name,kind:'Shared',text:f.text,id:f.id,version:f.version,at:f.updatedAt}))
  return member.access?.draft?[...docs,...shared]:[]
}

// The input fence is durable. A disconnected private controller leaves the
// employee held until an explicit authorized handback. No lease is restored.
export function computerCommand(o,command,data,ctx){
  const id=data.employeeId,member=currentEmployee(o,id)
  o.computers??={}
  const desk=o.computers[id]??={version:0,held:false,archived:false}
  const jobs=o.jobs.filter(j=>j.employeeId===id&&busy(j))
  if(desk.archived&&!['computer.restore','computer.erase'].includes(command))throw Error('Restore this computer first.')
  function record(kind,message){
    desk.version++
    desk.updatedAt=ctx.now
    ctx.event('computer.'+kind,message,id)
  }
  function revoke(){
    if(clearAccountAccess(desk))record('revoked','Employee account access revoked. Previously saved answers remain.')
  }
  function checkAutonomy(interactive){
    if(data.autonomous!==undefined&&typeof data.autonomous!=='boolean')
      throw Error('Choose whether to allow automatic website actions.')
    if(data.autonomous===true&&ctx.actor!=null&&ctx.actor!=='Owner')
      throw Error('Confirm the website access change as the owner.')
    if(data.autonomous===true&&(!interactive||member.paused||member.awayUntil||o.paused))
      throw Error('Automatic actions require an active employee and interactive website access.')
  }
  if(command==='computer.enableLinux'||command==='computer.disableLinux'){
    const enable=command==='computer.enableLinux'
    const network=enable&&data.network===true
    if(desk.held||jobs.length&&(!enable||!desk.linux||desk.network!==network))
      throw Error('Return control and finish work before changing Linux access.')
    desk.linux=enable
    desk.network=network
    if(!network)revoke()
    record('linux',enable?(network?'Linux enabled with public website access.':'Linux enabled offline.'):'Linux disconnected. Saved desktop files retained.')
  }else if(command==='computer.connectPage'||command==='computer.grantPage'){
    const url=accountPage(data.url)
    const interactive=data.interactive===true
    if(!desk.linuxHeld||!desk.held||!desk.linux||!desk.network||data.confirm!==true||
      (data.interactive!==undefined&&typeof data.interactive!=='boolean'))
      throw Error('Open private control and confirm the dedicated employee account and access level.')
    if(desk.connectedOrigin&&desk.connectedOrigin!==url.origin)
      throw Error('Remove the existing employee account before changing sites.')
    if(command==='computer.connectPage'){
      revoke()
      desk.connectedOrigin=url.origin
      desk.accountSetup={url:url.href,interactive}
      record('connecting','Opened setup for a separate employee account. Access stays off until approved.')
    }else{
      checkAutonomy(interactive)
      if(desk.connectedOrigin!==url.origin||desk.pageGrant||desk.siteGrant||!member.access?.draft||member.modelBlocked)
        throw Error('Check the employee’s access and open the account page first.')
      if(desk.accountSetup?.url!==url.href||desk.accountSetup.interactive!==interactive)
        throw Error('Reconnect with the same page and access level before allowing access.')
      delete desk.accountSetup
      if(interactive){
        desk.siteGrant=url.href
        desk.siteAutonomy=data.autonomous===true
      }else desk.pageGrant=url.href
      desk.grantVersion=ctx.id()
      record('granted',interactive?'Allowed this employee to interact with '+url.hostname+
        (desk.siteAutonomy?' with automatic actions enabled.':' with review for each action.'):
        'Allowed this employee to read one account page on '+url.hostname+' with the local model.')
    }
  }else if(command==='computer.autonomy'){
    if(desk.held||jobs.length)throw Error('Return control and finish current work before changing automatic access.')
    if(data.confirm!==true||typeof data.autonomous!=='boolean'||(ctx.actor!=null&&ctx.actor!=='Owner'))
      throw Error('Confirm the website access change as the owner.')
    if(!member.access?.draft||member.modelBlocked||!accountMatches(desk,{linux:'site',employeeId:id,
      accountEmployeeId:id,url:desk.siteGrant,grantVersion:data.grantVersion}))throw Error(accountChanged)
    checkAutonomy(true)
    if(data.autonomous===(desk.siteAutonomy===true))throw Error('This setting is already active. Check the latest website access.')
    const url=accountPage(desk.siteGrant)
    desk.siteAutonomy=data.autonomous
    desk.grantVersion=ctx.id()
    record('autonomy',data.autonomous?'Enabled automatic actions on '+url.hostname+'.':
      'Turned off automatic actions on '+url.hostname+'. Each action needs review.')
    return {siteAutonomy:desk.siteAutonomy,grantVersion:desk.grantVersion}
  }else if(command==='computer.revokePage'){
    revoke()
  }else if(command==='computer.forgotPage'){
    revoke()
    delete desk.connectedOrigin
    record('forgot','Removed the employee account from this device. Sign out at the provider to end other sessions.')
  }else if(command==='computer.erasedLinux'){
    revoke()
    delete desk.connectedOrigin
    record('linuxErased','Linux data and the private browser profile removed on this device.')
  }else if(command==='computer.hold'){
    if(desk.held){
      if(!!desk.linuxHeld!==(data.linux===true))throw Error('Return control in the current desktop first.')
      delete desk.accountSetup
      return
    }
    if(data.linux===true)desk.linuxHeld=true
    const current=jobs.find(j=>j.status==='running')
    desk.held=true
    desk.interrupted=current?.id||null
    if(current)jobCommand(o,'job.pause',{id:current.id},ctx)
    record('held','Private control requested. Employee input blocked.')
  }else if(command==='computer.handback'){
    if(!!desk.linuxHeld!==(data.linux===true))throw Error('Use the active private session.')
    if(!desk.held||!['resume','pause'].includes(data.mode)||desk.version!==data.version)throw Error('Check the current private session.')
    if(jobs.some(j=>j.status!=='queued'))throw Error('Waiting for the employee process to stop.')
    const interrupted=o.jobs.find(j=>j.id===desk.interrupted&&j.employeeId===id&&j.held&&j.status==='stopped')
    if(data.mode==='pause'){
      member.paused=true
      member.version++
      if(resetSiteAutonomy(desk,ctx))record('autonomy','Employee paused. Automatic website actions turned off.')
    }
    desk.held=false
    delete desk.linuxHeld
    delete desk.accountSetup
    if(data.recover){desk.linux=false;desk.network=false;revoke()}
    desk.interrupted=null
    // A sent action may already have changed the account. Never replay it
    // on handback, even if its acknowledgement was lost. Grants may also
    // have changed while the owner was using the computer.
    let message=data.mode==='resume'?'Employee input released.':'Employee paused.'
    let restarted=false
    if(interrupted&&data.mode==='resume'){
      if(interrupted.linux==='site'&&interrupted.siteActed){
        message=interruptedSite
        interrupted.error=message
      }else if(['site','account'].includes(interrupted.linux)&&!accountMatches(desk,interrupted)){
        message=accountChanged
        interrupted.error=message
      }else{
        jobCommand(o,'job.resume',{id:interrupted.id},ctx)
        message='Restarting the interrupted assignment.'
        restarted=true
      }
    }
    record('returned','Private control returned. '+message)
    return {restarted}
  }else if(command==='computer.archive'||command==='computer.restore'){
    if(jobs.length||desk.held)throw Error('Return control and finish work before changing this computer.')
    desk.archived=command==='computer.archive'
    if(desk.archived)revoke()
    record(desk.archived?'archived':'restored',desk.archived?'Computer archived. New work is blocked.':'Computer restored. No work restarted.')
  }else if(command==='computer.erase'){
    if(!desk.archived||data.confirm!==member.name||desk.version!==data.version)throw Error('Archive first and confirm the current employee name.')
    delete desk.note;delete desk.snapshot
    record('erased','Private notes and snapshot removed. Company work retained.')
  }else if(command==='computer.note'){
    if(!desk.held||data.version!==desk.version)throw Error('Private control changed. Check the session.')
    if(typeof data.text!=='string'||data.text.length>8000||/\0|\b(?:password|secret|api[_ -]?key|access_token|code)\s*[:=]|sk-[\w-]{16,}/i.test(data.text))throw Error('Keep credentials out of notes. Enter up to 8,000 characters.')
    desk.note=data.text
    record('saved','Private scratchpad saved. No worker access.')
  }else if(command==='computer.snapshot'||command==='computer.recover'){
    if(!desk.held||data.version!==desk.version)throw Error('Reopen private control.')
    if(command==='computer.snapshot'){
      desk.snapshot={text:desk.note||'',at:ctx.now}
      record('snapshot','Private scratchpad snapshot saved.')
    }else{
      if(!desk.snapshot)throw Error('No saved scratchpad snapshot.')
      const old=desk.note||''
      desk.note=desk.snapshot.text
      desk.snapshot={text:old,at:ctx.now}
      record('recovered','Scratchpad restored. Previous copy retained as a snapshot.')
    }
  }else if(command==='computer.publishSelection'){
    if(!desk.held||!desk.linuxHeld)throw Error('Open private Firefox to share text.')
    const name='Firefox selection '+ctx.id().slice(0,8)+'.txt'
    const file=filesCommand(o,'files.add',{name,text:data.text},ctx)
    filesCommand(o,'files.grant',{...file,employeeId:id},ctx)
    record('shared','Shared reviewed text from Firefox. No browser access granted.')
    return file
  }else if(command==='computer.publishNote'){
    if(!desk.held||data.version!==desk.version)throw Error('The saved note changed. Check it again.')
    const file=filesCommand(o,'files.add',{name:data.name,text:desk.note},ctx)
    filesCommand(o,'files.grant',{...file,employeeId:id},ctx)
    record('shared','Copied a note to Files and shared this revision with '+member.name+'.')
    return file
  }else throw Error('Unsupported computer action.')
}
export function hidePrivateData(state){
  if(state.org?.computers){
    for(const desk of Object.values(state.org.computers)){
      delete desk.note
      delete desk.snapshot
      delete desk.accountSetup
    }
  }
  return state
}
