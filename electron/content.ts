import { app, dialog, net, protocol, session, shell, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

export const entry =
  !app.isPackaged && process.env.VITE_DEV_SERVER_URL === 'http://127.0.0.1:5186'
    ? 'http://127.0.0.1:5186/'
    : 'app://runorgs/index.html'

export function trusted(url: string) {
  return url.split('#', 1)[0] === entry
}

export function installContent() {
  protocol.handle('app', (request) => {
    const url = new URL(request.url)
    const parts = url.pathname.slice(1).split('/')
    if (
      request.method !== 'GET' ||
      url.host !== 'runorgs' ||
      parts.some((part) => !/^[\w.-]+$/.test(part) || part === '..' || part === '.')
    ) {
      return new Response(null, { status: 403 })
    }
    return net.fetch(pathToFileURL(join(app.getAppPath(), 'dist', ...parts)).href)
  })
  const ses = session.defaultSession
  ses.setPermissionCheckHandler((contents, permission, _origin, details) => {
    if (!details.isMainFrame || !contents || !trusted(contents.getURL())) return false
    if (permission === 'media') return details.mediaType === 'audio'
    return permission === 'clipboard-sanitized-write' || permission === 'fullscreen'
  })
  ses.setPermissionRequestHandler((contents, permission, grant, details) => {
    if (!details.isMainFrame || !trusted(contents.getURL())) return grant(false)
    if (permission === 'media') {
      return grant(
        'mediaTypes' in details && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio',
      )
    }
    grant(permission === 'clipboard-sanitized-write' || permission === 'fullscreen')
  })
  // Ask where all user-initiated file exports should be saved.
  ses.on('will-download', (event, item, contents) => {
    if (!trusted(contents.getURL()) || !/^(blob:|data:)/.test(item.getURL())) {
      event.preventDefault()
      return
    }
    item.setSaveDialogOptions({
      title: 'Save a copy',
      defaultPath: item.getFilename().replace(/[\\/]/g, '_'),
    })
  })
}

export function restrictNavigation(win: BrowserWindow) {
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-redirect', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (trusted(win.webContents.getURL()) && /^https?:\/\//i.test(url) && url.length < 2048) {
      const destination = new URL(url)
      if (!destination.username && !destination.password) {
        void dialog
          .showMessageBox(win, {
            message: 'Open link in your browser?',
            detail: destination.href,
            buttons: ['Cancel', 'Open link'],
            cancelId: 0,
            defaultId: 0,
            type: 'question',
          })
          .then(({ response }) => (response === 1 ? shell.openExternal(destination.href) : undefined))
          .catch(() => {})
      }
    }
    return { action: 'deny' }
  })
}
