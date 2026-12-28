// Real, offline guests. The only files and volumes touched belong to a new
// random cohort. Standard output contains aggregate measurements and versions.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { cpus, arch, tmpdir, totalmem, release } from 'node:os'
import { mkdtemp, readFile, rm, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import JSZip from 'jszip'
import sharp from 'sharp'

const cases = ['office', 'ubuntu', 'development', 'alpine', 'pair']
const requested = process.argv.slice(2)
if (requested.some((c) => !cases.includes(c)))
  throw Error('Choose ' + cases.join(', ') + ' or omit arguments to run them all.')
const prefix = 'runorgs-v2bench-' + randomUUID()
const abort = new AbortController()
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => abort.abort())
const emit = (event, values) => console.log(JSON.stringify({ event, ...values }))
const now = () => performance.now()
const round = (n) => Math.round(n * 100) / 100
const elapsed = (start) => round(now() - start)
const mib = (n) => round(n / 2 ** 20)
async function timed(fn) {
  const start = now()
  await fn()
  return elapsed(start)
}
async function all(items, fn) {
  const done = await Promise.allSettled(items.map(fn))
  const error = done.find((s) => s.status === 'rejected')
  if (error) throw error.reason
  return done.map((s) => s.value)
}
async function waitFor(check, message, timeout = 18000) {
  const end = now() + timeout
  do {
    abort.signal.throwIfAborted()
    if (await check()) return
    await sleep(100)
  } while (now() < end)
  throw Error(message)
}
async function pressure() {
  if (process.platform === 'darwin') {
    const { stdout } = await promisify(execFile)('/usr/bin/memory_pressure', ['-Q'], { timeout: 5000 })
    return Number(stdout.match(/(\d+)%/)?.[1])
  }
  const raw = await readFile('/proc/meminfo', 'utf8')
  return round((Number(raw.match(/MemAvailable:\s+(\d+)/)?.[1]) * 1024 * 100) / totalmem())
}
const file = (d, path, body) => d.send({ op: 'write', path, content: Buffer.from(body).toString('base64') })
async function read(d, path) {
  return Buffer.from((await d.send({ op: 'read', path })).content, 'base64')
}
const frame = { op: 'frame', width: 800, quality: 68 }
const input = (d, kind, values) => d.send({ op: 'input', kind, ...values })
const key = (d, key) => input(d, 'key', { key })
async function cursor(d, x) {
  const start = now()
  await input(d, 'move', { x, y: 420 })
  const ackMs = elapsed(start)
  const { image } = await d.send({ ...frame, width: 1280, quality: 85 })
  const frameMs = elapsed(start)
  const jpeg = Buffer.from(image, 'base64')
  const pixels = await sharp(jpeg).extract({ left: x, top: 427, width: 5, height: 1 }).greyscale().raw().toBuffer()
  assert(pixels[0] < 100 && pixels[3] > 155, 'No pointer at requested coordinates')
  return { ackMs, frameMs, bytes: jpeg.length }
}
async function sample(d) {
  const { cpu, memory } = await d.vm.stats()
  assert(memory > 0 && Number.isFinite(cpu))
  return { cpuPercent: round(cpu), memoryMiB: mib(memory) }
}
async function watched(d) {
  const values = []
  const start = now()
  while (now() - start < 2100 || values.length < 20) {
    abort.signal.throwIfAborted()
    values.push(await cursor(d, 330 + ((values.length * 29) % 500)))
  }
  const seconds = (now() - start) / 1000
  const pct = (k, f) => values.map((s) => s[k]).sort((a, b) => a - b)[Math.ceil(values.length * f) - 1]
  return {
    n: values.length,
    seconds: round(seconds),
    fps: round(values.length / seconds),
    jpegKiBps: round(values.reduce((n, v) => n + v.bytes, 0) / 1024 / seconds),
    ackMedianMs: pct('ackMs', 0.5),
    ackP95Ms: pct('ackMs', 0.95),
    frameMedianMs: pct('frameMs', 0.5),
    frameP95Ms: pct('frameMs', 0.95),
  }
}
async function boot(d) {
  const start = now()
  await d.vm.start(d.cpu, d.memory)
  const readyMs = elapsed(start)
  let firstFrameMs, interactiveMs
  if (!d.headless) {
    const jpeg = Buffer.from((await d.send(frame)).image, 'base64')
    firstFrameMs = elapsed(start)
    assert.equal((await sharp(jpeg).metadata()).width, frame.width)
    await cursor(d, 455)
    interactiveMs = elapsed(start)
  }
  assert.equal(
    await d.exec('inspect', '--type', 'container', '--format', '{{.HostConfig.NetworkMode}}', d.name),
    'none',
  )
  const actual = await d.vm.inspect()
  assert.deepEqual([actual.cpu, actual.memory, actual.running], [d.cpu, d.memory, true])
  const health = await d.send({ op: 'health' })
  assert(health.ready && !!health.headless === d.headless)
  return { readyMs, firstFrameMs, interactiveMs }
}
const activeTitle = async (d) =>
  d.exec('exec', d.name, 'xdotool', 'getactivewindow', 'getwindowname').catch(() => '')
