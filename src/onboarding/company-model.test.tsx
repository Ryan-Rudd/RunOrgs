// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { newOrg } from '../model'
import { blank, useApp } from '../store'
import { Intelligence } from './Intelligence'
import type { ActiveConnection } from './runtime-types'

const a = newOrg('Cove Desk'),
  b = newOrg('Fieldwork'),
  demo = newOrg('Demo only')
a.settings.execution = b.settings.execution = 'hermes'
demo.demo = true
const inherited: ActiveConnection = {
  provider: 'OpenAI',
  model: 'original-id',
  ready: true,
  hasKey: true,
  overridden: false,
}
const changed: ActiveConnection = { ...inherited, model: 'gpt-6.3-astra', overridden: true }
const runtime = vi.fn<(op: string, data: Record<string, unknown>) => Promise<unknown>>()
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const confirm = () =>
  fireEvent.click(screen.getByRole('checkbox', { name: /Use this connection for Cove Desk only/ }))
const ready = async () => {
  render(<Intelligence orgId={a.id} />)
  await screen.findByText('Shared default')
}
function delayed<T>() {
  let finish!: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

describe('Company model settings', () => {
  beforeEach(() => {
    useApp.setState({
      loaded: true,
      ws: { ...blank(), ready: true, active: a.id, orgs: [a, b, demo] },
      confirm: undefined,
    })
    runtime.mockReset()
    runtime.mockImplementation(async (method, payload) => {
      if (method === 'health') return { remote: false }
      if (method === 'config')
        return payload.orgId === b.id
          ? {
              ...inherited,
              provider: 'Ollama',
              endpoint: 'http://127.0.0.1:11434',
              model: 'other-id',
              hasKey: false,
            }
          : payload.orgId
            ? inherited
            : { ...inherited, overriddenOrgIds: [b.id] }
      if (method === 'models') return ['gpt-6.3-astra', 'Case-Sensitive-ID', 'Case-Sensitive-ID']
      if (method === 'configure') return { ...changed, reasoningEffort: payload.reasoningEffort }
      if (method === 'inheritProvider') return inherited
      if (method === 'oauth') return { state: 'connected' }
      throw Error('Unexpected method')
    })
    Object.defineProperty(window, 'desktop', { configurable: true, value: { runtime } })
  })
  afterEach(() => {
    cleanup()
    delete window.desktop
  })

  it('loads only on demand, filters literal IDs and applies an acknowledged company override', async () => {
    await ready()
    expect(runtime).toHaveBeenCalledWith('config', { orgId: a.id })
    expect(field('Provider').value).toBe('OpenAI')
    expect(field('Default model').value).toBe(inherited.model)
    expect(screen.queryByLabelText('OpenAI API key')).toBeNull()
    expect(screen.getByText(/separate in-memory copy/)).toBeDefined()
    expect(runtime).not.toHaveBeenCalledWith('models', expect.anything())
    click('Load models')
    await screen.findByLabelText('Search models')
    expect(runtime).toHaveBeenCalledWith('models', { orgId: a.id, provider: 'OpenAI', reuseKey: true })
    type('Search models', 'missing')
    expect(screen.getByText(/No matching models/)).toBeDefined()
    type('Search models', 'sensitive')
    click('Case-Sensitive-ID')
    expect(field('Default model').value).toBe('Case-Sensitive-ID')
    type('Search models', 'astra')
    click('gpt-6.3-astra')
    expect(field('Reasoning effort').value).toBe('')
    expect((screen.getByRole('button', { name: 'Verify and use model' }) as HTMLButtonElement).disabled).toBe(true)
    type('Reasoning effort', 'max')
    confirm()
    click('Verify and use model')
    await screen.findByText('Company override')
    expect(runtime).toHaveBeenCalledWith('configure', {
      orgId: a.id,
      provider: 'OpenAI',
      model: 'gpt-6.3-astra',
      reasoningEffort: 'max',
      reuseKey: true,
    })
    expect(field('Reasoning effort').value).toBe('max')
    expect(screen.getByText('Reasoning effort · Max')).toBeDefined()
    click('Use shared default')
    expect(useApp.getState().confirm?.title).toBe('Use the shared default?')
    expect(runtime).not.toHaveBeenCalledWith('inheritProvider', expect.anything())
    await act(async () => {
      useApp.getState().confirm?.action()
    })
    expect(runtime).toHaveBeenCalledWith('inheritProvider', { orgId: a.id })
    expect(screen.getByText('Shared default')).toBeDefined()
    expect(field('Default model').value).toBe(inherited.model)
    expect(runtime).not.toHaveBeenCalledWith('disconnect', expect.anything())
  })

  it('offers only catalog models and no ID textbox', async () => {
    await ready()
    expect(screen.queryByRole('textbox', { name: 'Default model' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'gpt-6.3-astra' })).toBeNull()
    click('Load models')
    await screen.findByLabelText('Search models')
    click('gpt-6.3-astra')
    expect(field('Default model').value).toBe('gpt-6.3-astra')
    expect(field('Reasoning effort').value).toBe('')
  })
  it('matches all search words only against IDs returned by the provider', async () => {
    await ready()
    click('Load models')
    await screen.findByLabelText('Search models')
    type('Search models', '6.3-astra ULTRA')
    expect(screen.getByText(/No matching models/)).toBeDefined()
    runtime.mockResolvedValueOnce(['gpt-6.3-astra-ultra', 'gpt-6.3-astra'])
    click('Load models')
    await screen.findByLabelText('Search models')
    type('Search models', '6.3-astra ULTRA')
    expect(screen.queryByRole('button', { name: 'gpt-6.3-astra' })).toBeNull()
    click('gpt-6.3-astra-ultra')
    expect(field('Default model').value).toBe('gpt-6.3-astra-ultra')
    expect(screen.queryByLabelText('Reasoning effort')).toBeNull()
  })
  it('keeps the exact OpenAI example opt-in, with no special setting on other IDs or providers', async () => {
    await ready()
    click('Load models')
    await screen.findByLabelText('Search models')
    click('gpt-6.3-astra')
    expect(field('Reasoning effort').value).toBe('')
    type('Reasoning effort', 'xhigh')
    click('Case-Sensitive-ID')
    expect(screen.queryByLabelText('Reasoning effort')).toBeNull()
    expect(field('Default model').value).toBe('Case-Sensitive-ID')
    click('gpt-6.3-astra')
    expect(field('Reasoning effort').value).toBe('')
    confirm()
    click('Verify and use model')
    await screen.findByText('Company override')
    expect(runtime).toHaveBeenCalledWith('configure', {
      orgId: a.id,
      provider: 'OpenAI',
      model: 'gpt-6.3-astra',
      reuseKey: true,
    })
    type('Provider', 'OpenRouter')
    expect(screen.queryByLabelText('Reasoning effort')).toBeNull()
    expect(screen.queryByRole('button', { name: 'gpt-6.3-astra' })).toBeNull()
  })
  it('clears credentials on endpoint changes, discards stale results and masks key-bearing diagnostics', async () => {
    await ready()
    type('Provider', 'Custom OpenAI-compatible endpoint')
    const label = 'Custom OpenAI-compatible endpoint API key (optional)'
    type('Endpoint', 'http://127.0.0.1:18888')
    type(label, 'hidden-test-value')
    const list = delayed<string[]>()
    runtime.mockImplementationOnce(() => list.promise)
    click('Load models')
    expect(runtime).toHaveBeenCalledWith('models', {
      orgId: a.id,
      provider: 'Custom OpenAI-compatible endpoint',
      key: 'hidden-test-value',
      endpoint: 'http://127.0.0.1:18888',
    })
    type('Endpoint', 'https://example.org')
    expect(field(label).value).toBe('')
    await act(async () => {
      list.finish(['old-server-model'])
    })
    expect(screen.queryByText('old-server-model')).toBeNull()
    type('Provider', 'OpenAI')
    fireEvent.click(screen.getByRole('checkbox', { name: /Reuse current session key/ }))
    type('OpenAI API key', 'hidden-test-value')
    runtime.mockRejectedValueOnce(Error('secret hidden-test-value'))
    click('Load models')
    const error = await screen.findByRole('alert')
    expect(error.textContent).not.toContain('hidden-test-value')
    expect(field('OpenAI API key').value).toBe('')
    expect(JSON.stringify(useApp.getState().ws)).not.toContain('hidden-test-value')
  })
  it('resets pending choices and password fields when a different company opens', async () => {
    const busy = vi.fn()
    const view = render(<Intelligence orgId={a.id} onBusy={busy} />)
    await screen.findByText('Shared default')
    fireEvent.click(screen.getByRole('checkbox', { name: /Reuse current session key/ }))
    type('OpenAI API key', 'private-test')
    const input = field('OpenAI API key')
    click('Load models')
    await screen.findByLabelText('Search models')
    const pending = delayed<ActiveConnection>()
    runtime.mockImplementationOnce(() => pending.promise)
    click('gpt-6.3-astra')
    confirm()
    click('Verify and use model')
    view.rerender(<Intelligence orgId={b.id} />)
    await screen.findByText('Shared default')
    expect(busy).toHaveBeenLastCalledWith(false)
    expect(input.value).toBe('')
    await act(async () => {
      pending.finish(changed)
    })
    expect(field('Default model').value).toBe('other-id')
    expect(field('Endpoint').value).toBe('http://127.0.0.1:11434')
    expect(screen.queryByText('Company override')).toBeNull()
  })
  it('checks the shared ChatGPT identity without exposing account sign-out or a new sign-in', async () => {
    await ready()
    type('Provider', 'openai-codex')
    await screen.findByLabelText('Default model')
    expect(runtime).toHaveBeenCalledWith('oauth', { action: 'status' })
    expect(screen.queryByText('Disconnect ChatGPT')).toBeNull()
    await screen.findByLabelText('Search models')
    expect(runtime).toHaveBeenCalledWith('models', { orgId: a.id, provider: 'openai-codex' })
    expect(screen.queryByText('Start device sign-in')).toBeNull()
    expect(screen.queryByText('Remove')).toBeNull()
  })
  it('excludes overridden companies from the default connection notice and skips demo configurations', async () => {
    const view = render(<Intelligence orgId={demo.id} />)
    expect(runtime).not.toHaveBeenCalled()
    view.rerender(<Intelligence />)
    await waitFor(() => expect(screen.getByText(/OpenAI · original-id/)).toBeDefined())
    click(/^Use an OpenAI API key/)
    expect(screen.getByText(/^Applies to/).textContent).toContain('Cove Desk')
    expect(screen.getByText(/^Applies to/).textContent).not.toContain('Fieldwork')
    expect(screen.getByText(/^Applies to/).textContent).not.toContain('Demo only')
    click('Load models')
    await screen.findByLabelText('Search models')
    expect(runtime).toHaveBeenCalledWith('models', { provider: 'OpenAI', reuseKey: true })
  })
})
