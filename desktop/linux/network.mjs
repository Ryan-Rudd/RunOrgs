// Guest egress is available only through this broker. Each desk has a private
// stdio pipe. No host listener, TLS interception or persistent request log.
import dns from 'node:dns/promises'
import net from 'node:net'
import { networkInterfaces } from 'node:os'
import { publicAddress } from '../service/publicReader.mjs'

const READY = 0, OPEN = 1, ACCEPT = 2, DATA = 3, END = 4
const HEADER = 9, BLOCK = 32768, MiB = 1024 * 1024
const unavailable = 'The computer network stopped. Restart the computer to reconnect.'
const reserved = /(?:^|\.)(?:localhost|local|internal|home|lan|onion|arpa|corp|localdomain|invalid|test|example)$/
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

function hostname(value) {
  if (typeof value !== 'string' || value.length > 253 || !value.includes('.') || !/^[A-Za-z0-9.-]+$/.test(value)) return null
  const name = value.toLowerCase()
  if (reserved.test(name) || !name.split('.').every(part => label.test(part)) ||
      !/[a-z]/.test(name.split('.').at(-1)) || net.isIP(name)) return null
  // Reject alternative numeric hosts and malformed punycode too.
  try { return new URL('https://' + name).hostname === name ? name : null }
  catch { return null }
}

function policy({enabled,allowHosts = []} = {}) {
  if (enabled !== true) return null
  if (!Array.isArray(allowHosts) || allowHosts.length > 256) throw Error('Check the allowed websites.')
  const hosts = new Set(allowHosts.map(hostname))
  if (hosts.has(null) || hosts.has(undefined)) throw Error('Use exact public website names without ports or paths.')
  return hosts
}

// Inspect only the initial TLS handshake, never application data. A restricted
// desk also requires a matching SNI in the first ClientHello. Reject ambiguous
// or unsupported hellos rather than lifting the owner's restriction.
function helloAllowed(bytes, host, restricted) {
  if (bytes.length < 5) return null
  if (bytes[0] !== 22 || bytes[1] !== 3 || bytes[2] > 3) return false
  const len = bytes.readUInt16BE(3)
  if (len < 42 || len > 16384) return false
  if (bytes.length < 5 + len) return null
  const hello = bytes.subarray(5, 5 + len)
  if (hello[0] !== 1 || hello.readUIntBE(1, 3) !== len - 4) return false
  if (!restricted) return true
  try {
    let pos = 38 // handshake header, legacy_version, random
    pos += 1 + hello.readUInt8(pos)
    pos += 2 + hello.readUInt16BE(pos)
    pos += 1 + hello.readUInt8(pos)
    if (pos + 2 + hello.readUInt16BE(pos) !== len) return false
    pos += 2
    let match = false
    while (pos < len) {
      const type = hello.readUInt16BE(pos), size = hello.readUInt16BE(pos + 2)
      pos += 4
      if (pos + size > len) return false
      if (type === 0) {
        if (match || size < 6 || hello.readUInt16BE(pos) !== size - 2 || hello[pos+2] !== 0 ||
            hello.readUInt16BE(pos+3) !== size - 5 ||
            hostname(hello.toString('latin1', pos+5, pos+size)) !== host) return false
        match = true
      }
      pos += size
    }
    return match
  } catch { return false }
}

