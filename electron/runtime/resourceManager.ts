import type { Ledger } from './ledger'
import type { Hardware, ComputerLimits } from '../../src/runtime/computer'
import {
  defaultSafety,
  hostSafetySchema,
  checkResourcePolicy,
  fixedPolicy,
  type ResourceHost,
  type HostSafety,
  type Allocation,
  type ResourcePolicy,
  type ResourceSample,
  type Workload,
  type PoolUsage,
  type ResourceAction,
  type ResourceAdvice,
  type ResourceStatus,
} from '../../src/workstations/resources'
import { headroom, HostSampler } from './resourceHost'

const mib = 2 ** 20
const gib = 2 ** 30
const cooldown = 30_000
const sampleAge = 90000
const sustained = 3
type Stats = { cpu: number; memory: number; oom?: number; limitCpu?: number; limitMemory?: number }
export type ResourceMachine = {
  org: string
  key: string
  employee: string
  running: boolean
  reserved: boolean
  hold: boolean
  busy: boolean
  lease?: string
  queued?: number
  generation: number
  saved: { hardware: Hardware; policy?: ResourcePolicy; storage: number; paused: boolean }
  device: { resize?: (cpu: number, memory: number) => Promise<Allocation> }
}
type History = Pick<
  ResourceStatus,
  'recent' | 'latest' | 'startupMs' | 'lastActive' | 'boosts' | 'waits' | 'launches' | 'failures' | 'suppressed'
> & {
  hidden: Record<string, number>
  oomEvents?: number
  applicationFailures?: number
  automaticBoosts?: number
}
type Session = {
  history: History
  active?: Allocation
  pending?: Allocation
  adjusting: boolean
  intensive?: number
  signal?: Workload
  hintUntil: number
  watchedUntil: number
  cooldownUntil: number
  startedAt?: number
  readyAt?: number
  waitStart?: number
  waiting?: string
  deferred?: string
}
type Admission = { allocation?: Allocation; reason: string; invalid?: boolean; reclaim?: 'org' | 'host' }
const heavy = (w: Workload) => ['build', 'sheet', 'install', 'media'].includes(w)
const copy = (a: Allocation): Allocation => ({ cpu: a.cpu, memory: a.memory })
const max = (a: Allocation, b: Allocation) => ({
  cpu: Math.max(a.cpu, b.cpu),
  memory: Math.max(a.memory, b.memory),
})
const bounded = (a: Allocation, cap: Allocation) => ({
  cpu: Math.min(a.cpu, cap.cpu),
  memory: Math.min(a.memory, cap.memory),
})
const fits = (a: Allocation, b: Allocation) => a.cpu <= b.cpu && a.memory <= b.memory
const subtract = (a: Allocation, b: Allocation) => ({
  cpu: Math.max(0, a.cpu - b.cpu),
  memory: Math.max(0, a.memory - b.memory),
})
const equal = (a: Allocation, b: Allocation) => a.cpu === b.cpu && a.memory === b.memory
const highCpu = (s: ResourceSample) => s.cpu >= s.limit.cpu * 78
const highMemory = (s: ResourceSample) => s.memory >= s.limit.memory * mib * 0.78
const low = (s: ResourceSample) => s.cpu < s.limit.cpu * 23 && s.memory < s.limit.memory * mib * 0.47
const defaultHistory = (): History => ({
  recent: [],
  boosts: 0,
  waits: 0,
  launches: 0,
  failures: 0,
  suppressed: [],
  hidden: {},
})

