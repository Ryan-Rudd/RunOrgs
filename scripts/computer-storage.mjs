// Offline only. See docs/computer-storage.md. No bind mounts or plaintext tar files.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { constants, createReadStream, createWriteStream, mkdtempSync, rmSync } from 'node:fs'
import { link, lstat, mkdtemp, open, realpath, rm, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const image = 'runorgs-computer:1'
const home = '/home/employee'
const maxArchive = 32 * 1024 ** 3
const magic = Buffer.from('RunOrgs-home-v1\n')
const headerBytes = magic.length + 16 + 12
const tagBytes = 16
const repo = await realpath(fileURLToPath(new URL('..', import.meta.url)))
const isolation = [
  '--pull=never',
  '--network=none',
  '--read-only',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--pids-limit=32',
  '--memory=256m',
  '--cpus=1',
  '--log-driver=none',
]
// The Docker client handles a plaintext stream. Pin this run to one local
// socket even if another shell changes Docker contexts during a transfer.
const dockerEnv = { ...process.env }
function selectLocalEngine() {
  const host = docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}')
  if (!host.startsWith('unix:///'))
    throw Error('Run this utility on the execution host using its local Docker socket.')
  delete dockerEnv.DOCKER_CONTEXT
  dockerEnv.DOCKER_HOST = host
}
function docker(...args) {
  try {
    return execFileSync('docker', args, {
      env: dockerEnv,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30000,
    }).trim()
  } catch {
    throw Error('Docker command failed. Check the execution host, image and named volume.')
  }
}
function validate(id) {
  if (!/^runorgs-[a-f0-9]{32}$/.test(id)) throw Error('Expected a RunOrgs computer ID.')
}
function offline(id) {
  validate(id)
  const [volume] = JSON.parse(docker('volume', 'inspect', id))
  if (
    volume.Name !== id ||
    volume.Driver !== 'local' ||
    Object.keys(volume.Options ?? {}).length ||
    !Object.hasOwn(volume.Labels ?? {}, 'runorgs.home')
  )
    throw Error('Expected an existing RunOrgs home volume with the local driver and no mount options.')
  if (
    docker('container', 'ls', '-aq', '--filter', 'name=^/' + id + '$') ||
    docker('container', 'ls', '-q', '--filter', 'volume=' + id)
  )
    throw Error('Stop this computer in RunOrgs and disconnect all volume users before continuing.')
}
async function outsideRepo(file) {
  const parent = await realpath(dirname(file))
  if (parent === repo || parent.startsWith(repo + sep)) throw Error('Keep private backups outside the repository.')
}
async function prompt(confirm) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) throw Error('Use an interactive terminal for the passphrase.')
  const sink = new Writable({
    write(_chunk, _enc, done) {
      done()
    },
  })
  const rl = createInterface({ input: process.stdin, output: sink, terminal: true, historySize: 0 })
  const controller = new AbortController()
  rl.on('SIGINT', () => controller.abort())
  rl.on('close', () => controller.abort())
  async function ask(label) {
    process.stderr.write(label)
    const answer = await rl.question('', { signal: controller.signal })
    process.stderr.write('\n')
    return answer
  }
  try {
    const value = await ask('Backup passphrase (hidden): ')
    if (value.trim().length < 14) throw Error('Use at least 14 characters.')
    if (confirm && value !== (await ask('Repeat passphrase (hidden): ')))
      throw Error('The passphrases did not match.')
    return Buffer.from(value, 'utf8')
  } finally {
    rl.close()
  }
}
function cipherFor(id, password, header, encrypt) {
  const salt = header.subarray(magic.length, magic.length + 16)
  const iv = header.subarray(magic.length + 16)
  const key = scryptSync(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })
  try {
    const create = encrypt ? createCipheriv : createDecipheriv
    const cipher = create('aes-256-gcm', key, iv, { authTagLength: tagBytes })
    cipher.setAAD(Buffer.concat([header, Buffer.from(id)]))
    return cipher
  } finally {
    key.fill(0)
  }
}

