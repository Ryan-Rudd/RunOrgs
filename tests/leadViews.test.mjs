import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultLeadView,filterLeads,leadValue,pageSize,ruleLimit,selectRows,selectionLimit,selectionState,
  validateRule,viewCriteria} from '../desktop/service/leadViews.mjs'

const criteria=changes=>viewCriteria({...defaultLeadView,...changes})
const leads=[
  {id:'c',company:'ORCHARD Motors',version:3,contact:'hello@garage.example',cost:100,due:'2026-12-01'},
  {id:'b',company:'Orchard Dental',version:1,contact:'test@dental.example',cost:0,due:'2026-12-31',suppressed:true},
  {id:'d',company:'Field',version:2,externalId:'L-454',cost:null,due:'',mergedIds:['old-id'],mergedExternalIds:['E-6']},
  {id:'a',company:'Orchard Bakery',version:4,cost:500,due:'2026-12-15',archived:true}
]
const list=changes=>filterLeads(leads,criteria(changes),'C-1').map(l=>l.id)

test('Default view excludes archived leads, retains suppression and uses a stable ID tie break',()=>{
  assert.deepEqual(list({}),['b','c','d'])
  assert.deepEqual(list({filter:'Active'}),['c','d'])
  assert.deepEqual(list({filter:'Suppressed'}),['b'])
  assert.deepEqual(list({filter:'Archived'}),['a'])
  assert.deepEqual(list({sort:'Due',descending:true}),['b','c','d'])
  assert.deepEqual(list({sort:'Due',descending:false}),['c','b','d'])
  assert.equal(leadValue(leads[0],'externalId'),'c')
  assert.equal(leadValue(leads[2],'externalId'),'L-454')
})

test('Saved clauses use the current authorized rows and trim query values without persisting data',()=>{
  const rules=[
    {field:'company',op:'contains',value:' orchard ',result:leads},
    {field:'contact',op:'equals',value:'HELLO@GARAGE.EXAMPLE'},
    {field:'due',op:'range',value:'2026-12-01',end:'2026-12-31'}
  ]
  const saved=JSON.parse(JSON.stringify(criteria({rules})))
  rules[0].value='other'
  assert.deepEqual(saved.rules[0],{field:'company',op:'contains',value:'orchard'})
  assert.deepEqual(filterLeads(leads,saved),[leads[0]])
  assert.deepEqual(filterLeads(leads.slice(1),saved),[])
  assert.deepEqual(list({rules:[rules[2]]}),['b','c'])
  assert.deepEqual(list({rules:[{field:'due',op:'greater',value:'2026-12-01'}]}),['b'])
  assert.deepEqual(list({rules:[{field:'due',op:'less',value:'2026-12-31'}]}),['c'])
  assert.deepEqual(list({rules:[{field:'due',op:'blank'}]}),['d'])
  assert.deepEqual(list({rules:[{field:'externalId',op:'contains',value:'L-45'}]}),['d'])
})

test('USD comparisons distinguish blank and zero, validate exact cents, and include both range endpoints',()=>{
  const values=(op,value,end)=>list({rules:[{field:'cost',op,value,end}]})
  assert.deepEqual(values('blank'),['d'])
  assert.deepEqual(values('equals','0.00'),['b'])
  assert.deepEqual(values('range','0','1.00'),['b','c'])
  assert.deepEqual(values('greater','0.99'),['c'])
  assert.deepEqual(values('less','1'),['b'])
  for (const input of ['-1','1e2','0.009','',null,'1000000']) assert.throws(()=>values('equals',input))
})

test('Invalid fields, operators, reversed ranges and excessive criteria are refused',()=>{
  for (const rule of [
    {field:'constructor',op:'blank'}, {field:'brief',op:'prototype',value:'x'},
    {field:'company',op:'range',value:'a',end:'z'},
    {field:'due',op:'equals',value:'2026-02-29'},
    {field:'due',op:'range',value:'2026-12-12',end:'2026-12-01'},
    {field:'price',op:'range',value:'5.22',end:'5.21'},
    {field:'contact',op:'contains',value:' '}, null
  ]) assert.throws(()=>validateRule(rule))
  const blank={field:'cost',op:'blank'}
  assert.equal(criteria({rules:Array(ruleLimit).fill(blank)}).rules.length,20)
  assert.throws(()=>criteria({rules:Array(ruleLimit+1).fill(blank)}))
  assert.throws(()=>criteria({query:'x'.repeat(161)}))
  assert.throws(()=>criteria({rules:'bad'}))
})

test('Pasted internal links resolve within this company, including merge aliases, without changing archive filters',()=>{
  const query=value=>list({query:'runorgs://'+value})
  assert.deepEqual(query('C-1/leads/b'),['b'])
  assert.deepEqual(query('C-1/leads/old-id'),['d'])
  assert.deepEqual(list({query:'OLD-ID'}),['d'])
  assert.deepEqual(list({query:'E-6'}),['d'])
  for (const link of ['C-2/leads/b','C-1/leads/b?edit=1','C-1/leads/b#extra','C-1/leads/a','C-1/leads/../b']) {
    assert.deepEqual(query(link),[])
  }
  assert.deepEqual(list({query:'runorgs://C-1/leads/a',filter:'Archived'}),['a'])
})

test('Select page and all matching preserve frozen revisions across updates and report removed records',()=>{
  const rows=Array.from({length:pageSize+3},(_,i)=>({id:String(i),version:1}))
  const first=selectRows(new Map(),rows.slice(0,pageSize),true)
  const refreshed=structuredClone(rows)
  refreshed[0].version++
  const all=selectRows(first,refreshed,true)
  assert.equal(first.size,25)
  assert.equal(all.size,28)
  assert.equal(all.get('0').version,1)
  assert.deepEqual(Object.keys(all.get('0')),['id','version'])
  refreshed.splice(2,1)
  refreshed.push({id:'unselected',version:1})
  const state=selectionState(all,refreshed)
  assert.deepEqual([...state.stale],['0','2'])
  assert.equal(state.current.length,26)
  assert.equal(state.current.some(r=>r.id==='unselected'),false)
  const remaining=selectRows(all,rows.slice(0,pageSize),false)
  assert.equal(remaining.size,3)
  assert.equal(all.size,28)
  assert.throws(()=>selectRows(first,Array.from({length:selectionLimit},(_,i)=>({id:'other-'+i,version:1})),true))
  assert.equal(first.size,25)
})
