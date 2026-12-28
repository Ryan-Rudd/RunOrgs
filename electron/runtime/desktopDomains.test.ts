import { expect, it, vi } from 'vitest'
import { browserUrl, fetchDocument } from './browserReader'

// Exercise the actual reader without contacting a server. The second host
// must never be resolved or contacted, even if the first URL was authorized.
const { lookup, get } = vi.hoisted(() => ({
  lookup: vi.fn(async () => ['93.184.216.34']),
  get: vi.fn(),
}))
vi.mock('node:dns/promises', () => ({
  Resolver: class {
    resolve4 = lookup
  },
}))
vi.mock('node:https', () => ({ get }))

it('does not follow a redirect to a different research domain', async () => {
  const destroy = vi.fn()
  get.mockImplementationOnce((_options, receive) => {
    receive({ statusCode: 302, headers: { location: 'https://offsite.org/' }, destroy })
    return { on: vi.fn() }
  })
  const url = browserUrl('https://example.org/approved', undefined, true)
  await expect(fetchDocument(url, new AbortController().signal)).rejects.toThrow(/302/)
  expect(destroy).toHaveBeenCalledOnce()
  expect(lookup).toHaveBeenCalledExactlyOnceWith('example.org')
  expect(get).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ servername: 'example.org', path: '/approved', rejectUnauthorized: true }),
    expect.any(Function),
  )
})
