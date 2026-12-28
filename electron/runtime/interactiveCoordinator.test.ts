import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Coordinator } from './coordinator'
import type { DesktopOperations } from './actions'
import type { ExecutionOrg, Review } from './types'
import type { GuestBrowserView } from './guestBrowser'

// Keep the real scheduler, ledger, policy and review code. Use independent
// fakes for employee Firefox, task-owned windows and the managed reader.
vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  freemem: () => 2 ** 30,
}))
const orgId = 'studio'
const employeeId = 'editor'
const start = 'https://example.org/'
const login = start + 'login'
const app = { app: 'calculator', op: 'calculate', left: 12, operator: '+', right: 8 }
const navigate = { action: 'desktopResearch', interactive: true, url: start }
const work = { action: 'desktopApp', work: app }
const routeForTest = () => ({
  provider: 'Ollama',
  model: 'vision-fixture',
  ready: true,
  vision: true,
  connectionId: randomUUID(),
  checkout: '/unused',
})
let root: string, owner: Coordinator, org: ExecutionOrg, route: ReturnType<typeof routeForTest>, frame: string
const run = vi.fn<ConstructorParameters<typeof Coordinator>[2]>()
const reader = { close: vi.fn(async () => {}), read: vi.fn(async () => 'Managed public page'), request: vi.fn() }
const browse = vi.fn<NonNullable<DesktopOperations['browse']>>()
const interact = vi.fn<NonNullable<DesktopOperations['interact']>>()
const desktop: DesktopOperations = {
  isBlocked: () => false,
  browse,
  interact,
  signIn: vi.fn(async () => {}),
  page: vi.fn(async () => {}),
  spreadsheet: vi.fn(async () => ({ id: 'table' })),
  read: vi.fn(async () => []),
  share: vi.fn(async () => ({ id: 'shared' })),
  open: vi.fn(async () => []),
  document: vi.fn(async () => ({ id: 'text' })),
}
const view = (text: string, fields: Partial<GuestBrowserView> = {}): GuestBrowserView => ({
  url: start,
  title: 'Guide',
  text,
  links: [],
  headings: [],
  canSearch: false,
  canScroll: false,
  ...fields,
})
const create = () => new Coordinator(root, reader, run, () => route, desktop)
const assign = (text: string) =>
  owner.enqueue({
    orgId,
    employeeId,
    id: randomUUID(),
    conversationId: 'assignment',
    title: 'Check in desktop',
    desktop: true,
    text,
  })
const job = (id: string) => owner.ledger.job(id, orgId)
const snapshot = () => owner.ledger.snapshot(0, '', [orgId], owner.partial)
function pending(taskId: string) {
  const items = snapshot().reviews.filter((r) => r.status === 'Pending' && r.taskId === taskId)
  expect(items, JSON.stringify(job(taskId))).toHaveLength(1)
  return items[0]
}
async function decide(review: Review, action: 'approve' | 'decline' = 'approve') {
  await owner.decision({ orgId, id: review.id, version: review.data!.version, action })
  await setImmediate()
}
async function tick() {
  owner.tick()
  await setImmediate()
}
async function reply(value: object | string) {
  const prior = run.mock.calls.length
  run.mockResolvedValueOnce({
    sessionId: randomUUID(),
    text: typeof value === 'string' ? value : JSON.stringify(value),
    usage: 7,
  })
  await tick()
  expect(run).toHaveBeenCalledTimes(prior + 1)
  return run.mock.calls[prior][0]
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.UTC(2026, 0, 5, 10))
  vi.clearAllMocks()
  run.mockReset()
  browse.mockReset()
  interact.mockReset()
  route = routeForTest()
  root = await mkdtemp(join(tmpdir(), 'runorgs-interactive-'))
  org = {
    id: orgId,
    name: 'Fixture studio',
    timezone: 'UTC',
    autonomy: 'Delegated',
    policies: [],
    settings: {
      execution: 'hermes',
      employeeDesktop: true,
      computerPublic: 'automatic',
      computerScratch: 'automatic',
    },
    employees: [
      { id: employeeId, name: 'Dana', role: 'Researcher', status: 'Idle' },
      { id: 'other', name: 'Lee', role: 'Analyst', status: 'Idle' },
    ],
  }
  owner = create()
  owner.sync([org])
})
afterEach(async () => {
  vi.useRealTimers()
  await owner.close()
  await rm(root, { recursive: true, force: true })
})

