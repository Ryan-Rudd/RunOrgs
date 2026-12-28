import { mkdtemp, rm, symlink, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { describe, expect, it } from 'vitest'
import { BrowserManager } from './browser'
import { browserIdentity, findChrome, profileDirectory } from './browserChrome'
import { browserUrl, publicV4 } from './browserReader'
import type { ViewerAction } from './browserContract'

const orgId = 'org1',
  employeeId = 'employee',
  viewer = randomUUID()
describe('managed Chromium policy', () => {
  it('rejects non-public inputs and command injection before allocation', async () => {
    for (const address of [
      'file:///etc/hosts',
      'javascript:alert(1)',
      'http://example.org',
      'https://user@example.org',
      'https://localhost',
      'https://localhost.',
      'https://127.0.0.1',
      'https://[::1]',
      'https://example.org:8443',
      'https://example.org/?token=secret',
    ])
      expect(() => browserUrl(address, undefined, true)).toThrow()
    for (const ip of [
      '10.0.1.1',
      '100.67.0.2',
      '192.168.1.25',
      '127.0.0.1',
      '169.254.169.254',
      '::ffff:127.0.0.1',
      '0.0.0.0',
    ])
      expect(publicV4(ip)).toBe(false)
    expect(publicV4('93.184.216.34')).toBe(true)
    const browsers = new BrowserManager(tmpdir())
    for (const tool of [
      { action: 'read', url: 'https://user.example' },
      { action: 'start', profile: '/tmp' },
      { action: 'input', event: { kind: 'click', x: -5, y: 865 } },
      { action: 'input', event: { kind: 'Runtime.evaluate' } },
      { action: 'input', event: { kind: 'text', text: 'a'.repeat(513) } },
    ])
      await expect(browsers.request({ orgId, employeeId, viewer, ...tool })).rejects.toThrow(
        'Invalid browser command',
      )
    expect(await browsers.request({ orgId, employeeId, viewer, action: 'frame' })).toEqual({
      state: 'Offline',
      mine: false,
    })
  })
  it('isolates profiles, even with untrusted imported identifiers', async () => {
    const root = await mkdtemp(join(tmpdir(), 'ro-profile-'))
    try {
      const folder = profileDirectory(root, '../org', '../person')
      expect(folder).toBe(join(root, 'browser-profiles', browserIdentity('../org', '../person')))
      expect(profileDirectory(root, 'org2', '../person')).not.toBe(folder)
      if (process.platform !== 'win32') {
        expect((await stat(folder)).mode & 0o777).toBe(0o700)
        await symlink(folder, join(root, 'browser-profiles', browserIdentity('org3', '../person')))
        expect(() => profileDirectory(root, 'org3', '../person')).toThrow('unsafe')
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})

const live = process.env.RUNORGS_TEST_CHROME === '1'
it.skipIf(!live)(
  'launches isolated Chrome, streams real frames, protects owner input, restores profiles and releases idle sessions',
  async () => {
    expect(findChrome()).toBeTruthy()
    const root = await mkdtemp(join(tmpdir(), 'ro-browser-validation-'))
    const events: string[] = []
    const host = createServer((req, res) => {
      events.push(req.url || '')
      if (req.url === '/slow') return
      if (req.url === '/redirect') {
        res.writeHead(302, { Location: '/source' })
        res.end()
        return
      }
      res.setHeader('Content-Type', 'text/html')
      if (req.url === '/source')
        return res.end(
          '<h1>Quarterly report</h1><p>47 completed orders</p><script>fetch("/should-not-run")</script>',
        )
      if (req.url === '/login') return res.end('<form><input type="password"></form>')
      if (req.url === '/form')
        return res.end(`<!doctype html><body style="margin:0"><input style="width:180px;height:60px"><script>
      fetch(localStorage.getItem('flag')?'/restored':'/new')
      document.querySelector('input').addEventListener('input', e=>{if(e.target.value==='test') {
        localStorage.setItem('flag','yes');document.body.style.background='orange';fetch('/proof')
      }})
    </script>`)
      res.end()
    })
    await new Promise<void>((resolve) => host.listen(0, '127.0.0.1', resolve))
    const address = host.address()
    if (!address || typeof address === 'string') throw Error()
    const base = 'http://127.0.0.1:' + address.port
    const manager = new BrowserManager(root, { fixtureOrigin: base, idleMs: 5000, leaseMs: 1800, maximum: 1 })
    const request = (cmd: ViewerAction, who: string = viewer, company = orgId) =>
      manager.request({ orgId: company, employeeId, viewer: who, ...cmd })
    const read = (path: string) => manager.read(orgId, employeeId, base + path, new AbortController().signal)
    const began = performance.now()
    try {
      const first = await request({ action: 'start', headed: process.env.RUNORGS_TEST_HEADED === '1' })
      expect(first.state).toBe('Ready')
      console.log('Chromium startup ms', Math.round(performance.now() - began))
      await expect(request({ action: 'start' }, viewer, 'different')).rejects.toThrow('capacity')
      const preview = await request({ action: 'frame', thumbnail: true })
      expect(preview.frame?.startsWith('/9j/')).toBe(true)
      const initial = await request({ action: 'frame' })
      expect(initial.frame?.startsWith('/9j/')).toBe(true)
      expect(initial.version).toBeGreaterThan(preview.version!)
      const input = { action: 'input', event: { kind: 'text', text: 'test' } } as const
      await expect(request(input)).rejects.toThrow('Take control')
      await request({ action: 'take' })
      await expect(request({ action: 'take' }, randomUUID())).rejects.toThrow('other window')
      await expect(request(input, randomUUID())).rejects.toThrow('Take control')
      await expect(read('/source')).rejects.toThrow('unavailable')
      await request({ action: 'navigate', url: base + '/form' })
      await expect.poll(() => events.includes('/new')).toBe(true)
      await request({ action: 'input', event: { kind: 'click', x: 25, y: 20 } })
      await request(input)
      await expect.poll(() => events.includes('/proof')).toBe(true)
      await expect
        .poll(async () => (await request({ action: 'frame', version: initial.version })).version)
        .toBeGreaterThan(initial.version!)
      expect((await request({ action: 'release' })).state).toBe('Ready')
      await expect(request(input)).rejects.toThrow('Take control')
      await request({ action: 'stop' })
      await request({ action: 'start' })
      const taking = request({ action: 'take' })
      await expect(read('/source')).rejects.toThrow('unavailable')
      await taking
      await request({ action: 'navigate', url: base + '/form' })
      await expect.poll(() => events.includes('/restored')).toBe(true)
      await request({ action: 'release' })
      await request({ action: 'pause' })
      await expect(read('/source')).rejects.toThrow('unavailable')
      await request({ action: 'resume' })
      await request({ action: 'frame' })
      expect(await read('/source')).toContain('47 completed orders')
      await expect.poll(async () => (await request({ action: 'frame' })).frame?.startsWith('/9j/')).toBe(true)
      await expect(read('/source')).rejects.toThrow('Repeated')
      await expect(read('/login')).rejects.toThrow('verification')
      await expect(read('/redirect')).rejects.toThrow('302')
      expect(events.filter((e) => e === '/source')).toHaveLength(1)
      expect(events).not.toContain('/should-not-run')
      const pending = read('/slow').then(
        () => false,
        () => true,
      )
      await expect.poll(() => events.includes('/slow')).toBe(true)
      await request({ action: 'take' })
      expect(await pending).toBe(true)
      await wait(3000)
      expect((await request({ action: 'status' })).state).toBe('Paused')
      await expect(read('/source')).rejects.toThrow('unavailable')
      await expect.poll(async () => (await request({ action: 'status' })).state, { timeout: 6000 }).toBe('Offline')
    } finally {
      await manager.close()
      host.closeAllConnections()
      await new Promise<void>((resolve) => host.close(() => resolve()))
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
    }
  },
  40000,
)
