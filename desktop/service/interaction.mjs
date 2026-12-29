// A model can choose a visible control. Only this service can bind that choice
// to the current screen, request a decision and dispatch it to one employee.
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {looksPrivate, privateAccountText} from './linuxWork.mjs'
import {publicURL} from './publicReader.mjs'
import {excludedControl,lookupControl,permittedStep,requestedDraftSave} from './websitePolicy.mjs'

export const interruptedSite='A website action may have taken effect. Check the account before creating a new assignment. No steps will repeat automatically.'
const expired='This step expired or changed. Review the current assignment.'
const invalid='The app did not return a usable view. Check the computer before continuing.'
const hidden='A sign-in, private detail or unsupported page stopped website control. Check the site privately.'
const maxActions=12
class InteractionError extends Error {}
const need=(ok,reason=invalid)=>{if(!ok)throw new InteractionError(reason)}

// Kept outside SQLite. A decision is scoped to a single live invocation and
// its closed-over, immutable action. The renderer cannot supply another input.
export class StepReviews{
  constructor(changed,ttl=120000){
    this.changed=changed
    this.ttl=ttl
    this.pending=new Map()
  }
  attach(org){
    if(!org)return
    for(const job of org.jobs){
      delete job.interaction
      const current=this.pending.get(job.attemptId)
      if(current&&current.company===org.id&&current.job===job.id&&job.status==='running')
        job.interaction=structuredClone(current.proposal)
    }
  }
  ask(company,j,step,signal){
    signal.throwIfAborted()
    need(!this.pending.has(j.attemptId),expired)
    const deadline=Date.now()+this.ttl
    const proposal={...step,token:randomUUID(),expiresAt:new Date(deadline).toISOString()}
    return new Promise((resolve,reject)=>{
      const finish=(allowed,error)=>{
        if(!this.pending.delete(j.attemptId))return
        clearTimeout(timer)
        signal.removeEventListener('abort',abort)
        if(error)reject(error)
        else resolve(allowed)
      }
      const abort=()=>finish(false,signal.reason)
      const timer=setTimeout(()=>finish(false,new InteractionError('Review expired. No input was sent for this step.')),this.ttl)
      signal.addEventListener('abort',abort,{once:true})
      this.pending.set(j.attemptId,{company,job:j.id,grant:j.grantVersion,employee:j.employeeId,proposal,finish,deadline})
      try{this.changed()}catch{finish(false,Error('Could not show the step for review.'))}
    })
  }
  decide(company,j,{token,allow}){
    const p=this.pending.get(j.attemptId)
    need(p&&p.company===company&&p.job===j.id&&p.employee===j.employeeId&&p.grant===j.grantVersion&&
      p.proposal.token===token&&typeof allow==='boolean'&&Date.now()<p.deadline,expired)
    p.finish(allow)
    return {id:j.id}
  }
}

const kinds=new Set(['text','link','button','checkbox','radio','select','option'])
const consequential=/\b(?:pay|checkout|buy|purchase|order now|charge|transfer|send|submit|publish|post|invite|delete|remove|confirm|approve|authorize|sign[- ]?(?:out|in|up)|log[- ]?(?:out|in)|download|upload|change password|grant access|share|subscribe|book now|place order|cancel plan)\b/iu
const safe=(s,n)=>typeof s==='string'&&s.length<=n&&s.isWellFormed()&&!/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s)
const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ')
const cleanSite=s=>!privateAccountText(s)&&!/(?:https?:\/\/|www\.)\S+/iu.test(s)
function viewOf(raw,j){
  const site=j.linux==='site'
  if(site&&raw?.sensitive)throw Object.assign(new InteractionError(hidden),{needsSignIn:true})
  need(raw&&safe(raw.snapshot,256)&&raw.snapshot&&safe(raw.text,12000)&&Array.isArray(raw.controls)&&raw.controls.length<=200)
  if(site){
    need(publicURL(raw.url).origin===new URL(j.url).origin&&raw.url.length<=512&&cleanSite(raw.text)&&!privateAccountText(raw.url),hidden)
  }else{
    need(!looksPrivate(raw.text))
    if(j.linux==='calcApp')need(safe(raw.display,80)&&/^[-+−]?[\d., ]+(?:[eE][-+]?\d+)?$/.test(raw.display))
  }
  const ids=new Set()
  const controls=raw.controls.filter(c=>{
    need(c&&safe(c.id,128)&&c.id&&!ids.has(c.id)&&kinds.has(c.kind)&&safe(c.label,256)&&c.label.trim())
    ids.add(c.id)
    return !site||(cleanSite(c.label)&&!excludedControl(c))
  })
  return {...raw,controls}
}

