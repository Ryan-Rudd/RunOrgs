import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { redactStream, reportedUsage } from './acpClient'
import { runHermes, type HermesInput } from './hermes'
import { hermesIdentity } from './identity'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'runorgs-acp-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

it('binds private sessions to the worker, company, thread and authorized route', () => {
  const first = hermesIdentity(root, '../org', 'employee', 'conversation')
  first.save('session', 'original')
  const reloaded = hermesIdentity(root, '../org', 'employee', 'conversation')
  expect(reloaded.resume('session', 'original')).toBe('session')
  expect(reloaded.resume('session', 'other')).toBeUndefined()
  expect(reloaded.home.startsWith(join(root, 'organizations'))).toBe(true)
  for (const identity of [
    hermesIdentity(root, 'other', 'employee', 'conversation'),
    hermesIdentity(root, '../org', 'employee2', 'conversation'),
    hermesIdentity(root, '../org', 'employee', 'conversation2'),
  ]) {
    expect(() => identity.resume('session', 'original')).toThrow(/belong/)
  }
})

it('refuses a linked profile directory', async () => {
  await symlink(root, join(root, 'organizations'), 'junction')
  expect(() => hermesIdentity(root, 'org', 'employee', 'conversation')).toThrow(/Unsafe/)
})

it('refuses a linked Hermes state file before starting a worker', async () => {
  const { hermesHome } = hermesIdentity(root, 'org', 'employee', 'conversation')
  await symlink(root, join(hermesHome, 'state.db'), 'junction')
  expect(() => hermesIdentity(root, 'org', 'employee', 'conversation')).toThrow(/Unsafe link/)
})

it('redacts the current provider credential across chunk boundaries', () => {
  const emitted: string[] = []
  const redact = redactStream('fixture-credential', (chunk) => emitted.push(chunk))
  redact('first: fix')
  redact('ture-')
  redact('credential second: fixture-credential end')
  redact('', true)
  expect(emitted.join('')).toBe('first: [redacted] second: [redacted] end')
})

it('honors cancellation before profile creation', async () => {
  await expect(runHermes({ root, signal: AbortSignal.abort() } as HermesInput)).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(await readdir(root)).toEqual([])
})

it('only reports consistent ACP token buckets without double-counting cache or exposing other fields', () => {
  const complete = { totalTokens: 12, inputTokens: 9, outputTokens: 3, cachedReadTokens: 4, thoughtTokens: 1 }
  expect(reportedUsage(complete)).toEqual({ usage: 12, breakdown: { input: 9, output: 3, cacheRead: 4 } })
  expect(reportedUsage({ ...complete, cachedReadTokens: 10 })).toEqual({
    usage: 12,
    breakdown: { input: 9, output: 3 },
  })
  expect(reportedUsage({ ...complete, cachedReadTokens: 0 })).toEqual({
    usage: 12,
    breakdown: { input: 9, output: 3 },
  })
  expect(reportedUsage({ ...complete, outputTokens: -1 })).toEqual({ usage: 12 })
  expect(reportedUsage({ ...complete, totalTokens: 11 })).toEqual({ usage: 11 })
  expect(reportedUsage({ totalTokens: 12 })).toEqual({ usage: 12 })
  expect(reportedUsage({ totalTokens: 0 })).toEqual({})
  expect(reportedUsage(undefined)).toEqual({})
})

