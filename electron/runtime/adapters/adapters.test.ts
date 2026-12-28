import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { runEmployee, selectRuntime, validateRuntime, describeRuntimes, type RuntimeTaskInput } from './index'
import type { ExecutionOrg, LiveJob, Connection } from '../types'

const org = (): ExecutionOrg => ({
  id: 'test',
  name: 'Lab',
  timezone: 'UTC',
  policies: [],
  autonomy: 'Advisory',
  settings: { execution: 'hermes' },
  employees: [{ id: 'lead', name: 'Sam', role: 'CEO', status: 'Idle', profile: {} }],
})
const digest = 'a'.repeat(64)
const local: Connection = {
  provider: 'Ollama',
  model: 'qa:1',
  endpoint: 'http://127.0.0.1:18756',
  ready: true,
  localDigest: digest,
}
const remote: Connection = { provider: 'OpenAI', model: 'test', ready: true }
const row = {
  name: local.model,
  model: local.model,
  digest,
  size: 300,
  details: { format: 'gguf', family: 'test' },
}
const tags = (item: unknown = row) => Response.json({ models: [item] })
const request = { text: 'Summarize this note.' }
const job = (r: ReturnType<typeof selectRuntime>): LiveJob => ({
  ...request,
  ...r,
  id: randomUUID(),
  orgId: 'test',
  employeeId: 'lead',
  taskId: 'task',
  conversationId: 'thread',
  title: 'Run',
  source: 'owner',
  status: 'queued',
  created: 1,
  updated: 1,
  due: 0,
  attempt: 0,
  priority: 0,
  route: 'test',
})
const input = (): RuntimeTaskInput => ({
  ...local,
  orgId: 'private_company',
  employeeId: 'private_employee',
  conversationId: 'private_thread',
  sessionId: 'private_handle',
  root: 'private_root',
  checkout: 'private_path',
  runtime: 'local',
  instructions: 'System message',
  prompt: 'Prompt message',
  signal: new AbortController().signal,
  onText: vi.fn(),
})
const record = (content: string, done = false) =>
  JSON.stringify({
    model: local.model,
    done,
    message: { role: 'assistant', content, thinking: 'private_thoughts' },
    eval_count: 4,
    prompt_eval_count: 17,
  })
const install = () => {
  const mock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', mock)
  return mock
}
afterEach(() => vi.unstubAllGlobals())

describe('owner-controlled runtime routing', () => {
  it('keeps Hermes by default and resolves named layers in order', () => {
    const o = org(),
      e = o.employees[0],
      p = e.profile!
    const why = () => selectRuntime(o, e, request, local)
    expect(why()).toMatchObject({ runtime: 'hermes', runtimeReason: 'Default' })
    o.settings.runtimeGlobal = 'local'
    expect(why()).toMatchObject({ runtime: 'local', runtimeReason: 'Global' })
    o.settings.runtime = 'hermes'
    expect(why().runtimeReason).toBe('Company')
    p.runtimeDepartment = 'local'
    expect(why().runtimeReason).toBe('Department')
    p.runtime = 'hermes'
    expect(why().runtimeReason).toBe('Employee')
    p.runtimeCoding = 'local'
    expect(selectRuntime(o, e, { text: 'Debug our unit test.' }, local).runtimeReason).toBe('Coding preference')
    expect(selectRuntime(o, e, { text: 'Debug our unit test.', runtime: 'hermes' }, local).runtimeReason).toBe(
      'Assignment',
    )
    p.runtime = 'unknown'
    expect(why).toThrow('Invalid runtime')
  })
  it('keeps auto on the approved connection and considers recent errors, complexity and quality', () => {
    const o = org(),
      e = o.employees[0]
    e.profile = { runtime: 'auto' }
    expect(selectRuntime(o, e, request, remote).runtime).toBe('hermes')
    expect(selectRuntime(o, e, request, local).runtime).toBe('local')
    expect(selectRuntime(o, e, { text: 'Research competitors' }, local).runtime).toBe('hermes')
    expect(selectRuntime(o, e, { ...request, desktop: true }, local).runtime).toBe('hermes')
    const pick = selectRuntime(o, e, request, local, { reviewed: 6, failed: 2 })
    expect(pick.runtime).toBe('hermes')
    expect(() => validateRuntime(o, e, job(pick), local)).not.toThrow()
    e.profile.runtimeQuality = 'thorough'
    expect(selectRuntime(o, e, request, local).runtime).toBe('hermes')
    expect(() => validateRuntime(o, e, job(pick), local)).toThrow('runtime changed')
  })
  it('never permits an override to bypass privacy, model or vision requirements', () => {
    const o = org(),
      e = o.employees[0]
    e.profile = { runtime: 'local', runtimePrivate: true }
    expect(() => selectRuntime(o, e, request, remote)).toThrow('verified local')
    expect(() => selectRuntime(o, e, { ...request, runtime: 'hermes' }, local)).toThrow('local-only')
    e.profile.runtimeVision = local.model
    expect(() => selectRuntime(o, e, { text: 'Inspect this screenshot.' }, local)).toThrow('verified vision')
    e.profile.runtimeResearch = 'other'
    expect(() => selectRuntime(o, e, { text: 'Research competitors.' }, local)).toThrow('different model')
    const picked = job(selectRuntime(o, e, request, local))
    expect(() => validateRuntime(o, e, picked, { ...local, localDigest: 'b'.repeat(64) })).toThrow(
      'runtime changed',
    )
    expect(() => validateRuntime(o, e, { ...picked, runtime: 'hermes' }, local)).toThrow('runtime changed')
  })
  it('declares only implemented runtimes and exposes readiness without provider details', () => {
    const list = describeRuntimes(remote)
    expect(list.map((r) => r.id)).toEqual(['hermes', 'local'])
    expect(list.map((r) => r.ready)).toEqual([true, false])
    expect(describeRuntimes(local).every((r) => r.ready)).toBe(true)
    expect(JSON.stringify(list)).not.toContain(local.endpoint)
  })
})

