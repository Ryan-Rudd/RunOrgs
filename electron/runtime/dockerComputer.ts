import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const run = promisify(execFile)
const image = 'runorgs-computer:1'
const docker =
  process.platform === 'darwin' && existsSync('/Applications/Docker.app/Contents/Resources/bin/docker')
    ? '/Applications/Docker.app/Contents/Resources/bin/docker'
    : 'docker'
// Fail closed. Never fall back to runc for an operator requesting hardware isolation.
export function runtimeArgs(runtime = process.env.RUNORGS_DOCKER_RUNTIME) {
  if (!runtime) return []
  if (!['io.containerd.kata.v2', 'kata-runtime'].includes(runtime))
    throw Error('Unsupported execution runtime. Check the Kata configuration.')
  return ['--runtime', runtime]
}
const isolation = [
  '--log-driver',
  'none',
  '--network',
  'none',
  '--read-only',
  '--cap-drop',
  'ALL',
  '--security-opt',
  'no-new-privileges',
  '--pids-limit',
  '384',
  '--tmpfs',
  '/tmp:size=256m,mode=1777',
  '--shm-size',
  '256m',
]
const home = '/home/employee'
// Resolve once so switching the owner's Docker context cannot redirect a running
// viewer (including private keystrokes) to a different machine.
let engine: Promise<string> | undefined
async function localEngine() {
  if (!engine) {
    engine = run(docker, ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { timeout: 5000 })
      .then(({ stdout }) => {
        const host = stdout.trim()
        if (!/^unix:\/\/\/[^\r\n]+$/.test(host))
          throw Error('Use a local Docker socket. Connect to other execution hosts through RunOrgs with mTLS.')
        return host
      })
      .catch((error) => {
        engine = undefined
        throw error
      })
  }
  return engine
}
const mount = (name: string, path = home, ro = false) => [
  '--mount',
  'type=volume,source=' + name + ',target=' + path + (ro ? ',readonly' : ''),
]
async function cli(...args: string[]) {
  try {
    const { stdout } = await run(docker, ['--host', await localEngine(), ...args], {
      timeout: 45000,
      maxBuffer: 1024 * 1024,
      encoding: 'utf8',
    })
    return stdout.trim()
  } catch (e) {
    const msg = String((e as { stderr?: string }).stderr)
    if (/No such (volume|container|object)/i.test(msg)) throw new Missing('Computer or volume is missing.')
    if (
      /pull access denied|image .*not found|No such image/i.test(msg) ||
      (args[0] === 'image' && /No such/i.test(msg))
    )
      throw Error('Run npm run computer:build on the execution host.')
    if (/Cannot connect|connection refused/i.test(msg) || (e as NodeJS.ErrnoException).code === 'ENOENT')
      throw Error('Start Docker Desktop or Docker Engine on the execution host.')
    throw Error('Docker could not complete ' + args[0] + '. Check image, disk and resource availability.')
  }
}
class Missing extends Error {}
async function optional(...args: string[]) {
  try {
    return await cli(...args)
  } catch (e) {
    if (!(e instanceof Missing)) throw e
  }
}
export type GuestResult = {
  ready?: boolean
  image?: string
  width?: number
  height?: number
  content?: string
  rows?: string[][]
  files?: { path: string; directory: boolean; size: number; updated: number }[]
  apps?: { id: string; name: string; version: string; publisher: string; size: number }[]
}
export interface ComputerProvider {
  provision(): Promise<void>
  start(cpu: number, memory: number): Promise<void>
  stop(force?: boolean): Promise<void>
  request(q: Record<string, unknown>): Promise<GuestResult>
  snapshot(id: string): Promise<void>
  restore(id: string): Promise<void>
  deleteSnapshot(id: string): Promise<void>
  remove(snapshotIds: string[]): Promise<void>
  usage(): Promise<number>
  stats(): Promise<{ cpu: number; memory: number }>
}
export async function capacity() {
  const [cpu, memory] = (await cli('info', '--format', '{{.NCPU}} {{.MemTotal}}')).split(' ').map(Number)
  if (!cpu || !memory) throw Error('Docker resource capacity is unavailable.')
  return { cpu, memory: Math.floor((memory / 1048576) * 0.9) }
}
// Keep framebuffer capture independent of long-running LibreOffice operations.
// All input and automation share one ordered channel for takeover barriers.
class Channel {
  constructor(
    private name: string,
    private host: string,
  ) {}
  close() {
    this.host = ''
    this.pending?.reject(Error('Computer stopped.'))
    this.pending = undefined
    this.process?.stdin.end()
    this.process?.kill()
    this.process = undefined
  }
  private process?: ChildProcessWithoutNullStreams
  private pending?: { resolve: (v: GuestResult) => void; reject: (e: Error) => void }
  private tail = Promise.resolve()
  private connect() {
    if (!this.host) throw Error('Start a computer before connecting.')
    const child = spawn(
      docker,
      ['--host', this.host, 'exec', '-i', this.name, 'python3', '/opt/runorgs/command.py'],
      { stdio: 'pipe' },
    )
    this.process = child
    let buffer = ''
    const end = () => {
      if (this.process !== child) return
      this.process = undefined
      this.pending?.reject(Error('Desktop disconnected. Check the computer and reconnect.'))
      this.pending = undefined
    }
    child.on('error', end).on('close', end)
    child.stdin.on('error', end)
    child.stderr.resume()
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      if (this.process !== child) return
      buffer += chunk
      if (buffer.length > 8 * 1024 * 1024) {
        end()
        child.kill()
        return
      }
      if (!buffer.includes('\n')) return
      const pending = this.pending
      this.pending = undefined
      try {
        const result = JSON.parse(buffer)
        if (!result || typeof result !== 'object' || result.error)
          pending?.reject(
            Error(
              result?.error === 'FileExistsError'
                ? 'This file already exists. Choose another name.'
                : 'The desktop could not complete that operation. Check the file, application and permissions.',
            ),
          )
        else pending?.resolve(result)
      } catch {
        pending?.reject(Error('Invalid desktop response.'))
      }
      buffer = ''
    })
    return child
  }
  request(q: Record<string, unknown>): Promise<GuestResult> {
    const p = this.tail.then(
      () =>
        new Promise<GuestResult>((resolve, reject) => {
          const child = this.process ?? this.connect()
          const timer = setTimeout(() => {
            this.process = undefined
            child.kill()
            reject(Error('Desktop command timed out.'))
          }, 40000)
          this.pending = {
            resolve: (r) => {
              clearTimeout(timer)
              resolve(r)
            },
            reject: (e) => {
              clearTimeout(timer)
              reject(e)
            },
          }
          child.stdin.write(JSON.stringify(q) + '\n')
        }),
    )
    this.tail = p.then(
      () => {},
      () => {},
    )
    return p
  }
}
export class DockerComputer implements ComputerProvider {
  private host = ''
  private actions?: Channel
  private frames?: Channel
  constructor(readonly name: string) {
    if (!/^runorgs-[a-z0-9-]{1,90}$/.test(name)) throw Error('Invalid computer identity.')
  }
  async provision() {
    await cli('volume', 'create', '--label', 'runorgs.home', this.name)
  }
  async start(cpu: number, memory: number) {
    this.host = await localEngine()
    await cli('volume', 'inspect', this.name)
    await cli('image', 'inspect', '--format', '{{.Id}}', image)
    // Never pull an unverified image when a host has not built the recipe.
    await cli(
      'run',
      '--pull',
      'never',
      '-d',
      '--name',
      this.name,
      '--label',
      'runorgs.desktop',
      ...isolation,
      ...runtimeArgs(),
      '--memory',
      memory + 'm',
      '--memory-swap',
      memory + 'm',
      '--cpus',
      String(cpu),
      ...mount(this.name),
      image,
    )
    try {
      if (!(await this.request({ op: 'ping' })).ready) throw Error('Display did not start.')
    } catch (e) {
      await this.stop(true)
      throw e
    }
  }

