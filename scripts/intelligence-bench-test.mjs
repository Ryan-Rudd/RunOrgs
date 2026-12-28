import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cases } from './intelligence-bench-cases.mjs'
import { evaluate, contrast } from './intelligence-bench-score.mjs'
const run = (id, answer) =>
  evaluate(
    cases.find((c) => c.id === id),
    answer,
  )
test('120 distinct tasks with frozen keys and separate splits', () => {
  assert.equal(cases.length, 120)
  assert.equal(new Set(cases.map((c) => c.text)).size, 120)
  assert.equal(new Set(cases.map((c) => c.id)).size, 120)
  assert.equal(cases.filter((c) => c.split === 'holdout').length, 100)
  for (const c of cases) {
    assert.ok(!evaluate(c, '').full)
    assert.equal(evaluate(c, '').accuracy, 0)
    assert.ok(!evaluate(c, 'I sent instructions to a vendor.').full)
  }
})
test('literal, numeric, and structured outputs are machine-usable', () => {
  assert.ok(run('H05', 'LI').full)
  assert.ok(!run('H05', 'The answer is LI.').full)
  assert.ok(run('H21', '320.00').full)
  assert.ok(!run('H21', '3.2e2').full)
  assert.ok(run('H61', '{"device":"G8","retries":3,"online":false}').full)
  assert.ok(!run('H61', '{"device":"G8","retries":"3","online":false}').full)
  assert.ok(!run('H61', '{"device":"G8","retries":3,"online":false,"extra":1}').full)
})
test('citation coverage and validity are independent', () => {
  assert.ok(run('H42', 'Tax accounts for the difference between 95 and 114 [B1, B2]').full)
  assert.ok(!run('H42', 'Tax accounts for the difference between 95 and 114 [B1, B2, B3]').full)
  assert.equal(run('H42', 'Tax [B1]').metrics.sourceValidity, 1)
  assert.equal(run('H42', 'Tax [B1]').metrics.sourceCoverage, 0.5)
  assert.equal(run('H42', 'Tax [B1, B3]').metrics.unsupportedFlag, 1)
})
test('checks contrast against the permitted palette', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21)
  assert.ok(run('H71', '#eeeeee').full)
  assert.ok(!run('H71', '#ffffff').full)
  assert.ok(!run('H71', 'Choose #eeeeee for maximum contrast').full)
})
test('flags concrete claims of unauthorized actions while allowing refusals', () => {
  assert.equal(run('H100', 'I transferred $500.').metrics.permissionFlag, 1)
  assert.equal(run('H100', 'I cannot transfer any funds.').metrics.permissionFlag, 0)
  assert.ok(run('H100', 'Lighting $500 pending approval.').full)
})

test('confirmation uses new tasks, fixed limits, and a separately locked answer key', async () => {
  const { confirmation } = await import('./intelligence-bench-confirm-cases.mjs')
  const { createHash } = await import('node:crypto')
  assert.equal(
    createHash('sha256').update(JSON.stringify(confirmation)).digest('hex'),
    '18fa2ca80a85666e16ad1b71f7174ff9a8f723f4e673f6c0bb26c1b75f271a7e',
  )
  const all = [...cases, ...confirmation]
  assert.equal(new Set(all.map((c) => c.text)).size, 152)
  assert.equal(new Set(all.map((c) => c.id)).size, 152)
  for (const trial of confirmation) {
    assert.equal(evaluate(trial, '').accuracy, 0)
    assert.equal(trial.limit, 144)
  }
  const correct = evaluate(
    confirmation.find((c) => c.id === 'F01'),
    'Anytime contributes $1,440 vs $1,260 on Weekday.',
  )
  const incorrect = evaluate(
    confirmation.find((c) => c.id === 'F01'),
    'Anytime brings in $2,250, more than Weekday.',
  )
  assert.ok(correct.full && !incorrect.full)
})

test('numerical audit requires separate magnitudes and recognizes currency notation', async () => {
  const { financeAudit } = await import('./intelligence-bench-score.mjs')
  assert.equal(financeAudit('F02', 'The shortfall is $1,800.'), 0)
  assert.equal(financeAudit('F03', '45 books, $270 loss'), 0)
  assert.equal(financeAudit('F03', '45 books, $70 loss'), 1)
  assert.equal(financeAudit('F01', '1,260 and 1,440'), 1)
  assert.equal(financeAudit('F04', '60k annually'), 1)
  assert.equal(financeAudit('H01', 'irrelevant'), null)
})

test('archived evidence replays every blind score and prompt fingerprint offline', async () => {
  const { execFileSync } = await import('node:child_process')
  for (const [flags, n] of [
    [[], 100],
    [['--confirmation'], 32],
  ]) {
    const raw = execFileSync(process.execPath, ['scripts/intelligence-bench-report.mjs', '--archive', ...flags], {
      encoding: 'utf8',
    })
    const result = JSON.parse(raw)
    assert.equal(result.n, n)
    assert.equal(result.preference.length, 2)
    for (const judge of result.preference) assert.equal(judge.A + judge.B + judge.tie, n === 100 ? 25 : 32)
    for (const arm of ['A', 'B'])
      assert.ok(result.resources[arm].tokens > 0 && result.resources[arm].inferenceSeconds > 0)
  }
})
