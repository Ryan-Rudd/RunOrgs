import { z } from 'zod'

// Configuration and CONNECT authorities share one ASCII DNS representation.
// Use an IDN's A-label (xn--) instead of displaying confusable Unicode names.
export function networkHost(input: string): string | undefined {
  if (!/^[A-Za-z0-9.-]{1,254}$/.test(input)) return
  const host = input.toLowerCase().replace(/\.$/, '')
  if (
    host.length > 253 ||
    !/\.[a-z][a-z0-9-]+$/.test(host) ||
    /\.(?:localhost|localdomain|test|example|invalid|local|internal|onion|arpa|home|lan|corp|alt|private)$/.test(
      host,
    ) ||
    !host.split('.').every((s) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))
  )
    return
  return host
}

const domain = z
  .string()
  .trim()
  .max(256)
  .transform((value, ctx) => {
    const wildcard = value.startsWith('*.')
    const name = networkHost(wildcard ? value.slice(2) : value)
    if (!name) {
      ctx.addIssue({ code: 'custom', message: 'Enter a public hostname like example.org or *.example.org.' })
      return z.NEVER
    }
    return wildcard ? '*.' + name : name
  })
const domains = z
  .array(domain)
  .max(128)
  .transform((values) => [...new Set(values)].sort())
  .default([])
export const networkPolicySchema = z
  .strictObject({
    mode: z.enum(['offline', 'approved', 'standard', 'custom']),
    approved: domains,
    blocked: domains,
  })
  .refine((p) => p.mode !== 'approved' || p.approved.length > 0, {
    message: 'Add at least one approved website.',
    path: ['approved'],
  })

export type NetworkPolicy = z.output<typeof networkPolicySchema>
export type NetworkStatus = {
  state: 'offline' | 'starting' | 'ready' | 'error'
  active: number
  allowed: number
  denied: number
  detail: string
}
export const offlineNetwork: NetworkPolicy = { mode: 'offline', approved: [], blocked: [] }

// A missing or corrupt company policy, revoked permission or corrupt employee
// restriction must never widen access, including during workspace restoration.
export function networkPolicies(
  company?: NetworkPolicy | null,
  employee?: NetworkPolicy | null,
  permitted = true,
): NetworkPolicy[] {
  if (!permitted) return [offlineNetwork]
  const policies = employee == null ? [company] : [company, employee]
  return policies.map((p) => networkPolicySchema.safeParse(p).data ?? offlineNetwork)
}

export function permittedWebsite(policies: NetworkPolicy[], input: string) {
  const host = networkHost(input)
  if (!host || !policies.length) return false
  const child = (name: string) => host.endsWith('.' + name)
  const match = (name: string) => (name.startsWith('*.') ? child(name.slice(2)) : host === name)
  return policies.every(({ mode, approved, blocked }) => {
    if (mode === 'offline' || blocked.some((name) => match(name) || child(name))) return false
    if (mode === 'standard' || (mode === 'custom' && !approved.length)) return true
    return approved.some(match)
  })
}
