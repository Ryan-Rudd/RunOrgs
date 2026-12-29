import test from 'node:test'
import assert from 'node:assert/strict'
import {localAnswer} from '../desktop/service/answers.mjs'
test('owner queries use the company records and refuse to infer ledger totals or delivery',()=>{
  const now=new Date('2026-12-29T03:00:00Z')
  const org={name:'Agency',leads:[{archived:true},{}],records:['2026-12-02','2026-11-01'].map(createdAt=>({kind:'invoice',status:'Draft',currency:'USD',total:200000,createdAt})),quotes:[]}
  assert.match(localAnswer(org,'How much did we invoice this month?',now).answer,/\$2,000\.00/)
  assert.match(localAnswer(org,'How much did we invoice?',now).answer,/\$4,000\.00/)
  assert.match(localAnswer(org,'How much did we invoice today?',now).answer,/unknown/)
  assert.match(localAnswer(org,'Did anything go out?',now).answer,/no customer deliveries/)
  assert.match(localAnswer(org,'How many leads do I have?',now).answer,/1 active lead/)
  for(const value of ['How much did we invoice Bloom Dental?','Send all invoices','Remind me to send it'])assert.equal(localAnswer(org,value),null)
})
