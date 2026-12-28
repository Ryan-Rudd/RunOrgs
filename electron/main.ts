import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  safeStorage,
  screen,
  session,
  systemPreferences,
  Tray,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron'
import { RuntimeHost } from './runtime/host'
import { readIntegration } from './runtime/integration'
import { DesktopVault } from './runtime/desktopVault'
import { usesHermes } from '../src/operations/execution'
import { isAbsolute, join } from 'node:path'
import { mkdirSync, statSync } from 'node:fs'
import { z } from 'zod'
import { entry, installContent, restrictNavigation, trusted } from './content'
import { Credentials } from './credentials'
import { discoverModels } from './discovery'
import { installMenu } from './menu'
import { WorkspaceRepository } from './repository'
import type { DesktopInfo } from './bridge'

const mac = process.platform === 'darwin',
  windows = process.platform === 'win32'
app.setName('RunOrgs')
if (!app.isPackaged && process.env.RUNORGS_DATA && isAbsolute(process.env.RUNORGS_DATA)) {
  mkdirSync(process.env.RUNORGS_DATA, { recursive: true, mode: 0o700 })
  app.setPath('userData', process.env.RUNORGS_DATA)
}
const path = join(app.getPath('userData'), 'workspace.sqlite')
const credentials = new Credentials(join(app.getPath('userData'), 'credentials'), safeStorage)
const icon = join(app.getAppPath(), app.isPackaged ? 'dist' : 'build', 'icon.png')
let db: WorkspaceRepository | undefined
const runtime = new RuntimeHost(() => repository().load())
const computerVault = new DesktopVault(
  credentials,
  () => repository().load(),
  (orgId, employeeId, password, lease, login, guard) =>
    runtime.privateInput(orgId, employeeId, password, lease, login, guard),
)
let primary: BrowserWindow | undefined
let tray: Tray | undefined
let quitting = false,
  allowQuit = false
const windowsByRoute = new Map<string, BrowserWindow>()
const bootTimers = new WeakMap<BrowserWindow, NodeJS.Timeout>()

function repository() {
  return (db ??= new WorkspaceRepository(path))
}

function bounds() {
  const schema = z.object({
    x: z.number().int(),
    y: z.number().int(),
    width: z.number().int(),
    height: z.number().int(),
    fullscreen: z.boolean(),
    maximized: z.boolean(),
  })
  let saved
  try {
    saved = schema.safeParse(repository().windowState()).data
  } catch {
    /* surface storage initialization errors through desktop.load */
  }
  const display = saved ? screen.getDisplayMatching(saved) : screen.getPrimaryDisplay()
  const area = display.workArea
  const width = Math.max(1024, Math.min(area.width, saved?.width ?? 1440))
  const height = Math.max(680, Math.min(area.height, saved?.height ?? 900))
  return {
    width,
    height,
    x: saved ? Math.max(area.x, Math.min(area.x + area.width - width, saved.x)) : undefined,
    y: saved ? Math.max(area.y, Math.min(area.y + area.height - height, saved.y)) : undefined,
    fullscreen: saved?.fullscreen ?? false,
    maximized: saved?.maximized ?? false,
  }
}

function remember(win: BrowserWindow) {
  if (win !== primary || win.isDestroyed()) return
  try {
    repository().remember({
      ...win.getNormalBounds(),
      fullscreen: win.isFullScreen(),
      maximized: win.isMaximized(),
    })
  } catch {
    /* keep Close operable if the storage device is unavailable */
  }
}

function reveal(win: BrowserWindow) {
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  return win
}

function show() {
  return primary ? reveal(primary) : create()
}

function theme() {
  let light = false
  try {
    const value = db?.load()?.prefs.theme
    light = value === 'Light' || (value === 'System' && !nativeTheme.shouldUseDarkColors)
  } catch {
    /* initial theme remains dark */
  }
  return { color: light ? '#ffffff' : '#101013', symbolColor: light ? '#161619' : '#f3f3f5', height: 46 }
}

