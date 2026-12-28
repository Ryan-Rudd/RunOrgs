import { canAttach } from '../resources/decisions'
import { log, type Computer, type Org } from '../model'
import { initialBrowser, sites, type App, type BrowserState } from './history'

export const opening = ['Starting', 'Connecting', 'Reconnecting']
export const inactive = ['Terminated', 'Disconnected', 'Failed', 'Offline']
export const available = (pc: Computer) => !opening.includes(pc.status) && !inactive.includes(pc.status)

export interface ComputerProvider {
  readonly mode: 'demo' | 'remote' | 'local'
  status(org: Org, computer: Computer): string
  setControl(org: Org, pc: Computer, requested: boolean): void
  start(org: Org, pc: Computer): void
  terminate(org: Org, pc: Computer): void
  attach?(surface: HTMLElement, pc: Computer, signal: AbortSignal): Promise<void>
}

export const demoProvider: ComputerProvider = {
  mode: 'demo',
  status(org, pc) {
    if (!available(pc)) return pc.status
    const employee = org.employees.find((e) => e.id === pc.employeeId)
    if (pc.controlled) return 'Owner controlling'
    if (org.paused || employee?.paused || employee?.archived) return 'Paused'
    return employee?.status || pc.status
  },
  setControl(org, pc, requested) {
    if (!available(pc) || Boolean(pc.controlled) === requested) return
    pc.controlled = requested
    log(
      org,
      (requested ? 'Owner took control of ' : 'Owner returned control of ') + pc.name,
      'Computer',
      pc.employeeId,
      pc.id,
    )
  },
  start(org, pc) {
    pc.controlled = false
    pc.status = ['Disconnected', 'Failed'].includes(pc.status) ? 'Reconnecting' : 'Starting'
    pc.started = Date.now()
    log(org, pc.status + ' ' + pc.name, 'Computer', pc.employeeId, pc.id)
  },
  terminate(org, pc) {
    pc.controlled = false
    pc.status = 'Terminated'
    delete pc.started
    log(org, 'Terminated ' + pc.name, 'Computer', pc.employeeId, pc.id)
  },
}

export function modifySession(
  org: Org,
  id: string,
  work: (pc: Computer, org: Org) => void,
  requireControl = true,
) {
  const pc = org.computers.find((c) => c.id === id)
  if (!pc || !available(pc) || (requireControl && !pc.controlled)) return
  work(pc, org)
}

export function currentFile(org: Org, pc: Computer) {
  return org.files.find((f) => f.id === pc.fileId && canAttach(f, org))
}

export function startApp(org: Org, pc: Computer): App {
  const file = currentFile(org, pc)
  const app = String(pc.config?.app)
  if (Object.hasOwn(sites, app)) return app as App
  if (file?.sheets) return 'sheet'
  if (org.approvals.some((a) => a.employeeId === pc.employeeId && a.drafts?.length)) return 'mail'
  if (file?.text) return 'notes'
  return 'home'
}

export function browserFor(org: Org, pc: Computer): BrowserState {
  if (typeof pc.session?.browser === 'string') {
    try {
      const { tabs, active } = JSON.parse(pc.session.browser) as BrowserState
      if (
        Array.isArray(tabs) &&
        Number.isInteger(active) &&
        tabs[active] &&
        tabs.every(
          (tab) =>
            Array.isArray(tab.entries) &&
            Number.isInteger(tab.index) &&
            typeof tab.entries[tab.index] === 'string' &&
            tab.entries.every((entry) => typeof entry === 'string'),
        )
      )
        return { tabs, active }
    } catch {
      /* An unreadable history doesn't prevent reopening the workspace. */
    }
  }
  return initialBrowser(startApp(org, pc))
}

export function activityFor(org: Org, pc: Computer) {
  const status = demoProvider.status(org, pc)
  if (status === 'Owner controlling') return "You're controlling this computer."
  if (status === 'Working' || status === 'Communicating') {
    return (
      pc.activity ||
      org.tasks.find((t) => t.employeeId === pc.employeeId && t.status === 'Working')?.title ||
      status
    )
  }
  return status
}
