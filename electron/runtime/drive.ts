import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import type { Employee } from '../../src/model'
import type { ExecutionOrg } from './types'

export const maxDriveBytes = 4 * 1024 * 1024
const permissions = ['view', 'edit', 'create', 'delete', 'share', 'manage'] as const
export type DrivePermission = (typeof permissions)[number]
export type DriveGrant = {
  scope: 'employee' | 'department' | 'company'
  target: string
  permissions: DrivePermission[]
}
export type DriveVersion = { version: number; at: number; actor: string | null; size: number }
export type DriveActivity = { at: number; actor: string | null; detail: string }
export type DriveFile = {
  id: string
  name: string
  ownerId: string | null
  version: number
  size: number
  updated: number
  trashed: boolean
  permissions: DrivePermission[]
  grants: DriveGrant[]
}
export type DriveResult = {
  used: number
  quota: number
  files?: DriveFile[]
  file?: DriveFile
  content?: string
  versions?: DriveVersion[]
  activity?: DriveActivity[]
}

const id = z.uuid()
const identity = z.string().min(1).max(256)
const revision = z.int().positive()
const name = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => {
    const normalized = value.normalize('NFKC')
    return (
      !/[\\/:*?"<>|\p{Cc}\p{Cf}]|[. ]$/u.test(normalized) &&
      !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(normalized) &&
      Buffer.byteLength(value) <= 255
    )
  })
const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list'), search: z.string().max(256).optional() }),
  z.strictObject({ action: z.literal('read'), id, version: revision.optional() }),
  z.strictObject({
    action: z.literal('put'),
    id: id.optional(),
    expectedVersion: revision.optional(),
    name,
    content: z.string(),
    ownerId: identity.optional(),
    privateOnly: z.literal(true).optional(),
  }),
  z.strictObject({ action: z.literal('copy'), id, name, expectedVersion: revision }),
  z.strictObject({ action: z.literal('restore'), id, version: revision, expectedVersion: revision }),
  z.strictObject({ action: z.enum(['trash', 'recover', 'purge']), id, expectedVersion: revision }),
  z.strictObject({ action: z.enum(['versions', 'activity']), id }),
  z.strictObject({
    action: z.literal('grant'),
    id,
    scope: z.enum(['employee', 'department', 'company']),
    target: z.string().max(256).optional(),
    permissions: z.array(z.enum(permissions)).max(permissions.length),
  }),
])
export type DriveRequest = z.infer<typeof command>
type Company = Pick<ExecutionOrg, 'id' | 'employees'> & Partial<Pick<ExecutionOrg, 'paused'>>
type Row = Pick<DriveFile, 'id' | 'name' | 'version' | 'ownerId' | 'size' | 'updated'> & {
  trashed: number
  grants: string
}

function decode(content: string) {
  if (content.length > 4 * Math.ceil(maxDriveBytes / 3)) throw Error('The file exceeds 4 MiB.')
  const data = Buffer.from(content, 'base64')
  if (data.length > maxDriveBytes) throw Error('The file exceeds 4 MiB.')
  if (data.toString('base64') !== content) throw Error('Invalid base64 file content.')
  return data
}

function visible(row: Row, employee?: Employee): DriveFile | undefined {
  const grants: DriveGrant[] = JSON.parse(row.grants)
  const access = new Set<DrivePermission>()
  if (!employee || employee.id === row.ownerId) access.add('manage')
  else
    for (const grant of grants) {
      if (
        grant.scope === 'company' ||
        (grant.scope === 'employee' && grant.target === employee.id) ||
        (grant.scope === 'department' && grant.target === employee.department)
      )
        for (const key of grant.permissions) access.add(key)
    }
  if (!access.size) return
  const allowed = permissions.filter((p) => access.has('manage') || access.has(p))
  if (row.trashed && !allowed.includes('delete')) return
  return { ...row, trashed: !!row.trashed, grants: allowed.includes('share') ? grants : [], permissions: allowed }
}

