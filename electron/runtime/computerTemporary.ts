import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { temporaryTasks, type TemporaryRecord, type TemporaryResult } from '../../src/workstations/temporary'
import { checkedVolume, isolatedHelper, maintenanceImage } from './computerRecovery'
import { cli, docker, localEngine, optional, runtimeArgs } from './dockerComputer'
import { CompanyDrive } from './drive'
import type { Ledger } from './ledger'
import type { ExecutionOrg } from './types'

const day = 86400000
const common = { op: z.literal('temporary'), orgId: z.string().optional(), employeeId: z.string().optional() }
const command = z.discriminatedUnion('action', [
  z.strictObject({
    ...common,
    action: z.literal('run'),
    task: z.enum(['check-json', 'check-python', 'check-csv']),
    fileId: z.uuid(),
    version: z.int().positive(),
    retain: z.boolean().optional(),
  }),
  z.strictObject({ ...common, action: z.literal('list') }),
  z.strictObject({ ...common, action: z.enum(['retry', 'keep', 'release']), id: z.uuid() }),
])
type Scope = {
  ledger: Ledger
  drive: CompanyDrive
  home: string
  employeeId: string
  authorize: () => ExecutionOrg
}
type Job = TemporaryRecord & {
  orgId: string
  employee: string
  fileId: string
  version: number
  digest?: string
  owner: string
  permanent?: boolean
}
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')
const key = (home: string) => 'temporary-computers:' + home
const identity = (home: string, id: string) => hash(JSON.stringify([home, id]))
const name = (home: string, id: string) => 'runorgs-temp-' + identity(home, id).slice(0, 32)
const list = (ledger: Ledger, home: string) => ledger.get<Job[]>(key(home), [])
const shown = ({ id, task, created, state, artifactId, artifactName, bytes, expires }: Job): TemporaryRecord => ({
  id,
  task,
  created,
  state,
  artifactId,
  artifactName,
  bytes,
  expires,
})
const timers = new WeakMap<Ledger, Map<string, NodeJS.Timeout>>()

function save(ledger: Ledger, home: string, job: Job) {
  ledger.atomic(() => {
    const prior = list(ledger, home).filter((j) => j.id !== job.id)
    const current = prior.filter((j) => j.state !== 'released' && j.state !== 'failed')
    const archived = prior.filter((j) => !current.includes(j)).slice(0, 20)
    ledger.set(key(home), [job, ...current, ...archived])
    ledger.log(job.orgId, 'Computer', 'Isolated ' + job.task + ' · ' + job.state + ' · ' + job.employee)
  })
}
function arm(ledger: Ledger, home: string) {
  const scheduled = timers.get(ledger) ?? new Map<string, NodeJS.Timeout>()
  timers.set(ledger, scheduled)
  clearTimeout(scheduled.get(home))
  scheduled.delete(home)
  const next = Math.min(
    ...list(ledger, home)
      .filter((j) => j.state === 'retained')
      .map((j) => j.expires ?? Infinity),
  )
  if (Number.isFinite(next))
    scheduled.set(
      home,
      setTimeout(
        () => {
          if (ledger.db.isOpen) void reconcileTemporary(ledger, home).catch(() => {})
        },
        Math.max(30000, next - Date.now()),
      ).unref(),
    )
}