describe('interactive employee browser', () => {
  const brief =
    'In Firefox, visit https://example.org/ and click the article named Events. What time does it open?'
  it('binds a click on a subsequent model turn to the observed article, task and approved origin', async () => {
    browse
      .mockResolvedValueOnce(view('Article index', { links: [{ id: 18, label: 'Events' }] }))
      .mockResolvedValueOnce(view('Doors open at 7 pm.', { url: start + 'articles/events', title: 'Events' }))
    const id = assign(brief)
    await reply(navigate)
    expect(browse).toHaveBeenCalledTimes(1)
    const ctx = { orgId, employeeId, taskId: id, signal: expect.any(AbortSignal) }
    expect(browse).toHaveBeenCalledWith(
      ctx,
      { op: 'navigate', url: start },
      ['example.org'],
      false,
      expect.any(Function),
    )
    expect(job(id)).toMatchObject({ status: 'queued', desktop: { stage: 'browsing' } })
    const click = await reply({ op: 'click', id: 18 })
    expect(click.prompt).toContain('Article index')
    expect(click.prompt).toContain('Events')
    expect(click.prompt).toContain('18')
    expect(browse).toHaveBeenLastCalledWith(
      ctx,
      { op: 'click', id: 18 },
      ['example.org'],
      false,
      expect.any(Function),
    )
    const result = await reply('Doors open at 7 pm.')
    expect(result.prompt).toContain('Doors open at 7 pm.')
    expect(result.prompt).not.toContain('Article index')
    expect(job(id)).toMatchObject({ status: 'completed', result: 'Doors open at 7 pm.' })
    expect(browse).toHaveBeenCalledTimes(2)
    expect(reader.read).not.toHaveBeenCalled()
    expect(desktop.page).not.toHaveBeenCalled()
    expect(snapshot().reviews).toHaveLength(0)
  })

  it('requires a fresh review after manual navigation and observes only the returned public profile', async () => {
    browse.mockResolvedValueOnce(view('Old page')).mockResolvedValueOnce(view('Manually selected article'))
    const id = assign(brief)
    await reply(navigate)
    owner.desktopReturned(orgId, employeeId)
    await tick()
    const consent = pending(id)
    expect(consent.data?.resumeBrowser).toBe(true)
    expect(browse).toHaveBeenCalledTimes(1)
    await decide(consent)
    expect(browse.mock.calls[1][3]).toBe(false)
    expect(browse.mock.calls[1][1]).toEqual({ op: 'observe' })
    const input = await reply('The current article is open.')
    expect(input.prompt).toContain('Manually selected article')
    expect(input.prompt).not.toContain('Old page')
  })
  it('rejects a made-up link without sending another action to the guest', async () => {
    browse.mockResolvedValueOnce(view('Available articles', { links: [{ id: 3, label: 'Events' }] }))
    const id = assign(brief)
    await reply(navigate)
    await reply({ op: 'click', id: 99 })
    expect(job(id).status).toBe('failed')
    expect(browse).toHaveBeenCalledTimes(1)
  })

  it('cannot reuse automatic public access to inspect an unexpected login challenge', async () => {
    browse
      .mockResolvedValueOnce(view('Private challenge details', { handoff: 'challenge' }))
      .mockResolvedValueOnce(view('', { handoff: 'sign-in' }))
    const id = assign(brief)
    await reply(navigate)
    const challenge = pending(id)
    expect(challenge.data).toMatchObject({ kind: 'desktopResearch', interactive: true, signIn: true })
    expect(challenge.data?.rememberRead).toBeUndefined()
    expect(browse.mock.calls[0][3]).toBe(false)
    await decide(challenge)
    expect(browse.mock.calls[1][3]).toBe(true)
    expect(job(id).desktop?.stage).toBe('signin')
    owner.desktopReturned(orgId, employeeId)
    const resume = pending(id)
    expect(resume.data?.resumeBrowser).toBe(true)
    await decide(resume, 'decline')
    await tick()
    expect(job(id).status).toBe('cancelled')
    expect(browse).toHaveBeenCalledTimes(2)
    expect(run).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(snapshot())).not.toContain('Private challenge details')
  })

  it('keeps private sign-in navigation scoped to the requested site', async () => {
    const url = 'https://www.instagram.com/accounts/login/'
    browse.mockResolvedValueOnce(view('', { url, handoff: 'sign-in' }))
    const id = assign('Open ' + url + ' so I can sign in.')
    await reply({ action: 'desktopResearch', url, signIn: true })
    const review = pending(id)
    expect(review.data?.hosts).toBe('www.instagram.com')
    await decide(review)
    expect(browse).toHaveBeenCalledWith(
      expect.anything(),
      { op: 'signIn', url },
      ['www.instagram.com'],
      true,
      expect.any(Function),
    )
    expect(job(id).desktop?.stage).toBe('signin')
  })

  it('requires both private input and a second, task-specific approval before reading a signed-in page', async () => {
    browse
      .mockResolvedValueOnce(view('Must never reach the model', { url: login, handoff: 'sign-in' }))
      .mockResolvedValueOnce(view('There are 6 outstanding items.', { url: start + 'dashboard' }))
    const id = assign('Open https://example.org/login in Firefox so I can sign in then read the dashboard.')
    await reply({ action: 'desktopResearch', url: login, signIn: true })
    const first = pending(id)
    expect(first.data).toMatchObject({ kind: 'desktopResearch', signIn: true })
    expect(first.data?.rememberRead).toBeUndefined()
    expect(browse).not.toHaveBeenCalled()
    await decide(first)
    expect(job(id)).toMatchObject({ status: 'waiting', desktop: { stage: 'signin' } })
    expect(browse).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: id }),
      { op: 'signIn', url: login },
      ['example.org'],
      true,
      expect.any(Function),
    )
    owner.desktopReturned(orgId, employeeId, false)
    await tick()
    expect(owner.awaitingSignIn(orgId, employeeId)).toBe(true)
    expect(run).toHaveBeenCalledTimes(1)
    owner.desktopReturned(orgId, employeeId)
    const second = pending(id)
    expect(second.id).not.toBe(first.id)
    expect(second.data).toMatchObject({ kind: 'desktopResearch', resumeBrowser: true })
    expect(second.data?.rememberRead).toBeUndefined()
    await expect(decide(first)).rejects.toThrow()
    await tick()
    expect(browse).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledTimes(1)
    await decide(second)
    expect(browse).toHaveBeenLastCalledWith(
      expect.objectContaining({ taskId: id }),
      { op: 'observe' },
      ['example.org'],
      true,
      expect.any(Function),
    )
    const input = await reply('Six items remain.')
    expect(input.prompt).toContain('6 outstanding items')
    expect(input.prompt).not.toContain('Must never reach the model')
    expect(job(id).status).toBe('completed')
    expect(reader.read).not.toHaveBeenCalled()
  })
})

