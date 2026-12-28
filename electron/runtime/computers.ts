import { randomUUID, createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { basename } from 'node:path'
import { z } from 'zod'
import type {
  ComputerCommand,
  ComputerStatus,
  ComputerResult,
  Hardware,
  ComputerLimits,
} from '../../src/runtime/computer'
import type { Employee } from '../../src/model'
import { desktopEnabled, type DesktopContext, type DesktopOperations } from './actions'
import { capacity, DockerComputer, type ComputerProvider, type GuestResult } from './dockerComputer'
import { CompanyDrive, maxDriveBytes } from './drive'
import type { Coordinator } from './coordinator'
import type { ExecutionOrg } from './types'

const gib = 2 ** 30
const identity = z.string().min(1).max(512)
const args = z.object({ orgId: identity, employeeId: identity, op: z.string() }).loose()
const limitsSchema = z.strictObject({
  active: z.int().min(1).max(64),
  cpu: z.int().min(1).max(256),
  memory: z.int().min(512).max(1048576),
  storage: z.int().min(1).max(1024),
})
const hardwareSchema = z.strictObject({
  mode: z.enum(['none', 'automatic', 'always']),
  cpu: z.int().min(1).max(16),
  memory: z.int().min(512).max(16384),
  storage: z.int().min(1).max(1024),
  idleMinutes: z.int().min(1).max(1440),
  priority: z.int().min(0).max(10),
})
const paths = z
  .string()
  .max(512)
  .refine(
    (s) =>
      s === '' ||
      (/^(Desktop|Documents|Downloads|Pictures|Projects|Shared|Work)(\/|$)/.test(s) &&
        s.split('/').every((p) => p && !p.startsWith('.') && !/[\\\p{Cc}]/u.test(p))),
  )
const bytes = z
  .base64()
  .max(4 * Math.ceil(maxDriveBytes / 3))
  .refine((s) => Buffer.byteLength(s, 'base64') <= maxDriveBytes)
const input = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: z.string().min(1).max(1024) }),
  z.object({ kind: z.literal('key'), key: z.string().regex(/^[A-Za-z0-9_+]{1,80}$/) }),
  z.object({
    kind: z.enum(['move', 'down', 'up', 'click', 'scroll']),
    x: z.int().min(0).max(1279),
    y: z.int().min(0).max(799),
    button: z.int().min(1).max(7).optional(),
  }),
])
const defaults: ComputerLimits = { active: 2, cpu: 4, memory: 4096, storage: 100 }
function preset(e: Employee): Hardware {
  const profile = e.profile
  const presets = { micro: [1, 1024], standard: [2, 2048], professional: [2, 4096], developer: [4, 8192] }
  const key = profile?.desktopPreset
  const [cpu, memory] = key && Object.hasOwn(presets, key) ? presets[key] : presets.standard
  return {
    mode: profile?.desktopMode === 'none' ? 'none' : profile?.desktopMode === 'always' ? 'always' : 'automatic',
    cpu,
    memory,
    storage: 10,
    idleMinutes: 10,
    priority: 5,
  }
}
type Saved = Pick<ComputerStatus, 'hardware' | 'storage' | 'snapshots' | 'activity' | 'paused' | 'private'> & {
  provisioned: boolean
  active: boolean
  terminated: boolean
  configured?: boolean
  usage?: ComputerStatus['usage']
  meteredAt?: number
}
type Machine = {
  org: string
  employee: string
  key: string
  device: ComputerProvider
  saved: Saved
  state: ComputerStatus['state']
  error?: string
  running: boolean
  reserved: boolean
  busy: boolean
  hold: boolean
  touched: number
  queued?: number
  sampling?: boolean
  cpu: number
  memory: number
  lease?: string
  expires: number
  last?: { image: string; at: number }
  generation: number
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Computer unavailable.')
const hash = (...ids: string[]) =>
  'runorgs-' + createHash('sha256').update(JSON.stringify(ids)).digest('hex').slice(0, 32)
const changed = 'Desktop access changed. Review the current computer before continuing.'
export class Computers implements DesktopOperations {
  private machines = new Map<string, Machine>()
  private timer?: NodeJS.Timeout
  private dispatching = false
  private closing = false
  private namespace = ''
  private driveStore?: CompanyDrive
  constructor(
    private coordinator: () => Coordinator,
    private provider: (key: string) => ComputerProvider = (key) => new DockerComputer(key),
    private resources = capacity,
  ) {}
  private get ledger() {
    return this.coordinator().ledger
  }
  get drive() {
    return (this.driveStore ??= new CompanyDrive(this.ledger.db))
  }
  private key(org: string, employee: string) {
    if (!this.namespace) {
      this.namespace = this.ledger.get('desktopNamespace', '')
      if (!this.namespace) this.ledger.set('desktopNamespace', (this.namespace = randomUUID()))
    }
    return hash(this.namespace, org, employee)
  }
  private limits(org: string) {
    return this.ledger.get<ComputerLimits>('computers:' + org, defaults)
  }
  private machine(org: string, e: Employee) {
    const key = this.key(org, e.id)
    let m = this.machines.get(key)
    if (m) return m
    const saved = this.ledger.get<Saved>('home:' + key, {
      hardware: preset(e),
      provisioned: false,
      active: false,
      terminated: false,
      storage: 0,
      snapshots: [],
      activity: [],
      paused: false,
      private: false,
    })
    m = {
      key,
      org,
      employee: e.id,
      device: this.provider(key),
      saved,
      state: saved.terminated ? 'Terminated' : saved.provisioned ? 'Stopped' : 'Unprovisioned',
      running: false,
      reserved: false,
      hold: false,
      busy: false,
      cpu: 0,
      memory: 0,
      expires: 0,
      touched: Date.now(),
      generation: 0,
    }
    this.machines.set(key, m)
    if (saved.active) {
      m.reserved = true
      m.saved.paused = true
      void this.stop(m, true).catch(() => {})
    }
    return m
  }
  private persist(m: Machine, detail?: string) {
    if (detail) {
      m.saved.activity = [{ at: Date.now(), detail }, ...m.saved.activity].slice(0, 50)
      this.ledger.log(m.org, 'Computer', detail + ' · ' + m.employee)
    }
    this.ledger.set('home:' + m.key, m.saved)
  }
  private expire(m: Machine) {
    if (m.lease && m.expires <= Date.now()) {
      m.lease = undefined
      m.saved.paused = true
      this.persist(m, 'Owner disconnected. Input remains paused.')
    }
  }
  private working(m: Machine) {
    return !!this.ledger.db
      .prepare("SELECT 1 FROM job WHERE org=? AND employee=? AND state='running' LIMIT 1")
      .get(m.org, m.employee)
  }
  private usage(m: Machine) {
    const { hardware, usage, meteredAt } = m.saved
    const seconds = meteredAt ? Math.max(0, Math.floor((Date.now() - meteredAt) / 1000)) : 0
    return {
      seconds: (usage?.seconds ?? 0) + seconds,
      cpuSeconds: (usage?.cpuSeconds ?? 0) + seconds * hardware.cpu,
      memoryMiBSeconds: (usage?.memoryMiBSeconds ?? 0) + seconds * hardware.memory,
    }
  }
  private status(m: Machine): ComputerStatus {
    this.expire(m)
    const s = m.saved
    const state =
      !m.running || m.state === 'Stopping'
        ? m.state
        : m.lease
          ? 'Owner controlling'
          : s.paused
            ? 'Paused'
            : m.hold || this.working(m)
              ? 'Working'
              : Date.now() - m.touched < 5000
                ? 'Ready'
                : 'Idle'
    return {
      employeeId: m.employee,
      container: m.key,
      usage: this.usage(m),
      state,
      running: m.running,
      private: s.private,
      paused: s.paused,
      error: m.error,
      cpu: m.cpu,
      memory: m.memory,
      storage: s.storage,
      provider: process.env.RUNORGS_DOCKER_RUNTIME ? 'Kata' : 'Docker',
      hardware: s.hardware,
      limits: this.limits(m.org),
      snapshots: s.snapshots,
      activity: s.activity,
      lastFrame: m.last?.at,
    }
  }
  private valid(m: Machine) {
    const { o, e } = this.coordinator().authorize(m.org, m.employee)
    if (this.closing || !desktopEnabled(o, e) || m.saved.hardware.mode === 'none' || m.saved.terminated)
      throw Error('Enable this employee’s Linux desktop first.')
    return { o, e }
  }
  private ready(m: Machine) {
    this.valid(m)
    if (!m.running || m.state === 'Stopping') throw Error('Wake the computer first.')
  }
  private owner(m: Machine, lease?: string) {
    this.expire(m)
    this.ready(m)
    if (!lease || !m.lease || lease !== m.lease) throw Error('Take control to send input.')
    m.touched = Date.now()
    m.expires = m.touched + 45000
  }
  private idle(m: Machine) {
    return (
      m.running &&
      !m.lease &&
      !m.busy &&
      !m.hold &&
      !m.saved.paused &&
      m.saved.hardware.mode !== 'always' &&
      !this.working(m)
    )
  }
  private failed(m: Machine, e: unknown) {
    m.state = 'Error'
    m.error = message(e)
    m.queued = undefined
  }
  private async provision(m: Machine) {
    if (m.saved.provisioned) return
    this.valid(m)
    m.state = 'Provisioning'
    await m.device.provision()
    m.saved.provisioned = true
    m.state = 'Stopped'
    this.persist(m, 'Provisioned private home')
  }
  private queue(m: Machine) {
    this.valid(m)
    if (m.running || m.busy || m.reserved || m.queued) return
    m.error = undefined
    m.queued = Date.now()
    m.state = 'Waiting for resources'
    void this.dispatch()
  }
  private async dispatch() {
    if (this.dispatching || this.closing) return
    this.dispatching = true
    try {
      const entries = [...this.machines.values()]
      const waiting = entries
        .filter((m) => m.queued)
        .sort((a, b) => b.saved.hardware.priority - a.saved.hardware.priority || a.queued! - b.queued!)
      if (!waiting.length) return
      let host
      try {
        host = await this.resources()
      } catch (e) {
        for (const m of waiting) this.failed(m, e)
        return
      }
      for (const m of waiting) {
        if (!m.queued || m.busy) continue
        try {
          this.valid(m)
          const h = m.saved.hardware,
            l = this.limits(m.org)
          if (h.cpu > Math.min(host.cpu, l.cpu) || h.memory > Math.min(host.memory, l.memory))
            throw Error('Reduce the computer size or raise the execution host limits.')
          if (
            m.saved.storage >= h.storage * gib ||
            entries.filter((a) => a.org === m.org).reduce((n, a) => n + a.saved.storage, 0) >= l.storage * gib
          )
            throw Error('Computer storage limit reached. Free space or increase the limit.')
          const all = entries.filter((a) => a.reserved),
            org = all.filter((a) => a.org === m.org)
          const full = (list: Machine[], cap: { cpu: number; memory: number }) =>
            list.reduce((n, a) => n + a.saved.hardware.cpu, h.cpu) > cap.cpu ||
            list.reduce((n, a) => n + a.saved.hardware.memory, h.memory) > cap.memory
          const local = org.length >= l.active || full(org, l)
          if (local || full(all, host)) {
            const reclaim = (local ? org : all)
              .filter(
                (a) =>
                  this.idle(a) && Date.now() - a.touched > Math.min(60000 * a.saved.hardware.idleMinutes, 30000),
              )
              .sort((a, b) => a.touched - b.touched)[0]
            if (reclaim) void this.stop(reclaim).catch(() => {})
            continue
          }
          m.queued = undefined
          m.reserved = true
          void this.start(m)
        } catch (e) {
          this.failed(m, e)
        }
      }
    } finally {
      this.dispatching = false
    }
  }
  private async start(m: Machine) {
    m.busy = true
    const generation = m.generation
    try {
      await this.provision(m)
      if (m.generation !== generation) throw Error(changed)
      this.valid(m)
      m.state = 'Starting'
      m.saved.active = true
      this.persist(m)
      const h = m.saved.hardware
      await m.device.start(h.cpu, h.memory)
      this.valid(m)
      if (m.generation !== generation) throw Error(changed)
      m.saved.meteredAt = Date.now()
      m.running = true
      m.state = 'Ready'
      m.touched = Date.now()
      this.persist(m, 'Started Linux desktop')
    } catch (e) {
      try {
        if (m.saved.active) await m.device.stop(true)
        m.reserved = m.saved.active = false
      } catch {
        /* Keep reservation until force stop succeeds. */
      }
      this.failed(m, e)
      this.persist(m, 'Could not start desktop')
    } finally {
      m.busy = false
    }
  }
  private async stop(m: Machine, force = false) {
    m.queued = undefined
    m.generation++
    m.lease = undefined
    if (!m.reserved) {
      if (m.state === 'Waiting for resources') m.state = m.saved.provisioned ? 'Stopped' : 'Unprovisioned'
      return
    }
    if (m.busy) {
      if (!force) throw Error('Wait for the current computer operation.')
      if (m.state === 'Starting' || m.running) await m.device.stop(true)
      return
    }
    m.busy = true
    m.state = 'Stopping'
    try {
      // Do not retain a private session or let a slow preview delay emergency shutdown.
      if (!force && !this.closing && !m.saved.private && m.running) {
        const preview = await Promise.race([
          m.device.request({ op: 'frame', width: 360, quality: 45 }).catch(() => undefined),
          sleep(600).then(() => undefined),
        ])
        if (preview?.image?.startsWith('/9j/') && preview.image.length < 500000)
          m.last = { image: preview.image, at: Date.now() }
      }
      await m.device.stop(force)
      m.saved.usage = this.usage(m)
      delete m.saved.meteredAt
      m.saved.active = m.reserved = m.running = false
      m.cpu = m.memory = 0
      m.state = 'Stopped'
      m.error = undefined
      this.persist(m, force ? 'Forced shutdown' : 'Stopped desktop')
      if (!force && !this.closing) {
        m.saved.storage = await m.device.usage()
        if (
          m.saved.snapshots.length < 12 &&
          !m.saved.private &&
          !m.saved.snapshots.some((p) => p.auto && p.at > Date.now() - 86400000)
        )
          await this.snapshot(m, true)
        this.persist(m)
      }
    } catch (e) {
      this.failed(m, e)
      throw e
    } finally {
      m.busy = false
    }
  }
  private async snapshot(m: Machine, auto: boolean) {
    if (m.saved.snapshots.length >= 12) throw Error('Remove an older snapshot first.')
    const id = randomUUID()
    await m.device.snapshot(id)
    m.saved.snapshots.unshift({ id, at: Date.now(), auto })
    this.persist(m, auto ? 'Automatic snapshot' : 'Created snapshot')
    for (const old of m.saved.snapshots.filter((p) => p.auto).slice(2)) {
      await m.device.deleteSnapshot(old.id)
      m.saved.snapshots = m.saved.snapshots.filter((p) => p.id !== old.id)
      this.persist(m)
    }
  }

  private async sample(m: Machine) {
    if (m.sampling || !m.running || m.busy) return
    m.sampling = true
    const generation = m.generation
    try {
      const [stats, used] = await Promise.all([m.device.stats(), m.device.usage()])
      if (this.closing || !m.running || generation !== m.generation) return
      m.cpu = stats.cpu
      m.memory = stats.memory
      m.saved.storage = used
      const sum = [...this.machines.values()]
        .filter((a) => a.org === m.org)
        .reduce((n, a) => n + a.saved.storage, 0)
      if (used > m.saved.hardware.storage * gib || sum > this.limits(m.org).storage * gib) {
        await this.stop(m, true)
        this.failed(m, Error('Storage limit reached. Increase the limit before restarting.'))
      }
    } catch (e) {
      if (!this.closing && m.running && m.generation === generation) {
        await this.stop(m, true).catch(() => {})
        this.failed(m, e)
      }
    } finally {
      m.sampling = false
    }
  }
  sync(orgs: ExecutionOrg[]) {
    const enabled = new Set<string>()
    for (const o of orgs) {
      for (const e of o.employees) {
        if (e.archived || o.settings.employeeDesktop !== true) continue
        const m = this.machine(o.id, e)
        if (!m.saved.configured && !m.reserved && !m.busy) m.saved.hardware = preset(e)
        if (
          !desktopEnabled(o, e) ||
          o.paused ||
          e.paused ||
          m.saved.hardware.mode === 'none' ||
          this.ledger.get('halt:' + o.id, false)
        )
          continue
        enabled.add(m.key)
        if (m.saved.hardware.mode === 'always' && !m.saved.terminated && !m.error) this.queue(m)
      }
    }
    for (const m of this.machines.values())
      if (!enabled.has(m.key) && (m.queued || m.reserved)) void this.stop(m, true).catch(() => {})
    if (!this.timer)
      this.timer = setInterval(() => {
        for (const m of this.machines.values()) {
          if (!m.running) continue
          this.expire(m)
          if (this.idle(m) && Date.now() - m.touched > m.saved.hardware.idleMinutes * 60000)
            void this.stop(m).catch(() => {})
          else void this.sample(m)
        }
        void this.dispatch()
      }, 5000).unref()
  }
  async halt(org?: string, force = true) {
    const machines = [...this.machines.values()].filter((m) => !org || m.org === org)
    const results = await Promise.allSettled(machines.map((m) => this.stop(m, force)))
    if (results.some((r) => r.status === 'rejected'))
      throw Error('Dispatch paused. Check Docker for computers that could not be stopped.')
  }
  async close() {
    this.closing = true
    clearInterval(this.timer)
    await this.halt(undefined, false).catch(() => {})
    for (let i = 0; i < 50 && [...this.machines.values()].some((m) => m.busy); i++) await sleep(80)
  }
  driveRequest(data: unknown) {
    const { orgId, request, actor } = z
      .strictObject({ orgId: identity, request: z.unknown(), actor: identity.optional() })
      .parse(data)
    if (!this.ledger.get<string[]>('enabled', []).includes(orgId))
      throw Error('Company is not enabled for Hermes.')
    const org = actor ? this.coordinator().authorize(orgId, actor).o : this.ledger.org(orgId)
    return this.drive.request(org, actor ?? null, request)
  }
  async privateInput(data: unknown) {
    const { orgId, employeeId, lease, password } = z
      .strictObject({
        orgId: identity,
        employeeId: identity,
        lease: z.uuid(),
        password: z
          .string()
          .min(1)
          .max(1024)
          .regex(/^[^\p{Cc}]+$/u),
      })
      .parse(data)
    const m = this.machine(orgId, this.coordinator().authorize(orgId, employeeId).e)
    this.owner(m, lease)
    if (!m.saved.private) throw Error('Private input mode is required.')
    await m.device.request({ op: 'input', kind: 'text', text: password })
    return { ok: true }
  }
  private checkFiles(m: Machine) {
    if (this.valid(m).e.permissions?.files === false) throw Error('File access is suspended.')
  }
  async request(data: unknown): Promise<ComputerResult> {
    const { orgId, employeeId } = args.parse(data)
    const q = data as ComputerCommand
    const { o, e } = this.coordinator().authorize(orgId, employeeId, true)
    const m = this.machine(orgId, e)
    const s = m.saved
    const result = (extra: Partial<ComputerResult> = {}): ComputerResult => ({ ...extra, status: this.status(m) })
    this.expire(m)
    switch (q.op) {
      case 'status':
        return result()
      case 'stop':
      case 'forceStop':
        await this.stop(m, q.op === 'forceStop')
        return result()
      case 'limits': {
        const next = limitsSchema.parse(q.limits)
        const active = [...this.machines.values()].filter((a) => a.org === orgId && a.reserved)
        if (
          active.length > next.active ||
          active.reduce((n, a) => n + a.saved.hardware.cpu, 0) > next.cpu ||
          active.reduce((n, a) => n + a.saved.hardware.memory, 0) > next.memory
        )
          throw Error('Stop computers before reducing limits below current allocations.')
        this.ledger.set('computers:' + orgId, next)
        this.persist(m, 'Updated company resource limits')
        return result()
      }
      case 'configure':
        if (m.reserved || m.busy || m.queued) throw Error('Stop the computer before changing its configuration.')
        s.hardware = hardwareSchema.parse(q.hardware)
        s.configured = true
        this.persist(m, 'Updated hardware and lifecycle preferences')
        if (s.hardware.mode === 'always') this.queue(m)
        return result()
      case 'terminate':
        if (m.reserved || m.busy || m.queued || q.confirm !== e.name)
          throw Error('Stop the computer and confirm the employee name first.')
        m.busy = true
        try {
          await m.device.remove(s.snapshots.map((p) => p.id))
          s.snapshots = []
          s.terminated = true
          s.provisioned = false
          s.storage = 0
          m.state = 'Terminated'
          m.last = undefined
          this.persist(m, 'Removed the home volume and restore points')
        } finally {
          m.busy = false
        }
        return result()
      case 'duplicate': {
        const target = this.machine(orgId, this.coordinator().authorize(orgId, identity.parse(q.target)).e)
        if (target.saved.provisioned || target.busy || target.queued || target.reserved || target.saved.terminated)
          throw Error('Choose an employee without a computer.')
        target.saved.hardware = { ...s.hardware, mode: 'automatic' }
        target.saved.configured = true
        this.persist(target, 'Copied hardware settings to a clean computer')
        await this.request({ orgId, employeeId: target.employee, op: 'provision' })
        return result()
      }
    }
    if (o.settings.employeeDesktop !== true) throw Error('Enable Linux desktops in company settings first.')
    this.valid(m)
    switch (q.op) {
      case 'wake':
        this.queue(m)
        return result()
      case 'restart':
        await this.stop(m)
        this.queue(m)
        return result()
      case 'provision':
      case 'snapshot':
      case 'restore':
      case 'deleteSnapshot': {
        if (m.reserved || m.busy || m.queued) throw Error('Stop the computer before storage maintenance.')
        m.busy = true
        try {
          if (q.op === 'provision') await this.provision(m)
          else {
            if (!s.provisioned) throw Error('Provision a computer first.')
            m.state = q.op === 'restore' ? 'Restoring' : 'Maintenance'
            if (q.op === 'snapshot') await this.snapshot(m, false)
            else {
              if (!('id' in q) || !s.snapshots.some((p) => p.id === q.id)) throw Error('Unknown restore point.')
              if (q.op === 'restore') {
                // Keep a separate recovery point until replacement and usage verification succeed.
                await this.snapshot(m, false)
                await m.device.restore(q.id)
                m.last = undefined
                s.storage = await m.device.usage()
                this.persist(m, 'Restored snapshot')
              } else {
                await m.device.deleteSnapshot(q.id)
                s.snapshots = s.snapshots.filter((p) => p.id !== q.id)
                this.persist(m, 'Removed snapshot')
              }
            }
          }
          m.state = 'Stopped'
          m.error = undefined
        } catch (e) {
          this.failed(m, e)
          throw e
        } finally {
          m.busy = false
        }
        return result()
      }
      case 'frame': {
        if (s.private) this.owner(m, q.lease)
        if (!m.running) return result(m.last ? { ...m.last, width: 1280, height: 800 } : {})
        this.ready(m)
        const width = z
            .int()
            .min(160)
            .max(1280)
            .parse(q.width ?? 1280),
          quality = z
            .int()
            .min(25)
            .max(95)
            .parse(q.quality ?? 70)
        const generation = m.generation
        const { image } = await m.device.request({ op: 'frame', width, quality })
        if (m.generation !== generation || !image || image.length > 4000000 || !image.startsWith('/9j/'))
          throw Error('Frame unavailable.')
        if (s.private) this.owner(m, q.lease)
        const at = Date.now()
        if (!s.private && width <= 480) m.last = { image, at }
        return result({ image, width: 1280, height: 800, at })
      }
      case 'pause':
        this.ready(m)
        if (m.lease) throw Error('An owner has control. Automation is already paused.')
        s.paused = true
        m.lease = undefined
        m.generation++
        this.persist(m, 'Paused automation')
        return result()
      case 'take': {
        this.ready(m)
        if (m.lease) throw Error('Another owner viewer has control.')
        s.paused = true
        m.lease = randomUUID()
        const generation = ++m.generation
        m.expires = Date.now() + 45000
        this.persist(m, 'Paused input for owner takeover')
        try {
          const pong = await m.device.request({ op: 'ping' })
          if (m.generation !== generation || !pong.ready) throw Error(changed)
          this.ready(m)
        } catch (e) {
          if (generation === m.generation) m.lease = undefined
          throw e
        }
        this.persist(m, 'Owner took control')
        return result({ lease: m.lease })
      }
      case 'private':
        this.owner(m, q.lease)
        s.private = z.boolean().parse(q.enabled)
        m.last = undefined
        m.generation++
        this.persist(m, s.private ? 'Entered private input' : 'Left private input')
        return result()
      case 'heartbeat':
        this.owner(m, q.lease)
        return result()
      case 'continue':
      case 'return': {
        this.ready(m)
        if (q.op === 'return') this.owner(m, q.lease)
        else if (m.lease || s.private || !s.paused) throw Error('Reconcile the owner session first.')
        const generation = m.generation
        const pong = await m.device.request({ op: 'ping' })
        if (generation !== m.generation || !pong.ready) throw Error(changed)
        if (q.op === 'return') this.owner(m, q.lease)
        s.paused = s.private = false
        m.lease = undefined
        m.touched = Date.now()
        m.generation++
        this.persist(m, 'Returned control. Rechecking the current task.')
        this.coordinator().desktopReturned(orgId, employeeId)
        return result()
      }
      case 'input':
        this.owner(m, q.lease)
        await m.device.request({ op: 'input', ...input.parse(q) })
        return result()
      case 'apps': {
        this.ready(m)
        const { apps } = await m.device.request({ op: 'apps' })
        return result({ apps })
      }
      case 'installApp':
      case 'removeApp':
      case 'app': {
        this.owner(m, q.lease)
        if (q.app === 'browser' && e.permissions?.browse === false) throw Error('Browser access is suspended.')
        const app = z
          .string()
          .regex(/^[a-z0-9-]{1,30}$/)
          .parse(q.app)
        await m.device.request({ op: q.op, app })
        if (q.op !== 'app') this.persist(m, (q.op === 'installApp' ? 'Installed ' : 'Removed ') + app)
        return result()
      }
      case 'list':
      case 'read':
      case 'write':
      case 'open': {
        this.ready(m)
        this.checkFiles(m)
        if (s.private) throw Error('Leave private input before accessing files.')
        if (q.op === 'open' && (m.lease || m.hold || this.working(m))) this.owner(m, q.lease)
        const path = paths.parse(q.path)
        if (q.op !== 'list' && !path) throw Error('Choose a file first.')
        const reply = await m.device.request({
          op: q.op,
          path,
          ...(q.op === 'write' ? { content: bytes.parse(q.content) } : {}),
        })
        if (s.private) throw Error(changed)
        if (q.op === 'write') this.persist(m, 'Uploaded a file to the computer')
        m.touched = Date.now()
        return result({ files: reply.files, content: reply.content })
      }
      default:
        throw Error('Unknown computer request.')
    }
  }

  isBlocked(ctx: DesktopContext) {
    const m = this.machines.get(this.key(ctx.orgId, ctx.employeeId))
    return !!(m?.saved.paused || m?.saved.private || m?.saved.terminated || m?.saved.hardware.mode === 'none')
  }
  private async work<T>(
    ctx: DesktopContext,
    operation: (run: (q: Record<string, unknown>) => Promise<GuestResult>) => Promise<T>,
    browser = false,
  ): Promise<T> {
    const { orgId, employeeId, signal } = ctx
    const m = this.machine(orgId, this.coordinator().authorize(orgId, employeeId).e)
    const generation = m.generation
    const guard = () => {
      signal.throwIfAborted()
      const { e } = this.valid(m)
      if (
        generation !== m.generation ||
        this.isBlocked(ctx) ||
        m.state === 'Stopping' ||
        (browser && e.permissions?.browse === false)
      )
        throw Error(changed)
      this.checkFiles(m)
    }
    guard()
    if (m.hold) throw Error('Another task has the desktop.')
    m.hold = true
    try {
      this.queue(m)
      while (!m.running) {
        guard()
        if (m.error || (!m.queued && !m.reserved)) throw Error(m.error || 'Computer unavailable.')
        await sleep(120, undefined, { signal })
      }
      const result = await operation(async (q) => {
        guard()
        const reply = await m.device.request(q)
        guard()
        return reply
      })
      guard()
      return result
    } finally {
      if (signal.aborted && m.queued) {
        m.queued = undefined
        m.state = m.saved.provisioned ? 'Stopped' : 'Unprovisioned'
      }
      m.hold = false
      m.touched = Date.now()
    }
  }
  async page(ctx: DesktopContext, url: string, text: string) {
    const escape = (value: string) =>
      value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const html =
      '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>Approved reader</title><style>body{margin:8vh auto;max-width:42rem;font:18px/1.6 sans-serif;background:#f8f9fa;color:#182331}small{color:#547077}article{white-space:pre-wrap;overflow-wrap:anywhere}</style><small>RunOrgs · Approved offline copy</small><h2>' +
      escape(url) +
      '</h2><article>' +
      escape(text) +
      '</article>'
    const path = 'Work/Research-' + randomUUID() + '.html'
    await this.work(
      ctx,
      async (run) => {
        await run({ op: 'write', path, content: Buffer.from(html).toString('base64') })
        await run({ op: 'open', path })
      },
      true,
    )
  }
  spreadsheet(ctx: DesktopContext, name: string, rows: string[][]) {
    return this.work(ctx, async (run) => {
      const id = paths.parse('Documents/' + name)
      await run({ op: 'spreadsheet', name: id, rows })
      return { id }
    })
  }
  read(ctx: DesktopContext, id: string) {
    return this.work(ctx, async (run) => (await run({ op: 'readSheet', name: paths.parse(id) })).rows ?? [])
  }
  share(ctx: DesktopContext, id: string, toEmployeeId: string, expectedRows: string[][]) {
    return this.work(ctx, async (run) => {
      const { orgId, employeeId } = ctx
      const path = paths.parse(id)
      const { rows } = await run({ op: 'readSheet', name: path })
      if (JSON.stringify(rows) !== JSON.stringify(expectedRows))
        throw Error('The spreadsheet changed. Review before sharing.')
      const content = bytes.parse((await run({ op: 'read', path })).content)
      const { o, e } = this.coordinator().authorize(orgId, toEmployeeId)
      if (e.permissions?.files === false || !desktopEnabled(o, e)) throw Error('Recipient cannot open this file.')
      return this.ledger.atomic(() => {
        const file = this.drive.request(o, employeeId, { action: 'put', name: basename(id), content }).file!
        this.drive.request(o, employeeId, {
          action: 'grant',
          id: file.id,
          scope: 'employee',
          target: toEmployeeId,
          permissions: ['view'],
        })
        return { id: file.id }
      })
    })
  }
  open(ctx: DesktopContext, id: string) {
    return this.work(ctx, async (run) => {
      const { o } = this.coordinator().authorize(ctx.orgId, ctx.employeeId)
      const { file, content } = this.drive.request(o, ctx.employeeId, { action: 'read', id })
      if (!file || file.version !== 1 || !file.name.endsWith('.ods'))
        throw Error('Shared spreadsheet has changed.')
      const path = paths.parse('Shared/' + file.name)
      const files = (await run({ op: 'list', path: 'Shared' })).files
      if (files?.some((f) => f.path === path)) {
        if ((await run({ op: 'read', path })).content !== content)
          throw Error('A different local copy exists. Review the shared folder.')
      } else await run({ op: 'write', path, content })
      await run({ op: 'open', path })
      const { rows } = await run({ op: 'readSheet', name: path })
      const current = this.coordinator().authorize(ctx.orgId, ctx.employeeId)
      if (this.drive.request(current.o, ctx.employeeId, { action: 'read', id }).file?.version !== 1)
        throw Error('Shared spreadsheet has changed.')
      return rows ?? []
    })
  }
  document(ctx: DesktopContext, name: string, text: string) {
    return this.work(ctx, async (run) => {
      const id = paths.parse('Documents/' + name)
      await run({ op: 'document', name: id, text })
      return { id }
    })
  }
}
