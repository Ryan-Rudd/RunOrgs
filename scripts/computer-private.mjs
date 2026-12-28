// Exercise the actual daemon socket and Linux desktop using a unique disposable
// company. No model calls, provider credentials, external web access or screenshots.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { build } from 'esbuild'
import { call } from '../electron/runtime/transport.ts'
import { loginFixture } from './computer-login-fixture.mjs'

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 30000 }).trim()
const host =
  process.env.DOCKER_HOST || docker('context', 'inspect', '--format', '{{(index .Endpoints "docker").Host}}')
assert.ok(host.startsWith('unix://'), 'Use a local Docker socket for this test.')
const dir = mkdtempSync(join(tmpdir(), 'ro-p-'))
const root = join(dir, 'runtime')
const orgId = randomUUID()
const employeeId = randomUUID()
const colleagueId = randomUUID()
const password = randomUUID()
const session = randomUUID()
const secrets = [password, session]
const logs = []
let child, done, name, colleague

function check(output) {
  if (secrets.some((value) => output.includes(value))) throw Error('Private test data appeared outside the guest.')
}
function checkDirectory(path) {
  for (const file of readdirSync(path, { withFileTypes: true })) {
    const next = join(path, file.name)
    if (file.isDirectory()) checkDirectory(next)
    else if (file.isFile()) check(readFileSync(next))
  }
}
async function rpc(method, data) {
  try {
    const result = await call(root, method, data, true)
    check(JSON.stringify(result) || '')
    return result
  } catch (error) {
    check(String(error))
    throw error
  }
}
function desktop(op, args = {}) {
  return rpc('computer', { orgId, employeeId, op, ...args })
}
async function wake(id) {
  await desktop('wake', { employeeId: id })
  let last
  const deadline = Date.now() + 120000
  while (Date.now() < deadline) {
    const { status } = await desktop('status', { employeeId: id })
    if (status.running) return
    if (last !== status.state) console.log('Disposable desktop ·', status.state)
    last = status.state
    if (status.error) throw Error(status.error)
    await wait(300)
  }
  throw Error('Test computer did not start. Last state: ' + last)
}
async function verifyProfile(id, container, isolated) {
  await wake(id)
  const { lease } = await desktop('take', { employeeId: id })
  assert.ok(lease)
  secrets.push(lease)
  await desktop('private', { enabled: true, employeeId: id, lease })
  await loginFixture({
    name: container,
    password: randomUUID(),
    session: isolated ? randomUUID() : session,
    restarted: !isolated,
    isolated,
    quit: () => desktop('input', { employeeId: id, kind: 'key', key: 'ctrl+q', lease }),
  })
  await desktop('return', { employeeId: id, lease })
  await desktop('stop', { employeeId: id })
}
function typePassword(lease) {
  return rpc('privateInput', { orgId, employeeId, password, lease })
}
async function refused(promise) {
  try {
    await promise
  } catch (error) {
    if (String(error).includes('Private test data') || /disconnected|offline|timed out/i.test(String(error)))
      throw error
    return
  }
  throw Error('Private operation unexpectedly succeeded.')
}
async function noFrame(lease) {
  let result
  try {
    result = await desktop('frame', { lease })
  } catch (error) {
    if (String(error).includes('Private test data') || /disconnected|offline|timed out/i.test(String(error)))
      throw error
    return
  }
  assert.ok(!result.image, 'An unauthorized viewer received a frame.')
}

