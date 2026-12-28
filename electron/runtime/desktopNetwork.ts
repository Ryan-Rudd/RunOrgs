import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { connect, type Socket } from 'node:net'
import {
  networkHost,
  networkPolicySchema,
  offlineNetwork,
  permittedWebsite,
  type NetworkPolicy,
  type NetworkStatus,
} from '../../src/workstations/network'
import { helloHost, HiddenIdentity, resolveDestination } from './desktopDestination'

// Binary frames on the exec pipe. Neither the guest relay nor the bytes it
// produces are trusted. Only an approved CONNECT can allocate a host stream.
const READY = 0,
  OPEN = 1,
  DATA = 2,
  CLOSE = 3
type Tunnel = {
  id: number
  host: string
  address?: string
  hello: Buffer
  deadline: NodeJS.Timeout
  socket?: Socket
}
const offline = 'Offline. Allow public HTTPS websites in the computer network settings.'
const online = 'Public HTTPS only. Each connection must meet all active restrictions.'
const unavailable = 'Website relay unavailable. Check the installed computer image and restart this computer.'
const limit = 1024 * 1024
const empty = Buffer.alloc(0)

export class DesktopNetwork {
  private relay?: ChildProcessWithoutNullStreams
  private opening?: Promise<void>
  private active = new Map<number, Tunnel>()
  private policies: NetworkPolicy[] = [offlineNetwork]
  private state: NetworkStatus['state'] = 'offline'
  private detail = offline
  private diagnosticUntil = 0
  private allowed = 0
  private denied = 0
  private requests: number[] = []

  constructor(private spawnRelay: () => ChildProcessWithoutNullStreams) {}

  status(): NetworkStatus {
    return {
      state: this.state,
      active: this.active.size,
      allowed: this.allowed,
      denied: this.denied,
      detail:
        this.state === 'ready' && this.diagnosticUntil && Date.now() >= this.diagnosticUntil
          ? online
          : this.detail,
    }
  }

  async set(policies: NetworkPolicy[]) {
    const next = policies.length
      ? policies.map((p) => networkPolicySchema.safeParse(p).data ?? offlineNetwork)
      : [offlineNetwork]
    if (JSON.stringify(this.policies) !== JSON.stringify(next)) {
      this.policies = next
      // Invalidate sockets AND in-flight DNS decisions before yielding.
      for (const tunnel of this.active.values()) this.finish(tunnel)
      this.detail = online
      this.diagnosticUntil = 0
    }
    if (this.policies.some((p) => p.mode === 'offline')) {
      this.state = 'offline'
      this.detail = offline
      return
    }
    if (this.opening) return this.opening
    if (this.relay) {
      this.state = 'ready'
      return
    }
    this.state = 'starting'
    this.detail = 'Starting the website relay.'
    try {
      const child = (this.relay = this.spawnRelay())
      this.opening = this.listen(child)
      await this.opening
    } catch {
      this.close()
      this.state = 'error'
      this.detail = unavailable
      throw Error(unavailable)
    }
  }

  close() {
    const child = this.relay
    this.relay = this.opening = undefined
    this.state = 'offline'
    this.detail = offline
    for (const tunnel of this.active.values()) this.finish(tunnel)
    child?.stdin.end()
    child?.kill()
  }

  private listen(child: ChildProcessWithoutNullStreams) {
    return new Promise<void>((resolve, reject) => {
      let pending = empty
      let ready = false
      const failed = () => {
        clearTimeout(timer)
        if (this.relay === child) {
          this.close()
          this.state = 'error'
          this.detail = unavailable
          reject(Error(unavailable))
        } else resolve()
      }
      const timer = setTimeout(failed, 10000)
      child.on('error', failed).on('close', failed)
      child.stderr.on('error', failed).resume()
      child.stdin.on('error', failed).on('drain', () => {
        if (this.relay === child) for (const t of this.active.values()) t.socket?.resume()
      })
      child.stdout.on('error', failed).on('data', (chunk: Buffer) => {
        if (this.relay !== child) return
        pending = Buffer.concat([pending, chunk])
        while (pending.length >= 9 && this.relay === child) {
          const op = pending[0],
            id = pending.readUInt32BE(1),
            size = pending.readUInt32BE(5)
          if (size > 32768) return failed()
          if (pending.length < 9 + size) return
          const payload = pending.subarray(9, 9 + size)
          pending = pending.subarray(9 + size)
          if (!ready) {
            if (op !== READY || id !== 0 || size !== 0) return failed()
            clearTimeout(timer)
            ready = true
            this.opening = undefined
            if (!this.policies.some((p) => p.mode === 'offline')) {
              this.state = 'ready'
              this.detail = online
            }
            resolve()
          } else if (op === OPEN && id && size > 0 && size <= 254 && !this.active.has(id)) {
            this.open(id, payload.toString('latin1'))
          } else if (op === DATA && id && size > 0) {
            const tunnel = this.active.get(id)
            if (tunnel) this.receive(tunnel, payload)
          } else if (op === CLOSE && id && !size) {
            const tunnel = this.active.get(id)
            if (tunnel) this.finish(tunnel)
          } else return failed()
        }
      })
    })
  }

