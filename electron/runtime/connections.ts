import type { Coordinator } from './coordinator'
import type { Connection, RuntimeCatalog } from './types'

// Both IDs are validated by the runtime and cannot contain a colon.
export function routeKey(orgId?: string, employeeId?: string) {
  if (employeeId && !orgId) throw Error('Employee connections require a company.')
  return employeeId ? orgId + ':' + employeeId : orgId
}

type Session = { connection: Connection; key?: string }
const empty = (): Connection => ({ provider: '', model: '', ready: false })
const fallbackKey = (orgId?: string) => (orgId ? 'fallbackConnection:' + orgId : 'fallbackConnection')

/** A missing override inherits the shared default. An offline override never does.
 * Only public connection fields reach SQLite. Session credentials live here. */
export class Connections {
  private shared: Session
  private readonly overrides = new Map<string, Session>()
  private readonly pending = new Map<string | undefined, symbol>()

  constructor(private readonly coordinator: Coordinator) {
    const ledger = coordinator.ledger
    this.shared = { connection: { ...ledger.get('connection', empty()), ready: false } }
    for (const [orgId, connection] of ledger.get<[string, Connection][]>('companyConnections', []))
      this.overrides.set(orgId, { connection: { ...connection, ready: false } })
  }

  *entries(): Iterable<[string | undefined, Session]> {
    yield [undefined, this.shared]
    yield* this.overrides
  }

  requireCompany(orgId?: string) {
    if (!orgId) return
    const [company, employee] = orgId.split(':')
    if (!this.coordinator.ledger.get<string[]>('enabled', []).includes(company))
      throw Error('Company is not enabled for execution.')
    if (employee && !this.coordinator.ledger.org(company).employees.some((e) => e.id === employee && !e.archived))
      throw Error('Employee is unavailable.')
  }

  hasOverride(orgId: string) {
    return this.overrides.has(orgId)
  }

  effective(orgId?: string) {
    if (!orgId) return this.shared
    return this.overrides.get(orgId) ?? this.overrides.get(orgId.split(':')[0]) ?? this.shared
  }

  describe(orgId?: string) {
    this.requireCompany(orgId)
    const { connection, key } = this.effective(orgId)
    return {
      ...connection,
      hasKey: !!key,
      ...(orgId
        ? { overridden: this.hasOverride(orgId) }
        : { overriddenOrgIds: [...this.overrides.keys()].filter((key) => !key.includes(':')) }),
    }
  }

  private affects(orgId: string | undefined, jobOrg: string, employeeId: string) {
    const employee = routeKey(jobOrg, employeeId)!
    if (orgId === employee) return true
    if (this.hasOverride(employee)) return false
    return orgId ? jobOrg === orgId : !this.hasOverride(jobOrg)
  }

  checkIdle(orgId?: string, includeQueued = false) {
    this.requireCompany(orgId)
    const states = includeQueued ? ['queued', 'blocked', 'running', 'waiting'] : ['running']
    if (this.coordinator.ledger.list(states).some((j) => this.affects(orgId, j.orgId, j.employeeId)))
      throw Error(
        'Complete or stop outstanding work before changing ' +
          (orgId ? 'this company’s' : 'the shared') +
          ' provider.',
      )
  }

  // A slower verification must never overwrite a later selection or restore
  // a credential after the owner removed this company or its connection.
  begin(orgId?: string) {
    this.checkIdle(orgId)
    const token = Symbol()
    this.pending.set(orgId, token)
    return () => {
      if (this.pending.get(orgId) !== token) throw Error('Connection changed. Try again.')
      this.checkIdle(orgId)
    }
  }

  private save(orgId: string | undefined, session?: Session) {
    const ledger = this.coordinator.ledger
    const next = new Map(this.overrides)
    if (orgId) {
      if (session) next.set(orgId, session)
      else next.delete(orgId)
    }
    ledger.atomic(() => {
      const route = session?.connection
      if (!session) ledger.set(fallbackKey(orgId), null)
      else if (route?.localDigest)
        ledger.set(fallbackKey(orgId), {
          model: route.model,
          endpoint: route.endpoint || 'http://127.0.0.1:11434',
          digest: route.localDigest,
          ...(orgId ? { company: true } : {}),
        })
      if (orgId) {
        ledger.set(
          'companyConnections',
          [...next].map(([id, s]) => [id, s.connection]),
        )
        ledger.log(
          orgId.split(':')[0],
          'Runtime',
          orgId.includes(':')
            ? session
              ? 'Employee provider verified.'
              : 'Employee returned to the company default.'
            : session
              ? 'Company provider verified.'
              : 'Restored the shared provider default.',
        )
      } else ledger.set('connection', route ?? empty())
    })
    this.pending.delete(orgId)
    if (!orgId) this.shared = session || { connection: empty() }
    else if (session) this.overrides.set(orgId, session)
    else this.overrides.delete(orgId)
  }

  activate(orgId: string | undefined, connection: Connection, key?: string) {
    this.save(orgId, { connection, key })
    return this.describe(orgId)
  }

  inherit(orgId: string) {
    this.checkIdle(orgId)
    this.save(orgId)
    return this.describe(orgId)
  }

  fallback(orgId?: string) {
    return this.coordinator.ledger.get<RuntimeCatalog['fallback']>(fallbackKey(orgId), undefined) || undefined
  }

  disconnectShared() {
    this.save(undefined)
    for (const j of this.coordinator.ledger.list(['running']))
      if (this.affects(undefined, j.orgId, j.employeeId)) this.coordinator.active.get(j.id)?.abort()
  }

  invalidate(provider?: string) {
    if (!provider) this.pending.clear()
    for (const [id, s] of this.entries()) {
      if (provider && s.connection.provider !== provider) continue
      this.pending.delete(id)
      s.connection.ready = false
      s.key = undefined
    }
    for (const j of this.coordinator.ledger.list(['running']))
      if (!this.effective(routeKey(j.orgId, j.employeeId)).connection.ready)
        this.coordinator.active.get(j.id)?.abort()
  }

  sync(enabled: Set<string>) {
    const available = (key: string) => {
      const [company, employee] = key.split(':')
      return (
        enabled.has(company) &&
        (!employee || this.coordinator.ledger.org(company).employees.some((e) => e.id === employee && !e.archived))
      )
    }
    for (const orgId of this.pending.keys()) if (orgId && !available(orgId)) this.pending.delete(orgId)
    for (const [orgId, s] of this.overrides) {
      if (available(orgId)) continue
      s.connection.ready = false
      s.key = undefined
    }
  }
}
