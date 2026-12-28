// Acceptance 4, 10, 11. All resources have random test identities. No host mounts,
// real accounts, user configuration, API keys or existing employee data.
import { mkdtemp, rm } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const dir = await mkdtemp(join(tmpdir(), 'ro-recovery-proof-'))
const file = join(dir, 'test.sqlite')
const bundle = join(dir, 'checks.mjs')
await build({
  stdin: {
    contents: `
 export * from './electron/runtime/computerRecovery'
 export * from './electron/runtime/computerTemporary'
 export * from './electron/runtime/dockerComputer'
 export * from './electron/runtime/drive'
 export * from './electron/runtime/ledger'
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundle,
})
const {
  cli,
  optional,
  DockerComputer,
  Ledger,
  CompanyDrive,
  ComputerJournal,
  migrateTrial,
  temporaryWork,
  reconcileTemporary,
  isolatedHelper,
  runtimeArgs,
  checkedVolume,
  maintenanceImage,
} = await import(pathToFileURL(bundle))
const id = () => randomUUID()
const one = 'runorgs-check-' + id(),
  two = 'runorgs-check-' + id()
const a = new DockerComputer(one),
  b = new DockerComputer(two)
const marker = id(),
  second = id()
const snapshots = []
let disposable = false
let ledger = new Ledger(file)
const o = {
  id: id(),
  name: 'Fixture only',
  autonomy: 'Supervised',
  settings: { execution: 'hermes', employeeDesktop: true },
  policies: [],
  employees: ['one', 'two'].map((id) => ({ id, name: id, role: 'Reviewer', status: 'Idle' })),
}
ledger.sync(o)
const encode = (value) => Buffer.from(value).toString('base64')
const homeFile = 'Projects/marker.txt'
const write = (pc, path, value) => pc.request({ op: 'write', path, content: encode(value) })
const read = async (pc, path) => (await pc.request({ op: 'read', path })).content
async function restart() {
  ledger.db.close()
  ledger = new Ledger(file)
}
async function checkHome(home, value) {
  const actual = await cli(
    'exec',
    home,
    'python3',
    '-I',
    '-c',
    `
from pathlib import Path
print((Path.home()/'.mozilla'/'fixture'/'prefs.js').read_text())
print((Path.home()/'.config'/'app-settings').read_text())`,
  )
  assert.equal(actual, value + '\n' + value)
  const mounts = JSON.parse(await cli('inspect', '--format', '{{json .Mounts}}', home))
  assert.deepEqual(
    mounts.filter((x) => x.Type !== 'tmpfs').map((x) => [x.Type, x.Name, x.Destination]),
    [['volume', home, '/home/employee']],
  )
}
try {
  const image = await maintenanceImage()
  for (const name of [one, two]) {
    assert.equal(await checkedVolume(name, 'runorgs.home'), false)
    assert.equal(await optional('container', 'inspect', '--format', '{{.Id}}', name), undefined)
  }
  disposable = true
  // Abrupt exit after the Docker allocation and before the committed service state.
  const interrupted = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
  const {ComputerJournal,DockerComputer,Ledger}=await import(process.argv[1])
  const ledger=new Ledger(process.argv[2])
  const pc=new DockerComputer(process.argv[3])
  new ComputerJournal(ledger,pc.name).begin({op:'provision'})
  await pc.provision()
  process.exit(86)
 `,
      pathToFileURL(bundle).href,
      file,
      one,
    ],
    { timeout: 30000, encoding: 'utf8' },
  )
  assert.equal(interrupted.status, 86, interrupted.stderr)
  await restart()
  let j = new ComputerJournal(ledger, one)
  assert.equal(j.pending().op, 'provision')
  assert.equal(await j.recover(a), 'provision')
  assert.equal(await j.recover(a), undefined)
  assert.equal(await cli('volume', 'ls', '-q', '--filter', 'name=^' + one + '$'), one)
  await b.provision()
  for (const [pc, value] of [
    [a, marker],
    [b, second],
  ]) {
    await pc.start(1, 768)
    await write(pc, homeFile, value)
    await cli(
      'exec',
      pc.name,
      'python3',
      '-I',
      '-c',
      `
from pathlib import Path
import sys
for filename in ('.mozilla/fixture/prefs.js','.config/app-settings'):
    path=Path.home()/filename
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(sys.argv[1])`,
      value,
    )
    await checkHome(pc.name, value)
  }
  for (const [pc, value] of [
    [a, marker],
    [b, second],
  ])
    assert.equal(await read(pc, homeFile), encode(value))
  console.log('PASS 11 · Interrupted provision recovered in a new ledger session, one home and a healthy launch.')
  const drive = new CompanyDrive(ledger.db)
  const csv = 'Item,Count\nfirst,4\nsecond,7\n'
  const shared = drive.request(o, 'one', { action: 'put', name: 'Fixture.csv', content: encode(csv) }).file
  const get = () => drive.request(o, 'two', { action: 'read', id: shared.id })
  assert.throws(get, /unavailable/)
  const grant = (permissions) =>
    drive.request(o, 'one', {
      action: 'grant',
      id: shared.id,
      scope: 'department',
      target: 'Analysis',
      permissions,
    })
  o.employees[1].department = 'Analysis'
  ledger.sync(o)
  grant(['view'])
  const visible = get()
  assert.deepEqual(visible.file.permissions, ['view'])
  await b.request({ op: 'write', path: 'Shared/Fixture.csv', content: visible.content })
  assert.equal(await read(b, 'Shared/Fixture.csv'), encode(csv))
  assert.throws(
    () =>
      drive.request(o, 'two', {
        action: 'put',
        id: shared.id,
        expectedVersion: 1,
        name: 'Fixture.csv',
        content: '',
      }),
    /edit access/,
  )
  await assert.rejects(read(a, 'Shared/Fixture.csv'))
  await a.stop()
  await b.stop()
  console.log(
    'PASS 4 · Two distinct home mounts, profile and preference markers, private files, authorized read-only department transfer.',
  )
  const scope = { ledger, drive, home: two, authorize: () => o, employeeId: 'two' }
  const command = { op: 'temporary', action: 'run', task: 'check-csv', fileId: shared.id, version: 1 }
  await assert.rejects(temporaryWork(scope, { ...command, version: 2 }))
  const { temporary: r } = await temporaryWork(scope, command)
  assert.equal(r.state, 'released')
  const artifact = drive.request(o, 'two', { action: 'read', id: r.artifactId })
  assert.match(Buffer.from(artifact.content, 'base64').toString(), /CSV columns = 2. Rows after header = 2/)
  assert.throws(() => drive.request(o, 'one', { action: 'read', id: r.artifactId }))
  const kept = (await temporaryWork(scope, { ...command, retain: true })).temporary
  assert.equal(kept.state, 'retained')
  assert.equal(
    (await temporaryWork(scope, { op: 'temporary', action: 'keep', id: kept.id })).temporary.state,
    'secondary',
  )
  const rerun = (await temporaryWork(scope, { op: 'temporary', action: 'retry', id: kept.id })).temporary
  assert.equal(rerun.state, 'secondary')
  assert.notEqual(rerun.artifactId, kept.artifactId)
  assert.equal(
    (await temporaryWork(scope, { op: 'temporary', action: 'release', id: kept.id })).temporary.state,
    'released',
  )
  for (const [filename, task, input, message] of [
    ['example.json', 'check-json', '{"key":1,"key":2}', /Validation failed/],
    ['review.py', 'check-python', 'raise RuntimeError("never run this source")', /Top-level statements = 1/],
  ]) {
    const source = drive.request(o, 'two', { action: 'put', name: filename, content: encode(input) }).file
    const job = (await temporaryWork(scope, { ...command, fileId: source.id, task, retain: true })).temporary
    assert.equal(job.state, 'retained')
    const report = drive.request(o, 'two', { action: 'read', id: job.artifactId })
    assert.match(Buffer.from(report.content, 'base64').toString(), message)
    assert.doesNotMatch(Buffer.from(report.content, 'base64').toString(), /never run this source/)
    drive.request(o, 'two', { action: 'trash', id: job.artifactId, expectedVersion: 1 })
    await assert.rejects(temporaryWork(scope, { op: 'temporary', action: 'release', id: job.id }))
    drive.request(o, 'two', { action: 'recover', id: job.artifactId, expectedVersion: 1 })
    // Move the test deadline into the past to exercise the reconciliation path.
    const key = 'temporary-computers:' + two
    ledger.set(
      key,
      ledger.get(key, []).map((j) => (j.id === job.id ? { ...j, expires: Date.now() - 1 } : j)),
    )
    await reconcileTemporary(ledger, two)
    assert.equal(ledger.get(key, []).find((j) => j.id === job.id).state, 'released')
  }
  grant([])
  assert.throws(get, /unavailable/)
  await assert.rejects(temporaryWork(scope, command), /unavailable/)
  console.log(
    'PASS 19 · Offline isolated CSV checks, verified private reports, automatic release, manual retention, secondary workspace and revocation.',
  )
  const before = id(),
    fallback = id()
  snapshots.push(before, fallback)
  const token = j.begin({ op: 'backup', id: before })
  const manifest = await a.snapshot(before)
  assert.equal(manifest.version, 1)
  assert.ok(manifest.files >= 3 && manifest.bytes > 0)
  ledger.atomic(() => {
    ledger.set('fixture-versioned-point', { id: before, manifest, hardware: { cpu: 1, memory: 768 }, image })
    j.finish(token)
  })
  await assert.rejects(
    migrateTrial(
      one,
      before,
      manifest,
      (name) => new DockerComputer(name, { digest: 'sha256:' + '0'.repeat(64) }),
      1,
      1024,
    ),
    /image changed/,
  )
  const migration = j.begin({ op: 'migration', id: before })
  await migrateTrial(one, before, manifest, (name) => new DockerComputer(name, { digest: image }), 1, 1024)
  j.finish(migration)
  await a.start(1, 1024)
  assert.equal((await a.inspect()).memory, 1024)
  assert.equal(await read(a, homeFile), encode(marker))
  await checkHome(one, marker)
  await write(a, 'Projects/new.txt', 'later')
  await a.stop()
  await assert.rejects(a.restore(before, { ...manifest, digest: '0'.repeat(64) }), /verification failed/)
  const previous = await a.snapshot(fallback)
  j.begin({ op: 'restore', id: before, fallback: { id: fallback, manifest: previous } })
  await a.restore(before, manifest)
  // Interrupt after a replacement but before committing its configuration.
  await restart()
  j = new ComputerJournal(ledger, one)
  assert.equal(await j.recover(a), 'restore')
  await a.start(1, 1024)
  assert.equal(await read(a, 'Projects/new.txt'), encode('later'))
  await a.stop()
  const saved = ledger.get('fixture-versioned-point')
  await a.restore(saved.id, saved.manifest)
  await a.start(saved.hardware.cpu, saved.hardware.memory)
  assert.equal((await a.inspect()).memory, 768)
  assert.equal(await read(a, homeFile), encode(marker))
  await assert.rejects(read(a, 'Projects/new.txt'))
  await checkHome(one, marker)
  await a.stop()
  console.log(
    'PASS 10 · Pre-change manifest, incompatible image rejected, isolated trial boot, memory change, tamper refusal, interrupted restore recovery and verified rollback.',
  )
  // Deliberately alter a disposable checkpoint and verify refusal even for
  // provider callers that do not supply the ledger's second manifest copy.
  await cli(
    'run',
    '--rm',
    ...isolatedHelper,
    ...runtimeArgs(),
    '--mount',
    'type=volume,source=' + one + '-point-' + before + ',target=/home/employee',
    '--entrypoint',
    '/usr/bin/python3',
    image,
    '-I',
    '-c',
    "open('Projects/marker.txt','w').write('changed')",
  )
  await assert.rejects(a.restore(before), /verification failed/)
  await a.start(1, 768)
  assert.equal(await read(a, homeFile), encode(marker))
  await a.stop()
  const orphan = id()
  snapshots.push(orphan)
  j.begin({ op: 'backup', id: orphan })
  await a.snapshot(orphan)
  await restart()
  await new ComputerJournal(ledger, one).recover(a)
  assert.equal(await optional('volume', 'inspect', one + '-point-' + orphan), undefined)
  console.log('PASS 24 · Interrupted unpublished backup reconciled without replacing the original.')
} finally {
  if (disposable) {
    await Promise.allSettled([a.stop(true), b.stop(true)])
    await a.remove(snapshots)
    await b.remove([])
  }
  ledger.db.close()
  await rm(dir, { recursive: true, force: true })
}
