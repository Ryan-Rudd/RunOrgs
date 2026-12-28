import type { Approval, Org } from '../model'
import { toast, update, useApp } from '../store'
import { runtimeCall } from '../runtime/client'
import { previewAccess } from './capabilities'
import { usesHermes } from './execution'
import { pauseAll } from './emergency'
import { sameReview } from './policy'
import { parseSoftwareReview, type SoftwareDecision } from './software'
import { displayText } from '../runtime/presentation'
import { validDesktopDomains } from './domains'
import { interactivePolicy } from './computerPolicy'

const stopping = new Map<string, boolean>()
const submitting = new Set<string>()

/** Keep a pause request independent of whichever company is visible when the reply arrives. */
export async function requestEmergency(paused: boolean, orgId?: string): Promise<void> {
  const scope = useApp.getState().ws.orgs.filter((o) => !orgId || o.id === orgId)
  if (!scope.length) return
  if (scope.some((o) => stopping.has(o.id))) {
    toast('A stop or resume request is already in progress. Check its status before retrying.')
    return
  }
  const live = scope.filter(usesHermes).map((o) => o.id)
  // Local simulations have no background service to contact.
  if (!orgId) update((w) => pauseAll(w, paused))
  else if (!live.length)
    update((w) => {
      const o = w.orgs.find((org) => org.id === orgId)
      if (o && !usesHermes(o)) o.paused = paused
    })
  if (!live.length) {
    toast(paused ? 'Demo operations paused.' : 'Demo operations resumed.')
    return
  }
  for (const id of live) stopping.set(id, paused)
  try {
    const result: unknown = await runtimeCall('emergency', orgId ? { orgId, paused } : { paused })
    if (!result || typeof result !== 'object' || !('paused' in result) || result.paused !== paused) throw Error()
    update((w) => {
      for (const org of w.orgs) if (live.includes(org.id) && usesHermes(org)) org.paused = paused
    })
    const running = 'active' in result && typeof result.active === 'number' ? result.active : undefined
    toast(
      !paused
        ? 'Resume acknowledged. Individual holds still apply.'
        : running === 0
          ? 'Pause acknowledged. No active workers reported.'
          : running == null
            ? 'Pause acknowledged. Verify active workers in Activity.'
            : 'Dispatch paused. Stopping ' + running + ' active ' + (running === 1 ? 'worker.' : 'workers.'),
    )
  } catch {
    toast(
      (paused ? 'Pause' : 'Resume') + ' not confirmed by the background service. Check worker status and retry.',
    )
  } finally {
    for (const id of live) stopping.delete(id)
  }
}

/** No optimistic decision writes. The service returns the authoritative status through projection. */
export async function submitDecision(
  orgId: string,
  snapshot: Approval,
  action: 'approve' | 'decline',
  software?: SoftwareDecision,
  rememberRead?: 'session' | 'always',
  viewedFrame?: Approval,
) {
  const state = useApp.getState()
  const org = state.ws.orgs.find((o) => o.id === orgId)
  const current = org?.approvals.find((a) => a.id === snapshot.id)
  if (
    state.locked ||
    state.ws.active !== orgId ||
    !org ||
    !usesHermes(org) ||
    !current ||
    current.data?.live !== true ||
    current.status !== 'Pending' ||
    !sameReview(current, snapshot)
  )
    throw Error('The request or workspace changed. Reopen the current request.')
  const version = current.data.version
  if ((typeof version !== 'string' && typeof version !== 'number') || version === '')
    throw Error('Request version missing. Reconnect to the background service.')
  if (current.expires && current.expires <= Date.now())
    throw Error('The request expired. Ask the employee for a new proposal.')
  if (action === 'approve') {
    const reason = liveBlock(org, current)
    if (reason) throw Error(reason)
    if (current.data.frameReview === true && (!viewedFrame || !sameReview(viewedFrame, current)))
      throw Error('View this screenshot before sharing it.')
    if (rememberRead && (current.data.rememberRead !== true || computerReview(current)))
      throw Error('This permission applies only to this request.')
    if (current.data.kind === 'application') {
      const choice = parseSoftwareReview(current.data.body)?.choices.find((entry) => entry.id === software?.app)
      if (!choice || (software?.remember && choice.change === 'Use')) throw Error('Choose a reviewed application.')
    }
  }
  const key = JSON.stringify([orgId, current.id])
  if (submitting.has(key)) throw Error('A decision is already in progress.')
  submitting.add(key)
  try {
    const result: unknown = await runtimeCall('decision', {
      orgId,
      id: current.id,
      action,
      version,
      ...(software ? { software } : {}),
      ...(rememberRead ? { rememberRead } : {}),
    })
    if (!result || typeof result !== 'object' || !('ok' in result) || result.ok !== true) throw Error()
  } catch (error) {
    const detail = error instanceof Error ? error.message : ''
    if (detail.includes('Automation is paused'))
      throw Error('Return control of the employee computer before approving.')
    if (detail.includes('Computer busy'))
      throw Error('The employee computer is busy. Retry when the current operation finishes.')
    if (detail.includes('Browser capacity busy'))
      throw Error('All browser workers are busy. Retry when a worker is available.')
    if (/Approval (expired|changed)|no longer awaiting approval/.test(detail))
      throw Error('The request expired, changed or was already decided. Check the latest task status.')
    throw Error('Decision unconfirmed. Check the background service and reopen the request before retrying.')
  } finally {
    submitting.delete(key)
  }
}

