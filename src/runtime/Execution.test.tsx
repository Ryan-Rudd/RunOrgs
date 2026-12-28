// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Settings } from '../settings'
import { blank, flush, useApp } from '../store'
import { newOrg } from '../model'
import type { Schedule, Stats } from '../../electron/runtime/types'

vi.mock('../storage', () => ({ repo: { save: vi.fn(async () => {}) } }))

let schedules: Schedule[]
let stats: Stats
let offline = false
const runtime = vi.fn(async (method: string, payload: Record<string, unknown>): Promise<unknown> => {
  switch (method) {
    case 'health':
      if (offline) throw Error('Test service offline.')
      return { ...stats }
    case 'config':
      return { provider: 'OpenAI', model: 'test-model', ready: true }
    case 'discover':
      return {
        checkout: 'test',
        version: 'test',
        ready: true,
        python: '3.12',
        browser: 'Chromium',
        detail: 'Probe done',
      }
    case 'limits':
      Object.assign(stats, payload)
      return { ...stats }
    case 'emergency':
      return { paused: payload.paused, active: 0 }
    case 'schedules':
      return schedules.filter((s) => s.orgId === payload.orgId)
    case 'schedule': {
      const next = { ...payload, id: 'test-id', enabled: true } as Schedule
      schedules.push(next)
      return next
    }
    case 'unschedule':
      schedules = schedules.filter((s) => s.id !== payload.id)
      return { ok: true }
    default:
      throw Error('Unexpected method ' + method)
  }
})
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string | RegExp) => fireEvent.click(button(name))
function show(tab = 'Execution') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Settings tab={tab} />
    </QueryClientProvider>,
  )
}
describe('Runtime settings', () => {
  beforeEach(() => {
    schedules = []
    stats = {
      maxWorkers: 2,
      dailyLimit: 100,
      workers: 1,
      queued: 3,
      identities: 1,
      uptime: 300,
      rss: 1234,
      free: 1234,
      total: 2345,
      load: 0.25,
      calls: 2,
      tokens: 2345,
      remote: false,
      stopped: false,
    }
    const ws = blank()
    const company = newOrg('Test company')
    const demo = newOrg('Demo')
    demo.demo = true
    company.settings.execution = 'hermes'
    company.employees = [{ id: 'ceo', name: 'Executive', role: 'CEO', status: 'Idle' }]
    ws.orgs = [company, demo]
    ws.active = demo.id
    useApp.setState({ ws, loaded: true, confirm: undefined })
    Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime, info: async () => ({}) } })
  })
  afterEach(async () => {
    cleanup()
    await flush()
    delete window.desktop
    vi.resetAllMocks()
  })
  it('displays service metrics and saves verified global limits', async () => {
    show('Infrastructure')
    await screen.findByText('Probe done')
    expect(await screen.findByText('OpenAI · test-model')).toBeDefined()
    click('Limits and schedules')
    await screen.findByLabelText('Concurrent workers')
    type('Concurrent workers', '4')
    type('Daily attempts', '170')
    click('Save limits')
    await screen.findByText('2 / 170')
    expect(runtime).toHaveBeenCalledWith('limits', { maxWorkers: 4, dailyLimit: 170 })
    expect(screen.getByText('1 / 4')).toBeDefined()
  })
  it('creates and removes recurring schedules only for live employees', async () => {
    show()
    await screen.findByText('No scheduled responsibilities.')
    const orgId = useApp.getState().ws.orgs[0].id
    expect(screen.getByLabelText('Live organization').childElementCount).toBe(1)
    click('New schedule')
    type('Responsibility', 'Review the weekly report.')
    type('Repeat', '10080')
    type('If missed', 'once')
    click('Schedule task')
    await screen.findByText('Review the weekly report.')
    expect(runtime).toHaveBeenCalledWith('schedule', {
      orgId,
      employeeId: 'ceo',
      due: expect.any(Number),
      text: 'Review the weekly report.',
      interval: 604800000,
      missed: 'once',
    })
    click('Remove schedule for Executive')
    expect(schedules).toHaveLength(1)
    await act(async () => {
      useApp.getState().confirm?.action()
    })
    await screen.findByText('No scheduled responsibilities.')
    expect(runtime).toHaveBeenCalledWith('unschedule', { orgId, id: 'test-id' })
  })
  it('rejects invalid times locally and waits for explicit resume', async () => {
    show()
    await screen.findByText('No scheduled responsibilities.')
    click('New schedule')
    type('First run', '2000-01-01T14:00')
    type('Responsibility', 'Run this')
    click('Schedule task')
    await screen.findByText(/Choose a valid future time/)
    expect(runtime).not.toHaveBeenCalledWith('schedule', expect.anything())
    click('Cancel')
    click('Pause organization')
    await screen.findByText('Resume organization')
    click('Resume organization')
    expect(useApp.getState().ws.orgs[0].paused).toBe(true)
    await act(async () => {
      useApp.getState().confirm?.action()
    })
    await waitFor(() => expect(useApp.getState().ws.orgs[0].paused).toBe(false))
  })
  it('keeps connection errors visible without fabricating service limits', async () => {
    offline = true
    show()
    await screen.findByText('Test service offline.')
    expect(screen.queryByLabelText('Concurrent workers')).toBeNull()
    offline = false
    click('Refresh service health')
    await screen.findByLabelText('Concurrent workers')
  })
})
