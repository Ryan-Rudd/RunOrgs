import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Workspace } from '../../src/model'
import { usesHermes } from '../../src/operations/execution'
import type { Credentials } from '../credentials'
import { desktopEnabled } from './actions'

const id = z.string().regex(/^[\w-]{1,128}$/)
const item = { orgId: id, itemId: id }
const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list'), orgId: id, employeeId: id }),
  z.strictObject({ action: z.literal('inspect'), ...item }),
  z.strictObject({
    action: z.literal('grant'),
    ...item,
    employeeId: id.nullable(),
    hours: z.literal([1, 24, 168, 720]),
  }),
  z.strictObject({ action: z.literal('revoke'), ...item, employeeId: id.nullable() }),
  z.strictObject({ action: z.literal('fill'), ...item, employeeId: id, lease: z.uuid() }),
])
const grant = z.strictObject({ id, employeeId: id, expiresAt: z.number().int().positive() })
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
  grants: { employeeId: string; expiresAt: number }[]
  history: z.infer<typeof event>[]
  filled: boolean
}

type Consent = { company: string; employee: string; login: string; website: string }
type PrivateInput = (orgId: string, employeeId: string, password: string, lease: string) => Promise<unknown>
const denied = () =>
  Error('Private login unavailable. Check the active company, encryption, grant and owner control.')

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
    function allowed(employeeId: string) {
      return state.grants.find(
        (g) => g.employeeId === employeeId && active.has(employeeId) && g.expiresAt > Date.now(),
      )
    }
    return { org, login, ref, state, employees, allowed }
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
      if (data.action === 'list') {
        if (!org.employees.some((e) => e.id === data.employeeId && !e.archived && desktopEnabled(org, e)))
          throw denied()
        for (const login of org.vault) {
          if (login.type !== 'Logins' || login.trashed) continue
          if (!this.credentials.computerVersion('vault:' + orgId + ':' + login.id)) continue
          if (this.login(orgId, login.id).allowed(data.employeeId))
            result.items.push({ id: login.id, name: login.name })
        }
        return result
      }
      const { itemId } = data
      const { login, state, ref, employees, allowed } = this.login(orgId, itemId)
      if (data.action === 'fill') {
        const { employeeId, lease } = data
        const grant = allowed(employeeId)
        const employee = employees.find((e) => e.id === employeeId)
        if (!grant || !employee) throw denied()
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
      result.grants = state.grants.map(({ employeeId, expiresAt }) => ({ employeeId, expiresAt }))
      result.history = state.history
      return result
    } catch {
      // Never forward validation payloads, OS storage or transport errors over IPC.
      throw denied()
    }
  }
}
