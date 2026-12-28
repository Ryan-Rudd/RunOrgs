// Real local RPC acceptance. The first child exits at one deliberate failure
// boundary, after Docker has provisioned its volume but before the ledger commit.
// --reattach and --sleep instead run unmodified daemons in fresh test homes.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { call } from '../electron/runtime/transport.ts'

const mode = process.argv[2] ?? ''
assert(process.argv.length <= 3 && ['', '--reattach', '--sleep'].includes(mode))
const host = execFileSync('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], {
  encoding: 'utf8',
}).trim()
assert.match(host, /^unix:\/\/\//)
const docker = (...args) =>
  execFileSync('docker', ['--host', host, ...args], { stdio: 'pipe', encoding: 'utf8', timeout: 15000 }).trim()
const dir = await mkdtemp('/tmp/ro-service-check-')
const root = join(dir, 'runtime')
const orgId = randomUUID(),
  employeeId = randomUUID()
const employee = {
  id: employeeId,
  name: 'Fixture worker',
  role: mode === '--sleep' ? 'Automation operator' : 'Reviewer',
  status: 'Idle',
  profile: {
    desktopMode: 'automatic',
    workstationProfile: 'custom',
    workstationEnvironment: mode === '--sleep' ? 'alpine' : 'debian12',
    workstationCpu: 1,
    workstationMemory: 1024,
    workstationAdaptive: false,
  },
}
const org = {
  id: orgId,
  name: 'Local recovery check',
  autonomy: 'Supervised',
  policies: [],
  settings: { execution: 'hermes', employeeDesktop: true },
  employees: [employee],
}
const rpc = (method, payload = {}) => call(root, method, payload, true)
const request = (op, fields = {}) => rpc('computer', { orgId, employeeId, op, ...fields })
const status = async () => (await request('status')).status
let child, done, home
async function launch(interrupt = false) {
  const path = join(dir, 'service.cjs')
  await build({
    stdin: {
      contents: interrupt
        ? `
   import {DockerComputer} from './electron/runtime/dockerComputer'
   const allocate=DockerComputer.prototype.provision
   DockerComputer.prototype.provision=async function(){await allocate.call(this);process.exit(86)}
   awaitStart()
   async function awaitStart(){await import('./electron/runtime/runorgsd')}
  `
        : "import './electron/runtime/runorgsd'",
      resolveDir: process.cwd(),
    },
    platform: 'node',
    bundle: true,
    format: 'cjs',
    outfile: path,
  })
  child = spawn(process.execPath, [path], {
    cwd: dir,
    env: { HOME: dir, PATH: process.env.PATH, DOCKER_HOST: host, RUNORGS_HOME: root, TMPDIR: dir },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  done = once(child, 'close')
  for (let n = 0; n < 150; n++) {
    if (child.exitCode !== null) throw Error('Disposable daemon could not start.')
    if (await rpc('health').catch(() => null)) return
    await sleep(100)
  }
  throw Error('Timed out starting the disposable daemon.')
}
async function shutdown() {
  if (child?.exitCode === null) child.kill('SIGTERM')
  await done
}
async function waitFor(check, timeout = 36000, interval = 200) {
  let last
  for (const end = Date.now() + timeout; Date.now() < end;) {
    const s = await status()
    last = s
    if (s.error) throw Error(s.error)
    if (check(s)) return s
    await sleep(interval)
  }
  throw Error('Timed out waiting for computer. Last state ' + last?.state + ' ' + (last?.reason ?? ''))
}
const marker = Buffer.from(randomUUID()).toString('base64')
const path = 'Documents/commitment.txt'
async function boot() {
  await Promise.all([request('wake'), request('wake')])
  const active = await waitFor((s) => s.running)
  assert.equal(active.container, home)
  assert.equal(docker('ps', '--format', '{{.Names}}', '--filter', 'name=^/' + home + '$'), home)
  return active
}
async function prepare(interrupt) {
  await launch(interrupt)
  await rpc('sync', [org])
  const initial = await status()
  assert.equal(initial.state, 'Unprovisioned')
  assert.match(initial.container, /^runorgs-[a-f0-9]{32}$/)
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=^' + initial.container + '$'), '')
  assert.equal(docker('ps', '-aq', '--filter', 'name=^/' + initial.container + '$'), '')
  home = initial.container
  return initial
}
const runningIdentity = () =>
  docker('inspect', '--format', '{{.Id}}|{{.State.Pid}}|{{.State.StartedAt}}|{{.State.Running}}', home)
async function reattach() {
  const { revision } = await prepare(false)
  const desired = { profile: 'custom', environment: 'runorgs', cpu: 1, memory: 1024, adaptive: false }
  await request('applyPlan', { revision, desired })
  const first = await boot()
  assert(first.actual.apps.includes('editor'))
  const identity = runningIdentity()
  assert.match(identity, /^[a-f0-9]{64}\|[1-9]\d*\|.+\|true$/)
  const interrupt = async () => {
    assert.equal(child.kill('SIGKILL'), true)
    assert.equal((await done)[1], 'SIGKILL')
    assert.equal(runningIdentity(), identity)
    await launch()
    const recovered = await waitFor((s) => s.running && s.paused && s.state === 'Paused')
    assert.equal(recovered.container, home)
    assert.equal(recovered.employeeId, employeeId)
    assert.equal(recovered.actual.digest, first.actual.digest)
    assert.equal(runningIdentity(), identity)
    assert.deepEqual(recovered.actual.apps, first.actual.apps)
  }
  // First verify the daemon actively pauses a previously unpaused session.
  assert.equal(first.paused, false)
  await interrupt()
  assert.equal((await request('continue')).status.paused, false)
  await request('write', { path, content: marker })
  const { lease } = await request('take')
  await request('open', { lease, path })
  const title = () => {
    try {
      return docker('exec', home, 'xdotool', 'getactivewindow', 'getwindowname')
    } catch {
      return ''
    }
  }
  await waitFor(() => /commitment\.txt/i.test(title()))
  const unsaved = 'pending-' + randomUUID()
  await request('input', { lease, kind: 'key', key: 'ctrl+a' })
  await request('input', { lease, kind: 'text', text: unsaved })
  await waitFor(() => /\*.*commitment\.txt/i.test(title()))
  assert.equal((await request('read', { path })).content, marker)
  // Now verify a live editor and unsaved input survive, but the lease does not.
  await interrupt()
  await assert.rejects(request('input', { lease, kind: 'key', key: 'ctrl+s' }), /take control/i)
  assert.equal((await request('read', { path })).content, marker)
  const next = (await request('take')).lease
  assert.notEqual(next, lease)
  await request('input', { lease: next, kind: 'key', key: 'ctrl+s' })
  await waitFor(() => /^[^*]*commitment\.txt/i.test(title()))
  const saved = Buffer.from((await request('read', { path })).content, 'base64')
    .toString()
    .trim()
  assert.equal(saved, unsaved)
  await request('input', { lease: next, kind: 'key', key: 'ctrl+q' })
  const resumed = (await request('return', { lease: next })).status
  assert.ok(resumed.running && !resumed.paused)
  assert.equal(runningIdentity(), identity)
  await request('stop')
  console.log(
    'PASS · Hard-killed daemon reattached to the same live guest, paused automation, rejected expired control, saved the original unsaved edit and resumed.',
  )
}
async function idleSleep() {
  const { revision } = await prepare(false)
  const desired = {
    profile: 'custom',
    environment: 'alpine',
    desktop: 'none',
    cpu: 1,
    memory: 1024,
    adaptive: false,
    idleMinutes: 1,
  }
  await request('applyPlan', { revision, desired, mode: 'automatic' })
  const active = await boot()
  assert.equal(active.actual.image, 'runorgs-computer:alpine-v2')
  assert.equal(active.plan.resolved.desktop, 'none')
  assert.equal(active.hardware.idleMinutes, 1)
  const identity = runningIdentity()
  await request('write', { path, content: marker })
  const idle = Date.now()
  assert.equal((await request('read', { path })).content, marker)
  console.log('Waiting for the one-minute service idle timer on Alpine.')
  const stopped = await waitFor((s) => s.sleeping && s.state === 'Stopped', 96000, 1000)
  const elapsed = Date.now() - idle
  assert(elapsed >= 60000)
  assert(!stopped.running && stopped.cpu === 0 && stopped.memory === 0)
  assert(stopped.snapshots.some((p) => p.auto && p.verified))
  assert.equal(docker('ps', '-aq', '--filter', 'name=^/' + home + '$'), '')
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=^' + home + '$'), home)
  const wake = Date.now()
  const resumed = await boot()
  assert(!resumed.sleeping)
  assert.equal(resumed.actual.digest, active.actual.digest)
  assert.notEqual(runningIdentity(), identity)
  assert.equal((await request('read', { path })).content, marker)
  console.log(
    'PASS · Alpine automatic sleep in ' +
      elapsed +
      ' ms, verified automatic backup, released container and retained home, wake and file readback in ' +
      (Date.now() - wake) +
      ' ms.',
  )
  await request('stop')
}
async function migration() {
  await prepare(true)
  await assert.rejects(request('provision'))
  assert.equal((await done)[0], 86)
  await launch()
  const recovered = await waitFor((s) => s.state === 'Stopped')
  assert.equal(recovered.container, home)
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=^' + home + '$'), home)
  assert.ok(recovered.activity.some((e) => /recovered interrupted provision/i.test(e.detail)))
  console.log('PASS 11 · Reopened interrupted daemon with one stopped, recovered home.')
  const plan = { profile: 'custom', environment: 'debian12', cpu: 1, memory: 1024, adaptive: false }
  await request('applyPlan', { desired: plan, revision: recovered.revision })
  const original = await boot()
  assert.equal(original.actual.image, 'runorgs-computer:1')
  await request('write', { path, content: marker })
  await request('stop')
  const manual = (await request('snapshot')).status.snapshots[0]
  assert.ok(manual.verified && manual.bytes > 0 && !manual.auto)
  const before = await status()
  assert.ok(before.snapshots.some((p) => p.auto && p.verified))
  const images = (await request('fleet')).host.imageDigests
  const target = ['runorgs', 'ubuntu', 'alpine'].find((id) => images['runorgs-computer:' + id + '-v2'])
  assert.ok(target, 'Build a second reviewed native base image to test migration.')
  const desired = { ...plan, environment: target, memory: 1280 }
  await assert.rejects(request('applyPlan', { desired, revision: before.revision - 1 }), /changed/)
  await assert.rejects(
    request('applyPlan', { desired: { ...desired, apps: ['unknown-program'] }, revision: before.revision }),
  )
  const moved = (await request('applyPlan', { desired, revision: before.revision })).status
  const rollback = moved.snapshots[0]
  assert.ok(rollback.verified && !rollback.auto && rollback.id !== manual.id)
  assert.equal(moved.plan.resolved.environment, target)
  const live = await boot()
  assert.equal(live.actual.image, 'runorgs-computer:' + target + '-v2')
  assert.equal((await request('read', { path })).content, marker)
  await request('stop')
  const repaired = (await request('repair')).status
  assert.equal(repaired.state, 'Stopped')
  assert.ok(repaired.snapshots[0].verified)
  assert.equal(repaired.plan.resolved.environment, target)
  const restored = (await request('restore', { id: rollback.id })).status
  assert.equal(restored.plan.resolved.environment, 'debian12')
  assert.equal(restored.hardware.memory, 1024)
  await shutdown()
  await launch()
  assert.equal((await boot()).actual.image, 'runorgs-computer:1')
  assert.equal((await request('read', { path })).content, marker)
  await request('stop')
  console.log(
    'PASS 10 · Debian 12 to ' +
      target +
      ', repair, saved configuration rollback and file verification after daemon restart.',
  )
  const payload = { action: 'put', name: 'Fixture.json', content: Buffer.from('[1,2,3]').toString('base64') }
  const file = (await rpc('drive', { orgId, actor: employeeId, request: payload })).file
  const result = await request('temporary', {
    action: 'run',
    fileId: file.id,
    version: file.version,
    task: 'check-json',
  })
  assert.equal(result.temporary.state, 'released')
  assert.equal(result.status.running, false)
  const report = await rpc('drive', {
    orgId,
    actor: employeeId,
    request: { action: 'read', id: result.temporary.artifactId },
  })
  assert.match(Buffer.from(report.content, 'base64').toString(), /Top-level items = 3/)
  assert.equal((await request('temporary', { action: 'list' })).temporaryHistory.length, 1)
  console.log(
    'PASS 19 · Authorized Drive selection, scheduler admission, offline task and verified private report on real RPC.',
  )
}
try {
  if (mode === '--reattach') await reattach()
  else if (mode === '--sleep') await idleSleep()
  else await migration()
  await request('terminate', { confirm: employee.name })
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=^' + home + '$'), '')
} finally {
  await shutdown()
  if (home) {
    const own = docker('ps', '-aq', '--filter', 'name=^/' + home + '$', '--filter', 'label=runorgs.desktop')
    if (own) docker('rm', '-f', own)
    const volumes = docker('volume', 'ls', '-q', '--filter', 'name=^' + home).split('\n')
    for (const name of volumes) {
      if (name !== home && !new RegExp('^' + home + '-point-[a-f0-9-]{36}$').test(name)) continue
      const tags = JSON.parse(docker('volume', 'inspect', '--format', '{{json .Labels}}', name))
      if (Object.hasOwn(tags, name === home ? 'runorgs.home' : 'runorgs.backup')) docker('volume', 'rm', name)
    }
  }
  await rm(dir, { recursive: true, force: true })
}