const focus = (d, marker) =>
  waitFor(async () => (await activeTitle(d)).includes(marker), 'Window focus not verified: ' + marker)
const officePath = (sheet) => 'Documents/' + (sheet ? 'Ledger.ods' : 'Dispatch.odt')
const marker = (sheet) => (sheet ? 'LarchNotes' : 'HarborChecks')
async function saved(d, sheet) {
  const doc = await JSZip.loadAsync(await read(d, officePath(sheet)))
  return (await doc.file('content.xml').async('string')).includes(marker(sheet))
}
async function office(d, sheet) {
  const name = officePath(sheet)
  const started = now()
  await d.send(
    sheet
      ? {
          op: 'spreadsheet',
          name,
          rows: [['Region', 'Count'], ...Array.from({ length: 128 }, (_, i) => ['Route ' + i, String(i % 9)])],
        }
      : { op: 'document', name, text: 'Local dispatch roster.\n'.repeat(25) },
  )
  await focus(d, sheet ? 'Ledger' : 'Dispatch')
  const focusedMs = elapsed(started)
  const [editMs, stats] = await all(
    [
      () =>
        timed(async () => {
          await key(d, sheet ? 'ctrl+Home' : 'ctrl+End')
          await input(d, 'text', { text: marker(sheet) })
          if (sheet) await key(d, 'Return')
          await key(d, 'ctrl+s')
          await waitFor(() => saved(d, sheet).catch(() => false), 'Saved office edit not found')
          // Continue real input while collecting an editing sample, then flush
          // the final edit before independently inspecting the office file.
          for (let i = 0; i < 7; i++) {
            if (sheet) await key(d, 'Down')
            await input(d, 'text', { text: 'Route ' + i })
            await key(d, 'Return')
            await sleep(220)
          }
          await key(d, 'ctrl+s')
          await waitFor(() => saved(d, sheet).catch(() => false), 'Edited document missing')
        }),
      () => sample(d),
    ],
    (fn) => fn(),
  )
  emit(sheet ? 'calc' : 'writer', { cohort: d.cohort, focusedMs, editMs, ...stats, verified: true })
}
const page = 'Documents/Routes.html'
const html =
  '<!DOCTYPE html><title>Route list</title><body><h1>Delivery routes</h1><main></main><script>' +
  'let i=0;const rows=Array.from({length:500},(_,j)=>j);function render(){document.querySelector("main").textContent=rows.filter(j=>j%7===i%7).join(" / ");document.title="Route list "+i}render();window.addEventListener("keydown",e=>{if(e.key==="a"){i++;render()}if(e.key==="b"){i=1;render()}})</script></body>'
