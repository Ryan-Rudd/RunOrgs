import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Workspace } from '../../src/model'
import { usesHermes } from '../../src/operations/execution'
import type { Credentials } from '../credentials'
import { desktopEnabled } from './actions'

const id = z.string().regex(/^[\w-]{1,128}$/)
const item = { orgId: id, itemId: id }
const duration = z.literal([1, 24, 168, 720])
const origin = z
  .string()
  .max(300)
  .refine((value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && !url.port && url.origin === value
    } catch {
      return false
    }
  })
const account = z
  .string()
  .min(1)
  .max(320)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const scope = z.strictObject({ origin, username: account, attempts: z.array(id).max(128) })

const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list'), orgId: id, employeeId: id }),
  z.strictObject({ action: z.literal('inspect'), ...item }),
  z.strictObject({
    action: z.literal('grant'),
    ...item,
    employeeId: id.nullable(),
    hours: duration,
  }),
  z.strictObject({
    action: z.literal('autoGrant'),
    ...item,
    employeeId: id,
    hours: duration,
  }),
  z.strictObject({
    action: z.literal('connect'),
    orgId: id,
    employeeId: id,
    origin,
    taskId: id,
    lease: z.uuid(),
  }),
  z.strictObject({ action: z.literal('revoke'), ...item, employeeId: id.nullable() }),
  z.strictObject({ action: z.literal('fill'), ...item, employeeId: id, lease: z.uuid() }),
])
const grant = z.strictObject({
  id,
  employeeId: id,
  expiresAt: z.number().int().positive(),
  scope: scope.optional(),
})
const event = z.strictObject({
  action: z.enum(['grant', 'revoke', 'authorize', 'filled', 'failed']),
  employeeId: id.nullable(),
  at: z.number().int(),
  expiresAt: z.number().int().optional(),
})
const policy = z.strictObject({
  version: z.string().length(64),
  grants: z.array(grant),
  history: z.array(event).max(200),
})

export type ComputerVaultRequest = z.infer<typeof request>
export type ComputerVaultResult = {
  items: { id: string; name: string }[]
  grants: { employeeId: string; expiresAt: number; automaticOrigin?: string }[]
  history: z.infer<typeof event>[]
  filled: boolean
}

type Consent = {
  company: string
  employee: string
  login: string
  website: string
  automatic?: { username: string; hours: number }
}
type PrivateInput = (
  orgId: string,
  employeeId: string,
  password: string,
  lease: string,
  login?: { origin: string; taskId: string; username: string },
  guard?: () => void,
) => Promise<unknown>
const denied = () =>
  Error('Private login unavailable. Check the active company, encryption, grant and owner control.')

function binding(login: Workspace['orgs'][number]['vault'][number]) {
  const website = login.data?.website
  if (typeof website !== 'string' || !website) return
  try {
    const url = new URL(website)
    if (url.username || url.password || url.search || url.hash) return
    const validated = scope.safeParse({ origin: url.origin, username: login.data?.username, attempts: [] })
    if (validated.success) return validated.data
  } catch {
    return
  }
}

// Access policy stays in encrypted storage beside the password. Workspace
// metadata (including imported demo grants) is never an authorization source.
export class DesktopVault {
  constructor(
    private readonly credentials: Credentials,
    private readonly read: () => Workspace | null | undefined,
    private readonly privateInput: PrivateInput,
  ) {}

  private active(orgId: string) {
    const ws = this.read()
    const org = ws?.orgs.find((org) => org.id === orgId)
    if (!ws?.ready || ws.prefs.locked || ws.active !== orgId || !org || !usesHermes(org)) throw denied()
    return org
  }

