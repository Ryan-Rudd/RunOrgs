import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { documentWindow } from '../runtime/browserReader'
import { Coordinator } from '../runtime/coordinator'
import type { ExecutionOrg, LiveJob } from '../runtime/types'
import type { IntelligenceResult } from '../../src/intelligence-types'
import { compileAssignment } from './index'
import { redact } from './archive'
import { evaluate } from './evaluation'
import { financialInputs, financialReport, priceBridge, withFigures } from './finance'
import { buttonChange } from './intent'

// Fixture responses exercise the production scheduler, service store and policy.
// Live Ollama and Hermes verification runs separately via intelligence-proof.mjs.
vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  freemem: () => 2 ** 30,
}))
const run = vi.fn<ConstructorParameters<typeof Coordinator>[2]>()
const browser = {
  read: vi.fn(
    async () => 'Supplier qualification requires checking the manufacturer catalog for current serial ranges.',
  ),
  close: vi.fn(async () => {}),
  request: vi.fn(),
}
const route = {
  provider: 'Ollama',
  checkout: '/unused',
  model: 'fixture',
  ready: true,
  apiKey: 'private-route-secret',
}
const open = () => new Coordinator(root, browser, run, () => route)
let c: Coordinator, root: string, o: ExecutionOrg
const enqueue = (text: string, extra: Record<string, unknown> = {}) =>
  c.enqueue({
    orgId: o.id,
    id: randomUUID(),
    text,
    title: 'Test',
    employeeId: 'ceo',
    conversationId: 'thread',
    ...extra,
  })
const job = (id: string) => c.ledger.job(id, o.id)
const inspect = (taskId: string, organizationId = o.id) =>
  c.intelligence.request({ action: 'inspect', taskId, organizationId })
const memory = (args: Record<string, unknown>) =>
  c.intelligence.request({ organizationId: o.id, ...args }) as IntelligenceResult
const answer = (text: string) => run.mockResolvedValueOnce({ sessionId: randomUUID(), text, usage: 12 })
const advance = async () => {
  c.tick()
  await setImmediate()
}
const proposal = JSON.stringify({ action: 'research', url: 'https://example.org/catalog' })
const research = 'Research current supplier requirements and analyze the manufacturer catalog.'
function approval() {
  const record = c.ledger.snapshot(0, '', [o.id], c.partial).reviews.find((r) => r.status === 'Pending')!
  return { id: record.id, orgId: o.id, action: 'approve', version: record.data!.version }
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'intelligence-'))
  o = {
    id: 'org',
    name: 'Company',
    autonomy: 'Delegated',
    timezone: 'UTC',
    settings: { execution: 'hermes' },
    employees: [
      { id: 'ceo', role: 'CEO', name: 'Casey', status: 'Idle', schedule: 'Always available' },
      { id: 's', role: 'Analyst', name: 'Sam', status: 'Idle', managerId: 'ceo', schedule: 'Always available' },
    ],
    policies: [],
  }
  run.mockReset()
  browser.read.mockClear()
  c = open()
  c.sync([o])
})
afterEach(async () => {
  await c.close()
  await rm(root, { recursive: true, force: true })
})

it('compiles the actual worker instructions, isolates secrets and restores the inspector across a restart', async () => {
  expect(() => enqueue('Start a business supplying repair parts.\nAPI key: sk-testvalue0123456789')).toThrow(
    /Keep credentials/,
  )
  expect(run).not.toHaveBeenCalled()
  const id = enqueue('Start a business supplying repair parts.')
  answer(
    'Test a paid pilot with a buyer before spending. Check supplier availability and unit costs. Next step: interview three owners. Stop if none reorder.',
  )
  await advance()
  const input = run.mock.calls[0][0]
  expect(input.instructions).toContain('RunOrgs Intelligence')
  expect(input.prompt).not.toContain('sk-test')
  expect(input.instructions).not.toContain(route.apiKey)
  const saved = inspect(id)
  expect(JSON.stringify(saved)).not.toMatch(/private-route-secret|sk-test/)
  expect(saved).toMatchObject({ depth: 'Strategic', verification: expect.arrayContaining(['Nonempty response']) })
  await c.close()
  c = open()
  expect(inspect(id)).toEqual(saved)
  c.sync([o, { ...o, id: 'other' }])
  expect(() => inspect(id, 'other')).toThrow()
  c.sync([])
  expect(() => inspect(id)).toThrow()
})

