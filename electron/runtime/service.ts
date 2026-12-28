import { Computers } from './computers'
import { z } from 'zod'
import { org } from '../validate'
import { discoverModels, ollamaVision } from '../discovery'
import { Coordinator, id } from './coordinator'
import { discover, install } from './discovery'
import { BrowserManager } from './browser'
import { browserCommand } from './browserContract'
import { oauth, cancelActiveLogin } from './auth'
import { selectKnowledge } from './knowledge'
import { awsRequest } from './aws'
import { runEmployee, describeRuntimes, localDigest, validateRuntimePreferences } from './adapters'
import type { Connection, RuntimeCatalog } from './types'

const projection = org
  .pick({
    id: true,
    name: true,
    employees: true,
    policies: true,
    settings: true,
    autonomy: true,
    objective: true,
    paused: true,
    timezone: true,
  })
  .extend({ knowledge: org.shape.knowledge.optional() })
  .array()
const empty: Connection = { provider: '', model: '', ready: false }
const config = z.strictObject({
  provider: z.enum([
    'OpenAI',
    'Anthropic',
    'Google Gemini',
    'OpenRouter',
    'Ollama',
    'Custom OpenAI-compatible endpoint',
    'openai-codex',
  ]),
  model: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .regex(/^[\w.\-/:@+]+$/),
  key: z.string().trim().min(1).max(65536).optional(),
  endpoint: z.string().max(2048).optional(),
})
const status = z.strictObject({ cursor: z.number().int().nonnegative(), session: z.string().max(128) })
const limits = z.strictObject({
  maxWorkers: z.number().int().min(1).max(16),
  dailyLimit: z.number().int().min(1).max(10000),
})
type Probe = Awaited<ReturnType<typeof discover>>

