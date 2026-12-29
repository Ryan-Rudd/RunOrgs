import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compareScope} from '../desktop/service/scope.mjs'

test('visual comparison finds extra commitments and missing terms',()=>{
 const {added,missing}=compareScope('A booking link. One revision. Net 15.','We will build a new booking system for Studio.','Studio')
 assert.deepEqual(added.map(x=>x.raw),['build','new','system'])
 assert.deepEqual(missing.map(x=>x.raw),['link','One','revision','Net','15'])
})
test('comparison retains source offsets for accented names, new dates and prices',()=>{
 const body='At Café 25, deliver by 2027-02-05 for $2,012.50.'
 const {added}=compareScope('Deliver by 2027-02-04 for $2,012.00.',body,'Café 25')
 assert.deepEqual(added.map(t=>body.slice(t.start,t.end)),['25','2027-02-05','$2,012.50'])
 assert.deepEqual(compareScope('A glossary.','We will provide a glossary.', 'Studio').missing,[])
})
