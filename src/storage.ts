import type { Workspace } from './model'
import { validate } from '../electron/validate'
import { applyPatches, type Patch } from 'immer'

export interface OrganizationRepository {
  load(): Promise<Workspace | null>
  save(w: Workspace): Promise<void>
  patch?(patches: Patch[], orgIds?: string[]): Promise<void>
  subscribe(fn: (w: Workspace, patches?: Patch[]) => void): () => void
}

class BrowserRepository implements OrganizationRepository {
  private db?: Promise<IDBDatabase>
  private channel = new BroadcastChannel('runorgs-preview')
  private async connect() {
    const db = await (this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('RunOrgs', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('profiles')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }))
    return db
  }
  private async access(mode: IDBTransactionMode, data?: Workspace) {
    const db = await this.connect()
    return new Promise<Workspace | null>((resolve, reject) => {
      const tx = db.transaction('profiles', mode)
      const store = tx.objectStore('profiles')
      const req = data ? store.put(data, 'workspace') : store.get('workspace')
      tx.oncomplete = () => resolve(data ? null : (req.result ?? null))
      tx.onabort = () => reject(tx.error)
    })
  }
  async load() {
    const data = await this.access('readonly')
    return data ? validate(data) : null
  }
  async save(data: Workspace) {
    await this.access('readwrite', data)
    this.channel.postMessage(data)
  }
  async patch(patches: Patch[], orgIds?: string[]) {
    const db = await this.connect()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite')
      const profiles = tx.objectStore('profiles')
      const request = profiles.get('workspace')
      request.onsuccess = () => {
        try {
          const current: Workspace = request.result
          if (orgIds && (current.orgs.length !== orgIds.length || current.orgs.some((o, i) => o.id !== orgIds[i])))
            throw Error('Organization order changed. Reopen this workspace.')
          profiles.put(applyPatches(current, patches), 'workspace')
        } catch (e) {
          tx.abort()
          reject(e)
        }
      }
      tx.oncomplete = () => {
        this.channel.postMessage({ patches })
        resolve()
      }
      tx.onabort = () => reject(tx.error)
    })
  }
  subscribe(fn: (w: Workspace, patches?: Patch[]) => void) {
    this.channel.onmessage = async (e) => {
      if (e.data.patches) {
        const w = await this.load()
        if (w) fn(w, e.data.patches)
      } else fn(validate(e.data))
    }
    return () => {
      this.channel.close()
    }
  }
}
export const repo: OrganizationRepository = window.desktop || new BrowserRepository()
