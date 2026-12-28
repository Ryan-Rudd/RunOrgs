// K. Exercise the real scheduler, identity store, budget and ledger with a bounded
// in-process test adapter. For actual model and desktop work, see competitive-recurrence.mjs.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, rmSync, statSync, statfsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { build } from 'esbuild'

const now = () => performance.now()
const round = (x) => Math.round(x * 100) / 100
const emit = (data) => console.log(JSON.stringify(data))
const rss = () => round(process.memoryUsage.rss() / 2 ** 20)
function disk(root) {
  return readdirSync(root, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile())
    .reduce((n, f) => n + statSync(join(f.parentPath, f.name)).size, 0)
}
function elapsed(start, cpu) {
  const time = now() - start
  const { user, system } = process.cpuUsage(cpu)
  return { ms: round(time), cpuMs: round((user + system) / 1000), cpuPct: round((user + system) / 10 / time) }
}
function p95(samples) {
  assert(samples.length)
  return round(samples.sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1])
}
function task(org, index) {
  const id = randomUUID()
  return {
    id,
    orgId: org.id,
    employeeId: org.employees[index % org.employees.length].id,
    conversationId: id,
    title: 'Inventory check',
    text: 'Confirm receipt of this internal inventory check.',
  }
}

async function exercise(bundle, size, workers, soakSeconds) {
  const root = mkdtempSync(join(tmpdir(), 'ledger-'))
  const org = {
    id: 'warehouse',
    name: 'Fictional Warehouse',
    timezone: 'UTC',
    autonomy: 'Delegated',
    policies: [],
    settings: { execution: 'hermes', workerLimit: workers },
    employees: Array.from({ length: size }, (_, i) => ({
      id: 'receiving-' + i,
      name: 'Receiving ' + i,
      role: 'Receiving',
      status: 'Idle',
      schedule: 'Always available',
    })),
  }
  const orgId = org.id
  const calls = new Set()
  let duplicateExecutions = 0
  const fixture = async ({ conversationId, signal }) => {
    if (calls.has(conversationId)) duplicateExecutions++
    calls.add(conversationId)
    await sleep(30, undefined, { signal })
    return { sessionId: randomUUID(), text: 'Inventory check received.' }
  }
  // Local cost accounting exercises the strict estimate path. The adapter never contacts this address.
  const route = () => ({
    provider: 'Ollama',
    endpoint: 'http://127.0.0.1:1',
    model: 'fixture',
    ready: true,
    checkout: '/unused',
  })
  const cold = now()
  const { Coordinator, BrowserManager } = createRequire(import.meta.url)(bundle)
  const open = () => new Coordinator(root, new BrowserManager(root), fixture, route)
  let c = open()
  const configure = (revision, limitCents) =>
    c.budget.request(orgId, {
      orgId,
      action: 'configure',
      revision,
      policy: {
        strict: true,
        localCents: 1,
        rules: [{ scope: 'company', period: 'lifetime', limitCents }],
      },
    })
  const limits = (dailyLimit) => c.ledger.set('limits', { maxWorkers: workers, dailyLimit })
  const checkQuiet = () => {
    assert.equal(c.health().workers, 0)
    assert.equal(c.partial.size, 0)
    assert.equal(c.db.prepare('SELECT COUNT(*) AS n FROM attempt WHERE ended IS NULL').get().n, 0)
  }
  try {
    c.sync([org])
    configure(0, size)
    const half = Math.floor(size / 2)
    limits(half)
    const idleStart = now(),
      idleCPU = process.cpuUsage()
    assert.equal(c.health().identities, size)
    for (let i = 0; i < 3; i++) {
      c.tick()
      await sleep(250)
    }
    const idle = { ...elapsed(idleStart, idleCPU), rssMiB: rss(), diskBytes: disk(root) }
    const requests = Array.from({ length: size + 1 }, (_, i) => task(org, i))
    const activeStart = now(),
      activeCPU = process.cpuUsage()
    const enqueue = () => {
      for (const input of requests) assert.equal(c.enqueue(input), input.id)
    }
    enqueue()
    const enqueueMs = round(now() - activeStart)
    let peakWorkers = 0,
      peakRssMiB = 0,
      maxTickMs = 0,
      maxHeartbeatLagMs = 0
    let lastHeartbeat = now()
    const heartbeat = setInterval(() => {
      const time = now()
      maxHeartbeatLagMs = Math.max(maxHeartbeatLagMs, time - lastHeartbeat - 10)
      lastHeartbeat = time
    }, 10).unref()
    const snapshotMs = []
    const drain = async (target) => {
      const start = now()
      let nextProbe = 0
      do {
        assert(now() - start < 120000, 'Queue stopped making progress.')
        const tick = now()
        c.tick()
        maxTickMs = Math.max(maxTickMs, now() - tick)
        const health = c.health()
        peakWorkers = Math.max(peakWorkers, health.workers)
        peakRssMiB = Math.max(peakRssMiB, rss())
        if (now() >= nextProbe) {
          const probe = now()
          const view = c.ledger.snapshot(0, '', [orgId], c.partial)
          snapshotMs.push(now() - probe)
          assert.equal(view.jobs.length, size + 1)
          nextProbe = now() + 100
        }
        if (!health.workers && health.calls === target) return
        await sleep(10)
      } while (true)
    }
    await drain(half)
    c.tick()
    checkQuiet()
    assert.equal(calls.size, half)
    const outstanding = size + 1 - half
    assert.equal(c.health().queued, outstanding)
    const session = c.ledger.session
    const restarting = now()
    await c.close()
    c = open()
    const restored = c.health()
    const restartMs = round(now() - restarting)
    assert.notEqual(c.ledger.session, session)
    assert.deepEqual([restored.identities, restored.queued, restored.calls], [size, outstanding, half])
    // Re-submit every operation as if the client lost acknowledgements during the restart.
    enqueue()
    assert.equal(c.health().queued, outstanding)
    limits(size + 1)
    await drain(size)
    clearInterval(heartbeat)
    c.tick()
    checkQuiet()
    const active = elapsed(activeStart, activeCPU)
    assert(peakWorkers > 0 && peakWorkers <= workers)
    const jobs = c.ledger.list()
    const complete = jobs.filter((j) => j.status === 'completed')
    const denied = c.budget.status(orgId)
    assert.equal(denied.totals.estimated, size)
    assert.equal(denied.totals.reserved, 0)
    assert.equal(denied.totals.turns, size)
    assert.equal(denied.held.length, 1)
    assert(!calls.has(denied.held[0].id))
    const failed = jobs.filter((j) => ['cancelled', 'failed'].includes(j.status))
    assert.equal(failed.length, 0, failed[0]?.error)
    assert.equal(complete.length, size)
    assert.equal(calls.size, size)
    assert.equal(duplicateExecutions, 0)
    assert(complete.every((j) => j.attempt === 1 && calls.has(j.id)))
    c.control({ orgId, taskId: denied.held[0].id, action: 'stop' })
    assert.equal(c.health().queued, 0)
    checkQuiet()
    const diskBytes = disk(root)
    const summary = {
      case: 'K',
      adapter: 'fixture',
      identities: size,
      computers: 0,
      modelCalls: 0,
      tokens: 0,
      startupMs: round(idleStart - cold),
      idle,
      active: { ...active, peakRssMiB, peakWorkers, diskBytes },
      enqueueMs,
      restartMs,
      restoredQueued: outstanding,
      completed: complete.length,
      failed: failed.length,
      errorRate: failed.length / size,
      duplicateExecutions,
      replayedRequests: requests.length,
      throughputPerSec: round((1000 * size) / active.ms),
      p95WaitMs: p95(complete.map((j) => j.started - j.created)),
      maxTickMs: round(maxTickMs),
      maxHeartbeatLagMs: round(maxHeartbeatLagMs),
      p95SnapshotMs: p95(snapshotMs),
      dailyLimitReached: half,
      budgetHolds: denied.held.length,
      estimatedFixtureCents: denied.totals.estimated,
      remainingWorkers: c.health().workers,
    }
    if (soakSeconds) {
      // Retain one database across samples. At one dispatch per 15s the workload
      // fits the daily limit. Every fourth sample reopens and checks the previous result.
      configure(1, size + Math.ceil(soakSeconds / 15) + 1)
      limits(10000)
      calls.clear()
      const started = now()
      let completed = 0,
        restarts = 0
      while (now() - started < soakSeconds * 1000) {
        const slot = now()
        const space = statfsSync(root)
        assert(space.bavail * space.bsize > 512 * 2 ** 20, 'Low disk headroom. Stopping the extended run.')
        const item = task(org, completed)
        c.enqueue(item)
        do {
          c.tick()
          await sleep(50)
          assert(now() - slot < 30000, 'Extended workload stalled.')
        } while (c.health().workers || c.health().queued)
        checkQuiet()
        completed++
        if (completed % 4 === 0) {
          await c.close()
          c = open()
          restarts++
        }
        assert.equal(c.enqueue(item), item.id)
        const job = c.ledger.job(item.id, orgId)
        assert.equal(job.status, 'completed')
        assert.equal(job.attempt, 1)
        assert(calls.delete(item.id))
        assert.equal(duplicateExecutions, 0)
        if (completed % 4 === 0)
          emit({
            case: 'K-observation',
            completed,
            restarts,
            seconds: round((now() - started) / 1000),
            rssMiB: rss(),
            diskBytes: disk(root),
          })
        await sleep(Math.max(0, Math.min(started + soakSeconds * 1000, slot + 15000) - now()))
      }
      summary.extended = {
        completed,
        restarts,
        seconds: round((now() - started) / 1000),
        diskBytes: disk(root),
        rssMiB: rss(),
        duplicateExecutions,
      }
    }
    await c.close()
    c = null
    emit({ ...summary, afterCloseRssMiB: rss(), closedDiskBytes: disk(root) })
  } finally {
    await c?.close()
    rmSync(root, { recursive: true, force: true })
  }
}
if (process.argv[2] === '--case') {
  assert(process.connected, 'Use --sizes, --workers and --soak-seconds.')
  const [, , , bundle, size, workers, seconds] = process.argv
  await exercise(bundle, Number(size), Number(workers), Number(seconds))
} else {
  const { values } = parseArgs({
    options: {
      sizes: { type: 'string', default: '10,25,50,100,150' },
      workers: { type: 'string', default: '4' },
      'soak-seconds': { type: 'string', default: '0' },
    },
  })
  const sizes = values.sizes.split(',').map(Number)
  const workers = Number(values.workers),
    seconds = Number(values['soak-seconds'])
  assert(
    sizes.every((n) => Number.isInteger(n) && n >= 2 && n <= 500),
    'Choose 2–500 identities per case.',
  )
  assert(Number.isInteger(workers) && workers >= 1 && workers <= 16)
  assert(Number.isInteger(seconds) && seconds >= 0 && seconds <= 31 * 86400)
  const home = mkdtempSync(join(tmpdir(), 'ro-k-'))
  try {
    const bundle = join(home, 'control.cjs')
    await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: 'ts',
        contents:
          "export { Coordinator } from './electron/runtime/coordinator'\nexport { BrowserManager } from './electron/runtime/browser'",
      },
      platform: 'node',
      target: 'node24',
      format: 'cjs',
      bundle: true,
      outfile: bundle,
    })
    for (const [index, size] of sizes.entries()) {
      const dir = mkdtempSync(join(home, 'case-'))
      const child = fork(
        new URL(import.meta.url),
        ['--case', bundle, String(size), String(workers), String(index === sizes.length - 1 ? seconds : 0)],
        { cwd: dir, env: { HOME: dir, TMPDIR: dir, PATH: process.env.PATH } },
      )
      const [code, signal] = await once(child, 'exit')
      assert.equal(
        code,
        0,
        'Reliability case failed for ' + size + ' employees' + (signal ? ' (' + signal + ')' : ''),
      )
    }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}
