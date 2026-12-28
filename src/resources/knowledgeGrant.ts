import type { Item, Options } from '../model'

export const audiences = ['Selected employees', 'Selected departments', 'Every employee'] as const
export const maxSharedDocuments = 24
export function excerptLimit(settings: Options) {
  const n = settings.knowledgeLimit
  return n === undefined ? 2 : typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0
}

export function ownerNote(item: Item) {
  return (
    !item.trashed &&
    item.employeeId === undefined &&
    item.data?.source === 'Workspace' &&
    item.data.author === 'owner'
  )
}

// Reject the whole version, including sensitive values outside the matching excerpt.
// This catches recognizable formats. Owners must still inspect the full text.
const sensitive = [
  /(?:\b(?:password|passwd|passphrase|secret|credentials?|token|api[\s_-]?key|private[\s_-]?key|authorization|bearer|cvv|cvc|security code)\b|(?:api|client|access|refresh|session|auth)[\s_-]?(?:secret|key|token)\b)/i,
  /-----BEGIN [^\n]*KEY-----|(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-|AIza|AKIA|ASIA)[a-z0-9_-]{8,}/i,
  /(?:\d[ -]*){13,19}|[a-zA-Z0-9_+\/=-]{32,}|\w+:\/\/[^\s\/]*@|[?&](?:key|code|sig|signature|auth)=/i,
  /\p{Cf}|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u,
]
const safeId = /^[A-Za-z0-9_.-]{1,128}$/
export function shareError(item: Item) {
  if (!ownerNote(item) || !safeId.test(item.id) || !Number.isSafeInteger(item.at) || !item.at || item.at < 0)
    return 'Only documents written by the owner in this workspace can be shared.'
  if (!item.text?.trim() || !item.name.trim()) return 'Add a title and text before sharing.'
  if (item.name.length > 160 || item.text.length > 8192)
    return 'Share a shorter note with up to 160 title characters and 8,192 text characters.'
  const value = (item.name + '\n' + item.text).normalize('NFKC')
  if (sensitive.some((pattern) => pattern.test(value)))
    return 'This version may contain credentials, payment data or hidden text. Remove sensitive content before sharing.'
}

export function grantScope(data: Options | undefined) {
  const scope = data?.hermesScope
  const members = data?.hermesAudience
  if (!Array.isArray(members) || members.length > 32 || new Set(members).size !== members.length) return
  if (scope === 'Every employee') return members.length === 0 ? 'company' : undefined
  if (
    !members.length ||
    members.some(
      (m) =>
        typeof m !== 'string' ||
        !m.trim() ||
        m.length > 128 ||
        (scope === 'Selected departments' && sensitive.some((p) => p.test(m))),
    )
  )
    return
  if (scope === 'Selected employees' && members.every((m) => safeId.test(m))) return 'employees'
  if (scope === 'Selected departments') return 'departments'
}

// Both the Web Crypto caller and the desktop/daemon use this exact serialization.
// A digest binds consent to a version. Authentication remains the service's job.
export function grantPayload(orgId: string, item: Item) {
  return JSON.stringify([
    'knowledge-v1',
    orgId,
    item.id,
    item.at,
    item.name,
    item.text,
    item.data?.hermesScope,
    item.data?.hermesAudience,
  ])
}

export function privateNote(data: Options): Options {
  const result: Options = { ...data, scope: 'Owner only', employees: [], departments: [] }
  delete result.hermesShare
  delete result.hermesScope
  delete result.hermesAudience
  return result
}
