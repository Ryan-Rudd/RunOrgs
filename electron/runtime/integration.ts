import { z } from 'zod'
import type { Workspace } from '../../src/model'
import { usesHermes } from '../../src/operations/execution'
import type { Credentials } from '../credentials'

const id = z.string().regex(/^[\w-]{1,128}$/)
const repository = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/)
  .refine((value) => !/\/\.{1,2}$|(?:ghp_|github_pat_|vcp_|[rs]k_(?:test|live)_)/i.test(value))
const request = z.discriminatedUnion('provider', [
  z.strictObject({ provider: z.literal('GitHub'), orgId: id, repository }),
  z.strictObject({ provider: z.literal('Vercel'), orgId: id, itemId: id }),
  z.strictObject({ provider: z.literal('Stripe'), orgId: id, itemId: id }),
])
export type IntegrationRead = z.infer<typeof request>
const balance = z.array(z.object({ currency: z.string().regex(/^[a-z]{3}$/), amount: z.number().int() })).max(100)
const schemas = {
  GitHub: z.object({
    full_name: repository,
    private: z.literal(false),
    archived: z.boolean(),
    open_issues_count: z.number().int().nonnegative(),
    updated_at: z.iso.datetime(),
  }),
  Vercel: z.object({
    projects: z
      .array(
        z.object({
          name: z
            .string()
            .regex(/^[a-z0-9][a-z0-9_.-]{0,99}$/)
            .refine((name) => !/vcp_|[rs]k_(?:test|live)_|ghp_|github_pat_/i.test(name)),
        }),
      )
      .max(10),
  }),
  Stripe: z.object({
    object: z.literal('balance'),
    livemode: z.literal(false),
    available: balance,
    pending: balance,
  }),
}
export type IntegrationResponse =
  | { provider: 'GitHub'; repository: string; openItems: number; archived: boolean; updatedAt: string }
  | { provider: 'Vercel'; projects: string[] }
  | { provider: 'Stripe'; available: z.infer<typeof balance>; pending: z.infer<typeof balance> }

const unavailable = () => Error('Check the active company, Vault provider, expiration and encrypted key.')
type Vault = Pick<Credentials, 'computerVersion' | 'forPrivateInput'>
type Current = () => Workspace | null | undefined
function resolve(current: Current, vault: Vault, input: IntegrationRead) {
  const ws = current()
  const org = ws?.orgs.find((o) => o.id === input.orgId)
  if (!org || !ws?.ready || ws.active !== org.id || ws.prefs.locked || org.paused || !usesHermes(org))
    throw unavailable()
  if (input.provider === 'GitHub') return { company: org.name, scope: input.repository, ref: '', revision: '' }
  const item = org.vault.find((i) => i.id === input.itemId && !i.trashed && i.type === 'API credentials')
  if (!item || item.data?.service !== input.provider) throw unavailable()
  const expires = item.data.expires
  if (
    expires !== undefined &&
    expires !== '' &&
    (typeof expires !== 'string' ||
      !z.iso.date().safeParse(expires).success ||
      expires <= new Date().toISOString().slice(0, 10))
  )
    throw unavailable()
  const ref = 'vault:' + org.id + ':' + item.id
  const revision = vault.computerVersion(ref)
  if (!revision) throw unavailable()
  return { company: org.name, scope: item.name, ref, revision }
}

const maxBytes = 1024 * 1024
async function readJson(response: Response) {
  if (
    !response.ok ||
    !response.body ||
    !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') || '') ||
    Number(response.headers.get('content-length')) > maxBytes
  ) {
    await response.body?.cancel()
    throw Error()
  }
  const reader = response.body.getReader()
  let size = 0
  let text = ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > maxBytes) throw Error()
      text += decoder.decode(part.value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    await reader.cancel()
  }
}

// Only fixed read operations, no generic URL, caller-provided headers, redirects,
// credential return channel or durable authorization. The renderer cannot approve.
export async function readIntegration(
  raw: unknown,
  current: Current,
  vault: Vault,
  consent: (provider: IntegrationRead['provider'], company: string, scope: string) => Promise<boolean>,
  transport: typeof fetch = fetch,
): Promise<IntegrationResponse> {
  const parsed = request.safeParse(raw)
  if (!parsed.success) throw Error('Choose a valid connection. GitHub requires a public owner/repository.')
  const input = parsed.data
  const { provider } = input
  const snapshot = resolve(current, vault, input)
  function recheck() {
    const now = resolve(current, vault, input)
    if (now.company !== snapshot.company || now.scope !== snapshot.scope || now.revision !== snapshot.revision)
      throw unavailable()
  }
  if (!(await consent(provider, snapshot.company, snapshot.scope))) throw Error('Read cancelled.')
  recheck()
  const headers: Record<string, string> = { 'User-Agent': 'RunOrgs', Accept: 'application/json' }
  let endpoint: string
  if (input.provider === 'GitHub') {
    endpoint = 'https://api.github.com/repos/' + input.repository
    headers['X-GitHub-Api-Version'] = '2026-03-10'
  } else {
    const key = vault.forPrivateInput(snapshot.ref, snapshot.revision)
    const pattern = provider === 'Vercel' ? /^vcp_[a-zA-Z0-9_-]{12,512}$/ : /^rk_test_[a-zA-Z0-9]{12,512}$/
    if (!pattern.test(key)) throw unavailable()
    headers.Authorization = 'Bearer ' + key
    endpoint =
      provider === 'Vercel' ? 'https://api.vercel.com/v10/projects?limit=10' : 'https://api.stripe.com/v1/balance'
  }
  let result: IntegrationResponse
  try {
    const body = await readJson(
      await transport(endpoint, {
        method: 'GET',
        headers,
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      }),
    )
    if (input.provider === 'GitHub') {
      const response = schemas.GitHub.parse(body)
      if (response.full_name.toLowerCase() !== input.repository.toLowerCase()) throw Error()
      result = {
        provider: 'GitHub',
        repository: response.full_name,
        archived: response.archived,
        openItems: response.open_issues_count,
        updatedAt: response.updated_at,
      }
    } else if (input.provider === 'Vercel') {
      const { projects } = schemas.Vercel.parse(body)
      result = { provider: 'Vercel', projects: projects.map((p) => p.name) }
    } else {
      const { available, pending } = schemas.Stripe.parse(body)
      result = { provider: 'Stripe', available, pending }
    }
  } catch {
    throw Error('Read could not be verified. Check network, provider limits and access scope.')
  }
  recheck()
  return result
}
