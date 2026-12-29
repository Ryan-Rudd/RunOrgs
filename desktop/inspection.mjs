import {BrowserWindow,Menu} from 'electron'
import {fileURLToPath} from 'node:url'
import {formatUSD,pricing,proposalTotals} from './service/quote.mjs'

const page=new URL('./inspection/index.html',import.meta.url)
const preload=fileURLToPath(new URL('./inspection/preload.cjs',import.meta.url))
const types={company:'Company overview',task:'Assignment',quote:'Proposal'}
const status={queued:'Queued',running:'Running',stopping:'Stopping',stopped:'Stopped',completed:'Completed',failed:'Needs attention',interrupted:'Interrupted'}
const stateOf=job=>Object.hasOwn(status,job.status)?status[job.status]:'Check Work'
const title=(value,otherwise)=>typeof value==='string' && /^[\p{L}\p{M}\p{N} .,’'&()-]{1,100}$/u.test(value) &&
  !/password|secret|token|credential|api key|passphrase/i.test(value) ? value : otherwise
const number=q=>/^Q-\d+$/.test(q.id)?q.id:'Proposal'
const quoteLabel=q=>number(q)+' · '+title(q.company,'Customer')
const draftStatus=q=>q.accepted?'Acceptance recorded':q.approved?'Draft approved':'Draft'
const active=job=>['running','stopping'].includes(job.status)

// Project a small status sheet. Never pass through whole records, instructions,
// drafts, free-form output, attachments, notes, contacts or connection settings.
function sheet(org,view,id) {
  const rows=[]
  const company=title(org.name,'Current company')
  const data={company,heading:types[view],theme:org.settings.theme==='dark'?'dark':org.settings.theme==='light'?'light':'system',
    sample:!!org.sample,rows}
  if(view==='quote'){
    const q=org.quotes.find(q=>q.id===id&&!q.archived)
    if(!q)return
    const {passes,margin}=pricing(q)
    const {tax,total}=proposalTotals(q)
    data.heading=quoteLabel(q)
    rows.push(['Saved version','v'+q.version],['Review',draftStatus(q)],['Cost',formatUSD(q.cost)],
      ['Before tax',formatUSD(q.price)],['Tax',formatUSD(tax)],['Total',formatUSD(total)],
      ['Margin',margin===null?'Unknown':(margin/100).toFixed(2)+'%'],
      ['Required',(q.strict?'Above ':'At least ')+(q.minimum/100)+'%'],['Price check',passes?'Within policy':'Needs review'])
  }else if(view==='task'){
    const job=org.jobs.find(j=>j.id===id&&!j.archived)
    if(!job)return
    const employee=org.employees.find(e=>e.id===job.employeeId)
    const quotes=org.quotes.filter(q=>job.quoteIds?.includes(q.id)&&!q.archived)
    rows.push(['Work reference',/^[a-zA-Z0-9-]{1,48}$/.test(id)?id:'Assignment'],
      ['Employee',title(employee?.name,'Check Team')],['Status',stateOf(job)],['Proposals',quotes.length])
    for(const q of quotes)rows.push([quoteLabel(q),formatUSD(proposalTotals(q).total)+' · '+draftStatus(q)])
  }else if(view==='company'){
    const jobs=org.jobs.filter(j=>!j.archived)
    const quotes=org.quotes.filter(q=>!q.archived)
    rows.push(['New work',org.sample?'Practice only':org.paused?'Paused':!org.settings.model?'Model required':'Enabled'],
      ['Working or stopping',jobs.filter(active).length],['Queued',jobs.filter(j=>j.status==='queued').length],
      ['Failed or interrupted',jobs.filter(j=>['failed','interrupted'].includes(j.status)).length],
      ['Saved proposals',quotes.length],['Approved drafts',quotes.filter(q=>q.approved).length],
      ['Prices to review',quotes.filter(q=>!pricing(q).passes).length])
  }else return
  return data
}

// One inspection of each kind can coexist. Reopening one kind replaces its
// prior sheet. The owner window remains the only inbound IPC authority.
export class Inspections {
  constructor(owner,snapshot){
    this.owner=owner
    this.snapshot=snapshot
    this.views=new Map()
    owner.once('closed',()=>this.close())
  }
  close(){
    for(const {win} of this.views.values())if(!win.isDestroyed())win.destroy()
    this.views.clear()
  }
  focus(view){
    this.update(this.snapshot())
    const win=this.views.get(view)?.win
    if(!win || win.isDestroyed())return
    if(win.isMinimized())win.restore()
    win.show()
    win.focus()
  }
  update({org,locked}){
    if(locked||!org||this.owner.isDestroyed()){this.close();return}
    for(const [view,item] of this.views){
      try {
        const content=org.id===item.company && sheet(org,view,item.id)
        if(!content){item.win.destroy();continue}
        if(item.ready && item.rev!==org.rev){
          if(item.win.webContents.mainFrame.url!==page.href){item.win.destroy();continue}
          item.win.webContents.send('inspection:sheet',content)
          item.rev=org.rev
        }
      }catch{if(!item.win.isDestroyed())item.win.destroy()}
    }
  }
  async open({view='company',id}={},company){
    const {org,locked}=this.snapshot()
    if(!org||locked||this.owner.isDestroyed()||(company!==undefined && company!==org.id))throw Error('Open an unlocked company first.')
    if(!sheet(org,view,id))throw Error('The requested record is unavailable. Reopen it in the main window.')
    const previous=this.views.get(view)
    if(previous?.company===org.id && previous.id===id && previous.ready){this.focus(view);return}
    previous?.win.destroy()
    const win=new BrowserWindow({width:580,height:690,minWidth:320,minHeight:360,show:false,
      title:'RunOrgs · Read only',backgroundColor:'#F7F7F4',autoHideMenuBar:true,
      webPreferences:{partition:'runorgs-inspection',preload,contextIsolation:true,sandbox:true,
        nodeIntegration:false,devTools:false,webviewTag:false,spellcheck:false}})
    const wc=win.webContents
    wc.setWindowOpenHandler(()=>({action:'deny'}))
    wc.session.setPermissionRequestHandler((_wc,_perm,callback)=>callback(false))
    wc.session.setPermissionCheckHandler(()=>false)
    wc.on('will-navigate',event=>event.preventDefault())
    wc.on('will-attach-webview',event=>event.preventDefault())
    wc.on('render-process-gone',()=>{if(!win.isDestroyed())win.destroy()})
    wc.on('before-input-event',(event,input)=>{
      if(input.type==='keyDown' && input.key==='Escape'){event.preventDefault();win.close()}
    })
    const item={win,id,company:org.id,ready:false,rev:null}
    this.views.set(view,item)
    const menu=Menu.getApplicationMenu()?.getMenuItemById('inspect-'+view)
    win.once('closed',()=>{
      if(this.views.get(view)!==item)return
      this.views.delete(view)
      if(menu)menu.enabled=false
    })
    try{
      await win.loadURL(page.href)
      item.ready=true
      this.focus(view)
      if(win.isDestroyed())throw Error()
      if(menu)menu.enabled=true
    }catch{
      if(!win.isDestroyed())win.destroy()
      throw Error('The review window closed. Check the current company and try again.')
    }
  }
}
