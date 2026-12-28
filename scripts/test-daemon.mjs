// Standalone integration test. Owns only disposable databases, loopback listeners and test certificates.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createConnection, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { connect } from 'node:tls'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const bundle = resolve('dist-electron/runorgsd.cjs')
assert(existsSync(bundle), 'Run npm run desktop first.')
assert(process.platform !== 'win32', 'Use a Unix test host for this socket and signal test.')
const live = process.env.RUNORGS_TEST_REMOTE === '1'
const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (live) {
  assert(
    checkout && endpoint && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint),
    'Supply a trusted test checkout and a loopback Ollama server.',
  )
  assert(!/cloud|@|\/\//i.test(model), 'Use a local model.')
}
for (const key of Object.keys(process.env))
  if (key.startsWith('RUNORGS_') || key.startsWith('NODE_TLS_')) delete process.env[key]
const dir = mkdtempSync(join(tmpdir(), 'ro-d-'))
const file = (name) => join(dir, name)
const root = file('db')
const token = join(root, 'control.token')
const env = { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, RUNORGS_HOME: root, NODE_NO_WARNINGS: '1' }
const children = new Set()
const loopback = '127.0.0.1'
const closed = (ms) => wait(ms, null, { ref: false })

function launch(extra = {}, args = []) {
  const child = spawn(process.execPath, [bundle, ...args], {
    env: { ...env, ...extra },
    cwd: dir,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.add(child)
  let stdout = '',
    stderr = ''
  child.stdout.on('data', (b) => (stdout += b))
  child.stderr.on('data', (b) => (stderr += b))
  const done = once(child, 'close').then(([code, signal]) => {
    children.delete(child)
    return { code, signal, stdout, stderr }
  })
  return { child, done }
}

async function finish({ done }, ms = 12000) {
  const result = await Promise.race([done, closed(ms)])
  assert(result, 'Daemon did not exit on time.')
  return result
}

async function stop(proc, signal = 'SIGTERM') {
  proc.child.kill(signal)
  const result = await finish(proc)
  if (signal === 'SIGKILL') assert.equal(result.signal, signal)
  else assert.equal(result.code, 0)
}

async function unusedPort() {
  const server = createServer()
  server.listen(0, loopback)
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return String(port)
}

function issueCertificates() {
  const ssl = (...args) => execFileSync('openssl', args, { cwd: dir, env, stdio: 'ignore', timeout: 15000 })
  const key = ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-sha256']
  for (const side of ['client', 'server']) {
    const ca = side + '-ca'
    ssl(
      'req',
      '-x509',
      ...key,
      '-subj',
      '/CN=' + ca,
      '-days',
      '1',
      '-keyout',
      ca + '.key',
      '-out',
      ca + '.crt',
      '-addext',
      'basicConstraints=critical,CA:TRUE,pathlen:0',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
    )
    ssl('req', '-new', ...key, '-subj', '/CN=' + side, '-keyout', side + '.key', '-out', side + '.csr')
    writeFileSync(
      file(side + '.ext'),
      'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=' +
        side +
        'Auth\n' +
        (side === 'server' ? 'subjectAltName=IP:127.0.0.1,DNS:localhost\n' : ''),
      { mode: 0o600 },
    )
    ssl(
      'x509',
      '-req',
      '-days',
      '1',
      '-sha256',
      '-in',
      side + '.csr',
      '-CA',
      ca + '.crt',
      '-CAkey',
      ca + '.key',
      '-set_serial',
      '1',
      '-extfile',
      side + '.ext',
      '-out',
      side + '.crt',
    )
  }
}

async function exercise({ address, call, readMessage }) {
  const port = await unusedPort()
  const socket = address(root)
  async function start(extra = {}) {
    const proc = launch({ RUNORGS_TLS_PORT: port, ...extra })
    for (let n = 0; n < 150; n++) {
      assert(proc.child.exitCode === null, 'Daemon exited before responding.')
      try {
        const state = await call(root, 'health', {}, true)
        assert.equal(state.workers, 0)
        return proc
      } catch {
        await wait(50)
      }
    }
    throw Error('Local authenticated health check timed out.')
  }
  const first = await finish(launch({}, ['--health']))
  assert.notEqual(first.code, 0)
  assert.equal(existsSync(root), false)
  const t = performance.now()
  const local = await start()
  const boot = performance.now() - t
  const initialToken = readFileSync(token, 'utf8')
  assert(/^[0-9a-f]{64}$/.test(initialToken))
  assert(lstatSync(socket).isSocket())
  for (const [path, mode] of [
    [root, 0o700],
    [socket, 0o600],
    [token, 0o600],
  ]) {
    assert.equal(lstatSync(path).mode & 0o777, mode)
  }
  assert.equal((await call(root, 'health')).remote, false)
  const check = await finish(launch({}, ['--health']))
  assert.equal(check.code, 0)
  const metrics = JSON.parse(check.stdout)
  assert.equal(metrics.workers, 0)
  console.log(
    'Fresh local daemon ready after ' +
      Math.round(boot) +
      ' ms with ' +
      (metrics.rss / 2 ** 20).toFixed(1) +
      ' MiB RSS.',
  )
  assert(!check.stdout.includes(initialToken))
  const disabled = createConnection({ host: loopback, port: Number(port) })
  await assert.rejects(once(disabled, 'connect'), { code: 'ECONNREFUSED' })
  const badToken = randomBytes(32).toString('hex')
  for (const [payload, reason] of [
    [{ token: badToken, method: 'health', payload: {} }, /unauthorized/i],
    [{ method: 'health', payload: {} }, /invalid/i],
  ]) {
    const s = createConnection(socket)
    try {
      const received = readMessage(s, 2048)
      s.write(JSON.stringify(payload) + '\n')
      const reply = await received
      assert.equal(reply.ok, false)
      assert.match(reply.error, reason)
      assert(!JSON.stringify(reply).includes(initialToken))
    } finally {
      s.destroy()
    }
  }
  const competing = await finish(launch())
  assert.notEqual(competing.code, 0)
  assert.equal((await call(root, 'health')).workers, 0)
  console.log(
    'Fresh health, private socket and token, malformed and unauthorized requests, disabled TCP and single-instance lock passed.',
  )

  const member = { id: 'analyst', name: 'Analyst', role: 'Research', status: 'Idle' }
  const org = {
    id: 'example',
    name: 'Example',
    employees: [member],
    policies: [],
    settings: { execution: 'hermes' },
    autonomy: 'Supervised',
  }
  await call(root, 'sync', [org])
  await call(root, 'limits', { maxWorkers: 1, dailyLimit: 23 })
  await assert.rejects(
    call(root, 'enqueue', {
      orgId: org.id,
      employeeId: member.id,
      conversationId: 'test',
      text: 'Test',
      title: 'Test',
      id: randomUUID(),
    }),
    /provider/i,
  )
  const scheduled = await call(root, 'schedule', {
    orgId: org.id,
    employeeId: member.id,
    text: 'Test',
    due: Date.now() + 86400000,
    interval: 0,
    missed: 'skip',
  })
  await call(root, 'emergency', { orgId: org.id, paused: true })
  const before = await call(root, 'snapshot', { session: '', cursor: 0 })
  assert(before.events.length > 0)
  await stop(local, 'SIGKILL')
  const recovery = await start()
  const state = await call(root, 'health')
  assert.deepEqual(
    [state.identities, state.maxWorkers, state.dailyLimit, state.queued, state.workers],
    [1, 1, 23, 0, 0],
  )
  assert(readFileSync(token, 'utf8') === initialToken)
  const replay = await call(root, 'snapshot', { session: before.session, cursor: before.cursor })
  assert(replay.full && replay.session !== before.session)
  assert.deepEqual(replay.events, before.events)
  assert.equal((await call(root, 'schedules', { orgId: org.id }))[0].id, scheduled.id)
  await call(root, 'unschedule', { orgId: org.id, id: scheduled.id })
  await stop(recovery)
  assert(!existsSync(socket))
  console.log(
    'Crash restart, token continuity, persisted identity, limits, schedule, event replay and graceful shutdown passed.',
  )

  issueCertificates()
  const tls = {
    RUNORGS_TLS_CERT: file('server.crt'),
    RUNORGS_TLS_KEY: file('server.key'),
    RUNORGS_TLS_CA: file('client-ca.crt'),
  }
  const remote = await start(tls)
  writeFileSync(file('copied.token'), initialToken, { mode: 0o600 })
  writeFileSync(file('wrong.token'), badToken, { mode: 0o600 })
  const client = {
    RUNORGS_REMOTE_HOST: loopback,
    RUNORGS_REMOTE_PORT: port,
    RUNORGS_REMOTE_TOKEN_FILE: file('copied.token'),
    RUNORGS_CLIENT_CERT: file('client.crt'),
    RUNORGS_CLIENT_KEY: file('client.key'),
    RUNORGS_CLIENT_CA: file('server-ca.crt'),
  }
  Object.assign(process.env, client)
  const fromClient = (method, data) => call(file('empty-client'), method, data)
  assert.equal((await fromClient('health')).remote, true)
  for (const method of ['oauth', 'aws', 'install', 'select']) {
    await assert.rejects(fromClient(method, {}), /local service/i)
  }
  process.env.RUNORGS_REMOTE_TOKEN_FILE = file('wrong.token')
  await assert.rejects(fromClient('health'), /unauthorized/i)
  assert.equal((await call(root, 'health', {}, true)).identities, 1)
  const forcedLocal = await finish(
    launch({ ...client, RUNORGS_REMOTE_TOKEN_FILE: file('wrong.token') }, ['--health']),
  )
  assert.equal(forcedLocal.code, 0)
  for (const change of [
    { RUNORGS_CLIENT_CA: file('client-ca.crt') },
    { RUNORGS_CLIENT_CERT: file('server.crt'), RUNORGS_CLIENT_KEY: file('server.key') },
  ]) {
    Object.assign(process.env, client, change)
    await assert.rejects(fromClient('health'), /disconnected|offline/i)
  }
  // A valid control token cannot substitute for the client certificate.
  const bare = connect({
    host: loopback,
    port: Number(port),
    ca: readFileSync(file('server-ca.crt')),
    minVersion: 'TLSv1.3',
  })
  try {
    const response = readMessage(bare, 2048)
    bare.once('secureConnect', () =>
      bare.write(JSON.stringify({ token: initialToken, method: 'health', payload: {} }) + '\n'),
    )
    await assert.rejects(response, /disconnected|offline/i)
  } finally {
    bare.destroy()
  }
  Object.assign(process.env, client)
  assert.equal((await fromClient('health')).workers, 0)
  await stop(remote)
  renameSync(token, file('retired.token'))
  const rotated = await start(live ? { ...tls, RUNORGS_HERMES_CHECKOUT: checkout } : tls)
  assert(readFileSync(token, 'utf8') !== initialToken)
  await assert.rejects(fromClient('health'), /unauthorized/i)
  writeFileSync(file('copied.token'), readFileSync(token), { mode: 0o600 })
  assert.equal((await fromClient('health')).identities, 1)
  if (live) {
    const check = await fromClient('discover')
    assert(check.ready, check.detail)
    const scoped = { orgId: org.id, provider: 'Ollama', endpoint }
    assert((await fromClient('models', scoped)).includes(model))
    assert.equal((await fromClient('configure', { ...scoped, model })).ready, true)
    assert.equal((await fromClient('config', { orgId: org.id })).overridden, true)
    assert.equal((await fromClient('config')).ready, false)
    member.permissions = { files: false, communication: false, delegate: false, browse: false }
    await fromClient('sync', [org])
    await fromClient('emergency', { orgId: org.id, paused: false })
    const proof = 'TIDE' + randomBytes(3).toString('hex').toUpperCase()
    const schedule = await fromClient('schedule', {
      orgId: org.id,
      employeeId: member.id,
      due: Date.now() + 2500,
      interval: 0,
      missed: 'once',
      text: 'Reply with only the following code exactly as written. Plain text only. ' + proof,
    })
    // Each call closes its socket. Leave the standalone service alone past the due time.
    await wait(7000)
    const deadline = Date.now() + 235000
    let result
    while (Date.now() < deadline) {
      const [job] = (await fromClient('snapshot', { session: '', cursor: 0 })).jobs
      if (job && !['queued', 'running'].includes(job.status)) {
        result = job
        break
      }
      await wait(750)
    }
    assert.equal(result?.status, 'completed', result?.error)
    assert(result.result.toUpperCase().includes(proof))
    assert.equal(result.source, 'schedule')
    assert.equal(
      (await fromClient('schedules', { orgId: org.id })).some((s) => s.id === schedule.id),
      false,
    )
    assert.equal((await fromClient('health')).workers, 0)
    console.log(
      'Live loopback TLS scheduled turn completed on the company override with a genuine worker and no desktop process required.',
    )
  }
  await stop(rotated)
  console.log(
    'Mutual TLS, trusted remote health, bad token, rejected peers, missing certificate, local-only operations and token rotation passed.',
  )
}

function cleanup() {
  for (const child of children) child.kill('SIGKILL')
}
process.once('exit', cleanup)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    cleanup()
    process.exitCode = 1
  })
try {
  await build({
    entryPoints: ['electron/runtime/transport.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: file('transport.mjs'),
  })
  await exercise(await import(pathToFileURL(file('transport.mjs')).href))
} finally {
  const closing = [...children].map((child) => once(child, 'close'))
  cleanup()
  await Promise.allSettled(closing)
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
}