export class Service {
  readonly computers = new Computers(() => this.coordinator)
  readonly browser: BrowserManager
  readonly coordinator: Coordinator
  private route: Connection = { ...empty }
  private key?: string
  private checkout: string
  private test?: Promise<Probe>
  private progress = ''
  private installation?: AbortController
  private cleanup?: Promise<void>
  private lifetime = new AbortController()
  private generation = 0
  private closing = false
  constructor(readonly root: string) {
    this.browser = new BrowserManager(root)
    this.coordinator = new Coordinator(
      root,
      this.browser,
      runEmployee,
      () => ({
        ...this.route,
        checkout: this.checkout,
        apiKey: this.key,
      }),
      this.computers,
    )
    this.checkout = this.coordinator.ledger.get('checkout', '') || process.env.RUNORGS_HERMES_CHECKOUT || ''
    this.route = { ...this.coordinator.ledger.get('connection', empty), ready: false }
  }
  async restore() {
    if (!process.parentPort)
      this.computers.sync(
        this.coordinator.ledger.get<string[]>('enabled', []).map((id) => this.coordinator.ledger.org(id)),
      )
    const { provider, model, endpoint } = this.route
    if (provider === 'Ollama' || provider === 'openai-codex') {
      try {
        await this.configure({ provider, model, endpoint }, this.route.localDigest)
      } catch {
        /* Leave offline until verified by owner. */
      }
    }
  }
  private probe(recheck = false) {
    if (!this.test || recheck)
      this.test = discover(this.root, this.checkout || undefined, this.lifetime.signal).then((info) => {
        this.lifetime.signal.throwIfAborted()
        if (info.ready) this.checkout = info.checkout
        return info
      })
    return this.test
  }
  private disconnect() {
    this.generation++
    this.key = undefined
    this.route = { ...empty }
    this.coordinator.ledger.set('connection', this.route)
    this.coordinator.ledger.set('fallbackConnection', null)
    for (const control of this.coordinator.active.values()) control.abort()
  }
  private fallback() {
    return this.coordinator.ledger.get<RuntimeCatalog['fallback']>('fallbackConnection', undefined) || undefined
  }
  private assertIdle() {
    const c = this.coordinator
    if (
      c.active.size ||
      c.db.prepare("SELECT 1 FROM job WHERE state IN ('queued','blocked','running','waiting') LIMIT 1").get()
    )
      throw Error('Complete or stop outstanding work before changing the shared provider.')
  }
  private async configure(input: unknown, expectedDigest?: string, fallback?: () => void) {
    if (this.installation) throw Error('Wait for installation to finish.')
    const { provider, model, endpoint, key } = config.parse(input)
    const generation = ++this.generation
    const info = await this.probe()
    this.lifetime.signal.throwIfAborted()
    if (!info.ready) throw Error(info.detail)
    if (key && (model.includes(key) || endpoint?.includes(key)))
      throw Error('Enter credentials only in the key field.')
    if (provider === 'openai-codex') {
      if (key || endpoint) throw Error('Codex requires device sign-in.')
      const result = await oauth(this.root, this.checkout, 'status')
      if (result.state !== 'connected') throw Error(result.detail)
    } else {
      const name = provider === 'Custom OpenAI-compatible endpoint' ? 'Custom' : provider
      if (endpoint && name !== 'Custom' && name !== 'Ollama') throw Error('Hosted provider endpoints are fixed.')
      if (name === 'Ollama' && key) throw Error('Use a local Ollama connection without an API key.')
      const catalog = await discoverModels({ name, key, endpoint }, async () => true)
      if (!catalog.includes(model)) throw Error('Model not found in this provider catalog. Use its exact ID.')
    }
    const vision = provider === 'Ollama' ? await ollamaVision(model, endpoint) : undefined
    // Preserve ordinary Hermes connections even if this server cannot attest to
    // an installed local model. The direct runtime requires a bound digest.
    const digest =
      provider === 'Ollama'
        ? await localDigest({ provider, model, endpoint }, this.lifetime.signal).catch(() => undefined)
        : undefined
    if (expectedDigest && expectedDigest !== digest)
      throw Error('The installed model changed. Verify the model again in Infrastructure.')
    if (generation !== this.generation || this.closing) throw Error('Connection changed. Try again.')
    fallback?.()
    this.key = key
    this.route = { provider, model, endpoint, vision, ready: true, verifiedAt: Date.now(), localDigest: digest }
    if (digest)
      this.coordinator.ledger.set('fallbackConnection', {
        model,
        endpoint: endpoint || 'http://127.0.0.1:11434',
        digest,
      })
    this.coordinator.ledger.set('connection', this.route)
    return this.route
  }
  async request(method: string, data: unknown, remote = false): Promise<unknown> {
    if (this.closing) throw Error('Execution service is shutting down.')
    if (remote && ['install', 'select', 'oauth', 'aws', 'localFallback'].includes(method))
      throw Error('This operation requires a local service.')
    const c = this.coordinator,
      l = c.ledger
    switch (method) {
      case 'sync': {
        const orgs = projection.parse(data)
        const keys = new Set<string>()
        for (const o of orgs) {
          if (keys.has(id.parse(o.id)) || o.settings.execution !== 'hermes')
            throw Error('Invalid execution company.')
          o.knowledge = selectKnowledge(o)
          validateRuntimePreferences(o)
          keys.add(o.id)
          const staff = new Set<string>()
          for (const e of o.employees) {
            if (staff.has(id.parse(e.id))) throw Error('Duplicate employee.')
            staff.add(e.id)
          }
        }
        c.sync(orgs)
        this.computers.sync(orgs)
        return { ok: true }
      }
      case 'health':
        return { ...c.health(), remote }
      case 'limits':
        l.set('limits', limits.parse(data))
        return c.health()
      case 'schedule':
        return c.schedule(data)
      case 'schedules': {
        const { orgId } = z.strictObject({ orgId: id }).parse(data)
        return l.schedules().filter((s) => s.orgId === orgId)
      }
      case 'unschedule': {
        const args = z.strictObject({ orgId: id, id: z.uuid() }).parse(data)
        if (!c.db.prepare('DELETE FROM schedule WHERE org=? AND id=?').run(args.orgId, args.id).changes)
          throw Error('Schedule no longer exists.')
        l.log(args.orgId, 'Schedule', 'Owner removed a schedule.')
        return { ok: true }
      }
      case 'snapshot': {
        const { cursor, session } = status.parse(data)
        return l.snapshot(cursor, session, l.get<string[]>('enabled', []), c.partial)
      }
      case 'intelligence':
        return c.intelligence.request(data)
      case 'budget': {
        const { orgId } = z.object({ orgId: id }).parse(data)
        if (!l.get<string[]>('enabled', []).includes(orgId)) throw Error('Company is not enabled for execution.')
        return c.budget.request(orgId, data)
      }
      case 'enqueue':
        return c.enqueue(data)
      case 'decision':
        return c.decision(data)
      case 'control':
        return c.control(data)
      case 'privateInput':
        if (remote) throw Error('Private fill requires a local service.')
        return this.computers.privateInput(data)
      case 'drive':
        return this.computers.driveRequest(data)
      case 'computer':
        return this.computers.request(data)
      case 'emergency': {
        const { paused, orgId } = z.strictObject({ paused: z.boolean(), orgId: id.optional() }).parse(data)
        const result = c.emergency(data)
        if (paused) await this.computers.halt(orgId)
        return result
      }
      case 'aws':
        return awsRequest(data)
      case 'browser': {
        const command = browserCommand.parse(data)
        const cleanup = ['status', 'stop', 'abandon', 'release'].includes(command.action)
        const { e } = c.authorize(command.orgId, command.employeeId, cleanup)
        if (e.permissions?.browse === false && !cleanup) throw Error('Browser access is suspended.')
        return this.browser.request(command)
      }
      case 'config':
        return this.route
      case 'adapters':
        return {
          adapters: describeRuntimes(this.route),
          fallback: remote || (this.route.localDigest && this.route.ready) ? undefined : this.fallback(),
        } satisfies RuntimeCatalog
      case 'localFallback': {
        const args = z
          .strictObject({
            orgId: id,
            employeeId: id,
            model: config.shape.model,
            endpoint: z.string().max(2048),
            digest: z.string().regex(/^[a-f\d]{64}$/i),
          })
          .parse(data)
        const check = () => {
          this.assertIdle()
          const { e } = c.authorize(args.orgId, args.employeeId)
          if (e.profile?.runtimeFallback !== 'local')
            throw Error('Enable the local fallback for this employee first.')
          const stored = this.fallback()
          if (
            !stored ||
            stored.model !== args.model ||
            stored.digest !== args.digest ||
            stored.endpoint !== args.endpoint
          )
            throw Error('The saved fallback changed. Verify it in Infrastructure.')
        }
        check()
        const configured = await this.configure(
          { provider: 'Ollama', endpoint: args.endpoint, model: args.model },
          args.digest,
          check,
        )
        l.log(args.orgId, 'Runtime', 'Owner switched the shared provider to the verified local fallback.')
        return configured
      }
      case 'configure': {
        if (remote && config.parse(data).provider === 'openai-codex')
          throw Error('Codex requires a local connection.')
        return this.configure(data)
      }
      case 'disconnect':
        this.disconnect()
        return { ok: true }
      case 'oauth': {
        const { action } = z
          .strictObject({ action: z.enum(['start', 'status', 'cancel', 'disconnect']) })
          .parse(data)
        if (action === 'disconnect' && this.route.provider === 'openai-codex') this.disconnect()
        const result = await this.probe()
        this.lifetime.signal.throwIfAborted()
        if (!result.ready && action === 'start') throw Error(result.detail)
        const auth = await oauth(this.root, this.checkout, action)
        if (
          this.route.provider === 'openai-codex' &&
          ['reauthentication-required', 'disconnected', 'rate-limited'].includes(auth.state)
        )
          this.route.ready = false
        return auth
      }
      case 'discover': {
        const info = await this.probe(!this.installation)
        if (!info.ready) this.route.ready = false
        return { ...info, progress: this.progress, installing: !!this.installation }
      }
      case 'select': {
        if (this.installation || c.active.size) throw Error('Wait for installation and active work to finish.')
        const { checkout } = z.strictObject({ checkout: z.string().min(1).max(4096) }).parse(data)
        const info = await discover(this.root, checkout, this.lifetime.signal)
        this.lifetime.signal.throwIfAborted()
        if (!info.ready) throw Error(info.detail)
        this.disconnect()
        this.checkout = info.checkout
        l.set('checkout', this.checkout)
        this.test = Promise.resolve(info)
        this.progress = ''
        return this.checkout
      }
      case 'install': {
        const { action } = z.strictObject({ action: z.enum(['start', 'cancel']) }).parse(data)
        if (action === 'cancel') {
          this.installation?.abort()
          return { ok: true }
        }
        if (this.installation || c.active.size) throw Error('Wait for installation and active work to finish.')
        this.disconnect()
        this.installation = new AbortController()
        this.progress = 'Preparing installation…'
        this.cleanup = install(this.root, this.installation.signal, (m) => {
          this.progress = m
        })
          .then((path) => {
            if (this.closing) return
            this.checkout = path
            l.set('checkout', path)
            this.progress = 'Installation verified.'
          })
          .catch((e) => {
            this.progress = this.installation?.signal.aborted ? 'Installation cancelled.' : e.message
          })
          .finally(() => {
            this.installation = undefined
            this.test = undefined
          })
        return { ok: true }
      }
      default:
        throw Error('Unknown execution request.')
    }
  }
  async close() {
    this.closing = true
    this.installation?.abort()
    this.lifetime.abort()
    await this.computers.close()
    await Promise.allSettled([this.cleanup, this.test, cancelActiveLogin(this.root), this.coordinator.close()])
  }
}
