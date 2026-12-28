import { discover, estimate } from './discovery'
import type { DriveRequest, DriveResult } from '../../../electron/runtime/drive'
import type { IntegrationRead, IntegrationResponse } from '../../../electron/runtime/integration'
import {
  calendarFile,
  extract,
  mailDraft,
  snapshot,
  type Visit,
  type Mail,
  type Selection,
  type StagedFile,
} from './formats'

const definitions = {
  import: {
    name: 'Import a file',
    detail: 'Documents and tables from this device',
    permission: 'file.selected',
    scope: 'One selected document or sheet',
    account: 'none',
  },
  mail: {
    name: 'Email draft',
    detail: 'Unsent .eml message',
    permission: 'draft.local',
    scope: 'One draft, without mailbox access',
    account: 'none',
  },
  calendar: {
    name: 'Calendar event',
    detail: 'Single .ics event without invitations',
    permission: 'event.local',
    scope: 'One event, without calendar access',
    account: 'none',
  },
  GitHub: {
    name: 'GitHub',
    detail: 'Public repository activity',
    permission: 'repository.public.read',
    scope: 'One public owner/repository',
    account: 'public',
  },
  Vercel: {
    name: 'Vercel',
    detail: 'Up to ten project names',
    permission: 'projects.read',
    scope: 'First page in the token’s default scope',
    account: 'Vault',
  },
  Stripe: {
    name: 'Stripe',
    detail: 'Available and pending test balances',
    permission: 'balance.test.read',
    scope: 'Test data only, in currency minor units',
    account: 'Vault',
  },
} as const
export type Kind = keyof typeof definitions
export const kinds = Object.keys(definitions) as Kind[]
export function describe(kind: Kind) {
  const def = definitions[kind]
  return {
    ...def,
    id: kind,
    version: '1.0.0',
    authentication: [def.account],
    permissionScopes: [def.permission, 'drive.owner.write'],
    supportedEvents: [],
    capabilities: [
      {
        action: 'preview',
        permission: def.permission,
        access: 'read',
        cost: 0,
        external: def.account !== 'none',
        approval: def.account === 'none' ? 'owner selection' : 'native once',
        retry: 'manual',
        reversible: 'no mutation',
        verify: 'Validate inputs and the returned document or provider schema',
      },
      {
        action: 'save',
        permission: 'drive.owner.write',
        access: 'write',
        cost: 0,
        external: false,
        approval: 'owner review',
        retry: 'check latest version before retry',
        reversible: 'restore version or move to trash',
        verify: 'Read the committed revision and compare its bytes',
      },
    ],
  } as const
}
export type PreviewRequest =
  | { kind: 'import'; selection: Selection; sheet: string; format: 'csv' | 'xlsx' }
  | {
      kind: 'import'
      selection: Selection
      sheet: string
      format: 'assessment'
      findings: string
      minutes: string
    }
  | { kind: 'mail'; message: Mail }
  | { kind: 'calendar'; visit: Visit }
  | { kind: 'GitHub'; repository: string }
  | { kind: 'Vercel' | 'Stripe'; itemId: string }

type Tools = {
  current: () => boolean
  drive: (request: DriveRequest) => Promise<DriveResult>
  read: (input: IntegrationRead) => Promise<IntegrationResponse>
}
type Target = { id: string; version: number }
type Pending = StagedFile & { prior?: Target }
export type Review = Omit<Pending, 'content'>
function privateFile(file: DriveResult['file'], name: string) {
  if (
    !file ||
    file.name !== name ||
    file.trashed ||
    file.ownerId !== null ||
    file.grants.length ||
    !file.permissions.includes('manage')
  )
    throw Error('Only a private file you own can be refreshed. Rename the current file in Company Drive first.')
  return file
}

