import type { IntegrationRead, IntegrationResponse } from './runtime/integration'
import type { Patch } from 'immer'
import type { Workspace } from '../src/model'
import type { ComputerVaultRequest, ComputerVaultResult } from './runtime/desktopVault'

export interface DesktopInfo {
  version: string
  path: string
  bytes: number
  secure: boolean
  biometrics: boolean
  windows: number
  login: boolean
  packaged: boolean
}

export interface Desktop {
  readIntegration?(request: IntegrationRead): Promise<IntegrationResponse>
  privateLogin?(
    orgId: string,
    employeeId: string,
    password: string,
    lease: string,
    login: { origin: string; username: string; taskId: string },
  ): Promise<boolean>
  computerVault(request: ComputerVaultRequest): Promise<ComputerVaultResult>
  runtime(method: string, payload?: unknown): Promise<unknown>
  platform: string
  load(): Promise<Workspace | null>
  save(w: Workspace): Promise<void>
  patch(patches: Patch[], orgIds?: string[]): Promise<void>
  subscribe(callback: (w: Workspace, patches?: Patch[]) => void): () => void
  detach(orgId: string, computerId: string): void
  openOrg(orgId: string): void
  command(callback: (command: string) => void): () => void
  test(
    providerName: string,
    endpoint: string,
    key?: string,
    ref?: string,
    org?: string,
    project?: string,
  ): Promise<string[]>
  secret(ref: string, value: string | null): Promise<'secure' | 'session'>
  reveal(ref: string): Promise<boolean>
  hasSecret(ref: string): Promise<boolean>
  info(): Promise<DesktopInfo>
  authenticate(): Promise<boolean>
  maximize(): void
  notify(title: string, body: string): void
  launchAtLogin(enabled: boolean): Promise<boolean>
  clearCache(): Promise<void>
  clearSecrets(): Promise<void>
}

declare global {
  interface Window {
    desktop?: Desktop
  }
}