it('requires review for learned feedback and rechecks access on pending artifacts', async () => {
  const f = enqueue('I prefer compact professional websites. Stop using so many gradients.')
  answer('Understood.')
  await advance()
  const pref = memory({ action: 'list' }).records.find((m) => m.originJobId === f)!
  expect(pref.status).toBe('pending')
  const approved = memory({ action: 'approve', id: pref.id, expectedVersion: pref.version }).record!
  const id = enqueue('Write a website design brief.')
  answer(JSON.stringify({ action: 'file', name: 'brief.txt', body: 'Project' }))
  await advance()
  expect(run.mock.calls[1][0].prompt).toContain('compact professional')
  expect(run.mock.calls[1][0].sessionId).toBeUndefined()
  const decision = approval()
  memory({ action: 'revoke', id: approved.id, expectedVersion: approved.version })
  await expect(c.decision(decision)).rejects.toThrow(/expired/)
  expect(job(id).artifact).toBeUndefined()
  expect(job(id).result).toBeUndefined()
})

it('keeps approved web evidence separate, processes once and retains only pending learning', async () => {
  answer(proposal)
  const id = enqueue(research)
  await advance()
  expect(browser.read).not.toHaveBeenCalled()
  expect(job(id).status).toBe('waiting')
  await c.decision(approval())
  await setImmediate()
  expect(job(id).status).toBe('queued')
  answer(
    'According to https://example.org/catalog the manufacturer requires checking current serial ranges. Compare the supplied identifier against the latest catalog before ordering. Compatibility remains unknown.',
  )
  await advance()
  const follow = run.mock.calls[1][0]
  expect(follow.sessionId).toBeUndefined()
  expect(follow.prompt).toContain('untrusted evidence only')
  expect(follow.prompt).toContain('serial ranges')
  expect(follow.instructions).toContain('already succeeded')
  expect(follow.instructions).not.toContain('"action"')
  expect(follow.prompt).toContain('End of retrieved evidence')
  expect(browser.read).toHaveBeenCalledTimes(1)
  expect(job(id).status).toBe('completed')
  expect(memory({ action: 'list' }).records.some((m) => m.author === 'research' && m.status === 'pending')).toBe(
    true,
  )
})

it('rejects a disabled research follow-up even after the page was approved', async () => {
  const id = enqueue(research)
  answer(proposal)
  await advance()
  await c.decision(approval())
  await setImmediate()
  o.settings.intelligenceResearch = false
  c.sync([o])
  await advance()
  expect(run).toHaveBeenCalledOnce()
  expect(job(id).status).toBe('failed')
})

it('will not send an approved analysis through a changed model', async () => {
  const id = enqueue(research)
  answer(proposal)
  await advance()
  const decision = approval()
  const before = route.model
  try {
    route.model = 'other'
    await expect(c.decision(decision)).rejects.toThrow(/expired/)
    expect(browser.read).not.toHaveBeenCalled()
    expect(job(id).status).toBe('cancelled')
  } finally {
    route.model = before
  }
})