// A session belongs to one owner action in one company. Connection health
// describes the in-memory session only. Each remote read still needs consent.
export function applicationConnector(kind: Kind, orgId: string, tools: Tools) {
  let expires = 0
  let pending: Pending | undefined
  let busy = false
  const verify = () => ({ ready: expires > Date.now() && tools.current(), orgId, expires })
  const check = () => {
    if (!verify().ready) throw Error('Reopen this tool in the active, unlocked company.')
  }
  async function prepare(r: PreviewRequest) {
    if (r.kind !== kind) throw Error('This operation is outside the approved scope.')
    const now = new Date()
    if (r.kind === 'mail') return mailDraft(r.message, crypto.randomUUID(), now)
    if (r.kind === 'calendar') return calendarFile(r.visit, crypto.randomUUID(), now)
    if (r.kind === 'import') {
      if (r.format !== 'assessment') return extract(r.selection, r.sheet, r.format)
      const rows = r.selection.sheets?.[r.sheet]
      if (!Array.isArray(rows) || !r.findings.trim() || r.findings.length > 4000)
        throw Error('Review the selected sheet and findings first.')
      const { count } = discover(rows)
      const text = [
        count + ' nonempty rows, assuming the first row contains headings.',
        r.findings.trim(),
        estimate(count, r.minutes),
      ]
        .filter(Boolean)
        .join('\n\n')
      return extract({ stem: r.selection.stem + ' assessment', text }, '', 'csv')
    }
    const result = await tools.read(
      r.kind === 'GitHub'
        ? { orgId, provider: r.kind, repository: r.repository }
        : { orgId, provider: r.kind, itemId: r.itemId },
    )
    if (result.provider !== r.kind) throw Error('Provider mismatch.')
    return snapshot(result, new Date())
  }
  async function execute(request: PreviewRequest): Promise<Review> {
    check()
    if (busy) throw Error('Finish the current action first.')
    busy = true
    pending = undefined
    try {
      const file = await prepare(request)
      check()
      const { files } = await tools.drive({ action: 'list', search: file.name })
      check()
      if (!files) throw Error('Company Drive could not be checked.')
      const found = files.find((f) => !f.trashed && f.ownerId === null && f.name === file.name)
      const prior = found ? privateFile(found, file.name) : undefined
      pending = { ...file, prior: prior ? { id: prior.id, version: prior.version } : undefined }
      return {
        name: file.name,
        preview: file.preview,
        detail: file.detail,
        prior: pending.prior ? { ...pending.prior } : undefined,
      }
    } finally {
      busy = false
    }
  }
  async function save() {
    check()
    if (!pending || busy) throw Error('Preview this file first.')
    const { prior, name, content } = pending
    pending = undefined
    busy = true
    try {
      if (prior) {
        const existing = await tools.drive({ action: 'read', id: prior.id })
        check()
        const file = privateFile(existing.file, name)
        if (file.id !== prior.id || file.version !== prior.version)
          throw Error('This file changed. Preview it again.')
        if (existing.content === content) return { name, id: file.id, version: file.version, changed: false }
      }
      const write = await tools.drive({
        action: 'put',
        privateOnly: true,
        name,
        content,
        ...(prior ? { id: prior.id, expectedVersion: prior.version } : {}),
      })
      check()
      const file = privateFile(write.file, name)
      if ((prior && file.id !== prior.id) || file.version !== (prior?.version ?? 0) + 1)
        throw Error('Unexpected file revision. Check Company Drive.')
      try {
        const read = await tools.drive({ action: 'read', id: file.id, version: file.version })
        check()
        const current = privateFile(read.file, name)
        if (read.content !== content || current.id !== file.id || current.version !== file.version) throw Error()
      } catch {
        throw Error('The write returned but verification failed. Check Company Drive before retrying.')
      }
      return { name, id: file.id, version: file.version, changed: true }
    } finally {
      busy = false
    }
  }
  return {
    ...describe(kind),
    orgId,
    async connect() {
      if (expires || !tools.current()) throw Error('Open this tool in the active company.')
      expires = Date.now() + 15 * 60 * 1000
      return verify()
    },
    verify,
    execute,
    save,
    async disconnect() {
      expires = -1
      pending = undefined
    },
  }
}
export type ApplicationConnector = ReturnType<typeof applicationConnector>