  request(q: Record<string, unknown>): Promise<GuestResult> {
    if (!this.host) return Promise.reject(Error('Computer offline.'))
    const channel =
      q.op === 'frame'
        ? (this.frames ??= new Channel(this.name, this.host))
        : (this.actions ??= new Channel(this.name, this.host))
    return channel.request(q)
  }
  async stop(force = false) {
    this.host = ''
    this.frames?.close()
    this.actions?.close()
    this.frames = this.actions = undefined
    if (!force) {
      // Signal the session supervisor directly. dbus-run-session does not forward TERM.
      await optional('exec', this.name, 'touch', '/tmp/runtime/logout').catch(() => {})
      for (let i = 0; i < 12; i++) {
        if ((await optional('container', 'inspect', '--format', '{{.State.Running}}', this.name)) !== 'true') break
        await sleep(200)
      }
    }
    await optional('rm', '-f', this.name)
  }
  private point(id: string) {
    if (!/^[a-z0-9-]{1,64}$/.test(id)) throw Error('Invalid snapshot.')
    return this.name + '-point-' + id
  }
  private async copy(from: string, to: string, replace = false) {
    await cli('volume', 'inspect', from)
    // Both volumes are offline. No credential-bearing paths ever pass through the daemon.
    await cli(
      'run',
      '--pull',
      'never',
      '--rm',
      ...isolation,
      ...runtimeArgs(),
      '--cpus',
      '1',
      '--memory',
      '512m',
      ...mount(from, '/source', true),
      ...mount(to),
      '--entrypoint',
      '/bin/sh',
      image,
      '-ec',
      (replace ? 'find . -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +; ' : '') + 'cp -a /source/. .',
    )
  }
  async snapshot(id: string) {
    await this.copy(this.name, this.point(id))
  }
  async restore(id: string) {
    await this.copy(this.point(id), this.name, true)
  }
  async deleteSnapshot(id: string) {
    await optional('volume', 'rm', this.point(id))
  }
  async remove(ids: string[]) {
    for (const id of ids) await this.deleteSnapshot(id)
    await optional('volume', 'rm', this.name)
  }
  async usage() {
    const args = ['du', '-sb', home]
    const live = await optional('container', 'inspect', '--format', '{{.State.Running}}', this.name)
    if (live === 'true') return parseInt(await cli('exec', this.name, ...args))
    await cli('volume', 'inspect', this.name)
    return parseInt(
      await cli(
        'run',
        '--pull',
        'never',
        '--rm',
        ...isolation,
        ...runtimeArgs(),
        '--cpus',
        '1',
        '--memory',
        '128m',
        ...mount(this.name, home, true),
        '--entrypoint',
        'du',
        image,
        ...args.slice(1),
      ),
    )
  }
  async stats() {
    const [cpu, mem] = (
      await cli('stats', '--no-stream', '--format', '{{.CPUPerc}} {{.MemUsage}}', this.name)
    ).split(' ')
    const scale = mem?.endsWith('GiB') ? 2 ** 30 : mem?.endsWith('MiB') ? 2 ** 20 : mem?.endsWith('KiB') ? 1024 : 1
    if (!Number.isFinite(parseFloat(cpu) + parseFloat(mem))) throw Error('Computer is offline.')
    return { cpu: parseFloat(cpu), memory: Math.round(parseFloat(mem) * scale) }
  }
}
