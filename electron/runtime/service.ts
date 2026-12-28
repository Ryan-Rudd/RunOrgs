import { Computers } from './computers'
import { z } from 'zod'
import { org } from '../validate'
import { discoverModels, ollamaVision } from '../discovery'
import { Coordinator, id } from './coordinator'
import { discover, install } from './discovery'
import { BrowserManager } from './browser'
import { browserCommand } from './browserContract'
import { oauth, cancelActiveLogin, codexModels } from './auth'
import { selectKnowledge } from './knowledge'
import { awsRequest } from './aws'
import { runEmployee, describeRuntimes, localDigest, validateRuntimePreferences } from './adapters'
import { randomUUID } from 'node:crypto'
import { Connections, routeKey } from './connections'
import { modelIdPattern, reasoningEfforts, type RuntimeCatalog } from './types'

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
const scope = z.strictObject({ orgId: id.optional() })
const modelScope = scope.extend({ employeeId: id.optional() })
const config = modelScope.extend({
  reuseKey: z.literal(true).optional(),
  reasoningEffort: z.enum(reasoningEfforts).optional(),
  provider: z.enum([
    'OpenAI',
    'Anthropic',
    'Google Gemini',
    'OpenRouter',
    'Ollama',
    'Custom OpenAI-compatible endpoint',
    'openai-codex',
  ]),
  model: z.string().trim().min(1).max(300).regex(modelIdPattern),
  key: z.string().trim().min(1).max(65536).optional(),
  endpoint: z.string().max(2048).optional(),
})
const catalogInput = config.omit({ model: true, reasoningEffort: true })
type ProviderInput = z.infer<typeof catalogInput>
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
  private readonly connections: Connections
  private checkout: string
  private test?: Promise<Probe>
  private progress = ''
  private installation?: AbortController
  private cleanup?: Promise<void>
  private lifetime = new AbortController()
  private closing = false
  constructor(readonly root: string) {
    this.browser = new BrowserManager(root)
    this.coordinator = new Coordinator(
      root,
      this.browser,
      runEmployee,
      (orgId, employeeId) => {
        const { connection, key } = this.connections.effective(routeKey(orgId, employeeId))
        return { ...connection, checkout: this.checkout, apiKey: key }
      },
      this.computers,
    )
    this.checkout = this.coordinator.ledger.get('checkout', '') || process.env.RUNORGS_HERMES_CHECKOUT || ''
    this.connections = new Connections(this.coordinator)
  }
  async restore() {
    if (!process.parentPort)
      this.computers.sync(
        this.coordinator.ledger.get<string[]>('enabled', []).map((id) => this.coordinator.ledger.org(id)),
      )
    await Promise.all(
      [...this.connections.entries()].map(async ([orgId, session]) => {
        const { provider, model, endpoint, localDigest, reasoningEffort } = session.connection
        if (provider !== 'Ollama' && provider !== 'openai-codex') return
        try {
          const [company, employeeId] = orgId?.split(':') ?? []
          await this.configure(
            { orgId: company, employeeId, provider, model, endpoint, reasoningEffort },
            localDigest,
          )
        } catch {
          /* An unavailable company override stays offline until reverified. */
        }
      }),
    )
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
  private credential(input: ProviderInput) {
    const { provider, endpoint, key, reuseKey } = input
    const orgId = routeKey(input.orgId, input.employeeId)
    this.connections.requireCompany(orgId)
    const current = this.connections.effective(orgId)
    if (!reuseKey) return key
    if (
      key ||
      !current.key ||
      current.connection.provider !== provider ||
      current.connection.endpoint !== endpoint
    )
      throw Error('Enter a new key for this provider and endpoint.')
    return current.key
  }
  private async catalog(
    input: ProviderInput,
    key?: string,
    levels?: Map<string, string[]>,
    imageModels?: Set<string>,
  ) {
    const { provider, endpoint } = input
    if (provider === 'openai-codex') {
      if (key || endpoint) throw Error('Codex requires device sign-in.')
      const info = await this.probe()
      if (!info.ready) throw Error(info.detail)
      return codexModels(this.root, this.checkout, this.lifetime.signal, fetch, levels, imageModels)
    }
    const name = provider === 'Custom OpenAI-compatible endpoint' ? 'Custom' : provider
    if (endpoint && name !== 'Custom' && name !== 'Ollama') throw Error('Hosted provider endpoints are fixed.')
    if (name === 'Ollama' && key) throw Error('Use a local Ollama connection without an API key.')
    if (key && endpoint?.includes(key)) throw Error('Enter credentials only in the key field.')
    const models = await discoverModels({ name, key, endpoint }, async () => true)
    return models.filter((model) => config.shape.model.safeParse(model).success)
  }
  private async configure(input: unknown, expectedDigest?: string, fallback?: () => void) {
    if (this.installation) throw Error('Wait for installation to finish.')
    const parsed = config.parse(input)
    const { provider, model, endpoint, reasoningEffort } = parsed
    const orgId = routeKey(parsed.orgId, parsed.employeeId)
    if (reasoningEffort && provider !== 'openai-codex' && (provider !== 'OpenAI' || model !== 'gpt-6.3-astra'))
      throw Error('This reasoning setting requires OpenAI GPT-6.3 Astra.')
    const key = this.credential(parsed)
    if (key && (model.includes(key) || endpoint?.includes(key)))
      throw Error('Enter credentials only in the key field.')
    const current = this.connections.effective(orgId)
    const verify = this.connections.begin(orgId)
    const info = await this.probe()
    this.lifetime.signal.throwIfAborted()
    if (!info.ready) throw Error(info.detail)
    const levels = new Map<string, string[]>()
    const imageModels = new Set<string>()
    const catalog = await this.catalog(parsed, key, levels, imageModels)
    if (provider === 'openai-codex' && reasoningEffort && !levels.get(model)?.includes(reasoningEffort))
      throw Error('This model does not support that reasoning effort.')
    if (!catalog.includes(model))
      throw Error('Model not found in this provider catalog. Refresh the list and choose another model.')
    const vision =
      provider === 'Ollama'
        ? await ollamaVision(model, endpoint)
        : provider === 'openai-codex'
          ? imageModels.has(model)
          : undefined
    // Preserve ordinary Hermes connections even if this server cannot attest to
    // an installed local model. The direct runtime requires a bound digest.
    const digest =
      provider === 'Ollama'
        ? await localDigest({ provider, model, endpoint }, this.lifetime.signal).catch(() => undefined)
        : undefined
    if (expectedDigest && expectedDigest !== digest)
      throw Error('The installed model changed. Verify the model again in AI providers.')
    this.lifetime.signal.throwIfAborted()
    verify()
    if (parsed.reuseKey && this.connections.effective(orgId) !== current)
      throw Error('Connection changed. Try again.')
    fallback?.()
    const sameCredential =
      (!orgId || this.connections.hasOverride(orgId)) &&
      current.connection.provider === provider &&
      current.connection.endpoint === endpoint &&
      current.key === key
    const connectionId = key ? (sameCredential && current.connection.connectionId) || randomUUID() : undefined
    return this.connections.activate(
      orgId,
      {
        provider,
        model,
        endpoint,
        vision,
        reasoningEffort,
        connectionId,
        ready: true,
        verifiedAt: Date.now(),
        localDigest: digest,
      },
      key,
    )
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
        this.connections.sync(keys)
        this.computers.sync(orgs)
        return { ok: true }
      }
      case 'health':
        return { ...c.health(), remote }
      case 'limits':
        l.set('limits', limits.parse(data))
        return c.health()
      case 'pauseRoutine':
        return c.pauseRoutine(data)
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
      case 'workstationHost': {
        const { orgId } = scope.parse(data)
        this.connections.requireCompany(orgId)
        return this.computers.host(orgId, remote)
      }
      case 'computer':
        return this.computers.request(data, remote)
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
      case 'config': {
        const { orgId, employeeId } = modelScope.parse(data)
        return this.connections.describe(routeKey(orgId, employeeId))
      }
      case 'models': {
        const { includeLevels, ...input } = catalogInput
          .extend({ includeLevels: z.literal(true).optional() })
          .parse(data)
        if (remote && input.provider === 'openai-codex') throw Error('Codex requires a local connection.')
        const levels = new Map<string, string[]>()
        const ids = await this.catalog(input, this.credential(input), levels)
        return includeLevels ? { ids, levels: Object.fromEntries(levels) } : ids
      }
      case 'inheritProvider': {
        const { orgId, employeeId } = modelScope.required({ orgId: true }).parse(data)
        return this.connections.inherit(routeKey(orgId, employeeId)!)
      }
      case 'adapters': {
        const { orgId } = scope.parse(data)
        const route = this.connections.describe(orgId)
        return {
          adapters: describeRuntimes(route),
          fallback:
            remote || (route.localDigest && route.ready)
              ? undefined
              : this.connections.fallback(orgId && this.connections.hasOverride(orgId) ? orgId : undefined),
        } satisfies RuntimeCatalog
      }
      case 'localFallback': {
        const args = z
          .strictObject({
            orgId: id,
            employeeId: id,
            company: z.literal(true).optional(),
            model: config.shape.model,
            endpoint: z.string().max(2048),
            digest: z.string().regex(/^[a-f\d]{64}$/i),
          })
          .parse(data)
        const orgId = args.company ? args.orgId : undefined
        const check = () => {
          if (this.connections.hasOverride(args.orgId) !== !!args.company)
            throw Error('The company provider changed. Review the current connection.')
          this.connections.checkIdle(orgId, true)
          const { e } = c.authorize(args.orgId, args.employeeId)
          if (e.profile?.runtimeFallback !== 'local')
            throw Error('Enable the local fallback for this employee first.')
          const stored = this.connections.fallback(orgId)
          if (
            !stored ||
            stored.model !== args.model ||
            stored.digest !== args.digest ||
            stored.endpoint !== args.endpoint
          )
            throw Error('The saved fallback changed. Verify it in AI providers.')
        }
        check()
        const configured = await this.configure(
          { orgId, provider: 'Ollama', endpoint: args.endpoint, model: args.model },
          args.digest,
          check,
        )
        l.log(
          args.orgId,
          'Runtime',
          'Owner switched the ' + (orgId ? 'company' : 'shared') + ' provider to the verified local fallback.',
        )
        return configured
      }
      case 'configure': {
        if (remote && config.parse(data).provider === 'openai-codex')
          throw Error('Codex requires a local connection.')
        return this.configure(data)
      }
      case 'disconnect':
        z.strictObject({}).parse(data)
        this.connections.disconnectShared()
        return { ok: true }
      case 'oauth': {
        const { action } = z
          .strictObject({ action: z.enum(['start', 'status', 'cancel', 'disconnect']) })
          .parse(data)
        if (action === 'disconnect') this.connections.invalidate('openai-codex')
        const result = await this.probe()
        this.lifetime.signal.throwIfAborted()
        if (!result.ready && action === 'start') throw Error(result.detail)
        const auth = await oauth(this.root, this.checkout, action)
        if (['reauthentication-required', 'disconnected', 'rate-limited'].includes(auth.state))
          this.connections.invalidate('openai-codex')
        return auth
      }
      case 'discover': {
        const info = await this.probe(!this.installation)
        if (!info.ready) this.connections.invalidate()
        return { ...info, progress: this.progress, installing: !!this.installation }
      }
      case 'select': {
        if (this.installation || c.active.size) throw Error('Wait for installation and active work to finish.')
        const { checkout } = z.strictObject({ checkout: z.string().min(1).max(4096) }).parse(data)
        const info = await discover(this.root, checkout, this.lifetime.signal)
        this.lifetime.signal.throwIfAborted()
        if (!info.ready) throw Error(info.detail)
        this.connections.invalidate()
        this.connections.disconnectShared()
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
        this.connections.invalidate()
        this.connections.disconnectShared()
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
