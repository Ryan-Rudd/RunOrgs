import { log, type Org } from '../../model'
import { edit, useApp } from '../../store'
import { canAttach } from '../../resources/decisions'
import { appsSchema, type AppActor, type BusinessApplication as App } from './schema'
import { revokeStale } from './sharing'

export function ownerFor(org: Org): AppActor {
  return {
    organizationId: org.id,
    actorId: 'owner',
    employeeIds: org.employees.filter((e) => !e.archived && !e.paused).map((e) => e.id),
    fileIds: org.files.filter((f) => f.type !== 'Folder' && canAttach(f, org)).map((f) => f.id),
  }
}
export function applyApp(orgId: string, next: App, revision?: number) {
  if (useApp.getState().locked || useApp.getState().ws.active !== orgId)
    throw Error('Reopen this company to make changes.')
  edit((org) => {
    const items = org.apps?.items ?? []
    const previous = items.find((a) => a.id === next.id)
    if (
      org.id !== orgId ||
      next.organizationId !== org.id ||
      previous?.revision !== revision ||
      (revision !== undefined && next.revision !== revision + 1)
    )
      throw Error('This app changed in another window. Reopen it and review the changes.')
    const parsed = appsSchema.safeParse({
      version: 1,
      items: previous ? items.map((a) => (a.id === next.id ? next : a)) : [...items, next],
    })
    if (!parsed.success) throw Error('Could not save. ' + parsed.error.issues[0].message)
    org.apps = parsed.data
    revokeStale(org, next)
    log(org, 'Business app · ' + (next.history[0]?.detail ?? 'Saved'), 'Business', undefined, next.id)
  })
}
export function explain(e: unknown) {
  return e instanceof Error ? e.message.slice(0, 350) : 'Unable to complete this operation.'
}
export type EditorProps = { app: App; org: Org; actor: AppActor; close: () => void; save: (next: App) => void }
