import type { Item, Options } from '../model'

export const groups = [
  'Logins',
  'Payment methods',
  'Email accounts',
  'API credentials',
  'Business identities',
  'Secure notes',
] as const
export type Group = (typeof groups)[number]

type Field = [
  key: string,
  label: string,
  type?: 'date' | 'text' | 'email' | 'url' | 'tel' | 'number' | 'month' | 'long' | 'check' | 'four',
]
export const fields: Record<Group, Field[]> = {
  Logins: [
    ['service', 'Service'],
    ['website', 'Website', 'url'],
    ['username', 'Username'],
    ['restrictions', 'Usage restrictions', 'long'],
  ],
  'Payment methods': [
    ['service', 'Issuer or provider'],
    ['last4', 'Last four digits', 'four'],
    ['expires', 'Expiry', 'month'],
    ['limit', 'Monthly limit', 'number'],
    ['transaction', 'Per-transaction limit', 'number'],
    ['threshold', 'Approval threshold', 'number'],
    ['merchants', 'Approved merchants', 'long'],
  ],
  'Email accounts': [
    ['email', 'Business address', 'email'],
    ['display', 'Display name'],
    ['service', 'Provider'],
    ['daily', 'Daily sending limit', 'number'],
    ['signature', 'Signature', 'long'],
    ['send', 'Allow sending', 'check'],
    ['receive', 'Allow receiving', 'check'],
    ['review', 'Owner review required', 'check'],
  ],
  'API credentials': [
    ['service', 'Provider'],
    ['capabilities', 'Allowed capabilities'],
    ['expires', 'Expiration', 'date'],
    ['rotation', 'Rotation interval (days)', 'number'],
  ],
  'Business identities': [
    ['legal', 'Legal name'],
    ['address', 'Registered address'],
    ['billing', 'Billing address'],
    ['email', 'Support email', 'email'],
    ['phone', 'Business phone', 'tel'],
    ['public', 'Approved public information', 'long'],
    ['registration', 'Allow use for account creation', 'check'],
  ],
  'Secure notes': [],
}

export function itemKind(item?: Item): Group {
  return groups.find((group) => item?.type === group) ?? 'Logins'
}

export function secretLabel(group: Group) {
  if (group === 'Secure notes') return 'Secure note'
  if (group === 'API credentials') return 'API key'
  if (group === 'Logins') return 'Password'
}

export function validateMetadata(group: Group, name: string, data: Options, secret: string) {
  if (!name.trim()) return 'Choose a name for this item.'
  const values = [name, ...fields[group].map(([key]) => String(data[key] ?? ''))]
  if (secret && values.some((v) => v.includes(secret))) return 'Keep the secret in its dedicated field.'
  if (values.some((v) => /(?:\d[ -]*){13,19}|\b(?:sk-|ghp_|xox[bpa]-)[\w-]{12,}/.test(v)))
    return 'Remove payment card numbers and secrets from these fields.'
  if (group === 'Payment methods' && !/^\d{4}$/.test(String(data.last4 || '')))
    return 'Enter only the final four digits.'
  if (group === 'Payment methods' && Number(data.transaction) > Number(data.limit))
    return 'A transaction limit cannot exceed the monthly limit.'
  if (group === 'Email accounts' && !String(data.email || '').includes('@'))
    return 'Enter a valid business address.'
  if (data.website) {
    try {
      const u = new URL(String(data.website))
      if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) throw Error()
    } catch {
      return 'Use a plain website URL without authentication details or query parameters.'
    }
  }
  return ''
}
