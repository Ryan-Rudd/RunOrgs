import { randomUUID } from 'node:crypto'
import { defaultEmployee } from './team.mjs'
import { buildQuote } from './quote.mjs'
import { context } from './store.mjs'

export function text(value,limit=180) {
  if (typeof value!=='string'||!value.trim()||value.length>limit||value.includes('\0')) throw Error('Enter text up to '+limit+' characters.')
  return value.trim()
}
export function company({name,description=''}) {
  const org={id:randomUUID(),name:text(name,100),description:description?text(description,4000):'',sample:false,
    paused:false,createdAt:new Date().toISOString(),settings:{model:'',theme:'system'},employees:[defaultEmployee()],
    jobs:[],events:[],quotes:[],records:[],leads:[],imports:[],routines:[],drafts:{},notes:[],decisions:{},nextQuote:101}
  context(org).event('company.created','Workspace created. No legal entity registered.',org.id)
  return org
}
// Entirely offline, explicitly labelled teaching records. Live companies start empty.
export function example(id) {
  const org=company({name:'Forma Studio',description:'Example website agency'})
  if(id)org.id=id
  org.sample=true
  const rows=[
    ['Northline Roofing',900,1800,'E-21','Design a mobile-friendly site map for six roofing services. Add a quote request link to each page.'],
    ['Bloom Dental',1200,1500,'E-22 · 16 hours × $65 + E-23 · $160 for production assets','Refresh the welcome page and keep your existing appointment system. Put the booking link on the first screen and explain what to bring to a first visit.'],
    ['Harbor Landscape',1500,2500,'E-24','Organize the twelve existing planting packages by light requirements and build a searchable catalog.'],
    ['Oakwood Interiors',1100,2200,'E-25','Build a gallery template and prepare eight project pages with supplied photographs.'],
    ['Coastline Electric',1800,3000,'E-26','Create an intake form and test separate routing for residential and commercial inquiries.']
  ]
  const ctx=context(org)
  const e=org.employees[0]
  org.events=[]
  const job={id:'A-51',title:'Five proposals',instruction:'Draft proposals for these five leads. Keep at least a 40% margin. Don’t send anything.',
    minimum:4000,strict:false,employeeId:e.id,leadIds:[],quoteIds:[],createdAt:ctx.now,updatedAt:ctx.now,status:'completed',sample:true}
  org.jobs.push(job)
  ctx.event('import.completed','Five leads imported · One duplicate skipped',org.id)
  rows.forEach(([company,cost,price,source,brief],i)=>{
    const lead={id:'L-'+(103+i),company,contact:i===1?'buyer@bloom.example':'hello@'+company.split(' ')[0].toLowerCase()+'.example',
      brief,cost:cost*100,price:price*100,currency:'USD',source,due:'2027-01-'+(11+i),version:1}
    const q=buildQuote({id:'Q-'+(103+i),jobId:job.id,lead,body:brief+'\n\nIncludes one revision. Hosting and ongoing maintenance are excluded. Payment is due 15 days after invoicing.',now:ctx.now,version:i===1?3:1})
    job.leadIds.push(lead.id);job.quoteIds.push(q.id)
    org.leads.push(lead);org.quotes.push(q)
  })
  org.nextQuote=108
  ctx.event('job.completed','Five sample proposals are ready to review.',job.id,'Mia')
  return org
}