  private login(orgId: string, itemId: string) {
    const org = this.active(orgId)
    const login = org.vault.find((v) => v.id === itemId && !v.trashed && v.type === 'Logins')
    if (!login) throw denied()
    const ref = 'vault:' + orgId + ':' + itemId
    const version = this.credentials.computerVersion(ref)
    if (!version) throw denied()
    const stored = this.credentials.computerPolicy(ref)
    const state = stored === undefined ? { version, grants: [], history: [] } : policy.parse(stored)
    // Password replacement cancels every prior authorization, even when
    // credentials were changed outside the grants panel.
    if (state.version !== version) {
      state.version = version
      state.grants = []
    }
    const employees = org.employees.filter((e) => !e.archived && desktopEnabled(org, e))
    const active = new Set(employees.map((e) => e.id))
    function eligible(employeeId: string) {
      return (
        !org.paused && employees.find((e) => e.id === employeeId && !e.paused && e.permissions?.browse !== false)
      )
    }
    function allowed(employeeId: string) {
      return state.grants.find(
        (g) => g.employeeId === employeeId && active.has(employeeId) && g.expiresAt > Date.now(),
      )
    }
    return { org, login, ref, state, employees, allowed, eligible }
  }

  private log(ref: string, state: z.infer<typeof policy>, entry: Omit<z.infer<typeof event>, 'at'>) {
    state.history.unshift({ ...entry, at: Date.now() })
    state.history = state.history.slice(0, 200)
    this.credentials.setComputerPolicy(ref, policy.parse(state))
  }