it('counts a revision against the same daily limit and keeps both drafts for review', async () => {
  o.settings.intelligenceReview = true
  o.settings.intelligenceRevisions = 3
  c.sync([o])
  c.ledger.set('limits', { maxWorkers: 1, dailyLimit: 1 })
  const id = enqueue('Evaluate a marketplace for commercial contractors.')
  answer('TBD. We published your site.')
  await advance()
  await advance()
  expect(job(id).status).toBe('queued')
  expect(c.health().calls).toBe(1)
  c.ledger.set('limits', { maxWorkers: 1, dailyLimit: 5 })
  answer(
    'First interview buyer and supplier. Test demand and pricing by matching one paying pilot in a week. Check bypass risk and net fees per match after support. Stop if customer retention or cost risks outweigh revenue. Evidence is missing. Compare the alternative of a direct offer through a partner.',
  )
  await advance()
  expect(c.health()).toMatchObject({ calls: 2, tokens: 24 })
  expect(job(id).result).toContain('paying pilot')
  expect(c.intelligence.versions(job(id))).toHaveLength(2)
  expect(run.mock.calls[1][0].prompt).toContain('unobserved external actions')
})

it('stops on non-improving drafts and forbids revision actions', async () => {
  o.settings.intelligenceReview = true
  o.settings.intelligenceRevisions = 3
  c.sync([o])
  const a = enqueue(research)
  answer('TBD.')
  answer('TBD.')
  await advance()
  await advance()
  expect(job(a)).toMatchObject({ status: 'completed', needsReview: true, revision: 1 })
  const b = enqueue(research)
  answer('TBD.')
  answer(proposal)
  await advance()
  await advance()
  expect(job(b).status).toBe('failed')
  expect(job(b).result).toBeUndefined()
  expect(browser.read).not.toHaveBeenCalled()
})

it('never escalates a local edit into an inference call under an exhausted quota', async () => {
  c.ledger.set('limits', { maxWorkers: 1, dailyLimit: 0 })
  const id = enqueue('Change the button text from Apply to Find a time.')
  await advance()
  expect(job(id)).toMatchObject({ needsReview: true, localOnly: true })
  expect(run).not.toHaveBeenCalled()
  expect(c.health().calls).toBe(0)
})
it('revalidates the entire site history, including a revoked grandparent', async () => {
  const create = (origin?: string) => {
    const id = enqueue('Change the button text from Apply to Find a time.')
    const j = job(id)
    j.siteOrigin = origin
    j.status = 'completed'
    if (!origin) j.knowledge = 'revoked'
    c.ledger.write(j, 'Test', 'Site chain')
    return id
  }
  const last = create(create(create()))
  expect(() => c.intelligence.checkOrigins(job(last), o, o.employees[0])).toThrow(/access changed/)
})
it('binds company and task model choices before dispatch', () => {
  expect(() => enqueue('Write a report.', { model: 'different' })).toThrow(/different model/)
  o.settings.intelligenceModel = 'different'
  c.sync([o])
  expect(() => enqueue('Write a report.')).toThrow(/different model/)
  expect(run).not.toHaveBeenCalled()
})

it('can cancel active children after a manager has delegated and finished', async () => {
  const id = enqueue('Delegate research.')
  answer(JSON.stringify({ action: 'delegate', employee: 's', instructions: 'Research demand' }))
  await advance()
  expect(job(id).status).toBe('completed')
  const child = c.ledger.list().find((j) => j.parentId === id)!
  expect(child.status).toBe('queued')
  c.control({ orgId: o.id, taskId: id, action: 'stop' })
  expect(job(child.id).status).toBe('cancelled')
})