// Reserve the desktop name before accessing data, so a concurrent RunOrgs
// startup cannot attach the home. Only the Docker administrator can bypass it.
async function transfer(id, restore, copy) {
  offline(id)
  const args = [
    'run',
    '--rm',
    '--name',
    id,
    ...isolation,
    '--mount',
    'type=volume,source=' + id + ',target=' + home + ',volume-nocopy' + (restore ? '' : ',readonly'),
  ]
  if (restore) {
    // Never change ownership until find has seen a genuinely empty mount,
    // including dotfiles and dangling links. Run tar itself as the employee.
    args.push(
      '-i',
      '--user=0:0',
      '--cap-add=CHOWN',
      '--cap-add=DAC_OVERRIDE',
      '--cap-add=SETUID',
      '--cap-add=SETGID',
      '--entrypoint=/bin/sh',
      image,
      '-ec',
      `
      cd /home/employee
      entry=$(find . -mindepth 1 -maxdepth 1 -printf X -quit)
      [ -z "$entry" ] || exit 73
      chown 1000:1000 .
      exec setpriv --reuid=1000 --regid=1000 --clear-groups /bin/sh -ec '
        umask 077
        chmod 700 .
        exec tar --extract --file=- --keep-old-files --no-same-owner
      '`,
    )
  } else
    args.push(
      '--user=1000:1000',
      '--entrypoint=/usr/bin/tar',
      image,
      '--create',
      '--file=-',
      '--directory=' + home,
      '.',
    )
  const child = spawn('docker', args, {
    env: dockerEnv,
    stdio: restore ? ['pipe', 'ignore', 'ignore'] : ['ignore', 'pipe', 'ignore'],
  })
  const ended = new Promise((resolve) => {
    child.once('error', () => resolve(-1))
    child.once('close', (code) => resolve(code))
  })
  let failed = false
  try {
    await copy(restore ? child.stdin : child.stdout)
  } catch {
    failed = true
    child.stdin?.destroy()
    child.stdout?.destroy()
  }
  const code = await ended
  if (code === 73) throw Error('Refusing to restore into a nonempty home volume.')
  if (code !== 0 || failed)
    throw Error('Volume transfer failed. Keep the computer offline and check disk space and permissions.')
  offline(id)
}

