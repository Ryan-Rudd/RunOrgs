import { localReport } from './modules.mjs'
import { formatUSD } from './quote.mjs'

// Exact read-only questions are answered from current records on this device.
// Never turn a question about authorization into a request for an external effect.
export function localAnswer(org,text,now=new Date()){
  const q=text.toLowerCase().trim().replace(/[?.!]+$/g,'').replace(/\s+/g,' ')
  if (/^(?:did (?:anyone|we) send anything|did anything go out|was anything sent|what (?:has been|was) sent)$/.test(q))
    return {answer:'RunOrgs has attempted no customer deliveries. Messages sent outside this app are unknown.',action:'View activity',view:'activity'}
  if (/^how many (?:active )?leads (?:do (?:we|i) have|are there)$/.test(q)){
    const n=org.leads.filter(l=>!l.archived).length
    return {answer:n+' active '+(n===1?'lead':'leads')+' in '+org.name+'.',action:'Open leads',view:'leads'}
  }
  const parts=q.match(/^(?:how much (?:did (?:we|i) invoice|(?:have (?:we|i)|has been) invoiced)|what(?:’s| is) (?:our |the )?invoice total)(?: (today|this month|this year))?$/)
  if(!parts)return null
  const end=now.toISOString().slice(0,10)
  const start=parts[1]==='today'?end:parts[1]==='this month'?end.slice(0,7)+'-01':parts[1]==='this year'?end.slice(0,4)+'-01-01':''
  const {invoices}=localReport(org,start,end)
  const n=invoices.rows.length
  const total=n?n+' invoice '+(n===1?'draft':'drafts')+' totaling '+formatUSD(invoices.total):'No priced invoice drafts'
  const range=start?' from '+start+' through '+end+' UTC':' through '+end+' UTC'
  return {answer:total+range+'. '+(invoices.missing?invoices.missing+' excluded for missing or unsupported amounts. ':'')+'Posted and sent totals are unknown. This company keeps local drafts only.',action:'Inspect reports',view:'modules',id:'reports'}
}