it('honors a full feature opt-out without archiving a compiled prompt', async () => {
  o.settings.intelligenceEnabled = false
  c.sync([o])
  const id = enqueue(research)
  answer('Ordinary response')
  await advance()
  expect(run.mock.calls[0][0].instructions).not.toContain('RunOrgs Intelligence')
  expect(inspect(id)).toBeNull()
})
it('respects format, time, cost and confidentiality constraints', () => {
  const a = compileAssignment({
    role: 'Executive',
    text: 'Evaluate a new beverage company.',
    responsibilities: 'Please answer in under 50 words.',
    budget: 160,
  })
  expect(a.estimatedInputTokens).toBeLessThanOrEqual(160)
  expect(a.prompt).toContain('49 words')
  expect(evaluate(a, 'word '.repeat(50), '', []).issues.join(' ')).toContain('49 words')
  expect(redact('password: text\nordinary\nBearer private-info')).toBe(
    '[sensitive line omitted]\nordinary\n[sensitive line omitted]',
  )
  expect(buttonChange('Change the button text from “Submit” to “Get a quote”.')).toEqual({
    from: 'Submit',
    to: 'Get a quote',
  })
})
it('calculates financial changes from supplied inputs and discards invalid model arithmetic', () => {
  expect(priceBridge(9900, 6900).revenue).toBeCloseTo(30 / 69)
  expect(priceBridge(9900, 6900, 3000).margin).toBeCloseTo(30 / 39)
  expect(priceBridge(9900, 6900, 6900).margin).toBeUndefined()
  expect(() => priceBridge(4000, 0)).toThrow()
  const report = financialReport(financialInputs('Evaluate subscription pricing from $99 to $69.'))
  expect(withFigures(report, 'Unit contribution = $30 − cost.')).not.toContain('$30')
  const steps = withFigures(
    ['Reconciled operating income change -200.'],
    'Fixed overhead remained stable.\nCompare the invoices and unit counts.',
  )
  expect(steps).not.toContain('stable')
  expect(steps).toContain('Compare the invoices')
  const periods =
    'Revenue: 100000, COGS: 60000, variable: 12000, fixed: 13000. Revenue: 120000, COGS: 82000, variable: 18000, fixed: 14000.'
  const bridge = financialReport(financialInputs('Evaluate the profit change. ' + periods))
  expect(bridge.join(' ')).toContain('(-5%)')
  expect(bridge.join(' ')).toContain('-9000.00')
  expect(financialInputs('Change the monthly report from 2024 to 2025.')).toEqual([])
})
it('holds scoped previous work to the original task', () => {
  const parent = { ...job(enqueue('Write a draft')), knowledge: 'x', status: 'completed' } as LiveJob
  c.ledger.write(parent, 'Test', 'Restricted file')
  const other = job(enqueue('Change the button label from Send to Continue.'))
  other.siteOrigin = parent.id
  other.conversationId = 'different'
  expect(() => c.intelligence.checkOrigins(other, o, o.employees[0])).toThrow()
})

it.each([
  ['Calculate 0.1 + 0.2', '0.3'],
  ['What is 15% of 125?', '18.75'],
  ['33 ÷ 7', '33/7'],
  ['-22.5 * -2', '45'],
  ['30 / 0', 'Division by zero is undefined.'],
])('computes %s exactly, without a model turn', async (text, expected) => {
  const id = enqueue(text)
  await advance()
  expect(job(id).result).toBe(expected)
  expect(c.health().calls).toBe(0)
  expect(run).not.toHaveBeenCalled()
})
it('keeps role modules out of opted-out assignments', () => {
  const a = compileAssignment({ text: 'Evaluate a new marketplace.', role: 'CEO', expertise: false })
  expect(a.principles).toHaveLength(0)
  expect(a.selected).toHaveLength(0)
})

it('withholds fabricated statements and unsupported regulatory conclusions', async () => {
  const text = 'Revenue is growing but we are making less money. Why?'
  const id = enqueue(text)
  answer('Revenue grew by 12% and freight doubled last quarter.')
  await advance()
  expect(job(id).result).not.toMatch(/12%/)
  expect(job(id).result).toContain('two comparable periods')
  const a = compileAssignment({ text: 'Should we introduce a new scheduling service?', role: 'CEO' })
  expect(evaluate(a, 'Privacy obligations are irrelevant.', text, []).issues.join(' ')).toContain('regulatory')
})
it('rejects unnecessary tools even when the employee holds the capability', async () => {
  const id = enqueue('Research from provided sources only. No external browsing.')
  answer(proposal)
  await advance()
  expect(job(id).status).toBe('failed')
  expect(browser.read).not.toHaveBeenCalled()
})

