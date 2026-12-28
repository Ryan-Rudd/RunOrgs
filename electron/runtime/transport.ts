import { createConnection, type Socket } from 'node:net'
import { connect as secureConnect } from 'node:tls'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

export const maxRequest = 8 * 1024 * 1024,
  maxResponse = 32 * 1024 * 1024
export function address(root: string) {
  if (process.platform === 'win32')
    return '\\\\.\\pipe\\runorgs-' + createHash('sha256').update(root).digest('hex').slice(0, 40)
  const path = join(root, 'control.sock')
  if (Buffer.byteLength(path) >= 103) throw Error('Use a shorter RUNORGS_HOME for the local socket.')
  return path
}
export function readMessage(s: Socket, max: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    function fail() {
      reject(Error('Execution service disconnected. Check the service and its credentials.'))
      s.destroy()
    }
    function receive(b: Buffer) {
      size += b.length
      if (size > max) return fail()
      chunks.push(b)
      if (!b.includes(10)) return
      s.off('data', receive)
      s.pause()
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        fail()
      }
    }
    s.on('data', receive)
    s.once('close', () => reject(Error('Execution service is offline.')))
    s.once('error', fail)
    s.setTimeout(60000, fail)
  })
}
export function trust(prefix: 'CLIENT' | 'TLS') {
  const read = (name: string) => {
    const path = process.env['RUNORGS_' + prefix + '_' + name]
    if (!path) throw Error('Remote execution requires a certificate, key and CA.')
    return readFileSync(path)
  }
  return {
    cert: read('CERT'),
    key: read('KEY'),
    ca: read('CA'),
    rejectUnauthorized: true,
    minVersion: 'TLSv1.3' as const,
  }
}
export async function call(root: string, method: string, payload: unknown = {}, localOnly = false) {
  const env = process.env
  const host = localOnly ? undefined : env.RUNORGS_REMOTE_HOST
  let token
  try {
    token = readFileSync(host ? env.RUNORGS_REMOTE_TOKEN_FILE || '' : join(root, 'control.token'), 'utf8').trim()
  } catch {
    throw Error(host ? 'Remote service token unavailable.' : 'Local service has not started.')
  }
  if (!/^[0-9a-f]{64}$/.test(token)) throw Error('Invalid execution service token.')
  const line = JSON.stringify({ token, method, payload }) + '\n'
  if (Buffer.byteLength(line) > maxRequest) throw Error('This execution request is too large.')
  const s = host
    ? secureConnect({ ...trust('CLIENT'), host, port: Number(env.RUNORGS_REMOTE_PORT || 8437) })
    : createConnection(address(root))
  const received = readMessage(s, maxResponse)
  s.once(host ? 'secureConnect' : 'connect', () => s.write(line))
  try {
    const result = (await received) as { ok: boolean; data?: unknown; error?: string }
    if (!result?.ok) throw Error(result?.error || 'Invalid execution service response.')
    return result.data
  } finally {
    s.destroy()
  }
}
