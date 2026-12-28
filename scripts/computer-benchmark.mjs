// Local, disposable desktops. See docs/computer-benchmarks.md for scope and limits.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { cpus, release, tmpdir, totalmem } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { build } from 'esbuild'
import sharp from 'sharp'

const run = promisify(execFile)
const now = () => performance.now()
const round = (x) => Math.round(x * 100) / 100
const emit = (value) => console.log(JSON.stringify(value))
const abort = new AbortController()
const docker = async (...args) => (await run('docker', args, { timeout: 30_000 })).stdout.trim()
const percentile = (values, p) => {
  assert(values.length)
  return round(values.toSorted((a, b) => a - b)[Math.ceil(values.length * p) - 1])
}

// Measure scheduling delays on the host independently of Docker's guest counters.
function startProbe() {
  let last = now()
  const delays = []
  const timer = setInterval(() => {
    const t = now()
    delays.push(Math.max(0, t - last - 20))
    last = t
  }, 20)
  timer.unref()
  return () => {
    clearInterval(timer)
    return { hostP95Ms: percentile(delays, 0.95), hostMaxMs: percentile(delays, 1) }
  }
}

async function headroom() {
  if (process.platform === 'darwin') {
    const { stdout } = await run('/usr/bin/memory_pressure', ['-Q'])
    return Number(stdout.match(/(\d+)%/)?.[1])
  }
  const mem = await readFile('/proc/meminfo', 'utf8')
  return round((Number(mem.match(/MemAvailable:\s+(\d+)/)?.[1]) * 102400) / totalmem())
}

async function stats(desktops) {
  const values = await together(desktops, (d) => d.vm.stats())
  assert(values.every(({ cpu, memory }) => Number.isFinite(cpu) && memory > 0))
  return {
    cpuPercent: round(values.reduce((total, d) => total + d.cpu, 0)),
    memoryMiB: round(values.reduce((total, d) => total + d.memory, 0) / 2 ** 20),
  }
}

async function together(items, task) {
  // Drain the whole batch before cleanup, including slower siblings after a failure.
  const settled = await Promise.allSettled(items.map(task))
  const failure = settled.find((r) => r.status === 'rejected')
  if (failure) throw failure.reason
  return settled.map((r) => r.value)
}

const capture = { op: 'frame', width: 1280, quality: 78 }
const jpeg = (image) => {
  const bytes = Buffer.from(image, 'base64')
  assert.equal(bytes.readUInt16BE(0), 0xffd8)
  assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9)
  return bytes
}

// Check the returned cursor at the requested X11 coordinates. Exclude decoding
// time from the input-to-frame latency, include it in achieved throughput.
async function stream(send, stopAt) {
  const ack = []
  const response = []
  let bytes = 0
  let encoded = 0
  while (now() < stopAt || ack.length < 5) {
    abort.signal.throwIfAborted()
    const x = 440 + ((ack.length * 29) % 400)
    const y = 420
    const t = now()
    await send({ op: 'input', kind: 'move', x, y })
    ack.push(now() - t)
    const { image } = await send(capture)
    response.push(now() - t)
    const data = jpeg(image)
    bytes += data.length
    encoded += image.length
    const pixels = await sharp(data)
      .extract({ left: x, top: y + 7, width: 5, height: 1 })
      .greyscale()
      .raw()
      .toBuffer()
    assert(pixels[0] < 100 && pixels[3] > 155, 'Cursor missing from returned frame')
  }
  return { ack, response, bytes, encoded }
}

