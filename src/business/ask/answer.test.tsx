// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { newOrg } from '../../model'
import { blank, useApp } from '../../store'
import { generateApp } from '../apps/templates'
import type { AppRow } from '../apps/schema'
import type { Expense } from '../finance/schema'
import { askCompany } from './answer'
import { Ask } from '../Ask'

vi.mock('../../storage', () => ({ repo: { save: async () => {} } }))
afterEach(cleanup)

function fixture() {
  const o = newOrg('North')
  o.employees.push({ id: 's', name: 'Jo', role: 'Buyer', department: 'Operations', status: 'Working' })
  o.tasks.push({
    id: 'job',
    title: 'Compare suppliers',
    employeeId: 's',
    status: 'Blocked',
    files: ['f', 'hidden'],
    conversationId: 'c',
    data: { report: 'RESTRICTED' },
  })
  o.files.push(
    { id: 'f', name: 'Terms.pdf', content: 'RESTRICTED' },
    { id: 'hidden', name: 'RESTRICTED', parentId: 'parent' },
    { id: 'parent', name: 'Internal', type: 'folder', data: { scope: 'Selected employees' } },
  )
  o.objectives.push({ id: 'obj', name: 'Supply chain', data: { tasks: ['job'] } })
  o.conversations.push({
    id: 'c',
    title: 'Buying',
    members: ['s'],
    messages: [{ id: 'message', sender: 's', text: 'RESTRICTED', at: 0 }],
  })
  o.approvals.push({
    id: 'd',
    employeeId: 's',
    type: 'Spending',
    title: 'Supplier integration',
    taskId: 'job',
    decision: 'Declined · Minimum order too high',
    reason: 'RESTRICTED',
    status: 'Declined',
    at: 1,
  })
  return o
}
it('follows direct links both ways while keeping private content and hidden links out', () => {
  const o = fixture()
  o.conversations.push({ id: 'foreign', title: 'RESTRICTED', sourceId: 'somewhere', members: [], messages: [] })
  o.tasks.push(
    { ...o.tasks[0], id: 'other', title: 'RESTRICTED', conversationId: 'foreign' },
    { ...o.tasks[0], id: 'tool', title: '{"action":"RESTRICTED"}' },
  )
  o.approvals.push({ ...o.approvals[0], id: 'v', title: 'RESTRICTED', type: 'Vault' })
  o.vault.push({ id: 'entry', name: 'RESTRICTED' })
  o.knowledge.push({ id: 'doc', name: 'RESTRICTED' })
  const answer = askCompany(o, 'Which departments are blocked?')
  expect(answer.summary).toContain('Operations · 1')
  expect(answer.citations.map((c) => c.kind)).toEqual(['task', 'conversation', 'file', 'objective', 'approval'])
  expect(JSON.stringify(answer)).not.toMatch(/RESTRICTED|hidden/)
  expect(askCompany(o, 'RESTRICTED').citations).toHaveLength(0)
})
it('distinguishes a recorded note from the request rationale and pending work', () => {
  const o = fixture(),
    q = 'Why did we decide against integrating with that supplier?'
  expect(askCompany(o, q).citations[0].detail).toContain('Minimum order too high')
  o.approvals[0].decision = 'Declined'
  expect(askCompany(o, q).summary).toMatch(/No rationale/)
  o.approvals[0].status = 'Pending'
  expect(askCompany(o, q).citations).toHaveLength(0)
})
it('separates posted net spending from estimates and missing months', () => {
  const o = fixture()
  const base: Expense = {
    kind: 'expense',
    id: 'a',
    organizationId: o.id,
    provider: 'Jo',
    segment: 'Ops',
    category: 'Storage',
    measurement: 'confirmed',
    amount: 1000,
    recordedAt: '2026-01-01T00:00:00Z',
    occurredAt: '2026-01-01T00:00:00Z',
    currency: 'USD',
    sourceReference: 'R1',
    assignmentId: 'job',
  }
  const b = { ...base, id: 'b', amount: 2250, occurredAt: '2026-04-01T00:00:00Z' }
  o.finance = {
    entries: [
      base,
      b,
      { ...b, id: 'refund', refundOf: 'b', amount: 135 },
      { ...b, id: 'direct', category: 'Direct costs' },
      { ...b, id: 'estimate', measurement: 'estimated' },
      { ...b, id: 'other', organizationId: 'another' },
    ],
  }
  const a = askCompany(o, 'What caused operating expenses to increase?')
  expect(a.summary).toContain('$21.15 (+$11.15)')
  expect(a.citations.map((c) => c.id)).toEqual(['a', 'b', 'refund', 'job'])
  expect(askCompany(o, 'Operating expenses in 2026-02').summary).toMatch(/Insufficient/)
  expect(askCompany(o, 'Operating expenses in January').summary).toMatch(/Insufficient/)
})
it('includes high-impact hypotheses and dependent projects without importing evidence text', () => {
  const o = fixture()
  const item = {
    id: '1',
    organizationId: o.id,
    statement: 'Each job takes one hour',
    category: 'Cost',
    impact: 'high' as const,
    status: 'unverified' as const,
    evidence: ['RESTRICTED'],
    contraryEvidence: [],
    verificationMethod: 'Time five jobs',
    dependentObjectives: ['obj'],
  }
  o.founder = {
    assumptions: [item, { ...item, id: '2', organizationId: 'other' }, { ...item, id: '3', impact: 'low' }],
    brief: { idea: 'Tester' },
    kits: [],
    previous: [],
    milestones: [],
    assignments: [],
    assessment: [],
  }
  const a = askCompany(o, 'What important assumptions remain unverified?')
  expect(a.citations.map((c) => c.id)).toEqual(['1', 'obj'])
  expect(JSON.stringify(a)).not.toContain('RESTRICTED')
})
function crm(prompt = 'CRM') {
  const o = fixture(),
    app = generateApp({ organizationId: o.id, actorId: 'owner', employeeIds: [] }, prompt)
  app.status = 'active'
  o.apps = { version: 1, items: [app] }
  const table = (key: string) => app.tables.find((t) => t.id === key)!
  return { o, app, table }
}
const row = (id: string, values: Record<string, string>): AppRow => ({
  id,
  values: { name: id, ...values },
  updatedBy: 'owner',
  updatedAt: 0,
})
it('checks quote and customer keys and distinguishes open work from completion', () => {
  const { o, table, app } = crm()
  const q = 'Which proposals have no follow-up?'
  table('customers').rows = [row('A', {}), row('B', {})]
  table('quotes').rows = ['P1', 'P2', 'P3'].map((id) => row(id, { customer: 'A', status: 'Sent' }))
  table('followups').rows = [
    row('f', { customer: 'A', quote: 'P1', status: 'Done' }),
    row('g', { customer: 'B', quote: 'P2', status: 'Done' }),
    row('h', { customer: 'A', quote: 'P3', status: 'Open' }),
  ]
  expect(askCompany(o, q).summary).toMatch(/2 of 3.*1 of those/)
  table('jobs').rows = [
    row('Delivery', { customer: 'A', status: 'In progress' }),
    row('Rental', { customer: 'A', status: 'Complete' }),
  ]
  expect(askCompany(o, 'customer promises').summary).toMatch(/1 of 2/)
  app.permissions = [{ employeeId: 's', access: 'read' }]
  expect(askCompany(o, q).citations).toHaveLength(0)
  app.permissions = []
  app.organizationId = 'foreign'
  expect(askCompany(o, q).citations).toHaveLength(0)
})
it('groups actual minutes and distinct requesting customers, never ticket counts as duration', () => {
  const { o, table } = crm('Support')
  const t = table('tickets')
  t.fields.push(
    { id: 'n', name: 'Customer', type: 'text' },
    { id: 'f', name: 'Requested feature', type: 'text' },
    { id: 'mins', name: 'Support minutes', type: 'number' },
  )
  t.rows = [
    row('a', { n: 'Buyer', f: 'PDF', mins: '5.25' }),
    row('b', { n: 'Buyer', f: 'PDF', mins: '1' }),
    row('c', { n: 'Other', f: 'PDF', mins: '6' }),
  ]
  expect(askCompany(o, 'Most support time').summary).toContain('Buyer · 6.25 min')
  expect(askCompany(o, 'Repeated feature requests').summary).toContain('PDF · 2 customers')
  t.fields.pop()
  expect(askCompany(o, 'Most support time').summary).toMatch(/Insufficient/)
})
it('computes a closed opportunity denominator', () => {
  const { o, table } = crm()
  const t = table('opportunities')
  t.fields.push({ id: 'f', name: 'Sales approach', type: 'text' })
  t.rows = ['Won', 'Lost', 'Negotiation'].map((status) => row(status, { status, f: 'Referral' }))
  expect(askCompany(o, 'Best sales approach').summary).toContain('1/2 (50.0%)')
})
it('opens a linked file, clears on company switch and unmounts on lock', () => {
  const o = fixture(),
    b = newOrg('South')
  const ws = { ...blank(), ready: true, active: o.id, tabs: [o.id, b.id], orgs: [o, b] }
  useApp.setState({ ws, locked: false, loaded: true })
  render(<Ask />)
  fireEvent.click(screen.getByRole('button', { name: /Which departments/ }))
  fireEvent.click(screen.getByRole('button', { name: /Terms.pdf/ }))
  expect(useApp.getState().modal).toMatchObject({ name: 'file', id: 'f' })
  act(() => useApp.setState({ ws: { ...ws, active: b.id } }))
  expect(screen.queryByText(/Terms.pdf/)).toBeNull()
  expect((screen.getByLabelText('Company question') as HTMLInputElement).value).toBe('')
  act(() => useApp.setState({ locked: true }))
  expect(screen.queryByLabelText('Company question')).toBeNull()
})
