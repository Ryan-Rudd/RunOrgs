import { browserCommand, type BrowserState } from './browserContract'
import { ChromePage, browserIdentity, findChrome, profileDirectory } from './browserChrome'
import { browserUrl, fetchDocument } from './browserReader'

interface BrowserEntry {
  page: ChromePage
  orgId: string
  employeeId: string
  started: number
  used: number
  observed: number
  fullView: number
  pendingControl: number
  headed: boolean
  ready: boolean
  paused: boolean
  viewer?: string
  ownerSeen: number
  reading?: AbortController
  queue: Promise<void>
  waiting: number
  closing?: Promise<void>
  previousRead?: string
  previousTime?: number
}

export interface BrowserProvider {
  request(input: unknown): Promise<BrowserState>
  read(
    orgId: string,
    employeeId: string,
    approvedUrl: string,
    signal: AbortSignal,
    question?: string,
  ): Promise<string>
  close(orgId?: string, employeeId?: string): Promise<void>
}

type Options = {
  /** Only injected in offline integration tests. Never part of a command or stored preference. */
  fixtureOrigin?: string
  idleMs?: number
  leaseMs?: number
  maximum?: number
}

/**
 * The daemon authorizes the organization, employee, operation and RPC caller
 * before invoking request(). Only its approval dispatcher may call read().
 */
export class BrowserManager implements BrowserProvider {
  private sessions = new Map<string, BrowserEntry>()
  private root: string
  private options: Options
  private interval?: NodeJS.Timeout

  constructor(root: string, options: Options = {}) {
    this.root = root
    if (options.fixtureOrigin && !/^http:\/\/127\.0\.0\.1:\d+$/.test(options.fixtureOrigin))
      throw Error('Only a local test fixture can be configured.')
    this.options = options
  }

  private create(orgId: string, employeeId: string, headed = false) {
    const key = browserIdentity(orgId, employeeId)
    const prior = this.sessions.get(key)
    if (prior && !prior.closing && prior.page.connected) return prior
    if (prior) throw Error('The previous browser is closing. Retry in a moment.')
    if (this.sessions.size >= (this.options.maximum ?? 3))
      throw Error('Browser capacity reached. Stop an unused session or retry later.')
    const chrome = findChrome()
    if (!chrome) throw Error('Install Chrome or Chromium in a supported system location.')
    const folder = profileDirectory(this.root, orgId, employeeId)
    const page = new ChromePage(chrome, folder, headed, !!this.options.fixtureOrigin)
    const now = Date.now()
    const entry: BrowserEntry = {
      page,
      orgId,
      employeeId,
      headed,
      started: now,
      used: now,
      observed: 0,
      fullView: 0,
      pendingControl: 0,
      ownerSeen: 0,
      paused: false,
      ready: false,
      waiting: 0,
      queue: Promise.resolve(),
    }
    this.sessions.set(key, entry)
    this.interval ??= setInterval(() => this.sweep(), 1000).unref()
    entry.queue = page
      .initialize()
      .then(() => {
        entry.ready = true
      })
      .catch(() => this.terminate(entry))
    return entry
  }

  private state(entry: BrowserEntry, viewer: string, version?: number): BrowserState {
    const { page, paused, ready, started, headed } = entry
    const state =
      !page.connected || entry.closing
        ? 'Disconnected'
        : !ready
          ? 'Starting'
          : entry.viewer
            ? 'Owner controlling'
            : paused
              ? 'Paused'
              : entry.reading
                ? 'Reading'
                : 'Ready'
    const result: BrowserState = {
      state,
      mine: entry.viewer === viewer,
      started,
      headed,
      origin: page.origin,
      notice: page.notice,
    }
    if (version !== undefined && page.frame && page.version !== version) {
      result.frame = page.frame
      result.version = page.version
    }
    return result
  }

  // Serialize every mutating operation, including granting and surrendering control.
  // The read lease is reserved synchronously and checked again before rendering.
  private run<T>(entry: BrowserEntry, operation: () => Promise<T>): Promise<T> {
    if (entry.waiting >= 32) return Promise.reject(new Error('The browser is busy. Wait for input to finish.'))
    entry.waiting++
    const next = entry.queue
      .then(() => {
        if (entry.closing || !entry.ready || !entry.page.connected)
          throw Error('Browser disconnected. Check Chrome and restart the session.')
        return operation()
      })
      .finally(() => {
        entry.waiting--
      })
    entry.queue = next.then(
      () => {},
      () => {},
    )
    return next
  }

  private terminate(entry: BrowserEntry): Promise<void> {
    if (!entry.closing) {
      entry.reading?.abort()
      entry.viewer = undefined
      entry.closing = entry.page.close().finally(() => {
        this.sessions.delete(browserIdentity(entry.orgId, entry.employeeId))
        if (!this.sessions.size) {
          clearInterval(this.interval)
          this.interval = undefined
        }
      })
    }
    return entry.closing
  }

