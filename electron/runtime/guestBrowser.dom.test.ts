// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://example.org/records"}
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { GuestBrowser } from './guestBrowser'
import type { NetworkPolicy } from '../../src/workstations/network'

vi.mock('node:child_process', () => ({ spawn: vi.fn() }))
vi.mock('node:timers/promises', () => ({ setTimeout: async () => {} }))

const rules: NetworkPolicy[] = [{ mode: 'approved', approved: ['example.org'], blocked: [] }]
const start = { op: 'navigate', url: 'https://example.org/records' } as const
let driver: GuestBrowser
let clicks: number

// Exercise the fixed Marionette scripts against a changing DOM. Replace only
// Firefox element handles and layout, which JSDOM does not implement.
beforeEach(() => {
  clicks = 0
  history.replaceState({}, '', start.url)
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList)
  const stdin = new PassThrough(),
    stdout = new PassThrough(),
    stderr = new PassThrough()
  const handle = Object.assign(new EventEmitter(), { stdin, stdout, stderr, kill: () => true })
  vi.mocked(spawn).mockReturnValue(handle as unknown as ChildProcessWithoutNullStreams)
  const nodes: HTMLElement[] = []
  const asHandle = (_key: string, value: unknown) => {
    if (!(value instanceof HTMLElement)) return value
    if (!nodes.includes(value)) nodes.push(value)
    return { 'element-6066-11e4-a52e-4f735466cecf': String(nodes.indexOf(value)) }
  }
  stdin.on('data', (chunk) => {
    const [method, body] = JSON.parse(chunk.toString())
    if (method === 'ElementClick') {
      clicks++
      nodes[Number(body.id)].click()
    }
    const value = method === 'ExecuteScript' ? new Function(body.script)(...body.args) : undefined
    queueMicrotask(() => stdout.write(JSON.stringify({ ok: true, value }, asHandle) + '\n'))
  })
  driver = new GuestBrowser('docker', 'unix:///var/run/docker.sock', 'runorgs-guest-dom')
})
afterEach(() => {
  driver.close()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})
it('follows only visible adjacent page handles, verifying row changes across three pages', async () => {
  function render(page: number) {
    document.body.innerHTML = `<main><table><tr><td>Batch ${page}</td></tr></table></main>
      <nav><a href="?page=4" aria-label="Next"></a>
      <a href="/delete?page=2" aria-label="Next"></a>
      <a href="https://other.org/records?page=2" aria-label="Next"></a>
      <a href="?page=2&key=secret" aria-label="Next"></a>
      <a href="?page=2" download aria-label="Next"></a>
      <a href="?page=2" data-private aria-label="Next"></a>
      <a id="next" href="?page=${page + 1}" aria-label="Next page"></a></nav>`
    document.getElementById('next')!.addEventListener('click', (e) => {
      e.preventDefault()
      history.pushState({}, '', '?page=' + (page + 1))
      render(page + 1)
    })
  }
  render(1)
  let view = await driver.step(start, rules)
  for (const page of [1, 2, 3]) {
    expect(view.text).toContain('Batch ' + page)
    if (page > 1) expect(view.pagination).toEqual({ from: page - 1, to: page })
    expect(view.links).toEqual([{ id: page, label: 'Next page (' + (page + 1) + ')' }])
    expect(JSON.stringify(view)).not.toMatch(/\?page|secret|other.org/)
    if (page < 3) view = await driver.step({ op: 'click', id: page }, rules)
  }
  expect(clicks).toBe(2)
})
it('discards stale handles and suspends observation when verification replaces the result list', async () => {
  document.body.innerHTML = '<p>First result</p><a href="?page=2" aria-label="Next"></a>'
  const first = await driver.step(start, rules)
  expect(first.links).toHaveLength(1)
  document.body.innerHTML = '<p>Second result</p><a href="?page=2" aria-label="Next"></a>'
  await expect(driver.step({ op: 'click', id: first.links[0].id }, rules)).rejects.toThrow('page changed')
  document.body.innerHTML = '<input type="password"><p>private-canary</p>'
  const restricted = await driver.step({ op: 'observe' }, rules)
  expect(restricted.handoff).toBe('sign-in')
  expect(JSON.stringify(restricted)).not.toContain('private-canary')
  expect(clicks).toBe(0)
})

const report =
  '<table><thead><tr><th>Order</th><th>Status</th></tr></thead><tbody><tr><td>A1</td><td>Late</td></tr></tbody></table>'
it('exports one visible rectangular public table including its header and verified forward handles', async () => {
  function render(page: number) {
    document.body.innerHTML =
      report.replace('A1', 'A' + page) +
      (page < 3 ? '<a href="?page=' + (page + 1) + '">Next</a>' : '<a href="?page=2">Previous</a>')
    document.querySelector('a')!.addEventListener('click', (e) => {
      e.preventDefault()
      history.pushState({}, '', '?page=' + (page + 1))
      render(page + 1)
    })
  }
  render(1)
  let view = await driver.step(start, rules)
  for (const page of [1, 2, 3]) {
    expect(view.table).toEqual({
      rows: [
        ['Order', 'Status'],
        ['A' + page, 'Late'],
      ],
      page,
      ...(page === 3 ? {} : { next: page }),
    })
    if (page < 3) view = await driver.step({ op: 'click', id: view.table!.next! }, rules)
  }
})
it('never exports structured data from an employee profile', async () => {
  document.body.innerHTML = report
  const privatePage = await driver.step(start, rules, () => {}, undefined, { session: 'employee' })
  expect(privatePage.table).toBeUndefined()
})
it('never exports a public table after owner takeover', async () => {
  document.body.innerHTML = report
  expect((await driver.step(start, rules)).table).toBeDefined()
  await driver.drain()
  expect((await driver.step({ op: 'observe' }, rules)).table).toBeUndefined()
})
it.each([
  ['another table', report + report],
  ['hidden row', report.replace('<tbody><tr>', '<tbody><tr hidden>')],
  ['zero opacity', report.replace('<tbody>', '<tbody style="opacity:0">')],
  ['hidden cell', report.replace('<td>', '<td style="display:none">')],
  ['uneven rows', report.replace('<td>Late</td>', '')],
  ['duplicate headers', report.replace('Status', 'Order')],
  ['merged cells', report.replace('<td>', '<td colspan="2">')],
  ['too many rows', report.replace('</tbody>', '<tr><td>A</td><td>B</td></tr>'.repeat(49) + '</tbody>')],
  ['too many columns', report.replace('</th></tr>', '</th>' + '<th>A</th>'.repeat(9) + '</tr>')],
  ['oversize', report.replace('A1', 'x'.repeat(257))],
  ['nested control', report.replace('A1', '<input value="canary">')],
  ['private record', report.replace('<td>', '<td data-private>')],
  ['token', report.replace('A1', 'token: canary')],
  ['formula', report.replace('A1', '=1+1')],
  ['busy', report.replace('<table>', '<table aria-busy="true">')],
  ['unknown pagination', report + '<button>Load more</button>'],
  ['unsupported next url', report + '<a href="/other">Next</a>'],
  ['multiple next links', report + '<a href="?page=2">Next</a><a href="?page=3">Next</a>'],
  ['offsite next', report + '<a href="https://example.com/?page=2">Next</a>'],
  ['unusable page control', report + '<a disabled href="?page=2">Next</a>'],
])('rejects incomplete or unsafe public tables with %s', async (_label, html) => {
  document.body.innerHTML = '<p>Report</p>' + html
  expect((await driver.step(start, rules)).table).toBeUndefined()
})
