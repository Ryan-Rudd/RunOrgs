import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  cli,
  optional,
  runtimeArgs,
  inspectImage,
  dockerArchitecture,
  type ComputerProvider,
} from './dockerComputer'
import type { Ledger } from './ledger'

const manifestSchema = z.strictObject({
  version: z.literal(1),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  files: z.int().nonnegative(),
  bytes: z.int().nonnegative(),
})
export type HomeManifest = z.infer<typeof manifestSchema>
const marker = (home: string, id: string) =>
  createHash('sha256')
    .update(JSON.stringify([home, id]))
    .digest('hex')
function names(home: string, id: string) {
  if (!/^runorgs-[a-z0-9-]{1,90}$/.test(home) || !/^[a-z0-9-]{1,64}$/.test(id))
    throw Error('Invalid computer or recovery point.')
  const hash = marker(home, id)
  return { point: home + '-point-' + id, trial: 'runorgs-trial-' + hash.slice(0, 32), hash }
}

export async function checkedVolume(name: string, label: string, expected?: string, legacy = false) {
  if (!/^runorgs-[a-z0-9-]{1,170}$/.test(name)) throw Error('Invalid volume identity.')
  const output = await optional('volume', 'inspect', '--format', '{{json .}}', name)
  if (!output) return false
  const v = JSON.parse(output)
  const tags = v.Labels ?? {}
  if (
    v.Name !== name ||
    v.Driver !== 'local' ||
    Object.keys(v.Options ?? {}).length ||
    (Object.hasOwn(tags, label)
      ? expected !== undefined && tags[label] !== expected
      : !legacy || Object.keys(tags).some((k) => !k.startsWith('com.docker.')))
  )
    throw Error('Unexpected volume ownership. Keep this computer offline and verify its storage.')
  return true
}
async function offline(name: string) {
  if (await cli('container', 'ls', '-aq', '--filter', 'volume=' + name))
    throw Error('Storage is in use. Stop the computer and retry.')
}
export async function deletePoint(home: string, id: string, unpublished = false) {
  const { point, hash } = names(home, id)
  if (await checkedVolume(point, 'runorgs.backup', hash, !unpublished)) {
    await offline(point)
    await optional('volume', 'rm', point)
  }
}