async function activeWindow(desktops) {
  const probe = startProbe()
  const start = now()
  // Docker samples after one second of activity. Do not count stats collection
  // towards achieved frame rate if that operation outlasts the frame loop.
  const [streams, active] = await together(
    [
      async () => {
        const values = await together(desktops, ({ send }) => stream(send, start + 4000))
        return { values, elapsed: (now() - start) / 1000 }
      },
      async () => {
        await sleep(1000)
        return stats(desktops)
      },
    ],
    (task) => task(),
  )
  const { values, elapsed } = streams
  const ack = values.flatMap((v) => v.ack)
  const response = values.flatMap((v) => v.response)
  const kibps = (field) => round(values.reduce((sum, v) => sum + v[field], 0) / elapsed / 1024)
  return {
    ...active,
    ...probe(),
    seconds: round(elapsed),
    frames: ack.length,
    fpsPerDesktop: round(ack.length / elapsed / desktops.length),
    jpegKiBps: kibps('bytes'),
    base64KiBps: kibps('encoded'),
    ackMedianMs: percentile(ack, 0.5),
    ackP95Ms: percentile(ack, 0.95),
    inputToFrameMedianMs: percentile(response, 0.5),
    inputToFrameP95Ms: percentile(response, 0.95),
  }
}

const path = 'Documents/Benchmark.txt'
async function exerciseEditor({ name, send }) {
  const content = Buffer.from('RunOrgs desktop benchmark\n'.repeat(15)).toString('base64')
  await send({ op: 'write', path, content })
  await send({ op: 'open', path })
  const until = now() + 10_000
  while (true) {
    const title = await docker('exec', name, 'xdotool', 'getactivewindow', 'getwindowname').catch(() => '')
    if (title.includes('Benchmark.txt')) break
    assert(now() < until, 'Mousepad did not focus the benchmark file')
    await sleep(250)
  }
  await send({ op: 'input', kind: 'key', key: 'ctrl+End' })
  await send({ op: 'input', kind: 'text', text: name })
  await send({ op: 'input', kind: 'key', key: 'ctrl+s' })
  await sleep(500)
  await verifyFile({ name, send })
}

async function verifyFile({ name, send }) {
  const { content } = await send({ op: 'read', path })
  assert(Buffer.from(content, 'base64').toString().trimEnd().endsWith(name), 'Wrong editor content')
}

async function timed(action) {
  const start = now()
  await action()
  return round(now() - start)
}

const prefix = 'runorgs-bench-' + randomUUID()
const allocate = (Provider, index) => {
  const name = prefix + '-' + index
  const vm = new Provider(name)
  return { name, vm, send: (q) => vm.request(q), snapshots: [] }
}

async function assertStopped() {
  assert.equal(await docker('ps', '--filter', 'name=' + prefix, '-q'), '', 'Benchmark still has live computers')
}

async function storage(d, cpu, memory) {
  const { vm, send } = d
  const usedBytes = await vm.usage()
  assert(usedBytes > 0)
  const id = 'baseline'
  d.snapshots.push(id)
  const snapshotMs = await timed(() => vm.snapshot(id))
  const restartMs = await timed(() => vm.start(cpu, memory))
  await verifyFile(d)
  const marker = 'Documents/After.txt'
  const listed = async () => (await send({ op: 'list', path: 'Documents' })).files.some((f) => f.path === marker)
  await send({ op: 'write', path: marker, content: Buffer.from('after').toString('base64') })
  assert(await listed())
  await vm.stop()
  const restoreMs = await timed(() => vm.restore(id))
  await vm.start(cpu, memory)
  await verifyFile(d)
  assert.equal(await listed(), false, 'Restore retained a file created after the snapshot')
  await vm.stop()
  await assertStopped()
  emit({ case: 'storage', usedBytes, snapshotMs, restoreMs, restartMs, recovered: true })
}

async function cohort(Provider, count, cpu, memory, probeStorage) {
  const desktops = Array.from({ length: count }, (_, i) => allocate(Provider, i))
  try {
    const provisionMs = await timed(() => together(desktops, (d) => d.vm.provision()))
    const bootMs = await timed(() => together(desktops, (d) => d.vm.start(cpu, memory)))
    const frames = () => together(desktops, async ({ send }) => jpeg((await send(capture)).image))
    const firstFrameMs = await timed(frames)
    await sleep(2000)
    const idle = await stats(desktops)
    const idleFrameMs = await timed(frames)
    await together(desktops, exerciseEditor)
    const active = await activeWindow(desktops)
    const stopMs = await timed(() => together(desktops, (d) => d.vm.stop()))
    await assertStopped()
    emit({
      case: 'active',
      count,
      cpu,
      memory,
      provisionMs,
      bootMs,
      firstFrameMs,
      idleFrameMs,
      idle,
      active,
      stopMs,
      runningAfterStop: 0,
    })
    if (probeStorage) await storage(desktops[0], cpu, memory)
  } finally {
    await together(desktops, async (d) => {
      await d.vm.stop(true)
      await d.vm.remove(d.snapshots)
    })
  }
}

