import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import {
  networkPolicySchema,
  networkPolicies,
  offlineNetwork,
  permittedWebsite,
  type NetworkPolicy,
} from '../../src/workstations/network'
import { helloHost, publicDestination, resolveDestination } from './desktopDestination'
import { DesktopNetwork } from './desktopNetwork'

const { lookup, connect } = vi.hoisted(() => ({ lookup: vi.fn(), connect: vi.fn() }))
vi.mock('node:dns/promises', () => ({ lookup }))
vi.mock('node:net', async (importActual) => ({ ...(await importActual<typeof import('node:net')>()), connect }))
vi.mock('node:os', () => ({
  networkInterfaces: () => ({ device: [{ family: 'IPv4', address: '93.184.213.10', cidr: '93.184.213.10/24' }] }),
}))

const approved = networkPolicySchema.parse({ mode: 'approved', approved: ['Example.org.', '*.EXAMPLE.org'] })
const standard = networkPolicySchema.parse({ mode: 'standard' })
const publicAnswer = { address: '93.184.216.34', family: 4 }
beforeEach(() => {
  lookup.mockReset().mockResolvedValue([publicAnswer])
  connect.mockReset()
})

it('intersects company policy, employee restrictions, domain boundaries, and browse permission', () => {
  const custom = networkPolicySchema.parse({ mode: 'custom', blocked: ['account.example.org'] })
  const effective = networkPolicies(approved, custom)
  expect(permittedWebsite(effective, 'example.org')).toBe(true)
  expect(permittedWebsite(effective, 'WWW.Example.Org.')).toBe(true)
  for (const value of ['elsewhere.org', 'badexample.org', 'a.account.example.org', 'account.example.org'])
    expect(permittedWebsite(effective, value)).toBe(false)
  expect(permittedWebsite(networkPolicies(approved, standard), 'elsewhere.org')).toBe(false)
  expect(permittedWebsite(networkPolicies(standard, custom), 'elsewhere.org')).toBe(true)
  expect(permittedWebsite(networkPolicies(standard, undefined, false), 'example.org')).toBe(false)
  expect(permittedWebsite(networkPolicies(null, approved), 'example.org')).toBe(false)
  expect(permittedWebsite(networkPolicies(standard, {} as NetworkPolicy), 'example.org')).toBe(false)
  expect(permittedWebsite([], 'example.org')).toBe(false)
  expect(networkPolicySchema.safeParse({ mode: 'approved' }).success).toBe(false)
  for (const value of [
    'localhost',
    'metadata.google.internal',
    '*.org',
    'https://example.org',
    '127.0.0.1',
    'a.example.org:2375',
    '[::1]',
    'api.example.org/path',
    'a@b.org',
    '*.*.example.org',
    'a.example.org\nX',
  ]) {
    expect(networkPolicySchema.safeParse({ mode: 'approved', approved: [value] }).success).toBe(false)
    expect(permittedWebsite([standard], value)).toBe(false)
  }
})

it('excludes private, reserved, mapped, transition, metadata and local interface addresses', async () => {
  for (const value of [
    '127.0.0.1',
    '192.168.16.1',
    '10.0.0.1',
    '169.254.169.254',
    '168.63.129.16',
    '172.17.0.1',
    '100.100.100.200',
    '198.18.1.1',
    '203.0.113.1',
    '239.0.0.1',
    '255.255.255.255',
    'localhost',
    '::1',
    '::',
    'fe80::1%en0',
    'fd00:ec2::254',
    '::ffff:192.168.1.1',
    '::ffff:8.8.8.8',
    '64:ff9b::7f00:1',
    '2002::1',
    '2001:db8::12',
    '3fff::1',
    '2001:1::1',
  ])
    expect(publicDestination(value), value).toBe(false)
  expect(publicDestination('2606:4700:4700::1111')).toBe(true)
  expect(publicDestination('93.184.216.34')).toBe(true)
  for (const unsafe of [
    { address: 'fd00::1', family: 6 },
    { address: '93.184.213.11', family: 4 },
  ]) {
    lookup.mockResolvedValueOnce([publicAnswer, unsafe])
    await expect(resolveDestination('example.org')).rejects.toThrow(/private|reserved/i)
  }
  lookup.mockResolvedValueOnce([{ address: '2606:4700:4700::1111', family: 6 }])
  await expect(resolveDestination('example.org')).resolves.toBe('2606:4700:4700::1111')
})

