// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newOrg } from '../model'
import { blank, flush, useApp } from '../store'
import { EmployeeProfile } from './Profile'
import { AssignTask } from './Appoint'

vi.mock('../storage', () => ({ repo: { save: vi.fn().mockResolvedValue(undefined) } }))
const ipc = vi.fn()
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  ipc.mockReset().mockImplementation(async (method: string) => {
    if (method === 'config') return { ready: true, model: 'qa', provider: 'Ollama' }
    if (method === 'adapters') return { adapters: [{ id: 'local', ready: true, name: 'RunOrgs Local' }] }
  })
  vi.stubGlobal('desktop', { runtime: ipc })
  const org = newOrg('Company')
  org.settings.execution = 'hermes'
  org.id = 'org'
  org.employees = [{ id: 'sam', name: 'Sam', role: 'Coordinator', department: 'Planning', status: 'Idle' }]
  org.departments = [{ id: 'dep', name: 'Planning', data: { runtime: 'auto' } }]
  useApp.setState({ ws: { ...blank(), orgs: [org], active: org.id, ready: true, tabs: [org.id] }, loaded: true })
})
afterEach(async () => {
  cleanup()
  await flush()
  vi.unstubAllGlobals()
})
it('shows inherited department scope, preserves drafts until save and stores only built-in preferences', async () => {
  render(
    <Tooltip.Provider>
      <EmployeeProfile id="sam" tab="Intelligence" />
    </Tooltip.Provider>,
  )
  expect(await screen.findByText('Inherit · Automatic · Department')).toBeTruthy()
  expect(ipc).toHaveBeenCalledWith('config', { orgId: 'org', employeeId: 'sam' })
  const select = screen.getByLabelText(/^Employee runtime/)
  fireEvent.change(select, { target: { value: 'local' } })
  expect(useApp.getState().ws.orgs[0].employees[0].profile?.runtime).toBeUndefined()
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(useApp.getState().ws.orgs[0].employees[0].profile).toMatchObject({ runtime: 'local' })
  expect(ipc).not.toHaveBeenCalledWith('enqueue', expect.anything())
})
it('sends an explicit assignment runtime without replacing employee defaults', async () => {
  render(
    <Tooltip.Provider>
      <AssignTask id="sam" />
    </Tooltip.Provider>,
  )
  fireEvent.click(screen.getByText('Runtime · Inherit employee settings'))
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('adapters', { orgId: 'org' }))
  await screen.findByRole('option', { name: 'RunOrgs Local' })
  fireEvent.change(screen.getByLabelText(/^Assignment runtime/), { target: { value: 'local' } })
  fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Check guidance' } })
  fireEvent.click(screen.getByRole('button', { name: 'Assign task' }))
  await waitFor(() =>
    expect(ipc).toHaveBeenCalledWith('enqueue', expect.objectContaining({ employeeId: 'sam', runtime: 'local' })),
  )
  expect(useApp.getState().ws.orgs[0].employees[0].profile?.runtime).toBeUndefined()
})
