// Disposable, offline process-tree benchmarks. See docs/benchmarks.md for scope and units.
import assert from 'node:assert/strict'
import { execFileSync, fork, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, homedir, release, tmpdir, totalmem } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'

const require = createRequire(import.meta.url)
const now = () => performance.now()
const round = (x) => Math.round(x * 100) / 100
const emit = (value) => console.log(JSON.stringify(value))
const mac = process.platform === 'darwin'
const abort = new AbortController()

// Capture only numeric columns. Track CPU by PID so a helper's exit cannot subtract its CPU time.
function processes() {
  const rows = execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,rss=,time='], { encoding: 'utf8' })
  return rows
    .trim()
    .split('\n')
    .map((line) => {
      const [pid, parent, rss, time] = line.trim().split(/\s+/)
      const [day, clock] = time.includes('-') ? time.split('-') : ['0', time]
      const seconds = clock.split(':').reduce((s, p) => s * 60 + Number(p), 0)
      return {
        pid: Number(pid),
        parent: Number(parent),
        rss: Number(rss),
        cpu: Math.round(1000 * (Number(day) * 86400 + seconds)),
      }
    })
}

function monitor(instances) {
  const usage = new Map()
  let peak = 0
  function sample() {
    const rows = processes()
    const ids = new Set(instances.map((x) => x.pid).filter(Boolean))
    let size
    do {
      size = ids.size
      for (const row of rows) if (ids.has(row.parent)) ids.add(row.pid)
    } while (ids.size !== size)
    let rss = 0
    const live = new Set()
    for (const row of rows)
      if (ids.has(row.pid)) {
        usage.set(row.pid, Math.max(row.cpu, usage.get(row.pid) || 0))
        rss += row.rss
        live.add(row.pid)
      }
    peak = Math.max(peak, rss)
    return { cpu: [...usage.values()].reduce((a, b) => a + b, 0), rss, peak, live }
  }
  function remaining() {
    return processes().filter((p) => usage.has(p.pid) && p.rss > 0)
  }
  return { sample, remaining }
}

function headroom() {
  const pct = mac
    ? Number(execFileSync('/usr/bin/memory_pressure', ['-Q'], { encoding: 'utf8' }).match(/(\d+)%/)?.[1])
    : (Number(readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)/)?.[1]) * 102400) / totalmem()
  return pct
}

function capacity(count) {
  if (count < 2) return
  if (!(headroom() >= 20) || (count > 5 && totalmem() < 15 * 2 ** 30)) {
    throw Error('Insufficient memory headroom for this batch. Try fewer workers on a less busy machine.')
  }
}