// Isolated Python ignores user import paths. No filenames, file contents or profile
// values leave the no-network helper. Copy into a fresh directory before any swap.
const transfer = String.raw`
import fcntl, hashlib, json, os, shutil, stat, subprocess, sys, tempfile
src=b'/source'
dst=b'/home/employee'
os.umask(0o077)
def lock(path):
    fd=os.open(path,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
    return fd
source_lock=lock(src)
def measure(base, skip=(), durable=False):
    digest=hashlib.sha256()
    files=total=0
    def field(value):
        digest.update(len(value).to_bytes(8,'big'))
        digest.update(value)
    def visit(rel):
        nonlocal files,total
        for name in sorted(os.listdir(os.path.join(base,rel))):
            if not rel and name in skip: continue
            key=os.path.join(rel,name)
            path=os.path.join(base,key)
            info=os.lstat(path)
            field(key)
            field(str(info.st_mode).encode())
            if stat.S_ISDIR(info.st_mode):
                visit(key)
            elif stat.S_ISLNK(info.st_mode):
                field(os.readlink(path))
            elif stat.S_ISREG(info.st_mode):
                field(str(info.st_size).encode())
                files+=1
                total+=info.st_size
                with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW),'rb') as handle:
                    while True:
                        chunk=handle.read(1024*1024)
                        if not chunk: break
                        digest.update(chunk)
                    if durable: os.fsync(handle.fileno())
            else:
                raise ValueError('unsupported entry')
        if durable:
            folder=os.open(os.path.join(base,rel),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
            try: os.fsync(folder)
            finally: os.close(folder)
    visit(b'')
    return dict(version=1,digest=digest.hexdigest(),files=files,bytes=total)
before=measure(src)
if sys.argv[1]=='measure':
    print(json.dumps(before))
    sys.exit(0)
target_lock=lock(dst)
space=os.statvfs(dst)
if before['bytes']>space.f_bavail*space.f_frsize:
    print('insufficient-space')
    sys.exit(0)
if sys.argv[1] and before!=json.loads(sys.argv[1]): raise ValueError('integrity')
stage=tempfile.mkdtemp(dir=dst,prefix=b'.ro-stage-')
old=tempfile.mkdtemp(dir=dst,prefix=b'.ro-before-')
skip=(os.path.basename(stage),os.path.basename(old))
moved=[]
installed=[]
def cleanup(path):
    def writable(fn,p,_):
        if os.path.islink(p): raise ValueError('link')
        os.chmod(p,0o700)
        fn(p)
    shutil.rmtree(path,onerror=writable)
try:
    if os.listdir(src):
        subprocess.run([b'/bin/cp',b'-a',src+b'/.',stage],check=True,stderr=subprocess.DEVNULL)
    if measure(stage)!=before: raise ValueError('copy mismatch')
    if any(n in skip for n in os.listdir(stage)): raise ValueError('reserved')
    for name in os.listdir(dst):
        if name not in skip:
            os.rename(os.path.join(dst,name),os.path.join(old,name))
            moved.append(name)
    for name in os.listdir(stage):
        os.rename(os.path.join(stage,name),os.path.join(dst,name))
        installed.append(name)
    os.fsync(target_lock)
    if measure(dst,skip,True)!=before: raise ValueError('restored files differ')
except BaseException:
    for name in installed: os.rename(os.path.join(dst,name),os.path.join(stage,name))
    for name in moved: os.rename(os.path.join(old,name),os.path.join(dst,name))
    os.fsync(target_lock)
    raise
finally:
    if not os.listdir(old):
        cleanup(stage)
        os.rmdir(old)
if os.path.exists(old):
    cleanup(old)
    cleanup(stage)
os.fsync(target_lock)
print(json.dumps(before))
`
export async function maintenanceImage() {
  const arch = await dockerArchitecture()
  // Maintenance has no UI dependency. Resolve one reviewed, native image, then
  // pass the immutable ID to Docker. Never pull or use an arbitrary supplied tag.
  for (const tag of [
    '1',
    'runorgs-v2',
    'ubuntu-v2',
    'runorgs-development-v2',
    'ubuntu-development-v2',
    'runorgs-data-v2',
    'ubuntu-data-v2',
    'runorgs-media-v2',
    'ubuntu-media-v2',
    'alpine-v2',
  ]) {
    const id = await inspectImage('runorgs-computer:' + tag, arch).catch(() => undefined)
    if (id) return id
  }
  throw Error('Build a native RunOrgs computer image to work with offline storage.')
}
export const isolatedHelper = [
  '--pull=never',
  '--network=none',
  '--read-only',
  '--user=1000:1000',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--pids-limit=32',
  '--log-driver=none',
  '--memory=512m',
  '--memory-swap=512m',
  '--cpus=1',
]
class StorageFull extends Error {}
async function copy(source: string, target?: string, expected?: HomeManifest) {
  const image = await maintenanceImage()
  await offline(source)
  if (target) await offline(target)
  try {
    const result = await cli(
      'run',
      '--rm',
      '--name',
      target ?? source,
      ...isolatedHelper,
      ...runtimeArgs(),
      '--mount',
      'type=volume,source=' + source + ',target=/source,readonly,volume-nocopy',
      ...(target ? ['--mount', 'type=volume,source=' + target + ',target=/home/employee'] : []),
      '--entrypoint',
      '/usr/bin/python3',
      image,
      '-I',
      '-B',
      '-c',
      transfer,
      target ? (expected ? JSON.stringify(expected) : '') : 'measure',
    )
    if (result === 'insufficient-space') throw new StorageFull()
    const manifest = manifestSchema.parse(JSON.parse(result))
    if (
      expected &&
      (manifest.digest !== expected.digest ||
        manifest.files !== expected.files ||
        manifest.bytes !== expected.bytes)
    )
      throw Error('Manifest mismatch.')
    return manifest
  } catch (error) {
    if (error instanceof StorageFull)
      throw Error('The execution host needs enough free storage for another full copy. Free space and retry.')
    throw Error(
      'File verification failed. Keep the computer stopped and check the backup, disk space and file permissions.',
    )
  }
}
export async function verifiedSnapshot(home: string, id: string): Promise<HomeManifest> {
  const { point, hash } = names(home, id)
  if (!(await checkedVolume(home, 'runorgs.home')))
    throw Error('The employee home is missing. Restore it before creating a backup.')
  if (await checkedVolume(point, 'runorgs.backup', hash)) throw Error('This backup already exists.')
  const expected = await copy(home)
  await cli(
    'volume',
    'create',
    '--label',
    'runorgs.backup=' + hash,
    '--label',
    'runorgs.manifest=' + JSON.stringify(expected),
    point,
  )
  if (!(await checkedVolume(point, 'runorgs.backup', hash))) throw Error('Backup storage unavailable.')
  try {
    return await copy(home, point, expected)
  } catch (error) {
    await deletePoint(home, id, true).catch(() => {})
    throw error
  }
}
export async function verifiedRestore(home: string, id: string, manifest?: HomeManifest): Promise<void> {
  const { point, hash } = names(home, id)
  if (!(await checkedVolume(home, 'runorgs.home')))
    throw Error('The employee home is missing. Reconnect the original storage first.')
  if (!(await checkedVolume(point, 'runorgs.backup', hash, true))) throw Error('Recovery point unavailable.')
  const labels = JSON.parse(await cli('volume', 'inspect', '--format', '{{json .Labels}}', point)) ?? {}
  // Legacy points predate manifests. Their content can be checked for transfer
  // fidelity, though it cannot be compared to a historical digest.
  let original: HomeManifest | undefined
  if (labels['runorgs.backup']) {
    try {
      original = manifestSchema.parse(JSON.parse(labels['runorgs.manifest'] ?? 'null'))
    } catch {
      throw Error('The backup has no valid file manifest. Choose another recovery point.')
    }
  }
  const expected = manifest ? manifestSchema.parse(manifest) : original
  if (
    original &&
    expected &&
    (original.digest !== expected.digest || original.files !== expected.files || original.bytes !== expected.bytes)
  )
    throw Error('Backup verification failed. The stored manifests disagree.')
  await copy(point, home, expected)
}
async function removeTrial(home: string, id: string) {
  const { trial, hash } = names(home, id)
  if (!(await checkedVolume(trial, 'runorgs.trial', hash))) return
  const raw = await optional('container', 'inspect', '--format', '{{json .Mounts}}', trial)
  if (raw) {
    if (
      !JSON.parse(raw).some(
        (m: { Name: string; Destination: string }) => m.Name === trial && m.Destination === '/home/employee',
      )
    )
      throw Error('Unexpected trial computer. Review its storage.')
    await optional('rm', '-f', trial)
  }
  await optional('volume', 'rm', trial)
}
export async function migrateTrial(
  home: string,
  id: string,
  manifest: HomeManifest,
  create: (trialName: string) => ComputerProvider,
  cpu: number,
  memory: number,
  verify?: (candidate: ComputerProvider) => Promise<void>,
): Promise<void> {
  const { point, trial, hash } = names(home, id)
  if (!(await checkedVolume(point, 'runorgs.backup', hash)))
    throw Error('A verified backup is required before changing environments.')
  if (await checkedVolume(trial, 'runorgs.trial', hash)) throw Error('Finish the previous migration first.')
  await cli('volume', 'create', '--label', 'runorgs.trial=' + hash, '--label', 'runorgs.home', trial)
  if (!(await checkedVolume(trial, 'runorgs.trial', hash))) throw Error('Trial storage unavailable.')
  try {
    await copy(point, trial, manifestSchema.parse(manifest))
    const candidate = create(trial)
    try {
      await candidate.start(cpu, memory)
      if (!(await candidate.request({ op: 'ping' })).ready)
        throw Error('The new environment did not become ready.')
      await verify?.(candidate)
      const path = 'Work/check-' + randomUUID() + '.txt',
        content = Buffer.from(randomUUID()).toString('base64')
      await candidate.request({ op: 'write', path, content })
      if ((await candidate.request({ op: 'read', path })).content !== content)
        throw Error('The new environment could not verify its private storage.')
    } finally {
      await candidate.stop(true)
    }
  } finally {
    await removeTrial(home, id)
  }
}

