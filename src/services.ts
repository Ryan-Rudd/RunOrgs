import type { Desktop } from '../electron/bridge'
import type { Approval, FileItem, Item, Message, Org, Task, Workspace } from './model'
import { log } from './model'
import { assign, send, tick } from './simulation'
import { readUpload, downloadFile } from './resources/files'
import { demoProvider } from './computer/provider'
import { validEndpoint } from './resources/catalog'

export type AIProvider = Pick<Desktop, 'test'>
export type NotificationProvider = Pick<Desktop, 'notify'>
export type CredentialProvider = Pick<Desktop, 'secret' | 'hasSecret' | 'reveal'>
export interface FileStorageProvider {
  readUpload(file: File): Promise<FileItem>
  downloadFile(file: FileItem): Promise<void>
}
export interface IntegrationProvider {
  readonly mode: 'demo' | 'connected'
  validateEndpoint(endpoint: string): boolean
  disconnect(item: Item, at: number): Item
}
export interface TaskExecutionProvider {
  readonly mode: 'demo' | 'connected'
  send(org: Org, thread: string, text: string, files?: string[], workspace?: Workspace): Message
  assign(
    org: Org,
    employee: string,
    title: string,
    instructions?: string,
    thread?: string,
    by?: string,
    review?: boolean,
  ): Task
  tick(workspace: Workspace, now?: number): void
}
export type AuditProvider = { record: typeof log }

// These local providers record a decision receipt. A future external dispatcher
// must reauthorize immutable requests in a trusted process before any delivery.
export type Receipt = { mode: 'demo'; actionId: string; outcome: string }
export interface EmailProvider {
  authorize(request: Approval, selected: number[]): Receipt
}
export interface PaymentProvider {
  authorize(request: Approval): Receipt
}
const email: EmailProvider = {
  authorize: (a, selected) => ({
    mode: 'demo',
    actionId: a.id,
    outcome: 'Approved ' + selected.length + ' of ' + a.drafts?.length + ' drafts',
  }),
}
const payment: PaymentProvider = { authorize: (a) => ({ mode: 'demo', actionId: a.id, outcome: 'Approved' }) }
const tools: IntegrationProvider = {
  mode: 'demo',
  validateEndpoint: validEndpoint,
  disconnect: (item, at) => ({
    ...item,
    at,
    data: { ...item.data, status: 'Disconnected', employees: [], departments: [] },
  }),
}
const work: TaskExecutionProvider = { mode: 'demo', send, assign, tick }
const files: FileStorageProvider = { readUpload, downloadFile }
const audit: AuditProvider = { record: log }
export const services = { work, files, audit, computer: demoProvider, email, payment, tools }
