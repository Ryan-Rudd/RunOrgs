'use strict'
const $=id=>document.getElementById(id)
const desk=window.desktop
let current,version,chosen,dirty=false,captured=true
function show(id){
  $('edit').hidden=id!=='edit'
  $('doc').hidden=id==='edit'
  chosen=id
  document.querySelector('main').scrollTop=0
  for(const b of document.querySelectorAll('nav button')) {
    if(b.dataset.id===id)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  }
  if(id==='edit')return
  const entry=current.documents.find(d=>d.id===id)
  const page=id==='page'?current.page:null
  const work=id==='job'?current.current:null
  $('browser').hidden=!current.private||!page
  if(page&&current.private){
    $('options').replaceChildren(...page.links.map((link,i)=>new Option(link.text,String(i))))
    $('links').hidden=page.links.length===0
    $('options').onchange()
    $('find').value='';$('matches').textContent=''
  }
  $('kind').textContent=entry?.kind|| (page?'Public reader':work?'Assignment':'Documents')
  $('title').textContent=entry?.name||page?.title||work?.title||'No documents yet'
  $('source').textContent=entry?new Date(entry.at).toLocaleString():page?.url||current.role
  $('body').textContent=entry?.text||page?.text||work?.status||'Completed work and files shared with this employee will appear here.'
}
function render(next){
  current=next;version=next.version
  $('badge').textContent=next.name.slice(0,1).toUpperCase()
  $('name').textContent=next.name
  $('role').textContent=next.role
  $('state').textContent=next.private?'You have control':next.current?.status||'Ready'
  $('return').hidden=$('controls').hidden=!next.private
  $('nav').replaceChildren()
  const group=title=>{const h=document.createElement('h2');h.textContent=title;$('nav').append(h)}
  const item=(id,label)=>{
    const b=document.createElement('button')
    b.textContent=b.title=label;b.dataset.id=id;b.onclick=()=>show(id)
    $('nav').append(b)
  }
  if(next.private){
    $('note').value=next.note
    $('restore').disabled=!next.snapshot
    $('restore').title=next.snapshot?new Date(next.snapshot).toLocaleString():'Save a snapshot first'
    group('Owner only');item('edit','Private scratchpad')
  }
  if(next.current){group('In progress');item('job',next.current.title)}
  if(next.page){group('Public reader');item('page',next.page.title)}
  for(const kind of ['Work','Shared']){
    const docs=next.documents.filter(d=>d.kind===kind)
    if(docs.length)group(kind==='Work'?'Finished work':'Shared with me')
    for(const d of docs)item(d.id,d.name)
  }
  show(next.private?'edit':next.page?'page':next.current?'job':next.documents[0]?.id)
}
desk.listen(render)
function keyboard(on){
  captured=on
  $('note').readOnly=$('filename').readOnly=$('find').readOnly=!on
  $('keys').textContent=on?'Release keyboard':'Send keys to computer'
  if(!on)document.activeElement?.blur()
  else $(chosen==='edit'?'note':'find').focus()
}
desk.release(()=>keyboard(false))
$('keys').onclick=()=>keyboard(!captured)
window.addEventListener('blur',()=>{if(current?.private)keyboard(false)})
for(const kind of ['copy','paste','cut','drop','dragstart','contextmenu'])document.addEventListener(kind,e=>e.preventDefault())
let lastTouch=0
document.addEventListener('pointerdown',()=>{
  if(current?.private&&Date.now()-lastTouch>2000){lastTouch=Date.now();desk.action('touch')}
})
$('note').oninput=()=>{dirty=true;$('saved').textContent='Unsaved · Save before leaving.'}
let pending=false
async function save(action,message){
  if(pending)return
  if(dirty&&action!=='note'){$('saved').textContent='Save the latest changes first.';return}
  pending=true
  try{
    const data={version}
    if(action==='note')data.text=$('note').value
    if(action==='publishNote')data.name=$('filename').value
    const result=await desk.action(action,data)
    if(result.error)throw Error(result.error)
    version=result.version
    if(action==='recover')$('note').value=result.note
    dirty=$('note').value!==result.note
    $('restore').disabled=!result.snapshot
    $('restore').title=result.snapshot?new Date(result.snapshot).toLocaleString():'Save a snapshot first'
    $('saved').textContent=dirty?'Unsaved changes':message
    $('sharing').hidden=true
  }catch(e){$('saved').textContent=e.message}finally{pending=false}
}
$('save').onclick=()=>save('note','Saved privately on this computer.')
$('snap').onclick=()=>save('snapshot','Snapshot saved. It replaces the previous snapshot.')
$('restore').onclick=()=>save('recover','Snapshot restored. Swap again to undo.')
$('share').onclick=()=>{$('sharing').hidden=false}
$('cancel').onclick=()=>{$('sharing').hidden=true}
$('publish').onclick=()=>save('publishNote','Shared a new file. Revoke access from Files.')
$('return').onclick=()=>{
  if(pending)return
  $('reason').textContent=current.interrupted?'The interrupted assignment will restart from its saved inputs. This uses another attempt.':'Queued assignments can start when you continue.'
  $('confirm').showModal()
}
$('leave').onclick=()=>desk.action('leave')
$('keep').onclick=()=>$('confirm').close()
for(const mode of ['pause','resume'])$(mode).onclick=async()=>{
  const result=await desk.action('return',{mode,version})
  if(result?.error)$('reason').textContent=result.error
}
$('options').onchange=()=>{
  $('href').textContent=current?.page?.links?.[$('options').selectedIndex]?.url||''
}
async function browse(action){
  if(pending)return
  pending=true
  $('load').textContent='Opening page…'
  try{
    const result=await desk.action(action,{revision:current.revision,index:$('options').selectedIndex})
    if(result.error)throw Error(result.error)
    current.page=result.page;current.revision=result.revision
    $('back').hidden=!result.back
    $('links').open=false
    $('load').textContent=''
    const tab=$('nav').querySelector('[data-id="page"]')
    tab.textContent=tab.title=result.page.title
    show('page')
  }catch(e){$('load').textContent=e.message}
  finally{pending=false}
}
$('follow').onclick=()=>browse('follow')
$('back').onclick=()=>browse('back')
let offset=0
$('find').oninput=()=>{offset=0;$('matches').textContent=''}
$('find').onkeydown=e=>{if(e.key==='Enter')$('next').click()}
$('next').onclick=()=>{
  const query=$('find').value.trim()
  if(!query)return
  const text=current.page.text
  const search=new RegExp(query.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&'),'iu')
  const index=search.exec(text.slice(offset))
  const start=index?offset+index.index:text.search(search)
  if(start===-1){$('matches').textContent='No match';return}
  offset=start+query.length
  const mark=document.createElement('mark')
  mark.textContent=text.slice(start,offset)
  $('body').replaceChildren(text.slice(0,start),mark,text.slice(offset))
  mark.scrollIntoView({block:'center'})
  $('matches').textContent='Match found'
}
