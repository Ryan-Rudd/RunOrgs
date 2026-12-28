import { chmodSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync, type StatementSync } from 'node:sqlite'
import { applyPatches, enablePatches, type Patch } from 'immer'
import { z } from 'zod'
import type { Workspace } from '../src/model'
import { migrate, relations, transaction, type Relation } from './migrations'
import { validate, validateEdit } from './validate'

enablePatches()
type Row = Record<string, unknown>
type Entry = { key: string; value: unknown; position: number }
const patchesSchema = z
  .array(
    z.strictObject({
      op: z.enum(['add', 'replace', 'remove']),
      path: z
        .array(
          z.union([
            z.number().int().min(0).max(1_000_000),
            z
              .string()
              .max(512)
              .refine((k) => !['__proto__', 'prototype', 'constructor'].includes(k)),
          ]),
        )
        .min(1)
        .max(32),
      value: z.unknown().optional(),
    }),
  )
  .max(200_000)

function split(row: unknown, children?: readonly Relation[]) {
  if (!children) return JSON.stringify(row)
  const attributes = { ...(row as Row) }
  // Empty array conveys present vs absent. Contents live in child tables.
  for (const { field, kind } of children) {
    if (kind === 'singleton') delete attributes[field]
    else if (attributes[field]) attributes[field] = []
  }
  return JSON.stringify(attributes)
}

function entries(relation: Relation, value: unknown, parent: string): Entry[] {
  if (value === undefined) return []
  if (relation.kind === 'singleton') return [{ key: parent, value, position: 0 }]
  return (value as Row[]).map((v, i) => ({
    key: relation.kind === 'entity' ? String(v.id) : JSON.stringify([parent, i]),
    value: v,
    position: i,
  }))
}

export class WorkspaceRepository {
  private readonly db: DatabaseSync
  private statements = new Map<string, StatementSync>()
  private snapshot?: Workspace | null

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    try {
      migrate(this.db, (version) => {
        if (path === ':memory:') return
        const backup = path + '.v' + version + '-' + randomUUID() + '.sqlite'
        this.db.prepare('VACUUM INTO ?').run(backup)
        if (process.platform !== 'win32') chmodSync(backup, 0o600)
      })
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  private sql(query: string) {
    let statement = this.statements.get(query)
    if (!statement) {
      statement = this.db.prepare(query)
      this.statements.set(query, statement)
    }
    return statement
  }

  private populate(relations: readonly Relation[], lookup: (org: string, parent: string) => Row) {
    for (const { field, kind, children, table } of relations) {
      const byOrg = new Map<string, Map<string, Row>>()
      const getIndex = (org: string) => {
        if (!byOrg.has(org)) byOrg.set(org, new Map())
        return byOrg.get(org)!
      }
      const rows = this.sql(
        `SELECT org_id,parent_id,id,payload FROM ${table} ORDER BY ${table === 'organization' ? 'position' : 'org_id, parent_id, position'}`,
      )
      for (const row of rows.iterate()) {
        const orgId = String(row.org_id)
        const parent = lookup(orgId, String(row.parent_id))
        const item = JSON.parse(String(row.payload))
        if (kind === 'singleton') parent[field] = item
        else (parent[field] as unknown[]).push(item)
        if (children) getIndex(orgId).set(String(row.id), item)
      }
      if (children) this.populate(children, (org, id) => getIndex(org).get(id)!)
    }
  }

  load(): Workspace | null {
    if (this.snapshot !== undefined) return this.snapshot
    const row = this.sql('SELECT payload FROM workspace').get()
    if (!row) return (this.snapshot = null)
    const result: Row = JSON.parse(String(row.payload))
    this.populate(relations, () => result)
    return (this.snapshot = validate(result))
  }

  private sync(children: readonly Relation[], scope: string, parent: string, old: Row | undefined, next: Row) {
    for (const child of children) {
      const { field, table } = child
      if (old?.[field] === next[field]) continue
      const previous = new Map(entries(child, old?.[field], parent).map((entry) => [entry.key, entry]))
      for (const { key, value, position } of entries(child, next[field], parent)) {
        const orgId = table === 'organization' ? key : scope
        const before = previous.get(key)
        previous.delete(key)
        if (before?.value === value && before?.position === position) continue
        const payload = split(value, child.children)
        this.sql(
          `INSERT INTO ${table}(org_id,parent_id,id,position,payload) VALUES (?,?,?,?,?)
          ON CONFLICT(org_id,id) DO UPDATE SET
          parent_id=excluded.parent_id,position=excluded.position,payload=excluded.payload,
          updated_at=CAST(unixepoch('subsec') * 1000 AS INTEGER)
          WHERE parent_id <> excluded.parent_id OR position <> excluded.position OR payload <> excluded.payload`,
        ).run(orgId, parent, key, position, payload)
        if (child.children) this.sync(child.children, orgId, key, before?.value as Row | undefined, value as Row)
      }
      for (const key of previous.keys()) {
        this.sql(`DELETE FROM ${table} WHERE org_id=? AND id=? AND parent_id=?`).run(
          table === 'organization' ? key : scope,
          key,
          parent,
        )
      }
    }
  }

  private commit(next: Workspace) {
    const old = this.load()
    transaction(this.db, () => {
      this.sql(
        `INSERT INTO workspace(id,payload) VALUES ('local',?)
        ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,
        updated_at=CAST(unixepoch('subsec') * 1000 AS INTEGER)`,
      ).run(split(next, relations))
      this.sync(relations, '', 'local', old ?? undefined, next)
    })
    this.snapshot = next
  }

  save(candidate: unknown) {
    this.commit(validate(candidate))
  }

  patch(input: unknown, orgIds?: unknown): Patch[] {
    const current = this.load()
    if (!current) throw Error('Open or initialize a workspace first.')
    if (
      orgIds !== undefined &&
      (!Array.isArray(orgIds) ||
        orgIds.length !== current.orgs.length ||
        current.orgs.some((org, i) => org.id !== orgIds[i]))
    )
      throw Error('Organization order changed in another window. Reload and retry.')
    const result = patchesSchema.safeParse(input)
    if (!result.success) throw Error('Invalid workspace edit.')
    const patches = result.data
    let next: Workspace
    try {
      next = applyPatches(current, patches)
    } catch {
      throw Error('This workspace changed in another window. Reload and retry.')
    }
    validateEdit(current, next)
    this.commit(next)
    return patches
  }

  windowState(): unknown {
    const row = this.sql("SELECT payload FROM window_state WHERE id='main'").get()
    return row ? JSON.parse(String(row.payload)) : undefined
  }

  remember(state: Electron.Rectangle & { fullscreen: boolean; maximized: boolean }) {
    this.sql(
      `INSERT INTO window_state(id,payload) VALUES ('main',?)
      ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,
      updated_at=CAST(unixepoch('subsec') * 1000 AS INTEGER)`,
    ).run(JSON.stringify(state))
  }

  close() {
    this.db.close()
  }
}
