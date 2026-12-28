import type { DriveRequest, DriveResult } from '../../electron/runtime/drive'
import { runtimeCall } from './client'
import type { WorkstationPlan, DesiredWorkstation, Architecture } from '../workstations/planTypes'
import type { ResourceStatus, HostSafety, ResourceAction } from '../workstations/resources'
import type { NetworkPolicy, NetworkStatus } from '../workstations/network'
import type { TemporaryCommand, TemporaryResult } from '../workstations/temporary'

export type WorkstationHost = {
  cpu: number
  memory: number
  arch: Architecture
  storage?: number
  companyNetwork?: NetworkPolicy
  imageDigests: Record<string, string>
  limits: ComputerLimits
  capabilities?: ProviderCapabilities
}
export type ProviderCapabilities = {
  id: 'docker' | 'kata'
  location: 'local' | 'remote'
  platform: 'linux'
  checkpoint: boolean
  hardStorageQuota: boolean
  liveCpu: boolean
  liveMemoryIncrease: boolean
  snapshots: boolean
  migration: boolean
  network: 'broker' | 'offline'
  apps: 'catalog'
  cost: 'unpriced'
}
export type Hardware = {
  cpu: number
  memory: number
  storage: number
  idleMinutes: number
  mode: 'automatic' | 'always' | 'none'
  priority: number
}
export type ComputerLimits = { active: number; cpu: number; memory: number; storage: number }
export type ComputerState =
  | 'Planning'
  | 'Updating'
  | 'Verifying'
  | 'Repairing'
  | 'Migrating'
  | 'Unprovisioned'
  | 'Provisioning'
  | 'Starting'
  | 'Ready'
  | 'Working'
  | 'Idle'
  | 'Paused'
  | 'Owner controlling'
  | 'Stopping'
  | 'Stopped'
  | 'Waiting for resources'
  | 'Restoring'
  | 'Maintenance'
  | 'Error'
  | 'Archived'
  | 'Terminated'
export type ComputerStatus = {
  employeeId: string
  plan?: WorkstationPlan
  revision?: number
  pending?: boolean
  actual?: { image: string; digest: string; arch: string; startedAt?: number; startupMs?: number; apps?: string[] }
  network?: { company?: NetworkPolicy; employee?: NetworkPolicy; status?: NetworkStatus }
  resources?: ResourceStatus
  reason?: string
  activeApps?: string[]
  sleeping?: boolean
  lastActive?: number
  container: string
  state: ComputerState
  running: boolean
  paused: boolean
  private: boolean
  error?: string
  cpu: number
  memory: number
  storage: number
  usage?: { seconds: number; cpuSeconds: number; memoryMiBSeconds: number }
  provider: string
  hardware: Hardware
  limits: ComputerLimits
  snapshots: { id: string; at: number; auto: boolean; verified?: boolean; revision?: number; bytes?: number }[]
  activity: { at: number; detail: string }[]
  lastFrame?: number
}
export type ComputerFile = { path: string; directory: boolean; size: number; updated: number }
export type Application = {
  ready?: boolean
  state?: string
  launchable?: boolean
  installed?: boolean
  optional?: boolean
  updateAvailable?: boolean
  id: string
  name: string
  version: string
  size: number
  publisher: string
}
export type ComputerResult = TemporaryResult & {
  fleet?: ComputerStatus[]
  host?: WorkstationHost
  status: ComputerStatus
  lease?: string
  image?: string
  width?: number
  height?: number
  at?: number
  apps?: Application[]
  files?: ComputerFile[]
  content?: string
}
export type ComputerCommand =
  | TemporaryCommand
  | { op: 'fleet' | 'repair' | 'boost' }
  | { op: 'applyPlan'; desired: DesiredWorkstation; revision: number; mode?: Hardware['mode'] }
  | { op: 'network'; scope: 'company' | 'employee'; policy: NetworkPolicy | null }
  | { op: 'safety'; safety: HostSafety }
  | { op: 'feedback'; action: ResourceAction; id: string }
  | {
      op: 'status' | 'wake' | 'stop' | 'forceStop' | 'restart' | 'pause' | 'continue' | 'snapshot' | 'provision'
    }
  | { op: 'take'; signInTask?: string }
  | { op: 'reviewFrame'; taskId: string; reviewId: string }
  | { op: 'restore' | 'deleteSnapshot'; id: string }
  | { op: 'frame'; width?: number; quality?: number; lease?: string }
  | { op: 'heartbeat'; lease: string }
  | { op: 'return'; lease: string; shareOnce?: { taskId: string; origin: string; destination: string } }
  | { op: 'private'; enabled: boolean; lease: string }
  | {
      op: 'input'
      lease: string
      kind: 'move' | 'down' | 'up' | 'click' | 'scroll' | 'key' | 'text'
      x?: number
      y?: number
      button?: number
      key?: string
      text?: string
    }
  | { op: 'apps' }
  | { op: 'app' | 'installApp' | 'removeApp'; app: string; lease: string }
  | { op: 'configure'; hardware: Hardware }
  | { op: 'limits'; limits: ComputerLimits }
  | { op: 'list' | 'read' | 'write' | 'open'; path: string; content?: string; lease?: string }
  | { op: 'terminate'; confirm: string }
  | { op: 'duplicate'; target: string }
export function computer(orgId: string, employeeId: string, command: ComputerCommand) {
  return runtimeCall<ComputerResult>('computer', { orgId, employeeId, ...command })
}
export function drive(orgId: string, request: DriveRequest, actor?: string) {
  return runtimeCall<DriveResult>('drive', { orgId, request, actor })
}