export const operationNames = {
  delegate: 'Delegate to a direct report',
  research: 'Read a public URL',
  draft: 'Review an external draft',
  file: 'Create a local text file',
  desktopResearch: 'Read a public page on the employee desktop',
  spreadsheet: 'Create a spreadsheet in Calc',
  shareSpreadsheet: 'Share the reviewed spreadsheet',
  desktopDocument: 'Create a document in Writer',
  application: 'Employee software request',
  desktopApp: 'Work in a desktop application',
}

// Chat and the full approval dialog must describe the same authority. In
// particular, allowing public browsing never grants access to a signed-in page.
export function computerReview(a: Approval) {
  const d = a.data
  if (!d) return
  if (d.kind === 'desktopApp') {
    return d.frameReview === true
      ? {
          title: 'Review a screenshot',
          notice:
            'Only the screenshot you review here can be sent to the model. You can continue with text alone.',
          hosts: [],
        }
      : {
          title: displayText(a.title, 'Use a desktop app'),
          notice: 'Allow work in an app opened for this task. Sharing a screenshot requires separate approval.',
          hosts: [],
        }
  }
  if (d.kind !== 'desktopResearch' || !(d.signIn || d.interactive || d.resumeBrowser)) return
  const hosts = typeof d.hosts === 'string' ? d.hosts.split(',').map((host) => host.trim()) : []
  const access = ' All apps on this desktop can use public HTTPS temporarily, subject to network rules.'
  if (d.resumeBrowser && d.returnedPage)
    return {
      title: 'Read current page',
      hosts,
      notice:
        'You took control of Firefox. Allow the configured model to read the current page and continue on the listed sites. Close sensitive screens first.' +
        access,
    }
  if (d.resumeBrowser === true)
    return {
      title: 'Read after sign-in',
      hosts,
      notice:
        'Allow the configured model to read text from the signed-in page. This can include private account information. Close sensitive screens first.' +
        access,
    }
  if (d.signIn === true)
    return {
      title: 'Open Firefox for private sign-in',
      hosts,
      notice:
        'Open Firefox for up to 15 minutes. If you enabled saved sign-in for this site, Vault may submit it once. Verify the address and account before returning control.' +
        access,
    }
  return {
    title: 'Browse in Firefox',
    hosts,
    notice:
      'Allow clicks, scrolling and searches on these sites for this task. The configured model can read public page text.' +
      access,
  }
}

function validBrowserScope(a: Approval, hosts: string[]) {
  const body = a.data?.body
  if (typeof body !== 'string' || /[\s\\\p{Cf}]/u.test(body) || !body.startsWith('https://')) return false
  try {
    const url = new URL(body)
    if (url.username || url.password || url.port || !validDesktopDomains([url.hostname])) return false
    if (hosts.length) return validDesktopDomains(hosts) && hosts.includes(url.hostname)
    return !a.data?.interactive || a.data?.signIn === true || a.data?.resumeBrowser === true
  } catch {
    return false
  }
}

export function liveBlock(org: Org, a: Approval) {
  const employee = org.employees.find((e) => e.id === a.employeeId && !e.archived)
  if (!employee) return 'The requesting employee is unavailable.'
  const task = org.tasks.find((t) => t.id === a.taskId && t.employeeId === employee.id && t.data?.live === true)
  if (!task || task.status !== 'Waiting for approval')
    return 'The originating task is no longer waiting for this approval.'
  if (a.expires && a.expires <= Date.now()) return 'The request expired. Ask the employee for a new proposal.'
  if (org.paused || employee.paused || stopping.has(org.id))
    return 'Resume the organization and employee before approving.'
  if (
    !Object.hasOwn(operationNames, String(a.data?.kind)) ||
    typeof a.data?.body !== 'string' ||
    !a.data.body.trim()
  )
    return 'This operation cannot be reviewed safely in this version.'
  if (
    [
      'desktopResearch',
      'spreadsheet',
      'desktopDocument',
      'shareSpreadsheet',
      'application',
      'desktopApp',
    ].includes(String(a.data.kind)) &&
    (org.settings.employeeDesktop !== true ||
      employee.profile?.desktopMode === 'none' ||
      employee.permissions?.computer === false)
  )
    return 'Employee desktop access is disabled.'
  if (a.data.kind === 'draft' && (typeof a.data.recipient !== 'string' || !a.data.recipient.trim()))
    return 'The proposed recipient is missing.'
  if (a.data.kind === 'application' && !parseSoftwareReview(a.data.body))
    return 'This software request cannot be verified. Ask the employee to resubmit it.'
  const scope = computerReview(a)
  if (
    scope &&
    (!displayText(a.data.body, '') || (a.data.kind === 'desktopResearch' && !validBrowserScope(a, scope.hosts)))
  )
    return 'This computer request cannot be verified. Ask for a fresh request.'
  if (a.data.frameReview && (a.data.kind !== 'desktopApp' || !a.taskId))
    return 'This screenshot request cannot be verified.'
  const actions = {
    delegate: 'delegate',
    research: 'browse',
    draft: 'communication',
    file: 'files',
    desktopResearch: 'browse',
    spreadsheet: 'files',
    shareSpreadsheet: 'files',
    desktopDocument: 'files',
    application: 'files',
    desktopApp: 'files',
  }
  if (a.data.kind === 'desktopApp' || (a.data.kind === 'desktopResearch' && a.data.interactive === true)) {
    const policy = interactivePolicy(org, employee, a.data.kind === 'desktopApp' ? 'scratch' : 'search')
    if (policy.blocked) return policy.reason
  } else if (a.data.kind === 'desktopResearch' && !a.data.signIn) {
    const files = previewAccess(org, employee, 'files')
    if (files.behavior === 'Blocked') return 'The offline reader needs file access. ' + files.reason
  }
  const preview = previewAccess(org, employee, actions[a.data.kind as keyof typeof actions])
  if (preview.behavior === 'Blocked') return preview.reason
}
