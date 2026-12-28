import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GuestBrowser, type GuestBrowserAction } from './guestBrowser'
import type { NetworkPolicy } from '../../src/workstations/network'

vi.mock('node:child_process', () => ({ spawn: vi.fn() }))
vi.mock('node:timers/promises', () => ({ setTimeout: async () => {} }))
const url = 'https://example.org/'
const rules: NetworkPolicy[] = [{ mode: 'approved', approved: ['example.org'], blocked: [] }]
const navigate = { op: 'navigate', url } as const
const element = { 'element-6066-11e4-a52e-4f735466cecf': 'abab-1234' }
const create = () => new GuestBrowser('docker', 'unix:///var/run/docker.sock', 'runorgs-guest-test')

function bridge(page: Record<string, unknown> = {}, next?: (method: string, script: string) => void) {
  const stdin = new PassThrough(),
    stdout = new PassThrough(),
    stderr = new PassThrough()
  const calls: string[] = []
  const handle = Object.assign(new EventEmitter(), { stdin, stdout, stderr, kill: () => true })
  vi.mocked(spawn).mockReturnValue(handle as unknown as ChildProcessWithoutNullStreams)
  stdin.on('data', (chunk) => {
    const [method, body] = JSON.parse(chunk.toString())
    calls.push(method)
    next?.(method, body.script || '')
    const value =
      method === 'ExecuteScript'
        ? body.script.startsWith('return document.documentURI')
          ? page.failed
            ? null
            : page.location || url
          : { url, paragraphs: ['Example Domain'], ...page }
        : undefined
    queueMicrotask(() => stdout.write(JSON.stringify({ ok: true, value }) + '\n'))
  })
  return calls
}

describe('visible employee browser boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  it('rejects arbitrary controls and unapproved or transactional URLs before invoking Docker', async () => {
    const driver = create()
    for (const href of [
      'file:///etc/passwd',
      'https://name@example.org',
      'https://example.org:82/',
      'http://example.org',
      'https://other.org',
      'https://example.org/logout',
      'https://example.org/delete',
      'https://example.org/path?token=x',
      'https://example.org/%2564elete',
      'https://127.0.0.1',
      'https://example.org/#signed',
    ]) {
      await expect(driver.step({ op: 'navigate', url: href }, rules)).rejects.toThrow()
    }
    for (const input of [
      { op: 'run', script: 'example' },
      { ...navigate, script: 'example' },
      { op: 'click', id: 1 },
      { op: 'keys', key: 'Enter' },
      { op: 'search', query: 'foo\uE007' },
      { op: 'signIn', url },
    ]) {
      await expect(driver.step(input as GuestBrowserAction, rules)).rejects.toThrow()
    }
    await expect(driver.step(navigate, [])).rejects.toThrow()
    await expect(
      driver.step(navigate, [...rules, { mode: 'standard', blocked: ['example.org'], approved: [] }]),
    ).rejects.toThrow()
    expect(spawn).not.toHaveBeenCalled()
  })
  it('never treats an internal Firefox error page as site content', async () => {
    const driver = create()
    bridge({ failed: true, paragraphs: ['Proxy server refused the connection'] })
    await expect(driver.step(navigate, rules)).rejects.toThrow(/Firefox/)
    driver.close()
  })
  it.each(['temporary', 'taken over', 'employee'])('protects %s windows when switching tasks', async (kind) => {
    const driver = create()
    const calls = bridge()
    const context = { session: kind === 'employee' ? 'employee' : 'public', taskId: 'first' } as const
    await driver.step(navigate, rules, () => {}, undefined, context)
    await driver.step({ op: 'observe' }, rules, () => {}, undefined, context)
    expect(calls).not.toContain('RetirePublic')
    if (kind === 'taken over') await driver.drain()
    const next = bridge()
    await driver.step(navigate, rules, undefined, undefined, { taskId: 'next' })
    expect(calls.includes('RetirePublic')).toBe(kind === 'temporary')
    expect(next.slice(0, 2)).toEqual(['NewSession', 'Navigate'])
    driver.close()
  })
  it('gates employee mode and never reads a requested sign-in page', async () => {
    const driver = create(),
      calls = bridge({ paragraphs: ['private'] })
    const employee = { session: 'employee' } as const
    const action = { op: 'signIn', url } as const
    await expect(driver.step(action, rules, undefined, undefined, employee)).rejects.toThrow()
    const view = await driver.step(action, rules, () => {}, undefined, employee)
    expect(calls).toEqual(['NewSession', 'Navigate'])
    expect(view).toMatchObject({ handoff: 'sign-in', text: '', title: '', links: [], headings: [] })
    driver.close()
  })
  it.each(['restricted', 'sign-in', 'challenge'])('discards all returned content on %s pages', async (handoff) => {
    const driver = create()
    bridge({ handoff, title: 'private', paragraphs: ['private'], headings: ['private'] })
    expect(JSON.stringify(await driver.step(navigate, rules))).not.toContain('private')
    driver.close()
  })
  it('keeps local handles for filtered article links and drops them on takeover', async () => {
    const driver = create()
    const calls = bridge({
      paragraphs: ['Author private@example.org token: secretvalue'],
      links: ['wiki/Demo', 'wiki/Buy', 'wiki/Topic?token=x', 'payment/confirm', 'wiki/Login', 'orders/submit'].map(
        (path) => ({ node: element, label: 'Article', href: url + path }),
      ),
    })
    const view = await driver.step(navigate, rules)
    expect(view.links).toEqual([{ id: 1, label: 'Article' }])
    expect(JSON.stringify(view)).not.toMatch(/secretvalue|private@example|abab-1234/)
    await driver.drain()
    await expect(driver.step({ op: 'click', id: 1 }, rules)).rejects.toThrow()
    expect(calls).not.toContain('ElementClick')
    driver.close()
  })
  it('rechecks current control before issuing each command and invalidates queued steps', async () => {
    const driver = create(),
      calls = bridge()
    let checks = 0
    await expect(
      driver.step(navigate, rules, () => {
        if (++checks === 2) throw Error('paused')
      }),
    ).rejects.toThrow('paused')
    expect(calls).toEqual(['NewSession'])
    const next = driver.step(navigate, rules)
    await driver.drain()
    await expect(next).rejects.toThrow('interrupted')
    expect(calls).not.toContain('Navigate')
    driver.close()
  })
})

