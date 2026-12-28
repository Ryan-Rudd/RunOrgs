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
      if (url === 'https://api.openai.com/v1/models') return Response.json({ data: [{ id: 'mock' }] })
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
