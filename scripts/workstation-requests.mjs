// Acceptance 2, 3, 6 and 9. The worker response and the owner's decision are fixtures.
// The coordinator, SQLite reviews, scheduler, guest and application are real.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { identifyDesktop, activeWindow, guestScreen, verifyStopped } from './computer-acceptance-observe.mjs'

const mode = process.argv[2] ?? ''
assert(process.argv.length <= 3 && ['', '--legacy', '--development', '--headless', '--handoff'].includes(mode))
const legacy = mode === '--legacy',
  headless = mode === '--headless',
  development = mode === '--development',
  handoff = mode === '--handoff'
const environment = legacy ? 'debian12' : headless ? 'alpine' : 'runorgs'
const base = resolve('qa/workstations')
await mkdir(base, { recursive: true })
const root = await mkdtemp(join(base, 'software-'))
console.log('Private evidence', root)
const outfile = join(root, 'runtime.cjs')
await build({
  stdin: {
    contents: [
      "export {Coordinator} from './electron/runtime/coordinator'",
      "export {Computers} from './electron/runtime/computers'",
      "export {applyWorkstation} from './src/workstations/planSettings'",
    ].join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  bundle: true,
  outfile,
})
const { Coordinator, Computers, applyWorkstation } = createRequire(import.meta.url)(outfile)
const orgId = randomUUID(),
  employeeId = randomUUID()
const profile = applyWorkstation(
  {
    desktopMode: 'automatic',
    responsibilities: development
      ? 'Build and compile TypeScript websites with Git, Node.js and npm.'
      : headless
        ? 'Process structured CSV data in lightweight batches without a desktop.'
        : 'Prepare office records.',
  },
  development || headless
    ? { profile: 'automatic', cpu: 1, maxCpu: 2, memory: 1536, maxMemory: 2048, burst: development }
    : { profile: 'custom', environment, apps: ['editor'], bundles: [], cpu: 1, memory: 1536 },
)
const employee = {
  id: employeeId,
  name: 'Erin',
  role: development ? 'Software engineer' : headless ? 'Automation operator' : 'Office assistant',
  status: 'Idle',
  schedule: 'Always available',
  profile,
  permissions: { computer: true, files: true, browse: false },
}
const org = {
  id: orgId,
  name: 'Installation QA',
  autonomy: 'Delegated',
  policies: [],
  employees: [employee],
  settings: { execution: 'hermes', employeeDesktop: true, approveFiles: !handoff, intelligenceEnabled: false },
}
const calls = []
let proposal
let finishStale
const edits = ['qa' + randomUUID().slice(0, 7), 'qa' + randomUUID().slice(0, 7)]
async function fixture(input) {
  assert.equal(input.orgId, orgId)
  assert.equal(input.employeeId, employeeId)
  if (handoff) {
    calls.push('sheet-turn')
    if (calls.length === 1)
      return {
        sessionId: '',
        text: JSON.stringify({
          action: 'spreadsheet',
          name: 'Inventory.ods',
          rows: [
            ['Reference', 'Units'],
            ['Samples', 12],
          ],
        }),
      }
    assert(input.prompt.includes(edits[calls.length - 2]), 'New saved owner edit missing from model context.')
    if (calls.length === 2)
      return new Promise((resolve, reject) => {
        finishStale = () => resolve({ sessionId: '', text: 'Stale model reply.' })
        input.signal.addEventListener('abort', () => reject(Error('Interrupted test.')), { once: true })
      })
    return { sessionId: '', text: 'The corrected inventory reference is ' + edits[1] + '.' }
  }
  assert(input.instructions.includes('"action":"application"'))
  calls.push(proposal.app)
  return { text: JSON.stringify(proposal), sessionId: '' }
}
const desktop = new Computers(() => coordinator)
const coordinator = new Coordinator(
  root,
  { close: async () => {}, read: () => assert.fail('No browser read authorized') },
  fixture,
  () => ({ provider: 'Fixture', model: 'isolated', checkout: '', ready: true }),
  desktop,
)
const command = (op, fields = {}) => desktop.request({ orgId, employeeId, op, ...fields })
const status = async () => (await command('status')).status
const apps = async () => (await command('apps')).apps
const read = async (path) => Buffer.from((await command('read', { path })).content, 'base64').toString()
const proof = { environment, model: 'fixture', calls, operations: [] }
const limits = (desktop) => ({ cpu: desktop.vCPU, memory: desktop.memoryMiB })
const loop = setInterval(() => coordinator.tick(), 250)
const t = Date.now()
async function waitFor(title, get) {
  const due = Date.now() + 120000
  while (Date.now() < due) {
    const value = await get()
    if (value) return value
    await sleep(250)
  }
  throw Error(title + ' timed out. Last state: ' + (await status()).state)
}
const appById = async (id) => (await apps()).find((a) => a.id === id)
async function execute(action) {
  proposal = action
  const taskId = coordinator.enqueue({
    orgId,
    employeeId,
    id: randomUUID(),
    conversationId: randomUUID(),
    text: action.reason,
    title: action.reason,
    desktop: true,
  })
  const job = () => coordinator.ledger.job(taskId, orgId)
  await waitFor('Application request', () => {
    const j = job()
    assert(!j.error, j.error)
    return j.status === 'waiting'
  })
  const review = coordinator.ledger
    .snapshot(0, '', [orgId], coordinator.partial)
    .reviews.find((r) => r.taskId === taskId)
  assert.equal(review.status, 'Pending')
  const { request, choices } = JSON.parse(review.data.body)
  assert.deepEqual(request, action)
  assert.equal(choices[0].id, action.app)
  const install = !development && !headless
  assert.equal(choices[0].change, install ? 'Install' : 'Use')
  assert.equal((await appById(action.app)).installed, !install)
  const approve = (app) =>
    coordinator.decision({
      orgId,
      id: review.id,
      version: review.data.version,
      action: 'approve',
      software: { app, remember: false },
    })
  await assert.rejects(approve('terminal'), /reviewed/)
  if (install) {
    const { lease } = await command('take')
    await assert.rejects(approve(action.app), /paused/)
    if (action.app === 'text-diff') {
      for (const [name, day] of [
        ['Original', 'Monday'],
        ['Revision', 'Tuesday'],
      ]) {
        const text = 'Shipping policy\nDispatch day: ' + day + '\nCutoff: noon\n'
        await command('write', {
          path: 'Documents/' + name + '.txt',
          content: Buffer.from(text).toString('base64'),
        })
      }
    }
    await command('return', { lease })
  }
  if (development) proof.before = limits(await identifyDesktop((await status()).container))
  await approve(action.app)
  await waitFor('Software operation', () => {
    const j = job()
    assert(!j.error, j.error)
    return j.status === 'completed'
  })
  assert.equal(job().desktop.stage, 'application')
  assert.equal(job().attempt, 1)
  await assert.rejects(approve(action.app), /decided/)
  const installed = await appById(action.app)
  assert.equal(installed.installed, true)
  assert(!installed.updateAvailable)
  if (!legacy) assert.equal(installed.ready, true)
  const snapshot = coordinator.ledger.snapshot(0, '', [orgId], coordinator.partial)
  const progress = snapshot.events.filter((e) => e.taskId === taskId && e.type === 'Software').map((e) => e.detail)
  assert.equal(
    progress.some((s) => s.startsWith('Installing ')),
    install,
  )
  assert.equal(
    progress.some((s) => s.startsWith('Verifying ')),
    install,
  )
  proof.operations.push({
    app: action.app,
    version: installed.version,
    size: installed.size,
    progress,
    result: job().summary,
  })
  console.log('PASS', action.app, job().summary)
}

async function installProof() {
  await execute({
    action: 'application',
    app: 'text-diff',
    capability: 'text-compare',
    reason: 'Open Text Diff for comparing two local text files.',
    work: { op: 'launch' },
  })
  const initial = await status()
  const first = await identifyDesktop(initial.container)
  proof.image = initial.actual?.image
  proof.digest = initial.actual?.digest
  assert.equal(proof.image, legacy ? 'runorgs-computer:1' : 'runorgs-computer:runorgs-v2')
  await waitFor('Text Diff window', async () => (await activeWindow(first).catch(() => '')) === 'Text Diff')
  const { lease } = await command('take')
  for (const key of ['Return', 'Down', 'Return', 's']) {
    await command('input', { lease, kind: 'key', key })
    await sleep(180)
  }
  const diff = (await command('list', { path: 'Documents' })).files.find((file) => file.path.endsWith('.diff'))
  assert(diff, 'The owner could not export the comparison')
  const patch = await read(diff.path)
  assert.match(patch, /-Dispatch day: Monday\n\+Dispatch day: Tuesday/)
  await writeFile(join(root, 'text-diff.png'), await guestScreen(first))
  await command('input', { lease, kind: 'key', key: 'Escape' })
  await command('return', { lease })
  const input = 'Documents/Orders.csv',
    output = 'Documents/Grouped.csv'
  const csv = 'Branch,Units\nNorth,11\nWest,9\nNorth,3\n'
  await command('write', { path: input, content: Buffer.from(csv).toString('base64') })
  if (!legacy) {
    await execute({
      action: 'application',
      app: 'structured-data',
      capability: 'csv-transform',
      reason: 'Group Documents/Orders.csv by Branch and sum Units into Documents/Grouped.csv.',
      work: { op: 'transformCsv', input, output, group: 'Branch', column: 'Units' },
    })
    const result = await read(output)
    assert.match(result, /North,14(?:\.0+)?\s*$/m)
    assert.match(result, /West,9(?:\.0+)?\s*$/m)
    proof.grouped = result.trim().split(/\r?\n/)
  }
  assert.equal(calls.length, proof.operations.length)
  await command('stop')
  await verifyStopped([first])
  await command('wake')
  const after = await waitFor('Recreation', async () => {
    const s = await status()
    assert(!s.error, s.error)
    return s.running && s
  })
  const second = await identifyDesktop(after.container)
  assert.notEqual(second.id, first.id)
  assert.equal(second.volume, first.volume)
  assert.equal(await read(input), csv)
  assert.equal(await read(diff.path), patch)
  const control = await command('take')
  for (const { app, version } of proof.operations) {
    const found = await appById(app)
    assert.equal(found.installed, true)
    assert.equal(found.version, version)
    await command('removeApp', { app, lease: control.lease })
    assert.equal((await appById(app)).installed, false)
  }
  await assert.rejects(command('app', { app: 'text-diff', lease: control.lease }))
  await command('return', { lease: control.lease })
  assert.equal(await read(diff.path), patch)
  assert.equal(await read(input), csv)
  if (!legacy) assert.equal((await read(output)).trim().split(/\r?\n/).join('\n'), proof.grouped.join('\n'))
  proof.workspaceSurvived = true
  proof.recreated = true
  proof.removed = true
}

async function waitUntilRunning() {
  await command('wake')
  return waitFor('Startup', async () => {
    const s = await status()
    assert(!s.error, s.error)
    return s.running && s
  })
}

async function workloadProof() {
  const input = 'Documents/Ledger.csv',
    output = 'Documents/Summary.csv'
  const source = `const slots: string[] = ['9:00 AM', '11:30 AM', '2:00 PM', '3:30 PM'];
const selection = document.getElementById("selection")!;
for (const time of slots) {
  const slot = document.createElement("button");
  slot.textContent = time;
  slot.onclick = () => {
    for (const button of Array.from(document.querySelectorAll("button"))) button.setAttribute("aria-pressed", String(button === slot));
    selection.textContent = "Selected " + time + " · Local preview only";
    document.title = "Neighborhood repair booking · " + time;
  };
  document.getElementById("slots")!.append(slot);
}
document.querySelector("button")!.click();`
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'self' file:">
<title>Local preview</title>
<style>
body{background:#f7f4ed;color:#182f29;max-width:700px;margin:8vh auto;padding:20px;font:16px sans-serif}
header{display:flex;justify-content:space-between;padding-bottom:22px;border-bottom:1px solid #c1ccc2}
h1{font:54px/1.12 Georgia,serif;letter-spacing:-1.5px;margin:50px 0 10px}
p{color:#475951}#slots{display:flex;flex-wrap:wrap;gap:10px;margin:34px 0 22px}
button{font:bold 17px sans-serif;background:#fff;border:1px solid #95a59d;color:inherit;padding:18px 25px;border-radius:9px;cursor:pointer}
[aria-pressed=true]{background:#174f42;color:white}
</style><header><b>Willow Repair Co.</b><span>Bike tune-up · 45 min</span></header>
<h1>Choose a drop-off time</h1><p>Thursday, April 8 · All times local</p>
<div id="slots"></div><p id="selection"></p><script src="index.js"></script></html>`
  const project = 'Projects/booking'
  if (headless) {
    await waitUntilRunning()
    await command('write', {
      path: input,
      content: Buffer.from('Area,Value\nA,1.2\nB,10\nA,2.4\n').toString('base64'),
    })
  }
  const samples = []
  const sampler = setInterval(async () => {
    const s = await status()
    if (s.running && s.resources)
      samples.push({
        workload: s.resources.workload,
        allocation: s.resources.allocated,
        active: s.resources.company.workloads,
      })
  }, 125)
  try {
    await execute(
      headless
        ? {
            action: 'application',
            app: 'structured-data',
            capability: 'csv-transform',
            reason: 'Process Documents/Ledger.csv, saving the sum of Value by Area to Documents/Summary.csv.',
            work: { op: 'transformCsv', input, output, group: 'Area', column: 'Value' },
          }
        : {
            action: 'application',
            app: 'typescript',
            capability: 'typescript-build',
            reason: 'Build a local TypeScript website project named booking.',
            work: { op: 'buildTypeScript', project: 'booking', source, html },
          },
    )
  } finally {
    clearInterval(sampler)
  }
  const initial = await status()
  const first = await identifyDesktop(initial.container)
  proof.image = initial.actual.image
  proof.digest = initial.actual.digest
  proof.profile = initial.plan.resolved.profile
  proof.resources = samples.filter((s, i) => i === 0 || JSON.stringify(s) !== JSON.stringify(samples[i - 1]))
  proof.detected = initial.plan.resolved.environment
  proof.reason = initial.plan.explanation
  assert.equal(initial.plan.desired.profile, 'automatic')
  const inspect = async () => {
    if (headless) {
      assert.equal(proof.detected, 'alpine')
      assert.equal(initial.plan.resolved.desktop, 'none')
      assert.equal(await read(output), 'Area,Value\nA,3.6\nB,10\n')
      await assert.rejects(command('frame'), /without a display/)
    } else {
      assert.equal(await read(project + '/index.ts'), source)
      assert.match(await read(project + '/dist/index.js'), /Neighborhood repair booking/)
      assert.equal(await read(project + '/dist/index.html'), html)
      assert.equal(JSON.parse(await read(project + '/package.json')).private, true)
      const tools = (await apps()).filter((a) => ['git', 'node', 'npm', 'typescript'].includes(a.id))
      assert.equal(tools.length, 4)
      assert(tools.every((a) => a.ready))
      proof.tools = Object.fromEntries(tools.map((a) => [a.id, a.version]))
    }
  }
  await inspect()
  if (headless) {
    const list = execFileSync('docker', ['top', first.id, '-o', 'pid,comm'], { encoding: 'utf8' })
    assert(!/Xvfb|xfce|openbox|firefox/i.test(list))
    proof.noDisplayProcesses = true
  } else {
    proof.build = limits(first)
    assert.deepEqual(proof.build, initial.resources.allocated)
    assert(proof.resources.some((s) => s.workload === 'build' && s.active === 1))
    assert(
      proof.build.cpu > proof.before.cpu || proof.build.memory > proof.before.memory,
      'No capacity for a build burst.',
    )
    // Check only the exact static fixture compiled above, never arbitrary
    // generated code or an owner project. This step uses the owner endpoint.
    await command('open', { path: project + '/dist/index.html' })
    await waitFor('Firefox', async () => /9:00 AM.*Firefox/i.test(await activeWindow(first).catch(() => '')))
    await sleep(500)
    await writeFile(join(root, 'project.png'), await guestScreen(first))
    const { lease } = await command('take')
    await command('input', { lease, kind: 'key', key: 'ctrl+q' })
    await command('return', { lease })
    await sleep(1500)
  }
  await command('stop')
  await verifyStopped([first])
  assert.equal((await status()).running, false)
  const second = await identifyDesktop((await waitUntilRunning()).container)
  proof.afterRestart = limits(second)
  assert.notEqual(first.id, second.id)
  assert.equal(first.volume, second.volume)
  await inspect()
  proof.workspaceSurvived = true
  proof.recreated = true
}

async function controlProof() {
  const taskId = coordinator.enqueue({
    orgId,
    employeeId,
    id: randomUUID(),
    conversationId: randomUUID(),
    desktop: true,
    title: 'Inventory',
    text: 'Create Inventory.ods with Reference and Units, then report the saved change.',
  })
  const job = () => coordinator.ledger.job(taskId, orgId)
  await waitFor('Spreadsheet', () => {
    assert(!job().error, job().error)
    return job().desktop?.stage === 'review'
  })
  const first = await identifyDesktop((await status()).container)
  await waitFor('Calc', async () => /Calc/i.test(await activeWindow(first).catch(() => '')))
  for (const [index, text] of edits.entries()) {
    const { lease } = await command('take')
    assert.equal((await status()).state, 'Owner controlling')
    await assert.rejects(command('take'))
    await assert.rejects(command('input', { lease: randomUUID(), kind: 'key', key: 'Delete' }))
    const press = (key) => command('input', { lease, kind: 'key', key })
    await press('ctrl+Home')
    await press('Down')
    await press('Down')
    await command('input', { lease, kind: 'text', text })
    await press('Return')
    await press('ctrl+s')
    await sleep(850)
    await writeFile(join(root, 'owner-' + index + '.png'), await guestScreen(first))
    await command('return', { lease })
    await assert.rejects(press('Delete'))
    if (index === 0) await waitFor('Pending model plan', () => finishStale)
    else finishStale()
  }
  await waitFor('Fresh spreadsheet review', () => {
    assert(!job().error, job().error)
    return job().status === 'completed'
  })
  assert.equal(calls.length, 3)
  assert(job().result.includes(edits[1]))
  assert(!job().result.includes('Stale model reply'))
  assert.equal(
    (await command('list', { path: 'Documents' })).files.filter((file) => file.path.endsWith('.ods')).length,
    1,
  )
  const events = coordinator.ledger
    .snapshot(0, '', [orgId], coordinator.partial)
    .events.filter((a) => a.taskId === taskId)
  assert.equal(events.filter((e) => e.detail.includes('Reread the saved spreadsheet')).length, 2)
  assert(events.some((e) => e.detail.includes('Discarded the pending plan')))
  proof.edits = edits
  proof.result = job().result
  proof.control = events.map((e) => e.detail)
}

try {
  coordinator.sync([org])
  desktop.sync([org])
  assert.equal((await status()).running, false)
  if (handoff) await controlProof()
  else if (development || headless) await workloadProof()
  else await installProof()
  proof.elapsedMs = Date.now() - t
  await writeFile(join(root, 'results.json'), JSON.stringify(proof, null, 2))
  console.log('PASS', JSON.stringify(proof))
} finally {
  clearInterval(loop)
  try {
    // Dispose only the fresh synthetic employee and its test volume.
    await command('forceStop')
    await command('terminate', { confirm: employee.name })
  } finally {
    await desktop.close()
    await coordinator.close()
  }
}
