import type { DriveRequest, DriveResult } from '../../electron/runtime/drive'
import { runtimeCall } from './client'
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
  snapshots: { id: string; at: number; auto: boolean }[]
  activity: { at: number; detail: string }[]
  lastFrame?: number
}
export type ComputerFile = { path: string; directory: boolean; size: number; updated: number }
export type Application = {
  installed?: boolean
  optional?: boolean
  updateAvailable?: boolean
  id: string
  name: string
  version: string
  size: number
  publisher: string
}
export type ComputerResult = {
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
  | {
      op:
        | 'status'
        | 'wake'
        | 'stop'
        | 'forceStop'
        | 'restart'
        | 'take'
        | 'pause'
        | 'continue'
        | 'snapshot'
        | 'provision'
    }
  | { op: 'restore' | 'deleteSnapshot'; id: string }
  | { op: 'frame'; width?: number; quality?: number; lease?: string }
  | { op: 'return' | 'heartbeat'; lease: string }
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
