import {ScheduledBackups} from '../scheduled-backup.mjs'
import {deliveryCommand} from './delivery.mjs'
import { hidePrivateData } from './computer.mjs'
import { preferencesCommand } from './preferences.mjs'
import { updates } from './updates.mjs'
import { randomUUID } from 'node:crypto'
import { WorkspaceStore, context } from './store.mjs'
import { Runner,jobCommand,enqueue } from './runner.mjs'
import { looksPrivate } from './linuxWork.mjs'
import { company,example,text } from './company.mjs'
import { teamCommand } from './team.mjs'
import { importCommand } from './import.mjs'
import { businessCommand } from './business.mjs'
import { modulesCommand } from './modules.mjs'
import { quoteCommand, approvalIssue, needsTextReview } from './quote.mjs'
import * as hermes from './hermes.mjs'
import { frappeCommand } from './frappe.mjs'
import { filesCommand } from './files.mjs'
import { searchCommand } from './search.mjs'
import { Session } from './lock.mjs'

const routes=new Map(Object.entries({delivery:deliveryCommand,settings:preferencesCommand,job:jobCommand,search:searchCommand,files:filesCommand,team:teamCommand,import:importCommand,modules:modulesCommand,business:businessCommand,quote:quoteCommand}))
function local(o,command,data,ctx){
  if(command==='limits.save'){
    const {concurrency,daily}=data
    if(!Number.isInteger(concurrency)||concurrency<1||concurrency>3||!Number.isInteger(daily)||daily<1||daily>1000)throw Error('Choose 1 to 3 active employees and a daily limit of 1 to 1,000 attempts.')
    o.settings.concurrency=concurrency
    o.settings.daily=daily
    ctx.event('limits.updated','Future work limited to '+concurrency+' concurrent employees and '+daily+' attempts per UTC day.',o.id)
  }else if(command==='org.pause'){
    o.paused=!!data.paused
    ctx.event('org.paused',o.paused?'New work paused. Active runs have been asked to stop.':'Work resumed. Stopped assignments stay stopped.',o.id)
  }else if(command==='org.edit'){
    o.name=text(data.name,100)
    o.description=data.description?text(data.description,4000):''
    ctx.event('org.edited','Company details updated.',o.id)
  }else if(command==='preferences.save'){
    if(!['system','light','dark'].includes(data.theme))throw Error('Choose an appearance.')
    o.settings.theme=data.theme
    o.settings.comfortable=!!data.comfortable
    o.settings.notifications=!!data.notifications
  }else if(command==='note.create'){
    const note={id:ctx.id(),text:text(data.text,8000),createdAt:ctx.now}
    o.notes.unshift(note)
    ctx.event('note.saved','Note saved. No work assigned.',note.id)
    return {id:note.id}
  }else if(command==='draft.recipient'){
    if(data.id!==null&&!o.employees.some(e=>e.id===data.id&&!e.archived))throw Error('Choose a current employee.')
    o.drafts.recipient=data.id
  }else if(command==='draft.inputs'){
    const {scope,employeeId,documents=[],leadIds=[],intent}=data
    if(o.sample||!['home','assign'].includes(scope)||!['Assign','Ask','Note'].includes(intent))throw Error('Choose an instruction in a live company.')
    if(employeeId!=null&&!o.employees.some(e=>e.id===employeeId&&!e.archived))throw Error('Choose a current employee.')
    if(!Array.isArray(leadIds)||!Array.isArray(documents)||documents.length>5||new Set(documents.map(d=>d?.id)).size!==documents.length)throw Error('Choose up to five different files.')
    if(leadIds.length&&(intent==='Ask'||documents.length))throw Error('Use leads in a separate proposal assignment.')
    if(new Set(leadIds).size!==leadIds.length||leadIds.some(id=>!o.leads.some(l=>l.id===id&&!l.archived)))throw Error('Remove unavailable leads before continuing.')
    const refs=documents.map(d=>{
      const f=o.files?.find(f=>f.id===d?.id)
      if(!f||f.archived||f.version!==d.version||!f.grants.includes(employeeId))throw Error('Review the file and grant this employee read access first.')
      return {id:f.id,version:f.version}
    })
    o.drafts[scope+'Inputs']={employeeId:employeeId??null,documents:refs,leadIds:[...leadIds],intent}
    if(scope==='home')o.drafts.recipient=employeeId??null
  }else if(command==='draft.submitted'){
    if(data.text===o.drafts.home&&data.recipient===o.drafts.recipient){
      o.drafts.home=''
      delete o.drafts.recipient
      delete o.drafts.homeInputs
    }
  }else if(command==='draft.save'){
    if(!['assign','home'].includes(data.scope)||typeof data.text!=='string'||data.text.length>8000)throw Error('Check the instruction length.')
    if(looksPrivate(data.text))throw Error('Draft not saved. Remove credentials and use private control to sign in.')
    o.drafts[data.scope]=data.text
    if(data.clearInputs===true&&!data.text)delete o.drafts[data.scope+'Inputs']
  }else if(command==='update.dismiss'){
    if(o.events.some(e=>e.type==='update.dismissed'&&e.objectId===data.id))return
    const item=updates(o).find(e=>e.id===data.id)
    if(!item)throw Error('This update is unavailable. Reopen Inbox.')
    ctx.event('update.dismissed','Dismissed a finished assignment update. Work and decisions are unchanged.',item.id)
  }else if(command==='decision.batch'){
    // A review identifies one set of draft versions. This branch never accepts
    // external actions or grants authority for items left out of the preview.
    const checkpoint=id=>o.events.find(e=>e.objectId===id&&/^(decision|quote)\./.test(e.type))?.id??null
    const exclusion=ref=>{
      const q=o.quotes.find(q=>q.id===ref.id)
      if(!q||q.version!==ref.version)return 'Draft changed. Open the latest version.'
      if(q.accepted||q.approved)return 'Already decided.'
      const decision=o.decisions[q.id]
      if(decision?.version===q.version&&Date.parse(decision.until)>Date.parse(ctx.now))return 'Snoozed. Bring this draft back first.'
      if(o.drafts?.['quote.'+q.id])return 'Unsaved edits. Review the private draft.'
      const issue=approvalIssue(q,o)
      if(issue)return issue
      if(q.generated)return 'Generated wording needs an individual review.'
      if(q.discount||q.taxRate)return 'Check the discount or tax separately.'
      if(needsTextReview(q.body)||q.lines?.some(l=>needsTextReview(l.description)))return 'Check the customer terms and amounts separately.'
      return ''
    }
    if(data.mode==='review'){
      if(!Array.isArray(data.items)||!data.items.length||data.items.length>25||
        new Set(data.items.map(r=>r?.id)).size!==data.items.length)throw Error('Select 1 to 25 different proposal drafts.')
      const eligible=[],excluded=[]
      for(const item of data.items){
        if(!Number.isSafeInteger(item?.version)||!o.quotes.some(q=>q.id===item.id))throw Error('Open the current proposals before reviewing.')
        const ref={id:item.id,version:item.version}
        const reason=exclusion(ref)
        if(reason)excluded.push({...ref,reason})
        else eligible.push(ref)
      }
      const preview={id:ctx.id(),companyId:o.id,issuer:o.name,eligible,excluded,
        checkpoints:eligible.map(ref=>checkpoint(ref.id)),expiresAt:new Date(Date.parse(ctx.now)+900000).toISOString()}
      ctx.event('decision.batch_reviewed',eligible.length+' eligible drafts · '+excluded.length+' excluded. No approval granted.',preview.id,'Owner',preview)
      return preview
    }
    const reviewed=o.events.find(e=>e.type==='decision.batch_reviewed'&&e.objectId===data.reviewId)?.details
    if(!reviewed||reviewed.companyId!==o.id||!['approve','check'].includes(data.mode))throw Error('A draft changed. Review the selection again.')
    const receipt=o.events.find(e=>e.type==='decision.batch_result'&&e.objectId===reviewed.id)?.details
    if(receipt)return receipt
    const changed=[],ready=[]
    for(const [index,ref] of reviewed.eligible.entries()){
      const reason=reviewed.issuer!==o.name?'Company name changed.':Date.parse(ctx.now)>=Date.parse(reviewed.expiresAt)?'Review expired.':
        exclusion(ref)||(checkpoint(ref.id)!==reviewed.checkpoints?.[index]?'Decision changed. Review again.':'')
      if(reason)changed.push({...ref,reason})
      else ready.push(ref)
    }
    if(data.mode==='check')return {id:reviewed.id,approved:[],changed,pending:ready}
    if(!reviewed.eligible.length||data.confirmed!==true||!Array.isArray(data.items)||data.items.length!==reviewed.eligible.length||
      data.items.some((ref,i)=>ref?.id!==reviewed.eligible[i].id||ref.version!==reviewed.eligible[i].version))
      throw Error('Review the exact list of eligible drafts before approving.')
    for(const ref of ready)quoteCommand(o,'quote.approve',ref,ctx)
    const result={id:reviewed.id,approved:ready,changed,pending:[],at:ctx.now}
    ctx.event('decision.batch_result',ready.length+' drafts approved · '+changed.length+' changed · Nothing sent.',reviewed.id,'Owner',result)
    return result
  }else if(command==='decision.update'){
    const q=o.quotes.find(q=>q.id===data.id)
    if(!q||q.version!==data.version||q.approved)throw Error('Review the updated proposal first.')
    const old=o.decisions[q.id]
    const status=old?.version===q.version?old:{version:q.version}
    if(status.declined&&!['reopen','read','unread'].includes(data.action))throw Error('Reopen this declined draft first.')
    if(data.action==='snooze'){
      const now=Date.parse(ctx.now)
      const until=data.until===undefined?now+3600000:
        (typeof data.until==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(data.until)?Date.parse(data.until):NaN)
      if(!Number.isFinite(until)||until<=now||(data.until!==undefined&&new Date(until).toISOString()!==data.until)||
          (status.expiresAt&&until>=Date.parse(status.expiresAt)))throw Error('Choose a future time before the review expires.')
      status.until=new Date(until).toISOString()
      ctx.event('decision.snoozed',q.id+' v'+q.version+' snoozed until '+status.until+'. Work still waits.',q.id)
    }else if(data.action==='wake'){
      status.until=null
      ctx.event('decision.woke',q.id+' v'+q.version+' returned to Inbox.',q.id)
    }else if(['read','unread'].includes(data.action))status.read=data.action==='read'
    else if(data.action==='decline'){
      status.declined=true
      status.reason=text(data.reason,500)
      status.read=true
      status.until=null
      status.declinedAt=ctx.now
      ctx.event('decision.declined',q.id+' v'+q.version+' declined · '+status.reason,q.id)
    }else if(data.action==='reopen'&&status.declined){
      status.declined=false
      ctx.event('decision.reopened',q.id+' v'+q.version+' reopened. No approval granted.',q.id)
    }
    else throw Error('Unknown review action.')
    o.decisions[q.id]=status
  }else throw Error('This operation is unavailable.')
  return {id:o.id}
}