// Each case runs in a fresh child with an independent SQLite file. Let V8 manage its own GC.
function databaseChild() {
  const { WorkspaceRepository } = require(join(process.cwd(), 'electron/repository.cjs'))
  const { Ledger } = require(join(process.cwd(), 'electron/runtime/ledger.cjs'))
  const { newOrg } = require(join(process.cwd(), 'src/model.cjs'))
  const { hermesIdentity } = require(join(process.cwd(), 'electron/runtime/identity.cjs'))
  const [employees, chats, queued] = process.argv.slice(3).map(Number)
  const file = 'case-' + employees + '-' + chats + '-' + queued + '.sqlite'
  const control = 'execution-' + file
  const start = now()
  const db = new WorkspaceRepository(file)
  const ledger = new Ledger(control)
  const migrated = now()
  const orgs = Array.from({ length: chats ? 10 : 1 }, (_, i) => {
    const org = newOrg('Company ' + i)
    org.employees = Array.from({ length: chats ? 10 : employees }, (_, j) => ({
      id: 'employee-' + i + '-' + j,
      name: 'Employee ' + j,
      role: 'Analyst',
      status: 'Idle',
      profile: { instructions: 'Prepare a report.' },
      permissions: { external: false },
    }))
    org.conversations = Array.from({ length: chats ? 100 : 0 }, (_, j) => {
      const employee = org.employees[j % 10].id
      return {
        id: 'chat-' + i + '-' + j,
        members: [employee],
        messages: Array.from({ length: 50 }, (_, k) => ({
          id: [i, j, k].join('-'),
          sender: k % 2 ? employee : 'owner',
          at: 1700000000000 + k,
          text: 'Research findings · Review the pilot requirements with the regional sales team and prepare qualification criteria.',
        })),
      }
    })
    return org
  })
  const identityStart = now()
  for (const org of orgs) for (const emp of org.employees) hermesIdentity('profiles', org.id, emp.id, 'thread')
  ledger.atomic(() => {
    for (const { id, name, settings, policies, autonomy, employees } of orgs)
      ledger.sync({ id, name, settings, policies, autonomy, employees })
  })
  const queueStart = now()
  for (let i = 0; i < queued; i++) {
    const org = orgs[0]
    const employeeId = org.employees[i % employees].id
    const id = 'job-' + i
    const created = Date.now()
    const job = {
      id,
      taskId: id,
      orgId: org.id,
      employeeId,
      conversationId: 'thread-' + employeeId,
      text: 'Produce a local summary',
      title: 'Summary ' + i,
      created,
      updated: created,
      status: 'queued',
      attempt: 0,
      source: 'owner',
      due: created,
      priority: 1,
      route: 'benchmark',
    }
    ledger.atomic(() => ledger.write(job, 'queued', 'Waiting for work'))
  }
  const queueEnd = now()
  ledger.close()
  const saveStart = now()
  db.save({
    orgs,
    owner: { name: 'Benchmark' },
    ready: true,
    active: orgs[0].id,
    tabs: orgs.map((o) => o.id),
    prefs: {},
    providers: [],
    environment: {},
  })
  db.close()
  const saved = now()
  const reopened = new WorkspaceRepository(file)
  const workspace = reopened.load()
  const reopenedAt = now()
  const jobs = new Ledger(control)
  const snapshot = jobs.snapshot(
    0,
    '',
    orgs.map((o) => o.id),
    new Map(),
  )
  const snapshotAt = now()
  assert.equal(jobs.db.prepare('SELECT COUNT(*) n FROM identity WHERE active=1').get().n, employees)
  assert.equal(snapshot.jobs.filter((j) => j.status === 'queued').length, queued)
  assert.equal(snapshot.events.length, queued)
  assert.equal(workspace.orgs.flatMap((o) => o.employees).length, employees)
  assert.equal(workspace.orgs.flatMap((o) => o.conversations).length, chats)
  assert.equal(
    workspace.orgs.flatMap((o) => o.conversations).reduce((n, c) => n + c.messages.length, 0),
    chats * 50,
  )
  process.once('message', () => {
    reopened.close()
    jobs.close()
    process.disconnect()
  })
  process.send({
    employees,
    queued,
    chats,
    messages: chats * 50,
    schemaMs: round(migrated - start),
    identitiesMs: round(queueStart - identityStart),
    queueMs: round(queueEnd - queueStart),
    perJobMs: queued ? Math.round(((queueEnd - queueStart) * 1000) / queued) / 1000 : null,
    writeCloseMs: round(saved - saveStart),
    reopenMs: round(reopenedAt - saved),
    snapshotMs: round(snapshotAt - reopenedAt),
    databaseBytes: statSync(file).size,
    controlBytes: statSync(control).size,
    highWaterMiB: round(process.resourceUsage().maxRSS / 1024),
  })
}

function childHandle(child, ready, shutdown) {
  const exited = new Promise((resolve) => child.once('close', () => resolve(true)))
  return {
    pid: child.pid,
    ready,
    async close() {
      if (child.exitCode === null && child.signalCode === null) shutdown()
      if (!(await Promise.race([exited, wait(4000, false, { ref: false })]))) {
        child.kill('SIGKILL')
        await exited
        throw Error('A benchmark process required forced termination.')
      }
    },
  }
}

function database(dir, env, employees, chats, queued = 0) {
  const child = fork(import.meta.filename, ['db-child', employees, chats, queued], {
    cwd: dir,
    env,
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  })
  const ready = new Promise((resolve, reject) => {
    child.once('message', resolve)
    child.once('error', reject)
    child.once('exit', () => reject(Error('Database benchmark did not complete.')))
  })
  return childHandle(child, ready, () => {
    if (child.connected) child.send('close')
  })
}