export class ResourceManager {
  private sessions = new Map<string, Session>()
  private all: ResourceMachine[] = []
  private sampler = new HostSampler()
  private host?: ResourceHost
  private checking?: Promise<ResourceHost>
  constructor(
    private ledger: () => Ledger,
    private capacity: () => Promise<Allocation>,
    private physical = true,
  ) {}
  safety(): HostSafety {
    return this.ledger().get('hostSafety', defaultSafety)
  }
  configureSafety(raw: unknown) {
    const next = hostSafetySchema.parse(raw)
    this.ledger().set('hostSafety', next)
    this.host = undefined
    return next
  }
  async probe(): Promise<ResourceHost> {
    if (this.host && Date.now() - this.host.at < 3000 && Date.now() >= this.host.at) return this.host
    if (!this.checking) {
      this.checking = Promise.all([this.capacity(), this.physical ? this.sampler.read() : {}])
        .then(([provider, host]) => (this.host = headroom(provider, host, this.safety(), this.physical)))
        .finally(() => {
          this.checking = undefined
        })
    }
    return this.checking
  }
  private session(m: ResourceMachine) {
    let state = this.sessions.get(m.key)
    if (!state) {
      state = {
        adjusting: false,
        hintUntil: 0,
        watchedUntil: 0,
        cooldownUntil: 0,
        history: this.ledger().get<History>('demand:' + m.key, defaultHistory()),
      }
      this.sessions.set(m.key, state)
    }
    return state
  }
  private save(m: ResourceMachine, reason?: string) {
    const history = this.session(m).history
    if (reason) {
      history.latest = { reason, at: Date.now() }
      this.ledger().log(m.org, 'Computer', reason + ' · ' + m.employee)
    }
    this.ledger().set('demand:' + m.key, history)
  }
  private policy(m: ResourceMachine): ResourcePolicy {
    return m.saved.policy ? checkResourcePolicy(m.saved.policy, m.saved.hardware) : fixedPolicy(m.saved.hardware)
  }
  foreground(m: ResourceMachine) {
    const s = this.session(m)
    return !!m.lease || !!s.intensive || s.watchedUntil > Date.now()
  }
  acquire(m: ResourceMachine, kind: Workload, entries: ResourceMachine[]) {
    if (!heavy(kind)) return () => {}
    const state = this.session(m)
    const count = state.intensive || 0
    if (
      count >= this.policy(m).maxIntensive ||
      this.pool(entries.filter((x) => x !== m)).intensive + count >= this.safety().maxIntensive
    )
      throw Error('Intensive workload slots are occupied. Wait for current work to finish.')
    state.intensive = count + 1
    let released = false
    return () => {
      if (!released) state.intensive = (state.intensive || 1) - 1
      released = true
    }
  }
  private workload(m: ResourceMachine): Workload {
    const state = this.session(m)
    if (state.signal && state.hintUntil > Date.now()) return state.signal
    if (m.hold) return 'work'
    if (m.lease) return 'owner'
    return this.foreground(m) ? 'watch' : 'idle'
  }
  signal(m: ResourceMachine, kind: Workload, app?: string) {
    const state = this.session(m),
      now = Date.now()
    if (kind === 'watch' || kind === 'owner') {
      state.watchedUntil = now + (kind === 'watch' ? 12000 : 8000)
      if (m.running) state.history.lastActive = now
      return
    }
    if (kind === 'failure') {
      state.history.failures++
      this.save(m)
      return
    }
    if (app) state.history.launches++
    state.signal = kind
    state.hintUntil = kind === 'idle' ? 0 : now + 45_000
    if (kind !== 'idle') state.history.lastActive = now
  }
  application(m: ResourceMachine, launch: boolean, success: boolean) {
    const h = this.session(m).history
    if (!success) {
      h.applicationFailures = (h.applicationFailures || 0) + 1
      h.failures++
    } else if (launch) h.launches++
    this.save(m)
  }
  allocated(m: ResourceMachine): Allocation {
    const s = this.session(m)
    // Reserve the larger envelope until the provider verifies a change, including a reduction.
    const active = s.active || copy(m.saved.hardware)
    return s.pending ? max(s.pending, active) : copy(active)
  }
  private pool(machines: ResourceMachine[], org?: string): PoolUsage {
    const pool: PoolUsage = { cpu: 0, memory: 0, active: 0, starting: 0, workloads: 0, queued: 0, intensive: 0 }
    for (const m of machines) {
      if (org && org !== m.org) continue
      if (m.queued !== undefined) pool.queued++
      if (!m.reserved) continue
      const a = this.allocated(m)
      pool.active++
      pool.cpu += a.cpu
      pool.memory += a.memory
      if (!m.running) pool.starting++
      const kind = this.workload(m)
      if (m.hold || m.lease || !['idle', 'watch'].includes(kind)) pool.workloads++
      const leased = this.session(m).intensive || 0
      if (leased) pool.intensive += leased
      else if (heavy(kind) || a.cpu > m.saved.hardware.cpu) pool.intensive++
    }
    return pool
  }
  private rank(m: ResourceMachine, now: number) {
    const deadline = this.ledger()
      .db.prepare(
        "SELECT min(json_extract(data,'$.deadline')) AS due FROM job WHERE org=? AND employee=? AND state IN ('running','queued') AND json_extract(data,'$.deadline')>0",
      )
      .get(m.org, m.employee)?.due
    const urgency = deadline ? Math.max(0, Math.min(8, 8 - (Number(deadline) - now) / 60000)) : 0
    const age = Math.max(0, now - (m.queued ?? now)) / 15000
    return age + urgency + (m.lease ? 30 : this.foreground(m) ? 16 : 0) + m.saved.hardware.priority
  }
  order<T extends ResourceMachine>(waiting: T[]): T[] {
    const now = Date.now()
    return waiting
      .map((m) => ({ m, value: this.rank(m, now) }))
      .sort((a, b) => b.value - a.value || (a.m.queued ?? now) - (b.m.queued ?? now))
      .map((x) => x.m)
  }
  queue(m: ResourceMachine, reason: string) {
    const s = this.session(m)
    if (s.waitStart !== m.queued) {
      s.waitStart = m.queued
      s.history.waits++
      this.save(m)
    }
    s.waiting = reason
  }
  private predict(m: ResourceMachine, kind: Workload) {
    const wanted = copy(m.saved.hardware),
      p = this.policy(m)
    if (p.scaling !== 'adaptive' || !p.burst) return wanted
    const history = this.session(m)
      .history.recent.filter((s) => s.workload === kind)
      .slice(-12)
    const pressure = history.filter((s) => highCpu(s) || highMemory(s)).length >= 3
    if (heavy(kind) || pressure) {
      wanted.cpu = Math.min(p.maxCpu, wanted.cpu + 0.5)
      const observed = history.reduce((peak, s) => Math.max(peak, s.memory / mib), 0)
      wanted.memory = Math.min(
        p.maxMemory,
        Math.max(wanted.memory + 256, Math.ceil((observed * 1.35) / 128) * 128),
      )
    }
    return wanted
  }
  private remaining(m: ResourceMachine, entries: ResourceMachine[], limits: ComputerLimits, host: ResourceHost) {
    const all = this.pool(entries),
      org = this.pool(entries, m.org)
    const company = subtract(limits, org)
    const shared = subtract(host.usable, all)
    const s = this.safety()
    if (host.availableMemory !== undefined) {
      const startup = entries
        .filter((x) => x.reserved && !x.running)
        .reduce((sum, x) => sum + this.allocated(x).memory, 0)
      shared.memory = Math.min(shared.memory, Math.max(0, host.availableMemory - s.reserveMemory - startup))
    }
    return { all, org, company, shared, free: bounded(shared, company) }
  }
  admit(m: ResourceMachine, entries: ResourceMachine[], limits: ComputerLimits, host: ResourceHost): Admission {
    this.all = entries
    const policy = this.policy(m),
      h = m.saved.hardware,
      s = this.session(m)
    const floor = policy.scaling === 'adaptive' ? { cpu: policy.minCpu, memory: policy.minMemory } : copy(h)
    const blocked = (reason: string, reclaim?: 'host' | 'org'): Admission => {
      this.queue(m, reason)
      return { reason, reclaim }
    }
    if (!fits(floor, host.provider) || !fits(floor, limits))
      return { invalid: true, reason: 'Reduce the computer size or raise the execution host limits.' }
    if (
      m.saved.storage >= h.storage * gib ||
      entries.filter((x) => x.org === m.org).reduce((sum, x) => sum + x.saved.storage, 0) >= limits.storage * gib
    )
      return { invalid: true, reason: 'Computer storage limit reached. Free space or increase the limit.' }
    if (host.warning) return blocked(host.warning)
    const { all, org, company, free } = this.remaining(m, entries, limits, host)
    if (all.starting >= this.safety().maxStarting)
      return blocked('Another desktop is starting. Waiting for its readiness check.')
    if (org.active >= limits.active) return blocked('All company desktop slots are occupied.', 'org')
    if (!fits(floor, company)) return blocked('Company CPU or memory is committed to other desktops.', 'org')
    if (!fits(floor, host.usable)) return blocked('The requested minimum exceeds the host safety margin.')
    if (!fits(floor, free)) return blocked('Waiting for CPU or memory capacity on the execution host.', 'host')
    const kind = this.workload(m)
    if (heavy(kind) && all.intensive >= this.safety().maxIntensive)
      return blocked('Intensive workload slots are occupied.')
    const desired = this.predict(m, kind)
    // Minimums permit an adaptive launch, never a live reduction in RAM.
    const allocation = bounded(all.intensive >= this.safety().maxIntensive ? h : desired, free)
    s.active = allocation
    s.startedAt = Date.now()
    s.waiting = undefined
    s.deferred = undefined
    return {
      allocation: copy(allocation),
      reason: equal(h, allocation)
        ? 'Preferred allocation available.'
        : equal(desired, allocation)
          ? 'Reserved extra capacity for ' + kind + '.'
          : 'Starting within the available headroom.',
    }
  }
  started(m: ResourceMachine, verified?: Allocation) {
    const s = this.session(m),
      now = Date.now()
    if (verified) s.active = copy(verified)
    if (s.startedAt !== undefined) s.history.startupMs = Math.max(0, now - s.startedAt)
    s.readyAt = now
    s.history.lastActive = now
    s.cooldownUntil = now + 10000
    this.save(m)
  }
  stopped(m: ResourceMachine) {
    const state = this.session(m)
    this.sessions.set(m.key, {
      history: state.history,
      adjusting: false,
      hintUntil: 0,
      watchedUntil: 0,
      cooldownUntil: 0,
    })
    this.save(m)
  }
  private async apply(
    m: ResourceMachine,
    wanted: Allocation,
    entries: ResourceMachine[],
    limits: ComputerLimits,
    host: ResourceHost,
    why: string,
    manual = false,
  ) {
    const state = this.session(m)
    const defer = (reason: string) => {
      state.deferred = reason
      if (manual) throw Error(reason)
    }
    if (!m.reserved || !m.running || state.adjusting || m.busy)
      return defer('Wait for a running workstation with no maintenance operation.')
    const current = this.allocated(m)
    const p = this.policy(m)
    const growing = wanted.cpu > current.cpu || wanted.memory > current.memory
    if (growing && !p.burst && !fits(wanted, m.saved.hardware)) return defer('Resource bursts are disabled.')
    if (growing && host.warning) return defer(host.warning)
    if (!m.device.resize) return defer('This provider has no verified live resize. Apply changes at restart.')
    if (wanted.memory < current.memory) return defer('Memory reductions wait until the next safe restart.')
    const others = entries.filter((x) => x !== m)
    const { all, free } = this.remaining(m, entries, limits, host)
    if (growing && this.pool(others).intensive >= this.safety().maxIntensive)
      return defer('Waiting for an intensive workload slot.')
    if (growing && !manual && all.queued && !this.foreground(m))
      return defer('Queued computers have priority over background bursts.')
    if (growing && host.memoryPressure === 'elevated' && wanted.memory > current.memory)
      return defer('Host memory pressure is elevated.')
    const cap = {
      cpu: Math.min(current.cpu + free.cpu, p.maxCpu),
      memory: Math.min(current.memory + free.memory, p.maxMemory),
    }
    const target = bounded(wanted, cap)
    if (target.memory < current.memory || target.cpu < p.minCpu || target.memory < p.minMemory)
      return defer('Review active resource limits at restart.')
    if (equal(current, target))
      return defer(
        equal(current, wanted)
          ? 'Already at the requested limits.'
          : 'Burst capacity is unavailable within host or company limits.',
      )
    state.pending = target
    state.adjusting = true
    try {
      const result = await m.device.resize(target.cpu, target.memory)
      if (!equal(result, target)) throw Error('Allocation mismatch.')
      if (!m.running || this.session(m) !== state) return
      state.active = target
      state.deferred = undefined
      if (growing) {
        state.history.boosts++
        if (!manual) state.history.automaticBoosts = (state.history.automaticBoosts || 0) + 1
      }
      state.cooldownUntil = Date.now() + (manual ? 60000 : cooldown)
      this.save(m, why + ' · ' + target.cpu + ' vCPU, ' + target.memory + ' MiB verified')
    } catch {
      if (m.running && this.session(m) === state) {
        // A failed readback can follow a successful write. Keep the larger reservation until inspected.
        state.active = max(current, target)
        state.cooldownUntil = Date.now() + 60000
        state.deferred = 'Live update unverified. Recheck limits before another change.'
        this.save(m, state.deferred)
        if (manual) throw Error(state.deferred)
      }
    } finally {
      state.adjusting = false
      state.pending = undefined
    }
  }
  async boost(m: ResourceMachine, entries: ResourceMachine[], limits: ComputerLimits) {
    const p = this.policy(m)
    const generation = m.generation
    if (!p.burst) throw Error('Enable temporary bursts in the workstation policy first.')
    const host = await this.probe()
    if (generation !== m.generation) throw Error('The computer session changed. Review current limits.')
    await this.apply(
      m,
      { cpu: p.maxCpu, memory: p.maxMemory },
      entries,
      limits,
      host,
      'Owner requested a temporary boost',
      true,
    )
  }
  async before(m: ResourceMachine, kind: Workload, entries: ResourceMachine[], limits: ComputerLimits) {
    this.signal(m, kind)
    if (!m.running || this.policy(m).scaling !== 'adaptive') return
    const current = this.allocated(m),
      wanted = max(current, this.predict(m, kind))
    if (equal(wanted, current)) return
    const host = await this.probe().catch(() => undefined)
    if (host) await this.apply(m, wanted, entries, limits, host, 'Prepared for ' + kind)
  }
  async sample(
    m: ResourceMachine,
    stats: Stats,
    used: number,
    entries: ResourceMachine[],
    limits: ComputerLimits,
  ) {
    this.all = entries
    const state = this.session(m)
    if (!m.running || !m.reserved || state.adjusting) return
    const now = Date.now()
    if (![stats.cpu, stats.memory, used].every((x) => Number.isFinite(x) && x >= 0)) return
    if (
      stats.limitCpu &&
      stats.limitMemory &&
      Number.isFinite(stats.limitCpu) &&
      Number.isFinite(stats.limitMemory)
    ) {
      state.active = { cpu: stats.limitCpu, memory: stats.limitMemory }
    }
    const current = this.allocated(m),
      workload = this.workload(m),
      history = state.history
    const previous = history.recent.at(-1)
    if (stats.oom && stats.oom > (previous && previous.at >= (state.readyAt || 0) ? previous.oom || 0 : 0))
      history.oomEvents = (history.oomEvents || 0) + 1
    history.recent.push({
      at: now,
      cpu: stats.cpu,
      memory: stats.memory,
      oom: stats.oom,
      storage: used,
      workload,
      limit: current,
    })
    history.recent = history.recent.slice(-72)
    if (workload !== 'idle') history.lastActive = now
    this.save(m)
    const host = await this.probe().catch(() => undefined)
    if (!host || this.session(m) !== state || !m.running || state.cooldownUntil > now || m.busy) return
    const p = this.policy(m),
      h = m.saved.hardware
    const recent = history.recent.filter(
      (x) => x.at >= Math.max(now - sampleAge, state.readyAt || 0) && equal(current, x.limit),
    )
    const last = recent.slice(-sustained)
    const stable = last.length === sustained && last[0].at <= now - 8000 && last[0].at >= now - 25000
    if (stable && p.scaling === 'adaptive') {
      const cpu =
        last.reduce((n, s) => n + s.cpu, 0) / sustained >= current.cpu * 78 &&
        last.every((x) => x.cpu >= current.cpu * 60)
      const memory = last.every(highMemory)
      const ceiling = p.burst ? { cpu: p.maxCpu, memory: p.maxMemory } : copy(h)
      const wanted = {
        cpu: cpu ? Math.min(ceiling.cpu, current.cpu + 0.5) : current.cpu,
        memory: memory ? Math.min(ceiling.memory, current.memory + 256) : current.memory,
      }
      if (wanted.cpu > current.cpu || wanted.memory > current.memory) {
        await this.apply(
          m,
          max(current, wanted),
          entries,
          limits,
          host,
          'Sustained ' + (cpu && memory ? 'CPU and memory' : cpu ? 'CPU' : 'memory') + ' demand',
        )
        return
      }
    }
    const quiet = recent.slice(-6)
    if (
      quiet.length >= 6 &&
      quiet[0].at <= now - 25000 &&
      quiet.every((x) => x.cpu < current.cpu * 25) &&
      !this.foreground(m) &&
      !m.hold &&
      !heavy(workload)
    ) {
      if (current.cpu > h.cpu)
        await this.apply(
          m,
          { cpu: h.cpu, memory: current.memory },
          entries,
          limits,
          host,
          'Released CPU after sustained light use',
        )
      if (current.memory > h.memory)
        state.deferred = 'Extra memory remains reserved until safe restart. Live memory reductions are disabled.'
    }
  }
  feedback(m: ResourceMachine, id: string, action: ResourceAction) {
    if (!['keep', 'dismiss', 'disable', 'restore'].includes(action)) throw Error('Unknown recommendation action.')
    const h = this.session(m).history
    if (action === 'restore') {
      h.suppressed = h.suppressed.filter((x) => x !== id)
      delete h.hidden[id]
    } else {
      if (!this.advice(m) || this.advice(m)?.id !== id)
        throw Error('Recommendation changed. Review current evidence.')
      if (action === 'disable') h.suppressed = [...new Set([...h.suppressed, id])]
      else h.hidden[id] = Date.now() + (action === 'keep' ? 30 : 1) * 86400000
    }
    this.save(m, 'Resource recommendation · ' + action)
  }
  private advice(m: ResourceMachine): ResourceAdvice | undefined {
    const history = this.session(m).history,
      h = m.saved.hardware,
      p = this.policy(m)
    const visible = (id: string) => !history.suppressed.includes(id) && !(history.hidden[id] > Date.now())
    const samples = history.recent.filter((x) => x.at >= Date.now() - 7 * 86400000 && x.workload !== 'idle')
    const candidates: ResourceAdvice[] = []
    const suggest = (
      id: string,
      title: string,
      evidence: string,
      benefit: string,
      tradeoff: string,
      proposed?: Allocation,
    ) => {
      if (visible(id))
        candidates.push({
          id,
          title,
          evidence,
          benefit,
          tradeoff,
          restart: !!proposed,
          migration: false,
          expense: 'No provider price supplied. Local resource use may change.',
          proposed,
        })
    }
    const mem = samples.filter(highMemory).length,
      cpu = samples.filter(highCpu).length
    if ((history.oomEvents || 0) > 0 || (mem >= 5 && mem >= samples.length * 0.5)) {
      const memory = Math.min(p.maxMemory, h.memory + 512)
      suggest(
        'memory',
        'Review memory headroom',
        mem +
          ' of ' +
          samples.length +
          ' recent active samples used at least 78% of available memory. ' +
          (history.oomEvents || 0) +
          ' observed memory kill intervals.',
        'More headroom can prevent interrupted work.',
        'Larger reservations reduce concurrent capacity.',
        memory > h.memory ? { cpu: h.cpu, memory } : undefined,
      )
    }
    if (cpu >= 5 && cpu >= samples.length * 0.5) {
      const next = Math.min(p.maxCpu, h.cpu + 0.5)
      suggest(
        'cpu',
        'Review CPU allocation',
        cpu + ' of ' + samples.length + ' active samples exceeded 78% of the CPU limit.',
        'A larger CPU allowance may shorten computation.',
        'Other employees may wait longer.',
        next > h.cpu ? { cpu: next, memory: h.memory } : undefined,
      )
    }
    if (samples.length >= 12 && samples.filter(low).length >= samples.length * 0.9) {
      const cpu = Math.max(p.minCpu, h.cpu - 0.5)
      if (cpu < h.cpu)
        suggest(
          'light',
          'Consider a smaller CPU allocation',
          samples.filter(low).length +
            ' of ' +
            samples.length +
            ' active samples used less than 23% CPU and 47% memory.',
          'Release CPU capacity to the queue.',
          'Heavy tasks may take longer.',
          { cpu, memory: h.memory },
        )
    }
    if (m.saved.storage >= h.storage * gib * 0.8)
      suggest(
        'storage',
        'Review storage usage',
        'The saved home uses ' + Math.round(m.saved.storage / mib) + ' MiB of ' + h.storage + ' GiB.',
        'Leave room for exports and upgrades.',
        'Raising the quota consumes shared disk capacity.',
      )
    if ((history.applicationFailures || 0) >= 3)
      suggest(
        'failure',
        'Check recurring application failures',
        history.applicationFailures + ' failed launches or software changes recorded on this computer.',
        'Review application compatibility and logs before changing limits.',
        'Increasing resources alone may not resolve this.',
      )
    const oldest = history.recent[0],
      newest = history.recent.at(-1)
    if (oldest && newest && newest.at - oldest.at >= 60000 && newest.storage - oldest.storage > gib * 0.5)
      suggest(
        'growth',
        'Review storage growth',
        'Home storage grew ' +
          Math.round((newest.storage - oldest.storage) / mib) +
          ' MiB in ' +
          Math.round((newest.at - oldest.at) / 1000) +
          ' seconds.',
        'Review recent downloads and export destinations before the storage threshold is reached.',
        'Review data retention requirements before moving any files.',
      )
    if ((history.automaticBoosts || 0) >= 3)
      suggest(
        'bursts',
        'Review recurring bursts',
        history.automaticBoosts + ' automatic increases recorded for this computer.',
        'Check whether the preferred capacity still fits repeated workloads.',
        'Increasing preferred limits leaves less room for other employees.',
      )
    if (history.waits >= 3)
      suggest(
        'queue',
        'Review recurring waits',
        history.waits + ' startup requests have waited for resources.',
        'Stagger scheduled work to reduce competition.',
        'Off-peak work may finish later.',
      )
    return candidates[0]
  }
  status(m: ResourceMachine, entries = this.all): ResourceStatus {
    const state = this.session(m),
      h = state.history
    return {
      host: this.host,
      safety: this.safety(),
      company: this.pool(entries, m.org),
      global: this.pool(entries),
      allocated: this.allocated(m),
      policy: this.policy(m),
      waiting: m.queued !== undefined ? state.waiting : undefined,
      recent: h.recent,
      advice: this.advice(m),
      suppressed: h.suppressed,
      latest: h.latest,
      startupMs: h.startupMs,
      lastActive: h.lastActive,
      boosts: h.boosts,
      waits: h.waits,
      launches: h.launches,
      failures: h.failures,
      workload: this.workload(m),
      adapting: state.adjusting,
      deferred: state.deferred,
      sampledAt: h.recent.at(-1)?.at,
    }
  }
}
