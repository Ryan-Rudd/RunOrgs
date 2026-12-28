// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import { Tooltip } from 'radix-ui'
import { newOrg, type Employee } from '../model'
import type { ComputerStatus, ComputerCommand } from '../runtime/computer'
import { DesktopPanel } from './Desktop'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../runtime/computer', () => ({ computer: rpc }))
vi.mock('../storage', () => ({ repo: { save: vi.fn() } }))

const person: Employee = { id: 'report', role: 'Research Analyst', name: 'Jamie', status: 'Idle' }
const org = newOrg('Selected company')
org.settings = { execution: 'hermes', employeeDesktop: true }
org.employees = [person]
const pc = { id: 'report-desktop', name: 'Computer', status: 'Offline', employeeId: person.id }
org.computers = [pc]
const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
function launch(detached = false) {
  const vault = vi.fn(async (request: { action: string }) =>
    request.action === 'list' ? { items: [{ id: 'permitted', name: 'Example login' }] } : { filled: true },
  )
  vi.stubGlobal('desktop', { runtime: async () => ({ remote: false }), computerVault: vault })
  let installed = false
  let status: ComputerStatus = {
    employeeId: person.id,
    container: 'fixture',
    state: 'Ready',
    running: true,
    paused: false,
    private: false,
    cpu: 0,
    memory: 0,
    storage: 0,
    provider: 'Test',
    hardware: { cpu: 1, memory: 1024, storage: 10, mode: 'automatic', idleMinutes: 10, priority: 5 },
    limits: { active: 2, cpu: 4, memory: 8192, storage: 100 },
    snapshots: [],
    activity: [],
  }
  rpc.mockImplementation(async (orgId: string, employeeId: string, command: ComputerCommand) => {
    if (orgId !== org.id || employeeId !== person.id) throw Error('scope')
    switch (command.op) {
      case 'frame':
        return { status, image: '/9j/test', width: 1280, height: 800, at: 100 }
      case 'take':
        status = { ...status, state: 'Owner controlling', paused: true }
        return { status, lease: 'test-lease' }
      case 'private':
        status = { ...status, private: command.enabled }
        break
      case 'apps':
        return {
          status,
          apps: [
            {
              id: 'text-diff',
              name: 'Text Diff',
              publisher: 'RunOrgs',
              version: 'test',
              size: 100,
              optional: true,
              installed,
            },
          ],
        }
      case 'installApp':
        installed = true
        break
    }
    return { status }
  })
  render(
    <Tooltip.Provider>
      <DesktopPanel
        org={org}
        pc={pc}
        person={person}
        fullscreen={false}
        detached={detached}
        setFullscreen={() => {}}
        choose={() => {}}
        browser={() => {}}
      />
    </Tooltip.Provider>,
  )
  return vault
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('lists logins on demand only in private owner input and submits just the authorized reference', async () => {
  const vault = launch()
  await screen.findByAltText('Live desktop for Jamie')
  expect(screen.queryByText('Use Vault login')).toBeNull()
  click('Take control')
  await screen.findByText('Return control')
  expect(screen.queryByText('Use Vault login')).toBeNull()
  click('Private input mode')
  await screen.findByText('Use Vault login')
  expect(vault).not.toHaveBeenCalled()
  click('Use Vault login')
  await screen.findByText('Example login')
  expect(vault).toHaveBeenCalledWith({ action: 'list', orgId: org.id, employeeId: 'report' })
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'permitted' } })
  click('Fill password')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(vault).toHaveBeenLastCalledWith({
    action: 'fill',
    orgId: org.id,
    employeeId: 'report',
    itemId: 'permitted',
    lease: 'test-lease',
  })
})

it('keeps Vault access out of detached viewer windows', async () => {
  const vault = launch(true)
  await screen.findByAltText('Live desktop for Jamie')
  click('Take control')
  await screen.findByText('Return control')
  click('Private input mode')
  await screen.findByText(/Complete MFA manually/)
  expect(screen.queryByText('Use Vault login')).toBeNull()
  expect(vault).not.toHaveBeenCalled()
})

it('requires control to manage optional applications and reloads the catalog after installing', async () => {
  launch()
  await screen.findByAltText('Live desktop for Jamie')
  click('Computer settings')
  click('Applications')
  await screen.findByText('Available offline')
  expect(screen.queryByText('Install')).toBeNull()
  click('Close')
  click('Take control')
  await screen.findByText('Return control')
  click('Computer settings')
  click('Applications')
  await screen.findByText('Install')
  click('Install')
  await screen.findByText('Installed')
  expect(rpc).toHaveBeenCalledWith(org.id, person.id, { op: 'installApp', app: 'text-diff', lease: 'test-lease' })
  expect(button('Remove')).toBeDefined()
})
