import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cancelActiveLogin, codexCredential, codexModels, codexHome, devicePrompt, oauth } from './auth'
import { runRuntime } from './discovery'

// Fixture only. No real account, executable or network connection is used.
vi.mock('./discovery', async (original) => ({
  ...(await original<typeof import('./discovery')>()),
  verifySource: vi.fn().mockResolvedValue(undefined),
  runRuntime: vi.fn(),
}))

const run = vi.mocked(runRuntime)
const page = 'https://auth.openai.com/codex/device'
const prompt = `  1. Open this URL in your browser:\n     \x1b[94m${page}\x1b[0m\n\n  2. Enter this code:\n     \x1b[94mTEST-CODE\x1b[0m\n\nWaiting for sign-in...\n`
const output = (state: string) => ({ ok: true, output: JSON.stringify({ state }) })
let root: string
const auth = (action: Parameters<typeof oauth>[2]) => oauth(root, '/trusted', action)

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'runorgs-codex-'))
  run.mockReset()
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('Hermes Codex broker', () => {
  it('shuts down without probing the auth store or starting the provider CLI', async () => {
    await cancelActiveLogin(root)
    expect(run).not.toHaveBeenCalled()
    await auth('start')
    await cancelActiveLogin(root)
    expect((await auth('status')).state).toBe('cancelled')
    expect(run).not.toHaveBeenCalled()
  })
  it('extracts the exact device prompt from complete lines and refuses alternate origins and tokens', () => {
    expect(devicePrompt(prompt, 1000)).toEqual({
      state: 'waiting',
      url: page,
      code: 'TEST-CODE',
      expiresAt: 901000,
      detail: expect.any(String),
    })
    expect(devicePrompt(prompt.replace(page, page + '?account=foo'))).toBeUndefined()
    expect(devicePrompt(prompt.replace('auth.openai.com', 'evil.example'))).toBeUndefined()
    expect(devicePrompt(prompt.replace('TEST-CODE', 'invalid_access_token'))).toBeUndefined()
    expect(devicePrompt(prompt.split('CODE')[0])).toBeUndefined()
  })
  it('polls one Hermes process and verifies a login before returning connected', async () => {
    let finish!: () => void
    run
      .mockResolvedValueOnce(output('disconnected'))
      .mockImplementationOnce(async (_file, args, context) => {
        expect(args.slice(-4)).toEqual(['add', 'openai-codex', '--label', 'RunOrgs'])
        expect(context.env.HERMES_HOME).toBe(codexHome(root))
        context.onOutput!(prompt)
        await new Promise<void>((r) => {
          finish = r
        })
        return { ok: true, output: 'untrusted secret' }
      })
      .mockResolvedValueOnce(output('connected'))
    expect((await auth('start')).state).toBe('starting')
    await vi.waitFor(async () => expect((await auth('status')).state).toBe('waiting'))
    expect((await auth('start')).code).toBe('TEST-CODE')
    await expect(codexCredential(root, '/trusted', new AbortController().signal)).rejects.toThrow(
      'Finish signing in',
    )
    finish()
    await vi.waitFor(async () =>
      expect(await auth('status')).toEqual({ state: 'connected', detail: expect.any(String) }),
    )
    expect(run).toHaveBeenCalledTimes(3)
  })
  it('stops polling on cancellation and clears the one-time code', async () => {
    run
      .mockResolvedValueOnce(output('disconnected'))
      .mockImplementationOnce(async (_file, _args, ctx) => {
        ctx.onOutput!(prompt)
        await new Promise<void>((_accept, reject) =>
          ctx.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        )
        return output('disconnected')
      })
      .mockResolvedValueOnce(output('disconnected'))
    await auth('start')
    await vi.waitFor(async () => expect((await auth('status')).code).toBe('TEST-CODE'))
    expect(await auth('cancel')).toEqual({ state: 'cancelled', detail: expect.any(String) })
  })
  it('prevents pooling and limits disconnection to the sole isolated account', async () => {
    run.mockResolvedValueOnce(output('multiple'))
    expect((await auth('disconnect')).state).toBe('failed')
    expect(run).toHaveBeenCalledTimes(1)
    run
      .mockResolvedValueOnce(output('present'))
      .mockResolvedValueOnce({ ok: true, output: 'secret' })
      .mockResolvedValueOnce(output('disconnected'))
    expect((await auth('disconnect')).state).toEqual('disconnected')
    expect(run.mock.calls[2][1].slice(-3)).toEqual(['remove', 'openai-codex', '1'])
  })
  it('serializes workers, restricts the Codex host and discards private fields from status', async () => {
    let active = 0,
      peak = 0
    run.mockImplementation(async () => {
      active++
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 5))
      active--
      return {
        ok: true,
        output: JSON.stringify({ state: 'connected', apiKey: 'private', baseUrl: 'https://wrong.example' }),
      }
    })
    const requests = [1, 2].map(() => codexCredential(root, '/trusted', new AbortController().signal))
    for (const result of await Promise.allSettled(requests)) expect(result.status).toBe('rejected')
    expect(peak).toBe(1)
    expect(JSON.stringify(await auth('status'))).not.toContain('private')
  })
  it('does not assume successful authentication from exit code alone', async () => {
    run
      .mockResolvedValueOnce(output('disconnected'))
      .mockResolvedValueOnce({ ok: true, output: 'saved' })
      .mockResolvedValueOnce(output('disconnected'))
    await auth('start')
    await vi.waitFor(async () => expect((await auth('status')).state).toBe('reauthentication-required'))
  })
  it('never reflects provider failure text or tokens', async () => {
    run
      .mockResolvedValueOnce(output('disconnected'))
      .mockResolvedValueOnce({ ok: false, output: '429 private token' })
    await auth('start')
    await vi.waitFor(async () => {
      const status = await auth('status')
      expect(status.state).toBe('rate-limited')
      expect(JSON.stringify(status)).not.toContain('private')
    })
  })
  it.each([
    ['Login timed out after 15 minutes.', 'expired'],
    ['Device code request returned status 403.', 'account'],
  ])('handles errors from a denied or expired challenge (%s)', async (error, hint) => {
    run.mockResolvedValueOnce(output('disconnected')).mockResolvedValueOnce({ ok: false, output: error })
    await auth('start')
    await vi.waitFor(async () => {
      const result = await auth('status')
      expect(result).toMatchObject({ state: 'failed', detail: expect.stringContaining(hint) })
      expect(result.code).toBeUndefined()
    })
  })
  it('resolves only the worker access token and never the refresh secret', async () => {
    const allowed = { apiKey: 'fixture-access', baseUrl: 'https://chatgpt.com/backend-api/codex' }
    run.mockResolvedValueOnce({
      ok: true,
      output: JSON.stringify({ state: 'connected', ...allowed, refresh: 'fixture-refresh' }),
    })
    const result = await codexCredential(root, '/trusted', new AbortController().signal)
    expect(result).toEqual(allowed)
  })
})