// The optional resolver and dialer are for trusted host-side tests only. No
// input from the renderer or the guest can supply them or change this policy.
export function connectProxy(child, {lookup = dns.lookup, connect = net.connect, ...initial} = {}) {
  let allowed = policy(initial)
  let readyPort = 0, closed = false, pending = Buffer.alloc(0)
  let windowStart = Date.now(), requests = 0, transferred = 0
  const clients = new Map()
  const local = new Set(Object.values(networkInterfaces()).flat().map(i => i.address))
  const {promise:ready,resolve,reject} = Promise.withResolvers()
  const setup = setTimeout(close, 10_000).unref()

  function send(kind, id, bytes) {
    if (closed) return
    if (child.stdin.destroyed || child.stdin.writableLength > 4 * MiB) return close()
    const buf = Buffer.allocUnsafe(HEADER + (bytes?.length || 0))
    buf[0] = kind
    buf.writeUInt32BE(id, 1)
    buf.writeUInt32BE(buf.length - HEADER, 5)
    bytes?.copy(buf, HEADER)
    if (!child.stdin.write(buf)) {
      for (const other of clients.values()) other.socket?.pause()
    }
  }

  function close() {
    if (closed) return
    closed = true
    clearTimeout(setup)
    if (!readyPort) reject(Error(unavailable))
    for (const client of clients.values()) client.stop()
    child.stdin.end()
  }

  function begin(id, authority) {
    if (clients.has(id)) return close()
    const host = authority.endsWith(':443') && hostname(authority.slice(0, -4))
    if (!allowed || !host || (allowed.size && !allowed.has(host)) || clients.size >= 64 ||
        ++requests > 600 || transferred > 256 * MiB) return send(END, id)

    const client = {stop, socket:null, connected:false, received:0, sent:0, hello:Buffer.alloc(0)}
    clients.set(id, client)
    const active = () => clients.get(id) === client
    const deadline = setTimeout(stop, 12_000).unref()
    const lifetime = setTimeout(stop, 10 * 60_000).unref()
    function stop() {
      if (!active()) return
      clients.delete(id)
      clearTimeout(deadline)
      clearTimeout(lifetime)
      client.socket?.destroy()
      send(END,id)
    }
    client.write = data => {
      if (!client.connected || (client.sent += data.length) > 16 * MiB ||
          client.socket.writableLength > 2 * MiB) return stop()
      if (client.hello) {
        const bytes = Buffer.concat([client.hello, data])
        const ok = helloAllowed(bytes, host, allowed.size > 0)
        if (ok === null) { client.hello = bytes; return }
        if (!ok) return stop()
        client.hello = null
        data = bytes
      }
      client.socket.write(data)
    }

    // Resolve afresh for every CONNECT. Pin a vetted numeric peer so the
    // browser cannot make a second, different resolution after approval.
    async function dial() {
      const addresses = await lookup(host, {all:true,order:'ipv4first'})
      if (!active()) return
      if (!addresses.length || addresses.some(({address,family}) => !publicAddress(address) ||
          local.has(address) || family !== net.isIP(address))) return stop()
      const {address,family} = addresses[0]
      const socket = connect({host:address, port:443, family})
      client.socket = socket
      socket.once('error',stop)
      socket.once('close',stop)
      socket.setTimeout(90_000,stop)
      socket.once('connect', () => {
        if (!active() || socket.remoteAddress !== address || socket.remotePort !== 443) return stop()
        client.connected = true
        clearTimeout(deadline)
        send(ACCEPT,id)
      })
      socket.on('data', data => {
        if (!active() || client.hello || quota(data.length) || (client.received += data.length) > 96 * MiB) return stop()
        for (let i=0; i<data.length; i+=BLOCK) send(DATA, id, data.subarray(i,i+BLOCK))
      })
    }
    dial().catch(stop)
  }

  function quota(bytes) {
    if (Date.now() - windowStart >= 60_000) {
      windowStart = Date.now()
      requests = transferred = 0
    }
    return (transferred += bytes) > 256 * MiB
  }

  function receive(chunk) {
    if (closed) return
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk
    while (!closed && pending.length >= HEADER) {
      const type = pending[0], id = pending.readUInt32BE(1), length = pending.readUInt32BE(5)
      if (!id || length > BLOCK) return close()
      if (pending.length < length + HEADER) return
      const data = pending.subarray(HEADER,HEADER+length)
      pending = pending.subarray(length+HEADER)
      if (!readyPort) {
        if (type !== READY || id > 65535 || length) return close()
        readyPort = id
        clearTimeout(setup)
        resolve(id)
      } else if (type === OPEN && length <= 257) {
        quota(0)
        begin(id, data.toString('latin1'))
      } else if (type === END && !length) clients.get(id)?.stop()
      else if (type === DATA && length) {
        const client = clients.get(id)
        if (quota(length)) client?.stop()
        else client?.write(data)
      } else return close()
    }
  }

  child.stdin.on('drain',() => { for (const client of clients.values()) client.socket?.resume() })
  child.on('error',close)
  child.stdin.on('error',close)
  child.stdout.on('error',close)
  child.stdout.on('end',close)
  child.once('exit',close)
  child.stdout.on('data',receive)
  return {
    ready, close,
    setPolicy(options) {
      if (closed) throw Error(unavailable)
      // Always fence old connections, even if the new policy is invalid.
      allowed = null
      for (const client of clients.values()) client.stop()
      allowed = policy(options)
    }
  }
}
