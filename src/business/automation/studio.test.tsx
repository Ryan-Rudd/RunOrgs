// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { blank, flush, useApp } from '../../store'
import { newOrg } from '../../model'
import { Automation } from './index'
vi.mock('../../storage', () => ({ repo: { save: vi.fn(async () => {}) } }))
afterEach(async () => {
  cleanup()
  await flush()
})
it('builds an editable quote workflow, tests it, and reviews a recorded shadow proposal', async () => {
  const ws = blank(),
    org = newOrg('Operations')
  org.employees.push(
    { id: 'ceo', name: 'Owner assistant', status: 'Idle', role: 'CEO' },
    { id: 'sales', name: 'Sofia Bennett', role: 'Sales', status: 'Idle' },
  )
  ws.orgs = [org]
  ws.active = org.id
  useApp.setState({ ws, loaded: true })
  render(<Automation />)
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  fireEvent.change(screen.getByLabelText('Describe workflow'), {
    target: { value: 'Whenever someone requests a quote, have Sofia prepare a draft.' },
  })
  click('Build workflow')
  expect((screen.getByLabelText('Responsible employee') as HTMLSelectElement).value).toBe('sales')
  click('Save draft')
  click('Test skill')
  fireEvent.click(await screen.findByRole('button', { name: 'Approve skill' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Run in shadow' }))
  const rows = await screen.findAllByText(/Shadow · Passed/, { selector: 'summary' })
  fireEvent.click(rows.at(-1)!)
  fireEvent.click(await screen.findByRole('button', { name: 'Accepted' }))
  expect(useApp.getState().ws.orgs[0].automation?.runs[0]).toMatchObject({
    kind: 'Shadow',
    decision: 'Accepted',
    status: 'Passed',
  })
})
