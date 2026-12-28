import { describe, it, expect } from 'vitest'
import type { MemoryRecord } from '../../intelligence-types'
import { org as validate } from '../../../electron/validate'
import { createFoundedOrganization } from './domain'
import { evidenceStatus, interpret } from './plan'
import { suggestEmployee } from './roles'
import { catalog } from './catalog'
import { install, readPackage, seal, uninstall, validateInstall } from './packages'
import { kitSchema } from './schema'

const idea =
  'I want to create an AI receptionist business for independent dental offices. I have $1,000 and one hour a day available.'
const company = () =>
  createFoundedOrganization({
    idea,
    name: 'Owner test',
    market: 'South Florida',
    goal: 'Validate demand and acquire five paying customers.',
    risk: 'Low',
  })

describe('Founder planning', () => {
  it('extracts explicit constraints and allows owner corrections', () => {
    expect(interpret({ idea })).toMatchObject({
      customer: 'independent dental offices',
      capital: 1000,
      hoursPerDay: 1,
      kitId: 'receptionist',
    })
    expect(interpret({ idea, capital: 0, customer: 'Testing', hoursPerDay: 2 })).toMatchObject({
      customer: 'Testing',
      capital: 0,
      hoursPerDay: 2,
    })
    expect(interpret({ idea: 'A service for carpenters in Chicago. Monthly budget $127.50.' })).toMatchObject({
      customer: 'carpenters',
      market: 'Chicago',
      monthlyBudget: 127.5,
      kitId: 'custom',
    })
    expect(
      interpret({ idea: 'Software that helps small contractors discover government contracts.' }),
    ).toMatchObject({ customer: 'small contractors', kitId: 'government' })
    expect(interpret({ idea: 'An offer for makers worth $99.' }).capital).toBeUndefined()
    expect(() => interpret({ idea, hoursPerDay: 25 })).toThrow()
  })
  it('creates real supervised staff with empty private threads and no queued actions', () => {
    const org = company(),
      p = org.founder!
    expect(validate.safeParse(org).success).toBe(true)
    expect(org.settings).toMatchObject({
      execution: 'hermes',
      spendingEnabled: false,
      maxTransaction: 0,
      approveCommunications: true,
      approvePurchases: true,
      businessView: 'founder',
    })
    expect(org.demo).toBe(false)
    expect(org.employees.map((e) => e.role)).toEqual([
      'Chief Executive Officer',
      'Research Analyst',
      'Call Flow Specialist',
    ])
    const [head, ...reports] = org.employees
    expect(reports.every((e) => e.managerId === head.id)).toBe(true)
    expect(head.profile?.intelligencePacks).toEqual(['ceo'])
    expect(
      org.employees.every(
        (e) =>
          e.permissions?.spending === false &&
          e.profile?.desktopMode === 'automatic' &&
          e.schedule === 'On demand',
      ),
    ).toBe(true)
    expect(org.conversations).toHaveLength(3)
    expect(org.tasks.concat()).toEqual([])
    expect([
      ...org.approvals,
      ...org.computers,
      ...org.vault,
      ...org.integrations,
      ...org.conversations.flatMap((c) => c.messages),
    ]).toEqual([])
    expect(p.assignments[0].instructions).toContain('South Florida')
    expect(p.assignments[0].instructions).toContain('1000 USD')
    expect(p.assignments[0].employeeId).toBe(head.id)
    expect(
      p.milestones.every((m) => org.objectives.some((o) => o.id === m.id && o.parentId === org.objectives[0].id)),
    ).toBe(true)
    expect(p.assumptions.every((a) => a.status === 'unverified' && !a.evidence.length)).toBe(true)
  })
  it('creates industry-specific and arbitrary supervised roles from outcomes', () => {
    const hire = suggestEmployee(
      'I need someone to identify local companies and prepare personalized outreach.',
      [],
    )
    expect(hire.role).toBe('Business Development Analyst')
    expect(hire.profile?.applications).toContain('CRM')
    expect(suggestEmployee('Refrigeration component sourcing specialist', []).profile?.intelligencePacks).toEqual([
      'product-sourcing-coordinator',
    ])
    expect(suggestEmployee('I need a commercial insurance analyst', []).profile?.escalation).toContain(
      'qualified human',
    )
    const custom = suggestEmployee('Orchid propagation scientist', [])
    expect(custom.role).toBe('Orchid Propagation Scientist')
    expect(custom.profile?.initialAssignment).toContain('Orchid propagation scientist')
  })
  it('does not turn assumptions, contrary records or expired versions into verified facts', () => {
    const a = company().founder!.assumptions[0]
    const r: MemoryRecord = {
      id: 'r',
      version: 1,
      title: 'Evidence',
      scope: 'company',
      kind: 'observation',
      source: 'Owner observation',
      text: 'Test',
      verifiedAt: 1,
      evidence: { summary: 'Review' },
      author: 'owner',
      created: 1,
      updated: 1,
      status: 'approved',
      conflicts: [],
    }
    expect(evidenceStatus({ ...a, status: 'supported' }, [])).toBe('unverified')
    const linked = { ...a, evidence: ['r@1'] }
    expect(evidenceStatus(linked, [r])).toBe('partially-supported')
    expect(evidenceStatus({ ...linked, status: 'supported' }, [r])).toBe('supported')
    for (const patch of [
      { kind: 'assumption' as const },
      { status: 'revoked' as const },
      { expiresAt: 1 },
      { version: 2 },
      { scope: 'department' as const },
    ])
      expect(evidenceStatus(linked, [{ ...r, ...patch }])).toBe('outdated')
    expect(evidenceStatus({ ...linked, contraryEvidence: ['s@1'] }, [r, { ...r, id: 's' }])).toBe('inconclusive')
  })
})

