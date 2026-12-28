import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Service } from '../service'
import type { ExecutionOrg, RuntimeCatalog } from '../types'

vi.mock('../discovery', async (original) => ({
  ...(await original<typeof import('../discovery')>()),
  discover: async () => ({ ready: true, checkout: '/private-fixture' }),
  verifySource: async () => undefined,
  runRuntime: async () => ({
    ok: true,
    output: JSON.stringify({
      state: 'connected',
      apiKey: 'fixture-account-token',
      baseUrl: 'https://chatgpt.com/backend-api/codex',
    }),
  }),
}))
vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  freemem: () => 2 ** 30,
}))

const endpoint = 'http://127.0.0.1:18756'
const model = 'qa:1'
const digest = 'e'.repeat(64)
const provider = { provider: 'Ollama', endpoint, model }
const payload = { orgId: 'a', employeeId: 'chief', endpoint, model, digest }
const work = () => ({
  id: randomUUID(),
  orgId: 'a',
  employeeId: 'chief',
  text: 'Write a note for me.',
  title: 'Note',
  conversationId: 'notes',
})
const org = (): ExecutionOrg => ({
  id: 'a',
  name: 'Research',
  timezone: 'UTC',
  autonomy: 'Supervised',
  policies: [],
  settings: { execution: 'hermes', approveFiles: true, intelligenceEnabled: false },
  employees: [{ id: 'chief', name: 'Alex', role: 'CEO', status: 'Idle', profile: { runtimeFallback: 'local' } }],
})
let service: Service, root: string, nextDigest: string, posts: number
const catalog = async () => (await service.request('adapters', {})) as RuntimeCatalog

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'runorgs-adapter-policy-'))
  posts = 0
  nextDigest = digest
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      if (url === 'https://api.openai.com/v1/models')
        return Response.json({ data: [{ id: 'mock' }, { id: 'gpt-6.3-astra' }] })
      if (!url.startsWith(endpoint + '/api/')) throw Error('Unexpected endpoint')
      expect(JSON.stringify(options)).not.toContain('fake-placeholder')
      if (url.endsWith('/tags'))
        return Response.json({
          models: [
            { name: model, model, digest: nextDigest, size: 1024, details: { family: 'test', format: 'gguf' } },
          ],
        })
      if (url.endsWith('/show')) return Response.json({ capabilities: ['completion'] })
      if (url.endsWith('/chat')) {
        posts++
        return Response.json({
          model,
          done: true,
          message: {
            role: 'assistant',
            content: JSON.stringify({ action: 'file', name: 'Note.txt', body: 'Synthetic only' }),
          },
        })
      }
      throw Error('Unexpected request')
    }),
  )
  service = new Service(root)
  await service.request('configure', provider)
  await service.request('sync', [org()])
})
afterEach(async () => {
  await service.close()
  await rm(root, { recursive: true, force: true })
  vi.unstubAllGlobals()
})
it('requires current Codex image metadata on the exact configured employee route', async () => {
  const scope = { orgId: 'a', employeeId: 'chief' }
  const selected = { ...scope, provider: 'openai-codex', model: 'fixture' }
  const request = vi.fn(async (url: string) => {
    expect(url).toBe('https://chatgpt.com/backend-api/codex/models?client_version=1.0.0')
    return Response.json({
      models: [
        { slug: 'fixture', input_modalities: ['text', 'image'] },
        { slug: 'fixture-vision', input_modalities: ['text'] },
        { slug: 'malformed', input_modalities: ['image', null] },
        { slug: 'unspecified' },
      ],
    })
  })
  vi.stubGlobal('fetch', request)
  await service.request('configure', selected)
  expect(await service.request('config', scope)).toMatchObject({
    model: selected.model,
    provider: selected.provider,
    vision: true,
  })
  expect(await service.request('config', {})).toMatchObject({ provider: 'Ollama', vision: false })
  for (const model of ['fixture-vision', 'malformed', 'unspecified']) {
    await service.request('configure', { ...selected, model })
    expect(await service.request('config', scope)).toMatchObject({ model, vision: false })
  }
  expect(request).toHaveBeenCalledTimes(4)
})
it('requires explicit, idle, previously verified local fallback with employee consent and a matching digest', async () => {
  await service.request('configure', { provider: 'OpenAI', model: 'mock', key: 'fake-placeholder' })
  expect((await catalog()).fallback).toEqual({ endpoint, model, digest })
  expect(JSON.stringify(await catalog())).not.toContain('fake-placeholder')
  await expect(service.request('localFallback', payload, true)).rejects.toThrow('local service')
  await expect(
    service.request('localFallback', { ...payload, endpoint: 'https://external.example' }),
  ).rejects.toThrow('changed')
  const disabled = org()
  disabled.employees[0].profile = {}
  await service.request('sync', [disabled])
  await expect(service.request('localFallback', payload)).rejects.toThrow('Enable')
  await service.request('sync', [org()])
  nextDigest = 'c'.repeat(64)
  await expect(service.request('localFallback', payload)).rejects.toThrow('model changed')
  expect(await service.request('config', {})).toMatchObject({ provider: 'OpenAI', model: 'mock' })
  nextDigest = digest
  const job = work()
  await service.request('enqueue', job)
  await expect(service.request('localFallback', payload)).rejects.toThrow('outstanding')
  await service.request('control', { orgId: 'a', taskId: job.id, action: 'stop' })
  await expect(service.request('localFallback', payload)).resolves.toMatchObject({
    provider: 'Ollama',
    localDigest: digest,
  })
  expect(service.coordinator.ledger.job(job.id, 'a').status).toBe('cancelled')
  expect(posts).toBe(0)
  await service.request('disconnect', {})
  expect((await catalog()).fallback).toBeUndefined()
})
it('keeps local output under the existing file approval and does not persist a model session', async () => {
  const job = work()
  await service.request('enqueue', { ...job, runtime: 'local' })
  service.coordinator.tick()
  await setImmediate()
  const ledger = service.coordinator.ledger
  expect(ledger.job(job.id, 'a')).toMatchObject({ status: 'waiting', runtime: 'local' })
  expect(ledger.job(job.id, 'a').artifact).toBeUndefined()
  expect(ledger.db.prepare('SELECT * FROM session').all()).toHaveLength(0)
  const review = ledger.snapshot(0, '', ['a'], service.coordinator.partial).reviews[0]
  expect(review.data?.kind).toBe('file')
  await service.request('decision', {
    id: review.id,
    version: review.data!.version,
    orgId: 'a',
    action: 'approve',
  })
  expect(ledger.job(job.id, 'a').artifact).toEqual({ name: 'Note.txt', text: 'Synthetic only' })
  expect(posts).toBe(1)
})
it('rejects arbitrary profile choices and never starts stale worker assignments after a policy edit', async () => {
  const changed = org()
  changed.employees[0].profile = { runtime: 'shell' }
  await expect(service.request('sync', [changed])).rejects.toThrow('Invalid runtime')
  const job = work()
  await service.request('enqueue', { ...job, runtime: 'local' })
  changed.employees[0].profile = { runtime: 'hermes' }
  await service.request('sync', [changed])
  service.coordinator.tick()
  await setImmediate()
  expect(service.coordinator.ledger.job(job.id, 'a').status).toBe('failed')
  expect(posts).toBe(0)
})

