// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { newOrg } from '../../model'
import { blank, flush, useApp } from '../../store'
import { Finance } from './index'

vi.mock('../../storage', () => ({ repo: { save: vi.fn().mockResolvedValue(undefined) } }))
const runtime = vi.fn()
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
beforeEach(() => {
  runtime.mockReset()
  vi.stubGlobal('desktop', { runtime })
  const org = newOrg('Records')
  org.id = 'owner'
  org.settings.execution = 'hermes'
  org.employees.push({ id: 'employee', name: 'Taylor', status: 'Idle', role: 'Research' })
  useApp.setState({
    ws: { ...blank(), orgs: [org], active: org.id, tabs: [org.id], ready: true },
    loaded: true,
    modal: undefined,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Finance />
    </QueryClientProvider>,
  )
})
afterEach(async () => {
  cleanup()
  await flush()
  vi.unstubAllGlobals()
})

it('keeps fictional records and scenarios separate and posts exact cents only on owner submission', async () => {
  click('Explore example')
  expect(screen.getByText('−$21,600.00')).toBeDefined()
  click('Scenarios')
  change('Price change', '-20')
  expect(screen.getAllByText('−$19,800.00')).toHaveLength(2)
  click('Return to company')
  expect(useApp.getState().ws.orgs[0].finance).toBeUndefined()
  click('Add record')
  change('Amount (USD)', '123.45')
  change('Source reference', 'Line 1')
  click('Post record')
  expect(useApp.getState().ws.orgs[0].finance?.entries).toMatchObject([
    { kind: 'outcome', metric: 'Revenue', unit: 'USD cents', value: 12345 },
  ])
  expect(screen.getByText('$123.45')).toBeDefined()
  click('Add record')
  change('Record type', 'expense')
  change('Provider', 'Vendor')
  change('Amount (USD)', '19.99')
  change('Source reference', 'AP-47')
  click('Post record')
  click('Results')
  expect(screen.getAllByText('$103.46').length).toBeGreaterThan(0)
  expect(runtime).not.toHaveBeenCalled()
})
it('sends a scoped, revisioned owner policy and offers recovery for held work', async () => {
  const status = {
    revision: 2,
    policy: { localCents: 0, strict: false, rules: [] },
    rows: [],
    limits: [],
    audit: [],
    held: [{ id: 'task', title: 'Inventory', reason: 'Limit reached' }],
    totals: {
      turns: 0,
      tokens: 0,
      estimated: 0,
      confirmed: 0,
      reserved: 0,
      unpriced: 0,
      unknown: 0,
      missingUsage: 0,
    },
  }
  runtime.mockResolvedValue(status)
  click('Model budgets')
  await screen.findByText('Edit limits')
  click('Edit limits')
  change('Local dispatch estimate in USD', '0.20')
  change('Cap in USD', '12.07')
  click('Add rule')
  fireEvent.click(screen.getByRole('checkbox'))
  click('Save limits')
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith('budget', {
      orgId: 'owner',
      action: 'configure',
      revision: 2,
      policy: { localCents: 20, strict: true, rules: [{ scope: 'company', period: 'month', limitCents: 1207 }] },
    }),
  )
  await screen.findByText('Edit limits')
  click('Recheck and resume')
  await waitFor(() =>
    expect(runtime).toHaveBeenCalledWith('budget', { orgId: 'owner', action: 'resume', taskId: 'task' }),
  )
})
it('shows scenario provenance, three modeled cases and the direct cost assumption for an exit', () => {
  click('Explore example')
  click('Scenarios')
  expect(screen.getByText('Downside')).toBeDefined()
  expect(screen.getByText('Base case')).toBeDefined()
  expect(screen.getByText('Upside')).toBeDefined()
  expect(screen.getByText(/2026-04 AP-31/)).toBeDefined()
  change('Customer or segment lost', 'Service contracts')
  expect(screen.getAllByText('−$79,800.00')).toHaveLength(2)
  fireEvent.click(screen.getByRole('checkbox'))
  expect(screen.getAllByText('−$36,600.00')).toHaveLength(2)
  click('Reset assumptions')
  expect(screen.getAllByText('$16,200.00').length).toBeGreaterThan(1)
})
it('links an employee cost to a specific reviewed assignment and labels incomplete history', async () => {
  const day = Date.UTC(2026, 1, 12)
  const ws = structuredClone(useApp.getState().ws)
  ws.orgs[0].tasks.push({
    title: 'Check invoice',
    id: 'work',
    employeeId: 'employee',
    at: day,
    status: 'Needs review',
    data: { live: true, runtimeStatus: 'completed', updated: day + 30, deadline: day + 60, needsReview: true },
  })
  act(() => useApp.setState({ ws }))
  const row = {
    organizationId: 'owner',
    taskId: 'work',
    employeeId: 'employee',
    attemptId: 'first',
    measurement: 'confirmed',
    amountCents: 125,
    sourceReference: 'invoice 29',
    provider: 'Provider',
  }
  runtime
    .mockResolvedValueOnce({ next: 1, rows: [row] })
    .mockResolvedValueOnce({ rows: [{ ...row, attemptId: 'second', measurement: 'unknown', amountCents: null }] })
  click('Outcomes')
  change('Review employee', 'employee')
  await screen.findByText('Partial dispatch history.', { exact: false })
  expect(screen.getByText('Check invoice · Needs review')).toBeDefined()
  expect(screen.getByText('Provider · invoice 29')).toBeDefined()
  expect(screen.getByText('confirmed · $1.25')).toBeDefined()
  click('Load older dispatches')
  await screen.findByText(/Reconcile unknown model charges/)
  expect(screen.queryByText(/Partial dispatch history/)).toBeNull()
  click('Inspect assignment')
  expect(useApp.getState().modal?.id).toBe('work')
})
