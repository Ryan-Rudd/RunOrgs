/**
 * Private, single-target Chrome transport. This module is bundled only in runorgsd.
 * The renderer and workers never receive a protocol endpoint or a CDP passthrough.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, accessSync, chmodSync, lstatSync, mkdirSync, realpathSync, statSync } from 'node:fs'
import { join, isAbsolute } from 'node:path'
import type { Writable } from 'node:stream'
import { setTimeout as wait } from 'node:timers/promises'

export function findChrome() {
  const candidates =
    process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : process.platform === 'win32'
        ? [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          ]
        : [
            '/usr/bin/google-chrome-stable',
            '/usr/bin/google-chrome',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
          ]
  for (const candidate of candidates) {
    try {
      const file = realpathSync(candidate)
      accessSync(file, constants.X_OK)
      const info = statSync(file)
      if (info.isFile() && (process.platform === 'win32' || !(info.mode & 0o002))) return file
    } catch {
      /* candidate not installed */
    }
  }
  return undefined
}

export const browserIdentity = (orgId: string, employeeId: string) =>
  createHash('sha256')
    .update(JSON.stringify([orgId, employeeId]))
    .digest('hex')

export function profileDirectory(root: string, orgId: string, employeeId: string) {
  if (!isAbsolute(root)) throw new Error('An absolute service data root is required.')
  const store = join(root, 'browser-profiles')
  const profile = join(store, browserIdentity(orgId, employeeId))
  mkdirSync(root, { recursive: true, mode: 0o700 })
  for (const path of [store, profile]) {
    try {
      mkdirSync(path, { mode: 0o700 })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
    const meta = lstatSync(path)
    if (!meta.isDirectory() || meta.isSymbolicLink() || (process.getuid && meta.uid !== process.getuid()))
      throw new Error('Browser profile storage is unsafe. Check directory ownership and links.')
    if (process.platform !== 'win32') chmodSync(path, 0o700)
  }
  return profile
}

type Pending = {
  resolve(value: Record<string, unknown>): void
  reject(reason: Error): void
  timer: NodeJS.Timeout
}

const disconnected = () => new Error('Chrome disconnected. Restart the session to reconnect.')
const launchError = () =>
  new Error('Chrome could not start. Check installation, sandbox support and profile availability.')

export class ChromePage {
  private child: ChildProcess
  private channel: Writable
  private awaiting = new Map<number, Pending>()
  private buffer = ''
  private seq = 0
  private session = ''
  private target = ''
  private casting = false
  private thumbnail = false
  private acknowledgements = new Set<NodeJS.Timeout>()
  private closed = false
  private readonly exited: Promise<void>
  notice = ''
  origin = ''
  frame = ''
  version = Date.now()
  get connected() {
    return !this.closed
  }
  get pid() {
    return this.child.pid
  }

  constructor(executable: string, profile: string, headed: boolean, offlineFixture = false) {
    const env: NodeJS.ProcessEnv = {}
    for (const name of [
      'HOME',
      'LANG',
      'LC_ALL',
      'TMPDIR',
      'TEMP',
      'TMP',
      'DISPLAY',
      'WAYLAND_DISPLAY',
      'XDG_RUNTIME_DIR',
      'XAUTHORITY',
      'SYSTEMROOT',
      'WINDIR',
      'USERPROFILE',
      'LOCALAPPDATA',
      'APPDATA',
    ]) {
      if (process.env[name]) env[name] = process.env[name]
    }
    env.PATH = process.platform === 'win32' ? 'C:\\Windows\\System32' : '/usr/bin:/bin'
    this.child = spawn(
      executable,
      [
        '--remote-debugging-pipe',
        '--user-data-dir=' + profile,
        '--no-default-browser-check',
        '--no-first-run',
        '--disable-sync',
        '--disable-default-apps',
        '--disable-extensions',
        '--disable-component-update',
        '--disable-background-networking',
        '--disable-breakpad',
        '--disable-crash-reporter',
        '--disable-session-crashed-bubble',
        '--disable-features=OptimizationHints,MediaRouter,AutofillServerCommunication',
        '--window-size=1152,850',
        '--force-device-scale-factor=1',
        ...(headed ? [] : ['--headless=new']),
        // Only the local fixture harness opts into this. Never use test key storage for real profiles.
        ...(offlineFixture
          ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--use-mock-keychain']
          : []),
        'about:blank',
      ],
      {
        stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
        env,
        cwd: profile,
        windowsHide: !headed,
        shell: false,
      },
    )
    this.exited = new Promise((resolve) => {
      this.child.once('error', () => {
        this.disconnect(launchError())
        resolve()
      })
      this.child.once('exit', () => {
        this.disconnect(disconnected())
        resolve()
      })
    })
    this.channel = this.child.stdio[3] as Writable
    const output = this.child.stdio[4] as NodeJS.ReadableStream
    this.channel.on('error', () => this.disconnect(disconnected()))
    output.on('error', () => this.disconnect(disconnected()))
    output.on('end', () => this.disconnect(disconnected()))
    output.setEncoding('utf8')
    output.on('data', (data: string) => this.ingest(data))
  }

  private disconnect(reason: Error) {
    if (this.closed) return
    this.closed = true
    this.frame = this.buffer = ''
    this.stopAcknowledgements()
    for (const pending of this.awaiting.values()) {
      clearTimeout(pending.timer)
      pending.reject(reason)
    }
    this.awaiting.clear()
    if (this.child.exitCode === null && !this.child.killed) this.child.kill()
  }

  private ingest(chunk: string) {
    if (this.closed) return
    this.buffer += chunk
    if (this.buffer.length > 10_000_000) return this.disconnect(disconnected())
    for (let end = this.buffer.indexOf('\0'); end >= 0; end = this.buffer.indexOf('\0')) {
      const line = this.buffer.slice(0, end)
      this.buffer = this.buffer.slice(end + 1)
      try {
        const response = JSON.parse(line)
        const pending = this.awaiting.get(response.id)
        if (pending) {
          clearTimeout(pending.timer)
          this.awaiting.delete(response.id)
          if (response.error)
            pending.reject(new Error('Chrome rejected the requested operation. Reload or restart the session.'))
          else pending.resolve(response.result ?? {})
        } else if (response.method) this.event(response.method, response.params ?? {}, response.sessionId)
      } catch {
        return this.disconnect(disconnected())
      }
    }
  }

  private event(method: string, p: Record<string, unknown>, session?: string) {
    if (method === 'Target.detachedFromTarget' && p.sessionId === this.session) {
      this.disconnect(disconnected())
      return
    }
    if (method === 'Target.targetCreated') {
      const target = p.targetInfo as { type: string; targetId: string }
      if (target.type === 'page' && target.targetId !== this.target) {
        this.notice = 'A new tab was blocked. Open the destination directly.'
        void this.rpc('Target.closeTarget', { targetId: target.targetId }, false).catch(() => {})
      }
    }
    if (session !== this.session) return
    if (method === 'Page.frameNavigated') {
      const frame = p.frame as { parentId?: string; url: string }
      if (!frame.parentId) {
        try {
          this.origin = new URL(frame.url).origin
        } catch {
          this.origin = ''
        }
        if (this.origin === 'null') this.origin = ''
      }
    } else if (method === 'Page.javascriptDialogOpening') {
      this.notice = 'A page dialog was dismissed. Review the page before continuing.'
      void this.rpc('Page.handleJavaScriptDialog', { accept: false }).catch(() => {})
    } else if (method === 'Page.fileChooserOpened') this.notice = 'File access is disabled in managed browsers.'
    else if (method === 'Page.screencastFrame') {
      // Acknowledge with backpressure so invisible windows cannot queue unlimited frames.
      if (this.casting && typeof p.data === 'string') this.cache(p.data)
      const id = p.sessionId
      const timer = setTimeout(
        () => {
          this.acknowledgements.delete(timer)
          void this.rpc('Page.screencastFrameAck', { sessionId: id }).catch(() => {})
        },
        this.thumbnail ? 700 : 70,
      )
      this.acknowledgements.add(timer)
    }
  }

  private stopAcknowledgements() {
    for (const timer of this.acknowledgements) clearTimeout(timer)
    this.acknowledgements.clear()
  }

  private cache(data: string) {
    if (data.length > 1_600_000) return
    this.frame = data
    this.version++
  }

  private rpc(
    method: string,
    params: Record<string, unknown> = {},
    scoped = true,
  ): Promise<Record<string, unknown>> {
    if (this.closed) return Promise.reject(disconnected())
    if (this.awaiting.size >= 48) return Promise.reject(new Error('Too many browser requests.'))
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.awaiting.delete(id)
        reject(new Error('Chrome did not respond. Retry or restart the session.'))
      }, 10_000)
      this.awaiting.set(id, { resolve, reject, timer })
      const payload = JSON.stringify({ id, method, params, sessionId: scoped ? this.session : undefined })
      this.channel.write(payload + '\0')
    })
  }

  async initialize() {
    const { targetId } = await this.rpc('Target.createTarget', { url: 'about:blank' }, false)
    if (typeof targetId !== 'string') throw launchError()
    this.target = targetId
    const { sessionId } = await this.rpc('Target.attachToTarget', { targetId, flatten: true }, false)
    if (typeof sessionId !== 'string') throw launchError()
    this.session = sessionId
    await this.rpc('Page.enable')
    await this.rpc('Browser.setDownloadBehavior', { behavior: 'deny' }, false)
    await this.rpc('Page.setInterceptFileChooserDialog', { enabled: true })
    await this.rpc('Network.enable', { maxTotalBufferSize: 0 })
    await this.rpc('Network.setBypassServiceWorker', { bypass: true })
    await this.offline(true)
    await this.rpc('Emulation.setDeviceMetricsOverride', {
      width: width,
      height: height,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await this.rpc('Page.bringToFront')
    await this.rpc('Target.setDiscoverTargets', { discover: true }, false)
    this.notice = ''
    await this.reader(
      'Managed Chromium',
      'Take control to open an HTTPS site. This browser has its own employee profile.',
    )
  }

  async offline(offline: boolean) {
    if (offline) await this.rpc('Page.stopLoading')
    await this.rpc('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
  }

  async navigate(url: string) {
    this.notice = ''
    const response = await this.rpc('Page.navigate', { url })
    if (response.errorText) throw new Error('Navigation failed. Check the site address or your connection.')
  }

  async reader(title: string, text: string) {
    // Inert, escaped content in a fresh about:blank document. No website code,
    // browser credentials, page controls or network requests in this view.
    this.frame = ''
    await this.navigate('about:blank')
    const { frameTree } = await this.rpc('Page.getFrameTree')
    const frameId = (frameTree as { frame: { id: string } }).frame.id
    const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const html =
      "<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none'\">" +
      '<style>body{font:24px/1.65 system-ui;background:#fafafa;color:#232429;margin:8vh 10vw}small{color:#676977}h1{font-size:34px;line-height:1.25}p{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body>' +
      '<small>RunOrgs · Private workspace</small><h1>' +
      escape(title) +
      '</h1><p>' +
      escape(text) +
      '</p></body></html>'
    await this.rpc('Page.setDocumentContent', { frameId, html })
    this.origin = ''
    this.notice = ''
  }

  needsStream(thumbnail: boolean) {
    return !this.casting || this.thumbnail !== thumbnail
  }

  async stream(on: boolean, thumbnail = false) {
    if (on && this.casting && this.thumbnail !== thumbnail) await this.stream(false)
    if (this.casting === on) return
    this.casting = on
    if (!on) {
      this.frame = ''
      return void (await this.rpc('Page.stopScreencast'))
    }
    this.thumbnail = thumbnail
    const quality = thumbnail ? 45 : 75
    try {
      await this.rpc('Page.startScreencast', {
        format: 'jpeg',
        quality,
        maxWidth: thumbnail ? width / 2 : width,
        maxHeight: thumbnail ? height / 2 : height,
        everyNthFrame: 1,
      })
      if (!this.frame) {
        const version = this.version
        const { data } = await this.rpc('Page.captureScreenshot', {
          format: 'jpeg',
          quality,
          fromSurface: true,
        })
        if (typeof data === 'string' && this.version === version && this.casting) this.cache(data)
      }
    } catch (error) {
      this.casting = false
      throw error
    }
  }

  async input(event: ChromeInput) {
    if (event.kind === 'text') return void (await this.rpc('Input.insertText', { text: event.text }))
    if (event.kind === 'key') {
      const key = event.key
      const windowsVirtualKeyCode = virtualKeys[key]
      if (!windowsVirtualKeyCode) throw new Error('Unsupported key.')
      const details = { key, code: key, windowsVirtualKeyCode, modifiers: event.shift ? 8 : 0 }
      await this.rpc('Input.dispatchKeyEvent', {
        ...details,
        type: 'keyDown',
        text: key === 'Enter' ? '\r' : undefined,
      })
      await this.rpc('Input.dispatchKeyEvent', { ...details, type: 'keyUp' })
      return
    }
    const point = { x: event.x, y: event.y }
    if (event.kind === 'scroll')
      return void (await this.rpc('Input.dispatchMouseEvent', {
        ...point,
        type: 'mouseWheel',
        deltaX: 0,
        deltaY: event.delta,
      }))
    if (event.kind === 'move')
      return void (await this.rpc('Input.dispatchMouseEvent', { ...point, type: 'mouseMoved' }))
    const click = { ...point, button: 'left', clickCount: 1 }
    await this.rpc('Input.dispatchMouseEvent', { ...click, type: 'mousePressed' })
    await this.rpc('Input.dispatchMouseEvent', { ...click, type: 'mouseReleased' })
  }

  async close() {
    this.stopAcknowledgements()
    if (!this.closed) void this.rpc('Browser.close', {}, false).catch(() => {})
    await Promise.race([this.exited, wait(1800, undefined, { ref: false })])
    if (this.child.exitCode === null && this.child.signalCode === null) {
      this.child.kill('SIGKILL')
      await Promise.race([this.exited, wait(1200, undefined, { ref: false })])
    }
    this.disconnect(disconnected())
  }
}

export const width = 1024,
  height = 768
const virtualKeys = {
  Enter: 13,
  Tab: 9,
  Escape: 27,
  Backspace: 8,
  Delete: 46,
  ArrowUp: 38,
  ArrowDown: 40,
  ArrowRight: 39,
  ArrowLeft: 37,
  Home: 36,
  End: 35,
  PageUp: 33,
  PageDown: 34,
}
export type ChromeInput =
  | { kind: 'click' | 'move'; x: number; y: number }
  | { kind: 'scroll'; x: number; y: number; delta: number }
  | { kind: 'key'; key: keyof typeof virtualKeys; shift?: boolean }
  | { kind: 'text'; text: string }