// Only this static parser runs, never the employee's source. No shell, project
// paths, executable imports, package managers, network, profile or home mounts.
const parser = String.raw`
import ast, csv, io, json, os, sys, hashlib, signal, tempfile
signal.signal(signal.SIGALRM,lambda *_: os._exit(124))
signal.alarm(15)
os.umask(0o077)
raw=sys.stdin.buffer.read(4194305)
if len(raw)>4194304: raise ValueError()
kind=sys.argv[1]
def store(path,data):
    if os.path.lexists(path):
        with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW),'rb') as handle:
            if handle.read(len(data)+1)!=data: raise ValueError()
        return
    with tempfile.NamedTemporaryFile(dir='.',delete=False) as out:
        out.write(data)
        out.flush()
        os.fsync(out.fileno())
    os.rename(out.name,path)
def constant(_): raise ValueError()
def unique(items):
    data=dict(items)
    if len(data)!=len(items): raise ValueError()
    return data
store('approved-input',raw)
try:
    text=raw.decode('utf-8-sig')
    if kind=='check-python':
        tree=ast.parse(text)
        detail='Python syntax parsed. Top-level statements = %d. No code was executed.'%len(tree.body)
    elif kind=='check-json':
        value=json.loads(text,parse_constant=constant,object_pairs_hook=unique)
        detail='Valid JSON. Root type = '+type(value).__name__+'.'
        if type(value) in (dict,list): detail+=' Top-level items = %d.'%len(value)
    elif kind=='check-csv':
        csv.field_size_limit(4194304)
        rows=csv.reader(io.StringIO(text,newline=''),strict=True)
        head=next(rows)
        if not head: raise ValueError()
        count=bad=0
        for row in rows:
            count+=1
            bad+=int(len(row)!=len(head))
        detail='CSV columns = %d. Rows after header = %d. Rows with different widths = %d.'%(len(head),count,bad)
    else: raise ValueError()
except (UnicodeError,ValueError,SyntaxError,RecursionError,csv.Error,StopIteration):
    detail='Validation failed. Check the file format and UTF-8 encoding.'
report=('Offline '+kind+'\n'+detail+'\n').encode()
store('result.txt',report)
print(hashlib.sha256(raw).hexdigest()+hashlib.sha256(report).hexdigest())
`
async function processFile(home: string, j: Job, read: () => Buffer) {
  const id = name(home, j.id),
    tag = identity(home, j.id)
  const image = await maintenanceImage()
  if (!(await checkedVolume(id, 'runorgs.temporary', tag))) {
    await cli('volume', 'create', '--label', 'runorgs.temporary=' + tag, id)
    if (!(await checkedVolume(id, 'runorgs.temporary', tag))) throw Error('Isolated storage unavailable.')
  }
  const host = await localEngine()
  const input = read()
  const fingerprint = hash(input)
  const expected = await new Promise<string>((resolve, reject) => {
    const child = spawn(
      docker,
      [
        '--host',
        host,
        'run',
        '--rm',
        '-i',
        '--name',
        id,
        ...isolatedHelper,
        ...runtimeArgs(),
        '--ulimit',
        'fsize=5242880:5242880',
        '--mount',
        'type=volume,source=' + id + ',target=/home/employee',
        '--entrypoint',
        '/usr/bin/python3',
        image,
        '-I',
        '-B',
        '-c',
        parser,
        j.task,
      ],
      { stdio: 'pipe', timeout: 25000 },
    )
    let digest = ''
    const fail = () => reject(Error('The isolated check was interrupted. Retry the verified file transfer.'))
    child.stderr.resume()
    child.stdout.setEncoding('utf8').on('data', (s: string) => {
      if (digest.length < 128) digest += s
    })
    child.stdin.on('error', fail)
    child.on('error', fail)
    child.once('close', (code) =>
      code === 0 && /^[a-f0-9]{128}$/.test(digest.trim()) && digest.startsWith(fingerprint)
        ? resolve(digest.trim().slice(64))
        : fail(),
    )
    child.stdin.end(input)
  })
  const report = await cli(
    'run',
    '--rm',
    ...isolatedHelper,
    ...runtimeArgs(),
    '--mount',
    'type=volume,source=' + id + ',target=/home/employee,readonly,volume-nocopy',
    '--entrypoint',
    '/usr/bin/python3',
    image,
    '-I',
    '-B',
    '-c',
    "import os,base64; print(base64.b64encode(os.read(os.open('result.txt',os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),1025)).decode())",
  )
  const bytes = Buffer.from(report, 'base64')
  if (bytes.length > 1024 || hash(bytes) !== expected)
    throw Error('Output verification failed. The isolated copy has been retained.')
  return { report, bytes: bytes.length, digest: expected }
}
function source(scope: Scope, j: Job) {
  const o = scope.authorize()
  if (j.orgId !== o.id || j.employee !== scope.employeeId) throw Error('The employee or company changed.')
  const { file, content } = scope.drive.request(o, scope.employeeId, { action: 'read', id: j.fileId })
  if (
    !file ||
    !file.permissions.includes('view') ||
    file.version !== j.version ||
    !file.name.toLowerCase().endsWith('.' + temporaryTasks[j.task].extension) ||
    !content
  )
    throw Error('Choose a current, nonempty approved file of the correct type.')
  return Buffer.from(content, 'base64')
}
function verifiedArtifact(drive: CompanyDrive, o: ExecutionOrg, j: Job) {
  if (!j.artifactId || !j.digest || j.orgId !== o.id) return false
  const r = drive.request(o, null, { action: 'read', id: j.artifactId })
  return (
    r.file?.version === 1 &&
    r.file.ownerId === j.employee &&
    !!r.content &&
    hash(Buffer.from(r.content, 'base64')) === j.digest
  )
}
async function release(ledger: Ledger, home: string, j: Job) {
  const drive = new CompanyDrive(ledger.db)
  if (!verifiedArtifact(drive, ledger.org(j.orgId), j))
    throw Error('A verified report is required before retiring this workspace.')
  const id = name(home, j.id)
  if (await checkedVolume(id, 'runorgs.temporary', identity(home, j.id))) {
    // Re-read the Drive copy immediately before requesting removal.
    if (!verifiedArtifact(drive, ledger.org(j.orgId), j))
      throw Error('The report changed. The isolated copy is still available.')
    await optional('volume', 'rm', id)
  }
  save(ledger, home, { ...j, state: 'released', expires: undefined })
}
const active = new WeakMap<Ledger, Set<string>>()
async function exclusive<T>(ledger: Ledger, home: string, work: () => Promise<T>) {
  const running = active.get(ledger) ?? new Set<string>()
  active.set(ledger, running)
  if (running.has(home)) throw Error('Wait for the current workspace check to finish.')
  running.add(home)
  try {
    return await work()
  } finally {
    running.delete(home)
    if (ledger.db.isOpen) arm(ledger, home)
  }
}
export async function reconcileTemporary(ledger: Ledger, home: string) {
  if (!list(ledger, home).length) return
  return exclusive(ledger, home, async () => {
    for (const j of list(ledger, home)) {
      if (j.state === 'processing' && j.owner !== ledger.session) save(ledger, home, { ...j, state: 'pending' })
      if (j.state === 'retained' && j.expires && j.expires <= Date.now()) {
        try {
          await release(ledger, home, j)
        } catch {
          save(ledger, home, { ...j, state: 'pending', expires: undefined })
        }
      }
    }
  })
}
export async function temporaryWork(scope: Scope, raw: unknown): Promise<TemporaryResult> {
  const { ledger, drive, home, employeeId } = scope
  const parsed = command.safeParse(raw)
  if (!parsed.success) throw Error('Choose a supported check, current file version and approved employee.')
  const q = parsed.data
  const o = scope.authorize()
  if ((q.orgId && q.orgId !== o.id) || (q.employeeId && q.employeeId !== employeeId))
    throw Error('Workspace identity changed.')
  const history = () => list(ledger, home).filter((j) => j.orgId === o.id && j.employee === employeeId)
  const result = (id?: string) => {
    const temporaryHistory = history().map(shown)
    return { temporaryHistory, temporary: temporaryHistory.find((j) => j.id === id) }
  }
  if (q.action === 'list') return result()
  return exclusive(ledger, home, async () => {
    const existing = history()
    let j: Job
    if (q.action === 'run') {
      if (existing.filter((j) => !['released', 'failed'].includes(j.state)).length >= 4)
        throw Error('Release an isolated workspace before starting another.')
      j = {
        id: randomUUID(),
        task: q.task,
        orgId: o.id,
        employee: employeeId,
        fileId: q.fileId,
        version: q.version,
        created: Date.now(),
        state: 'processing',
        owner: ledger.session,
      }
    } else {
      const match = existing.find((j) => j.id === q.id)
      if (!match || match.state === 'released' || match.state === 'failed' || match.state === 'processing')
        throw Error('Choose an available isolated workspace.')
      j = match
      if (q.action === 'release') {
        await release(ledger, home, j)
        return result(j.id)
      }
      if (q.action === 'keep') {
        if (j.state !== 'retained') throw Error('Only retained workspaces can become permanent.')
        save(ledger, home, { ...j, state: 'secondary', permanent: true, expires: undefined })
        return result(j.id)
      }
    }
    const input = source(scope, j)
    save(ledger, home, { ...j, owner: ledger.session, state: 'processing' })
    try {
      const report = await processFile(home, j, () => {
        if (!source(scope, j).equals(input))
          throw Error('Access changed. Review the current file before continuing.')
        return input
      })
      const permanent = j.permanent || j.state === 'secondary'
      const keep = permanent || (q.action === 'run' ? q.retain : true)
      ledger.atomic(() => {
        if (!source(scope, j).equals(input)) throw Error('Source changed. Choose the approved version again.')
        const current = scope.authorize()
        const name =
          'Validation ' + j.id.slice(0, 8) + (q.action === 'retry' ? ' ' + randomUUID().slice(0, 6) : '') + '.txt'
        const file = drive.request(current, employeeId, { action: 'put', name, content: report.report }).file!
        j = {
          ...j,
          artifactId: file.id,
          artifactName: name,
          digest: report.digest,
          bytes: report.bytes,
          state: permanent ? 'secondary' : 'retained',
          expires: permanent ? undefined : Date.now() + (keep ? day : 1),
        }
        if (!verifiedArtifact(drive, current, j)) throw Error('Report verification failed.')
        save(ledger, home, j)
      })
      if (!keep) await release(ledger, home, j)
    } catch (error) {
      const exists = await checkedVolume(name(home, j.id), 'runorgs.temporary', identity(home, j.id)).catch(
        () => true,
      )
      const last = history().find((r) => r.id === j.id) ?? j
      save(ledger, home, { ...last, state: exists ? 'pending' : 'failed', expires: undefined })
      throw error
    }
    return result(j.id)
  })
}