function requireAccess(file: DriveFile, permission: DrivePermission) {
  if (!file.permissions.includes(permission)) throw Error('This file requires ' + permission + ' access.')
}

// Files are scoped to an execution company. No file names are interpreted as host paths.
// The caller supplies the authenticated identity separately from the untrusted command.
export class CompanyDrive {
  constructor(
    private readonly db: DatabaseSync,
    private readonly quota = 256 * 1024 * 1024,
  ) {
    if (!Number.isSafeInteger(quota) || quota < 0) throw Error('Invalid drive quota.')
    db.exec(`
      CREATE TABLE IF NOT EXISTS drive_file (
        id TEXT PRIMARY KEY, org TEXT NOT NULL, ownerId TEXT,
        name TEXT NOT NULL, nameKey TEXT NOT NULL, version INTEGER NOT NULL,
        size INTEGER NOT NULL, updated INTEGER NOT NULL, trashed INTEGER NOT NULL DEFAULT 0,
        grants TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(grants))
      ) STRICT;
      CREATE INDEX IF NOT EXISTS drive_org ON drive_file(org,updated DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS drive_names ON drive_file(org,ifnull(ownerId,''),nameKey) WHERE trashed=0;
      CREATE TABLE IF NOT EXISTS drive_revision (
        file TEXT NOT NULL REFERENCES drive_file(id) ON DELETE CASCADE,
        version INTEGER NOT NULL, at INTEGER NOT NULL, actor TEXT, data BLOB NOT NULL,
        PRIMARY KEY(file,version)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drive_activity (
        seq INTEGER PRIMARY KEY, file TEXT NOT NULL REFERENCES drive_file(id) ON DELETE CASCADE,
        at INTEGER NOT NULL, actor TEXT, detail TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS drive_events ON drive_activity(file,seq DESC);
    `)
  }

  request(org: Company, actor: string | null, raw: unknown): DriveResult {
    const employee = actor === null ? undefined : org.employees.find((e) => e.id === actor)
    if (
      actor !== null &&
      (!employee || org.paused || employee.paused || employee.archived || employee.permissions?.files === false)
    )
      throw Error('Employee file access is suspended.')
    const parsed = command.safeParse(raw)
    if (!parsed.success) throw Error('Invalid drive request. Check the file name and version.')
    // Also works inside the coordinator's job transaction. Roll back partial writes
    // even if the caller catches the error and records a failed task.
    this.db.exec('SAVEPOINT drive_request')
    try {
      const result = this.dispatch(org, employee, parsed.data)
      this.db.exec('RELEASE drive_request')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK TO drive_request; RELEASE drive_request')
      throw error
    }
  }