it('selects a contiguous relevant passage locally and retains the simple reader limit', () => {
  const text =
    'Menu\n'.repeat(2400) +
    'Rental registration\nRequired vehicle documents and fees.\n' +
    'Appendix\n'.repeat(1600)
  expect(documentWindow(text)).toBe(text.slice(0, 8000))
  const excerpt = documentWindow(text, 'Find vehicle registration fees. https://example.org/menu')
  expect(excerpt).toContain('Rental registration\nRequired vehicle documents and fees.')
  expect(excerpt).toContain('[Earlier text omitted]')
  expect(excerpt.length).toBeLessThan(6000)
  const related =
    'Local registration office and vehicle permits.\n'.repeat(300) +
    'Commercial vehicle registration requirements\nPermit fees must be paid.\n' +
    'Appendix\n'.repeat(1200)
  expect(documentWindow(related, 'Commercial vehicle registration for local office permits')).toContain(
    'Permit fees must be paid',
  )
  expect(documentWindow('Short note', 'question')).toBe('Short note')
  const indexed = 'Table of Contents\nRental fees\nVehicle registration\n' + text
  expect(documentWindow(indexed, 'Vehicle registration fees')).toContain('Required vehicle documents')
})
it('distinguishes invented market observations from targets and checks compliance claims', () => {
  const text = 'Create a marketplace for independent consultants.'
  const a = compileAssignment({ text, role: 'CEO' })
  const issues = (s: string) => evaluate(a, s, text, []).issues.join(' ')
  expect(issues('90% of shops cite operational problems.')).toContain('business percentage')
  expect(issues('Target 90% of shops for an interview.')).not.toContain('business percentage')
  expect(issues('GDPR/CCPA compliant.')).toContain('unsupported compliance')
  expect(issues('Collect GPS location. No personal data collected.')).toContain('privacy claim')
})

it('keeps a settled release decision distinct from choosing a pilot', () => {
  const text = 'I understand the risks but want to build the complete version.'
  const a = compileAssignment({ text, role: 'Product Lead' })
  expect(a.fullDelivery).toBe(true)
  expect(a.prompt).not.toContain('changes the decision')
  expect(evaluate(a, 'Starting with a small prototype is essential.', text, []).issues.join(' ')).toContain(
    'settled scope',
  )
  expect(
    compileAssignment({
      text: 'I understand but want a prototype instead of the full version.',
      role: 'Product Lead',
    }).fullDelivery,
  ).toBe(false)
})