type Intent =
  | { op: 'provision' }
  | { op: 'backup' | 'migration'; id: string }
  | { op: 'restore'; id: string; fallback: { id: string; manifest: HomeManifest } }
type Pending = Intent & { token: string; at: number; owner: string }
export class ComputerJournal {
  private key: string
  constructor(
    private ledger: Ledger,
    private home: string,
  ) {
    this.key = 'computer-maintenance:' + home
  }
  pending() {
    return this.ledger.get<Pending | undefined>(this.key, undefined) ?? undefined
  }
  begin(intent: Intent) {
    return this.ledger.atomic(() => {
      if (this.pending()) throw Error('Finish interrupted computer maintenance before continuing.')
      const token = randomUUID()
      this.ledger.set(this.key, { ...intent, at: Date.now(), owner: this.ledger.session, token })
      return token
    })
  }
  finish(token: string) {
    this.ledger.atomic(() => {
      if (token !== this.pending()?.token) throw Error('This maintenance request is stale. Reload the computer.')
      this.ledger.set(this.key, null)
    })
  }
  async recover(device: ComputerProvider) {
    const pending = this.pending()
    if (!pending) return
    switch (pending.op) {
      case 'provision':
        await device.provision()
        break
      case 'backup': {
        const saved = this.ledger.get<{ snapshots?: { id: string }[] }>('home:' + this.home, {})
        if (!saved.snapshots?.some((point) => point.id === pending.id))
          await deletePoint(this.home, pending.id, true)
        break
      }
      case 'migration':
        await removeTrial(this.home, pending.id)
        break
      case 'restore':
        await device.restore(pending.fallback.id, manifestSchema.parse(pending.fallback.manifest))
        break
      default:
        throw Error('Unrecognized recovery operation. Keep the computer offline and check its ledger.')
    }
    this.finish(pending.token)
    return pending.op
  }
}