describe('direct worker boundaries', () => {
  it('streams split UTF-8 without disclosing context handles, paths, native tools or thinking', async () => {
    const bytes = new TextEncoder().encode(record('Hi ✨') + '\n' + record('!', true))
    const body = new ReadableStream({
      start(c) {
        for (const byte of bytes) c.enqueue(Uint8Array.of(byte))
        c.close()
      },
    })
    const mock = install().mockResolvedValueOnce(tags()).mockResolvedValueOnce(new Response(body))
    const payload = input()
    expect(await runEmployee(payload)).toEqual({
      text: 'Hi ✨!',
      sessionId: '',
      usage: 21,
      breakdown: { input: 17, output: 4 },
    })
    expect(payload.onText).toHaveBeenNthCalledWith(1, 'Hi ✨')
    expect(payload.onText).toHaveBeenNthCalledWith(2, '!')
    const [[url], [target, options]] = mock.mock.calls
    expect(url).toBe(local.endpoint + '/api/tags')
    expect(target).toBe(local.endpoint + '/api/chat')
    expect(options).toMatchObject({ method: 'POST', redirect: 'error', credentials: 'omit' })
    expect(JSON.stringify(options)).not.toMatch(/private_|authorization|tools/i)
    expect(JSON.parse(String(options?.body)).messages).toEqual([
      { role: 'system', content: 'System message' },
      { role: 'user', content: 'Prompt message' },
    ])
  })
  it('rejects unsupported, cloud, authenticated and remote requests before network access', async () => {
    const mock = install()
    for (const changes of [
      { endpoint: 'https://example.org' },
      { model: 'test:cloud' },
      { provider: 'OpenAI' },
      { apiKey: 'unrelated' },
      { endpoint: 'http://localhost:11434/custom' },
      { localDigest: undefined },
      { signal: AbortSignal.abort() },
      { prompt: 'x'.repeat(40000) },
    ])
      await expect(runEmployee({ ...input(), ...changes })).rejects.toThrow()
    expect(mock).not.toHaveBeenCalled()
  })
  it.each([
    { remote_host: 'provider' },
    { remote_model: 'cloud' },
    { digest: 'b'.repeat(64) },
    { size: 0 },
    { details: {} },
  ])('checks installed weights again before disclosing the prompt', async (changes) => {
    const mock = install().mockResolvedValueOnce(tags({ ...row, ...changes }))
    await expect(runEmployee(input())).rejects.toThrow('model unavailable')
    expect(mock).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(mock.mock.calls)).not.toContain('Prompt message')
  })
  it.each([
    record('incomplete'),
    record('first', true) + '\n' + record('second', true),
    '{bad json}',
    JSON.stringify({ error: 'private provider error' }),
    JSON.stringify({ ...JSON.parse(record('text', true)), done_reason: 'length' }),
    JSON.stringify({ ...JSON.parse(record('text', true)), model: 'different' }),
    JSON.stringify({
      model: local.model,
      done: true,
      message: { role: 'assistant', content: 'text', tool_calls: [{}] },
    }),
  ])('rejects malformed or interrupted streams without replay', async (text) => {
    const mock = install().mockResolvedValueOnce(tags()).mockResolvedValueOnce(new Response(text))
    await expect(runEmployee({ ...input(), runtimeFallback: 'local' })).rejects.toThrow(
      /Ollama|incomplete|interrupted/,
    )
    expect(mock).toHaveBeenCalledTimes(2)
  })
  it('interrupts a stream and rejects an answer even after partial delivery', async () => {
    const control = new AbortController(),
      onText = vi.fn(() => control.abort())
    install()
      .mockResolvedValueOnce(tags())
      .mockResolvedValueOnce(new Response(record('first') + '\n' + record('second', true)))
    await expect(runEmployee({ ...input(), signal: control.signal, onText })).rejects.toThrow()
    expect(onText).toHaveBeenCalledTimes(1)
  })
})