export class Service {
  constructor({root,key,changed=()=>{},worker,journal,native,computers,reader,model=hermes}){
    this.store=new WorkspaceStore(root,key)
    this.session=new Session(this.store)
    this.backups=new ScheduledBackups(this.store,changed)
    this.changed=()=>{
      this.runner?.cancelSites(this.session.locked?null:this.store.current)
      changed()
    }
    this.model=model
    this.native=native
    this.computers=computers
    computers?.attach(this)
    this.runner=new Runner(this.store,changed,{worker,journal,computers,reader})
    this.runner.tick()
  }
  snapshot(){
    if(this.session.locked)return {locked:true,org:null,orgs:[]}
    const state=hidePrivateData({...this.store.ui(),lockEnabled:this.session.enabled})
    // A website preview and its one-use approval live only in the current UI
    // session. Neither belongs in the workspace, a backup or a restored job.
    this.runner?.reviews.attach(state.org)
    return state
  }
  async call(command,data={},id=this.store.current){
    const db=this.store
    if(command==='state')return this.snapshot()
    if(command==='device.unlock'){
      await this.session.change(command,data);this.changed();return
    }
    const epoch=this.session.epoch
    const check=()=>{
      if(this.session.locked||epoch!==this.session.epoch)throw Error('Unlock RunOrgs and try again.')
      if(id!==db.current) throw Error('The active company changed. Reopen the record.')
      return db.load(id)
    }
    const org=check()
    if(command==='device.lock'){
      this.session.lock();this.changed();return
    }
    if(command==='device.enable'||command==='device.disable'){
      await this.session.change(command,data);this.changed();return
    }
    const setupId='setup:'+(id||'first')
    if(command==='setup.save'){
      const draft=data.draft
      if(draft!==null&&(!['start','connect'].includes(draft?.path)||typeof draft.name!=='string'||draft.name.length>100||
        typeof draft.description!=='string'||draft.description.length>4000))throw Error('Review the company description.')
      db.savePreference(setupId,draft===null?null:{path:draft.path,name:draft.name,description:draft.description})
      return
    }
    if(command==='org.create'){
      const result=db.insert(company(data));db.savePreference(setupId,null);this.changed();return result
    }
    if(command==='org.switch'){
      if(typeof data.id!=='string'||!data.id)throw Error('Choose a workspace.')
      db.select(data.id);this.changed();return {id:data.id}
    }
    if(command==='sample.open'){
      const current=db.ids().find(i=>db.load(i).sample)
      if(current)db.select(current)
      else db.insert(example())
      this.changed()
      return {id:db.current}
    }
    if(command==='sample.reset'&&org?.sample){
      db.update(id,o=>{const rev=o.rev;for(const k in o)delete o[k];Object.assign(o,example(id),{rev})})
      this.changed();return {id}
    }
    if(command.startsWith('computer.')||command.startsWith('linux.')){
      if(!this.computers)throw Error('Open the desktop app to use an employee computer.')
      const result=await this.computers.command(command,data,id)
      check()
      return result
    }
    if(command.startsWith('file.')){
      if(!org && command!=='file.restore')throw Error('Choose a company first.')
      if(!this.native)throw Error('Open the desktop app to choose a file.')
      const result=await this.native(command,data,{
        org,check,backup:check,scheduled:this.backups,
        restore:o=>{
          check()
          o.id=randomUUID()
          delete o.computers
          o.name=String(o.name).slice(0,80)+' · Restored'
          o.paused=true;o.routines??=[];o.settings={model:'',theme:'system',concurrency:o.settings?.concurrency??3,daily:o.settings?.daily??100}
          o.drafts??={};o.decisions={};o.nextQuote=Math.max(Number.isSafeInteger(o.nextQuote)?o.nextQuote:101,101)
          for(const j of o.jobs){delete j.journal}
          context(o).event('restore.done','Restored separately. Employees and schedules are paused.',o.id)
          return db.insert(o)
        },
        event:(type,message,objectId,details)=>{
          check()
          db.update(id,(_,ctx)=>ctx.event(type,message,objectId,'Owner',details))
        }
      })
      this.changed()
      return result
    }
    if(!org)throw Error('Choose a workspace first.')
    if(command==='model.employee'){
      const model=data.model===null?null:text(data.model,180)
      const eligible=o=>{
        const employee=o.employees.find(e=>e.id===data.employeeId)
        if(o.sample||!employee||employee.archived||employee.version!==data.version||
           o.settings.modelEpoch!==org.settings.modelEpoch||o.settings.model!==org.settings.model||
           o.settings.verifiedAt!==org.settings.verifiedAt)throw Error('Reopen the current employee and verify the company connection.')
        if(model&&(!o.settings.model||!o.settings.verifiedAt||employee.modelBlocked||!employee.access.draft))
          throw Error('Verify the company model and employee permissions first.')
        return employee
      }
      eligible(org)
      if(model){
        const {models}=await this.model.discover()
        eligible(check())
        if(!models?.includes(model))throw Error('Choose a compatible installed local model.')
        const verified=await this.model.probe({model})
        if(!verified.ok)throw Error(verified.message||'Model test failed. The previous selection remains active.')
        eligible(check())
      }
      const result=db.update(id,(o,ctx)=>{
        const employee=eligible(o)
        if(model){employee.localModel=model;employee.localVerifiedAt=ctx.now}
        else{delete employee.localModel;delete employee.localVerifiedAt}
        employee.version++
        for(const rule of o.routines||[]){
          if(rule.employeeId!==employee.id||rule.paused)continue
          rule.paused=true;rule.version++
          rule.receipt='Employee model changed. Review the schedule before resuming.'
          ctx.event('team.routine.paused',rule.receipt,rule.id)
        }
        ctx.event('model.employee',employee.name+' · Future attempts use '+(model||'the company default')+'.',employee.id)
        return {id:employee.id,version:employee.version,model}
      })
      this.changed()
      return result
    }
    if(command==='model.discover'||command==='model.probe'){
      if(org.sample)throw Error('Live models are disabled in the example.')
      if(command==='model.discover')return this.model.discover()
      const model=text(data.model,180)
      const verified=await this.model.probe({model})
      if(!verified.ok)throw Error(verified.message||'Could not verify the local model.')
      if(check().settings.modelEpoch!==org.settings.modelEpoch)throw Error('Model permissions changed during the connection check.')
      db.update(id,(o,ctx)=>{
        if(o.jobs.some(j=>['queued','running','stopping'].includes(j.status)))throw Error('Stop active work before changing the model.')
        o.settings.model=model;o.settings.verifiedAt=ctx.now
        ctx.event('model.connected','Local Hermes connection verified · '+model,o.id)
      })
      this.changed()
      return verified
    }
    if(command.startsWith('frappe.')){
      const result=await frappeCommand(org,command,data)
      check()
      return result
    }
    if(['settings.checkHost','settings.checkRestored'].includes(command))return preferencesCommand(org,command,data,{root:db.root,now:new Date().toISOString()})
    if(command==='job.interact')return this.runner.decide(id,data)
    if(command==='job.sync'){
      const receipt=await this.runner.sync(id,data.id)
      this.runner.pump()
      check()
      return receipt
    }
    if(command==='settings.signOut'&&!this.session.enabled)throw Error('Enable app lock before signing out.')
    const action=routes.get(command.split('.')[0])||local
    check()
    const result=db.update(id,(o,ctx)=>{ctx.root=db.root;ctx.createJob=payload=>enqueue(o,payload,ctx);return action(o,command,data,ctx)})
    if(command==='settings.signOut')this.session.lock()
    this.changed()
    if(/^(?:job|org|team|business|quote|limits|files|import|settings|modules)\./.test(command)&&!['business.stash','business.discard'].includes(command))this.runner.pump()
    return result
  }
  close(){
    this.backups.close()
    this.computers?.close()
    this.runner.close()
    this.model.stopManagedOllama?.()
    this.store.close()
  }
}