const astra = { provider: 'OpenAI', model: 'gpt-6.3-astra', reasoningEffort: 'max', key: 'company-placeholder' }
const first = { orgId: 'a' }
const second = { orgId: 'b' }
const pair = () => [org(), { ...org(), id: 'b', name: 'Design' }]

it('keeps company credentials and model settings independent and restores an unauthenticated override offline', async () => {
  await service.request('sync', pair())
  expect(await service.request('config', first)).toMatchObject({ ...provider, overridden: false })
  const configured = await service.request('configure', { ...astra, ...first })
  expect(configured).toMatchObject({
    provider: 'OpenAI',
    model: astra.model,
    reasoningEffort: 'max',
    overridden: true,
    hasKey: true,
  })
  expect(JSON.stringify(configured)).not.toContain(astra.key)
  expect(JSON.stringify(service.coordinator.db.prepare('SELECT * FROM metadata').all())).not.toContain(astra.key)
  expect(service.coordinator.route('a')).toMatchObject({ apiKey: astra.key, reasoningEffort: 'max' })
  expect(service.coordinator.route('b')).toMatchObject({ ...provider, apiKey: undefined })
  await service.request('disconnect', {})
  expect(service.coordinator.route('a').ready).toBe(true)
  expect(service.coordinator.route('b').ready).toBe(false)
  await service.request('configure', provider)
  await service.close()
  service = new Service(root)
  await service.restore()
  expect(await service.request('config', first)).toMatchObject({
    provider: 'OpenAI',
    model: astra.model,
    reasoningEffort: 'max',
    overridden: true,
    hasKey: false,
    ready: false,
  })
  expect(service.coordinator.route('a').apiKey).toBeUndefined()
  expect(await service.request('config', second)).toMatchObject({ ...provider, ready: true, overridden: false })
  await expect(service.request('models', { ...first, provider: 'OpenAI', reuseKey: true })).rejects.toThrow(
    'new key',
  )
  expect(await service.request('inheritProvider', first)).toMatchObject({
    ...provider,
    ready: true,
    overridden: false,
  })
  expect(await service.request('config', {})).toMatchObject({ overriddenOrgIds: [] })
})