describe('single-use desktop screenshot consent', () => {
  const summary = 'Calculator verified a total of 20.'
  const request = 'Open Calculator, add 12 and 8 and verify on screen.'
  beforeEach(async () => {
    frame = (
      await sharp({ create: { width: 320, height: 200, channels: 3, background: '#1c2973' } })
        .jpeg()
        .toBuffer()
    ).toString('base64')
    interact.mockImplementation(async (_ctx, _app, capture, authorize) => {
      authorize()
      return { app: 'calculator', result: '20', summary, verified: true, ...(capture ? { frame } : {}) }
    })
  })
  async function proposedFrame() {
    const id = assign(request)
    const initial = await reply(work)
    expect(initial.desktopFrame).toBeUndefined()
    expect(interact).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: id, employeeId, orgId }),
      app,
      true,
      expect.any(Function),
    )
    const review = pending(id)
    expect(review.data).toMatchObject({ kind: 'desktopApp', frameReview: true })
    expect(review.data?.body).toContain(route.model)
    expect(review.data?.body).toContain(route.provider)
    return { id, review }
  }
  async function noPixelsInLedger() {
    // Include uncheckpointed database pages and historical WAL records. A
    // filtered public snapshot alone would miss copied proposal/attempt data.
    const marker = frame.slice(0, 80)
    expect(JSON.stringify(snapshot())).not.toContain(marker)
    const files = await readdir(root)
    expect(files).toContain('control.sqlite')
    for (const name of files.filter((n) => n.startsWith('control.sqlite'))) {
      const bytes = await readFile(join(root, name))
      expect(bytes.includes(marker), name).toBe(false)
      expect(bytes.includes(Buffer.from(marker, 'base64')), name).toBe(false)
    }
  }
  it('binds preview to one employee and approval, and transmits only the viewed JPEG in an isolated turn', async () => {
    const { id, review } = await proposedFrame()
    await noPixelsInLedger()
    for (const [company, employee, task, key] of [
      ['another', employeeId, id, review.id],
      [orgId, 'other', id, review.id],
      [orgId, employeeId, randomUUID(), review.id],
      [orgId, employeeId, id, randomUUID()],
    ])
      expect(() => owner.reviewFrame(company, employee, task, key)).toThrow()
    await expect(decide(review)).rejects.toThrow(/preview|view/i)
    expect(pending(id).id).toBe(review.id)
    expect(run).toHaveBeenCalledTimes(1)
    expect(owner.reviewFrame(orgId, employeeId, id, review.id)).toBe(frame)
    await decide(review)
    expect(() => owner.reviewFrame(orgId, employeeId, id, review.id)).toThrow()
    await expect(decide(review)).rejects.toThrow()
    const input = await reply('The total is 20.')
    expect(input.desktopFrame === frame).toBe(true)
    expect(input.vision).toBe(true)
    expect(input.prompt).toContain(summary)
    expect(input.prompt + input.instructions).not.toContain(frame.slice(0, 80))
    expect(input.sessionId).toBeUndefined()
    expect(input.conversationId).not.toBe(run.mock.calls[0][0].conversationId)
    expect(job(id).status).toBe('completed')
    expect(interact).toHaveBeenCalledTimes(1)
    await noPixelsInLedger()
  })
  it('discards even previewed pixels when the owner intervenes before approval', async () => {
    const { id, review } = await proposedFrame()
    expect(owner.reviewFrame(orgId, employeeId, id, review.id)).toBe(frame)
    owner.desktopReturned(orgId, employeeId)
    await expect(decide(review)).rejects.toThrow()
    const input = await reply('Previously verified 20.')
    expect(input.desktopFrame).toBeUndefined()
    expect(input.prompt).toContain('owner took control')
    await noPixelsInLedger()
  })
  it('continues with verified text alone when the owner declines without opening the image', async () => {
    const { id, review } = await proposedFrame()
    await decide(review, 'decline')
    expect(job(id).status).toBe('queued')
    expect(() => owner.reviewFrame(orgId, employeeId, id, review.id)).toThrow()
    const input = await reply('The total is 20.')
    expect(input.desktopFrame).toBeUndefined()
    expect(input.prompt).toContain(summary)
    expect(input.prompt + input.instructions).not.toContain(frame.slice(0, 80))
    expect(job(id).status).toBe('completed')
    expect(interact).toHaveBeenCalledTimes(1)
    await noPixelsInLedger()
  })
  it('rejects preview and approval if the model connection changed after preview', async () => {
    const { id, review } = await proposedFrame()
    expect(owner.reviewFrame(orgId, employeeId, id, review.id)).toBe(frame)
    route = { ...route, connectionId: randomUUID() }
    expect(() => owner.reviewFrame(orgId, employeeId, id, review.id)).toThrow()
    await expect(decide(review)).rejects.toThrow()
    await tick()
    expect(run).toHaveBeenCalledTimes(1)
    await noPixelsInLedger()
  })
  it('will not send an approved image to a replacement route before dispatch', async () => {
    const { id, review } = await proposedFrame()
    owner.reviewFrame(orgId, employeeId, id, review.id)
    await decide(review)
    route = { ...route, model: 'replacement' }
    await tick()
    expect(run).toHaveBeenCalledTimes(1)
    expect(job(id).status).not.toBe('completed')
    await noPixelsInLedger()
  })
  it('expires the orphaned review and releases the employee on restart', async () => {
    const { id, review } = await proposedFrame()
    owner.reviewFrame(orgId, employeeId, id, review.id)
    await owner.close()
    owner = create()
    owner.sync([org])
    expect(job(id).status).toBe('failed')
    expect(snapshot().reviews.find((r) => r.id === review.id)?.status).toBe('Expired')
    expect(() => owner.reviewFrame(orgId, employeeId, id, review.id)).toThrow()
    await expect(decide(review)).rejects.toThrow()
    await tick()
    expect(run).toHaveBeenCalledTimes(1)
    await noPixelsInLedger()
  })
  it('never requests pixels for a text-only connection', async () => {
    route.vision = false
    const id = assign(request)
    await reply(work)
    expect(interact).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: id }),
      app,
      false,
      expect.any(Function),
    )
    expect(snapshot().reviews).toHaveLength(0)
    const input = await reply('The total is 20.')
    expect(input.desktopFrame).toBeUndefined()
    expect(input.prompt).toContain(summary)
    expect(job(id).status).toBe('completed')
  })
})
