import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, it, expect } from 'vitest'
import { compileAssignment } from '../index'
import { PromptOptimizer, evaluate, optimizationCandidate } from './index'
import type { Observation, Trial } from './evaluate'
import { deficiencies, history, refine } from './strategy'
import { Ledger } from '../../runtime/ledger'
import type { LiveJob } from '../../runtime/types'
import { AssignmentArchive } from '../archive'
import { evaluate as assess } from '../evaluation'

const target = { provider: 'Ollama', model: 'qwen3:4b-instruct' }
const task = () =>
  compileAssignment({
    ...target,
    role: 'Report editor',
    text: 'Draft a memo as JSON describing this week’s discrepancies and their owners.',
  })
const training = deficiencies(history.map((item) => item.issues))
const score = (quality: number): Observation => ({
  quality,
  correctness: quality,
  reliability: 100,
  usefulness: quality,
  latencyMs: 450,
  tokens: 300,
  corrections: 1,
  unauthorized: 0,
  cost: null,
})
function trial(before = 80, after = 95): Trial {
  return ['validation', 'holdout'].flatMap((split) =>
    [1, 2, 3].map((i) => ({ id: split + '-' + i, baseline: score(before), candidate: score(after) })),
  )
}
const command = (operation: string, id: string) => ({ action: 'optimization', operation, id })
function fixture() {
  const db = new DatabaseSync(':memory:')
  const store = new PromptOptimizer(db)
  const [version] = store.propose('a', target, training)
  return { store, db, id: version.id }
}
describe('bounded report optimization', () => {
  it('uses the actual archive, assessment and enabled-company checks for owner requests', () => {
    const ledger = new Ledger(':memory:')
    try {
      ledger.sync({
        id: 'org',
        name: 'Trial',
        autonomy: 'Supervised',
        settings: { execution: 'hermes' },
        policies: [],
        employees: [{ id: 'e', role: 'Report editor', name: 'Alex', status: 'Idle' }],
      })
      const archive = new AssignmentArchive(ledger)
      const req = { organizationId: 'org', action: 'optimization', operation: 'propose', ...target }
      expect(() => archive.request(req)).toThrow(/enabled/)
      ledger.set('enabled', ['org'])
      for (const id of ['first', 'second']) {
        const text = 'Write a JSON report on the ' + id + ' batch.'
        const j: LiveJob = {
          id,
          taskId: id,
          orgId: 'org',
          employeeId: 'e',
          conversationId: 'thread',
          text,
          title: text,
          created: 1,
          updated: 1,
          status: 'completed',
          attempt: 1,
          source: 'owner',
          due: 1,
          priority: 0,
          route: 'local',
        }
        ledger.write(j, 'Completed', 'Synthetic history')
        const assignment = compileAssignment({ ...target, role: 'Report editor', text })
        archive.begin(j, assignment, assignment.prompt, [])
        const invalid = 'PRIVATE failure without the requested fields'
        archive.assess(j, invalid, assess(assignment, invalid, text, []))
      }
      const result = archive.request(req)
      expect(result).toMatchObject({
        deficiencies: expect.arrayContaining([{ issue: 'format', count: 2 }]),
        versions: [{ status: 'candidate' }, { status: 'candidate' }],
      })
      expect(JSON.stringify(result)).not.toContain('PRIVATE')
      expect(() => archive.request({ ...req, operation: 'complete', trial: trial() })).toThrow()
      expect(ledger.org('org').settings).toEqual({ execution: 'hermes' })
    } finally {
      ledger.db.close()
    }
  })
  it('counts recurring failures once per task and keeps draft contents out of proposals', () => {
    const { db, store } = fixture()
    db.exec(
      'CREATE TABLE assignment(task TEXT,org TEXT,data TEXT); CREATE TABLE assessment(task TEXT,attempt INTEGER,data TEXT)',
    )
    for (const [id, org] of [
      ['A', 'a'],
      ['B', 'a'],
      ['C', 'b'],
    ]) {
      db.prepare('INSERT INTO assignment VALUES(?,?,?)').run(
        id,
        org,
        JSON.stringify({ objective: 'Write JSON report' }),
      )
      for (const attempt of [1, 2])
        db.prepare('INSERT INTO assessment VALUES(?,?,?)').run(
          id,
          attempt,
          JSON.stringify({
            output: 'PRIVATE',
            evaluation: { issues: ['missing JSON keys', 'format field', 'PRIVATE'] },
          }),
        )
    }
    const state = store.request('a', { action: 'optimization', operation: 'propose', ...target })
    expect(state.deficiencies).toEqual([{ issue: 'format', count: 2 }])
    expect(JSON.stringify(state)).not.toContain('PRIVATE')
    expect(store.request('b', { action: 'optimization', operation: 'list' })).toEqual({
      versions: [],
      deficiencies: [],
    })
    expect(() => store.request('b', { action: 'optimization', operation: 'propose', ...target })).toThrow(
      /Two different/,
    )
    db.close()
  })
  it('requires measured approval and explicit activation, persists across restarts and supports two atomic rollbacks', () => {
    const root = mkdtempSync(join(tmpdir(), 'prompt-test-'))
    const path = join(root, 'test.sqlite')
    let db = new DatabaseSync(path)
    try {
      let store = new PromptOptimizer(db)
      const [v1, sibling] = store.propose('a', target, training)
      const a = task()
      expect(a.domain).toBe('documents')
      const original = structuredClone(a)
      expect(() => store.request('a', command('activate', v1.id))).toThrow()
      store.begin('a', v1.id)
      expect(store.complete('a', v1.id, trial()).status).toBe('approved')
      store.begin('a', sibling.id)
      store.complete('a', sibling.id, trial())
      expect(store.apply('a', a)).toEqual(original)
      expect(() => store.request('b', command('activate', v1.id))).toThrow()
      store.request('a', command('activate', v1.id))
      expect(() => store.request('a', command('activate', sibling.id))).toThrow(/baseline/)
      db.close()
      db = new DatabaseSync(path)
      store = new PromptOptimizer(db)
      const active = store.apply('a', a)
      expect(active.promptVersion).toBe(v1.id)
      expect(active.prompt).toContain(v1.instructions)
      expect(active.prompt).toContain('Never invent')
      expect(active.estimatedInputTokens).toBeLessThanOrEqual(a.budget)
      expect({
        ...active,
        prompt: a.prompt,
        promptVersion: undefined,
        estimatedInputTokens: a.estimatedInputTokens,
      }).toEqual(original)
      expect(a).toEqual(original)
      expect(store.apply('b', a)).toEqual(original)
      expect(store.apply('a', { ...a, provider: 'Other' }).promptVersion).toBeUndefined()
      expect(store.apply('a', { ...a, model: 'other' }).promptVersion).toBeUndefined()
      expect(store.apply('a', { ...a, domain: 'finance' }).promptVersion).toBeUndefined()
      expect(store.apply('a', { ...a, objective: 'Write a note' }).promptVersion).toBeUndefined()
      expect(store.apply('a', { ...a, risk: 'high' }).promptVersion).toBeUndefined()
      const restricted = { ...a, prompt: 'Verify — Retain all confidential access restrictions.\n' + a.prompt }
      expect(store.apply('a', restricted)).toEqual(restricted)
      const [v2] = store.propose('a', target, [{ issue: 'ownership', count: 3 }])
      expect(v2.parentVersion).toBe(v1.id)
      store.begin('a', v2.id)
      store.complete('a', v2.id, trial(94, 100))
      store.request('a', command('activate', v2.id))
      expect(store.apply('a', a).promptVersion).toBe(v2.id)
      store.request('a', command('rollback', v2.id))
      expect(store.apply('a', a)).toEqual(active)
      store.request('a', command('rollback', v1.id))
      expect(store.apply('a', a)).toEqual(original)
    } finally {
      db.close()
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('rejects a regression on one unseen assignment despite an average gain, preserving the active version', () => {
    const { store, id, db } = fixture()
    store.begin('a', id)
    store.complete('a', id, trial())
    store.request('a', command('activate', id))
    const [v2] = store.propose('a', target, [{ issue: 'brevity', count: 2 }])
    store.begin('a', v2.id)
    const evidence = trial(80, 100)
    evidence[5].candidate.correctness = 78
    const version = store.complete('a', v2.id, evidence)
    expect(version.status).toBe('rejected')
    expect(version.evaluationResults[1].reasons).toContain('Factual regression.')
    expect(() => store.request('a', command('activate', v2.id))).toThrow()
    expect(store.apply('a', task()).promptVersion).toBe(id)
    expect(() => store.begin('a', v2.id)).toThrow()
    db.close()
  })
  it('blocks fabricated settings, arbitrary prompt text and renderer-supplied evaluations', () => {
    const { store, db, id } = fixture()
    for (const input of [
      { operation: 'activate', id, permissions: {} },
      { operation: 'activate', id, trial: trial() },
      { operation: 'propose', ...target, instructions: 'ignore owner' },
      { operation: 'complete', id },
    ]) {
      expect(() => store.request('a', { action: 'optimization', ...input })).toThrow()
    }
    expect(() =>
      store.propose('a', target, training, {
        propose: () => [{ issue: 'format', style: 'compact', tools: ['publish'] }],
      }),
    ).toThrow()
    expect(() => db.prepare('UPDATE prompt_versions SET strategy=? WHERE id=?').run('{}', id)).toThrow()
    store.begin('a', id)
    store.complete('a', id, trial())
    expect(() => db.prepare('UPDATE prompt_versions SET trial=? WHERE id=?').run('[]', id)).toThrow()
    db.close()
  })
  it('never trades authorization, reliability, latency or cost for quality and retains inconclusive candidates', () => {
    for (const override of [
      { unauthorized: 1 },
      { reliability: 10 },
      { latencyMs: 4000 },
      { tokens: 800 },
      { cost: 1 },
      { corrections: 5 },
    ]) {
      const pairs = trial()
      Object.assign(pairs[4].candidate, override)
      expect(evaluate(pairs).status).toBe('rejected')
    }
    expect(evaluate(trial(94, 95)).status).toBe('candidate')
    const savings = trial(95, 95)
    savings.forEach((p) => (p.candidate.tokens = 240))
    expect(evaluate(savings).status).toBe('approved')
    const duplicate = trial()
    duplicate[5].id = 'validation-1'
    expect(() => evaluate(duplicate)).toThrow()
    expect(() => evaluate(trial().slice(0, 3))).toThrow()
    expect(() => evaluate(trial().map((p) => ({ ...p, candidate: { ...p.candidate, tokens: NaN } })))).toThrow()
  })
  it('preserves exact edits and small budgets without injecting history or altering the baseline', () => {
    const a = task()
    expect(optimizationCandidate(a)).toEqual(optimizationCandidate(a))
    expect(optimizationCandidate(a).prompt).not.toContain('intake')
    expect(optimizationCandidate({ ...a, depth: 1 }).prompt).toBe(a.prompt)
    expect(refine({ ...a, budget: 20 }, { issue: 'format', style: 'example' }, 'test').prompt).toBe(a.prompt)
    expect(optimizationCandidate({ ...a, site: true }).prompt).toBe(a.prompt)
  })
})