// Use the app's actual launcher, stopping after session/new. Never issue a model prompt.
function worker(bin, checkout, launcher, identity, env) {
  const child = spawn(bin, ['-I', '-B', '-u', '-c', launcher, checkout], {
    cwd: identity.workspace,
    env,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  const ready = new Promise((resolve, reject) => {
    const fail = () => reject(Error('Failed to open an isolated, unauthenticated Hermes ACP session.'))
    child.once('error', fail)
    child.once('exit', fail)
    child.stdin.on('error', fail)
    const send = (id, method, params = {}) =>
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    let version, since, sessionStart, listMs
    createInterface({ input: child.stdout }).on('line', (line) => {
      try {
        if (line === 'runorgs-acp-ready') {
          send(1, 'initialize', {
            protocolVersion: 1,
            clientCapabilities: {},
            clientInfo: { name: 'runorgs-benchmark', version: '1' },
          })
          return
        }
        const { id, result } = JSON.parse(line)
        if (id === 1) {
          assert.equal(result.protocolVersion, 1)
          assert.equal(result.agentInfo.name, 'hermes-agent')
          assert.deepEqual(
            result.authMethods.map((m) => m.id),
            ['hermes-setup'],
          )
          version = result.agentInfo.version
          assert.equal(version, '0.17.0')
          since = now()
          send(2, 'session/list')
        } else if (id === 2) {
          assert.deepEqual(result.sessions, [])
          listMs = round(now() - since)
          sessionStart = now()
          send(3, 'session/new', { cwd: identity.workspace, mcpServers: [] })
        } else if (id === 3) {
          assert.match(result.sessionId, /^[a-f0-9-]{36}$/)
          resolve({ version, listMs, sessionMs: round(now() - sessionStart) })
        }
      } catch {
        fail()
      }
    })
    child.stdin.write(
      JSON.stringify({
        endpoint: 'http://127.0.0.1:1/v1',
        provider: 'custom',
        apiMode: 'chat_completions',
        model: 'benchmark',
        apiKey: 'no-key-required',
        instructions: 'Offline benchmark',
      }) + '\n',
    )
  })
  return childHandle(child, ready, () => child.stdin.end())
}

function browser(api, exe, root, index) {
  const profile = api.profileDirectory(root, 'company', 'benchmark-' + index)
  const page = new api.ChromePage(exe, profile, false, true)
  return {
    pid: page.pid,
    ready: (async () => {
      await page.initialize()
      await page.stream(true)
      const frame = Buffer.from(page.frame, 'base64')
      assert.equal(frame.readUInt16BE(0), 0xffd8)
      return { jpegBytes: frame.length }
    })(),
    close: () => page.close(),
  }
}

function desktop(electron, env) {
  const opening = electron.launch({
    args: ['.', '--disable-background-networking', '--use-mock-keychain'],
    env,
    timeout: 20000,
  })
  let app
  return {
    get pid() {
      return app?.process().pid
    },
    ready: (async () => {
      app = await opening
      const page = await app.firstWindow({ timeout: 20000 })
      await page.getByRole('button', { name: 'Get started', exact: true }).waitFor({ timeout: 20000 })
      return { electron: require('electron/package.json').version }
    })(),
    async close() {
      const opened = await opening.catch(() => null)
      if (opened) await opened.close()
    },
  }
}

async function measure(name, count, start) {
  capacity(count)
  abort.signal.throwIfAborted()
  const instances = []
  const watch = monitor(instances)
  const t = now()
  let timer, report
  try {
    const snapshot = () => {
      try {
        watch.sample()
      } catch (err) {
        abort.abort(err)
      }
    }
    timer = setInterval(snapshot, 150)
    const jobs = Array.from({ length: count }, async (_, i) => {
      const begin = now()
      const instance = start(i)
      instances.push(instance)
      const detail = await instance.ready
      return { ...detail, startMs: round(now() - begin) }
    })
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(180_000)])
    const stopped = new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
    )
    const details = await Promise.race([Promise.all(jobs), stopped])
    const elapsed = now() - t
    const ready = watch.sample()
    await wait(750)
    const before = watch.sample()
    const idleBegin = now()
    await wait(1500)
    const idle = watch.sample()
    const idleMs = now() - idleBegin
    abort.signal.throwIfAborted()
    assert(
      instances.every((x) => idle.live.has(x.pid)),
      'A process exited during the idle period.',
    )
    report = {
      name,
      count,
      batchMs: round(elapsed),
      meanStartMs: round(details.reduce((a, d) => a + d.startMs, 0) / count),
      startupCpuMs: ready.cpu,
      idleMs: round(idleMs),
      idleCpuMs: idle.cpu - before.cpu,
      peakMiB: round(idle.peak / 1024),
      idleMiB: round(idle.rss / 1024),
      idleProcesses: idle.live.size,
      details,
    }
  } finally {
    clearInterval(timer)
    const closing = now()
    const results = await Promise.allSettled(instances.map((x) => x.close()))
    const closeMs = round(now() - closing)
    const failure = results.find((r) => r.status === 'rejected')
    if (failure) throw failure.reason
    await wait(350)
    const remaining = watch.remaining()
    const remainingKiB = remaining.reduce((n, row) => n + row.rss, 0)
    if (remainingKiB) throw Error('A tracked process was still resident after closing.')
    if (report) emit({ ...report, closeMs, remainingMiB: round(remainingKiB / 1024) })
  }
}

