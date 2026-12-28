// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { validate } from '../../../electron/validate'
import { newOrg, type Workspace } from '../../model'
import { repo } from '../../storage'
import { blank, flush, load, useApp } from '../../store'
import { Apps } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
it('generates and activates a local app, saves linked forms, reloads validated state and previews a rollback', async () => {
  const org = newOrg('QA')
  org.industry = 'construction'
  org.employees = [{ id: 'manager', role: 'Manager', name: 'Morgan', status: 'Idle' }]
  let state: Workspace = {
    ...blank(),
    orgs: [org],
    tabs: [org.id],
    active: org.id,
    ready: true,
    onboarding: undefined,
  }
  vi.spyOn(repo, 'load').mockImplementation(async () => validate(JSON.parse(JSON.stringify(state))))
  vi.spyOn(repo, 'patch').mockImplementation(async () => {
    state = validate(useApp.getState().ws)
  })
  useApp.setState({ ws: state, locked: false, loaded: true })
  const mount = render(<Apps />)
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const change = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  change('Describe your app', 'Create a system to track our customers, quotes, jobs, invoices and follow-ups.')
  click('Preview app')
  click('Test and activate')
  click('New record')
  change(/Customer name/, 'North Wing')
  click('Add record')
  const customer = stateFromStore().tables[0].rows[0].id
  click(/^Quotes /)
  click('New record')
  change(/Quote number/, 'NW-123')
  change(/Customer/, customer)
  change('Unit price', '25')
  change('Quantity', '3')
  change(/Status/, 'Sent')
  click('Add record')
  await flush()
  expect(screen.getByText('75.00')).toBeTruthy()
  mount.unmount()
  await load()
  render(<Apps />)
  click(/^Follow-ups /)
  expect(screen.getByRole('button', { name: 'Check quote NW-123' })).toBeTruthy()
  change('Search Follow-ups', 'unrelated')
  expect(screen.getByText(/No matching records/)).toBeTruthy()
  change('Search Follow-ups', 'North Wing')
  change('Filter status', 'Open')
  change('Layout', 'calendar')
  expect(screen.getByText('Check quote NW-123')).toBeTruthy()
  click('Settings')
  change('Access for Morgan', 'read')
  expect(stateFromStore().permissions[0].access).toEqual('read')
  click('Fields')
  change('Label', 'Region')
  click('Preview change')
  click('Apply changes')
  expect(stateFromStore().schemaVersion).toBe(2)
  click('Settings')
  click('Preview rollback')
  click('Restore version')
  await waitFor(() => expect(stateFromStore().schemaVersion).toBe(3))
  expect(stateFromStore().permissions).toEqual([])
  expect(
    stateFromStore()
      .tables.flatMap((t) => t.fields)
      .some((f) => f.name === 'Region'),
  ).toBe(false)
  await flush()
  expect(useApp.getState().saveError).toBeUndefined()
  function stateFromStore() {
    return useApp.getState().ws.orgs[0].apps!.items[0]
  }
})