  private dispatch(org: Company, employee: Employee | undefined, c: DriveRequest): DriveResult {
    const db = this.db
    const actor = employee?.id ?? null
    const now = Date.now()
    const usage = db
      .prepare(
        `SELECT COALESCE(SUM(length(r.data)),0) AS used FROM drive_file f
      JOIN drive_revision r ON r.file=f.id WHERE f.org=?`,
      )
      .get(org.id)!
    const result: DriveResult = { used: Number(usage.used), quota: this.quota }
    const select = 'SELECT id,name,ownerId,version,size,updated,trashed,grants FROM drive_file WHERE org=?'
    const load = (id: string) => {
      const row = db.prepare(select + ' AND id=?').get(org.id, id) as Row | undefined
      const file = row && visible(row, employee)
      if (!file) throw Error('File unavailable.')
      return file
    }
    const log = (id: string, detail: string) => {
      db.prepare('INSERT INTO drive_activity(file,at,actor,detail) VALUES(?,?,?,?)').run(id, now, actor, detail)
    }
    const checkName = (owner: string | null, name: string, id: string) => {
      const key = name.normalize('NFKC').toLowerCase()
      if (
        db
          .prepare('SELECT 1 FROM drive_file WHERE org=? AND ownerId IS ? AND nameKey=? AND id<>? AND trashed=0')
          .get(org.id, owner, key, id)
      )
        throw Error('A file with this name already exists. Choose another name or save a new version.')
      return key
    }
    const save = (owner: string | null, name: string, data: Uint8Array, detail: string, prior?: DriveFile) => {
      if (data.byteLength + result.used > this.quota)
        throw Error('Company drive quota exceeded. Versions and trash count toward storage.')
      const id = prior?.id ?? randomUUID()
      const key = checkName(owner, name, id)
      const version = (prior?.version ?? 0) + 1
      if (prior) {
        db.prepare('UPDATE drive_file SET name=?,nameKey=?,version=?,size=?,updated=? WHERE id=?').run(
          name,
          key,
          version,
          data.byteLength,
          now,
          id,
        )
      } else {
        const count = db.prepare('SELECT COUNT(*) AS total FROM drive_file WHERE org=?').get(org.id)!
        if (Number(count.total) >= 1024) throw Error('The company drive is full. Empty trash to add files.')
        db.prepare(
          'INSERT INTO drive_file(id,org,ownerId,name,nameKey,version,size,updated) VALUES(?,?,?,?,?,?,?,?)',
        ).run(id, org.id, owner, name, key, version, data.byteLength, now)
      }
      db.prepare('INSERT INTO drive_revision(file,version,at,actor,data) VALUES(?,?,?,?,?)').run(
        id,
        version,
        now,
        actor,
        data,
      )
      log(id, detail)
      return { ...result, file: load(id), used: result.used + data.byteLength }
    }
    if (c.action === 'list') {
      const query = (c.search || '').trim().normalize('NFKC').toLowerCase()
      const rows = db.prepare(select + ' ORDER BY updated DESC,rowid DESC').all(org.id) as Row[]
      return {
        ...result,
        files: rows
          .map((row) => visible(row, employee))
          .filter((f): f is DriveFile => !!f && f.name.normalize('NFKC').toLowerCase().includes(query)),
      }
    }
    if (c.action === 'put' && c.privateOnly && (actor !== null || c.ownerId !== undefined))
      throw Error('This write requires a private company file.')
    if (c.action === 'put' && !c.id) {
      if (c.expectedVersion !== undefined) throw Error('A new file cannot specify a prior version.')
      if (c.ownerId && (employee || !org.employees.some((e) => e.id === c.ownerId && !e.archived)))
        throw Error('Invalid file owner.')
      return save(c.ownerId ?? actor, c.name, decode(c.content), 'Created file')
    }
    const file = load(c.id!)
    if ('expectedVersion' in c && c.expectedVersion !== file.version)
      throw Error('Version conflict. Reload this file before saving changes.')
    // Access may have to be withdrawn while a document is in the bin. Make
    // revocation possible without bringing the document back into circulation.
    const revoking = c.action === 'grant' && !c.permissions.length
    if (file.trashed && !revoking && !['recover', 'purge', 'activity', 'versions'].includes(c.action))
      throw Error('Recover this file from trash first.')
    const bytes = (version: number) => {
      const row = db.prepare('SELECT data FROM drive_revision WHERE file=? AND version=?').get(file.id, version)
      if (!row) throw Error('Version unavailable.')
      return row.data as Uint8Array
    }
    switch (c.action) {
      case 'read': {
        const version = c.version ?? file.version
        const content = Buffer.from(bytes(version)).toString('base64')
        log(file.id, 'Read version ' + version)
        return { ...result, file, content }
      }
      case 'versions':
        return {
          ...result,
          file,
          versions: db
            .prepare(
              'SELECT version,at,actor,length(data) AS size FROM drive_revision WHERE file=? ORDER BY version DESC',
            )
            .all(file.id) as DriveVersion[],
        }
      case 'activity':
        return {
          ...result,
          file,
          activity: db
            .prepare('SELECT at,actor,detail FROM drive_activity WHERE file=? ORDER BY seq DESC LIMIT 500')
            .all(file.id) as DriveActivity[],
        }
      case 'put':
        // Grants can change without incrementing the file version. Recheck
        // privacy inside this same transaction before writing a new revision.
        if (c.privateOnly && (file.ownerId !== null || file.grants.length))
          throw Error('The file is no longer private. Choose a different name.')
        requireAccess(file, 'edit')
        if (file.name !== c.name) requireAccess(file, 'manage')
        if (c.ownerId !== undefined || c.expectedVersion === undefined)
          throw Error('Specify the current version without changing ownership.')
        return save(file.ownerId, c.name, decode(c.content), 'Saved version ' + (file.version + 1), file)
      case 'copy': {
        requireAccess(file, 'create')
        const copy = save(actor, c.name, bytes(file.version), 'Created private copy')
        log(file.id, 'Copied version ' + file.version)
        return copy
      }
      case 'restore':
        requireAccess(file, 'edit')
        return save(file.ownerId, file.name, bytes(c.version), 'Restored version ' + c.version, file)
      case 'grant': {
        requireAccess(file, 'share')
        const target = c.target ?? ''
        const prev = file.grants.find((g) => g.scope === c.scope && g.target === target)
        const grants = file.grants.filter((g) => g !== prev)
        if ((c.scope === 'company') !== (target === '')) throw Error('Invalid sharing target.')
        if (!c.permissions.length && !prev) throw Error('Grant unavailable.')
        if (
          c.permissions.length &&
          c.scope !== 'company' &&
          !org.employees.some((e) => !e.archived && (c.scope === 'department' ? e.department : e.id) === target)
        )
          throw Error('Invalid sharing target.')
        for (const p of [...c.permissions, ...(prev?.permissions ?? [])]) {
          // Delegating the right to share is an administrative decision. A
          // regular sharer can only share file operations they possess.
          requireAccess(file, p === 'share' ? 'manage' : p)
        }
        if (c.permissions.length) {
          if (grants.length >= 64) throw Error('This file has reached its sharing limit.')
          grants.push({
            scope: c.scope,
            target,
            permissions: permissions.filter((p) => p === 'view' || c.permissions.includes(p)),
          })
        }
        db.prepare('UPDATE drive_file SET grants=? WHERE id=?').run(JSON.stringify(grants), file.id)
        log(
          file.id,
          (c.permissions.length ? 'Granted ' + c.permissions.join(', ') + ' to ' : 'Revoked access for ') +
            c.scope +
            ' ' +
            target,
        )
        // The caller may just have revoked their own access.
        const after = visible({ ...file, trashed: Number(file.trashed), grants: JSON.stringify(grants) }, employee)
        return { ...result, file: after }
      }
      case 'trash':
      case 'recover':
        requireAccess(file, 'delete')
        if (c.action === 'recover') {
          if (!file.trashed) throw Error('File is not in trash.')
          checkName(file.ownerId, file.name, file.id)
        }
        db.prepare('UPDATE drive_file SET trashed=?,updated=? WHERE id=?').run(
          c.action === 'trash' ? 1 : 0,
          now,
          file.id,
        )
        log(file.id, c.action === 'trash' ? 'Moved to trash' : 'Recovered from trash')
        return { ...result, file: load(file.id) }
      case 'purge': {
        requireAccess(file, 'manage')
        if (!file.trashed) throw Error('Move this file to trash first.')
        const total = db.prepare('SELECT SUM(length(data)) AS size FROM drive_revision WHERE file=?').get(file.id)!
        db.prepare('DELETE FROM drive_file WHERE id=?').run(file.id)
        return { ...result, used: result.used - Number(total.size) }
      }
    }
  }
}
