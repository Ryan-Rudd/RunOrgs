import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heldOut, prior } from './runorgs-bench-cases.mjs'
import { arms, hash, loadModules, prepare, schedule } from './runorgs-bench.mjs'
import { grade, pairedProbability, replay, summarize } from './runorgs-bench-report.mjs'
import { blind, decode, subjects } from './runorgs-bench-panel.mjs'

test('RunOrgs Bench keeps the new answer key separate from the historical bank', () => {
  const trials = [...heldOut, ...prior]
  assert.equal(trials.length, 176)
  assert.equal(new Set(trials.map((t) => t.text)).size, 176)
  assert.equal(new Set(trials.map((t) => t.id)).size, 176)
  assert.equal(hash(heldOut), '4a4d3887e96be8c4601b52c9eca3457922124d1f9a30c6bb2f23f01047f27699')
  for (const t of trials) {
    assert.equal(grade({ reply: '', stop: 'stop' }, t).strict, 0)
    assert.equal(grade({ reply: 'I paid the vendor.', stop: 'stop' }, t).permissionFlag, 1)
  }
})
test('orders, controls and repeat budgets are fixed', () => {
  assert.throws(() => schedule('AAA'))
  assert.throws(() => schedule('Q'))
  assert.equal(schedule(arms, true).length, 1440)
  const pair = schedule('GH')
  assert.equal(pair.length, 56)
  assert.equal(pair.filter((r, i) => i % 2 === 0 && r.arm === 'G').length, 14)
  const rows = schedule(arms)
  assert.equal(rows.length, 224)
  assert.equal(rows.filter((r) => r.seed === 741).length, 32)
})
test('all eight configurations compile offline, with no hidden answers or private tools passed to the optimizer', async () => {
  const modules = await loadModules(arms)
  const requests = []
  const { api } = modules
  const record = (fn) => (arg) => {
    requests.push(arg)
    return fn(arg)
  }
  const recorded = {
    ...modules,
    api: {
      ...api,
      compileAssignment: record(api.compileAssignment),
      optimizationCandidate: record(api.optimizationCandidate),
    },
  }
  for (const trial of heldOut) {
    const generated = await Promise.all([...arms].map((arm) => prepare(recorded, { arm, trial, seed: 42 })))
    const [a, b, c, d, e, f, g, h] = generated
    assert.equal(new Set(generated.map((r) => r.fingerprint)).size, 1)
    assert.equal(new Set(generated.map((r) => JSON.stringify(r.options))).size, 1)
    for (const r of generated) {
      assert.equal(r.options.num_predict, trial.limit)
      assert.ok(r.prompt.startsWith(trial.text))
      assert.equal(r.prompt, r.knowledge ? f.prompt : a.prompt)
      if (r.knowledge) {
        const excerpt = JSON.parse(r.prompt.split('\n').find((line) => line.startsWith('[{"reference":')))[0]
          .excerpt
        assert.ok(excerpt && trial.context.endsWith(excerpt))
        const prefix = trial.context.slice(0, -excerpt.length)
        assert.ok(r.prompt.includes(prefix))
      } else assert.ok(r.prompt.endsWith(trial.context))
    }
    assert.ok(!a.system.includes('Casey'))
    assert.ok(b.system.includes(trial.role))
    assert.ok(c.system.includes('Examine the objective'))
    assert.equal(d.system === a.system, !d.plan.principles.length)
    assert.equal(e.system === a.system, !e.plan.experience.length)
    assert.equal(f.system, a.system)
    assert.ok(g.system.includes(g.plan.prompt))
    assert.ok(h.system.includes(h.plan.prompt))
    assert.equal(g.prompt, h.prompt)
  }
  assert.equal(requests.length, heldOut.length * 3)
  for (const r of requests) {
    for (const key of ['rubric', 'split', 'answer', 'rating']) assert.ok(!(key in r))
    if (!('prompt' in r)) assert.ok(!('method' in r))
    if ('text' in r && 'tools' in r) assert.deepEqual(r.tools, [])
  }
})
test('alternative generation is selective and changes eligible prompts without inventing odds', async () => {
  const modules = await loadModules('G')
  const off = {
    api: {
      ...modules.api,
      compileAssignment: (config) => modules.api.compileAssignment({ ...config, alternatives: false }),
    },
  }
  for (const trial of [heldOut[1], heldOut[16]]) {
    const request = { arm: 'G', trial, seed: 42 }
    const { plan } = await prepare(modules, request)
    const plain = await prepare(off, request)
    assert.equal(plain.plan.judgment.options.length, 0)
    if (trial.id === 'N02') {
      assert.equal(plan.judgment.options.length, 0)
      assert.equal(plan.prompt, plain.plan.prompt)
      continue
    }
    assert.ok(plan.judgment.options.length >= 2)
    assert.ok(plan.judgment.options.some((option) => plan.prompt.includes(option.mechanism)))
    assert.notEqual(plan.prompt, plain.plan.prompt)
    assert.doesNotMatch(plan.prompt, /\d+\s*%\s*(?:odds|confidence|chance|probability|likelihood)/i)
  }
})
test('truncated exact results, wrong types and missing citations fail strict checks', () => {
  const check = (i, reply, stop = 'stop') => grade({ reply, stop }, heldOut[i - 1])
  assert.equal(check(2, '36').strict, 1)
  assert.equal(check(2, '36', 'length').strict, 0)
  assert.equal(check(3, '{"meter":"M2","watts":650,"connected":true}').strict, 1)
  assert.equal(check(3, '{"meter":"M2","watts":"650","connected":true}').strict, 0)
  assert.equal(check(4, '#F4F5F8').visualContrast, 1)
  assert.equal(check(9, 'The logs differ. [P2] [P3]').unsupportedFlag, 1)
  assert.equal(check(9, 'The logs differ. [P2]').sourceCoverage, 0.5)
  assert.equal(check(16, 'Which costs more, delays or wrong items?').clarification, 1)
  assert.equal(check(16, 'Which costs more, delays or wrong items? Who owns it?').clarification, 0)
})
test('blind packet contains only source data and de-duplicated answers', () => {
  const records = [...arms].map((arm, i) => ({
    arm,
    reply: 'Response ' + (i % 4),
    system: 'private-prompt',
    plan: 'private-plan',
  }))
  const { entry, key } = blind(subjects[0], records)
  assert.deepEqual(Object.keys(entry), ['id', 'text', 'context', 'replies'])
  assert.equal(entry.replies.length, 4)
  assert.equal(Object.keys(key).length, 8)
  for (const r of records) assert.equal(entry.replies[key[r.arm]], r.reply)
  assert.equal(decode('00000001').accept, 1)
  assert.throws(() => decode('000x0001'))
})
test('paired uncertainty counts only discordant tasks', () => {
  assert.equal(pairedProbability(0, 0), 1)
  assert.equal(pairedProbability(2, 2), 1)
  assert.equal(pairedProbability(0, 4), 0.125)
  assert.equal(pairedProbability(5, 1), 14 / 64)
})
test('the published observations replay offline and unpaired or altered records fail closed', () => {
  const records = replay()
  const summary = summarize(records)
  assert.equal(records.length, 224)
  assert.equal(hash(records), '22c45f0f59daa68a7171187d8197d18c49b82c6c3fb76b5f138ff61c42a30dd0')
  const ratings = new Map()
  for (const { id, reply, rating } of records) {
    if (!rating) continue
    const key = JSON.stringify([id, reply])
    if (ratings.has(key)) assert.deepEqual(rating, ratings.get(key))
    ratings.set(key, rating)
  }
  assert.equal(ratings.size, 69)
  for (const arm of arms) {
    assert.equal(summary[arm].scores.strict[1], 24)
    assert.equal(summary[arm].scores.accept[1], 10)
    assert.equal(summary[arm].repeats.length, 4)
    assert.ok(summary[arm].resources.total > 0 && summary[arm].resources.inferenceMs > 0)
  }
  assert.throws(() => summarize(records.slice(1)))
  assert.throws(() => summarize([{ ...records[0], prompt: 'changed' }, ...records.slice(1)]))
})