async function browse(d) {
  await file(d, page, html)
  const started = now()
  await d.send({ op: 'open', path: page })
  await focus(d, 'Route list 0')
  const focusedMs = elapsed(started)
  // The browser can display its first title before the page owns keyboard
  // focus. Repeat only an idempotent selection until page code confirms it.
  let attempts = 0
  await waitFor(
    async () => {
      if ((await activeTitle(d)).includes('Route list 1')) return true
      attempts++
      await key(d, 'Escape')
      await input(d, 'click', { x: 600, y: 420, button: 1 })
      await key(d, 'b')
      await sleep(300)
      return (await activeTitle(d)).includes('Route list 1')
    },
    'Browser did not accept route selection',
    8000,
  )
  d.round = 1
  return { focusedMs, interactiveMs: elapsed(started), attempts }
}
async function browseFor(d, duration = 2800) {
  const start = now()
  let frames = 0
  while (now() - start < duration) {
    abort.signal.throwIfAborted()
    await key(d, 'a')
    d.round++
    assert((await d.send(frame)).image)
    frames++
    await sleep(100)
  }
  await focus(d, 'Route list ' + d.round)
  return { frames, elapsedMs: elapsed(start) }
}
async function buildProject(d, count) {
  const durations = []
  for (let i = 0; i < count; i++) {
    abort.signal.throwIfAborted()
    const project = 'shipping-' + i
    const source =
      'const routes: number[] = [17, 19, 31]; const total = routes.reduce((sum,n) => sum+n,0); document.title = "Delivery total " + total;'
    const started = now()
    const result = await d.send({ op: 'buildTypeScript', project, source })
    durations.push(elapsed(started))
    assert.equal(result.path, 'Projects/' + project + '/dist/index.html')
    assert((await read(d, 'Projects/' + project + '/dist/index.js')).toString().includes('Delivery total'))
  }
  return { durations }
}
async function csv(d) {
  const input = 'Documents/Samples.csv'
  await file(d, input, 'Region,Loads\n' + 'South,5\nWest,3\n'.repeat(10000))
  const output = 'Documents/Totals.csv'
  const transformMs = await timed(() =>
    d.send({ op: 'transformCsv', input, output, group: 'Region', column: 'Loads' }),
  )
  assert.equal((await read(d, output)).toString(), 'Region,Loads\nSouth,50000\nWest,30000\n')
  emit('transform', { cohort: d.cohort, rows: 20000, transformMs, verified: true })
}
async function stopped(d) {
  const stopMs = await timed(() => d.vm.stop())
  assert.equal(await d.exec('ps', '-aq', '--filter', 'name=^/' + d.name + '$'), '')
  return stopMs
}
async function restart(d) {
  const stopMs = await stopped(d)
  const started = now()
  const times = await boot(d)
  let verified
  if (d.cohort === 'office') {
    verified = (await saved(d, true)) && (await saved(d, false))
    await d.send({ op: 'open', path: officePath(true) })
    await focus(d, 'Ledger')
    const { rows } = await d.send({ op: 'readSheet', name: officePath(true) })
    assert.equal(rows[0][0], marker(true))
  } else if (d.cohort === 'alpine')
    verified = (await read(d, 'Documents/Totals.csv')).toString().includes('West,30000')
  else if (d.cohort === 'development')
    verified = (await read(d, 'Projects/shipping-0/dist/index.js')).toString().includes('Delivery total')
  else verified = (await read(d, page)).toString() === html
  assert(verified)
  emit('restart', { cohort: d.cohort, stopMs, ...times, throughFileCheckMs: elapsed(started), verified: true })
}
async function workloads(ds) {
  const [a, b] = ds
  if (a.headless) return csv(a)
  if (a.cohort === 'office') {
    const [stream, stats] = await all([() => watched(a), () => sample(a)], (fn) => fn())
    emit('watched', { cohort: a.cohort, ...stream, ...stats })
    await office(a, false)
    await office(a, true)
    return
  }
  if (a.cohort === 'development') {
    const [result, stats] = await all([() => buildProject(a, 3), () => sample(a)], (fn) => fn())
    const start = now()
    await a.send({ op: 'open', path: 'Projects/shipping-0/dist/index.html' })
    await focus(a, 'Delivery total 67')
    emit('compile', { cohort: a.cohort, ...result, ...stats, previewMs: elapsed(start), verified: true })
    return
  }
  const launches = await all(ds, browse)
  const [pages, stats] = await all([() => all(ds, (d) => browseFor(d)), () => all(ds, sample)], (fn) => fn())
  emit('browse', { cohort: a.cohort, launches, pages, stats })
  if (b) {
    // Keep the developer's preview window open during compilation.
    const [page, compiled, samples] = await all(
      [() => browseFor(a, 4000), () => buildProject(b, 3), () => all(ds, sample)],
      (fn) => fn(),
    )
    emit('mixed', { cohort: a.cohort, page, compiled, samples, developerBrowserOpen: true })
  }
}

