import type { GuestBrowserAction } from './guestBrowser'
import type { GuestAppAction } from './guestApps'
import { validDesktopDomains } from '../../src/operations/domains'
import { randomUUID, createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { basename } from 'node:path'
import { z } from 'zod'
import type {
  WorkstationHost,
  ComputerCommand,
  ComputerStatus,
  ComputerResult,
  Hardware,
  ComputerLimits,
} from '../../src/runtime/computer'
import type { Employee } from '../../src/model'
import { desktopEnabled, type DesktopContext, type DesktopOperations, type SoftwareRun } from './actions'
import type { DesiredWorkstation, WorkstationPlan } from '../../src/workstations/planTypes'
import { planWorkstation, workstationImages } from '../../src/workstations/plan'
import { desiredWorkstationSchema, parseWorkstation } from '../../src/workstations/planSettings'
import { browserUrl } from './browserReader'
import {
  permittedWebsite,
  networkPolicies,
  networkPolicySchema,
  type NetworkPolicy,
} from '../../src/workstations/network'
import { fixedPolicy, type ResourcePolicy, type Workload } from '../../src/workstations/resources'
import { ComputerJournal, migrateTrial, type HomeManifest } from './computerRecovery'
import { temporaryWork, reconcileTemporary } from './computerTemporary'
import { ResourceManager, type ResourceMachine } from './resourceManager'
import {
  capacity,
  DockerComputer,
  dockerArchitecture,
  inspectImage,
  type ComputerImage,
  type ComputerProvider,
  type GuestResult,
} from './dockerComputer'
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
function briefKey(e: Employee) {
  const p = e.profile
  return createHash('sha256')
    .update(
      JSON.stringify([
        e.role,
        e.department,
        e.schedule,
        p?.purpose,
        p?.responsibilities,
        p?.success,
        p?.requiredSoftware,
        p?.fileFormats,
        p?.requiredIntegrations,
        p?.requiredWebsites,
        p?.workstationSuggestion,
      ]),
    )
    .digest('hex')
}
type Configuration = {
  brief?: string
  hardware: Hardware
  plan?: WorkstationPlan
  policy?: ResourcePolicy
  revision?: number
}
type Saved = Configuration & {
  points?: Record<string, { manifest?: HomeManifest; config: Configuration }>
  sleeping?: boolean
  lastActive?: number
  actual?: ComputerStatus['actual']
} & Pick<ComputerStatus, 'hardware' | 'storage' | 'snapshots' | 'activity' | 'paused' | 'private'> & {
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
  transfers: number
  checking?: boolean
  activeApps?: string[]
  reason?: string
  pending?: boolean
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
  signInAccess?: { hosts: string[]; taskId: string; until: number }
  last?: { image: string; at: number }
  generation: number
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Computer unavailable.')
const hash = (...ids: string[]) =>
  'runorgs-' + createHash('sha256').update(JSON.stringify(ids)).digest('hex').slice(0, 32)
const changed = 'Desktop access changed. Review the current computer before continuing.'
export class Computers implements DesktopOperations {
  private machines = new Map<string, Machine>()
  private rm: ResourceManager
  private slots = new Set<ResourceMachine>()
  private inventory?: { until: number; promise: Promise<Pick<WorkstationHost, 'arch' | 'imageDigests'>> }
  private timer?: NodeJS.Timeout
  private dispatching = false
  private closing = false
  private namespace = ''
  private driveStore?: CompanyDrive
  constructor(
    private coordinator: () => Coordinator,
    private provider: (key: string, config?: ComputerImage) => ComputerProvider = (key, config) =>
      new DockerComputer(key, config),
    private resources = capacity,
  ) {
    this.rm = new ResourceManager(() => this.ledger, this.resources, this.resources === capacity)
  }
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
  private entries(): ResourceMachine[] {
    return [...this.machines.values(), ...this.slots]
  }
  private async images() {
    if (!this.inventory || this.inventory.until < Date.now()) {
      const promise = (async () => {
        const arch = await dockerArchitecture()
        const imageDigests: Record<string, string> = {}
        await Promise.all(
          workstationImages().map(async (tag) => {
            const digest = await inspectImage(tag, arch).catch(() => undefined)
            if (digest) imageDigests[tag] = digest
          }),
        )
        return { arch, imageDigests }
      })()
      this.inventory = { until: Date.now() + 10000, promise }
      promise.catch(() => {
        if (this.inventory?.promise === promise) this.inventory = undefined
      })
    }
    return this.inventory.promise
  }
  async host(org?: string, remote = false): Promise<WorkstationHost> {
    const [host, images] = await Promise.all([this.rm.probe(), this.images()])
    return {
      ...images,
      ...host.usable,
      companyNetwork: org
        ? (this.ledger.get<NetworkPolicy | undefined>('network:company:' + org, undefined) ?? undefined)
        : undefined,
      storage: host.diskFreeMiB === undefined ? undefined : Math.floor(host.diskFreeMiB / 1024),
      limits: org ? this.limits(org) : defaults,
      capabilities: {
        id: process.env.RUNORGS_DOCKER_RUNTIME ? 'kata' : 'docker',
        location: remote ? 'remote' : 'local',
        platform: 'linux',
        checkpoint: false,
        hardStorageQuota: false,
        liveCpu: true,
        liveMemoryIncrease: true,
        snapshots: true,
        migration: true,
        network: 'broker',
        apps: 'catalog',
        cost: 'unpriced',
      },
    }
  }
  private image(plan?: WorkstationPlan): ComputerImage {
    const r = plan?.resolved
    return {
      image: r?.image,
      digest: r?.digest,
      headless: r?.desktop === 'none',
      network: !!r && r.environment !== 'debian12' && r.desktop === 'xfce',
    }
  }
  private network(m: Machine) {
    const read = (key: string) =>
      this.ledger.get<NetworkPolicy | undefined>('network:' + key, undefined) ?? undefined
    const pref = this.ledger.get<NetworkPolicy | null | undefined>('network:' + m.key, undefined)
    return {
      company: read('company:' + m.org),
      employee: pref === undefined ? m.saved.plan?.desired.network : (pref ?? undefined),
    }
  }
  private policies(m: Machine) {
    const { company, employee } = this.network(m)
    let permit = false
    let domains: string[] | undefined
    try {
      const { o, e } = this.valid(m)
      const configured = o.settings.desktopDomains
      if (configured === undefined || validDesktopDomains(configured)) {
        domains = configured
        permit = e.permissions?.browse !== false
      }
    } catch {
      /* revoked */
    }
    // The CONNECT relay sees destinations, not which script initiated a request.
    // Give the guest temporary public HTTPS while retaining every explicit limit.
    const session = m.signInAccess && m.signInAccess.until > Date.now()
    const rules = networkPolicies(
      company ?? (session ? { mode: 'standard', approved: [], blocked: [] } : undefined),
      employee,
      permit,
    )
    if (session && domains?.length)
      rules.push(...networkPolicies({ mode: 'approved', approved: domains, blocked: [] }))
    return rules
  }
  private async updateNetwork(m: Machine) {
    if (m.running && m.device.setNetwork) await m.device.setNetwork(this.policies(m))
  }
  private assign(s: Saved, plan: WorkstationPlan) {
    s.plan = plan
    s.revision = plan.revision
    if (plan.resolved) {
      s.policy = plan.resolved.resources
      s.hardware = plan.resolved.hardware
    }
  }
  private async resolve(m: Machine, desired?: DesiredWorkstation, mode?: Hardware['mode']) {
    const host = this.resources === capacity ? await this.host(m.org) : undefined
    const { e, o } = this.coordinator().authorize(m.org, m.employee, true)
    const person = mode ? { ...e, profile: { ...e.profile, desktopMode: mode } } : e
    const plan = planWorkstation(person, {
      desired,
      revision: (m.saved.revision ?? 0) + 1,
      limits: this.limits(m.org),
      host,
      imageDigests: host?.imageDigests,
      networkRules: this.policies(m),
      context: { objective: o.objective },
    })
    if (!plan.resolved || plan.blocked.length)
      throw Error(plan.blocked.join(' ') || 'Review the computer requirements.')
    return plan
  }
  private async prepare(m: Machine) {
    const s = m.saved
    if (!s.plan || s.provisioned || s.plan.resolved?.digest) return
    const { cpu, memory, storage, idleMinutes, priority, mode } = s.hardware
    const plan = s.configured
      ? await this.resolve(
          m,
          { ...s.plan.desired, cpu, memory, storage, idleMinutes, priority, adaptive: false },
          mode,
        )
      : await this.resolve(m)
    this.valid(m)
    this.assign(s, plan)
    s.brief = briefKey(this.valid(m).e)
    m.pending = false
    if (this.resources === capacity) m.device = this.provider(m.key, this.image(plan))
    this.persist(m, 'Validated computer requirements and host compatibility')
  }
  private meter(m: Machine) {
    if (!m.saved.meteredAt) return
    m.saved.usage = this.usage(m)
    m.saved.meteredAt = Date.now()
  }
  private async recover(m: Machine) {
    const j = new ComputerJournal(this.ledger, m.key)
    const op = await j.recover(m.device)
    if (op === 'provision') m.saved.provisioned = true
    if (m.saved.active) {
      m.saved.paused = true
      if (m.device instanceof DockerComputer && (await m.device.reconnect())) {
        const limits = await m.device.inspect()
        if (!limits.running) throw Error('Session ended during recovery. Retry repair.')
        const actual = m.device.actual()
        if (actual) {
          const inventory = (await m.device.request({ op: 'apps' })).apps
          actual.apps = inventory?.filter((a) => a.installed !== false && a.ready !== false).map((a) => a.id)
          actual.startedAt = m.saved.actual?.startedAt
        }
        this.rm.started(m, limits)
        m.running = true
        m.saved.actual = actual
        m.state = 'Paused'
        this.persist(m, 'Reconnected after an interruption. Review the session before resuming.')
        return
      }
      await m.device.stop(true)
      this.meter(m)
      delete m.saved.meteredAt
      m.reserved = m.saved.active = false
      this.rm.stopped(m)
    }
    m.state = m.saved.provisioned ? 'Stopped' : 'Unprovisioned'
    this.persist(m, op ? 'Recovered interrupted ' + op : undefined)
  }
  private async reserve<T>(m: Machine, cpu: number, memory: number, run: () => Promise<T>) {
    const host = await this.rm.probe()
    this.valid(m)
    const slot: ResourceMachine = {
      ...m,
      key: m.key + '-maintenance',
      running: false,
      reserved: false,
      saved: { hardware: { ...m.saved.hardware, cpu, memory }, storage: 0, paused: false },
    }
    const admission = this.rm.admit(slot, this.entries(), this.limits(m.org), host)
    if (!admission.allocation) throw Error(admission.reason)
    slot.reserved = true
    this.slots.add(slot)
    try {
      return await run()
    } finally {
      this.slots.delete(slot)
      this.rm.stopped(slot)
    }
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
    if (
      !saved.plan &&
      !saved.configured &&
      !saved.provisioned &&
      (this.resources === capacity || e.profile?.workstationProfile)
    ) {
      const plan = planWorkstation(e, {
        limits: this.limits(org),
        revision: 1,
        context: { objective: this.ledger.org(org).objective },
      })
      this.assign(saved, plan)
      saved.brief = briefKey(e)
      if (plan.desired.network && this.ledger.get('network:' + key, undefined) === undefined)
        this.ledger.set('network:' + key, plan.desired.network)
      this.ledger.set('home:' + key, saved)
    }
    m = {
      transfers: 0,
      key,
      org,
      employee: e.id,
      device: this.provider(key, this.image(saved.plan)),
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
    if (saved.active || new ComputerJournal(this.ledger, key).pending()) {
      m.busy = true
      m.reserved = saved.active
      m.state = 'Repairing'
      void this.recover(m)
        .catch((e) => this.failed(m, e))
        .finally(() => {
          m!.busy = false
        })
    }
    if (this.resources === capacity) void reconcileTemporary(this.ledger, key).catch(() => {})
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
    const access = m.signInAccess
    if (
      access &&
      (access.until <= Date.now() ||
        (m.lease && m.expires <= Date.now()) ||
        (!m.hold && !this.coordinator().awaitingSignIn(m.org, m.employee)))
    ) {
      delete m.signInAccess
      void this.updateNetwork(m)
        .catch(() => this.stop(m, true))
        .catch(() => {})
    }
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
    const { usage, meteredAt } = m.saved
    const hardware = this.rm.allocated(m)
    const seconds = meteredAt ? Math.max(0, (Date.now() - meteredAt) / 1000) : 0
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
            : m.hold || m.transfers
              ? 'Working'
              : Date.now() - m.touched < 5000
                ? 'Ready'
                : 'Idle'
    return {
      plan: s.plan,
      revision: s.revision ?? 0,
      pending: m.pending,
      actual: s.actual,
      lastActive: s.lastActive,
      sleeping: s.sleeping,
      reason: m.reason,
      activeApps: m.activeApps,
      network: { ...this.network(m), status: m.device.networkStatus?.() },
      resources: this.rm.status(m, this.entries()),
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
      !m.transfers &&
      !this.rm.foreground(m) &&
      !m.saved.private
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
    const journal = new ComputerJournal(this.ledger, m.key)
    const token = journal.begin({ op: 'provision' })
    m.state = 'Provisioning'
    await m.device.provision()
    m.saved.provisioned = true
    m.state = 'Stopped'
    this.ledger.atomic(() => {
      this.persist(m, 'Provisioned private home')
      journal.finish(token)
    })
  }
  private queue(m: Machine) {
    this.valid(m)
    if (m.running || m.busy || m.reserved || m.queued) return
    if (new ComputerJournal(this.ledger, m.key).pending())
      throw Error('Repair interrupted computer maintenance first.')
    m.error = undefined
    m.reason = undefined
    m.queued = Date.now()
    m.state = 'Waiting for resources'
    void this.dispatch()
  }
  private async dispatch() {
    if (this.dispatching || this.closing) return
    this.dispatching = true
    try {
      const waiting = this.rm.order([...this.machines.values()].filter((m) => m.queued))
      if (!waiting.length) return
      const host = await this.rm.probe().catch((e) => {
        for (const m of waiting) if (m.queued) this.failed(m, e)
      })
      if (!host) return
      for (const m of waiting) {
        if (!m.queued || m.busy) continue
        try {
          this.valid(m)
          await this.prepare(m)
          if (!m.queued || m.busy) continue
          this.valid(m)
          const a = this.rm.admit(m, this.entries(), this.limits(m.org), host)
          m.reason = a.reason
          if (a.invalid) throw Error(a.reason)
          if (!a.allocation) {
            if (a.reclaim) {
              const reclaim = [...this.machines.values()]
                .filter(
                  (x) =>
                    (a.reclaim === 'host' || x.org === m.org) &&
                    this.idle(x) &&
                    Date.now() - x.touched > Math.min(60000 * x.saved.hardware.idleMinutes, 30000),
                )
                .sort((a, b) => a.touched - b.touched)
              const gen = m.generation
              const waiting = () => !!m.queued && m.generation === gen && !this.closing
              for (const other of reclaim) {
                if (!waiting()) break
                if (await this.sleepIdle(other, waiting)) {
                  // Re-read headroom and priority after the asynchronous release.
                  queueMicrotask(() => void this.dispatch())
                  return
                }
              }
            }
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
  private async sleepIdle(m: Machine, needed = () => true) {
    if (m.checking || !this.idle(m)) return
    m.checking = true
    const touched = m.touched
    try {
      if (m.device.canSleep && !(await m.device.canSleep())) {
        m.reason = 'Keeping the computer awake for unsaved work or background activity.'
        return
      }
      if (needed() && this.idle(m) && m.touched === touched) {
        await this.stop(m, false, true)
        return true
      }
    } catch {
      m.reason = 'Could not verify a safe idle shutdown.'
    } finally {
      m.checking = false
    }
  }
  private async verify(device: ComputerProvider, plan?: WorkstationPlan) {
    const r = plan?.resolved
    const actual = device.actual?.()
    if (!actual || !r) return
    const health: GuestResult =
      r.environment === 'debian12' ? { ready: true } : await device.request({ op: 'health' })
    if (!health.ready || !!health.headless !== (r.desktop === 'none'))
      throw Error('The selected environment failed its health check.')
    const apps = health.apps ?? (await device.request({ op: 'apps' })).apps ?? []
    for (const id of r.apps) {
      const item = apps.find((a) => a.id === id)
      if (item?.optional && (!item.installed || item.updateAvailable))
        await device.request({ op: 'installApp', app: id })
      else if (!item || item.ready === false) throw Error('Required application unavailable: ' + id)
    }
    const final = await device.request({ op: 'apps' })
    actual.apps = final.apps?.filter((a) => a.installed !== false && a.ready !== false).map((a) => a.id)
    if (r.apps.some((id) => !actual.apps?.includes(id)))
      throw Error('Check the selected applications and rebuild this image.')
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
      const h = this.rm.allocated(m)
      await m.device.start(h.cpu, h.memory)
      m.state = 'Verifying'
      await this.verify(m.device, m.saved.plan)
      m.saved.actual = m.device.actual?.()
      if (m.device.setNetwork) {
        let policy: NetworkPolicy[]
        do {
          if (generation !== m.generation) throw Error(changed)
          policy = this.policies(m)
          await m.device.setNetwork(policy)
        } while (JSON.stringify(policy) !== JSON.stringify(this.policies(m)))
      }
      this.valid(m)
      if (m.generation !== generation) throw Error(changed)
      m.saved.meteredAt = Date.now()
      m.running = true
      this.rm.started(m)
      m.saved.sleeping = false
      m.state = 'Ready'
      m.touched = Date.now()
      m.saved.lastActive = m.touched
      this.persist(m, 'Started employee computer')
    } catch (e) {
      try {
        if (m.saved.active) await m.device.stop(true)
        m.running = m.reserved = m.saved.active = false
        this.rm.stopped(m)
      } catch {
        /* Keep reservation until force stop succeeds. */
      }
      this.rm.signal(m, 'failure')
      this.failed(m, e)
      this.persist(m, 'Could not start computer')
    } finally {
      m.busy = false
    }
  }
  private async stop(m: Machine, force = false, sleeping = false) {
    if (!force && !this.closing && (m.hold || m.transfers || m.busy))
      throw Error('Wait for the current computer operation.')
    delete m.signInAccess
    // The owner explicitly confirms shutdown. Automatic stops require sleepIdle’s separate safety check.
    m.queued = undefined
    m.generation++
    m.lease = undefined
    if (!m.reserved) {
      if (m.state === 'Waiting for resources') m.state = m.saved.provisioned ? 'Stopped' : 'Unprovisioned'
      return
    }
    if (m.busy) {
      if (!force) throw Error('Wait for the current computer operation.')
      if (m.state === 'Starting' || m.state === 'Verifying' || m.running) await m.device.stop(true)
      return
    }
    m.busy = true
    m.state = 'Stopping'
    try {
      // Do not retain a private session or let a slow preview delay emergency shutdown.
      if (!force && !this.closing && !m.saved.private && m.running && m.saved.plan?.resolved?.desktop !== 'none') {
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
      this.rm.stopped(m)
      m.saved.sleeping = sleeping
      m.activeApps = undefined
      m.reason = undefined
      m.cpu = m.memory = 0
      m.error = undefined
      this.persist(
        m,
        sleeping
          ? 'Released idle compute. Private home retained.'
          : force
            ? 'Forced shutdown'
            : 'Stopped computer',
      )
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
      m.state = 'Stopped'
    } catch (e) {
      this.failed(m, e)
      throw e
    } finally {
      m.busy = false
    }
  }
  private async snapshot(m: Machine, auto: boolean) {
    const s = m.saved
    if (s.snapshots.length >= 12) throw Error('Remove an older snapshot first.')
    const j = new ComputerJournal(this.ledger, m.key),
      id = randomUUID()
    const token = j.begin({ op: 'backup', id })
    const manifest = (await m.device.snapshot(id)) || undefined
    const config = structuredClone({
      brief: s.brief,
      plan: s.plan,
      policy: s.policy,
      hardware: s.hardware,
      revision: s.revision,
    })
    this.ledger.atomic(() => {
      ;(s.points ??= {})[id] = { manifest, config }
      s.snapshots.unshift({
        id,
        at: Date.now(),
        auto,
        revision: s.revision,
        verified: !!manifest,
        bytes: manifest?.bytes,
      })
      this.persist(m, auto ? 'Automatic snapshot' : 'Created snapshot')
      j.finish(token)
    })
    for (const old of s.snapshots.filter((p) => p.auto).slice(2)) await this.deletePoint(m, old.id)
    return { id, manifest }
  }
  private async deletePoint(m: Machine, id: string) {
    await m.device.deleteSnapshot(id)
    m.saved.snapshots = m.saved.snapshots.filter((p) => p.id !== id)
    delete m.saved.points?.[id]
    this.persist(m, 'Removed snapshot')
  }
  private async restore(m: Machine, id: string) {
    const s = m.saved,
      point = s.points?.[id]
    const j = new ComputerJournal(this.ledger, m.key)
    const fallback = await this.snapshot(m, false)
    const token =
      fallback.manifest &&
      j.begin({ op: 'restore', id, fallback: { id: fallback.id, manifest: fallback.manifest } })
    try {
      if (point?.manifest) await m.device.restore(id, point.manifest)
      else await m.device.restore(id)
      const storage = await m.device.usage()
      this.ledger.atomic(() => {
        if (point?.config) {
          const revision = (s.revision ?? 0) + 1
          const restriction = this.network(m).employee
          this.ledger.set('network:' + m.key, restriction ?? null)
          s.brief = point.config.brief
          s.plan = structuredClone(point.config.plan)
          s.policy = point.config.policy
          s.hardware = point.config.hardware
          s.revision = revision
          if (s.plan) {
            s.plan.revision = revision
            if (s.plan.resolved) s.plan.resolved.revision = revision
          }
          if (this.resources === capacity) m.device = this.provider(m.key, this.image(s.plan))
        }
        s.storage = storage
        s.actual = m.last = undefined
        this.persist(m, 'Restored snapshot and retained a rollback point')
        if (token) j.finish(token)
      })
    } catch (e) {
      if (j.pending()) await this.recover(m)
      throw e
    }
  }
  private async apply(m: Machine, plan: WorkstationPlan, repair = false) {
    const s = m.saved
    const next = plan.resolved!
    const prev = this.image(s.plan)
    const j = new ComputerJournal(this.ledger, m.key)
    let token: string | undefined
    if (
      s.provisioned &&
      (repair ||
        next.digest !== (prev.digest ?? s.actual?.digest) ||
        next.image !== (prev.image ?? 'runorgs-computer:1'))
    ) {
      m.state = repair ? 'Repairing' : 'Migrating'
      const { cpu, memory } = next.hardware
      await this.reserve(m, cpu, memory, async () => {
        const { id, manifest } = await this.snapshot(m, false)
        if (!manifest) throw Error('This provider cannot verify a migration backup.')
        token = j.begin({ op: 'migration', id })
        await migrateTrial(
          m.key,
          id,
          manifest,
          (key) => this.provider(key, { ...this.image(plan), network: false }),
          cpu,
          memory,
          (candidate) => this.verify(candidate, plan),
        )
        this.valid(m)
      })
    }
    this.ledger.atomic(() => {
      s.brief = briefKey(this.coordinator().authorize(m.org, m.employee, true).e)
      this.assign(s, plan)
      if (this.resources === capacity) m.device = this.provider(m.key, this.image(plan))
      s.actual = m.last = undefined
      s.configured = true
      m.pending = false
      m.state = s.provisioned ? 'Stopped' : 'Unprovisioned'
      m.error = m.reason = undefined
      this.persist(
        m,
        repair ? 'Verified the computer configuration' : 'Applied computer configuration v' + plan.revision,
      )
      if (token) j.finish(token)
    })
  }
  private async sample(m: Machine) {
    if (m.sampling || !m.running || m.busy) return
    m.sampling = true
    const generation = m.generation
    try {
      const [stats, used] = await Promise.all([m.device.stats(), m.device.usage()])
      if (this.closing || !m.running || generation !== m.generation) return
      if (!Number.isFinite(used) || used < 0) throw Error('Storage usage unavailable.')
      m.cpu = stats.cpu
      m.memory = stats.memory
      m.saved.storage = used
      this.meter(m)
      const limits = this.limits(m.org)
      const entries = this.entries()
      await this.rm.sample(m, stats, used, entries, limits)
      if (this.closing || !m.running || generation !== m.generation) return
      if (
        m.saved.actual &&
        m.saved.plan?.resolved?.environment !== 'debian12' &&
        m.saved.plan &&
        !m.saved.private &&
        !m.hold
      ) {
        const health = await m.device.request({ op: 'health' })
        if (generation !== m.generation) return
        m.activeApps = health.activeApps
      }
      const sum = entries.filter((a) => a.org === m.org).reduce((n, a) => n + a.saved.storage, 0)
      if (used > m.saved.hardware.storage * gib || sum > limits.storage * gib) {
        m.reason = 'Storage limit reached. Save your work and free space before restarting.'
        if (this.idle(m) && (!m.device.canSleep || (await m.device.canSleep())) && this.idle(m)) {
          await this.stop(m, true)
          this.failed(m, Error('Storage limit reached. Increase the limit before restarting.'))
        }
      } else if (m.reason?.startsWith('Storage limit') || m.reason?.startsWith('Measurements'))
        m.reason = undefined
      this.persist(m)
    } catch {
      if (this.closing || !m.running || generation !== m.generation) return
      const actual = await m.device.inspect?.().catch(() => undefined)
      if (this.closing || !m.running || generation !== m.generation) return
      if (actual && !actual.running) {
        await this.stop(m, true).catch(() => {})
        this.rm.signal(m, 'failure')
        this.failed(
          m,
          Error(
            actual.oom
              ? 'The computer ran out of memory. Increase memory and retry.'
              : 'Computer exited unexpectedly. Restart to continue.',
          ),
        )
        this.persist(m, m.error)
      } else m.reason = 'Measurements unavailable. Keeping the current allocation until the next successful check.'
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
        if (!m.saved.configured && !m.reserved && !m.busy && !m.saved.plan && !m.saved.provisioned)
          m.saved.hardware = preset(e)
        const desired = parseWorkstation(e.profile)
        m.pending =
          !!m.saved.plan &&
          (!desired.success ||
            JSON.stringify(desired.data) !== JSON.stringify(m.saved.plan.desired) ||
            (!!m.saved.brief && m.saved.brief !== briefKey(e)) ||
            (e.profile?.desktopMode ?? 'automatic') !== m.saved.hardware.mode)
        if (m.running)
          void this.updateNetwork(m).catch(() => {
            m.reason = 'Check the website connection.'
          })
        if (
          !desktopEnabled(o, e) ||
          o.paused ||
          e.paused ||
          m.saved.hardware.mode === 'none' ||
          this.ledger.get('halt:' + o.id, false)
        )
          continue
        enabled.add(m.key)
        if (m.saved.hardware.mode === 'always' && !m.saved.terminated && !m.error && !m.busy && !m.saved.paused)
          this.queue(m)
      }
    }
    for (const m of this.machines.values())
      if (!enabled.has(m.key) && (m.queued || m.reserved)) void this.stop(m, true).catch(() => {})
    if (!this.timer)
      this.timer = setInterval(() => {
        for (const m of this.machines.values()) {
          if (!m.running) continue
          this.expire(m)
          if (this.idle(m) && Date.now() - m.touched > m.saved.hardware.idleMinutes * 60000) void this.sleepIdle(m)
          void this.sample(m)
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
    const { orgId, employeeId, lease, password, login } = z
      .strictObject({
        orgId: identity,
        employeeId: identity,
        lease: z.uuid(),
        login: z
          .strictObject({
            origin: z.string().max(300),
            taskId: identity,
            username: z
              .string()
              .min(1)
              .max(320)
              .regex(/^[^\p{Cc}]+$/u),
          })
          .optional(),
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
    if (login) {
      const guard = () => {
        this.owner(m, lease)
        const access = m.signInAccess
        if (
          !m.saved.private ||
          !access ||
          access.until <= Date.now() ||
          access.taskId !== login.taskId ||
          !this.coordinator().awaitingSignIn(orgId, employeeId, login.taskId) ||
          !access.hosts.some(
            (host) => login.origin === 'https://' + host && permittedWebsite(this.policies(m), host),
          )
        )
          throw Error(changed)
      }
      if (!m.device.submitLogin) throw Error(changed)
      await m.device.submitLogin(login.origin, login.username, password, guard)
      return { ok: true }
    }
    await m.device.request({ op: 'input', kind: 'text', text: password }, () => {
      this.owner(m, lease)
      if (!m.saved.private) throw Error(changed)
    })
    return { ok: true }
  }
  private checkFiles(m: Machine) {
    if (this.valid(m).e.permissions?.files === false) throw Error('File access is suspended.')
  }
  async request(data: unknown, remote = false): Promise<ComputerResult> {
    const { orgId, employeeId } = args.parse(data)
    const q = data as ComputerCommand
    const { o, e } = this.coordinator().authorize(orgId, employeeId, true)
    const m = this.machine(orgId, e)
    const s = m.saved
    const result = (extra: Partial<ComputerResult> = {}): ComputerResult => ({ ...extra, status: this.status(m) })
    this.expire(m)
    // A concurrent wake joins a live provision. An orphaned journal still requires recovery.
    if (q.op === 'wake' && m.busy && m.reserved && m.state === 'Provisioning') {
      this.valid(m)
      return result()
    }
    if (
      !['status', 'fleet', 'stop', 'forceStop', 'repair', 'network'].includes(q.op) &&
      new ComputerJournal(this.ledger, m.key).pending()
    )
      throw Error('Repair interrupted maintenance first.')
    switch (q.op) {
      case 'reviewFrame': {
        if (m.lease || s.private || s.paused) throw Error('End private input before reviewing images.')
        return result({ image: this.coordinator().reviewFrame(orgId, employeeId, q.taskId, q.reviewId) })
      }
      case 'fleet': {
        const fleet = o.employees.filter((p) => !p.archived).map((p) => this.status(this.machine(orgId, p)))
        const host = await this.host(orgId, remote).catch(() => undefined)
        return result({ fleet, host })
      }
      case 'network': {
        const scope = z.enum(['employee', 'company']).parse(q.scope)
        const policy = q.policy === null ? null : networkPolicySchema.parse(q.policy)
        this.ledger.set('network:' + (scope === 'company' ? 'company:' + orgId : m.key), policy)
        const affected = [...this.machines.values()].filter(
          (x) => x.org === orgId && (scope === 'company' || x.key === m.key),
        )
        for (const x of affected) delete x.signInAccess
        await Promise.all(affected.map((x) => this.updateNetwork(x)))
        this.persist(m, 'Updated ' + scope + ' website access')
        return result()
      }
      case 'safety':
        this.rm.configureSafety(q.safety)
        this.persist(m, 'Updated execution host safety margins')
        return result()
      case 'boost':
        this.ready(m)
        this.meter(m)
        await this.rm.boost(m, this.entries(), this.limits(m.org))
        return result()
      case 'feedback':
        this.rm.feedback(m, identity.parse(q.id), q.action)
        return result()
      case 'applyPlan':
      case 'repair': {
        if (m.busy || m.queued || s.terminated || m.running)
          throw Error('Stop the computer before changing its configuration.')
        if (q.op === 'applyPlan' && (m.reserved || q.revision !== (s.revision ?? 0)))
          throw Error('Configuration changed. Refresh this computer before applying.')
        m.busy = true
        try {
          if (q.op === 'repair' && (s.active || new ComputerJournal(this.ledger, m.key).pending())) {
            await this.recover(m)
            m.error = undefined
          } else {
            if (new ComputerJournal(this.ledger, m.key).pending())
              throw Error('Repair interrupted maintenance first.')
            m.state = 'Planning'
            const desired = q.op === 'applyPlan' ? desiredWorkstationSchema.parse(q.desired) : s.plan?.desired
            const mode =
              q.op === 'applyPlan' ? hardwareSchema.shape.mode.optional().parse(q.mode) : s.hardware.mode
            if (mode === 'none') {
              s.hardware = { ...s.hardware, mode }
              s.revision = (s.revision ?? 0) + 1
              s.configured = true
              m.state = s.provisioned ? 'Stopped' : 'Unprovisioned'
              this.persist(m, 'Disabled computer startup')
            } else {
              const plan = await this.resolve(
                m,
                desired ?? {
                  profile: 'custom',
                  environment: 'debian12',
                  cpu: s.hardware.cpu,
                  memory: s.hardware.memory,
                  storage: s.hardware.storage,
                },
                mode,
              )
              await this.apply(m, plan, q.op === 'repair')
            }
          }
        } catch (e) {
          this.failed(m, e)
          throw e
        } finally {
          m.busy = false
        }
        if (s.hardware.mode === 'always' && desktopEnabled(o, e)) this.queue(m)
        return result()
      }
      case 'temporary': {
        const run = () =>
          temporaryWork(
            { ledger: this.ledger, drive: this.drive, home: m.key, employeeId, authorize: () => this.valid(m).o },
            q,
          )
        this.checkFiles(m)
        if (q.action === 'run' || q.action === 'retry') {
          if (m.busy || m.transfers) throw Error('Finish the current operation before running this task.')
          m.transfers++
          try {
            return result(await this.reserve(m, 1, 512, run))
          } finally {
            m.transfers--
          }
        }
        return result(await run())
      }
      case 'status':
        return result()
      case 'stop':
      case 'forceStop':
        await this.stop(m, q.op === 'forceStop')
        return result()
      case 'limits': {
        const next = limitsSchema.parse(q.limits)
        const active = this.entries().filter((a) => a.org === orgId && a.reserved)
        if (
          active.length > next.active ||
          active.reduce((n, a) => n + this.rm.allocated(a).cpu, 0) > next.cpu ||
          active.reduce((n, a) => n + this.rm.allocated(a).memory, 0) > next.memory
        )
          throw Error('Stop computers before reducing limits below current allocations.')
        this.ledger.set('computers:' + orgId, next)
        this.persist(m, 'Updated company resource limits')
        return result()
      }
      case 'configure':
        if (m.reserved || m.busy || m.queued) throw Error('Stop the computer before changing its configuration.')
        if (s.plan?.blocked.length) throw Error('Resolve the computer requirements before changing hardware.')
        s.hardware = hardwareSchema.parse(q.hardware)
        s.revision = (s.revision ?? 0) + 1
        s.policy = undefined
        if (s.plan?.resolved) {
          const r = s.plan.resolved
          s.plan.revision = r.revision = s.revision
          r.hardware = s.hardware
          r.resources = fixedPolicy(s.hardware)
          r.lifecycle = { mode: s.hardware.mode, idleMinutes: s.hardware.idleMinutes }
          r.storage.gib = s.hardware.storage
        }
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
          s.points = undefined
          s.actual = undefined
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
        this.valid(target)
        if (target.key === m.key || new ComputerJournal(this.ledger, target.key).pending())
          throw Error('Choose a different employee without pending maintenance.')
        // Copy hardware only. Resolve the recipient’s own requirements, permissions and application set.
        target.busy = true
        try {
          const { cpu, memory, storage, idleMinutes, priority } = s.hardware
          if (target.saved.plan) {
            const plan = await this.resolve(
              target,
              { ...target.saved.plan.desired, cpu, memory, storage, idleMinutes, priority, adaptive: false },
              'automatic',
            )
            await this.apply(target, plan)
          } else {
            target.saved.hardware = { ...s.hardware, mode: 'automatic' }
            target.saved.configured = true
          }
          this.persist(target, 'Copied hardware settings to a clean computer')
          await this.provision(target)
        } catch (error) {
          this.failed(target, error)
          throw error
        } finally {
          target.busy = false
        }
        return result()
      }
    }
    if (o.settings.employeeDesktop !== true) throw Error('Enable Linux desktops in company settings first.')
    this.valid(m)
    switch (q.op) {
      case 'wake':
        if (m.state === 'Stopping') throw Error('Wait for shutdown to complete before starting.')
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
          if (q.op === 'provision') {
            await this.prepare(m)
            await this.provision(m)
          } else {
            if (!s.provisioned) throw Error('Provision a computer first.')
            m.state = q.op === 'restore' ? 'Restoring' : 'Maintenance'
            if (q.op === 'snapshot') await this.snapshot(m, false)
            else {
              if (!('id' in q) || !s.snapshots.some((p) => p.id === q.id)) throw Error('Unknown restore point.')
              if (q.op === 'restore') await this.restore(m, q.id)
              else await this.deletePoint(m, q.id)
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
        if (s.plan?.resolved?.desktop === 'none') throw Error('This computer runs without a display.')
        if ((q.width ?? 1280) > 480) this.rm.signal(m, 'watch')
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
        if (q.signInTask && !this.coordinator().awaitingSignIn(orgId, employeeId, q.signInTask))
          throw Error('This sign-in request is no longer active.')
        if (m.lease) throw Error('Another owner viewer has control.')
        s.paused = true
        this.rm.signal(m, 'owner')
        m.lease = randomUUID()
        const generation = ++m.generation
        m.expires = Date.now() + 45000
        this.persist(m, 'Paused input for owner takeover')
        try {
          await m.device.drainSteps?.()
          if (q.signInTask && !this.coordinator().awaitingSignIn(orgId, employeeId, q.signInTask))
            throw Error('The sign-in request changed.')
          const pong = await m.device.request({ op: 'ping' })
          if (m.generation !== generation || !pong.ready) throw Error(changed)
          this.ready(m)
        } catch (e) {
          if (generation === m.generation) m.lease = undefined
          throw e
        }
        if (this.coordinator().awaitingSignIn?.(orgId, employeeId)) {
          s.private = true
          m.last = undefined
        }
        this.persist(m, 'Owner took control')
        return result({ lease: m.lease })
      }
      case 'private':
        this.owner(m, q.lease)
        if (!q.enabled && this.coordinator().awaitingSignIn?.(orgId, employeeId))
          throw Error('Return control to finish private sign-in.')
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
        const share =
          q.op === 'return' && q.shareOnce
            ? z
                .strictObject({
                  taskId: identity,
                  origin: z.string().max(300),
                  destination: z.string().max(600),
                })
                .parse(q.shareOnce)
            : undefined
        const generation = m.generation
        const pong = await m.device.request({ op: 'ping' })
        if (generation !== m.generation || !pong.ready) throw Error(changed)
        if (
          share &&
          (remote ||
            !s.private ||
            !m.signInAccess ||
            m.signInAccess.until <= Date.now() ||
            share.taskId !== m.signInAccess.taskId ||
            !this.coordinator().awaitingSignIn(orgId, employeeId, share.taskId))
        )
          throw Error(changed)
        delete m.signInAccess
        await this.updateNetwork(m)
        if (m.generation !== generation) throw Error(changed)
        if (q.op === 'return') this.owner(m, q.lease)
        s.paused = s.private = false
        m.lease = undefined
        m.touched = Date.now()
        m.generation++
        this.persist(m, 'Returned control. Rechecking the current task.')
        if (share) this.coordinator().desktopReturned(orgId, employeeId, true, share)
        else this.coordinator().desktopReturned(orgId, employeeId, q.op === 'return')
        return result()
      }
      case 'input':
        this.owner(m, q.lease)
        await m.device.request({ op: 'input', ...input.parse(q) }, () => this.owner(m, q.lease))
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
        const kind = q.op !== 'app' ? 'install' : app === 'browser' ? 'browser' : app === 'calc' ? 'sheet' : 'app'
        const release = this.rm.acquire(m, kind, this.entries())
        m.transfers++
        try {
          this.meter(m)
          await this.rm.before(m, kind, this.entries(), this.limits(m.org))
          this.owner(m, q.lease)
          try {
            await m.device.request({ op: q.op, app }, () => this.owner(m, q.lease))
          } catch (error) {
            this.rm.application(m, q.op === 'app', false)
            throw error
          }
          this.rm.application(m, q.op === 'app', true)
          if (q.op !== 'app' && s.actual)
            s.actual.apps = (await m.device.request({ op: 'apps' })).apps
              ?.filter((a) => a.installed !== false)
              .map((a) => a.id)
        } finally {
          release()
          m.transfers--
        }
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
        this.rm.signal(m, 'transfer')
        m.transfers++
        const generation = m.generation
        const reply = await m.device
          .request(
            {
              op: q.op,
              path,
              ...(q.op === 'write' ? { content: bytes.parse(q.content) } : {}),
            },
            () => {
              this.checkFiles(m)
              if (s.private || generation !== m.generation) throw Error(changed)
            },
          )
          .finally(() => {
            m.transfers--
          })
        this.checkFiles(m)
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
    return !!this.blockReason(ctx)
  }
  blockReason(ctx: DesktopContext) {
    const saved = this.machines.get(this.key(ctx.orgId, ctx.employeeId))?.saved
    if (saved?.hardware.mode === 'none') return 'Enable this employee’s computer to continue'
    if (saved?.private) return 'Private control active · Return control when ready'
    if (saved?.terminated) return 'Computer stopped · Start the computer to continue'
    if (saved?.paused) return 'Computer paused · Choose Continue working on the desktop'
    return ''
  }
  async withSoftware<T>(
    ctx: DesktopContext,
    workload: 'build' | 'data' | 'application',
    operation: (run: SoftwareRun) => Promise<T>,
  ) {
    return this.work(
      ctx,
      (run) =>
        operation(async (q) => {
          const m = this.machines.get(this.key(ctx.orgId, ctx.employeeId))!
          if ('app' in q && q.app === 'browser' && this.valid(m).e.permissions?.browse === false)
            throw Error('Browser access is suspended.')
          const reply = await run(q)
          if (q.op === 'installApp') {
            const apps = (await run({ op: 'apps' })).apps
            if (!apps?.some((a) => a.id === q.app && a.installed && a.ready !== false))
              throw Error('The application could not be verified.')
            if (m.saved.actual)
              m.saved.actual.apps = apps.filter((a) => a.installed !== false && a.ready !== false).map((a) => a.id)
            this.persist(m, 'Verified employee installation of ' + q.app)
          }
          return reply
        }),
      false,
      workload === 'build' ? 'build' : workload === 'data' ? 'sheet' : 'app',
    )
  }
  private async work<T>(
    ctx: DesktopContext,
    operation: (run: (q: Record<string, unknown>) => Promise<GuestResult>, guard: () => void) => Promise<T>,
    browser = false,
    workload: Workload = browser ? 'browser' : 'sheet',
    files = true,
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
      if (files) this.checkFiles(m)
    }
    guard()
    if (m.hold) throw Error('Another task has the desktop.')
    m.hold = true
    let release: (() => void) | undefined
    try {
      this.rm.signal(m, workload)
      this.queue(m)
      while (!m.running) {
        guard()
        if (m.error || (!m.queued && !m.reserved)) throw Error(m.error || 'Computer unavailable.')
        await sleep(120, undefined, { signal })
      }
      guard()
      release = this.rm.acquire(m, workload, this.entries())
      this.meter(m)
      await this.rm.before(m, workload, this.entries(), this.limits(m.org))
      guard()
      const result = await operation(async (q) => {
        guard()
        const reply = await m.device.request(q, guard)
        guard()
        return reply
      }, guard)
      guard()
      return result
    } finally {
      if (signal.aborted && m.queued) {
        m.queued = undefined
        m.state = m.saved.provisioned ? 'Stopped' : 'Unprovisioned'
      }
      release?.()
      m.hold = false
      m.saved.lastActive = m.touched = Date.now()
    }
  }
  async interact(ctx: DesktopContext, action: GuestAppAction, capture: boolean, authorize: () => void) {
    const m = this.machine(ctx.orgId, this.coordinator().authorize(ctx.orgId, ctx.employeeId).e)
    return this.work(
      ctx,
      async (_, guard) => {
        if (!m.device.appStep) throw Error('This desktop cannot control applications.')
        return m.device.appStep(
          ctx.taskId,
          action,
          () => {
            guard()
            authorize()
          },
          capture,
        )
      },
      false,
      'app',
    )
  }
  async browse(
    ctx: DesktopContext,
    action: GuestBrowserAction,
    hosts: string[],
    employee: boolean,
    authorize: () => void,
  ) {
    const m = this.machine(ctx.orgId, this.coordinator().authorize(ctx.orgId, ctx.employeeId).e)
    return this.work(
      ctx,
      async (_, guard) => {
        if (!m.device.browserStep || !m.device.setNetwork)
          throw Error('Use a graphical computer with Firefox and website access.')
        const permission = () => this.policies(m)
        const check = () => {
          guard()
          authorize()
          if (m.signInAccess?.taskId !== ctx.taskId || !permittedWebsite(permission(), hosts[0]))
            throw Error('Website access is restricted by computer policy.')
        }
        m.signInAccess = { hosts, taskId: ctx.taskId, until: Date.now() + 15 * 60000 }
        check()
        await m.device.setNetwork(permission())
        check()
        if (m.device.networkStatus?.().state !== 'ready') throw Error('Use a network-enabled Firefox desktop.')
        const view = await m.device.browserStep(
          action,
          [...permission(), { mode: 'approved', approved: hosts, blocked: [] }],
          check,
          ctx.signal,
          {
            session: employee ? 'employee' : 'public',
            taskId: ctx.taskId,
          },
        )
        check()
        return view
      },
      true,
      'browser',
      false,
    )
  }
  async endBrowsing(ctx: DesktopContext) {
    const m = [...this.machines.values()].find((m) => m.org === ctx.orgId && m.employee === ctx.employeeId)
    if (m?.signInAccess?.taskId !== ctx.taskId) return
    delete m.signInAccess
    try {
      await this.updateNetwork(m)
    } catch (error) {
      await this.stop(m, true)
      throw error
    }
  }
  async signIn(ctx: DesktopContext, address: string) {
    const url = browserUrl(address, undefined, true)
    const m = this.machine(ctx.orgId, this.coordinator().authorize(ctx.orgId, ctx.employeeId).e)
    const check = () => {
      if (!permittedWebsite(this.policies(m), url.hostname))
        throw Error('The computer network policy blocks ' + url.hostname + '. Check computer network settings.')
    }
    // Use the existing guest file opener. No simulated keystrokes or secrets in the file.
    const href = url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
    const html =
      '<meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=' +
      href +
      '"><a href="' +
      href +
      '">Continue to ' +
      url.hostname +
      '</a>'
    const path = 'Work/Sign-in-' + randomUUID() + '.html'
    try {
      await this.work(
        ctx,
        async (run) => {
          m.signInAccess = { hosts: [url.hostname], taskId: ctx.taskId, until: Date.now() + 15 * 60000 }
          check()
          await this.updateNetwork(m)
          check()
          if (m.device.networkStatus?.().state !== 'ready')
            throw Error('Firefox needs a network-enabled desktop. Check computer settings.')
          await run({ op: 'write', path, content: Buffer.from(html).toString('base64') })
          check()
          await run({ op: 'open', path })
        },
        true,
      )
    } catch (error) {
      if (m.signInAccess?.taskId === ctx.taskId) {
        delete m.signInAccess
        await this.updateNetwork(m)
      }
      throw error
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
    return this.work(
      ctx,
      async (run) => {
        const id = paths.parse('Documents/' + name)
        await run({ op: 'document', name: id, text })
        return { id }
      },
      false,
      'document',
    )
  }
}