it('lists IDs without changing settings and binds key reuse to the same provider, endpoint and scope', async () => {
  await service.request('sync', pair())
  await service.request('configure', { ...astra })
  const keyRequest = { provider: 'OpenAI', reuseKey: true, ...first }
  expect(await service.request('models', keyRequest)).toEqual([astra.model, 'mock'])
  expect(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.headers).toMatchObject({ Authorization: 'Bearer ' + astra.key })
  await expect(service.request('configure', { ...keyRequest, model: 'gpt-6.3-astra-ultra' })).rejects.toThrow(
    'Model not found',
  )
  await expect(
    service.request('configure', { ...keyRequest, model: 'mock', reasoningEffort: 'max' }),
  ).rejects.toThrow('requires OpenAI')
  await expect(
    service.request('configure', { ...keyRequest, model: astra.model, reasoningEffort: 'ultra' }),
  ).rejects.toThrow()
  await expect(service.request('configure', { ...keyRequest, model: 'mock', key: 'another-key' })).rejects.toThrow(
    'new key',
  )
  await expect(
    service.request('models', { ...keyRequest, provider: 'Custom OpenAI-compatible endpoint', endpoint }),
  ).rejects.toThrow('new key')
  await expect(service.request('models', { ...keyRequest, endpoint })).rejects.toThrow('new key')
  expect(await service.request('config', first)).toMatchObject({ overridden: false, model: astra.model })
  const configured = await service.request('configure', { ...keyRequest, model: 'mock' })
  const original = service.coordinator.route('a')
  expect(configured).toMatchObject({ model: 'mock', overridden: true, hasKey: true })
  expect(original.connectionId).not.toBe(service.coordinator.route('b').connectionId)
  await service.request('configure', { ...astra, key: 'different-placeholder' })
  expect(service.coordinator.route('a').apiKey).toBe(astra.key)
  expect(service.coordinator.route('b').apiKey).toBe('different-placeholder')
  await service.request('configure', { ...keyRequest, model: 'mock' })
  expect(service.coordinator.route('a').connectionId).toBe(original.connectionId)
  await service.request('configure', { ...astra, ...first, key: 'rotated-placeholder' })
  expect(service.coordinator.route('a').connectionId).not.toBe(original.connectionId)
  expect(posts).toBe(0)
})