try {
  const entry = join(dir, 'runorgsd.cjs')
  await build({
    entryPoints: ['electron/runtime/runorgsd.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: entry,
  })
  child = spawn(process.execPath, [entry], {
    cwd: dir,
    env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, RUNORGS_HOME: root, DOCKER_HOST: host },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  done = once(child, 'close')
  child.stdout.on('data', (data) => logs.push(data))
  child.stderr.on('data', (data) => logs.push(data))
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw Error('Test daemon exited unexpectedly.')
    if (await rpc('health', {}).catch(() => null)) break
    await wait(100)
  }
  await rpc('sync', [
    {
      id: orgId,
      name: 'Local test',
      autonomy: 'Supervised',
      policies: [],
      settings: { execution: 'hermes', employeeDesktop: true },
      employees: [employeeId, colleagueId].map((id) => ({
        id,
        name: id === employeeId ? 'Fixture' : 'Colleague',
        role: 'Research',
        status: 'Idle',
        profile: { computer: 'Dedicated', desktopMode: 'automatic', desktopPreset: 'micro' },
      })),
    },
  ])
  const info = await desktop('status')
  assert.equal(info.status.running, false)
  assert.equal(info.status.state, 'Unprovisioned')
  assert.match(info.status.container, /^runorgs-[a-f0-9]{32}$/)
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=' + info.status.container), '')
  assert.equal(docker('ps', '-aq', '--filter', 'name=^/' + info.status.container + '$'), '')
  name = info.status.container
  await wake(employeeId)
  const { lease } = await desktop('take')
  assert.ok(lease)
  secrets.push(lease)
  await refused(typePassword(lease))
  const owner = await desktop('private', { enabled: true, lease })
  assert.equal(owner.status.private, true)
  await noFrame()
  await noFrame(randomUUID())
  await refused(typePassword(randomUUID()))
  await refused(desktop('take'))
  await refused(desktop('pause'))
  assert.ok((await desktop('frame', { lease })).image)
  console.log('PASS  Only the private owner session can see the live desktop or supply a password')
  await loginFixture({
    name,
    password,
    session,
    submit: async () => {
      await typePassword(lease)
      await desktop('input', { kind: 'key', key: 'Return', lease })
    },
    quit: () => desktop('input', { kind: 'key', key: 'ctrl+q', lease }),
  })
  console.log('PASS  The daemon delivered a private password to the focused Firefox login field')
  await desktop('heartbeat', { lease })
  await wait(47_000)
  await refused(typePassword(lease))
  await refused(desktop('input', { kind: 'key', key: 'a', lease }))
  await noFrame(lease)
  await noFrame()
  const paused = await desktop('status')
  assert.equal(paused.status.private, true)
  assert.notEqual(paused.status.state, 'Owner controlling')
  const next = await desktop('take')
  assert.ok(next.lease && next.lease !== lease)
  secrets.push(next.lease)
  await refused(typePassword(lease))
  await desktop('return', { lease: next.lease })
  assert.equal((await desktop('status')).status.private, false)
  assert.ok((await desktop('frame')).image)
  console.log('PASS  Expiry blocked stale input and frames until fresh takeover and explicit return')
  // With Firefox closed, exercise the actual owner policy RPC without any
  // site request. Legacy images intentionally have no HTTPS broker.
  const computer = (await desktop('status')).status
  console.log('Tested private sign-in image', computer.actual?.image ?? 'legacy')
  if (computer.actual?.image?.endsWith('-v2')) {
    const rule = async (scope, policy) => (await desktop('network', { scope, policy })).status.network
    const restricted = { mode: 'offline', approved: [], blocked: [] }
    assert.equal((await rule('employee', restricted)).status.state, 'offline')
    assert.equal(
      (await rule('company', { mode: 'approved', approved: ['example.org'], blocked: [] })).status.state,
      'offline',
    )
    const allowed = await rule('employee', null)
    assert.equal(allowed.status.state, 'ready')
    assert.equal(allowed.status.allowed, 0)
    assert.equal((await rule('company', null)).status.state, 'offline')
    console.log('PASS  The local control service enforced company and employee rules on an awake computer')
  }
  await rpc('snapshot', { cursor: 0, session: '' })
  checkDirectory(root)
  await desktop('stop')
  await verifyProfile(employeeId, name, false)
  console.log('PASS  Replacement Firefox sent the signed-in cookie and restored localStorage and IndexedDB')
  const other = (await desktop('status', { employeeId: colleagueId })).status.container
  assert.match(other, /^runorgs-[a-f0-9]{32}$/)
  assert.notEqual(other, name)
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=' + other), '')
  assert.equal(docker('ps', '-aq', '--filter', 'name=^/' + other + '$'), '')
  colleague = other
  await verifyProfile(colleagueId, colleague, true)
  console.log('PASS  Same origin and Firefox profile name on a second employee shared no cookie or site storage')
  child.kill('SIGTERM')
  const [code] = await done
  assert.equal(code, 0)
  check(Buffer.concat(logs))
  checkDirectory(root)
  console.log('PASS  No test password, cookie or private lease in daemon output, snapshots or persisted files')
} finally {
  if (child?.exitCode === null) {
    child.kill('SIGTERM')
    await done
  }
  for (const container of [name, colleague]) {
    if (!container || !/^runorgs-[a-f0-9]{32}$/.test(container)) continue
    if (docker('ps', '-aq', '--filter', 'name=^/' + container + '$')) docker('rm', '-f', container)
    for (const volume of docker('volume', 'ls', '-q', '--filter', 'name=' + container).split('\n'))
      if (volume === container || volume.startsWith(container + '-point-')) docker('volume', 'rm', volume)
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
}
