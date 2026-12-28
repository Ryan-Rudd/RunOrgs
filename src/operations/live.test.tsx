// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { newOrg, type Approval } from '../model'
import { blank, edit, flush, useApp } from '../store'
import { decide } from './decision'
import { ApprovalDetail, Approvals } from './Approvals'
import { Governance } from './Governance'
import { DesktopDomains } from './DesktopDomains'
import { effectivePolicy, invalidateApprovals, shareMessage } from './policy'
import { requestEmergency, submitDecision } from './live'

vi.mock('../storage', () => ({ repo: { save: async () => {} } }))

const call = vi.fn()
const org = () => useApp.getState().ws.orgs[0]
const demo = () => useApp.getState().ws.orgs[1]
const request = () => org().approvals[0]
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

function mount() {
  function Workspace() {
    const modal = useApp((state) => state.modal)
    return (
      <Tooltip.Provider>
        <Approvals />
        {modal?.name === 'approval' && <ApprovalDetail id={modal.id!} />}
      </Tooltip.Provider>
    )
  }
  render(<Workspace />)
}

describe('background service controls', () => {
  beforeEach(() => {
    const primary = newOrg('North')
    primary.settings.execution = 'hermes'
    primary.employees.push({
      id: 'mira',
      name: 'Mira',
      role: 'Manager',
      status: 'Waiting for approval',
      department: 'Research',
    })
    primary.conversations.push({ id: 'discussion', members: ['mira'], messages: [], draft: 'Earlier note.' })
    primary.tasks.push({
      id: 'job',
      employeeId: 'mira',
      title: 'Prepare a draft',
      status: 'Waiting for approval',
      conversationId: 'discussion',
      data: { live: true },
    })
    const approval: Approval = {
      id: 'req',
      title: 'Review proposed draft',
      type: 'Draft',
      employeeId: 'mira',
      at: Date.now(),
      taskId: 'job',
      status: 'Pending',
      data: {
        live: true,
        kind: 'draft',
        body: 'Please send the quote.',
        recipient: 'buyer@example.org',
        version: 'version-1',
      },
    }
    primary.approvals.push(approval, { ...approval, id: 'sim', title: 'Simulated approval', data: {} })
    const other = newOrg('Demo')
    other.demo = true
    other.settings.execution = 'hermes'
    other.employees.push({ id: 'sam', name: 'Sam', role: 'Analyst', status: 'Idle' })
    useApp.setState({
      ws: { ...blank(), ready: true, active: primary.id, tabs: [primary.id, other.id], orgs: [primary, other] },
      loaded: true,
      locked: false,
      modal: undefined,
      notice: undefined,
    })
    Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime: call } })
  })
  afterEach(async () => {
    cleanup()
    await flush()
    delete window.desktop
    call.mockReset()
  })

  it('stores exact lowercase research hosts for one company and allows clearing the list', () => {
    render(<DesktopDomains />)
    const input = () => screen.getByLabelText('Approved research domains')
    for (const value of [
      '*.example.org',
      'https://example.org/path',
      '10.0.0.1',
      'localhost',
      'host.local',
      'example.org:80',
      'example.org.',
    ]) {
      fireEvent.change(input(), { target: { value } })
      expect(screen.getByRole('alert').textContent).toContain('public hostnames')
      click('Save domains')
      expect(org().settings.desktopDomains).toBeUndefined()
    }
    fireEvent.change(input(), { target: { value: ' EXAMPLE.org\nexample.org\ndocs.example.org ' } })
    click('Save domains')
    expect(org().settings.desktopDomains).toEqual(['example.org', 'docs.example.org'])
    expect(demo().settings.desktopDomains).toBeUndefined()
    fireEvent.change(input(), { target: { value: '' } })
    click('Save domains')
    expect(org().settings.desktopDomains).toEqual([])
  })

  it('displays the exact approved drive handoff and sends only the decision reference', async () => {
    org().settings.employeeDesktop = true
    request().data = {
      ...request().data,
      kind: 'shareSpreadsheet',
      recipient: 'Jo (analyst)',
      body: JSON.stringify({
        file: 'Records.ods',
        employeeNote: 'Changed the due date.',
        cells: [
          ['Client', 'Due'],
          ['A', '04/18'],
        ],
      }),
    }
    call.mockResolvedValue({ ok: true })
    mount()
    clickRequest()
    expect(screen.getByText('Changed the due date.')).toBeDefined()
    expect(screen.getByRole('table', { name: 'Records.ods' }).textContent).toContain('04/18')
    expect(screen.getByText('Jo (analyst)')).toBeDefined()
    click('Approve')
    await waitFor(() =>
      expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
        orgId: org().id,
        id: 'req',
        action: 'approve',
        version: 'version-1',
      }),
    )
  })

  it.each([false, true])(
    'limits software approvals to the inspected alternative and scope (%s)',
    async (alternative) => {
      org().settings.employeeDesktop = true
      const body = JSON.stringify({
        request: {
          action: 'application',
          app: 'text-diff',
          capability: 'text-view',
          reason: 'Read both versions of the brief.',
          work: { op: 'launch' },
        },
        choices: [
          { id: 'text-diff', name: 'Text Diff', version: '1.0.0', size: 4096, change: 'Install' },
          { id: 'editor', name: 'Mousepad', version: '2.0.0', size: 65536, change: 'Use' },
        ],
      })
      request().data = { ...request().data, kind: 'application', body, recipient: '' }
      call.mockResolvedValue({ ok: true })
      mount()
      clickRequest()
      expect(screen.getByText('Read both versions of the brief.')).toBeDefined()
      expect(screen.getByText(/4.0 KiB · Free/)).toBeDefined()
      fireEvent.click(screen.getByRole('checkbox', { name: 'Allow similar requests for 7 days' }))
      expect(screen.getByText(/Only Mira can reinstall Text Diff 1.0.0/)).toBeDefined()
      if (alternative) {
        fireEvent.change(screen.getByLabelText('Choose alternative'), { target: { value: 'editor' } })
        expect(screen.queryByRole('checkbox')).toBeNull()
        click('Approve')
      } else click('Approve and allow similar requests')
      await waitFor(() =>
        expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
          orgId: org().id,
          id: 'req',
          action: 'approve',
          version: 'version-1',
          software: { app: alternative ? 'editor' : 'text-diff', remember: !alternative },
        }),
      )
    },
  )

  it('blocks unverifiable software approvals and still permits denial', async () => {
    org().settings.employeeDesktop = true
    request().data = { ...request().data, kind: 'application', body: '{}', recipient: '' }
    call.mockResolvedValue({ ok: true })
    mount()
    clickRequest()
    expect(screen.getByRole('alert').textContent).toMatch(/cannot be verified/)
    click('Approve')
    expect(call).not.toHaveBeenCalled()
    click('Decline')
    await waitFor(() =>
      expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
        orgId: org().id,
        id: 'req',
        action: 'decline',
        version: 'version-1',
      }),
    )
  })

  function prepareFrame() {
    org().settings.employeeDesktop = true
    request().title = 'Review a screenshot'
    request().data = {
      live: true,
      kind: 'desktopApp',
      version: 'version-1',
      frameReview: true,
      body: 'Share the Writer screenshot with Model A running on Provider B.',
    }
    call.mockImplementation(async (method: string) =>
      method === 'computer' ? { image: '/9j/test' } : { ok: true },
    )
    mount()
    fireEvent.click(screen.getByRole('button', { name: /Review a screenshot/ }))
  }

  it('requires an explicitly loaded image and shares only the decision reference', async () => {
    prepareFrame()
    const share = () => screen.getByRole('button', { name: 'Share this screenshot' }) as HTMLButtonElement
    expect(share().disabled).toBe(true)
    expect(call).not.toHaveBeenCalled()
    await expect(submitDecision(org().id, request(), 'approve')).rejects.toThrow(/View this screenshot/)
    click('View screenshot')
    const image = await screen.findByAltText('Screenshot proposed for this task')
    expect(call).toHaveBeenCalledExactlyOnceWith('computer', {
      op: 'reviewFrame',
      orgId: org().id,
      employeeId: 'mira',
      taskId: 'job',
      reviewId: 'req',
    })
    expect(share().disabled).toBe(true)
    Object.defineProperties(image, { naturalHeight: { value: 260 }, naturalWidth: { value: 500 } })
    fireEvent.load(image)
    expect(share().disabled).toBe(false)
    fireEvent.click(share())
    await waitFor(() =>
      expect(call).toHaveBeenLastCalledWith('decision', {
        orgId: org().id,
        id: 'req',
        action: 'approve',
        version: 'version-1',
      }),
    )
    expect(JSON.stringify(useApp.getState().ws)).not.toContain('/9j/test')
  })

  it('can continue without viewing or sharing a screenshot', async () => {
    prepareFrame()
    click('Continue without screenshot')
    await waitFor(() =>
      expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
        orgId: org().id,
        id: 'req',
        action: 'decline',
        version: 'version-1',
      }),
    )
  })

  it('keeps sharing disabled when a screenshot cannot be decoded', async () => {
    prepareFrame()
    click('View screenshot')
    const image = await screen.findByAltText('Screenshot proposed for this task')
    fireEvent.error(image)
    expect(screen.getByRole('alert').textContent).toContain('screenshot is unavailable')
    click('Share this screenshot')
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('invalidates a reviewed screenshot when the task changes', async () => {
    prepareFrame()
    click('View screenshot')
    const image = await screen.findByAltText('Screenshot proposed for this task')
    Object.defineProperties(image, { naturalHeight: { value: 260 }, naturalWidth: { value: 500 } })
    fireEvent.load(image)
    act(() =>
      edit((o) => {
        o.approvals[0].data!.version = 'version-2'
      }),
    )
    expect(screen.queryByAltText('Screenshot proposed for this task')).toBeNull()
    click('Review updated request')
    click('Share this screenshot')
    expect(call).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'View screenshot' })).toBeDefined()
  })

  it('permits approved interactive reads without file access and rejects malformed site scopes', async () => {
    org().settings.employeeDesktop = true
    org().employees[0].permissions = { files: false }
    request().data = {
      live: true,
      kind: 'desktopResearch',
      interactive: true,
      version: 'v',
      hosts: 'example.org,docs.example.org',
      body: 'https://example.org/',
    }
    call.mockResolvedValue({ ok: true })
    await submitDecision(org().id, request(), 'approve')
    for (const hosts of ['', '*.example.org', 'example.org,https://docs.example.org', 'other.org']) {
      request().data!.hosts = hosts
      await expect(submitDecision(org().id, request(), 'approve')).rejects.toThrow(/verified/)
    }
    request().data!.hosts = 'example.org'
    org().settings.computerPublic = 'blocked'
    await expect(submitDecision(org().id, request(), 'approve')).rejects.toThrow(/Blocked/)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('sends a versioned decision only, without synthesizing approval, activity or delivery', async () => {
    call.mockResolvedValue({ ok: true })
    mount()
    expect(screen.queryByText('Simulated approval')).toBeNull()
    clickRequest()
    expect(screen.getByText('buyer@example.org')).toBeDefined()
    expect(screen.getByText('Please send the quote.')).toBeDefined()
    expect(screen.getByText(/Delivery is disabled/)).toBeDefined()
    click('Approve')
    await waitFor(() => expect(useApp.getState().modal).toBeUndefined())
    expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
      orgId: org().id,
      id: 'req',
      action: 'approve',
      version: 'version-1',
    })
    expect(useApp.getState().notice?.text).toContain('Nothing was sent.')
    expect(request().status).toBe('Pending')
    expect(org().events).toEqual([])
    expect(org().conversations[0].messages).toEqual([])
    expect(org().tasks[0].status).toBe('Waiting for approval')
  })

  it('requires reviewing the changed body and version before submitting', async () => {
    mount()
    clickRequest()
    const stale = request()
    act(() =>
      edit((o) => {
        o.approvals[0].data = { ...o.approvals[0].data, version: 'v2', body: 'Revised quote.' }
      }),
    )
    await expect(submitDecision(org().id, stale, 'approve')).rejects.toThrow(/changed/)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(call).not.toHaveBeenCalled()
    click('Review updated request')
    expect(screen.getByText('Revised quote.')).toBeDefined()
    call.mockRejectedValue(new Error('private service detail'))
    click('Approve')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Decision unconfirmed'))
    expect(screen.queryByText(/private service detail/)).toBeNull()
    expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
      orgId: org().id,
      id: 'req',
      action: 'approve',
      version: 'v2',
    })
    expect(request().status).toBe('Pending')
  })

  it('rejects concurrent submissions, paused dispatch, expired requests and inactive workplaces', async () => {
    call.mockResolvedValue({ ok: true })
    const result = submitDecision(org().id, request(), 'approve')
    await expect(submitDecision(org().id, request(), 'approve')).rejects.toThrow(/already/)
    await result
    org().paused = true
    await expect(submitDecision(org().id, request(), 'approve')).rejects.toThrow(/Resume/)
    org().paused = false
    request().expires = Date.now() - 1
    await expect(submitDecision(org().id, request(), 'approve')).rejects.toThrow(/expired/)
    useApp.setState({ locked: true })
    await expect(submitDecision(org().id, request(), 'decline')).rejects.toThrow(/changed/)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('declines before drafting feedback and never auto-sends the owner message', async () => {
    call.mockResolvedValue({ ok: true })
    mount()
    clickRequest()
    click('Request changes')
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Please include the deadline.' } })
    click('Decline and draft feedback')
    await waitFor(() => expect(org().conversations[0].draft).toContain('Please include the deadline.'))
    expect(org().conversations[0].draft).toContain('Earlier note.')
    expect(org().conversations[0].messages).toEqual([])
    expect(call).toHaveBeenCalledExactlyOnceWith('decision', {
      orgId: org().id,
      id: 'req',
      action: 'decline',
      version: 'version-1',
    })
  })

  it('keeps simulation decisions, stale checks and cross-company sharing out of Hermes', () => {
    const w = useApp.getState().ws
    const o = org()
    const before = structuredClone(w)
    expect(decide(w, o.id, request(), 'Approved', [], '')).toMatch(/changed/)
    expect(decide(w, o.id, o.approvals[1], 'Approved', [], '')).toMatch(/changed/)
    invalidateApprovals(before.orgs[0], o)
    expect(shareMessage(w, o, demo().id, 'mira', 'test')).toBe('blocked')
    expect(shareMessage(w, demo(), o.id, 'sam', 'test')).toBe('blocked')
    expect(w).toEqual(before)
    expect(call).not.toHaveBeenCalled()
  })

  it('previews only supported capabilities, with blocks taking precedence over reviews', async () => {
    const o = org(),
      employee = o.employees[0]
    expect(effectivePolicy(o, employee, 'browse').behavior).toBe('Approval required')
    expect(effectivePolicy(o, employee, 'spending').behavior).toBe('Blocked')
    expect(effectivePolicy(o, employee, 'files').behavior).toBe('Permitted')
    o.settings.approveFiles = true
    expect(effectivePolicy(o, employee, 'files').behavior).toBe('Approval required')
    o.policies.push({
      id: 'policy',
      name: 'No proposals',
      data: {
        action: 'communication',
        scope: 'd:Research',
        behavior: 'Block',
        condition: 'always',
        enabled: true,
      },
    })
    expect(effectivePolicy(o, employee, 'communication').behavior).toBe('Blocked')
    await expect(submitDecision(o.id, request(), 'approve')).rejects.toThrow(/No proposals/)
    expect(call).not.toHaveBeenCalled()
    render(
      <Tooltip.Provider>
        <Governance tab="Financial controls" />
      </Tooltip.Provider>,
    )
    expect(screen.queryByText(/Allow simulated spending/)).toBeNull()
    expect(screen.getByText(/Payment processing and credential access are blocked/)).toBeDefined()
  })

  it('never reports a pause on failed or mismatched acknowledgement and scopes successful changes', async () => {
    call
      .mockRejectedValueOnce(Error('offline'))
      .mockResolvedValueOnce({ paused: false, active: 0 })
      .mockResolvedValueOnce({ paused: true, active: 2 })
    for (let attempt = 0; attempt < 2; attempt++) {
      await requestEmergency(true, org().id)
      expect(org().paused).toBeFalsy()
      expect(useApp.getState().notice?.text).toContain('not confirmed')
    }
    await requestEmergency(true, org().id)
    expect(call).toHaveBeenLastCalledWith('emergency', { orgId: org().id, paused: true })
    expect(org().paused).toBe(true)
    expect(useApp.getState().notice?.text).toContain('2 active workers')
    expect(demo().paused).toBeFalsy()
    expect(org().events).toEqual([])
  })

  it('routes all-company stop and resume to the service while keeping demo operations local', async () => {
    call.mockResolvedValueOnce({ paused: true, active: 0 }).mockResolvedValueOnce({ paused: false, active: 0 })
    await requestEmergency(true)
    expect(call).toHaveBeenCalledExactlyOnceWith('emergency', { paused: true })
    expect(org().paused && demo().paused).toBe(true)
    await requestEmergency(false)
    expect(call).toHaveBeenLastCalledWith('emergency', { paused: false })
    expect(org().paused || demo().paused).toBe(false)
    await requestEmergency(true, demo().id)
    expect(call).toHaveBeenCalledTimes(2)
    expect(demo().paused).toBe(true)
    expect(org().paused).toBe(false)
  })
})

function clickRequest() {
  fireEvent.click(screen.getByRole('button', { name: /Review proposed draft/ }))
}