it('confines local fallback to its verified scope and rejects stale shared switch requests', async () => {
  await service.request('sync', pair())
  await service.request('configure', { ...provider, ...first })
  await service.request('configure', { ...astra, ...first })
  await service.request('configure', { ...astra, key: 'shared-placeholder' })
  const local = (await service.request('adapters', first)) as RuntimeCatalog
  expect(local.fallback).toEqual({ model, endpoint, digest, company: true })
  expect((await catalog()).fallback).toEqual({ model, endpoint, digest })
  await expect(service.request('localFallback', payload)).rejects.toThrow('company provider changed')
  await service.request('localFallback', { ...payload, company: true })
  expect(service.coordinator.route('a')).toMatchObject(provider)
  expect(service.coordinator.route('b')).toMatchObject({ model: astra.model, apiKey: 'shared-placeholder' })
  await service.request('inheritProvider', first)
  await expect(service.request('localFallback', { ...payload, company: true })).rejects.toThrow(
    'company provider changed',
  )
})

it('prevents a slow catalog verification from undoing a reset or restoring disabled credentials', async () => {
  await service.request('sync', pair())
  for (const action of ['reset', 'disable', 'replace']) {
    let finish!: (response: Response) => void
    vi.mocked(fetch).mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve
      }),
    )
    const request = service.request('configure', { ...astra, ...first })
    await setImmediate()
    await service.request('configure', { ...astra, ...second })
    if (action === 'reset') await service.request('inheritProvider', first)
    if (action === 'disable') {
      await service.request('sync', [pair()[1]])
      for (const method of ['config', 'adapters', 'inheritProvider'])
        await expect(service.request(method, first)).rejects.toThrow('enabled')
      await expect(service.request('configure', { ...astra, ...first })).rejects.toThrow('enabled')
      await service.request('sync', pair())
    }
    if (action === 'replace') await service.request('configure', { ...provider, ...first })
    finish(Response.json({ data: [{ id: astra.model }] }))
    await expect(request).rejects.toThrow('Connection changed')
    expect(service.coordinator.route('a')).toMatchObject({ ...provider, apiKey: undefined })
    expect(service.coordinator.route('b')).toMatchObject({ model: astra.model, apiKey: astra.key })
  }
  await expect(service.request('disconnect', first)).rejects.toThrow()
  expect(service.coordinator.route('b').ready).toBe(true)
})

it('rejects switches during a company run without locking or aborting independent providers', async () => {
  await service.request('sync', pair())
  await service.request('configure', { ...provider, ...first })
  const job = work()
  await service.request('enqueue', { ...job, runtime: 'local' })
  const ledger = service.coordinator.ledger
  const running = ledger.job(job.id, job.orgId)
  running.status = 'running'
  ledger.write(running, 'Running', 'Synthetic worker')
  const worker = new AbortController()
  service.coordinator.active.set(job.id, worker)
  try {
    await expect(service.request('configure', { ...astra, ...first })).rejects.toThrow('outstanding')
    await expect(service.request('inheritProvider', first)).rejects.toThrow('outstanding')
    await service.request('configure', astra)
    await service.request('disconnect', {})
    expect(worker.signal.aborted).toBe(false)
    expect(service.coordinator.route('a')).toMatchObject({ ...provider, ready: true })
    expect(service.coordinator.route('b').ready).toBe(false)
  } finally {
    service.coordinator.active.delete(job.id)
  }
})

it('routes each employee independently and resets to the company connection', async () => {
  const team = org()
  team.employees.push({ ...team.employees[0], id: 'peer', name: 'Casey' })
  await service.request('sync', [team, pair()[1]])
  const target = { orgId: 'a', employeeId: 'chief' }
  await service.request('configure', { ...first, provider: 'OpenAI', key: 'company-key', model: 'mock' })
  await service.request('configure', { ...astra, ...target })
  expect(service.coordinator.route('a', 'chief')).toMatchObject({ model: astra.model, apiKey: astra.key })
  expect(service.coordinator.route('a', 'peer')).toMatchObject({ model: 'mock', apiKey: 'company-key' })
  expect(service.coordinator.route('b', 'chief')).toMatchObject(provider)
  expect(await service.request('config', {})).toMatchObject({ overriddenOrgIds: ['a'] })
  await expect(service.request('config', { orgId: 'a', employeeId: 'missing' })).rejects.toThrow('unavailable')
  await expect(service.request('configure', { ...astra, employeeId: 'chief' })).rejects.toThrow('company')
  expect(await service.request('inheritProvider', target)).toMatchObject({ model: 'mock', overridden: false })
})