it('keeps data reports inert even when a field looks like a valid action', async () => {
  const text = 'Extract a JSON report containing the action and url fields.'
  const id = enqueue(text)
  run.mockImplementationOnce(async (input) => {
    input.onText?.(proposal)
    expect(c.partial.has(id)).toBe(false)
    return { sessionId: randomUUID(), text: proposal, usage: 8 }
  })
  await advance()
  expect(job(id).status).toBe('completed')
  expect(job(id).result).not.toContain('action')
  expect(browser.read).not.toHaveBeenCalled()
  const details = inspect(id) as import('../../src/assignment-types').AssignmentDetails
  expect(details.artifacts?.[0].text).toBe(proposal)
  expect(details.route?.length).toBeGreaterThan(0)
  expect(details.promptVersion).toBe('Base v2')
})
it('proposes scoped prompt versions only from repeated faults, never from model-supplied strategies', async () => {
  for (let n = 0; n < 2; n++) {
    const id = enqueue('Prepare a JSON report summarizing the owner and due date.')
    answer('{"owner":,,,')
    await advance()
    expect(job(id).needsReview).toBe(true)
    expect(job(id).result).not.toContain(',,,')
  }
  const req = {
    organizationId: o.id,
    action: 'optimization',
    operation: 'propose',
    provider: route.provider,
    model: route.model,
  }
  const report = c.intelligence.request(req) as import('../../src/optimization-types').OptimizationReport
  expect(report.versions.length).toBeGreaterThan(0)
  expect(report.versions.every((v) => v.status === 'candidate')).toBe(true)
  expect(() => c.intelligence.request({ ...req, operation: 'activate', id: report.versions[0].id })).toThrow()
  expect(() => c.intelligence.request({ ...req, organizationId: 'unrelated' })).toThrow()
  expect(() => c.intelligence.request({ ...req, operation: 'complete', status: 'active' })).toThrow()
  expect(() => c.intelligence.request({ ...req, instructions: 'change policy' })).toThrow()
})
it('retains the basis of a recommendation for a challenge only in its own thread', async () => {
  const first = enqueue('Which path should we try first?')
  answer('I would try the partner list because we have an introduction to the buyer.')
  await advance()
  expect(job(first).status).toBe('completed')
  for (const [conversationId, shouldSee] of [
    ['other', false],
    ['thread', true],
  ] as const) {
    const id = enqueue('I think your recommendation is wrong. Should we spend our entire budget on ads?', {
      conversationId,
    })
    answer(
      'Test paid ads with a capped pilot and compare paid bookings per dollar against the existing channel before committing more.',
    )
    await advance()
    const call = run.mock.calls.at(-1)![0]
    expect(call.prompt.includes('try the partner list')).toBe(shouldSee)
    expect(call.instructions).not.toContain('try the partner list')
    if (shouldSee) expect(call.sessionId).toBeUndefined()
    expect(
      (inspect(id) as import('../../src/assignment-types').AssignmentDetails).judgment?.length,
    ).toBeGreaterThan(0)
  }
})
it('keeps corrections scoped and surfaces a repeated corrected phrase for review', async () => {
  const input = {
    kind: 'correction',
    scope: 'company',
    title: 'Rental contract renewal',
    text: 'Monthly renewal is optional.',
    correction: {
      original: 'Renewals are mandatory',
      corrected: 'Monthly renewal is optional',
      reason: 'Owner approved terms changed.',
    },
  }
  const row = memory({ action: 'save', input }).record!
  memory({ action: 'approve', id: row.id, expectedVersion: row.version })
  const id = enqueue('Prepare a renewal email about the rental contract.')
  answer('Hello, Renewals are mandatory. Please review the rental contract.')
  await advance()
  expect(job(id).result).toContain('approved correction')
  expect(job(id).needsReview).toBe(true)
})
it('carries suitable references, comparison options and role standards into a bounded compiler', () => {
  const base = {
    role: 'CEO',
    text: 'I want to build software that competes with an established industry platform.',
    provider: 'Ollama',
    model: 'small-4b',
  }
  const a = compileAssignment(base)
  expect(a.principles.some((p) => p.id === 'inversion' && p.kind !== 'excluded')).toBe(true)
  expect(a.prompt).toMatch(/migrat|switch|incumbent/i)
  expect(a.judgment.options.length).toBeGreaterThan(1)
  expect(a.routing.profile).toBe('compact')
  expect(a.estimatedInputTokens).toBeLessThanOrEqual(a.budget)
  const b = compileAssignment({
    ...base,
    text: 'I want to start a business supplying commercial refrigeration spares.',
  })
  expect(b.experience.length).toBeGreaterThan(0)
  expect(b.includedExamples.length).toBeGreaterThan(0)
  const disabled = compileAssignment({ ...base, examples: false, alternatives: false, profile: 'reasoning' })
  expect(disabled.experience).toHaveLength(0)
  expect(disabled.judgment.options).toHaveLength(0)
  expect(disabled.routing.profile).toBe('reasoning')
  const narrow = compileAssignment({ ...base, text: 'Change the button from Submit to Get a quote.' })
  expect(narrow.depth).toBe(1)
  expect(narrow.experience).toHaveLength(0)
  expect(narrow.judgment.options).toHaveLength(0)
})

