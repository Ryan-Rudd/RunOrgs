// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { newOrg, type Org, type Employee } from '../model'
import { blank, duplicateOrg, flush, importWorkspace, useApp, useOrg } from '../store'
import { newEmployee } from '../people/records'
import { CompanyComputerPolicy, EmployeeComputerPolicy } from './InteractivePolicy'

vi.mock('../storage', () => ({ repo: { save: vi.fn().mockResolvedValue(undefined) } }))
let org: Org
let person: Employee
const web = 'Public browsing and search'
const office = 'New office drafts'
const button = 'Save computer approvals'
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
const current = () => useApp.getState().ws.orgs[0]

beforeEach(() => {
  org = newOrg('Studio')
  org.settings = { execution: 'hermes', employeeDesktop: true, desktopDomains: ['example.org'] }
  person = {
    id: 'writer',
    name: 'Lee',
    role: 'Writer',
    status: 'Idle',
    department: 'Publishing',
    permissions: { delegate: false },
  }
  org.employees.push(person)
  useApp.setState({
    ws: { ...blank(), orgs: [org], active: org.id, tabs: [org.id], ready: true, onboarding: undefined },
    loaded: true,
    modal: undefined,
    confirm: undefined,
  })
})
afterEach(async () => {
  cleanup()
  await flush()
  vi.restoreAllMocks()
})

function Company() {
  return <CompanyComputerPolicy org={useOrg()} />
}
function Person({ company, employee }: { company: Org; employee: Employee }) {
  const [draft, setDraft] = useState(employee)
  return <EmployeeComputerPolicy org={company} person={draft} set={setDraft} />
}

it('stages, discards and saves only the company settings the owner chose', () => {
  render(<Company />)
  fireEvent.click(screen.getByText('Computer approvals'))
  change(web, 'automatic')
  expect(current().settings.computerPublic).toBeUndefined()
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
  expect((screen.getByLabelText(web) as HTMLSelectElement).value).toBe('')
  change(web, 'ask')
  change(office, 'automatic')
  fireEvent.click(screen.getByRole('button', { name: button }))
  expect(current().settings).toEqual({ ...org.settings, computerPublic: 'ask', computerScratch: 'automatic' })
  expect(current().events[0].title).toContain('Always ask')
  expect(current().employees).toEqual([person])
  change(web, '')
  fireEvent.click(screen.getByRole('button', { name: button }))
  expect(current().settings).toEqual({ ...org.settings, computerScratch: 'automatic' })
})

it('previews personal changes without persisting them before profile save', () => {
  render(<Person company={org} employee={person} />)
  change(web, 'automatic')
  expect(screen.getByText('Automatic · Employee setting')).toBeDefined()
  change(office, 'blocked')
  expect(screen.getByText('Blocked for this employee')).toBeDefined()
  change(web, '')
  expect(screen.getByText('Approval required · No automatic access granted')).toBeDefined()
  expect(current().employees[0].permissions).toEqual({ delegate: false })
})

it('allows revocation while desktops are off without silently re-enabling them', () => {
  const ws = useApp.getState().ws
  const saved = { ...org, settings: { ...org.settings, employeeDesktop: false, computerPublic: 'automatic' } }
  useApp.setState({ ws: { ...ws, orgs: [saved] } })
  render(<Company />)
  fireEvent.click(screen.getByText('Computer approvals'))
  const choices = screen.getByLabelText(office) as HTMLSelectElement
  expect(choices.querySelector<HTMLOptionElement>('option[value=automatic]')?.disabled).toBe(true)
  change(web, 'blocked')
  fireEvent.click(screen.getByRole('button', { name: button }))
  expect(current().settings).toMatchObject({ computerPublic: 'blocked', employeeDesktop: false })
})

it('shows the actual company and scoped rule overrides on the profile', () => {
  const company = {
    ...org,
    settings: { ...org.settings, computerPublic: 'automatic', computerScratch: 'automatic' },
    policies: [
      { id: 'a', name: 'Editors only', data: { action: 'browse', scope: 'e:other', behavior: 'Block' } },
      {
        id: 'b',
        name: 'Research review',
        data: { action: 'browse', scope: 'd:Publishing', behavior: 'Require owner approval' },
      },
      { id: 'c', name: 'No documents', data: { action: 'files', scope: 'e:writer', behavior: 'Block' } },
    ],
  }
  render(<Person company={company} employee={person} />)
  expect(screen.getByText('Approval required by rule · Research review')).toBeDefined()
  expect(screen.getByText('Blocked by rule · No documents')).toBeDefined()
})

it('prevents an employee setting from bypassing mandatory company approval', () => {
  const company = { ...org, settings: { ...org.settings, computerPublic: 'ask' } }
  render(<Person company={company} employee={{ ...person, permissions: { computerPublic: 'automatic' } }} />)
  expect(screen.getByText('Approval required · Required for the whole company')).toBeDefined()
  expect(
    (screen.getByLabelText(web) as HTMLSelectElement).querySelector<HTMLOptionElement>('option[value=automatic]')
      ?.disabled,
  ).toBe(true)
})

it('does not copy an explicit grant via employee or company duplication', () => {
  const source = {
    ...person,
    permissions: { computerPublic: 'blocked', computerScratch: 'automatic', delegate: false },
  }
  const company = {
    ...org,
    employees: [source],
    settings: { ...org.settings, computerPublic: 'automatic', computerScratch: 'ask' },
  }
  const expected = { computerPublic: 'blocked', delegate: false }
  expect(newEmployee(company, source).permissions).toEqual(expected)
  duplicateOrg(company)
  const copy = useApp.getState().ws.onboarding?.draft
  expect(copy?.settings.computerPublic).toBeUndefined()
  expect(copy?.settings.computerScratch).toBe('ask')
  expect(copy?.employees[0].permissions).toEqual(expected)
  expect(source.permissions.computerScratch).toBe('automatic')
  expect(company.settings.computerPublic).toBe('automatic')
})

it('strips automatic access from imports including an unfinished setup draft', async () => {
  const imported = {
    ...org,
    name: 'Imported',
    settings: { ...org.settings, computerPublic: 'automatic', computerScratch: 'blocked' },
    employees: [{ ...person, permissions: { computerPublic: 'ask', computerScratch: 'automatic' } }],
  }
  const workspace = { ...useApp.getState().ws, orgs: [imported], onboarding: { step: 2, draft: imported } }
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  await importWorkspace()
  const input = click.mock.contexts[0] as HTMLInputElement
  Object.defineProperty(input, 'files', {
    value: [{ name: 'test.runorgs', size: 12, text: async () => JSON.stringify({ version: 1, workspace }) }],
  })
  fireEvent.change(input)
  await waitFor(() => expect(useApp.getState().confirm?.action).toBeTypeOf('function'))
  useApp.getState().confirm!.action()
  await waitFor(() => expect(current().name).toBe('Imported'))
  for (const company of [current(), useApp.getState().ws.onboarding!.draft]) {
    expect(company.settings.computerPublic).toBeUndefined()
    expect(company.settings.computerScratch).toBe('blocked')
    expect(company.employees[0].permissions).toEqual({ computerPublic: 'ask' })
  }
})
