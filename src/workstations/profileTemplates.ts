import { z } from 'zod'
import { log, uid, type Employee, type Org } from '../model'
import { applyWorkstation, desiredWorkstationSchema, parseWorkstation } from './planSettings'
import { environments } from './environments'
import { offlineNetwork } from './network'
import type { DesiredWorkstation } from './planTypes'

export const desktopModes = { automatic: 'On demand', always: 'Always running', none: 'No desktop' }
export type Profile = NonNullable<Employee['profile']>

const applicationIds = new Set(environments.flatMap((e) => [...e.apps, ...(e.optionalApps ?? [])]))
const bundleIds = new Set(environments.flatMap((e) => [...e.bundles]))
const label = z
  .string()
  .trim()
  .min(1)
  .max(52)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} .+()-]*$/u)
  .refine((s) => !/(?:[A-Za-z0-9]{22}|password|secret|access token|private key|api key|bearer |sk-)/i.test(s))

// Projection is intentionally narrower than an employee profile. In particular,
// an employee's DNS exceptions, file paths and identity cannot become defaults.
const snapshotSchema = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
  name: label,
  desired: desiredWorkstationSchema
    .omit({ network: true })
    .refine(
      (d) =>
        d.apps?.every((id) => applicationIds.has(id)) !== false &&
        d.bundles?.every((id) => bundleIds.has(id)) !== false,
    ),
  network: z.enum(['inherit', 'offline']),
  mode: z.enum(['automatic', 'always']),
  folders: z.array(z.uuid()).max(24),
})
export type Snapshot = z.infer<typeof snapshotSchema>

export function approvedFolders(org: Org) {
  const roots = org.files.filter(
    (f) => f.name === 'Shared' && !f.parentId && f.type === 'folder' && !f.employeeId && !f.trashed,
  )
  return org.files.filter(
    (f) =>
      f.type === 'folder' &&
      !f.employeeId &&
      !f.trashed &&
      roots.some((root) => root.id === f.parentId || root.id === f.id) &&
      z.uuid().safeParse(f.id).success,
  )
}

export function readTemplates(org: Org) {
  const rows = org.settings.workstationTemplates
  const items: Snapshot[] = []
  if (Array.isArray(rows)) {
    for (const raw of rows.slice(0, 128)) {
      if (typeof raw !== 'string' || raw.length > 16384) continue
      try {
        const item = snapshotSchema.parse(JSON.parse(raw))
        if (!items.some((t) => t.id === item.id && t.version === item.version)) items.push(item)
      } catch {
        /* Ignore unknown or malformed snapshots. */
      }
    }
  }
  return items.sort((a, b) => a.name.localeCompare(b.name) || b.version - a.version)
}

export function resourceIssue(d: DesiredWorkstation) {
  if (d.adaptive === false && d.burst) return 'Turn on adaptive resources before allowing boosts.'
  if ((d.minCpu ?? 0.5) > (d.cpu ?? d.maxCpu ?? 16) || (d.maxCpu ?? 16) < (d.cpu ?? d.minCpu ?? 0.5))
    return 'Keep preferred CPU between the minimum and maximum.'
  if (
    (d.minMemory ?? 512) > (d.memory ?? d.maxMemory ?? 16384) ||
    (d.maxMemory ?? 16384) < (d.memory ?? d.minMemory ?? 512)
  )
    return 'Keep preferred memory between the minimum and maximum.'
  return ''
}

export function appendTemplate(
  org: Org,
  profile: Profile,
  input: string,
  folders: string[],
  previous?: Snapshot,
): Snapshot {
  const rows = org.settings.workstationTemplates ?? []
  if (!Array.isArray(rows) || rows.length >= 128) throw Error('This company cannot store more template versions.')
  const items = readTemplates(org)
  const name = label.safeParse(previous?.name ?? input)
  if (!name.success) throw Error('Choose a short, descriptive name without credentials or identifiers.')
  if (previous) {
    const latest = items.find((t) => t.id === previous.id)
    if (!latest || latest.version !== previous.version || latest.name !== previous.name)
      throw Error('Select the latest version before updating this template.')
  } else if (items.some((t) => t.name.toLowerCase() === name.data.toLowerCase())) {
    throw Error('Choose a different name or select the existing template to add a version.')
  }
  const parsed = parseWorkstation(profile)
  if (!parsed.success || profile.desktopMode === 'none') throw Error('Choose a valid computer setup first.')
  const { network, ...desired } = parsed.data
  const issue = resourceIssue(desired)
  if (issue) throw Error(issue)
  const allowed = approvedFolders(org)
  if (folders.some((id) => !allowed.some((f) => f.id === id)))
    throw Error('Review the shared folders. A selection is no longer available.')
  const item = snapshotSchema.safeParse({
    id: previous?.id ?? uid(),
    name: name.data,
    version: (previous?.version ?? 0) + 1,
    desired,
    mode: profile.desktopMode ?? 'automatic',
    network: network?.mode === 'offline' ? 'offline' : 'inherit',
    folders: [...new Set(folders)],
  })
  if (!item.success) throw Error('Review the apps, bundles and shared folders before saving.')
  org.settings.workstationTemplates = [...rows, JSON.stringify(item.data)]
  log(org, 'Saved computer template ' + item.data.name + ' v' + item.data.version, 'Organization')
  return item.data
}

// Only the explicitly selected revision is copied. A template may further
// restrict networking. It cannot relax a restriction on this employee.
export function applyTemplate(org: Org, profile: Profile | undefined, id: string, version: number): Profile {
  const item = readTemplates(org).find((t) => t.id === id && t.version === version)
  if (!item) throw Error('Choose an available template.')
  const current = parseWorkstation(profile)
  if (!current.success) throw Error('Repair the employee’s existing settings before applying a template.')
  const issue = resourceIssue(item.desired)
  if (issue) throw Error(issue)
  if (!item.folders.every((id) => approvedFolders(org).some((f) => f.id === id)))
    throw Error('A shared folder is unavailable. Save a revised template first.')
  const network = item.network === 'offline' ? offlineNetwork : current.data.network
  return {
    ...applyWorkstation(profile, { ...item.desired, network }),
    desktopMode: item.mode,
    workstationTemplateId: item.id,
    workstationTemplateVersion: item.version,
  }
}

export function replacePreferences(profile: Profile | undefined, desired: DesiredWorkstation) {
  const next = applyWorkstation(profile, desired)
  delete next.workstationTemplateId
  delete next.workstationTemplateVersion
  return next
}