  private sweep() {
    const now = Date.now()
    for (const entry of this.sessions.values()) {
      if (entry.closing) continue
      if (
        !entry.page.connected ||
        (entry.ready &&
          !entry.waiting &&
          !entry.reading &&
          !entry.viewer &&
          now - entry.used > (this.options.idleMs ?? 300_000))
      ) {
        void this.terminate(entry)
      } else if (entry.viewer && now - entry.ownerSeen > (this.options.leaseMs ?? 30_000)) {
        // Unexpected owner loss must never give the worker permission to act.
        entry.paused = true
        entry.viewer = undefined
        entry.page.notice = 'Control expired. Review the browser and resume when ready.'
        void this.run(entry, () => entry.page.offline(true)).catch(() => this.terminate(entry))
      } else if (entry.observed && now - entry.observed > 3000) {
        entry.observed = 0
        void this.run(entry, () => entry.page.stream(false)).catch(() => {})
      }
    }
  }

  async request(input: unknown): Promise<BrowserState> {
    const parsed = browserCommand.safeParse(input)
    if (!parsed.success) throw Error('Invalid browser command.')
    const cmd = parsed.data
    const { orgId, employeeId, action, viewer } = cmd
    const entry =
      action === 'start'
        ? this.create(orgId, employeeId, cmd.headed)
        : this.sessions.get(browserIdentity(orgId, employeeId))
    if (!entry) {
      if (action === 'status' || action === 'frame' || action === 'stop') return { state: 'Offline', mine: false }
      throw Error('Start the browser first.')
    }
    if (action === 'stop') {
      await this.terminate(entry)
      return { state: 'Offline', mine: false }
    }
    if (action === 'status') return this.state(entry, viewer)
    if (action === 'frame') {
      if (!entry.ready || entry.closing) return this.state(entry, viewer)
      entry.observed = entry.used = Date.now()
      if (!cmd.thumbnail) entry.fullView = entry.used
      if (entry.viewer === viewer) entry.ownerSeen = entry.used
      const thumbnail = entry.used - entry.fullView > 3000
      if (entry.page.needsStream(thumbnail)) await this.run(entry, () => entry.page.stream(true, thumbnail))
      return this.state(entry, viewer, cmd.version ?? 0)
    }
    const suspending = action === 'take' || action === 'pause'
    if (suspending) {
      entry.pendingControl++
      entry.reading?.abort()
    }
    return this.run(entry, async () => {
      const page = entry.page
      const requireOwner = () => {
        if (entry.viewer !== viewer) throw Error('Take control in this window before sending input.')
        entry.ownerSeen = Date.now()
      }
      if (action === 'take') {
        if (entry.viewer && entry.viewer !== viewer) throw Error('Return control in the other window first.')
        if (entry.reading) throw Error('Waiting for employee actions to stop. Try again.')
        await page.offline(false)
        entry.viewer = viewer
        entry.ownerSeen = Date.now()
      } else if (action === 'release' || action === 'abandon') {
        requireOwner()
        await page.offline(true)
        entry.viewer = undefined
        if (action === 'abandon') entry.paused = true
      } else if (action === 'pause' || action === 'resume') {
        if (entry.viewer) throw Error('Return control before resuming or pausing automation.')
        entry.paused = action === 'pause'
        if (!entry.paused) page.notice = ''
      } else if (action === 'navigate') {
        requireOwner()
        await page.navigate(browserUrl(cmd.url, this.options.fixtureOrigin).href)
      } else if (action === 'input') {
        requireOwner()
        await page.input(cmd.event)
      }
      entry.used = Date.now()
      return this.state(entry, viewer)
    }).finally(() => {
      if (suspending) entry.pendingControl--
    })
  }

  /** One anonymous public document per explicit owner grant. No input, cookies or raw CDP. */
  async read(
    orgId: string,
    employeeId: string,
    approvedUrl: string,
    signal: AbortSignal,
    question?: string,
  ): Promise<string> {
    signal.throwIfAborted()
    const url = browserUrl(approvedUrl, this.options.fixtureOrigin, true)
    const entry = this.create(orgId, employeeId)
    if (entry.viewer || entry.paused || entry.reading || entry.headed || entry.pendingControl)
      throw Error('Browser control is unavailable for employee reads.')
    if (entry.previousRead === url.href && Date.now() - (entry.previousTime ?? 0) < 10_000)
      throw Error('Repeated navigation suppressed. Review the previous result.')
    const controller = new AbortController()
    const stop = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(15_000)])
    entry.reading = controller
    try {
      return await this.run(entry, async () => {
        if (entry.viewer || entry.paused || stop.aborted) throw Error('Browser read interrupted.')
        entry.previousRead = url.href
        entry.previousTime = entry.used = Date.now()
        const text = await fetchDocument(url, stop, this.options.fixtureOrigin, question)
        if (entry.viewer || entry.paused || stop.aborted) throw Error('Browser read interrupted.')
        await entry.page.reader('Reader view · ' + url.hostname, text)
        if (stop.aborted) throw Error('Browser read interrupted.')
        return text
      })
    } finally {
      entry.reading = undefined
    }
  }

  async close(orgId?: string, employeeId?: string) {
    await Promise.all(
      [...this.sessions.values()]
        .filter((entry) => (!orgId || orgId === entry.orgId) && (!employeeId || employeeId === entry.employeeId))
        .map((entry) => this.terminate(entry)),
    )
  }
}