  async request(input: unknown, consent: (details: Consent) => Promise<boolean>): Promise<ComputerVaultResult> {
    try {
      const data = request.parse(input)
      const { orgId } = data
      const org = this.active(orgId)
      const result: ComputerVaultResult = { items: [], grants: [], history: [], filled: false }
      if (data.action === 'connect') {
        const { employeeId, origin, taskId, lease } = data
        // Never choose between accounts. A manual grant does not confer
        // unattended use, even when its metadata names the current site.
        const matching = () => {
          const matches = []
          for (const login of this.active(orgId).vault) {
            if (login.type !== 'Logins' || login.trashed || binding(login)?.origin !== origin) continue
            if (!this.credentials.computerVersion('vault:' + orgId + ':' + login.id)) continue
            const record = this.login(orgId, login.id)
            const access = record.allowed(employeeId)
            if (!access?.scope || access.scope.origin !== origin) continue
            if (!record.eligible(employeeId) || binding(record.login)?.username !== access.scope.username)
              throw denied()
            matches.push({ record, access, scope: access.scope })
          }
          return matches
        }
        const options = matching()
        if (options.length !== 1) return result
        const { record, access, scope } = options[0]
        if (scope.attempts.includes(taskId) || scope.attempts.length >= 128) throw denied()
        // Consume before crossing IPC. An uncertain outcome, reconnect,
        // double mount or interrupted reply must never replay a login attempt.
        scope.attempts.push(taskId)
        this.log(record.ref, record.state, { action: 'authorize', employeeId })
        const check = () => {
          const current = matching()
          if (
            current.length !== 1 ||
            current[0].access.id !== access.id ||
            current[0].record.ref !== record.ref ||
            current[0].record.state.version !== record.state.version ||
            current[0].scope.username !== scope.username ||
            !current[0].scope.attempts.includes(taskId)
          )
            throw denied()
        }
        try {
          await this.privateInput(
            orgId,
            employeeId,
            this.credentials.forPrivateInput(record.ref, record.state.version),
            lease,
            { origin, taskId, username: scope.username },
            check,
          )
          result.filled = true
        } finally {
          const latest = this.login(orgId, record.login.id)
          this.log(latest.ref, latest.state, { action: result.filled ? 'filled' : 'failed', employeeId })
        }
        return result
      }
      if (data.action === 'list') {
        if (!org.employees.some((e) => e.id === data.employeeId && !e.archived && desktopEnabled(org, e)))
          throw denied()
        for (const login of org.vault) {
          if (login.type !== 'Logins' || login.trashed) continue
          if (!this.credentials.computerVersion('vault:' + orgId + ':' + login.id)) continue
          const manual = this.login(orgId, login.id).allowed(data.employeeId)
          if (manual && !manual.scope) result.items.push({ id: login.id, name: login.name })
        }
        return result
      }
      const { itemId } = data
      const { login, state, ref, employees, allowed, eligible } = this.login(orgId, itemId)
      if (data.action === 'autoGrant') {
        const { employeeId, hours } = data
        const employee = eligible(employeeId)
        const target = binding(login)
        if (!employee || !target) throw denied()
        const details = {
          company: org.name,
          employee: employee.name,
          login: login.name,
          website: target.origin,
          automatic: { username: target.username, hours },
        }
        if (await consent(details)) {
          const current = this.login(orgId, itemId)
          const next = binding(current.login)
          if (
            current.state.version !== state.version ||
            next?.origin !== target.origin ||
            next.username !== target.username ||
            current.org.name !== details.company ||
            current.login.name !== details.login ||
            !current.eligible(employeeId) ||
            !current.employees.some((e) => e.id === employeeId && e.name === details.employee) ||
            JSON.stringify(current.state) !== JSON.stringify(state)
          )
            throw denied()
          const expiresAt = Date.now() + hours * 3_600_000
          current.state.grants = current.state.grants.filter((g) => g.employeeId !== employeeId)
          current.state.grants.push({ employeeId, expiresAt, id: randomUUID(), scope: target })
          this.log(ref, current.state, { action: 'grant', employeeId, expiresAt })
        }
        return this.request({ action: 'inspect', orgId, itemId }, consent)
      }
      if (data.action === 'fill') {
        const { employeeId, lease } = data
        const grant = allowed(employeeId)
        const employee = employees.find((e) => e.id === employeeId)
        if (!grant || grant.scope || !employee) throw denied()
        const details = {
          company: org.name,
          employee: employee.name,
          login: login.name,
          website: String(login.data?.website ?? ''),
        }
        if (!(await consent(details))) return result
        // User confirmation is asynchronous. Re-read every authority before
        // decrypting, including the exact grant, login and current recipient.
        const current = this.login(orgId, itemId)
        if (
          current.allowed(employeeId)?.id !== grant.id ||
          current.login.name !== details.login ||
          String(current.login.data?.website ?? '') !== details.website ||
          current.org.name !== details.company ||
          !current.employees.some((e) => e.id === employeeId && e.name === details.employee)
        )
          throw denied()
        this.log(ref, current.state, { action: 'authorize', employeeId })
        let filled = false
        try {
          if (grant.expiresAt <= Date.now()) throw denied()
          await this.privateInput(orgId, employeeId, this.credentials.forPrivateInput(ref, state.version), lease)
          filled = true
        } finally {
          // A revoke or rotation can race an input already dispatched. Never
          // write back a stale grant or resurrect a deleted item.
          const latest = this.login(orgId, itemId)
          this.log(ref, latest.state, { action: filled ? 'filled' : 'failed', employeeId })
        }
        return { ...result, filled }
      }
      if (data.action === 'grant' || data.action === 'revoke') {
        const { employeeId } = data
        const targets = employees.filter((e) => employeeId === null || e.id === employeeId)
        if (data.action === 'grant' && targets.length === 0) throw denied()
        state.grants = state.grants.filter((g) => employeeId !== null && g.employeeId !== employeeId)
        const expiresAt = data.action === 'grant' ? Date.now() + data.hours * 3_600_000 : undefined
        if (expiresAt) {
          for (const e of targets) state.grants.push({ employeeId: e.id, expiresAt, id: randomUUID() })
        }
        this.log(ref, state, { action: data.action, employeeId, expiresAt })
      }
      result.grants = state.grants.map(({ employeeId, expiresAt, scope }) => ({
        employeeId,
        expiresAt,
        ...(scope && { automaticOrigin: scope.origin }),
      }))
      result.history = state.history
      return result
    } catch {
      // Never forward validation payloads, OS storage or transport errors over IPC.
      throw denied()
    }
  }
}
