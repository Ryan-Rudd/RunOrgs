import { createServer, type Socket } from 'node:net'
import { createServer as secureServer } from 'node:tls'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { Service } from './service'
import { address, call, maxRequest, maxResponse, readMessage, trust } from './transport'

const env = process.env
const root = resolve(env.RUNORGS_HOME || join(homedir(), '.runorgs'))
const envelope = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  method: z.string().max(60),
  payload: z.unknown(),
})

async function serve() {
  process.umask(0o077)
  mkdirSync(root, { recursive: true, mode: 0o700 })
  if (!lstatSync(root).isDirectory() || root === homedir() || root === resolve('/'))
    throw Error('Use a dedicated RUNORGS_HOME directory.')
  const socket = address(root)
  const lock = new DatabaseSync(join(root, 'instance.sqlite'))
  lock.exec('BEGIN EXCLUSIVE')
  if (process.platform !== 'win32') {
    if ((lstatSync(root).mode & 0o077) !== 0) throw Error('RUNORGS_HOME must be private (chmod 700).')
    if (existsSync(socket)) {
      if (!lstatSync(socket).isSocket()) throw Error('Unexpected file at socket path.')
      unlinkSync(socket)
    }
  }
  const file = join(root, 'control.token')
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  if (!lstatSync(file).isFile()) throw Error('Invalid control token path.')
  if (process.platform !== 'win32') chmodSync(file, 0o600)
  const token = readFileSync(file, 'utf8').trim()
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error('Invalid control token.')
  const service = new Service(root)
  // A desktop-owned service must receive the current tenant/permission projection
  // before dispatch. A separately operated service owns its persisted configuration.
  let synchronized = !process.parentPort
  async function respond(s: Socket, remote = false) {
    try {
      const data = envelope.parse(await readMessage(s, maxRequest))
      if (!timingSafeEqual(Buffer.from(data.token), Buffer.from(token))) throw Error('Unauthorized request.')
      const value = await service.request(data.method, data.payload, remote)
      if (data.method === 'sync') synchronized = true
      const line = JSON.stringify({ ok: true, data: value }) + '\n'
      if (Buffer.byteLength(line) > maxResponse) throw Error('Execution response exceeds transfer limit.')
      s.end(line)
    } catch (e) {
      const error =
        e instanceof z.ZodError
          ? 'Invalid execution request.'
          : e instanceof Error
            ? e.message.slice(0, 450)
            : 'Request failed.'
      if (!s.destroyed) s.end(JSON.stringify({ ok: false, error }) + '\n')
    }
  }
  const local = createServer((s) => void respond(s))
  local.maxConnections = 64
  const remote = env.RUNORGS_TLS_CERT
    ? secureServer({ ...trust('TLS'), requestCert: true }, (s) => void respond(s, true))
    : undefined
  if (remote) {
    remote.maxConnections = 32
    remote.listen(Number(env.RUNORGS_TLS_PORT || 8437), env.RUNORGS_TLS_HOST || '127.0.0.1')
  }
  local.listen(socket, () => {
    if (process.platform !== 'win32') chmodSync(socket, 0o600)
  })
  let stopping = false
  const timer = setInterval(() => {
    try {
      if (synchronized) service.coordinator.tick()
    } catch {
      console.error('Dispatch stopped after a storage or scheduling error.')
      void stop(1)
    }
  }, 500)
  async function stop(code = 0) {
    if (stopping) return
    stopping = true
    clearInterval(timer)
    local.close()
    remote?.close()
    setTimeout(() => process.exit(1), 8000).unref()
    await service.close()
    lock.close()
    process.exit(code)
  }
  process.on('SIGTERM', () => void stop())
  process.on('SIGINT', () => void stop())
  process.parentPort?.on('message', (event) => {
    if (event.data === 'quit') void stop()
  })
  void service.restore()
}
const main = process.argv.includes('--health')
  ? call(root, 'health', {}, true).then((h) => console.log(JSON.stringify(h)))
  : serve()
main.catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