const u16 = (n: number) => Buffer.from([n >>> 8, n & 255])
const sized = (b: Buffer) => Buffer.concat([u16(b.length), b])
const record = (b: Buffer) => Buffer.concat([Buffer.from([22, 3, 1]), sized(b)])
function handshake(host: string, extra = Buffer.alloc(0)) {
  const name = Buffer.concat([Buffer.from([0]), sized(Buffer.from(host))])
  const extensions = Buffer.concat([u16(0), sized(sized(name)), extra])
  const hello = Buffer.concat([
    Buffer.from([3, 3]),
    Buffer.alloc(32),
    Buffer.from([0, 0, 2, 19, 1, 1, 0]),
    sized(extensions),
  ])
  return Buffer.concat([Buffer.from([1, 0]), sized(hello), hello])
}
it('requires one visible, complete server identity even across fragmented TLS records', () => {
  const hello = handshake('example.org')
  const data = Buffer.concat([record(hello.subarray(0, 2)), record(hello.subarray(2))])
  for (let i = 0; i < data.length; i++) expect(helloHost(data.subarray(0, i))).toBeUndefined()
  expect(helloHost(data)).toBe('example.org')
  for (const invalid of [handshake('127.0.0.1'), handshake('a.org', Buffer.from([254, 13, 0, 0]))])
    expect(() => helloHost(record(invalid))).toThrow()
  expect(() => helloHost(Buffer.from('GET /'))).toThrow()
})