// This opt-in test launches the actual pinned Hermes ACP implementation and
// real model client. Only inference is replaced by a loopback SSE responder.
const checkout = process.env.RUNORGS_TEST_HERMES
it.skipIf(!checkout)(
  'streams from real Hermes, persists a turn, loads without replay, and cancels a blocked request',
  async () => {
    const requests: { model: string; messages: unknown[]; stream: boolean; tools?: unknown[] }[] = []
    const events: string[] = []
    const chunks: string[] = []
    const key = 'synthetic-runorgs-test-credential'
    let cancel: AbortController | undefined
    let rejectKey = false
    let blockedRequestClosed = false
    const server = createServer(async (req, response) => {
      let raw = ''
      for await (const data of req) raw += data
      if (
        req.url !== '/v1/chat/completions' ||
        req.method !== 'POST' ||
        req.headers.authorization !== 'Bearer ' + key
      ) {
        response.writeHead(404).end()
        return
      }
      requests.push(JSON.parse(raw))
      if (rejectKey) {
        response.writeHead(401, { 'Content-Type': 'application/json' })
        response.end(
          JSON.stringify({ error: { message: 'Invalid API key ' + key, type: 'authentication_error' } }),
        )
        return
      }
      if (cancel) {
        response.once('close', () => {
          blockedRequestClosed = true
        })
        cancel.abort()
        return
      }
      response.writeHead(200, { 'Content-Type': 'text/event-stream' })
      const write = (text?: string) => {
        const payload = {
          id: 'chatcmpl-fixture',
          object: 'chat.completion.chunk',
          created: 1700000000,
          model: 'fixture-128k',
          choices: [{ index: 0, delta: text ? { content: text } : {}, finish_reason: text ? null : 'stop' }],
          ...(!text && {
            usage: {
              prompt_tokens: 10,
              completion_tokens: 5,
              total_tokens: 15,
              prompt_tokens_details: { cached_tokens: 4 },
            },
          }),
        }
        response.write('data: ' + JSON.stringify(payload) + '\n\n')
      }
      write('Answer ')
      setTimeout(() => {
        write(requests.length === 3 ? key : 'number ' + requests.length + '.')
        write()
        response.end('data: [DONE]\n\n')
      }, 150)
    })
    await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Loopback fixture unavailable')
    const input: HermesInput = {
      root,
      checkout: checkout!,
      orgId: 'org',
      employeeId: 'employee',
      conversationId: 'thread',
      instructions: 'You are the test-only inventory analyst.',
      prompt: '/help marker-A',
      provider: 'Custom',
      model: 'fixture-128k',
      apiKey: key,
      endpoint: 'http://127.0.0.1:' + address.port,
      signal: AbortSignal.timeout(135_000),
      onText: (delta) => chunks.push(delta),
      onEvent: (type) => events.push(type),
    }
    try {
      const first = await runHermes(input)
      expect(events).toEqual(['initialized', 'created'])
      expect(first.text).toBe('Answer number 1.')
      expect(chunks.join('')).toBe(first.text)
      expect(chunks.length).toBeGreaterThan(1)
      expect(first.usage).toBe(15)
      expect(first.breakdown).toEqual({ input: 10, output: 5, cacheRead: 4 })
      expect(requests[0].stream).toBe(true)
      expect(requests[0].tools ?? []).toHaveLength(0)
      expect(JSON.stringify(requests[0].messages)).toContain('test-only inventory analyst')
      chunks.length = 0
      const second = await runHermes({
        ...input,
        sessionId: first.sessionId,
        prompt: 'marker-B',
        instructions: 'You are the renamed test employee.',
      })
      expect(events.slice(-2)).toEqual(['initialized', 'resumed'])
      expect(second.sessionId).toBe(first.sessionId)
      expect(second.usage).toBe(15)
      expect(second.breakdown).toEqual(first.breakdown)
      expect(second.text).toBe('Answer number 2.')
      expect(chunks.join('')).toBe(second.text)
      expect(JSON.stringify(requests[1].messages)).toContain('marker-A')
      expect(JSON.stringify(requests[1].messages)).toContain(first.text)
      expect(JSON.stringify(requests[1].messages)).toContain('renamed test employee')
      const other = await runHermes({ ...input, conversationId: 'thread2', prompt: 'marker-C' })
      expect(other.sessionId).not.toBe(first.sessionId)
      expect(other.text).toBe('Answer [redacted]')
      expect(JSON.stringify(requests[2].messages)).not.toContain('marker-A')
      cancel = new AbortController()
      await expect(
        runHermes({ ...input, signal: cancel.signal, sessionId: first.sessionId }),
      ).rejects.toMatchObject({ name: 'AbortError' })
      await vi.waitFor(() => expect(blockedRequestClosed).toBe(true))
      expect(requests).toHaveLength(4)
      cancel = undefined
      rejectKey = true
      chunks.length = 0
      await expect(runHermes({ ...input, sessionId: first.sessionId })).rejects.toThrow(/authorization/)
      expect(chunks).toEqual([])
      for (const file of await readdir(root, { recursive: true, withFileTypes: true })) {
        if (file.isFile()) {
          const data = await readFile(join(file.parentPath, file.name))
          expect(data.includes(key), file.name).toBe(false)
        }
      }
    } finally {
      server.closeAllConnections()
      server.close()
    }
  },
  150_000,
)
