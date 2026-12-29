import test from 'node:test'
import assert from 'node:assert/strict'
import { generate, localTextModel, validateAnswer, workerPrompts, withCorrection } from '../desktop/service/hermes.mjs'

const employee = {
  id:'unique-worker', name:'Mia', role:'Proposal writer', instructions:'Write in plain English.',
  memory:[{active:true,text:'Use preferred product names.'},{active:false,text:'Deleted fact.'}]
}

test('each lead gets a separate prompt without rates, contact details or inactive memory', () => {
  const input = workerPrompts(employee, [
    {id:'a', company:'Alpha', brief:'Build a catalog.', source:'sensitiveMemo', contact:'private@alpha.example', price:97531, cost:88731},
    {id:'b', company:'Beta', brief:'Add a booking form.'}
  ],'Draft without sending. Keep a 40% margin.', 'abc')
  assert.equal(input.prompts.length, 2)
  assert.match(input.identity, /Mia/)
  assert.match(input.system, /plain English/)
  assert.match(input.system, /preferred product names/)
  assert.doesNotMatch(JSON.stringify(input), /Deleted fact|sensitiveMemo|private@alpha|97531|88731|40%|margin/)
  assert.match(input.prompts[0], /Draft without sending/)
  assert.match(input.prompts[0], /catalog/)
  assert.doesNotMatch(input.prompts[0], /Beta|booking/)
  assert.doesNotMatch(input.prompts[1], /Alpha|catalog/)
  assert.notEqual(input.session, workerPrompts(employee, [], 'Summarize.', 'abc').session)
})

test('discovery rejects cloud, embedding, undersized and missing models', () => {
  const tag = {name:'llama3.2:1b',size:1234}
  const info = {capabilities:['completion'], model_info:{'llama.context_length':131072}}
  assert.equal(localTextModel(tag,info),true)
  for (const change of [{name:'remote:cloud'},{remote_host:'host'},{remote_model:'other'},{size:0}])
    assert.equal(localTextModel({...tag,...change},info),false)
  for (const change of [{capabilities:['embedding']},{remote_host:'host'},{model_info:{'a.context_length':32768}},{model_info:{}}])
    assert.equal(localTextModel(tag,{...info,...change}),false)
})

test('payment windows and offer expirations stay in the source, not the drafting prompt', () => {
  const brief = 'Design a gallery for 12 exhibits. One revision, net 30, offer through 2028-03-05.'
  const source = {company:'Exhibits',brief}
  const input = workerPrompts(employee, [
    source,
    {company:'Studio', brief:'Provide two workshops in 7 days. Net-45 days. Quote valid until 12/15/2027.'}
  ], 'Prepare proposals.', 'test')
  assert.match(input.prompts[0], /12 exhibits\. One revision\./)
  assert.match(input.prompts[1], /two workshops in 7 days/)
  for (const prompt of input.prompts) assert.doesNotMatch(prompt, /2028|2027|net[ -]?\d|offer through|valid until/i)
  assert.equal(source.brief, brief)
  assert.equal(workerPrompts(employee, [], brief, 'review').prompts[0], brief)
})

test('invalid model output cannot become a proposal', () => {
  for (const body of ['{}', '[]', '', 'MEDIA:/absolute/path/to/private', 'See file:///private/content',
    'I cannot assist with this request at the moment.', 'The suggested price for this service is $70.',
    '<think>internal</think> This is a test of invalid model output.']) {
    assert.throws(() => validateAnswer(body,true), /incomplete/)
  }
  assert.equal(validateAnswer('Here is a draft:\n\nWe propose improving your booking form.',true),'We propose improving your booking form.')
  assert.equal(validateAnswer('Yes.',false),'Yes.')
})

test('invalid work and pre-cancelled attempts are rejected before discovery or child launch', async () => {
  const request={employee, settings:{model:'test'}, home:process.cwd(), instruction:'Draft.'}
  await assert.rejects(generate({...request,signal:AbortSignal.abort()}),{name:'AbortError'})
  await assert.rejects(generate({...request,leads:[{company:'A',id:'one'},{company:'B',id:'one'}]}),/distinct/)
  await assert.rejects(generate({...request,home:'../relative'}),/employee/)
  assert.throws(() => workerPrompts(employee, [], 'a'.repeat(12001), 'a'), /Shorten/)
})

test('correction rewrites only rejected leads and preserves lead order', async () => {
  const leads = [{id:'a'},{id:'b'},{id:'c'}]
  const first = {leadId:'a', body:'correct'}
  const last = {leadId:'c', body:'correct'}
  const input = {model:'test-local', prompts:['first','second','third'], session:'original'}
  let calls = 0
  const events = []
  const result = await withCorrection(input, leads, new AbortController().signal, text => events.push(text), async (batch, selected) => {
    if (++calls === 1) return [first, null, last]
    assert.deepEqual(selected,[{id:'b'}])
    assert.equal(batch.model,input.model)
    assert.equal(batch.prompts.length,1)
    assert.match(batch.prompts[0],/^second/)
    assert.notEqual(batch.session,input.session)
    return [{leadId:'b',body:'corrected'}]
  })
  assert.equal(calls,2)
  assert.deepEqual(events,['Revising 1 of 3 drafts'])
  assert.deepEqual(result,[first,{leadId:'b',body:'corrected'},last])
})

test('review correction stops after one retry and never replays a system failure', async () => {
  const input = {model:'test-local', prompts:['Review'], session:'first'}
  const signal = new AbortController().signal
  let calls = 0
  await assert.rejects(withCorrection(input, [], signal, () => {}, async () => { calls++;return [null] }),/incomplete/)
  assert.equal(calls,2)
  calls = 0
  await assert.rejects(withCorrection(input, [], signal, () => {}, async () => { calls++;throw Error('offline') }),/offline/)
  assert.equal(calls,1)
  const controller = new AbortController()
  calls = 0
  await assert.rejects(withCorrection(input, [], controller.signal, () => {}, async () => {
    calls++
    controller.abort()
    return [null]
  }),{name:'AbortError'})
  assert.equal(calls,1)
})