function refreshTheme() {
  if (!windows) return
  for (const win of BrowserWindow.getAllWindows()) win.setTitleBarOverlay(theme())
}

function hide(win: BrowserWindow) {
  if (!mac && !tray) {
    const image = nativeImage.createFromPath(icon)
    if (image.isEmpty()) return win.minimize()
    tray = new Tray(image.resize({ width: 20, height: 20 }))
    tray.setToolTip('RunOrgs')
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open RunOrgs', click: show }, { role: 'quit' }]))
    tray.on('click', show)
  }
  win.hide()
}

function create(route = '', computer = false) {
  const current = windowsByRoute.get(route)
  if (current) return reveal(current)
  const saved = !route ? bounds() : undefined
  const win = new BrowserWindow({
    title: 'RunOrgs',
    icon,
    show: false,
    backgroundColor: '#101013',
    width: saved?.width ?? (computer ? 1000 : 1320),
    height: saved?.height ?? 850,
    minWidth: computer ? 530 : 1024,
    minHeight: computer ? 500 : 680,
    x: saved?.x,
    y: saved?.y,
    titleBarStyle: mac ? 'hiddenInset' : windows ? 'hidden' : 'default',
    trafficLightPosition: mac ? { x: 14, y: 16 } : undefined,
    titleBarOverlay: windows ? theme() : undefined,
    autoHideMenuBar: !mac,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
    },
  })
  if (!route) primary = win
  windowsByRoute.set(route, win)
  restrictNavigation(win)
  let closing = false
  let timer: NodeJS.Timeout | undefined
  const track = () => {
    clearTimeout(timer)
    timer = setTimeout(() => remember(win), 250)
  }
  if (!route)
    win.on('resize', track).on('move', track).on('enter-full-screen', track).on('leave-full-screen', track)

  win.on('close', (event) => {
    if (allowQuit || closing) return
    event.preventDefault()
    remember(win)
    if (quitting) return
    let behavior
    try {
      const prefs = db?.load()?.prefs
      behavior = prefs?.background ? 'Background' : (prefs?.closeBehavior ?? 'Quit')
    } catch {
      /* recovery */
    }
    if (!route && behavior === 'Quit') return app.quit()
    win.webContents.send('command', 'flush')
    if (!route && (behavior === 'Background' || windowsByRoute.size > 1)) return hide(win)
    closing = true
    setTimeout(() => {
      if (!win.isDestroyed()) win.close()
    }, 300)
  })
  win.once('closed', () => {
    clearTimeout(timer)
    clearTimeout(bootTimers.get(win))
    if (!route) primary = undefined
    windowsByRoute.delete(route)
    if (route && primary && !primary.isVisible() && !mac && !tray && windowsByRoute.size === 1) reveal(primary)
  })
  win.once('ready-to-show', () => {
    if (saved?.maximized) win.maximize()
    if (saved?.fullscreen) win.setFullScreen(true)
    win.show()
  })
  // If loading the renderer itself fails, it cannot draw the normal recovery view.
  let recovering = false
  const recover = async () => {
    clearTimeout(bootTimers.get(win))
    if (recovering || win.isDestroyed() || quitting) return
    recovering = true
    if (!win.isVisible()) win.show()
    const { response } = await dialog.showMessageBox(win, {
      type: 'error',
      message: 'RunOrgs could not open this window.',
      detail:
        'Your saved workspace remains on this computer. Check the application installation or restart the development server.',
      buttons: ['Retry', 'Close'],
      cancelId: 1,
    })
    if (win.isDestroyed()) return
    recovering = false
    if (response === 0) void load()
    else win.destroy()
  }
  const load = () => {
    // A missing script may leave a successfully loaded but inert HTML shell.
    // desktop.load cancels this timer before database initialization starts.
    bootTimers.set(
      win,
      setTimeout(() => void recover(), 20000),
    )
    return win.loadURL(entry + route).catch(recover)
  }
  win.webContents.on('render-process-gone', () => void recover())
  void load()
  return win
}

