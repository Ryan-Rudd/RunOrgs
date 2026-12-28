import { usesHermes } from './execution'
import { log, type Org, type Workspace } from '../model'
import { revokeAllResources } from '../resources/decisions'

export function pauseAll(w: Workspace, paused = true) {
  for (const org of w.orgs) {
    if (usesHermes(org) || !!org.paused === paused) continue
    org.paused = paused
    log(
      org,
      paused ? 'Paused all companies' : 'Resumed company operations',
      'Emergency controls',
      undefined,
      undefined,
      true,
    )
  }
}
export function pauseDepartment(o: Org, name: string, paused: boolean) {
  for (const e of o.employees) if (!e.archived && e.department === name) e.paused = paused
  log(o, (paused ? 'Paused ' : 'Resumed ') + name, 'Emergency controls')
}
export function suspend(o: Org, which: 'communications' | 'spending', suspended = true) {
  o.settings[which === 'communications' ? 'suspendCommunication' : 'suspendSpending'] = suspended
  log(o, (suspended ? 'Suspended ' : 'Restored ') + which, 'Emergency controls', undefined, undefined, true)
}
export function revoke(o: Org) {
  if (usesHermes(o)) return
  revokeAllResources(o)
  for (const r of o.relationships) r.revoked = true
  log(
    o,
    'Revoked connected resources and outbound relationships',
    'Emergency controls',
    undefined,
    undefined,
    true,
  )
}