  private send(op: number, id: number, payload: Buffer = empty) {
    const output = this.relay?.stdin
    if (!output || output.destroyed) return false
    if (output.writableLength > 2 * limit) {
      this.close()
      this.state = 'error'
      this.detail = 'Website traffic exceeded the relay buffer. Restart this computer.'
      return false
    }
    const frame = Buffer.allocUnsafe(9 + payload.length)
    frame[0] = op
    frame.writeUInt32BE(id, 1)
    frame.writeUInt32BE(payload.length, 5)
    payload.copy(frame, 9)
    return output.write(frame)
  }

  private open(id: number, raw: string) {
    const host = networkHost(raw)
    const now = Date.now()
    this.requests = this.requests.filter((t) => now - t < 10000)
    if (this.active.size >= 32 || this.requests.length >= 256) {
      this.denied++
      this.diagnosticUntil = now + 10000
      this.detail = 'Too many website connections. Wait a few seconds and retry.'
      this.send(CLOSE, id)
      return
    }
    if (!host || !permittedWebsite(this.policies, host)) {
      this.denied++
      // Routine background requests should not immediately hide a more
      // specific DNS or TLS failure for an approved website.
      if (now >= this.diagnosticUntil) {
        this.diagnosticUntil = 0
        this.detail =
          this.state === 'offline'
            ? offline
            : 'Blocked requests can include background traffic. Check website rules if content is missing.'
      }
      this.send(CLOSE, id)
      return
    }
    this.requests.push(now)
    const t: Tunnel = {
      id,
      host,
      hello: empty,
      deadline: setTimeout(() => this.finish(t, 'Website connection timed out.'), 15000),
    }
    this.active.set(id, t)
    resolveDestination(host).then(
      (address) => {
        if (this.active.get(id) !== t) return
        t.address = address
        this.send(OPEN, id)
      },
      () => this.finish(t, 'Website not found or resolved to a restricted network.'),
    )
  }

  private receive(t: Tunnel, payload: Buffer) {
    if (!t.address) return this.finish(t, 'Invalid website request.')
    if (t.socket) {
      if (t.socket.writableLength > limit) return this.finish(t, 'Website upload stalled.')
      t.socket.write(payload)
      return
    }
    t.hello = Buffer.concat([t.hello, payload])
    try {
      const name = helloHost(t.hello)
      if (!name && t.hello.length < 65536) return
      if (name !== t.host)
        return this.finish(t, 'The TLS website identity did not match the approved destination.')
      // A literal numeric address prevents a second DNS lookup. Firefox
      // authenticates the certificate over this end-to-end encrypted stream.
      const socket = (t.socket = connect({ host: t.address, port: 443 }))
      socket.setTimeout(90000)
      socket.on('connect', () => {
        if (this.active.get(t.id) !== t) return
        clearTimeout(t.deadline)
        this.allowed++
        // A successful background request does not mean the failing script
        // or page recovered. Preserve the diagnostic briefly across traffic.
        if (Date.now() >= this.diagnosticUntil) {
          this.diagnosticUntil = 0
          this.detail = online
        }
      })
      socket.on('error', () => this.finish(t, 'Website connection failed. Check host connectivity.'))
      socket.on('close', () => this.finish(t))
      socket.on('timeout', () => this.finish(t))
      socket.on('data', (data: Buffer) => {
        if (this.active.get(t.id) !== t) return
        if (!this.send(DATA, t.id, data)) socket.pause()
      })
      socket.write(t.hello)
      t.hello = empty
    } catch (e) {
      this.finish(
        t,
        e instanceof HiddenIdentity
          ? 'This client requested encrypted hello. Use the managed Firefox browser in an updated computer image.'
          : 'Use HTTPS with a visible website identity.',
      )
    }
  }

  private finish(t: Tunnel, error?: string) {
    if (this.active.get(t.id) !== t) return
    this.active.delete(t.id)
    clearTimeout(t.deadline)
    t.socket?.destroy()
    if (error) {
      this.denied++
      this.detail = error
      this.diagnosticUntil = Date.now() + 30000
    }
    this.send(CLOSE, t.id)
  }
}
