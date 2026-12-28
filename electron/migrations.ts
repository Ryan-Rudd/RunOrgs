import type { DatabaseSync } from 'node:sqlite'

// All interpolated identifiers come from this compile-time mapping. The JSON
// payload stores a single entity's extensible attributes, never its child rows.
export type Relation = {
  field: string
  table: string
  kind: 'entity' | 'singleton' | 'list' | 'reference'
  children?: readonly Relation[]
}

export const relations: readonly Relation[] = [
  { field: 'owner', table: 'owner', kind: 'singleton' },
  { field: 'prefs', table: 'preferences', kind: 'singleton' },
  { field: 'environment', table: 'environment', kind: 'singleton' },
  { field: 'providers', table: 'ai_provider', kind: 'entity' },
  { field: 'onboarding', table: 'onboarding_progress', kind: 'singleton' },
  {
    field: 'orgs',
    table: 'organization',
    kind: 'entity',
    children: [
      { field: 'settings', table: 'organization_settings', kind: 'singleton' },
      { field: 'departments', table: 'department', kind: 'entity' },
      {
        field: 'employees',
        table: 'agent',
        kind: 'entity',
        children: [
          { field: 'profile', table: 'agent_profile', kind: 'singleton' },
          { field: 'permissions', table: 'agent_permissions', kind: 'singleton' },
          { field: 'managerId', table: 'reporting_relationship', kind: 'singleton' },
          { field: 'schedule', table: 'agent_schedule', kind: 'singleton' },
          { field: 'memory', table: 'agent_memory', kind: 'entity' },
        ],
      },
      { field: 'objectives', table: 'objective', kind: 'entity' },
      {
        field: 'computers',
        table: 'computer',
        kind: 'entity',
        children: [{ field: 'session', table: 'computer_session', kind: 'singleton' }],
      },
      {
        field: 'conversations',
        table: 'conversation',
        kind: 'entity',
        children: [
          { field: 'members', table: 'conversation_participant', kind: 'reference' },
          {
            field: 'messages',
            table: 'message',
            kind: 'entity',
            children: [{ field: 'files', table: 'message_attachment', kind: 'reference' }],
          },
        ],
      },
      {
        field: 'tasks',
        table: 'task',
        kind: 'entity',
        children: [
          { field: 'dependencies', table: 'task_dependency', kind: 'reference' },
          { field: 'by', table: 'delegation', kind: 'singleton' },
        ],
      },
      {
        field: 'approvals',
        table: 'approval_request',
        kind: 'entity',
        children: [
          { field: 'decision', table: 'approval_decision', kind: 'singleton' },
          { field: 'drafts', table: 'approval_draft', kind: 'list' },
        ],
      },
      { field: 'events', table: 'audit_event', kind: 'entity' },
      { field: 'notifications', table: 'notification', kind: 'entity' },
      { field: 'files', table: 'file_entry', kind: 'entity' },
      {
        field: 'knowledge',
        table: 'knowledge_document',
        kind: 'entity',
        children: [{ field: 'versions', table: 'knowledge_version', kind: 'list' }],
      },
      {
        field: 'integrations',
        table: 'integration',
        kind: 'entity',
        children: [{ field: 'data', table: 'integration_connection', kind: 'singleton' }],
      },
      { field: 'vault', table: 'vault_item', kind: 'entity' },
      {
        field: 'policies',
        table: 'policy',
        kind: 'entity',
        children: [{ field: 'data', table: 'policy_condition', kind: 'singleton' }],
      },
      { field: 'relationships', table: 'organization_relationship', kind: 'entity' },
    ],
  },
]

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

const timestamps = `
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
`

function schema(rows: readonly Relation[], parent: string): string {
  return rows
    .map(({ table, children }) => {
      const foreignKey =
        parent === 'workspace' || parent === 'organization'
          ? `FOREIGN KEY(parent_id) REFERENCES ${parent}(id)`
          : `FOREIGN KEY(org_id, parent_id) REFERENCES ${parent}(org_id, id)`
      return `
      CREATE TABLE ${table} (
        org_id TEXT NOT NULL,
        parent_id TEXT NOT NULL,
        id TEXT NOT NULL,
        position INTEGER NOT NULL CHECK(position >= 0),
        payload TEXT NOT NULL CHECK(json_valid(payload)),
        ${timestamps},
        PRIMARY KEY(org_id, id),
        ${foreignKey} ON DELETE CASCADE,
        ${table === 'organization' ? 'UNIQUE(id), CHECK(id = org_id)' : parent === 'organization' ? 'CHECK(parent_id = org_id)' : parent === 'workspace' ? "CHECK(org_id = '')" : "CHECK(org_id <> '')"}
      ) STRICT;
      CREATE INDEX ${table}_parent ON ${table}(org_id, parent_id, position);
      ${children ? schema(children, table) : ''}
    `
    })
    .join('')
}

const migrations = [
  `
    CREATE TABLE workspace (
      id TEXT PRIMARY KEY CHECK(id = 'local'),
      payload TEXT NOT NULL CHECK(json_valid(payload)),
      ${timestamps}
    ) STRICT;
    CREATE TABLE window_state (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL CHECK(json_valid(payload)),
      ${timestamps}
    ) STRICT;
    ${schema(relations, 'workspace')}
    CREATE VIEW folder AS SELECT * FROM file_entry WHERE json_extract(payload,'$.type') = 'folder';
    CREATE VIEW computer_event AS SELECT * FROM audit_event WHERE json_extract(payload,'$.type') = 'Computer';
    CREATE VIEW credential_reference AS SELECT * FROM vault_item;
    CREATE VIEW payment_method_reference AS SELECT * FROM vault_item WHERE lower(json_extract(payload,'$.type')) LIKE '%payment%';
    CREATE VIEW business_identity AS SELECT * FROM vault_item WHERE lower(json_extract(payload,'$.type')) LIKE '%identit%';
    CREATE VIEW knowledge_collection AS SELECT * FROM knowledge_document WHERE lower(json_extract(payload,'$.type')) = 'collection';
    CREATE VIEW budget AS SELECT org_id, key AS category, value AS amount
      FROM organization_settings, json_each(payload) WHERE lower(key) LIKE '%budget%' OR lower(key) LIKE '%limit%';
    CREATE TABLE usage_record (
      org_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE, id TEXT NOT NULL,
      agent_id TEXT, model TEXT, input_tokens INTEGER, output_tokens INTEGER, cost_micros INTEGER,
      currency TEXT, simulated INTEGER NOT NULL CHECK(simulated IN (0,1)),
      ${timestamps}, PRIMARY KEY(org_id, id)
    ) STRICT;
  `,
  // Every company in the first release was simulated, including user-created
  // ones without the seeded-demo flag. Never synthesize live requests on upgrade.
  `UPDATE organization_settings SET payload=json_set(payload, '$.execution','demo');`,
]

export function migrate(db: DatabaseSync, beforeUpgrade?: (version: number) => void) {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;')
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version)
  if (version > migrations.length) throw Error('This workspace requires a newer version of RunOrgs.')
  if (version > 0 && version < migrations.length) beforeUpgrade?.(version)
  for (let i = version; i < migrations.length; i++) {
    transaction(db, () => {
      db.exec(migrations[i])
      db.exec('PRAGMA user_version=' + (i + 1))
    })
  }
}
