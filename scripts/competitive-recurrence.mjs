// G. Real daemon, local Hermes and a private Linux desktop. No operator data or external accounts.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import JSZip from 'jszip'
import { build } from 'esbuild'

const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = 'qwen3:4b-instruct'
assert(
  checkout && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint),
  'Set a trusted RUNORGS_TEST_HERMES and loopback RUNORGS_TEST_OLLAMA.',
)
const revision = execFileSync('git', ['-C', resolve(checkout), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
assert.equal(revision, '9259d1e5dacbaae8f6692d9e910c190e64f234a9')
const home = await mkdtemp(join(tmpdir(), 'ro-g-'))
const root = join(home, 'test')
const env = {
  PATH: process.env.PATH,
  HOME: home,
  TMPDIR: home,
  RUNORGS_HOME: root,
  RUNORGS_HERMES_CHECKOUT: resolve(checkout),
}
const orgId = randomUUID()
const employeeId = 'receiving'
const ids = { orgId, employeeId }
const name = 'Riley Grant'
const orders = [
  { ref: 'WREN-418', cartons: 18 },
  { ref: 'TERN-902', cartons: 32 },
]
function company(order, mode = 'always') {
  return [
    {
      id: orgId,
      name: 'Fictional Receiving',
      timezone: 'UTC',
      autonomy: 'Supervised',
      policies: [],
      settings: { execution: 'hermes', employeeDesktop: true, workerLimit: 1, approveFiles: true },
      employees: [
        {
          id: employeeId,
          name,
          role: 'Receiving clerk',
          status: 'Idle',
          schedule: 'Always available',
          permissions: { computer: true, files: true, delegate: false, browse: false, communication: false },
          profile: {
            runtime: 'hermes',
            desktopMode: mode,
            desktopPreset: 'micro',
            responsibilities:
              'Prepare internal receiving notes. Current pending order is ' +
              order.ref +
              ' for ' +
              order.cartons +
              ' cartons. Use the exact filename ' +
              order.ref +
              '.odt. Return a single desktopDocument action for Writer.',
          },
        },
      ],
    },
  ]
}
let request, child, exit
const computer = (op, data = {}) => request('computer', { ...ids, op, ...data })
const responseTimes = []
async function snapshot() {
  const start = performance.now()
  const result = await request('snapshot', { cursor: 0, session: '' })
  responseTimes.push(performance.now() - start)
  return result
}
async function poll(label, test, timeout = 90000) {
  const start = performance.now()
  do {
    assert.equal(child.exitCode, null, 'Daemon exited during ' + label)
    const result = await test()
    if (result) return result
    await wait(300)
  } while (performance.now() - start < timeout)
  throw Error('Timed out during ' + label)
}
async function start() {
  child = spawn(process.execPath, [join(home, 'runorgsd.cjs')], {
    cwd: home,
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  exit = once(child, 'close')
  await poll('startup', () => request('health').catch(() => false), 15000)
}
async function stop() {
  child.kill('SIGTERM')
  const [code] = await exit
  assert.equal(code, 0, 'Daemon failed to shut down gracefully.')
}
const output = []
async function report(index, schedule) {
  const order = orders[index]
  const filename = order.ref + '.odt'
  const review = await poll(
    'review',
    async () => {
      const state = await snapshot()
      const job = state.jobs.find((j) => j.scheduleId === schedule.id && !output.some((r) => r.task === j.id))
      if (!job) return
      assert(
        ['running', 'waiting', 'queued'].includes(job.status),
        job.error || job.result || job.summary || job.status,
      )
      if (job.status !== 'waiting') return
      assert.equal(job.runtime, 'hermes')
      assert.equal(job.source, 'schedule')
      assert.equal(job.employeeId, employeeId)
      assert.equal(job.attempt, 1)
      assert(job.started >= schedule.due + index * schedule.interval)
      assert(job.usage > 0, 'Missing model usage')
      const item = state.reviews.find((r) => r.taskId === job.id && r.status === 'Pending')
      assert.equal(item?.data.kind, 'desktopDocument')
      assert.equal(item.title, 'Create ' + filename + ' in Writer')
      assert(
        item.data.body.includes(order.ref) && item.data.body.includes(order.cartons + ' cartons'),
        item.data.body,
      )
      return item
    },
    150000,
  )
  // Automatic test-owner decision, limited to the validated internal Writer proposal.
  const decision = { orgId, id: review.id, version: review.data.version, action: 'approve' }
  await request('decision', decision)
  await assert.rejects(request('decision', decision), /already decided|changed/)
  const job = await poll('Writer save', async () => {
    const job = (await snapshot()).jobs.find((j) => j.id === review.taskId)
    if (job.status === 'failed') throw Error(job.error)
    return job.status === 'completed' && job
  })
  assert.equal(job.desktop.stage, 'document')
  assert.equal(job.desktop.id, 'Documents/' + filename)
  const { status, content } = await computer('read', { path: job.desktop.id })
  assert(status.running)
  assert.equal(status.hardware.cpu, 1)
  assert.equal(status.hardware.memory, 1024)
  const zip = await JSZip.loadAsync(Buffer.from(content, 'base64'))
  const xml = await zip.file('content.xml').async('string')
  assert(xml.includes(order.ref) && xml.includes(order.cartons + ' cartons'))
  const { files } = await computer('list', { path: 'Documents' })
  assert.deepEqual(
    files
      .map((f) => f.path)
      .filter((p) => p.endsWith('.odt'))
      .sort(),
    orders
      .slice(0, index + 1)
      .map((o) => 'Documents/' + o.ref + '.odt')
      .sort(),
  )
  const result = {
    task: job.id,
    delayMs: job.started - schedule.due - index * schedule.interval,
    tokens: job.usage,
    report: filename,
    duplicateDecisionRejected: true,
  }
  console.log(JSON.stringify(result))
  output.push(result)
}
let registered = false
try {
  await build({
    entryPoints: ['electron/runtime/runorgsd.ts', 'electron/runtime/transport.ts'],
    platform: 'node',
    target: 'node24',
    bundle: true,
    format: 'cjs',
    external: ['electron'],
    outdir: home,
    outExtension: { '.js': '.cjs' },
  })
  const { call } = createRequire(import.meta.url)(join(home, 'transport.cjs'))
  request = (method, data = {}) => call(root, method, data, true)
  await start()
  const verified = await request('configure', { provider: 'Ollama', model, endpoint })
  assert(verified.ready && verified.localDigest, 'The runtime must verify installed local model weights.')
  await request('limits', { maxWorkers: 1, dailyLimit: 2 })
  await request('sync', company(orders[0], 'automatic'))
  registered = true
  // Always request a desktop for assignments, but power down the hardware when idle.
  await computer('configure', {
    hardware: { mode: 'automatic', cpu: 1, memory: 1024, storage: 10, idleMinutes: 1, priority: 5 },
  })
  await request('sync', company(orders[0]))
  assert.equal((await computer('status')).status.running, false)
  const schedule = await request('schedule', {
    ...ids,
    due: Date.now() + 1500,
    interval: 60000,
    missed: 'once',
    text: 'Prepare a brief internal receiving note in LibreOffice Writer. Use the current pending order from your responsibilities. Include the exact order reference and quantity in digits followed by cartons. Use the exact ODT filename given there. Return only a desktopDocument JSON action with name and body. No sending.',
  })
  const initial = (await snapshot()).session
  await report(0, schedule)
  await request('sync', company(orders[1]))
  await stop()
  await start()
  // No resync, reconnect, explicit wake, enqueue or schedule recreation after restart.
  assert.notEqual((await snapshot()).session, initial)
  const [restored] = await request('schedules', { orgId })
  assert.equal(restored.id, schedule.id)
  assert.equal(restored.due, schedule.due + schedule.interval)
  assert.equal((await computer('status')).status.running, false)
  await report(1, schedule)
  await request('unschedule', { orgId, id: schedule.id })
  assert.equal((await request('schedules', { orgId })).length, 0)
  const idleStart = performance.now()
  const stopped = await poll('automatic computer shutdown', async () => {
    const { status } = await computer('status')
    if (status.error) throw Error(status.error)
    return !status.running && status.state === 'Stopped' && status.snapshots.some((p) => p.auto) && status
  })
  const health = await request('health')
  assert.deepEqual([health.calls, health.workers, health.queued], [2, 0, 0])
  const state = await snapshot()
  assert.equal(state.jobs.length, 2)
  assert.equal(state.reviews.filter((r) => r.status === 'Approved').length, 2)
  console.log(
    JSON.stringify({
      case: 'G',
      revision,
      model,
      modelDigest: verified.localDigest,
      occurrences: output.length,
      tokens: health.tokens,
      workers: health.workers,
      snapshotRequests: responseTimes.length,
      maxSnapshotMs: Math.round(Math.max(...responseTimes) * 100) / 100,
      computerSeconds: stopped.usage.seconds,
      idleStopMs: Math.round(performance.now() - idleStart),
    }),
  )
} finally {
  try {
    if (registered) {
      if (child.exitCode !== null) await start()
      await computer('forceStop')
      // Stopping the display can finish before its automatic snapshot. The
      // broker refuses termination until that storage operation is complete.
      await poll('test volume removal', async () => {
        try {
          return await computer('terminate', { confirm: name })
        } catch (error) {
          if (!/Stop the computer and confirm/.test(error.message)) throw error
        }
      })
    }
  } finally {
    if (child && child.exitCode === null) await stop()
    await rm(home, { recursive: true, force: true })
  }
}
