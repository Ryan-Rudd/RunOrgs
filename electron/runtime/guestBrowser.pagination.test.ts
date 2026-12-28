import { expect, it, vi } from 'vitest'
import { ComputerLoop } from './interactive'
import type { DesktopOperations } from './actions'
import type { GuestBrowserAction, GuestBrowserView } from './guestBrowser'
import type { LiveJob } from './types'

function fixture(employee = false) {
  const loop = new ComputerLoop()
  const j = { id: 'job', text: 'Read the records' } as LiveJob
  const url = 'https://example.org/'
  loop.begin(j, { action: 'desktopResearch', interactive: true, url }, 'fixture')
  loop.get(j).employeeSession = employee
  const browse = vi.fn<NonNullable<DesktopOperations['browse']>>()
  const adapter = { browse }
  const ctx = { taskId: 'job', orgId: 'org', employeeId: 'employee', signal: new AbortController().signal }
  function result(id: number, text: string, pagination?: GuestBrowserView['pagination']) {
    browse.mockResolvedValueOnce({
      url,
      text,
      title: 'Items',
      headings: [],
      canSearch: false,
      canScroll: false,
      links: [{ id, label: 'Next' }],
      pagination,
    })
  }
  async function perform(action?: GuestBrowserAction) {
    await loop.browser(
      j,
      adapter,
      ctx,
      () => {},
      () => {},
      action,
    )
    return loop.context(j)
  }
  return { result, perform, browse, j }
}
it('includes only bounded, redacted previous pages while following verified public pagination', async () => {
  const { result, perform, j } = fixture()
  result(1, 'First row\nsecret: canary')
  await perform()
  result(2, 'Second row', { from: 1, to: 2 })
  await perform({ op: 'click', id: 1 })
  result(3, 'Third row', { from: 2, to: 3 })
  const context = await perform({ op: 'click', id: 2 })
  expect(context).toContain('First row')
  expect(context).toContain('Second row')
  expect(context).toContain('Third row')
  expect(context).not.toContain('canary')
  expect(JSON.stringify(j)).not.toMatch(/First row|Second row|Third row|canary/)
  result(4, 'Separate article')
  const next = await perform({ op: 'click', id: 3 })
  expect(next).not.toContain('previousPublicPages')
  expect(next).not.toContain('First row')
})
it('does not accumulate private account observations across page transitions', async () => {
  const { result, perform } = fixture(true)
  result(1, 'Account 1')
  await perform()
  result(2, 'Item 2', { from: 1, to: 2 })
  const next = await perform({ op: 'click', id: 1 })
  expect(next).not.toContain('previousPublicPages')
  expect(next).not.toContain('Account 1')
})
it('breaks a cycle before re-clicking the same link even when the element handles have changed', async () => {
  const { result, perform, browse } = fixture()
  result(1, 'First row')
  await perform()
  result(2, 'Second row')
  await perform({ op: 'click', id: 1 })
  result(3, 'First row')
  await perform({ op: 'click', id: 2 })
  await expect(perform({ op: 'click', id: 3 })).rejects.toThrow('repeating the click')
  expect(browse).toHaveBeenCalledTimes(3)
})