async function backup(id, file, password) {
  validate(id)
  await outsideRepo(file)
  if (
    await lstat(file).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  )
    throw Error('Backup already exists.')
  const header = Buffer.concat([magic, randomBytes(28)])
  const cipher = cipherFor(id, password, header, true)
  const folder = await mkdtemp(join(dirname(file), '.runorgs-backup-'))
  const part = join(folder, 'encrypted')
  try {
    const output = await open(part, 'wx', 0o600)
    try {
      await output.writeFile(header)
      await transfer(id, false, async (stream) => {
        let size = 0
        const bounded = async function* (chunks) {
          for await (const chunk of chunks) {
            size += chunk.length
            if (size + headerBytes + tagBytes > maxArchive) throw Error('Archive too large.')
            yield chunk
          }
        }
        await pipeline(stream, bounded, cipher, createWriteStream(part, { fd: output.fd, autoClose: false }))
      })
      await output.writeFile(cipher.getAuthTag())
      await output.sync()
    } finally {
      await output.close()
    }
    // Atomic publication without replacement even if a second writer races.
    await link(part, file)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

// The source might be on mutable removable storage. Work from one private,
// unlinked encrypted copy so the verified bytes cannot change before replay.
async function recover(id, file, password, restore) {
  validate(id)
  await outsideRepo(file)
  const folder = await mkdtemp(join(tmpdir(), 'runorgs-verify-'))
  const path = join(folder, 'encrypted')
  try {
    const src = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const info = await src.stat()
      if (!info.isFile() || info.mode & 0o077 || info.size <= headerBytes + tagBytes || info.size > maxArchive)
        throw Error('Expected a private regular archive of at most 32 GiB.')
      await pipeline(
        src.createReadStream({ end: info.size - 1 }),
        createWriteStream(path, { flags: 'wx', mode: 0o600 }),
      )
    } finally {
      await src.close()
    }
    const archive = await open(path, 'r')
    try {
      await unlink(path)
      const size = (await archive.stat()).size
      const header = Buffer.alloc(headerBytes)
      const tag = Buffer.alloc(tagBytes)
      await archive.read(header, 0, header.length, 0)
      await archive.read(tag, 0, tag.length, size - tag.length)
      if (!header.subarray(0, magic.length).equals(magic)) throw Error('Unknown backup format.')
      const source = () =>
        createReadStream(path, { fd: archive.fd, autoClose: false, start: headerBytes, end: size - tagBytes - 1 })
      const decrypt = () => cipherFor(id, password, header, false).setAuthTag(tag)
      try {
        // GCM can emit plaintext before final authentication. Discard the entire
        // first pass, including for restore, before mounting the destination.
        await pipeline(
          source(),
          decrypt(),
          new Writable({
            write(chunk, _enc, done) {
              chunk.fill(0)
              done()
            },
          }),
        )
      } catch {
        throw Error('Backup authentication failed. Check the computer ID, passphrase and archive integrity.')
      }
      if (restore) {
        const verified = decrypt()
        await transfer(id, true, (input) => pipeline(source(), verified, input))
      }
    } finally {
      await archive.close()
    }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

async function selfTest() {
  const id = 'runorgs-' + randomBytes(16).toString('hex')
  const nonce = randomBytes(16).toString('hex')
  const key = 'runorgs.storage-test'
  const label = key + '=' + nonce
  const password = randomBytes(32)
  const testDir = mkdtempSync(join(tmpdir(), 'runorgs-storage-test-'))
  const file = join(testDir, 'test.rorg')
  const mount = 'type=volume,source=' + id + ',target=' + home
  const volume = () => docker('volume', 'create', '--label', 'runorgs.home', '--label', label, id)
  const ours = (kind) =>
    docker(
      kind,
      'ls',
      ...(kind === 'container' ? ['-a'] : []),
      '--filter',
      'label=' + label,
      '--format',
      kind === 'container' ? '{{.Names}}' : '{{.Name}}',
    )
      .split('\n')
      .includes(id)
  const remove = () => {
    if (ours('volume')) docker('volume', 'rm', id)
  }
  try {
    assert.equal(docker('volume', 'ls', '-q', '--filter', 'name=^' + id + '$'), '')
    volume()
    assert.ok(ours('volume'))
    docker(
      'run',
      '-d',
      '--name',
      id,
      '--label',
      label,
      ...isolation,
      '--mount',
      mount,
      '--entrypoint=/bin/sh',
      image,
      '-ec',
      'exec sleep 120',
    )
    docker(
      'exec',
      id,
      '/bin/sh',
      '-ec',
      'mkdir Documents .private; echo sample > Documents/one; head -c 1048576 /dev/zero > Documents/large; printf synthetic-session > .private/profile',
    )
    await assert.rejects(backup(id, file, password), /Stop this computer/)
    assert.ok(ours('container'))
    docker('container', 'rm', '-f', id)
    await backup(id, file, password)
    assert.equal((await lstat(file)).mode & 0o777, 0o600)
    await assert.rejects(backup(id, file, password), /already exists/)
    await recover(id, file, password, false)
    await assert.rejects(recover(id, file, password, true), /nonempty/)
    remove()
    volume()
    assert.ok(ours('volume'))
    await assert.rejects(recover(id, file, randomBytes(32), true), /authentication failed/)
    await assert.rejects(
      recover('runorgs-' + randomBytes(16).toString('hex'), file, password, true),
      /authentication failed/,
    )
    await recover(id, file, password, true)
    docker(
      'run',
      '--rm',
      ...isolation,
      '--mount',
      mount + ',readonly',
      '--entrypoint=/bin/sh',
      image,
      '-ec',
      'test "$(cat Documents/one)" = sample; test "$(stat -c %s Documents/large)" = 1048576; test "$(cat .private/profile)" = synthetic-session; test "$(stat -c %u .)" = 1000',
    )
    const handle = await open(file, 'r+')
    try {
      const byte = Buffer.alloc(1)
      await handle.read(byte, 0, 1, headerBytes)
      byte[0] ^= 1
      await handle.write(byte, 0, 1, headerBytes)
    } finally {
      await handle.close()
    }
    await assert.rejects(recover(id, file, password, false), /authentication failed/)
  } finally {
    if (ours('container')) docker('container', 'rm', '-f', id)
    remove()
    rmSync(testDir, { force: true, recursive: true })
  }
  console.log('Passed offline checks, encrypted backup, authentication, nonempty refusal and same-ID recovery.')
}

async function main(args) {
  const [action, id, path] = args
  if (args.length === 1 && action === 'self-test') {
    selectLocalEngine()
    return selfTest()
  }
  const usage = 'Usage: node scripts/computer-storage.mjs backup|verify|restore COMPUTER_ID ARCHIVE'
  if (args.length !== 3 || !['backup', 'restore', 'verify'].includes(action)) throw Error(usage)
  validate(id)
  if (action !== 'verify') {
    selectLocalEngine()
    offline(id)
  }
  const file = resolve(path)
  await outsideRepo(file)
  const password = await prompt(action === 'backup')
  try {
    if (action === 'backup') await backup(id, file, password)
    else await recover(id, file, password, action === 'restore')
    console.log(action + ' complete.')
  } finally {
    password.fill(0)
  }
}

process.umask(0o077)
main(process.argv.slice(2)).catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
