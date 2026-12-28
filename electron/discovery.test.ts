import { expect, test, vi } from 'vitest'
import { discoverModels, modelEndpoint, ollamaVision } from './discovery'

test('only HTTPS or loopback server model catalogs are allowed', () => {
  expect(modelEndpoint('Ollama')).toBe('http://127.0.0.1:11434/api/tags')
  expect(modelEndpoint('Ollama', 'http://localhost:11434/api')).toBe('http://localhost:11434/api/tags')
  expect(modelEndpoint('Custom', 'https://example.org/ai/v1')).toBe('https://example.org/ai/v1/models')
  expect(() => modelEndpoint('Custom', 'http://example.org')).toThrow()
  expect(() => modelEndpoint('Custom', 'https://user:pass@example.org')).toThrow()
  expect(() => modelEndpoint('Custom', 'https://example.org/?key=test')).toThrow()
  expect(() => modelEndpoint('Custom', 'file:///tmp/')).toThrow()
})

test('provider test uses authenticated catalog without redirects or credential query params', async () => {
  const allow = vi.fn(async () => true)
  const request = vi.fn(async () => Response.json({ models: [{ name: 'models/a' }, { name: 'models/b' }] }))
  const choices = await discoverModels(
    { name: 'Google Gemini', endpoint: 'https://example.org', key: 'fake-test-key' },
    allow,
    request,
  )
  expect(choices).toEqual(['a', 'b'])
  expect(allow).not.toHaveBeenCalled()
  expect(request).toHaveBeenCalledWith(
    'https://generativelanguage.googleapis.com/v1beta/models',
    expect.objectContaining({
      headers: expect.objectContaining({ 'x-goog-api-key': 'fake-test-key' }),
      redirect: 'error',
    }),
  )
})

test('do not relay provider error bodies and require confirmation for custom servers', async () => {
  const deny = vi.fn(async () => false)
  const request = vi.fn(async () => new Response('sensitive response', { status: 401 }))
  await expect(discoverModels({ name: 'Custom', endpoint: 'https://example.org' }, deny, request)).rejects.toThrow(
    /cancelled/,
  )
  expect(request).not.toHaveBeenCalled()
  await expect(discoverModels({ name: 'OpenAI', key: 'fake-test-key' }, deny, request)).rejects.toThrow(
    /^Model catalog returned HTTP 401\. Check your key and permissions\.$/,
  )
})

test('Ollama capability detection uses metadata alone and leaves absent or invalid metadata unknown', async () => {
  const request = vi.fn(async () => Response.json({ capabilities: ['completion', 'vision'] }))
  expect(await ollamaVision('employee-model', 'http://localhost:1111/path/api/tags', request)).toBe(true)
  expect(request).toHaveBeenCalledWith(
    'http://localhost:1111/path/api/show',
    expect.objectContaining({ body: '{"model":"employee-model"}', credentials: 'omit', redirect: 'error' }),
  )
  expect(
    await ollamaVision('employee-model', undefined, async () => Response.json({ capabilities: ['completion'] })),
  ).toBe(false)
  expect(await ollamaVision('vision-by-name', undefined, async () => Response.json({}))).toBeUndefined()
  expect(
    await ollamaVision('vision-by-name', undefined, async () => new Response('', { status: 503 })),
  ).toBeUndefined()
})
