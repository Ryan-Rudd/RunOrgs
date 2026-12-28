import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readIntegration } from '../../../electron/runtime/integration'
import { newOrg, type Workspace } from '../../model'

const create = () => {
  const org = newOrg('Example Company')
  org.settings.execution = 'hermes'
  org.vault = [
    { id: 'cloud', name: 'Reporting', type: 'API credentials', data: { service: 'Vercel' } },
    { id: 'test', name: 'Sandbox', type: 'API credentials', data: { service: 'Stripe', expires: '2099-01-01' } },
  ]
  const ws = { ready: true, active: org.id, prefs: {}, orgs: [org] } as Workspace
  return { org, ws }
}
let { org, ws } = create()
const ref = () => ws
const vault = {
  computerVersion: vi.fn(() => 'rev1'),
  forPrivateInput: vi.fn((s: string) => (s.endsWith(':test') ? 'rk_test_' : 'vcp_') + 'a'.repeat(20)),
}
const allow = vi.fn(async () => true)
const transport = vi.fn<typeof fetch>()
const read = (request: Record<string, unknown>) =>
  readIntegration({ orgId: org.id, ...request }, ref, vault, allow, transport)
const github = { provider: 'GitHub', repository: 'owner/repo' }
const vercel = { provider: 'Vercel', itemId: 'cloud' }
const stripe = { provider: 'Stripe', itemId: 'test' }
const repo = {
  private: false,
  full_name: 'Owner/repo',
  open_issues_count: 2,
  archived: false,
  updated_at: '2026-12-01T10:00:00Z',
}
beforeEach(() => {
  ;({ org, ws } = create())
  vi.clearAllMocks()
  transport.mockReset()
})
describe('owner-approved read broker', () => {
  it('requests one public repository with no token and strips unneeded fields', async () => {
    transport.mockResolvedValue(Response.json({ ...repo, description: 'untrusted', owner: { email: 'hidden' } }))
    const result = await read(github)
    expect(allow).toHaveBeenCalledWith('GitHub', org.name, 'owner/repo')
    expect(transport).toHaveBeenCalledWith(
      'https://api.github.com/repos/owner/repo',
      expect.objectContaining({ method: 'GET', redirect: 'error', credentials: 'omit' }),
    )
    expect(transport.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization')
    expect(vault.forPrivateInput).not.toHaveBeenCalled()
    expect(result).toEqual({
      provider: 'GitHub',
      repository: 'Owner/repo',
      openItems: 2,
      archived: false,
      updatedAt: repo.updated_at,
    })
  })
  it.each([
    'owner/..',
    'https://example.invalid',
    'owner/repo?a=1',
    'owner/repo#fragment',
    'owner/%2F',
    'owner/repo/secret',
    'owner/repo\r\n',
    'owner/ghp_example',
  ])('refuses unsafe public identifiers %j', async (repository) => {
    await expect(read({ ...github, repository })).rejects.toThrow()
    expect(allow).not.toHaveBeenCalled()
    expect(transport).not.toHaveBeenCalled()
  })
  it('rejects widened account and URL parameters', async () => {
    for (const req of [
      { ...github, endpoint: 'https://example.invalid' },
      { ...stripe, itemId: 'cloud' },
      { ...stripe, orgId: 'unrelated' },
      { ...stripe, method: 'POST' },
    ])
      await expect(read(req)).rejects.toThrow()
    expect(transport).not.toHaveBeenCalled()
  })
  it('enforces active live organization, lock, pause, expiry and Vault revocation before decryption', async () => {
    for (const mutate of [
      () => (ws.active = 'other'),
      () => (ws.prefs.locked = true),
      () => (org.demo = true),
      () => (org.paused = true),
      () => (org.vault[1].data!.expires = '2018-02-03'),
      () => (org.vault[1].data!.expires = 'invalid'),
      () => (org.vault[1].trashed = true),
      () => (org.vault[1].type = 'Logins'),
    ]) {
      ;({ org, ws } = create())
      mutate()
      await expect(read(stripe)).rejects.toThrow()
    }
    expect(allow).not.toHaveBeenCalled()
    expect(vault.forPrivateInput).not.toHaveBeenCalled()
    expect(transport).not.toHaveBeenCalled()
  })
  it('denies refusal, changed encrypted revision or a post-dialog lock before using credentials', async () => {
    allow.mockResolvedValueOnce(false)
    await expect(read(vercel)).rejects.toThrow('cancelled')
    vault.computerVersion.mockReturnValueOnce('previous')
    await expect(read(vercel)).rejects.toThrow()
    allow.mockImplementationOnce(async () => {
      ws.prefs.locked = true
      return true
    })
    await expect(read(vercel)).rejects.toThrow()
    expect(transport).not.toHaveBeenCalled()
    expect(vault.forPrivateInput).not.toHaveBeenCalled()
  })
  it('returns project names only after native consent and rechecks scope after I/O', async () => {
    transport.mockResolvedValue(
      Response.json({ projects: [{ name: 'demo', id: 'hidden', env: [{ key: 'private', value: 'private' }] }] }),
    )
    expect(await read(vercel)).toEqual({ provider: 'Vercel', projects: ['demo'] })
    expect(vault.forPrivateInput).toHaveBeenCalledWith('vault:' + org.id + ':cloud', 'rev1')
    expect(transport.mock.calls[0][0]).toBe('https://api.vercel.com/v10/projects?limit=10')
    transport.mockImplementationOnce(async () => {
      org.vault[0].trashed = true
      return Response.json({ projects: [] })
    })
    await expect(read(vercel)).rejects.toThrow()
  })
  it('limits Stripe to a restricted test key and test-mode balances', async () => {
    const balance = {
      object: 'balance',
      livemode: false,
      available: [{ amount: 10, currency: 'usd', source_types: { card: 10 } }],
      pending: [],
    }
    transport
      .mockResolvedValueOnce(Response.json(balance))
      .mockResolvedValueOnce(Response.json({ ...balance, livemode: true }))
    expect(await read(stripe)).toEqual({
      provider: 'Stripe',
      available: [{ amount: 10, currency: 'usd' }],
      pending: [],
    })
    expect(transport.mock.calls[0][0]).toBe('https://api.stripe.com/v1/balance')
    await expect(read(stripe)).rejects.toThrow()
    for (const p of ['sk_live_', 'rk_live_', 'sk_test_', 'vcp_']) {
      vault.forPrivateInput.mockReturnValueOnce(p + 'x'.repeat(24))
      await expect(read(stripe)).rejects.toThrow()
    }
    expect(transport).toHaveBeenCalledTimes(2)
  })
  it('never exposes raw provider errors or accepts a mismatched identity, malformed payload or oversized response', async () => {
    for (const response of [
      Response.json({ ...repo, private: true }),
      Response.json({ ...repo, full_name: 'wrong/name' }),
      Response.json({ error: 'private' }, { status: 403 }),
      Response.json({ payload: 'x'.repeat(1024 * 1024) }),
      new Response('{}'),
    ]) {
      transport.mockResolvedValueOnce(response)
      await expect(read(github)).rejects.toThrow('Read could not be verified.')
    }
    transport.mockRejectedValueOnce(Error('provider echoed confidential key'))
    await expect(read(stripe)).rejects.toThrow(
      /^Read could not be verified\. Check network, provider limits and access scope\.$/,
    )
  })
})
