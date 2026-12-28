// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newOrg, uid, type Employee } from '../model'
import type { WorkstationHost, ComputerStatus } from '../runtime/computer'
import { WorkstationFields } from './WorkstationFields'
import { workstationImages } from './plan'

const host: WorkstationHost = {
  cpu: 4,
  memory: 4096,
  arch: 'arm64',
  limits: { cpu: 4, memory: 4096, storage: 40, active: 2 },
  imageDigests: Object.fromEntries(workstationImages().map((id) => [id, 'sha256:' + 'a'.repeat(64)])),
}
const person: Employee = {
  id: uid(),
  name: 'Test Person',
  role: 'Manager',
  status: 'Idle',
  profile: { responsibilities: 'Research leads, prepare presentations and weekly reports.' },
}
const org = newOrg('Studio')
org.settings.employeeDesktop = true
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
const enter = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
function Editor({ validate }: { validate: (s: string) => void }) {
  const [draft, update] = useState(person)
  return (
    <WorkstationFields
      org={org}
      person={draft}
      change={(profile) => update({ ...draft, profile })}
      onValidityChange={validate}
      host={host}
    />
  )
}
afterEach(() => {
  cleanup()
  delete window.desktop
})

describe('Computer setup while hiring', () => {
  it('shows a business recommendation, verifies capacity and validates staged settings', () => {
    const validate = vi.fn()
    render(<Editor validate={validate} />)
    expect(field('Computer profile').value).toBe('automatic')
    expect(screen.getByText('Balanced computer')).toBeTruthy()
    expect(screen.queryByText('Performance')).toBeNull()
    click('View configuration')
    expect(screen.getByText(/verified locally/)).toBeTruthy()
    click('Customize')
    expect(field('Computer profile').value).toBe('custom')
    enter('Preferred CPU', '2.25')
    expect(validate).toHaveBeenLastCalledWith(expect.stringContaining('Correct'))
    enter('Preferred CPU', '2')
    enter('Maximum CPU', '1')
    expect(validate).toHaveBeenLastCalledWith(expect.stringContaining('between'))
    enter('Maximum CPU', '5')
    expect(screen.getByText('Setup needs review')).toBeTruthy()
    enter('Maximum CPU', '3')
    expect(validate).toHaveBeenLastCalledWith('')
    enter('Startup', 'none')
    expect(screen.queryByLabelText('Computer profile')).toBeNull()
    enter('Startup', 'automatic')
    expect(field('Maximum CPU').value).toBe('3')
    enter('Computer profile', 'automatic')
    expect(screen.getByText('Balanced computer')).toBeTruthy()
  })
  it('distinguishes unavailable images, unsupported software, and older hosts', () => {
    const props = { org, person, host, change: vi.fn() }
    const view = render(<WorkstationFields {...props} host={{ ...host, imageDigests: {} }} />)
    expect(screen.getByText(/No verified local image/)).toBeTruthy()
    view.rerender(
      <WorkstationFields
        {...props}
        person={{ ...person, profile: { responsibilities: 'Must use Adobe Photoshop.' } }}
      />,
    )
    expect(screen.getByText('Setup needs review')).toBeTruthy()
    view.rerender(<WorkstationFields {...props} status={{} as ComputerStatus} />)
    expect(screen.getByText(/Update the execution service/)).toBeTruthy()
    expect(props.change).not.toHaveBeenCalled()
    view.rerender(<WorkstationFields {...props} status={{ revision: 0 } as ComputerStatus} />)
    expect(screen.getByText(/Legacy setup/)).toBeTruthy()
    expect(field('Computer profile').value).toBe('automatic')
  })
  it('checks owner software needs and avoids persisting entered URLs or granting network access', () => {
    const change = vi.fn()
    function Edit() {
      const [draft, update] = useState(person)
      return (
        <WorkstationFields
          org={org}
          person={draft}
          host={host}
          change={(profile) => {
            change(profile)
            update({ ...draft, profile })
          }}
        />
      )
    }
    render(<Edit />)
    enter('Required websites', 'https://example.org/private?token=synthetic')
    expect(change).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('public hostnames')
    enter('Required websites', 'EXAMPLE.ORG')
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ requiredWebsites: ['example.org'] }))
    enter('Required software', 'Nonexistent Software')
    expect(screen.getByText('Setup needs review')).toBeTruthy()
    enter('Required software', 'Image Tools, LibreOffice Calc')
    click('View configuration')
    expect(screen.getByText(/Image Tools/, { selector: 'dd' })).toBeTruthy()
    expect(screen.getByText('Offline', { selector: 'dd' })).toBeTruthy()
    expect(JSON.stringify(change.mock.calls)).not.toContain('synthetic')
  })
  it('retrieves host metadata only, falls back to preview, then retries', async () => {
    const runtime = vi.fn().mockRejectedValueOnce(Error('simulated offline')).mockResolvedValue(host)
    Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime } })
    render(<WorkstationFields org={org} person={person} change={vi.fn()} />)
    await screen.findByText(/Balanced computer · Preview/)
    expect(runtime).toHaveBeenCalledWith('workstationHost', { orgId: org.id })
    click('Try again')
    await waitFor(() => expect(screen.getByText('Balanced computer')).toBeTruthy())
    expect(runtime).toHaveBeenCalledTimes(2)
  })
})
