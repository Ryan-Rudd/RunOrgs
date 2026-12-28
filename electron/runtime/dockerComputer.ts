import { GuestBrowser, type GuestBrowserAction, type GuestBrowserView } from './guestBrowser'
import {
  checkNamedArtifact,
  guestApp,
  revokeGuestApps,
  type GuestAppAction,
  type GuestAppResult,
} from './guestApps'
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { DesktopNetwork } from './desktopNetwork'
import { resizeDesktop, inspectDesktop } from './resourceDocker'
import type { NetworkPolicy, NetworkStatus } from '../../src/workstations/network'
import type { Architecture } from '../../src/workstations/planTypes'
import type { Application, ComputerStatus } from '../../src/runtime/computer'
import type { HomeManifest } from './computerRecovery'
const run = promisify(execFile)
const image = 'runorgs-computer:1'
export const docker =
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
export async function localEngine() {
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
export async function cli(...args: string[]) {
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
export async function optional(...args: string[]) {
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
  apps?: Application[]
  busy?: boolean
  background?: boolean
  unsaved?: boolean
  activeApps?: string[]
  tools?: Record<string, string>
  count?: number
  path?: string
  headless?: boolean
}
export interface ComputerProvider {
  submitLogin?(origin: string, username: string, password: string, guard: () => void): Promise<void>
  browserStep?(
    action: GuestBrowserAction,
    policies: NetworkPolicy[],
    authorize: () => void,
    signal: AbortSignal,
    context: { session: 'public' | 'employee'; taskId: string },
  ): Promise<GuestBrowserView>
  appStep?(task: string, step: GuestAppAction, authorize: () => void, capture: boolean): Promise<GuestAppResult>
  drainSteps?(): Promise<void>
  provision(): Promise<void>
  start(cpu: number, memory: number): Promise<void>
  stop(force?: boolean): Promise<void>
  request(q: Record<string, unknown>, authorize?: () => void): Promise<GuestResult>
  snapshot(id: string): Promise<HomeManifest | void>
  restore(id: string, manifest?: HomeManifest): Promise<void>
  actual?(): ComputerStatus['actual']
  resize?(cpu: number, memory: number): Promise<{ cpu: number; memory: number }>
  inspect?(): Promise<{ running: boolean; oom: number; cpu: number; memory: number }>
  setNetwork?(policies: NetworkPolicy[]): Promise<void>
  networkStatus?(): NetworkStatus
  canSleep?(): Promise<boolean>
  deleteSnapshot(id: string): Promise<void>
  remove(snapshotIds: string[]): Promise<void>
  usage(): Promise<number>
  stats(): Promise<{ cpu: number; memory: number; oom?: number; limitCpu?: number; limitMemory?: number }>
}
export async function capacity() {
  const [cpu, memory] = (await cli('info', '--format', '{{.NCPU}} {{.MemTotal}}')).split(' ').map(Number)
  if (!cpu || !memory) throw Error('Docker resource capacity is unavailable.')
  return { cpu, memory: Math.floor(memory / 1048576) }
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
  request(q: Record<string, unknown>, authorize?: () => void): Promise<GuestResult> {
    const p = this.tail.then(
      () =>
        new Promise<GuestResult>((resolve, reject) => {
          // An earlier operation may have outlived an employee/owner handoff.
          // Recheck authorization at the front of the channel, before writing.
          authorize?.()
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
    // Keep verification inside the ordered channel so the next owner input
    // cannot race the readback, even with an existing desktop image.
    const verified = p.then(async (reply) => {
      if (q.op === 'spreadsheet' || q.op === 'document') {
        await checkNamedArtifact(docker, this.host, this.name, q, () => {
          if (!this.host) throw Error('Computer stopped.')
          authorize?.()
        })
      }
      return reply
    })
    this.tail = verified.then(
      () => {},
      () => {},
    )
    return verified
  }
}
const legacyWindows = `
from Xlib import display
d=display.Display()
w=d.screen().root
p=w.get_full_property(d.intern_atom('_NET_CLIENT_LIST'),0)
busy=False
for n in p.value if p is not None else []:
    c=d.create_resource_object('window',n)
    types=c.get_full_property(d.intern_atom('_NET_WM_WINDOW_TYPE'),0)
    if not types or not any(d.get_atom_name(t) in ('_NET_WM_WINDOW_TYPE_DESKTOP','_NET_WM_WINDOW_TYPE_DOCK') for t in types.value):
        busy=True
print('busy' if busy else 'idle')
`
export type ComputerImage = { image?: string; digest?: string; headless?: boolean; network?: boolean }
export async function dockerArchitecture(): Promise<Architecture> {
  const arch = await cli('info', '--format', '{{.Architecture}}')
  if (arch === 'arm64' || arch === 'aarch64') return 'arm64'
  if (arch === 'x86_64' || arch === 'amd64') return 'amd64'
  throw Error('The computer provider needs an ARM64 or AMD64 Linux engine.')
}
export async function inspectImage(tag: string, arch: Architecture) {
  if (!/^runorgs-computer:[a-z0-9][a-z0-9.-]*$/.test(tag)) throw Error('Choose a RunOrgs computer image.')
  const [id, os, cpu, user] = (
    await cli('image', 'inspect', '--format', '{{.Id}} {{.Os}} {{.Architecture}} {{.Config.User}}', tag)
  ).split(' ')
  if (
    !/^sha256:[0-9a-f]{64}$/.test(id) ||
    os !== 'linux' ||
    arch !== cpu ||
    !['1000:1000', '1000', 'employee'].includes(user)
  )
    throw Error('A native Linux image with an unprivileged employee account is required.')
  return id
}
export class DockerComputer implements ComputerProvider {
  private browser?: GuestBrowser
  private appRunning?: Promise<GuestAppResult>
  async drainSteps() {
    revokeGuestApps(this.name)
    await Promise.all([this.browser?.drain(), this.appRunning?.catch(() => {})])
  }
  async submitLogin(...args: Parameters<GuestBrowser['submitLogin']>) {
    if (!this.browser) throw Error('Browser unavailable.')
    await this.browser.submitLogin(...args)
  }
  browserStep(...args: Parameters<NonNullable<ComputerProvider['browserStep']>>) {
    if (!this.host) throw Error('Computer offline.')
    this.browser ??= new GuestBrowser(docker, this.host, this.name)
    return this.browser.step(...args)
  }
  async appStep(task: string, step: GuestAppAction, authorize: () => void, capture: boolean) {
    if (!this.host || this.appRunning) throw Error('Desktop unavailable.')
    try {
      this.appRunning = guestApp(docker, this.host, this.name, task, step, authorize, capture)
      return await this.appRunning
    } finally {
      this.appRunning = undefined
    }
  }
  private running?: ComputerStatus['actual']
  private relay?: DesktopNetwork
  actual() {
    return this.running
  }
  resize(cpu: number, memory: number) {
    return resizeDesktop(this.name, cpu, memory)
  }
  async inspect() {
    try {
      return await inspectDesktop(this.name)
    } catch (e) {
      // A disappeared container releases its reservation. An engine outage does not.
      if (e instanceof Missing && !(await this.owned())) return { running: false, cpu: 0, memory: 0, oom: 0 }
      throw e
    }
  }
  async setNetwork(policies: NetworkPolicy[]) {
    if (!this.host) throw Error('Start the computer first.')
    if (!this.options.network && !this.relay) return
    this.relay ??= new DesktopNetwork(() =>
      spawn(
        docker,
        ['--host', this.host, 'exec', '-i', this.name, 'python3', '-I', '-u', '/opt/runorgs/network.py'],
        { stdio: 'pipe' },
      ),
    )
    await this.relay.set(policies)
  }
  networkStatus(): NetworkStatus {
    return (
      this.relay?.status() ?? {
        state: 'offline',
        active: 0,
        allowed: 0,
        denied: 0,
        detail: this.options.network ? 'Guest networking is off.' : 'This image uses an offline guest.',
      }
    )
  }
  async canSleep() {
    if (this.options.image && this.options.image !== image) {
      const state = await this.request({ op: 'health' })
      return !!state.ready && !state.busy && !state.background && !state.unsaved
    }
    // The legacy desktop has no health endpoint. Avoid closing any visible
    // user application, including an untitled document or terminal.
    const open = await cli('exec', this.name, 'python3', '-I', '-c', legacyWindows)
    return open === 'idle'
  }
  private host = ''
  private actions?: Channel
  private frames?: Channel
  constructor(
    readonly name: string,
    readonly options: ComputerImage = {},
  ) {
    if (!/^runorgs-[a-z0-9-]{1,90}$/.test(name)) throw Error('Invalid computer identity.')
  }
  private async volume() {
    const { checkedVolume } = await import('./computerRecovery')
    return checkedVolume(this.name, 'runorgs.home')
  }
  async provision() {
    if (await this.volume()) return
    await cli('volume', 'create', '--label', 'runorgs.home', this.name)
    if (!(await this.volume())) throw Error('Could not verify the private home volume.')
  }
  private async owned() {
    const raw = await optional(
      'container',
      'inspect',
      '--format',
      '{{json .Config.Labels}}|{{json .Mounts}}|{{.Image}}|{{.State.Running}}|{{.Id}}',
      this.name,
    )
    if (!raw) return
    const [labels, mounts, digest, running, id] = raw.split('|')
    if (
      !Object.hasOwn(JSON.parse(labels) ?? {}, 'runorgs.desktop') ||
      !JSON.parse(mounts).some(
        (m: { Name: string; Destination: string }) => m.Name === this.name && m.Destination === home,
      ) ||
      !/^[a-f0-9]{64}$/.test(id)
    )
      throw Error('Unexpected computer identity. Review Docker before continuing.')
    return { id, digest, running: running === 'true' }
  }
  async reconnect() {
    const current = await this.owned()
    if (!current?.running) return false
    const tag = this.options.image || image
    const arch = await dockerArchitecture()
    if (!(await this.volume()) || current.digest !== (this.options.digest ?? (await inspectImage(tag, arch))))
      throw Error('The running computer no longer matches its approved environment.')
    this.host = await localEngine()
    if (!(await this.request({ op: 'ping' })).ready) throw Error('Computer is still starting. Retry repair.')
    this.running = { image: tag, digest: current.digest, arch }
    return true
  }
  async start(cpu: number, memory: number) {
    const t = Date.now()
    this.host = await localEngine()
    if (!(await this.volume())) throw Error('Missing home volume. Restore from backup before starting.')
    const tag = this.options.image || image
    const arch = await dockerArchitecture()
    const digest = await inspectImage(tag, arch)
    if (this.options.digest && digest !== this.options.digest)
      throw Error('The computer image changed. Review the new version in Computers before starting.')
    if (
      !Number.isFinite(cpu) ||
      cpu < 0.5 ||
      cpu > 16 ||
      !Number.isInteger(memory) ||
      memory < 512 ||
      memory > 16384
    )
      throw Error('Invalid computer limits.')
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
      '--user',
      '1000:1000',
      ...mount(this.name),
      digest,
    )
    try {
      if (!(await this.request({ op: 'ping' })).ready)
        throw Error('The computer did not respond to its readiness check.')
      this.running = { image: tag, digest, arch, startedAt: Date.now(), startupMs: Date.now() - t }
    } catch (e) {
      await this.stop(true)
      throw e
    }
  }

  request(q: Record<string, unknown>, authorize?: () => void): Promise<GuestResult> {
    if (!this.host) return Promise.reject(Error('Computer offline.'))
    const channel =
      q.op === 'frame'
        ? (this.frames ??= new Channel(this.name, this.host))
        : (this.actions ??= new Channel(this.name, this.host))
    return channel.request(q, authorize)
  }
  async stop(force = false) {
    revokeGuestApps(this.name)
    this.browser?.close()
    this.browser = undefined
    this.relay?.close()
    this.relay = undefined
    this.running = undefined
    this.host = ''
    this.frames?.close()
    this.actions?.close()
    this.frames = this.actions = undefined
    const current = await this.owned()
    if (!current) return
    if (!force) {
      // Signal the session supervisor directly. dbus-run-session does not forward TERM.
      await optional('exec', current.id, 'touch', '/tmp/runtime/logout').catch(() => {})
      for (let i = 0; i < 12; i++) {
        if ((await optional('container', 'inspect', '--format', '{{.State.Running}}', this.name)) !== 'true') break
        await sleep(200)
      }
    }
    await optional('rm', '-f', current.id)
  }
  async snapshot(id: string): Promise<HomeManifest> {
    const { verifiedSnapshot } = await import('./computerRecovery')
    return verifiedSnapshot(this.name, id)
  }
  async restore(id: string, manifest?: HomeManifest) {
    const { verifiedRestore } = await import('./computerRecovery')
    await verifiedRestore(this.name, id, manifest)
  }
  async deleteSnapshot(id: string) {
    const { deletePoint } = await import('./computerRecovery')
    await deletePoint(this.name, id)
  }
  async remove(ids: string[]) {
    for (const id of ids) await this.deleteSnapshot(id)
    if (await this.volume()) await cli('volume', 'rm', this.name)
  }
  async usage() {
    const args = ['du', '-sb', home]
    const live = await optional('container', 'inspect', '--format', '{{.State.Running}}', this.name)
    if (live === 'true') return parseInt(await cli('exec', this.name, ...args))
    if (!(await this.volume())) throw Error('Missing home volume.')
    const { maintenanceImage } = await import('./computerRecovery')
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
        await maintenanceImage(),
        ...args.slice(1),
      ),
    )
  }
  async stats() {
    const [raw, limits] = await Promise.all([
      cli('stats', '--no-stream', '--format', '{{.CPUPerc}} {{.MemUsage}}', this.name),
      this.inspect(),
    ])
    if (!limits.running) throw Error(limits.oom ? 'The computer ran out of memory.' : 'Computer is offline.')
    const [cpu, mem] = raw.split(' ')
    const scale = mem?.endsWith('GiB') ? 2 ** 30 : mem?.endsWith('MiB') ? 2 ** 20 : mem?.endsWith('KiB') ? 1024 : 1
    if (!Number.isFinite(parseFloat(cpu) + parseFloat(mem))) throw Error('Computer is offline.')
    return {
      cpu: parseFloat(cpu),
      memory: Math.round(parseFloat(mem) * scale),
      oom: limits.oom,
      limitCpu: limits.cpu,
      limitMemory: limits.memory,
    }
  }
}