async function provisionOnly(Provider) {
  const homes = []
  let totalMs = 0
  try {
    for (const count of [50, 100]) {
      const start = now()
      while (homes.length < count) {
        abort.signal.throwIfAborted()
        const batch = Array.from({ length: 5 }, (_, i) => allocate(Provider, homes.length + i))
        homes.push(...batch)
        await together(batch, (d) => d.vm.provision())
      }
      totalMs += now() - start
      const volumes = await docker('volume', 'ls', '-q', '--filter', 'name=' + prefix)
      assert.deepEqual(new Set(volumes.split('\n')), new Set(homes.map((d) => d.name)))
      await assertStopped()
      emit({ case: 'inactive', count, provisionMs: round(totalMs), running: 0 })
    }
  } finally {
    while (homes.length) await together(homes.splice(0, 5), (d) => d.vm.remove([]))
  }
}

async function main() {
  assert(['linux', 'darwin'].includes(process.platform), 'Use a Linux or macOS host')
  const all = process.argv.includes('--all')
  const endpoint =
    process.env.DOCKER_HOST || (await docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'))
  assert(endpoint.startsWith('unix://'), 'Select a local Docker engine')
  const [cores, ram, arch, version] = (
    await docker('info', '--format', '{{.NCPU}} {{.MemTotal}} {{.Architecture}} {{.ServerVersion}}')
  ).split(' ')
  const memoryMiB = Math.floor(Number(ram) / 2 ** 20)
  assert(Number(cores) > 0 && memoryMiB > 0)
  const [id, size] = (
    await docker('image', 'inspect', '--format', '{{.Id}} {{.Size}}', 'runorgs-computer:1')
  ).split(' ')
  const probe = startProbe()
  await sleep(2000)
  emit({
    case: 'host',
    os: process.platform,
    release: release(),
    node: process.version,
    cpu: cpus()[0].model,
    threads: cpus().length,
    memoryGiB: round(totalmem() / 2 ** 30),
    availablePercent: await headroom(),
    docker: { arch, version, cores: Number(cores), memoryMiB, image: id, imageBytes: Number(size) },
    ...probe(),
  })
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'runorgs-bench-')))
  try {
    const outfile = join(dir, 'provider.cjs')
    await build({
      entryPoints: ['electron/runtime/dockerComputer.ts'],
      outfile,
      bundle: true,
      platform: 'node',
      format: 'cjs',
    })
    const { DockerComputer } = createRequire(import.meta.url)(outfile)
    console.error('Temporary resource prefix', prefix)
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => abort.abort())
    if (all) await provisionOnly(DockerComputer)
    const cases = [[1, 1, 1024]]
    if (all) cases.push([1, 2, 2048], [1, 2, 4096], [1, 4, 8192], [3, 1, 1024], [5, 1, 1024], [10, 1, 1024])
    for (let [count, cpu, memory] of cases) {
      abort.signal.throwIfAborted()
      const fits = () => count * cpu <= Number(cores) - 1 && count * memory <= memoryMiB - 1024
      if (!fits() && count === 10) {
        cpu = 0.5
        memory = 512
      }
      const availablePercent = await headroom()
      if (!fits() || !(availablePercent >= 20)) {
        emit({
          case: 'skipped',
          count,
          cpu,
          memory,
          availablePercent,
          reason: fits() ? 'host headroom' : 'engine capacity',
        })
        continue
      }
      await cohort(DockerComputer, count, cpu, memory, count === 1 && cpu === 1)
    }
    await assertStopped()
    assert.equal(await docker('volume', 'ls', '-q', '--filter', 'name=' + prefix), '', 'Benchmark volumes remain')
    emit({ case: 'cleaned', containersRunning: 0, volumes: 0 })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

await main()