function frame(op: number, id: number, data: string | Buffer = '') {
  const header = Buffer.alloc(9)
  header[0] = op
  header.writeUInt32BE(id, 1)
  header.writeUInt32BE(data.length, 5)
  return Buffer.concat([header, Buffer.from(data)])
}
const flush = () => new Promise<void>((done) => setImmediate(done))
async function fixture() {
  const stdout = new PassThrough()
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout,
    stderr: new PassThrough(),
    kill: vi.fn(),
  })
  const spawn = vi.fn(() => child as unknown as ChildProcessWithoutNullStreams)
  const relay = new DesktopNetwork(spawn)
  await relay.set([offlineNetwork])
  expect(spawn).not.toHaveBeenCalled()
  const start = relay.set([approved])
  stdout.write(frame(0, 0).subarray(0, 4))
  stdout.write(frame(0, 0).subarray(4))
  await start
  return { relay, stdout, child }
}
describe('untrusted relay boundary', () => {
  it('pins the selected endpoint and closes the live stream on stricter policy', async () => {
    const { relay, stdout } = await fixture()
    const socket = Object.assign(new EventEmitter(), { setTimeout: vi.fn(), destroy: vi.fn(), write: vi.fn() })
    connect.mockReturnValueOnce(socket)
    stdout.write(frame(1, 1, 'example.org'))
    await flush()
    expect(lookup).toHaveBeenCalledExactlyOnceWith('example.org.', { all: true })
    expect(connect).not.toHaveBeenCalled()
    const hello = record(handshake('example.org'))
    stdout.write(frame(2, 1, hello.subarray(0, 10)))
    stdout.write(frame(2, 1, hello.subarray(10)))
    expect(connect).toHaveBeenCalledExactlyOnceWith({ host: publicAnswer.address, port: 443 })
    expect(socket.write).toHaveBeenCalledWith(hello)
    socket.emit('connect')
    expect(relay.status()).toMatchObject({ active: 1, allowed: 1, denied: 0 })
    stdout.write(frame(1, 2, 'background.other.org'))
    expect(relay.status()).toMatchObject({ state: 'ready', active: 1, allowed: 1, denied: 1 })
    expect(relay.status().detail).toContain('background traffic')
    await relay.set([approved])
    expect(socket.destroy).not.toHaveBeenCalled()
    await relay.set([offlineNetwork])
    expect(socket.destroy).toHaveBeenCalledOnce()
    stdout.write(frame(1, 3, 'example.org'))
    expect(lookup).toHaveBeenCalledOnce()
    expect(relay.status()).toMatchObject({ state: 'offline', active: 0, denied: 2 })
    relay.close()
  })
  it('checks new destinations and DNS every time, with no stale decision after revocation', async () => {
    const { relay, stdout } = await fixture()
    stdout.write(frame(1, 1, 'redirect.other.org'))
    expect(lookup).not.toHaveBeenCalled()
    stdout.write(frame(1, 2, 'example.org'))
    await flush()
    stdout.write(frame(2, 2, record(handshake('other.org'))))
    lookup.mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }])
    stdout.write(frame(1, 3, 'example.org'))
    await flush()
    stdout.write(frame(1, 4, 'example.org'))
    await relay.set([offlineNetwork])
    await flush()
    stdout.write(frame(2, 4, record(handshake('example.org'))))
    expect(connect).not.toHaveBeenCalled()
    expect(lookup).toHaveBeenCalledTimes(3)
    expect(relay.status()).toMatchObject({ active: 0, allowed: 0, denied: 3 })
    expect(JSON.stringify(relay.status())).not.toContain('example.org')
    relay.close()
  })
  it('fails closed on invalid frame sizes without exposing stderr', async () => {
    const { relay, stdout, child } = await fixture()
    child.stderr.write('secret')
    stdout.write(frame(1, 1, Buffer.alloc(32769)))
    expect(child.kill).toHaveBeenCalled()
    expect(relay.status().state).toBe('error')
    expect(JSON.stringify(relay.status())).not.toContain('secret')
  })
  it('preserves a failed asset diagnostic through unrelated successful traffic and then clears it', async () => {
    const { relay, stdout } = await fixture()
    const now = Date.now()
    const time = vi.spyOn(Date, 'now').mockReturnValue(now)
    try {
      lookup.mockRejectedValueOnce(Error('sensitive DNS failure details'))
      stdout.write(frame(1, 1, 'assets.example.org'))
      await flush()
      const socket = Object.assign(new EventEmitter(), { setTimeout: vi.fn(), destroy: vi.fn(), write: vi.fn() })
      connect.mockReturnValueOnce(socket)
      stdout.write(frame(1, 2, 'example.org'))
      await flush()
      stdout.write(frame(2, 2, record(handshake('example.org'))))
      socket.emit('connect')
      expect(relay.status().detail).toContain('restricted network')
      expect(JSON.stringify(relay.status())).not.toMatch(/sensitive|example.org/)
      time.mockReturnValue(now + 31000)
      expect(relay.status().detail).toContain('Public HTTPS')
    } finally {
      time.mockRestore()
      relay.close()
    }
  })
  it('rejects ECH before dialing and keeps actionable diagnostics across background denials', async () => {
    const { relay, stdout } = await fixture()
    stdout.write(frame(1, 1, 'example.org'))
    await flush()
    stdout.write(frame(2, 1, record(handshake('example.org', Buffer.from([254, 13, 0, 0])))))
    stdout.write(frame(1, 2, 'background.other.org'))
    expect(relay.status().detail).toContain('encrypted hello')
    expect(connect).not.toHaveBeenCalled()
    await relay.set([offlineNetwork])
    expect(relay.status().detail).toContain('Offline')
    relay.close()
  })
})