describe('browser recovery and navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  it('observes delayed content, retries a blank public GET just once, and never replays an employee GET', async () => {
    const page = { loading: true, retryable: true }
    const driver = create()
    let starts = 0
    const calls = bridge(page, (method) => {
      if (method === 'Navigate' && ++starts === 2) page.loading = false
    })
    const view = await driver.step(navigate, rules)
    expect(view.actions).toContain('Retried a public page that did not finish loading')
    expect(calls.filter((m) => m === 'Navigate')).toHaveLength(2)
    expect(view.text).toEqual('Example Domain')
    driver.close()
    const employee = create()
    const employeeCalls = bridge({ loading: true, retryable: true })
    await expect(employee.step(navigate, rules, () => {}, undefined, { session: 'employee' })).rejects.toThrow(
      'no usable content',
    )
    expect(employeeCalls.filter((m) => m === 'Navigate')).toHaveLength(1)
    employee.close()
  })
  it.each([
    [{ location: 'dns' }, 'resolve'],
    [{ location: 'certificate' }, 'TLS'],
    [{ location: 'proxy' }, 'relay'],
    [{ status: 429 }, 'limiting'],
    [{ status: 503 }, 'HTTP 503'],
  ] as const)('stops on %s with a sanitized diagnostic', async (meta, expected) => {
    const driver = create()
    const calls = bridge({ ...meta, paragraphs: ['testcanary'], retryable: true })
    await expect(driver.step(navigate, rules)).rejects.toThrow(expected)
    expect(calls.filter((m) => m === 'Navigate')).toHaveLength(1)
    driver.close()
  })
  it('only offers adjacent same-path pagination, waiting for row content after an SPA changes URL', async () => {
    const driver = create()
    const page = {
      pageNumber: 1,
      paragraphs: ['Row 1'],
      links: ['?page=2', '?page=3', '?page=2&key=x', 'other?page=2', '?page=02', '?p=2'].map((path) => ({
        href: url + path,
        label: 'Next page (2)',
        node: element,
      })),
    }
    let reads = 0
    const calls = bridge(page, (method, script) => {
      if (method === 'ElementClick') page.pageNumber = 2
      if (page.pageNumber === 2 && script.includes('const wanted=') && ++reads === 3) page.paragraphs = ['Row 2']
    })
    const view = await driver.step(navigate, rules)
    expect(view.links).toEqual([{ id: 1, label: 'Next page (2)' }])
    const next = await driver.step({ op: 'click', id: 1 }, rules)
    expect(next.text).toEqual('Row 2')
    expect(next.actions).toContain('Opened page 2')
    expect(JSON.stringify(next)).not.toContain('?page=')
    expect(calls.filter((m) => m === 'ElementClick')).toHaveLength(1)
    driver.close()
  })
  it('stops on unchanged content without repeating a click', async () => {
    const driver = create()
    const calls = bridge({ links: [{ node: element, href: url + 'wiki/Demo', label: 'Demo' }] })
    await driver.step(navigate, rules)
    await expect(driver.step({ op: 'click', id: 1 }, rules)).rejects.toThrow('not repeated')
    expect(calls.filter((m) => m === 'ElementClick')).toHaveLength(1)
    driver.close()
  })
})