function source(event: IpcMainEvent | IpcMainInvokeEvent) {
  const frame = event.senderFrame
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win || !frame || frame !== event.sender.mainFrame || !trusted(frame.url))
    throw Error('Unauthorized request.')
  return win
}

const providerRequest = z.strictObject({
  name: z.enum(['OpenAI', 'Anthropic', 'OpenRouter', 'Google Gemini', 'Ollama', 'Custom']),
  endpoint: z.string().max(2048),
  key: z.string().max(65536).optional(),
  ref: z.string().max(160).optional(),
  organization: z.string().max(128).optional(),
  project: z.string().max(128).optional(),
})
const canUnlock = () => mac && systemPreferences.canPromptTouchID()
const login = () => (mac || windows) && app.isPackaged && app.getLoginItemSettings().openAtLogin

// Removing an organization must invalidate its windows before broadcasting
// numerical array edits. A discarded window cannot submit further writes.
function closeMissingRoutes() {
  const w = repository().load()
  for (const [route, win] of windowsByRoute) {
    if (!route) continue
    const params = new URLSearchParams(route.slice(1))
    const org = w?.orgs.find((o) => o.id === params.get('org'))
    const computer = params.get('computer')
    if (!org || (computer && !org.computers.some((c) => c.id === computer))) win.destroy()
  }
}

// The renderer only receives whether the dialog was displayed. Recheck the
// current record after consent, since an edit can arrive from another window.
async function revealCredential(win: BrowserWindow, ref: unknown) {
  if (typeof ref !== 'string' || !ref.startsWith('vault:') || !credentials.has(ref)) return false
  const [, orgId, itemId] = ref.split(':')
  function select() {
    const w = repository().load()
    if (!w || w.prefs.locked || win.isDestroyed()) return
    const org = w.orgs.find((o) => o.id === orgId)
    const item = org?.vault.find((v) => v.id === itemId && !v.trashed)
    if (org && item) return { item, org }
  }
  const selected = select()
  if (!selected) return false
  const title = [selected.org.name, selected.item.name].map((x) => x.slice(0, 90)).join(' · ')
  try {
    const consent = await dialog.showMessageBox(win, {
      type: 'question',
      message: 'Reveal this Vault item on screen?',
      detail: title + '\n\nAnyone looking at your screen will be able to see the contents.',
      buttons: ['Cancel', 'Reveal'],
      cancelId: 0,
      defaultId: 0,
    })
    if (consent.response !== 1) return false
    if (canUnlock()) await systemPreferences.promptTouchID('reveal the selected RunOrgs Vault item')
    const current = select()
    if (!current || current.item !== selected.item) return false
    await dialog.showMessageBox(win, {
      type: 'info',
      message: title,
      detail: credentials.forNativeDisplay(ref),
      buttons: ['Hide'],
      cancelId: 0,
    })
    return true
  } catch {
    return false
  }
}