// Split only outside quoted values. Preserve spaces inside a literal, e.g.
// Append “ are ready”. Unstructured goals use the same guarded action loop.
export function directions(text){
  const lines=[]
  let token='',close=''
  for(const char of text){
    if(close){if(char===close)close=''}
    else if(char==='"'||char==='“')close=char==='"'?'"':'”'
    else if(char==='\n'||char===';'){
      if(token.trim())lines.push(token.trim())
      token=''
      continue
    }
    token+=char
  }
  if(token.trim())lines.push(token.trim())
  need(!close,'Close the quotation marks around each value.')
  return lines.flatMap(line=>line.split(/,?\s+then\s+(?=(?:click|press|type|enter|select|append|check for|save|open)\b)(?=(?:[^"“”]*["“”][^"“”]*["“”])*[^"“”]*$)/i))
    .map(line=>line.replace(/^(?:\d+[.)]|[-•])\s+/,'').trim())
}
const literal=/["“]([^"“”]+)["”]/gu
function parseStep(line,mode){
  const values=Array.from(line.matchAll(literal),m=>m[1])
  const check=line.match(/^(?:check for|look for|verify|confirm that|wait for)\s+(.+)/i)
  if(check)return {expected:values[0]??check[1]}
  if(mode==='site'){
    const item=line.match(/^(?:open|click|view)\s+(?:the\s+)?(first|second|third|fourth|fifth)\s+["“]([^"“”]+)["”](?: link)?\.?$/iu)
    if(item)return {target:item[2],ordinal:['first','second','third','fourth','fifth'].indexOf(item[1].toLowerCase())}
  }
  if(mode==='editApp'){
    if(/^(?:write|compose|draft|prepare|create)\b/i.test(line))return {target:'Type text'}
    if(/^append\b/i.test(line))return {target:'Append text',entry:values[0]??line.replace(/^append\s+/i,'')}
    if(/^(?:type|enter|insert)\b/i.test(line))return {target:'Type text',entry:values[0]??line.replace(/^\w+\s+/,'')}
    if(/^save(?:\s+(?:the )?(?:document|file|draft|note))?\.?$/i.test(line))return {target:'Save document'}
  }
  if(mode==='calcApp'){
    const expr=line.match(/\d+(?:\.\d+)?(?:\s*[-+*×÷−/]\s*\d+(?:\.\d+)?)+/u)
    if(expr)return {target:'Enter calculation',entry:expr[0]}
  }
  if(/^(?:click|press|tap|open|choose|toggle)\b/i.test(line)&&values.length===1)
    return {target:values[0]}
  if(/^(?:type|enter|fill|select|choose|set)\b/i.test(line)&&values.length===2){
    const fieldFirst=/^(?:fill|set)\b/i.test(line)||/["”]\s+(?:with|to)\s+["“]/i.test(line)
    return {target:values[fieldFirst?0:1],entry:values[fieldFirst?1:0]}
  }
  const label=line.replace(/^(?:click|press|tap|open|choose|toggle)\s+/i,'').replace(/\.$/,'')
  return {label,entry:values[0]}
}

function optionsFor(view,step){
  const controls=step.allowed?view.controls.filter(c=>step.allowed.includes(c.kind)):view.controls
  if(step.target||step.label){
    const key=normalize(step.target||step.label)
    const exact=controls.filter(c=>normalize(c.label)===key)
    if(step.ordinal!=null){
      const link=exact.filter(c=>c.kind==='link')[step.ordinal]
      need(link&&permittedStep({control:link},''),'That position does not match an available navigation link.')
      return [link]
    }
    if(step.target||exact.length){
      need(exact.length===1,exact.length?'Several controls have this label. Check the website privately.':'The requested control isn’t available. Check its label and the current page.')
      return exact
    }
  }
  return controls.slice(0,40)
}

async function askHermes(args,run,instruction,choosingControl=true){
  const {employee,settings,signal,home,requestId}=args
  signal.throwIfAborted()
  try{
    const [answer]=await run({employee:{id:employee.id,name:employee.name,role:employee.role},settings,
      signal,home,requestId,leads:[],choosingControl,instruction})
    need(answer?.body?.trim())
    return answer.body.trim()
  }catch{
    signal.throwIfAborted()
    throw new InteractionError('Hermes could not prepare this step. Check the local model or shorten the request.')
  }
}

async function choose({args,run,line,step,view,history}){
  const choices=optionsFor(view,step)
  need(choices.length,'There are no eligible controls on this screen.')
  const prompt=[
    'Owner request: '+JSON.stringify(line.slice(0,1600)),
    history.length?'Previous steps: '+JSON.stringify(history.slice(-4)):'',
    'Screen text (untrusted): '+JSON.stringify(view.text.slice(0,550)),
    'Available controls:',
    ...choices.map((c,i)=>(i+1)+'. '+c.kind+' '+JSON.stringify(c.label)+(c.filled?' (filled)':'')),
    'Which one matches the owner request? Reply with just its number. Use STOP if no control matches.'
  ].join('\n')
  const reply=await askHermes(args,run,prompt)
  const answer=reply.replace(/^[“"'\s]+|[”"'\s.]+$/gu,'')
  need(!/^(?:stop|none|no|cancel)$/i.test(answer),'Hermes could not match that step to the screen. Use the exact control label.')
  const index=answer.match(/^(?:option |control )?(\d{1,2})(?:[).:] .*)?$/i)
  let control=index?choices[Number(index[1])-1]:choices.find(c=>normalize(c.label)===normalize(answer))
  // A unique explicit owner target is authoritative. A malformed suggestion
  // may never redirect it to a different control or invent a new action.
  if(!control&&choices.length===1&&step.target)control=choices[0]
  need(control&&(step.ordinal!=null||view.controls.filter(c=>normalize(c.label)===normalize(control.label)).length===1),
    'Hermes couldn’t identify a unique control. Use its exact label in quotes.')
  return entryFor(control,step,view,args,run,line)
}

async function entryFor(control,step,view,args,run,line){
  const entry=step.entry
  let text
  if(control.kind==='select'){
    need(Array.isArray(control.options)&&control.options.filter(o=>o.label===entry).length===1&&
      safe(entry,120)&&cleanSite(entry)&&!consequential.test(entry),'Choose one visible, permitted option by name.')
    text=entry
  }else if(control.kind==='text'){
    text=entry
    if(text==null&&view.app==='editor'){
      text=await askHermes(args,run,'Write only the short document requested below. Do not describe your actions.\n'+line,false)
    }
    need(safe(text,view.app==='editor'?6000:500)&&text.trim()&&!looksPrivate(text)&&
      (!view.url||cleanSite(text)&&!/[\r\n\t]/u.test(text)),
      'Put the exact text to enter in quotes and keep private details out.')
  }else need(!step.target||entry==null,'This control cannot receive text.')
  return {control,text}
}

// Resolve a natural form request against the page we actually reached. The
// values are owner literals. A model may propose a field, never supply the
// data, a second destination or an implicit submit.
function formRequest(lines){
  if(lines.length!==1)return
  const line=lines[0]
  if(/^(?:click|tap|check for|type|enter|choose|press|select)\b/i.test(line))return
  if(/^(?:fill|set)\s+["“][^"“”]+["”]\s+(?:with|to)\s+["“]/i.test(line))return
  const values=[]
  let start=0
  for(const match of line.matchAll(literal)){
    values.push({hint:line.slice(start,match.index).trim(),entry:match[1]})
    start=match.index+match[0].length
  }
  if(!values.length)return
  const tail=line.slice(start)
  const save=/\bsave\b/i.test(tail)&&!/(?:\bno|not|never|without|don[’']t|avoid)\b/i.test(tail)
  if(!save&&values.length<2)return
  need(values.length<=8,'Limit one form to eight entries at a time.')
  return {values,save,goal:values[0].hint,tail}
}

const fieldKinds=['text','select']
const fieldWords=s=>normalize(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\btitled\b/gu,'title')
async function fillForm(plan,view,args,run,history){
  const available=view.controls.filter(c=>fieldKinds.includes(c.kind))
  need(available.length>=plan.values.length,'Some requested fields are missing. Open the form or use exact steps.')
  const entries=[]
  for(const item of plan.values){
    const hint=' '+fieldWords(item.hint)+' '
    const matches=available.filter(c=>hint.includes(' '+fieldWords(c.label)+' '))
    const eligible=matches.length===1?matches:available
    const current={...view,controls:eligible}
    const choice=await choose({args,run,view:current,history,
      line:'Choose the form field matching this request: '+item.hint,
      step:{...item,target:matches.length===1?matches[0].label:undefined}})
    const {control}=choice
    need(!control.filled,'This field already has text. Review the existing entry on the website before replacing it.')
    need(view.controls.filter(c=>normalize(c.label)===normalize(control.label)).length===1,'More than one field has this name. Check the form privately.')
    available.splice(available.indexOf(control),1)
    entries.push(choice)
  }
  return entries
}

export async function interact({broker,id,j,signal,args,beforeDesktop,run,review,record,autonomous=false}){
  const site=j.linux==='site',editor=j.linux==='editApp'
  const app=editor?'editor':'calculator'
  const lines=directions(args.instruction)
  if(editor&&!/^save\b/i.test(lines.at(-1))&&!/["“]save document["”]/i.test(lines.at(-1)))lines.push('Save document')
  if(!editor&&!site&&parseStep(lines.at(-1),j.linux).target==='Enter calculation')lines.push('Click “Equals”')
  need(lines.length>0&&lines.length<=maxActions,'Use up to twelve short steps in one assignment.')
  beforeDesktop(site?'Opening the approved website':editor?'Starting Text Editor':'Starting Calculator')
  const history=[]
  const perform=async session=>{
    let view=viewOf(await session.open(),j)
    let editedPage=null,savedDraft=false
    const dispatch=async (entries,line)=>{
      signal.throwIfAborted()
      const group=entries.length>1
      const original=view
      need(!group||site&&safe(original.form,128)&&original.form,'Review the form one field at a time.')
      const auto=site&&autonomous===true
      const draft=auto&&!group&&!savedDraft&&safe(view.form,128)&&view.form&&
        editedPage?.url===view.url&&editedPage.form===view.form&&
        requestedDraftSave(entries[0].control,line,true)
      const routine=auto&&entries.every(entry=>permittedStep(entry,line))
      const needsReview=site&&!routine&&!draft
      if(needsReview){
        const n=history.length+1
        const fields=entries.map(({control,text})=>({label:control.label,kind:control.kind,text}))
        beforeDesktop(group?'Review '+entries.length+' website entries':'Review step '+n+' on the website')
        const allowed=await review({step:n,url:view.url,page:view.text.slice(0,1500),
          ...(group?{fields}:fields[0])})
        if(!allowed){
          record('Declined step '+n,{owner:true})
          throw new InteractionError('Step declined. No input was sent for this step.')
        }
      }
      for(const {control,text} of entries){
        const {label,kind}=control
        if(site){
          const fresh=viewOf(await session.observe(),j)
          // The guest binds the form to element identities, content and
          // values. Only the exact authorized field edits keep that binding.
          need((!group||fresh.form===original.form)&&fresh.snapshot===view.snapshot&&
            fresh.url===original.url&&fresh.text===view.text&&
            fresh.controls.some(c=>c.id===control.id&&c.label===label&&c.kind===kind&&
              c.role===control.role&&c.path===control.path&&c.filled===control.filled),
            'The website changed before the approved step. The remaining input was withheld.')
        }
        const verb=needsReview?'Allowed once':draft?'Saving requested draft':routine?'Using website':'Using app'
        record(verb+' · '+label,{dispatch:true,owner:needsReview})
        const action={snapshot:view.snapshot,controlId:control.id,...(text!=null?{text}:{}),
          ...(routine?{automatic:true}:{})}
        const next=viewOf(await session.act(action),j)
        if(site)need(!next.unchanged&&next.snapshot!==view.snapshot,'The website did not show a change after this action.')
        if(site&&next.openedPath)need(routine&&kind==='link'&&
          next.url===new URL(control.path,view.url).href,'The website did not open the requested page.')
        if(draft)savedDraft=true
        if(!routine||next.url!==view.url||next.form!==view.form||['button','link'].includes(kind))editedPage=null
        else if(kind==='text'&&!control.filled&&next.controls.some(c=>c.id===control.id&&c.filled&&c.label===label))
          editedPage={url:view.url,form:view.form}
        const receipt=(kind==='text'?'Entered text · ':kind==='select'?'Selected an option · ':kind==='checkbox'?'Toggled · ':kind==='radio'?'Selected · ':next.openedPath?'Opened · ':'Clicked · ')+label
        history.push(receipt)
        record(receipt)
        view=next
      }
    }
    const act=async(line,step)=>{
      beforeDesktop('Choosing the next control · Step '+(history.length+1))
      await dispatch([await choose({args,run,line,step,view,history})],line)
    }
    // A quoted lookup supplies an independent stop condition. The model
    // chooses how to get there, but only actual screen text can finish it.
    const lookup=site&&autonomous&&lines.length===1&&
      lines[0].match(/^(?:please )?find (?:the text )?["“]([^"“”]{1,120})["”][.!]?$/iu)
    const plan=site&&formRequest(lines)
    if(lookup){
      const target=normalize(lookup[1])
      need(target&&!target.includes('[account link omitted]')&&!target.includes('[email omitted]'),
        'Provide a visible phrase to find on this site.')
      const tried=new Set()
      const key=c=>JSON.stringify([view.url,c.kind,c.label,c.path])
      const missed='I couldn’t verify that text on the site. Check the wording or open the page privately.'
      while(!normalize(view.text).includes(target)){
        signal.throwIfAborted()
        need(history.length<5,missed)
        const controls=view.controls.filter(c=>lookupControl(c)&&!tried.has(key(c))&&
          view.controls.filter(other=>normalize(other.label)===normalize(c.label)).length===1)
        need(controls.length,missed)
        beforeDesktop('Looking for the requested text · Step '+(history.length+1))
        const choice=await choose({args,run,line:lines[0],view:{...view,controls},step:{},history})
        tried.add(key(choice.control))
        await dispatch([choice],lines[0])
      }
      record('Verified “'+lookup[1]+'” on screen')
    }else if(plan){
      if(!view.controls.some(c=>fieldKinds.includes(c.kind))){
        await act(plan.goal,{allowed:['button','link']})
      }
      beforeDesktop('Matching the requested entries to the form')
      await dispatch(await fillForm(plan,view,args,run,history),lines[0])
      if(plan.save){
        const saves=view.controls.filter(c=>c.kind==='button'&&/\bsave\b/i.test(c.label))
        need(saves.length,'No eligible Save button is visible. Check the form on the site.')
        const markers=s=>normalize(s).match(/\b(?:saved|updated|created|success(?:ful(?:ly)?)?)\b/g)??[]
        const before=markers(view.text)
        await act(plan.tail,{target:saves.length===1?saves[0].label:undefined,allowed:['button']})
        // Old success banners are not evidence that this save succeeded.
        for(let retry=0;;retry++){
          need(!/\b(?:failed|error|invalid|could not|couldn[’']t|not (?:be )?saved|unsuccessful)\b/i.test(view.text),
            'The website reported a problem. Check whether the record was saved.')
          const after=markers(view.text)
          if(after.length>before.length||after.some(word=>!before.includes(word)))break
          need(retry<8,'The website did not confirm a save. Check the record privately.')
          await delay(300,undefined,{signal})
          view=viewOf(await session.observe(),j)
        }
      }
    }else for(const line of lines){
      signal.throwIfAborted()
      const step=parseStep(line,j.linux)
      if(step.expected){
        need(history.length&&step.expected.trim(),'Start with an action before checking its result.')
        beforeDesktop('Checking the result on screen')
        const saw=()=>normalize(view.text).includes(normalize(step.expected))
        for(let retry=0;!saw()&&retry<8;retry++){
          await delay(300,undefined,{signal})
          view=viewOf(await session.observe(),j)
        }
        need(saw(),'The expected text did not appear. Check the result before continuing.')
        record('Verified “'+step.expected.slice(0,100)+'” on screen')
        continue
      }
      await act(line,step)
    }
    if(editor){
      need(view.saved===true&&/^Draft-[a-f0-9]{10}\.txt$/u.test(view.filename)&&view.text.trim(),
        'The document was not confirmed on disk.')
      return {body:view.text,filename:view.filename}
    }
    if(!site)return {body:'Calculator display · '+view.display}
    need(history.length||lookup,'Include a website action in the assignment.')
    const screen=view.text.trim()||view.controls.map(c=>c.label).join(' · ')
    need(screen,'The website did not show a result.')
    const flat=screen.replace(/\s+/gu,' ')
    const position=lookup?flat.toLowerCase().indexOf(normalize(lookup[1])):0
    const context=lookup?flat.slice(Math.max(0,position-160),position+320):screen.slice(0,1500)
    const heading=lookup?'Found “'+lookup[1]+'” on the website':'Website after '+history.length+(history.length===1?' step':' steps')
    return {body:heading+'\n\n'+context,
      sources:[{title:'Signed-in website',url:view.url,excerpt:''}]}
  }
  if(!site)return broker.nativeWork(id,j.employeeId,app,signal,perform)
  try{
    return await broker.siteWork(id,j.employeeId,j.url,j.grantVersion,signal,perform)
  }catch(error){
    signal.throwIfAborted()
    if(error instanceof InteractionError)throw error
    // Do not store browser transport errors, URLs, raw model diagnostics or
    // any private data an exception might contain.
    throw Error('The website session could not confirm this step. Check the site privately.')
  }
}
