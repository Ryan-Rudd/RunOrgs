import { BlockList, isIP } from 'node:net'
import { networkInterfaces } from 'node:os'
import { lookup } from 'node:dns/promises'
import { networkHost } from '../../src/workstations/network'
import { publicV4 } from './browserReader'

// Conservative subset of IANA's globally routable space. Exclude protocol
// assignments, transition ranges, documentation and all IPv4-mapped forms.
const unicast = new BlockList()
unicast.addSubnet('2000::', 3, 'ipv6')
const excluded = new BlockList()
for (const [address, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['2620:4f:8000::', 48],
  ['3fff::', 20],
] as const)
  excluded.addSubnet(address, bits, 'ipv6')
for (const address of ['192.31.196.0', '192.52.193.0', '192.175.48.0']) excluded.addSubnet(address, 24)
excluded.addAddress('168.63.129.16') // Azure platform virtual address

export function publicDestination(address: string) {
  if (address.includes('%')) return false
  if (isIP(address) === 4) return publicV4(address) && !excluded.check(address)
  return isIP(address) === 6 && unicast.check(address, 'ipv6') && !excluded.check(address, 'ipv6')
}

export async function resolveDestination(host: string) {
  const name = networkHost(host)
  if (!name) throw Error('Invalid website.')
  // An absolute name avoids appending a private DNS search suffix. Inspect
  // *all* returned A/AAAA answers before choosing a single numeric endpoint.
  const answers = await lookup(name + '.', { all: true })
  const local = new BlockList()
  for (const list of Object.values(networkInterfaces())) {
    for (const address of list ?? []) {
      const family = address.family === 'IPv6' ? 'ipv6' : 'ipv4'
      const ip = address.address.split('%')[0]
      const bits = Number(address.cidr?.split('/')[1])
      local.addAddress(ip, family)
      if (bits > 0) local.addSubnet(ip, bits, family)
    }
  }
  if (
    !answers.length ||
    answers.some(
      ({ address, family }) => !publicDestination(address) || local.check(address, family === 6 ? 'ipv6' : 'ipv4'),
    )
  )
    throw Error('Private or reserved destination.')
  return answers.find((a) => a.family === 4)?.address ?? answers[0].address
}

export class HiddenIdentity extends Error {}

// Read only the first cleartext TLS ClientHello (RFC 8446 §4.1.2 and
// RFC 6066 §3). No CA, TLS interception, HTTP parser or credential handling.
// Return undefined while incomplete. Reject malformed or hidden identities.
export function helloHost(wire: Buffer): string | undefined {
  const invalid = () => {
    throw Error('Invalid TLS handshake.')
  }
  const parts: Buffer[] = []
  let start = 0
  let length = 0
  let end = Infinity
  while (length < end) {
    if (wire.length < start + 5) return
    if (wire[start] !== 22 || wire[start + 1] !== 3) return invalid()
    const size = wire.readUInt16BE(start + 3)
    if (!size || size > 16384 || parts.length === 16) return invalid()
    start += 5
    if (wire.length < start + size) return
    parts.push(wire.subarray(start, start + size))
    length += size
    start += size
    if (length >= 4 && !Number.isFinite(end)) {
      const header = Buffer.concat(parts, 4)
      if (header[0] !== 1) return invalid()
      end = 4 + header.readUIntBE(1, 3)
      if (end > 32768) return invalid()
    }
  }
  const hello = Buffer.concat(parts, end)
  let offset = 4 + 2 + 32 // handshake header, legacy_version, random
  function take(n: number) {
    if (!Number.isInteger(n) || n < 0 || offset + n > hello.length) return invalid()
    offset += n
    return hello.subarray(offset - n, offset)
  }
  const u16 = () => take(2).readUInt16BE()
  take(take(1)[0]) // session ID
  take(u16()) // cipher suites
  take(take(1)[0]) // compression
  if (u16() !== hello.length - offset) return invalid()
  let name: string | undefined
  while (offset < hello.length) {
    const type = u16()
    const value = take(u16())
    if (type === 0xfe0d) throw new HiddenIdentity()
    if (type !== 0) continue
    if (
      name ||
      value.length < 6 ||
      value.readUInt16BE() !== value.length - 2 ||
      value[2] !== 0 ||
      value.readUInt16BE(3) !== value.length - 5
    )
      return invalid()
    name = networkHost(value.toString('latin1', 5))
    if (!name) return invalid()
  }
  return name ?? invalid()
}
