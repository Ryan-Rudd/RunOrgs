// Opt in with node tests/hermes-live.mjs. All inputs are synthetic. No remote services.
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { example } from '../desktop/service/company.mjs'
import { discover, generate, probe, stopManagedOllama } from '../desktop/service/hermes.mjs'

const model = process.env.RUNORGS_TEST_MODEL || 'llama3.2:1b'
const settings = {model}
const home = await mkdtemp(join(tmpdir(), 'runorgs-hermes-live-'))
try {
  const available = await discover()
  assert.ok(available.hermes && available.models.includes(model), available.message)
  const result = await probe(settings)
  assert.ok(result.ok, result.message)
  console.log(model + ' returned a real Hermes probe.')
  const fixture = example()
  const job = {employee:fixture.employees[0], instruction:fixture.jobs[0].instruction, leads:fixture.leads,
    settings, home, requestId:'synthetic-drafts', onProgress:console.log}
  const drafts = await generate(job)
  assert.deepEqual(drafts.map(d => d.leadId), fixture.leads.map(l => l.id))
  assert.equal(new Set(drafts.map(d => d.body)).size, 5)
  drafts.forEach(({body}, i) => {
    assert.ok(body.length > 30 && !/[$%]|margin|buyer@|E-2\d/i.test(body))
    console.log(fixture.leads[i].company, body)
  })
  const answer = await generate({...job, employee:{id:'james',name:'James',role:'Planner'},
    leads:[], instruction:'Suggest one question to ask a customer before building an appointment booking form.',requestId:'synthetic-question'})
  assert.equal(answer[0].leadId,'')
  console.log('Question', answer[0].body)
  const folders = await readdir(join(home, 'hermes'))
  assert.equal(folders.length, 2)
  for (const folder of folders) assert.deepEqual(await readdir(join(home, 'hermes', folder)), [])
  const controller = new AbortController()
  const pending = generate({...job, signal:controller.signal, onProgress: () => setTimeout(() => controller.abort(), 300)})
  await assert.rejects(pending, {name:'AbortError'})
  console.log('Two employee directories, five distinct drafts, one conversational answer, cancellation and cleanup passed.')
} finally {
  stopManagedOllama()
  await rm(home, {recursive:true,force:true})
}