async function main() {
  const modes = process.argv.slice(2)
  if (!modes.length) modes.push('database')
  if (modes.some((m) => !['database', 'hermes', 'browser', 'desktop'].includes(m)))
    throw Error('Choose database, hermes, browser or desktop.')
  if (!['darwin', 'linux'].includes(process.platform)) throw Error('Requires Darwin or Linux process accounting.')
  processes()
  const max = Number(process.env.RUNORGS_BENCH_WORKERS || 1)
  const browsers = Number(process.env.RUNORGS_BENCH_BROWSERS || 1)
  assert([1, 5, 10].includes(max), 'RUNORGS_BENCH_WORKERS must be 1, 5 or 10')
  assert([1, 3].includes(browsers), 'RUNORGS_BENCH_BROWSERS must be 1 or 3')
  emit({
    os: mac
      ? 'macOS ' + execFileSync('/usr/bin/sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim()
      : release(),
    arch: process.arch,
    cpu: cpus()[0].model,
    threads: cpus().length,
    memoryGiB: round(totalmem() / 2 ** 30),
    availablePercent: round(headroom()),
    node: process.version,
    sqlite: process.versions.sqlite,
  })
  const dir = mkdtempSync(join(mac ? '/tmp' : tmpdir(), 'runorgs-bench-'))
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => abort.abort())
  try {
    const { build } = await import('esbuild')
    const paths = [
      'electron/repository',
      'electron/runtime/ledger',
      'src/model',
      'electron/runtime/identity',
      'electron/runtime/discovery',
      'electron/runtime/browserChrome',
      'electron/runtime/acpLauncher',
    ]
    await build({
      entryPoints: paths.map((p) => p + '.ts'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node24',
      outbase: '.',
      outdir: dir,
      outExtension: { '.js': '.cjs' },
    })
    const { isolatedEnv, verifySource, hermesPython } = require(join(dir, 'electron/runtime/discovery.cjs'))
    const { hermesIdentity } = require(join(dir, 'electron/runtime/identity.cjs'))
    const env = isolatedEnv(join(dir, 'home'), join(dir, 'home/.hermes'))
    if (modes.includes('database')) {
      for (const n of [0, 1, 10, 100]) await measure('sleeping', 1, () => database(dir, env, n, 0))
      await measure('queue', 1, () => database(dir, env, 10, 0, 100))
      await measure('history', 1, () => database(dir, env, 100, 1000))
    }
    if (modes.includes('hermes')) {
      const checkout = process.env.RUNORGS_BENCH_HERMES || join(homedir(), '.hermes/hermes-agent')
      const { acpLauncher } = require(join(dir, 'electron/runtime/acpLauncher.cjs'))
      await verifySource(checkout, dir, env)
      for (const count of [1, 5, 10].filter((n) => n <= max))
        await measure('hermes', count, (i) => {
          const id = hermesIdentity(dir, 'batch-' + count, 'agent-' + i, 'thread')
          return worker(hermesPython(checkout), checkout, acpLauncher, id, isolatedEnv(id.home, id.hermesHome))
        })
    }
    if (modes.includes('browser')) {
      const api = require(join(dir, 'electron/runtime/browserChrome.cjs'))
      const exe = api.findChrome()
      assert(exe, 'Install Chromium or Chrome before measuring browsers.')
      for (const count of [1, 3].filter((n) => n <= browsers))
        await measure('chromium', count, (i) => browser(api, exe, join(dir, 'chrome-' + count), i))
    }
    if (modes.includes('desktop')) {
      const { _electron } = await import('@playwright/test')
      const ui = { ...env, RUNORGS_DATA: join(dir, 'data'), RUNORGS_HOME: join(dir, 'execution') }
      for (const key of ['DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR', 'XAUTHORITY'])
        if (process.env[key]) ui[key] = process.env[key]
      await measure('desktop', 1, () => desktop(_electron, ui))
    }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 4 })
  }
}

if (process.send && process.argv[2] === 'db-child') databaseChild()
else await main()
