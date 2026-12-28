// Disposable employee, network-disabled Linux desktop, no model or external services.
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const dir = await mkdtemp(join(tmpdir(), 'ro-teach-'))
const outfile = join(dir, 'proof.mjs')
const bundle = `
 export { Coordinator } from './electron/runtime/coordinator'
 export { Computers } from './electron/runtime/computers'
 export { newOrg } from './src/model'
 export * from './src/business/automation/teaching'
 export * from './src/business/automation/procedure'
 export * from './src/business/automation/registry'
 export {automationSchema} from './src/business/automation/schema'
`
let manager, controller, org
const employee = {
  id: 'operator',
  name: 'QA Operator',
  role: 'Buyer',
  profile: { desktopPreset: 'micro' },
  status: 'Idle',
}
const request = (command) => manager.request({ orgId: org.id, employeeId: employee.id, ...command })
try {
  await build({
    stdin: { contents: bundle, resolveDir: process.cwd(), loader: 'ts' },
    platform: 'node',
    format: 'esm',
    outfile,
    bundle: true,
  })
  const api = await import(pathToFileURL(outfile))
  org = api.newOrg('Training QA')
  org.employees = [employee]
  org.settings = { employeeDesktop: true, execution: 'hermes' }
  const open = async () => {
    const unavailable = async () => {
      throw Error('No external operation is authorized.')
    }
    controller = new api.Coordinator(
      dir,
      { close: async () => {}, request: unavailable, read: unavailable },
      unavailable,
      () => ({ ready: false, provider: '', model: '', checkout: '' }),
    )
    manager = new api.Computers(() => controller)
    controller.sync([org])
    manager.sync([org])
    await request({ op: 'wake' })
    for (let i = 0; i < 100; i++) {
      const { status } = await request({ op: 'status' })
      if (status.error) throw Error(status.error)
      if (status.running) return (await request({ op: 'take' })).lease
      await wait(400)
    }
    throw Error('Desktop did not start.')
  }
  const lease = await open()
  const bridge = api.supervisedDesktop(() => org, org.id, api.teachingBody(employee.id), lease, request)
  let lesson = api.startTeaching(0)
  lesson = await api.demonstrate(lesson, api.step('Compare prices', '10'), bridge)
  await request({ op: 'private', enabled: true, lease })
  await assert.rejects(api.demonstrate(lesson, api.step('Save document'), bridge), /private input/)
  await request({ op: 'private', enabled: false, lease })
  assert.throws(() => api.safeInput('password: training-only'), /non-sensitive/)
  for (const kind of ['Save document', 'Open document', 'Verify document'])
    lesson = await api.demonstrate(lesson, api.step(kind), bridge)
  const first = api.saveTeaching(org, employee.id, lesson)
  assert.equal(first.body.procedure.length, 6)
  const initial = lesson.cursor.file
  const changed = api.saveSkill(
    org,
    {
      ...first.body,
      procedure: first.body.procedure.map((s) => (s.kind === 'Compare prices' ? api.step(s.kind, '15') : s)),
    },
    first,
  )
  const result = await api.perform(changed, api.newRun(changed, 'Test', changed.body.sample))
  assert.equal(result.status, 'Passed', result.error)
  api.record(org, result)
  api.approve(org, changed)
  const data = join(dir, 'state.json')
  await writeFile(data, JSON.stringify(api.automationSchema.parse(org.automation)))
  await request({ op: 'return', lease })
  await request({ op: 'forceStop' })
  await manager.close()
  await controller.close()
  org.automation = api.automationSchema.parse(JSON.parse(await readFile(data, 'utf8')))
  const resumed = await open()
  const skill = org.automation.skills[0]
  assert.equal(skill.version, 2)
  assert.equal(skill.demonstrations.length, 1)
  const replay = (input) =>
    api.perform(
      skill,
      api.newRun(skill, 'Replay', input),
      api.supervisedDesktop(() => org, org.id, skill.body, resumed, request, skill),
    )
  const invalid = await replay('PART-8,0,200')
  assert.equal(invalid.status, 'Failed')
  assert.equal(invalid.file, undefined)
  const completed = await replay(api.secondPrices)
  assert.equal(completed.status, 'Passed', completed.error)
  assert.notEqual(completed.file, initial)
  assert.equal(completed.output, 'PART-7 · 40.00 → 46.00 (+15.0%)')
  assert.equal(
    Buffer.from((await request({ op: 'read', path: completed.file })).content, 'base64').toString(),
    completed.output,
  )
  api.record(org, completed)
  assert.equal(org.automation.runs.length, 3)
  await request({ op: 'return', lease: resumed })
  console.log(
    'PASS  Teach, private-input rejection, version edit, test, service restart, bad-row rejection, new-input replay and on-disk verification',
  )
} finally {
  try {
    if (manager) {
      await request({ op: 'forceStop' })
      await request({ op: 'terminate', confirm: employee.name })
    }
  } finally {
    await manager?.close()
    await controller?.close()
    await rm(dir, { recursive: true, force: true })
  }
}
