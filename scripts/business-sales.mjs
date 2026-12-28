// Replays locally from the published, organization-only evidence. Never fetches or sends.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const dir = await mkdtemp(join(tmpdir(), 'ro-sales-'))
const desktop = process.argv.includes('--desktop')
const outfile = join(dir, 'sales.mjs')
const input = await readFile(new URL('../docs/implementation/sales-prospects.csv', import.meta.url), 'utf8')
async function verifyDesktop(api, org, employee, contents) {
  const unavailable = async () => {
    throw Error('No external operations are permitted.')
  }
  const controller = new api.Coordinator(
    dir,
    { close: async () => {}, request: unavailable, read: unavailable },
    unavailable,
    () => ({ ready: false, provider: '', model: '', checkout: '' }),
  )
  const computers = new api.Computers(() => controller)
  const request = (command) => computers.request({ orgId: org.id, employeeId: employee.id, ...command })
  try {
    org.settings = { execution: 'hermes', employeeDesktop: true }
    controller.sync([org])
    computers.sync([org])
    await request({ op: 'wake' })
    for (let i = 0; i < 120; i++) {
      const { status } = await request({ op: 'status' })
      if (status.error) throw Error(status.error)
      if (status.running) break
      if (i === 119) throw Error('Desktop did not start.')
      await wait(400)
    }
    const { lease } = await request({ op: 'take' })
    const path = 'Documents/Prospects.csv',
      content = Buffer.from(contents).toString('base64')
    await request({ op: 'write', path, content, lease })
    await request({ op: 'open', path, lease })
    const copy = await request({ op: 'read', path })
    assert.equal(copy.content, content)
    await request({ op: 'return', lease })
    console.log(
      'PASS · Isolated employee desktop accepted CSV open and returned all ' +
        Buffer.byteLength(contents) +
        ' bytes unchanged.',
    )
  } finally {
    try {
      await request({ op: 'forceStop' })
      await request({ op: 'terminate', confirm: employee.name })
    } finally {
      await computers.close()
      await controller.close()
    }
  }
}
try {
  await build({
    stdin: {
      contents: `
 export * from './src/business/apps/domain'
 export { validate } from './electron/validate'
 export { newOrg } from './src/model'
 ${desktop ? "export { Coordinator } from './electron/runtime/coordinator';export { Computers } from './electron/runtime/computers'" : ''}
 `,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    platform: 'node',
    format: 'esm',
    outfile,
    bundle: true,
  })
  const api = await import(pathToFileURL(outfile))
  const org = api.newOrg('South Florida Cleaning · demonstration')
  const sales = {
    id: 'rep',
    name: 'QA Representative',
    role: 'Sales',
    status: 'Idle',
    profile: { desktopPreset: 'micro' },
    managerId: 'manager',
  }
  org.employees = [sales, { id: 'manager', name: 'QA Manager', role: 'Sales manager', status: 'Idle' }]
  const owner = { organizationId: org.id, actorId: 'owner', employeeIds: org.employees.map((e) => e.id) }
  const rep = { ...owner, actorId: sales.id },
    manager = { ...owner, actorId: 'manager' }
  const brief =
    'Find 25 potential customers for our commercial cleaning business, organize them in our CRM and prepare personalized outreach.'
  let app = api.activateApp(api.generateApp(owner, brief), owner)
  const leads = api.csvValues(input)
  assert.equal(leads.length, 25)
  assert.equal(new Set(leads.map((l) => new URL(l.source).hostname)).size, 25)
  assert.throws(() => api.stageLeads(app, rep, leads), /denied/)
  app = api.grantAccess(app, owner, 'rep', 'write')
  app = api.grantAccess(app, owner, 'manager', 'review')
  const stage = api.stageLeads(app, rep, [...leads, { ...leads[0], name: leads[0].name.toUpperCase() }])
  assert.deepEqual([stage.accepted.length, stage.duplicates.length, stage.invalid.length], [25, 1, 0])
  app = api.commitLeads(app, rep, stage, { offer: 'Commercial cleaning', sender: org.name })
  assert.equal(api.stageLeads(app, rep, leads).duplicates.length, 25)
  const rows = (id) => api.queryRows(app, owner, id)
  for (const id of ['customers', 'outreach', 'followups']) assert.equal(rows(id).length, 25)
  const drafts = rows('outreach')
  assert.equal(new Set(drafts.map((r) => r.values.body)).size, 25)
  for (const row of drafts) {
    const c = rows('customers').find((c) => c.id === row.values.customer)
    assert.ok(c.values.source && c.values.signal && c.values.qualification)
    assert.ok(row.values.body.includes(c.values.name) && row.values.body.includes(c.values.signal))
    assert.equal(row.values.status, 'Draft')
    assert.ok(rows('followups').some((f) => f.values.customer === c.id && f.values.due))
  }
  const example = drafts[0].id
  assert.throws(() => api.reviewDraft(app, owner, example, 'Approved', 'Premature decision'), /independent/)
  app = api.reviewDraft(
    app,
    manager,
    example,
    'Reviewed',
    'Simulated review. Ask about overflow only. No procurement claim.',
  )
  app = api.reviewDraft(app, owner, example, 'Approved', 'Simulated owner approval of wording only. Do not send.')
  org.apps = { version: 1, items: [app] }
  const path = join(dir, 'workspace.json')
  const workspace = {
    owner: { name: 'Test owner' },
    orgs: [org],
    active: org.id,
    tabs: [org.id],
    ready: true,
    prefs: {},
    providers: [],
    environment: {},
  }
  await writeFile(path, JSON.stringify(api.validate(workspace)), { mode: 0o600 })
  app = api.validate(JSON.parse(await readFile(path, 'utf8'))).orgs[0].apps.items[0]
  assert.equal(rows('outreach').filter((r) => r.values.status === 'Approved').length, 1)
  assert.deepEqual(
    rows('customers').map((r) => r.values.source),
    leads.map((l) => l.source),
  )
  const csv = api.exportCsv(app, owner, 'customers')
  assert.equal(api.csvValues(csv).length, 25)
  console.log(
    'PASS · 25 public facility records, one duplicate omitted, 25 personalized unsent drafts, 25 follow-ups, 1 simulated manager review and owner approval, validated workspace reload, 0 model calls, 0 sends.',
  )
  if (desktop) await verifyDesktop(api, org, sales, csv)
} finally {
  await rm(dir, { force: true, recursive: true })
}
