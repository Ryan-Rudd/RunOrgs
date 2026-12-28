import { app, BrowserWindow, Menu, type MenuItemConstructorOptions as Item } from 'electron'

export function installMenu(show: () => BrowserWindow) {
  const mac = process.platform === 'darwin'
  const command = (label: string, key: string, accelerator?: string): Item => ({
    label,
    accelerator: accelerator && 'CmdOrCtrl+' + accelerator,
    click: () => {
      const window = BrowserWindow.getFocusedWindow() ?? show()
      const send = () => window.webContents.send('command', key)
      if (window.webContents.isLoadingMainFrame()) window.webContents.once('did-finish-load', send)
      else send()
    },
  })
  const divider: Item = { type: 'separator' }
  const about = command('About RunOrgs', 'about')
  const settings = command('Settings…', ',', ',')
  const items: Item[] = []
  if (mac) {
    items.push({
      label: app.name,
      submenu: [
        about,
        divider,
        settings,
        divider,
        { role: 'services' },
        divider,
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        divider,
        { role: 'quit' },
      ],
    })
  }
  items.push({
    label: 'File',
    submenu: [
      command('New Conversation…', 'n', 'N'),
      command('Create Organization…', 'shift+n', 'Shift+N'),
      command('Open Organization…', 't', 'T'),
      divider,
      command('Close Tab', 'w', 'W'),
      { role: 'close', accelerator: 'CmdOrCtrl+Shift+W' },
      divider,
      command('Lock Workspace', 'lock'),
      ...(!mac ? [divider, settings, { role: 'quit' } as Item] : []),
    ],
  })
  items.push({
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      divider,
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'pasteAndMatchStyle' },
      { role: 'selectAll' },
      divider,
      command('Find in Conversation…', 'f', 'F'),
    ],
  })
  items.push({
    label: 'View',
    submenu: [
      command('Search RunOrgs…', 'k', 'K'),
      command('Focus Composer', 'l', 'L'),
      divider,
      command('Toggle Sidebar', 'b', 'B'),
      command('Toggle Computer', 'shift+c', 'Shift+C'),
      divider,
      { role: 'resetZoom' },
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      divider,
      { role: 'togglefullscreen' },
      ...(!app.isPackaged ? [divider, { role: 'reload' } as Item, { role: 'toggleDevTools' } as Item] : []),
    ],
  })
  items.push({
    label: 'Window',
    submenu: [
      { role: 'minimize' },
      { role: 'zoom' },
      divider,
      command('Previous Organization', 'shift+[', 'Shift+['),
      command('Next Organization', 'shift+]', 'Shift+]'),
      {
        label: 'Switch to Tab',
        submenu: Array.from({ length: 9 }, (_, i) => command('Tab ' + (i + 1), String(i + 1), String(i + 1))),
      },
      ...(mac ? [divider, { role: 'front' } as Item, { role: 'window' } as Item] : []),
    ],
  })
  items.push({
    label: 'Help',
    role: 'help',
    submenu: [command('RunOrgs Help', 'help'), ...(!mac ? [divider, about] : [])],
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate(items))
}