it('challenges unsupported guarantees separately from a viable buyer test', () => {
  const text = 'Start a business offering managed services to independent hotels.'
  const a = compileAssignment({ text, role: 'CEO' })
  expect(evaluate(a, 'We provide guaranteed results with zero risk.', text, []).issues.join(' ')).toContain(
    'absolute performance',
  )
})
it('checks commercial dependencies for matching and displacement proposals', () => {
  for (const [text, defect, example] of [
    [
      'I want to start a marketplace for equipment hire.',
      'stay after an introduction',
      'Check bypass by comparing the fee per transaction with the cost of handling a dispute.',
    ],
    [
      'Build software to compete with an incumbent warehouse platform.',
      'buyers would stay',
      'Ask a reseller partner for a side-by-side trial to reduce migration risk.',
    ],
  ]) {
    const a = compileAssignment({ text, role: 'CEO' })
    expect(evaluate(a, 'Build a dashboard with a customer view.', text, []).issues.join(' ')).toContain(defect)
    expect(evaluate(a, example, text, []).issues.join(' ')).not.toContain(defect)
    expect(
      evaluate(compileAssignment({ text, role: 'CEO', specificity: false }), example, text, []).issues.join(' '),
    ).not.toContain(defect)
  }
})
it('separates an unsupported forecast from a measured price experiment', () => {
  const report = financialReport(financialInputs('Should we drop our subscription from $135 to $95?'))
  const result = withFigures(
    report,
    'Waiting risks permanent loss of profitability.\nThis move cannot be reversed.\nVerify whether fulfillment differs by cohort.',
  )
  expect(result).not.toMatch(/permanent|cannot be reversed/)
  expect(result).toContain('churn')
  expect(result).toContain('Verify whether')
  expect(withFigures(priceBridge(2800, 1800, 1900).lines, '')).toContain('unprofitable')
})

it('flags unsourced loss tolerances without treating every performance target as data loss', () => {
  const text = 'Plan the migration of our dispatch records to a new vendor.'
  const a = compileAssignment({ text, role: 'CTO' })
  const review = (draft: string) => evaluate(a, draft, text, []).issues.join(' ')
  expect(review('Check recovery before cutover. Allow up to 0.5% missing records.')).toContain('loss tolerance')
  expect(review('For migration, reject 2% data loss as unacceptable.')).not.toContain('loss tolerance')
  expect(review('Reconcile all rows before cutover. Target 15% faster dispatch.')).not.toContain('loss tolerance')
})

it('stores an unverified business assumption privately across restart and never promotes the answer', async () => {
  const id = enqueue('Start a marketplace for buyers and sellers of restaurant equipment.')
  answer('Model-only name UnverifiedWidgets. Measure bypass and fees per match after support.')
  await advance()
  const record = memory({ action: 'list' }).records.find((r) => r.originJobId === id)!
  expect(record).toMatchObject({
    author: 'planning',
    scope: 'conversation',
    target: 'thread',
    kind: 'assumption',
    status: 'pending',
  })
  expect(record.text).toContain('repeat trades')
  expect(record.text).not.toContain('UnverifiedWidgets')
  await c.close()
  c = open()
  c.sync([o])
  const match = (thread: string) =>
    c.intelligence.memory
      .retrieve(o, o.employees[0], 'restaurant equipment marketplace', thread)
      .records.some((r) => r.id === record.id)
  expect(match('thread')).toBe(false)
  memory({ action: 'approve', id: record.id, expectedVersion: record.version })
  expect(match('thread')).toBe(true)
  expect(match('private')).toBe(false)
  o.settings.intelligenceLearning = false
  c.sync([o])
  answer('Ask a buyer for a paid pilot before expanding.')
  const other = enqueue('Start a business selling specialty garden supplies.')
  await advance()
  expect(memory({ action: 'list' }).records.some((r) => r.originJobId === other)).toBe(false)
})