it('lists only visible account models in priority order without aliases or credentials', async () => {
  const baseUrl = 'https://chatgpt.com/backend-api/codex'
  run.mockResolvedValue({
    ok: true,
    output: JSON.stringify({ state: 'connected', apiKey: 'fixture-access', baseUrl }),
  })
  const fetchCatalog = vi.fn(async () =>
    Response.json({
      models: [
        {
          slug: 'model-b',
          input_modalities: ['text', 'image'],
          priority: 2,
          supported_reasoning_levels: [{ effort: 'high' }, 'invalid', { effort: 'low' }],
        },
        { slug: 'hidden-id', visibility: 'hide', input_modalities: ['image'] },
        { slug: 'model-a', priority: 1, supported_in_api: false },
        { slug: 'model-a', input_modalities: ['image'] },
        { slug: 'model-c', input_modalities: 'image' },
        { slug: 'model-d', input_modalities: ['image'] },
        { slug: 'model-d', input_modalities: ['text'] },
        { slug: 'fixture-access' },
        { slug: 'other', visibility: 'hidden' },
        { slug: 'invalid id' },
        null,
      ],
    }),
  )
  const signal = new AbortController().signal
  const levels = new Map<string, string[]>()
  const images = new Set<string>()
  expect(await codexModels(root, '/trusted', signal, fetchCatalog, levels, images)).toEqual([
    'model-a',
    'model-b',
    'model-c',
    'model-d',
  ])
  expect([...images]).toEqual(['model-b'])
  expect(levels.get('model-b')).toEqual(['low', 'high'])
  expect(fetchCatalog).toHaveBeenCalledWith(
    baseUrl + '/models?client_version=1.0.0',
    expect.objectContaining({ redirect: 'error' }),
  )
  await expect(
    codexModels(root, '/trusted', signal, async () => new Response('fixture-access', { status: 403 })),
  ).rejects.toThrow('Could not load ChatGPT models')
})

it('refreshes rejected device credentials once and filters the refreshed token from the catalog', async () => {
  const credentials = (apiKey: string) => ({
    ok: true,
    output: JSON.stringify({ state: 'connected', apiKey, baseUrl: 'https://chatgpt.com/backend-api/codex' }),
  })
  run
    .mockResolvedValueOnce(credentials('old-key'))
    .mockResolvedValueOnce(credentials('old-key'))
    .mockResolvedValueOnce(credentials('new-key'))
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('', { status: 401 }))
    .mockResolvedValueOnce(Response.json({ models: [{ slug: 'available' }, { slug: 'new-key' }] }))
  await expect(codexModels(root, '/trusted', new AbortController().signal, request)).resolves.toEqual([
    'available',
  ])
  expect(run.mock.calls.map((call) => call[1].at(-1))).toEqual(['resolve', 'resolve', 'refresh'])
  expect(request.mock.calls[1][1]?.headers).toMatchObject({ Authorization: 'Bearer new-key' })
})

it('stops after one retry when the account still rejects authentication', async () => {
  run.mockResolvedValue({
    ok: true,
    output: JSON.stringify({
      state: 'connected',
      apiKey: 'fixture',
      baseUrl: 'https://chatgpt.com/backend-api/codex',
    }),
  })
  const request = vi.fn(async () => new Response('', { status: 401 }))
  await expect(codexModels(root, '/trusted', new AbortController().signal, request)).rejects.toThrow(
    'sign-in expired',
  )
  expect(request).toHaveBeenCalledTimes(2)
})
