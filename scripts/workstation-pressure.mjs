// Acceptance test 5. Only a new disposable execution ledger, disconnected
// workstations and a bounded single-process CPU load. Never pulls an image.
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { tmpdir, release, arch, platform } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { monitorEventLoopDelay } from 'node:perf_hooks'

const dir = await mkdtemp(join(tmpdir(), 'ro-pressure-'))
const emit = (event, details) => console.log(JSON.stringify({ event, ...details }))
const runtime = join(dir, 'test.cjs')
const cancelled = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => cancelled.abort())
const lag = monitorEventLoopDelay({ resolution: 20 })
const wait = async (fn, description, timeout = 50000) => {
  const until = Date.now() + timeout
  while (Date.now() < until) {
    cancelled.signal.throwIfAborted()
    const result = await fn()
    if (result) return result
    await sleep(350)
  }
  throw Error('Timed out waiting for ' + description)
}
try {
  await build({
    stdin: {
      contents: `
 export {Computers} from './electron/runtime/computers'
 export {Coordinator} from './electron/runtime/coordinator'
 export {ResourceManager} from './electron/runtime/resourceManager'
 export {capacity,cli,optional,DockerComputer} from './electron/runtime/dockerComputer'
 export {inspectDesktop} from './electron/runtime/resourceDocker'
 `,
      resolveDir: process.cwd(),
    },
    outfile: runtime,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    external: ['electron'],
  })
  const { Computers, Coordinator, capacity, cli, optional, DockerComputer, inspectDesktop, ResourceManager } =
    createRequire(import.meta.url)(runtime)
  const orgId = randomUUID()
  const controller = new Coordinator(
    dir,
    { close: async () => {} },
    async () => {
      throw Error('This exercise must not use a model.')
    },
    () => ({ provider: '', model: '', ready: false, checkout: '' }),
  )
  const manager = new Computers(() => controller)
  const org = {
    id: orgId,
    name: 'Pressure exercise',
    timezone: 'UTC',
    policies: [],
    settings: { execution: 'hermes', employeeDesktop: true },
    autonomy: 'Supervised',
    employees: ['foreground', 'queued'].map((id) => ({
      id,
      name: id,
      role: 'Office assistant',
      status: 'Idle',
      profile: { desktopMode: 'automatic' },
    })),
  }
  const command = (employeeId, op, params = {}) => manager.request({ orgId, employeeId, op, ...params })
  const status = async (id = 'foreground') => (await command(id, 'status')).status
  const allocated = new Set()
  const reservations = new Map()
  const signal = cancelled.signal
  let demand
  lag.enable()
  try {
    const host = await new ResourceManager(() => controller.ledger, capacity, true).probe()
    emit('host', {
      platform: platform(),
      release: release(),
      arch: arch(),
      engine: await cli('version', '--format', '{{.Server.Version}}'),
      host,
    })
    assert(!host.warning, host.warning)
    assert(host.usable.cpu >= 1.5 && host.usable.memory >= 1280, 'Insufficient safe provider capacity')
    assert(
      host.availableMemory >= 2048 && host.diskFreeMiB >= 2048,
      'Insufficient physical host memory or disk headroom for a pressure test',
    )
    controller.sync([org])
    manager.sync([org])
    await command('foreground', 'limits', { limits: { active: 1, cpu: 2, memory: 2048, storage: 32 } })
    for (const e of org.employees) {
      const current = await status(e.id)
      const name = current.container
      assert.match(name, /^runorgs-[0-9a-f]{32}$/)
      assert.equal(await optional('container', 'inspect', '--format', '{{.Id}}', name), undefined)
      assert.equal(await optional('volume', 'inspect', '--format', '{{.Name}}', name), undefined)
      allocated.add(name)
      const desired = {
        profile: 'custom',
        environment: 'debian12',
        cpu: 1,
        memory: 1024,
        storage: 10,
        minCpu: 1,
        minMemory: 1024,
        maxCpu: 1.5,
        maxMemory: 1280,
        burst: true,
        adaptive: true,
        priority: e.id === 'queued' ? 10 : 2,
        idleMinutes: 5,
      }
      await command(e.id, 'applyPlan', { desired, revision: current.revision ?? 0, mode: 'automatic' })
      const ready = await status(e.id)
      assert.equal(ready.container, name)
      assert(ready.resources.policy.burst, 'Plan did not authorize the local burst')
    }
    const boot = async (id) => {
      const st = await status(id)
      if (st.error) throw Error(st.error)
      return st.running && st
    }
    const started = Date.now()
    await command('foreground', 'wake')
    const first = await wait(() => boot('foreground'), 'foreground ready')
    const name = first.container
    const live = async () =>
      cli(
        'inspect',
        '--type',
        'container',
        '--format',
        '{{.Id}} {{.RestartCount}} {{.HostConfig.NetworkMode}}',
        name,
      )
    const identity = await live()
    assert.match(identity, / 0 none$/)
    const initial = await inspectDesktop(name)
    assert.equal(initial.cpu, 1)
    assert.equal(initial.memory, 1024)
    emit('ready', {
      initial,
      elapsedMs: Date.now() - started,
      image: first.actual?.image,
      digest: first.actual?.digest,
    })
    const { lease } = await command('foreground', 'take')
    assert(lease)
    const path = 'Documents/check.txt',
      content = Buffer.from(randomUUID()).toString('base64')
    await command('foreground', 'write', { lease, path, content })
    const frame = async () => {
      const start = performance.now()
      await command('foreground', 'input', { kind: 'move', x: 340, y: 400, lease })
      const frame = await command('foreground', 'frame', { width: 720, quality: 68, lease })
      assert(Buffer.from(frame.image, 'base64').readUInt16BE(0) === 0xffd8)
      return Math.round(performance.now() - start)
    }
    const firstInteractionMs = await frame()
    await command('queued', 'wake')
    const queued = await wait(async () => {
      const st = await status('queued')
      return st.resources.waiting && !st.running && st
    }, 'queued reason')
    emit('queue', { state: queued.state, reason: queued.resources.waiting, firstInteractionMs })
    // This guest-only busy loop does no file or network I/O, is confined by the
    // verified CPU and memory ceilings, and terminates by its own monotonic clock.
    const loadStart = Date.now()
    demand = cli(
      'exec',
      name,
      'python3',
      '-I',
      '-c',
      'import time\nend=time.monotonic()+28\nwhile time.monotonic()<end: pass',
    )
    demand.catch(() => {})
    const latency = [],
      loads = []
    let peak = initial
    while (Date.now() - loadStart < 30000) {
      signal.throwIfAborted()
      await sleep(2200)
      const st = await status()
      const other = await status('queued')
      assert(st.running && !other.running && st.state === 'Owner controlling', 'Foreground protection failed')
      assert.equal(st.resources.company.active, 1)
      assert.equal(st.resources.host.warning, undefined, 'Host pressure rose above a safety threshold')
      latency.push(await frame())
      const sample = st.resources.recent.at(-1)
      if (sample && sample.at >= loadStart && !reservations.has(sample.at)) {
        reservations.set(sample.at, sample.limit)
        loads.push([sample.cpu, Math.round(sample.memory / 2 ** 20)])
      }
      if (st.resources.boosts && peak.cpu === initial.cpu) {
        peak = await inspectDesktop(name)
        emit('scaled', { afterMs: Date.now() - loadStart, peak, reason: st.resources.latest?.reason })
      }
    }
    await demand
    assert(peak.cpu > initial.cpu && peak.cpu <= 1.5, 'Sustained CPU pressure did not trigger a verified boost')
    const manual = await command('foreground', 'boost')
    const raised = await inspectDesktop(name)
    assert.equal(raised.memory, 1280)
    assert.equal(manual.status.resources.allocated.memory, 1280)
    assert.equal(raised.oom, 0)
    assert.equal(await live(), identity)
    assert.equal((await command('foreground', 'read', { path })).content, content)
    emit('owner', { raised, loads, latencyMs: latency, hostAfter: (await status()).resources.host })
    await command('queued', 'stop')
    await command('foreground', 'return', { lease })
    const quiet = await wait(
      async () => {
        const st = await status()
        assert(st.running, 'Unexpected automatic stop')
        return st.resources.allocated.cpu === 1 && !st.resources.adapting && st
      },
      'CPU stabilization',
      85000,
    )
    const after = await inspectDesktop(name)
    assert.equal(after.cpu, 1)
    assert.equal(after.memory, 1280)
    assert.equal(await live(), identity)
    emit('released', { after, reason: quiet.resources.latest?.reason, memory: quiet.resources.deferred })
    await command('queued', 'wake')
    await wait(async () => !!(await status('queued')).resources.waiting, 'second queue')
    await command('foreground', 'stop')
    const second = await wait(() => boot('queued'), 'queued employee recovery')
    assert.equal(second.resources.company.active, 1)
    assert.equal((await status()).running, false)
    await command('queued', 'stop')
    emit('recovery', {
      admittedAfterRelease: true,
      company: (await status()).resources.company,
      p95EventLoopMs: Math.round(lag.percentile(95) / 1e6),
      maxEventLoopMs: Math.round(lag.max / 1e6),
    })
  } finally {
    lag.disable()
    await manager.close()
    await demand?.catch(() => {})
    for (const name of allocated) {
      const current = await status(name === (await status()).container ? 'foreground' : 'queued')
      const desktop = new DockerComputer(name)
      await desktop.stop(true)
      await desktop.remove(current.snapshots.map((x) => x.id))
      assert.equal(await optional('volume', 'inspect', '--format', '{{.Name}}', name), undefined)
      assert.equal(await optional('container', 'inspect', '--format', '{{.Id}}', name), undefined)
    }
    await controller.close()
    emit('cleanup', { removed: allocated.size })
  }
} finally {
  await rm(dir, { recursive: true, force: true })
}