function installBridge() {
  ipcMain.handle('integration-read', (event, data: unknown) => {
    const win = source(event)
    const current = () => {
      if (process.env.RUNORGS_REMOTE_HOST || win !== primary || win.isDestroyed() || source(event) !== win)
        throw Error('Use the primary window with a local service.')
      return repository().load()
    }
    return readIntegration(data, current, credentials, async (provider, company, scope) => {
      const label = (value: string) => value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 150)
      const request =
        provider === 'GitHub'
          ? 'Send the repository name to api.github.com and read public metadata without credentials.'
          : provider === 'Vercel'
            ? 'Use this Vault token at api.vercel.com to list up to ten project names in its default scope.'
            : 'Use this restricted test key at api.stripe.com to read test balances only.'
      const choice = await dialog.showMessageBox(win, {
        type: 'question',
        message: 'Allow one read from ' + provider + '?',
        detail: [label(company), label(scope), '', request, 'No ongoing access will be granted.'].join('\n'),
        buttons: ['Cancel', 'Allow once'],
        defaultId: 0,
        cancelId: 0,
      })
      return choice.response === 1
    })
  })
  ipcMain.handle('private-login', async (event, orgId, employeeId, password, lease, login) => {
    if (source(event) !== primary || !login || typeof login !== 'object') return false
    try {
      await runtime.privateInput(orgId, employeeId, password, lease, login)
      return true
    } catch {
      return false
    }
  })
  ipcMain.handle('computer-vault', (event, data: unknown) => {
    const win = source(event)
    if (win !== primary) throw Error('Use the main RunOrgs window.')
    return computerVault.request(data, async ({ company, employee, login, website, automatic }) => {
      if (process.env.RUNORGS_REMOTE_HOST || win.isDestroyed()) return false
      const label = (value: string) => value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 90)
      if (automatic) {
        const choice = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'Allow saved sign-in for ' + label(employee) + '?',
          detail: [
            label(company) + ' · ' + label(login),
            website,
            automatic.username,
            '',
            'For ' +
              automatic.hours +
              ' hours, approved private sign-in tasks can submit this account once per task on this exact site. You still handle verification and return control. Revoke in Vault.',
          ].join('\n'),
          buttons: ['Cancel', 'Allow saved sign-in'],
          cancelId: 0,
          defaultId: 0,
        })
        if (choice.response !== 1) return false
        if (canUnlock()) await systemPreferences.promptTouchID('allow saved sign-in for this employee')
        return !win.isDestroyed() && win === primary && source(event) === win
      }
      const choice = await dialog.showMessageBox(win, {
        type: 'warning',
        message: 'Type the saved password into the focused field?',
        detail: [
          'Only continue if you verified the destination and focused its password field. RunOrgs cannot check the field or website.',
          '',
          label(company) + ' · ' + label(employee),
          label(login),
          website ? 'Saved website · ' + label(website) : '',
        ].join('\n'),
        buttons: ['Cancel', 'Type password'],
        cancelId: 0,
        defaultId: 0,
      })
      if (choice.response !== 1) return false
      if (canUnlock()) await systemPreferences.promptTouchID('use this password on the selected computer')
      return !win.isDestroyed() && win === primary && source(event) === win
    })
  })
  ipcMain.handle('runtime', (event, method: unknown, payload: unknown) => {
    const win = source(event)
    return runtime.request(win, win === primary, method, payload)
  })
  ipcMain.handle('load', (event) => {
    clearTimeout(bootTimers.get(source(event)))
    return repository().load()
  })
  ipcMain.handle('save', (event, data: unknown) => {
    const origin = source(event)
    repository().save(data)
    runtime.changed()
    closeMissingRoutes()
    for (const win of windowsByRoute.values())
      if (win !== origin) win.webContents.send('workspace', repository().load())
    refreshTheme()
  })
  ipcMain.handle('patch', (event, data: unknown, orgIds: unknown) => {
    const origin = source(event)
    const patches = repository().patch(data, orgIds)
    runtime.changed()
    closeMissingRoutes()
    for (const win of windowsByRoute.values()) win.webContents.send('edits', patches, win === origin)
    if (patches.some((p) => p.path[0] === 'prefs')) refreshTheme()
  })
  ipcMain.handle('discover', (event, data: unknown) => {
    const win = source(event)
    const result = providerRequest.safeParse(data)
    if (!result.success) throw Error('Check the provider configuration.')
    const input = result.data
    if (!input.key && input.ref) input.key = credentials.forProvider(input.ref, input.name)
    return discoverModels(input, async (url) => {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message: `Read the model catalog at ${new URL(url).host}?`,
        detail: (input.key ? 'This sends the selected provider key to ' : 'This contacts ') + url,
        buttons: ['Cancel', 'Test connection'],
        defaultId: 0,
        cancelId: 0,
      })
      return response === 1
    })
  })
  ipcMain.handle('secret', (event, ref: string, value: string | null) => {
    const win = source(event)
    if (typeof ref === 'string' && ref.startsWith('vault:')) {
      const ws = repository().load()
      const org = ws?.orgs.find((o) => o.id === ref.split(':')[1])
      if (!org || ws?.prefs.locked) throw Error('Unlock the workspace first.')
      if (usesHermes(org)) {
        if (win !== primary || ws?.active !== org.id) throw Error('Open the company in the main window.')
        return credentials.save(ref, value, true)
      }
    }
    return credentials.save(ref, value)
  })
  ipcMain.handle('reveal', (event, ref: unknown) => revealCredential(source(event), ref))
  ipcMain.handle('has-secret', (event, ref: string) => {
    source(event)
    return credentials.has(ref)
  })
  ipcMain.handle('clear-secrets', (event) => {
    source(event)
    credentials.clear()
  })
  ipcMain.handle('info', (event): DesktopInfo => {
    source(event)
    let bytes = 0
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        bytes += statSync(path + suffix).size
      } catch {
        /* unused sidecar */
      }
    }
    return {
      version: app.getVersion(),
      path,
      bytes,
      secure: credentials.secure(),
      biometrics: canUnlock(),
      windows: windowsByRoute.size,
      login: login(),
      packaged: app.isPackaged,
    }
  })
  ipcMain.handle('authenticate', async (event) => {
    source(event)
    if (!canUnlock()) return false
    try {
      await systemPreferences.promptTouchID('unlock RunOrgs')
      return true
    } catch {
      return false
    }
  })
  ipcMain.handle('clear-cache', (event) => {
    source(event)
    return session.defaultSession.clearCache()
  })
  ipcMain.handle('launch', (event, enabled: unknown) => {
    source(event)
    if ((mac || windows) && app.isPackaged && typeof enabled === 'boolean')
      app.setLoginItemSettings({ openAtLogin: enabled })
    return login()
  })

  function on(name: string, action: (win: BrowserWindow, ...args: unknown[]) => void) {
    ipcMain.on(name, (event, ...args) => {
      try {
        action(source(event), ...args)
      } catch {
        /* discard invalid fire-and-forget requests */
      }
    })
  }
  on('notify', (win, title, body) => {
    if (Notification.isSupported() && typeof title === 'string' && typeof body === 'string') {
      const note = new Notification({ title: title.slice(0, 120), body: body.slice(0, 400) })
      note.on('click', () => (win.isDestroyed() ? show() : reveal(win)))
      note.show()
    }
  })
  on('maximize', (win) => (win.isMaximized() ? win.unmaximize() : win.maximize()))
  on('organization', (_win, id) => {
    if (
      typeof id === 'string' &&
      repository()
        .load()
        ?.orgs.some((o) => o.id === id)
    )
      create('#' + new URLSearchParams({ org: id }))
  })
  on('detach', (_win, id, computer) => {
    if (typeof id !== 'string' || typeof computer !== 'string') return
    const org = repository()
      .load()
      ?.orgs.find((o) => o.id === id)
    if (org?.computers.some((c) => c.id === computer))
      create('#' + new URLSearchParams({ computer, org: id }), true)
  })
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (app.isReady()) show()
  })
  app.on('activate', () => {
    if (app.isReady()) show()
  })
  app.on('window-all-closed', () => {
    if (!mac) app.quit()
  })
  app.on('before-quit', (event) => {
    if (allowQuit) return
    event.preventDefault()
    if (quitting) return
    quitting = true
    for (const win of windowsByRoute.values()) {
      remember(win)
      win.webContents.send('command', 'flush')
    }
    setTimeout(() => {
      void runtime.close().finally(() => {
        allowQuit = true
        app.quit()
      })
    }, 300)
  })
  app.on('will-quit', () => {
    tray?.destroy()
    db?.close()
  })
  void app
    .whenReady()
    .then(() => {
      if (mac && !app.isPackaged) app.dock?.setIcon(nativeImage.createFromPath(icon))
      installContent()
      installBridge()
      installMenu(show)
      nativeTheme.on('updated', refreshTheme)
      show()
    })
    .catch(() => {
      dialog.showErrorBox(
        'RunOrgs could not start',
        'Restart the application. If the error persists, check application permissions and installation files.',
      )
      app.quit()
    })
}
