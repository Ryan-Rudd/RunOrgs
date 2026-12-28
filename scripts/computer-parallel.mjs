// Opt-in, isolated native proof. The only assignment is typed into the CEO's
// chat. The script observes guest windows and never sends desktop input.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron } from '@playwright/test'
import { acceptanceCompany } from './computer-acceptance-company.mjs'
import { activeWindow, identifyDesktop, verifyStopped } from './computer-acceptance-observe.mjs'

const scheduled = process.argv[2] === '--approve-routine'
const stopOne = process.argv[2] === '--approve-stop'
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const checkout = process.env.RUNORGS_TEST_HERMES
const executablePath = process.env.RUNORGS_TEST_APP
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (
  !checkout ||
  !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint || '') ||
  !/^[\w./:-]+$/.test(model) ||
  /cloud|\/\//i.test(model) ||
  (!scheduled && !stopOne && process.argv[2] !== '--approve-calculators')
)
  throw Error(
    'Set RUNORGS_TEST_HERMES, a loopback RUNORGS_TEST_OLLAMA and --approve-calculators, --approve-stop or --approve-routine.',
  )

const workspace = acceptanceCompany()
const org = workspace.orgs[0]
const orgId = org.id
const reports = org.employees.slice(1)
org.objective = 'Support the owner with general business operations.'
Object.assign(org.settings, { workStyle: 'independent', workerLimit: 2 })
for (const employee of org.employees) {
  employee.profile.responsibilities = employee.role
  employee.profile.desktopPreset = 'micro'
  employee.permissions.browse = false
}
const assignment = scheduled
  ? 'Open Calculator on your computer and calculate 37 * 23. Report the result.'
  : 'Have James and Sofia work independently in parallel on their computers. ' +
    'Have James open Calculator to calculate 37 * 23. Have Sofia open Calculator to calculate 24 * 12. ' +
    'Each should leave Calculator open and report the answer.'
const expected = {
  james: { action: /Calculator verified\s*37\s*\*\s*23\s*=\s*851\b/i, result: /\b851\b/ },
  sofia: { action: /Calculator verified\s*24\s*\*\s*12\s*=\s*288\b/i, result: /\b288\b/ },
}
const out = resolve(
  'qa',
  (scheduled ? 'computer-routine-' : stopOne ? 'computer-stop-' : 'computer-parallel-') + orgId.slice(0, 8),
)
await mkdir(out, { recursive: true, mode: 0o700 })
console.log('Test evidence', out)
const root = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-team-')))
const env = { RUNORGS_DATA: root, RUNORGS_HOME: join(root, 'execution'), RUNORGS_HERMES_CHECKOUT: checkout }
for (const key of [
  'PATH',
  'HOME',
  'LANG',
  'LC_ALL',
  'USERPROFILE',
  'SystemRoot',
  'LOCALAPPDATA',
  'APPDATA',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'XDG_RUNTIME_DIR',
  'TMPDIR',
  'TEMP',
  'TMP',
])
  if (process.env[key]) env[key] = process.env[key]