describe('Public kit exchange', () => {
  it('round trips all twelve kits without copying company data', async () => {
    expect(catalog).toHaveLength(12)
    for (const row of catalog) {
      const kit = await seal(row.manifest)
      validateInstall(kit, [])
      const saved = JSON.stringify(kit)
      expect(await readPackage(saved)).toEqual(kit)
      expect(saved).not.toContain('Owner test')
      expect(saved).not.toContain(idea)
    }
  })
  it('rejects altered, retyped, secret-bearing, executable, oversized and incompatible manifests', async () => {
    const kit = await seal(catalog[0].manifest)
    await expect(readPackage(JSON.stringify({ ...kit, name: 'Changed' }))).rejects.toThrow(/checksum/)
    for (const patch of [
      { credentials: 'bad' },
      { author: 'owner@example.com' },
      { name: '<script>' },
      { id: '../bad' },
      { version: 'latest' },
      { permissions: ['shell'] },
    ])
      expect(kitSchema.safeParse({ ...kit, ...patch }).success).toBe(false)
    await expect(readPackage(' '.repeat(65537))).rejects.toThrow(/64 KB/)
    expect(() => validateInstall({ ...kit, minimumRuntime: '1.0.0' }, [])).toThrow(/Requires/)
    expect(() => validateInstall({ ...kit, tests: [{ requires: 'employee', minimum: 20 }] }, [])).toThrow(
      /component/,
    )
  })
  it('checks pinned dependencies both ways on install, rollback and removal', async () => {
    const plan = company().founder!,
      kit = await seal(catalog[1].manifest)
    const next = await seal({ ...catalog[1].manifest, version: '1.0.1' })
    const dependent = await seal({ ...catalog[2].manifest, dependencies: [{ id: kit.id, version: kit.version }] })
    expect(() => install(plan, dependent)).toThrow(/requires/)
    install(plan, kit)
    install(plan, dependent)
    expect(() => uninstall(plan, kit.id)).toThrow(/Remove/)
    expect(() => install(plan, next)).toThrow(/requires/)
    uninstall(plan, dependent.id)
    install(plan, next)
    expect(plan.previous[0]).toEqual(kit)
    install(plan, kit, true)
    expect(plan.kits).toEqual([kit])
    expect(plan.previous).toEqual([next])
    expect(() => install(plan, { ...next, source: 'Unknown' })).toThrow(/source/)
    expect(() => install(plan, { ...next, dependencies: [{ id: next.id, version: next.version }] })).toThrow(
      /Circular/,
    )
  })
})
