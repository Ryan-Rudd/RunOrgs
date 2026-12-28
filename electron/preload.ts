import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { applyPatches, enablePatches, type Patch } from 'immer'
import type { Desktop } from './bridge'
import type { Workspace } from '../src/model'

enablePatches()

function listen<T extends unknown[]>(channel: string, callback: (...args: T) => void) {
  const listener = (_event: IpcRendererEvent, ...args: T) => callback(...args)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

// Keep an authoritative mirror only inside the isolated context. Mirroring
// patches avoids transferring the full history with each edit to the main process.
let current: Workspace | null = null
const callbacks = new Set<Parameters<Desktop['subscribe']>[0]>()
listen('workspace', (value: Workspace) => {
  current = value
  for (const callback of callbacks) callback(value)
})
listen('edits', (patches: Patch[], own: boolean) => {
  if (!current) return
  const next = applyPatches(current, patches)
  current = next
  if (!own) for (const callback of callbacks) callback(next, patches)
})

const desktop: Desktop = {
  readIntegration: (request) => ipcRenderer.invoke('integration-read', request),
  privateLogin: (...args) => ipcRenderer.invoke('private-login', ...args),
  computerVault: (request) => ipcRenderer.invoke('computer-vault', request),
  runtime: (method, payload) => ipcRenderer.invoke('runtime', method, payload ?? {}),
  platform: process.platform,
  async load() {
    return (current = await ipcRenderer.invoke('load'))
  },
  async save(value) {
    await ipcRenderer.invoke('save', value)
    current = value
  },
  patch: (patches, orgIds) => ipcRenderer.invoke('patch', patches, orgIds ?? current?.orgs.map((o) => o.id)),
  subscribe(callback) {
    callbacks.add(callback)
    return () => {
      callbacks.delete(callback)
    }
  },
  detach: (org, computer) => ipcRenderer.send('detach', org, computer),
  openOrg: (org) => ipcRenderer.send('organization', org),
  command: (callback) => listen('command', callback),
  test: (name, endpoint, key, ref, organization, project) =>
    ipcRenderer.invoke('discover', { name, endpoint, key, ref, organization, project }),
  secret: (ref, value) => ipcRenderer.invoke('secret', ref, value),
  reveal: (ref) => ipcRenderer.invoke('reveal', ref),
  hasSecret: (ref) => ipcRenderer.invoke('has-secret', ref),
  info: () => ipcRenderer.invoke('info'),
  authenticate: () => ipcRenderer.invoke('authenticate'),
  maximize: () => ipcRenderer.send('maximize'),
  notify: (title, body) => ipcRenderer.send('notify', title, body),
  launchAtLogin: (enabled) => ipcRenderer.invoke('launch', enabled),
  clearCache: () => ipcRenderer.invoke('clear-cache'),
  clearSecrets: () => ipcRenderer.invoke('clear-secrets'),
}
contextBridge.exposeInMainWorld('desktop', desktop)