const evidence = { orgId, model, assignment, passed: false, steps: [], computers: [] }
const homes = new Map()
const desktops = []
let app, page
const runtime = (method, data = {}) => page.evaluate(([m, p]) => window.desktop.runtime(m, p), [method, data])
const pc = (employeeId, op, fields = {}) => runtime('computer', { orgId, employeeId, op, ...fields })
const snapshot = () => runtime('snapshot', { cursor: 0, session: '' })
async function checkProfile() {
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), root)
  assert.equal(info.packaged, Boolean(executablePath))
  evidence.packaged = info.packaged
}
async function verifyTeam() {
  const deadline = Date.now() + 360000
  while (Date.now() < deadline) {
    const { jobs, events, reviews } = await snapshot()
    assert(jobs.length <= 3 && jobs.every((j) => j.orgId === orgId && j.runtime === 'hermes'))
    const phase = jobs.map((j) => [j.employeeId, j.status, j.desktop?.stage].join(' ')).join(' / ')
    if (phase && evidence.steps.at(-1)?.phase !== phase) {
      console.log(phase)
      evidence.steps.push({ phase, at: Date.now() })
    }
    evidence.assignments = jobs
      .filter((j) => j.source === 'employee')
      .map((j) => ({
        employeeId: j.employeeId,
        instructions: j.text.slice(0, 400),
        result: j.result?.slice(0, 300),
      }))
    evidence.interventions = reviews.length
    assert.equal(reviews.length, 0, 'Unexpected review')
    const failed = jobs.find(
      (j) =>
        j.needsReview ||
        ['failed', 'blocked'].includes(j.status) ||
        (j.status === 'cancelled' && j.id !== evidence.stop?.taskId),
    )
    if (failed)
      throw Error('Work did not finish for ' + failed.employeeId + ': ' + (failed.error || failed.status))
    const parent = jobs.find((j) => j.employeeId === 'ceo')
    if (parent?.status === 'completed') {
      assert.equal(parent.source, 'owner')
      assert.equal(parent.text, assignment)
      assert.equal(jobs.length, 3, 'Manager did not dispatch two employees')
      const branches = reports.map((e) => jobs.find((j) => j.employeeId === e.id))
      assert(branches.every((j) => j?.parentId === parent.id && j.source === 'employee' && !j.depends))
      assert.notEqual(branches[0].conversationId, branches[1].conversationId)
      const [james, sofia] = branches
      if (stopOne && !evidence.stop) {
        assert(!branches.some((j) => j.status === 'completed'), 'Both employees must be active before the stop')
        const initialized = branches.map((j) =>
          events.find(
            (e) => e.orgId === orgId && e.taskId === j.id && e.type === 'Runtime' && /initialized/i.test(e.detail),
          ),
        )
        if (branches.every((j) => j.status === 'running') && initialized.every(Boolean)) {
          evidence.stop = {
            taskId: james.id,
            unaffectedTaskId: sofia.id,
            initializedAt: initialized.map((e) => e.at),
            requestedAt: Date.now(),
          }
          await runtime('control', { orgId, taskId: james.id, action: 'stop' })
          console.log('Stop requested only for James while both Hermes employees were running')
        }
      }
      if (sofia.status === 'completed' && james.status === (stopOne ? 'cancelled' : 'completed')) {
        const db = new DatabaseSync(join(env.RUNORGS_HOME, 'control.sqlite'), { readOnly: true })
        try {
          const read = db.prepare(
            'SELECT started,ended FROM attempt WHERE task=? AND ended IS NOT NULL ORDER BY started',
          )
          const [a, b] = branches.map((j) => read.all(j.id))
          evidence.attempts = { james: a, sofia: b }
          evidence.overlapMs = Math.max(
            ...a.flatMap((x) => b.map((y) => Math.min(x.ended, y.ended) - Math.max(x.started, y.started))),
          )
          assert(evidence.overlapMs > 0, 'Employee attempt intervals did not overlap')
          if (stopOne) {
            assert.equal(evidence.stop.taskId, james.id)
            assert.equal(evidence.stop.unaffectedTaskId, sofia.id)
            assert(evidence.stop.initializedAt.every((at) => at <= evidence.stop.requestedAt))
            assert(
              b.some((row) => row.started <= evidence.stop.requestedAt && evidence.stop.requestedAt <= row.ended),
            )
            assert(a.at(-1).ended < b.at(-1).ended, 'The surviving task should finish after cancellation')
            assert(!james.result && !james.artifact)
          }
        } finally {
          db.close()
        }
        for (const job of stopOne ? [sofia] : branches) {
          const id = job.employeeId
          assert.equal(job.desktop?.stage, 'appControl')
          assert(!job.localOnly)
          const log = events.filter((e) => e.taskId === job.id && e.orgId === orgId)
          const verified = log.find((e) => e.type === 'Computer' && expected[id].action.test(e.detail))
          assert(verified, 'Missing computer verification for ' + id)
          assert(log.some((e) => e.seq > verified.seq && e.type === 'Runtime' && /initialized/i.test(e.detail)))
          assert.match(job.result || job.summary || '', expected[id].result)
          const current = (await pc(id, 'status')).status
          assert(current.running && !current.private && current.container === homes.get(id))
          const desktop = await identifyDesktop(current.container)
          assert.equal(desktop.volume, current.container)
          assert(desktops.every((d) => d.id !== desktop.id && d.volume !== desktop.volume))
          desktops.push(desktop)
          assert.match(await activeWindow(desktop), /\bgalculator\b/i)
          evidence.computers.push({
            employeeId: id,
            taskId: job.id,
            verified: verified.detail,
            title: 'Galculator',
          })
        }
        return
      }
    }
    await sleep(400)
  }
  throw Error('Timed out waiting for the team')
}
// Use the real procedure compiler, test and approval path with a synthetic
// company. No database writes or prebuilt tasks. Only one run is authorized.
async function prepareRoutine() {
  const { build } = await import('esbuild')
  const mod = join(root, 'fixture.mjs')
  await build({
    stdin: {
      contents: `
    export {approve,record,saveSkill,scheduleInput} from './src/business/automation/registry'
    export {workflow,newRun,perform} from './src/business/automation/procedure'
  `,
      resolveDir: process.cwd(),
    },
    outfile: mod,
    format: 'esm',
    platform: 'node',
    bundle: true,
  })
  const { approve, record, saveSkill, scheduleInput, workflow, newRun, perform } = await import(mod)
  const skill = saveSkill(org, {
    ...workflow(assignment, 'james'),
    trigger: 'Recurring',
    useDesktop: true,
    mode: 'Supervised',
    zone: 'UTC',
    due: Date.now() + 25000,
    maxRuns: 1,
    runMinutes: 5,
  })
  record(org, await perform(skill, newRun(skill, 'Test', skill.body.sample), undefined, org))
  approve(org, skill)
  return scheduleInput(org, skill)
}
async function verifyRoutine(input) {
  const schedule = await runtime('schedule', input)
  console.log('One desktop routine scheduled')
  const deadline = Date.now() + 240000
  while (Date.now() < deadline) {
    const { jobs, reviews, events } = await snapshot()
    assert.equal(reviews.length, 0)
    assert(jobs.length <= 1)
    const [job] = jobs
    if (job) {
      assert.equal(job.scheduleId, schedule.id)
      assert.equal(job.employeeId, 'james')
      assert.equal(job.runtime, 'hermes')
      assert.equal(job.source, 'schedule')
      if (job.status === 'completed') {
        assert.match(job.result || job.summary || '', expected.james.result)
        assert(
          events.some((e) => e.taskId === job.id && e.type === 'Computer' && expected.james.action.test(e.detail)),
        )
        const [s] = await runtime('schedules', { orgId })
        assert(!s.enabled && s.routine.runs === 1)
        const desktop = await identifyDesktop(homes.get('james'))
        desktops.push(desktop)
        assert.match(await activeWindow(desktop), /galculator/i)
        evidence.interventions = 0
        evidence.runs = s.routine.runs
        evidence.task = job.id
        console.log('PASS · scheduled desktop ran in Hermes and stopped at its one-run cap.')
        return
      }
      assert(['running', 'queued'].includes(job.status), job.error || job.status)
    }
    await sleep(450)
  }
  throw Error('Routine timed out')
}
async function run() {
  app = await _electron.launch({
    ...(executablePath
      ? { executablePath, args: ['--user-data-dir=' + root, '--use-mock-keychain'] }
      : { args: ['.'] }),
    env,
    timeout: 60000,
  })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(20000)
  await page.route(/^https?:\/\//, (r) => r.abort())
  await page.getByRole('button', { name: 'Get started', exact: true }).waitFor()
  await checkProfile()
  const probe = await runtime('discover')
  assert(probe.ready, 'Hermes unavailable')
  evidence.hermes = { version: probe.version, revision: probe.revision }
  assert.equal((await runtime('configure', { provider: 'Ollama', model, endpoint })).ready, true)
  const input = scheduled && (await prepareRoutine())
  await page.evaluate((data) => window.desktop.save(data), workspace)
  await page.reload()
  const message = page.getByRole('textbox', { name: 'Message', exact: true })
  await message.waitFor()
  for (const { id } of org.employees) {
    const initial = (await pc(id, 'status')).status
    assert.equal(initial.state, 'Unprovisioned')
    assert.match(initial.container, /^runorgs-[0-9a-f]{32}$/)
    homes.set(id, initial.container)
  }
  if (scheduled) return verifyRoutine(input)
  await message.fill(assignment)
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  await verifyTeam()
  if (stopOne) {
    console.log(
      'PASS · James stopped and Sofia verified the calculation on her own computer. Overlap (ms)',
      evidence.overlapMs,
    )
    return
  }
  await page
    .getByText(/James Foster · 37 \* 23 = 851/)
    .first()
    .waitFor()
  await page
    .getByText(/Sofia Bennett · 24 \* 12 = 288/)
    .first()
    .waitFor()
  await page.screenshot({ path: join(out, 'parallel.png'), animations: 'disabled', scale: 'css' })
  console.log('PASS · Parallel Hermes assignments on distinct computers. Overlap (ms)', evidence.overlapMs)
}
async function cleanup() {
  if (!homes.size) return
  await checkProfile()
  assert.equal((await page.evaluate(() => window.desktop.load())).orgs[0].id, orgId)
  const active = (j) => j.orgId === orgId && ['queued', 'waiting', 'running', 'blocked'].includes(j.status)
  for (const j of (await snapshot()).jobs.filter(active))
    await runtime('control', { orgId, taskId: j.id, action: 'stop' }).catch(() => {})
  const until = Date.now() + 20000
  while ((await snapshot()).jobs.some(active)) {
    if (Date.now() > until) throw Error('Disposable work still busy')
    await sleep(400)
  }
  for (const { id, name } of org.employees) {
    if (!homes.has(id)) continue
    const state = (await pc(id, 'status')).status
    assert.equal(state.employeeId, id)
    assert.equal(state.container, homes.get(id))
    if (['Terminated', 'Unprovisioned'].includes(state.state)) continue
    await pc(id, 'forceStop')
    assert.equal((await pc(id, 'terminate', { confirm: name })).status.state, 'Terminated')
  }
  await verifyStopped(desktops)
  evidence.cleaned = true
}
try {
  await run()
} catch (error) {
  evidence.failure = error.message.replaceAll(root, '[fixture]').replaceAll(checkout, '[checkout]').slice(0, 350)
  console.error(evidence.failure)
  process.exitCode = 1
} finally {
  await cleanup().catch(() => {
    console.error('Cleanup failed. Retained isolated test profile for recovery.', root)
    process.exitCode = 1
  })
  await app?.close()
  evidence.passed = process.exitCode !== 1
  await writeFile(join(out, 'evidence.json'), JSON.stringify(evidence, null, 2), { mode: 0o600 })
  if (!homes.size || evidence.cleaned)
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 })
}