const scenarios = {
  office: ['runorgs'],
  ubuntu: ['ubuntu'],
  development: ['runorgs-development'],
  alpine: ['alpine'],
  pair: ['ubuntu', 'runorgs-development'],
}
async function engineLoad(cli) {
  // Do not request identifiers, names, commands, environment variables or
  // file paths from other containers. Preserve only the aggregate usage.
  const stats = await cli('stats', '--no-stream', '--format', '{{.CPUPerc}} {{.MemUsage}}')
  const units = { B: 2 ** -20, KiB: 2 ** -10, MiB: 1, GiB: 1024, TiB: 1024 ** 2 }
  let memory = 0,
    cpu = 0,
    count = 0
  for (const line of stats.split('\n').filter(Boolean)) {
    const match = /^([\d.]+)%\s+([\d.]+)([KMGT]?i?B)\s*\//.exec(line)
    assert(match && Object.hasOwn(units, match[3]), 'Cannot validate existing container usage safely')
    memory += Number(match[2]) * units[match[3]]
    cpu += Number(match[1])
    count++
  }
  assert(Number.isFinite(cpu + memory))
  return { count, memoryMiB: round(memory), cpuPercent: round(cpu) }
}
async function cohort(runtime, cohort, host) {
  const { DockerComputer, cli, inspectImage } = runtime
  const guests = await all(scenarios[cohort], async (variant, i) => {
    const name = prefix + '-' + cohort + '-' + i
    const image = 'runorgs-computer:' + variant + '-v2'
    const headless = variant === 'alpine'
    const digest = await inspectImage(image, host.arch)
    const size = Number(await cli('image', 'inspect', '--format', '{{.Size}}', image))
    const vm = new DockerComputer(name, { image, digest, headless, network: false })
    return {
      cohort,
      name,
      vm,
      send: (q) => vm.request(q),
      exec: cli,
      headless,
      cpu: headless ? 0.5 : 1,
      memory: headless ? 512 : 1536,
      image,
      digest,
      size,
    }
  })
  const availablePercent = await pressure()
  const disk = await statfs(tmpdir())
  const background = await engineLoad(cli)
  const requestedMemory = guests.reduce((n, g) => n + g.memory, 0)
  const cpus = guests.reduce((n, g) => n + g.cpu, 0)
  // Avoid adding concurrent work while other containers or the host are busy.
  if (
    host.memoryMiB < background.memoryMiB + requestedMemory + 1024 ||
    host.cores < background.cpuPercent / 100 + cpus + 1 ||
    !(availablePercent >= 20) ||
    disk.bavail * disk.bsize < 2 ** 31 ||
    (guests.length > 1 && background.cpuPercent > host.cores * 25)
  ) {
    emit('skipped', {
      cohort,
      availablePercent,
      background,
      reason: 'insufficient headroom or concurrent work',
    })
    return
  }
  abort.signal.throwIfAborted()
  const lag = monitorEventLoopDelay({ resolution: 20 })
  lag.enable()
  try {
    console.error('Running', cohort)
    const provisionMs = await timed(() => all(guests, (d) => d.vm.provision()))
    const cold = await all(guests, boot)
    await sleep(2000)
    const idle = await all(guests, sample)
    const metadata = await all(guests, async (d) => {
      const { apps } = await d.send({ op: 'apps' })
      const versions = Object.fromEntries(
        apps
          .filter((a) => a.installed && a.ready)
          .map(({ id, version }) => {
            assert.match(id, /^[a-z][a-z0-9-]{0,47}$/)
            assert.match(version, /^[a-zA-Z0-9.+~:_ -]{1,80}$/)
            return [id, version]
          }),
      )
      assert(versions.python)
      if (!d.headless) assert(versions.writer && versions.browser && versions.calc)
      return {
        image: d.image,
        digest: d.digest,
        imageBytes: d.size,
        versions,
        cpuLimit: d.cpu,
        memoryLimitMiB: d.memory,
      }
    })
    emit('start', { cohort, availablePercent, background, metadata, provisionMs, cold, idle })
    await workloads(guests)
    if (guests.length === 1) await restart(guests[0])
    const usedBytes = await all(guests, (d) => d.vm.usage())
    assert(usedBytes.every((n) => n > 0))
    const stops = await all(guests, stopped)
    emit('stop', {
      cohort,
      usedBytes,
      stopMs: stops,
      remainingContainers: 0,
      hostP95TimerMs: round(lag.percentile(95) / 1e6),
      hostMaxTimerMs: round(lag.max / 1e6),
    })
  } finally {
    lag.disable()
    await all(guests, async (d) => {
      await d.vm.stop(true)
      await d.vm.remove([])
    })
  }
}

const dir = await mkdtemp(join(tmpdir(), 'runorgs-v2bench-'))
try {
  const outfile = join(dir, 'provider.cjs')
  await build({
    entryPoints: ['electron/runtime/dockerComputer.ts'],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    external: ['electron'],
  })
  const runtime = createRequire(import.meta.url)(outfile)
  const { cli, localEngine, dockerArchitecture } = runtime
  await localEngine()
  const [cpu, memory, version] = (
    await cli('info', '--format', '{{.NCPU}} {{.MemTotal}} {{.ServerVersion}}')
  ).split(' ')
  const host = { cores: Number(cpu), memoryMiB: mib(Number(memory)), version, arch: await dockerArchitecture() }
  assert(host.cores > 0 && host.memoryMiB > 0)
  const disk = await statfs(tmpdir())
  emit('host', {
    at: new Date().toISOString(),
    os: process.platform,
    release: release(),
    arch: arch(),
    node: process.version,
    cpu: cpus()[0].model,
    threads: cpus().length,
    memoryMiB: mib(totalmem()),
    availablePercent: await pressure(),
    freeDiskMiB: mib(disk.bavail * disk.bsize),
    docker: host,
  })
  for (const cohortName of requested.length ? requested : cases) await cohort(runtime, cohortName, host)
  assert.equal(await cli('ps', '-aq', '--filter', 'name=' + prefix), '')
  assert.equal(await cli('volume', 'ls', '-q', '--filter', 'name=' + prefix), '')
  emit('cleanup', { containers: 0, volumes: 0 })
} finally {
  await rm(dir, { recursive: true, force: true })
}
