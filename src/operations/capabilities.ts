import type { Employee, Org } from '../model'

export const capabilities = {
  delegate: 'Delegate to a direct report',
  browse: 'Read a public URL',
  communication: 'Propose an external draft',
  files: 'Create a local text file',
} as const
export type Capability = keyof typeof capabilities

export function availableAction(name: unknown): name is Capability {
  return typeof name === 'string' && Object.hasOwn(capabilities, name)
}

/** The preview is informative only. Dispatch and decision authorization belong to the daemon. */
export function previewAccess(
  org: Org,
  e: Employee,
  action: string,
): { behavior: 'Permitted' | 'Blocked' | 'Approval required'; reason: string } {
  const deny = (reason: string) => ({ behavior: 'Blocked' as const, reason })
  const review = (reason: string) => ({ behavior: 'Approval required' as const, reason })
  if (!availableAction(action)) return deny('Outside the restricted employee toolset')
  if (org.paused || e.paused || e.archived) return deny('Employee or company unavailable')
  if (e.permissions?.[action] === false) return deny('Employee permission disabled')
  if (action === 'communication' && org.settings.suspendCommunication) return deny('Emergency communications hold')
  const rules = org.policies.filter(
    ({ data: d }) =>
      d?.enabled !== false &&
      d?.action === action &&
      d.condition === 'always' &&
      (d.scope === 'all' || d.scope === 'e:' + e.id || (!!e.department && d.scope === 'd:' + e.department)),
  )
  const denied = rules.find((p) => p.data?.behavior === 'Block')
  if (denied) return deny('Policy · ' + denied.name)
  const approval = rules.find((p) => p.data?.behavior === 'Require owner approval')
  if (approval) return review('Policy · ' + approval.name)
  if (action === 'browse') return review('A public URL requires owner review')
  if (action === 'communication') return review('Draft review only. Delivery is disabled.')
  if (org.autonomy === 'Advisory' || e.autonomy === 'Advisory') return review('Advisory autonomy')
  if (e.permissions?.approval) return review('Employee approval requirement')
  if (org.settings[action === 'delegate' ? 'approveDelegation' : 'approveFiles'] === true)
    return review('Company approval requirement')
  return {
    behavior: 'Permitted',
    reason: action === 'delegate' ? 'Direct reports only' : 'Company workspace only',
  }
}
